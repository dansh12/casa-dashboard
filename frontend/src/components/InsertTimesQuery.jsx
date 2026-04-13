import React, { useState } from 'react';
import { getInsertTimes } from '../api';

function getDefaultInputValues() {
  const now = new Date();
  const base = new Date(now);
  if (now.getHours() < 12) {
    base.setDate(base.getDate() - 1);
  }
  const pad = n => String(n).padStart(2, '0');
  const dateStr = `${base.getFullYear()}-${pad(base.getMonth() + 1)}-${pad(base.getDate())}`;
  return {
    startTime: `${dateStr}T00:00`,
    endTime: `${dateStr}T12:00`,
  };
}

function toPostgresTimestamp(value) {
  return value.replace('T', ' ') + ':00';
}

function formatTimestamp(ts) {
  if (!ts) return '—';
  const d = new Date(ts);
  if (isNaN(d)) return ts;
  const pad = n => String(n).padStart(2, '0');
  return (
    `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ` +
    `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`
  );
}

const defaults = getDefaultInputValues();

export default function InsertTimesQuery() {
  const [startTime, setStartTime] = useState(defaults.startTime);
  const [endTime, setEndTime] = useState(defaults.endTime);
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);

  async function handleRun(e) {
    e.preventDefault();
    setError(null);
    setResult(null);

    const pgStart = toPostgresTimestamp(startTime);
    const pgEnd = toPostgresTimestamp(endTime);

    if (pgStart >= pgEnd) {
      setError('Start time must be before end time.');
      return;
    }

    setLoading(true);
    try {
      const data = await getInsertTimes(pgStart, pgEnd);
      setResult(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="panel">
      <div className="panel__header">
        <span className="panel__title">Fastest &amp; Slowest Insert Times</span>
      </div>
      <div className="panel__body">
        <form onSubmit={handleRun} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div className="form-grid">
            <div className="form-field">
              <label className="form-label">Start time <span className="form-required">*</span></label>
              <input
                type="datetime-local"
                className="form-input"
                value={startTime}
                onChange={e => setStartTime(e.target.value)}
                required
              />
            </div>
            <div className="form-field">
              <label className="form-label">End time <span className="form-required">*</span></label>
              <input
                type="datetime-local"
                className="form-input"
                value={endTime}
                onChange={e => setEndTime(e.target.value)}
                required
              />
            </div>
          </div>
          <div className="panel__actions">
            <button className="btn btn--primary" type="submit" disabled={loading}>
              {loading ? <><span className="btn__spinner" /> Running…</> : 'Run Query'}
            </button>
          </div>
        </form>

        {error && <div className="alert alert--error" style={{ marginTop: 8 }}>{error}</div>}

        {result && (
          <div className="insert-times-result">
            <div className="insert-times-result__row">
              <span className="insert-times-result__label">Fastest</span>
              <span className="insert-times-result__value">{formatTimestamp(result.fastest)}</span>
            </div>
            <div className="insert-times-result__row">
              <span className="insert-times-result__label">Slowest</span>
              <span className="insert-times-result__value">{formatTimestamp(result.slowest)}</span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
