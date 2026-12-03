import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../api.js';
import { useAuth } from '../auth.jsx';
import { CompanyFields, DocumentFields } from '../components/CompanyFields.jsx';
import { Alert, TextField } from '../components/ui.jsx';
import { validateCompany, validateEmail, validateFile, validatePassword } from '../validation.js';

const EMPTY = {
  companyName: '', companyType: '', yearsInBusiness: '', country: '', city: '', contactPerson: '', phone: '',
  website: '', taxId: '', iataNumber: '', email: '', password: '', confirmPassword: '',
};

export default function Register() {
  const navigate = useNavigate();
  const { refresh } = useAuth();
  const [values, setValues] = useState(EMPTY);
  const [files, setFiles] = useState({ tradeLicence: null, idProof: null });
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  const clearError = (name) => setErrors((prev) => ({ ...prev, [name]: undefined }));
  const setValue = (name, value) => { setValues((prev) => ({ ...prev, [name]: value })); clearError(name); };
  const setFile = (name, file) => {
    setFiles((prev) => ({ ...prev, [name]: file }));
    setErrors((prev) => ({ ...prev, [name]: validateFile(file, name === 'tradeLicence' ? 'Trade licence' : 'ID proof') ?? undefined }));
  };

  function validate() {
    const found = validateCompany(values);
    const email = validateEmail(values.email);
    if (email) found.email = email;
    const password = validatePassword(values.password);
    if (password) found.password = password;
    if (!found.password && values.password !== values.confirmPassword) found.confirmPassword = 'The two passwords do not match.';
    const licence = validateFile(files.tradeLicence, 'Trade licence');
    if (licence) found.tradeLicence = licence;
    const idProof = validateFile(files.idProof, 'ID proof');
    if (idProof) found.idProof = idProof;
    return found;
  }

  async function onSubmit(event) {
    event.preventDefault();
    setFormError(null);
    const found = validate();
    setErrors(found);
    if (Object.keys(found).length) {
      setFormError(`Fix ${Object.keys(found).length === 1 ? 'the highlighted field' : `the ${Object.keys(found).length} highlighted fields`} to continue.`);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    const form = new FormData();
    for (const [key, value] of Object.entries(values)) {
      if (key !== 'confirmPassword') form.set(key, typeof value === 'string' ? value.trim() : value);
    }
    form.set('password', values.password);
    form.set('tradeLicence', files.tradeLicence);
    form.set('idProof', files.idProof);

    setSubmitting(true);
    try {
      await api('/auth/register', { method: 'POST', form, silent: true });
      await refresh();
      navigate('/application', { state: { justRegistered: true } });
    } catch (err) {
      setErrors(err.errors ?? {});
      setFormError(err.message);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="page page-narrow">
      <header className="page-head">
        <h1>Register your agency</h1>
        <p className="lede">
          It takes about five minutes. We review applications within two working days and you can
          follow the status with the email and password you choose here.
        </p>
      </header>

      {formError && <Alert title="Your application was not sent">{formError}</Alert>}

      <form className="card form" onSubmit={onSubmit} noValidate>
        <CompanyFields values={values} errors={errors} onChange={setValue} />
        <DocumentFields files={files} errors={errors} onChange={setFile} />

        <fieldset className="form-section">
          <legend>Your sign-in details</legend>
          <div className="form-grid">
            <TextField label="Work email" name="email" type="email" autoComplete="email" value={values.email}
              onChange={(e) => setValue('email', e.target.value)} error={errors.email} className="span-2" maxLength={254} />
            <TextField label="Password" name="password" type="password" autoComplete="new-password" value={values.password}
              onChange={(e) => setValue('password', e.target.value)} error={errors.password}
              hint="At least 8 characters, with a letter and a number." maxLength={72} />
            <TextField label="Repeat password" name="confirmPassword" type="password" autoComplete="new-password" value={values.confirmPassword}
              onChange={(e) => setValue('confirmPassword', e.target.value)} error={errors.confirmPassword} maxLength={72} />
          </div>
        </fieldset>

        <div className="form-actions">
          <button type="submit" className="btn btn-primary btn-large" disabled={submitting}>
            {submitting ? 'Sending application…' : 'Send application'}
          </button>
          <p>Already registered? <Link to="/application">Check your status</Link> or <Link to="/login">sign in</Link>.</p>
        </div>
      </form>
    </div>
  );
}
