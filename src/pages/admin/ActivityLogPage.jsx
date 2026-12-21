import { Fragment, useEffect, useRef, useState } from 'react';
import { listUsers } from '../../api/usersApi';
import { listServiceManagement } from '../../api/servicePermissionsApi';
import { listActivities, exportActivities } from '../../api/activityLogApi';
import Icon from '../../components/Icon';
import SideDrawer, { DrawerCard, DrawerFields, DrawerSection } from '../../components/SideDrawer';
import { emptyFilters, localTime, pageNumbers, resolveFilters, results, safeText, types } from './activityLog';
import './activity-log.css';
import AuditTrail from './AuditTrail.jsx';
import { useKeptState } from '../../hooks/useKeptState.js';

const icons = {
  'Login Attempt': 'arrow', 'Login Success': 'check', 'Login Failed': 'failed', Logout: 'exit',
  'Service Opened': 'apps', 'Access Denied': 'failed', 'Session Expired': 'time', 'Session Revoked': 'time',
};
const resultIcons = { Success: 'check', Failed: 'failed', Denied: 'failed', Attempt: 'info' };
const labels = ['Employee', 'Activity', 'Service', 'Date & Time', 'Result', 'Details'];
const dateLabel = value => value && new Date(value + 'T00:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });

function FilterSelect({ label, name, all, options, ...props }) {
  return <label>{label}<span className="log-input">
    <select name={name} {...props}><option value="">{all}</option>
      {options.map(value => <option key={value}>{value}</option>)}
    </select><Icon name="down" size={18} />
  </span></label>;
}

function Filters({ draft, setDraft, users, services, onApply, reset }) {
  function change(event) {
    setDraft({ ...draft, [event.target.name]: event.target.value });
  }
  return <form className="log-filters log-card" onSubmit={onApply}>
    <label>Search Employee<span className="log-input">
      <Icon name="search" size={20} />
      <input type="search" name="employee" list="log-users" value={draft.employee} onChange={change}
        placeholder="Search by name or employee code..." maxLength={150} autoComplete="off" />
    </span></label>
    <datalist id="log-users">{users.map(user =>
      <option key={user.employeeCode} value={user.employeeCode}>{user.fullName}</option>)}</datalist>
    <FilterSelect label="Activity Type" name="activityType" all="All Activities" options={types} value={draft.activityType} onChange={change} />
    <FilterSelect label="Service" name="serviceName" all="All Services" options={services} value={draft.serviceName} onChange={change} />
    <FilterSelect label="Result" name="result" all="All Results" options={results} value={draft.result} onChange={change} />
    <div className="log-date">Date Range
      <details onKeyDown={e => { if (e.key === 'Escape') e.currentTarget.open = false; }}
        onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget)) e.currentTarget.open = false; }}>
        <summary className="log-input"><Icon name="calendar" size={19} />
          <span>{draft.fromDate || draft.toDate ? (dateLabel(draft.fromDate) || 'Start') + ' – ' + (dateLabel(draft.toDate) || 'Onward') : 'All dates'}</span>
          <Icon name="down" size={18} /></summary>
        <div className="log-calendar log-card">
          <label>From Date<input type="date" name="fromDate" value={draft.fromDate} onChange={change} /></label>
          <label>To Date<input type="date" name="toDate" value={draft.toDate} onChange={change} /></label>
          <small>Dates filter UTC days. Times are shown in Amman.</small>
          <button type="button" className="btn" onClick={e => { e.currentTarget.closest('details').open = false; }}>Done</button>
        </div>
      </details>
    </div>
    <div className="log-apply"><button type="button" onClick={reset} className="log-reset">Reset</button>
      <button className="btn"><Icon name="filter" size={20} />Apply Filters</button></div>
  </form>;
}

function displayRow(row) {
  const masked = /^[A-Za-z]?\*{3}$/.test(row.attemptedIdentifierMasked) ? row.attemptedIdentifierMasked : '';
  return [safeText(row.employeeName) || masked || 'Unknown employee', safeText(row.activityType),
    safeText(row.serviceName) || '–', localTime(row.occurredAt), safeText(row.result), safeText(row.details) || '–'];
}

function ActivityRow({ row, number, open }) {
  const [name, activity, service, time, result, details] = displayRow(row);
  const tone = results.includes(result) ? result : 'other';
  return <tr>
    <td>{number}</td>
    <td><button type="button" className="log-person" onClick={open} aria-label={'View activity ' + number + ' for ' + name}>
      <span aria-hidden="true">{name === 'Unknown employee' ? '?' : name[0].toUpperCase()}</span>
      <strong>{name}<small>{safeText(row.employeeCode) || '–'}</small></strong>
    </button></td>
    <td><span className={'log-kind log-' + tone}><Icon name={icons[activity] || 'info'} size={20} />{activity}</span></td>
    <td>{service === '–' ? service : <span className="log-service">{service}</span>}</td>
    <td><span className="log-time"><Icon name="calendar" size={18} />{time}</span></td>
    <td><span className={'log-result log-' + tone}><Icon name={resultIcons[result] || 'info'} size={17} />{result}</span></td>
    <td><button className="log-detail" onClick={open} type="button">{details === '–' ? 'View details' : details}</button></td>
  </tr>;
}

export function ActivityTable({ data, filtered, go }) {
  const [selected, select] = useState(null);
  const { records, currentPage, pageSize, totalRecords, totalPages } = data;
  const start = (currentPage - 1) * pageSize;

  return <>
    <div className="log-scroll" tabIndex={0} role="region" aria-label="Activity records">
      <table><thead><tr><th>#</th>{labels.map(label =>
        <th key={label} aria-sort={label === 'Date & Time' ? 'descending' : undefined}>{label}{label === 'Date & Time' && ' ↓'}</th>)}</tr></thead>
        <tbody>{!records.length && <tr><td colSpan={7}><p className="log-state" role="status">{filtered ? 'No activities match your filters.' : 'No activities recorded yet.'}</p></td></tr>}{records.map((row, i) => <ActivityRow key={row.id} row={row} number={start+i+1} open={() => select(row)} />)}</tbody>
      </table>
    </div>
    {records.length > 0 ? <footer>
      <span>Showing {start+1} to {start+records.length} of {totalRecords} activities</span>
      <nav aria-label="Activity pages">
        <span>Page {currentPage} of {totalPages}</span>
        <button aria-label="Previous page" disabled={currentPage <= 1} onClick={() => go(currentPage-1)}>‹</button>
        {pageNumbers(currentPage,totalPages).map((page,i,pages) => <Fragment key={page}>
          {page > pages[i-1]+1 && <span>…</span>}
          <button aria-current={page === currentPage ? 'page' : undefined} onClick={() => go(page)}>{page}</button>
        </Fragment>)}
        <button aria-label="Next page" disabled={currentPage >= totalPages} onClick={() => go(currentPage+1)}>›</button>
      </nav>
    </footer> : <footer>0 activities</footer>}
    {selected && <SideDrawer eyebrow="Activity Log" title="Activity details"
      subtitle={displayRow(selected)[0]} onClose={() => select(null)}>
      <DrawerSection title="Details">
        <DrawerCard><DrawerFields fields={displayRow(selected).map((value, i) =>
          [labels[i], i === 0 && selected.employeeCode ? <>{value}<small>{safeText(selected.employeeCode)}</small></> : value])} /></DrawerCard>
      </DrawerSection>
    </SideDrawer>}
  </>;
}

function failureMessage(error) {
  if (error.status === 403) return 'You do not have permission to view this activity log.';
  if (error.status === 401) return 'Your session has expired.';
  if (error.status === 404) return 'The Activity Log endpoint is unavailable (404).';
  return 'The request failed. Please try again.';
}

function UserActivity() {
  const [users, setUsers] = useState([]);
  const [services, setServices] = useState(['Performance','Timesheet']);
  const [lookupError, setLookupError] = useState('');
  const [draft, setDraft] = useKeptState('admin.activity.draft', emptyFilters);
  const [request, setRequest] = useKeptState('admin.activity.request', { filters: {}, page: 1 });
  const [response, setResponse] = useState(null);
  const [notice, setNotice] = useState('');
  const [exporting, setExporting] = useState(false);
  const download = useRef(null);
  const loading = response?.request !== request;
  const error = loading ? '' : response.error;

  useEffect(() => {
    const controller = new AbortController();
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(15000)]);
    listUsers(signal).then(list => {
      if (!controller.signal.aborted) setUsers(list.filter(user => user.employeeCode));
    }).catch(() => { if (!controller.signal.aborted) setLookupError('Employee lookup unavailable. Enter an employee code.'); });
    listServiceManagement(signal).then(catalog => {
      if (!controller.signal.aborted) setServices([...new Set(['Performance','Timesheet',
        ...[...catalog.services,...catalog.configuredServices].map(item => typeof item === 'string' ? item : item.name).filter(Boolean)])]);
    }).catch(() => { if (!controller.signal.aborted) setLookupError(previous => previous + ' Configured services unavailable.'); });
    return () => { controller.abort(); download.current?.abort(); };
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(20000)]);
    listActivities(request.filters, request.page, signal)
      .then(data => { if (!controller.signal.aborted) setResponse({ request, data }); })
      .catch(reason => { if (!controller.signal.aborted) setResponse({ request, error: failureMessage(reason) }); });
    return () => controller.abort();
  }, [request]);

  function apply(event) {
    event.preventDefault();
    try {
      setRequest({ filters: resolveFilters(draft, users), page: 1 });
      setNotice('');
    } catch (reason) { setNotice(reason.message); }
  }

  async function save() {
    if (download.current) return;
    let filters;
    try { filters = resolveFilters(draft, users); }
    catch (reason) { setNotice(reason.message); return; }
    const controller = new AbortController();
    download.current = controller;
    setExporting(true);
    setNotice('');
    try {
      await exportActivities(filters, AbortSignal.any([controller.signal, AbortSignal.timeout(120000)]));
    } catch (reason) {
      if (!controller.signal.aborted) setNotice('CSV export failed. ' + failureMessage(reason));
    } finally {
      download.current = null;
      if (!controller.signal.aborted) setExporting(false);
    }
  }

  return <div className="activity-log">
    <div className="log-heading">
      <div><p>ADMINISTRATION</p><h1>Activity Log</h1>
        <span>Track system activities including login attempts, access results, and service usage.</span></div>
      <button className="btn btn-secondary" onClick={save} disabled={exporting} title="Export selected filters to CSV">
        <Icon name="download" size={20} />{exporting ? 'Exporting…' : 'Export CSV'}</button>
    </div>
    <Filters {...{draft, setDraft, users, services}} onApply={apply}
      reset={() => { setDraft(emptyFilters); setNotice(''); setRequest({ filters: {}, page: 1 }); }} />
    {lookupError && <p role="status">{lookupError}</p>}
    {notice && <p role="alert">{notice}</p>}
    <section className="log-card log-records" aria-busy={loading}>
      {loading ? <p className="log-state" role="status">Loading activities…</p> :
        error ? <div className="log-state" role="alert">{error} <button className="btn btn-secondary" onClick={() => setRequest({...request})}>Try again</button></div> :
        <ActivityTable data={response.data} filtered={Object.values(request.filters).some(Boolean)}
          go={page => setRequest({ ...request, page })} />}
    </section>
  </div>;
}

export default function ActivityLogPage() {
  const [tab, setTab] = useKeptState('admin.activity.tab', 'activity');
  return <div className="activity-log-page">
    <nav className="activity-tabs" aria-label="Activity log sections" role="tablist">
      <button type="button" role="tab" aria-selected={tab === 'activity'} onClick={() => setTab('activity')}>User Activity</button>
      <button type="button" role="tab" aria-selected={tab === 'audit'} onClick={() => setTab('audit')}>Audit Trail</button>
    </nav>
    <div role="tabpanel" hidden={tab !== 'activity'}><UserActivity /></div>
    {tab === 'audit' && <div role="tabpanel"><div className="log-heading audit-heading"><div><p>ADMINISTRATION</p><h1>Audit Trail</h1><span>Review administrative changes across employees, services, and departments.</span></div></div><AuditTrail /></div>}
  </div>;
}
