import type { ProxySuccess } from '../../../../shared/types.ts';
import { decodeBody } from '../../api/proxy.ts';
import { classify, decodeText, sniffTextLang, type Classification, type TextLang } from '../../lib/bytes/classify.ts';
import { getHeader } from '../../lib/http/resolve.ts';

export interface BodyData {
  bytes: Uint8Array;
  contentType: string;
  cls: Classification;
  /** Decoded text (textual bodies only). */
  text: string | null;
  lang: TextLang | null;
}

const cache = new WeakMap<ProxySuccess, BodyData>();

/** Decodes and classifies a response body once per result object. */
export function bodyData(r: ProxySuccess): BodyData {
  const hit = cache.get(r);
  if (hit) return hit;
  const bytes = decodeBody(r);
  const contentType = getHeader(r.headers, 'content-type') ?? '';
  const cls = classify(contentType, bytes);
  let text: string | null = null;
  let lang: TextLang | null = null;
  if (cls.textual) {
    text = decodeText(bytes, cls.charset);
    lang = cls.lang ?? sniffTextLang(text);
  }
  const d = { bytes, contentType, cls, text, lang };
  cache.set(r, d);
  return d;
}

/** What the Preview view shows for a body ('none': it falls back to formatted text / hex). */
export function previewKind(d: BodyData): 'html' | 'image' | 'pdf' | 'audio' | 'video' | 'none' {
  if (d.cls.textual) return d.lang === 'html' ? 'html' : d.cls.preview === 'image' ? 'image' : 'none';
  const k = d.cls.preview;
  return k === 'image' || k === 'pdf' || k === 'audio' || k === 'video' ? k : 'none';
}

export const LANG_LABEL: Record<TextLang, string> = { json: 'JSON', html: 'HTML', xml: 'XML', js: 'JavaScript', css: 'CSS', text: 'Text' };
