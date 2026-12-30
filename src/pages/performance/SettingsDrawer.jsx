import { useEffect, useState } from 'react';
import { CalendarRange, ChevronLeft, ChevronRight, ClipboardCheck, Pencil, Plus, Trash2 } from 'lucide-react';
import SideDrawer, { DrawerCard, DrawerSection } from '../../components/SideDrawer';
import {
  createPerformanceYear,
  deletePerformanceYear,
  listPerformanceYears,
  setAssessmentWindows,
  updatePerformanceYear,
} from '../../api/performanceYearsApi';
import { useToast } from '../../components/feedback/toastContext';
import { formatDate, toDateInput } from '../objectives/objectiveRules';
import './settings-drawer.css';

// Performance > Settings (HR only): a side drawer with a menu.
// Setups: Year Setup (the performance years) and Assessment Setup (each year's two
// assessment windows: the employee's self-assessment, then the manager's).
export default function SettingsDrawer({ onClose }) {
  const [view, setView] = useState('menu'); // menu | years | assessment
  const [busy, setBusy] = useState(false);

  const titles = { menu: 'Settings', years: 'Year Setup', assessment: 'Assessment Setup' };
  const subtitles = {
    menu: 'Set up how Performance works for everyone.',
    years: 'The year whose dates contain today is the current one. Employees write their objectives for it.',
    assessment: 'When employees rate their objectives (self-assessment) and the deadline for managers to rate them. Both windows fall inside the year. After the self-assessment window the manager rates unrated objectives alone. Reminders go out 3 days and 1 day before each window closes.',
  };

  return (
    <SideDrawer eyebrow="Performance" title={titles[view]} subtitle={subtitles[view]} onClose={onClose} busy={busy}>
      {view !== 'menu' && (
        <button type="button" className="settings-back" onClick={() => setView('menu')} disabled={busy}>
          <ChevronLeft size={16} /> Settings
        </button>
      )}

      {view === 'menu' && (
        <DrawerSection title="Setups">
          <button type="button" className="settings-item" onClick={() => setView('years')}>
            <span className="settings-item-icon"><CalendarRange size={18} /></span>
            <span className="settings-item-text">
              <strong>Year Setup</strong>
              <small>Start and end dates of each performance year</small>
            </span>
            <ChevronRight size={18} />
          </button>
          <button type="button" className="settings-item" onClick={() => setView('assessment')}>
            <span className="settings-item-icon"><ClipboardCheck size={18} /></span>
            <span className="settings-item-text">
              <strong>Assessment Setup</strong>
              <small>Self-assessment and manager assessment dates</small>
            </span>
            <ChevronRight size={18} />
          </button>
        </DrawerSection>
      )}

      {view === 'years' && <YearSetup setBusy={setBusy} />}

      {view === 'assessment' && <AssessmentSetup setBusy={setBusy} />}
    </SideDrawer>
  );
}


function yearState(year) {
  if (year.isCurrent) return { text: 'Current', cls: 'badge-success' };
  return new Date(year.startDate) > new Date() ? { text: 'Upcoming', cls: 'badge-info' } : { text: 'Past', cls: '' };
}

function YearSetup({ setBusy }) {
  const toast = useToast();
  const [years, setYears] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [form, setForm] = useState(null); // null, or { id?, name, startDate, endDate } while adding / editing
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(null); // year id

  async function load() {
    try {
      setYears(await listPerformanceYears());
      setError('');
    } catch (err) {
      setError(err.message || 'Could not load the years.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, []);

  useEffect(() => setBusy(saving), [saving, setBusy]);

  function startAdd() {
    // suggest the year after the latest one
    const latest = years[0];
    const nextYear = latest ? new Date(latest.endDate).getFullYear() + 1 : new Date().getFullYear();
    setForm({ name: String(nextYear), startDate: `${nextYear}-01-01`, endDate: `${nextYear}-12-31` });
    setFormError('');
  }

  function startEdit(year) {
    setForm({ id: year.id, name: year.name, startDate: toDateInput(year.startDate), endDate: toDateInput(year.endDate) });
    setFormError('');
  }

  async function save() {
    if (!form.name.trim()) return setFormError('Write a name for the year.');
    if (!form.startDate || !form.endDate) return setFormError('Choose a start and an end date.');
    if (form.endDate <= form.startDate) return setFormError('The end date must be after the start date.');

    setSaving(true);
    setFormError('');
    try {
      const data = { name: form.name.trim(), startDate: form.startDate, endDate: form.endDate };
      if (form.id) await updatePerformanceYear(form.id, data);
      else await createPerformanceYear(data);
      toast(form.id ? `Year ${data.name} updated.` : `Year ${data.name} added.`);
      setForm(null);
      await load();
    } catch (err) {
      setFormError(err.message || 'Could not save the year.');
    } finally {
      setSaving(false);
    }
  }

  async function remove(year) {
    setSaving(true);
    try {
      await deletePerformanceYear(year.id);
      toast(`Year ${year.name} deleted.`);
      setConfirmDelete(null);
      await load();
    } catch (err) {
      setError(err.message || 'Could not delete the year.');
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <p className="muted-text">Loading...</p>;

  return (
    <>
      {error && <p className="error-text">{error}</p>}

      {form ? (
        <DrawerCard className="settings-form">
          <h4>{form.id ? `Edit ${form.name || 'year'}` : 'Add a year'}</h4>
          <label>
            Name
            <input className="input" value={form.name} maxLength={50} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="e.g. 2027" />
          </label>
          <div className="settings-form-dates">
            <label>
              Start date
              <input className="input" type="date" value={form.startDate} onChange={(e) => setForm({ ...form, startDate: e.target.value })} />
            </label>
            <label>
              End date
              <input className="input" type="date" value={form.endDate} onChange={(e) => setForm({ ...form, endDate: e.target.value })} />
            </label>
          </div>
          {formError && <p className="error-text">{formError}</p>}
          <div className="settings-form-actions">
            <button type="button" className="btn btn-secondary" onClick={() => setForm(null)} disabled={saving}>Cancel</button>
            <button type="button" className="btn" onClick={save} disabled={saving}>{saving ? 'Saving...' : 'Save'}</button>
          </div>
        </DrawerCard>
      ) : (
        <button type="button" className="settings-add" onClick={startAdd}>
          <Plus size={16} /> Add a year
        </button>
      )}

      <DrawerSection title="Years">
        {years.length === 0 && (
          <DrawerCard><p className="muted-text">No years yet. Add one so employees can write their objectives.</p></DrawerCard>
        )}
        {years.map((year) => {
          const state = yearState(year);
          return (
            <DrawerCard key={year.id} className="settings-year">
              <div className="settings-year-top">
                <strong>{year.name}</strong>
                <span className={`badge ${state.cls}`}>{state.text}</span>
                <span className="settings-year-actions">
                  <button type="button" className="icon-btn" title="Edit" aria-label={`Edit ${year.name}`} onClick={() => startEdit(year)} disabled={saving}>
                    <Pencil size={15} />
                  </button>
                  <button
                    type="button"
                    className="icon-btn"
                    title={year.objectiveCount > 0 ? 'A year with objectives cannot be deleted' : 'Delete'}
                    aria-label={`Delete ${year.name}`}
                    onClick={() => setConfirmDelete(year.id)}
                    disabled={saving || year.objectiveCount > 0}
                  >
                    <Trash2 size={15} />
                  </button>
                </span>
              </div>
              <div className="settings-year-dates">{formatDate(year.startDate)} – {formatDate(year.endDate)}</div>
              <small className="muted-text">
                {year.objectiveCount === 1 ? '1 objective' : `${year.objectiveCount} objectives`}
              </small>
              {confirmDelete === year.id && (
                <div className="settings-confirm">
                  <span>Delete {year.name}?</span>
                  <button type="button" className="btn btn-secondary" onClick={() => setConfirmDelete(null)} disabled={saving}>No</button>
                  <button type="button" className="btn btn-danger" onClick={() => remove(year)} disabled={saving}>Delete</button>
                </div>
              )}
            </DrawerCard>
          );
        })}
      </DrawerSection>
    </>
  );
}

const NO_WINDOWS = { selfAssessmentStart: '', selfAssessmentEnd: '', managerAssessmentStart: '', managerAssessmentEnd: '' };

// Settings > Assessment Setup: the two windows of each year (all four dates, or none).
function AssessmentSetup({ setBusy }) {
  const toast = useToast();
  const [years, setYears] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [form, setForm] = useState(null); // { year, ...four dates } while editing
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  async function load() {
    try {
      setYears(await listPerformanceYears());
      setError('');
    } catch (err) {
      setError(err.message || 'Could not load the years.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, []);

  useEffect(() => setBusy(saving), [saving, setBusy]);

  function startEdit(year) {
    setForm({
      year,
      selfAssessmentStart: toDateInput(year.selfAssessmentStart),
      selfAssessmentEnd: toDateInput(year.selfAssessmentEnd),
      managerAssessmentStart: toDateInput(year.managerAssessmentStart),
      managerAssessmentEnd: toDateInput(year.managerAssessmentEnd),
    });
    setFormError('');
  }

  // the same rules as the server, so most mistakes show before saving
  function check(f) {
    const dates = [f.selfAssessmentStart, f.selfAssessmentEnd, f.managerAssessmentStart, f.managerAssessmentEnd];
    if (dates.every((d) => !d)) return '';
    if (dates.some((d) => !d)) return 'Choose all four dates: the start and end of both windows.';
    if (f.selfAssessmentEnd < f.selfAssessmentStart) return 'The self-assessment window must end on or after its start date.';
    if (f.managerAssessmentEnd < f.managerAssessmentStart) return 'The manager window must end on or after its start date.';
    const ys = toDateInput(f.year.startDate);
    const ye = toDateInput(f.year.endDate);
    if (dates.some((d) => d < ys || d > ye)) return `Both windows must be inside the year (${formatDate(ys)} – ${formatDate(ye)}).`;
    if (f.managerAssessmentStart < f.selfAssessmentStart) return "The manager window can't start before the self-assessment window.";
    if (f.managerAssessmentEnd < f.selfAssessmentEnd) return 'The manager window must end on or after the self-assessment window ends.';
    return '';
  }

  async function save(values) {
    const problem = check(values);
    if (problem) return setFormError(problem);
    setSaving(true);
    setFormError('');
    try {
      const orNull = (d) => d || null;
      await setAssessmentWindows(values.year.id, {
        selfAssessmentStart: orNull(values.selfAssessmentStart),
        selfAssessmentEnd: orNull(values.selfAssessmentEnd),
        managerAssessmentStart: orNull(values.managerAssessmentStart),
        managerAssessmentEnd: orNull(values.managerAssessmentEnd),
      });
      toast(values.selfAssessmentStart ? `Assessment dates for ${values.year.name} saved.` : `Assessment dates for ${values.year.name} removed.`);
      setForm(null);
      await load();
    } catch (err) {
      setFormError(err.message || 'Could not save the assessment dates.');
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <p className="muted-text">Loading...</p>;

  const field = (key, label) => (
    <label>
      {label}
      <input
        className="input"
        type="date"
        value={form[key]}
        min={toDateInput(form.year.startDate)}
        max={toDateInput(form.year.endDate)}
        onChange={(e) => setForm({ ...form, [key]: e.target.value })}
      />
    </label>
  );

  return (
    <>
      {error && <p className="error-text">{error}</p>}

      {form && (
        <DrawerCard className="settings-form">
          <h4>Assessment dates for {form.year.name}</h4>
          <small className="muted-text">The year runs {formatDate(form.year.startDate)} – {formatDate(form.year.endDate)}.</small>
          <strong className="settings-form-group">Self-assessment (employee)</strong>
          <div className="settings-form-dates">
            {field('selfAssessmentStart', 'Opens')}
            {field('selfAssessmentEnd', 'Closes')}
          </div>
          <strong className="settings-form-group">Manager assessment</strong>
          <div className="settings-form-dates">
            {field('managerAssessmentStart', 'Opens')}
            {field('managerAssessmentEnd', 'Closes')}
          </div>
          {formError && <p className="error-text">{formError}</p>}
          <div className="settings-form-actions">
            {(form.year.selfAssessmentStart && form.year.missedCount === 0) && (
              <button type="button" className="btn btn-secondary settings-clear" onClick={() => save({ ...form, ...NO_WINDOWS })} disabled={saving}>
                Remove dates
              </button>
            )}
            <button type="button" className="btn btn-secondary" onClick={() => setForm(null)} disabled={saving}>Cancel</button>
            <button type="button" className="btn" onClick={() => save(form)} disabled={saving}>{saving ? 'Saving...' : 'Save'}</button>
          </div>
        </DrawerCard>
      )}

      <DrawerSection title="Years">
        {years.length === 0 && (
          <DrawerCard><p className="muted-text">No years yet. Add one in Year Setup first.</p></DrawerCard>
        )}
        {years.map((year) => {
          const set = Boolean(year.selfAssessmentStart);
          return (
            <DrawerCard key={year.id} className="settings-year">
              <div className="settings-year-top">
                <strong>{year.name}</strong>
                <span className={`badge ${set ? 'badge-success' : ''}`}>{set ? 'Set up' : 'Not set up'}</span>
                <span className="settings-year-actions">
                  <button type="button" className="icon-btn" title="Edit the assessment dates" aria-label={`Edit the assessment dates for ${year.name}`} onClick={() => startEdit(year)} disabled={saving}>
                    <Pencil size={15} />
                  </button>
                </span>
              </div>
              {set ? (
                <div className="settings-windows">
                  <span>Self-assessment</span>
                  <span>{formatDate(year.selfAssessmentStart)} – {formatDate(year.selfAssessmentEnd)}</span>
                  <span>Manager</span>
                  <span>{formatDate(year.managerAssessmentStart)} – {formatDate(year.managerAssessmentEnd)}</span>
                </div>
              ) : (
                <small className="muted-text">No dates yet: employees can rate any time, with no deadlines or reminders.</small>
              )}
              {year.missedCount > 0 && (
                <small className="muted-text">{year.missedCount === 1 ? '1 objective' : `${year.missedCount} objectives`} rated by the manager alone after a missed deadline</small>
              )}
            </DrawerCard>
          );
        })}
      </DrawerSection>
    </>
  );
}
