
import {
  BrowserRouter,
  Routes,
  Route,
  Navigate,
} from "react-router-dom";

import Login from "./pages/auth/Login";
import Register from "./pages/auth/Register";
import Dashboard from "./pages/dashboard/Dashboard";

import SectionPage, {
  DashboardHome,
} from "./pages/projects/SectionPage";

import {
  AuthProvider,
  useAuth,
} from "./context/AuthContext";

function ProtectedRoute({ children }) {
  const {
    isAuthenticated,
    loading,
    error,
    retry,
  } = useAuth();

  if (loading) {
    return (
      <div role="status" style={{ padding: 32 }}>
        Verifying your session...
      </div>
    );
  }

  if (error) {
    return (
      <div style={{ padding: 32 }}>
        <p role="alert">{error}</p>

        <button type="button" onClick={retry}>
          Retry
        </button>
      </div>
    );
  }

  return isAuthenticated
    ? children
    : <Navigate to="/login" replace />;
}

function PublicRoute({ children }) {
  const { isAuthenticated, loading } = useAuth();

  if (loading) {
    return (
      <div role="status" style={{ padding: 32 }}>
        Verifying your session...
      </div>
    );
  }

  return isAuthenticated
    ? <Navigate to="/dashboard" replace />
    : children;
}

function AppRoutes() {
  return (
    <Routes>
      <Route
        path="/"
        element={<Navigate to="/login" replace />}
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
        <Route index element={<DashboardHome />} />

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
        element={<Navigate to="/login" replace />}
      />
    </Routes>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <AppRoutes />
      </AuthProvider>
    </BrowserRouter>
  );
}
