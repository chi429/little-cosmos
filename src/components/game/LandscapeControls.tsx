import { Dices, Hand, RotateCcw } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { LIKENESSES, REAL, takeAfter } from '../../simulation/likeness';
import { LAND_INFO, LIMITS, MAX_SHUFFLES } from '../../simulation/planetFactory';
import { useUi } from '../../store/uiStore';
import { useUniverse } from '../../store/universeStore';
import type { LandKind, Landscape, Likeness, Planet } from '../../types/planet';
import { Button } from '../ui/Button';
import { Slider } from '../ui/Slider';

const ICONS: Record<LandKind, ReactNode> = {
  natural: <path d="M3 21c5-8 9-8 13 0 3-6 8-6 13 0M3 26h26" />,
  mountains: <path d="M3 26 12 8l5.5 10L21 12l8 14zM9 14l3 2.5 3-2.5" />,
  canyons: <path d="M3 8h8v6h2.5v6H16v6M29 8h-8v6h-2.5v6H16" />,
  craters: <><ellipse cx="12" cy="20" rx="8.5" ry="4" /><ellipse cx="23" cy="10" rx="5" ry="2.4" /><ellipse cx="26" cy="25" rx="3" ry="1.5" /></>,
  volcanoes: <path d="M4 26l8-13h8l8 13zM12 13c2 2.6 6 2.6 8 0M16 8.500V4M11.5 8.5 9.5 5.500M20.5 8.500l2-3" />,
  dunes: <path d="M3 12c6-6 9 3 13 0s8-5 13 0M3 19c6-6 9 3 13 0s8-5 13 0M3 26c6-6 9 3 13 0s8-5 13 0" />,
  islands: <path d="M8 17c1-5 4-7 8-7s6 3 8 7M3 21c3-2.5 5 2 8.5 0s5.5-2 8.5 0 5.5 2 9 0M7 26c3-2 5 1.5 8 0s5-1.5 9 0" />,
};

/** Each of them as it looks from a long way off. */
const FACES: Record<Likeness, string> = {
  mercury: 'radial-gradient(circle at 62% 30%, #d9d3c8 0 7%, transparent 16%), radial-gradient(circle at 30% 62%, #7d746b 0 12%, transparent 20%), #9a9085',
  venus: 'linear-gradient(168deg, transparent 38%, #f3d59c 46% 52%, transparent 62%), linear-gradient(168deg, #e2ae63, #b7752f)',
  earth: 'radial-gradient(ellipse at 34% 36%, #7f9450 0 20%, transparent 27%), radial-gradient(ellipse at 66% 66%, #b99f66 0 17%, transparent 24%), radial-gradient(ellipse at 50% 2%, #f4f7f8 0 14%, transparent 20%), #1f5f8f',
  moon: 'radial-gradient(circle at 36% 34%, #6f6c68 0 17%, transparent 25%), radial-gradient(circle at 64% 42%, #77736e 0 13%, transparent 21%), #c0bbb1',
  mars: 'radial-gradient(ellipse at 50% 0%, #f6efe8 0 10%, transparent 17%), radial-gradient(ellipse at 40% 66%, #6f3a2a 0 22%, transparent 34%), #c66b3d',
  io: 'radial-gradient(circle at 34% 60%, #4d2a18 0 6%, #c9602c 13%, transparent 24%), radial-gradient(circle at 68% 34%, #fbf3d4 0 15%, transparent 28%), #e3c352',
  europa: 'linear-gradient(118deg, transparent 43%, #9a5f42 46% 48%, transparent 51%), linear-gradient(38deg, transparent 55%, #a8704f 57% 59%, transparent 62%), linear-gradient(160deg, transparent 30%, #a8704f 31% 32%, transparent 34%), #e6ddcd',
  titan: 'linear-gradient(178deg, transparent 46%, #6d4420 52% 60%, transparent 68%), #d29a49',
  pluto: 'radial-gradient(circle at 44% 58%, #f8ecdc 0 18%, transparent 25%), radial-gradient(circle at 64% 56%, #f3e4d0 0 16%, transparent 23%), linear-gradient(transparent 58%, #6b3f30 84%), #c9a884',
};
const SHADE = 'radial-gradient(circle at 34% 30%, transparent 42%, rgb(4 6 12 / 0.62) 100%)';

/** Come in close enough to watch the ground change. */
const moveInClose = () => {
  const ui = useUi.getState();
  if (ui.view !== 'planet') ui.setView('planet');
};

/** Taking away everything made by hand can't be undone, so it asks first. */
function PutBack({ id, onConfirm }: { id: string; onConfirm: () => void }) {
  const [asking, setAsking] = useState(false);
  useEffect(() => setAsking(false), [id]);
  if (!asking) return <Button tone="quiet" className="-ml-4 self-start text-sm text-soft" icon={<RotateCcw size={16} />} onClick={() => setAsking(true)}>Remove what I shaped</Button>;
  return (
    <div className="flex items-center gap-2">
      <span className="mr-auto text-sm text-soft">Remove it all?</span>
      <Button tone="quiet" className="px-3" onClick={() => setAsking(false)}>Keep</Button>
      <Button tone="danger" className="px-3" onClick={onConfirm}>Remove</Button>
    </div>
  );
}

export function LandscapeControls({ planet }: { planet: Planet }) {
  const update = useUniverse((s) => s.updatePlanet);
  const { land } = planet;
  const set = (patch: Partial<Landscape>) => {
    moveInClose();
    update(planet.id, { land: { ...land, ...patch } });
  };
  const copy = (like: Likeness) => {
    moveInClose();
    update(planet.id, takeAfter(planet, like));
  };
  const shuffle = () => set({ shuffle: (land.shuffle + 1 + Math.floor(Math.random() * MAX_SHUFFLES)) % (MAX_SHUFFLES + 1) });
  return (
    <section aria-label="Landscape">
      <div className="mb-2 flex items-center justify-between">
        <h3 className="text-lg">Landscape</h3>
        {!land.like && <Button tone="quiet" className="-mr-3 px-3 text-sm" icon={<Dices size={16} />} onClick={shuffle}>Shuffle</Button>}
      </div>
      <div className="-mx-1 grid grid-cols-4 gap-1" role="group" aria-label="Kind of land">
        {(Object.keys(LAND_INFO) as LandKind[]).map((kind) => (
          <button key={kind} type="button" aria-pressed={!land.like && kind === land.kind} onClick={() => set({ kind, like: undefined })}
            className={`flex min-h-16 flex-col items-center justify-center gap-1 rounded-xl py-1.5 text-[13px] leading-tight transition-colors ${!land.like && kind === land.kind ? 'bg-raised-2 text-star' : 'text-soft hover:bg-raised hover:text-paper'}`}>
            <svg viewBox="0 0 32 32" className="size-8" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{ICONS[kind]}</svg>
            {LAND_INFO[kind].label}
          </button>
        ))}
      </div>
      <h4 className="mt-3 text-soft">Like a real world</h4>
      <div className="-mx-1 grid grid-cols-5 gap-y-1" role="group" aria-label="Like a real world">
        {LIKENESSES.map((like) => (
          <button key={like} type="button" aria-pressed={like === land.like} onClick={() => copy(like)}
            className={`flex min-h-16 min-w-0 flex-col items-center justify-center gap-1.5 rounded-xl py-1.5 text-[13px] leading-tight transition-colors ${like === land.like ? 'bg-raised-2 text-star' : 'text-soft hover:bg-raised hover:text-paper'}`}>
            <span aria-hidden="true" className="size-8 rounded-full" style={{ background: `${SHADE}, ${FACES[like]}` }} />
            {REAL[like].label}
          </button>
        ))}
      </div>
      <p className="mt-1 mb-2 text-sm text-soft">{land.like ? REAL[land.like].blurb : LAND_INFO[land.kind].blurb}</p>
      <div className="flex flex-col gap-2">
        <Slider label="Land height" value={land.height} range={LIMITS.landHeight} step={0.05} display={land.height < 0.05 ? 'Flat' : `${Math.round(land.height * 100)}%`} onChange={(height) => set({ height })} />
        <Slider label="Land detail" value={land.detail} range={LIMITS.landDetail} step={0.05} display={land.detail < 0.8 ? 'Broad' : land.detail < 1.35 ? 'Balanced' : 'Fine'} onChange={(detail) => set({ detail })} />
      </div>
      <div className="mt-3 flex flex-col gap-1">
        <Button icon={<Hand size={18} />} onClick={() => useUi.getState().setSculpting(true)}>Shape it by hand</Button>
        {!!land.shaped?.length && <PutBack id={planet.id} onConfirm={() => set({ shaped: undefined })} />}
      </div>
    </section>
  );
}
