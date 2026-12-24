import { useCarried } from './CarryHandles';
import { labelElements, moonLabels } from '../../scene/Labels';
import { useUi } from '../../store/uiStore';
import { useSettings } from '../../store/settingsStore';
import { chosenSun, useUniverse } from '../../store/universeStore';
import { radiusKm } from '../../simulation/planetFactory';
import { STAR_ID, starKm } from '../../simulation/sizes';
import { STAR_INFO, isAlone } from '../../simulation/stars';
import { kmWide } from '../../utils/math';

export function PlanetLabels() {
  const planets = useUniverse((s) => s.planets);
  const selectedId = useUniverse((s) => s.selectedId);
  const show = useSettings((s) => s.showLabels);
  const star = useUniverse(chosenSun);
  const alone = useUniverse((s) => isAlone(s.star));
  const starSelected = useUniverse((s) => s.starSelected);
  const aside = useUi((s) => s.spectacle || s.photo || s.sculpting);
  const comparing = useUi((s) => s.view === 'sizes');
  const moon = useUi((s) => s.moon);
  const carried = useCarried(); // these have their names on a ring of their own
  // Up close, a world's own name is in its panel, and there is room for those of its moons.
  const visited = useUi((s) => s.view === 'planet' && !s.down) ? planets.find((p) => p.id === selectedId) : undefined;
  const width = (km: number) => <span className="block text-xs text-soft tabular-nums">{kmWide(km)}</span>;
  return (
    <div className={`pointer-events-none absolute inset-0 overflow-hidden transition-opacity duration-300 ${show || comparing ? '' : 'invisible'} ${aside ? 'opacity-0' : ''}`} aria-hidden="true">
      {planets.map((p) => (
        <span
          key={p.id}
          data-planet-label={p.name}
          ref={(el) => { if (el) labelElements.set(p.id, el); else labelElements.delete(p.id); }}
          className={`absolute top-0 left-0 text-center text-[13px] leading-tight whitespace-nowrap transition-[opacity,color] duration-300 [text-shadow:0_1px_6px_#04060c] ${p.id === selectedId ? 'text-star' : 'text-paper/80'} ${carried.includes(p) ? 'invisible' : ''}`}
          style={{ opacity: 0 }}
        >
          {comparing ? <><span className="block max-w-19 truncate sm:max-w-24">{p.name}</span>{width(radiusKm(p.radius))}</> : p.name}
        </span>
      ))}
      {visited?.moonLooks.slice(0, visited.moons).map((m, i) => m?.name?.trim() && (
        <span
          key={`${visited.id} ${i}`}
          data-moon-label={m.name.trim()}
          ref={(el) => { if (el) moonLabels.set(i, el); else moonLabels.delete(i); }}
          className={`absolute top-0 left-0 text-center text-[13px] leading-tight whitespace-nowrap transition-[opacity,color] duration-300 [text-shadow:0_1px_6px_#04060c] ${moon === i ? 'text-star' : 'text-paper/80'}`}
          style={{ opacity: 0 }}
        >
          {m.name.trim()}
        </span>
      ))}
      {comparing && (
        <span
          ref={(el) => { if (el) labelElements.set(STAR_ID, el); else labelElements.delete(STAR_ID); }}
          className={`absolute top-0 left-0 text-[13px] leading-tight whitespace-nowrap transition-[opacity,color] duration-300 [text-shadow:0_1px_6px_#04060c] ${starSelected ? 'text-star' : 'text-paper/80'}`}
          style={{ opacity: 0 }}
        >
          {alone ? 'Star' : STAR_INFO[star.type].label}{width(starKm(star))}
        </span>
      )}
    </div>
  );
}
