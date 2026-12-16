import PageHeader from '../../components/PageHeader';
import { useEffect, useState } from 'react';
import { useParams, useLocation } from 'react-router-dom';
import { getMyHistory, getUserHistory } from '../../api/evaluationsApi';
import './evaluations.css';

const OBJECTIVE_ACTIONS = ['Created', 'Submitted', 'Approved', 'Rejected'];
const EVAL_ACTIONS = ['SelfRated', 'ManagerApproved', 'ManagerReEvaluated', 'EmployeeSignedOff', 'EmployeeRequestedReview'];

const ACTION_LABELS = {
  Created: 'Created the objective',
  Submitted: 'Submitted for approval',
  Approved: 'Objective approved',
  Rejected: 'Objective rejected',
  SelfRated: 'Self-rated',
  ManagerApproved: 'Manager approved the rating',
  ManagerReEvaluated: 'Manager re-evaluated',
  EmployeeSignedOff: 'Signed off',
  EmployeeRequestedReview: 'Asked for another review',
};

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

function HistorySection({ title, groups }) {
  const [open, setOpen] = useState(false);
  // oldest first inside the dropdown, so it reads as the stages of the loop in order
  const ordered = [...groups].reverse();

  return (
    <div className="history-section">
      <button type="button" className="history-section-head" onClick={() => setOpen((o) => !o)}>
        <span>{title}</span>
        <span className="history-section-count">{groups.length}</span>
        <span className={`history-section-arrow ${open ? 'open' : ''}`}>▾</span>
      </button>
      {open && (
        <div className="history-section-body">
          {ordered.length === 0 ? (
            <p className="muted-text">Nothing here yet.</p>
          ) : (
            <div className="history-timeline">
              {ordered.map((g, i) => (
                <div className="history-node" key={i}>
                  <div className="history-dot" />
                  <div className="history-content">
                    <div className="history-entry-time">{new Date(g.createdAt).toLocaleString()}</div>
                    <div className="history-entry-title">{ACTION_LABELS[g.action] || g.action}</div>
                    {g.titles.length > 0 && (
                      <div className="history-objective">
                        {g.titles.length === 1 ? g.titles[0] : `${g.titles.length} objectives`}
                      </div>
                    )}
                    <div className="muted-text">{g.actorIsSelf ? 'By you' : `By ${g.actorName}`}</div>
                    {g.note && <div className="history-note">{g.note}</div>}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function HistoryPage() {
  const { userId } = useParams();
  const location = useLocation();
  const employeeName = location.state?.employeeName;

  const [entries, setEntries] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLoading(true);
    const promise = userId ? getUserHistory(userId) : getMyHistory();
    promise
      .then(setEntries)
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [userId]);

  const objectiveGroups = groupBatches(entries.filter((e) => OBJECTIVE_ACTIONS.includes(e.action)));
  const evalGroups = groupBatches(entries.filter((e) => EVAL_ACTIONS.includes(e.action)));

  return (
    <div className="objectives-page">
      <PageHeader section="Performance" title={userId ? `${employeeName || 'Employee'}'s history` : 'Your history'} description="Every change to objectives and evaluations, in order." />

      {loading && <p className="muted-text">Loading...</p>}
      {error && <p className="error-text">{error}</p>}

      {!loading && !error && (
        <>
          <HistorySection title="Objectives" groups={objectiveGroups} />
          <HistorySection title="Evaluation" groups={evalGroups} />
        </>
      )}
    </div>
  );
}

export default HistoryPage;