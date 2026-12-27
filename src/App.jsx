import { Navigate, Route, Routes } from 'react-router-dom';
import ProtectedRoute from './components/ProtectedRoute';
import { isAdmin } from './auth/access';
import LoginPage from './pages/auth/LoginPage';
import CreatePasswordPage from './pages/auth/CreatePasswordPage';
import HomePage from './pages/home/HomePage';
import AppLayout from './components/AppLayout';
import ActivityLogPage from './pages/admin/ActivityLogPage';
import ServiceEntry, { ServicePage } from './components/ServiceEntry';
import UsersPage from './pages/admin/UsersPage';
import DepartmentsPage from './pages/admin/DepartmentsPage';
import AdministratorsPage from './pages/admin/AdministratorsPage';
import ServicesManagementPage from './pages/admin/ServicesManagementPage';
// Performance module (Ruaa)
import PerformanceLayout from './pages/performance/PerformanceLayout';
import DashboardPage from './pages/dashboard/DashboardPage';
import ObjectivesPage from './pages/objectives/ObjectivesPage';
import MyEvaluationsPage from './pages/evaluations/MyEvaluationsPage';
import TeamEvaluationsPage from './pages/evaluations/TeamEvaluationsPage';
import TeamPage from './pages/team/TeamPage';
import EmployeesPage from './pages/hr/EmployeesPage';
import Timesheet, { MyTasksRoute } from './pages/timesheet/Timesheet';
import SubmittedWeeks from './pages/timesheet/SubmittedWeeks';
import AddTask from './pages/timesheet/AddTask';
import AddProject from './pages/timesheet/AddProject';
// Overtime module
import OvertimeLayout from './pages/overtime/OvertimeLayout';
import DailyOvertimeEntry from './pages/overtime/DailyOvertimeEntry';
import ReturnedRequests from './pages/overtime/ReturnedRequests';
import ManagerOvertime from './pages/overtime/ManagerOvertime';
import OvertimePeriodPage from './pages/overtime-period/OvertimePeriodPage';
import OvertimeFollowUp from './pages/overtime/OvertimeFollowUp';
import ProjectOvertimeRequests from './pages/overtime/ProjectOvertimeRequests';
import ProjectOvertimeHistory from './pages/overtime/ProjectOvertimeHistory';
export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/create-password" element={<CreatePasswordPage />} />
      <Route element={<ProtectedRoute />}>
        <Route element={<AppLayout />}>
          <Route path="/" element={<HomePage />} />
          <Route path="/overtime-period" element={<OvertimePeriodPage />} />
          <Route path="/timesheet" element={<ServiceEntry key="Timesheet" name="Timesheet"><Timesheet /></ServiceEntry>}>
            <Route index element={<ServicePage><MyTasksRoute /></ServicePage>} />
            <Route element={<ProtectedRoute canAccess={(user) => user.isManager} />}>
              <Route path="employees" element={<ServicePage><SubmittedWeeks /></ServicePage>} />
              <Route path="add-task" element={<ServicePage><AddTask /></ServicePage>} />
            </Route>
            <Route element={<ProtectedRoute canAccess={(user) => user.isProjectManager === true} />}>
              <Route path="add-project" element={<AddProject />} />
            </Route>
          </Route>
          {/* Overtime Routes */}
          <Route path="/overtime" element={<OvertimeLayout />}>
            <Route index element={<DailyOvertimeEntry />} />
            <Route path="returned-requests" element={<ReturnedRequests />} />

            <Route
              element={<ProtectedRoute canAccess={(user) => user.isManager} />}
            >
              <Route path="manager" element={<ManagerOvertime />} />
              <Route path="follow-up" element={<OvertimeFollowUp />} />
            </Route>
            <Route
              element={<ProtectedRoute canAccess={(user) => user.isProjectManager === true} />}
            >
              <Route path="project-overtime-requests" element={<ProjectOvertimeRequests />} />
              <Route path="project-overtime-history" element={<ProjectOvertimeHistory />} />
            </Route>
          </Route>
          {/*The index route tells React Router to render DailyOvertimeEntry inside the parent's 
          <Outlet /> when the URL is exactly /overtime. */}
          {/*=============================== */}

          <Route path="/performance" element={<ServiceEntry key="Performance" name="Performance"><PerformanceLayout /></ServiceEntry>}>
            <Route index element={<ServicePage><DashboardPage /></ServicePage>} />
            <Route path="objectives" element={<ServicePage><ObjectivesPage /></ServicePage>} />
            <Route path="evaluations" element={<ServicePage><MyEvaluationsPage /></ServicePage>} />

            {/* history is now a drawer — keep old links working */}
            <Route path="history/*" element={<Navigate to="/performance/evaluations" replace />} />

            {/* managers only */}
            <Route element={<ProtectedRoute canAccess={(user) => user.isManager} />}>
              <Route path="my-team" element={<ServicePage><TeamPage /></ServicePage>} />
              <Route path="team-evaluations" element={<ServicePage><TeamEvaluationsPage /></ServicePage>} />
            </Route>

            <Route element={<ProtectedRoute canAccess={isAdmin} />}>
              <Route path="employees" element={<ServicePage><EmployeesPage /></ServicePage>} />
            </Route>
          </Route>

          <Route element={<ProtectedRoute canAccess={isAdmin} />}>
            <Route path="/admin/activity-logs" element={<ActivityLogPage />} />
            <Route path="/admin/users" element={<UsersPage />} />
            <Route path="/admin/departments" element={<DepartmentsPage />} />
            <Route path="/admin/administrators" element={<AdministratorsPage />} />
            <Route path="/admin/services" element={<ServicesManagementPage />} />
          </Route>
        </Route>
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
