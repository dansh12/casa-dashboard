import React, { useState, useEffect, useCallback } from 'react';
import Header from './components/Header';
import InsertGL from './components/InsertGL';
import DR from './components/DR';
import StreamConfig from './components/StreamConfig';
import ResetConnectors from './components/ResetConnectors';
import DataInsertedToDB from './components/DataInsertedToDB';
import InsertTimesQuery from './components/InsertTimesQuery';
import { getStatus } from './api';

const TABS = [
  { id: 'live-data', label: 'Live Data' },
  { id: 'data-insertion', label: 'Data Insertion' },
  { id: 'env', label: 'ENV' },
  { id: 'reruns', label: 'Reruns' },
  { id: 'data-scripts', label: 'Data Scripts' },
];

function getInitialTheme() {
  const stored = localStorage.getItem('theme');
  if (stored === 'light' || stored === 'dark') return stored;
  return window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
}

const EASTER_EGG_IMAGES = [
  new URL('./assets/eastereggs/makeitmeme_eyRtv.jpeg', import.meta.url).href,
  new URL('./assets/eastereggs/makeitmeme_kJ8oq.jpeg', import.meta.url).href,
  new URL('./assets/eastereggs/makeitmeme_6ZDpC.jpeg', import.meta.url).href,
  new URL('./assets/eastereggs/makeitmeme_AMKTo.jpeg', import.meta.url).href,
  new URL('./assets/eastereggs/makeitmeme_RUXEg.jpeg', import.meta.url).href,
  new URL('./assets/eastereggs/makeitmeme_t2o7j.jpeg', import.meta.url).href,
  new URL('./assets/eastereggs/makeitmeme_vALqb.jpeg', import.meta.url).href,
  new URL('./assets/eastereggs/makeitmeme_yx38P.jpeg', import.meta.url).href,
  new URL('./assets/eastereggs/WhatsApp Image 2025-12-22 at 14.24.16 (2).jpeg', import.meta.url).href,
];

export default function App() {
  const [statuses, setStatuses] = useState([]);
  const [statusError, setStatusError] = useState(null);
  const [activeTab, setActiveTab] = useState('live-data');
  const [theme, setTheme] = useState(getInitialTheme);
  const [eggOpen, setEggOpen] = useState(false);
  const [eggImg, setEggImg] = useState(null);
  const eggIndexRef = React.useRef(0);

  const openEasterEgg = useCallback(() => {
    setEggImg(EASTER_EGG_IMAGES[eggIndexRef.current % EASTER_EGG_IMAGES.length]);
    eggIndexRef.current += 1;
    setEggOpen(true);
  }, []);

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
        {activeTab === 'live-data' && (
          <div className="grid-row grid-row--left">
            <DataInsertedToDB />
          </div>
        )}
        {activeTab === 'data-scripts' && (
          <div className="grid-row grid-row--left">
            <InsertTimesQuery />
          </div>
        )}
      </main>
      <footer className="app-footer">
        <span className="app-footer__egg" onClick={openEasterEgg}>d.a.s have been here</span>
      </footer>

      {eggOpen && (
        <div className="egg-overlay" onClick={() => setEggOpen(false)}>
          <img className="egg-image" src={eggImg} alt="easter egg" />
        </div>
      )}
    </div>
  );
}
