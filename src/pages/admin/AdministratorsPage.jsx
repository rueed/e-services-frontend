import { useEffect, useState } from 'react';
import { listAdministrators } from '../../api/administratorsApi';
import { listDepartments } from '../../api/departmentsApi';
import { useAuth } from '../../context/AuthContext';
import './admin.css';
import AdminList from './AdminList';

const columns = ['Employee Code', 'Employee Name', 'Email', 'Department', 'Account Status', 'Assigned Role'];

export default function AdministratorsPage() {
  const { token } = useAuth();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(15000)]);
    Promise.all([listAdministrators(token, signal), listDepartments(token, signal)])
      .then(([accounts, departments]) => {
        if (!controller.signal.aborted) setData({ accounts, departments });
      })
      .catch(failure => {
        if (!controller.signal.aborted && failure.status !== 401) setError(failure.message);
      });
    return () => controller.abort();
  }, [token, revision]);

  const loading = !data && !error;
  return <AdminList title="Admin Management" label="Administrators" icon="users"
    description="Review administrator accounts, departments, and assigned roles."
    count={data?.accounts.length} loading={loading} error={error}
    retry={() => { setError(''); setRevision(value => value + 1); }}>
      {loading && <p role="status">Loading administrators…</p>}
      {data && (data.accounts.length ? <div className="admin-table-wrap" tabIndex={0} role="region" aria-label="Administrator accounts">
        <table>
          <thead><tr>{columns.map(label => <th key={label} scope="col">{label}</th>)}</tr></thead>
          <tbody>{data.accounts.map(account => {
            const department = data.departments.find(item => item.id === account.departmentId);
            const status = !account.isActive ? 'Inactive' : account.hasPassword ? 'Active' : 'Password setup pending';
            return <tr key={account.id}>
              <td>{account.employeeCode}</td>
              <td><strong>{account.fullName}</strong></td>
              <td>{account.email}</td>
              <td>{department?.name ?? account.departmentId ?? 'Not assigned'}</td>
              <td><span className={`svc-pill dot ${!account.isActive ? 'no' : account.hasPassword ? 'yes' : 'pending'}`}>{status}</span></td>
              <td><span className="svc-pill admin-role">{account.role}</span></td>
            </tr>;
          })}</tbody>
        </table>
      </div> : <p>No administrators found.</p>)}
  </AdminList>;
}
