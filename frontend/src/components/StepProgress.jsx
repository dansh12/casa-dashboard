import React from 'react';

const STATUS_ICON = {
  pending: '○',
  running: '◌',
  success: '●',
  warn: '◉',
  error: '✕',
};

const STATUS_CLASS = {
  pending: 'step--pending',
  running: 'step--running',
  success: 'step--success',
  warn: 'step--warn',
  error: 'step--error',
};

export default function StepProgress({ steps }) {
  return (
    <div className="step-progress">
      {steps.map((step, i) => (
        <div key={i} className={`step ${STATUS_CLASS[step.status] || 'step--pending'}`}>
          <span className="step__icon">{STATUS_ICON[step.status] || '○'}</span>
          <div className="step__body">
            <span className="step__label">{step.label}</span>
            {step.message && <span className="step__msg">{step.message}</span>}
          </div>
          {step.status === 'running' && <span className="step__spinner" />}
        </div>
      ))}
    </div>
  );
}
