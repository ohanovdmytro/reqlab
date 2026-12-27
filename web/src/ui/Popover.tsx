import * as RP from '@radix-ui/react-popover';
import type { ReactElement, ReactNode } from 'react';
import s from './Popover.module.css';

export function Popover({ trigger, children, align = 'start' }: { trigger: ReactElement; children: ReactNode; align?: 'start' | 'center' | 'end' }) {
  return (
    <RP.Root>
      <RP.Trigger asChild>{trigger}</RP.Trigger>
      <RP.Portal>
        <RP.Content className={s.content} align={align} sideOffset={6} collisionPadding={8}>
          {children}
        </RP.Content>
      </RP.Portal>
    </RP.Root>
  );
}
