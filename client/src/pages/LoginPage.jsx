import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { Field, ErrorMessage } from '../components/Feedback.jsx';

const DEMO_ACCOUNTS = [
  { email: 'ada@campus.test', role: 'Student' },
  { email: 'alan@campus.test', role: 'Student' },
  { email: 'aaradhyasaxena0606@gmail.com', role: 'Admin' },
];

export function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [form, setForm] = useState({ email: '', password: '' });
  const [error, setError] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  const fieldErrors = error?.fieldErrors ?? {};

  const handleSubmit = async (event) => {
    event.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const user = await login(form);
      const target = user.role === 'admin' ? '/admin' : (location.state?.from ?? '/dashboard');
      navigate(target, { replace: true });
    } catch (caught) {
      setError(caught);
    } finally {
      setSubmitting(false);
    }
  };

  const applyDemoAccount = (email) => {
    setForm({ email, password: 'Password123' });
    setError(null);
  };

  return (
    <div className="auth-split">
      <section className="auth-editorial" aria-label="Platform overview">
        <span className="auth-editorial__eyebrow">
          <span className="auth-editorial__dot" aria-hidden="true" />
          Campus Recovery Utility
        </span>
        <h1 className="auth-editorial__title">Recover lost campus items with spatial &amp; semantic matching.</h1>
        <p className="auth-editorial__copy">
          Report lost or found belongings, inspect explainable candidate matches scored by time, wording, and PostGIS
          proximity, and verify ownership safely without exposing private hints.
        </p>

        <div className="auth-editorial__stats">
          <div className="auth-editorial__stat">
            <span className="auth-editorial__stat-value">POSTGIS</span>
            <span className="auth-editorial__stat-label">Spatial radius indexing around campus</span>
          </div>
          <div className="auth-editorial__stat">
            <span className="auth-editorial__stat-value">ADVISORY</span>
            <span className="auth-editorial__stat-label">Explainable candidate match scores</span>
          </div>
          <div className="auth-editorial__stat">
            <span className="auth-editorial__stat-value">VERIFIED</span>
            <span className="auth-editorial__stat-label">Private hints &amp; admin claim appeals</span>
          </div>
        </div>
      </section>

      <form className="card auth-card auth-form" onSubmit={handleSubmit} noValidate>
        <h1>Sign in</h1>
        <p className="auth-form__intro">
          Sign in to report items, review your candidate matches, and manage claims.
        </p>

        <ErrorMessage error={error} />

        <Field id="login-email" label="Email address" required error={fieldErrors.email}>
          <input
            id="login-email"
            type="email"
            required
            autoComplete="email"
            placeholder="you@campus.test"
            value={form.email}
            onChange={(event) => setForm({ ...form, email: event.target.value })}
            aria-invalid={Boolean(fieldErrors.email)}
          />
        </Field>

        <Field id="login-password" label="Password" required error={fieldErrors.password}>
          <input
            id="login-password"
            type="password"
            required
            autoComplete="current-password"
            value={form.password}
            onChange={(event) => setForm({ ...form, password: event.target.value })}
            aria-invalid={Boolean(fieldErrors.password)}
          />
        </Field>

        <button type="submit" className="button auth-form__submit" disabled={submitting}>
          {submitting ? 'Signing in…' : 'Sign in'}
        </button>

        <p className="auth-form__footer">
          No account yet? <Link to="/register">Create one</Link>.
        </p>

        {/* Development helper only: these accounts come from a local seed, so
            they must not be advertised on the deployed site. */}
        {import.meta.env.DEV ? (
          <details className="demo-drawer">
            <summary className="demo-drawer__summary">Quick Demo Logins</summary>
            <div className="demo-drawer__body">
              <p className="demo-drawer__hint">
                Seeded accounts from <code>npm run db:seed</code> (password: <code>Password123</code>). Click to fill:
              </p>
              <div className="demo-pills">
                {DEMO_ACCOUNTS.map((account) => (
                  <button
                    key={account.email}
                    type="button"
                    className="demo-pill"
                    onClick={() => applyDemoAccount(account.email)}
                  >
                    <span>{account.email}</span>
                    <span className="demo-pill__role">{account.role}</span>
                  </button>
                ))}
              </div>
            </div>
          </details>
        ) : null}
      </form>
    </div>
  );
}

export default LoginPage;
