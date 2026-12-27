import { css } from '@codemirror/lang-css';
import { html } from '@codemirror/lang-html';
import { javascript } from '@codemirror/lang-javascript';
import { json } from '@codemirror/lang-json';
import { xml } from '@codemirror/lang-xml';
import type { Extension } from '@codemirror/state';
import { graphqlLanguage } from './graphql.ts';

export type CodeLang = 'json' | 'xml' | 'html' | 'javascript' | 'js' | 'css' | 'graphql' | 'text';

const cache = new Map<CodeLang, Extension>();

export function languageFor(lang: CodeLang): Extension {
  let ext = cache.get(lang);
  if (ext) return ext;
  switch (lang) {
    case 'json': ext = json(); break;
    case 'xml': ext = xml(); break;
    case 'html': ext = html({ autoCloseTags: false }); break;
    case 'javascript':
    case 'js': ext = javascript(); break;
    case 'css': ext = css(); break;
    case 'graphql': ext = graphqlLanguage; break;
    default: ext = [];
  }
  cache.set(lang, ext);
  return ext;
}
