// Optional browser suite: install playwright-core separately, then run with Node.
// Uses isolated profiles and mocked API responses only.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { createServer } from 'vite';

const require = createRequire(resolve(process.env.BROWSER_TEST_ROOT || '.', 'package.json'));
const { chromium } = require('playwright-core');
const server = await createServer({
  server: { host: '127.0.0.1', port: 0, open: false },
  define: { 'import.meta.env.VITE_API_URL': JSON.stringify('https://api.example.test') },
});
await server.listen();
const base = server.resolvedUrls.local[0];
const user = { id: 5, role: null, email: 'test@example.test', fullName: 'Test User', isManager: false, isActive: true };
const jwt = (jti, exp = Date.now()/1000 + 3600) =>
  'header.' + Buffer.from(JSON.stringify({ jti, exp })).toString('base64url') + '.signature';
const tokenKey = 'performance-hub.access-token';
const ownerKey = 'performance-hub.active-tab';
const home = page => page.locator('.home-welcome').waitFor();
const blocked = page => page.getByRole('heading', { name: 'Session Opened in Another Tab' }).waitFor();
const token = page => page.evaluate(key => sessionStorage.getItem(key), tokenKey);
const owner = page => page.evaluate(key => localStorage.getItem(key), ownerKey);
const browsers = [];
const revoked = new Set();
const logouts = [];
const requests = [];
async function profile(channel, id, options = {}) {
  const browser = await chromium.launch({ channel, headless: true });
  browsers.push(browser);
  return configure(await browser.newContext(options), id);
}
async function configure(context, id) {
  context.setDefaultTimeout(30000);
  let logins = 0;
  await context.route('https://api.example.test/api/**', async route => {
    const req = route.request();
    const path = new URL(req.url()).pathname;
    const bearer = req.headers().authorization?.slice(7);
    requests.push({ path, bearer });
    if (path === '/api/auth/login') return route.fulfill({ json: { user, token: jwt(logins++ ? id + '-new' : id, 2100000000) } });
    if (!bearer || revoked.has(bearer)) return route.fulfill({status:401});
    if (path === '/api/auth/logout') {
      logouts.push(bearer);
      revoked.add(bearer);
      return route.fulfill({ status:204 });
    }
    if (path === '/api/auth/me') return route.fulfill({ json: user });
    if (path === '/api/services') return route.fulfill({ json: [{name:'Timesheet'}] });
    if (path === '/api/services/configured') return route.fulfill({ json: { services: [] } });
    return route.fulfill({ json: [] });
  });
  return context;
}
async function open(context) {
  const page = await context.newPage();
  page.on('pageerror', e => console.error(e.message));
  await page.goto(base);
  return page;
}
async function login(page) {
  await page.locator('.login-slide').click();
  await page.locator('#email').fill(user.email);
  await page.locator('#password').fill('test-only');
  await page.locator('.login-submit').click();
  await home(page);
}
try {
  if (!process.env.RESTORE_ONLY) {
    const context = await profile('chrome','A');
    const a = await open(context);
    await login(a);
    const first = await token(a);
    assert.equal(first, jwt('A',2100000000));
    assert.equal(await a.locator('a[href="/performance"]').count(), 0);
    assert.ok(await a.locator('a[href="/timesheet"]').count());
    const firstOwner = await owner(a);
    const b = await open(context);
    await Promise.all([blocked(a), home(b)]);
    assert.notEqual(await owner(b), firstOwner);
    assert.equal(await token(a), first);
    assert.equal(await token(b), first);
    assert.ok(!await b.evaluate(() => JSON.stringify(localStorage).includes('.signature')));
    await a.bringToFront();
    await a.reload();
    await blocked(a);
    await home(b);
    console.log('PASS two tabs, blocked refresh, service filtering');
    const c = await open(context);
    await Promise.all([blocked(a),blocked(b),home(c)]);
    await c.reload();
    await home(c);
    assert.equal(await token(c), first);
    // window.open clones opener sessionStorage like Duplicate Tab.
    const popup = c.waitForEvent('popup');
    await c.evaluate(() => window.open(location.href, '_blank') && true);
    const d = await popup;
    await Promise.all([home(d),blocked(c)]);
    assert.equal(await token(d), first);
    await d.close();
    const replacement = await open(context);
    await home(replacement);
    assert.equal(await token(replacement), first);
    await replacement.close();
    await c.bringToFront();
    await blocked(c);
    await c.getByRole('button',{ name:'Use this tab' }).click();
    await home(c);
    console.log('PASS three tabs, active refresh, cloned storage, closure and manual recovery');
    const pair = await Promise.all([open(context),open(context)]);
    await blocked(c);
    await Promise.all(pair.map(p => p.locator('.home-welcome, .inactive-tab').waitFor()));
    const winner = await pair[0].locator('.home-welcome').count() ? 0 : 1;
    const active = pair[winner];
    await Promise.all([home(active),blocked(pair[1-winner])]);
    assert.equal(await token(active),first);
    assert.equal(logouts.length,0);
    console.log('PASS simultaneous opening, no implicit logout');
    const edge = await profile('msedge','B');
    const independent = await open(edge);
    await login(independent);
    await home(active);
    const delayed = Promise.withResolvers();
    await active.route('https://api.example.test/api/delayed', route => delayed.resolve(route));
    await active.evaluate(async () => {
      const { apiRequest } = await import('/src/api/client.js');
      window.delayedResponse = apiRequest('/api/delayed').catch(error => error.message);
    });
    const pending = await delayed.promise;
    await active.locator('.hub-user').click();
    await active.getByRole('button',{name:'Logout'}).click();
    await active.locator('.login-slide').waitFor();
    await a.waitForFunction(key => !sessionStorage.getItem(key),tokenKey);
    assert.deepEqual(logouts,[first]);
    assert.equal(await token(independent),jwt('B',2100000000));
    await independent.reload();
    await home(independent);
    console.log('PASS explicit logout, same-session cleanup and Chrome/Edge isolation');
    await login(active);
    await pending.fulfill({ status:401 });
    assert.match(await active.evaluate(() => window.delayedResponse), /expired/);
    await home(active);
    assert.equal(await token(active),jwt('A-new',2100000000));
    console.log('PASS stale protected 401 after a new login');
    revoked.add(await token(independent));
    await independent.reload();
    await independent.locator('.login-slide').waitFor();
    assert.equal(await token(independent), null);
    const expired = jwt('expired',1);
    await independent.evaluate(([key,value]) => {
      sessionStorage.setItem(key,value);
      localStorage.setItem('performance-hub.current-session','expired');
    },[tokenKey,expired]);
    await independent.reload();
    await independent.locator('.login-slide').waitFor();
    assert.equal(await token(independent), null);
    assert.ok(!requests.some(r=>r.bearer === expired));
    console.log('PASS revoked JWT 401 and local expiry');
    const restoredOwner = await open(context);
    await blocked(active);
    await active.goto('about:blank');
    await home(restoredOwner);
    await active.goBack();
    await blocked(active);
    await home(restoredOwner);
    console.log('PASS back navigation does not displace the newer owner');

    await context.close();
    await edge.close();
    await Promise.all(browsers.splice(0).map(browser => browser.close()));
    const mobile = await profile('chrome','mobile',{isMobile:true,viewport:{width:390,height:844}});
    const phone = await open(mobile);
    await login(phone);
    const next = await open(mobile);
    await Promise.all([blocked(phone),home(next)]);
    assert.equal(await phone.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    assert.equal(await token(next),jwt('mobile',2100000000));
    console.log('PASS mobile viewport and separate emulated device profile');

    await mobile.close();
    await browsers.pop().close();
  }
  const directory = await mkdtemp(resolve(tmpdir(), 'eservices-restore-'));
  const launch = () => chromium.launchPersistentContext(directory, {
    channel:'chrome', headless:true, args:['--restore-last-session'],
  });
  let persistent;
  try {
    persistent = await configure(await launch(),'restored');
    const original = await open(persistent);
    await login(original);
    const other = await open(persistent);
    await Promise.all([blocked(original),home(other)]);
    await persistent.close();
    persistent = await configure(await launch(),'restored');
    if (persistent.pages().length < 2) await persistent.waitForEvent('page');
    const tabs = persistent.pages().filter(page => page.url().startsWith(base));
    assert.equal(tabs.length,2);
    for (const tab of tabs) {
      await tab.bringToFront();
      await tab.locator('.home-welcome, .inactive-tab').waitFor();
    }
    const states = await Promise.all(tabs.map(tab => tab.locator('.home-welcome').count()));
    assert.equal(states[0]+states[1],1);
    assert.equal(await token(tabs[states.indexOf(1)]),jwt('restored',2100000000));
    console.log('PASS Chrome restart with two restored tabs');
  } finally {
    await persistent?.close();
    await rm(directory, {recursive:true,force:true,maxRetries:3});
  }
} finally {
  await Promise.all(browsers.map(b => b.close()));
  await server.close();
}
