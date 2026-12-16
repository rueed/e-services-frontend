import { createElement } from 'react';

// One palette + one look for every Recharts chart: a single navy scale
// (dark = done, light = not started) so charts sit quietly in the theme.
// Rejected is the only non-navy tone, kept muted so problems still stand out.

export const CHART_COLORS = {
  approved: '#062e66', // done — the theme navy
  review: '#2f5e9e', // manager review in progress
  pending: '#6b93c9', // waiting for approval / re-evaluated
  signoff: '#a8c2e6', // waiting on the employee to sign off
  neutral: '#d3dcea', // draft / not submitted / waiting for employee
  rejected: '#b9545e', // rejected (muted rose)
};

// evaluation statuses in workflow order — shared by every evaluation chart
export const EVAL_STATUSES = [
  { key: 'Waiting for employee', name: 'Waiting for employee', color: CHART_COLORS.neutral },
  { key: 'Pending review', name: 'Pending review', color: CHART_COLORS.review },
  { key: 'Awaiting sign-off', name: 'Awaiting sign-off', color: CHART_COLORS.signoff },
  { key: 'Re-evaluated', name: 'Re-evaluated', color: CHART_COLORS.pending },
  { key: 'Approved', name: 'Approved', color: CHART_COLORS.approved },
];

export function evalStatusColor(name) {
  return EVAL_STATUSES.find((s) => s.key === name)?.color || CHART_COLORS.neutral;
}

const INK = '#23344f'; // theme --text-muted
const GRID = '#e8eef6';

// Spread these onto the Recharts parts: <XAxis {...axisProps} />, etc.
export const axisProps = {
  tick: { fill: INK, fontSize: 12 },
  axisLine: { stroke: '#c9d7ea' },
  tickLine: false,
};

export const gridProps = { stroke: GRID, vertical: false };

export const tooltipProps = {
  cursor: { fill: '#062e660d' },
  contentStyle: {
    borderRadius: 10,
    border: '1px solid #dbe4f0',
    boxShadow: '0 3px 9px #132c5018',
    fontSize: 13,
  },
  labelStyle: { color: '#0c1c3a', fontWeight: 700 },
  itemStyle: { color: INK },
};

export const legendProps = {
  iconType: 'circle',
  iconSize: 10,
  formatter: (value) => createElement('span', { style: { color: INK, fontSize: 13 } }, value),
};

// stacked bars: thin white gap between segments
export const barProps = { stroke: '#fff', strokeWidth: 2 };
