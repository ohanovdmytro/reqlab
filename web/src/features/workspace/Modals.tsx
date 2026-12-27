import { closeModal, useApp } from '../../store/store.ts';
import { EnvironmentsDialog } from '../environments/EnvironmentsDialog.tsx';
import { CurlExportDialog } from './CurlExportDialog.tsx';
import { CurlImportDialog } from './CurlImportDialog.tsx';
import { DialogHost } from './DialogHost.tsx';
import { SaveDialog } from './SaveDialog.tsx';
import { SettingsDialog } from './SettingsDialog.tsx';
import { ShortcutsDialog } from './ShortcutsDialog.tsx';

/** Renders the single open app dialog plus the confirm/prompt host. */
export function Modals() {
  const m = useApp((st) => st.modal);
  const onOpenChange = (o: boolean): void => {
    if (!o) closeModal();
  };
  return (
    <>
      <SettingsDialog open={m.kind === 'settings'} onOpenChange={onOpenChange} />
      <ShortcutsDialog open={m.kind === 'shortcuts'} onOpenChange={onOpenChange} />
      <EnvironmentsDialog open={m.kind === 'environments'} onOpenChange={onOpenChange} selectId={m.kind === 'environments' ? (m.selectId ?? null) : null} />
      {m.kind === 'curlImport' && <CurlImportDialog target={m.target} onClose={closeModal} />}
      {m.kind === 'curlExport' && <CurlExportDialog tabId={m.tabId} onClose={closeModal} />}
      {m.kind === 'save' && <SaveDialog tabId={m.tabId} saveAs={m.saveAs} onClose={closeModal} />}
      <DialogHost />
    </>
  );
}
