import { Outlet, NavLink } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import { styles } from "./OvertimeStyles";

export default function OvertimeLayout() {
  const { user } = useAuth();

  return (
    <div className="w-full max-w-[1000px] mx-auto my-0 p-4 md:py-6 box-border">
      {/* Navigation Tabs */}
      <nav className="flex flex-wrap gap-2 rounded-(--radius) border border-(--border) bg-(--surface) p-2 mb-4">
        <NavLink
          to="/overtime"
          end
          className={({ isActive }) =>
            `${styles.tab} ${
              isActive
                ? "bg-(--primary-soft) text-(color:--primary)"
                : "text-(color:--text-muted)"
            }`
          }
        >
          My Overtime
        </NavLink>

        {user?.isManager && (
          <NavLink
            to="/overtime/manager"
            className={({ isActive }) =>
              `${styles.tab} ${
                isActive
                  ? "bg-(--primary-soft) text-(color:--primary)"
                  : "text-(color:--text-muted)"
              }`
            }
          >
            Employees Overtime
          </NavLink>
        )}
      </nav>

      <Outlet />
    </div>
  );
}
