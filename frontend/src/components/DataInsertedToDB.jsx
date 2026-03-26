import React, { useState, useEffect, useCallback } from 'react';
import { getDbCount } from '../api';

const POLL_INTERVAL_MS = 3 * 60 * 60 * 1000; // 3 hours

function CompareItem({ label, ok, loading }) {
  let stateClass = 'db-compare-item--idle';
  let indicator = '—';
  if (loading) {
    stateClass = 'db-compare-item--loading';
    indicator = null;
  } else if (ok === true) {
    stateClass = 'db-compare-item--ok';
    indicator = '✓';
  } else if (ok === false) {
    stateClass = 'db-compare-item--fail';
    indicator = '✗';
  }

  return (
    <div className={`db-compare-item ${stateClass}`}>
      <span className="db-compare-item__label">{label}</span>
      <span className="db-compare-item__indicator">
        {loading ? <span className="spinner" /> : indicator}
      </span>
    </div>
  );
}

export default function DataInsertedToDB() {
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);
  const [lastChecked, setLastChecked] = useState(null);

  const fetch = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await getDbCount();
      setResult(data);
      setLastChecked(new Date());
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetch();
    const interval = setInterval(fetch, POLL_INTERVAL_MS);
    return () => clearInterval(interval);
  }, [fetch]);

  const src = result?.sourceDBCount;
  const sink = result?.sinkDBCount;

  const comparisons = [
    {
      label: 'Same Events',
      ok: result ? src?.cEvents === sink?.events : undefined,
    },
    {
      label: 'Same dist',
      ok: result ? src?.eventsInfo?.dist === sink?.eventInfo?.dist : undefined,
    },
    {
      label: 'Same blo',
      ok: result ? src?.eventsInfo?.blo === sink?.eventInfo?.blo : undefined,
    },
  ];

  return (
    <div className="panel">
      <div className="panel__header">
        <span className="panel__title">Data Inserted to DB</span>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          {lastChecked && (
            <span className="db-last-checked">
              checked {lastChecked.toLocaleTimeString()}
            </span>
          )}
          <button className="btn btn--ghost btn--sm" onClick={fetch} disabled={loading}>
            {loading ? <span className="btn__spinner" /> : 'Refresh'}
          </button>
        </div>
      </div>
      <div className="panel__body">
        {error && (
          <div className="alert alert--error">{error}</div>
        )}
        <div className="db-compare-list">
          {comparisons.map(c => (
            <CompareItem key={c.label} label={c.label} ok={c.ok} loading={loading && !result} />
          ))}
        </div>
      </div>
    </div>
  );
}
