import { useEffect, useRef, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { yupResolver } from "@hookform/resolvers/yup";
import { overtimePeriodValidation } from "./overtimePeriodValidation";
import { listDepartments } from "../../api/departmentsApi";
import { useAuth } from "../../context/AuthContext";
import { canManageOvertimePeriods, isAdmin } from "../../auth/access";
import { styles } from "../overtime/OvertimeStyles";
import PeriodNavigation from "./PeriodNavigation";
import "../overtime/overtime.css";
import {
  duration,
  formatDate,
  loadPeriods,
  getPeriodDateRange,
  savePeriod,
  statusOf,
  todayInJordan,
} from "./periods";

const blank = { departmentId: "", start: "", end: "", hours: "" };
const panel =
  "ot-card rounded-(--radius) border border-(--border) bg-(--surface) p-5";

//Overtime period page :
//-------------------------
//-Get the currently logged-in user
//-Check the user's initial permissions
//-Fetch departments from the backend
//-Handle loading and errors
//-Verify authorization and render PeriodManagement
export default function OvertimePeriodPage() {
  const { user } = useAuth();
  // Contains an array of departments (ID and name), the user ID (integer),
  // and a boolean tells whether fetching the data failed.
  const [departmentData, setDepartmentData] = useState(null);
  const [attempt, setAttempt] = useState(false);

  useEffect(() => {
    if (!isAdmin(user) && !user.isManager) return;

    const controller = new AbortController();

    listDepartments(controller.signal)
      .then((departments) => {
        if (!controller.signal.aborted)
          setDepartmentData({ departments, userId: user.id });
      })
      .catch(() => {
        if (!controller.signal.aborted)
          setDepartmentData({ departments: [], userId: user.id, failed: true });
        {
          /*
      - The backend is unavailable.
      - The user's session has expired.
      - The backend denies permission.
      - A network connection problem occurs.
      
      */
        }
      });

    return () => controller.abort();
  }, [user, attempt]);

  const isDepartmentDataForCurrentUser = departmentData?.userId === user.id;

  if (isAdmin(user) || user.isManager) {
    if (!isDepartmentDataForCurrentUser)
      return <p>Checking department access…</p>;

    if (departmentData.failed)
      return (
        <p>
          Unable to verify department access.{" "}
          <button
            className={styles.viewButton}
            onClick={() => setAttempt((prev) => !prev)}
          >
            Retry
          </button>
        </p>
      );
  }
  const departments = isDepartmentDataForCurrentUser
    ? departmentData.departments
    : [];
  //here we make sure that the loged in manager is an HR manager or the admin
  //finds the department object from the list of departments we sent
  if (!canManageOvertimePeriods(user, departments)) {
    return (
      <main className="page">
        <h1>Access denied</h1>
        <p>You do not have permission to view this page.</p>
      </main>
    );
  }
  {
    /*
    :: key={user.id} ::
    tells React to reset the component's internal state whenever the logged-in user changes.
    React will:
    1. Unmount the previous component.
    2. Mount a new component.
    3. Reset all internal state and form values.
    4. Run its useEffect again to fetch fresh periods.
    */
  }
  return <PeriodManagement key={user.id} departments={departments} />;
}
// PeriodManagement :
//-------------------------
// Creation and editing form
// PeriodNavigation
// Department filter
// Summary cards
// Overtime periods table

function PeriodManagement({ departments }) {
  const [periods, setPeriods] = useState(null);

  {
    /*
    - selected: "" means display current periods.
    - department: "" means display all departments.
     */
  }
  const [filters, setFilters] = useState({ selected: "", department: "" }); //selected :  is the period range
  const { selected, department } = filters;
  const [notification, setNotification] = useState({});
  const { error, message } = notification; //message : When the operation succeeds
  const today = todayInJordan();

  //initializing the React FORM and connecting yup validation
  const {
    register,
    control,
    reset,
    handleSubmit,
    formState: { errors, isSubmitting: saving }, //reutned object caontining information about the current state
  } = useForm({
    defaultValues: blank,
    resolver: yupResolver(overtimePeriodValidation),
    context: { periods, today }, //Passes additional information to Yup that is not part of the form itself.
  });

  const [editingId, start] = useWatch({ control, name: ["id", "start"] });

  const form = useRef(null); //useRef is a React hook that creates an object containing a property called current.
  // we will be connecting this form to the html form and the current contains the actual HTML form elements after reat mounts it
  useEffect(() => {
    const controller = new AbortController();

    async function fetchPeriods() {
      try {
        const data = await loadPeriods(controller.signal);
        setPeriods(data);
      } catch (error) {
        if (!controller.signal.aborted) {
          setNotification({ error: error.message });
        }
      }
    }

    fetchPeriods();

    return () => controller.abort();
  }, []); // runs once per mount

  if (!periods) return <p>{error || "Loading overtime periods…"}</p>;

  const isViewingHistory = Boolean(selected);
  const current = periods.filter((p) => statusOf(p, today) === "Current");
  const DateRanges = new Set(current.map(getPeriodDateRange));
  let rows;

  if (isViewingHistory) {
    rows = periods.filter((period) => {
      const matchesDateRange = getPeriodDateRange(period) === selected;
      const matchesDepartment =
        !department || period.departmentId === Number(department);

      return matchesDateRange && matchesDepartment;
    });
  } else {
    rows = current;
  }

  const totalMinutes = rows.reduce((sum, p) => sum + p.allocated, 0);
  const count = new Set(rows.map((p) => p.departmentId)).size;

  function resetForm(values = blank) {
    reset(values);
    setNotification({});
  }

  function edit({ id, departmentId, start, end, allocated }) {
    resetForm({ id, departmentId, start, end, hours: String(allocated / 60) });
    form.current.scrollIntoView({ block: "nearest" });
  }

  async function submit(draft) {
    setNotification({});
    try {
      const saved = await savePeriod(draft);
      setPeriods(
        draft.id
          ? periods.map((p) => (p.id === saved.id ? saved : p))
          : [...periods, saved],
      );
      const status = statusOf(saved, today);
      const successMessage =
        (draft.id ? "Period updated." : "Period saved.") +
        (status === "Current"
          ? ""
          : " " + status + " periods are outside the current list.");
      reset(blank);
      setNotification({ message: successMessage });
    } catch (failure) {
      setNotification({ error: failure.message });
    }
  }

  return (
    <main className="ot grid min-w-0 gap-5">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="m-0! text-2xl! font-semibold">Overtime Period</h1>
        </div>
        <PeriodNavigation
          disabled={saving}
          periods={periods}
          today={today}
          selectedRange={selected}
          currentRange={
            DateRanges.size === 1 ? getPeriodDateRange(current[0]) : ""
          }
          onRangeChange={(range) => {
            resetForm();
            setFilters({ selected: range, department: "" });
          }}
        />
      </header>

      {/*- If isViewingHistory is true, display the selected previous periods, applying the department filter if specified.
          - If isViewingHistory is false, display current periods. */}
      {isViewingHistory ? (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <strong className={styles.mutedText}>
            Previous period · Read-only
          </strong>
          <label className={styles.field}>
            Department
            <select
              className={styles.filterControl}
              value={department}
              onChange={(e) =>
                setFilters({ selected, department: e.target.value })
              }
            >
              <option value="">All Departments</option>
              {departments.map(({ id, name }) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </select>
          </label>
        </div>
      ) : (
        <form
          ref={form}
          className={panel}
          noValidate
          onChange={() => {
            if (error || message) setNotification({});
          }}
          onSubmit={handleSubmit(submit, () => setNotification({}))}
        >
          <fieldset disabled={saving} className="min-w-0">
            <h2 className={styles.sectionHeading}>
              {editingId ? "Edit" : "Create"} Overtime Period
            </h2>
            <div className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              {/*//////////////////////// */}
              <label className={styles.field}>
                Department
                <select
                  className={styles.fieldControl}
                  {...register("departmentId")}
                  required
                >
                  <option value="">Select department</option>
                  {/*we map the departments to be options inside the select   */}
                  {departments.map(({ id, name }) => (
                    <option key={id} value={id}>
                      {name}
                    </option>
                  ))}
                </select>
                {errors.departmentId && (
                  <span className={styles.fieldError}>
                    {errors.departmentId.message}
                  </span>
                )}
              </label>
              {/*//////////////////////// */}
              <label className={styles.field}>
                Start Date
                <input
                  className={styles.fieldControl}
                  required
                  {...register("start")}
                  max={today}
                  type="date"
                />
                {errors.start && (
                  <span className={styles.fieldError}>
                    {errors.start.message}
                  </span>
                )}
              </label>
              {/*//////////////////////// */}
              <label className={styles.field}>
                End Date
                <input
                  className={styles.fieldControl}
                  required
                  {...register("end")}
                  type="date"
                  min={start}
                />
                {errors.end && (
                  <span  className={styles.fieldError}>
                    {errors.end.message}
                  </span>
                )}
              </label>
              {/*//////////////////////// */}
              <label className={styles.field}>
                Allocated Paid Hours
                <input
                  className={styles.fieldControl}
                  required
                  {...register("hours")}
                  type="number"
                  min="0"
                  step="any"
                  placeholder="0"
                />
                {errors.hours && (
                  <span className={styles.fieldError}>
                    {errors.hours.message}
                  </span>
                )}
              </label>
              {/*//////////////////////// */}
            </div>
            <div className="mt-5 flex flex-wrap items-center justify-end gap-3">
              {error && <span className={styles.fieldError}>{error}</span>}
              {message && (
                <span className="text-(color:--success)">{message}</span>
              )}
              {editingId && (
                <button
                  type="button"
                  className={styles.viewButton}
                  onClick={() => resetForm()}
                >
                  Cancel Editing
                </button>
              )}
              <button
                type="submit"
                className={
                  styles.actionButton +
                  " bg-(--primary) text-white hover:bg-(--primary-hover)"
                }
              >
                {editingId ? "Update" : "Save"} Period
              </button>
            </div>
          </fieldset>
        </form>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <div className={panel}>
          Total Allocated Paid Hours
          <strong className="mt-2 block text-2xl text-(color:--primary)">
            {duration(totalMinutes)}
            {/*convert minutes to hours and minutes format  */}
          </strong>
        </div>
        <div className={panel}>
          Departments
          <strong className="mt-2 block text-2xl">{count}</strong>
        </div>
      </div>
      {/*====================Displaing the table of Overtime Periods================================== */}
      <section className={panel + " min-w-0"}>
        <h2 className={styles.sectionHeading}>Overtime Periods</h2>
        <div className="mt-4 overflow-x-auto rounded-(--radius-sm) border border-(--border)">
          <table className="w-full">
            <thead>
              <tr>
                {[
                  "Department",
                  "Start Date",
                  "End Date",
                  "Allocated Paid Hours",
                  "Last Updated",
                  "Status",
                ].map((label) => (
                  <th key={label} className={styles.tableHeader}>
                    {label}
                  </th>
                ))}
                {!isViewingHistory && (
                  <th className={styles.tableHeader}>Actions</th>
                )}
              </tr>
            </thead>
            <tbody>
              {rows.map((p) => (
                <tr key={p.id}>
                  <td className={styles.tableCell}>{p.department}</td>
                  <td className={styles.tableCell}>{formatDate(p.start)}</td>
                  <td className={styles.tableCell}>{formatDate(p.end)}</td>
                  <td className={styles.tableCell}>{duration(p.allocated)}</td>
                  <td className={styles.tableCell}>{formatDate(p.updated)}</td>
                  <td className={styles.tableCell}>
                    <span
                      className={
                        isViewingHistory
                          ? styles.mutedText
                          : "text-(color:--success)"
                      }
                    >
                      {statusOf(p, today)}
                    </span>
                  </td>
                  {!isViewingHistory && (
                    <td className={styles.tableCell}>
                      <button
                        disabled={saving}
                        className={styles.viewButton}
                        onClick={() => edit(p)}
                      >
                        Edit
                      </button>
                    </td>
                  )}
                </tr>
              ))}
              {!rows.length && (
                <tr>
                  <td
                    className="p-6 text-center"
                    colSpan={isViewingHistory ? 6 : 7}
                  >
                    {!periods.length
                      ? "No periods configured."
                      : isViewingHistory
                        ? "No historical records for this selection."
                        : "No current overtime periods."}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </main>
  );
}
