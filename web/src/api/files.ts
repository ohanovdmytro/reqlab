/**
 * In-memory store for files picked in the Body tab. File contents are never persisted;
 * the request only keeps a FileRef (name/type/size) so the UI can ask to re-select.
 * Keys: form-data field id, or `binary:<tabId>`.
 */
const files = new Map<string, File>();
const listeners = new Set<() => void>();
let version = 0;

export const fileStore = {
  get: (key: string): File | undefined => files.get(key),
  has: (key: string): boolean => files.has(key),
  set(key: string, f: File): void {
    files.set(key, f);
    version++;
    listeners.forEach((l) => l());
  },
  delete(key: string): void {
    if (files.delete(key)) {
      version++;
      listeners.forEach((l) => l());
    }
  },
  subscribe(l: () => void): () => void {
    listeners.add(l);
    return () => listeners.delete(l);
  },
  version: (): number => version,
};

export const binaryKey = (tabId: string): string => `binary:${tabId}`;
