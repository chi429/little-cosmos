import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { SHARP_SKY_FRAGMENT, SKY_FRAGMENT, SKY_VERTEX, STARS_FRAGMENT, STARS_VERTEX } from '../../shaders/space';
import { VANISHING_STAR } from '../../missions/vanishingStar';
import { ageing } from '../../simulation/ageing';
import { SKY_TINTS } from '../../simulation/sky';
import { useMissions } from '../../store/missionStore';
import { useIsLowQuality } from '../../store/settingsStore';
import { useUniverse } from '../../store/universeStore';
import { damp, seeded } from '../../utils/math';
import { bakeCubemap } from '../bakeCubemap';
import { lens } from '../lens';
import { sharedUniforms, sphereLow } from '../shared';
import { cloudSky, paintCloud } from './cloudSky';

const goal = new THREE.Color();
const PALETTE = ['#ffffff', '#cfdcff', '#aac4ff', '#fff0d6', '#ffd9ae', '#ffc4a0'].map((c) => new THREE.Color(c));

/** Stars at several depths, denser along the nebula's band. */
function starGeometry(count: number, near: number, far: number, seed: number) {
  const pos = new Float32Array(count * 3);
  const col = new Float32Array(count * 3);
  const size = new Float32Array(count);
  const phase = new Float32Array(count);
  const axis = new THREE.Vector3(0.32, 0.88, -0.34).normalize();
  const v = new THREE.Vector3();
  let k = 0;
  for (let i = 0; i < count; i++) {
    const r = () => seeded(seed, k++);
    do {
      const z = r() * 2 - 1;
      const a = r() * Math.PI * 2;
      const s = Math.sqrt(1 - z * z);
      v.set(Math.cos(a) * s, z, Math.sin(a) * s);
    } while (r() > 0.34 + 0.66 * Math.exp(-Math.pow(v.dot(axis) * 2.4, 2)));
    v.multiplyScalar(near + r() * (far - near)).toArray(pos, i * 3);
    const bright = Math.pow(r(), 14);
    size[i] = 1.1 + r() * 0.5 + bright * 2.4;
    phase[i] = r();
    const c = PALETTE[Math.floor(r() * PALETTE.length)]!;
    const l = 0.2 + 0.7 * Math.pow(r(), 2) + bright * 0.9;
    col.set([c.r * l, c.g * l, c.b * l], i * 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('aColor', new THREE.BufferAttribute(col, 3));
  g.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
  g.setAttribute('aPhase', new THREE.BufferAttribute(phase, 1));
  return g;
}

export function Sky() {
  const gl = useThree((s) => s.gl);
  const low = useIsLowQuality();
  const sky = useRef<THREE.Mesh>(null);
  const field = useRef<THREE.Group>(null);

  const { points, dome, sharp } = useMemo(
    () => {
      const uniforms = {
        uMap: { value: null }, uCloudMap: { value: null }, uCloud: { value: 0 }, uTinted: { value: 0 },
        uMain: { value: new THREE.Color() }, uAccent: { value: new THREE.Color() },
      };
      const domed = (fragmentShader: string) => new THREE.ShaderMaterial({ vertexShader: SKY_VERTEX, fragmentShader, uniforms, side: THREE.BackSide, depthWrite: false });
      return {
        points: new THREE.ShaderMaterial({
          vertexShader: STARS_VERTEX, fragmentShader: STARS_FRAGMENT,
          uniforms: { uTime: sharedUniforms.uTime, uPixel: sharedUniforms.uPixel },
          transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
        }),
        dome: domed(SKY_FRAGMENT),
        /** For wallpapers with a cloud in them. */
        sharp: domed(SHARP_SKY_FRAGMENT),
      };
    },
    [],
  );
  useEffect(() => {
    lens.sharpen = (on) => { if (sky.current) sky.current.material = on && dome.uniforms.uCloud!.value > 0.001 ? sharp : dome; };
    return () => { lens.sharpen = null; };
  }, [dome, sharp]);
  const layers = useMemo(() => {
    const n = low ? 0.5 : 1;
    return [
      starGeometry(7000 * n, 420, 620, 3.1),
      starGeometry(2400 * n, 210, 330, 5.7),
      starGeometry(500 * n, 120, 180, 9.2),
    ];
  }, [low]);

  useEffect(() => {
    const map = bakeCubemap(gl, 'nebula', 1, low ? 384 : 768);
    dome.uniforms.uMap!.value = map.texture;
    return () => map.dispose();
  }, [gl, low, dome]);
  // The cloud has a map of its own, painted in good time while its star is still young.
  const cloudy = useUniverse((s) => s.sky.cloud);
  const wanted = useMissions((s) => (s.progress.missionId === 'red-giant' || s.progress.missionId === VANISHING_STAR) && s.progress.status === 'active') || cloudy;
  const painting = useRef<ReturnType<typeof paintCloud> | null>(null);
  /** The latest one to be finished. It stays up while a sharper or softer one is painted. */
  const painted = useRef<THREE.WebGLCubeRenderTarget | null>(null);
  useEffect(() => {
    if (!wanted) return;
    const p = paintCloud(gl, low ? 384 : 768);
    painting.current = p;
    return () => {
      painting.current = null;
      if (painted.current !== p.target) p.target.dispose();
    };
  }, [gl, low, wanted]);
  useEffect(() => () => {
    painted.current?.dispose();
    painted.current = cloudSky.texture = dome.uniforms.uCloudMap!.value = null;
  }, [gl, dome, wanted]);
  useEffect(() => () => layers.forEach((l) => l.dispose()), [layers]);
  useEffect(() => () => { points.dispose(); dome.dispose(); sharp.dispose(); }, [points, dome, sharp]);

  // The dome travels with the camera; the star layers don't, which gives parallax.
  const begun = useRef(false);
  useFrame(({ camera }, dt) => {
    // Past the nearest thing the camera can see, which is a long way off when it is far back itself.
    sky.current?.position.copy(camera.position);
    sky.current?.scale.setScalar(Math.max(800, camera.position.length() * 0.05));
    const latest = painting.current;
    if (latest?.step() && painted.current !== latest.target) {
      painted.current?.dispose();
      painted.current = latest.target;
      cloudSky.texture = dome.uniforms.uCloudMap!.value = latest.target.texture;
    }
    const u = dome.uniforms;
    const { tint, cloud } = useUniverse.getState().sky;
    const settling = ageing.settled;
    const share = !cloudSky.texture ? 0 : settling === null ? (cloud ? 1 : 0) : Math.max(settling, cloud ? 1 : 0);
    // Straight there the first time, so nobody sees the sky change as the game opens.
    const k = begun.current ? 1 - Math.exp(-2.2 * Math.min(dt, 0.05)) : 1;
    u.uCloud!.value = settling === null ? damp(u.uCloud!.value, share, begun.current ? 1.6 : 1e3, Math.min(dt, 0.05)) : share;
    const { main, accent } = SKY_TINTS[tint];
    if (tint !== 'midnight') {
      const from = u.uTinted!.value < 0.01 ? 1 : k; // nothing of the old colour is showing
      (u.uMain!.value as THREE.Color).lerp(goal.setRGB(...main), from);
      (u.uAccent!.value as THREE.Color).lerp(goal.setRGB(...accent), from);
    }
    u.uTinted!.value += ((tint === 'midnight' ? 0 : 1) - u.uTinted!.value) * k;
    begun.current = true;
    // A wide system needs a wider sky, or the nearest stars would drift in front of it.
    field.current?.scale.setScalar(Math.max(1, camera.position.length() / 105));
  });

  return (
    <group>
      <mesh ref={sky} geometry={sphereLow} material={dome} scale={800} renderOrder={-2} frustumCulled={false} raycast={() => null} />
      {/* Never seen. It is here to have its shader made ready along with everything else. */}
      {cloudy && <mesh geometry={sphereLow} material={sharp} visible={false} raycast={() => null} />}
      <group ref={field}>
        {layers.map((g, i) => (
          <points key={i} geometry={g} material={points} renderOrder={-1} frustumCulled={false} raycast={() => null} />
        ))}
      </group>
    </group>
  );
}
