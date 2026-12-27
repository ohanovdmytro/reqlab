import { AlertTriangle } from 'lucide-react';
import { useRef } from 'react';
import type { FormDataField, TabState } from '../../../../shared/types.ts';
import { fileStore } from '../../api/files.ts';
import { fmtBytes } from '../../lib/format/units.ts';
import { uid } from '../../lib/ids.ts';
import { selectSecretNames, selectVars } from '../../store/selectors.ts';
import { useApp } from '../../store/store.ts';
import { updateRequest } from '../../store/tabs.ts';
import { Button } from '../../ui/Button.tsx';
import { KVTable } from '../../ui/KVTable.tsx';
import { Select } from '../../ui/Select.tsx';
import { Note } from './Form.tsx';
import { useFilesVersion } from './useFiles.ts';
import s from './FileBody.module.css';

function FileCell({ row, set }: { row: FormDataField; set: (p: Partial<FormDataField>) => void }) {
  useFilesVersion();
  const input = useRef<HTMLInputElement>(null);
  const f = fileStore.get(row.id);
  return (
    <div className={s.cell}>
      <input
        ref={input}
        type="file"
        hidden
        onChange={(e) => {
          const file = e.currentTarget.files?.[0];
          if (!file) return;
          fileStore.set(row.id, file);
          set({ file: { name: file.name, type: file.type || undefined, size: file.size } });
        }}
      />
      <Button size="sm" onClick={() => input.current?.click()}>
        {row.file?.name ? 'Change…' : 'Choose file…'}
      </Button>
      {row.file?.name && (
        <>
          <span className={s.name} title={row.file.name}>
            {row.file.name}
          </span>
          {f ? (
            <span className={s.meta}>{fmtBytes(f.size)}</span>
          ) : (
            <span className={s.need} title="Files are not kept after reload; choose the file again before sending.">
              <AlertTriangle aria-hidden /> re-select
            </span>
          )}
        </>
      )}
    </div>
  );
}

export function FormDataBody({ tab }: { tab: TabState }) {
  const vars = useApp(selectVars);
  const secrets = useApp(selectSecretNames);
  return (
    <>
      <KVTable<FormDataField>
        label="Form fields"
        rows={tab.request.body.formdata}
        makeRow={(p) => ({ id: uid(), key: p.key ?? '', value: p.value ?? '', description: p.description, enabled: true, kind: 'text', file: null })}
        onChange={(formdata) => updateRequest(tab.id, (r) => ({ ...r, body: { ...r.body, formdata } }))}
        description
        vars={vars}
        secrets={secrets}
        extra={{
          header: 'Type',
          width: 96,
          render: (row, set) => (
            <Select
              size="sm"
              variant="ghost"
              label="Field type"
              value={row.kind}
              options={[
                { value: 'text', label: 'Text' },
                { value: 'file', label: 'File' },
              ]}
              onChange={(kind) => set({ kind })}
              className={s.type}
            />
          ),
        }}
        renderValue={(row, set) => (row.kind === 'file' ? <FileCell row={row} set={set} /> : null)}
      />
      <Note>The multipart Content-Type (with its boundary) is generated when sending, unless you set your own. Picked files are kept only for this session.</Note>
    </>
  );
}
