import { Navigate, Route, Routes } from "react-router-dom";
import ProtectedRoute from "./components/ProtectedRoute";
import LoginPage from "./pages/auth/LoginPage";
import HomePage from "./pages/home/HomePage";
import AppLayout from "./components/AppLayout";
import UsersPage from "./pages/admin/UsersPage";
import DepartmentsPage from "./pages/admin/DepartmentsPage";

// Performance module (Ruaa)
import PerformanceLayout from "./pages/performance/PerformanceLayout";
import DashboardPage from "./pages/dashboard/DashboardPage";
import ObjectivesPage from "./pages/objectives/ObjectivesPage";
import MyEvaluationsPage from "./pages/evaluations/MyEvaluationsPage";
import TeamEvaluationsPage from "./pages/evaluations/TeamEvaluationsPage";
import TeamPage from "./pages/team/TeamPage";
import EmployeesPage from "./pages/hr/EmployeesPage";

import Timesheet, { MyTasksRoute } from "./pages/timesheet/Timesheet";
import SubmittedWeeks from "./pages/timesheet/SubmittedWeeks";
import AddTask from "./pages/timesheet/AddTask";
import AddProject from "./pages/timesheet/AddProject";
//============================================
import OvertimeLayout from "./pages/overtime/OvertimeLayout";
import DailyOvertimeEntry from "./pages/overtime/DailyOvertimeEntry";
import ReturnedRequests from "./pages/overtime/ReturnedRequests";
import ManagerOvertime from "./pages/overtime/ManagerOvertime";
import OvertimeFollowUp from "./pages/overtime/OvertimeFollowUp";
import ProjectOvertimeRequests from "./pages/overtime/ProjectOvertimeRequests";
import ProjectOvertimeHistory from "./pages/overtime/ProjectOvertimeHistory";
//============================================
export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route element={<ProtectedRoute />}>
        <Route element={<AppLayout />}>
          <Route path="/" element={<HomePage />} />

          <Route path="/timesheet" element={<Timesheet />}>
            <Route index element={<MyTasksRoute />} />
            <Route
              element={<ProtectedRoute canAccess={(user) => user.isManager} />}
            >
              <Route path="employees" element={<SubmittedWeeks />} />
              <Route path="add-task" element={<AddTask />} />
            </Route>
            <Route
              element={<ProtectedRoute canAccess={(user) => user.isProjectManager === true} />}
            >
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

          <Route path="/performance" element={<PerformanceLayout />}>
            <Route index element={<DashboardPage />} />
            <Route path="objectives" element={<ObjectivesPage />} />
            <Route path="evaluations" element={<MyEvaluationsPage />} />

            {/* managers only */}
            <Route
              element={<ProtectedRoute canAccess={(user) => user.isManager} />}
            >
              <Route path="my-team" element={<TeamPage />} />
              <Route
                path="team-evaluations"
                element={<TeamEvaluationsPage />}
              />
            </Route>

            {/* HR (Admin) only */}
            <Route element={<ProtectedRoute allowedRoles={["Admin"]} />}>
              <Route path="employees" element={<EmployeesPage />} />
            </Route>
          </Route>

          <Route element={<ProtectedRoute allowedRoles={["Admin"]} />}>
            <Route path="/admin/users" element={<UsersPage />} />
            <Route path="/admin/departments" element={<DepartmentsPage />} />
          </Route>
        </Route>
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
