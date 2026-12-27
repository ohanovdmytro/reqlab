import type { BodyMode, TabState } from '../../../../shared/types.ts';
import { updateRequest } from '../../store/tabs.ts';
import { Segmented } from '../../ui/Segmented.tsx';
import { BinaryBody } from './BinaryBody.tsx';
import { FormDataBody } from './FormDataBody.tsx';
import { GraphqlBody } from './GraphqlBody.tsx';
import { Note } from './Form.tsx';
import { RawBody } from './RawBody.tsx';
import { UrlencodedBody } from './UrlencodedBody.tsx';
import s from './BodyTab.module.css';

const MODES: { value: BodyMode; label: string }[] = [
  { value: 'none', label: 'None' },
  { value: 'raw', label: 'Raw' },
  { value: 'formdata', label: 'Form data' },
  { value: 'urlencoded', label: 'URL-encoded' },
  { value: 'binary', label: 'Binary' },
  { value: 'graphql', label: 'GraphQL' },
];

export function BodyTab({ tab }: { tab: TabState }) {
  const mode = tab.request.body.mode;
  const modePicker = <Segmented label="Body type" value={mode} options={MODES} onChange={(m) => updateRequest(tab.id, (r) => ({ ...r, body: { ...r.body, mode: m } }))} />;
  switch (mode) {
    case 'raw':
      return <RawBody tab={tab} modePicker={modePicker} />;
    case 'graphql':
      return <GraphqlBody tab={tab} modePicker={modePicker} />;
    default:
      return (
        <>
          <div className={s.toolbar}>{modePicker}</div>
          {mode === 'none' && <Note>This request has no body.</Note>}
          {mode === 'formdata' && <FormDataBody tab={tab} />}
          {mode === 'urlencoded' && <UrlencodedBody tab={tab} />}
          {mode === 'binary' && <BinaryBody tab={tab} />}
        </>
      );
  }
}
