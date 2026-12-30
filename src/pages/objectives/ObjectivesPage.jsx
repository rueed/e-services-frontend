import PageHeader from '../../components/PageHeader';
import { useEffect, useState } from 'react';
import {
  getMyObjectives,
  createObjective,
  updateObjective,
  submitDrafts,
  resubmitRejected,
  getObjectiveCycle,
} from '../../api/objectivesApi';
import ObjectiveSlot from './ObjectiveSlot';
import ObjectivesList from './ObjectivesList';
import { ApprovalTracker, ConfirmDialog, WritingGuide } from './ObjectivesParts';
import { AlertCircle, Plus, Save, Send, FileDown, PenLine, CalendarRange } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import PageSkeleton from '../../components/feedback/Skeleton';
import { useToast } from '../../components/feedback/toastContext';
import { exportObjectivesPdf } from '../../utils/exportPdf';
import { ratingLabel } from '../../components/ratingScale';
import {
  MIN_OBJECTIVES,
  emptySlot,
  isBlank,
  toDateInput,
  validateSlot,
  toPayload,
  totalWeight,
  totalWeightError,
  MAX_TOTAL_WEIGHT,
  durationText,
  formatDate,
} from './objectiveRules';
import './objectives.css';

const STATUS_LABELS = {
  PendingApproval: 'Pending approval',
  Approved: 'Approved',
  Rejected: 'Rejected',
  InProgress: 'In progress',
  Completed: 'Completed',
};

// "Total weight 70% of 100%" under the cards; red when it goes over
function WeightTotal({ slots }) {
  const total = totalWeight(slots);
  const over = total > MAX_TOTAL_WEIGHT;
  return (
    <span className={`weight-total ${over ? 'is-over' : total === MAX_TOTAL_WEIGHT ? 'is-full' : ''}`}>
      Total weight {total}% of {MAX_TOTAL_WEIGHT}%{over ? ' (too much)' : ''}
    </span>
  );
}

// an objective from the API -> a card the user can edit
function toSlot(objective) {
  return {
    id: objective.id,
    title: objective.title,
    description: objective.description || '',
    startDate: toDateInput(objective.startDate),
    endDate: toDateInput(objective.endDate),
    weight: objective.weight ?? '',
  };
}

// saved drafts first, then empty cards until there are at least 3
function buildSlots(objectives) {
  const slots = objectives.filter((o) => o.status === 'Draft').map(toSlot);
  while (slots.length < MIN_OBJECTIVES) slots.push({ ...emptySlot });
  return slots;
}

// ---- unsaved typing is kept in this browser (per user) until it is submitted ----
function readUnsaved(key) {
  try {
    return JSON.parse(localStorage.getItem(key)) || null;
  } catch {
    return null;
  }
}
function writeUnsaved(key, value) {
  try {
    if (value) localStorage.setItem(key, JSON.stringify(value));
    else localStorage.removeItem(key);
  } catch {
    // storage can be blocked (private window) — then we simply don't keep it
  }
}

// One status for the whole set (the objectives are decided together)
function overallStatus(objectives) {
  const submitted = objectives.filter((o) => o.status !== 'Draft');
  if (submitted.length === 0) return null;
  for (const status of ['Rejected', 'PendingApproval', 'Approved']) {
    if (submitted.some((o) => o.status === status)) return status;
  }
  return submitted[0].status;
}

function ObjectivesPage() {
  const { user } = useAuth();
  const toast = useToast();
  const unsavedKey = `objectives-unsaved:${user?.id ?? user?.email ?? 'me'}`;
  const [objectives, setObjectives] = useState([]);
  const [slots, setSlots] = useState([]);
  const [editSlots, setEditSlots] = useState(null); // not null = editing the rejected objectives
  const [slotErrors, setSlotErrors] = useState({});
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [exporting, setExporting] = useState(false);
  const [confirm, setConfirm] = useState(null); // { title, text, label, action } while the popup is open
  // { year: { id, name, startDate, endDate } | null, version, canRevise, assessmentStarted }
  const [cycle, setCycle] = useState(null);
  const [revising, setRevising] = useState(false); // writing the next version after "Revise"

  const hasSubmitted = objectives.some((o) => o.status !== 'Draft');
  const rejected = objectives.filter((o) => o.status === 'Rejected');
  const status = overallStatus(objectives);

  async function load() {
    try {
      const [list, cycleInfo] = await Promise.all([getMyObjectives(), getObjectiveCycle()]);
      setObjectives(list);
      setCycle(cycleInfo);
      const saved = readUnsaved(unsavedKey);
      const draftIds = list.filter((o) => o.status === 'Draft').map((o) => o.id);
      const rejectedIds = list.filter((o) => o.status === 'Rejected').map((o) => o.id);
      const submitted = list.some((o) => o.status !== 'Draft');

      // not submitted yet: bring back what was typed last time
      // (a card whose saved draft no longer exists becomes a new card)
      if (!submitted && saved?.slots?.length) {
        setSlots(saved.slots.map((slot) => ({ ...emptySlot, ...slot, ...(slot.id && !draftIds.includes(slot.id) ? { id: null } : {}) })));
      } else if (submitted && saved?.revise && cycleInfo.canRevise) {
        // was writing the next version: bring the new cards back
        setRevising(true);
        setSlots(saved.slots?.length ? saved.slots.map((slot) => ({ ...emptySlot, ...slot, id: null })) : buildSlots([]));
      } else {
        setRevising(false);
        setSlots(buildSlots(list));
      }

      // was in the middle of editing the rejected objectives: open the editor again
      const savedEdit = saved?.editSlots;
      if (savedEdit?.length && rejectedIds.length > 0 && savedEdit.every((slot) => rejectedIds.includes(slot.id))) {
        setEditSlots(savedEdit);
      }
      setError('');
    } catch (err) {
      setError(err.message || 'Could not load your objectives.');
    } finally {
      setLoading(false);
    }
  }

  // keep every change in this browser, so leaving the page doesn't lose it
  useEffect(() => {
    if (loading) return;
    const typedSomething = slots.some((slot) => !isBlank(slot));
    writeUnsaved(
      unsavedKey,
      typedSomething || editSlots || revising
        ? { slots: typedSomething ? slots : [], editSlots, revise: revising || undefined }
        : null,
    );
  }, [slots, editSlots, revising, loading, unsavedKey]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
    // load once when the page opens (the user doesn't change while it is open)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function changeSlot(index, value) {
    setSlots((prev) => prev.map((s, i) => (i === index ? value : s)));
  }

  function changeEditSlot(index, value) {
    setEditSlots((prev) => prev.map((s, i) => (i === index ? value : s)));
  }

  function addSlot() {
    setSlots((prev) => [...prev, { ...emptySlot }]);
  }

  function removeSlot(index) {
    setSlots((prev) => prev.filter((_, i) => i !== index));
    setSlotErrors({});
  }

  // checks every card, shows the errors, returns true when all are fine
  function validateAll(list) {
    const errors = {};
    list.forEach((slot, index) => {
      const message = validateSlot(slot);
      if (message) errors[index] = message;
    });
    setSlotErrors(errors);
    const totalError = totalWeightError(list);
    if (totalError) setError(totalError);
    return Object.keys(errors).length === 0 && !totalError;
  }

  // Save Draft: saves every card that has something written, nothing is sent
  async function handleSaveDraft() {
    setNotice(''); 
    setError('');

    if (slots.every(isBlank)) {
      setError('Write at least one objective first.');
      return;
    }

    const errors = {};
    slots.forEach((slot, index) => {
      if (isBlank(slot)) return;
      const message = validateSlot(slot);
      if (message) errors[index] = message;
    });
    setSlotErrors(errors);
    if (Object.keys(errors).length > 0) return;
    const totalError = totalWeightError(slots.filter((slot) => !isBlank(slot)));
    if (totalError) {
      setError(totalError);
      return;
    }

    setBusy(true);
    const next = [...slots];
    try {
      for (let i = 0; i < slots.length; i += 1) {
        const slot = slots[i];
        if (isBlank(slot)) continue;
        if (slot.id) {
          await updateObjective(slot.id, toPayload(slot));
        } else {
          const created = await createObjective(toPayload(slot));
          next[i] = { ...slot, id: created.id };
        }
      }
      toast('Draft saved. You can come back and finish it later.');
    } catch (err) {
      setError(err.message || 'Could not save the draft.');
    } finally {
      setSlots(next);
      setBusy(false);
    }
  }

  // Submit for approval: saves every card, then sends all of them together
  async function handleSubmitAll() {
    setNotice('');
    setError('');

    if (!validateAll(slots)) return;

    setConfirm({
      title: 'Submit for approval?',
      text: `Send ${slots.length} objectives to your manager? You will not be able to add new objectives after this.`,
      label: 'Submit',
      action: submitAll,
    });
  }

  async function submitAll() {
    setBusy(true);
    const next = [...slots];
    try {
      const ids = [];
      for (let i = 0; i < slots.length; i += 1) {
        const slot = slots[i];
        if (slot.id) {
          await updateObjective(slot.id, toPayload(slot));
          ids.push(slot.id);
        } else {
          const created = await createObjective(toPayload(slot));
          next[i] = { ...slot, id: created.id };
          ids.push(created.id);
        }
      }
      await submitDrafts(ids);
      writeUnsaved(unsavedKey, null);
      setRevising(false);
      toast('Objectives sent to your manager.');
      toast('An email was sent to your manager.');
      await load();
    } catch (err) {
      setSlots(next);
      setError(err.message || 'Could not submit your objectives.');
    } finally {
      setBusy(false);
      setConfirm(null);
    }
  }

  // after the manager approved: start writing the next version with empty cards.
  // Nothing is saved until Save Draft / Submit; the approved version stays in the database.
  function handleRevise() {
    const next = (cycle?.version ?? 1) + 1;
    setConfirm({
      title: 'Revise your objectives?',
      text: `You will write version ${next} of your ${cycle?.year?.name ?? ''} objectives and send it to your manager for approval. `
        + `Version ${next - 1} stays saved in your history.`,
      label: 'Revise',
      action: () => {
        setSlotErrors({});
        setError('');
        setSlots(buildSlots([]));
        setRevising(true);
        setConfirm(null);
      },
    });
  }

  // back to the approved version (cards already saved as drafts of the new version stay saved)
  function cancelRevise() {
    writeUnsaved(unsavedKey, null);
    setRevising(false);
    setSlotErrors({});
    setLoading(true);
    load();
  }

  function startEdit() {
    setSlotErrors({});
    setNotice('');
    setEditSlots(rejected.map(toSlot));
  }

  function cancelEdit() {
    setEditSlots(null);
    setSlotErrors({});
  }

  // After a rejection: saves the changes of every card, then sends them all again
  async function handleResubmitAll() {
    setError('');
    if (!validateAll(editSlots)) return;

    setConfirm({
      title: 'Resubmit your objectives?',
      text: 'Send your objectives to your manager again?',
      label: 'Resubmit',
      action: resubmitAll,
    });
  }

  async function resubmitAll() {
    setBusy(true);
    try {
      for (const slot of editSlots) {
        await updateObjective(slot.id, toPayload(slot));
      }
      await resubmitRejected();
      writeUnsaved(unsavedKey, null);
      setEditSlots(null);
      toast('Objectives sent to your manager again.');
      toast('An email was sent to your manager.');
      await load();
    } catch (err) {
      setError(err.message || 'Could not resubmit your objectives.');
    } finally {
      setBusy(false);
      setConfirm(null);
    }
  }

  // how many cards are complete (for the side panel)
  const readyCount = slots.filter((slot) => !validateSlot(slot)).length;
  const readyEditCount = (editSlots || []).filter((slot) => !validateSlot(slot)).length;

  async function handleExportPdf() {
    const submittedList = objectives
      .filter((o) => o.status !== 'Draft')
      .sort((a, b) => new Date(a.endDate) - new Date(b.endDate));
    setExporting(true);
    try {
      await exportObjectivesPdf(submittedList, {
      employeeName: user?.fullName || user?.name || user?.email || '',
      status: STATUS_LABELS[status] || status,
      formatDate,
      durationText,
      ratingLabel,
      });
    } catch (err) {
      setError(err.message || 'Could not export the PDF.');
    } finally {
      setExporting(false);
    }
  }

  let title = 'Submit objectives';
  if (loading) title = 'Objectives';
  else if (revising) title = 'Revise objectives';
  else if (hasSubmitted) title = 'My Objectives';

  const noYear = !loading && cycle && !cycle.year;
  const writing = !loading && !noYear && (!hasSubmitted || revising);
  // the version shown in the header: the one being written while revising
  const shownVersion = revising ? (cycle?.version ?? 1) + 1 : Math.max(cycle?.version ?? 1, 1);

  return (
    <div className="objectives-page">
      <PageHeader section="Performance" title={title}>
        {!loading && cycle?.year && (
          <span className="badge obj-version-chip" title={`${formatDate(cycle.year.startDate)} – ${formatDate(cycle.year.endDate)}`}>
            <CalendarRange size={13} /> {cycle.year.name} · Version {shownVersion}
          </span>
        )}
        {!loading && editSlots === null && !revising && status && (
          <span className={`badge badge-${status}`}>
            {STATUS_LABELS[status] || status}
          </span>
        )}
        {!loading && hasSubmitted && editSlots === null && !revising && (
          <button type="button" className="btn-outline obj-export" onClick={handleExportPdf} disabled={exporting}>
            <FileDown size={16} /> {exporting ? 'Exporting...' : 'Export PDF'}
          </button>
        )}
      </PageHeader>

      {error && <p className="error">{error}</p>}
      {notice && <p className="notice">{notice}</p>}
      {loading && <PageSkeleton cards={0} panels={1} />}

      {/* 0) HR has not set up a year that contains today */}
      {noYear && (
        <div className="card revise-banner">
          <span className="revise-icon"><CalendarRange size={20} /></span>
          <div className="reject-text">
            <strong>No performance year is open right now.</strong>
            <p className="muted">HR has to set up the current year in Performance › Settings › Year Setup before you can write objectives.</p>
          </div>
        </div>
      )}

      {/* 1) submitted: the list (and a banner when the manager rejected them) */}
      {!loading && hasSubmitted && editSlots === null && !revising && (
        <>
          <ApprovalTracker status={status} objectives={objectives} />
          {cycle?.canRevise && (
            <div className="card revise-banner">
              <span className="revise-icon"><PenLine size={20} /></span>
              <div className="reject-text">
                <strong>Your objectives are approved.</strong>
                <p className="muted">
                  Need to change them? You can write a new version (version {cycle.version + 1}) and send it
                  for approval again, any time until {formatDate(cycle.year.endDate)}.
                </p>
              </div>
              <button type="button" disabled={busy} onClick={handleRevise}>
                <PenLine size={16} /> Revise
              </button>
            </div>
          )}
          {cycle?.assessmentStarted && objectives.length > 0 && objectives.every((o) => o.status === 'Approved') && (
            <p className="muted-text">
              The {cycle.year?.name} self-assessment has started, so these objectives can't be revised any more.
            </p>
          )}

          {rejected.length > 0 && (
            <div className="card reject-banner">
              <span className="reject-icon"><AlertCircle size={22} /></span>
              <div className="reject-text">
                <strong>Your manager sent your objectives back.</strong>
                <blockquote className="reject-reason">
                  {rejected[0].rejectionReason || 'No reason was written.'}
                </blockquote>
              </div>
              <button type="button" disabled={busy} onClick={startEdit}>
                Edit and resubmit
              </button>
            </div>
          )}
          <ObjectivesList objectives={objectives} />
        </>
      )}

      {/* 2) editing the rejected objectives, all together */}
      {!loading && hasSubmitted && editSlots !== null && (
        <>
          <p className="muted">
            Change what your manager asked for, then send your objectives again together.
          </p>
          <div className="obj-layout">
          <div className="slots-grid">
            {editSlots.map((slot, index) => (
              <ObjectiveSlot
                key={slot.id}
                heading="Objective"
                number={index + 1}
                value={slot}
                error={slotErrors[index]}
                disabled={busy}
                onChange={(value) => changeEditSlot(index, value)}
              />
            ))}
          </div>
          <WritingGuide ready={readyEditCount} total={editSlots.length} min={MIN_OBJECTIVES} />
          </div>
          <div className="card submit-bar">
            <span className="muted">
              {editSlots.length} objectives · <WeightTotal slots={editSlots} />
            </span>
            <div className="bar-buttons">
              <button
                type="button"
                className="btn-outline"
                disabled={busy}
                onClick={cancelEdit}
              >
                Cancel
              </button>
              <button type="button" disabled={busy} onClick={handleResubmitAll}>
                <Send size={16} /> Resubmit for approval
              </button>
            </div>
          </div>
        </>
      )}

      {/* 3) not submitted yet (or writing the next version): the cards + one bar with all the buttons */}
      {writing && (
        <>
          <p className="muted">
            {revising
              ? `Write version ${shownVersion} of your objectives: at least ${MIN_OBJECTIVES}, sent together for approval. Version ${shownVersion - 1} stays saved in your history.`
              : `Write at least ${MIN_OBJECTIVES} objectives and send them together for approval. You can save a draft and come back later.`}
          </p>
          <div className="obj-layout">
          <div className="slots-grid">
            {slots.map((slot, index) => (
              <ObjectiveSlot
                key={slot.id ?? `new-${index}`}
                heading="Objective"
                number={index + 1}
                value={slot}
                error={slotErrors[index]}
                disabled={busy}
                onChange={(value) => changeSlot(index, value)}
                onRemove={
                  index >= MIN_OBJECTIVES && !slot.id
                    ? () => removeSlot(index)
                    : undefined
                }
              />
            ))}
            <button type="button" className="obj-add-card" disabled={busy} onClick={addSlot}>
              <Plus size={18} /> Add another objective
            </button>
          </div>
          <WritingGuide ready={readyCount} total={slots.length} min={MIN_OBJECTIVES} />
          </div>
          <div className="card submit-bar">
            <span className="muted">
              {readyCount} of {slots.length} ready · at least {MIN_OBJECTIVES} needed · <WeightTotal slots={slots} />
            </span>
            <div className="bar-buttons">
              {revising && (
                <button type="button" className="btn-outline" disabled={busy} onClick={cancelRevise}>
                  Cancel
                </button>
              )}
              <button
                type="button"
                className="btn-outline"
                disabled={busy}
                onClick={addSlot}
              >
                <Plus size={16} /> New objective
              </button>
              <button
                type="button"
                className="btn-outline"
                disabled={busy}
                onClick={handleSaveDraft}
              >
                <Save size={16} /> Save Draft
              </button>
              <button type="button" disabled={busy} onClick={handleSubmitAll}>
                <Send size={16} /> Submit for approval
              </button>
            </div>
          </div>
        </>
      )}

      {confirm && (
        <ConfirmDialog
          title={confirm.title}
          text={confirm.text}
          confirmLabel={confirm.label}
          busy={busy}
          onConfirm={confirm.action}
          onCancel={() => { if (!busy) setConfirm(null); }}
        />
      )}
    </div>
  );
}

export default ObjectivesPage;