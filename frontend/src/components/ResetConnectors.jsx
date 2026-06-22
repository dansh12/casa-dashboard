import React, { useState, useCallback } from 'react';
import StepProgress from './StepProgress';
import LogViewer from './LogViewer';
import { runResetConnectors, createJobStream } from '../api';

const STEP_DEFS = [
  { label: 'Stop kafka-connect service (scale to 0)' },
  { label: 'Delete docker-connect Kafka topics' },
  { label: 'Start kafka-connect service (scale to 1)' },
  { label: 'Wait for Kafka Connect to be ready' },
  { label: 'Restart DBZ service' },
  { label: 'Check connector status' },
];

const INITIAL_STEPS = STEP_DEFS.map(d => ({ ...d, status: 'pending', message: '' }));

export default function ResetConnectors() {
  const [running, setRunning] = useState(false);
  const [steps, setSteps] = useState(INITIAL_STEPS);
  const [logs, setLogs] = useState([]);
  const [jobStatus, setJobStatus] = useState(null);
  const [connectors, setConnectors] = useState(null);
  const [error, setError] = useState(null);
  const [confirmed, setConfirmed] = useState(false);
  const [closeStream, setCloseStream] = useState(null);
  const [maxRetries, setMaxRetries] = useState(0);

  const reset = () => {
    setSteps(STEP_DEFS.map(d => ({ ...d, status: 'pending', message: '' })));
    setLogs([]);
    setJobStatus(null);
    setConnectors(null);
    setError(null);
    setConfirmed(false);
  };

  const handleExec = useCallback(async () => {
    reset();
    setRunning(true);
    try {
      const { jobId } = await runResetConnectors(maxRetries);
      const close = createJobStream('reset-connectors', jobId, {
        onInit: data => {
          if (data.steps) {
            setSteps(prev =>
              prev.map((s, i) => (data.steps[i] ? { ...s, ...data.steps[i] } : s))
            );
          }
          if (data.logs) {
            setLogs(data.logs);
          }
        },
        onLog: entry => setLogs(prev => [...prev, entry]),
        onStep: ({ index, status, message }) => {
          setSteps(prev =>
            prev.map((s, i) =>
              i === index ? { ...s, status, message } : s
            )
          );
        },
        onStatus: ({ status }) => {
          setJobStatus(status);
          if (status === 'done' || status === 'error') setRunning(false);
        },
        onConnectors: data => setConnectors(data),
        onError: () => setRunning(false),
      });
      setCloseStream(() => close);
    } catch (e) {
      setError(e.message);
      setRunning(false);
    }
  }, [maxRetries]);

  const isDone = jobStatus === 'done' || jobStatus === 'error';

  return (
    <div className="panel panel--wide">
      <div className="panel__header">
        <h2 className="panel__title">Reset Site Connectors</h2>
        <span className="panel__tag panel__tag--danger">DESTRUCTIVE</span>
      </div>
      <div className="panel__body panel__body--wide">
        <div className="reset-layout">
          <div className="reset-control">
            <div className="reset-warning">
              <span className="reset-warning__icon">&#9888;</span>
              <div className="reset-warning__text">
                <strong>Destructive operation.</strong> This will stop kafka-connect, delete all
                docker-connect Kafka topics, redeploy the service, restart DBZ, and verify connector
                status. Confirm before executing.
              </div>
            </div>

            <div className="reset-retries">
              <label className="reset-retries__label" htmlFor="maxRetries">
                Retries on error
              </label>
              <input
                id="maxRetries"
                type="number"
                className="reset-retries__input"
                min={0}
                max={10}
                value={maxRetries}
                onChange={e => setMaxRetries(Math.max(0, Math.min(10, parseInt(e.target.value, 10) || 0)))}
                disabled={running}
              />
            </div>

            {!running && !confirmed && !isDone && (
              <button
                className="btn btn--danger btn--lg"
                onClick={() => setConfirmed(true)}
              >
                Exec
              </button>
            )}

            {confirmed && !running && !isDone && (
              <div className="confirm-row">
                <span className="confirm-label">Are you sure?</span>
                <button className="btn btn--danger" onClick={handleExec}>
                  Yes, proceed
                </button>
                <button
                  className="btn btn--ghost"
                  onClick={() => setConfirmed(false)}
                >
                  Cancel
                </button>
              </div>
            )}

            {running && (
              <button className="btn btn--ghost" disabled>
                <span className="btn__spinner" /> Running...
              </button>
            )}

            {isDone && !running && (
              <button className="btn btn--ghost" onClick={reset}>
                Run Again
              </button>
            )}

            {error && <div className="alert alert--error">{error}</div>}
          </div>

          <div className="reset-steps">
            <StepProgress steps={steps} />
          </div>
        </div>

        {connectors && (
          <div className="connector-results">
            <div className="connector-results__title">Connector Status</div>
            <div className="connector-results__cards">
              {connectors.map(c => (
                <div
                  key={c.label}
                  className={`connector-card ${c.state === 'RUNNING' ? 'connector-card--ok' : 'connector-card--error'}`}
                >
                  <span className="connector-card__label">{c.label}</span>
                  <span className="connector-card__name">{c.name || 'not found'}</span>
                  <span className="connector-card__state">{c.state}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {logs.length > 0 && (
          <div className="panel__logs">
            <div className="logs-label">Execution Log</div>
            <LogViewer logs={logs} maxHeight="320px" />
          </div>
        )}
      </div>
    </div>
  );
}
