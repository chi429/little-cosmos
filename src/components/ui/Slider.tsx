import { useRef, useState, type CSSProperties } from 'react';
import type { Scale } from '../../utils/math';

/** Where a value sits along the track, allowing for the thumb's 22px width. */
export const trackPosition = (v: number, range: readonly [number, number], scale?: Scale) =>
  `calc(11px + ${Math.min(1, Math.max(0, share(v, range, scale))).toFixed(4)} * (100% - 22px))`;
const share = (v: number, [lo, hi]: readonly [number, number], scale?: Scale) =>
  scale ? scale.share(v) : (v - lo) / (hi - lo);

interface Props {
  label: string;
  value: number;
  range: readonly [number, number];
  step?: number;
  /** For ranges that span many sizes, so small values get as much room as large ones. One that grows is asked for again whenever nobody is holding it. */
  scale?: Scale | ((v: number) => Scale);
  display: string;
  /** `dragged` while a finger or the mouse is moving it, rather than one step at a time. */
  onChange: (v: number, dragged: boolean, scale?: Scale) => void;
  onAdjustStart?: () => void;
  onAdjustEnd?: () => void;
  /** CSS background for the track, e.g. to show temperature bands. */
  track?: string | ((scale: Scale) => string);
  guide?: boolean;
  /** Values to aim for, bracketed above the track. */
  target?: readonly [number, number];
}

export function Slider({ label, value, range, step = 0.01, scale: given, display, onChange, onAdjustStart, onAdjustEnd, track, guide, target }: Props) {
  const held = useRef(false);
  // A track must never change its length under a finger.
  const [kept, setKept] = useState<Scale | null>(null);
  const scale = typeof given === 'function' ? kept ?? given(value) : given;
  const letGo = () => { held.current = false; setKept(null); onAdjustEnd?.(); };
  const fill = share(value, range, scale) * 100;
  const input = scale ? { min: 0, max: scale.steps, step: 1, value: scale.toStep(value) } : { min: range[0], max: range[1], step, value };
  return (
    <label className={`block ${guide ? 'guide -mx-2 px-2 pt-1.5' : ''}`}>
      <span className="flex items-baseline justify-between gap-3">
        <span className="text-soft">{label}</span>
        <span className="tabular-nums">{display}</span>
      </span>
      <span className="relative block">
        {target && (
          <span aria-hidden="true" className="pointer-events-none absolute top-[3px] h-2 rounded-t-[3px] border-2 border-b-0 border-star"
            style={{ left: trackPosition(target[0], range, scale), right: `calc(100% - ${trackPosition(target[1], range, scale)})` }} />
        )}
      <input
        type="range"
        className="range -my-1.5"
        aria-label={label}
        aria-valuetext={display}
        {...input}
        style={{ '--fill': `${fill}%`, ...(track ? { '--track': typeof track === 'function' ? track(scale!) : track } : {}) } as CSSProperties}
        onChange={(e) => { onAdjustStart?.(); onChange(scale ? scale.fromStep(Number(e.target.value)) : Number(e.target.value), held.current, scale); }}
        onPointerDown={() => { held.current = true; if (typeof given === 'function') setKept(scale!); }}
        onPointerUp={letGo}
        onPointerCancel={letGo}
        onKeyUp={onAdjustEnd}
        onBlur={letGo}
      />
      </span>
    </label>
  );
}
