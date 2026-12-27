import { filesToSelect, parseCurl } from '../../lib/curl/parse.ts';
import { quoteList } from '../../lib/format/plural.ts';
import { replaceRequest } from '../../store/tabs.ts';
import { toast, toastError } from '../../store/toasts.ts';

/** Imports a cURL command into a tab; returns false when it could not be parsed. */
export function importCurlInto(tabId: string, text: string): boolean {
  let parsed;
  try {
    parsed = parseCurl(text);
  } catch (e) {
    toastError(`Could not import cURL: ${e instanceof Error ? e.message : String(e)}`);
    return false;
  }
  replaceRequest(tabId, parsed.request);
  const w = [...parsed.warnings];
  const files = filesToSelect(parsed.request);
  if (files.length) w.push(`re-select ${quoteList(files)} in the Body tab (curl read ${files.length === 1 ? 'it' : 'them'} from disk)`);
  toast(w.length ? `Imported cURL — note: ${w.join('; ')}` : 'Imported cURL command');
  return true;
}
