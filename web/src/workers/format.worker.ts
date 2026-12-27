/// <reference lib="webworker" />
import { formatBody, type FormatRequest } from './formatBody.ts';

self.onmessage = (e: MessageEvent<FormatRequest>) => {
  (self as unknown as DedicatedWorkerGlobalScope).postMessage(formatBody(e.data));
};
