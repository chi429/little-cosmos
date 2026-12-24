import { useFrame } from '@react-three/fiber';
import { useEffect } from 'react';
import { endRising, keepWish, minstrels } from '../../app/wildlife';
import { herds } from '../../simulation/herds';
import { poseOf, rising, spinAt, viewAt } from '../../simulation/rising';
import { runtime } from '../../simulation/runtime';
import { stroll } from '../../simulation/stroll';

const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** The singers in the clouds of The Deep Sky: where they are while nobody can see them, and the moment they come up. */
export function SongHandling() {
  useEffect(() => () => { herds.hush = null; herds.led = null; }, []);

  // Before anybody moves, and before the camera does.
  useFrame((_, raw) => {
    const dt = Math.min(raw, 0.25);
    keepWish();
    minstrels(dt);
    const c = rising.current;
    const b = c && runtime.bodies.get(c.planetId);
    herds.led = null;
    if (!c) return;
    // The world has gone, or somebody has put the animals away.
    if (!b || herds.planetId !== c.planetId) return endRising();
    const { moments, over } = rising.advance(dt);
    const family = herds.families[c.nest];
    for (const { kind, index } of moments) {
      const animal = family?.members[index];
      if (!animal) continue;
      if (kind === 'sings') { herds.happenings.push({ kind: 'call', animal, quiet: false }); continue; }
      // Where it is by now, as the crown of cloud goes up round it.
      Object.assign(animal, poseOf(c, index));
      herds.happenings.push({ kind: 'splash', animal, leaving: kind === 'leaves' });
      if (kind === 'leaves' && index === 1) navigator.vibrate?.([30, 40, 60, 60, 140]);
    }
    if (over) return endRising();
    b.spin = spinAt(c, calm());
    b.swing = 0;
    const { facing, ...pose } = viewAt(c, calm());
    stroll.direct(c.place, facing, pose, dt, calm());
    herds.led = (a) => (a.nest === c.nest ? poseOf(c, a.index) : null);
  }, -2.85);

  return null;
}
