"use strict";
const express = require("express");
const axios = require("axios");
const Redis = require("ioredis");
const router = express.Router();

let redisClient = null;
function getRedis() {
  if (!redisClient) {
    const commonOpts = {
      lazyConnect: true,
      enableOfflineQueue: false,
      connectTimeout: 5000,
      maxRetriesPerRequest: 1,
    };
    const sentinelsEnv = process.env.REDIS_SENTINELS;
    if (sentinelsEnv) {
      const sentinels = sentinelsEnv.split(",").map((s) => {
        const [host, port] = s.trim().split(":");
        return { host, port: parseInt(port || "26379", 10) };
      });
      redisClient = new Redis({
        sentinels,
        name: process.env.REDIS_CLUSTER_NAME || "mymaster",
        ...commonOpts,
      });
    } else {
      redisClient = new Redis({
        host: process.env.REDIS_HOST || "localhost",
        port: parseInt(process.env.REDIS_PORT || "6379", 10),
        ...commonOpts,
      });
    }
    redisClient.on("error", () => {}); // suppress unhandled-error crashes
  }
  return redisClient;
}

router.get("/db-count", async (req, res, next) => {
   try {
      const urlTemplate = process.env.DB_COUNT_URL;
      if (!urlTemplate) {
         return res.status(503).json({ error: "DB_COUNT_URL is not configured" });
      }

      const end_time = Date.now();
      const start_time = end_time - 3 * 60 * 60 * 1000;

      const url = urlTemplate.replace("[start_time]", start_time).replace("[end_time]", end_time);

      const response = await axios.get(url, { timeout: 15000 });
      res.json(response.data);
   } catch (err) {
      next(err);
   }
});

router.get("/redis-site", async (req, res, next) => {
  try {
    const askKey = process.env.A_S_K;
    const asnkKey = process.env.A_S_N_K;
    if (!askKey || !asnkKey) {
      return res.status(503).json({ error: "A_S_K or A_S_N_K env vars are not configured" });
    }
    const redis = getRedis();
    const [askValue, asnkValue] = await Promise.all([
      redis.get(askKey),
      redis.get(asnkKey),
    ]);
    res.json({ ask: askValue, asnk: asnkValue });
  } catch (err) {
    next(err);
  }
});

router.get("/active-oracle", async (req, res, next) => {
  try {
    const serviceUrl = process.env.INITIAL_INSERT_SERVICE_URL;
    const endpoint = process.env.ORACLE_ACTIVE;
    if (!serviceUrl || !endpoint) {
      return res.status(503).json({ error: "INITIAL_INSERT_SERVICE_URL or ORACLE_ACTIVE env vars are not configured" });
    }
    const url = `${serviceUrl}${endpoint}`;
    const response = await axios.get(url, { timeout: 15000 });
    res.json(response.data);
  } catch (err) {
    next(err);
  }
});

module.exports = router;
