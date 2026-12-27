import type { TabState } from '../../../../shared/types.ts';
import { kvRow } from '../../lib/request/model.ts';
import { selectSecretNames, selectVars } from '../../store/selectors.ts';
import { useApp } from '../../store/store.ts';
import { updateRequest } from '../../store/tabs.ts';
import { KVTable } from '../../ui/KVTable.tsx';
import { Note } from './Form.tsx';

export function UrlencodedBody({ tab }: { tab: TabState }) {
  const vars = useApp(selectVars);
  const secrets = useApp(selectSecretNames);
  return (
    <>
      <KVTable
        label="Form fields"
        rows={tab.request.body.urlencoded}
        makeRow={(p) => ({ ...kvRow(), ...p })}
        onChange={(urlencoded) => updateRequest(tab.id, (r) => ({ ...r, body: { ...r.body, urlencoded } }))}
        description
        vars={vars}
        secrets={secrets}
      />
      <Note>Keys and values are form-encoded when sending (spaces become +).</Note>
    </>
  );
}
