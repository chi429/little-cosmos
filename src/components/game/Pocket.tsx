import { takeOut } from '../../app/stones';
import { SMALL } from '../../scene/stones/portraits';
import { FINDS } from '../../simulation/finds';
import { CARDS, hasFound } from '../../simulation/materials';
import { useMissions } from '../../store/missionStore';
import { Picture } from './StonePicture';

/** Every kind of stone that somebody has found, wherever they are now. Tap one to take it out. */
export function Pocket() {
  const discoveries = useMissions((s) => s.discoveries);
  const found = FINDS.filter((f) => hasFound(f, discoveries));
  return (
    <div>
      <div role="group" aria-label="Your pocket" className="scroll-quiet flex max-h-[min(300px,38dvh)] flex-wrap justify-center gap-1 overflow-y-auto">
        {found.map((f) => (
          <button key={f} type="button" onClick={() => takeOut(f)}
            className="flex w-20 flex-col items-center gap-0.5 rounded-xl px-1 py-1.5 text-[13px] leading-tight text-soft transition-colors hover:bg-raised hover:text-paper active:scale-95">
            <Picture what={f} width={SMALL} height={SMALL} className="size-14" />
            {CARDS[f].name}
          </button>
        ))}
      </div>
      <p className="mt-1 text-center text-sm text-soft">{found.length ? 'Tap one to take it out.' : 'Pick up a stone, and it will be in here too.'}</p>
    </div>
  );
}
