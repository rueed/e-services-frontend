import { Bar, BarChart, CartesianGrid, Cell, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { PERSON_STATUSES, versionOf } from '../dashboard/dashboardData';
import { EVAL_STATUSES, axisProps, barProps, gridProps, legendProps, tooltipProps } from '../dashboard/chartTheme';

// a person's objectives move as one batch, so each person has ONE status (drafts are never
// shown to a manager): the legend lists the statuses someone can be in once they've sent them
const SENT_STATUSES = PERSON_STATUSES.filter((s) => s.key !== 'NotSubmitted');

// Manager chart tooltip: one status for the whole batch, not a count per status
function EmployeeTooltip({ active, payload }) {
  const item = active && payload?.[0]?.payload;
  if (!item) return null;
  return (
    <div className="people-chart-tip" style={tooltipProps.contentStyle}>
      <strong>{item.label}</strong>
      <span><i style={{ background: item.color }} />{item.statusName}</span>
      <span>{item.objectives} objective{item.objectives === 1 ? '' : 's'}{item.version > 0 && ` · version ${item.version}`}</span>
    </div>
  );
}

// evaluation categories we draw — only employees with 3+ approved objectives
// ever get one of these (see evaluationStatus() in EmployeesTable.jsx)

// One chart above the employees table (the numbers live on the Dashboard).
// rows = [{ employee, list, status, pending, evalStatus }]  (built in EmployeesTable)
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

  // Manager: one bar per employee — its height is how many objectives they have,
  // its color is the single status of the whole batch
  const employeeData = rows.map((r) => {
    const status = PERSON_STATUSES.find((s) => s.key === r.status) || PERSON_STATUSES[0];
    return {
      label: r.employee.fullName,
      objectives: r.list.length,
      statusName: status.name,
      color: status.color,
      version: versionOf(r.list),
    };
  });

  // Evaluation chart: HR (All employees) only — one bar per department.
  // Only employees with an evalStatus (3+ approved objectives) count.
  const evaluable = rows.filter((r) => r.evalStatus);
  const departmentEvalData = departments.map((dept) => {
    const people = evaluable.filter((r) => (r.employee.department || 'No department') === dept);
    const item = { label: dept };
    EVAL_STATUSES.forEach((s) => {
      item[s.name] = people.filter((p) => p.evalStatus.text === s.key).length;
    });
    return item;
  });

  return (
    <>
      <div className="dash-panel" style={{ marginBottom: 16 }}>
        <h3>{showOrg ? 'Status by department' : 'Objectives per employee'}</h3>
        {showOrg ? (
          <ResponsiveContainer width="100%" height={260}>
            <BarChart data={departmentData}>
              <CartesianGrid {...gridProps} />
              <XAxis dataKey="label" {...axisProps} />
              <YAxis allowDecimals={false} {...axisProps} />
              <Tooltip {...tooltipProps} />
              <Legend {...legendProps} />
              {PERSON_STATUSES.map((s) => (
                <Bar key={s.key} dataKey={s.name} stackId="people" fill={s.color} {...barProps} />
              ))}
            </BarChart>
          </ResponsiveContainer>
        ) : (
          <>
            <ResponsiveContainer width="100%" height={260}>
              <BarChart data={employeeData}>
                <CartesianGrid {...gridProps} />
                <XAxis dataKey="label" {...axisProps} />
                <YAxis allowDecimals={false} {...axisProps} />
                <Tooltip cursor={tooltipProps.cursor} content={<EmployeeTooltip />} />
                <Bar dataKey="objectives" {...barProps}>
                  {employeeData.map((d) => <Cell key={d.label} fill={d.color} />)}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
            <ul className="people-chart-legend">
              {SENT_STATUSES.map((s) => (
                <li key={s.key}><i style={{ background: s.color }} />{s.name}</li>
              ))}
            </ul>
          </>
        )}
      </div>

      {showOrg && (
        <div className="dash-panel" style={{ marginBottom: 16 }}>
          <h3>Evaluation by department</h3>
          {evaluable.length === 0 ? (
            <p className="muted-text">No one has 3+ approved objectives to evaluate yet.</p>
          ) : (
            <ResponsiveContainer width="100%" height={260}>
              <BarChart data={departmentEvalData}>
                <CartesianGrid {...gridProps} />
                <XAxis dataKey="label" {...axisProps} />
                <YAxis allowDecimals={false} {...axisProps} />
                <Tooltip {...tooltipProps} />
                <Legend {...legendProps} />
                {EVAL_STATUSES.map((s) => (
                  <Bar key={s.key} dataKey={s.name} stackId="eval" fill={s.color} {...barProps} />
                ))}
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>
      )}
    </>
  );
}

export default PeopleCharts;