import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  History, X, PlusCircle, Send, CheckCircle2, XCircle, Star, ThumbsUp, RefreshCw, PenLine, MessageSquare, CalendarX,
} from 'lucide-react';
import { getMyHistory, getUserHistory } from '../../api/evaluationsApi';
import './evaluations.css';
import { LineSkeleton } from '../../components/feedback/Skeleton';

const OBJECTIVE_ACTIONS = ['Created', 'Submitted', 'Approved', 'Rejected'];
const EVAL_ACTIONS = ['SelfRated', 'ManagerApproved', 'ManagerReEvaluated', 'EmployeeSignedOff', 'EmployeeRequestedReview', 'ManagerReplied', 'ManagerRatedAlone'];

// title, icon and color for every kind of event
const ACTIONS = {
  Created: { label: 'Created the objectives', icon: PlusCircle, tone: 'soft' },
  Submitted: { label: 'Submitted for approval', icon: Send, tone: 'soft' },
  Approved: { label: 'Objectives approved', icon: CheckCircle2, tone: 'done' },
  Rejected: { label: 'Objectives sent back', icon: XCircle, tone: 'rejected' },
  SelfRated: { label: 'Self-rated the objectives', icon: Star, tone: 'soft' },
  ManagerApproved: { label: 'Manager approved the rating', icon: ThumbsUp, tone: 'done' },
  ManagerReplied: { label: 'Manager replied (rating unchanged)', icon: MessageSquare, tone: 'soft' },
  ManagerReEvaluated: { label: 'Manager re-evaluated', icon: RefreshCw, tone: 'mid' },
  ManagerRatedAlone: { label: 'Manager rated alone (self-assessment deadline missed)', icon: CalendarX, tone: 'rejected' },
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
// into a single timeline step instead of repeating it 3 times. Different versions of the
// objectives (Settings > Year Setup, "Revise") stay separate steps.
function groupBatches(entries) {
  // each objective's place = when it was created (its first entry), so every step lists
  // the objectives in the same order the employee wrote them, whatever order the API used
  const rank = new Map();
  const keyOf = (e) => `${versionKey(e)}|${e.objectiveTitle}`;
  const byId = [...entries].filter((e) => e.objectiveTitle).sort((x, y) => x.id - y.id);
  // use the "Created" entry; an objective without one falls back to its first entry
  [...byId.filter((e) => e.action === 'Created'), ...byId].forEach((e) => {
    if (!rank.has(keyOf(e))) rank.set(keyOf(e), e.id);
  });
  const place = (e) => rank.get(keyOf(e)) ?? e.id;
  // "Improve onboarding · 40%" when the objective has a weight
  const label = (e) => (e.weight != null ? `${e.objectiveTitle} · ${e.weight}%` : e.objectiveTitle);
  const groups = [];
  for (const e of entries) {
    const last = groups[groups.length - 1];
    if (last && last.action === e.action && last.actorName === e.actorName && sameDay(last.createdAt, e.createdAt)
        && last.version === e.version && last.yearName === e.yearName) {
      if (e.objectiveTitle) last.items.push({ id: place(e), title: label(e) });
      if (!last.note && e.note) last.note = e.note;
    } else {
      groups.push({
        action: e.action,
        actorName: e.actorName,
        actorIsSelf: e.actorIsSelf,
        createdAt: e.createdAt,
        note: e.note,
        yearName: e.yearName,
        version: e.version,
        items: e.objectiveTitle ? [{ id: place(e), title: label(e) }] : [],
      });
    }
  }
  // list each step's objectives in that creation order
  for (const g of groups) {
    g.titles = g.items.sort((x, y) => x.id - y.id).map((x) => x.title);
    delete g.items;
  }
  return groups;
}

// Which version of the objectives a step belongs to. The API reads it from the entry's
// objective (Objectives.Version + its PerformanceYear), so it never changes.
function versionKey(item) {
  return item.version == null ? 'none' : `${item.yearName ?? ''}|${item.version}`;
}

// Splits the (already ordered) steps into one section per year + version, each with
// its own day headings. Sections follow the chosen order too: the newest version first
// when "Newest first".
function splitByVersion(groups, newestFirst) {
  const sections = new Map();
  for (const g of groups) {
    const key = versionKey(g);
    if (!sections.has(key)) {
      sections.set(key, { key, yearName: g.yearName, version: g.version, items: [], start: g.createdAt });
    }
    const section = sections.get(key);
    section.items.push(g);
    if (new Date(g.createdAt) < new Date(section.start)) section.start = g.createdAt;
  }
  const list = [...sections.values()].sort((a, b) =>
    newestFirst ? new Date(b.start) - new Date(a.start) : new Date(a.start) - new Date(b.start));
  for (const section of list) {
    section.days = [];
    section.items.forEach((g) => {
      const title = dayTitle(g.createdAt);
      if (section.days.length === 0 || section.days[section.days.length - 1].title !== title) {
        section.days.push({ title, items: [] });
      }
      section.days[section.days.length - 1].items.push(g);
    });
  }
  return list;
}

function HistoryEvent({ group, userId, showVersion }) {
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
        <div className="history-event-by">
          by {who}
          {showVersion && group.version != null && (
            <span className="history-version" title="Performance year and version of the objectives">
              {group.yearName ? `${group.yearName} · ` : ''}v{group.version}
            </span>
          )}
        </div>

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
  // One section per objective version once the person has more than one (they revised,
  // or a new year started). The newest one is the current version.
  const versionKeys = [...new Set(entries.map(versionKey))];
  const byVersion = versionKeys.length > 1;
  const sections = splitByVersion(shown, newestFirst);
  const latestKey = [...splitByVersion(groupBatches(entries), true)][0]?.key;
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

            {shown.length === 0 && <p className="history-empty">Nothing here yet.</p>}
            {sections.map((section) => {
              const days = section.days.map((day) => (
                <section key={day.title} className="history-day">
                  <h3 className="history-day-title">{day.title}</h3>
                  <ol className="history-events">
                    {day.items.map((g, i) => <HistoryEvent key={i} group={g} userId={userId} showVersion={!byVersion} />)}
                  </ol>
                </section>
              ));
              if (!byVersion) return <div key={section.key}>{days}</div>;
              const steps = section.items.length;
              return (
                <details key={section.key} className="history-version-section" open={section.key === latestKey}>
                  <summary className="history-version-head">
                    <span className="history-version-name">
                      {section.version != null ? `Version ${section.version}` : 'Other activity'}
                      {section.yearName && <small> · {section.yearName}</small>}
                    </span>
                    {section.key === latestKey
                      ? <span className="badge badge-success">Current</span>
                      : <span className="badge">Earlier version</span>}
                    <span className="history-version-meta">
                      {steps === 1 ? '1 step' : `${steps} steps`} · started {new Date(section.start).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}
                    </span>
                  </summary>
                  <div className="history-version-body">{days}</div>
                </details>
              );
            })}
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
