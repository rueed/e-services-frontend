import { encryptedFetch } from './encryptedFetch.mjs';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { listAdministrators } from '../src/api/administratorsApi.js';
import { getCurrentUser, loginRequest } from '../src/api/authApi.js';
import { createEmployee, deleteEmployee, setEmployeeStatus, updateEmployee } from '../src/api/usersApi.js';
import { accountRoleLabel, isAdmin } from '../src/auth/access.js';

process.env.VITE_API_URL = 'https://example.test';

const employee = {
  id: 42,
  fullName: 'Example Employee',
  email: 'employee@example.test',
  role: null,
  isActive: true,
  isManager: false,
};

test('only Admin has administrative access; manager status is independent', () => {
  assert.equal(isAdmin(employee), false);
  assert.equal(accountRoleLabel(employee), 'Employee');
  assert.equal(isAdmin({ ...employee, isManager: true }), false);
  assert.equal(accountRoleLabel({ ...employee, isManager: true }), 'Manager');

  const admin = { ...employee, role: 'Admin' };
  assert.equal(isAdmin(admin), true);
  assert.equal(accountRoleLabel(admin), 'Admin');
  assert.equal(isAdmin({ ...admin, isManager: true }), true);
  assert.equal(accountRoleLabel({ ...admin, isManager: true }), 'Admin · Manager');
});

test('login and session restoration accept nullable roles without a permissions list', async t => {
  const adminManager = { ...employee, role: 'Admin', isManager: true };
  t.mock.method(globalThis, 'fetch', encryptedFetch(async url => Response.json(
    url.endsWith('/login') ? { sessionId: 'employee-session', user: employee } : adminManager,
    { headers: { 'X-Session-Id': 'current' } },
  )));
  assert.deepEqual(await loginRequest(employee.email, 'password'), { sessionId: 'employee-session', user: employee });
  assert.deepEqual(await getCurrentUser('current'), { user: adminManager, sessionId: 'current' });
});

const employeeForm = {
  ...employee,
  employeeCode: 'E42',
  position: 'Analyst',
  departmentId: '3',
  managerCode: 'E21',
};

test('create and edit send the selected role; editing leaves account status alone', async t => {
  const requests = [];
  t.mock.method(globalThis, 'fetch', encryptedFetch(async (url, options) => {
    assert.equal(options.headers.Authorization, undefined);
    assert.equal(options.credentials, 'include');
    const body = JSON.parse(options.body);
    requests.push({ url, method: options.method, body });
    return Response.json({ id: 42, role: body.role }, { status: options.method === 'POST' ? 201 : 200 });
  }));

  assert.equal((await createEmployee({ ...employeeForm, role: '' })).role, null);
  assert.equal((await createEmployee({ ...employeeForm, role: 'Admin' })).role, 'Admin');
  assert.equal((await updateEmployee(employee.id, { ...employeeForm, role: 'Admin' })).role, 'Admin');
  assert.equal((await updateEmployee(employee.id, { ...employeeForm, role: '', isActive: false })).role, null);
  assert.deepEqual(requests.map(({ url, method }) => [url, method]), [
    ['https://example.test/api/users', 'POST'],
    ['https://example.test/api/users', 'POST'],
    ['https://example.test/api/users/42', 'PUT'],
    ['https://example.test/api/users/42', 'PUT'],
  ]);
  for (const { body, method } of requests) {
    assert.equal(body.departmentId, 3);
    assert.equal(body.managerCode, 'E21');
    assert.equal(body.displayName, employee.fullName);
    assert.equal(Object.hasOwn(body, 'isActive'), false);
    assert.equal(body.employeeCode, method === 'POST' ? 'E42' : undefined);
  }
});

test('status changes and soft delete use separate endpoints and accept empty success responses', async t => {
  const calls = [];
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(options.headers.Authorization, undefined);
    assert.equal(options.credentials, 'include');
    calls.push([url, options.method, options.body]);
    return new Response(null, { status: options.method === 'DELETE' ? 204 : 200 });
  });
  await setEmployeeStatus(employee.id, true);
  await setEmployeeStatus(employee.id, false);
  await deleteEmployee(employee.id);
  assert.deepEqual(calls, [
    ['https://example.test/api/users/42/status', 'PUT', '{"isActive":true}'],
    ['https://example.test/api/users/42/status', 'PUT', '{"isActive":false}'],
    ['https://example.test/api/users/42', 'DELETE', undefined],
  ]);
});

test('employee mutations surface validation, missing employees, and last-Admin protection', async t => {
  const message = 'The last active Admin with a password cannot lose administrative access.';
  t.mock.method(globalThis, 'fetch', encryptedFetch(async (url, { method }) => {
    if (method === 'POST') return new Response('Email already exists', { status: 400 });
    if (url.includes('/999/')) return new Response(null, { status: 404 });
    return Response.json({ message }, { status: 409 });
  }));
  await assert.rejects(createEmployee(employeeForm), { status: 400, message: 'Email already exists' });
  await assert.rejects(setEmployeeStatus(999, true), { status: 404 });
  await assert.rejects(updateEmployee(employee.id, employeeForm), { status: 409, message });
  await assert.rejects(setEmployeeStatus(employee.id, false), { status: 409, message });
  await assert.rejects(deleteEmployee(employee.id), { status: 409, message });
});

test('Admin Management reads administrators from the read-only endpoint', async t => {
  const accounts = [{ ...employee, role: 'Admin', hasPassword: true, departmentId: 3 }];
  t.mock.method(globalThis, 'fetch', encryptedFetch(async (url, options) => {
    assert.equal(url, 'https://example.test/api/admin/administrators');
    assert.equal(options.method, 'GET');
    assert.equal(options.headers.Authorization, undefined);
    assert.equal(options.credentials, 'include');
    return Response.json(accounts);
  }));
  assert.deepEqual(await listAdministrators(), accounts);
});
