import type { AuthConfig, RequestSettings } from '../../../../shared/types.ts';
import { b64DecodeUtf8 } from '../bytes/base64.ts';
import type { ResolvedRequest } from '../http/resolve.ts';
import { DEFAULT_TIMEOUT_MS } from '../request/model.ts';
import { shq } from './shell.ts';

/** Generates a multi-line curl command from a resolved request. */
export function toCurl(res: ResolvedRequest, settings: RequestSettings, auth: AuthConfig): string {
  const out = ['curl'];
  const hasBody = res.body.mode !== 'none';
  const m = res.method;
  if (m === 'HEAD') out.push('--head');
  else if (!((m === 'GET' && !hasBody) || (m === 'POST' && hasBody))) out.push(`-X ${m}`);
  out.push(shq(res.url));
  let useBasic: string | null = null;
  if (auth.type === 'basic') {
    const h = res.autoHeaders.find((x) => x.source === 'Auth' && x.name === 'Authorization');
    if (h && !h.overridden) {
      try {
        useBasic = b64DecodeUtf8(h.value.slice(6));
      } catch {
        useBasic = null;
      }
    }
  }
  for (const [n, v] of res.headers) {
    const ln = n.toLowerCase();
    const autoH = res.autoHeaders.find((x) => x.name === n && x.value === v && !x.overridden);
    if (autoH?.source === 'Default') continue;
    if (ln === 'content-type' && res.body.mode === 'formdata' && autoH) continue;
    if (useBasic !== null && autoH?.source === 'Auth' && ln === 'authorization') continue;
    out.push(`-H ${shq(`${n}: ${v}`)}`);
  }
  if (useBasic !== null) out.push(`-u ${shq(useBasic)}`);
  const b = res.body;
  if (b.mode === 'text') {
    if (b.text) out.push(`--data-raw ${shq(b.text)}`);
    else if (m !== 'GET') out.push("--data-raw ''");
  } else if (b.mode === 'formdata') {
    for (const f of b.fields) {
      if (f.kind === 'file') out.push(`-F ${shq(`${f.key}=@${f.fileName || 'FILE'}`)}`);
      else if (/^[@<]/.test(f.value)) out.push(`--form-string ${shq(`${f.key}=${f.value}`)}`);
      else out.push(`-F ${shq(`${f.key}=${f.value}`)}`);
    }
  } else if (b.mode === 'binary') {
    out.push(`--data-binary ${shq(`@${b.fileName || 'FILE'}`)}`);
  }
  if (settings.followRedirects) out.push('-L');
  if (settings.insecureTLS) out.push('-k');
  if (settings.timeoutMs && settings.timeoutMs !== DEFAULT_TIMEOUT_MS) out.push(`--max-time ${+(settings.timeoutMs / 1000).toFixed(3)}`);
  return out.join(' \\\n  ');
}
