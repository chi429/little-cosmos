import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useUi } from '../../store/uiStore';
import { useUniverse } from '../../store/universeStore';
import { damp } from '../../utils/math';

export const rod = new THREE.CylinderGeometry(0.011, 0.011, 3, 8);

export const createAxisMaterial = () => new THREE.MeshBasicMaterial({ color: '#f2c879', transparent: true, opacity: 0 });

/** The line a world spins around, shown while its tilt is being set. */
export function Axis({ planetId }: { planetId: string }) {
  const mesh = useRef<THREE.Mesh>(null);
  const material = useMemo(createAxisMaterial, []);
  useEffect(() => () => material.dispose(), [material]);
  useFrame((_, dt) => {
    const shown = useUi.getState().tuningTilt && useUniverse.getState().selectedId === planetId;
    material.opacity = damp(material.opacity, shown ? 0.9 : 0, 6, dt);
    if (mesh.current) mesh.current.visible = material.opacity > 0.01;
  });
  return <mesh ref={mesh} geometry={rod} material={material} visible={false} raycast={() => null} />;
}
