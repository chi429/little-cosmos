import { labelElements } from '../../scene/Labels';
import { useUi } from '../../store/uiStore';
import { useSettings } from '../../store/settingsStore';
import { useUniverse } from '../../store/universeStore';

export function PlanetLabels() {
  const planets = useUniverse((s) => s.planets);
  const selectedId = useUniverse((s) => s.selectedId);
  const show = useSettings((s) => s.showLabels);
  const spectacle = useUi((s) => s.spectacle);
  return (
    <div className={`pointer-events-none absolute inset-0 overflow-hidden transition-opacity duration-300 ${show ? '' : 'invisible'} ${spectacle ? 'opacity-0' : ''}`} aria-hidden="true">
      {planets.map((p) => (
        <span
          key={p.id}
          data-planet-label={p.name}
          ref={(el) => { if (el) labelElements.set(p.id, el); else labelElements.delete(p.id); }}
          className={`absolute top-0 left-0 text-[13px] whitespace-nowrap transition-[opacity,color] duration-300 [text-shadow:0_1px_6px_#04060c] ${p.id === selectedId ? 'text-star' : 'text-paper/80'}`}
          style={{ opacity: 0 }}
        >
          {p.name}
        </span>
      ))}
    </div>
  );
}
