import { Link } from 'react-router-dom';

export default function NotFound() {
  return (
    <div className="page page-auth">
      <div className="card form">
        <h1>This page does not exist</h1>
        <p className="lede">The link may be old, or the address may have a typo.</p>
        <Link to="/" className="btn btn-primary btn-large btn-block">Go to the start page</Link>
      </div>
    </div>
  );
}
