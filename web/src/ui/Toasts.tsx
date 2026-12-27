import { X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useApp } from '../store/store.ts';
import { dismissToast } from '../store/toasts.ts';
import type { Toast } from '../store/types.ts';
import { cx } from './cx.ts';
import s from './Toasts.module.css';

type Shown = Toast & { leaving: boolean };

/** Bottom-right toasts; removed ones stay mounted until their exit animation ends. */
export function Toasts() {
  const toasts = useApp((st) => st.toasts);
  const [shown, setShown] = useState<Shown[]>([]);
  const reduced = useRef(typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches);
  useEffect(() => {
    setShown((prev) => {
      const ids = new Set(toasts.map((t) => t.id));
      const kept = prev.map((p) => (ids.has(p.id) ? p : { ...p, leaving: true }));
      const known = new Set(kept.map((k) => k.id));
      return [...kept, ...toasts.filter((t) => !known.has(t.id)).map((t) => ({ ...t, leaving: false }))];
    });
  }, [toasts]);
  const remove = (id: number): void => setShown((prev) => prev.filter((p) => p.id !== id));
  return (
    <div className={s.region} role="region" aria-label="Notifications" aria-live="polite">
      {shown.map((t) => (
        <div
          key={t.id}
          role={t.kind === 'error' ? 'alert' : 'status'}
          className={cx(s.toast, t.kind === 'error' && s.error, t.leaving && s.leaving)}
          onAnimationEnd={() => t.leaving && remove(t.id)}
          ref={(el) => {
            if (el && t.leaving && reduced.current) setTimeout(() => remove(t.id), 80);
          }}
        >
          <span className={s.msg}>{t.message}</span>
          <button type="button" className={s.close} aria-label="Dismiss notification" tabIndex={t.leaving ? -1 : 0} onClick={() => dismissToast(t.id)}>
            <X aria-hidden />
          </button>
        </div>
      ))}
    </div>
  );
}
