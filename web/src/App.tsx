import { useEffect } from 'react';
import { AppShell } from './features/shell/AppShell.tsx';
import { BootScreen } from './features/shell/BootScreen.tsx';
import { useTheme } from './features/shell/useTheme.ts';
import { boot } from './store/boot.ts';
import { startPersistence } from './store/persist.ts';
import { useApp } from './store/store.ts';
import { ErrorBoundary } from './ui/ErrorBoundary.tsx';
import { TooltipProvider } from './ui/Tooltip.tsx';

export function App() {
  const status = useApp((s) => s.status);
  useTheme();
  useEffect(() => {
    void boot();
  }, []);
  useEffect(() => (status === 'ready' ? startPersistence() : undefined), [status]);
  return (
    <ErrorBoundary>
      <TooltipProvider>{status === 'ready' ? <AppShell /> : <BootScreen />}</TooltipProvider>
    </ErrorBoundary>
  );
}
