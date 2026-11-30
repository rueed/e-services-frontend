import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { PERSON_STATUSES, STATUSES } from '../dashboard/dashboardData';

// the objective statuses we draw (drafts are never shown to a manager or HR)
const OBJECTIVE_STATUSES = STATUSES.filter((s) => s.key !== 'Draft');

// One chart above the employees table (the numbers live on the Dashboard).
// rows = [{ employee, list, status, pending }]  (built in EmployeesTable)
// showOrg = true for HR (all employees): one bar per department
// showOrg = false for a manager (my team): one bar per employee
function PeopleCharts({ rows, showOrg }) {
  if (rows.length === 0) return null;

  // HR: one bar per department, split by the status of its employees
  const departments = [...new Set(rows.map((r) => r.employee.department || 'No department'))];
  const departmentData = departments.map((dept) => {
    const people = rows.filter((r) => (r.employee.department || 'No department') === dept);
    const item = { label: dept };
    PERSON_STATUSES.forEach((s) => {
      item[s.name] = people.filter((p) => p.status === s.key).length;
    });
    return item;
  });

  // Manager: one bar per employee, split by the status of their objectives
  const employeeData = rows.map((r) => {
    const item = { label: r.employee.fullName };
    OBJECTIVE_STATUSES.forEach((s) => {
      item[s.name] = r.list.filter((o) => o.status === s.key).length;
    });
    return item;
  });

  const barData = showOrg ? departmentData : employeeData;
  const barStatuses = showOrg ? PERSON_STATUSES : OBJECTIVE_STATUSES;

  return (
    <div className="dash-panel" style={{ marginBottom: 16 }}>
      <h3>{showOrg ? 'Status by department' : 'Objectives per employee'}</h3>
      <ResponsiveContainer width="100%" height={260}>
        <BarChart data={barData}>
          <CartesianGrid strokeDasharray="3 3" vertical={false} />
          <XAxis dataKey="label" />
          <YAxis allowDecimals={false} />
          <Tooltip />
          <Legend />
          {barStatuses.map((s) => (
            <Bar key={s.key} dataKey={s.name} stackId="people" fill={s.color} />
          ))}
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export default PeopleCharts;