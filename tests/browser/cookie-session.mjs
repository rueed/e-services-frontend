// Run with Node and playwright-core installed under BROWSER_TEST_ROOT.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { createServer } from 'vite';

const require = createRequire(resolve(process.env.BROWSER_TEST_ROOT || '.', 'package.json'));
const { chromium } = require('playwright-core');
const sessions = new Map();
const groups = new Map();
let sequence = 0;
let groupSequence = 0;
let groupBootstraps = 0;
let logoutRequests = 0;
let successfulLogouts = 0;
let failLogout = false;

function cookies(req) {
  return Object.fromEntries((req.headers.cookie || '').split(';').map(part => part.trim()).filter(Boolean)
    .map(part => { const index = part.indexOf('='); return [part.slice(0, index), decodeURIComponent(part.slice(index + 1))]; }));
}
function cookie(name, value, extra = '') { return `${name}=${encodeURIComponent(value)}; Path=/; HttpOnly; SameSite=Strict${extra}`; }
function send(res, status, data) {
  if (status === 204) { res.writeHead(status); res.end(); return; }
  res.writeHead(status, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(data));
}
async function body(req) {
  let value = '';
  for await (const chunk of req) value += chunk;
  return value ? JSON.parse(value) : {};
}

async function mockApi(req, res) {
  if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) assert.equal(req.headers['x-csrf'], '1');
  assert.equal(req.headers.authorization, undefined);
  const browserCookies = cookies(req);
  const groupId = browserCookies['browser-group'];
  if (req.method === 'POST' && req.url === '/auth/browser-session-group') {
    groupBootstraps++;
    if (!groups.has(groupId) || groups.get(groupId).revoked) {
      const next = String(++groupSequence);
      groups.set(next, { sessions: new Set(), revoked: false });
      res.setHeader('Set-Cookie', cookie('browser-group', next));
    }
    return send(res, 204);
  }
  if (req.method === 'POST' && req.url === '/auth/login') {
    const { email, password } = await body(req);
    if (password !== 'test-only') return send(res, 401, { message: 'bad credentials' });
    if (!groups.has(groupId) || groups.get(groupId).revoked) return send(res, 401, { message: 'group missing' });
    const sessionId = String(++sequence);
    const user = { id: sequence, employeeCode: `E${sequence}`, fullName: email.split('@')[0], displayName: email.split('@')[0],
      email, role: null, isManager: false, isActive: true };
    sessions.set(sessionId, { user, groupId });
    groups.get(groupId).sessions.add(sessionId);
    res.setHeader('Set-Cookie', cookie('sid-' + sessionId, sessionId));
    return send(res, 200, { sessionId, user });
  }

  const selected = req.headers['x-session-id'];
  const current = sessions.get(selected);
  const group = groups.get(groupId);
  const hasSessionCookie = browserCookies['sid-' + selected] === selected;
  if (!current || !group || group.revoked || current.groupId !== groupId || !hasSessionCookie) return send(res, 401, { message: 'session invalid' });

  if (req.method === 'GET' && req.url === '/auth/me') {
    res.setHeader('X-Session-Id', selected);
    return send(res, 200, current.user);
  }
  if (req.method === 'POST' && req.url === '/auth/logout') {
    logoutRequests++;
    if (failLogout) return send(res, 500, { message: 'logout failed' });
    group.revoked = true;
    const headers = [];
    for (const id of group.sessions) {
      sessions.delete(id);
      headers.push(cookie('sid-' + id, '', '; Max-Age=0'));
    }
    group.sessions.clear();
    headers.push(cookie('browser-group', '', '; Max-Age=0'));
    res.setHeader('Set-Cookie', headers);
    successfulLogouts++;
    return send(res, 204);
  }
  if (req.method === 'GET' && req.url === '/services/configured') return send(res, 200, { services: [] });
  if (req.method === 'GET' && req.url === '/services') return send(res, 200, []);
  return send(res, 200, {});
}

const server = await createServer({
  mode: 'test',
  cacheDir: 'node_modules/.vite-browser-group-tests',
  plugins: [{ name: 'mock-api', configureServer(vite) { vite.middlewares.use('/mock/api', mockApi); } }],
  server: { host: '127.0.0.1', port: 0, open: false },
  define: { 'import.meta.env.VITE_API_URL': JSON.stringify('/mock') },
});
await server.listen();
const base = server.resolvedUrls.local[0];
const home = (page, name) => page.locator('.home-welcome').filter({ hasText: name }).waitFor();
const guest = page => page.locator('.login-slide').waitFor();
async function open(context) {
  const page = await context.newPage();
  page.on('pageerror', error => console.error(error.message));
  await page.goto(base);
  return page;
}
async function login(page, name, password = 'test-only') {
  if (await page.locator('#email').isHidden()) await page.locator('.login-slide').click();
  await page.locator('#email').fill(name + '@example.test');
  await page.locator('#password').fill(password);
  await page.locator('.login-submit').click();
  if (password === 'test-only') await home(page, name);
  else await page.getByText(/email or password is incorrect/i).waitFor();
}
async function logout(page) {
  await page.locator('.hub-user').click();
  await page.getByRole('button', { name: 'Logout' }).click();
}

let browser;
try {
  browser = await chromium.launch({ channel: 'chrome' });
  const context = await browser.newContext();
  context.setDefaultTimeout(45000);
  const a = await open(context);
  const b = await open(context);
  await Promise.all([guest(a), guest(b)]);
  const bootstrapStart = groupBootstraps;
  await Promise.all([login(a, 'Alice'), login(b, 'Bob')]);
  const aliceId = await a.evaluate(() => sessionStorage.getItem('performance-hub.tab-session-id'));
  const bobId = await b.evaluate(() => sessionStorage.getItem('performance-hub.tab-session-id'));
  assert.ok(aliceId && bobId && aliceId !== bobId);
  assert.equal(sessions.get(aliceId).groupId, sessions.get(bobId).groupId);
  assert.equal(groupBootstraps - bootstrapStart, 2);

  const duplicatePromise = a.waitForEvent('popup');
  await a.evaluate(() => window.open(location.href));
  const duplicate = await duplicatePromise;
  await home(duplicate, 'Alice');
  assert.equal(await duplicate.evaluate(() => sessionStorage.getItem('performance-hub.tab-session-id')), aliceId);
  const fresh = await open(context);
  await guest(fresh);
  assert.equal(await fresh.evaluate(() => sessionStorage.getItem('performance-hub.tab-session-id')), null);

  await Promise.all([a.reload(), b.reload(), duplicate.reload()]);
  await Promise.all([home(a, 'Alice'), home(b, 'Bob'), home(duplicate, 'Alice')]);
  await login(fresh, 'Wrong', 'wrong');
  await Promise.all([home(a, 'Alice'), home(b, 'Bob'), home(duplicate, 'Alice')]);
  const otherContext = await browser.newContext();
  const other = await open(otherContext);
  await guest(other);
  await login(other, 'Other');
  assert.notEqual(sessions.get(await other.evaluate(() => sessionStorage.getItem('performance-hub.tab-session-id'))).groupId,
    sessions.get(aliceId).groupId);
  console.log('PASS isolated tab identities, duplicate-tab selector copy, fresh-tab login and refresh restoration');

  await b.evaluate(async () => {
    const { adminRequest } = await import('/src/api/adminRequest.js');
    await Promise.all(Array.from({ length: 5 }, () => adminRequest('services')));
    const { reportUnauthorized } = await import('/src/auth/session.js');
    reportUnauthorized('stale-session-id');
  });
  await home(b, 'Bob');
  failLogout = true;
  await logout(a);
  await guest(a);
  await a.getByText(/temporarily unavailable/i).waitFor();
  await Promise.all([home(b, 'Bob'), home(duplicate, 'Alice')]);
  failLogout = false;
  await login(a, 'Carol');
  const oldGroupId = sessions.get(await a.evaluate(() => sessionStorage.getItem('performance-hub.tab-session-id'))).groupId;
  await logout(a);
  await guest(a);
  await Promise.all([home(b, 'Bob'), home(duplicate, 'Alice')]);
  await b.evaluate(async () => {
    const { adminRequest } = await import('/src/api/adminRequest.js');
    await adminRequest('services').catch(() => {});
  });
  await guest(b);
  await duplicate.evaluate(() => sessionStorage.setItem('performance-hub.tab-session-id', '1'));
  await duplicate.reload();
  await guest(duplicate);
  await fresh.reload();
  await guest(fresh);
  await other.reload();
  await home(other, 'Other');
  assert.equal(successfulLogouts, 1);
  assert.equal(logoutRequests, 2);
  console.log('PASS immediate initiating-tab logout, group-wide revocation, no duplicate logout and isolated browser');

  await login(a, 'Dave');
  const newGroupId = sessions.get(await a.evaluate(() => sessionStorage.getItem('performance-hub.tab-session-id'))).groupId;
  assert.notEqual(newGroupId, oldGroupId);
  console.log('PASS fresh browser group after logout and no invalid-selector account fallback');
} finally {
  await browser?.close();
  await server.close();
}
