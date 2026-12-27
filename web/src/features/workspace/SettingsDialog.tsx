import { confirmDialog } from '../../store/dialogs.ts';
import { clearHistory } from '../../store/history.ts';
import { exportWorkspace, importWorkspaceFile, pickFile, resetWorkspace } from '../../store/io.ts';
import { updateSettings } from '../../store/settings.ts';
import { useApp } from '../../store/store.ts';
import { Button } from '../../ui/Button.tsx';
import { Dialog } from '../../ui/Dialog.tsx';
import { Input } from '../../ui/Input.tsx';
import { RadioCards } from '../../ui/RadioCards.tsx';
import { Segmented } from '../../ui/Segmented.tsx';
import { Select } from '../../ui/Select.tsx';
import { SectionTitle } from '../request/Form.tsx';
import s from './Forms.module.css';

export function SettingsDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const st = useApp((x) => x.settings);
  return (
    <Dialog open={open} onOpenChange={onOpenChange} title="Settings" size="medium" initialFocus="title" footer={<Button variant="primary" onClick={() => onOpenChange(false)}>Done</Button>}>
      <section className={s.section} aria-label="Send mode">
        <SectionTitle>Send mode</SectionTitle>
        <RadioCards
          label="Send mode"
          value={st.sendMode}
          onChange={(sendMode) => updateSettings({ sendMode })}
          options={[
            { value: 'proxy', title: 'Proxy (recommended)', description: 'Requests go through the local reqlab server. No CORS limits, any header can be set, full redirect chain, cookies and wire sizes.' },
            { value: 'direct', title: 'Direct (browser fetch)', description: 'The page calls fetch() itself. Subject to CORS; the browser drops or overrides forbidden headers, hides Set-Cookie and redirect details, and always validates TLS.' },
          ]}
        />
      </section>
      <section className={s.section} aria-label="Appearance">
        <SectionTitle>Appearance</SectionTitle>
        <div className={s.formGrid}>
          <span>Theme</span>
          <Select label="Theme" value={st.theme} onChange={(theme) => updateSettings({ theme })} options={[{ value: 'system', label: 'Follow OS' }, { value: 'light', label: 'Light' }, { value: 'dark', label: 'Dark' }]} className={s.select} />
          <span>Layout</span>
          <div>
            <Segmented label="Layout" value={st.layout} onChange={(layout) => updateSettings({ layout })} options={[{ value: 'stacked', label: 'Stacked' }, { value: 'side', label: 'Side by side' }]} />
          </div>
        </div>
      </section>
      <section className={s.section} aria-label="History">
        <SectionTitle>History</SectionTitle>
        <div className={s.formGrid}>
          <label htmlFor="set-hlimit">Keep entries</label>
          <Input id="set-hlimit" type="number" min={1} max={100000} defaultValue={st.historyLimit} mono onBlur={(e) => { const n = Math.round(Number(e.currentTarget.value)); if (n >= 1) updateSettings({ historyLimit: n }); }} style={{ width: 140 }} />
          <label htmlFor="set-hbody">Store bodies up to</label>
          <div className={s.row}>
            <Input id="set-hbody" type="number" min={0} max={50} step={0.5} defaultValue={Math.round((st.historyMaxBodyBytes / 1048576) * 100) / 100} mono onBlur={(e) => { const n = Number(e.currentTarget.value); if (n >= 0) updateSettings({ historyMaxBodyBytes: Math.round(n * 1048576) }); }} style={{ width: 140 }} />
            <span className={s.note}>MB — larger responses keep only their headers.</span>
          </div>
        </div>
      </section>
      <section className={s.section} aria-label="Data">
        <SectionTitle>Data</SectionTitle>
        <div className={s.actions}>
          <Button size="sm" onClick={() => void exportWorkspace(false)}>Export workspace…</Button>
          <Button size="sm" onClick={() => void exportWorkspace(true)}>Export with history…</Button>
          <Button size="sm" onClick={() => pickFile('application/json,.json', (f) => void importWorkspaceFile(f))}>Import workspace…</Button>
          <Button size="sm" onClick={async () => { const ok = await confirmDialog({ title: 'Clear history?', message: 'Remove every history entry?', okLabel: 'Clear history', danger: true }); if (ok === true) await clearHistory(); }}>Clear history…</Button>
        </div>
        <div className={s.danger}>
          <span className={s.dangerText}>Delete all collections, environments and history stored by this server.</span>
          <Button size="sm" variant="danger" onClick={() => void resetWorkspace()}>
            Reset everything…
          </Button>
        </div>
      </section>
    </Dialog>
  );
}
