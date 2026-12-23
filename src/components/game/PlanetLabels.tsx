import { labelElements } from '../../scene/Labels';
import { useUi } from '../../store/uiStore';
import { useSettings } from '../../store/settingsStore';
import { useUniverse } from '../../store/universeStore';
import { radiusKm } from '../../simulation/planetFactory';
import { STAR_ID, starKm } from '../../simulation/sizes';
import { kmWide } from '../../utils/math';

export function PlanetLabels() {
  const planets = useUniverse((s) => s.planets);
  const selectedId = useUniverse((s) => s.selectedId);
  const show = useSettings((s) => s.showLabels);
  const star = useUniverse((s) => s.star);
  const starSelected = useUniverse((s) => s.starSelected);
  const aside = useUi((s) => s.spectacle || s.photo);
  const comparing = useUi((s) => s.view === 'sizes');
  const width = (km: number) => <span className="block text-xs text-soft tabular-nums">{kmWide(km)}</span>;
  return (
    <div className={`pointer-events-none absolute inset-0 overflow-hidden transition-opacity duration-300 ${show || comparing ? '' : 'invisible'} ${aside ? 'opacity-0' : ''}`} aria-hidden="true">
      {planets.map((p) => (
        <span
          key={p.id}
          data-planet-label={p.name}
          ref={(el) => { if (el) labelElements.set(p.id, el); else labelElements.delete(p.id); }}
          className={`absolute top-0 left-0 text-center text-[13px] leading-tight whitespace-nowrap transition-[opacity,color] duration-300 [text-shadow:0_1px_6px_#04060c] ${p.id === selectedId ? 'text-star' : 'text-paper/80'}`}
          style={{ opacity: 0 }}
        >
          {comparing ? <><span className="block max-w-19 truncate sm:max-w-24">{p.name}</span>{width(radiusKm(p.radius))}</> : p.name}
        </span>
      ))}
      {comparing && (
        <span
          ref={(el) => { if (el) labelElements.set(STAR_ID, el); else labelElements.delete(STAR_ID); }}
          className={`absolute top-0 left-0 text-[13px] leading-tight whitespace-nowrap transition-[opacity,color] duration-300 [text-shadow:0_1px_6px_#04060c] ${starSelected ? 'text-star' : 'text-paper/80'}`}
          style={{ opacity: 0 }}
        >
          Star{width(starKm(star))}
        </span>
      )}
    </div>
  );
}
