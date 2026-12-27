import { useRef, type KeyboardEvent, type PointerEvent } from 'react';
import { cx } from './cx.ts';
import s from './Resizer.module.css';

interface Props {
  orientation: 'vertical' | 'horizontal';
  label: string;
  /** Called with pointer client coordinate during drag (1:1, no animation). */
  onDrag: (clientPos: number) => void;
  onEnd?: () => void;
  onDoubleClick?: () => void;
  /** Keyboard nudge in px (arrow keys). */
  onNudge?: (delta: number) => void;
  value?: number;
  className?: string;
}

/** Drag handle for split panes and the sidebar. */
export function Resizer({ orientation, label, onDrag, onEnd, onDoubleClick, onNudge, value, className }: Props) {
  const dragging = useRef(false);
  const vertical = orientation === 'vertical';
  const down = (e: PointerEvent<HTMLDivElement>): void => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    dragging.current = true;
    document.body.classList.add('is-dragging');
    document.body.style.cursor = vertical ? 'col-resize' : 'row-resize';
  };
  const move = (e: PointerEvent<HTMLDivElement>): void => {
    if (dragging.current) onDrag(vertical ? e.clientX : e.clientY);
  };
  const up = (): void => {
    if (!dragging.current) return;
    dragging.current = false;
    document.body.classList.remove('is-dragging');
    document.body.style.cursor = '';
    onEnd?.();
  };
  const key = (e: KeyboardEvent<HTMLDivElement>): void => {
    if (!onNudge) return;
    const step = e.shiftKey ? 48 : 16;
    const fwd = vertical ? 'ArrowRight' : 'ArrowDown';
    const back = vertical ? 'ArrowLeft' : 'ArrowUp';
    if (e.key === fwd) onNudge(step);
    else if (e.key === back) onNudge(-step);
    else return;
    e.preventDefault();
    onEnd?.();
  };
  return (
    <div
      role="separator"
      aria-orientation={vertical ? 'vertical' : 'horizontal'}
      aria-label={label}
      aria-valuenow={value}
      tabIndex={0}
      className={cx(s.handle, vertical ? s.vertical : s.horizontal, className)}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={up}
      onDoubleClick={onDoubleClick}
      onKeyDown={key}
    />
  );
}
