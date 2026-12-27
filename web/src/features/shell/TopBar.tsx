import { ChevronDown, Columns2, Monitor, Moon, PanelLeft, Rows2, Settings2, Sun } from 'lucide-react';
import { selectActiveTab } from '../../store/selectors.ts';
import { updateSettings } from '../../store/settings.ts';
import { getState, openModal, useApp } from '../../store/store.ts';
import { exportWorkspace, importWorkspaceFile, pickFile } from '../../store/io.ts';
import { Button, IconButton } from '../../ui/Button.tsx';
import { MOD } from '../../ui/Kbd.tsx';
import { Menu } from '../../ui/Menu.tsx';
import { EnvPicker } from '../environments/EnvPicker.tsx';
import { useSideFits } from './workArea.ts';
import s from './TopBar.module.css';

const THEME_ICON = { system: <Monitor />, light: <Sun />, dark: <Moon /> };

export function TopBar() {
  const collapsed = useApp((st) => st.settings.sidebarCollapsed);
  const sendMode = useApp((st) => st.settings.sendMode);
  const theme = useApp((st) => st.settings.theme);
  const layout = useApp((st) => st.settings.layout);
  const sideFits = useSideFits();
  const activeId = (): string => selectActiveTab(getState())?.id ?? '';

  return (
    <header className={s.bar}>
      <div className={s.brand}>
        <span className={s.mark} aria-hidden>
          <svg viewBox="0 0 12 12"><path d="M2 3h5M2 6h8M2 9h3" /></svg>
        </span>
        reqlab
      </div>
      <IconButton size="sm" label={collapsed ? 'Show sidebar' : 'Hide sidebar'} shortcut={`${MOD} B`} icon={<PanelLeft />} on={!collapsed} onClick={() => updateSettings({ sidebarCollapsed: !collapsed })} />
      <span className={s.sep} aria-hidden />
      <EnvPicker />
      <span className={s.grow} />
      <Menu
        align="end"
        trigger={
          <Button variant="ghost" size="sm" className={s.mode} aria-label={`Send mode: ${sendMode === 'proxy' ? 'proxy' : 'direct'}`}>
            <span className={sendMode === 'proxy' ? s.dotOk : s.dotWarn} aria-hidden />
            {sendMode === 'proxy' ? 'Proxy' : 'Direct'}
            <ChevronDown aria-hidden />
          </Button>
        }
        items={[
          { type: 'label', text: 'Send requests' },
          { label: sendMode === 'proxy' ? '✓ Through the local proxy' : 'Through the local proxy', onSelect: () => updateSettings({ sendMode: 'proxy' }) },
          { label: sendMode === 'direct' ? '✓ Directly from the browser' : 'Directly from the browser', onSelect: () => updateSettings({ sendMode: 'direct' }) },
          { type: 'note', text: 'Direct mode is subject to CORS and forbidden headers.' },
        ]}
      />
      <Button variant="ghost" size="sm" onClick={() => openModal({ kind: 'curlImport', target: 'new' })}>
        Import cURL
      </Button>
      <Menu
        align="end"
        trigger={
          <Button variant="ghost" size="sm">
            Workspace <ChevronDown aria-hidden />
          </Button>
        }
        items={[
          { label: 'Import cURL…', onSelect: () => openModal({ kind: 'curlImport', target: 'new' }) },
          { label: 'Copy request as cURL…', onSelect: () => openModal({ kind: 'curlExport', tabId: activeId() }) },
          { type: 'sep' },
          { label: 'Export workspace…', onSelect: () => void exportWorkspace(false) },
          { label: 'Export with history…', onSelect: () => void exportWorkspace(true) },
          { label: 'Import workspace…', onSelect: () => pickFile('application/json,.json', (f) => void importWorkspaceFile(f)) },
          { type: 'sep' },
          { label: 'Manage environments…', onSelect: () => openModal({ kind: 'environments' }) },
          { label: 'Keyboard shortcuts', hint: '?', onSelect: () => openModal({ kind: 'shortcuts' }) },
        ]}
      />
      <span className={s.sep} aria-hidden />
      {sideFits ? (
        <IconButton
          size="sm"
          label={layout === 'side' ? 'Layout: side by side (switch to stacked)' : 'Layout: stacked (switch to side by side)'}
          icon={layout === 'side' ? <Columns2 /> : <Rows2 />}
          onClick={() => updateSettings({ layout: layout === 'side' ? 'stacked' : 'side' })}
        />
      ) : (
        <IconButton
          size="sm"
          label={collapsed ? 'Side by side needs a wider window' : 'Side by side needs a wider window — collapse the sidebar'}
          shortcut={collapsed ? undefined : `${MOD} B`}
          icon={<Rows2 />}
          aria-disabled
          className={s.unavailable}
          onClick={(e) => e.preventDefault()}
        />
      )}
      <Menu
        align="end"
        trigger={<IconButton size="sm" label={`Theme: ${theme}`} icon={THEME_ICON[theme]} noTooltip />}
        items={[
          { label: 'System', icon: <Monitor />, hint: theme === 'system' ? '✓' : undefined, onSelect: () => updateSettings({ theme: 'system' }) },
          { label: 'Light', icon: <Sun />, hint: theme === 'light' ? '✓' : undefined, onSelect: () => updateSettings({ theme: 'light' }) },
          { label: 'Dark', icon: <Moon />, hint: theme === 'dark' ? '✓' : undefined, onSelect: () => updateSettings({ theme: 'dark' }) },
        ]}
      />
      <IconButton size="sm" label="Settings" icon={<Settings2 />} onClick={() => openModal({ kind: 'settings' })} />
    </header>
  );
}
