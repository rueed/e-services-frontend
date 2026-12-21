import { encryptedFetch } from './encryptedFetch.mjs';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { auditActions, auditQuery, getAuditLog, listAuditLogs } from '../src/api/auditLogsApi.js';

process.env.VITE_API_URL = 'https://example.test';
const { getSelectedSessionId, setSelectedSessionId } = await import('../src/auth/session.js');

function storage() {
  const values = new Map();
  return { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value), removeItem: key => values.delete(key) };
}
function mockWindow(t) {
  const old = Object.getOwnPropertyDescriptor(globalThis, 'window');
  Object.defineProperty(globalThis, 'window', { configurable: true, value: { sessionStorage: storage(), localStorage: storage() } });
  t.after(() => old ? Object.defineProperty(globalThis, 'window', old) : delete globalThis.window);
}
const item = { id: 42, performedByEmployeeCode: 'E007', performedByName: 'Admin', action: 'Service Updated',
  entityType: 'Service', entityId: 'svc-id', entityName: 'Travel', oldValues: { restricted: true }, newValues: { restricted: false },
  occurredAt: '2026-12-20T12:00:00Z', result: 'Success', details: null };

test('audit query whitelists supported filters and applies page size bounds', () => {
  assert.equal(auditQuery({ page: 0, pageSize: 500, search: '  Admin  ', action: 'Department Created', entityType: 'Department', fromDate: '2026-01-01', toDate: '2026-12-31', ignored: 'x' }),
    '?page=1&pageSize=100&search=Admin&action=Department+Created&entityType=Department&fromDate=2026-01-01&toDate=2026-12-31');
  assert.equal(auditQuery({ action: 'unknown', entityType: 'Role' }), '?page=1&pageSize=25');
  assert.ok(auditActions.includes('Employee Access Revoked'));
});

test('audit list and details use the authenticated tab session through the shared admin client', async t => {
  mockWindow(t);
  setSelectedSessionId('tab-session');
  const calls = [];
  t.mock.method(globalThis, 'fetch', encryptedFetch(async (url, options) => {
    calls.push({ url: String(url), options });
    return String(url).includes('?') ? Response.json({ page: 1, pageSize: 25, totalCount: 1, items: [item] }) : Response.json(item);
  }));
  const list = await listAuditLogs({ search: 'Travel', page: 1, pageSize: 25 });
  assert.equal(list.items[0].entityName, 'Travel');
  assert.equal((await getAuditLog(42)).id, 42);
  assert.match(calls[0].url, /\/api\/admin\/audit-logs\?page=1&pageSize=25&search=Travel$/);
  assert.match(calls[1].url, /\/api\/admin\/audit-logs\/42$/);
  assert.ok(calls.every(({ options }) => options.credentials === 'include' && options.headers['X-Session-Id'] === 'tab-session'));
  assert.ok(calls.every(({ options }) => options.headers.Authorization === undefined));
  assert.equal(getSelectedSessionId(), 'tab-session');
});

test('audit list rejects malformed envelopes and details reject nonnumeric IDs', async t => {
  mockWindow(t);
  t.mock.method(globalThis, 'fetch', encryptedFetch(async () => Response.json({ items: [], page: 1, pageSize: 25, totalCount: -1 })));
  await assert.rejects(listAuditLogs(), /Unexpected audit log response/);
  await assert.rejects(getAuditLog('../secret'), /Invalid audit record ID/);
});
