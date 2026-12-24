import { useId } from 'react';
import type { PlanetType } from '../../types/planet';

const P: Record<PlanetType, { base: string; dark: string; light: string }> = {
  rocky: { base: '#a8674a', dark: '#5e3226', light: '#d9a27d' },
  ocean: { base: '#1f6d94', dark: '#0b2f52', light: '#7cc3cf' },
  gas: { base: '#d5a869', dark: '#8a5a36', light: '#f6e3bd' },
  ice: { base: '#a9cfdd', dark: '#5a8ba4', light: '#f1f8fa' },
  dwarf: { base: '#a9826a', dark: '#5b3a30', light: '#f0e2cd' },
  'hot-jupiter': { base: '#a83a22', dark: '#4a130e', light: '#ffae4d' },
  'super-saturn': { base: '#cfa27a', dark: '#8a5c40', light: '#f4dfc2' },
  'ice-giant': { base: '#4488cc', dark: '#1f4c8c', light: '#c5ecff' },
  bloom: { base: '#2f7480', dark: '#143f52', light: '#efa3b4' },
  aurora: { base: '#1d5a74', dark: '#0c2c44', light: '#eaf5f6' },
  lantern: { base: '#1c4f9c', dark: '#081d4a', light: '#ffc46b' },
  pearl: { base: '#ddd0da', dark: '#9a86ac', light: '#ffffff' },
  crystal: { base: '#9a7fe0', dark: '#4b3596', light: '#efe6ff' },
  reef: { base: '#23b5b8', dark: '#0d5f8c', light: '#f3e2ba' },
};

/** Disc sizes that differ from the usual 20, so small and wide worlds read at a glance. */
const R: Partial<Record<PlanetType, number>> = { dwarf: 12, 'super-saturn': 11, pearl: 16 };
const LANES = [[29, 11.5, 1.6], [24, 9.2, 3], [18.5, 6.8, 2.4]] as const;

/** Half of the Super Saturn's rings: 0 behind the world, 1 in front. */
const Lanes = ({ sweep, color }: { sweep: 0 | 1; color: string }) => (
  <g fill="none" stroke={color} strokeOpacity={sweep ? 1 : 0.5} transform="rotate(-18 32 32)">
    {LANES.map(([x, y, w]) => <path key={x} d={`M${32 - x} 32A${x} ${y} 0 0 ${sweep ? 0 : 1} ${32 + x} 32`} strokeWidth={w} />)}
  </g>
);

const PEARL_BANDS = [[22, 7.4, '#e79a92'], [25, 8.6, '#f0d692'], [28, 9.8, '#8fc0e6']] as const;
/** Half of the Pearl giant's rings, one colour for each moon it lost. */
const Bands = ({ sweep }: { sweep: 0 | 1 }) => (
  <g fill="none" strokeOpacity={sweep ? 1 : 0.5} strokeWidth="2.6" transform="rotate(-18 32 32)">
    {PEARL_BANDS.map(([x, y, stroke]) => <path key={x} stroke={stroke} d={`M${32 - x} 32A${x} ${y} 0 0 ${sweep ? 0 : 1} ${32 + x} 32`} />)}
  </g>
);

/** The Crystal world has flat faces, so it is the one emblem that isn't round. */
const Gem = () => (
  <g strokeLinejoin="round" stroke="#fff" strokeOpacity=".45" strokeWidth=".8">
    {([
      ['22,16 34,11 38,21 27,26', '#efe6ff'], ['34,11 46,16 47,27 38,21', '#c3aef5'], ['14,26 22,16 27,26 21,36', '#cdbbfa'],
      ['27,26 38,21 47,27 43,39 30,40 21,36', '#9a7fe0'], ['46,16 53,29 47,27', '#8f74da'], ['47,27 53,29 51,42 43,39', '#6a4fbd'],
      ['14,26 21,36 18,45 12,37', '#a48ae8'], ['21,36 30,40 27,52 18,45', '#7a5fcb'], ['30,40 43,39 41,51 27,52', '#5b41a8'], ['43,39 51,42 41,51', '#4b3596'],
    ] as const).map(([points, fill]) => <polygon key={points} points={points} fill={fill} />)}
  </g>
);

/** Engraved emblems for world types, used where no real planet exists yet. */
export function TypeGlyph({ type, className }: { type: PlanetType; className?: string }) {
  const id = useId();
  const c = P[type];
  const r = R[type] ?? 20;
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
      <defs>
        <clipPath id={`${id}c`}><circle cx="32" cy="32" r={r} /></clipPath>
        <radialGradient id={`${id}s`} cx="0.3" cy="0.3" r="0.85">
          <stop offset="0.35" stopColor="#04060c" stopOpacity="0" /><stop offset="1" stopColor="#04060c" stopOpacity="0.82" />
        </radialGradient>
      </defs>
      {type === 'gas' && <path d="M5 40 A29 8 -18 0 1 59 24" fill="none" stroke={c.light} strokeOpacity=".5" strokeWidth="3" />}
      {type === 'super-saturn' && <Lanes sweep={0} color={c.light} />}
      {type === 'pearl' && <Bands sweep={0} />}
      {type === 'hot-jupiter' && <circle cx="32" cy="32" r="24" fill={c.light} opacity=".22" />}
      {type === 'crystal' && <Gem />}
      <g clipPath={`url(#${id}c)`} display={type === 'crystal' ? 'none' : undefined}>
        <rect width="64" height="64" fill={c.base} />
        {type === 'rocky' && (<g><path d="M8 26c10-6 16 2 26-3s14-8 24-4v14c-12-3-18 5-28 2S18 30 8 36z" fill={c.light} opacity=".55" />{[[24, 24, 4], [40, 36, 5.5], [27, 42, 3], [44, 22, 2.6], [18, 34, 2.4]].map(([x, y, r]) => <g key={`${x}`}><circle cx={x} cy={y} r={r} fill={c.dark} /><circle cx={x! + 0.8} cy={y! + 0.8} r={r! * 0.74} fill={c.base} /></g>)}</g>)}
        {type === 'ocean' && (<g><path d="M14 22c6-6 14-4 16 0s8 2 7 7-9 3-12 7-8 2-10-4-4-7-1-10zM40 36c5-3 12-1 12 4s-8 9-13 7-4-8 1-11z" fill="#7d9560" /><path d="M12 32c10-3 18 2 28-2s12-1 14 0M18 45c8-3 14 1 22-1M26 17c6 1 12-1 18 1" stroke="#fff" strokeOpacity=".85" strokeWidth="2.4" fill="none" strokeLinecap="round" /></g>)}
        {type === 'gas' && [[14, 5, 'light'], [21, 3, 'dark'], [27, 5, 'light'], [35, 4, 'dark'], [41, 3, 'light'], [47, 6, 'dark']].map(([y, h, k]) => <path key={String(y)} d={`M8 ${Number(y) + 3}q12 -3 24 0t24 -2v${h}q-12 3 -24 0t-24 2z`} fill={c[k as 'light' | 'dark']} opacity=".7" />)}
        {type === 'ice' && (<g><path d="M10 10h44v12c-9 6-14-2-22 2s-13 1-22 4z" fill={c.light} /><path d="M12 48c8-6 14-2 22-4s12-2 20 0v14H12z" fill={c.light} /><path d="M22 28l8 6 5-3 9 8M30 34l-3 8" stroke={c.dark} strokeWidth="1.3" fill="none" /></g>)}
        {type === 'bloom' && (<g><path d="M12 24c7-9 18-6 20 0s10 1 9 8-11 4-14 9-10 1-12-6-5-8-3-11zM42 38c6-3 11 0 10 5s-9 7-13 4-2-7 3-9z" fill="#4f8a57" /><path d="M17 24c4-5 10-4 11 0s-5 5-8 8-6-4-3-8zM43 40c3-1 6 0 5 3s-6 3-7 1 0-3 2-4zM33 29c3-1 5 1 4 3s-5 2-5 0 0-2 1-3z" fill={c.light} /></g>)}
        {type === 'aurora' && (<g><path d="M10 10h44v9c-8 5-15-1-23 2s-13 1-21 3z" fill={c.light} /><path d="M12 53c9-5 15-1 22-3s12-2 18 0v8H12z" fill={c.light} /><path d="M15 34c6-4 12-1 14 2s-4 6-8 5-9-4-6-7zM40 38c5-2 9 0 8 4s-7 3-9 1 0-4 1-5z" fill="#7d9a80" /></g>)}
        {type === 'lantern' && (<g><path d="M17 22c4-5 11-3 12 1s-4 5-7 7-7-4-5-8zM31 33c5-5 13-3 14 2s-6 5-8 9-8 2-8-3 0-6 2-8zM39 18c4-2 8 0 7 3s-5 3-7 2-2-4 0-5zM18 40c3-2 7 0 6 3s-5 3-6 1-1-3 0-4z" fill="#5c7f93" /></g>)}
        {type === 'reef' && (<g><path d="M13 21c6-7 15-7 19-2s9 2 11 8-6 8-13 7-9 6-15 3-8-9-2-16zM36 41c5-4 14-2 15 3s-6 9-12 8-8-7-3-11z" fill="#7fe3d2" opacity=".7" /><path d="M18 24c3-4 9-4 11-1s-3 5-6 6-7-1-5-5zM41 45c3-1 6 0 6 2s-4 3-6 2-2-3 0-4z" fill={c.light} />{[[36, 22, 2.4, '#ff7e6b'], [40, 25.5, 1.7, '#ffb14e'], [33, 27, 1.6, '#f56aa6'], [16, 38, 2.2, '#ff7e6b'], [20.5, 41, 1.6, '#c07bea'], [24, 38.5, 1.5, '#ffb14e'], [35, 47, 1.7, '#f56aa6'], [45, 38, 2, '#ff7e6b'], [27, 47.5, 1.5, '#c07bea']].map(([x, y, r, fill]) => <circle key={`${x} ${y}`} cx={x} cy={y} r={r} fill={String(fill)} />)}</g>)}
        {type === 'dwarf' && (<g><path d="M18 20h28v7c-7 4-11-2-17 1s-7 1-11 3z" fill={c.dark} opacity=".75" /><path d="M32 42c-7-5-9-8-8-11s5-4 8 0c3-4 7-3 8 0s-1 6-8 11z" fill={c.light} /></g>)}
        {type === 'hot-jupiter' && [[14, 4, 'dark'], [22, 3, 'light'], [28, 5, 'dark'], [36, 4, 'light'], [44, 5, 'dark']].map(([y, h, k]) => <path key={String(y)} d={`M8 ${y}q12 -3 24 0t24 -2v${h}q-12 3 -24 0t-24 2z`} fill={c[k as 'light' | 'dark']} opacity=".8" />)}
        {type === 'super-saturn' && <path d="M18 27q14 -4 28 -5v4q-14 1 -28 5zM18 37q14 -4 28 -5v3q-14 1 -28 5z" fill={c.dark} opacity=".6" />}
        {type === 'pearl' && (<g><path d="M12 24q20 -8 40 0v6q-20 -7 -40 0z" fill="#efb9c4" opacity=".7" /><path d="M12 34q20 -7 40 0v6q-20 -6 -40 0z" fill="#a9cdea" opacity=".75" /><path d="M14 43q18 -5 36 0v6q-18 -5 -36 0z" fill={c.dark} opacity=".45" /><ellipse cx="26" cy="24" rx="5" ry="3.4" fill={c.light} opacity=".9" /></g>)}
        {type === 'ice-giant' && (<g><path d="M38 8q9 24 -2 48h8q10 -24 2 -48z" fill={c.light} opacity=".35" /><ellipse cx="27" cy="36" rx="4" ry="6.5" fill={c.dark} opacity=".85" /><path d="M21 27q1.5 -6 5 -9M33 46q3 -5 3 -11M31 24q2 -3 2 -7" stroke="#fff" strokeOpacity=".9" strokeWidth="1.8" fill="none" strokeLinecap="round" /></g>)}
        <circle cx="32" cy="32" r="20" fill={`url(#${id}s)`} />
        {type === 'lantern' && (<g fill={c.light}>{[[29, 24, 1], [32, 33.5, 1.2], [38, 31, 1], [43.5, 32, 1.4], [44.6, 36.5, 1.2], [40.4, 39.6, 1.1], [36.6, 44, 1.3], [31, 43.6, 1.1], [29.6, 38.4, 1], [45, 19.8, 1.1], [40.4, 23, 0.9], [23.6, 42.6, 0.9]].map(([x, y, r]) => <g key={`${x} ${y}`}><circle cx={x} cy={y} r={r! * 2.4} opacity=".22" /><circle cx={x} cy={y} r={r} /></g>)}</g>)}
      </g>
      {type === 'aurora' && (<g fill="none" strokeLinecap="round"><path d="M13 24c6-7 11 1 18-4s12-5 20 2" stroke="#4fe39a" strokeWidth="3.4" /><path d="M15 18c6-6 11 0 17-4s11-3 16 2" stroke="#a477f2" strokeWidth="2.2" opacity=".85" /></g>)}
      {type === 'gas' && <path d="M5 40 A29 8 -18 0 0 59 24" fill="none" stroke={c.light} strokeWidth="3" />}
      {type === 'super-saturn' && <Lanes sweep={1} color={c.light} />}
      {type === 'pearl' && <Bands sweep={1} />}
    </svg>
  );
}
