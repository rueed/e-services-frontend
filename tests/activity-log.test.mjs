import { encryptedFetch, withCryptoUpdates } from './encryptedFetch.mjs';
﻿import { test, mock, before, after, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { createServer } from 'vite';
import { activityQuery, listActivities, serviceOpened } from '../src/api/activityLogApi.js';
import { resolveFilters, localTime, emptyFilters, safeText } from '../src/pages/admin/activityLog.js';

const dom = new JSDOM('<div id="root"></div>', { url: 'http://localhost/' });
const originalFetch = globalThis.fetch;
Object.assign(globalThis, { window: dom.window, document: dom.window.document,
  IS_REACT_ACT_ENVIRONMENT: true, sessionStorage: dom.window.sessionStorage });
const { act: reactAct, createElement: h, StrictMode } = await import('react');
const act = withCryptoUpdates(reactAct, mock);
const { createRoot } = await import('react-dom/client');
const { MemoryRouter, useNavigate } = await import('react-router-dom');
const container = document.getElementById('root');
let vite, App, AuthContext, ServiceEntry, ServicePage, root, navigate;
const requests = [];
const record = {
  id: 45, userId: 7, employeeName: 'اختبار Test', employeeCode: 'E42', sessionId: 'private-session',
  activityType: 'Service Opened', serviceName: 'Timesheet', occurredAt: '2026-12-14T09:12:33.0000000',
  result: 'Success', details: null, attemptedIdentifierMasked: null,
};
const auditRecord = { id: 61, performedByName: 'Admin Person', performedByEmployeeCode: 'E01', action: 'Service Restricted',
  entityType: 'Service', entityId: 'Travel', entityName: 'Travel Requests', occurredAt: '2026-12-14T09:12:33Z', result: 'Success',
  details: 'Restriction changed', oldValues: { Restricted: false, secret: 'hidden' }, newValues: { Restricted: true, HasAccess: false } };
const envelope = (records, totalRecords = records.length, currentPage = 1) => ({
  records, totalRecords, currentPage, pageSize: 25, totalPages: Math.ceil(totalRecords / 25),
});
let respond;
before(async () => {
  process.env.VITE_API_URL = 'http://localhost';
  vite = await createServer({ mode: 'test', server: { middlewareMode: true, hmr: false, watch: null }, optimizeDeps: { noDiscovery: true }, appType: 'custom' });
  ({ default: App } = await vite.ssrLoadModule('/src/App.jsx'));
  ({ AuthContext } = await vite.ssrLoadModule('/src/context/AuthContext.js'));
  ({ default: ServiceEntry, ServicePage } = await vite.ssrLoadModule('/src/components/ServiceEntry.jsx'));
  globalThis.fetch = encryptedFetch(async (url, options) => {
    const u = new URL(url);
    requests.push({ url: u, options });
    if (u.pathname === '/api/users') return Response.json([{ employeeCode: 'E42', fullName: record.employeeName }]);
    if (u.pathname === '/api/admin/service-permissions') return Response.json({ services: ['Timesheet'], configuredServices: ['Custom'], employees: [] });
    if (u.pathname === '/api/services') return Response.json([{name:'Performance'},{name:'Timesheet'}]);
    if (u.pathname === '/api/activity/service-opened') return new Response(null,{status:204});
    if (u.pathname === '/api/admin/activity-logs/export') return new Response('\ufeffاختبار,Test', {headers:{'Content-Type':'text/csv; charset=utf-8'}});
    if (u.pathname === '/api/admin/audit-logs/61') return Response.json(auditRecord);
    if (u.pathname === '/api/admin/audit-logs') return Response.json({ page:Number(u.searchParams.get('page') || 1), pageSize:Number(u.searchParams.get('pageSize') || 25), totalCount:1, items:[auditRecord] });
    if (u.pathname === '/api/admin/activity-logs') return respond(u);
    throw new Error('Unexpected request ' + u.pathname);
  });
});
afterEach(async () => {
  if (root) await act(() => root.unmount());
  root = null;
  requests.length = 0;
});
after(async () => { globalThis.fetch = originalFetch; await vite?.close(); dom.window.close(); });

function RouterControl() { navigate = useNavigate(); return null; }
async function render(role, content = h(App), path = '/admin/activity-logs') {
  if (!root) root = createRoot(container);
  const value = { user: { fullName: 'Test User', role } };
  await act(async () => root.render(h(StrictMode, null, h(AuthContext.Provider,{value},
    h(MemoryRouter, {initialEntries:[path]}, h(RouterControl), content)))));
}
const click = async selector => act(async () => {
  const element = container.querySelector(selector);
  assert.ok(element, selector);
  element.click();
});
const logs = () => requests.filter(r => r.url.pathname === '/api/admin/activity-logs');

test('Admin renders empty activity page; non-admin route rejects before fetching', async () => {
  respond = () => Response.json(envelope([]));
  await render('Admin');
  assert.match(container.textContent,/No activities recorded/);
  assert.ok(container.querySelector('a.active[href="/admin/activity-logs"]'));
  await act(() => root.unmount());
  root = null;
  requests.length = 0;
  await render(null);
  assert.match(container.textContent,/Access denied/);
  assert.equal(requests.length,0);
});

test('Activity Log tabs preserve User Activity and show dynamic Audit Trail details', async () => {
  respond = () => Response.json(envelope([]));
  await render('Admin');
  assert.ok(container.querySelector('[role=tab][aria-selected=true]'));
  assert.match(container.textContent,/User Activity/);
  await click('[role=tab]:nth-child(2)');
  assert.match(container.textContent,/Admin Person/);
  assert.match(container.textContent,/Service Restricted/);
  await click('.audit-table td button');
  assert.match(container.textContent,/Before \/ After/);
  assert.match(container.textContent,/false/);
  assert.match(container.textContent,/true/);
  assert.doesNotMatch(container.textContent,/hidden/);
  await click('.audit-close');
  assert.match(container.textContent,/matching records/);
  await click('[role=tab]:first-child');
  assert.match(container.textContent,/No activities recorded yet/);
});

test('renders actual envelope fields, paginates on server, applies and resets filters, downloads full CSV', async t => {
  respond = url => Response.json(url.searchParams.has('employeeCode') ? envelope([]) :
    envelope([record],26,Number(url.searchParams.get('page'))));
  await render('Admin');
  assert.match(container.textContent,/اختبار Test/);
  assert.match(container.textContent,/12:12:33 PM/);
  assert.doesNotMatch(container.textContent,/private-session/);
  assert.equal(logs().at(-1).options.headers.Authorization,undefined);
  await click('[aria-label="Next page"]');
  assert.equal(logs().at(-1).url.search,'?page=2&pageSize=25');
  assert.match(container.textContent,/Page 2 of 2/);
  await act(async () => {
    const input = container.querySelector('[name=employee]');
    Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value').set.call(input,record.employeeName);
    input.dispatchEvent(new window.Event('input',{ bubbles:true }));
  });
  await click('.log-apply .btn');
  assert.equal(logs().at(-1).url.search,'?employeeCode=E42&page=1&pageSize=25');
  assert.match(container.textContent,/No activities match/);
  let blob, filename;
  t.mock.method(URL,'createObjectURL', value => { blob = value; return 'blob:test'; });
  t.mock.method(window.HTMLAnchorElement.prototype,'click',function () { filename = this.download; });
  await click('.log-heading button');
  assert.equal(requests.at(-1).url.search,'?employeeCode=E42');
  assert.equal(requests.at(-1).url.pathname,'/api/admin/activity-logs/export');
  assert.equal(filename,'activity-logs.csv');
  assert.equal(await blob.text(),'اختبار,Test');
  await click('.log-reset');
  assert.equal(logs().at(-1).url.search,'?page=1&pageSize=25');
});

test('403, malformed responses and retry do not leak server messages', async () => {
  respond = () => new Response('token: private',{status:403});
  await render('Admin');
  assert.match(container.textContent,/do not have permission/);
  assert.doesNotMatch(container.textContent,/private/);
  respond = () => Response.json({items:[]});
  await assert.rejects(listActivities({},1), /unexpected/i);
  respond = () => Response.json(envelope([]));
  await click('.log-state button');
  assert.match(container.textContent,/No activities recorded/);
});

test('query whitelist, limits, dates, ambiguity and redaction', () => {
  assert.equal(activityQuery({result:'Denied',activityType:'Access Denied',serviceName:'A & B',fromDate:'2026-12-01',toDate:'2026-12-02',extra:'x'},0,500),
    '?activityType=Access+Denied&serviceName=A+%26+B&result=Denied&fromDate=2026-12-01&toDate=2026-12-02&page=1&pageSize=100');
  assert.throws(() => resolveFilters({...emptyFilters,employee:'Alex'},['A','B'].map(employeeCode => ({employeeCode,fullName:'Alex'}))),/Multiple/);
  assert.throws(() => resolveFilters({...emptyFilters,fromDate:'2026-02-03',toDate:'2026-01-01'},[]),/From Date/);
  assert.equal(localTime('2026-12-14T22:00:00Z'),'Dec 15, 2026 01:00:00 AM');
  assert.equal(safeText('password: hidden'),'[Redacted]');
});

test('service entry sends exactly one POST per mount under StrictMode including configured names', async () => {
  const entry = () => h(ServiceEntry,{name:'Custom'}, h(ServicePage,null,'Custom'));
  await render(null,entry());
  await render(null,entry());
  assert.equal(requests.length,1);
  assert.equal(requests[0].options.method,'POST');
  assert.deepEqual(JSON.parse(requests[0].options.body),{serviceName:'Custom'});
  await render(null,h('div'));
  await render(null,entry());
  assert.equal(requests.length,2);
  assert.equal(await serviceOpened('Timesheet'),null);
});

test('Performance internal navigation does not duplicate entry', async () => {
  respond = () => Response.json(envelope([]));
  await render('Admin',h(App),'/performance/objectives');
  const entries = () => requests.filter(r => r.url.pathname === '/api/activity/service-opened');
  assert.equal(entries().length,1);
  await act(async () => navigate('/performance/evaluations'));
  assert.equal(entries().length,1);
  await act(async () => navigate('/admin/activity-logs'));
  await act(async () => navigate('/performance/objectives'));
  assert.equal(entries().length,2);
});

test('denied manager route does not record entry, then an allowed Timesheet page records once', async () => {
  await render(null,h(App),'/timesheet/employees');
  const entries = () => requests.filter(r => r.url.pathname === '/api/activity/service-opened');
  assert.match(container.textContent,/Access denied/);
  assert.equal(entries().length,0);
  await act(async () => navigate('/timesheet'));
  assert.equal(entries().length,1);
  assert.deepEqual(JSON.parse(entries()[0].options.body), {serviceName:'Timesheet'});
});
