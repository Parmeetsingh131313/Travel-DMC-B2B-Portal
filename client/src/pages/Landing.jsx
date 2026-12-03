import { Link, Navigate } from 'react-router-dom';
import { useAuth } from '../auth.jsx';

const STEPS = [
  { title: 'Register your agency', text: 'Tell us about your company and upload your trade licence and an ID proof.' },
  { title: 'We verify your documents', text: 'Our QC desk checks every application by hand. You can follow the status at any time.' },
  { title: 'Sign in and book', text: 'Once approved, you see net rates for every hotel and can place booking requests straight away.' },
];

export default function Landing() {
  const { user, scope } = useAuth();
  if (user?.role === 'qc_admin') return <Navigate to="/admin" replace />;
  if (user?.role === 'agent' && scope === 'full') return <Navigate to="/dashboard" replace />;

  return (
    <>
      <section className="hero">
        <div className="hero-copy">
          <h1>Net hotel rates, for agents we have met.</h1>
          <p className="lede">
            Saffron Route is a destination management company for Dubai, Bali, Bangkok and Singapore.
            We sell only to the travel trade, so every agency is verified before it sees a single rate.
          </p>
          <div className="hero-actions">
            <Link to="/register" className="btn btn-primary btn-large">Register your agency</Link>
            <Link to="/login" className="btn btn-outline btn-large">Sign in</Link>
          </div>
          <p className="hero-note">Already applied? <Link to="/application">Check your application status</Link>.</p>
        </div>

        {/* The voucher is the object agents actually handle, so it leads the page. */}
        <div className="hero-voucher" aria-hidden="true">
          <div className="voucher voucher-sample">
            <div className="voucher-main">
              <p className="voucher-kicker">Hotel voucher</p>
              <p className="voucher-hotel">Seminyak Tide House</p>
              <p className="voucher-sub">Pool Access Room, breakfast included</p>
              <div className="voucher-dates">
                <div><span>Check-in</span><strong>Fri 14 Mar</strong></div>
                <div className="voucher-nights">4 nights</div>
                <div><span>Check-out</span><strong>Tue 18 Mar</strong></div>
              </div>
            </div>
            <div className="voucher-stub">
              <span>Reference</span>
              <strong>SRD-250314-K7QW2M</strong>
              <span className="voucher-status">Confirmed</span>
            </div>
          </div>
        </div>
      </section>

      <section className="steps" aria-labelledby="how-heading">
        <h2 id="how-heading">How access works</h2>
        <ol>
          {STEPS.map((step) => (
            <li key={step.title}>
              <h3>{step.title}</h3>
              <p>{step.text}</p>
            </li>
          ))}
        </ol>
      </section>
    </>
  );
}
