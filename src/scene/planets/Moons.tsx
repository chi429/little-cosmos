import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { MOON_FRAGMENT, MOON_VERTEX } from '../../shaders/planet';
import { MAX_MOONS, MAX_PLANETS } from '../../simulation/planetFactory';
import { runtime } from '../../simulation/runtime';
import { useUniverse } from '../../store/universeStore';
import { damp, seeded } from '../../utils/math';
import { bakeCubemap } from '../bakeCubemap';
import { sharedUniforms, sphereLow } from '../shared';
import { axialTilt } from './appearance';

const COUNT = MAX_PLANETS * MAX_MOONS;
const TINTS = ['#c9c2b8', '#a99b8c', '#b9c4cf', '#cbb090'].map((c) => new THREE.Color(c));

/** Every moon in the system, drawn in a single instanced call. */
export function Moons() {
  const gl = useThree((s) => s.gl);
  const mesh = useRef<THREE.InstancedMesh>(null);
  const sizes = useRef(new Map<string, number>());

  const { geometry, material, parents, tints } = useMemo(() => {
    const geometry = sphereLow.clone();
    const parents = new THREE.InstancedBufferAttribute(new Float32Array(COUNT * 4), 4);
    const tints = new THREE.InstancedBufferAttribute(new Float32Array(COUNT * 3), 3);
    geometry.setAttribute('aParent', parents);
    geometry.setAttribute('aTint', tints);
    const material = new THREE.ShaderMaterial({
      vertexShader: MOON_VERTEX,
      fragmentShader: MOON_FRAGMENT,
      uniforms: { ...sharedUniforms, uMap: { value: null } },
    });
    return { geometry, material, parents, tints };
  }, []);

  useEffect(() => {
    const map = bakeCubemap(gl, 'solid', 555, 256);
    material.uniforms.uMap!.value = map.texture;
    return () => {
      map.dispose();
      geometry.dispose();
      material.dispose();
    };
  }, [gl, geometry, material]);

  const scratch = useMemo(
    () => ({ m: new THREE.Matrix4(), v: new THREE.Vector3(), q: new THREE.Quaternion(), s: new THREE.Vector3(), e: new THREE.Euler() }),
    [],
  );

  useFrame((_, dt) => {
    const inst = mesh.current;
    if (!inst) return;
    const { m, v, q, s, e } = scratch;
    const live = new Set<string>();
    let n = 0;
    for (const p of useUniverse.getState().planets) {
      const b = runtime.bodies.get(p.id);
      if (!b) continue;
      e.set(...axialTilt(p));
      for (let i = 0; i < MAX_MOONS; i++) {
        const key = `${p.id}:${i}`;
        const size = damp(sizes.current.get(key) ?? 0, i < p.moons ? 1 : 0, 4, dt);
        if (size < 0.01 && i >= p.moons) {
          sizes.current.delete(key);
          continue;
        }
        live.add(key);
        sizes.current.set(key, size);
        const orbit = b.radius * ((p.rings ? 2.75 : 1.85) + i * 0.62);
        const a = seeded(p.seed, 20 + i) * 6.28 + (runtime.time * 0.62) / Math.pow(1.5 + i * 0.7, 1.5);
        const incline = (seeded(p.seed, 30 + i) - 0.5) * 0.35;
        v.set(Math.cos(a) * orbit, Math.sin(a) * orbit * incline, Math.sin(a) * orbit).applyEuler(e);
        v.x += b.x;
        v.z += b.z;
        const r = Math.min(0.34, b.radius * (0.13 + seeded(p.seed, 40 + i) * 0.09)) * size;
        q.setFromEuler(e);
        m.compose(v, q, s.setScalar(r));
        inst.setMatrixAt(n, m);
        parents.setXYZW(n, b.x, 0, b.z, b.radius);
        const t = TINTS[Math.floor(seeded(p.seed, 50 + i) * TINTS.length)]!;
        tints.setXYZ(n, t.r, t.g, t.b);
        n++;
      }
    }
    for (const k of sizes.current.keys()) if (!live.has(k)) sizes.current.delete(k);
    inst.count = n;
    inst.instanceMatrix.needsUpdate = true;
    parents.needsUpdate = true;
    tints.needsUpdate = true;
  });

  return <instancedMesh ref={mesh} args={[geometry, material, COUNT]} frustumCulled={false} raycast={() => null} />;
}
