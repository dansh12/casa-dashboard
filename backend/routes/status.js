'use strict';
const express = require('express');
const router = express.Router();
const portainerLib = require('../lib/portainer');

const SERVICES = [
  { key: 'INITIAL_INSERT', label: 'Initial Insert' },
  { key: 'ECE', label: 'ECE' },
  { key: 'KAFKA_STREAMS_AGG', label: 'Kafka Streams AGG' },
  { key: 'DBZ', label: 'DBZ' },
];

router.get('/', async (req, res, next) => {
  try {
    const portainer = portainerLib.get();
    const results = await Promise.allSettled(
      SERVICES.map(async ({ key, label }) => {
        const endpointId = process.env[`${key}_PORTAINER_DASHBOARD`];
        const containerName = process.env[`${key}_CONTAINER_NAME`];
        if (!endpointId || !containerName) {
          return { key, label, state: 'unconfigured', status: 'Not configured' };
        }
        const status = await portainer.getContainerStatus(endpointId, containerName);
        return { key, label, ...status };
      })
    );
    res.json(
      results.map((r, i) =>
        r.status === 'fulfilled'
          ? r.value
          : {
              key: SERVICES[i].key,
              label: SERVICES[i].label,
              state: 'error',
              status: r.reason?.message || 'Error',
            }
      )
    );
  } catch (err) {
    next(err);
  }
});

module.exports = router;
