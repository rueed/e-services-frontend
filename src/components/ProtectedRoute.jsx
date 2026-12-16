import { Navigate, Outlet, useOutletContext } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import SessionStatus from './SessionStatus';
export default function ProtectedRoute({ canAccess }) {
  const context = useOutletContext();
  const { user, loading, sessionError, tabInactive } = useAuth();
  if (tabInactive) return <Navigate to="/login" replace />;
  if (loading || sessionError) return <SessionStatus />;
  if (!user) return <Navigate to="/login" replace />;
  if (canAccess && !canAccess(user)) {
    return <main className="page"><h1>Access denied</h1><p>You do not have permission to view this page.</p></main>;
  }
  return <Outlet context={context} />;
}
