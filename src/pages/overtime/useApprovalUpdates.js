import { useEffect, useState } from "react";
import { overtimeChanged } from "./OvertimeApi";

export function lastApprovalSeen(userId, tab) {
  try {
    return localStorage.getItem(`overtime.${userId}.${tab}`) ?? "";
  } catch {
    return "";
  }
}

// Keep the old timestamp as a fixed cutoff for approvals read before pagination.
export function seenApprovalIds(userId, tab) {
  try {
    const ids = JSON.parse(localStorage.getItem(`overtime.${userId}.${tab}.ids`) ?? "[]");
    return Array.isArray(ids) ? ids.filter(Number.isInteger) : [];
  } catch {
    return [];
  }
}

export function useApprovalUpdates(userId, tab, requests, paused, refresh) {
  const [seenOnEntry] = useState(() => new Set(seenApprovalIds(userId, tab)));
  const cutoff = lastApprovalSeen(userId, tab);

  useEffect(() => {
    if (paused) return;
    function refreshList() {
      if (!document.hidden) refresh(true);
    }
    window.addEventListener("focus", refreshList);
    const timer = window.setInterval(refreshList, 30000);
    return () => {
      window.removeEventListener("focus", refreshList);
      window.clearInterval(timer);
    };
  }, [paused, refresh]);

  useEffect(() => {
    if (paused || document.hidden) return;
    const seen = new Set(seenApprovalIds(userId, tab));
    const before = seen.size;
    for (const request of requests) {
      if (request.status === "Approved" && request.reviewedAt > cutoff) {
        seen.add(request.id);
      }
    }
    if (before === seen.size) return;
    try {
      localStorage.setItem(`overtime.${userId}.${tab}.ids`, JSON.stringify([...seen]));
      window.dispatchEvent(new Event(overtimeChanged));
    } catch {
      // Keep the list usable when browser storage is disabled.
    }
  }, [paused, requests, tab, userId, cutoff]);

  return requests.filter(
    (request) => request.status === "Approved" && request.reviewedAt > cutoff && !seenOnEntry.has(request.id),
  ).length;
}
