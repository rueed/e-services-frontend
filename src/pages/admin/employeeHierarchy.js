import dagre from '@dagrejs/dagre';

function cardSize(hierarchy, code) {
  const employee = hierarchy.byCode.get(code);
  if (!employee.managerCode && (employee.isManager || hierarchy.children.get(code).length)) {
    return { width: 424, height: 116 };
  }
  if (employee.isManager || hierarchy.children.get(code).length) return { width: 360, height: 108 };
  return { width: 222, height: 145 };
}

export function buildHierarchy(employees) {
  const byCode = new Map();
  for (const employee of employees) {
    // The list endpoint already excludes deleted employees.
    if (!employee.isDeleted && !byCode.has(employee.employeeCode)) byCode.set(employee.employeeCode, employee);
  }
  const parents = new Map();
  const children = new Map();
  const missing = [];
  const roots = [];
  const cycles = [];
  for (const [code, employee] of byCode) {
    children.set(code, []);
    if (!employee.managerCode) roots.push(code);
    else if (!byCode.has(employee.managerCode)) missing.push(code);
    else parents.set(code, employee.managerCode);
  }

  // Remove every edge in a cycle. Reports outside the cycle keep their real manager.
  const visited = new Set();
  for (const code of byCode.keys()) {
    const path = new Set();
    let current = code;
    while (current && !visited.has(current) && !path.has(current)) {
      path.add(current);
      current = parents.get(current);
    }
    if (path.has(current)) {
      let member = current;
      do {
        cycles.push(member);
        const next = parents.get(member);
        parents.delete(member);
        member = next;
      } while (member !== current);
    }
    for (const member of path) visited.add(member);
  }
  for (const [code, manager] of parents) children.get(manager).push(code);

  return { byCode, parents, children, groups: [
    { id: 'main', roots },
    { id: 'missing', roots: missing, label: 'Reports with unavailable managers' },
    { id: 'invalid', roots: cycles, label: 'Invalid reporting relationships' },
  ] };
}

export function matchingEmployees(hierarchy, query) {
  const term = query.trim().toLowerCase();
  const matches = new Set();
  const expanded = new Set();
  if (!term) return { matches, expanded };

  for (const [code, employee] of hierarchy.byCode) {
    if (![employee.fullName, code, employee.email].some(value => value?.toLowerCase().includes(term))) continue;
    matches.add(code);
    let manager = hierarchy.parents.get(code);
    while (manager && !expanded.has(manager)) {
      expanded.add(manager);
      manager = hierarchy.parents.get(manager);
    }
  }
  return { matches, expanded };
}

// Start large charts with people and their immediate teams in view.
export function initialBranches(hierarchy) {
  const closed = new Set();
  if (hierarchy.byCode.size <= 12) return closed;
  for (const [code, reports] of hierarchy.children) {
    if (reports.length && hierarchy.parents.has(hierarchy.parents.get(code))) closed.add(code);
  }
  return closed;
}

export function reportingPath(hierarchy, code) {
  const path = new Set();
  while (hierarchy.byCode.has(code) && !path.has('employee:' + code)) {
    path.add('employee:' + code);
    code = hierarchy.parents.get(code);
  }
  return path;
}

export function layoutHierarchy(hierarchy, collapsed, search) {
  const nodes = [];
  const edges = [];
  let offset = 0;

  for (const group of hierarchy.groups) {
    if (!group.roots.length) continue;
    const graph = new dagre.graphlib.Graph();
    graph.setGraph({ rankdir: 'TB', nodesep: 16, ranksep: 78, marginx: 14, marginy: 14 });
    graph.setDefaultEdgeLabel(() => ({}));
    const visible = [...group.roots];
    const branches = new Map();
    for (const code of visible) {
      const parent = hierarchy.parents.get(code);
      const branch = parent == null ? -1 : hierarchy.parents.has(parent)
        ? branches.get(parent) : hierarchy.children.get(parent).indexOf(code);
      branches.set(code, branch);
      graph.setNode(code, cardSize(hierarchy, code));
      if (!collapsed.has(code) || search.expanded.has(code)) {
        visible.push(...hierarchy.children.get(code));
      }
    }
    // Dagre visits outgoing edges in reverse insertion order.
    for (const code of [...visible].reverse()) {
      const manager = hierarchy.parents.get(code);
      if (manager != null && graph.hasNode(manager)) graph.setEdge(manager, code);
    }
    dagre.layout(graph);
    const { width } = graph.graph();
    // Dagre aligns the root with a child even when one branch is much wider.
    if (group.id === 'main' && group.roots.length === 1) {
      graph.node(group.roots[0]).x = width / 2;
    }
    const top = group.label ? 48 : 0;
    if (group.label) nodes.push({
      id: `group:${group.id}`,
      type: 'hierarchyLabel',
      position: { x: offset + 14, y: 4 },
      width: Math.max(width - 28, 300),
      height: 34,
      data: { label: group.label },
      focusable: false,
    });
    for (const code of visible) {
      const { x, y, width: employeeWidth, height: employeeHeight } = graph.node(code);
      nodes.push({
        id: `employee:${code}`,
        type: 'employee',
        position: { x: offset + x - employeeWidth / 2, y: top + y - employeeHeight / 2 },
        width: employeeWidth,
        height: employeeHeight,
        data: {
          branch: branches.get(code),
          employee: hierarchy.byCode.get(code),
          reportCount: hierarchy.children.get(code).length,
          collapsed: collapsed.has(code) && !search.expanded.has(code),
          highlighted: search.matches.has(code),
        },
        focusable: false,
      });
    }
    for (const { v, w } of graph.edges()) {
      edges.push({
        id: JSON.stringify([v, w]),
        source: `employee:${v}`,
        target: `employee:${w}`,
        type: 'smoothstep',
        data: { branch: branches.get(w) },
        focusable: false,
      });
    }
    offset += width + 66;
  }
  return { nodes, edges };
}
