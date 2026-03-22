import React, { useState, useEffect, useCallback } from 'react';
import Header from './components/Header';
import InsertGL from './components/InsertGL';
import DR from './components/DR';
import StreamConfig from './components/StreamConfig';
import ResetConnectors from './components/ResetConnectors';
import { getStatus } from './api';

export default function App() {
  const [statuses, setStatuses] = useState([]);
  const [statusError, setStatusError] = useState(null);

  const fetchStatus = useCallback(async () => {
    try {
      const data = await getStatus();
      setStatuses(data);
      setStatusError(null);
    } catch (e) {
      setStatusError(e.message);
    }
  }, []);

  useEffect(() => {
    fetchStatus();
    const interval = setInterval(fetchStatus, 15000);
    return () => clearInterval(interval);
  }, [fetchStatus]);

  return (
    <div className="app">
      <Header statuses={statuses} statusError={statusError} onRefresh={fetchStatus} />
      <main className="main-grid">
        <div className="grid-row grid-row--2col">
          <InsertGL />
          <DR />
        </div>
        <div className="grid-row grid-row--2col">
          <StreamConfig service="ece" label="ECE — Kafka Streams" />
          <StreamConfig service="agg" label="Kafka Streams AGG" />
        </div>
        <div className="grid-row grid-row--1col">
          <ResetConnectors />
        </div>
      </main>
    </div>
  );
}
