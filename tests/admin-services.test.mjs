import { test, before, after, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { createServer } from 'vite';

const dom = new JSDOM('<div id="root"></div>', { url: 'http://localhost/' });
Object.assign(globalThis, { window: dom.window, document: dom.window.document,
  IS_REACT_ACT_ENVIRONMENT: true, sessionStorage: dom.window.sessionStorage });
window.HTMLDialogElement.prototype.showModal = function () { this.open = true; };
window.HTMLDialogElement.prototype.close = function () { this.open = false; };
const { act, createElement: h, StrictMode } = await import('react');
const { createRoot } = await import('react-dom/client');
const { MemoryRouter } = await import('react-router-dom');
let vite, App, AuthContext, clearKeptState, root;
const original = globalThis.fetch;
const el = selector => document.querySelector(selector);
const text = () => document.body.textContent;
const click = selector => act(async () => el(selector).click());
const change = (selector, value) => act(async () => {
  const input = el(selector);
  Object.getOwnPropertyDescriptor(Object.getPrototypeOf(input), 'value').set.call(input, value);
  input.dispatchEvent(new window.Event(input.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true }));
});
before(async () => {
  vite = await createServer({ mode: 'test', server: { middlewareMode: true, hmr: false, watch: null }, optimizeDeps: { noDiscovery: true }, appType: 'custom' });
  ({ default: App } = await vite.ssrLoadModule('/src/App.jsx'));
  ({ AuthContext } = await vite.ssrLoadModule('/src/context/AuthContext.js'));
  ({ clearKeptState } = await vite.ssrLoadModule('/src/hooks/useKeptState.js'));
});
// each test starts like a fresh login: nothing kept from the previous page
afterEach(async () => { await act(() => root.unmount()); clearKeptState(); });
after(async () => { globalThis.fetch = original; await vite.close(); dom.window.close(); });

async function render({ role = 'Admin', empty = false, permissionStatus = 200, restrictionStatus = 200, availabilityStatus = 200,
  createStatus = 201, renameStatus = 200, deleteStatus = 204 } = {}) {
  const renameStatuses = Array.isArray(renameStatus) ? renameStatus : [renameStatus];
  let renameCount = 0;
  const services = empty ? [] : [
    { serviceId: 'Performance', name: 'Performance', displayName: 'Performance', isEnabled: true, restricted: true, selectedEmployeeCount: 1 },
    { serviceId: 'Timesheet', name: 'Timesheet', displayName: 'Timesheet', isEnabled: true, restricted: false, selectedEmployeeCount: 0 },
  ];
  const employees = ['A', 'B'].map((employeeCode, i) => ({ employeeCode, fullName: i ? 'Bob' : 'Alice', isActive: true,
    position: 'QA', allowedServices: [], services: services.map(service => ({ ...service,
      isSelected: service.name === 'Performance' && i === 0,
      hasAccess: service.name === 'Timesheet' || (service.name === 'Performance' && i === 0),
    })) }));
  const writes = [];
  globalThis.fetch = async (url, options) => {
    const path = new URL(url).pathname;
    const body = options.body && JSON.parse(options.body);
    // fetch() without a method is a GET (the sidebar reloads its service list after admin changes)
    if ((options.method ?? 'GET') !== 'GET') writes.push([options.method, path, body ?? null]);
    if (path === '/api/services') return Response.json([]);
    if (path === '/api/services/configured') return Response.json({ services: [] });
    if (path === '/api/admin/service-permissions' && options.method === 'GET')
      return Response.json({ services, configuredServices: [], catalogReady: true, employees }, { status: 200 });
    if (path === '/api/admin/services/availability') {
      if (availabilityStatus !== 200) return Response.json({ message: 'Invalid availability update' }, { status: availabilityStatus });
      const service = services.find(item => item.serviceId === body.serviceName);
      service.isEnabled = body.isEnabled;
      return Response.json(service);
    }
    if (path === '/api/admin/services/restriction') {
      if (restrictionStatus !== 200) return Response.json({ message: 'Invalid restriction update' }, { status: restrictionStatus });
      const service = services.find(item => item.serviceId === body.serviceName);
      service.restricted = body.restricted;
      return Response.json(service);
    }
    if (/^\/api\/admin\/services\/[^/]+\/name$/.test(path) && options.method === 'PUT') {
      const status = renameStatuses[Math.min(renameCount++, renameStatuses.length - 1)];
      if (status !== 200) return Response.json({ message: status === 409 ? 'A service with this name already exists.' : 'Invalid service name.' }, { status });
      const serviceId = decodeURIComponent(path.split('/').at(-2));
      const service = services.find(item => item.serviceId === serviceId);
      service.displayName = body.displayName;
      employees.forEach(employee => employee.services.filter(item => item.serviceId === serviceId).forEach(item => { item.displayName = body.displayName; }));
      return Response.json(service);
    }
    if (/^\/api\/admin\/services\/[^/]+$/.test(path) && options.method === 'DELETE') {
      if (deleteStatus !== 204) return Response.json({ message: 'Service could not be deleted.' }, { status: deleteStatus });
      const serviceId = decodeURIComponent(path.split('/').at(-1));
      const index = services.findIndex(item => item.serviceId === serviceId);
      if (index >= 0) services.splice(index, 1);
      return new Response(null, { status: 204 });
    }
    if (path.startsWith('/api/admin/service-permissions/') && options.method === 'PUT') {
      if (permissionStatus !== 200) return Response.json({ message: 'Invalid selection update' }, { status: permissionStatus });
      const employeeCode = path.split('/').at(-1);
      const employee = employees.find(item => item.employeeCode === employeeCode);
      const service = employee.services.find(item => item.serviceId === body.service);
      service.isSelected = body.isAllowed;
      service.hasAccess = employee.isActive && (!service.restricted || body.isAllowed);
      const catalogService = services.find(item => item.serviceId === body.service);
      catalogService.selectedEmployeeCount += body.isAllowed ? 1 : -1;
      return Response.json({ employeeCode, service: body.service, isSelected: body.isAllowed, hasAccess: service.hasAccess,
        selectedEmployeeCount: catalogService.selectedEmployeeCount });
    }
    if (path === '/api/admin/service-permissions' && options.method === 'POST') {
      if (createStatus !== 201) return Response.json({ message: 'Unable to create service' }, { status: createStatus });
      const service = { serviceId: body.name, name: body.name, displayName: body.name, isEnabled: true, restricted: true, selectedEmployeeCount: 0 };
      services.push(service);
      employees.forEach(employee => employee.services.push({ serviceId: body.name, name: body.name, displayName: body.name, restricted: true, isSelected: false, hasAccess: false }));
      return Response.json(service, { status: 201 });
    }
    return Response.json({});
  };
  root = createRoot(el('#root'));
  await act(async () => root.render(h(StrictMode, null, h(AuthContext.Provider, { value: { user: { role, fullName: 'Admin Test' } } },
    h(MemoryRouter, { initialEntries: ['/admin/services'] }, h(App))))));
  return writes;
}

test('renders dynamic service cards, opens/closes drawer and updates restriction without changing selections', async () => {
  const writes = await render();
  assert.equal(document.querySelectorAll('.service-tile').length, 2);
  assert.equal(el('.service-tile:first-child .service-tile-copy strong').textContent, 'Performance');
  assert.match(text(), /Open to everyone/);
  assert.equal(el('.service-tile[aria-pressed="true"]').textContent.includes('Performance'), true);
  assert.equal(el('.service-drawer').getAttribute('aria-hidden'), 'true');
  await click('.service-tile:nth-child(1)');
  assert.equal(el('.service-drawer').getAttribute('aria-label'), 'Performance settings');
  assert.equal(el('#drawer-title').textContent, 'Performance');
  assert.match(text(), /1selected employees/);
  assert.equal(el('tbody tr:first-child input[type=checkbox]').checked, true);
  await click('.drawer-close');
  assert.equal(el('.service-drawer').getAttribute('aria-hidden'), 'true');
  await click('.service-tile:nth-child(1)');
  await act(async () => document.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true })));
  assert.equal(el('.service-drawer').getAttribute('aria-hidden'), 'true');
  await click('.service-tile:nth-child(1)');
  await click('.service-switch-row input[role=switch]');
  assert.equal(el('.service-switch-row input[role=switch]').checked, false);
  assert.equal(el('tbody tr:nth-child(2) td:nth-child(5)').textContent, 'Allowed');
  assert.equal(writes.at(-1)[1], '/api/admin/services/restriction');
  assert.deepEqual(writes.at(-1)[2], { serviceName: 'Performance', restricted: false });
  assert.equal(writes.at(-1)[1].includes('Performance'), false);
  assert.equal(el('tbody tr:first-child input[type=checkbox]').checked, true);
});

test('switches services, filters effective access and automatically saves selection changes', async () => {
  const writes = await render();
  await click('.service-tile:nth-child(2)');
  assert.equal(el('#drawer-title').textContent, 'Timesheet');
  assert.equal([...document.querySelectorAll('tbody tr td:nth-child(5)')].every(cell => cell.textContent === 'Allowed'), true);
  await change('#employee-access', 'denied');
  assert.match(text(), /No matching employees/);
  await change('#employee-access', 'all');
  await change('[type=search]', 'Bob');
  await click('tbody input[type=checkbox]');
  assert.deepEqual(writes.at(-1), ['PUT', '/api/admin/service-permissions/B', { service: 'Timesheet', isAllowed: true }]);
  assert.equal(el('tbody tr td:nth-child(5)').textContent, 'Allowed');
  assert.match(el('.save-feedback').textContent, /Saved/);
  await change('[type=search]', '');
  await click('.service-tile:nth-child(1)');
  assert.equal(el('tbody tr:first-child input[type=checkbox]').checked, true);
});

test('restricted access follows selected employees and saves selection removal automatically', async () => {
  const writes = await render();
  await click('.service-tile:nth-child(1)');
  assert.equal(el('tbody tr:first-child td:nth-child(5)').textContent, 'Allowed');
  assert.equal(el('tbody tr:nth-child(2) td:nth-child(5)').textContent, 'Not allowed');
  await click('tbody tr:first-child input[type=checkbox]');
  assert.deepEqual(writes.at(-1), ['PUT', '/api/admin/service-permissions/A', { service: 'Performance', isAllowed: false }]);
  assert.equal(el('tbody tr:first-child td:nth-child(5)').textContent, 'Not allowed');
  assert.equal(el('tbody tr:first-child input[type=checkbox]').checked, false);
  await click('.service-switch-row input[role=switch]');
  assert.equal(el('.service-switch-row input[role=switch]').checked, false);
  assert.equal([...document.querySelectorAll('tbody tr td:nth-child(5)')].every(cell => cell.textContent === 'Allowed'), true);
  assert.equal(el('tbody tr:first-child input[type=checkbox]').checked, false);
  await click('.service-switch-row input[role=switch]');
  assert.equal(el('.service-switch-row input[role=switch]').checked, true);
  assert.equal(el('tbody tr:first-child td:nth-child(5)').textContent, 'Not allowed');
  assert.equal(el('tbody tr:nth-child(2) td:nth-child(5)').textContent, 'Not allowed');
});

test('adds a service and displays it immediately as selected', async () => {
  await render();
  await click('.service-card > header .btn');
  await change('#new-service-name', 'Travel');
  await click('dialog .admin-form-actions button:last-child');
  assert.equal(document.querySelectorAll('.service-tile').length, 3);
  assert.equal(el('.service-tile[aria-pressed="true"] .service-tile-copy strong').textContent, 'Travel');
  assert.equal(el('#drawer-title').textContent, 'Travel');
  assert.equal(el('.service-switch-row input[role=switch]').checked, true);
});

test('rolls back failed selection and restriction requests', async () => {
  await render({ permissionStatus: 400, restrictionStatus: 400 });
  await click('.service-tile:nth-child(1)');
  await click('tbody tr:nth-child(2) input[type=checkbox]');
  assert.equal(el('tbody tr:nth-child(2) input[type=checkbox]').checked, false);
  assert.ok(el('[role=alert]'));
  await click('.service-switch-row input[role=switch]');
  assert.equal(el('.service-switch-row input[role=switch]').checked, true);
  assert.ok(el('[role=alert]'));
});

test('renames display labels through the stable service ID and reports duplicate names', async () => {
  const writes = await render({ renameStatus: [200, 409] });
  await click('.service-tile:nth-child(1)');
  await click('.edit-name-button');
  await change('#service-display-name', 'Performance Plus');
  await click('.rename-form button[type=submit]');
  assert.deepEqual(writes.at(-1), ['PUT', '/api/admin/services/Performance/name', { displayName: 'Performance Plus' }]);
  assert.equal(el('.service-tile:first-child .service-tile-copy strong').textContent, 'Performance Plus');
  assert.equal(el('#drawer-title').textContent, 'Performance Plus');
  assert.match(el('#access-heading').textContent, /Performance Plus/);
  assert.equal(el('tbody input[type=checkbox]').getAttribute('aria-label'), 'Select Alice for Performance Plus');
  await click('tbody tr:first-child input[type=checkbox]');
  assert.deepEqual(writes.at(-1), ['PUT', '/api/admin/service-permissions/A', { service: 'Performance', isAllowed: false }]);

  await click('.edit-name-button');
  await change('#service-display-name', 'Duplicate');
  await click('.rename-form button[type=submit]');
  assert.match(el('.rename-form [role=alert]').textContent, /already exists/i);
  assert.equal(el('.service-tile:first-child .service-tile-copy strong').textContent, 'Performance Plus');
});

test('deletes custom services after confirmation, then refreshes the catalog', async () => {
  const writes = await render();
  await click('.service-card > header .btn');
  await change('#new-service-name', 'Travel');
  await click('dialog .admin-form-actions button:last-child');
  await click('.edit-name-button');
  await change('#service-display-name', 'Travel Operations');
  await click('.rename-form button[type=submit]');
  await click('.delete-service-button');
  assert.match(el('dialog').textContent, /Travel Operations/);
  assert.match(el('dialog').textContent, /historical activity data will be preserved/i);
  await click('dialog .admin-form-actions button:last-child');
  assert.deepEqual(writes.at(-1), ['DELETE', '/api/admin/services/Travel', null]);
  assert.equal(document.querySelectorAll('.service-tile').length, 2);
  assert.equal(el('.service-tile[aria-pressed="true"] .service-tile-copy strong').textContent, 'Performance');
});

test('protects built-in services using stable IDs and rolls back failed deletion', async () => {
  await render({ deleteStatus: 400 });
  await click('.service-tile:nth-child(1)');
  assert.match(el('.protected-service-note').textContent, /cannot be deleted/i);
  assert.equal(el('.delete-service-button'), null);
  await click('.service-card > header .btn');
  await change('#new-service-name', 'Travel');
  await click('dialog .admin-form-actions button:last-child');
  await click('.delete-service-button');
  await click('dialog .admin-form-actions button:last-child');
  assert.ok(el('dialog [role=alert]'));
  assert.equal(document.querySelectorAll('.service-tile').length, 3);
});

test('availability toggle saves immediately and uses the stable service ID', async () => {
  const writes = await render();
  await click('.service-tile:nth-child(1)');
  const toggles = document.querySelectorAll('.service-switch-row input[role=switch]');
  await act(async () => toggles[1].click());
  assert.deepEqual(writes.at(-1), ['PUT', '/api/admin/services/availability', { serviceName: 'Performance', isEnabled: false }]);
  assert.match(el('.service-tile:first-child').textContent, /Disabled/);
  assert.equal(el('.service-drawer .drawer-mode strong').textContent, 'Disabled');
});

test('failed availability changes roll back the toggle and effective status', async () => {
  await render({ availabilityStatus: 400 });
  await click('.service-tile:nth-child(1)');
  const toggles = document.querySelectorAll('.service-switch-row input[role=switch]');
  await act(async () => toggles[1].click());
  assert.equal(toggles[1].checked, true);
  assert.equal(el('.service-tile:first-child .service-state').textContent, 'Restricted');
  assert.ok(el('.service-page [role=alert]'));
});

test('empty catalog and non-admin access remain handled', async () => {
  await render({ empty: true });
  assert.match(text(), /No services available/);
  await act(() => root.unmount());
  await render({ role: null });
  assert.match(text(), /Access denied/);
  assert.equal(el('.service-page'), null);
});

test('service cards, drawer and employee table reflow across desktop, tablet and mobile', async () => {
  await render();
  await click('.service-tile:nth-child(1)');
  const { readFileSync } = await import('node:fs');
  const style = document.createElement('style');
  document.head.append(style);
  style.textContent = readFileSync(new URL('../src/pages/admin/services-management.css', import.meta.url), 'utf8');
  const currentRules = [...style.sheet.cssRules];
  // the drawer uses the Performance history drawer look: full height, soft background
  for (const [width, top] of [[1280, 0], [900, 0], [390, 0]]) {
    style.textContent = currentRules.map(rule => {
      if (!rule.media) return rule.cssText;
      const max = /max-width:\s*(\d+)px/.exec(rule.conditionText);
      return max && width <= Number(max[1]) ? [...rule.cssRules].map(item => item.cssText).join(' ') : '';
    }).join('\n');
    assert.equal(window.getComputedStyle(el('.service-drawer')).position, 'fixed');
    assert.equal(window.getComputedStyle(el('.service-drawer')).backgroundColor, 'rgb(247, 249, 253)');
    assert.equal(parseFloat(window.getComputedStyle(el('.service-drawer')).top), top);
    assert.equal(parseFloat(window.getComputedStyle(el('.service-drawer')).bottom), 0);
    assert.match(readFileSync(new URL('../src/pages/admin/services-management.css', import.meta.url), 'utf8'), /transition: transform 240ms ease,visibility 240ms/);
    assert.ok(document.querySelector('.employee-access'));
  }
  style.remove();
});
