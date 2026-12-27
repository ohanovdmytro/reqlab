export const utf8Encode = (s: string): Uint8Array => new TextEncoder().encode(s);

export function bytesToB64(u8: Uint8Array): string {
  let s = '';
  const CH = 0x8000;
  for (let i = 0; i < u8.length; i += CH) s += String.fromCharCode(...u8.subarray(i, i + CH));
  return btoa(s);
}

export function b64ToBytes(b64: string): Uint8Array {
  const s = atob(b64 || '');
  const u8 = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) u8[i] = s.charCodeAt(i);
  return u8;
}

export const b64EncodeUtf8 = (s: string): string => bytesToB64(utf8Encode(s));
export const b64DecodeUtf8 = (b64: string): string => new TextDecoder().decode(b64ToBytes(b64));

/** Encodes the x-reqlab-meta header: standard base64 of UTF-8 JSON. */
export const encodeMeta = (meta: unknown): string => b64EncodeUtf8(JSON.stringify(meta));
