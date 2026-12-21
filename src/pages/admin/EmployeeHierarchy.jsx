import { useEffect, useMemo, useState } from 'react';
import { Controls, Handle, Position, ReactFlow } from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { isAdmin } from '../../auth/access';
import Icon from '../../components/Icon';
import SideDrawer, { DrawerCard, DrawerFields, DrawerSection, DrawerStats } from '../../components/SideDrawer';
import { buildHierarchy, initialBranches, layoutHierarchy, matchingEmployees, reportingPath } from './employeeHierarchy.js';
import { useKeptState } from '../../hooks/useKeptState.js';

function EmployeeCard({ data }) {
  const { employee, reportCount, collapsed, highlighted, department, onOpen, onToggle } = data;
  const manager = employee.isManager || reportCount > 0;
  const root = manager && !employee.managerCode;
  return <div className={`hierarchy-card${root ? ' hierarchy-root' : ''}${manager ? ' hierarchy-manager' : ''}${highlighted ? ' hierarchy-match' : ''}`}>
    <Handle className="hierarchy-handle" type="target" position={Position.Top} isConnectable={false} />
    <button onFocus={() => data.setFocused(employee.employeeCode)} onBlur={() => data.setFocused(null)}
      type="button" className="hierarchy-card-button nopan" onClick={() => onOpen(employee.employeeCode)} aria-label={`Employee details for ${employee.fullName}`}>
      <span className="hierarchy-card-icon"><Icon name={root ? 'building' : manager ? 'users' : 'employee'} size={manager ? 38 : 26} /></span>
      <span className="hierarchy-card-body">
        <span className="hierarchy-card-heading">
          <strong title={employee.fullName}>{employee.fullName}</strong>
          <span className="hierarchy-badges">
            {isAdmin(employee) && <span className="hierarchy-badge hierarchy-badge-admin">Admin</span>}
            <span className={`hierarchy-badge ${employee.isActive ? 'hierarchy-badge-active' : 'hierarchy-badge-inactive'}`}>
              {employee.isActive ? 'Active' : 'Inactive'}
            </span>
          </span>
        </span>
        <span className="hierarchy-position" title={employee.position}>{employee.position || 'No position assigned'}</span>
        <span className="hierarchy-card-meta">
          <span title={employee.employeeCode}>{manager && <Icon name="badge" size={19} />}{employee.employeeCode}</span>
          <span title={department}><Icon name={root ? 'hierarchy' : 'building'} size={19} />{department}</span>
        </span>
      </span>
    </button>
    <Handle className="hierarchy-handle" type="source" position={Position.Bottom} isConnectable={false} />
    {reportCount > 0 && <button type="button" className="hierarchy-branch nopan" aria-expanded={!collapsed}
      aria-label={`${collapsed ? 'Expand' : 'Collapse'} reports for ${employee.fullName}`}
      onClick={() => onToggle(employee.employeeCode, collapsed)}>
      <span aria-hidden="true">{collapsed ? `+ ${reportCount}` : `- ${reportCount}`}</span>
    </button>}
  </div>;
}

function GroupLabel({ data }) {
  return <div className="hierarchy-group-label">{data.label}</div>;
}

const nodeTypes = { employee: EmployeeCard, hierarchyLabel: GroupLabel };
// one navy scale, like the dashboard charts (chartTheme.js)
const colors = ['#2f5e9e', '#6b93c9', '#062e66', '#8a9ab3', '#4a77b4'];
const branchColor = index => index < 0 ? '#164993' : colors[index % colors.length];
const fitOptions = { padding: 0.055, maxZoom: 1, duration: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 250 };

function EmployeeDetails({ employee, hierarchy, department, onClose, onEdit }) {
  const reports = hierarchy.children.get(employee.employeeCode);
  const manager = hierarchy.byCode.get(employee.managerCode);
  const reportsTo = manager?.fullName || (employee.managerCode
    ? `${employee.managerName || employee.managerCode} (unavailable)`
    : 'No Manager');
  const fields = [
    ['Full name', employee.fullName],
    ['Employee code', employee.employeeCode],
    ['Email address', employee.email],
    ['Position', employee.position],
    ['Department', department],
    ['Reports to', reportsTo],
  ];

  return <SideDrawer eyebrow="User Management" title={employee.fullName}
    subtitle={[employee.position, department].filter(Boolean).join(' · ') || 'Employee details'} onClose={onClose}>
    <DrawerStats items={[
      { value: reports.length, label: 'Direct reports' },
      { value: employee.isActive ? 'Active' : 'Inactive', label: 'Account status' },
      { value: isAdmin(employee) ? 'Admin' : 'No role', label: 'Assigned role' },
    ]} />
    <DrawerSection title="Details">
      <DrawerCard><DrawerFields fields={fields} /></DrawerCard>
    </DrawerSection>
    <DrawerSection title={`Direct reports (${reports.length})`}>
      {reports.length ? <DrawerCard><ul className="drawer-list">
        {reports.map(code => <li key={code}><strong>{hierarchy.byCode.get(code).fullName}</strong><span>{code}</span></li>)}
      </ul></DrawerCard> : <p className="history-empty">No direct reports.</p>}
    </DrawerSection>
    <div className="drawer-actions">
      <button type="button" className="btn btn-secondary" onClick={onClose}>Close</button>
      <button type="button" className="btn" onClick={() => onEdit(employee)}>Edit Employee</button>
    </div>
  </SideDrawer>;
}

export default function EmployeeHierarchy({ employees, departments, switcher, onEdit }) {
  const [query, setQuery] = useKeptState('admin.hierarchy.query', '');
  const [manualBranches, setCollapsed] = useState(null);
  const [hovered, setHovered] = useState(null);
  const [focused, setFocused] = useState(null);
  const [selectedCode, setSelectedCode] = useState(null);
  const [flow, setFlow] = useState(null);
  const hierarchy = useMemo(() => buildHierarchy(employees), [employees]);
  const collapsed = useMemo(() => manualBranches ?? initialBranches(hierarchy), [manualBranches, hierarchy]);
  const search = useMemo(() => matchingEmployees(hierarchy, query), [hierarchy, query]);
  const layout = useMemo(() => layoutHierarchy(hierarchy, collapsed, search), [hierarchy, collapsed, search]);
  const selected = hierarchy.byCode.get(selectedCode);
  const departmentNames = new Map(departments.map(item => [item.id, item.name]));
  const departmentFor = employee => employee.departmentName || departmentNames.get(employee.departmentId) || 'Not assigned';
  function toggle(code, isCollapsed) {
    // Clear the search override when the user explicitly collapses a matching branch.
    if (!isCollapsed && search.expanded.has(code)) setQuery('');
    setCollapsed(previous => {
      const next = new Set(previous ?? collapsed);
      if (isCollapsed) next.delete(code);
      else next.add(code);
      return next;
    });
  }
  function collapseAll() {
    setQuery('');
    setCollapsed(new Set([...hierarchy.children].filter(([, reports]) => reports.length).map(([code]) => code)));
  }

  useEffect(() => {
    if (!flow) return;
    const firstMatch = layout.nodes.find(node => node.data.highlighted);
    if (firstMatch) {
      flow.setCenter(firstMatch.position.x + firstMatch.width / 2, firstMatch.position.y + firstMatch.height / 2, {
        zoom: Math.max(1, flow.getZoom()),
        duration: fitOptions.duration,
      });
    } else if (!query.trim()) {
      flow.fitView(fitOptions);
    }
  }, [flow, layout, query]);

  const path = reportingPath(hierarchy, hovered ?? focused);
  const edges = layout.edges.map(edge => {
    const active = path.has(edge.target);
    return {
      ...edge,
      className: active ? 'reporting-line' : '',
      zIndex: active ? 1 : 0,
      style: { stroke: branchColor(edge.data.branch), strokeWidth: active ? 3 : 2, opacity: active ? 1 : 0.52 },
    };
  });
  const nodes = layout.nodes.map(node => node.type !== 'employee' ? node : {
    ...node,
    style: { '--branch': branchColor(node.data.branch) },
    className: path.has(node.id) ? 'reporting-person' : '',
    data: { ...node.data, setFocused, department: departmentFor(node.data.employee), onOpen: setSelectedCode, onToggle: toggle },
  });

  return <>
    <div className="hierarchy-toolbar">
      {switcher}
      <div className="hierarchy-tools">
        <label className="admin-search hierarchy-search">
          <Icon name="search" /><span className="admin-sr">Search Employee</span>
          <input type="search" className="input" placeholder="Search employee…" value={query} onChange={event => setQuery(event.target.value)} />
        </label>
        <button type="button" className="btn btn-secondary" disabled={!nodes.length} onClick={() => setCollapsed(new Set())}><Icon name="expand" size={20} /> Expand All</button>
        <button type="button" className="btn btn-secondary" disabled={!nodes.length} onClick={collapseAll}><Icon name="collapse" size={20} /> Collapse All</button>
      </div>
    </div>
    {query.trim() && <p className="hierarchy-search-status" role="status">
      {search.matches.size ? `${search.matches.size} matching ${search.matches.size === 1 ? 'employee' : 'employees'}` : 'No matching employees.'}
    </p>}
    {nodes.length ? <div className="hierarchy-canvas" aria-label="Employee hierarchy chart" role="region">
      <ReactFlow
        nodes={nodes}
        edges={edges}
        onNodeMouseEnter={(_, node) => setHovered(node.data.employee?.employeeCode)}
        onNodeMouseLeave={() => setHovered(null)}
        nodeTypes={nodeTypes}
        onInit={setFlow}
        nodesDraggable={false}
        nodesConnectable={false}
        elementsSelectable={false}
        panOnDrag
        minZoom={0.05}
        maxZoom={2}
        fitView
        fitViewOptions={fitOptions}
        forceColorMode="light"
        ariaLabelConfig={{ 'controls.fitView.ariaLabel': 'Fit to View' }}
      >
        <Controls position="bottom-right" showInteractive={false} fitViewOptions={fitOptions} />
      </ReactFlow>
    </div> : <p className="admin-empty">No employees yet.</p>}
    {selected && <EmployeeDetails employee={selected} hierarchy={hierarchy} department={departmentFor(selected)}
      onClose={() => setSelectedCode(null)} onEdit={employee => { setSelectedCode(null); onEdit(employee); }} />}
  </>;
}
