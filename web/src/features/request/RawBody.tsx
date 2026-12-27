import { useEffect, useState, type ReactNode } from 'react';
import type { RawLanguage, TabState } from '../../../../shared/types.ts';
import { prettyMarkup } from '../../lib/format/markup.ts';
import { JsonSyntaxError, posToLineCol, prettyJson, validateJsonBody } from '../../lib/json/format.ts';
import { VAR_RE_SRC } from '../../lib/vars/vars.ts';
import { selectVars } from '../../store/selectors.ts';
import { useApp } from '../../store/store.ts';
import { updateRequest } from '../../store/tabs.ts';
import { toast, toastError } from '../../store/toasts.ts';
import { Button } from '../../ui/Button.tsx';
import { CodeEditor } from '../../ui/code/CodeEditor.tsx';
import { Select } from '../../ui/Select.tsx';
import { Validity, type ValidityState } from './Validity.tsx';
import s from './BodyTab.module.css';

const LANGS: { value: RawLanguage; label: string }[] = [
  { value: 'json', label: 'JSON' },
  { value: 'text', label: 'Text' },
  { value: 'xml', label: 'XML' },
  { value: 'html', label: 'HTML' },
  { value: 'javascript', label: 'JavaScript' },
];

function validate(text: string, lang: RawLanguage): ValidityState {
  if (!text.trim()) return null;
  if (lang === 'json') {
    const e = validateJsonBody(text);
    return e ? { ok: false, text: `Line ${e.line}, col ${e.col}: ${e.message}` } : { ok: true, text: 'Valid JSON' };
  }
  if (lang === 'xml' && typeof DOMParser !== 'undefined') {
    const doc = new DOMParser().parseFromString(text.replace(new RegExp(VAR_RE_SRC, 'g'), 'x'), 'application/xml');
    const pe = doc.getElementsByTagName('parsererror')[0];
    return pe ? { ok: false, text: (pe.textContent ?? 'XML parse error').split('\n')[0]!.slice(0, 160) } : { ok: true, text: 'Well-formed XML' };
  }
  return null;
}

export function RawBody({ tab, modePicker }: { tab: TabState; modePicker: ReactNode }) {
  const vars = useApp(selectVars);
  const { language, text } = tab.request.body.raw;
  const [valid, setValid] = useState<ValidityState>(null);
  useEffect(() => {
    const t = setTimeout(() => setValid(validate(text, language)), 200);
    return () => clearTimeout(t);
  }, [text, language]);
  const setRaw = (p: Partial<{ language: RawLanguage; text: string }>): void =>
    updateRequest(tab.id, (r) => ({ ...r, body: { ...r.body, raw: { ...r.body.raw, ...p } } }));
  const beautify = (): void => {
    if (!text.trim()) return;
    try {
      if (language === 'json') setRaw({ text: prettyJson(text, true) });
      else if (language === 'xml' || language === 'html') setRaw({ text: prettyMarkup(text, language === 'html') });
      else toast('Beautify supports JSON, XML and HTML');
    } catch (e) {
      const lc = e instanceof JsonSyntaxError ? posToLineCol(text, e.pos) : null;
      toastError(`Cannot beautify: ${e instanceof Error ? e.message : String(e)}${lc ? ` (line ${lc.line}, col ${lc.col})` : ''}`);
    }
  };
  return (
    <>
      <div className={s.toolbar}>
        {modePicker}
        <Select size="sm" label="Raw body language" value={language} options={LANGS} onChange={(l) => setRaw({ language: l })} />
        <Button size="sm" onClick={beautify} disabled={language === 'text' || language === 'javascript'}>
          Beautify
        </Button>
        <span className={s.grow} />
        <Validity state={valid} />
      </div>
      <div className={s.editorArea}>
        <CodeEditor
          stateKey={`${tab.id}:raw`}
          value={text}
          onChange={(v) => setRaw({ text: v })}
          lang={language}
          vars={vars}
          label="Raw body"
          placeholder={language === 'json' ? '{ "key": "value" }' : ''}
        />
      </div>
    </>
  );
}
