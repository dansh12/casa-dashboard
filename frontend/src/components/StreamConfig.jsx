import React, { useState, useEffect, useCallback, useRef } from 'react';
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

function Flash({ message, type = 'success' }) {
  return (
    <span className={`alert alert--${type} flash`} style={{ padding: '4px 10px', fontSize: '11px' }}>
      {message}
    </span>
  );
}

export default function StreamConfig({ service, label }) {
  const [vars, setVars] = useState([]);
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState(null);

  // Edit state: key -> { value: string, saving: bool }
  const [editState, setEditState] = useState({});
  // Delete confirm state: key -> true
  const [deleteConfirm, setDeleteConfirm] = useState({});

  // Add row state
  const [addKey, setAddKey] = useState('');
  const [addValue, setAddValue] = useState('');
  const [adding, setAdding] = useState(false);

  // Flash messages: array of { id, message, type }
  const [flashes, setFlashes] = useState([]);
  const flashCounter = useRef(0);

  const showFlash = useCallback((message, type = 'success') => {
    const id = ++flashCounter.current;
    setFlashes(prev => [...prev, { id, message, type }]);
    setTimeout(() => setFlashes(prev => prev.filter(f => f.id !== id)), 2000);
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

  // Edit handlers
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
      showFlash('Saved');
    } catch (e) {
      setEditState(prev => ({ ...prev, [name]: { ...prev[name], saving: false } }));
      showFlash(e.message, 'error');
    }
  };

  // Delete handlers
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
      showFlash('Deleted', 'warn');
    } catch (e) {
      showFlash(e.message, 'error');
    }
  };

  // Add handlers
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
      showFlash('Added');
    } catch (e) {
      showFlash(e.message, 'error');
    } finally {
      setAdding(false);
    }
  };

  // Keys already in use
  const usedKeys = new Set(vars.map(v => v.name));
  const availableKeys = STREAM_CONFIG_DEFS.filter(d => !usedKeys.has(d.key));

  return (
    <div className="panel">
      <div className="panel__header">
        <h2 className="panel__title">{label}</h2>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          {flashes.map(f => <Flash key={f.id} message={f.message} type={f.type} />)}
          <span className="panel__tag">STREAM_CONFIG</span>
          <button
            className="btn btn--ghost btn--sm btn--icon"
            onClick={loadVars}
            disabled={loading}
            title="Refresh"
            style={{ marginLeft: 4 }}
          >
            ↻
          </button>
        </div>
      </div>
      <div className="panel__body">
        {loading && (
          <div style={{ color: 'var(--text-dim)', fontSize: 12, display: 'flex', alignItems: 'center', gap: 8 }}>
            <span className="btn__spinner" style={{ width: 10, height: 10, borderWidth: 1.5 }} />
            Loading...
          </div>
        )}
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
                                  {editState[v.name].saving ? 'Saving...' : 'Save'}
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

            <div className="add-env-row">
              <select
                className="add-env-select"
                value={addKey}
                onChange={e => setAddKey(e.target.value)}
                disabled={adding}
              >
                <option value="">-- Select variable --</option>
                {availableKeys.map(d => (
                  <option key={d.key} value={d.key} title={d.desc}>
                    {d.key}
                  </option>
                ))}
                {/* Also allow custom / already-used keys by typing */}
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
                className="btn btn--primary btn--sm"
                onClick={handleAdd}
                disabled={adding || !addKey}
              >
                {adding ? 'Adding...' : 'Add'}
              </button>
            </div>
            {addKey && (() => {
              const def = STREAM_CONFIG_DEFS.find(d => d.key === addKey);
              return def ? (
                <div style={{
                  fontSize: 11,
                  color: 'var(--text-secondary)',
                  fontFamily: 'var(--font-mono)',
                  padding: '6px 10px',
                  background: 'var(--bg-elevated)',
                  borderRadius: 'var(--radius)',
                  border: '1px solid var(--border)',
                  lineHeight: 1.6,
                }}>
                  <span style={{ color: 'var(--text-primary)', fontWeight: 600 }}>{def.label}</span>
                  {' — '}{def.desc}
                  <span style={{ display: 'block', color: 'var(--amber)', marginTop: 4 }}>
                    {def.hint}
                  </span>
                </div>
              ) : null;
            })()}
          </>
        )}
      </div>
    </div>
  );
}
