import type { CSSProperties } from 'react';
import { fromLogStep, logSteps, toLogStep } from '../../utils/math';

/** Where a value sits along the track, allowing for the thumb's 22px width. */
export const trackPosition = (v: number, range: readonly [number, number], log = false) =>
  `calc(11px + ${Math.min(1, Math.max(0, share(v, range, log))).toFixed(4)} * (100% - 22px))`;
const share = (v: number, [lo, hi]: readonly [number, number], log: boolean) =>
  log ? Math.log(v / lo) / Math.log(hi / lo) : (v - lo) / (hi - lo);

interface Props {
  label: string;
  value: number;
  range: readonly [number, number];
  step?: number;
  /** Give small values as much room as large ones, for ranges that span many sizes. */
  log?: boolean;
  display: string;
  onChange: (v: number) => void;
  onAdjustStart?: () => void;
  onAdjustEnd?: () => void;
  /** CSS background for the track, e.g. to show temperature bands. */
  track?: string;
  guide?: boolean;
  /** Values to aim for, bracketed above the track. */
  target?: readonly [number, number];
}

export function Slider({ label, value, range, step = 0.01, log = false, display, onChange, onAdjustStart, onAdjustEnd, track, guide, target }: Props) {
  const fill = share(value, range, log) * 100;
  const input = log ? { min: 0, max: logSteps(range), step: 1, value: toLogStep(value, range) } : { min: range[0], max: range[1], step, value };
  return (
    <label className={`block ${guide ? 'guide -mx-2 px-2 pt-1.5' : ''}`}>
      <span className="flex items-baseline justify-between gap-3">
        <span className="text-soft">{label}</span>
        <span className="tabular-nums">{display}</span>
      </span>
      <span className="relative block">
        {target && (
          <span aria-hidden="true" className="pointer-events-none absolute top-[3px] h-2 rounded-t-[3px] border-2 border-b-0 border-star"
            style={{ left: trackPosition(target[0], range, log), right: `calc(100% - ${trackPosition(target[1], range, log)})` }} />
        )}
      <input
        type="range"
        className="range -my-1.5"
        aria-label={label}
        aria-valuetext={display}
        {...input}
        style={{ '--fill': `${fill}%`, ...(track ? { '--track': track } : {}) } as CSSProperties}
        onChange={(e) => { onAdjustStart?.(); onChange(log ? fromLogStep(Number(e.target.value), range) : Number(e.target.value)); }}
        onPointerUp={onAdjustEnd}
        onPointerCancel={onAdjustEnd}
        onKeyUp={onAdjustEnd}
        onBlur={onAdjustEnd}
      />
      </span>
    </label>
  );
}
