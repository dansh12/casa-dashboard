'use strict';
const express = require('express');
const router = express.Router();
const axios = require('axios');
const portainerLib = require('../lib/portainer');
const kafkaLib = require('../lib/kafka');
const jobs = require('../lib/jobs');

const LOG_POLL_INTERVAL = 2000;
const TIMEOUT_MS = 10 * 60 * 1000;

async function runResetConnectors(jobId) {
  const portainer = portainerLib.get();

  const ksEndpointId = process.env.KAFKA_STREAMS_PORTAINER_DASHBOARD;
  const ksStackName = process.env.KAFKA_STREAMS_PORTAINER_STACK;
  const ksContainerName = process.env.KAFKA_STREAMS_CONTAINER_NAME;
  const ksSignal = process.env.KAFKA_STREAMS_SIGNAL || 'Nest application successfully started';

  const bootstrapServers = process.env.KAFKA_BOOTSTRAP_SERVERS;
  const streamsAppId = process.env.KAFKA_STREAMS_APP_ID;

  const dbzEndpointId = process.env.DBZ_PORTAINER_DASHBOARD;
  const dbzContainerName = process.env.DBZ_CONTAINER_NAME;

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

  try {
    // Step 0: Stop kafka-streams container
    step(0, 'running', 'Stopping kafka-streams container...');
    if (!ksEndpointId || !ksContainerName) throw new Error('Kafka Streams service not configured (KAFKA_STREAMS_PORTAINER_DASHBOARD / KAFKA_STREAMS_CONTAINER_NAME)');
    const ksContainer = await portainer.findContainer(ksEndpointId, ksContainerName);
    if (!ksContainer) throw new Error(`kafka-streams container "${ksContainerName}" not found`);
    await portainer.stopContainer(ksEndpointId, ksContainer.Id);
    step(0, 'success', 'kafka-streams container stopped');

    // Step 1: Delete kafka-streams topics
    step(1, 'running', `Deleting Kafka topics for app "${streamsAppId}"...`);
    if (!bootstrapServers) throw new Error('KAFKA_BOOTSTRAP_SERVERS not configured');
    if (!streamsAppId) throw new Error('KAFKA_STREAMS_APP_ID not configured');
    const deletedTopics = await kafkaLib.deleteKafkaStreamsTopics(bootstrapServers, streamsAppId);
    step(
      1,
      'success',
      `Deleted ${deletedTopics.length} topics: ${deletedTopics.join(', ') || '(none found)'}`
    );

    // Step 2: Restart kafka-streams container
    step(2, 'running', 'Redeploying kafka-streams container...');
    await portainer.restartContainer(ksEndpointId, ksContainer.Id);
    step(2, 'success', 'kafka-streams container restart triggered');

    // Step 3: Wait for kafka-streams startup
    step(3, 'running', `Waiting for signal: "${ksSignal}"...`);
    const startTime = Date.now();
    let since = Math.floor(Date.now() / 1000) - 5;
    await new Promise((resolve, reject) => {
      const interval = setInterval(async () => {
        try {
          if (Date.now() - startTime > TIMEOUT_MS) {
            clearInterval(interval);
            return reject(new Error('Timeout waiting for kafka-streams startup'));
          }
          const freshContainer = await portainer.findContainer(ksEndpointId, ksContainerName);
          if (!freshContainer) return;
          const lines = await portainer.getContainerLogs(ksEndpointId, freshContainer.Id, {
            tail: 50,
            since,
          });
          since = Math.floor(Date.now() / 1000);
          for (const line of lines) {
            jobs.log(jobId, `[KS LOG] ${line}`, 'log');
            if (line.includes(ksSignal)) {
              clearInterval(interval);
              resolve();
              return;
            }
          }
        } catch (e) {
          jobs.log(jobId, `Log poll error: ${e.message}`, 'warn');
        }
      }, LOG_POLL_INTERVAL);
    });
    step(3, 'success', 'kafka-streams started successfully');

    // Step 4: Restart DBZ service
    step(4, 'running', 'Restarting DBZ service...');
    if (!dbzEndpointId || !dbzContainerName) throw new Error('DBZ service not configured');
    const dbzContainer = await portainer.findContainer(dbzEndpointId, dbzContainerName);
    if (!dbzContainer) throw new Error(`DBZ container "${dbzContainerName}" not found`);
    await portainer.restartContainer(dbzEndpointId, dbzContainer.Id);
    step(4, 'success', 'DBZ service restarted');

    // Step 5: Check connector status
    step(5, 'running', 'Checking Kafka Connect connector status...');
    if (!kafkaConnectUrl) throw new Error('KAFKA_CONNECT_URL not configured');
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

    jobs.setStatus(jobId, 'done', { connectors: results });
    jobs.log(jobId, 'Reset complete', 'success');
  } catch (err) {
    jobs.log(jobId, `Error: ${err.message}`, 'error');
    jobs.setStatus(jobId, 'error', { error: err.message });
    // Mark any still-pending steps that haven't been touched
    for (let i = 0; i < 6; i++) {
      const job = jobs.get(jobId);
      if (job && (!job.steps[i] || job.steps[i].status === 'pending' || job.steps[i].status === undefined)) {
        jobs.setStep(jobId, i, 'pending', '');
      }
    }
  }
}

router.post('/run', async (req, res, next) => {
  try {
    const jobId = jobs.create('reset-connectors', {});
    res.json({ jobId });
    runResetConnectors(jobId);
  } catch (err) {
    next(err);
  }
});

router.get('/stream/:jobId', (req, res) => {
  jobs.attachSSE(req.params.jobId, res);
});

module.exports = router;
