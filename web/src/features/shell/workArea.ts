import { create } from 'zustand';
import { SIDE_MIN_WIDTH } from '../../lib/layout/split.ts';

/** Measured width of the request/response work area (published by <Panes/>). */
export const useWorkArea = create<{ width: number }>()(() => ({ width: 0 }));

export const setWorkWidth = (width: number): void => {
  if (useWorkArea.getState().width !== width) useWorkArea.setState({ width });
};

/** False while the work area is too narrow for side by side (the layout then falls back to stacked). */
export const useSideFits = (): boolean => useWorkArea((s) => s.width === 0 || s.width >= SIDE_MIN_WIDTH);
