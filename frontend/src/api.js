const BASE = '/api';

export async function getStatus() {
  const res = await fetch(`${BASE}/status`);
  if (!res.ok) throw new Error(await res.text());
  return res.json();
}

export async function runInsertGL(from, to) {
  const res = await fetch(`${BASE}/insert-gl/run`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ from, to }),
  });
  if (!res.ok) throw new Error((await res.json()).error || res.statusText);
  return res.json(); // { jobId }
}

export async function runDR(startRange, endRange) {
  const res = await fetch(`${BASE}/dr/run`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ startRange, endRange }),
  });
  if (!res.ok) throw new Error((await res.json()).error || res.statusText);
  return res.json();
}

export async function getStreamConfig(service) {
  const res = await fetch(`${BASE}/stream-config/${service}`);
  if (!res.ok) throw new Error(await res.text());
  return res.json();
}

export async function updateStreamConfig(service, name, value) {
  const res = await fetch(`${BASE}/stream-config/${service}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name, value }),
  });
  if (!res.ok) throw new Error((await res.json()).error || res.statusText);
  return res.json();
}

export async function deleteStreamConfig(service, varName) {
  const res = await fetch(`${BASE}/stream-config/${service}/${encodeURIComponent(varName)}`, {
    method: 'DELETE',
  });
  if (!res.ok) throw new Error((await res.json()).error || res.statusText);
  return res.json();
}

export async function runResetConnectors(maxRetries = 0) {
  const res = await fetch(`${BASE}/reset-connectors/run`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ maxRetries }),
  });
  if (!res.ok) throw new Error((await res.json()).error || res.statusText);
  return res.json();
}

export async function getDbCount() {
  const res = await fetch(`${BASE}/services/db-count`);
  if (!res.ok) throw new Error((await res.json()).error || res.statusText);
  return res.json();
}

export async function getRedisSite() {
  const res = await fetch(`${BASE}/services/redis-site`);
  if (!res.ok) throw new Error((await res.json()).error || res.statusText);
  return res.json();
}

export async function getActiveOracle() {
  const res = await fetch(`${BASE}/services/active-oracle`);
  if (!res.ok) throw new Error((await res.json()).error || res.statusText);
  return res.json();
}

export async function updateOracle() {
  const res = await fetch(`${BASE}/data-scripts/update-oracle`, { method: 'POST' });
  if (!res.ok) throw new Error((await res.json()).error || res.statusText);
  return res.json();
}

export async function getInsertTimes(startTime, endTime) {
  const res = await fetch(`${BASE}/data-scripts/insert-times`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ startTime, endTime }),
  });
  if (!res.ok) throw new Error((await res.json()).error || res.statusText);
  return res.json();
}

export function createJobStream(path, jobId, handlers) {
  const es = new EventSource(`${BASE}/${path}/stream/${jobId}`);
  es.addEventListener('init', e => handlers.onInit?.(JSON.parse(e.data)));
  es.addEventListener('log', e => handlers.onLog?.(JSON.parse(e.data)));
  es.addEventListener('step', e => handlers.onStep?.(JSON.parse(e.data)));
  es.addEventListener('status', e => handlers.onStatus?.(JSON.parse(e.data)));
  es.addEventListener('connectors', e => handlers.onConnectors?.(JSON.parse(e.data)));
  es.onerror = () => {
    es.close();
    handlers.onError?.();
  };
  return () => es.close();
}
