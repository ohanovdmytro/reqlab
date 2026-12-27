import { useApp } from '../../store/store.ts';
import { updateSettings } from '../../store/settings.ts';
import { Resizer } from '../../ui/Resizer.tsx';
import { Toasts } from '../../ui/Toasts.tsx';
import { Sidebar } from '../sidebar/Sidebar.tsx';
import { TabStrip } from '../tabs/TabStrip.tsx';
import { Modals } from '../workspace/Modals.tsx';
import { HeaderDatalists } from '../request/HeaderDatalists.tsx';
import { Panes } from './Panes.tsx';
import { TopBar } from './TopBar.tsx';
import { useShortcuts } from './useShortcuts.ts';
import s from './AppShell.module.css';

const SIDEBAR_MIN = 200;
const SIDEBAR_MAX = 560;

export function AppShell() {
  useShortcuts();
  const width = useApp((st) => st.settings.sidebarWidth);
  const collapsed = useApp((st) => st.settings.sidebarCollapsed);
  const clamp = (w: number): number => Math.round(Math.min(SIDEBAR_MAX, Math.max(SIDEBAR_MIN, w)));
  return (
    <div className={s.app}>
      <TopBar />
      <div className={s.main}>
        <div className={s.sidebarClip} style={{ width: collapsed ? 0 : clamp(width) }} aria-hidden={collapsed || undefined} inert={collapsed || undefined}>
          <div className={s.sidebarInner} style={{ width: clamp(width) }}>
            <Sidebar />
          </div>
        </div>
        {!collapsed && (
          <Resizer
            orientation="vertical"
            label="Resize sidebar"
            value={clamp(width)}
            onDrag={(x) => updateSettings({ sidebarWidth: clamp(x) })}
            onNudge={(d) => updateSettings({ sidebarWidth: clamp(width + d) })}
            onDoubleClick={() => updateSettings({ sidebarCollapsed: true })}
          />
        )}
        <section className={s.work} aria-label="Requests">
          <TabStrip />
          <Panes />
        </section>
      </div>
      <Modals />
      <Toasts />
      <HeaderDatalists />
    </div>
  );
}
