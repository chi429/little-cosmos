import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { breakMoon } from '../../app/actions';
import { sound } from '../../audio/engine';
import { MOON_FRAGMENT, MOON_VERTEX } from '../../shaders/planet';
import { eclipses } from '../../simulation/eclipse';
import { moonMotion } from '../../simulation/moons';
import { MAX_MOONS, MAX_WORLDS, moonLook } from '../../simulation/planetFactory';
import { runtime } from '../../simulation/runtime';
import { useUi } from '../../store/uiStore';
import { useUniverse } from '../../store/universeStore';
import { damp } from '../../utils/math';
import { bakeCubemap } from '../bakeCubemap';
import { drawnRatio, pixelAt } from '../lens';
import { ballFor, sharedUniforms, sphereLow, sphereTiny } from '../shared';

const COUNT = MAX_WORLDS * MAX_MOONS;

function createCrowd(ball: THREE.BufferGeometry) {
  const geometry = ball.clone();
  const parents = new THREE.InstancedBufferAttribute(new Float32Array(COUNT * 4), 4);
  const tints = new THREE.InstancedBufferAttribute(new Float32Array(COUNT * 3), 3);
  const strains = new THREE.InstancedBufferAttribute(new Float32Array(COUNT), 1);
  geometry.setAttribute('aStrain', strains);
  geometry.setAttribute('aParent', parents);
  geometry.setAttribute('aTint', tints);
  return { geometry, parents, tints, strains };
}

/** Every moon in the system, drawn in two instanced calls: those large enough to look round, and the rest. */
export function Moons() {
  const gl = useThree((s) => s.gl);
  const large = useRef<THREE.InstancedMesh>(null);
  const small = useRef<THREE.InstancedMesh>(null);
  const heard = useRef(0);

  const { near, far, material } = useMemo(() => {
    const material = new THREE.ShaderMaterial({
      vertexShader: MOON_VERTEX,
      fragmentShader: MOON_FRAGMENT,
      uniforms: { ...sharedUniforms, uMap: { value: null }, uNeeded: { value: 0 } },
    });
    return { near: createCrowd(sphereLow), far: createCrowd(sphereTiny), material };
  }, []);

  useEffect(() => {
    const map = bakeCubemap(gl, 'solid', 555, 256);
    material.uniforms.uMap!.value = map.texture;
    return () => {
      map.dispose();
      near.geometry.dispose();
      far.geometry.dispose();
      material.dispose();
    };
  }, [gl, near, far, material]);

  const scratch = useMemo(
    () => ({ m: new THREE.Matrix4(), v: new THREE.Vector3(), q: new THREE.Quaternion(), s: new THREE.Matrix4(), e: new THREE.Euler(), t: new THREE.Color() }),
    [],
  );

  useFrame(({ camera, size: view, viewport }, dt) => {
    if (!large.current || !small.current) return;
    const nearby = { ...near, mesh: large.current, n: 0 };
    const distant = { ...far, mesh: small.current, n: 0 };
    const perPixel = pixelAt(camera, view) / drawnRatio(viewport.dpr);
    const { m, v, q, s, e, t } = scratch;
    const broken = moonMotion.advance(useUniverse.getState().planets, runtime.time, Math.min(dt, 0.05));
    if (broken) breakMoon(broken);
    material.uniforms.uNeeded!.value = damp(material.uniforms.uNeeded!.value, eclipses.lining && !useUi.getState().photo && !useUi.getState().spectacle ? 1 : 0, 3, Math.min(dt, 0.05));
    // The line-up compares worlds, so their moons slip away until it is over.
    const shown = 1 - runtime.gathered;
    let loudest = 0;
    const from = camera.position;
    for (const p of useUniverse.getState().planets) {
      const b = runtime.bodies.get(p.id);
      if (!b) continue;
      e.set(b.lean, 0, b.roll);
      moonMotion.of(p.id).forEach((moon, i) => {
        const { size, strain } = moon;
        loudest = Math.max(loudest, strain);
        // Its world pulls hardest on the near side, so it stretches, and shudders near the end.
        const shake = strain * strain * strain * size * 0.16;
        const at = sharedUniforms.uTime.value * 60;
        v.set(moon.x + Math.sin(at) * shake, moon.y + Math.sin(at * 1.3) * shake, moon.z + Math.cos(at * 0.9) * shake)
          .multiplyScalar(b.radius).applyEuler(e);
        const away = Math.hypot(moon.x, moon.y, moon.z) || 1;
        const x = moon.x / away;
        const y = moon.y / away;
        const z = moon.z / away;
        const w = b.radius * size * (1 - 0.1 * strain) * shown;
        const pull = b.radius * size * 0.5 * strain * shown;
        s.set(
          w + pull * x * x, pull * x * y, pull * x * z, 0,
          pull * x * y, w + pull * y * y, pull * y * z, 0,
          pull * x * z, pull * y * z, w + pull * z * z, 0,
          0, 0, 0, 1,
        );
        m.makeRotationFromQuaternion(q.setFromEuler(e)).multiply(s).setPosition(v.x + (b.x - from.x), v.y + (b.y - from.y), v.z + (b.z - from.z));
        const across = (w + pull) / (perPixel * v.setFromMatrixPosition(m).length());
        const crowd = ballFor(across, true) === sphereLow ? nearby : distant;
        const n = crowd.n++;
        crowd.mesh.setMatrixAt(n, m);
        crowd.parents.setXYZW(n, b.x - from.x, b.y - from.y, b.z - from.z, b.radius);
        t.set(moonLook(p, i).color);
        crowd.tints.setXYZ(n, t.r, t.g, t.b);
        crowd.strains.setX(n, strain);
      });
    }
    if (Math.abs(loudest - heard.current) > 0.012 || (loudest === 0 && heard.current > 0)) {
      heard.current = loudest;
      sound.strain(loudest);
    }
    for (const { mesh, n, parents, tints, strains } of [nearby, distant]) {
      mesh.count = n;
      mesh.position.copy(from);
      mesh.instanceMatrix.needsUpdate = true;
      parents.needsUpdate = true;
      tints.needsUpdate = true;
      strains.needsUpdate = true;
    }
  });

  return (
    <>
      <instancedMesh ref={large} args={[near.geometry, material, COUNT]} frustumCulled={false} raycast={() => null} />
      <instancedMesh ref={small} args={[far.geometry, material, COUNT]} frustumCulled={false} raycast={() => null} />
    </>
  );
}
