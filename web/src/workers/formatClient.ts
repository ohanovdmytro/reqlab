import FormatWorker from './format.worker.ts?worker';
import { formatBody, type FormatRequest, type FormatResponse } from './formatBody.ts';

let worker: Worker | null = null;
let nextId = 1;
const pending = new Map<number, (r: FormatResponse) => void>();

function getWorker(): Worker | null {
  if (worker) return worker;
  try {
    worker = new FormatWorker();
    worker.onmessage = (e: MessageEvent<FormatResponse>) => {
      pending.get(e.data.id)?.(e.data);
      pending.delete(e.data.id);
    };
    return worker;
  } catch {
    return null;
  }
}

/** Small bodies are formatted inline; larger ones in a Web Worker so the UI never blocks. */
const INLINE_LIMIT = 64 * 1024;

export function formatInWorker(text: string, lang: FormatRequest['lang']): Promise<FormatResponse> {
  const id = nextId++;
  if (text.length <= INLINE_LIMIT) return Promise.resolve(formatBody({ id, text, lang }));
  const w = getWorker();
  if (!w) return Promise.resolve(formatBody({ id, text, lang }));
  return new Promise((resolve) => {
    pending.set(id, resolve);
    w.postMessage({ id, text, lang } satisfies FormatRequest);
  });
}
