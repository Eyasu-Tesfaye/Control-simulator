import React, { useState } from 'react';
import { LayoutGrid, Maximize2, Menu, Moon, Sun, X } from 'lucide-react';
import type { SimulatorModuleId } from '../../types/simulator';
import { AnalyticalInsightsModule } from '../modules/AnalyticalInsightsModule';
import { SPlaneModule } from '../modules/SPlaneModule';
import { SystemOrderModule } from '../modules/SystemOrderModule';
import { TestInputModule } from '../modules/TestInputModule';
import { TimeResponseModule } from '../modules/TimeResponseModule';

interface NavItem {
  id: SimulatorModuleId;
  label: string;
}

const MODULE_NAV_ITEMS: NavItem[] = [
  { id: 'system-order', label: '1. System Orders' },
  { id: 'test-input', label: '2. Test Signals' },
  { id: 's-plane', label: '3. s-Plane Map' },
  { id: 'time-response', label: '4. Time Response' },
  { id: 'analytical-insights', label: '5. Analytical Metrics' },
];

interface WorkspaceHubProps {
  isDark: boolean;
  onToggleTheme: () => void;
}

export const WorkspaceHub: React.FC<WorkspaceHubProps> = ({
  isDark,
  onToggleTheme,
}) => {
  const [selectedModule, setSelectedModule] =
    useState<SimulatorModuleId>('system-order');
  const [viewMode, setViewMode] = useState<'grid' | 'focus'>('grid');
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);

  const handleSelectModule = (id: SimulatorModuleId) => {
    setSelectedModule(id);
    setIsSidebarOpen(false);
  };

  const renderFocusedModule = () => {
    switch (selectedModule) {
      case 'system-order':
        return <SystemOrderModule isHighlighted className="flex-1" />;
      case 'test-input':
        return <TestInputModule isHighlighted className="flex-1" />;
      case 's-plane':
        return <SPlaneModule isHighlighted className="flex-1" />;
      case 'time-response':
        return <TimeResponseModule isHighlighted className="flex-1" />;
      case 'analytical-insights':
        return <AnalyticalInsightsModule isHighlighted className="flex-1" />;
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900 dark:bg-[#0B0E17] dark:text-slate-100 transition-colors duration-150">
      {/* Top Bar: Sidebar Trigger + Assignment Title + View Mode & Theme Controls */}
      <header className="sticky top-0 z-30 h-14 border-b border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-[#111827]/95 backdrop-blur-sm px-4 lg:px-6 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => setIsSidebarOpen((open) => !open)}
            aria-expanded={isSidebarOpen}
            aria-label="Toggle module sidebar"
            className="inline-flex items-center justify-center p-2 rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 hover:bg-slate-100 dark:bg-slate-800/80 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600"
          >
            <Menu className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => {
              setSelectedModule('system-order');
              setViewMode('grid');
            }}
            className="font-display text-lg font-bold tracking-tight text-slate-900 dark:text-slate-50 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600 rounded"
          >
            ControlLab
          </button>
        </div>

        {/* Assignment Context placed in Header for efficient main workspace */}
        <div className="hidden md:flex items-baseline gap-2.5 min-w-0">
          <h1 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
            Time-Domain Analysis Simulator
          </h1>
          <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">
            ·
          </span>
          <span className="text-xs text-slate-500 dark:text-slate-400 truncate">
            1st-, 2nd-, &amp; 3rd-Order LTI Time-Domain Analysis
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800/80 rounded-md shrink-0">
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                viewMode === 'grid'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-50 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Workspace Grid</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('focus')}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                viewMode === 'focus'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-50 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              <Maximize2 className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Focused Slot</span>
            </button>
          </div>

          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
            className="inline-flex items-center gap-2 px-3 py-1.5 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 hover:bg-slate-100 dark:bg-slate-800/80 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 whitespace-nowrap shrink-0 transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600"
          >
            {isDark ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
            <span>{isDark ? 'Light' : 'Dark'}</span>
          </button>
        </div>
      </header>

      {/* Collapsible Off-Screen Module Sidebar */}
      {isSidebarOpen && (
        <div
          aria-hidden="true"
          onClick={() => setIsSidebarOpen(false)}
          className="fixed inset-0 z-40 bg-slate-950/35 dark:bg-black/55 backdrop-blur-[1px] transition-opacity duration-150"
        />
      )}

      <aside
        aria-label="Simulator module navigation sidebar"
        className={`fixed top-0 left-0 z-50 h-full w-72 bg-white dark:bg-[#111827] border-r border-slate-200 dark:border-slate-800 flex flex-col transition-transform duration-200 ease-out ${
          isSidebarOpen ? 'translate-x-0' : '-translate-x-full pointer-events-none'
        }`}
      >
        <div className="h-14 px-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <span className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
            Workspace Modules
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

        <nav
          aria-label="Simulator workspace modules"
          className="p-3 flex flex-col gap-1 overflow-visible"
        >
          {MODULE_NAV_ITEMS.map((item) => {
            const isActive = item.id === selectedModule;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelectModule(item.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`w-full text-left px-3 py-2.5 text-sm font-medium rounded-md whitespace-nowrap transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600 ${
                  isActive
                    ? 'bg-sky-50 dark:bg-sky-500/10 text-sky-700 dark:text-sky-400'
                    : 'text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800/70'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>
      </aside>

      {/* Main Single-Viewport Workspace */}
      <main className="flex-1 w-full max-w-[1600px] mx-auto px-4 lg:px-6 py-4 flex flex-col">
        {viewMode === 'focus' ? (
          <div className="flex-1 flex flex-col">{renderFocusedModule()}</div>
        ) : (
          <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
            {/* Left Parameter & Signal Column */}
            <div className="lg:col-span-4 flex flex-col gap-4">
              <SystemOrderModule
                isHighlighted={selectedModule === 'system-order'}
                onSelect={() => handleSelectModule('system-order')}
                className="flex-1"
              />
              <TestInputModule
                isHighlighted={selectedModule === 'test-input'}
                onSelect={() => handleSelectModule('test-input')}
                className="flex-1"
              />
            </div>

            {/* Right Visualization & Insights Stage */}
            <div className="lg:col-span-8 flex flex-col gap-4">
              <div className="flex-1 grid grid-cols-1 md:grid-cols-12 gap-4">
                <SPlaneModule
                  isHighlighted={selectedModule === 's-plane'}
                  onSelect={() => handleSelectModule('s-plane')}
                  className="md:col-span-5"
                />
                <TimeResponseModule
                  isHighlighted={selectedModule === 'time-response'}
                  onSelect={() => handleSelectModule('time-response')}
                  className="md:col-span-7"
                />
              </div>

              <AnalyticalInsightsModule
                isHighlighted={selectedModule === 'analytical-insights'}
                onSelect={() => handleSelectModule('analytical-insights')}
              />
            </div>
          </div>
        )}
      </main>
    </div>
  );
};
