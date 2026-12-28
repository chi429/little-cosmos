import { Dices, RotateCcw } from 'lucide-react';
import { useEffect, useState } from 'react';
import * as THREE from 'three';
import {
  CLOUD_LIMITS, cloudsOf, contrastWord, nextShuffle, stormsWord, stripesWord, swirlWord, tidyClouds,
} from '../../simulation/clouds';
import { useUi } from '../../store/uiStore';
import { useUniverse } from '../../store/universeStore';
import type { Clouds, Planet } from '../../types/planet';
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
  const belt = natural(planet.color, 0.56, 0.36, 0.25);
  const spot = natural(planet.color, 0.92, 0.5, 0.34);
  return (
    <section aria-label="Clouds">
      <div className="mb-2 flex items-center justify-between">
        <h3 className="text-lg">Clouds</h3>
        <Button tone="quiet" className="-mr-3 px-3 text-sm" icon={<Dices size={16} />} onClick={() => set({ shuffle: nextShuffle(clouds.shuffle) })}>Shuffle</Button>
      </div>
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
