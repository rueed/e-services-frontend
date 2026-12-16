import PageHeader from '../../components/PageHeader';
import { useEffect, useState } from 'react';
import { getHrEmployees, getHrObjectives } from '../../api/hrApi';
import EmployeesTable from '../people/EmployeesTable';
import KpiCard from '../performance/KpiCard';
import PageSkeleton from '../../components/feedback/Skeleton';
import { personStatus } from '../dashboard/dashboardData';
import { Users, Building2, Send, Clock, CheckCircle2 } from 'lucide-react';

// at least 3 approved objectives, and every one of them signed off / approved
function evaluationDone(list) {
  const approved = list.filter((o) => o.status === 'Approved');
  return approved.length >= 3 && approved.every((o) => o.evaluationStatus === 'Resolved');
}

// HR (Admin) page: "All employees". Hover an employee to see their objectives (read only).
function EmployeesPage() {
  const [employees, setEmployees] = useState([]);
  const [objectives, setObjectives] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    async function load() {
      try {
        const [emps, objs] = await Promise.all([getHrEmployees(), getHrObjectives()]);
        setEmployees(emps);
        setObjectives(objs.filter((o) => o.status !== 'Draft'));
      } catch (err) {
        setError(err.message || 'Could not load the employees.');
      } finally {
        setLoading(false);
      }
    }
    load();
  }, []);

  const perPerson = employees.map((e) => objectives.filter((o) => o.userId === e.id));
  const submitted = perPerson.filter((list) => personStatus(list) !== 'NotSubmitted').length;
  const percent = employees.length === 0 ? 0 : Math.round((submitted / employees.length) * 100);
  const departments = new Set(employees.map((e) => e.department || 'No department')).size;
  const waitingPeople = perPerson.filter((list) => list.some((o) => o.status === 'PendingApproval')).length;
  const evaluable = perPerson.filter((list) => list.filter((o) => o.status === 'Approved').length >= 3);
  const evalDone = evaluable.filter(evaluationDone).length;

  return (
    <div>
      <PageHeader section="Performance" title="All employees" description="Objective status for every employee in the company." />
      {loading && <PageSkeleton cards={5} panels={1} />}
      {error && <p className="error">{error}</p>}
      {!loading && employees.length > 0 && (
        <div className="kpi-grid">
          <KpiCard label="Employees" value={employees.length} icon={<Users size={20} />} tone="primary"
            hint="across the company" />
          <KpiCard label="Departments" value={departments} icon={<Building2 size={20} />} tone="neutral"
            hint="with at least one employee" />
          <KpiCard label="Submitted" value={`${percent}%`} icon={<Send size={20} />} tone="success"
            hint={`${submitted} of ${employees.length} employees`} />
          <KpiCard label="Waiting on managers" value={waitingPeople} icon={<Clock size={20} />} tone="warning"
            hint="employees with objectives to approve" />
          <KpiCard label="Evaluations completed" value={`${evalDone} / ${evaluable.length}`} icon={<CheckCircle2 size={20} />} tone="primary"
            hint="of employees ready to evaluate" />
        </div>
      )}
      {!loading && (
        <EmployeesTable
          employees={employees}
          objectives={objectives}
          showOrg
          canReview={false}
        />
      )}
    </div>
  );
}

export default EmployeesPage;