import PageHeader from '../../components/PageHeader';
import { useEffect, useState } from 'react';
import { getTeamMembers } from '../../api/evaluationsApi'; // <- see the note below
import {
  getTeamObjectives,
  approveTeamMember,
  rejectTeamMember,
} from '../../api/objectivesApi';
import EmployeesTable from '../people/EmployeesTable';
import KpiCard from '../performance/KpiCard';
import PageSkeleton from '../../components/feedback/Skeleton';
import { useToast } from '../../components/feedback/toastContext';
import { personStatus } from '../dashboard/dashboardData';
import { Users, Clock, CheckCircle2, FileX, BellRing } from 'lucide-react';
import { useKeptState } from '../../hooks/useKeptState.js';

// Manager page: "My team". Hover an employee to see objectives and approve / reject.
function TeamPage() {
  const [members, setMembers] = useState([]);
  const [objectives, setObjectives] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [tab, setTab] = useKeptState('team.tab', 'All');
  const toast = useToast(); // the status tab of the table (the banner can switch it)

  async function load() {
    try {
      const [teamMembers, teamObjectives] = await Promise.all([
        getTeamMembers(),
        getTeamObjectives(),
      ]);
      setMembers(teamMembers);
      // the manager does not see drafts of their employees
      setObjectives(teamObjectives.filter((o) => o.status !== 'Draft'));
      setError('');
    } catch (err) {
      setError(err.message || 'Could not load the team.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, []);

  async function handleApprove(userId) {
    await approveTeamMember(userId);
    toast('Objectives approved.');
    toast('An email was sent to the employee.');
    await load();
  }

  async function handleReject(userId, reason) {
    await rejectTeamMember(userId, reason);
    toast('Objectives sent back to the employee.');
    toast('An email was sent to the employee.');
    await load();
  }
  // one status per member, for the cards at the top
  const statuses = members.map((m) => personStatus(objectives.filter((o) => o.userId === m.id)));
  const countStatus = (key) => statuses.filter((st) => st === key).length;
  const waiting = countStatus('PendingApproval');
  const waitingObjectives = objectives.filter((o) => o.status === 'PendingApproval').length;

  return (
    <div>
      <PageHeader section="Performance" title="My team" description="Review and approve the objectives your direct reports submitted." />
      {loading && <PageSkeleton cards={4} panels={1} />}
      {error && <p className="error">{error}</p>}
      {!loading && members.length > 0 && (
        <>
          <div className="kpi-grid">
            <KpiCard label="Team members" value={members.length} icon={<Users size={20} />} tone="primary"
              hint="your direct reports" />
            <KpiCard label="Waiting for my approval" value={waiting} icon={<Clock size={20} />} tone="warning"
              hint={`${waitingObjectives} objective(s) in total`} />
            <KpiCard label="Approved" value={countStatus('Approved')} icon={<CheckCircle2 size={20} />} tone="success"
              hint="objectives approved" />
            <KpiCard label="Not submitted" value={countStatus('NotSubmitted')} icon={<FileX size={20} />} tone="neutral"
              hint="haven't sent objectives yet" />
          </div>

          {waiting > 0 && tab !== 'PendingApproval' && (
            <div className="team-banner">
              <span className="team-banner-icon"><BellRing size={20} /></span>
              <div>
                <strong>{waiting} employee(s) are waiting for your decision.</strong>
                <p>Open an employee to approve or reject their objectives together.</p>
              </div>
              <button type="button" onClick={() => setTab('PendingApproval')}>Show them</button>
            </div>
          )}
        </>
      )}
      {!loading && (
        <EmployeesTable
          tab={tab}
          onTabChange={setTab}
          employees={members}
          objectives={objectives}
          canReview
          onApprove={handleApprove}
          onReject={handleReject}
        />
      )}
    </div>
  );
}

export default TeamPage;