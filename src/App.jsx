import Timesheet from "./pages/timesheet/Timesheet";

export default function App() {
  // replace with the authenticated user's real role later
  return <Timesheet role="project manager" />; //this prop is being passed as a JS object
}
