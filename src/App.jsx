import { Navigate, Route, Routes } from 'react-router-dom';
import ProtectedRoute from './components/ProtectedRoute';
import LoginPage from './pages/auth/LoginPage';
import CreatePasswordPage from './pages/auth/CreatePasswordPage';
import HomePage from './pages/home/HomePage';
import AppLayout from './components/AppLayout';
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

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/create-password" element={<CreatePasswordPage />} />
      <Route element={<ProtectedRoute />}>
        <Route element={<AppLayout />}>
          <Route path="/" element={<HomePage />} />
          <Route path="/timesheet" element={<Timesheet />}>
            <Route index element={<MyTasksRoute />} />
            <Route element={<ProtectedRoute canAccess={(user) => user.isManager} />}>
              <Route path="employees" element={<SubmittedWeeks />} />
              <Route path="add-task" element={<AddTask />} />
            </Route>
          </Route>

          <Route path="/performance" element={<PerformanceLayout />}>
            <Route index element={<DashboardPage />} />
            <Route path="objectives" element={<ObjectivesPage />} />
            <Route path="evaluations" element={<MyEvaluationsPage />} />

            {/* managers only */}
            <Route element={<ProtectedRoute canAccess={(user) => user.isManager} />}>
              <Route path="my-team" element={<TeamPage />} />
              <Route path="team-evaluations" element={<TeamEvaluationsPage />} />
            </Route>

            {/* HR (Admin) only */}
            <Route element={<ProtectedRoute allowedRoles={['Admin', 'SuperAdmin']} />}>
              <Route path="employees" element={<EmployeesPage />} />
            </Route>
          </Route>

          <Route element={<ProtectedRoute allowedRoles={['Admin', 'SuperAdmin']} />}>
            <Route path="/admin/users" element={<UsersPage />} />
            <Route path="/admin/departments" element={<DepartmentsPage />} />
          </Route>
          <Route element={<ProtectedRoute allowedRoles={['SuperAdmin']} />}>
            <Route path="/admin/administrators" element={<AdministratorsPage />} />
          </Route>
          <Route element={<ProtectedRoute allowedRoles={['SuperAdmin', 'ServicesAdmin']} />}>
            <Route path="/admin/services" element={<ServicesManagementPage />} />
          </Route>
        </Route>
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
