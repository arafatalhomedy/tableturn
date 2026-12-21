import { useState, type FormEvent } from "react";
import { loginStaff, type AuthSession } from "../api/menuApi";

interface LoginPageProps {
  onLogin: (session: AuthSession) => void;
}

export function LoginPage({ onLogin }: LoginPageProps) {
  const [email, setEmail] = useState("admin@kettlecrumb.in");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const session = await loginStaff(email.trim(), password);
      onLogin(session);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Login failed");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="login-shell">
      <form className="login-card" onSubmit={handleSubmit}>
        <div>
          <h1 style={{ margin: "0 0 4px", fontSize: 22 }}>TableTurn</h1>
          <div className="card-sub">Kettle &amp; Crumb Cafes LLP · Pune Menu Catalogue</div>
        </div>

        {error && <div className="error-banner">{error}</div>}

        <label className="field-label">
          Staff Email
          <input
            className="search-input"
            style={{ maxWidth: "100%" }}
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
        </label>

        <label className="field-label">
          Password
          <input
            className="search-input"
            style={{ maxWidth: "100%" }}
            type="password"
            placeholder="Enter staff password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
        </label>

        <button className="btn btn-primary" type="submit" disabled={submitting}>
          {submitting ? "Signing in..." : "Sign in"}
        </button>
      </form>
    </div>
  );
}
