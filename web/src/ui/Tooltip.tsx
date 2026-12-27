import * as RT from '@radix-ui/react-tooltip';
import type { ReactElement, ReactNode } from 'react';
import s from './Tooltip.module.css';

export const TooltipProvider = ({ children }: { children: ReactNode }) => (
  <RT.Provider delayDuration={500} skipDelayDuration={200}>
    {children}
  </RT.Provider>
);

export function Tooltip({ label, shortcut, children, side = 'bottom' }: { label: ReactNode; shortcut?: string; children: ReactElement; side?: 'top' | 'bottom' | 'left' | 'right' }) {
  return (
    <RT.Root>
      <RT.Trigger asChild>{children}</RT.Trigger>
      <RT.Portal>
        <RT.Content className={s.tip} data-tooltip="" side={side} sideOffset={6} collisionPadding={8}>
          {label}
          {shortcut && <kbd className={s.kbd}>{shortcut}</kbd>}
        </RT.Content>
      </RT.Portal>
    </RT.Root>
  );
}
