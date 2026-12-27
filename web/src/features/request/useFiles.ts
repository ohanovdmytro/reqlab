import { useSyncExternalStore } from 'react';
import { fileStore } from '../../api/files.ts';

/** Re-renders when picked files change. */
export const useFilesVersion = (): number => useSyncExternalStore(fileStore.subscribe, fileStore.version);
