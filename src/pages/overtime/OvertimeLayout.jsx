import { useEffect, useState } from "react";
import { Outlet, NavLink, useLocation } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import {
  api,
  countsChanged,
  overtimeChanged,
  refreshOvertimeList,
} from "./OvertimeApi";
import { lastApprovalSeen, seenApprovalIds } from "./useApprovalUpdates";
import { readKept } from "../../hooks/useKeptState";
import { jordanMonth } from "./useOvertimePage";
import "./overtime.css";

// Use the same filters as each list, excluding sorting and pagination.
function listFilters(path, monthly = false) {
  const { month, projectId, email, status, overtimeType } = readKept(
    `overtime${path}.filters`,
    {},
  );
  return {
    month: monthly ? month || jordanMonth() : undefined,
    projectId: projectId ? Number(projectId) : undefined,
    email: email || undefined,
    status: status || undefined,
    overtimeType: overtimeType || undefined,
  };
}

function Badge({ count }) {
  if (!count) return null;

  return <span className="ot-tab-badge">{count}</span>;
}

export default function OvertimeLayout() {
  const { user, token } = useAuth();
  const { pathname } = useLocation();
  const [notifications, setNotifications] = useState(null);
  const counts = notifications?.userId === user.id ? notifications : {};

  useEffect(() => {
    let controller;
    let pending;
    let reloadList = false;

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
        const path = params.size
          ? `/notification-counts?${params}`
          : "/notification-counts";
        const data = await api(
          path,
          "POST",
          {
            submissionsFilters: listFilters("/requests/returned", true),
            followUpFilters: listFilters("/manager/follow-up", true),
            employeesFilters: listFilters("/manager/requests"),
            projectFilters: listFilters("/project-manager/requests"),
            submissions: seenApprovalIds(user.id, "submissionsSeen"),
            followUp: seenApprovalIds(user.id, "followUpSeen"),
          },
          signal,
        );
        if (!signal.aborted) {
          setNotifications((previous) =>
            previous?.userId === user.id &&
            Object.keys(data).every((key) => previous[key] === data[key])
              ? previous
              : { ...data, userId: user.id },
          );
        }
      } catch {
        if (!signal.aborted) setNotifications(null);
      }
    }

    // A status change can replace a row without changing the count.
    function schedule(event) {
      if (
        event?.type === "storage" &&
        event.key &&
        !event.key.startsWith(`overtime.${user.id}.`)
      )
        return;
      reloadList ||=
        event?.type === overtimeChanged ||
        event?.type === "focus" ||
        event?.type === "poll";
      controller?.abort();
      window.clearTimeout(pending);
      pending = window.setTimeout(() => {
        if (reloadList) window.dispatchEvent(new Event(refreshOvertimeList));
        reloadList = false;
        refreshCounts();
      }, event?.detail?.delay ?? 0);
    }

    schedule();
    const events = [overtimeChanged, countsChanged, "focus", "storage"];
    for (const event of events) window.addEventListener(event, schedule);
    const timer = window.setInterval(() => {
      if (!document.hidden) schedule({ type: "poll" });
    }, 30000);

    return () => {
      controller?.abort();
      window.clearTimeout(pending);
      for (const event of events) window.removeEventListener(event, schedule);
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
        <NavLink to="/overtime" end className={tabClassName}>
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
