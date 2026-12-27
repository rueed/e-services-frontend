import { test } from "node:test";
import assert from "node:assert/strict";
import { findFollowUp } from "../src/pages/overtime/findFollowUp.js";

const options = { count: 1, month: "2026-12", pageSize: 10, cutoff: "", readIds: [11] };

test("December badge locates the unread November approval without marking it read", async () => {
  const get = async ({ month }) => {
    const items = month ? [{ id: month === "2026-12" ? 11 : 12, reviewedAt: "2026-11-21" }] : [];
    return { items, totalCount: items.length, pageNumber: 1 };
  };
  const result = await findFollowUp({ ...options, get });
  assert.deepEqual(result, { status: "Approved", month: "2026-11", page: 1, id: 12 });
  assert.deepEqual(options.readIds, [11]);
});

test("returns stay actionable regardless of month", async () => {
  const get = async () => ({ totalCount: 1, items: [{ id: 13 }] });
  const result = await findFollowUp({ ...options, get });
  assert.equal(result.status, "ReturnedByProjectManager");
  assert.equal(result.id, 13);
});

test("search respects the read cutoff and converts search offsets to the displayed page size", async () => {
  const get = async ({ pageNumber }) => ({
    pageNumber, totalCount: pageNumber ? 53 : 0,
    items: Array.from({ length: pageNumber === 1 ? 50 : 3 }, (_, i) => ({
      id: (pageNumber - 1) * 50 + i + 1, reviewedAt: pageNumber === 1 ? "2025" : "2026",
    })),
  });
  const result = await findFollowUp({ ...options, get, cutoff: "2025", pageSize: 25 });
  assert.equal(result.page, 3);
  assert.equal(result.id, 51);
});
