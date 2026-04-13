import React, { useState, useEffect, useCallback } from 'react';
import Header from './components/Header';
import InsertGL from './components/InsertGL';
import DR from './components/DR';
import StreamConfig from './components/StreamConfig';
import ResetConnectors from './components/ResetConnectors';
import LiveDataSection from './components/LiveDataSection';
import InsertTimesQuery from './components/InsertTimesQuery';
import UpdateOracle from './components/UpdateOracle';
import { getStatus } from './api';
import { cacheGet, cacheSet } from './cache';

const TABS = [
  {
    id: 'live-data',
    label: 'Live Data',
    icon: '◉',
    color: '#3b82f6',
    iconBg: 'rgba(59,130,246,0.14)',
    description: 'Monitor incoming data and DB sync status',
  },
  {
    id: 'data-insertion',
    label: 'Data Insertion',
    icon: '⬆',
    color: '#8b5cf6',
    iconBg: 'rgba(139,92,246,0.14)',
    description: 'Trigger GL and DR data insertion jobs',
  },
  {
    id: 'env',
    label: 'Variables',
    icon: '⚙',
    color: '#f59e0b',
    iconBg: 'rgba(245,158,11,0.14)',
    description: 'Manage Kafka Streams configuration variables',
  },
  {
    id: 'reruns',
    label: 'Automations',
    icon: '↺',
    color: '#ef4444',
    iconBg: 'rgba(239,68,68,0.14)',
    description: 'Reset site connectors and infrastructure',
  },
  {
    id: 'data-scripts',
    label: 'Data Scripts',
    icon: '▶',
    color: '#10b981',
    iconBg: 'rgba(16,185,129,0.14)',
    description: 'Query insert times and data diagnostics',
  },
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
  const [statuses, setStatuses] = useState(() => cacheGet('service-statuses') ?? []);
  const [statusError, setStatusError] = useState(null);
  const [activeTab, setActiveTab] = useState(() => cacheGet('active-tab') ?? 'live-data');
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
      cacheSet('service-statuses', data);
      setStatusError(null);
    } catch (e) {
      setStatusError(e.message);
    }
  }, []);

  const handleTabChange = useCallback((tab) => {
    setActiveTab(tab);
    cacheSet('active-tab', tab);
  }, []);

  useEffect(() => {
    fetchStatus();
    const interval = setInterval(fetchStatus, 15000);
    return () => clearInterval(interval);
  }, [fetchStatus]);

  const activeTabDef = TABS.find(t => t.id === activeTab) ?? TABS[0];

  return (
    <div className="app">
      <Header statuses={statuses} statusError={statusError} onRefresh={fetchStatus} theme={theme} onToggleTheme={toggleTheme} />

      <nav className="nav-cards">
        {TABS.map(tab => (
          <button
            key={tab.id}
            className={`nav-card${activeTab === tab.id ? ' nav-card--active' : ''}`}
            style={{ '--accent': tab.color }}
            onClick={() => handleTabChange(tab.id)}
          >
            <span
              className="nav-card__icon"
              style={{ background: tab.iconBg, color: tab.color }}
            >
              {tab.icon}
            </span>
            <span className="nav-card__label">{tab.label}</span>
          </button>
        ))}
      </nav>

      <main className="main-grid">
        <div className="section-bar">
          <div
            className="section-bar__icon-wrap"
            style={{ background: activeTabDef.iconBg }}
          >
            <span style={{ fontSize: 22, color: activeTabDef.color }}>{activeTabDef.icon}</span>
          </div>
          <div className="section-bar__text">
            <h1 className="section-bar__title" style={{ color: 'var(--text-primary)' }}>
              {activeTabDef.label}
            </h1>
            <p className="section-bar__desc">{activeTabDef.description}</p>
          </div>
        </div>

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
            <LiveDataSection />
          </div>
        )}
        {activeTab === 'data-scripts' && (
          <div className="grid-row grid-row--left">
            <InsertTimesQuery />
            <UpdateOracle />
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
