'use strict';
const { EventEmitter } = require('events');
const { randomUUID } = require('crypto');

class JobManager {
  constructor() {
    this.jobs = new Map();
  }

  create(type, meta = {}) {
    const id = randomUUID();
    const emitter = new EventEmitter();
    emitter.setMaxListeners(5);
    this.jobs.set(id, {
      id,
      type,
      meta,
      emitter,
      status: 'pending',
      logs: [],
      steps: [],
      createdAt: Date.now(),
    });
    // Auto-cleanup after 10 minutes
    setTimeout(() => this.jobs.delete(id), 10 * 60 * 1000);
    return id;
  }

  get(id) {
    return this.jobs.get(id) || null;
  }

  emit(id, event, data) {
    const job = this.jobs.get(id);
    if (job) job.emitter.emit(event, data);
  }

  log(id, message, level = 'info') {
    const job = this.jobs.get(id);
    if (!job) return;
    const entry = { ts: Date.now(), message, level };
    job.logs.push(entry);
    job.emitter.emit('log', entry);
  }

  setStep(id, stepIndex, status, message = '') {
    const job = this.jobs.get(id);
    if (!job) return;
    if (!job.steps[stepIndex]) job.steps[stepIndex] = {};
    job.steps[stepIndex] = { ...job.steps[stepIndex], status, message };
    job.emitter.emit('step', { index: stepIndex, status, message });
  }

  setStatus(id, status, data = {}) {
    const job = this.jobs.get(id);
    if (!job) return;
    job.status = status;
    job.emitter.emit('status', { status, ...data });
  }

  // Attach SSE response to job
  attachSSE(id, res) {
    const job = this.jobs.get(id);
    if (!job) {
      res.status(404).json({ error: 'Job not found' });
      return;
    }

    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders();

    const send = (type, data) => {
      res.write(`event: ${type}\ndata: ${JSON.stringify(data)}\n\n`);
    };

    // Send existing state
    send('init', { id, status: job.status, logs: job.logs, steps: job.steps });

    // Forward future events
    const onLog = (entry) => send('log', entry);
    const onStep = (data) => send('step', data);
    const onStatus = (data) => send('status', data);
    const onConnectors = (data) => send('connectors', data);

    job.emitter.on('log', onLog);
    job.emitter.on('step', onStep);
    job.emitter.on('status', onStatus);
    job.emitter.on('connectors', onConnectors);

    const cleanup = () => {
      job.emitter.off('log', onLog);
      job.emitter.off('step', onStep);
      job.emitter.off('status', onStatus);
      job.emitter.off('connectors', onConnectors);
    };

    res.on('close', cleanup);
    res.on('finish', cleanup);
  }
}

module.exports = new JobManager();
