import { Dices, RotateCcw } from 'lucide-react';
import { useEffect, useState } from 'react';
import * as THREE from 'three';
import { makeLikeGiant } from '../../app/actions';
import {
  CLOUD_LIMITS, cloudsOf, contrastWord, nextShuffle, stormsWord, stripesWord, swirlWord, tidyClouds,
} from '../../simulation/clouds';
import { GIANTS_WE_KNOW, GIANT_LIKES, giantLike } from '../../simulation/giants';
import { useUi } from '../../store/uiStore';
import { useUniverse } from '../../store/universeStore';
import type { Clouds, GiantLike, Planet } from '../../types/planet';
import { Button } from '../ui/Button';
import { ColourField } from '../ui/ColourField';
import { Slider } from '../ui/Slider';

/** Red-brown like the belts of Jupiter, tan, slate, the blue of deep water, wine and moss. */
const BELT_SWATCHES = ['#7c4a30', '#a47a4c', '#5b6078', '#2f5488', '#7a3d50', '#4f6b55'];
/** Brick red like the Great Red Spot, the white of the ovals beside it, the dark of the spot Neptune had, amber and violet. */
const SPOT_SWATCHES = ['#c4502c', '#f3ecdc', '#27365f', '#e2a43c', '#8a54b4'];

const shade = new THREE.Color();
/** What a part of its clouds takes after the rest by: the same sums as in GAS_LOOK. */
const natural = (color: string, r: number, g: number, b: number) => {
  shade.set(color);
  return `#${shade.setRGB(shade.r * r, shade.g * g, shade.b * b).getHexString()}`;
};

/** Each of them as it looks from a long way off. */
const FACES: Record<GiantLike, string> = {
  jupiter: 'radial-gradient(ellipse at 64% 66%, #c4562f 0 9%, transparent 13%), linear-gradient(174deg, #a98f78 8%, #eadbc0 20%, #99623f 32% 40%, #f1e6d2 46% 54%, #a5694a 60% 69%, #e6d3b5 76%, #a08a78 92%)',
  saturn: 'linear-gradient(168deg, transparent 47%, #f0dcb4 48% 51%, #7d6641 52%, transparent 54%), linear-gradient(168deg, #b89c68, #ecd7a6 40%, #d5b880 62%, #b0925f)',
  uranus: 'linear-gradient(100deg, #c9ecec, #a4d8de 60%, #8fc8d2)',
  neptune: 'radial-gradient(ellipse at 62% 34%, #f3fafd 0 5%, transparent 10%), radial-gradient(ellipse at 38% 62%, #33547f 0 10%, transparent 18%), linear-gradient(172deg, #6b9fd2, #8fc0e6 50%, #5f93c8)',
  'blue-glass': 'linear-gradient(170deg, #2a58b4, #4a7fd6 34%, #173a86 52%, #3a69c2 74%, #173a86)',
  coal: 'radial-gradient(circle at 70% 70%, #4a1c14, transparent 60%), linear-gradient(172deg, #242026, #0d0b0e 45%, #221d22 70%, #0d0b0e)',
};
const SHADE = 'radial-gradient(circle at 34% 30%, transparent 42%, rgb(4 6 12 / 0.62) 100%)';

/** Come in close enough to watch the clouds change. */
const moveInClose = () => {
  const ui = useUi.getState();
  if (ui.view !== 'planet') ui.setView('planet');
};

/** Putting its clouds back loses whatever was chosen for them, so it asks first. */
function PutBack({ id, onConfirm }: { id: string; onConfirm: () => void }) {
  const [asking, setAsking] = useState(false);
  useEffect(() => setAsking(false), [id]);
  if (!asking) return <Button tone="quiet" className="-ml-4 self-start text-sm text-soft" icon={<RotateCcw size={16} />} onClick={() => setAsking(true)}>Put its clouds back</Button>;
  return (
    <div className="flex items-center gap-2">
      <span className="mr-auto text-sm text-soft">As they formed?</span>
      <Button tone="quiet" className="px-3" onClick={() => setAsking(false)}>Keep</Button>
      <Button tone="danger" className="px-3" onClick={onConfirm}>Put back</Button>
    </div>
  );
}

/** How a giant's clouds are arranged. It has no land to shape, so this is what there is to shape instead. */
export function CloudControls({ planet }: { planet: Planet }) {
  const update = useUniverse((s) => s.updatePlanet);
  const clouds = cloudsOf(planet);
  const set = (patch: Partial<Clouds>) => {
    moveInClose();
    update(planet.id, { clouds: tidyClouds({ ...clouds, ...patch }) });
  };
  const like = giantLike(planet);
  const belt = natural(planet.color, 0.56, 0.36, 0.25);
  const spot = natural(planet.color, 0.92, 0.5, 0.34);
  return (
    <section aria-label="Clouds">
      <div className="mb-2 flex items-center justify-between">
        <h3 className="text-lg">Clouds</h3>
        <Button tone="quiet" className="-mr-3 px-3 text-sm" icon={<Dices size={16} />} onClick={() => set({ shuffle: nextShuffle(clouds.shuffle), like: undefined })}>Shuffle</Button>
      </div>
      <h4 className="text-soft">Like a real giant</h4>
      <div className="-mx-1 grid grid-cols-3 gap-y-1" role="group" aria-label="Like a real giant">
        {GIANT_LIKES.map((g) => (
          <button key={g} type="button" aria-pressed={g === like} onClick={() => makeLikeGiant(planet, g)}
            className={`flex min-h-16 min-w-0 flex-col items-center justify-center gap-1.5 rounded-xl py-1.5 text-[13px] leading-tight transition-colors ${g === like ? 'bg-raised-2 text-star' : 'text-soft hover:bg-raised hover:text-paper'}`}>
            <span aria-hidden="true" className="size-9 rounded-full" style={{ background: `${SHADE}, ${FACES[g]}` }} />
            {GIANTS_WE_KNOW[g].label}
          </button>
        ))}
      </div>
      <p className="mt-1 mb-2 text-sm text-soft" data-testid="giant-note">{like ? GIANTS_WE_KNOW[like].blurb : 'One tap changes its clouds, colours, tilt and rings. Its name, size, orbit and moons stay as they are.'}</p>
      <div className="flex flex-col gap-2">
        <Slider label="Stripes" value={clouds.stripes} range={CLOUD_LIMITS.stripes} step={0.05} display={stripesWord(clouds.stripes)} onChange={(stripes) => set({ stripes })} />
        <Slider label="Stripe strength" value={clouds.contrast} range={CLOUD_LIMITS.contrast} step={0.05} display={contrastWord(clouds.contrast)} onChange={(contrast) => set({ contrast })} />
        <Slider label="Swirl" value={clouds.swirl} range={CLOUD_LIMITS.swirl} step={0.05} display={swirlWord(clouds.swirl)} onChange={(swirl) => set({ swirl })} />
        <Slider label="Storms" value={clouds.storms} range={CLOUD_LIMITS.storms} step={0.05} display={stormsWord(clouds.storms)} onChange={(storms) => set({ storms })} />
        <ColourField legend="Stripe colour" prefix="Stripe colour" colors={BELT_SWATCHES} value={clouds.belts ?? belt}
          plain={{ color: belt, face: belt, chosen: !clouds.belts, onChoose: () => set({ belts: undefined }) }} onChange={(belts) => set({ belts })} />
        <ColourField legend="Storm colour" prefix="Storm colour" colors={SPOT_SWATCHES} value={clouds.spots ?? spot}
          plain={{ color: spot, face: spot, chosen: !clouds.spots, onChoose: () => set({ spots: undefined }) }} onChange={(spots) => set({ spots })} />
      </div>
      <p className="mt-1 text-sm text-soft">Its stripes are winds, blowing east in one and west in the next. Jupiter’s are bold, and one of its storms is wider than Earth.</p>
      {planet.clouds && <div className="mt-2 flex flex-col"><PutBack id={planet.id} onConfirm={() => { moveInClose(); update(planet.id, { clouds: undefined }); }} /></div>}
    </section>
  );
}
