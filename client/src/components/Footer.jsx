/**
 * Quiet editorial footer displaying the academic disclaimer alongside
 * low-opacity monospace API and database readiness status.
 */
import { useEffect, useState } from 'react';
import { healthApi } from '../api/endpoints.js';

export function Footer() {
  const [health, setHealth] = useState(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    healthApi
      .check()
      .then((res) => {
        if (!cancelled) setHealth(res?.data ?? res);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const apiOk = health?.status === 'ok';
  const dbStatus = health?.checks?.database?.status;
  const postgis = health?.checks?.database?.postgisVersion;
  const dotClass = failed
    ? 'footer__dot footer__dot--degraded'
    : apiOk
      ? 'footer__dot footer__dot--ok'
      : 'footer__dot';

  let statusText = 'API: Checking…';
  if (failed) {
    statusText = 'API: Unavailable';
  } else if (health) {
    const apiLabel = health.status ? String(health.status).toUpperCase() : 'OK';
    const dbLabel = dbStatus === 'ok' ? 'Connected' : dbStatus ?? 'Unknown';
    const postgisSuffix = postgis ? ` (PostGIS ${postgis})` : '';
    statusText = `API: ${apiLabel} • Database: ${dbLabel}${postgisSuffix}`;
  }

  return (
    <footer className="footer">
      <div className="footer__inner">
        <p className="footer__copy">
          Smart Lost &amp; Found — an academic DBMS project. Candidate match scores are advisory and do not prove
          ownership.
        </p>
        <div className="footer__status" aria-label="System status">
          <span className={dotClass} aria-hidden="true" />
          <span>{statusText}</span>
        </div>
      </div>
    </footer>
  );
}

export default Footer;
