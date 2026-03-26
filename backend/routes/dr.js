"use strict";
const express = require("express");
const router = express.Router();
const portainerLib = require("../lib/portainer");
const jobs = require("../lib/jobs");

const STARTUP_SIGNAL = process.env.NEST_APPLICATIONS_SIGNAL;
const LOG_POLL_INTERVAL = 2000;
const TIMEOUT_MS = 5 * 60 * 1000;

async function runDR(jobId, startRange, endRange) {
   const portainer = portainerLib.get();
   const endpointId = process.env.INITIAL_INSERT_PORTAINER_DASHBOARD;
   const stackName = process.env.INITIAL_INSERT_PORTAINER_STACK;
   const containerName = process.env.INITIAL_INSERT_CONTAINER_NAME;
   const startKey = process.env.INSERT_START_RANGE;
   const endKey = process.env.INSERT_END_RANGE;

   try {
      jobs.log(jobId, `Setting ${startKey}=${startRange}, ${endKey}=${endRange}`, "info");
      jobs.setStatus(jobId, "updating-env");
      await portainer.updateStackEnv(endpointId, stackName, { [startKey]: String(startRange), [endKey]: String(endRange) }, false);
      jobs.log(jobId, "Environment variables updated", "success");

      jobs.log(jobId, "Restarting service...", "info");
      jobs.setStatus(jobId, "restarting");
      const container = await portainer.findContainer(endpointId, containerName);
      if (container) {
         await portainer.restartContainer(endpointId, container.Id);
         jobs.log(jobId, "Container restart triggered", "info");
      } else {
         jobs.log(jobId, "Container not found, triggering stack redeploy", "warn");
         await portainer.updateStackEnv(endpointId, stackName, {}, true);
      }

      jobs.log(jobId, "Waiting for service startup...", "info");
      jobs.setStatus(jobId, "waiting");
      const startTime = Date.now();
      let since = Math.floor(Date.now() / 1000) - 5;

      await new Promise((resolve, reject) => {
         const interval = setInterval(async () => {
            try {
               if (Date.now() - startTime > TIMEOUT_MS) {
                  clearInterval(interval);
                  return reject(new Error("Timeout waiting for startup signal"));
               }
               const freshContainer = await portainer.findContainer(endpointId, containerName);
               if (!freshContainer) return;
               const lines = await portainer.getContainerLogs(endpointId, freshContainer.Id, {
                  tail: 50,
                  since,
               });
               since = Math.floor(Date.now() / 1000);
               for (const line of lines) {
                  jobs.log(jobId, line, "log");
                  if (line.includes(STARTUP_SIGNAL)) {
                     clearInterval(interval);
                     resolve();
                     return;
                  }
               }
            } catch (e) {
               jobs.log(jobId, `Log poll error: ${e.message}`, "warn");
            }
         }, LOG_POLL_INTERVAL);
      });

      jobs.log(jobId, "Service started successfully", "success");
      jobs.log(jobId, "Cleaning up env vars...", "info");
      jobs.setStatus(jobId, "cleanup");
      await portainer.updateStackEnv(endpointId, stackName, { [startKey]: "-1", [endKey]: "-1" }, false);
      jobs.log(jobId, "Environment variables reset", "success");
      jobs.setStatus(jobId, "done");
   } catch (err) {
      jobs.log(jobId, `Error: ${err.message}`, "error");
      jobs.setStatus(jobId, "error", { error: err.message });
   }
}

router.post("/run", async (req, res, next) => {
   try {
      const { startRange, endRange } = req.body;
      if (!startRange) return res.status(400).json({ error: '"startRange" is required' });
      const startMs = Number(startRange);
      const endMs = endRange ? Number(endRange) : Date.now();
      if (isNaN(startMs)) {
         return res.status(400).json({ error: '"startRange" must be a valid timestamp in ms' });
      }
      const jobId = jobs.create("dr", { startRange: startMs, endRange: endMs });
      res.json({ jobId });
      runDR(jobId, startMs, endMs);
   } catch (err) {
      next(err);
   }
});

router.get("/stream/:jobId", (req, res) => {
   jobs.attachSSE(req.params.jobId, res);
});

module.exports = router;
