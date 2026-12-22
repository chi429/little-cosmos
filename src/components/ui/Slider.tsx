import type { CSSProperties } from 'react';

interface Props {
  label: string;
  value: number;
  range: readonly [number, number];
  step?: number;
  display: string;
  onChange: (v: number) => void;
  onAdjustStart?: () => void;
  onAdjustEnd?: () => void;
  /** CSS background for the track, e.g. to show temperature bands. */
  track?: string;
  guide?: boolean;
}

export function Slider({ label, value, range, step = 0.01, display, onChange, onAdjustStart, onAdjustEnd, track, guide }: Props) {
  const fill = ((value - range[0]) / (range[1] - range[0])) * 100;
  return (
    <label className={`block ${guide ? 'guide -mx-2 px-2 pt-1.5' : ''}`}>
      <span className="flex items-baseline justify-between gap-3">
        <span className="text-soft">{label}</span>
        <span className="tabular-nums">{display}</span>
      </span>
      <input
        type="range"
        className="range -my-1.5"
        aria-label={label}
        aria-valuetext={display}
        min={range[0]}
        max={range[1]}
        step={step}
        value={value}
        style={{ '--fill': `${fill}%`, ...(track ? { '--track': track } : {}) } as CSSProperties}
        onChange={(e) => { onAdjustStart?.(); onChange(Number(e.target.value)); }}
        onPointerUp={onAdjustEnd}
        onPointerCancel={onAdjustEnd}
        onKeyUp={onAdjustEnd}
        onBlur={onAdjustEnd}
      />
    </label>
  );
}
