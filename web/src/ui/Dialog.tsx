import * as RD from '@radix-ui/react-dialog';
import { X } from 'lucide-react';
import { useRef, useState, type ReactNode } from 'react';
import { IconButton } from './Button.tsx';
import { cx } from './cx.ts';
import s from './Dialog.module.css';

interface Props {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  title: string;
  children: ReactNode;
  footer?: ReactNode;
  footerStart?: ReactNode;
  size?: 'narrow' | 'medium' | 'wide';
  /**
   * Render inside the dialog that is already open (confirm/prompt opened from a dialog):
   * it dims only that dialog and shares its overlay instead of stacking a second one.
   */
  inline?: boolean;
  /** 'title' starts on the dialog title (settings-style dialogs where typing must not change anything). */
  initialFocus?: 'auto' | 'title';
  /** Element to focus on open (default: first focusable). */
  onOpenAutoFocus?: (e: Event) => void;
  description?: string;
}

const LAYER_ATTR = 'data-dialog-layer';

/** Focuses the first editable field in the body, else the last footer button (never the Close icon). */
function defaultAutoFocus(e: Event): void {
  const root = e.currentTarget as HTMLElement | null;
  if (!root) return;
  const field = root.querySelector<HTMLElement>(`.${s.body} input:not([readonly]):not([type=checkbox]):not([type=radio]), .${s.body} textarea:not([readonly])`);
  const target = field ?? root.querySelector<HTMLElement>(`.${s.foot} button:last-of-type`);
  if (target) {
    e.preventDefault();
    target.focus();
  }
}

/** The layer slot of the top-most open dialog, if any. */
const topLayer = (): HTMLElement | null => [...document.querySelectorAll<HTMLElement>(`[${LAYER_ATTR}]`)].pop() ?? null;

/** Centred modal with focus trap and focus restore (Radix). */
export function Dialog({ open, onOpenChange, title, children, footer, footerStart, size = 'narrow', inline, initialFocus = 'auto', onOpenAutoFocus, description }: Props) {
  const [container] = useState(() => (inline ? topLayer() : null));
  /** Inline layers return focus to the control that opened them (it is inside the parent dialog). */
  const [opener] = useState(() => (inline && document.activeElement instanceof HTMLElement ? document.activeElement : null));
  const titleRef = useRef<HTMLHeadingElement>(null);
  const nested = !!container;
  const autoFocus =
    onOpenAutoFocus ??
    (initialFocus === 'title'
      ? (e: Event) => {
          e.preventDefault();
          titleRef.current?.focus();
        }
      : defaultAutoFocus);
  return (
    <RD.Root open={open} onOpenChange={onOpenChange}>
      <RD.Portal container={container ?? undefined}>
        <RD.Overlay className={cx(s.overlay, nested && s.layerOverlay)} />
        <RD.Content
          className={cx(s.dialog, nested && s.layerDialog, size === 'wide' && s.wide, size === 'medium' && s.medium)}
          onOpenAutoFocus={autoFocus}
          onCloseAutoFocus={
            opener
              ? (e) => {
                  e.preventDefault();
                  opener.focus();
                }
              : undefined
          }
          aria-describedby={undefined}
          role={nested ? 'alertdialog' : 'dialog'}
        >
          <div className={s.head}>
            <RD.Title ref={titleRef} className={s.title} tabIndex={initialFocus === 'title' ? -1 : undefined}>
              {title}
            </RD.Title>
            <RD.Close asChild>
              <IconButton label="Close" icon={<X />} noTooltip />
            </RD.Close>
          </div>
          {description && <RD.Description className="sr-only">{description}</RD.Description>}
          <div className={s.body}>{children}</div>
          {(footer || footerStart) && (
            <div className={s.foot}>
              {footerStart && <div className={s.footStart}>{footerStart}</div>}
              {footer}
            </div>
          )}
          {!nested && <div className={s.layer} {...{ [LAYER_ATTR]: '' }} />}
        </RD.Content>
      </RD.Portal>
    </RD.Root>
  );
}

export const dialogStyles = s;
