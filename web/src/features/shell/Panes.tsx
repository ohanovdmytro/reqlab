import { useEffect, useRef } from 'react';
import { useElementSize } from '../../hooks/useElementSize.ts';
import { AUTO_SPLIT, ratioFor, SIDE_MIN_WIDTH, splitFor } from '../../lib/layout/split.ts';
import { selectActiveTab } from '../../store/selectors.ts';
import { updateSettings } from '../../store/settings.ts';
import { useApp } from '../../store/store.ts';
import { Resizer } from '../../ui/Resizer.tsx';
import { RequestPane } from '../request/RequestPane.tsx';
import { ResponsePane } from '../response/ResponsePane.tsx';
import { cx } from '../../ui/cx.ts';
import { setWorkWidth } from './workArea.ts';
import s from './Panes.module.css';

/**
 * Request/response split. The request pane has a fixed size (the user's split, or an automatic
 * default) whatever it contains: sections scroll inside it, so the response never jumps.
 */
export function Panes() {
  const ref = useRef<HTMLDivElement>(null);
  const { width, height } = useElementSize(ref);
  const layout = useApp((st) => st.settings.layout);
  const ratio = useApp((st) => st.settings.splitRatio);
  const tab = useApp(selectActiveTab);
  useEffect(() => setWorkWidth(width), [width]);
  const side = layout === 'side' && width >= SIDE_MIN_WIDTH;
  const total = side ? width : height;
  const split = splitFor(side, total, ratio);
  const setPx = (px: number): void => {
    if (total > 0) updateSettings({ splitRatio: ratioFor(px, split, total) });
  };
  if (!tab) return <div ref={ref} className={s.panes} />;
  return (
    <div ref={ref} className={cx(s.panes, side && s.side)}>
      <div className={s.req} style={total > 0 ? (side ? { width: split.size } : { height: split.size }) : undefined}>
        <RequestPane tab={tab} />
      </div>
      <Resizer
        orientation={side ? 'vertical' : 'horizontal'}
        label="Resize request and response panes"
        value={split.size}
        onDrag={(pos) => {
          const r = ref.current?.getBoundingClientRect();
          if (r) setPx(side ? pos - r.left : pos - r.top);
        }}
        onNudge={(d) => setPx(split.size + d)}
        onDoubleClick={() => updateSettings({ splitRatio: AUTO_SPLIT })}
      />
      <div className={s.resp}>
        <ResponsePane tab={tab} />
      </div>
    </div>
  );
}
