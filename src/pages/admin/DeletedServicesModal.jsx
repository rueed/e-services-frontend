import { useEffect, useState } from 'react';
import Modal from '../../components/Modal';
import { notifyServicesChanged } from '../../components/servicesEvents';

import {
  listDeletedServices,
  restoreService
} from '../../api/servicePermissionsApi';

export default function DeletedServicesModal({ onClose, onRestored }) {

  const [services, setServices] = useState([]);
  const [loading, setLoading] = useState(true);
  const [restoring, setRestoring] = useState(false);
  const [error, setError] = useState('');

  // Load deleted services
  useEffect(() => {
    const controller = new AbortController();

    listDeletedServices(controller.signal)
      .then(result => {
        if (!controller.signal.aborted) setServices(result);
      })
      .catch(error => {
        if (!controller.signal.aborted && error.status !== 401)
          setError(error.message);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, []);

  // Restore service
  async function restore(serviceId) {
    if (restoring) return;

    setRestoring(true);
    setError('');

    try {
      await restoreService(serviceId);

      setServices(previous =>
        previous.filter(s => s.serviceId !== serviceId)
      );

      notifyServicesChanged();
      onRestored();

    } catch (error) {
      if (error.status !== 401) setError(error.message);
    } finally {
      setRestoring(false);
    }
  }

  return (
    <Modal title="Retrieve Services" busy={restoring} onClose={onClose}>

      {loading && <p role="status">Loading deleted services...</p>}

      {error && <p className="admin-error" role="alert">{error}</p>}

      {!loading && !error && services.length === 0 && (
        <p>No deleted services found.</p>
      )}

      {services.map(service => (
        <div className="deleted-service-row" key={service.serviceId}>

          <strong>{service.displayName || service.name}</strong>

          <button
            type="button"
            className="btn btn-secondary"
            disabled={restoring}
            onClick={() => restore(service.serviceId)}
          >
            Restore
          </button>

        </div>
      ))}

      <div className="admin-form-actions">
        <button
          type="button"
          className="btn btn-secondary"
          disabled={restoring}
          onClick={onClose}
        >
          Close
        </button>
      </div>

    </Modal>
  );
}