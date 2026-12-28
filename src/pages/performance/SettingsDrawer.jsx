import { useEffect, useState } from 'react';
import { CalendarRange, ChevronLeft, ChevronRight, ClipboardCheck, Pencil, Plus, Trash2 } from 'lucide-react';
import SideDrawer, { DrawerCard, DrawerSection } from '../../components/SideDrawer';
import {
  createPerformanceYear,
  deletePerformanceYear,
  listPerformanceYears,
  updatePerformanceYear,
} from '../../api/performanceYearsApi';
import { useToast } from '../../components/feedback/toastContext';
import { formatDate, toDateInput } from '../objectives/objectiveRules';
import './settings-drawer.css';

// Performance > Settings (HR only): a side drawer with a menu.
// Setups: Year Setup (the performance years) and Assessment Setup (nothing yet).
export default function SettingsDrawer({ onClose }) {
  const [view, setView] = useState('menu'); // menu | years | assessment
  const [busy, setBusy] = useState(false);

  const titles = { menu: 'Settings', years: 'Year Setup', assessment: 'Assessment Setup' };
  const subtitles = {
    menu: 'Set up how Performance works for everyone.',
    years: 'The year whose dates contain today is the current one. Employees write their objectives for it.',
    assessment: 'Assessment rules for the performance year.',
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
              <small>Nothing to set up yet</small>
            </span>
            <ChevronRight size={18} />
          </button>
        </DrawerSection>
      )}

      {view === 'years' && <YearSetup setBusy={setBusy} />}

      {view === 'assessment' && (
        <DrawerCard>
          <p className="muted-text">There is nothing to set up here yet.</p>
        </DrawerCard>
      )}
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

      <DrawerSection title={`Years (${years.length})`}>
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
