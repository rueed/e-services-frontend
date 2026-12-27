import { useCallback, useEffect, useRef, useState } from "react";
import { api, countsChanged, refreshOvertimeList } from "./OvertimeApi";
import { useKeptState } from "../../hooks/useKeptState";

export function jordanMonth() {
  return new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Asia/Amman", year: "numeric", month: "2-digit",
  }).format(new Date());
}

export function useOvertimePage(path, defaults, clearSelection, paused = false) {
  const [filters, setFilters] = useKeptState(`overtime${path}.filters`, () => ({
    ...defaults, month: jordanMonth(),
  }));
  const [refresh, setRefresh] = useState(0);
  const [result, setResult] = useState(null);
  const refreshRequests = useCallback((background = false) => {
    if (background !== true) setResult(null);
    setRefresh((value) => value + 1);
  }, []);

  const hasBadge = path !== "/project-manager/history";
  const previousFilters = useRef(filters);
  useEffect(() => {
    const previous = previousFilters.current;
    previousFilters.current = filters;
    if (!hasBadge || previous === filters) return;
    if (["month", "projectId", "status", "email", "overtimeType"].some(key => previous[key] !== filters[key])) {
      window.dispatchEvent(new CustomEvent(countsChanged, {
        detail: { delay: filters.email && previous.email !== filters.email ? 250 : 0 },
      }));
    }
  }, [filters, hasBadge]);

  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(filters)) {
    if (value !== "") params.set(key, value);
  }
  const url = `${path}?${params}`;

  // Do not replace rows while the user is reviewing or editing them.
  const reviewing = useRef(paused);
  const deferred = useRef(null);
  useEffect(() => {
    reviewing.current = paused;
    if (!paused) deferred.current?.();
  }, [paused]);

  useEffect(() => {
    let controller;
    let timer;
    function reload() {
      if (reviewing.current) {
        deferred.current = reload;
        return;
      }
      deferred.current = null;
      window.clearTimeout(timer);
      controller?.abort();
      timer = window.setTimeout(() => load(true), 0);
    }

    async function load(background) {
      controller = new AbortController();
      const { signal } = controller;
      try {
        const data = await api(url, "GET", undefined, signal);
        if (signal.aborted) return;
        if (background && reviewing.current) {
          deferred.current = reload;
          return;
        }
        if (!Array.isArray(data?.items)) {
          throw new Error("Invalid overtime request list.");
        }
        const next = { ...data, url };
        setResult(previous => previous?.url === url && JSON.stringify(previous) === JSON.stringify(next)
          ? previous : next);
      } catch (error) {
        if (signal.aborted) return;
        if (background && reviewing.current) deferred.current = reload;
        else setResult({ url, error: error.message });
      }
    }
    timer = window.setTimeout(() => load(false), filters.email ? 250 : 0);
    if (hasBadge) window.addEventListener(refreshOvertimeList, reload);
    return () => {
      deferred.current = null;
      window.removeEventListener(refreshOvertimeList, reload);
      window.clearTimeout(timer);
      controller?.abort();
    };
  }, [url, refresh, filters.email, hasBadge]);

  function changeFilters(changes) {
    clearSelection?.();
    setFilters((previous) => ({ ...previous, ...changes }));
  }

  const loading = result?.url !== url;
  const list = loading ? null : result;
  return {
    filters, changeFilters, refreshRequests, loading,
    error: list?.error ?? "",
    requests: list?.items ?? [],
    projects: result?.projects ?? [],
  };
}
