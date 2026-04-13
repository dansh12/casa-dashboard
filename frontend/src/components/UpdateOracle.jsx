import React, { useState } from 'react';
import { updateOracle } from '../api';

export default function UpdateOracle() {
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState(null);

  async function handleRun() {
    setError(null);
    setDone(false);
    setLoading(true);
    try {
      await updateOracle();
      setDone(true);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="panel">
      <div className="panel__header">
        <span className="panel__title">Update Oracle</span>
      </div>
      <div className="panel__body">
        <p style={{ marginBottom: 16, color: 'var(--text-secondary)', fontSize: 13 }}>
          Sends an update request to the initial-insert service.
        </p>
        <div className="panel__actions">
          <button
            className="btn btn--primary"
            onClick={handleRun}
            disabled={loading}
          >
            {loading ? (
              <><span className="btn__spinner" /> Running…</>
            ) : done ? (
              <>&#10003; Done</>
            ) : (
              'Run'
            )}
          </button>
        </div>
        {error && (
          <div className="alert alert--error" style={{ marginTop: 12 }}>{error}</div>
        )}
      </div>
    </div>
  );
}
