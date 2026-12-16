import Brand from "./Brand.jsx";
import LanguageToggle from "./LanguageToggle.jsx";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../context/useAuth.js";

export default function AppHeader() {
  const { logout } = useAuth();
  const navigate = useNavigate();
  const [isSigningOut, setIsSigningOut] = useState(false);
  const [error, setError] = useState("");

  const handleLogout = async () => {
    setError("");
    setIsSigningOut(true);
    try {
      await logout();
      navigate("/login", { replace: true });
    } catch {
      setError("Unable to sign out. Check your connection and try again.");
    } finally {
      setIsSigningOut(false);
    }
  };

  return (
    <header className="app-header">
      <Brand />
      <div className="app-header-actions">
        <LanguageToggle />
        <button
          className="app-logout-button"
          disabled={isSigningOut}
          onClick={handleLogout}
          type="button"
        >
          {isSigningOut ? "Signing out…" : "Sign out"}
        </button>
        {error && (
          <span className="app-logout-error" role="alert">
            {error}
          </span>
        )}
      </div>
    </header>
  );
}
