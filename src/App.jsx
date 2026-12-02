import Timesheet from "./pages/timesheet/Timesheet";

export default function App() {
  // replace with the authenticated user's real role later
  return <Timesheet role="manager" />; //this prop is being passed as a JS object
}
