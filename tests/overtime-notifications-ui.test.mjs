import { test } from "node:test";
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";
import { createServer } from "vite";
import axios from "axios";

test("Overtime tab badges and request lists", async t => {
  const { window } = new JSDOM('<div id="root"></div>', {
    url: "https://localhost/", pretendToBeVisual: true,
  });
  const { document, localStorage, sessionStorage, Event, CustomEvent } = window;
  Object.assign(globalThis, { window, document, localStorage, sessionStorage, Event, CustomEvent,
    IS_REACT_ACT_ENVIRONMENT: true });
  const { act, createElement: h } = await import("react");
  const { createRoot } = await import("react-dom/client");
  const { MemoryRouter, Routes, Route } = await import("react-router-dom");
  const vite = await createServer({
    mode: "test", server: { middlewareMode: true, hmr: false, watch: null },
    optimizeDeps: { noDiscovery: true },
    define: { "import.meta.env.VITE_API_URL": JSON.stringify("https://example.test") },
  });
  const root = createRoot(document.querySelector("#root"));
  const adapter = axios.defaults.adapter;
  t.after(async () => {
    await act(() => root.unmount());
    axios.defaults.adapter = adapter;
    await vite.close();
    window.close();
  });

  let poll;
  t.mock.method(window, "setInterval", (fn, delay) => {
    if (delay === 30000) poll = fn;
    return 1;
  });
  t.mock.method(globalThis, "fetch", async () => Response.json([]));
  const { AuthContext } = await vite.ssrLoadModule("/src/context/AuthContext.js");
  const load = async file => (await vite.ssrLoadModule("/src/pages/overtime/" + file + ".jsx")).default;
  let rows, tab, filterKey, readKey, requests, counts, hold;
  const date = "2026-01-05T12:00:00";
  const row = (id, status) => ({
    id, status, projectId: 7, projectName: "Design", employeeName: "Employee " + id,
    overtimeType: "Project", startDateTime: date, endDateTime: date,
    submittedAt: date, reviewedAt: date, totalMinutes: 60,
  });
  axios.defaults.adapter = async config => {
    const url = new URL(config.url, "https://example.test");
    let data;
    if (url.pathname === "/notification-counts") {
      const body = JSON.parse(config.data);
      counts.push(body);
      const items = rows(body[filterKey]);
      const returned = tab === "mySubmissions" ? "ReturnedByManager" : "ReturnedByProjectManager";
      data = { [tab]: items.filter(item => {
        if (tab === "employees") return item.status === "Submitted";
        if (tab === "projectRequests") return item.status === "ApprovedByManager";
        return item.status === returned || (item.status === "Approved" && !body[readKey].includes(item.id));
      }).length };
    } else if (url.searchParams.has("month") && !url.pathname.endsWith("/project-totals")) {
      const params = Object.fromEntries(url.searchParams);
      requests.push(params);
      data = { items: rows(params), projects: [{ id: 7, name: "Design" }] };
    } else data = [];
    if (hold) await hold(config.signal);
    return { data, config, status: 200, headers: {} };
  };
  const Layout = await load("OvertimeLayout");
  const user = { id: 8, isManager: true, isProjectManager: true };
  const settle = async () => {
    // The layout schedules the refresh, then the list schedules its fetch.
    for (let i = 0; i < 2; i++) await act(() => new Promise(resolve => setTimeout(resolve, 15)));
  };
  async function mount(file) {
    await act(() => root.render(null));
    requests = [];
    counts = [];
    const Page = await load(file);
    await act(() => root.render(h(AuthContext.Provider, { value: { user } },
      h(MemoryRouter, { key: file }, h(Routes, null,
        h(Route, { element: h(Layout) }, h(Route, { index: true, element: h(Page) })))))));
    await settle();
  }
  const badge = () => Number(document.querySelector(".ot-tab-badge")?.textContent ?? 0);
  async function click(button) {
    await act(() => button.click());
    await settle();
  }

  for (const [file, field, key, storage, returned] of [
    ["ReturnedRequests", "mySubmissions", "submissions", "submissionsSeen", "ReturnedByManager"],
    ["OvertimeFollowUp", "followUp", "followUp", "followUpSeen", "ReturnedByProjectManager"],
  ]) {
    await t.test(file + " uses its own month and marks only opened approvals read", async () => {
      tab = field;
      readKey = key;
      filterKey = key + "Filters";
      const storageKey = "overtime.8." + storage + ".ids";
      let initial;
      rows = ({ month }) => {
        initial ??= month;
        return month === initial ? [] : [row(11, "Approved"), row(12, returned), row(13, "Approved")];
      };
      await mount(file);
      assert.ok(initial);
      assert.equal(badge(), 0);
      assert.equal(counts[0][filterKey].month, initial);
      await click(document.querySelector('[aria-label="Previous month"]'));
      assert.notEqual(requests.at(-1).month, initial);
      assert.equal(counts.at(-1)[filterKey].month, requests.at(-1).month);
      assert.equal(badge(), 3);
      assert.equal(localStorage.getItem(storageKey), null);
      const views = [...document.querySelectorAll("tbody button")].filter(b => b.textContent.includes("View Request"));
      await click(views[0]);
      assert.deepEqual(JSON.parse(localStorage.getItem(storageKey)), [11]);
      assert.equal(badge(), 2);
      assert.equal(requests.length, 2);
      await mount(file);
      assert.equal(badge(), 2);
      localStorage.setItem(storageKey, "[11,13]");
      await act(() => {
        window.dispatchEvent(new window.StorageEvent("storage", { key: storageKey }));
      });
      await settle();
      assert.equal(badge(), 1);
      assert.equal(requests.length, 1);
      assert.doesNotMatch(document.body.textContent, /unread .*approval/);
      await click(document.querySelector('[aria-label="Next month"]'));
      assert.equal(badge(), 0);
      assert.deepEqual(JSON.parse(localStorage.getItem(storageKey)), [11, 13]);
    });
  }

  for (const [file, field, filter, status] of [
    ["ManagerOvertime", "employees", "employeesFilters", "Submitted"],
    ["ProjectOvertimeRequests", "projectRequests", "projectFilters", "ApprovedByManager"],
  ]) {
    await t.test(file + " refreshes filtered rows on focus, poll and mutation", async () => {
      tab = field;
      filterKey = filter;
      let current = [];
      rows = () => current;
      await mount(file);
      const select = document.querySelector("#project");
      select.value = "7";
      await act(() => select.dispatchEvent(new Event("change", { bubbles: true })));
      await settle();
      assert.equal(counts.at(-1)[filter].projectId, 7);
      current = [row(17, status)];
      await act(() => { window.dispatchEvent(new Event("focus")); });
      await settle();
      assert.equal(badge(), 1);
      assert.match(document.querySelector("tbody").textContent, /Employee 17/);
      current = [row(18, status)];
      poll();
      await settle();
      assert.match(document.querySelector("tbody").textContent, /Employee 18/);
      current = [];
      await act(() => {
        window.dispatchEvent(new Event("overtime:changed"));
        window.dispatchEvent(new Event("overtime:changed"));
      });
      await settle();
      assert.equal(badge(), 0);
      assert.doesNotMatch(document.querySelector("tbody").textContent, /Employee 18/);
      assert.equal(requests.length, 5);
      assert.equal(counts.length, 5);
      assert.ok(requests.slice(1).every(params => params.projectId === "7"));

      current = [row(19, status)];
      poll();
      await settle();
      const checkbox = document.querySelector('tbody input[type="checkbox"]');
      await click(checkbox);
      current = [];
      poll();
      await settle();
      assert.equal(checkbox.checked, true);
      assert.equal(requests.length, 6);
      await click(checkbox);
      assert.equal(requests.length, 7);
      assert.doesNotMatch(document.querySelector("tbody").textContent, /Employee 19/);
    });
  }

  for (const [file, field, filter, status] of [
    ["ReturnedRequests", "mySubmissions", "submissionsFilters", "ReturnedByManager"],
    ["ManagerOvertime", "employees", "employeesFilters", "Submitted"],
    ["OvertimeFollowUp", "followUp", "followUpFilters", "ReturnedByProjectManager"],
    ["ProjectOvertimeRequests", "projectRequests", "projectFilters", "ApprovedByManager"],
    ["ProjectOvertimeHistory", null, null, "Approved"],
  ]) {
    await t.test(file + " shows the entire selected month in one table", async () => {
      tab = field;
      filterKey = filter;
      let current;
      rows = ({ month } = {}) => {
        if (!month) return [];
        current ??= month;
        return month === current ? Array.from({ length: 55 }, (_, i) => row(i + 100, status)) : [];
      };
      await mount(file);
      assert.equal(requests.length, 1);
      assert.ok(requests[0].month);
      assert.equal(document.querySelectorAll("tbody tr").length, 55);
      assert.equal(document.querySelector('[aria-label="Request pages"]'), null);
      assert.equal(document.querySelector('[aria-label="Next month"]').disabled, true);
      if (field) assert.equal(badge(), 55);
      await click(document.querySelector('[aria-label="Previous month"]'));
      assert.equal(requests.length, 2);
      assert.notEqual(requests[1].month, current);
      assert.equal(document.querySelector("tbody button"), null);
      if (field) assert.equal(badge(), 0);
      await click(document.querySelector('[aria-label="Next month"]'));
      assert.equal(requests.length, 3);
      assert.equal(document.querySelectorAll("tbody tr").length, 55);
    });
  }

  await t.test("a final project approval stays unread after a successful status update", async () => {
    tab = "followUp";
    filterKey = "followUpFilters";
    readKey = "followUp";
    let status = "ApprovedByManager";
    rows = () => [row(45, status)];
    await mount("OvertimeFollowUp");
    assert.equal(badge(), 0);
    const { api } = await vite.ssrLoadModule("/src/pages/overtime/OvertimeApi.js");
    status = "Approved";
    await act(async () => { await api("/project-manager/review", "POST", {}); });
    await settle();
    assert.equal(requests.length, 2);
    assert.equal(counts.length, 2);
    assert.equal(badge(), 1);
    assert.match(document.querySelector("tbody").textContent, /Approved by Project Manager/);
    assert.ok(!counts.at(-1).followUp.includes(45));
  });

  await t.test("rapid month navigation cancels obsolete list and count responses", async () => {
    tab = "mySubmissions";
    filterKey = "submissionsFilters";
    readKey = "submissions";
    let current;
    rows = ({ month }) => {
      current ??= month;
      return month === current ? [] : [row(21, "ReturnedByManager")];
    };
    await mount("ReturnedRequests");
    const held = [];
    hold = signal => new Promise(resolve => held.push({ signal, resolve }));
    await click(document.querySelector('[aria-label="Previous month"]'));
    hold = undefined;
    assert.equal(held.length, 2);
    await click(document.querySelector('[aria-label="Next month"]'));
    assert.ok(held.every(item => item.signal.aborted));
    await act(async () => { held.forEach(item => item.resolve()); });
    assert.equal(badge(), 0);
    assert.equal(document.querySelector("tbody button"), null);
  });
});
