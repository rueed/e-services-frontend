// Download a table as a .csv file (opens in Excel).
// header = ['Name', 'Email', ...], rows = [['Sara', 'sara@...', ...], ...]

// one CSV cell: wrap in quotes and double any quotes inside
function csvCell(value) {
  return `"${String(value ?? '').replace(/"/g, '""')}"`;
}

export function downloadCsv(name, header, rows) {
  const csv = [header, ...rows].map((row) => row.map(csvCell).join(',')).join('\r\n');
  // the BOM makes Excel read Arabic names correctly
  const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${name}-${new Date().toISOString().slice(0, 10)}.csv`;
  link.click();
  URL.revokeObjectURL(url);
}
