/**
 * User dashboard: my reports, my claims, unread notifications and the best
 * candidate matches, all from real API responses.
 */
import { Link } from 'react-router-dom';
import { useEffect } from 'react';
import { useAuth } from '../context/AuthContext.jsx';
import { useAsyncData } from '../hooks/useAsyncData.js';
import { itemsApi, claimsApi, matchesApi, notificationsApi } from '../api/endpoints.js';
import { Loading, ErrorMessage, EmptyState } from '../components/Feedback.jsx';
import {
  ItemStatusBadge,
  ReportTypeBadge,
  ClaimStatusBadge,
  formatShortDate,
  formatDistance,
} from '../components/Badges.jsx';

export function DashboardPage() {
  const { user, isAdmin, refresh } = useAuth();

  // The profile (and therefore the counter cards) was fetched once at sign-in.
  // Refresh it on every visit so creating a report or claim is reflected here
  // instead of showing a stale count until the next full page reload.
  useEffect(() => {
    refresh();
  }, [refresh]);

  const itemsQuery = useAsyncData(() => itemsApi.listMine({ limit: 5 }), []);
  const claimsQuery = useAsyncData(() => claimsApi.mine({ limit: 5 }), []);
  const activeClaimsQuery = useAsyncData(() => claimsApi.mine({ status: 'pending', limit: 1 }), []);
  const matchesQuery = useAsyncData(() => matchesApi.list({ status: 'suggested', limit: 5 }), []);
  const notificationsQuery = useAsyncData(() => notificationsApi.list({ limit: 5 }), []);

  const myItems = itemsQuery.data ?? [];
  const myClaims = claimsQuery.data ?? [];
  const myMatches = matchesQuery.data ?? [];
  const myNotifications = notificationsQuery.data ?? [];
  const latestItemTitle = myItems[0]?.title;
  const activeClaimCount = activeClaimsQuery.error
    ? (user?.stats?.claimCount ?? 0)
    : (activeClaimsQuery.meta?.total ?? user?.stats?.claimCount ?? 0);

  return (
    <div className="page">
      <header className="dashboard-header">
        <div className="dashboard-header__copy">
          <h1>Welcome, {user?.fullName}</h1>
          <p>Your reports, claims, and candidate matches in one place.</p>
        </div>

        <div className="dashboard-header__actions">
          <Link className="button button--lost-outline" to="/report/lost">
            + Report lost
          </Link>
          <Link className="button button--found-priority" to="/report/found">
            + Report found
          </Link>
          {isAdmin ? (
            <Link className="button button--secondary" to="/admin">
              Admin console
            </Link>
          ) : null}
        </div>
      </header>

      <section className="kpi-strip" aria-label="Account summary metrics">
        <div className="kpi-cell">
          <span className="kpi-cell__label">My reports:</span>
          <div className="kpi-cell__value-row">
            <span className="kpi-cell__value">{user?.stats?.itemCount ?? 0}</span>
            {latestItemTitle ? (
              <span className="kpi-cell__tag" title={latestItemTitle}>
                {latestItemTitle}
              </span>
            ) : null}
          </div>
        </div>

        <div className="kpi-cell">
          <span className="kpi-cell__label">Active claims:</span>
          <div className="kpi-cell__value-row">
            <span className="kpi-cell__value">{activeClaimCount}</span>
          </div>
        </div>

        <div className="kpi-cell">
          <span className="kpi-cell__label">Unread notifications:</span>
          <div className="kpi-cell__value-row">
            <span className="kpi-cell__value">{user?.stats?.unreadNotificationCount ?? 0}</span>
          </div>
        </div>

        <div className="kpi-cell">
          <span className="kpi-cell__label">Suggested matches:</span>
          <div className="kpi-cell__value-row">
            <span className="kpi-cell__value">{matchesQuery.meta?.total ?? myMatches.length}</span>
          </div>
        </div>
      </section>

      <div className="dashboard-cards-3">
        <section className="card dashboard-card">
          <header className="card__header">
            <h2>My reports</h2>
            <Link className="button button--secondary button--small" to="/my-items">
              View all
            </Link>
          </header>
          {itemsQuery.loading ? <Loading /> : null}
          <ErrorMessage error={itemsQuery.error} onRetry={itemsQuery.reload} />
          {!itemsQuery.loading && myItems.length === 0 ? (
            <EmptyState
              title="No reports yet"
              description="Report a lost item or one you found to start matching."
              action={
                <div className="button-row button-row--tight">
                  <Link className="button button--secondary button--small" to="/report/lost">
                    Report lost
                  </Link>
                  <Link className="button button--small" to="/report/found">
                    Report found
                  </Link>
                </div>
              }
            />
          ) : null}
          {myItems.length > 0 ? (
            <ul className="mini-list">
              {myItems.map((item) => (
                <li key={item.itemId} className="report-row">
                  <Link className="report-row__title" to={`/items/${item.itemId}`}>
                    {item.title}
                  </Link>
                  <div className="report-row__bottom">
                    <span className="report-row__badges">
                      <ReportTypeBadge reportType={item.reportType} />
                      <ItemStatusBadge status={item.status} />
                    </span>
                    <span className="report-row__date">{formatShortDate(item.eventTime)}</span>
                  </div>
                </li>
              ))}
            </ul>
          ) : null}
        </section>

        <section className="card dashboard-card">
          <header className="card__header">
            <h2>Best candidate matches</h2>
            <Link className="button button--secondary button--small" to="/matches">
              View all
            </Link>
          </header>
          {matchesQuery.loading ? <Loading /> : null}
          <ErrorMessage error={matchesQuery.error} onRetry={matchesQuery.reload} />
          {!matchesQuery.loading && myMatches.length === 0 ? (
            <EmptyState
              title="No candidate matches yet"
              description="Matches appear when a report of the opposite type fits in category, wording, time, and place."
              action={
                <Link className="button button--secondary button--small" to="/matches">
                  View all
                </Link>
              }
            />
          ) : null}
          {myMatches.length > 0 ? (
            <ul className="mini-list">
              {myMatches.map((match) => (
                <li key={match.matchId}>
                  <Link to={`/items/${match.foundItem.isMine ? match.lostItem.itemId : match.foundItem.itemId}`}>
                    {match.foundItem.isMine ? match.lostItem.title : match.foundItem.title}
                  </Link>
                  <span className="mini-list__meta">
                    <strong>{match.overallScore}%</strong>
                    {formatDistance(match.distanceMeters) ? <span>{formatDistance(match.distanceMeters)}</span> : null}
                  </span>
                </li>
              ))}
            </ul>
          ) : null}
        </section>

        <section className="card dashboard-card">
          <header className="card__header">
            <h2>My claims</h2>
            <Link className="button button--secondary button--small" to="/claims">
              View all
            </Link>
          </header>
          {claimsQuery.loading ? <Loading /> : null}
          <ErrorMessage error={claimsQuery.error} onRetry={claimsQuery.reload} />
          {!claimsQuery.loading && myClaims.length === 0 ? (
            <EmptyState
              title="No claims yet"
              description="When you claim a found item, its verification status appears here."
              action={
                <Link className="button button--secondary button--small" to="/items">
                  Browse reports
                </Link>
              }
            />
          ) : null}
          {myClaims.length > 0 ? (
            <ul className="mini-list">
              {myClaims.map((claim) => (
                <li key={claim.claimId}>
                  <Link to={`/items/${claim.item.itemId}`}>{claim.item.title}</Link>
                  <span className="mini-list__meta">
                    <ClaimStatusBadge status={claim.status} />
                    <span>{formatShortDate(claim.createdAt)}</span>
                  </span>
                </li>
              ))}
            </ul>
          ) : null}
        </section>
      </div>

      <section className="notif-section">
        <header className="card__header">
          <h2>Notifications</h2>
          <Link className="button button--secondary button--small" to="/notifications">
            View all
          </Link>
        </header>
        {notificationsQuery.loading ? <Loading /> : null}
        <ErrorMessage error={notificationsQuery.error} onRetry={notificationsQuery.reload} />
        {!notificationsQuery.loading && myNotifications.length === 0 ? (
          <EmptyState title="Nothing new" description="Updates about your reports and claims will appear here." />
        ) : null}
        {myNotifications.length > 0 ? (
          <ul className="notif-timeline">
            {myNotifications.map((notification) => {
              const dateLabel = formatShortDate(notification.createdAt);
              const readLabel = notification.isRead ? 'Read' : 'Unread';
              return (
                <li key={notification.notificationId} className="notif-timeline__item">
                  <span
                    className={
                      notification.isRead
                        ? 'notif-timeline__dot'
                        : 'notif-timeline__dot notif-timeline__dot--unread'
                    }
                    aria-hidden="true"
                  />
                  <div className="notif-timeline__body">
                    <span className="notif-timeline__title">{notification.title}</span>
                    <span className="notif-timeline__sub">
                      {dateLabel} · {readLabel}
                    </span>
                  </div>
                  <div className="notif-timeline__right">
                    <span className="notif-timeline__date">{dateLabel}</span>
                    {notification.isRead ? (
                      <span className="badge badge--closed">Read</span>
                    ) : (
                      <span className="badge badge--matched">Unread</span>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        ) : null}
      </section>
    </div>
  );
}

export default DashboardPage;
