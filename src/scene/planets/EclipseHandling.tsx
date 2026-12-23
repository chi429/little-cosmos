import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { castShadow, endEclipse, showEclipse } from '../../app/actions';
import { sound } from '../../audio/engine';
import { liningUp } from '../../missions/twoMoons';
import { SUNBEAM_FRAGMENT, SUNBEAM_VERTEX } from '../../shaders/visitors';
import { LINGER_SECONDS, eclipses, linedUp, shadowsOn, wellPlaced } from '../../simulation/eclipse';
import { moonMotion } from '../../simulation/moons';
import { runtime } from '../../simulation/runtime';
import { useMissions } from '../../store/missionStore';
import { useUi } from '../../store/uiStore';
import { useUniverse } from '../../store/universeStore';
import { damp } from '../../utils/math';
import { sharedUniforms } from '../shared';

/** Seconds after a moon is put down in which its shadow can still settle into place. */
const SETTLING = 5;
/** A moon let go this near the beam, in radians, was meant for it. */
const NEARLY = 1.2;
/** How far the beam reaches towards the star, in the world's radii. */
const BEAM = 5.2;

/**
 * Watches for two moon shadows on one world. While a mission asks for them,
 * time runs slowly, a sunbeam shows where moons should go, and one dropped
 * nearly in the right place finds its own way in.
 */
export function EclipseHandling() {
  const mesh = useRef<THREE.Mesh>(null);
  const held = useRef<number | null>(null);
  const inBeam = useRef(0);
  const geometry = useMemo(() => new THREE.CylinderGeometry(1, 1, 1, 64, 24, true).translate(0, 0.5, 0), []);
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: SUNBEAM_VERTEX, fragmentShader: SUNBEAM_FRAGMENT,
        uniforms: { uTime: sharedUniforms.uTime, uSun: sharedUniforms.uSun, uDirect: sharedUniforms.uDirect, uOpacity: { value: 0 } },
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      }),
    [],
  );
  useEffect(() => () => { geometry.dispose(); material.dispose(); }, [geometry, material]);
  const towards = useMemo(() => new THREE.Vector3(), []);

  useFrame((_, raw) => {
    const ui = useUi.getState();
    if (eclipses.advance(Math.min(raw, 0.25)) && ui.spectacle) endEclipse();

    const universe = useUniverse.getState();
    const { selectedId, planets } = universe;
    const { progress } = useMissions.getState();
    const planet = ui.view === 'planet' ? planets.find((p) => p.id === selectedId) : undefined;
    const b = planet && runtime.bodies.get(planet.id);
    eclipses.lining = planet && !ui.dialog ? liningUp(universe, progress) : null;

    const moons = planet ? moonMotion.of(planet.id) : [];
    const shadows = b ? shadowsOn(b, moons) : [];
    eclipses.lined = linedUp(shadows, moons);

    // Which moon was put down, and how long ago.
    const { pulling } = moonMotion;
    const now = pulling?.held && pulling.planetId === selectedId ? pulling.index : null;
    if (held.current !== null && now === null) eclipses.place(held.current);
    held.current = now;
    const put = eclipses.placed;
    put.ago += Math.min(raw, 0.25);

    // Out of a mission too, a shadow somebody has just cast is worth a good look.
    eclipses.lingering = !!planet && put.ago < LINGER_SECONDS && (put.ago < 1.5 && put.helped || shadows.some((s) => s.moon === put.moon));

    // A note for each shadow that lands on the face while moons are being lined up.
    const on = eclipses.lining ? shadows.filter((s) => s.off < 0.84).length : 0;
    if (on > inBeam.current && (now !== null || put.ago < SETTLING)) sound.shade(on);
    inBeam.current = on;

    if (planet && b && eclipses.lining && !put.helped && put.ago > 0.12 && moons[put.moon] && moons[put.moon]!.orbit !== 'pulled') {
      put.helped = true;
      const m = moons[put.moon]!;
      const away = Math.hypot(b.x, b.z) || 1;
      const off = Math.acos(Math.min(1, Math.max(-1, (-m.x * b.x - m.z * b.z) / away / (Math.hypot(m.x, m.z) || 1))));
      if (off < NEARLY && !wellPlaced(put.moon, shadows, moons)) castShadow(planet.id, put.moon);
    }
    if (planet && eclipses.lined && !put.shown && put.ago > 0.6 && put.ago < SETTLING && !ui.spectacle && !ui.photo && !ui.dialog) {
      put.shown = true;
      showEclipse(planet.id);
    }

    if (!mesh.current) return;
    const u = material.uniforms.uOpacity!;
    const guide = eclipses.lining && !progress.flags.includes('lined-up') && !ui.spectacle && !ui.photo;
    u.value = damp(u.value, guide ? (now !== null ? 1 : 0.7) : 0, guide ? 2.5 : 5, Math.min(raw, 0.05));
    mesh.current.visible = u.value > 0.01 && !!b;
    if (!b) return;
    mesh.current.position.set(b.x, b.y, b.z);
    mesh.current.quaternion.setFromUnitVectors(THREE.Object3D.DEFAULT_UP, towards.set(-b.x, 0, -b.z).normalize());
    mesh.current.scale.set(b.radius * 0.94, Math.min(b.radius * BEAM, Math.hypot(b.x, b.z)), b.radius * 0.94);
  }, -1);

  return <mesh ref={mesh} geometry={geometry} material={material} visible={false} frustumCulled={false} renderOrder={3} raycast={() => null} />;
}
