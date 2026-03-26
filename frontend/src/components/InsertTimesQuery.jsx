import React, { useState } from 'react';
import { getInsertTimes } from '../api';

// Returns 'YYYY-MM-DDTHH:mm' for use with datetime-local inputs.
// Uses today's 00:00 / 12:00 if past noon, otherwise yesterday's.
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

// Convert datetime-local value ('YYYY-MM-DDTHH:mm') to postgres format ('YYYY-MM-DD HH:mm:ss')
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
        <span className="panel__title">get fastest &amp; slowest insert times</span>
      </div>
      <div className="panel__body">
        <form className="insert-times-form" onSubmit={handleRun}>
          <div className="insert-times-form__fields">
            <label className="insert-times-form__field">
              <span className="form-label">Start time</span>
              <input
                type="datetime-local"
                className="form-input"
                value={startTime}
                onChange={e => setStartTime(e.target.value)}
                required
              />
            </label>
            <label className="insert-times-form__field">
              <span className="form-label">End time</span>
              <input
                type="datetime-local"
                className="form-input"
                value={endTime}
                onChange={e => setEndTime(e.target.value)}
                required
              />
            </label>
          </div>
          <button className="btn btn--primary" type="submit" disabled={loading}>
            {loading ? <span className="btn__spinner" /> : 'Run'}
          </button>
        </form>

        {error && <div className="alert alert--error" style={{ marginTop: 16 }}>{error}</div>}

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
