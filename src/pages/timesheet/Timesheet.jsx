import { useState } from "react";

import MyTasks from "./MyTasks";
import History from "./History";
import SubmittedWeeks from "./SubmittedWeeks";
import AddTask from "./AddTask";
import AddProject from "./AddProject";
import "./timesheet.css";

export default function Timesheet(props) {
  const role = props.role === undefined ? "Employee" : props.role;

  const [page, setPage] = useState("My Tasks");
  const [showHistory, setShowHistory] = useState(false);

  const [unsaved, setUnsaved] = useState(false); //[true , false , saving]

  const isManager = role.toLowerCase() === "manager";
  const isProjectManager = role.toLowerCase() === "project manager";

  const pages = isManager
    ? [, "Employees Tasks", "Add Task"]
    : isProjectManager
      ? [, "Add Project"]
      : ["My Tasks"];

  const active = pages.includes(page)
    ? page
    : isManager
      ? "Employees Tasks"
      : isProjectManager
        ? "Add Project"
        : "My Tasks";

  // handel opening different pags
  function changePage(name) {
    if (name === active) return;
    if (unsaved === "saving") return;
    if (unsaved && !window.confirm("Discard unsaved timesheet changes?"))
      return;

    setUnsaved(false);
    setPage(name);
  }
  return (
    <div className="ts">
      <nav className="nav ts-nav">
        <span className="nav-brand">Timesheet</span>
        {pages.map((name) => (
          <button
            key={name}
            className={`nav-tab ${active === name ? "active" : ""}`}
            onClick={() => changePage(name)}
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

      {/* //passing a function to a page called callback prop  */}
      <main className="page-wide">
        {active === "My Tasks" && <MyTasks onUnsavedChange={setUnsaved} />}
        {active === "Employees Tasks" && <SubmittedWeeks />}
        {active === "Add Task" && <AddTask key={props.managerId} />}
        {active === "Add Project" && <AddProject />}
      </main>

      {showHistory && <History onClose={() => setShowHistory(false)} />}
    </div>
  );
}
