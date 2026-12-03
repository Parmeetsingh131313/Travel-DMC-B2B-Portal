import { useEffect, useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth.jsx';
import { Alert, TextField } from '../components/ui.jsx';
import { validateEmail } from '../validation.js';

// Codes the API returns when an agent's account is not allowed to sign in.
const BLOCKED = {
  ACCOUNT_PENDING: 'Application in review',
  ACCOUNT_CHANGES_REQUESTED: 'Changes requested',
  ACCOUNT_REJECTED: 'Application not approved',
  ACCOUNT_SUSPENDED: 'Account suspended',
};

/** One sign-in screen, two doors: agents (default) and QC staff (`admin`). */
export default function Login({ admin = false }) {
  const { user, scope, login, notice, clearNotice } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState({});
  const [failure, setFailure] = useState(null);
  const [busy, setBusy] = useState(false);

  // Reset the form when switching between the agent and staff doors.
  useEffect(() => { setFailure(null); setErrors({}); }, [admin]);

  const home = admin ? '/admin' : '/dashboard';
  const from = location.state?.from;
  const destination = from && from.startsWith(admin ? '/admin' : '/') && (admin || !from.startsWith('/admin')) ? from : home;

  if (user && scope === 'full' && user.role === (admin ? 'qc_admin' : 'agent') && (admin || user.agencyStatus === 'approved')) {
    return <Navigate to={destination} replace />;
  }

  async function onSubmit(event) {
    event.preventDefault();
    const found = {};
    const emailError = validateEmail(email);
    if (emailError) found.email = emailError;
    if (!password) found.password = 'Password is required.';
    setErrors(found);
    if (Object.keys(found).length) return;

    setBusy(true);
    setFailure(null);
    clearNotice();
    try {
      await login(email.trim(), password, { admin });
      navigate(destination, { replace: true });
    } catch (err) {
      setFailure(err);
      setPassword('');
    } finally {
      setBusy(false);
    }
  }

  const blockedTitle = failure && BLOCKED[failure.code];

  return (
    <div className="page page-auth">
      <form className="card form" onSubmit={onSubmit} noValidate>
        <h1>{admin ? 'QC desk sign-in' : 'Sign in'}</h1>
        <p className="lede">
          {admin ? 'For Saffron Route staff who review agent applications.' : 'For approved travel agents.'}
        </p>

        {notice && !failure && <Alert tone="info" onClose={clearNotice}>{notice}</Alert>}
        {from && !notice && !failure && <Alert tone="info">Sign in to continue.</Alert>}

        {failure && (
          <Alert tone={blockedTitle ? 'warning' : 'error'} title={blockedTitle ?? (failure.code === 'ACCOUNT_LOCKED' ? 'Account locked' : 'Sign-in failed')}>
            {failure.message}
            {blockedTitle && failure.code !== 'ACCOUNT_SUSPENDED' && (
              <> <Link to="/application">Open your application status</Link>.</>
            )}
          </Alert>
        )}

        <TextField label="Email" name="email" type="email" autoComplete="username" value={email}
          onChange={(e) => setEmail(e.target.value)} error={errors.email} autoFocus />
        <TextField label="Password" name="password" type="password" autoComplete="current-password" value={password}
          onChange={(e) => setPassword(e.target.value)} error={errors.password} />

        <button type="submit" className="btn btn-primary btn-large btn-block" disabled={busy}>
          {busy ? 'Signing in…' : 'Sign in'}
        </button>

        <p className="form-foot">
          <Link to="/forgot-password">Forgot your password?</Link>
          {!admin && <> New here? <Link to="/register">Register your agency</Link>.</>}
        </p>
      </form>
    </div>
  );
}
