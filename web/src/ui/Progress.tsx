import s from './Progress.module.css';

/** 2 px indeterminate accent bar (static striped bar under reduced motion). */
export const ProgressBar = ({ label = 'Loading' }: { label?: string }) => (
  <div className={s.bar} role="progressbar" aria-label={label}>
    <span className={s.fill} />
  </div>
);

/** 10 px ring used in a tab's method slot. */
export const Spinner = ({ size = 10, label = 'In progress' }: { size?: number; label?: string }) => (
  <span className={s.spinner} style={{ width: size, height: size }} role="img" aria-label={label} />
);

/** Skeleton for a tab's first response: mono bars at line height. */
export const Skeleton = () => (
  <div className={s.skeleton} aria-hidden>
    {[62, 40, 78, 52, 30].map((w, i) => (
      <span key={i} className={s.line} style={{ width: `${w}%` }} />
    ))}
  </div>
);
