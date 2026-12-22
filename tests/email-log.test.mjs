import { test, before, after, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { createServer } from 'vite';

const dom = new JSDOM('<div id="root"></div>', { url: 'http://localhost/' });
const originalFetch = globalThis.fetch;
Object.assign(globalThis, { window: dom.window, document: dom.window.document,
  IS_REACT_ACT_ENVIRONMENT: true, sessionStorage: dom.window.sessionStorage });
const { act, createElement: h, StrictMode } = await import('react');
const { createRoot } = await import('react-dom/client');
const { MemoryRouter } = await import('react-router-dom');
const container = document.getElementById('root');
let vite, App, AuthContext, listEmailLogs, root, respond;
const requests = [];

// Rows exactly as GET /api/email-logs returned them from the backend (newest first).
const sent = { id: 10, recipientEmployeeCode: 'EMP012', recipientName: 'Sami Qasem', recipientEmail: 'sami@demo.com',
  subject: 'You have a new performance evaluation', relatedAction: 'PeriodEvaluationAdded', status: 'Sent',
  errorMessage: null, sentAt: '2026-12-21T16:13:14.9316588Z' };
const failed = { id: 9, recipientEmployeeCode: 'EMP003', recipientName: 'Manager Demo', recipientEmail: 'manager@demo.com',
  subject: 'Dana Rashed submitted 3 objectives for your approval', relatedAction: 'ObjectivesSubmitted', status: 'Failed',
  errorMessage: 'SMTP failed during STARTTLS connection: SocketException, socket ConnectionRefused.', sentAt: '2026-12-21T16:10:02.1Z' };
const noRecipient = { ...failed, id: 8, recipientEmployeeCode: null, recipientName: null, recipientEmail: '',
  errorMessage: 'Not sent: there is no recipient (for example, the employee has no manager).' };

before(async () => {
  process.env.VITE_API_URL = 'http://localhost';
  vite = await createServer({ mode: 'test', server: { middlewareMode: true, hmr: false, watch: null }, optimizeDeps: { noDiscovery: true }, appType: 'custom' });
  ({ default: App } = await vite.ssrLoadModule('/src/App.jsx'));
  ({ AuthContext } = await vite.ssrLoadModule('/src/context/AuthContext.js'));
  ({ listEmailLogs } = await vite.ssrLoadModule('/src/api/emailLogsApi.js'));
  globalThis.fetch = async (url, options = {}) => {
    const u = new URL(url);
    u.method = options.method ?? 'GET';
    requests.push(u);
    if (u.pathname === '/api/email-logs') return respond();
    if (u.pathname === '/api/services') return Response.json([{ name: 'Performance' }]);
    if (u.pathname === '/api/services/configured') return Response.json({ services: [] });
    if (u.pathname === '/api/activity/service-opened') return new Response(null, { status: 204 });
    throw new Error('Unexpected request ' + u.pathname);
  };
});
afterEach(async () => {
  if (root) await act(() => root.unmount());
  root = null;
  requests.length = 0;
});
after(async () => { globalThis.fetch = originalFetch; await vite?.close(); dom.window.close(); });

async function render(role) {
  root = createRoot(container);
  await act(async () => root.render(h(StrictMode, null, h(AuthContext.Provider, { value: { user: { fullName: 'Test User', role } } },
    h(MemoryRouter, { initialEntries: ['/admin/email-logs'] }, h(App))))));
  await act(async () => { await new Promise(resolve => setTimeout(resolve, 0)); });
}
const click = async selector => act(async () => {
  const element = container.querySelector(selector);
  assert.ok(element, selector);
  element.click();
});

test('Admin sees the log newest first with Sent / Failed badges in the theme colors', async () => {
  respond = () => Response.json([sent, failed, noRecipient]);
  await render('Admin');
  const rows = [...container.querySelectorAll('.log-records tbody tr')];
  assert.equal(rows.length, 3);
  assert.match(rows[0].textContent, /Sami Qasem.*sami@demo\.com.*You have a new performance evaluation.*Period evaluation.*Sent/);
  assert.match(rows[1].textContent, /Manager Demo.*Objectives submitted.*Failed/);
  assert.match(rows[2].textContent, /No recipient/);
  assert.ok(rows[0].querySelector('.badge.badge-success'));
  assert.ok(rows[1].querySelector('.badge.badge-danger'));
  assert.match(container.textContent, /ADMINISTRATION.*Email Log/);
  assert.match(container.textContent, /latest 3 emails/);
  // sidebar: Email Log sits right after Activity Log and is active
  const links = [...container.querySelectorAll('nav a[href^="/admin/"]')].map(a => a.getAttribute('href'));
  assert.equal(links[links.indexOf('/admin/activity-logs') + 1], '/admin/email-logs');
  assert.ok(container.querySelector('a.active[href="/admin/email-logs"]'));
  // read-only: the page only ever reads
  assert.ok(requests.some(u => u.pathname === '/api/email-logs'));
  assert.ok(requests.every(u => u.method === 'GET' || u.pathname === '/api/activity/service-opened'));
});

test('The details drawer shows the error of a failed email', async () => {
  respond = () => Response.json([sent, failed]);
  await render('Admin');
  await click('.log-records tbody tr:nth-child(2) .log-person');
  assert.match(container.textContent, /Email details/);
  assert.match(container.textContent, /SMTP failed during STARTTLS connection/);
  await click('.history-drawer-close');
  assert.doesNotMatch(container.textContent, /Email details/);
});

test('Empty log, error with retry, and non-admins are refused before any request', async () => {
  respond = () => Response.json([]);
  await render('Admin');
  assert.match(container.textContent, /No emails sent yet/);
  await act(() => root.unmount());
  respond = () => Response.json({ message: 'nope' }, { status: 403 });
  await render('Admin');
  assert.match(container.textContent, /do not have permission to view the email log/);
  respond = () => Response.json([sent]);
  await click('[role=alert] button');
  await act(async () => { await new Promise(resolve => setTimeout(resolve, 0)); });
  assert.match(container.textContent, /Sami Qasem/);
  await act(() => root.unmount());
  requests.length = 0;
  await render(null);
  assert.match(container.textContent, /Access denied/);
  assert.equal(requests.filter(u => u.pathname === '/api/email-logs').length, 0);
});

test('The API client rejects an unexpected shape', async () => {
  respond = () => Response.json({ items: [sent] });
  await assert.rejects(listEmailLogs(), /Unexpected email log response/);
  respond = () => Response.json([{ ...sent, status: 'Opened' }]);
  await assert.rejects(listEmailLogs(), /Unexpected email log response/);
});
