import { Outlet } from "react-router-dom";

export default function OvertimeLayout() {
  return (
    <div className="w-full max-w-[1000px] mx-auto my-0 p-4 md:py-6 box-border">
      <Outlet />
      {/*It is a placeholder where React Router renders the currently selected child route. */}
    </div>
  );
}
