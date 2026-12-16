import { Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { isAdmin } from '../../auth/access';
import EmployeeDashboard from './EmployeeDashboard';
import ManagerDashboard from './ManagerDashboard';
import HrDashboard from './HrDashboard';

// The main page of the Performance module. Each role sees its own dashboard:
// Employee: my objectives. Manager: my team + my objectives. HR (Admin): the whole company.
function DashboardPage() {
  const { user } = useAuth();
  const canViewHr = isAdmin(user);
  const name = user.fullName || user.name || user.email || '';

  const subtitle = canViewHr
    ? 'Company overview: who set objectives and what is waiting for approval.'
    : user.isManager
      ? 'Your team and your own objectives.'
      : 'Your objectives, approvals and evaluations in one place.';

  const cards = [
    {
      title: 'Objectives',
      text: 'Create, send and follow your objectives.',
      to: '/performance/objectives',
      icon: '✎',
      show: !canViewHr || user.isManager,
    },
    // Evaluation is paused for this phase:
    // {
    //   title: 'My Evaluations',
    //   text: 'Write about your work and read your manager feedback.',
    //   to: '/performance/evaluations',
    //   icon: '★',
    //   show: !canViewHr,
    // },
    {
      title: 'My team',
      text: 'Approve or reject the objectives of your team.',
      to: '/performance/my-team',
      icon: '☰',
      show: user.isManager,
    },
    // {
    //   title: 'Team Evaluations',
    //   text: 'Comment on your team and score them.',
    //   to: '/performance/team-evaluations',
    //   icon: '✓',
    //   show: user.isManager,
    // },
    {
      title: 'All employees',
      text: 'See every employee and the status of their objectives (read only).',
      to: '/performance/employees',
      icon: '▦',
      show: canViewHr,
    },
  ].filter((card) => card.show);

  return (
    <div className="page">
      <div className="perf-hero">
        <h1>Welcome back{name ? `, ${name}` : ''}</h1>
        <p>{subtitle}</p>
      </div>

      {canViewHr && <HrDashboard />}

      {user.isManager && (
        <>
          <h2 className="dash-subtitle">My team</h2>
          <ManagerDashboard />
          <h2 className="dash-subtitle">My objectives</h2>
        </>
      )}

      {(!canViewHr || user.isManager) && <EmployeeDashboard />}

      <h2 className="perf-section-title">Quick actions</h2>
      <section className="perf-cards">
        {cards.map((card) => (
          <Link key={card.title} to={card.to} className="perf-card">
            <span className="perf-card-icon" aria-hidden="true">{card.icon}</span>
            <h3>{card.title}</h3>
            <p>{card.text}</p>
            <span className="perf-card-go">Open →</span>
          </Link>
        ))}
      </section>
    </div>
  );
}

export default DashboardPage;
