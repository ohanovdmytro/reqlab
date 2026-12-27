import { useEffect, useState, type ReactNode } from 'react';
import type { TabState } from '../../../../shared/types.ts';
import { prettyJson, validateJsonBody } from '../../lib/json/format.ts';
import { selectVars } from '../../store/selectors.ts';
import { useApp } from '../../store/store.ts';
import { updateRequest } from '../../store/tabs.ts';
import { toastError } from '../../store/toasts.ts';
import { Button } from '../../ui/Button.tsx';
import { CodeEditor } from '../../ui/code/CodeEditor.tsx';
import { Validity, type ValidityState } from './Validity.tsx';
import s from './BodyTab.module.css';

function check(src: string): ValidityState {
  if (!src.trim()) return null;
  const e = validateJsonBody(src);
  if (e) return { ok: false, text: `Line ${e.line}: ${e.message}` };
  if (!/^\s*(\{|\{\{)/.test(src)) return { ok: false, text: 'Variables must be a JSON object' };
  return { ok: true, text: 'Valid' };
}

export function GraphqlBody({ tab, modePicker }: { tab: TabState; modePicker: ReactNode }) {
  const vars = useApp(selectVars);
  const { query, variables } = tab.request.body.graphql;
  const [valid, setValid] = useState<ValidityState>(null);
  useEffect(() => {
    const t = setTimeout(() => setValid(check(variables)), 200);
    return () => clearTimeout(t);
  }, [variables]);
  const set = (p: Partial<{ query: string; variables: string }>): void =>
    updateRequest(tab.id, (r) => ({ ...r, body: { ...r.body, graphql: { ...r.body.graphql, ...p } } }));
  return (
    <>
      <div className={s.toolbar}>{modePicker}</div>
      <div className={s.gql}>
        <div className={s.gqlCol}>
          <div className={s.gqlHead}>
            <span className="caps">Query</span>
          </div>
          <CodeEditor stateKey={`${tab.id}:gql-q`} value={query} onChange={(v) => set({ query: v })} lang="graphql" vars={vars} label="GraphQL query" placeholder="query { … }" />
        </div>
        <div className={s.gqlCol}>
          <div className={s.gqlHead}>
            <span className="caps">Variables</span>
            <span className={s.grow} />
            <Validity state={valid} />
            <Button
              size="sm"
              onClick={() => {
                if (!variables.trim()) return;
                try {
                  set({ variables: prettyJson(variables, true) });
                } catch (e) {
                  toastError(`Cannot beautify: ${e instanceof Error ? e.message : String(e)}`);
                }
              }}
            >
              Beautify
            </Button>
          </div>
          <CodeEditor stateKey={`${tab.id}:gql-v`} value={variables} onChange={(v) => set({ variables: v })} lang="json" vars={vars} label="GraphQL variables" placeholder='{ "id": 1 }' />
        </div>
      </div>
      <p className={s.footer}>Sent as application/json: {'{"query": …, "variables": …}'}. Variables are inserted verbatim, so large numbers keep their exact digits.</p>
    </>
  );
}
