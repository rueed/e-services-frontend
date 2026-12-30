import { useEffect, useState } from 'react';
import DeletedServicesModal from './DeletedServicesModal';
import {
  createService,
  deleteService,
  listServiceManagement
} from '../../api/servicePermissionsApi';

import Icon from '../../components/Icon';
import Modal from '../../components/Modal';
import { notifyServicesChanged } from '../../components/servicesEvents';
import { useKeptState } from '../../hooks/useKeptState.js';

import EmployeeAccess from './EmployeeAccess';
import ServiceDrawer from './ServiceDrawer';
import useServiceAccess from './useServiceAccess';
import { cardStatus, serviceIdOf, validDisplayName } from './serviceHelpers';

import './services-management.css';
import './admin.css';

export default function ServicesManagementPage() {

  // 1. Services and employee access
  const [data, setData] = useState(null);
  const [selectedServiceId, setSelectedServiceId] =
    useKeptState('admin.services.selectedServiceId', '');

  const [drawerOpen, setDrawerOpen] =
    useKeptState('admin.services.drawerOpen', false);

  const [search, setSearch] =
    useKeptState('admin.services.search', '');

  const [accessFilter, setAccessFilter] =
    useKeptState('admin.services.accessFilter', 'all');

  const [loadError, setLoadError] = useState('');
  const [revision, setRevision] = useState(0);

  // 2. Add and rename service
  const [adding, setAdding] = useKeptState('admin.services.adding', false);
  const [newName, setNewName] = useKeptState('admin.services.newName', '');
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState('');
  const [renaming, setRenaming] = useState(false);

  // 3. Delete service
  const [deleteConfirmation, setDeleteConfirmation] = useState(null);
  const [deleteError, setDeleteError] = useState('');
  const [deleting, setDeleting] = useState(false);


// Retrieve deleted services
const [retrieveOpen, setRetrieveOpen] = useState(false);


  // 4. Load services
  useEffect(() => {
    const controller = new AbortController();

    const signal = AbortSignal.any([
      controller.signal,
      AbortSignal.timeout(15000)
    ]);

    listServiceManagement(signal)
      .then(result => {
        if (controller.signal.aborted) return;

        setData(result);

        setSelectedServiceId(previous =>
          result.services.some(item => serviceIdOf(item) === previous)
            ? previous
            : serviceIdOf(result.services[0]) ?? ''
        );
      })
      .catch(error => {
        if (!controller.signal.aborted && error.status !== 401)
          setLoadError(error.message);
      });

    return () => controller.abort();
  }, [revision, setSelectedServiceId]);

  // 5. Current service
  const services = data?.services ?? [];

  const currentService = services.find(
    item => serviceIdOf(item) === selectedServiceId
  );

  const currentDisplayName =
    currentService?.displayName ||
    currentService?.name ||
    selectedServiceId;

  const access = useServiceAccess(currentService, setData);

  // 6. Select service
  function selectService(serviceId) {
    setSelectedServiceId(serviceId);
    setDrawerOpen(true);
    access.clearError();
  }

  // 7. Open add-service modal
  function openAddService() {
    setNewName('');
    setCreateError('');
    setAdding(true);
  }

  // 8. Refresh services
  function refreshServices() {
    setLoadError('');
    setRevision(value => value + 1);
  }

  // 9. Delete service
  async function removeService() {
    if (!deleteConfirmation || deleting) return;

    const removedId = serviceIdOf(deleteConfirmation);

    setDeleting(true);
    setDeleteError('');

    try {
      await deleteService(removedId);

      notifyServicesChanged();

      setDeleteConfirmation(null);
      setDrawerOpen(false);
      setData(null);
      setSelectedServiceId('');

      refreshServices();
    } catch (error) {
      if (error.status !== 401)
        setDeleteError(error.message);
    } finally {
      setDeleting(false);
    }
  }

  // 10. Add service
  async function submitService(event) {
    event.preventDefault();

    if (creating || !data?.catalogReady) return;

    const name = newName.trim();

    if (!validDisplayName(name)) {
      setCreateError('Enter a valid service name (1–100 supported characters).');
      return;
    }

    setCreating(true);
    setCreateError('');

    try {
      const created = await createService(name);

      notifyServicesChanged();

      const service = {
        ...created,
        serviceId: created.serviceId ?? created.name ?? name,
        name: created.name ?? created.serviceId ?? name,
        displayName: created.displayName ?? name
      };

      setData(previous => ({
        ...previous,
        services: [...previous.services, service],

        employees: previous.employees.map(employee => ({
          ...employee,
          services: [
            ...(employee.services ?? []),
            {
              serviceId: service.serviceId,
              name: service.name,
              displayName: service.displayName,
              restricted: true,
              isSelected: false,
              hasAccess: false
            }
          ]
        }))
      }));

      setSelectedServiceId(service.serviceId);
      setDrawerOpen(true);
      setSearch('');
      setAccessFilter('all');
      setAdding(false);

    } catch (error) {
      if (error.status !== 401)
        setCreateError(error.message);
    } finally {
      setCreating(false);
    }
  }

  // 11. User interface
  return (
    <div className="service-page">

      {/* Page heading */}
      <div className="log-heading">
        <div>
          <p>ADMINISTRATION</p>
          <h1>Admin Services</h1>
          <span>Manage services and employee access.</span>
        </div>
      </div>

      {/* Errors */}
      {loadError && (
        <div className="admin-error" role="alert">
          {loadError}
          <button className="btn btn-secondary" onClick={refreshServices}>
            Try again
          </button>
        </div>
      )}

      {access.saveError && (
        <p className="admin-error" role="alert">
          {access.saveError}
        </p>
      )}

      {/* Service cards */}
      <section className="service-card"
        aria-labelledby="service-heading"
        aria-busy={!data || creating}>

        <header>
          <Icon name="layers" size={30} />

          <div>
            <h2 id="service-heading">Service Management</h2>
            <p>Choose a service to manage employee access.</p>
          </div>

          <div className="service-header-actions">

  <button
    type="button"
    className="btn btn-secondary"
    onClick={() => setRetrieveOpen(true)}
  >
    ↶ Retrieve Services
  </button>

  <button
    className="btn"
    disabled={!data || creating}
    onClick={openAddService}
  >
    <span aria-hidden="true">＋</span> Add Service
  </button>

</div>
        </header>

        {!data && !loadError && <p role="status">Loading services…</p>}
        {data && !services.length && <p>No services available.</p>}

        <div className="service-list" role="list" aria-label="Services">
          {services.map(service => {
            const serviceId = serviceIdOf(service);
            const displayName = service.displayName || service.name || serviceId;
            const selected = serviceId === selectedServiceId;

            const status = !service.isEnabled
              ? 'disabled'
              : service.restricted ? 'restricted' : 'open';

            return (
              <button type="button" role="listitem"
                key={serviceId}
                className={`service-tile${selected ? ' selected' : ''}`}
                aria-pressed={selected}
                onClick={() => selectService(serviceId)}>

                <span className="service-tile-icon">
                  <Icon name="layers" size={22} />
                </span>

                <span className="service-tile-copy">
                  <strong>{displayName}</strong>
                  <span className={`service-state ${status}`}>
                    {cardStatus(service)}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Employee permissions */}
      <EmployeeAccess
        data={data}
        selectedServiceId={selectedServiceId}
        currentDisplayName={currentDisplayName}
        search={search}
        setSearch={setSearch}
        accessFilter={accessFilter}
        setAccessFilter={setAccessFilter}
        busy={access.saving || renaming || deleting}
        changeSelection={access.changeSelection}
      />

      {/* Service settings */}
      <ServiceDrawer
        currentService={currentService}
        currentDisplayName={currentDisplayName}
        access={access}
        drawerOpen={drawerOpen}
        setDrawerOpen={setDrawerOpen}
        renaming={renaming}
        setRenaming={setRenaming}
        deleting={deleting}
        deleteError={deleteError}
        onDelete={() => {
          setDeleteError('');
          setDeleteConfirmation(currentService);
        }}
      />

      {/* Add service modal */}
      {adding && (
        <Modal title="Add Service" busy={creating}
          onClose={() => setAdding(false)}>

          <form className="admin-form"
            onSubmit={submitService} aria-busy={creating}>

            <div className="field">
              <label htmlFor="new-service-name">Service name</label>
              <input id="new-service-name" className="input"
                required maxLength={100}
                value={newName}
                onChange={event => setNewName(event.target.value)}
              />
            </div>

            {!data?.catalogReady && (
              <p className="admin-error" role="alert">
                The SQL service catalog must be provisioned before services can be added.
              </p>
            )}

            {createError && (
              <p className="admin-error" role="alert">{createError}</p>
            )}

            <div className="admin-form-actions">
              <button type="button" className="btn btn-secondary"
                disabled={creating} onClick={() => setAdding(false)}>
                Cancel
              </button>

              <button className="btn"
                disabled={creating || !data?.catalogReady}>
                {creating ? 'Saving…' : 'Add Service'}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* Delete confirmation modal */}
      {deleteConfirmation && (
        <Modal
          title={`Delete ${deleteConfirmation.displayName || deleteConfirmation.name}?`}
          busy={deleting}
          onClose={() => setDeleteConfirmation(null)}>

          <p>
            This service will be removed from the active service list.
            Existing employee permissions and historical activity data
            will be preserved.
          </p>

          {deleteError && (
            <p role="alert" className="admin-error">{deleteError}</p>
          )}

          <div className="admin-form-actions">
            <button type="button" className="btn btn-secondary"
              disabled={deleting}
              onClick={() => setDeleteConfirmation(null)}>
              Cancel
            </button>

            <button type="button" className="btn btn-danger"
              disabled={deleting} onClick={removeService}>
              {deleting ? 'Deleting…' : 'Delete Service'}
            </button>
          </div>

          
        </Modal>
      )}
      {/* Retrieve Services Modal */}
      {retrieveOpen && (
  <DeletedServicesModal
    onClose={() => setRetrieveOpen(false)}
    onRestored={refreshServices}
  />
)}

    </div>
  );
}
