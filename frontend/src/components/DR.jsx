import React, { useState, useCallback } from 'react';
import LogViewer from './LogViewer';
import { runDR, createJobStream } from '../api';

const STATUS_LABELS = {
  pending: { text: 'Pending', cls: 'status--pending' },
  'updating-env': { text: 'Updating environment…', cls: 'status--running' },
  restarting: { text: 'Restarting service…', cls: 'status--running' },
  waiting: { text: 'Waiting for startup…', cls: 'status--running' },
  cleanup: { text: 'Cleaning up…', cls: 'status--running' },
  done: { text: 'Completed', cls: 'status--success' },
  error: { text: 'Failed', cls: 'status--error' },
};

function MsDateTimePicker({ label, required, value, onChange, disabled }) {
  const handleDateChange = e => onChange({ ...value, dateLocal: e.target.value });
  const handleMsChange = e => onChange({ ...value, ms: e.target.value });

  const toTimestamp = () => {
    if (!value.dateLocal) return null;
    const base = new Date(value.dateLocal).getTime();
    return base + parseInt(value.ms || '0', 10);
  };

  const ts = toTimestamp();

  return (
    <div className="form-field">
      <label className="form-label">
        {label} {required && <span className="form-required">*</span>}
      </label>
      <div className="ms-picker">
        <input
          className="form-input form-input--mono ms-picker__date"
          type="datetime-local"
          step="1"
          value={value.dateLocal}
          onChange={handleDateChange}
          disabled={disabled}
        />
        <div className="ms-picker__ms-row">
          <span className="ms-picker__ms-label">ms</span>
          <input
            className="form-input form-input--mono ms-picker__ms-input"
            type="number"
            min="0"
            max="999"
            placeholder="000"
            value={value.ms}
            onChange={handleMsChange}
            disabled={disabled}
          />
          {ts !== null && (
            <span className="ms-picker__ts">→ {ts}ms</span>
          )}
        </div>
      </div>
    </div>
  );
}

const EMPTY_DT = { dateLocal: '', ms: '0' };

function dtToMs({ dateLocal, ms }) {
  if (!dateLocal) return null;
  return new Date(dateLocal).getTime() + parseInt(ms || '0', 10);
}

export default function DR() {
  const [start, setStart] = useState(EMPTY_DT);
  const [end, setEnd] = useState(EMPTY_DT);
  const [running, setRunning] = useState(false);
  const [jobStatus, setJobStatus] = useState(null);
  const [logs, setLogs] = useState([]);
  const [error, setError] = useState(null);
  const [closeStream, setCloseStream] = useState(null);
  const [lastRun, setLastRun] = useState(null);
  const [lastRunStatus, setLastRunStatus] = useState(null);

  const handleRun = useCallback(async () => {
    const startMs = dtToMs(start);
    if (!startMs) {
      setError('"Start Range" is required');
      return;
    }
    const endMs = dtToMs(end) || Date.now();
    setError(null);
    setLogs([]);
    setJobStatus('pending');
    setRunning(true);
    try {
      const { jobId } = await runDR(startMs, endMs);
      const close = createJobStream('dr', jobId, {
        onLog: entry => setLogs(prev => [...prev, entry]),
        onStatus: ({ status }) => {
          setJobStatus(status);
          if (status === 'done' || status === 'error') {
            setRunning(false);
            setLastRun(new Date());
            setLastRunStatus(status);
          }
        },
        onError: () => setRunning(false),
      });
      setCloseStream(() => close);
    } catch (e) {
      setError(e.message);
      setRunning(false);
      setJobStatus(null);
    }
  }, [start, end]);

  const statusInfo = jobStatus ? STATUS_LABELS[jobStatus] || STATUS_LABELS.pending : null;

  return (
    <div className="panel">
      <div className="panel__header">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
          <h2 className="panel__title">DR</h2>
          {lastRun && (
            <span
              className={`panel__meta-item${lastRunStatus === 'done' ? ' panel__meta-item--success' : lastRunStatus === 'error' ? ' panel__meta-item--error' : ''}`}
            >
              Last run: {lastRun.toLocaleTimeString()} —{' '}
              {lastRunStatus === 'done' ? 'completed' : 'failed'}
            </span>
          )}
        </div>
        <span className="panel__tag">INITIAL_INSERT</span>
      </div>
      <div className="panel__body">
        <div className="form-grid">
          <MsDateTimePicker
            label="Start Range"
            required
            value={start}
            onChange={setStart}
            disabled={running}
          />
          <MsDateTimePicker
            label="End Range"
            value={end}
            onChange={setEnd}
            disabled={running}
          />
        </div>
        {error && <div className="alert alert--error">{error}</div>}
        {statusInfo && (
          <div className={`status-banner ${statusInfo.cls}`}>{statusInfo.text}</div>
        )}
        <div className="panel__actions">
          <button className="btn btn--primary" onClick={handleRun} disabled={running}>
            {running ? (
              <>
                <span className="btn__spinner" /> Running…
              </>
            ) : (
              'Run'
            )}
          </button>
          {running && (
            <button
              className="btn btn--ghost"
              onClick={() => {
                closeStream?.();
                setRunning(false);
              }}
            >
              Cancel
            </button>
          )}
        </div>
        {logs.length > 0 && (
          <div className="panel__logs">
            <div className="logs-label">Output</div>
            <LogViewer logs={logs} />
          </div>
        )}
      </div>
    </div>
  );
}
