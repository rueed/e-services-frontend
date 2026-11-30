import { useState } from 'react';
import { saveSelfEvaluation, saveManagerComment } from '../../api/evaluationsApi';
import './evaluations.css';

// The evaluation part of an objective card.
// mode "employee": the employee writes about their work (and reads the manager comment).
// mode "manager": the manager reads the employee evaluation and writes a comment.
export default function ObjectiveEvaluation({ objective, mode = 'employee' }) {
  const isManager = mode === 'manager';

  const [selfText, setSelfText] = useState(objective.selfEvaluation || '');
  const [commentText, setCommentText] = useState(objective.managerComment || '');
  // what is already saved in the database
  const [saved, setSaved] = useState({
    selfEvaluation: objective.selfEvaluation,
    managerComment: objective.managerComment,
  });
  const [saving, setSaving] = useState(false);
  const [note, setNote] = useState(null); // { text, isError }

  async function handleSave() {
    const value = (isManager ? commentText : selfText).trim();
    if (!value) {
      setNote({
        text: isManager ? 'Write your comment first.' : 'Write your evaluation first.',
        isError: true,
      });
      return;
    }

    setSaving(true);
    try {
      const updated = isManager
        ? await saveManagerComment(objective.id, value)
        : await saveSelfEvaluation(objective.id, value);
      setSaved({
        selfEvaluation: updated.selfEvaluation,
        managerComment: updated.managerComment,
      });
      setNote({ text: 'Saved.', isError: false });
    } catch (err) {
      setNote({ text: err.message, isError: true });
    } finally {
      setSaving(false);
    }
  }

  const noteView = note && (
    <p className={`eval-note ${note.isError ? 'error-text' : 'ok'}`}>{note.text}</p>
  );

  return (
    <div className="eval-block">
      <div className="eval-block-head">
        <h4>Evaluation</h4>
        {saved.managerComment && <span className="badge badge-success">Commented</span>}
        {!saved.managerComment && saved.selfEvaluation && (
          <span className="badge badge-warning">Waiting for comment</span>
        )}
      </div>

      {!isManager && (
        <>
          <textarea
            className="input"
            rows={3}
            placeholder="What did you achieve? What was hard? What did you learn?"
            value={selfText}
            onChange={(e) => setSelfText(e.target.value)}
          />
          <div className="eval-actions">
            <button className="btn" type="button" disabled={saving} onClick={handleSave}>
              {saved.selfEvaluation ? 'Update evaluation' : 'Save evaluation'}
            </button>
            {noteView}
          </div>
          {saved.managerComment && (
            <div className="eval-quote">
              <strong>Manager comment</strong>
              <p>{saved.managerComment}</p>
            </div>
          )}
        </>
      )}

      {isManager && !saved.selfEvaluation && (
        <p className="muted-text">The employee has not written an evaluation yet.</p>
      )}

      {isManager && saved.selfEvaluation && (
        <>
          <div className="eval-quote">
            <strong>Employee evaluation</strong>
            <p>{saved.selfEvaluation}</p>
          </div>
          <textarea
            className="input"
            rows={3}
            placeholder="Your comment"
            value={commentText}
            onChange={(e) => setCommentText(e.target.value)}
          />
          <div className="eval-actions">
            <button className="btn" type="button" disabled={saving} onClick={handleSave}>
              {saved.managerComment ? 'Update comment' : 'Save comment'}
            </button>
            {noteView}
          </div>
        </>
      )}
    </div>
  );
}