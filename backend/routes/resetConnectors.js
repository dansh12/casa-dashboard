'use strict';
const express = require('express');
const router = express.Router();
const axios = require('axios');
const portainerLib = require('../lib/portainer');
const kafkaLib = require('../lib/kafka');
const jobs = require('../lib/jobs');

const LOG_POLL_INTERVAL = 2000;
const KC_WAIT_MS = 4 * 60 * 1000; // 4 minutes per attempt

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

function waitForKafkaConnect(kafkaConnectUrl, timeoutMs) {
  const startTime = Date.now();
  return new Promise((resolve, reject) => {
    const interval = setInterval(async () => {
      if (Date.now() - startTime > timeoutMs) {
        clearInterval(interval);
        return reject(new Error('timeout'));
      }
      try {
        const res = await axios.get(`${kafkaConnectUrl}/connectors`, { timeout: 5000 });
        if (res.status === 200) {
          clearInterval(interval);
          resolve();
        }
      } catch {
        // not ready yet, keep polling
      }
    }, LOG_POLL_INTERVAL);
  });
}

async function executeResetSteps(jobId) {
  const portainer = portainerLib.get();

  const kcEndpointId = process.env.KAFKA_CONNECT_PORTAINER_DASHBOARD;
  const kcServiceName = process.env.KAFKA_CONNECT_SERVICE_NAME;
  const kcTopicPrefix = process.env.KAFKA_CONNECT_TOPIC_PREFIX || 'docker-connect';

  const bootstrapServers = process.env.KAFKA_BOOTSTRAP_SERVERS;

  const dbzEndpointId = process.env.DBZ_PORTAINER_DASHBOARD;
  const dbzServiceName = process.env.DBZ_SERVICE_NAME;

  const kafkaConnectUrl = process.env.KAFKA_CONNECT_URL?.replace(/\/$/, '');
  const mmConnectorStr = process.env.MM;
  const mrConnectorStr = process.env.MR;

  const step = (i, status, msg) => {
    jobs.setStep(jobId, i, status, msg);
    jobs.log(
      jobId,
      `[Step ${i + 1}] ${msg}`,
      status === 'error' ? 'error' : status === 'success' ? 'success' : 'info'
    );
  };

  // Step 0: Stop kafka-connect service (scale replicas to 0)
  step(0, 'running', 'Stopping kafka-connect service (scaling to 0)...');
  if (!kcEndpointId || !kcServiceName) throw new Error('Kafka Connect service not configured (KAFKA_CONNECT_PORTAINER_DASHBOARD / KAFKA_CONNECT_SERVICE_NAME)');
  await portainer.scaleService(kcEndpointId, kcServiceName, 0);
  step(0, 'success', 'kafka-connect service stopped (replicas: 0)');

  // Step 1: Delete docker-connect topics
  step(1, 'running', `Deleting Kafka topics with prefix "${kcTopicPrefix}"...`);
  if (!bootstrapServers) throw new Error('KAFKA_BOOTSTRAP_SERVERS not configured');
  const deletedTopics = await kafkaLib.deleteTopicsByPrefix(bootstrapServers, kcTopicPrefix);
  step(
    1,
    'success',
    `Deleted ${deletedTopics.length} topic${deletedTopics.length !== 1 ? 's' : ''}: ${deletedTopics.join(', ') || '(none found)'}`
  );

  // Step 2: Start kafka-connect service (scale replicas to 1)
  step(2, 'running', 'Starting kafka-connect service (scaling to 1)...');
  await portainer.scaleService(kcEndpointId, kcServiceName, 1);
  step(2, 'success', 'kafka-connect service started (replicas: 1)');

  // Step 3: Wait for Kafka Connect REST API to be ready (up to 4 min, retry once)
  step(3, 'running', 'Waiting for Kafka Connect REST API to become ready...');
  if (!kafkaConnectUrl) throw new Error('KAFKA_CONNECT_URL not configured');

  let connectReady = false;
  try {
    await waitForKafkaConnect(kafkaConnectUrl, KC_WAIT_MS);
    connectReady = true;
  } catch {
    // first 4-min attempt timed out — fall through to retry
  }

  if (!connectReady) {
    jobs.log(jobId, 'Kafka Connect not ready after 4 minutes — rescaling service and retrying...', 'warn');
    step(2, 'running', 'Retry: rescaling kafka-connect service...');

    await portainer.scaleService(kcEndpointId, kcServiceName, 0);
    await portainer.scaleService(kcEndpointId, kcServiceName, 1);
    step(2, 'success', 'kafka-connect service rescaled (retry)');

    step(3, 'running', 'Retry: waiting for Kafka Connect REST API to become ready...');
    try {
      await waitForKafkaConnect(kafkaConnectUrl, KC_WAIT_MS);
    } catch {
      throw new Error('Kafka Connect failed to become ready after 2 attempts (8 minutes total). Check kafka-connect container logs.');
    }
  }

  step(3, 'success', 'Kafka Connect is ready to accept connector configurations');

  // Step 4: Restart DBZ service (scale 0 → 1)
  step(4, 'running', 'Restarting DBZ service (scaling to 0 then 1)...');
  if (!dbzEndpointId || !dbzServiceName) throw new Error('DBZ service not configured (DBZ_PORTAINER_DASHBOARD / DBZ_SERVICE_NAME)');
  await portainer.scaleService(dbzEndpointId, dbzServiceName, 0);
  await portainer.scaleService(dbzEndpointId, dbzServiceName, 1);
  step(4, 'success', 'DBZ service restarted');

  await sleep(10000);

  // Step 5: Check connector status
  step(5, 'running', 'Checking Kafka Connect connector status...');
  const connListRes = await axios.get(`${kafkaConnectUrl}/connectors`);
  const allConnectors = connListRes.data;

  const mmConnector = allConnectors.find(c => mmConnectorStr && c.includes(mmConnectorStr));
  const mrConnector = allConnectors.find(c => mrConnectorStr && c.includes(mrConnectorStr));

  const results = [];
  for (const [label, name] of [['MM', mmConnector], ['MR', mrConnector]]) {
    if (!name) {
      results.push({ label, name: null, state: 'NOT_FOUND' });
      continue;
    }
    const statusRes = await axios.get(`${kafkaConnectUrl}/connectors/${name}/status`);
    const state = statusRes.data?.connector?.state || 'UNKNOWN';
    results.push({ label, name, state });
  }

  jobs.emit(jobId, 'connectors', results);
  const allRunning = results.every(r => r.state === 'RUNNING');
  step(
    5,
    allRunning ? 'success' : 'warn',
    results.map(r => `${r.label} (${r.name || 'not found'}): ${r.state}`).join(' | ')
  );

  return results;
}

async function runResetConnectors(jobId, maxRetries = 0) {
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      if (attempt > 0) {
        jobs.log(jobId, `--- Retry ${attempt}/${maxRetries} — restarting from step 1 ---`, 'warn');
        // Reset all steps to pending for the new attempt
        for (let i = 0; i < 6; i++) {
          jobs.setStep(jobId, i, 'pending', '');
        }
      }

      const results = await executeResetSteps(jobId);
      jobs.setStatus(jobId, 'done', { connectors: results });
      jobs.log(jobId, 'Reset complete', 'success');
      return;
    } catch (err) {
      jobs.log(jobId, `Error: ${err.message}`, 'error');

      if (attempt < maxRetries) {
        // Mark failed/pending steps visually before retry
        for (let i = 0; i < 6; i++) {
          const job = jobs.get(jobId);
          if (job && (!job.steps[i] || job.steps[i].status === 'pending' || job.steps[i].status === undefined)) {
            jobs.setStep(jobId, i, 'pending', '');
          }
        }
        continue;
      }

      // Final attempt failed — report error
      jobs.setStatus(jobId, 'error', { error: err.message });
      for (let i = 0; i < 6; i++) {
        const job = jobs.get(jobId);
        if (job && (!job.steps[i] || job.steps[i].status === 'pending' || job.steps[i].status === undefined)) {
          jobs.setStep(jobId, i, 'pending', '');
        }
      }
    }
  }
}

router.post('/run', async (req, res, next) => {
  try {
    const maxRetries = Math.max(0, Math.min(parseInt(req.body?.maxRetries, 10) || 0, 10));
    const jobId = jobs.create('reset-connectors', { maxRetries });
    res.json({ jobId });
    runResetConnectors(jobId, maxRetries);
  } catch (err) {
    next(err);
  }
});

router.get('/stream/:jobId', (req, res) => {
  jobs.attachSSE(req.params.jobId, res);
});

module.exports = router;
