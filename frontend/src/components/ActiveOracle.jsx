import React from 'react';

export default function ActiveOracle({ data, loading, error, lastChecked, onRefresh }) {
  return (
    <div className="panel">
      <div className="panel__header">
        <span className="panel__title">Active Oracle</span>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          {lastChecked && (
            <span className="db-last-checked">
              checked {lastChecked.toLocaleTimeString()}
            </span>
          )}
          <button className="btn btn--ghost btn--sm" onClick={onRefresh} disabled={loading}>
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
          <div className="redis-site-values">
            <div className="redis-site-item">
              <span className="redis-site-item__key">ID</span>
              <span className="redis-site-item__value">
                {loading && data === null ? (
                  <span className="spinner" style={{ width: 14, height: 14 }} />
                ) : (
                  data?.id ?? '—'
                )}
              </span>
            </div>
            <div className="redis-site-item">
              <span className="redis-site-item__key">Name</span>
              <span className="redis-site-item__value">
                {loading && data === null ? (
                  <span className="spinner" style={{ width: 14, height: 14 }} />
                ) : (
                  data?.name ?? '—'
                )}
              </span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
