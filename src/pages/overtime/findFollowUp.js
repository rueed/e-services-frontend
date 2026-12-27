// Search only authorized pages. The displayed table handles marking approvals read.
export async function findFollowUp({
  get,
  count,
  month,
  cursor,
  readIds,
  cutoff,
  pageSize,
}) {
  const returned = await get({
    status: "ReturnedByProjectManager",
    pageSize: 1,
  });
  if (returned.totalCount >= count) {
    return {
      status: "ReturnedByProjectManager",
      month,
      page: 1,
      id: returned.items[0]?.id,
    };
  }

  const seen = new Set(readIds);
  let workMonth = cursor?.month ?? month;
  let pageNumber = cursor?.pageNumber ?? 1;
  // Bound each search so a stale badge cannot trigger an unlimited scan.
  for (let i = 0; i < 6; i++) {
    const result = await get({
      month: workMonth,
      status: "Approved",
      oldestFirst: true,
      pageNumber,
      pageSize: 50,
    });
    const index = result.items.findIndex(
      (row) => !seen.has(row.id) && row.reviewedAt > cutoff,
    );
    if (index >= 0) {
      const offset = (result.pageNumber - 1) * 50 + index;
      return {
        status: "Approved",
        month: workMonth,
        page: Math.floor(offset / pageSize) + 1,
        id: result.items[index].id,
      };
    }
    if (result.pageNumber * 50 < result.totalCount) {
      pageNumber++;
    } else {
      if (workMonth === "0001-01") return {};
      const date = new Date(workMonth + "-01T00:00:00Z");
      date.setUTCMonth(date.getUTCMonth() - 1);
      workMonth = date.toISOString().slice(0, 7);
      pageNumber = 1;
    }
  }
  return { cursor: { month: workMonth, pageNumber } };
}
