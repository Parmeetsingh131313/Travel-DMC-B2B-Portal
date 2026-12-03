import { COMPANY_TYPES } from '../validation.js';
import { Field, TextField } from './ui.jsx';

/** Company + contact inputs, shared by registration and "respond to QC" forms. */
export function CompanyFields({ values, errors, onChange }) {
  const bind = (name) => ({
    name,
    value: values[name] ?? '',
    onChange: (e) => onChange(name, e.target.value),
    error: errors[name],
  });

  return (
    <>
      <fieldset className="form-section">
        <legend>Your company</legend>
        <div className="form-grid">
          <TextField label="Company name" {...bind('companyName')} autoComplete="organization" maxLength={120} className="span-2" />
          <Field label="Company type" error={errors.companyType}>
            {(a11y) => (
              <select {...a11y} name="companyType" value={values.companyType ?? ''} onChange={(e) => onChange('companyType', e.target.value)}>
                <option value="">Choose one</option>
                {COMPANY_TYPES.map((type) => <option key={type}>{type}</option>)}
              </select>
            )}
          </Field>
          <TextField label="Years in business" {...bind('yearsInBusiness')} type="number" min="0" max="150" inputMode="numeric" />
          <TextField label="Country" {...bind('country')} autoComplete="country-name" maxLength={60} />
          <TextField label="City" {...bind('city')} autoComplete="address-level2" maxLength={60} />
        </div>
      </fieldset>

      <fieldset className="form-section">
        <legend>Who we should contact</legend>
        <div className="form-grid">
          <TextField label="Contact person" {...bind('contactPerson')} autoComplete="name" maxLength={80} />
          <TextField label="Phone" {...bind('phone')} type="tel" autoComplete="tel" hint="Include the country code, like +91 98765 43210." maxLength={22} />
        </div>
      </fieldset>

      <fieldset className="form-section">
        <legend>Trade details</legend>
        <p className="form-section-note">Optional, but they help us verify you faster.</p>
        <div className="form-grid">
          <TextField label="Website" optional {...bind('website')} type="url" placeholder="https://" maxLength={200} className="span-2" />
          <TextField label="GST / tax ID" optional {...bind('taxId')} maxLength={20} />
          <TextField label="IATA / TAAI number" optional {...bind('iataNumber')} maxLength={15} />
        </div>
      </fieldset>
    </>
  );
}

const DOCS = [
  { name: 'tradeLicence', label: 'Trade licence' },
  { name: 'idProof', label: 'ID proof of the contact person' },
];

export function DocumentFields({ files, errors, onChange, optional = false }) {
  return (
    <fieldset className="form-section">
      <legend>Business documents</legend>
      <p className="form-section-note">
        PDF, JPG or PNG, up to 5 MB each.
        {optional && ' Leave these empty to keep the files you already sent.'}
      </p>
      <div className="form-grid">
        {DOCS.map((doc) => (
          <Field key={doc.name} label={doc.label} error={errors[doc.name]} optional={optional}>
            {(a11y) => (
              <div className={`file-drop ${files[doc.name] ? 'file-drop-filled' : ''}`}>
                <input
                  {...a11y}
                  type="file"
                  name={doc.name}
                  accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
                  onChange={(e) => onChange(doc.name, e.target.files[0] ?? null)}
                />
                <span>
                  {files[doc.name]
                    ? `${files[doc.name].name} (${(files[doc.name].size / 1048576).toFixed(2)} MB)`
                    : 'Choose a file or drop it here'}
                </span>
              </div>
            )}
          </Field>
        ))}
      </div>
    </fieldset>
  );
}
