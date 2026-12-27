import * as DM from '@radix-ui/react-dropdown-menu';
import { ChevronRight } from 'lucide-react';
import type { ReactElement, ReactNode } from 'react';
import { cx } from './cx.ts';
import s from './Menu.module.css';

export type MenuEntry =
  | { type?: 'item'; label: ReactNode; icon?: ReactNode; hint?: string; danger?: boolean; disabled?: boolean; onSelect: () => void }
  | { type: 'sep' }
  | { type: 'note'; text: string }
  | { type: 'label'; text: string }
  | { type: 'sub'; label: ReactNode; icon?: ReactNode; items: MenuEntry[] };

function renderEntries(items: MenuEntry[]): ReactNode {
  return items.map((it, i) => {
    if (it.type === 'sep') return <DM.Separator key={i} className={s.sep} />;
    if (it.type === 'note') return <div key={i} className={s.note}>{it.text}</div>;
    if (it.type === 'label') return <DM.Label key={i} className={cx(s.label, 'caps')}>{it.text}</DM.Label>;
    if (it.type === 'sub') {
      return (
        <DM.Sub key={i}>
          <DM.SubTrigger className={cx(s.item, s.subTrigger)}>
            {it.icon}
            {it.label}
            <ChevronRight className={s.hint} aria-hidden />
          </DM.SubTrigger>
          <DM.Portal>
            <DM.SubContent className={s.content} sideOffset={4} collisionPadding={8}>
              {renderEntries(it.items)}
            </DM.SubContent>
          </DM.Portal>
        </DM.Sub>
      );
    }
    return (
      <DM.Item key={i} className={cx(s.item, it.danger && s.danger)} disabled={it.disabled} onSelect={it.onSelect}>
        {it.icon}
        {it.label}
        {it.hint && <span className={s.hint}>{it.hint}</span>}
      </DM.Item>
    );
  });
}

interface Props {
  trigger: ReactElement;
  items: MenuEntry[];
  align?: 'start' | 'end';
  open?: boolean;
  onOpenChange?: (o: boolean) => void;
}

/** Keyboard-navigable dropdown menu (Radix). */
export function Menu({ trigger, items, align = 'start', open, onOpenChange }: Props) {
  return (
    <DM.Root open={open} onOpenChange={onOpenChange} modal={false}>
      <DM.Trigger asChild>{trigger}</DM.Trigger>
      <DM.Portal>
        <DM.Content className={s.content} align={align} sideOffset={4} collisionPadding={8}>
          {renderEntries(items)}
        </DM.Content>
      </DM.Portal>
    </DM.Root>
  );
}
