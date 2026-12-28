import { useEffect, useState } from 'react';
import { listEmailLogs } from '../../api/emailLogsApi';
import Icon from '../../components/Icon';
import SideDrawer, { DrawerCard, DrawerFields, DrawerSection } from '../../components/SideDrawer';
import { localTime } from './activityLog';
import './activity-log.css';

// Read-only list of the Performance emails the system tried to send
// (same layout and table style as the Activity Log page).

// relatedAction values from the backend -> readable labels
const actions = {
  ObjectivesSubmitted: 'Objectives submitted',
  ObjectivesResubmitted: 'Objectives resubmitted',
  ObjectivesApproved: 'Objectives approved',
  ObjectivesRejected: 'Objectives rejected',
  SelfRated: 'Self-rating sent',
  RatingsAccepted: 'Ratings accepted',
  RatingsReEvaluated: 'Ratings re-evaluated',
  ManagerReplied: 'Manager replied',
  RatingsKept: 'Manager replied', // older name of ManagerReplied
  SignedOff: 'Signed off',
  ReviewRequested: 'Review requested',
  PeriodEvaluationAdded: 'Period evaluation',
};
const actionLabel = value => actions[value] ?? value;
const labels = ['Recipient', 'Subject', 'Related action', 'Status', 'Sent at'];

// Theme status colors: solid navy = done (Sent), rose = failure (Failed)
function StatusBadge({ status }) {
  return <span className={'badge ' + (status === 'Sent' ? 'badge-success' : 'badge-danger')}>{status}</span>;
}

function recipientName(row) {
  return row.recipientName || row.recipientEmail || 'No recipient';
}

function EmailRow({ row, number, open }) {
  const name = recipientName(row);
  return <tr>
    <td>{number}</td>
    <td><button type="button" className="log-person" onClick={open} aria-label={'View email ' + number + ' to ' + name}>
      <span aria-hidden="true">{name === 'No recipient' ? '?' : name[0].toUpperCase()}</span>
      <strong>{name}<small>{row.recipientEmail || '–'}</small></strong>
    </button></td>
    <td>{row.subject}</td>
    <td><span className="log-service">{actionLabel(row.relatedAction)}</span></td>
    <td><StatusBadge status={row.status} /></td>
    <td><span className="log-time"><Icon name="calendar" size={18} />{localTime(row.sentAt)}</span></td>
  </tr>;
}

export function EmailLogTable({ rows }) {
  const [selected, select] = useState(null);
  return <>
    <div className="log-scroll" tabIndex={0} role="region" aria-label="Email records">
      <table><thead><tr><th>#</th>{labels.map(label =>
        <th key={label} aria-sort={label === 'Sent at' ? 'descending' : undefined}>{label}{label === 'Sent at' && ' ↓'}</th>)}</tr></thead>
        <tbody>
          {!rows.length && <tr><td colSpan={6}><p className="log-state" role="status">No emails sent yet.</p></td></tr>}
          {rows.map((row, i) => <EmailRow key={row.id} row={row} number={i + 1} open={() => select(row)} />)}
        </tbody>
      </table>
    </div>
    <footer>{rows.length
      ? `Showing the ${rows.length === 1 ? 'latest email' : `latest ${rows.length} emails`} (up to 100 are kept here)`
      : '0 emails'}</footer>
    {selected && <SideDrawer eyebrow="Email Log" title="Email details" subtitle={selected.subject}
      onClose={() => select(null)}>
      <DrawerSection title="Details">
        <DrawerCard><DrawerFields fields={[
          ['Recipient', <>{recipientName(selected)}{selected.recipientEmployeeCode && <small>{selected.recipientEmployeeCode}</small>}</>],
          ['Email address', selected.recipientEmail || '–'],
          ['Subject', selected.subject],
          ['Related action', actionLabel(selected.relatedAction)],
          ['Status', <StatusBadge status={selected.status} />],
          ['Sent at', localTime(selected.sentAt)],
          ...(selected.errorMessage ? [['Error', selected.errorMessage]] : []),
        ]} /></DrawerCard>
      </DrawerSection>
    </SideDrawer>}
  </>;
}

function failureMessage(error) {
  if (error.status === 403) return 'You do not have permission to view the email log.';
  if (error.status === 401) return 'Your session has expired.';
  if (error.status === 404) return 'The Email Log endpoint is unavailable (404).';
  return 'The request failed. Please try again.';
}

export default function EmailLogPage() {
  const [reload, setReload] = useState(0);
  const [response, setResponse] = useState(null);
  const loading = response?.reload !== reload;

  useEffect(() => {
    const controller = new AbortController();
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(20000)]);
    listEmailLogs(signal)
      .then(rows => { if (!controller.signal.aborted) setResponse({ reload, rows }); })
      .catch(reason => { if (!controller.signal.aborted) setResponse({ reload, error: failureMessage(reason) }); });
    return () => controller.abort();
  }, [reload]);

  return <div className="activity-log email-log">
    <div className="log-heading">
      <div><p>ADMINISTRATION</p><h1>Email Log</h1>
        <span>Emails sent to employees and managers about objectives and evaluations, and whether each one went out.</span></div>
      <button className="btn btn-secondary" onClick={() => setReload(value => value + 1)} disabled={loading}>
        <Icon name="time" size={20} />{loading ? 'Refreshing…' : 'Refresh'}</button>
    </div>
    <section className="log-card log-records" aria-busy={loading}>
      {loading ? <p className="log-state" role="status">Loading emails…</p> :
        response.error ? <div className="log-state" role="alert">{response.error} <button className="btn btn-secondary" onClick={() => setReload(value => value + 1)}>Try again</button></div> :
        <EmailLogTable rows={response.rows} />}
    </section>
  </div>;
}
