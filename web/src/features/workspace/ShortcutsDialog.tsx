import { Button } from '../../ui/Button.tsx';
import { Dialog } from '../../ui/Dialog.tsx';
import { Kbd, MOD } from '../../ui/Kbd.tsx';
import s from './Forms.module.css';

const ROWS: [string, string][] = [
  [`${MOD} Enter`, 'Send the request'],
  ['Enter (in URL)', 'Send the request'],
  [`${MOD} S`, 'Save to a collection'],
  [`${MOD} ⇧ S`, 'Save as…'],
  ['Alt N', 'New tab'],
  ['Alt W', 'Close tab'],
  ['Alt 1…9', 'Switch to tab'],
  ['Alt L', 'Focus the URL bar'],
  [`${MOD} B`, 'Toggle sidebar'],
  [`${MOD} F`, 'Find in the response (when focused) or editor'],
  ['Enter / ⇧ Enter', 'Next / previous match'],
  ['F2', 'Rename the focused tab, collection or request'],
  ['← → / ↑ ↓', 'Move between tabs / sidebar rows'],
  ['Esc then Tab', 'Move focus out of an editor'],
  ['?', 'This list'],
];

export function ShortcutsDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange} title="Keyboard shortcuts" footer={<Button variant="primary" onClick={() => onOpenChange(false)}>Close</Button>}>
      <div className={s.keys}>
        {ROWS.map(([k, d]) => (
          <div key={k} style={{ display: 'contents' }}>
            <Kbd>{k}</Kbd>
            <span>{d}</span>
          </div>
        ))}
      </div>
    </Dialog>
  );
}
