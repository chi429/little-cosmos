import { RotateCcw } from 'lucide-react';
import { auroraOf, auroraWord, cloudsAbove, cloudsWord, fieldOf, fieldWord, skyNote, tidySky } from '../../simulation/skies';
import { useUi } from '../../store/uiStore';
import { useUniverse } from '../../store/universeStore';
import type { Planet, Skies } from '../../types/planet';
import { Button } from '../ui/Button';
import { Slider } from '../ui/Slider';
import { Toggle } from '../ui/Toggle';

const SHARE = [0, 1] as const;

/** What is above a world: its clouds, its auroras and its magnetic field. Every world has a sky, whatever it is made of. */
export function SkyControls({ planet }: { planet: Planet }) {
  const update = useUniverse((s) => s.updatePlanet);
  const set = (patch: Skies, reframe = false) => {
    const ui = useUi.getState();
    update(planet.id, { sky: tidySky({ ...planet.sky, ...patch }) });
    // Come in close enough to watch, and for its field, step back far enough to see it.
    if (ui.view !== 'planet' || reframe) ui.setView('planet');
  };
  const { sky } = planet;
  const [clouds, aurora, field] = [cloudsAbove(planet), auroraOf(planet), fieldOf(planet)];
  const changed = sky?.clouds !== undefined || sky?.aurora !== undefined || sky?.field !== undefined;
  return (
    <section aria-label="Sky">
      <h3 className="mb-2 text-lg">Sky</h3>
      <div className="flex flex-col gap-2">
        <Slider label="Floating clouds" value={clouds} range={SHARE} step={0.01} display={cloudsWord(clouds)} onChange={(v) => set({ clouds: v })} />
        <Slider label="Auroras" value={aurora} range={SHARE} step={0.01} display={auroraWord(aurora)} onChange={(v) => set({ aurora: v })} />
        <Slider label="Magnetic field" value={field} range={SHARE} step={0.01} display={fieldWord(field)} onChange={(v) => set({ field: v })} />
        <Toggle label="See its magnetic field" checked={!!sky?.lines} onChange={(on) => set({ lines: on || undefined }, true)} />
      </div>
      <p className="mt-1 text-sm text-soft" data-testid="sky-note" aria-live="polite">{skyNote(planet)}</p>
      {changed && (
        <Button tone="quiet" className="mt-1 -ml-4 self-start text-sm text-soft" icon={<RotateCcw size={16} />}
          onClick={() => set({ clouds: undefined, aurora: undefined, field: undefined })}>Back to its natural sky</Button>
      )}
    </section>
  );
}
