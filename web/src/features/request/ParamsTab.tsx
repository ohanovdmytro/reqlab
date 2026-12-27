import type { TabState } from '../../../../shared/types.ts';
import { kvRow } from '../../lib/request/model.ts';
import { setUrlQuery } from '../../lib/url/url.ts';
import { selectSecretNames, selectVars } from '../../store/selectors.ts';
import { useApp } from '../../store/store.ts';
import { updateRequest } from '../../store/tabs.ts';
import { KVTable } from '../../ui/KVTable.tsx';
import { Note } from './Form.tsx';

export function ParamsTab({ tab }: { tab: TabState }) {
  const vars = useApp(selectVars);
  const secrets = useApp(selectSecretNames);
  return (
    <>
      <KVTable
        label="Query parameters"
        rows={tab.request.params}
        makeRow={(p) => ({ ...kvRow(), ...p })}
        onChange={(params) => updateRequest(tab.id, (r) => ({ ...r, params, url: setUrlQuery(r.url, params) }))}
        description
        vars={vars}
        secrets={secrets}
      />
      <Note>Query parameters stay in sync with the URL. Values are sent exactly as typed — percent-encode reserved characters yourself (e.g. %26 for &amp;).</Note>
    </>
  );
}
