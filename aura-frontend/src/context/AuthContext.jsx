
import {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
} from "react";

import {
  loginStudent,
  logout as logoutService,
  restoreSession,
  clearSession,
} from "../services/authService";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const initialize = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      const authenticatedUser = await restoreSession();
      setUser(authenticatedUser);
    } catch (err) {
      setUser(null);
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    initialize();

    const handleSessionExpired = () => {
      clearSession();
      setUser(null);
    };

    window.addEventListener(
      "aura:session-expired",
      handleSessionExpired
    );

    return () => {
      window.removeEventListener(
        "aura:session-expired",
        handleSessionExpired
      );
    };
  }, [initialize]);

  async function login(identifier, password, role) {
    const authenticatedUser = await loginStudent(
      identifier,
      password,
      role
    );

    // Fresh login starts at My Projects; session restoration retains selection.
    try {
      const key = `aura_remote_v1:${authenticatedUser.id}`;
      const saved = JSON.parse(localStorage.getItem(key) || "{}");
      localStorage.setItem(key, JSON.stringify({ ...saved, selectedId: null }));
    } catch {
      // Browser storage may be unavailable.
    }

    setUser(authenticatedUser);
    setError(null);

    return authenticatedUser;
  }

  async function logout() {
    await logoutService();

    setUser(null);
    setError(null);
  }

  async function refreshUser() {
    const authenticatedUser = await restoreSession();

    setUser(authenticatedUser);

    return authenticatedUser;
  }

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        error,
        isAuthenticated: Boolean(user),
        login,
        logout,
        refreshUser,
        retry: initialize,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);

  if (!context) {
    throw new Error(
      "useAuth must be used inside AuthProvider."
    );
  }

  return context;
}
