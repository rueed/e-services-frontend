import { useEffect, useRef, useState } from 'react';
import { getAuditLog, listAuditLogs, auditActions } from '../../api/auditLogsApi.js';
import { pageNumbers } from './activityLog.js';
import { useKeptState } from '../../hooks/useKeptState.js';
import SideDrawer, { DrawerCard, DrawerFields, DrawerSection } from '../../components/SideDrawer';

const entities = ['Employee', 'Service', 'Department'];
const pagesizes = [25, 50, 100];
const formatDate = value => {
  const date = new Date(value);
  return Number.isNaN(date.valueOf()) ? '–' : date.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
};
function errorText(error) {
  if (error.status === 401) return 'Your session has expired.';
  if (error.status === 403) return 'Audit Trail is available to administrators only.';
  return 'Audit records could not be loaded. Please try again.';
}
function valueText(value) {
  if (value === null || value === undefined) return '—';
  if (typeof value === 'string') return /password|passcode|secret|token|authorization|bearer|\botp\b|\bjwt\b|api[_ -]?key|\b[\w-]{8,}\.[\w-]{8,}\.[\w-]+/i.test(value) ? '[Redacted]' : value;
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  try {
    const clean = (item, key = '') => {
      if (/password|passcode|secret|token|authorization|bearer|otp|jwt|api.?key/i.test(key)) return '[Redacted]';
      if (typeof item === 'string') return /password|passcode|secret|token|authorization|bearer|\botp\b|\bjwt\b|api[_ -]?key|\b[\w-]{8,}\.[\w-]{8,}\.[\w-]+/i.test(item) ? '[Redacted]' : item;
      if (Array.isArray(item)) return item.map(value => clean(value));
      if (item && typeof item === 'object') return Object.fromEntries(Object.entries(item).map(([name, value]) => [name, clean(value, name)]));
      return item;
    };
    return JSON.stringify(clean(value), null, 2);
  } catch { return '[Value unavailable]'; }
}
function fields(value) {
  return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
}
function fieldText(values, key) {
  return /password|passcode|secret|token|authorization|bearer|otp|jwt|api.?key/i.test(key) ? '[Redacted]' : valueText(values[key]);
}
function changedKeys(record) {
  const before = fields(record.oldValues);
  const after = fields(record.newValues);
  const keys = [...new Set([...Object.keys(before), ...Object.keys(after)])];
  if (record.oldValues == null) return keys.filter(key => Object.hasOwn(after, key));
  if (/Deleted/.test(record.action)) return keys;
  return keys.filter(key => JSON.stringify(before[key]) !== JSON.stringify(after[key]));
}
function tone(action) {
  if (/Deleted|Deactivated|Revoked/.test(action)) return 'danger';
  if (/Restricted|Unrestricted|Access Granted|Access Revoked|Role Assigned|Role Removed/.test(action)) return 'amber';
  if (/Created|Activated|Enabled/.test(action)) return 'green';
  return 'blue';
}

function DetailsDrawer({ record, onClose }) {
  const [detail, setDetail] = useState(record);
  const [state, setState] = useState('loading');
  useEffect(() => {
    const controller = new AbortController();
    getAuditLog(record.id, AbortSignal.any([controller.signal, AbortSignal.timeout(15000)]))
      .then(value => { if (!controller.signal.aborted) { setDetail(value); setState('ready'); } })
      .catch(error => { if (!controller.signal.aborted) setState(errorText(error)); });
    return () => controller.abort();
  }, [record.id]);
  const before = fields(detail.oldValues);
  const after = fields(detail.newValues);
  const keys = changedKeys(detail);
  return <SideDrawer eyebrow="Administrative audit" title="Record details"
    subtitle={[detail.action, detail.entityName || detail.entityId].filter(Boolean).join(' · ')} onClose={onClose}>
      {state !== 'ready' && <p className={state === 'loading' ? 'audit-drawer-status' : 'audit-drawer-error'} role={state === 'loading' ? 'status' : 'alert'}>
        {state === 'loading' ? 'Loading record details…' : state}
        {state !== 'loading' && <button onClick={() => { setState('loading'); getAuditLog(record.id).then(setDetail).then(() => setState('ready')).catch(error => setState(errorText(error))); }}>Retry</button>}
      </p>}
      <DrawerSection title="Details">
        <DrawerCard><DrawerFields fields={[
          ['Administrator', <>{detail.performedByName || '—'}{detail.performedByEmployeeCode && <small>{detail.performedByEmployeeCode}</small>}</>],
          ['Action', <span className={`audit-badge audit-${tone(detail.action)}`}>{detail.action || '—'}</span>],
          ['Entity type', detail.entityType || '—'],
          ['Affected entity', <>{detail.entityName || detail.entityId || '—'}{detail.entityName && detail.entityId && detail.entityName !== detail.entityId && <small>ID: {detail.entityId}</small>}</>],
          ['Date & time', formatDate(detail.occurredAt)],
          ['Result', detail.result || '—'],
          ['Additional details', detail.details ? valueText(detail.details) : '—'],
        ]} /></DrawerCard>
      </DrawerSection>
      <DrawerSection title="Before / After">
        <DrawerCard className="audit-diff-card"><div className="audit-diff-scroll"><table className="audit-diff"><thead><tr><th>Field</th><th>Before</th><th>After</th></tr></thead>
          <tbody>{keys.length ? keys.map(key => <tr key={key}><th scope="row">{key}</th>
            <td className={detail.oldValues == null ? '' : 'audit-changed'}><pre>{detail.oldValues == null ? '—' : fieldText(before, key)}</pre></td>
            <td className="audit-changed"><pre>{fieldText(after, key)}</pre></td></tr>) : <tr><td colSpan="3">No before or after values were recorded.</td></tr>}</tbody>
        </table></div></DrawerCard>
      </DrawerSection>
  </SideDrawer>;
}

export default function AuditTrail() {
  const [draft, setDraft] = useKeptState('admin.audit.draft', { search: '', action: '', entityType: '', fromDate: '', toDate: '' });
  const [filters, setFilters] = useKeptState('admin.audit.filters', draft);
  const [pageSize, setPageSize] = useKeptState('admin.audit.pageSize', 25);
  const [page, setPage] = useKeptState('admin.audit.page', 1);
  const [response, setResponse] = useState(null);
  const [selected, setSelected] = useState(null);
  const [retry, setRetry] = useState(0);
  const serial = useRef(0);
  const debounce = useRef();
  const requestKey = JSON.stringify([filters, page, pageSize, retry]);
  useEffect(() => {
    const id = ++serial.current;
    const controller = new AbortController();
    const snapshot = { ...filters, page, pageSize };
    listAuditLogs(snapshot, AbortSignal.any([controller.signal, AbortSignal.timeout(20000)]))
      .then(data => { if (!controller.signal.aborted && serial.current === id) setResponse({ key: requestKey, data }); })
      .catch(error => { if (!controller.signal.aborted && serial.current === id) setResponse({ key: requestKey, error: errorText(error) }); });
    return () => controller.abort();
  }, [filters, page, pageSize, retry, requestKey]);
  useEffect(() => () => clearTimeout(debounce.current), []);
  const busy = response?.key !== requestKey;
  function updateSearch(value) {
    setDraft(previous => ({ ...previous, search: value }));
    clearTimeout(debounce.current);
    debounce.current = setTimeout(() => { setFilters(previous => ({ ...previous, search: value })); setPage(1); }, 300);
  }
  function update(name, value) { setDraft(previous => ({ ...previous, [name]: value })); }
  function apply(event) {
    event.preventDefault();
    if (draft.fromDate && draft.toDate && draft.fromDate > draft.toDate) return;
    clearTimeout(debounce.current); setFilters(draft); setPage(1);
  }
  function clear() {
    clearTimeout(debounce.current);
    const empty = { search: '', action: '', entityType: '', fromDate: '', toDate: '' };
    setDraft(empty); setFilters(empty); setPage(1);
  }
  const data = busy ? null : response?.data;
  const totalPages = data ? Math.max(1, Math.ceil(data.totalCount / data.pageSize)) : 1;
  return <section className="audit-trail" aria-label="Audit Trail">
    <form className="audit-filters" onSubmit={apply}>
      <label className="audit-search">Search administrator or affected entity<input type="search" maxLength="200" value={draft.search} onChange={event => updateSearch(event.target.value)} placeholder="Name, employee code or entity…" /></label>
      <label>Action<select value={draft.action} onChange={event => update('action', event.target.value)}><option value="">All actions</option>{auditActions.map(action => <option key={action}>{action}</option>)}</select></label>
      <label>Entity type<select value={draft.entityType} onChange={event => update('entityType', event.target.value)}><option value="">All</option>{entities.map(value => <option key={value}>{value}</option>)}</select></label>
      <label>From date<input type="date" value={draft.fromDate} onChange={event => update('fromDate', event.target.value)} /></label>
      <label>To date<input type="date" value={draft.toDate} onChange={event => update('toDate', event.target.value)} /></label>
      <div className="audit-filter-actions"><button type="button" onClick={clear}>Clear filters</button><button className="audit-apply">Apply</button></div>
      {draft.fromDate && draft.toDate && draft.fromDate > draft.toDate && <span className="audit-date-error" role="alert">From date must be on or before To date.</span>}
    </form>
    <div className="audit-table-card" aria-busy={busy}>
      {busy ? <p className="audit-state" role="status">Loading audit records…</p> : response?.error ? <p className="audit-state audit-error" role="alert">{response.error} <button onClick={() => setRetry(value => value + 1)}>Retry</button></p> : <>
        <div className="audit-table-scroll"><table className="audit-table"><thead><tr><th>Administrator</th><th>Employee Code</th><th>Action</th><th>Entity Type</th><th>Affected Entity</th><th>Date &amp; Time</th><th>Result</th><th>View Details</th></tr></thead>
          <tbody>{data.items.map(item => <tr key={item.id} onClick={() => setSelected(item)} tabIndex="0" onKeyDown={event => { if (event.key === 'Enter') setSelected(item); }}>
            <td>{item.performedByName}</td><td>{item.performedByEmployeeCode || '—'}</td><td><span className={`audit-badge audit-${tone(item.action)}`}>{item.action}</span></td>
            <td>{item.entityType}</td><td>{item.entityName || item.entityId || '—'}</td><td>{formatDate(item.occurredAt)}</td><td>{item.result || '—'}</td>
            <td><button type="button" onClick={event => { event.stopPropagation(); setSelected(item); }}>View details</button></td>
          </tr>)}{!data.items.length && <tr><td colSpan="8"><p className="audit-state">{data.totalCount ? 'No records on this page.' : 'No audit records match your filters.'}</p></td></tr>}</tbody>
        </table></div>
        <footer className="audit-pagination"><span>{data.totalCount.toLocaleString()} matching records</span><label>Rows per page<select value={pageSize} onChange={event => { setPageSize(Number(event.target.value)); setPage(1); }}>{pagesizes.map(size => <option key={size}>{size}</option>)}</select></label>
          <nav aria-label="Audit pages"><span>Page {data.page} of {totalPages}</span><button disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</button>
            {pageNumbers(page, totalPages).map(value => <button key={value} aria-current={value === page ? 'page' : undefined} onClick={() => setPage(value)}>{value}</button>)}
            <button disabled={page >= totalPages} onClick={() => setPage(page + 1)}>Next</button></nav></footer>
      </>}
    </div>
    {selected && <DetailsDrawer key={selected.id} record={selected} onClose={() => setSelected(null)} />}
  </section>;
}
