import { lazy, Suspense } from "react";

import {
  BrowserRouter,
  Routes,
  Route,
  Navigate,
  useLocation,
} from "react-router-dom";

import SectionPage, {
  DashboardHome,
} from "./pages/projects/SectionPage";

import {
  AuthProvider,
  useAuth,
} from "./context/AuthContext";

/* ==========================================
   ROUTE-LEVEL CODE SPLITTING
========================================== */

const Login = lazy(
  () => import("./pages/auth/Login")
);

const Register = lazy(
  () => import("./pages/auth/Register")
);

const Dashboard = lazy(
  () => import("./pages/dashboard/Dashboard")
);

/* ==========================================
   SHARED APPLICATION LOADING STATE
========================================== */

function AppLoading({
  message = "Loading AURA...",
}) {
  return (
    <main
      className="app-state"
      role="status"
      aria-live="polite"
      aria-busy="true"
    >
      <div
        className="app-spinner"
        aria-hidden="true"
      />

      <strong>{message}</strong>

      <small>
        Academic Updates, Revisions & Actions
      </small>
    </main>
  );
}

/* ==========================================
   SESSION ERROR STATE
========================================== */

function SessionError({
  error,
  retry,
}) {
  return (
    <main className="app-state">
      <h2>Unable to connect to AURA</h2>

      <p role="alert">
        {error}
      </p>

      <button
        type="button"
        className="app-retry"
        onClick={retry}
      >
        Retry
      </button>
    </main>
  );
}

/* ==========================================
   AUTHENTICATED ROUTES
========================================== */

function ProtectedRoute({ children }) {
  const {
    isAuthenticated,
    loading,
    error,
    retry,
  } = useAuth();

  if (loading) {
    return (
      <AppLoading
        message="Verifying your session..."
      />
    );
  }

  if (error) {
    return (
      <SessionError
        error={error}
        retry={retry}
      />
    );
  }

  return isAuthenticated
    ? children
    : <Navigate to="/login" replace />;
}

/* ==========================================
   PUBLIC ROUTES
========================================== */

function PublicRoute({ children }) {
  const location = useLocation();
  const security = new URLSearchParams(location.search).get("security");
  const {
    isAuthenticated,
    loading,
  } = useAuth();

  if (loading) {
    return (
      <AppLoading
        message="Verifying your session..."
      />
    );
  }

  if (location.pathname === "/login" && ["forgot", "reset", "verify"].includes(security)) return children;

  return isAuthenticated
    ? <Navigate to="/dashboard" replace />
    : children;
}

/* ==========================================
   APPLICATION ROUTES
========================================== */

function AppRoutes() {
  return (
    <Suspense fallback={<AppLoading />}>
      <Routes>
        <Route
          path="/"
          element={
            <Navigate to="/login" replace />
          }
        />

        <Route
          path="/login"
          element={
            <PublicRoute>
              <Login />
            </PublicRoute>
          }
        />

        <Route
          path="/register"
          element={
            <PublicRoute>
              <Register />
            </PublicRoute>
          }
        />

        <Route
          path="/dashboard"
          element={
            <ProtectedRoute>
              <Dashboard />
            </ProtectedRoute>
          }
        >
          <Route
            index
            element={<DashboardHome />}
          />

          <Route
            path=":section"
            element={<SectionPage />}
          />

          <Route
            path=":section/:view"
            element={<SectionPage />}
          />
        </Route>

        <Route
          path="*"
          element={
            <Navigate to="/login" replace />
          }
        />
      </Routes>
    </Suspense>
  );
}

/* ==========================================
   APPLICATION ROOT
========================================== */

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <AppRoutes />
      </AuthProvider>
    </BrowserRouter>
  );
}
