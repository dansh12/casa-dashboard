import React from 'react';

export default function OracleRedisCompare({ redisData, oracleData, loading }) {
  const ready = !loading && redisData !== null && oracleData !== null;
  const askMatch = ready && String(redisData.ask) === String(oracleData.name);
  const asnkMatch = ready && String(redisData.asnk) === String(oracleData.name);
  const isMatch = askMatch && asnkMatch;

  const cardStyle = {
    border: ready ? `1px solid ${isMatch ? 'var(--green)' : 'var(--red)'}` : '1px solid var(--border)',
    background: ready
      ? isMatch
        ? 'var(--green-dim)'
        : 'var(--red-dim)'
      : 'var(--bg-panel)',
  };

  return (
    <div className="panel" style={cardStyle}>
      <div className="panel__header">
        <span className="panel__title">Oracle / Redis Sync</span>
      </div>
      <div className="panel__body">
        {!ready ? (
          <span className="redis-site-item__key" style={{ fontSize: 13 }}>
            {loading ? 'Loading…' : 'Waiting for data…'}
          </span>
        ) : isMatch ? (
          <div className="redis-site-values">
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}>
              <span style={{ color: 'var(--green)', fontWeight: 700, fontSize: 13 }}>✓ Values match</span>
            </div>
            <div className="redis-site-item">
              <span className="redis-site-item__key">Oracle Name</span>
              <span className="redis-site-item__value">{oracleData.name}</span>
            </div>
            <div className="redis-site-item">
              <span className="redis-site-item__key">Redis A S K</span>
              <span className="redis-site-item__value">{redisData.ask}</span>
            </div>
            <div className="redis-site-item">
              <span className="redis-site-item__key">Redis A S N K</span>
              <span className="redis-site-item__value">{redisData.asnk}</span>
            </div>
          </div>
        ) : (
          <div className="redis-site-values">
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}>
              <span style={{ color: 'var(--red)', fontWeight: 700, fontSize: 13 }}>✗ Values mismatch</span>
            </div>
            <div className="redis-site-item">
              <span className="redis-site-item__key">Oracle Name</span>
              <span className="redis-site-item__value" style={{ color: 'var(--red)' }}>{oracleData.name}</span>
            </div>
            <div className="redis-site-item">
              <span className="redis-site-item__key">Redis A S K</span>
              <span className="redis-site-item__value" style={{ color: askMatch ? 'inherit' : 'var(--red)' }}>
                {redisData.ask}
              </span>
            </div>
            <div className="redis-site-item">
              <span className="redis-site-item__key">Redis A S N K</span>
              <span className="redis-site-item__value" style={{ color: asnkMatch ? 'inherit' : 'var(--red)' }}>
                {redisData.asnk}
              </span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
