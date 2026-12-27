import { test } from "node:test";
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";
import { createServer } from "vite";

test("manager overview stays read-only across navigation and balance refreshes", async t => {
  const dom = new JSDOM('<div id="root"></div>', { url: "https://localhost/" });
  const { window } = dom;
  const { document } = window;
  Object.assign(globalThis, { window, document, sessionStorage: window.sessionStorage, IS_REACT_ACT_ENVIRONMENT: true });
  const { act, createElement } = await import("react");
  const { createRoot } = await import("react-dom/client");
  const vite = await createServer({
    mode: "test", server: { middlewareMode: true, hmr: false, watch: null },
    optimizeDeps: { noDiscovery: true }, define: { "import.meta.env.VITE_API_URL": JSON.stringify("https://example.test") },
  });
  const root = createRoot(document.querySelector("#root"));
  t.after(async () => {
    await act(() => root.unmount());
    await vite.close();
    window.close();
  });
  const { default: Overview } = await vite.ssrLoadModule("/src/pages/overtime-period/OvertimePeriodOverview.jsx");
  const current = {
    id: 21, departmentName: "Engineering", startDate: "2020-01-01", endDate: "2099-01-01",
    allocatedMinutes: 600, usedMinutes: 120, reservedMinutes: 60, lastUpdated: "2025-01-01T00:00:00",
  };
  const previous = { ...current, id: 20, startDate: "2019-01-01", endDate: "2019-12-31" };
  const requests = [];
  t.mock.method(globalThis, "fetch", async (url, options) => {
    requests.push({ path: new URL(url).pathname, method: options.method ?? "GET" });
    return Response.json([previous, current]);
  });

  function assertReadOnly(status, balance) {
    assert.match(document.body.textContent, /Engineering/);
    assert.match(document.body.textContent, status);
    assert.match(document.body.textContent, /10h/);
    assert.match(document.body.textContent, balance);
    assert.equal(document.querySelector("dialog, form, input"), null);
    assert.deepEqual([...document.querySelectorAll("button")].map(button => button.getAttribute("aria-label")),
      ["Previous period", "Next period"]);
  }

  await act(async () => root.render(createElement(Overview)));
  assertReadOnly(/Current/, /7h/);

  current.reservedMinutes = 0;
  await act(async () => window.dispatchEvent(new window.Event("focus")));
  assertReadOnly(/Current/, /8h/);

  await act(async () => document.querySelector('[aria-label="Previous period"]').click());
  assertReadOnly(/Previous/, /7h/);
  await act(async () => document.querySelector('[aria-label="Next period"]').click());
  assertReadOnly(/Current/, /8h/);

  current.usedMinutes = 60;
  await act(async () => window.dispatchEvent(new window.Event("overtime:changed")));
  assertReadOnly(/Current/, /9h/);
  assert.equal(requests.length, 3);
  for (const request of requests) {
    assert.deepEqual(request, { path: "/api/overtime-periods/my-department", method: "GET" });
  }
});
