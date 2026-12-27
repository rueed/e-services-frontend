import { useEffect, useSyncExternalStore } from "react";
import { countsChanged } from "./OvertimeApi";

function readStorage(userId, tab) {
  try {
    return localStorage.getItem(`overtime.${userId}.${tab}`) ?? "";
  } catch {
    return "";
  }
}

// Keep the old timestamp as a fixed cutoff for approvals read before pagination.
export function lastApprovalSeen(userId, tab) {
  return readStorage(userId, tab);
}

function parseIds(value) {
  try {
    const ids = JSON.parse(value || "[]");
    return Array.isArray(ids) ? ids.filter(Number.isInteger) : [];
  } catch {
    return [];
  }
}

export function seenApprovalIds(userId, tab) {
  return parseIds(readStorage(userId, tab + ".ids"));
}

function subscribe(listener) {
  window.addEventListener("storage", listener);
  window.addEventListener(countsChanged, listener);
  return () => {
    window.removeEventListener("storage", listener);
    window.removeEventListener(countsChanged, listener);
  };
}

export function useApprovalUpdates(userId, tab, requests, viewedRequest) {
  const key = `overtime.${userId}.${tab}`;
  const cutoff = useSyncExternalStore(subscribe, () => lastApprovalSeen(userId, tab));
  const storedIds = useSyncExternalStore(subscribe, () => readStorage(userId, tab + ".ids"));
  const seen = new Set(parseIds(storedIds));

  // A page load, a month change or a background refresh is not a read.
  useEffect(() => {
    if (viewedRequest?.status !== "Approved" || !(viewedRequest.reviewedAt > cutoff)) return;
    const ids = new Set(seenApprovalIds(userId, tab));
    if (ids.has(viewedRequest.id)) return;
    ids.add(viewedRequest.id);
    try {
      localStorage.setItem(key + ".ids", JSON.stringify([...ids]));
    } catch {
      return;
    }
    window.dispatchEvent(new Event(countsChanged));
  }, [key, userId, tab, viewedRequest, cutoff]);

  return requests.filter(
    request => request.status === "Approved" && request.reviewedAt > cutoff && !seen.has(request.id),
  ).length;
}
