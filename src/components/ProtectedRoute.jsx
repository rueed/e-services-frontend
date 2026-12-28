import { Navigate, Outlet, useLocation, useOutletContext } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import SessionStatus from './SessionStatus';
export default function ProtectedRoute({ canAccess }) {
  const context = useOutletContext();
  const { user, loading, sessionError } = useAuth();
  const location = useLocation();
  if (loading || sessionError) return <SessionStatus />;
  // remember the page (e.g. a link from an email), so login can go back to it
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname + location.search + location.hash }} />;
  if (canAccess && !canAccess(user)) {
    return <main className="page"><h1>Access denied</h1><p>You do not have permission to view this page.</p></main>;
  }
  return <Outlet context={context} />;
}
