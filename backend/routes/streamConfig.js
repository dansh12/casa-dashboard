'use strict';
const express = require('express');
const router = express.Router();
const portainerLib = require('../lib/portainer');

const SERVICE_MAP = {
  ece: {
    endpointKey: 'ECE_PORTAINER_DASHBOARD',
    stackKey: 'ECE_PORTAINER_STACK',
  },
  agg: {
    endpointKey: 'KAFKA_STREAMS_AGG_PORTAINER_DASHBOARD',
    stackKey: 'KAFKA_STREAMS_AGG_PORTAINER_STACK',
  },
};

function getServiceConfig(service) {
  const cfg = SERVICE_MAP[service];
  if (!cfg) throw new Error(`Unknown service: ${service}`);
  return {
    endpointId: process.env[cfg.endpointKey],
    stackName: process.env[cfg.stackKey],
  };
}

// GET /api/stream-config/:service — get all STREAM_CONFIG_* env vars
router.get('/:service', async (req, res, next) => {
  try {
    const portainer = portainerLib.get();
    const { endpointId, stackName } = getServiceConfig(req.params.service);
    const env = await portainer.getStackEnv(endpointId, stackName);
    const streamVars = env.filter(e => e.name.startsWith('STREAM_CONFIG_'));
    res.json(streamVars);
  } catch (err) {
    next(err);
  }
});

// PUT /api/stream-config/:service — update a single env var
router.put('/:service', async (req, res, next) => {
  try {
    const portainer = portainerLib.get();
    const { endpointId, stackName } = getServiceConfig(req.params.service);
    const { name, value } = req.body;
    if (!name || !name.startsWith('STREAM_CONFIG_')) {
      return res.status(400).json({ error: 'name must start with STREAM_CONFIG_' });
    }
    await portainer.updateStackEnv(endpointId, stackName, { [name]: value }, false);
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

// DELETE /api/stream-config/:service/:varName — remove an env var
router.delete('/:service/:varName', async (req, res, next) => {
  try {
    const portainer = portainerLib.get();
    const { endpointId, stackName } = getServiceConfig(req.params.service);
    const { varName } = req.params;
    if (!varName.startsWith('STREAM_CONFIG_')) {
      return res.status(400).json({ error: 'varName must start with STREAM_CONFIG_' });
    }
    await portainer.deleteEnvVar(endpointId, stackName, varName);
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
