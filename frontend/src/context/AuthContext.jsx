import { useCallback, useEffect, useState } from "react";
import { AuthContext } from "./auth-context.js";
import { authApi, setCsrfToken } from "../services/api.js";

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [setupRequired, setSetupRequired] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");

  const refreshSession = useCallback(async () => {
    setIsLoading(true);
    setError("");

    try {
      const session = await authApi.session();
      setUser(session.authenticated ? session.user : null);
      setSetupRequired(session.setupRequired);
      setCsrfToken(session.csrfToken ?? null);
    } catch {
      setError("Unable to verify your session. Check the connection and try again.");
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshSession();
  }, [refreshSession]);

  useEffect(() => {
    const handleUnauthorized = () => {
      setUser(null);
      setSetupRequired(false);
      setCsrfToken(null);
      setError("");
      setIsLoading(false);
    };

    window.addEventListener("auth:unauthorized", handleUnauthorized);
    return () => {
      window.removeEventListener("auth:unauthorized", handleUnauthorized);
    };
  }, []);

  const acceptAuthentication = (result) => {
    setUser(result.user);
    setSetupRequired(false);
    setCsrfToken(result.csrfToken);
    setError("");
  };

  const login = async (values) => {
    const result = await authApi.login(values);
    acceptAuthentication(result);
  };

  const setup = async (values) => {
    const result = await authApi.setup(values);
    acceptAuthentication(result);
  };

  const logout = async () => {
    await authApi.logout();
    setUser(null);
    setSetupRequired(false);
    setCsrfToken(null);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        setupRequired,
        isLoading,
        error,
        login,
        setup,
        logout,
        refreshSession,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}
