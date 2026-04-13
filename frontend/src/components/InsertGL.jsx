import React, { useState, useCallback } from 'react';
import LogViewer from './LogViewer';
import { runInsertGL, createJobStream } from '../api';

// datetime-local value is "YYYY-MM-DDTHH:mm:ss" → convert to "YYYY-MM-DD HH:mm:ss"
function dateLocalToFormatted(dateLocal) {
  if (!dateLocal) return null;
  return dateLocal.replace('T', ' ');
}

function DateTimePicker({ label, required, optional, value, onChange, disabled }) {
  return (
    <div className="form-field">
      <label className="form-label">
        {label}{' '}
        {required && <span className="form-required">*</span>}
        {optional && <span className="form-optional">{optional}</span>}
      </label>
      <div className="ms-picker">
        <input
          className="form-input form-input--mono ms-picker__date"
          type="datetime-local"
          step="1"
          value={value}
          onChange={e => onChange(e.target.value)}
          disabled={disabled}
        />
      </div>
    </div>
  );
}

const STATUS_LABELS = {
  pending: { text: 'Pending', cls: 'status--pending' },
  'updating-env': { text: 'Updating environment…', cls: 'status--running' },
  restarting: { text: 'Restarting service…', cls: 'status--running' },
  waiting: { text: 'Waiting for startup…', cls: 'status--running' },
  cleanup: { text: 'Cleaning up…', cls: 'status--running' },
  done: { text: 'Completed', cls: 'status--success' },
  error: { text: 'Failed', cls: 'status--error' },
};

export default function InsertGL() {
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [running, setRunning] = useState(false);
  const [jobStatus, setJobStatus] = useState(null);
  const [logs, setLogs] = useState([]);
  const [error, setError] = useState(null);
  const [closeStream, setCloseStream] = useState(null);
  const [lastRun, setLastRun] = useState(null);
  const [lastRunStatus, setLastRunStatus] = useState(null);

  const handleRun = useCallback(async () => {
    const fromFormatted = dateLocalToFormatted(from);
    if (!fromFormatted) {
      setError('"From" is required');
      return;
    }
    setError(null);
    setLogs([]);
    setJobStatus('pending');
    setRunning(true);

    try {
      const pad = n => String(n).padStart(2, '0');
      const now = new Date();
      const nowFormatted = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;
      const toFormatted = dateLocalToFormatted(to) || nowFormatted;
      const { jobId } = await runInsertGL(fromFormatted, toFormatted);
      const close = createJobStream('insert-gl', jobId, {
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
  }, [from, to]);

  const statusInfo = jobStatus ? STATUS_LABELS[jobStatus] || STATUS_LABELS.pending : null;

  return (
    <div className="panel">
      <div className="panel__header">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
          <h2 className="panel__title">Insert GL</h2>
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
          <DateTimePicker
            label="From"
            required
            value={from}
            onChange={setFrom}
            disabled={running}
          />
          <DateTimePicker
            label="To"
            optional="(defaults to now)"
            value={to}
            onChange={setTo}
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
