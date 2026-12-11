import { useState } from 'react';

const API_BASE = (import.meta.env.VITE_API_URL || 'http://localhost:3001').replace(/\/+$/, '');
const AUTH_URL = `${API_BASE}/auth`;

// AuthScreen lets each user sign in or create their own private notebook.
export default function AuthScreen({ onAuthenticated }) {
  const [mode, setMode] = useState('login'); // 'login' | 'register'
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');
    setSubmitting(true);

    const endpoint = mode === 'login' ? `${AUTH_URL}/login` : `${AUTH_URL}/register`;
    const payload =
      mode === 'login'
        ? { username, password }
        : { username, password, displayName };

    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await response.json();

      if (!response.ok) {
        setError(data.error || 'Authentication failed.');
        setSubmitting(false);
        return;
      }

      onAuthenticated(data.token, data.user);
    } catch {
      setError(`Cannot reach the NoteNest server at ${API_BASE}.`);
      setSubmitting(false);
    }
  }

  function fillDemoAccount() {
    setMode('login');
    setUsername('asha');
    setPassword('notenest123');
    setError('');
  }

  return (
    <div className="auth-page">
      <div className="auth-card">
        <div className="auth-brand">
          <span className="auth-kicker">Personal Notebook</span>
          <h1 className="serif-title">NoteNest</h1>
          <p className="auth-subtitle">
            {mode === 'login'
              ? 'Sign in to open your private notes.'
              : 'Create your own account. Your notes stay private to you.'}
          </p>
        </div>

        <div className="auth-switch">
          <button
            type="button"
            className={`auth-switch-btn ${mode === 'login' ? 'active' : ''}`}
            onClick={() => {
              setMode('login');
              setError('');
            }}
          >
            Sign in
          </button>
          <button
            type="button"
            className={`auth-switch-btn ${mode === 'register' ? 'active' : ''}`}
            onClick={() => {
              setMode('register');
              setError('');
            }}
          >
            Create account
          </button>
        </div>

        <form onSubmit={handleSubmit} className="auth-form">
          {error && <div className="form-error">{error}</div>}

          <label className="field-label">
            Username
            <input
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="e.g. asha or ravi"
              autoComplete="username"
              required
            />
          </label>

          {mode === 'register' && (
            <label className="field-label">
              Display name (optional)
              <input
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="How should we greet you?"
              />
            </label>
          )}

          <label className="field-label">
            Password
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={mode === 'register' ? 'At least 6 characters' : 'Enter your password'}
              autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
              required
            />
          </label>

          <button type="submit" className="primary-btn full-width" disabled={submitting}>
            {submitting
              ? 'Please wait...'
              : mode === 'login'
              ? 'Open my notebook'
              : 'Create notebook'}
          </button>
        </form>

        <div className="auth-demo-box">
          <span>Demo account: <strong>asha</strong> / <strong>notenest123</strong></span>
          <button type="button" className="link-btn" onClick={fillDemoAccount}>
            Fill demo
          </button>
        </div>
      </div>
    </div>
  );
}
