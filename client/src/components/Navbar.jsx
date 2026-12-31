/**
 * Application navigation.
 *
 * Single sticky row with geometric brand mark, centered utility links,
 * notification bell badge, compact user pill, and non-wrapping sign-out.
 */
import { NavLink, Link, useNavigate } from 'react-router-dom';
import { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext.jsx';
import { notificationsApi, claimsApi } from '../api/endpoints.js';

function CubeIcon() {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M12 2.5 20.5 7.25v9.5L12 21.5 3.5 16.75v-9.5L12 2.5Z" />
      <path d="M12 12 20.5 7.25" />
      <path d="M12 12v9.5" />
      <path d="M12 12 3.5 7.25" />
    </svg>
  );
}

function BellIcon() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
      <path d="M13.73 21a2 2 0 0 1-3.46 0" />
    </svg>
  );
}

function getInitials(name) {
  if (!name) return '?';
  const parts = String(name).trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 1).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function Navbar() {
  const { isAuthenticated, isAdmin, user, logout } = useAuth();
  const navigate = useNavigate();
  const [unread, setUnread] = useState(0);
  const [pendingReviews, setPendingReviews] = useState(0);
  const shortName = user?.fullName?.trim().split(/\s+/)[0] || 'Account';

  useEffect(() => {
    // Administrators do not receive workflow notifications and own no reports, so
    // polling for badges would be pointless requests.
    if (!isAuthenticated || isAdmin) {
      setUnread(0);
      setPendingReviews(0);
      return undefined;
    }
    let cancelled = false;
    const load = async () => {
      try {
        const { data } = await notificationsApi.unreadCount();
        if (!cancelled) setUnread(data.unreadCount);
      } catch {
        /* a badge failure must never break navigation */
      }
      try {
        // Claims against found reports this user owns. Surfacing the count is the
        // only reliable way to lead a finder to the decision screen.
        const received = await claimsApi.received({ status: 'pending', limit: 1 });
        if (!cancelled) setPendingReviews(received.meta?.total ?? 0);
      } catch {
        /* the endpoint may not apply to this account; ignore */
      }
    };
    load();
    const timer = setInterval(load, 60_000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [isAuthenticated, isAdmin]);

  const handleLogout = () => {
    logout();
    navigate('/login', { replace: true });
  };

  const linkClass = ({ isActive }) => (isActive ? 'nav__link nav__link--active' : 'nav__link');
  const bellClass = ({ isActive }) => (isActive ? 'nav__bell nav__bell--active' : 'nav__bell');

  return (
    <header className="nav">
      <div className="nav__inner">
        <Link to="/" className="nav__brand">
          <span className="nav__brand-icon">
            <CubeIcon />
          </span>
          <span>Smart Lost &amp; Found</span>
        </Link>

        <nav aria-label="Main navigation" className="nav__links">
          {isAdmin ? (
            // Administrators get one entry: the dashboard is the hub for claim
            // appeals, report moderation, the audit log and accounts.
            <NavLink to="/admin" className={linkClass}>
              Admin console
            </NavLink>
          ) : (
            <>
              <NavLink to="/items" className={linkClass}>
                Browse reports
              </NavLink>
              <NavLink to="/report/lost" className={linkClass}>
                <span>Report lost</span>
                <span className="nav__tag nav__tag--lost" aria-hidden="true" />
              </NavLink>
              <NavLink to="/report/found" className={linkClass}>
                <span>Report found</span>
                <span className="nav__tag nav__tag--found" aria-hidden="true" />
              </NavLink>

              {isAuthenticated ? (
                <>
                  <NavLink to="/dashboard" className={linkClass}>
                    Dashboard
                  </NavLink>
                  {pendingReviews > 0 ? (
                    <NavLink to="/claims/received" className={linkClass}>
                      <span>Reviews</span>
                      <span className="nav__badge">{pendingReviews}</span>
                    </NavLink>
                  ) : null}
                </>
              ) : null}
            </>
          )}
        </nav>

        <div className="nav__account">
          {isAuthenticated ? (
            <>
              {!isAdmin ? (
                <NavLink
                  to="/notifications"
                  className={bellClass}
                  aria-label={unread > 0 ? `Notifications (${unread} unread)` : 'Notifications'}
                  title={unread > 0 ? `${unread} unread notifications` : 'Notifications'}
                >
                  <BellIcon />
                  {unread > 0 ? <span className="nav__bell-badge">{unread}</span> : null}
                </NavLink>
              ) : null}

              <Link
                to={isAdmin ? '/admin' : '/dashboard'}
                className="nav__user-pill"
                title={user?.email}
              >
                <span className="nav__avatar" aria-hidden="true">
                  {getInitials(user?.fullName)}
                </span>
                <span className="nav__username">{shortName}</span>
                {isAdmin ? <span className="nav__role-tag">admin</span> : null}
              </Link>

              <button type="button" className="nav__signout" onClick={handleLogout}>
                Sign out
              </button>
            </>
          ) : (
            <>
              <Link className="button button--small" to="/login">
                Sign in
              </Link>
              <Link className="button button--small" to="/register">
                Register
              </Link>
            </>
          )}
        </div>
      </div>
    </header>
  );
}

export default Navbar;
