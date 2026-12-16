import PageHeader from '../../components/PageHeader';
import { Link } from 'react-router-dom';
import { Target, Star, Users, ClipboardCheck, Building2, ArrowRight, CalendarDays } from 'lucide-react';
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

  const today = new Date().toLocaleDateString('en-GB', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
  const firstName = name.split(' ')[0];

  const cards = [
    {
      title: 'Objectives',
      text: 'Create, send and follow your objectives.',
      to: '/performance/objectives',
      icon: <Target size={20} />,
      show: !canViewHr || user.isManager,
    },
    {
      title: 'My Evaluations',
      text: 'Rate your objectives and see your manager\'s final rating.',
      to: '/performance/evaluations',
      icon: <Star size={20} />,
      show: !canViewHr,
    },
    {
      title: 'My team',
      text: 'Approve or reject the objectives of your team.',
      to: '/performance/my-team',
      icon: <Users size={20} />,
      show: user.isManager,
    },
    {
      title: 'Team Evaluations',
      text: 'Review and rate your team\'s objectives.',
      to: '/performance/team-evaluations',
      icon: <ClipboardCheck size={20} />,
      show: user.isManager,
    },
    {
      title: 'All employees',
      text: 'See every employee and the status of their objectives (read only).',
      to: '/performance/employees',
      icon: <Building2 size={20} />,
      show: canViewHr,
    },
  ].filter((card) => card.show);

  return (
    <div className="page">
      <PageHeader section="Performance" title={`${greeting}${firstName ? `, ${firstName}` : ''}`} description={subtitle}>
        <span className="page-date"><CalendarDays size={15} /> {today}</span>
      </PageHeader>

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
            <span className="perf-card-go">Open <ArrowRight size={15} /></span>
          </Link>
        ))}
      </section>
    </div>
  );
}

export default DashboardPage;