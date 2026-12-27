import { useMemo } from 'react';
import type { TabState } from '../../../../shared/types.ts';
import { resolveRequest } from '../../lib/http/resolve.ts';
import { bulkToRows, rowsToBulk } from '../../lib/request/bulk.ts';
import { kvRow } from '../../lib/request/model.ts';
import { selectSecretNames, selectVars } from '../../store/selectors.ts';
import { patchUi, useApp } from '../../store/store.ts';
import { updateRequest } from '../../store/tabs.ts';
import { Button } from '../../ui/Button.tsx';
import { KVTable } from '../../ui/KVTable.tsx';
import { TextArea } from '../../ui/Input.tsx';
import { AutoHeaders } from './AutoHeaders.tsx';
import { Note, SectionTitle } from './Form.tsx';
import { HEADER_LIST_ID, valueListFor } from './HeaderDatalists.tsx';
import s from './HeadersTab.module.css';

export function HeadersTab({ tab, bulk }: { tab: TabState; bulk: boolean }) {
  const vars = useApp(selectVars);
  const secrets = useApp(selectSecretNames);
  const auto = useMemo(() => resolveRequest(tab.request, vars).autoHeaders, [tab.request, vars]);
  const setHeaders = (headers: TabState['request']['headers']): void => updateRequest(tab.id, (r) => ({ ...r, headers }));
  return (
    <>
      <div className={s.head}>
        <SectionTitle>Headers</SectionTitle>
        {bulk && <span className={s.help}>One “Key: Value” per line. Prefix with // to disable.</span>}
        <Button size="sm" variant="ghost" className={s.toggle} onClick={() => patchUi(tab.id, { headersBulk: !bulk })}>
          {bulk ? 'Table edit' : 'Bulk edit'}
        </Button>
      </div>
      {bulk ? (
        <TextArea
          mono
          key={tab.id}
          className={s.bulk}
          aria-label="Headers, one per line"
          defaultValue={rowsToBulk(tab.request.headers)}
          onChange={(e) => setHeaders(bulkToRows(e.currentTarget.value, tab.request.headers))}
        />
      ) : (
        <KVTable
          label="Request headers"
          rows={tab.request.headers}
          makeRow={(p) => ({ ...kvRow(), ...p })}
          onChange={setHeaders}
          keyPlaceholder="Header"
          keyListId={HEADER_LIST_ID}
          valueListFor={valueListFor}
          description
          vars={vars}
          secrets={secrets}
        />
      )}
      {!bulk && (
        <>
          <SectionTitle>Auto-generated</SectionTitle>
          <AutoHeaders tab={tab} headers={auto} />
          <Note>The proxy also sets Host and Content-Length from the URL and body. A header you add above with the same name replaces an auto-generated one.</Note>
        </>
      )}
    </>
  );
}
