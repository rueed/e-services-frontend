import { CalendarRange } from 'lucide-react';
import { versionOf } from '../dashboard/dashboardData';

// Which set of objectives this is: "2026 · Version 2".
// Give it the objectives (they all share one year + version), or the year/version directly.
export default function VersionChip({ objectives = [], yearName, version, title }) {
  const v = version ?? versionOf(objectives);
  const year = yearName ?? objectives.find((o) => o.yearName)?.yearName;
  if (!v) return null;
  return (
    <span className="badge version-chip" title={title || (v > 1 ? 'Revised objectives' : 'First version of the objectives')}>
      <CalendarRange size={13} aria-hidden="true" /> {year ? `${year} · ` : ''}Version {v}
    </span>
  );
}

// Small "v2" tag for table cells; revised sets (version 2+) are filled navy so they stand out.
export function VersionTag({ version }) {
  if (!version) return null;
  return (
    <span className={`version-tag${version > 1 ? ' revised' : ''}`} title={version > 1 ? `Revised objectives (version ${version})` : 'First version'}>
      v{version}
    </span>
  );
}
