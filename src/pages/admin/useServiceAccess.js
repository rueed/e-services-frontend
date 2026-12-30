import { useRef, useState } from 'react';
import {
  updateServiceAvailability, updateServicePermission, updateServiceRestriction,
} from '../../api/servicePermissionsApi';
import { notifyServicesChanged } from '../../components/servicesEvents';
import { accessFor, serviceIdOf } from './serviceHelpers';

export default function useServiceAccess(service, setData) {
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  const pending = useRef(false);
  const id = serviceIdOf(service);

  function patchService(changes) {
    setData(data => ({
      ...data,
      services: data.services.map(item => serviceIdOf(item) === id ? { ...item, ...changes } : item),
    }));
  }

  function updateAccess(update, employeeCode) {
    setData(data => ({
      ...data,
      employees: data.employees.map(employee => {
        if (employeeCode != null && employee.employeeCode !== employeeCode) return employee;
        const services = employee.services.map(item =>
          serviceIdOf(item) === id ? update(item, employee) : item);
        return { ...employee, services };
      }),
    }));
  }

  async function save(request, rollback) {
    pending.current = true;
    setSaving(true);
    setSaveError('');
    try {
      const result = await request();
      notifyServicesChanged();
      if (typeof result?.selectedEmployeeCount === 'number') {
        patchService({ selectedEmployeeCount: result.selectedEmployeeCount });
      }
    } catch (error) {
      rollback();
      if (error.status !== 401) setSaveError(error.message);
    } finally {
      pending.current = false;
      setSaving(false);
    }
  }

  function changeSelection(employee, isSelected) {
    const before = accessFor(employee, id);
    if (pending.current || !before || before.isSelected === isSelected) return;

    const count = service.selectedEmployeeCount ?? 0;
    const hasAccess = employee.isActive && service.isEnabled && (!before.restricted || isSelected);
    const setAccess = changes => updateAccess(item => ({ ...item, ...changes }), employee.employeeCode);

    setAccess({ isSelected, hasAccess });
    patchService({ selectedEmployeeCount: Math.max(0, count + (isSelected ? 1 : -1)) });
    return save(async () => {
      const result = await updateServicePermission(employee.employeeCode, id, isSelected);
      setAccess({
        isSelected: result?.isSelected ?? isSelected,
        hasAccess: result?.hasAccess ?? hasAccess,
      });
      return result;
    }, () => {
      setAccess({ isSelected: before.isSelected, hasAccess: before.hasAccess });
      patchService({ selectedEmployeeCount: count });
    });
  }

  function changeSetting(field, value) {
    if (pending.current || service[field] === value) return;
    const availability = field === 'isEnabled';
    const request = availability ? updateServiceAvailability : updateServiceRestriction;

    function apply(next) {
      patchService({ [field]: next });
      updateAccess((item, employee) => {
        const enabled = availability ? next : service.isEnabled;
        const restricted = availability ? item.restricted : next;
        const hasAccess = employee.isActive && enabled && (!restricted || item.isSelected);
        return { ...item, restricted, hasAccess };
      });
    }

    apply(value);
    return save(async () => {
      const result = await request(id, value);
      if (availability && typeof result?.isEnabled === 'boolean' && result.isEnabled !== value) {
        apply(result.isEnabled);
      }
      return result;
    }, () => apply(service[field]));
  }

  function updateName(displayName) {
    patchService({ displayName });
    updateAccess(item => ({ ...item, displayName }));
  }

  return { saving, saveError, clearError: () => setSaveError(''), changeSelection, changeSetting, updateName };
}
