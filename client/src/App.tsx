import { useState } from "react";
import type { AuthSession } from "./api/menuApi";
import { LoginPage } from "./pages/LoginPage";
import { MenuCataloguePage } from "./pages/MenuCataloguePage";

const STORAGE_KEY = "tableturn_staff_session";

function loadInitialSession(): AuthSession | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as AuthSession;
  } catch {
    return null;
  }
}

export function App() {
  const [session, setSession] = useState<AuthSession | null>(loadInitialSession);

  function handleLogin(next: AuthSession) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    setSession(next);
  }

  function handleLogout() {
    localStorage.removeItem(STORAGE_KEY);
    setSession(null);
  }

  if (!session) {
    return <LoginPage onLogin={handleLogin} />;
  }

  return <MenuCataloguePage session={session} onLogout={handleLogout} />;
}

export default App;
