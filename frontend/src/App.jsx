import React, { useState, useEffect, useCallback } from 'react';
import Header from './components/Header';
import InsertGL from './components/InsertGL';
import DR from './components/DR';
import StreamConfig from './components/StreamConfig';
import ResetConnectors from './components/ResetConnectors';
import { getStatus } from './api';

const TABS = [
  { id: 'data-insertion', label: 'Data Insertion' },
  { id: 'env', label: 'ENV' },
  { id: 'reruns', label: 'Reruns' },
];

function getInitialTheme() {
  const stored = localStorage.getItem('theme');
  if (stored === 'light' || stored === 'dark') return stored;
  return window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
}

export default function App() {
  const [statuses, setStatuses] = useState([]);
  const [statusError, setStatusError] = useState(null);
  const [activeTab, setActiveTab] = useState('data-insertion');
  const [theme, setTheme] = useState(getInitialTheme);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem('theme', theme);
  }, [theme]);

  const toggleTheme = useCallback(() => {
    setTheme(t => (t === 'dark' ? 'light' : 'dark'));
  }, []);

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
      <Header statuses={statuses} statusError={statusError} onRefresh={fetchStatus} theme={theme} onToggleTheme={toggleTheme} />
      <nav className="tab-nav">
        <div className="tab-nav__inner">
          {TABS.map(tab => (
            <button
              key={tab.id}
              className={`tab-nav__tab${activeTab === tab.id ? ' tab-nav__tab--active' : ''}`}
              onClick={() => setActiveTab(tab.id)}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </nav>
      <main className="main-grid">
        {activeTab === 'data-insertion' && (
          <div className="grid-row grid-row--2col">
            <InsertGL />
            <DR />
          </div>
        )}
        {activeTab === 'env' && (
          <div className="grid-row grid-row--2col">
            <StreamConfig service="ece" label="ECE — Kafka Streams" />
            <StreamConfig service="agg" label="Kafka Streams AGG" />
          </div>
        )}
        {activeTab === 'reruns' && (
          <div className="grid-row grid-row--1col">
            <ResetConnectors />
          </div>
        )}
      </main>
    </div>
  );
}
