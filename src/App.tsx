import React, { useEffect, useState } from 'react';
import { Menu, Moon, Sun, X } from 'lucide-react';
import { FirstOrderModule } from './modules/eyasu/FirstOrderModule';
import { SecondOrderModule } from './modules/eyasu/SecondOrderModule';
import { ThirdOrderModule } from './modules/abenezer/ThirdOrderModule';

type OrderTabId = 'first' | 'second' | 'third';

interface OrderTab {
  id: OrderTabId;
  shortLabel: string;
  sidebarLabel: string;
}

const ORDER_TABS: OrderTab[] = [
  {
    id: 'first',
    shortLabel: '1st Order',
    sidebarLabel: '1. First-Order LTI',
  },
  {
    id: 'second',
    shortLabel: '2nd Order',
    sidebarLabel: '2. Second-Order LTI',
  },
  {
    id: 'third',
    shortLabel: '3rd Order',
    sidebarLabel: '3. Third-Order LTI',
  },
];

export const App: React.FC = () => {
  const [activeOrder, setActiveOrder] = useState<OrderTabId>('first');
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [isDark, setIsDark] = useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      const saved = window.localStorage.getItem('controllab-theme');
      if (saved === 'dark') return true;
      if (saved === 'light') return false;
    }
    return false;
  });

  useEffect(() => {
    const root = document.documentElement;
    if (isDark) {
      root.classList.add('dark');
      window.localStorage.setItem('controllab-theme', 'dark');
    } else {
      root.classList.remove('dark');
      window.localStorage.setItem('controllab-theme', 'light');
    }
  }, [isDark]);

  const handleSelectOrder = (id: OrderTabId) => {
    setActiveOrder(id);
    setIsSidebarOpen(false);
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900 dark:bg-[#0B0E17] dark:text-slate-100 transition-colors duration-150">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 h-14 border-b border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-[#111827]/95 backdrop-blur-sm px-2.5 sm:px-4 lg:px-6 flex items-center justify-between gap-2 sm:gap-4">
        <div className="flex items-center gap-2 sm:gap-3 min-w-0">
          <button
            type="button"
            onClick={() => setIsSidebarOpen((open) => !open)}
            aria-expanded={isSidebarOpen}
            aria-label="Toggle order module sidebar"
            className="inline-flex items-center justify-center p-1.5 sm:p-2 rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 hover:bg-slate-100 dark:bg-slate-800/80 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600 shrink-0"
          >
            <Menu className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setActiveOrder('first')}
            className="font-display text-base sm:text-lg font-bold tracking-tight text-slate-900 dark:text-slate-50 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600 rounded"
          >
            ControlLab
          </button>
        </div>

        <div className="hidden lg:flex items-baseline gap-2.5 min-w-0">
          <h1 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
            Time-Domain Analysis Simulator
          </h1>
          <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">
            ·
          </span>
          <span className="text-xs text-slate-500 dark:text-slate-400 truncate">
            1st-, 2nd-, &amp; 3rd-Order LTI Systems
          </span>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <div className="flex items-center gap-0.5 sm:gap-1 p-0.5 sm:p-1 bg-slate-100 dark:bg-slate-800/80 rounded-md shrink-0">
            {ORDER_TABS.map((tab) => {
              const active = activeOrder === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => handleSelectOrder(tab.id)}
                  className={`px-1.5 sm:px-2.5 py-1 text-[11px] sm:text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-50 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  {tab.shortLabel}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => setIsDark((d) => !d)}
            aria-label={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
            className="inline-flex items-center gap-2 px-2 sm:px-3 py-1.5 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 hover:bg-slate-100 dark:bg-slate-800/80 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 whitespace-nowrap shrink-0 transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600"
          >
            {isDark ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
            <span className="hidden sm:inline">{isDark ? 'Light' : 'Dark'}</span>
          </button>
        </div>
      </header>

      {/* Collapsible Off-Screen Sidebar */}
      {isSidebarOpen && (
        <div
          aria-hidden="true"
          onClick={() => setIsSidebarOpen(false)}
          className="fixed inset-0 z-40 bg-slate-950/35 dark:bg-black/55 backdrop-blur-[1px] transition-opacity duration-150"
        />
      )}

      <aside
        aria-label="Order modules sidebar"
        className={`fixed top-0 left-0 z-50 h-full w-72 bg-white dark:bg-[#111827] border-r border-slate-200 dark:border-slate-800 flex flex-col transition-transform duration-200 ease-out ${
          isSidebarOpen ? 'translate-x-0' : '-translate-x-full pointer-events-none'
        }`}
      >
        <div className="h-14 px-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <span className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
            Order Modules
          </span>
          <button
            type="button"
            onClick={() => setIsSidebarOpen(false)}
            aria-label="Close sidebar"
            className="p-1.5 rounded-md text-slate-500 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <nav aria-label="LTI order modules" className="p-3 flex flex-col gap-1 overflow-visible">
          {ORDER_TABS.map((tab) => {
            const isActive = tab.id === activeOrder;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => handleSelectOrder(tab.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`w-full text-left px-3 py-2.5 rounded-md transition-colors duration-150 whitespace-nowrap ${
                  isActive
                    ? 'bg-sky-50 dark:bg-sky-500/10 text-sky-700 dark:text-sky-400'
                    : 'text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800/70'
                }`}
              >
                <span className="text-sm font-medium">{tab.sidebarLabel}</span>
              </button>
            );
          })}
        </nav>
      </aside>

      {/* Active Order Module */}
      <main className="flex-1 w-full max-w-[1600px] mx-auto px-4 lg:px-6 py-4 flex flex-col">
        {activeOrder === 'first' && <FirstOrderModule />}
        {activeOrder === 'second' && <SecondOrderModule />}
        {activeOrder === 'third' && <ThirdOrderModule />}
      </main>
    </div>
  );
};

export default App;
