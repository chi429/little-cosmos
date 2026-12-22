import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { SKY_FRAGMENT, SKY_VERTEX, STARS_FRAGMENT, STARS_VERTEX } from '../../shaders/space';
import { useIsLowQuality } from '../../store/settingsStore';
import { seeded } from '../../utils/math';
import { bakeCubemap } from '../bakeCubemap';
import { sharedUniforms, sphereLow } from '../shared';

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

  const { points, dome } = useMemo(
    () => ({
      points: new THREE.ShaderMaterial({
        vertexShader: STARS_VERTEX, fragmentShader: STARS_FRAGMENT,
        uniforms: { uTime: sharedUniforms.uTime, uPixel: sharedUniforms.uPixel },
        transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
      }),
      dome: new THREE.ShaderMaterial({
        vertexShader: SKY_VERTEX, fragmentShader: SKY_FRAGMENT,
        uniforms: { uMap: { value: null } }, side: THREE.BackSide, depthWrite: false,
      }),
    }),
    [],
  );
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
  useEffect(() => () => layers.forEach((l) => l.dispose()), [layers]);
  useEffect(() => () => { points.dispose(); dome.dispose(); }, [points, dome]);

  // The dome travels with the camera; the star layers don't, which gives parallax.
  useFrame(({ camera }) => {
    sky.current?.position.copy(camera.position);
    // A wide system needs a wider sky, or the nearest stars would drift in front of it.
    field.current?.scale.setScalar(Math.max(1, camera.position.length() / 105));
  });

  return (
    <group>
      <mesh ref={sky} geometry={sphereLow} material={dome} scale={800} renderOrder={-2} frustumCulled={false} raycast={() => null} />
      <group ref={field}>
        {layers.map((g, i) => (
          <points key={i} geometry={g} material={points} renderOrder={-1} frustumCulled={false} raycast={() => null} />
        ))}
      </group>
    </group>
  );
}
