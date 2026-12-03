import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api } from '../api.js';
import { Alert, TextField } from '../components/ui.jsx';
import { validateEmail, validatePassword } from '../validation.js';

export function ForgotPassword() {
  const [email, setEmail] = useState('');
  const [error, setError] = useState(null);
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(event) {
    event.preventDefault();
    const emailError = validateEmail(email);
    setError(emailError);
    if (emailError) return;
    setBusy(true);
    try {
      setResult(await api('/auth/forgot-password', { method: 'POST', body: { email }, silent: true }));
    } catch (err) {
      setError(err.errors?.email ?? err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="page page-auth">
      <form className="card form" onSubmit={onSubmit} noValidate>
        <h1>Reset your password</h1>
        {result ? (
          <>
            <Alert tone="success" title="Check your inbox">{result.message}</Alert>
            {/* Demo aid: there is no real mail server, so the mock email is shown here too. */}
            {result.devResetLink && (
              <div className="mock-email">
                <p><strong>Mock email</strong> (development only, also printed in the API console)</p>
                <a href={result.devResetLink}>Open the reset link</a>
              </div>
            )}
            <p className="form-foot"><Link to="/login">Back to sign in</Link></p>
          </>
        ) : (
          <>
            <p className="lede">Enter your account email and we will send a link that works for 30 minutes.</p>
            <TextField label="Email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} error={error} autoFocus />
            <button type="submit" className="btn btn-primary btn-large btn-block" disabled={busy}>{busy ? 'Sending…' : 'Send reset link'}</button>
            <p className="form-foot"><Link to="/login">Back to sign in</Link></p>
          </>
        )}
      </form>
    </div>
  );
}

export function ResetPassword() {
  const [params] = useSearchParams();
  const token = params.get('token') ?? '';
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState(null);
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);

  async function onSubmit(event) {
    event.preventDefault();
    const found = {};
    const passwordError = validatePassword(password);
    if (passwordError) found.password = passwordError;
    else if (password !== confirm) found.confirm = 'The two passwords do not match.';
    setErrors(found);
    if (Object.keys(found).length) return;
    setBusy(true);
    setFormError(null);
    try {
      await api('/auth/reset-password', { method: 'POST', body: { token, password }, silent: true });
      setDone(true);
    } catch (err) {
      setFormError(err.errors?.token ?? err.message);
      setErrors(err.errors?.password ? { password: err.errors.password } : {});
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="page page-auth">
      <form className="card form" onSubmit={onSubmit} noValidate>
        <h1>Choose a new password</h1>
        {!token && <Alert>This reset link is incomplete. <Link to="/forgot-password">Request a new one</Link>.</Alert>}
        {done ? (
          <>
            <Alert tone="success" title="Password updated">Any devices that were signed in have been signed out.</Alert>
            <Link to="/login" className="btn btn-primary btn-large btn-block">Sign in</Link>
          </>
        ) : token && (
          <>
            {formError && <Alert>{formError} <Link to="/forgot-password">Request a new link</Link>.</Alert>}
            <TextField label="New password" type="password" autoComplete="new-password" value={password}
              onChange={(e) => setPassword(e.target.value)} error={errors.password} hint="At least 8 characters, with a letter and a number." autoFocus />
            <TextField label="Repeat new password" type="password" autoComplete="new-password" value={confirm}
              onChange={(e) => setConfirm(e.target.value)} error={errors.confirm} />
            <button type="submit" className="btn btn-primary btn-large btn-block" disabled={busy}>{busy ? 'Saving…' : 'Save new password'}</button>
          </>
        )}
      </form>
    </div>
  );
}
