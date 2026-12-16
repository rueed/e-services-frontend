import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildHierarchy, initialBranches, reportingPath, layoutHierarchy, matchingEmployees } from '../src/pages/admin/employeeHierarchy.js';

const employee = (employeeCode, managerCode = null, fields = {}) => ({
  employeeCode,
  fullName: `Employee ${employeeCode}`,
  managerCode,
  isActive: true,
  ...fields,
});

test('builds multiple roots and preserves inactive employees and existing reporting links', () => {
  const hierarchy = buildHierarchy([
    employee('A'),
    employee('B', 'A'),
    employee('C', 'B', { isActive: false }),
    employee('D'),
    employee('E', 'DELETED'),
    employee('F', 'E'),
    employee('DELETED', null, { isDeleted: true }),
  ]);
  assert.deepEqual(hierarchy.groups.map(group => group.roots), [['A', 'D'], ['E'], []]);
  assert.deepEqual([...hierarchy.parents], [['B', 'A'], ['C', 'B'], ['F', 'E']]);
  assert.equal(hierarchy.byCode.get('C').isActive, false);
  assert.equal(hierarchy.byCode.has('DELETED'), false);
});

test('isolates cyclic records without fabricating managers or dropping valid reports', () => {
  const hierarchy = buildHierarchy([
    employee('A', 'B'), employee('B', 'A'), employee('C', 'C'), employee('D', 'B'),
  ]);
  assert.deepEqual(new Set(hierarchy.groups[2].roots), new Set(['A', 'B', 'C']));
  assert.deepEqual([...hierarchy.parents], [['D', 'B']]);
  assert.deepEqual([...matchingEmployees(hierarchy, 'Employee D').expanded], ['B']);
  const { nodes, edges } = layoutHierarchy(hierarchy, new Set(), matchingEmployees(hierarchy, ''));
  assert.equal(nodes.filter(node => node.type === 'employee').length, 4);
  assert.equal(edges.length, 1);
});

test('search reveals collapsed ancestors and Dagre places reports below managers without card overlap', () => {
  const hierarchy = buildHierarchy([
    employee('A'), employee('B', 'A'), employee('C', 'B'), employee('D', 'A'), employee('E', 'D'),
  ]);
  const collapsed = new Set(['A', 'B', 'D']);
  const hidden = layoutHierarchy(hierarchy, collapsed, matchingEmployees(hierarchy, ''));
  assert.deepEqual(hidden.nodes.map(node => node.id), ['employee:A']);
  const matches = matchingEmployees(hierarchy, ' employee c ');
  assert.deepEqual([...matches.matches], ['C']);
  assert.deepEqual([...matches.expanded], ['B', 'A']);
  const { nodes, edges } = layoutHierarchy(hierarchy, collapsed, matches);
  assert.ok(nodes.find(node => node.id === 'employee:C').data.highlighted);
  assert.equal(nodes.some(node => node.id === 'employee:E'), false);
  for (const { source, target } of edges) {
    const manager = nodes.find(node => node.id === source);
    const report = nodes.find(node => node.id === target);
    assert.ok(manager.position.y + manager.height < report.position.y);
  }
  for (const [index, first] of nodes.entries()) {
    for (const second of nodes.slice(index + 1)) {
      assert.ok(first.position.x + first.width <= second.position.x ||
        second.position.x + second.width <= first.position.x ||
        first.position.y + first.height <= second.position.y ||
        second.position.y + second.height <= first.position.y);
    }
  }
});

test('lays out the three management branches and five reports in directory order', () => {
  const hierarchy = buildHierarchy([
    employee('CEO'), employee('HR', 'CEO', { isManager: true }),
    employee('Engineering', 'CEO'), employee('Marketing', 'CEO'),
    employee('E1', 'Engineering'), employee('E2', 'Engineering'), employee('E3', 'Engineering'),
    employee('M1', 'Marketing'), employee('M2', 'Marketing'),
  ]);
  const { nodes, edges } = layoutHierarchy(hierarchy, new Set(), matchingEmployees(hierarchy, ''));
  assert.equal(edges.length, 8);
  assert.ok(nodes[0].width > nodes[1].width && nodes[1].width > nodes[4].width);
  for (const row of [nodes.slice(1, 4), nodes.slice(4)]) {
    for (let i = 1; i < row.length; i++) {
      assert.ok(row[i - 1].position.x + row[i - 1].width <= row[i].position.x);
    }
  }
});

test('a large directory opens compactly and search reveals the entire reporting path', () => {
  const tree = buildHierarchy([employee('CEO'),employee('A','CEO'),employee('B','CEO'),
    employee('Lead','A'), ...Array.from({length: 10},(_,i) => employee('P'+i,'Lead'))]);
  const closed = initialBranches(tree);
  assert.deepEqual([...closed], ['Lead']);
  const {nodes} = layoutHierarchy(tree,closed,matchingEmployees(tree,'P3'));
  const branch = code => nodes.find(n => n.id === 'employee:'+code).data.branch;
  assert.equal(branch('P3'),branch('A'));
  assert.notEqual(branch('B'),branch('A'));
  assert.deepEqual([...reportingPath(tree,'P3')], ['employee:P3','employee:Lead','employee:A','employee:CEO']);
});

test('centers the CEO above an uneven tree when teams expand and collapse', () => {
  const tree = buildHierarchy([
    employee('CEO'), employee('HR', 'CEO'), employee('Lead', 'CEO'),
    ...Array.from({ length: 7 }, (_, i) => employee('P' + i, 'Lead')),
  ]);
  for (const closed of [new Set(), new Set(['Lead']), new Set(['CEO'])]) {
    const { nodes } = layoutHierarchy(tree, closed, matchingEmployees(tree, ''));
    const root = nodes.find(node => node.id === 'employee:CEO');
    const left = Math.min(...nodes.map(node => node.position.x));
    const right = Math.max(...nodes.map(node => node.position.x + node.width));
    assert.equal(root.position.x + root.width / 2, (left + right) / 2);
  }
});
