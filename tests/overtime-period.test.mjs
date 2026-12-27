import { test } from "node:test";
import assert from "node:assert/strict";
import { canManageOvertimePeriods } from "../src/auth/access.js";

test("direct management access is limited to admins and managers in HR", () => {
  const departments = [{ id: 7, name: "HR" }, { id: 8, name: "Engineering" }];
  const manager = { isManager: true, departmentId: 7 };
  assert.equal(canManageOvertimePeriods({ role: "Admin" }, []), true);
  assert.equal(canManageOvertimePeriods(manager, departments), true);
  assert.equal(canManageOvertimePeriods(manager, [{ id: 7, name: " Human Resources " }]), true);
  assert.equal(canManageOvertimePeriods({ ...manager, departmentId: 8 }, departments), false);
  assert.equal(canManageOvertimePeriods({ ...manager, isManager: false }, departments), false);
  assert.equal(canManageOvertimePeriods(manager, []), false);
  assert.equal(canManageOvertimePeriods(null, departments), false);
});
import {
  available, duration, previousRanges, statusOf,
} from "../src/pages/overtime-period/periods.js";
import { overtimePeriodValidation } from "../src/pages/overtime-period/overtimePeriodValidation.js";

const today = "2026-12-23";
const rows = [
  { id: 1, departmentId: 7, start: "2026-12-16", end: "2027-01-10", allocated: 14400, used: 6300, reserved: 2700 },
  { start: "2026-12-01", end: "2026-12-15" },
  { start: "2026-12-01", end: "2026-12-15" },
  { start: "2026-12-03", end: "2026-12-17" },
  { start: "2026-11-23", end: "2026-12-11" },
];
const draft = { departmentId: 7, start: "2027-01-10", end: "2027-01-10", hours: "0" };

test("inclusive Jordan date ranges and grouped history use actual boundaries", () => {
  assert.equal(statusOf(rows[0], "2026-12-16"), "Current");
  assert.equal(statusOf(rows[0], "2027-01-10"), "Current");
  assert.equal(statusOf(rows[0], "2027-01-11"), "Previous");
  assert.equal(statusOf(rows[0], "2026-12-15"), "Upcoming");
  assert.deepEqual(previousRanges(rows, today), [
    "2026-11-23/2026-12-11", "2026-12-01/2026-12-15", "2026-12-03/2026-12-17",
  ]);
  assert.equal(duration(available(rows[0])), "90h");
  assert.equal(duration(-90), "−1h 30m");
});

test("overlap is inclusive, department-specific and excludes the edited period", () => {
  const context = { periods: rows, today: draft.start };
  const validate = fields => overtimePeriodValidation.validateSync({ ...draft, ...fields }, { context });
  assert.throws(() => validate({ departmentId: "7" }), /overlap/);
  assert.equal(validate({ id: 1 }).id, 1);
  assert.equal(validate({ departmentId: "8" }).departmentId, 8);
  assert.equal(validate({ departmentId: 9 }).hours, 0);
});

test("period fields are required and dates and hours must be valid", () => {
  const context = { periods: [], today: draft.start };
  const valid = fields => overtimePeriodValidation.isValidSync({ ...draft, ...fields }, { context });
  for (const key of Object.keys(draft)) assert.equal(valid({ [key]: "" }), false);
  assert.equal(valid({ hours: "-1" }), false);
  assert.equal(valid({ hours: "1.5" }), true);
  assert.equal(valid({ end: "2027-01-09" }), false);
  assert.equal(valid({ end: "2027-02-30" }), false);
  assert.equal(valid({ start: "2027-01-11", end: "2027-01-12" }), false);
});
