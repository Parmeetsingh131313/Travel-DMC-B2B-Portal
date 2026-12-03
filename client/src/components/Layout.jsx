import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth.jsx';

export function Logo({ to = '/' }) {
  return (
    <Link to={to} className="logo" aria-label="Saffron Route DMC home">
      <svg viewBox="0 0 32 32" width="30" height="30" aria-hidden="true">
        <rect width="32" height="32" rx="8" fill="var(--lagoon)" />
        <path d="M7 21c5-1 6-9 9-9s4 8 9 9" stroke="var(--saffron)" strokeWidth="3" fill="none" strokeLinecap="round" />
      </svg>
      <span>Saffron Route <small>DMC</small></span>
    </Link>
  );
}

export default function Layout() {
  const { user, scope, logout } = useAuth();
  const navigate = useNavigate();
  const isAdmin = user?.role === 'qc_admin' && scope === 'full';
  const isAgent = user?.role === 'agent' && scope === 'full' && user.agencyStatus === 'approved';
  const isApplicant = user?.role === 'agent' && !isAgent;

  const signOut = async () => {
    await logout();
    navigate(isAdmin ? '/admin/login' : '/login');
  };

  return (
    <div className={`shell ${isAdmin ? 'shell-admin' : ''}`}>
      <a href="#main" className="skip-link">Skip to content</a>
      <header className="topbar">
        <div className="topbar-inner">
          <Logo to={isAdmin ? '/admin' : isAgent ? '/dashboard' : '/'} />
          {isAdmin && <span className="topbar-tag">QC desk</span>}
          <nav aria-label="Main">
            {isAgent && (
              <>
                <NavLink to="/dashboard">Dashboard</NavLink>
                <NavLink to="/hotels">Find hotels</NavLink>
                <NavLink to="/bookings">My bookings</NavLink>
              </>
            )}
            {isAdmin && (
              <>
                <NavLink to="/admin" end>Applications</NavLink>
                <NavLink to="/admin/audit">Audit trail</NavLink>
              </>
            )}
            {isApplicant && <NavLink to="/application">My application</NavLink>}
            {!user && (
              <>
                <NavLink to="/application">Application status</NavLink>
                <NavLink to="/login">Sign in</NavLink>
                <Link to="/register" className="btn btn-primary btn-small">Register your agency</Link>
              </>
            )}
          </nav>
          {user && (
            <div className="topbar-user">
              <span className="topbar-name">
                {user.name}
                {user.company && <small>{user.company}</small>}
              </span>
              <button type="button" className="btn btn-quiet btn-small" onClick={signOut}>Sign out</button>
            </div>
          )}
        </div>
      </header>
      <main id="main">
        <Outlet />
      </main>
      <footer className="footer">
        <span>Saffron Route DMC is a fictional company. All agents, hotels and rates here are synthetic demo data.</span>
        {!user && <Link to="/admin/login">Staff sign-in</Link>}
      </footer>
    </div>
  );
}
