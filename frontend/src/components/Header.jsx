import React from 'react';

const STATE_COLOR = {
  running: 'var(--green)',
  stopped: 'var(--red)',
  exited: 'var(--red)',
  unknown: 'var(--amber)',
  unconfigured: 'var(--text-dim)',
  error: 'var(--amber)',
};

export default function Header({ statuses, statusError, onRefresh, theme, onToggleTheme }) {
  return (
    <header className="header">
      <div className="header__brand">
        <span className="header__logo">⬡</span>
        <span className="header__title">OPS DASHBOARD</span>
        <span className="header__subtitle">Data Engineering Control Plane</span>
      </div>
      <div className="header__services">
        {statusError && <span className="header__error">Status fetch failed</span>}
        {statuses.map(s => (
          <div key={s.key} className="service-pill">
            <span
              className="service-pill__dot"
              style={{ backgroundColor: STATE_COLOR[s.state] || STATE_COLOR.unknown }}
            />
            <span className="service-pill__label">{s.label}</span>
            <span className="service-pill__state">{s.state}</span>
          </div>
        ))}
        <button
          className="btn btn--ghost btn--sm"
          onClick={onRefresh}
          title="Refresh service status"
        >
          ↻
        </button>
        <button
          className="theme-toggle"
          onClick={onToggleTheme}
          title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
        >
          {theme === 'dark' ? '☀' : '☾'}
        </button>
      </div>
    </header>
  );
}
