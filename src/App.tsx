import React, { useEffect, useState } from 'react';
import { WorkspaceHub } from './components/layout/WorkspaceHub';

export const App: React.FC = () => {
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

  return (
    <WorkspaceHub
      isDark={isDark}
      onToggleTheme={() => setIsDark((prev) => !prev)}
    />
  );
};

export default App;
