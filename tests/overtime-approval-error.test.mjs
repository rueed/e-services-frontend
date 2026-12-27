import { test } from "node:test";
import assert from "node:assert/strict";
import { formatApprovalError } from "../src/pages/overtime/formatApprovalError.js";

const prefix = "Insufficient paid overtime balance for Marketing (2026-12-11 to 2027-01-06). ";

test("approval balance errors show available and required hours", () => {
  assert.equal(formatApprovalError(prefix + "Available: 840 minutes, required: 1500 minutes."),
    prefix + "Available: 14 hours, required: 25 hours.");
  assert.equal(formatApprovalError(prefix + "Available: 60 minutes, required: 90 minutes."),
    prefix + "Available: 1 hour, required: 1.5 hours.");
});

test("unrelated messages retain their original units", () => {
  const message = "Break required: 30 minutes.";
  assert.equal(formatApprovalError(message), message);
});
