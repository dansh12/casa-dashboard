import React, { useState, useEffect, useCallback, useRef } from 'react';
import { createPortal } from 'react-dom';
import { getStreamConfig, updateStreamConfig, deleteStreamConfig } from '../api';

const STREAM_CONFIG_DEFS = [
  {
    key: 'STREAM_CONFIG_NUM_STREAM_THREADS',
    label: 'num.stream.threads',
    desc: 'Number of threads to execute stream processing. Higher values increase throughput but consume more CPU.',
    hint: 'Integer >= 1 (e.g., 4)',
  },
  {
    key: 'STREAM_CONFIG_COMMIT_INTERVAL_MS',
    label: 'commit.interval.ms',
    desc: 'Frequency (ms) at which Kafka Streams commits the position of the processor. Lower = more frequent commits = less reprocessing on failure.',
    hint: 'Integer ms (e.g., 5000)',
  },
  {
    key: 'STREAM_CONFIG_CACHE_MAX_BYTES_BUFFERING',
    label: 'cache.max.bytes.buffering',
    desc: 'Maximum number of memory bytes to be used for buffering across all threads. 0 disables caching.',
    hint: 'Bytes integer (e.g., 10485760 = 10MB)',
  },
  {
    key: 'STREAM_CONFIG_BUFFERED_RECORDS_PER_PARTITION',
    label: 'buffered.records.per.partition',
    desc: 'Maximum number of records to buffer per partition on the consumer. Controls backpressure.',
    hint: 'Integer (e.g., 1000)',
  },
  {
    key: 'STREAM_CONFIG_POLL_MS',
    label: 'poll.ms',
    desc: 'Amount of time (ms) to block waiting for input in each poll call.',
    hint: 'Integer ms (e.g., 100)',
  },
  {
    key: 'STREAM_CONFIG_MAX_TASK_IDLE_MS',
    label: 'max.task.idle.ms',
    desc: 'Maximum time (ms) a stream task will stay idle when not all partitions have buffered data.',
    hint: 'Integer ms (e.g., 0 = disabled)',
  },
  {
    key: 'STREAM_CONFIG_ROCKSDB_BLOCK_CACHE_SIZE',
    label: 'rocksdb.block.cache.size',
    desc: 'RocksDB block cache size in bytes per state store. Larger values improve read performance for stateful operations.',
    hint: 'Bytes integer (e.g., 67108864 = 64MB)',
  },
  {
    key: 'STREAM_CONFIG_PROCESSING_GUARANTEE',
    label: 'processing.guarantee',
    desc: 'Processing guarantee mode: "at_least_once" or "exactly_once_v2". exactly_once_v2 has higher overhead.',
    hint: '"at_least_once" or "exactly_once_v2"',
  },
  {
    key: 'STREAM_CONFIG_REPLICATION_FACTOR',
    label: 'replication.factor',
    desc: 'Replication factor for changelog topics and repartition topics created by Kafka Streams.',
    hint: 'Integer (e.g., 2 or 3)',
  },
  {
    key: 'STREAM_CONFIG_NUM_STANDBY_REPLICAS',
    label: 'num.standby.replicas',
    desc: 'Number of standby replicas for each task. Higher values increase fault tolerance but use more resources.',
    hint: 'Integer >= 0 (e.g., 1)',
  },
  {
    key: 'STREAM_CONFIG_ACCEPTABLE_RECOVERY_LAG',
    label: 'acceptable.recovery.lag',
    desc: 'Maximum lag in records a standby task can have to be considered caught up and eligible for promotion.',
    hint: 'Integer (e.g., 10000)',
  },
  {
    key: 'STREAM_CONFIG_MAX_WARMUP_REPLICAS',
    label: 'max.warmup.replicas',
    desc: 'Maximum number of warmup replicas allowed at any given time during rebalancing.',
    hint: 'Integer >= 1 (e.g., 2)',
  },
  {
    key: 'STREAM_CONFIG_METRICS_RECORDING_LEVEL',
    label: 'metrics.recording.level',
    desc: 'Granularity of metrics collection. "INFO" is standard; "DEBUG" adds more detail at performance cost.',
    hint: '"INFO" or "DEBUG"',
  },
];

function Tooltip({ def }) {
  const [visible, setVisible] = useState(false);

  return (
    <span className="tooltip-wrap">
      <span
        className="tooltip-icon"
        onMouseEnter={() => setVisible(true)}
        onMouseLeave={() => setVisible(false)}
      >
        i
      </span>
      {visible && (
        <span className="tooltip-popup">
          <strong>{def.label}</strong>
          {def.desc}
          <span className="tooltip-hint">{def.hint}</span>
        </span>
      )}
    </span>
  );
}

/* === Toast system === */
const TOAST_ICONS = { success: '✓', error: '✗', warn: '⚠' };

function ToastPortal({ toasts }) {
  return createPortal(
    <div className="toast-container">
      {toasts.map(t => (
        <div key={t.id} className={`toast toast--${t.type}`}>
          <span className="toast__icon">{TOAST_ICONS[t.type] ?? '●'}</span>
          <span className="toast__message">{t.message}</span>
        </div>
      ))}
    </div>,
    document.body
  );
}

export default function StreamConfig({ service, label }) {
  const [vars, setVars] = useState([]);
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState(null);

  const [editState, setEditState] = useState({});
  const [deleteConfirm, setDeleteConfirm] = useState({});

  const [addKey, setAddKey] = useState('');
  const [addValue, setAddValue] = useState('');
  const [adding, setAdding] = useState(false);

  const [toasts, setToasts] = useState([]);
  const toastCounter = useRef(0);

  const showToast = useCallback((message, type = 'success') => {
    const id = ++toastCounter.current;
    setToasts(prev => [...prev, { id, message, type }]);
    setTimeout(() => setToasts(prev => prev.filter(t => t.id !== id)), 3000);
  }, []);

  const loadVars = useCallback(async () => {
    setLoading(true);
    setFetchError(null);
    try {
      const data = await getStreamConfig(service);
      setVars(data);
    } catch (e) {
      setFetchError(e.message);
    } finally {
      setLoading(false);
    }
  }, [service]);

  useEffect(() => {
    loadVars();
  }, [loadVars]);

  const startEdit = (name, currentValue) => {
    setEditState(prev => ({ ...prev, [name]: { value: currentValue, saving: false } }));
    setDeleteConfirm(prev => { const n = { ...prev }; delete n[name]; return n; });
  };

  const cancelEdit = name => {
    setEditState(prev => { const n = { ...prev }; delete n[name]; return n; });
  };

  const saveEdit = async name => {
    const editEntry = editState[name];
    if (!editEntry) return;
    setEditState(prev => ({ ...prev, [name]: { ...prev[name], saving: true } }));
    try {
      await updateStreamConfig(service, name, editEntry.value);
      setVars(prev => prev.map(v => v.name === name ? { ...v, value: editEntry.value } : v));
      setEditState(prev => { const n = { ...prev }; delete n[name]; return n; });
      showToast('Variable saved successfully', 'success');
    } catch (e) {
      setEditState(prev => ({ ...prev, [name]: { ...prev[name], saving: false } }));
      showToast(e.message, 'error');
    }
  };

  const askDelete = name => {
    setDeleteConfirm(prev => ({ ...prev, [name]: true }));
    setEditState(prev => { const n = { ...prev }; delete n[name]; return n; });
  };

  const cancelDelete = name => {
    setDeleteConfirm(prev => { const n = { ...prev }; delete n[name]; return n; });
  };

  const confirmDelete = async name => {
    try {
      await deleteStreamConfig(service, name);
      setVars(prev => prev.filter(v => v.name !== name));
      setDeleteConfirm(prev => { const n = { ...prev }; delete n[name]; return n; });
      showToast('Variable deleted', 'warn');
    } catch (e) {
      showToast(e.message, 'error');
    }
  };

  const handleAdd = async () => {
    if (!addKey) return;
    setAdding(true);
    try {
      await updateStreamConfig(service, addKey, addValue);
      setVars(prev => {
        const exists = prev.find(v => v.name === addKey);
        if (exists) return prev.map(v => v.name === addKey ? { ...v, value: addValue } : v);
        return [...prev, { name: addKey, value: addValue }];
      });
      setAddKey('');
      setAddValue('');
      showToast('Variable added', 'success');
    } catch (e) {
      showToast(e.message, 'error');
    } finally {
      setAdding(false);
    }
  };

  const usedKeys = new Set(vars.map(v => v.name));
  const availableKeys = STREAM_CONFIG_DEFS.filter(d => !usedKeys.has(d.key));

  return (
    <>
      <ToastPortal toasts={toasts} />
      <div className="panel">
        <div className="panel__header">
          <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
            <h2 className="panel__title">{label}</h2>
            {!loading && !fetchError && (
              <span style={{ fontSize: 11, color: 'var(--text-dim)', fontFamily: 'var(--font-mono)' }}>
                {vars.length} variable{vars.length !== 1 ? 's' : ''} configured
              </span>
            )}
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span className="panel__tag">STREAM_CONFIG</span>
            <button
              className="btn btn--ghost btn--sm btn--icon"
              onClick={loadVars}
              disabled={loading}
              title="Refresh"
              style={{ marginLeft: 4 }}
            >
              {loading ? <span className="btn__spinner" style={{ width: 10, height: 10, borderWidth: 1.5 }} /> : '↻'}
            </button>
          </div>
        </div>

        <div className="panel__body">
          <div className="context-banner">
            <span className="context-banner__icon">ℹ</span>
            <div className="context-banner__text">
              <strong>Portainer-synced variables</strong>
              Changes are applied to the container environment on next restart. Use the variable selector below to add new config keys.
            </div>
          </div>

          {fetchError && (
            <div className="alert alert--error">
              {fetchError}
              <button
                className="btn btn--ghost btn--sm"
                onClick={loadVars}
                style={{ marginLeft: 10 }}
              >
                Retry
              </button>
            </div>
          )}

          {!loading && !fetchError && (
            <>
              {vars.length === 0 ? (
                <div style={{ color: 'var(--text-dim)', fontSize: 12, fontFamily: 'var(--font-mono)', padding: '8px 0' }}>
                  No STREAM_CONFIG_* variables configured.
                </div>
              ) : (
                <table className="stream-config-table">
                  <thead>
                    <tr>
                      <th>Variable</th>
                      <th>Value</th>
                      <th style={{ textAlign: 'right' }}>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {vars.map(v => {
                      const isEditing = !!editState[v.name];
                      const isDeleting = !!deleteConfirm[v.name];
                      const defEntry = STREAM_CONFIG_DEFS.find(d => d.key === v.name);

                      return (
                        <tr key={v.name}>
                          <td className="td-key">
                            <span className="tooltip-wrap">
                              {v.name}
                              {defEntry && <Tooltip def={defEntry} />}
                            </span>
                          </td>
                          <td className="td-value">
                            {isEditing ? (
                              <input
                                className="form-input form-input--mono"
                                style={{ padding: '4px 8px', fontSize: 11 }}
                                value={editState[v.name].value}
                                onChange={e =>
                                  setEditState(prev => ({
                                    ...prev,
                                    [v.name]: { ...prev[v.name], value: e.target.value },
                                  }))
                                }
                                disabled={editState[v.name].saving}
                                autoFocus
                                onKeyDown={e => {
                                  if (e.key === 'Enter') saveEdit(v.name);
                                  if (e.key === 'Escape') cancelEdit(v.name);
                                }}
                              />
                            ) : (
                              v.value
                            )}
                          </td>
                          <td>
                            <div className="td-actions">
                              {isDeleting ? (
                                <>
                                  <span style={{ fontSize: 11, color: 'var(--amber)', fontFamily: 'var(--font-mono)' }}>
                                    Delete?
                                  </span>
                                  <button
                                    className="btn btn--danger btn--sm"
                                    onClick={() => confirmDelete(v.name)}
                                  >
                                    Yes
                                  </button>
                                  <button
                                    className="btn btn--ghost btn--sm"
                                    onClick={() => cancelDelete(v.name)}
                                  >
                                    No
                                  </button>
                                </>
                              ) : isEditing ? (
                                <>
                                  <button
                                    className="btn btn--primary btn--sm"
                                    onClick={() => saveEdit(v.name)}
                                    disabled={editState[v.name].saving}
                                  >
                                    {editState[v.name].saving ? (
                                      <><span className="btn__spinner" /> Saving…</>
                                    ) : 'Save'}
                                  </button>
                                  <button
                                    className="btn btn--ghost btn--sm"
                                    onClick={() => cancelEdit(v.name)}
                                    disabled={editState[v.name].saving}
                                  >
                                    Cancel
                                  </button>
                                </>
                              ) : (
                                <>
                                  <button
                                    className="btn btn--ghost btn--sm"
                                    onClick={() => startEdit(v.name, v.value)}
                                  >
                                    Edit
                                  </button>
                                  <button
                                    className="btn btn--ghost btn--sm"
                                    style={{ color: 'var(--red)', borderColor: 'rgba(239,68,68,0.3)' }}
                                    onClick={() => askDelete(v.name)}
                                  >
                                    Del
                                  </button>
                                </>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}

              <div style={{ borderTop: '1px solid var(--border)', paddingTop: 16 }}>
                <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: '0.06em', textTransform: 'uppercase', color: 'var(--text-secondary)', marginBottom: 10 }}>
                  Add Variable
                </div>
                <div className="add-env-row">
                  <select
                    className="add-env-select"
                    value={addKey}
                    onChange={e => setAddKey(e.target.value)}
                    disabled={adding}
                  >
                    <option value="">— Select variable —</option>
                    {availableKeys.map(d => (
                      <option key={d.key} value={d.key} title={d.desc}>
                        {d.key}
                      </option>
                    ))}
                  </select>
                  <div className="add-env-value">
                    <input
                      className="form-input form-input--mono"
                      type="text"
                      placeholder="value"
                      value={addValue}
                      onChange={e => setAddValue(e.target.value)}
                      disabled={adding || !addKey}
                      onKeyDown={e => { if (e.key === 'Enter' && addKey) handleAdd(); }}
                    />
                  </div>
                  <button
                    className="btn btn--primary"
                    onClick={handleAdd}
                    disabled={adding || !addKey}
                  >
                    {adding ? (
                      <><span className="btn__spinner" /> Adding…</>
                    ) : 'Add'}
                  </button>
                </div>
                {addKey && (() => {
                  const def = STREAM_CONFIG_DEFS.find(d => d.key === addKey);
                  return def ? (
                    <div style={{
                      fontSize: 11,
                      color: 'var(--text-secondary)',
                      fontFamily: 'var(--font-mono)',
                      padding: '8px 12px',
                      background: 'var(--bg-elevated)',
                      borderRadius: 'var(--radius)',
                      border: '1px solid var(--border)',
                      lineHeight: 1.6,
                      marginTop: 8,
                    }}>
                      <span style={{ color: 'var(--text-primary)', fontWeight: 700 }}>{def.label}</span>
                      {' — '}{def.desc}
                      <span style={{ display: 'block', color: 'var(--amber)', marginTop: 4 }}>
                        {def.hint}
                      </span>
                    </div>
                  ) : null;
                })()}
              </div>
            </>
          )}
        </div>
      </div>
    </>
  );
}
