import { useCallback, useEffect, useState } from "react";
import React from "react";
const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000/api";

export default function App() {
  const [notes, setNotes] = useState([]);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [error, setError] = useState("");
  const [user, setUser] = useState(null);
  const [authError, setAuthError] = useState("");
  const [authLoading, setAuthLoading] = useState(true);
  const [authMode, setAuthMode] = useState("login");
  const [authIdentifier, setAuthIdentifier] = useState("");
  const [authUsername, setAuthUsername] = useState("");
  const [authEmail, setAuthEmail] = useState("");
  const [authPassword, setAuthPassword] = useState("");
  const [resetToken, setResetToken] = useState("");
  const [authMessage, setAuthMessage] = useState("");
  const [authBusy, setAuthBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const loadCurrentUser = useCallback(async () => {
    try {
      const response = await fetch(`${API_URL}/auth/me`, { credentials: "include" });
      if (response.status === 401) {
        setUser(null);
        return;
      }
      if (!response.ok) throw new Error("Could not check sign-in status");
      setUser(await response.json());
    } catch (requestError) {
      setAuthError(requestError.message);
    } finally {
      setAuthLoading(false);
    }
  }, []);

  const loadNotes = useCallback(async () => {
    setError("");
    try {
      const response = await fetch(`${API_URL}/notes`);
      if (!response.ok) throw new Error("Could not load notes. Is the API running?");
      setNotes(await response.json());
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadNotes();
  }, [loadNotes]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const token = params.get("resetToken");
    if (token) {
      setResetToken(token);
      setAuthMode("reset");
      window.history.replaceState({}, "", window.location.pathname + window.location.hash);
    }
    if (params.get("auth") === "failed") {
      setAuthError("Google sign-in failed. Please try again.");
      window.history.replaceState({}, "", window.location.pathname + window.location.hash);
    }
    loadCurrentUser();
  }, [loadCurrentUser]);

  async function logout() {
    setAuthError("");
    try {
      const response = await fetch(`${API_URL}/auth/logout`, {
        method: "POST",
        credentials: "include"
      });
      if (!response.ok) throw new Error("Could not sign out");
      setUser(null);
    } catch (requestError) {
      setAuthError(requestError.message);
    }
  }

  async function submitAuth(event) {
    event.preventDefault();
    setAuthError("");
    setAuthMessage("");
    setAuthBusy(true);
    const isRegistering = authMode === "register";
    const isForgotPassword = authMode === "forgot";
    const isResettingPassword = authMode === "reset";
    const endpoint = isForgotPassword
      ? "forgot-password"
      : isResettingPassword
        ? "reset-password"
        : isRegistering
          ? "register"
          : "login";
    try {
      const response = await fetch(`${API_URL}/auth/${endpoint}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify(
          isForgotPassword
            ? { email: authEmail }
            : isResettingPassword
              ? { token: resetToken, password: authPassword }
              : isRegistering
                ? { username: authUsername, email: authEmail, password: authPassword }
                : { identifier: authIdentifier, password: authPassword }
        )
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.message || "Authentication failed");
      if (isForgotPassword) {
        setAuthMessage(result.message);
        setAuthEmail("");
      } else if (isResettingPassword) {
        setUser(null);
        setResetToken("");
        setAuthPassword("");
        setAuthMode("login");
        setAuthMessage(result.message);
      } else {
        setUser(result.user);
        setAuthIdentifier("");
        setAuthUsername("");
        setAuthEmail("");
        setAuthPassword("");
      }
    } catch (requestError) {
      setAuthError(requestError.message);
    } finally {
      setAuthBusy(false);
    }
  }

  function changeAuthMode(mode) {
    setAuthError("");
    setAuthMessage("");
    setAuthMode(mode);
  }

  async function createNote(event) {
    event.preventDefault();
    setSaving(true);
    setError("");
    try {
      const response = await fetch(`${API_URL}/notes`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title, body })
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.message || "Could not create note");
      setNotes((current) => [result, ...current]);
      setTitle("");
      setBody("");
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setSaving(false);
    }
  }

  async function deleteNote(id) {
    setError("");
    try {
      const response = await fetch(`${API_URL}/notes/${id}`, { method: "DELETE" });
      if (!response.ok) {
        const result = await response.json();
        throw new Error(result.message || "Could not delete note");
      }
      setNotes((current) => current.filter((note) => note._id !== id));
    } catch (requestError) {
      setError(requestError.message);
    }
  }

  return (
    <main className="page">
      <header className="hero">
        <div className="hero-top">
          <p className="eyebrow">MERN STACK STARTER</p>
          <div className="auth-controls">
            {authLoading ? (
              <span className="auth-status">Checking sign-in...</span>
            ) : user ? (
              <>
                <span className="auth-status">Signed in as {user.name}</span>
                <button className="auth-button secondary" type="button" onClick={logout}>
                  Sign out
                </button>
              </>
            ) : (
              <a className="auth-button" href={`${API_URL}/auth/google`}>
                Continue with Google
              </a>
            )}
          </div>
        </div>
        <h1>Your ideas, in one place.</h1>
        <p className="intro">A clean starting point powered by Neon PostgreSQL, Prisma, Express, React, and Node.js.</p>
      </header>

      {authError && <p className="message error auth-error" role="alert">{authError}</p>}
      {!authLoading && (!user || authMode === "reset") && (
        <section className="auth-panel" aria-label="Account sign-in">
          {authMode === "login" || authMode === "register" ? (
            <div className="auth-switch" role="group" aria-label="Authentication option">
              <button
                className={authMode === "login" ? "selected" : ""}
                type="button"
                onClick={() => changeAuthMode("login")}
              >
                Sign in
              </button>
              <button
                className={authMode === "register" ? "selected" : ""}
                type="button"
                onClick={() => changeAuthMode("register")}
              >
                Create account
              </button>
            </div>
          ) : (
            <button className="auth-link auth-back" type="button" onClick={() => changeAuthMode("login")}>
              Back to sign in
            </button>
          )}
          <form className="auth-form" onSubmit={submitAuth}>
            {authMode === "register" ? (
              <>
                <label htmlFor="auth-username">
                  Username
                  <input
                    id="auth-username"
                    autoComplete="username"
                    value={authUsername}
                    onChange={(event) => setAuthUsername(event.target.value)}
                    minLength={3}
                    maxLength={30}
                    pattern="[A-Za-z0-9_]+"
                    required
                  />
                </label>
                <label htmlFor="auth-email">
                  Email
                  <input
                    id="auth-email"
                    type="email"
                    autoComplete="email"
                    value={authEmail}
                    onChange={(event) => setAuthEmail(event.target.value)}
                    maxLength={254}
                    required
                  />
                </label>
              </>
            ) : authMode === "forgot" ? (
              <label htmlFor="auth-email">
                Email
                <input
                  id="auth-email"
                  type="email"
                  autoComplete="email"
                  value={authEmail}
                  onChange={(event) => setAuthEmail(event.target.value)}
                  maxLength={254}
                  required
                />
              </label>
            ) : authMode === "reset" ? (
              <label htmlFor="auth-password">
                New password
                <input
                  id="auth-password"
                  type="password"
                  autoComplete="new-password"
                  value={authPassword}
                  onChange={(event) => setAuthPassword(event.target.value)}
                  minLength={12}
                  required
                />
              </label>
            ) : (
              <label htmlFor="auth-identifier">
                Username or email
                <input
                  id="auth-identifier"
                  autoComplete="username"
                  value={authIdentifier}
                  onChange={(event) => setAuthIdentifier(event.target.value)}
                  required
                />
              </label>
            )}
            {authMode !== "forgot" && authMode !== "reset" && (
              <label htmlFor="auth-password">
                Password
                <input
                  id="auth-password"
                  type="password"
                  autoComplete={authMode === "register" ? "new-password" : "current-password"}
                  value={authPassword}
                  onChange={(event) => setAuthPassword(event.target.value)}
                  minLength={authMode === "register" ? 12 : undefined}
                  required
                />
              </label>
            )}
            <button className="auth-submit" type="submit" disabled={authBusy}>
              {authBusy
                ? "Please wait..."
                : authMode === "forgot"
                  ? "Send reset link"
                  : authMode === "reset"
                    ? "Reset password"
                    : authMode === "register"
                  ? "Create account"
                  : "Sign in"}
            </button>
          </form>
          {authMode === "login" && (
            <button className="auth-link" type="button" onClick={() => changeAuthMode("forgot")}>
              Forgot password?
            </button>
          )}
          {authMessage && <p className="auth-note" role="status">{authMessage}</p>}
          {authMode === "login" && (
            <p className="auth-note">You can also continue with Google. Notes remain public.</p>
          )}
        </section>
      )}
      <section className="workspace" aria-label="Notes">
        <form className="note-form" onSubmit={createNote}>
          <label htmlFor="title">New note</label>
          <input
            id="title"
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            placeholder="Give your note a title"
            maxLength={120}
            required
          />
          <textarea
            aria-label="Note details"
            value={body}
            onChange={(event) => setBody(event.target.value)}
            placeholder="Add a few details (optional)"
            maxLength={2000}
            rows={3}
          />
          <button type="submit" disabled={saving}>
            {saving ? "Saving..." : "Add note"}
          </button>
        </form>

        <div className="notes-panel">
          <div className="section-heading">
            <h2>Recent notes</h2>
            <span>{notes.length}</span>
          </div>
          {error && <p className="message error" role="alert">{error}</p>}
          {loading ? (
            <p className="message">Loading notes...</p>
          ) : notes.length === 0 ? (
            <p className="message">No notes yet. Create one to get started.</p>
          ) : (
            <ul className="note-list">
              {notes.map((note) => (
                <li className="note-card" key={note._id}>
                  <div>
                    <h3>{note.title}</h3>
                    {note.body && <p>{note.body}</p>}
                    <time dateTime={note.createdAt}>
                      {new Date(note.createdAt).toLocaleDateString()}
                    </time>
                  </div>
                  <button
                    className="delete-button"
                    type="button"
                    onClick={() => deleteNote(note._id)}
                    aria-label={`Delete ${note.title}`}
                  >
                    Delete
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>
      <footer>Built with React + Vite and Express + Prisma + PostgreSQL</footer>
    </main>
  );
}
