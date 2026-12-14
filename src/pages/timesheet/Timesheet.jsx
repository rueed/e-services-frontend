import { useState } from "react";
import {
  Outlet,
  useLocation,
  useNavigate,
  useOutletContext,
} from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import History from "./History";
import MyTasks from "./MyTasks";
import "./timesheet.css";

function TimesheetWorkspace({ user }) {
  const location = useLocation();
  const navigate = useNavigate();
  const [unsaved, setUnsaved] = useState(false);
  const [showHistory, setShowHistory] = useState(false);

  const pages = [
    { name: "My Tasks", path: "/timesheet" },
    ...(user.isManager
      ? [
          { name: "Employees Tasks", path: "/timesheet/employees" },
          { name: "Add Task", path: "/timesheet/add-task" },
        ]
      : []),
    ...(user.isProjectManager === true
      ? [{ name: "Add Project", path: "/timesheet/add-project" }]
      : []),
  ];

  function changePage(path) {
    if (path === location.pathname) return;
    if (unsaved === "saving") return;
    if (unsaved && !window.confirm("Discard unsaved timesheet changes?"))
      return;

    setUnsaved(false);
    setShowHistory(false);
    navigate(path);
  }

  return (
    <div className="ts">
      <nav className="nav ts-nav">
        <span className="nav-brand">Timesheet</span>
        {pages.map(({ name, path }) => (
          <button
            key={name}
            className={`nav-tab ${location.pathname === path ? "active" : ""}`}
            onClick={() => changePage(path)}
          >
            {name}
          </button>
        ))}
      </nav>

      <div className="row_History">
        <span className="spacer" />
        <button className="nav-tab" onClick={() => setShowHistory(true)}>
          <strong>History</strong>
        </button>
      </div>

      <div className="page-wide">
        <Outlet context={{ onUnsavedChange: setUnsaved }} />
      </div>

      {showHistory && <History onClose={() => setShowHistory(false)} />}
    </div>
  );
}

export function MyTasksRoute() {
  const { onUnsavedChange } = useOutletContext();
  return <MyTasks onUnsavedChange={onUnsavedChange} />;
}

export default function Timesheet() {
  const { user } = useAuth();
  return <TimesheetWorkspace key={user.id} user={user} />;
}
