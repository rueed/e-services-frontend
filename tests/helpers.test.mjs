import { encryptedFetch } from './encryptedFetch.mjs';
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  sunday,
  weekDays,
  dayTotal,
  timeLabel,
  addDays,
  statusLabel,
} from "../src/pages/timesheet/helpers.js";

process.env.VITE_API_URL ??= "https://localhost:7296";
const { api } = await import("../src/pages/timesheet/timesheetApi.js");

test("the work week is Sunday through Thursday", () => {
  assert.equal(sunday("2026-11-19"), "2026-11-15");
  assert.deepEqual(weekDays("2026-11-15"), [
    "2026-11-15",
    "2026-11-16",
    "2026-11-17",
    "2026-11-18",
    "2026-11-19",
  ]);
});

test("week navigation works across month and year boundaries", () => {
  assert.equal(addDays("2026-12-27", 7), "2027-01-03");
});

test("minutes are added for one day, not the whole week", () => {
  const rows = [
    {
      cells: [
        { workDate: "2026-11-15", minutes: 180 },
        { workDate: "2026-11-16", minutes: 120 },
      ],
    },
    { cells: [{ workDate: "2026-11-15", minutes: 300 }] },
  ];
  assert.equal(dayTotal(rows, "2026-11-15"), 480);
  assert.equal(dayTotal(rows, "2026-11-16"), 120);
  assert.equal(dayTotal(rows, "2026-11-17"), 0);
  assert.equal(timeLabel(510), "8h 30m");
  assert.equal(statusLabel("Submitted"), "Pending review");
});

test("API sends the expected request and accepts an empty 204 response", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (url, options) => {
    assert.ok(url.endsWith("/day"));
    assert.equal(options.method, "PUT");
    assert.deepEqual(JSON.parse(options.body), {
      workDate: "2026-11-15",
      entries: [{ entryId: 1, hours: 8, minutes: 0 }],
    });
    return new Response(null, { status: 204 });
  };
  try {
    await api("/day", "PUT", {
      workDate: "2026-11-15",
      entries: [{ entryId: 1, hours: 8, minutes: 0 }],
    });
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("API displays the backend business-rule error", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = encryptedFetch(async () =>
    Response.json(
      {
        message: "Each working day must have at least 8 hours.",
      },
      { status: 400 },
    ));
  try {
    await assert.rejects(
      api("/submit", "POST", { weekStart: "2026-11-15" }),
      /Each working day must have at least 8 hours/,
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});
