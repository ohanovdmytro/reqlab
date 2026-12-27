import { AlertTriangle, FileUp } from 'lucide-react';
import { useRef, useState } from 'react';
import type { TabState } from '../../../../shared/types.ts';
import { binaryKey, fileStore } from '../../api/files.ts';
import { fmtBytes } from '../../lib/format/units.ts';
import { updateRequest } from '../../store/tabs.ts';
import { Button } from '../../ui/Button.tsx';
import { cx } from '../../ui/cx.ts';
import { Note } from './Form.tsx';
import { useFilesVersion } from './useFiles.ts';
import s from './FileBody.module.css';

export function BinaryBody({ tab }: { tab: TabState }) {
  useFilesVersion();
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const key = binaryKey(tab.id);
  const ref = tab.request.body.binary;
  const file = fileStore.get(key);
  const pick = (f: File): void => {
    fileStore.set(key, f);
    updateRequest(tab.id, (r) => ({ ...r, body: { ...r.body, binary: { name: f.name, type: f.type || undefined, size: f.size } } }));
  };
  return (
    <>
      <div
        className={cx(s.drop, over && s.over)}
        onDragOver={(e) => {
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setOver(false);
          const f = e.dataTransfer.files[0];
          if (f) pick(f);
        }}
      >
        <FileUp className={s.dropIcon} aria-hidden />
        {ref?.name ? (
          <div className={s.dropInfo}>
            <span className={s.name}>{ref.name}</span>
            {file ? (
              <span className={s.meta}>
                {fmtBytes(file.size)}
                {ref.type ? ` · ${ref.type}` : ''}
              </span>
            ) : (
              <span className={s.need}>
                <AlertTriangle aria-hidden /> File not loaded — select it again (files are not kept after reload).
              </span>
            )}
          </div>
        ) : (
          <div className={s.dropInfo}>
            <span>Drop a file here, or choose one.</span>
            <span className={s.meta}>Its bytes are sent as the body, unchanged.</span>
          </div>
        )}
        <div className={s.dropActions}>
          <Button size="sm" onClick={() => input.current?.click()}>
            {ref?.name ? 'Choose another…' : 'Choose file…'}
          </Button>
          {ref?.name && (
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                fileStore.delete(key);
                updateRequest(tab.id, (r) => ({ ...r, body: { ...r.body, binary: null } }));
              }}
            >
              Clear
            </Button>
          )}
        </div>
        <input
          ref={input}
          type="file"
          hidden
          onChange={(e) => {
            const f = e.currentTarget.files?.[0];
            if (f) pick(f);
          }}
        />
      </div>
      <Note>Content-Type defaults to the file's type (or application/octet-stream); override it in Headers.</Note>
    </>
  );
}
