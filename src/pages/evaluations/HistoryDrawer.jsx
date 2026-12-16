import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  History, X, PlusCircle, Send, CheckCircle2, XCircle, Star, ThumbsUp, RefreshCw, PenLine, MessageSquare,
} from 'lucide-react';
import { getMyHistory, getUserHistory } from '../../api/evaluationsApi';
import './evaluations.css';
import { LineSkeleton } from '../../components/feedback/Skeleton';

const OBJECTIVE_ACTIONS = ['Created', 'Submitted', 'Approved', 'Rejected'];
const EVAL_ACTIONS = ['SelfRated', 'ManagerApproved', 'ManagerReEvaluated', 'EmployeeSignedOff', 'EmployeeRequestedReview'];

// title, icon and color for every kind of event
const ACTIONS = {
  Created: { label: 'Created the objectives', icon: PlusCircle, tone: 'soft' },
  Submitted: { label: 'Submitted for approval', icon: Send, tone: 'soft' },
  Approved: { label: 'Objectives approved', icon: CheckCircle2, tone: 'done' },
  Rejected: { label: 'Objectives sent back', icon: XCircle, tone: 'rejected' },
  SelfRated: { label: 'Self-rated the objectives', icon: Star, tone: 'soft' },
  ManagerApproved: { label: 'Manager approved the rating', icon: ThumbsUp, tone: 'done' },
  ManagerReEvaluated: { label: 'Manager re-evaluated', icon: RefreshCw, tone: 'mid' },
  EmployeeSignedOff: { label: 'Signed off', icon: PenLine, tone: 'done' },
  EmployeeRequestedReview: { label: 'Asked for another review', icon: MessageSquare, tone: 'mid' },
};

const DAY = 24 * 60 * 60 * 1000;

// "Today" / "Yesterday" / "Mon, 14 Dec 2026"
function dayTitle(date) {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const diff = Math.round((today - d) / DAY);
  if (diff === 0) return 'Today';
  if (diff === 1) return 'Yesterday';
  return d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
}

// "just now" / "5 hours ago" / "3 days ago"
function timeAgo(date) {
  const minutes = Math.round((Date.now() - new Date(date)) / 60000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} hour(s) ago`;
  const days = Math.round(hours / 24);
  if (days < 30) return `${days} day(s) ago`;
  return new Date(date).toLocaleDateString('en-GB');
}

function sameDay(a, b) {
  return new Date(a).toDateString() === new Date(b).toDateString();
}

// Objectives only ever move together (batches of 3+), so the same action on the same
// day by the same actor is really ONE event, not one per objective — collapse those
// into a single timeline step instead of repeating it 3 times.
function groupBatches(entries) {
  const groups = [];
  for (const e of entries) {
    const last = groups[groups.length - 1];
    if (last && last.action === e.action && last.actorName === e.actorName && sameDay(last.createdAt, e.createdAt)) {
      if (e.objectiveTitle) last.titles.push(e.objectiveTitle);
      if (!last.note && e.note) last.note = e.note;
    } else {
      groups.push({
        action: e.action,
        actorName: e.actorName,
        actorIsSelf: e.actorIsSelf,
        createdAt: e.createdAt,
        note: e.note,
        titles: e.objectiveTitle ? [e.objectiveTitle] : [],
      });
    }
  }
  return groups;
}

function HistoryEvent({ group, userId }) {
  const meta = ACTIONS[group.action] || { label: group.action, icon: History, tone: 'soft' };
  const Icon = meta.icon;
  const time = new Date(group.createdAt);
  const who = group.actorIsSelf ? (userId ? group.actorName : 'You') : group.actorName;

  return (
    <li className="history-event">
      <span className={`history-icon ${meta.tone}`}><Icon size={16} /></span>
      <div className="history-event-body">
        <div className="history-event-top">
          <strong>{meta.label}</strong>
          <time title={time.toLocaleString()}>
            {time.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}
          </time>
        </div>
        <div className="history-event-by">by {who}</div>

        {group.titles.length === 1 && <div className="history-objective">{group.titles[0]}</div>}
        {group.titles.length > 1 && (
          <details className="history-titles">
            <summary>{group.titles.length} objectives</summary>
            <ul>
              {group.titles.map((t, i) => <li key={i}>{t}</li>)}
            </ul>
          </details>
        )}
        {group.note && <blockquote className="history-note">{group.note}</blockquote>}
      </div>
    </li>
  );
}

// Side drawer with the objectives + evaluation timeline.
// No userId → your own history; with userId → that employee's (manager / HR).
export function HistoryDrawer({ userId, employeeName, onClose }) {
  const [entries, setEntries] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [tab, setTab] = useState('all');
  const [newestFirst, setNewestFirst] = useState(true);

  useEffect(() => {
    let cancelled = false;
    const promise = userId ? getUserHistory(userId) : getMyHistory();
    promise
      .then((data) => { if (!cancelled) setEntries(data); })
      .catch((err) => { if (!cancelled) setError(err.message); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [userId]);

  useEffect(() => {
    // capture + stop: Esc closes only the drawer, not the popup that opened it
    const onKey = (e) => { if (e.key === 'Escape') { e.stopImmediatePropagation(); onClose(); } };
    document.addEventListener('keydown', onKey, true);
    return () => document.removeEventListener('keydown', onKey, true);
  }, [onClose]);

  // freeze the page behind the drawer while it's open
  useEffect(() => {
    const html = document.documentElement;
    const prev = [html.style.overflow, document.body.style.overflow];
    html.style.overflow = 'hidden';
    document.body.style.overflow = 'hidden';
    return () => {
      [html.style.overflow, document.body.style.overflow] = prev;
    };
  }, []);

  const objectiveGroups = groupBatches(entries.filter((e) => OBJECTIVE_ACTIONS.includes(e.action)));
  const evalGroups = groupBatches(entries.filter((e) => EVAL_ACTIONS.includes(e.action)));

  // one timeline: pick a tab, pick the order, then split it by day
  const shown = (tab === 'objectives' ? objectiveGroups : tab === 'evaluation' ? evalGroups : [...objectiveGroups, ...evalGroups])
    .sort((a, b) => (newestFirst ? new Date(b.createdAt) - new Date(a.createdAt) : new Date(a.createdAt) - new Date(b.createdAt)));
  const days = [];
  shown.forEach((g) => {
    const title = dayTitle(g.createdAt);
    if (days.length === 0 || days[days.length - 1].title !== title) days.push({ title, items: [] });
    days[days.length - 1].items.push(g);
  });
  const lastActivity = entries.length > 0
    ? entries.reduce((max, e) => (new Date(e.createdAt) > new Date(max) ? e.createdAt : max), entries[0].createdAt)
    : null;
  const tabs = [
    { key: 'all', label: 'All', count: objectiveGroups.length + evalGroups.length },
    { key: 'objectives', label: 'Objectives', count: objectiveGroups.length },
    { key: 'evaluation', label: 'Evaluation', count: evalGroups.length },
  ];
  const title = userId ? `${employeeName || 'Employee'}'s history` : 'Your history';

  // Portal into the app shell so the theme tokens still apply, and stop clicks from
  // bubbling (through the React tree) into a popup or table row that opened the drawer.
  const target = document.querySelector('.hub-app') || document.body;
  return createPortal(
    <div className="history-overlay" onClick={(e) => { e.stopPropagation(); onClose(); }}>
      <aside
        className="history-drawer"
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="history-drawer-head">
          <div>
            <p className="page-eyebrow">Performance</p>
            <h2>{title}</h2>
            <p className="muted-text">Every change to objectives and evaluations.</p>
          </div>
          <button type="button" className="history-drawer-close" onClick={onClose} aria-label="Close" autoFocus>
            <X size={20} />
          </button>
        </div>

        {loading && <LineSkeleton lines={5} />}
        {error && <p className="error-text">{error}</p>}

        {!loading && !error && (
          <>
            <div className="history-stats">
              <div><strong>{objectiveGroups.length}</strong><span>Objective events</span></div>
              <div><strong>{evalGroups.length}</strong><span>Evaluation events</span></div>
              <div><strong>{lastActivity ? timeAgo(lastActivity) : '-'}</strong><span>Last activity</span></div>
            </div>

            <div className="history-toolbar">
              <div className="history-tabs" role="tablist">
                {tabs.map((t) => (
                  <button
                    key={t.key}
                    type="button"
                    role="tab"
                    aria-selected={tab === t.key}
                    className={tab === t.key ? 'active' : ''}
                    onClick={() => setTab(t.key)}
                  >
                    {t.label} <span>{t.count}</span>
                  </button>
                ))}
              </div>
              <button type="button" className="history-order" onClick={() => setNewestFirst((v) => !v)}>
                {newestFirst ? 'Newest first' : 'Oldest first'} ⇅
              </button>
            </div>

            {days.length === 0 && <p className="history-empty">Nothing here yet.</p>}
            {days.map((day) => (
              <section key={day.title} className="history-day">
                <h3 className="history-day-title">{day.title}</h3>
                <ol className="history-events">
                  {day.items.map((g, i) => <HistoryEvent key={i} group={g} userId={userId} />)}
                </ol>
              </section>
            ))}
          </>
        )}
      </aside>
    </div>,
    target,
  );
}

// "View history" button that opens the drawer in place. iconOnly → just the icon (tables).
export default function HistoryButton({ userId, employeeName, style, iconOnly }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        className={iconOnly ? 'btn-secondary history-icon-btn' : 'btn-secondary'}
        style={{ display: 'inline-flex', alignItems: 'center', gap: 6, ...style }}
        title="View history"
        aria-label="View history"
        onClick={(e) => { e.stopPropagation(); setOpen(true); }}
      >
        <History size={16} />{!iconOnly && ' View history'}
      </button>
      {open && <HistoryDrawer userId={userId} employeeName={employeeName} onClose={() => setOpen(false)} />}
    </>
  );
}
