import s from './Kbd.module.css';

export const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
export const MOD = isMac ? '⌘' : 'Ctrl';

export const Kbd = ({ children }: { children: string }) => <kbd className={s.kbd}>{children}</kbd>;
