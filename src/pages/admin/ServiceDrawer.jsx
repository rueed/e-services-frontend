import { useEffect, useState } from 'react';
import { X } from 'lucide-react';

import { renameService } from '../../api/servicePermissionsApi';
import { notifyServicesChanged } from '../../components/servicesEvents';
import { useKeptState } from '../../hooks/useKeptState.js';
import { cardStatus, serviceIdOf, validDisplayName } from './serviceHelpers';

export default function ServiceDrawer({
  currentService, currentDisplayName,
  drawerOpen, setDrawerOpen, access,
  renaming, setRenaming, deleting, deleteError, onDelete
}) {

  // 1. Service data and states
  const { saving, saveError, changeSetting, updateName } = access;

  const selectedServiceId = serviceIdOf(currentService);
  const busy = saving || renaming || deleting;

  const [editingName, setEditingName] =
    useKeptState('admin.services.editingName', false);

  const [draftDisplayName, setDraftDisplayName] =
    useKeptState('admin.services.draftDisplayName', '');

  const [renameError, setRenameError] = useState('');

  // 2. Close drawer using Escape
  useEffect(() => {
    if (!drawerOpen) return;

    function closeOnEscape(event) {
      if (event.key === 'Escape') setDrawerOpen(false);
    }

    document.addEventListener('keydown', closeOnEscape);

    return () =>
      document.removeEventListener('keydown', closeOnEscape);

  }, [drawerOpen, setDrawerOpen]);

  // 3. Start editing the name
  function startEditing() {
    setDraftDisplayName(currentDisplayName);
    setRenameError('');
    setEditingName(true);
  }

  function cancelEditing() {
    setEditingName(false);
    setRenameError('');
  }

  // 4. Save the new name
  async function saveDisplayName(event) {
    event.preventDefault();

    const displayName = draftDisplayName.trim();

    if (!validDisplayName(displayName)) {
      setRenameError(
        'Use 1–100 letters, numbers, spaces, periods, ampersands, parentheses, underscores or hyphens.'
      );
      return;
    }

    if (busy) return;

    setRenaming(true);
    setRenameError('');

    try {
      const renamed = await renameService(selectedServiceId, displayName);

      notifyServicesChanged();

      const name = renamed?.displayName || displayName;

      updateName(name);
      setDraftDisplayName(name);
      setEditingName(false);

    } catch (error) {
      if (error.status !== 401)
        setRenameError(error.message);
    } finally {
      setRenaming(false);
    }
  }

  if (!currentService) return null;

  const accessMessage = !currentService.isEnabled
    ? 'Nobody can access this service while it is disabled.'
    : currentService.restricted
      ? 'Only selected eligible employees can access.'
      : 'All eligible employees can access.';

  // 5. User interface
  return (
    <>
      {/* Drawer background */}
      <button type="button"
        className={`drawer-scrim${drawerOpen ? ' visible' : ''}`}
        aria-label="Close service settings"
        aria-hidden={!drawerOpen}
        tabIndex={drawerOpen ? 0 : -1}
        onClick={() => setDrawerOpen(false)}
      />

      <aside className={`service-drawer${drawerOpen ? ' open' : ''}`}
        aria-labelledby="drawer-title"
        aria-label={`${currentDisplayName} settings`}
        aria-hidden={!drawerOpen}
        inert={!drawerOpen}>

        {/* Heading */}
        <div className="history-drawer-head">
          <div>
            <p className="page-eyebrow">Service settings</p>
            <h2 id="drawer-title">{currentDisplayName}</h2>
            <p className="muted-text">
              Access, availability and name of this service.
            </p>
          </div>

          <button type="button"
            className="drawer-close history-drawer-close"
            aria-label="Close settings"
            onClick={() => setDrawerOpen(false)}>
            <X size={20} />
          </button>
        </div>

        {/* Rename service */}
        {editingName ? (
          <form className="rename-form" onSubmit={saveDisplayName}>
            <label htmlFor="service-display-name">Service display name</label>

            <input id="service-display-name" className="input"
              autoFocus maxLength={100}
              value={draftDisplayName}
              disabled={renaming}
              onChange={event => setDraftDisplayName(event.target.value)}
            />

            {renameError && (
              <p role="alert" className="admin-error">{renameError}</p>
            )}

            <div className="drawer-actions">
              <button type="button" className="btn btn-secondary"
                disabled={renaming} onClick={cancelEditing}>
                Cancel
              </button>

              <button type="submit" className="btn" disabled={renaming}>
                {renaming ? 'Saving…' : 'Save name'}
              </button>
            </div>
          </form>
        ) : (
          <button type="button" className="edit-name-button"
            onClick={startEditing}>
            Edit Name
          </button>
        )}

        {!editingName && (
          <>
            {/* Access summary */}
            <div className="history-stats service-drawer-stats">
              <div className="drawer-mode">
                <strong>{cardStatus(currentService)}</strong>
                <span>Current access mode</span>
              </div>

              <div className="drawer-count">
                <strong>{currentService.selectedEmployeeCount ?? 0}</strong>
                <span>selected employees</span>
              </div>
            </div>

            <p className="drawer-mode-note muted-text">{accessMessage}</p>

            {/* Service settings */}
            <h3 className="history-day-title service-drawer-section">
              Settings
            </h3>

            <div className="drawer-card service-drawer-card">

              <label className="service-switch-row">
                <span>
                  <strong>Restricted Access</strong>
                  <small>Only selected employees can access when enabled.</small>
                </span>

                <input role="switch" type="checkbox"
                  checked={currentService.restricted === true}
                  disabled={busy}
                  onChange={event =>
                    changeSetting('restricted', event.target.checked)}
                />
              </label>

              <label className="service-switch-row">
                <span>
                  <strong>Service Availability</strong>
                  <small>
                    {currentService.isEnabled
                      ? 'Service is enabled.'
                      : 'Disabled: nobody can access.'}
                  </small>
                </span>

                <input role="switch" type="checkbox"
                  checked={currentService.isEnabled === true}
                  disabled={busy}
                  onChange={event =>
                    changeSetting('isEnabled', event.target.checked)}
                />
              </label>
            </div>

            {/* Save status */}
            <p className="save-feedback" role="status" aria-live="polite">
              {saving ? 'Saving…' : saveError ? 'Not saved' : 'Saved'}
            </p>

            {deleteError && (
              <p className="admin-error" role="alert">{deleteError}</p>
            )}

            {/* Delete any service */}
            <button type="button" className="delete-service-button"
              disabled={busy} onClick={onDelete}>
              Delete Service
            </button>
          </>
        )}
      </aside>
    </>
  );
}