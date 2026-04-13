import React, { useState, useEffect, useCallback } from 'react';
import { getDbCount } from '../api';

const POLL_INTERVAL_MS = 3 * 60 * 60 * 1000; // 3 hours

const COMPARISONS_DEF = [
  {
    key: 'events',
    label: 'Event Count',
    description: 'Total events: source DB matches sink DB',
    getValue: result => ({
      src: result?.sourceDBCount?.cEvents,
      sink: result?.sinkDBCount?.events,
    }),
  },
  {
    key: 'dist',
    label: 'Distribution (dist)',
    description: 'Event distribution value: source matches sink',
    getValue: result => ({
      src: result?.sourceDBCount?.eventsInfo?.dist,
      sink: result?.sinkDBCount?.eventInfo?.dist,
    }),
  },
  {
    key: 'blo',
    label: 'Blocks (blo)',
    description: 'Block count: source matches sink',
    getValue: result => ({
      src: result?.sourceDBCount?.eventsInfo?.blo,
      sink: result?.sinkDBCount?.eventInfo?.blo,
    }),
  },
];

function CompareItem({ label, description, ok, loading }) {
  let stateClass = 'db-compare-item--idle';
  let statusIcon = null;
  let statusText = 'Awaiting check';

  if (loading) {
    stateClass = 'db-compare-item--loading';
    statusText = 'Checking…';
  } else if (ok === true) {
    stateClass = 'db-compare-item--ok';
    statusIcon = '✓';
    statusText = 'Match';
  } else if (ok === false) {
    stateClass = 'db-compare-item--fail';
    statusIcon = '✗';
    statusText = 'Mismatch';
  }

  return (
    <div className={`db-compare-item ${stateClass}`}>
      <div className="db-compare-item__info">
        <span className="db-compare-item__label">{label}</span>
        <span className="db-compare-item__desc">{description}</span>
      </div>
      <div className="db-compare-item__status">
        {loading ? (
          <span className="spinner" style={{ width: 14, height: 14 }} />
        ) : (
          <>
            {statusIcon && (
              <span className="db-compare-item__status-icon">{statusIcon}</span>
            )}
            <span className="db-compare-item__status-text">{statusText}</span>
          </>
        )}
      </div>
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

  const comparisons = COMPARISONS_DEF.map(def => {
    if (!result) return { ...def, ok: undefined };
    const { src, sink } = def.getValue(result);
    return { ...def, ok: src === sink };
  });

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
        {error ? (
          <div className="error-details">
            <span className="error-chip">
              <span className="error-chip__dot" />
              Failed to load data
            </span>
            <div className="error-blob">{error}</div>
          </div>
        ) : (
          <div className="db-compare-list">
            {comparisons.map(c => (
              <CompareItem
                key={c.key}
                label={c.label}
                description={c.description}
                ok={c.ok}
                loading={loading && !result}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
