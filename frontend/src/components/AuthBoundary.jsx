import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "../context/useAuth.js";

function SessionStatus({ message, onRetry }) {
  return (
    <main className="auth-status-page">
      <section className="auth-status-card" role="status">
        <p>{message}</p>
        {onRetry && (
          <button className="auth-primary-button" onClick={onRetry} type="button">
            Retry
          </button>
        )}
      </section>
    </main>
  );
}

function AuthStateBoundary() {
  const auth = useAuth();

  if (auth.isLoading) {
    return <SessionStatus message="Checking your secure session…" />;
  }
  if (auth.error) {
    return <SessionStatus message={auth.error} onRetry={auth.refreshSession} />;
  }

  return <Outlet />;
}

export function ProtectedRoute() {
  const auth = useAuth();
  const location = useLocation();

  if (auth.isLoading) {
    return <SessionStatus message="Checking your secure session…" />;
  }
  if (auth.error) {
    return <SessionStatus message={auth.error} onRetry={auth.refreshSession} />;
  }
  if (auth.setupRequired) {
    return <Navigate to="/setup" replace />;
  }
  if (!auth.user) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }

  return <Outlet />;
}

export function PublicAuthRoute() {
  const auth = useAuth();
  const location = useLocation();

  if (auth.isLoading) {
    return <SessionStatus message="Checking your secure session…" />;
  }
  if (auth.error) {
    return <SessionStatus message={auth.error} onRetry={auth.refreshSession} />;
  }
  if (auth.user) {
    return <Navigate to="/" replace />;
  }
  if (auth.setupRequired && location.pathname !== "/setup") {
    return <Navigate to="/setup" replace />;
  }
  if (!auth.setupRequired && location.pathname === "/setup") {
    return <Navigate to="/login" replace />;
  }

  return <AuthStateBoundary />;
}
