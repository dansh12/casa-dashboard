import React, { useState, useEffect, useCallback } from 'react';
import { getRedisSite, getActiveOracle } from '../api';
import RedisSite from './RedisSite';
import ActiveOracle from './ActiveOracle';
import OracleRedisCompare from './OracleRedisCompare';
import DataInsertedToDB from './DataInsertedToDB';

const POLL_INTERVAL_MS = 60 * 1000;

export default function LiveDataSection() {
  const [redisData, setRedisData] = useState(null);
  const [redisError, setRedisError] = useState(null);
  const [redisLoading, setRedisLoading] = useState(false);
  const [redisLastChecked, setRedisLastChecked] = useState(null);

  const [oracleData, setOracleData] = useState(null);
  const [oracleError, setOracleError] = useState(null);
  const [oracleLoading, setOracleLoading] = useState(false);
  const [oracleLastChecked, setOracleLastChecked] = useState(null);

  const fetchRedis = useCallback(async () => {
    setRedisLoading(true);
    setRedisError(null);
    try {
      const result = await getRedisSite();
      setRedisData(result);
      setRedisLastChecked(new Date());
    } catch (e) {
      setRedisError(e.message);
    } finally {
      setRedisLoading(false);
    }
  }, []);

  const fetchOracle = useCallback(async () => {
    setOracleLoading(true);
    setOracleError(null);
    try {
      const result = await getActiveOracle();
      setOracleData(result);
      setOracleLastChecked(new Date());
    } catch (e) {
      setOracleError(e.message);
    } finally {
      setOracleLoading(false);
    }
  }, []);

  const fetchAll = useCallback(() => {
    fetchRedis();
    fetchOracle();
  }, [fetchRedis, fetchOracle]);

  useEffect(() => {
    fetchAll();
    const interval = setInterval(fetchAll, POLL_INTERVAL_MS);
    return () => clearInterval(interval);
  }, [fetchAll]);

  const compareLoading = redisLoading || oracleLoading;

  return (
    <>
      <DataInsertedToDB />
      <RedisSite
        data={redisData}
        loading={redisLoading}
        error={redisError}
        lastChecked={redisLastChecked}
        onRefresh={fetchRedis}
      />
      <ActiveOracle
        data={oracleData}
        loading={oracleLoading}
        error={oracleError}
        lastChecked={oracleLastChecked}
        onRefresh={fetchOracle}
      />
      <OracleRedisCompare
        redisData={redisData}
        oracleData={oracleData}
        loading={compareLoading}
      />
    </>
  );
}
