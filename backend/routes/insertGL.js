'use strict';
const express = require('express');
const router = express.Router();
const portainerLib = require('../lib/portainer');
const jobs = require('../lib/jobs');

const STARTUP_SIGNAL = 'Nest application successfully started';
const LOG_POLL_INTERVAL = 2000;
const TIMEOUT_MS = 5 * 60 * 1000;

function formatDatetime(date) {
  const pad = n => String(n).padStart(2, '0');
  return (
    `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ` +
    `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`
  );
}

async function runInsertGL(jobId, from, to) {
  const portainer = portainerLib.get();
  const endpointId = process.env.INITIAL_INSERT_PORTAINER_DASHBOARD;
  const stackName = process.env.INITIAL_INSERT_PORTAINER_STACK;
  const containerName = process.env.INITIAL_INSERT_CONTAINER_NAME;
  const fromKey = process.env.INSERT_G_L_FROM;
  const toKey = process.env.INSERT_G_L_TO;

  try {
    // Step 1: Update env vars
    jobs.log(jobId, `Setting ${fromKey}=${from}, ${toKey}=${to}`, 'info');
    jobs.setStatus(jobId, 'updating-env');
    await portainer.updateStackEnv(endpointId, stackName, { [fromKey]: from, [toKey]: to }, false);
    jobs.log(jobId, 'Environment variables updated', 'success');

    // Step 2: Restart container
    jobs.log(jobId, 'Restarting service...', 'info');
    jobs.setStatus(jobId, 'restarting');
    const container = await portainer.findContainer(endpointId, containerName);
    if (container) {
      await portainer.restartContainer(endpointId, container.Id);
      jobs.log(jobId, 'Container restart triggered', 'info');
    } else {
      jobs.log(jobId, 'Container not found, triggering stack redeploy', 'warn');
      await portainer.updateStackEnv(endpointId, stackName, {}, true);
    }

    // Step 3: Wait for startup
    jobs.log(jobId, 'Waiting for service startup...', 'info');
    jobs.setStatus(jobId, 'waiting');
    const startTime = Date.now();
    let since = Math.floor(Date.now() / 1000) - 5;

    await new Promise((resolve, reject) => {
      const interval = setInterval(async () => {
        try {
          if (Date.now() - startTime > TIMEOUT_MS) {
            clearInterval(interval);
            return reject(new Error('Timeout waiting for startup signal'));
          }
          const freshContainer = await portainer.findContainer(endpointId, containerName);
          if (!freshContainer) return;
          const lines = await portainer.getContainerLogs(endpointId, freshContainer.Id, {
            tail: 50,
            since,
          });
          since = Math.floor(Date.now() / 1000);
          for (const line of lines) {
            jobs.log(jobId, line, 'log');
            if (line.includes(STARTUP_SIGNAL)) {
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

    jobs.log(jobId, 'Service started successfully', 'success');

    // Step 4: Reset env vars
    jobs.log(jobId, 'Cleaning up env vars...', 'info');
    jobs.setStatus(jobId, 'cleanup');
    await portainer.updateStackEnv(endpointId, stackName, { [fromKey]: '', [toKey]: '' }, false);
    jobs.log(jobId, 'Environment variables reset', 'success');
    jobs.setStatus(jobId, 'done');
  } catch (err) {
    jobs.log(jobId, `Error: ${err.message}`, 'error');
    jobs.setStatus(jobId, 'error', { error: err.message });
  }
}

router.post('/run', async (req, res, next) => {
  try {
    const { from, to } = req.body;
    if (!from) return res.status(400).json({ error: '"from" is required' });
    if (!/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(from)) {
      return res.status(400).json({ error: '"from" must be in format yyyy-mm-dd hh:mm:ss' });
    }
    const toValue = to || formatDatetime(new Date());
    const jobId = jobs.create('insert-gl', { from, to: toValue });
    res.json({ jobId });
    runInsertGL(jobId, from, toValue);
  } catch (err) {
    next(err);
  }
});

router.get('/stream/:jobId', (req, res) => {
  jobs.attachSSE(req.params.jobId, res);
});

module.exports = router;
