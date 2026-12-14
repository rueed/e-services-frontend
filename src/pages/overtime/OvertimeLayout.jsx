import { Outlet, NavLink } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import { styles } from "./OvertimeStyles";

export default function OvertimeLayout() {
  const { user } = useAuth();

  function tabClassName({ isActive }) {
    const color = isActive
      ? "bg-(--primary-soft) text-(color:--primary)"
      : "text-(color:--text-muted)";
    return `${styles.tab} ${color}`;
  }

  return (
    <div className="w-full max-w-[1400px] mx-auto my-0 p-4 md:py-6 box-border">
      {/* Navigation Tabs */}
      <nav className="flex flex-wrap gap-2 rounded-(--radius) border border-(--border) bg-(--surface) p-2 mb-4">
        <NavLink
          to="/overtime"
          end
          className={tabClassName}
        >
          My Overtime
        </NavLink>

        {user?.isManager && (
          <NavLink
            to="/overtime/manager"
            className={tabClassName}
          >
            Employees Overtime
          </NavLink>
        )}
        {user?.isProjectManager === true && (
          <>
            <NavLink
              to="/overtime/project-overtime-requests"
              className={tabClassName}
            >
              Project Overtime Requests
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

      <Outlet />
    </div>
  );
}
