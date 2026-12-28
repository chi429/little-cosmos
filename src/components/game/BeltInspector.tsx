import { removeAsteroidBelt } from '../../app/actions';
import { BELT_LIMITS, beltRange } from '../../simulation/belts';
import { BELT_DISTANCE, beltScale } from '../../simulation/planetFactory';
import { useUniverse } from '../../store/universeStore';
import type { AsteroidBelt } from '../../types/planet';
import { formatDistance, formatSpan, seeded } from '../../utils/math';
import { Slider } from '../ui/Slider';
import { ColourField } from '../ui/ColourField';
import { DeleteButton, DistanceNote, NameField } from './PlanetInspector';

const SWATCHES = ['#a8957f', '#b98a62', '#7f8894', '#c9b48a', '#8a6a60', '#a9c3cc'];

/** Rocks on a tipped ellipse, larger towards the front. */
const ROCKS = Array.from({ length: 30 }, (_, i) => {
  const a = (i / 30) * Math.PI * 2 + seeded(3, i) * 0.16;
  const r = 0.86 + seeded(5, i) * 0.24;
  const front = (Math.sin(a) + 1) / 2;
  return { x: 32 + Math.cos(a) * 25 * r, y: 32 + Math.sin(a) * 10.5 * r, r: 0.8 + front * 1.3 + seeded(7, i) * 1.3, front };
}).sort((a, b) => a.front - b.front);

/** Emblem for a belt, in its own colour. */
export function BeltGlyph({ color, className }: { color: string; className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
      <g transform="rotate(-14 32 32)">
        {ROCKS.filter((r) => r.front < 0.5).map((r, i) => <circle key={i} cx={r.x} cy={r.y} r={r.r} fill={color} opacity={0.45 + r.front * 0.5} />)}
        <circle cx="32" cy="32" r="4.6" fill="#f2c879" />
        {ROCKS.filter((r) => r.front >= 0.5).map((r, i) => <circle key={i} cx={r.x} cy={r.y} r={r.r} fill={color} opacity={0.45 + r.front * 0.55} />)}
      </g>
    </svg>
  );
}

/** Where a belt starts and ends, e.g. "2.10 to 2.60 AU". */
export const beltSpan = (b: AsteroidBelt) => formatSpan(...beltRange(b));

export function BeltHeading({ belt }: { belt: AsteroidBelt }) {
  const update = useUniverse((s) => s.updateBelt);
  return (
    <div className="min-w-0 flex-1">
      <NameField id={belt.id} name={belt.name} label="Belt name" onRename={(name) => update(belt.id, { name })} />
      <p className="flex h-11 items-center px-2 text-soft">Asteroid belt</p>
    </div>
  );
}

export function BeltControls({ belt }: { belt: AsteroidBelt }) {
  const update = useUniverse((s) => s.updateBelt);
  const set = (patch: Partial<AsteroidBelt>) => update(belt.id, patch);
  return (
    <div className="flex flex-col gap-6">
      <p className="text-sm text-soft">Rock left over from when the worlds formed. Any world that comes close sweeps a gap in it.</p>
      <section aria-label="Belt" className="flex flex-col gap-2">
        <Slider label="Belt distance" value={belt.distance} range={BELT_DISTANCE} scale={beltScale} display={formatDistance(belt.distance)} onChange={(distance) => set({ distance })} />
        <DistanceNote distance={belt.distance} />
        <Slider label="Belt width" value={belt.width} range={BELT_LIMITS.width} display={beltSpan(belt)} onChange={(width) => set({ width })} />
        <Slider label="Rocks" value={belt.density} range={BELT_LIMITS.density} display={belt.density < 0.25 ? 'Sparse' : belt.density < 0.7 ? 'Scattered' : 'Crowded'} onChange={(density) => set({ density })} />
        <ColourField legend="Rock colour" prefix="Rock colour" colors={SWATCHES} value={belt.color} onChange={(color) => set({ color })} />
      </section>
      <div className="border-t border-line pt-4">
        <DeleteButton id={belt.id} name={belt.name} label="Delete belt" onDelete={() => removeAsteroidBelt(belt.id)} />
      </div>
    </div>
  );
}
