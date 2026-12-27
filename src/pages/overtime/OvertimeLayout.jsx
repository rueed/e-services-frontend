import { useEffect, useState } from "react";
import { Outlet, NavLink, useLocation } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import { api, overtimeChanged } from "./OvertimeApi";
import { lastApprovalSeen, seenApprovalIds } from "./useApprovalUpdates";
import "./overtime.css";

function Badge({ count }) {
  if (!count) return null;

  return (
    <span
      className="ot-tab-badge"
    >
      {count}
    </span>
  );
}

export default function OvertimeLayout() {
  const { user, token } = useAuth();
  const { pathname } = useLocation();
  const [notifications, setNotifications] = useState(null);
  const counts = notifications?.userId === user.id ? notifications : {};

  useEffect(() => {
    let controller;

    async function refreshCounts() {
      controller?.abort();
      controller = new AbortController();
      const { signal } = controller;
      try {
        const params = new URLSearchParams();
        for (const tab of ["submissionsSeen", "followUpSeen"]) {
          const seen = lastApprovalSeen(user.id, tab);
          if (seen) params.set(tab, seen);
        }
        const path = params.size ? `/notification-counts?${params}` : "/notification-counts";
        const data = await api(path, "POST", {
          submissions: seenApprovalIds(user.id, "submissionsSeen"),
          followUp: seenApprovalIds(user.id, "followUpSeen"),
        }, signal);
        if (!signal.aborted) setNotifications({ ...data, userId: user.id });
      } catch {
        if (!signal.aborted) setNotifications(null);
      }
    }

    refreshCounts();
    window.addEventListener(overtimeChanged, refreshCounts);
    window.addEventListener("focus", refreshCounts);
    window.addEventListener("storage", refreshCounts);
    // Other employees and managers can change the counts while this tab is open.
    const timer = window.setInterval(() => {
      if (!document.hidden) refreshCounts();
    }, 30000);

    return () => {
      controller.abort();
      window.removeEventListener(overtimeChanged, refreshCounts);
      window.removeEventListener("focus", refreshCounts);
      window.removeEventListener("storage", refreshCounts);
      window.clearInterval(timer);
    };
  }, [pathname, user.id, token]);

  function tabClassName({ isActive }) {
    return isActive ? "ot-tab active" : "ot-tab";
  }

  return (
    <div className="ot w-full box-border">
      {/* Navigation Tabs */}
      <nav className="ot-nav">
        <NavLink
          to="/overtime"
          end
          className={tabClassName}
        >
          My Overtime
        </NavLink>
        <NavLink to="/overtime/returned-requests" className={tabClassName}>
          My Submissions
          <Badge count={counts.mySubmissions} />
        </NavLink>

        {user?.isManager && (
          <>
            <NavLink to="/overtime/manager" className={tabClassName}>
              Employees Overtime
              <Badge count={counts.employees} />
            </NavLink>
            <NavLink to="/overtime/follow-up" className={tabClassName}>
              Overtime Follow-up
              <Badge count={counts.followUp} />
            </NavLink>
          </>
        )}
        {user?.isProjectManager === true && (
          <>
            <NavLink
              to="/overtime/project-overtime-requests"
              className={tabClassName}
            >
              Project Overtime Requests
              <Badge count={counts.projectRequests} />
            </NavLink>
            <NavLink
              to="/overtime/project-overtime-history"
              className={tabClassName}
            >
              Overtime Approval History
            </NavLink>
          </>
        )}
      </nav>

      <Outlet key={user.id} context={counts} />
    </div>
  );
}
