import { test, before, after, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { createServer } from 'vite';

const dom = new JSDOM('<div id="root"></div>', {url:'http://localhost/'});
Object.assign(globalThis, { window: dom.window, document: dom.window.document,
  IS_REACT_ACT_ENVIRONMENT: true, sessionStorage: dom.window.sessionStorage });
window.HTMLDialogElement.prototype.showModal = function () { this.open = true; };
window.HTMLDialogElement.prototype.close = function () { this.open = false; };
const {act, createElement: h, StrictMode} = await import('react');
const {createRoot} = await import('react-dom/client');
const {MemoryRouter} = await import('react-router-dom');
let vite, App, AuthContext, root;
const original = globalThis.fetch;
const el = selector => document.querySelector(selector);
const text = () => document.body.textContent;
const click = selector => act(async () => el(selector).click());
const change = (selector, value) => act(async () => {
  const input = el(selector);
  Object.getOwnPropertyDescriptor(Object.getPrototypeOf(input),'value').set.call(input,value);
  input.dispatchEvent(new window.Event(input.tagName === 'SELECT' ? 'change' : 'input',{bubbles:true}));
});
before(async () => {
  vite = await createServer({server:{middlewareMode:true,hmr:false,watch:null},optimizeDeps:{noDiscovery:true},appType:'custom'});
  ({default: App} = await vite.ssrLoadModule('/src/App.jsx'));
  ({AuthContext} = await vite.ssrLoadModule('/src/context/AuthContext.js'));
});
afterEach(async () => { await act(() => root.unmount()); });
after(async () => { globalThis.fetch = original; await vite.close(); dom.window.close(); });

async function render({role='Admin', status=200, empty=false, putStatus=200}={}) {
  const services = empty ? [] : [{name:'Performance',isEnabled:true},{name:'Timesheet',isEnabled:false}];
  const employees = ['A','B'].map((employeeCode,i) => ({employeeCode,fullName:i?'Bob':'Alice',isActive:true,
    position:'QA',allowedServices:i?[]:['Performance']}));
  const writes = [];
  globalThis.fetch = async (url,options) => {
    const path = new URL(url).pathname;
    const body = options.body && JSON.parse(options.body);
    if (body) writes.push([options.method,path,body]);
    if (path === '/api/admin/services/availability') {
      if (putStatus !== 200) return Response.json({message:'Invalid update'},{status:putStatus});
      services.find(item => item.name === body.serviceName).isEnabled = body.isEnabled;
      return Response.json({});
    }
    if (path === '/api/admin/services') return Response.json({services},{status});
    if (path === '/api/admin/service-permissions' && !body) return Response.json({
      services:services.map(s=>s.name),configuredServices:[],catalogReady:true,employees});
    if (options.method === 'POST') {
      services.push({name:body.name,isEnabled:true});
      return Response.json({name:body.name,isOperational:false},{status:201});
    }
    return Response.json({});
  };
  root = createRoot(el('#root'));
  await act(async () => root.render(h(StrictMode,null,h(AuthContext.Provider,{value:{user:{role,fullName:'Admin Test'},token:'test'}},
    h(MemoryRouter,{initialEntries:['/admin/services']},h(App))))));
  return writes;
}

test('restrict, cancel and enable refresh global status without writing employee permissions', async () => {
  const writes = await render();
  const states = () => [...document.querySelectorAll('input[type=checkbox]')].map(input => input.checked);
  assert.deepEqual(states(),[true,false]);
  await click('.svc-restrict');
  await click('dialog .admin-form-actions button');
  assert.equal(writes.length,0);
  for (const isEnabled of [false,true]) {
    await click('.service-global button');
    await act(async () => {
      const confirm = el('dialog .admin-form-actions button:last-child');
      confirm.click(); confirm.click();
    });
    assert.equal(el('.service-global .svc-pill').textContent,isEnabled?'Enabled':'Restricted');
    assert.deepEqual(states(),[true,false]);
    assert.deepEqual(writes.at(-1),['PUT','/api/admin/services/availability',{serviceName:'Performance',isEnabled}]);
  }
  assert.equal(writes.length,2);
});

test('selection, employee search, access filter, individual save and catalog creation', async () => {
  const writes = await render();
  await change('#admin-service','Timesheet');
  assert.match(text(),/Enable Service/);
  await change('#admin-service','Performance');
  await change('#employee-access','denied');
  assert.equal(el('tbody strong').textContent,'Bob');
  await change('[type=search]','Alice');
  assert.match(text(),/No matching employees/);
  await change('[type=search]','B');
  await click('[type=checkbox]');
  assert.equal(el('#admin-service').disabled,true);
  await click('form .admin-form-actions button:last-child');
  assert.deepEqual(writes[0],['PUT','/api/admin/service-permissions/B',{service:'Performance',isAllowed:true}]);
  await click('.service-card header button');
  await change('#new-service-name','Travel');
  await click('dialog .admin-form-actions button:last-child');
  assert.deepEqual(writes[1],['POST','/api/admin/service-permissions',{name:'Travel'}]);
  assert.equal(el('#admin-service').value,'Travel');
  assert.equal(el('.service-global .svc-pill').textContent,'Enabled');
  assert.equal(el('[type=search]').value,'');
});

test('missing availability does not invent a status or block individual permissions',async()=>{
  await render({status:404});
  assert.match(text(),/Global availability is unavailable/);
  assert.equal(el('.service-global button'),null);
  assert.ok(el('tbody'));
});
test('empty catalog',async()=>{ await render({empty:true}); assert.match(text(),/No services available/); });
test('non-admin is denied',async()=>{ await render({role:null}); assert.match(text(),/Access denied/); assert.equal(el('.service-page'),null); });
for (const status of [400,403,404]) test('failed availability update ' + status,async()=>{
  await render({putStatus:status});
  await click('.svc-restrict');
  await click('dialog .admin-form-actions button:last-child');
  assert.ok(el('[role=alert]'));
  assert.equal(el('.service-global .svc-pill').textContent,'Enabled');
});

test('service controls reflow at desktop, tablet and mobile breakpoints', async () => {
  await render();
  const {readFileSync} = await import('node:fs');
  const source = readFileSync(new URL('../src/pages/admin/services-management.css',import.meta.url),'utf8');
  const style = document.createElement('style');
  document.head.append(style);
  style.textContent = source;
  const rules = [...style.sheet.cssRules];
  for (const [width,columns] of [[1673,3],[900,2],[390,1]]) {
    // jsdom has no layout engine. Evaluate the stylesheet's max-width queries explicitly.
    style.textContent = rules.map(rule => {
      if (!rule.media) return rule.cssText;
      const max = /max-width:\s*(\d+)px/.exec(rule.conditionText);
      return max && width <= Number(max[1]) ? [...rule.cssRules].map(r => r.cssText).join(' ') : '';
    }).join('\n');
    const computed = selector => window.getComputedStyle(el(selector));
    assert.equal(computed('.service-controls').gridTemplateColumns.split(' ').length,columns);
    assert.equal(parseFloat(computed('.admin-table-wrap').maxHeight),window.innerHeight * 65 / 100);
    if (width < 760) assert.equal(computed('.service-card header').flexWrap,'wrap');
  }
  style.remove();
});
