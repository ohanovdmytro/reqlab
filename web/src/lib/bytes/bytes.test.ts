import { describe, expect, it } from 'vitest';
import { b64DecodeUtf8, b64EncodeUtf8, b64ToBytes, bytesToB64, encodeMeta, utf8Encode } from './base64.ts';
import { classify, decodeText, looksBinary, parseContentType, sniffBinary, sniffTextLang } from './classify.ts';
import { hexDump, hexLine } from './hex.ts';

describe('base64 / meta', () => {
  it('round-trips UTF-8 including emoji and Cyrillic', () => {
    const s = 'Привіт 👋 — ünïcödé';
    expect(b64DecodeUtf8(b64EncodeUtf8(s))).toBe(s);
    expect(b64EncodeUtf8('é')).toBe('w6k=');
  });
  it('encodes meta as base64 JSON', () => {
    const meta = { url: 'http://x/ä', headers: [['X', '🙂']] };
    expect(JSON.parse(b64DecodeUtf8(encodeMeta(meta)))).toEqual(meta);
    expect(encodeMeta(meta)).toMatch(/^[A-Za-z0-9+/]+=*$/);
  });
  it('handles large byte arrays and empty input', () => {
    const big = new Uint8Array(100000).map((_, i) => i % 256);
    expect(b64ToBytes(bytesToB64(big))).toEqual(big);
    expect(b64ToBytes('').length).toBe(0);
    expect(utf8Encode('a').length).toBe(1);
  });
});

describe('classify', () => {
  const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  it('parses content type', () => {
    expect(parseContentType('Application/JSON; charset="UTF-8"')).toEqual({ mime: 'application/json', charset: 'utf-8' });
    expect(parseContentType(null)).toEqual({ mime: '', charset: '' });
  });
  it('classifies by mime', () => {
    expect(classify('application/problem+json', new Uint8Array())).toMatchObject({ textual: true, lang: 'json', preview: 'text' });
    expect(classify('text/html', new Uint8Array())).toMatchObject({ lang: 'html', preview: 'html' });
    expect(classify('application/atom+xml', new Uint8Array())).toMatchObject({ lang: 'xml' });
    expect(classify('image/svg+xml', new Uint8Array())).toMatchObject({ textual: true, preview: 'image' });
    expect(classify('image/png', png)).toMatchObject({ textual: false, preview: 'image' });
    expect(classify('application/pdf', new Uint8Array())).toMatchObject({ preview: 'pdf' });
    expect(classify('audio/mpeg', new Uint8Array())).toMatchObject({ preview: 'audio' });
    expect(classify('video/mp4', new Uint8Array())).toMatchObject({ preview: 'video' });
  });
  it('sniffs generic bodies', () => {
    expect(classify('application/octet-stream', png)).toMatchObject({ preview: 'image', effMime: 'image/png' });
    expect(classify('', new Uint8Array([0, 1, 2]))).toMatchObject({ textual: false, preview: 'hex', effMime: 'application/octet-stream' });
    expect(classify('', utf8Encode('{"a":1}'))).toMatchObject({ textual: true, lang: null, preview: 'text' });
    expect(sniffBinary(utf8Encode('%PDF-1.4'))).toBe('application/pdf');
    expect(sniffBinary(new Uint8Array([0x1f, 0x8b]))).toBe('application/gzip');
    expect(looksBinary(utf8Encode('hello\n'))).toBe(false);
  });
  it('sniffs text languages', () => {
    expect(sniffTextLang('﻿  [1]')).toBe('json');
    expect(sniffTextLang('<!DOCTYPE html><p>')).toBe('html');
    expect(sniffTextLang('<?xml version="1.0"?><a/>')).toBe('xml');
    expect(sniffTextLang('<root><x/></root>')).toBe('xml');
    expect(sniffTextLang('<div><p>x</p></div>')).toBe('html');
    expect(sniffTextLang('plain')).toBe('text');
  });
  it('decodes charsets with fallback', () => {
    expect(decodeText(new Uint8Array([0xe9]), 'iso-8859-1')).toBe('é');
    expect(decodeText(utf8Encode('ü'), 'bogus-charset')).toBe('ü');
  });
});

describe('hex', () => {
  it('formats a line', () => {
    const b = utf8Encode('ABCDEFGHIJKLMNOPQ');
    expect(hexLine(b, 0)).toBe('00000000  41 42 43 44 45 46 47 48  49 4a 4b 4c 4d 4e 4f 50  ABCDEFGHIJKLMNOP');
    expect(hexLine(b, 1).startsWith('00000010  51 ')).toBe(true);
    expect(hexLine(b, 1).endsWith(' Q')).toBe(true);
  });
  it('dumps with a cap', () => {
    const r = hexDump(new Uint8Array(40), 32);
    expect(r.truncated).toBe(true);
    expect(r.text.split('\n')).toHaveLength(2);
    expect(hexDump(new Uint8Array(0)).text.split('\n')).toHaveLength(1);
  });
});
