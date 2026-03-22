import React, { useEffect, useRef } from 'react';

const LEVEL_CLASS = {
  info: 'log-line--info',
  success: 'log-line--success',
  warn: 'log-line--warn',
  error: 'log-line--error',
  log: 'log-line--raw',
};

export default function LogViewer({ logs = [], maxHeight = '280px', autoScroll = true }) {
  const bottomRef = useRef(null);

  useEffect(() => {
    if (autoScroll && bottomRef.current) {
      bottomRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [logs, autoScroll]);

  if (logs.length === 0) {
    return (
      <div className="log-viewer log-viewer--empty" style={{ maxHeight }}>
        <span className="log-viewer__empty-msg">Awaiting output...</span>
      </div>
    );
  }

  return (
    <div className="log-viewer" style={{ maxHeight }}>
      {logs.map((entry, i) => (
        <div key={i} className={`log-line ${LEVEL_CLASS[entry.level] || 'log-line--info'}`}>
          <span className="log-line__time">
            {new Date(entry.ts).toLocaleTimeString('en-US', { hour12: false })}
          </span>
          <span className="log-line__msg">{entry.message}</span>
        </div>
      ))}
      <div ref={bottomRef} />
    </div>
  );
}
