import { create } from 'zustand';

/** Promise-based confirm / prompt dialogs rendered by <DialogHost/>. */

export interface ConfirmSpec {
  kind: 'confirm';
  title: string;
  message: string;
  okLabel: string;
  danger?: boolean;
  /** Optional third button resolving to its value. */
  extra?: { label: string; value: string };
  resolve: (v: boolean | string) => void;
}

export interface PromptSpec {
  kind: 'prompt';
  title: string;
  label: string;
  value: string;
  okLabel: string;
  resolve: (v: string | null) => void;
}

export const useDialogs = create<{ current: ConfirmSpec | PromptSpec | null }>()(() => ({ current: null }));

export function confirmDialog(o: Omit<ConfirmSpec, 'kind' | 'resolve'>): Promise<boolean | string> {
  return new Promise((resolve) => {
    useDialogs.setState({
      current: {
        kind: 'confirm',
        ...o,
        resolve: (v) => {
          useDialogs.setState({ current: null });
          resolve(v);
        },
      },
    });
  });
}

export function promptDialog(o: Omit<PromptSpec, 'kind' | 'resolve'>): Promise<string | null> {
  return new Promise((resolve) => {
    useDialogs.setState({
      current: {
        kind: 'prompt',
        ...o,
        resolve: (v) => {
          useDialogs.setState({ current: null });
          resolve(v);
        },
      },
    });
  });
}
