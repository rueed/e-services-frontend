import { useCallback, useEffect, useState } from "react";
import { api } from "./OvertimeApi";
import { useKeptState } from "../../hooks/useKeptState";

export function jordanMonth() {
  return new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Asia/Amman", year: "numeric", month: "2-digit",
  }).format(new Date());
}

export function useOvertimePage(path, defaults, clearSelection) {
  // filters, month and page are kept per list while the user visits other pages
  const [filters, setFilters] = useKeptState(`overtime${path}.filters`, defaults);
  const [pageNumber, setPageNumber] = useKeptState(`overtime${path}.page`, 1);
  const [pageSize, setPageSize] = useKeptState(`overtime${path}.pageSize`, 10);
  const [refresh, setRefresh] = useState(0);
  const [result, setResult] = useState(null);
  const refreshRequests = useCallback((background = false) => {
    if (background !== true) setResult(null);
    setRefresh((value) => value + 1);
  }, []);

  const params = new URLSearchParams({ pageNumber, pageSize });
  for (const [key, value] of Object.entries(filters)) {
    if (value !== "") params.set(key, value);
  }
  const url = `${path}?${params}`;

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const data = await api(url, "GET", undefined, controller.signal);
        if (controller.signal.aborted) return;
        if (!Array.isArray(data?.items) || !Number.isInteger(data.pageNumber)) {
          throw new Error("Invalid overtime page response.");
        }
        // The last row on a page may have left this queue.
        if (data.pageNumber !== pageNumber) {
          setPageNumber(data.pageNumber);
          return;
        }
        setResult({ ...data, url });
      } catch (error) {
        if (!controller.signal.aborted) setResult({ url, error: error.message });
      }
    }
    const timer = window.setTimeout(load, filters.email ? 250 : 0);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [url, pageNumber, refresh, filters.email, setPageNumber]);

  function changeFilters(changes, page = 1) {
    clearSelection?.();
    setPageNumber(page);
    setFilters((previous) => ({ ...previous, ...changes }));
  }

  function changePage(number, size = pageSize) {
    clearSelection?.();
    setPageNumber(number);
    setPageSize(size);
  }

  const loading = result?.url !== url;
  const page = loading ? null : result;
  return {
    filters, changeFilters, refreshRequests, loading,
    error: page?.error ?? "",
    requests: page?.items ?? [],
    projects: result?.projects ?? [],
    pagination: { pageNumber, pageSize, totalCount: page?.totalCount ?? 0, changePage },
  };
}
