export type TextLang = 'json' | 'xml' | 'html' | 'js' | 'css' | 'text';
export type PreviewKind = 'html' | 'image' | 'pdf' | 'audio' | 'video' | 'text' | 'hex';

export interface Classification {
  mime: string;
  charset: string;
  textual: boolean;
  /** Language from the Content-Type, when known. */
  lang: TextLang | null;
  preview: PreviewKind;
  /** Effective mime (sniffed when the declared one is generic). */
  effMime: string;
}

export function parseContentType(ct: string | null | undefined): { mime: string; charset: string } {
  const s = String(ct ?? '');
  const mime = (s.split(';')[0] ?? '').trim().toLowerCase();
  const m = s.match(/;\s*charset\s*=\s*"?([^";\s]+)"?/i);
  return { mime, charset: m?.[1] ? m[1].toLowerCase() : '' };
}

function startsWith(b: Uint8Array, arr: number[], off = 0): boolean {
  if (b.length < off + arr.length) return false;
  for (let i = 0; i < arr.length; i++) if (b[off + i] !== arr[i]) return false;
  return true;
}

export function sniffBinary(b: Uint8Array): string | null {
  if (startsWith(b, [0x89, 0x50, 0x4e, 0x47])) return 'image/png';
  if (startsWith(b, [0xff, 0xd8, 0xff])) return 'image/jpeg';
  if (startsWith(b, [0x47, 0x49, 0x46, 0x38])) return 'image/gif';
  if (startsWith(b, [0x52, 0x49, 0x46, 0x46]) && startsWith(b, [0x57, 0x45, 0x42, 0x50], 8)) return 'image/webp';
  if (startsWith(b, [0x00, 0x00, 0x01, 0x00])) return 'image/x-icon';
  if (startsWith(b, [0x42, 0x4d])) return 'image/bmp';
  if (startsWith(b, [0x25, 0x50, 0x44, 0x46])) return 'application/pdf';
  if (startsWith(b, [0x50, 0x4b, 0x03, 0x04])) return 'application/zip';
  if (startsWith(b, [0x1f, 0x8b])) return 'application/gzip';
  if (startsWith(b, [0x49, 0x44, 0x33]) || startsWith(b, [0xff, 0xfb])) return 'audio/mpeg';
  if (startsWith(b, [0x4f, 0x67, 0x67, 0x53])) return 'audio/ogg';
  if (startsWith(b, [0x66, 0x74, 0x79, 0x70], 4)) return 'video/mp4';
  if (startsWith(b, [0x1a, 0x45, 0xdf, 0xa3])) return 'video/webm';
  return null;
}

export function looksBinary(b: Uint8Array): boolean {
  const n = Math.min(b.length, 8192);
  let ctrl = 0;
  for (let i = 0; i < n; i++) {
    const c = b[i] ?? 0;
    if (c === 0) return true;
    if (c < 9 || (c > 13 && c < 32)) ctrl++;
  }
  return n > 0 && ctrl / n > 0.1;
}

export function textLangFromMime(mime: string): TextLang | null {
  if (!mime) return null;
  if (/[/+]json$/.test(mime) || mime === 'text/json' || /json-seq$/.test(mime)) return 'json';
  if (mime === 'text/html' || mime === 'application/xhtml+xml') return 'html';
  if (/[/+]xml$/.test(mime)) return 'xml';
  if (/javascript|ecmascript/.test(mime)) return 'js';
  if (mime === 'text/css') return 'css';
  if (mime.startsWith('text/') || /x-www-form-urlencoded|yaml|csv|graphql|ndjson|plain|toml|sql|markdown/.test(mime)) return 'text';
  return null;
}

export function sniffTextLang(text: string): TextLang {
  const t = text.replace(/^﻿/, '').trimStart();
  if (/^[[{]/.test(t)) return 'json';
  if (/^<!doctype\s+html|^<html[\s>]|^<head[\s>]|^<body[\s>]/i.test(t)) return 'html';
  if (/^<\?xml|^<[A-Za-z_][\w.:-]*[\s>/]/.test(t)) {
    if (/^<\?xml/i.test(t)) return 'xml';
    return /<\/(div|p|span|a|table|ul|li|body|head|script)>/i.test(t.slice(0, 4000)) ? 'html' : 'xml';
  }
  return 'text';
}

/** Decide how to show a body. */
export function classify(contentType: string | null | undefined, bytes: Uint8Array): Classification {
  const { mime, charset } = parseContentType(contentType);
  const lang = textLangFromMime(mime);
  if (lang) {
    const preview: PreviewKind = mime === 'image/svg+xml' ? 'image' : lang === 'html' ? 'html' : 'text';
    return { mime, charset, textual: true, lang, preview, effMime: mime };
  }
  if (mime.startsWith('image/')) return { mime, charset, textual: false, lang: null, preview: 'image', effMime: mime };
  if (mime === 'application/pdf') return { mime, charset, textual: false, lang: null, preview: 'pdf', effMime: mime };
  if (mime.startsWith('audio/')) return { mime, charset, textual: false, lang: null, preview: 'audio', effMime: mime };
  if (mime.startsWith('video/')) return { mime, charset, textual: false, lang: null, preview: 'video', effMime: mime };
  const sn = sniffBinary(bytes);
  if (sn) {
    const pv: PreviewKind = sn.startsWith('image/') ? 'image' : sn === 'application/pdf' ? 'pdf' : sn.startsWith('audio/') ? 'audio' : sn.startsWith('video/') ? 'video' : 'hex';
    return { mime, charset, textual: false, lang: null, preview: pv, effMime: sn };
  }
  if (looksBinary(bytes)) return { mime, charset, textual: false, lang: null, preview: 'hex', effMime: mime || 'application/octet-stream' };
  return { mime, charset, textual: true, lang: null, preview: 'text', effMime: mime };
}

/** Decodes with the declared charset, falling back to UTF-8 for unknown labels. */
export function decodeText(bytes: Uint8Array, charset?: string): string {
  let dec: TextDecoder;
  try {
    dec = new TextDecoder(charset || 'utf-8');
  } catch {
    dec = new TextDecoder('utf-8');
  }
  return dec.decode(bytes);
}
