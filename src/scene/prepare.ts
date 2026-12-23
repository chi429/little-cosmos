/**
 * Gets shaders ready before anything needs them. A graphics card builds each one the first time it
 * is drawn, and everything waits meanwhile: over a second for the opening view, and long enough to
 * miss the instant a moon breaks. Asked for ahead of time, they are built in the background.
 */
import * as THREE from 'three';

/** Longer than any device should need. Past this, carry on and let the card catch up. */
const PATIENCE = 6000;

/** The same kinds of canvas as the scene is drawn on. A shader is built for one kind only. */
const canvas = (options: THREE.RenderTargetOptions) => new THREE.WebGLRenderTarget(1, 1, options);
export const CANVASES = {
  /** Straight to the screen. */
  screen: null,
  /** Where the glow is added before anything reaches the screen; see PostEffects. */
  glow: canvas({ type: THREE.HalfFloatType, samples: 4 }),
  /** Small pictures of worlds for the interface; see PortraitRenderer. */
  portrait: canvas({ samples: 4 }),
  /** Maps of land and sky; see bakeCubemap. */
  map: canvas({ type: THREE.HalfFloatType, depthBuffer: false }),
} as const;
export type CanvasKind = keyof typeof CANVASES;

type Drawn = THREE.Mesh | THREE.Points;
const isDrawn = (o: THREE.Object3D): o is Drawn => (o as THREE.Mesh).isMesh || (o as THREE.Points).isPoints;
const shows = (o: THREE.Object3D | null): boolean => !o || (o.visible && shows(o.parent));

/** Everything in a scene that is drawn, or could be: what shows now, and what is waiting for its moment. */
export function cast(scene: THREE.Object3D) {
  const showing: Drawn[] = [];
  const waiting: Drawn[] = [];
  scene.traverse((o) => {
    if (!isDrawn(o) || !(o.material as THREE.Material).visible) return; // some are only there to be tapped
    (shows(o) ? showing : waiting).push(o);
  });
  return { showing, waiting };
}

/** Draws with the renderer set up for a kind of canvas, and puts it back as it was. */
function on(gl: THREE.WebGLRenderer, kind: CanvasKind, work: () => void) {
  const { toneMapping } = gl;
  const before = gl.getRenderTarget();
  gl.setRenderTarget(CANVASES[kind]);
  // The glow does this by itself, last of all, and switches it off for everyone else.
  if (kind === 'screen') gl.toneMapping = THREE.ACESFilmicToneMapping;
  work();
  gl.toneMapping = toneMapping;
  gl.setRenderTarget(before);
}

/** Asks for the shaders these are drawn with. Resolves once they are all ready, without holding anything up. */
export function prepare(gl: THREE.WebGLRenderer, camera: THREE.Camera, kind: CanvasKind, things: Iterable<THREE.Object3D>): Promise<void> {
  on(gl, kind, () => { for (const o of things) gl.compile(o, camera); });
  const programs = (gl.info.programs ?? []) as unknown as { isReady: () => boolean }[];
  const since = performance.now();
  return new Promise((resolve) => {
    const look = () => {
      gl.getContext().flush(); // or the browser may sit on the work for a second before starting it
      if (programs.every((p) => p.isReady()) || performance.now() - since > PATIENCE) resolve();
      else setTimeout(look, 12);
    };
    look();
  });
}

/**
 * Draws something once, in a single pixel that is about to be painted over. Being ready is only half of
 * it: the card does the rest the first time a shader is used, so it is best used first when nobody is looking.
 * On the screen this has to come just before a frame is drawn, or the pixel would show.
 */
export function drawOnce(gl: THREE.WebGLRenderer, camera: THREE.Camera, kind: CanvasKind, o: THREE.Object3D) {
  const { visible, frustumCulled } = o;
  const crowd = o as THREE.InstancedMesh;
  const { count } = crowd;
  const mask = camera.layers.mask;
  o.visible = true;
  o.frustumCulled = false;
  if (crowd.isInstancedMesh) crowd.count = Math.max(1, count);
  camera.layers.mask = o.layers.mask;
  on(gl, kind, () => {
    const size = gl.getViewport(new THREE.Vector4());
    if (kind === 'screen') gl.setViewport(0, 0, 1, 1);
    gl.render(o, camera);
    if (kind === 'screen') gl.setViewport(size);
  });
  camera.layers.mask = mask;
  if (crowd.isInstancedMesh) crowd.count = count;
  o.visible = visible;
  o.frustumCulled = frustumCulled;
}

/** One of each: things drawn the same way share a shader, so the rest have nothing left to wait for. */
export function oneOfEach<T extends THREE.Object3D>(things: Iterable<T>): T[] {
  const met = new Map<string, T>();
  for (const o of things) {
    const { vertexShader, fragmentShader, type, side, blending, transparent } = (o as unknown as THREE.Mesh).material as THREE.ShaderMaterial;
    const { attributes } = (o as unknown as THREE.Mesh).geometry;
    const key = [type, vertexShader, fragmentShader, side, blending, transparent, Object.keys(attributes).sort()].join();
    if (!met.has(key)) met.set(key, o);
  }
  return [...met.values()];
}

const sheet = new THREE.PlaneGeometry(2, 2);
/** Something to hold a material, for those that only ever fill a map or the whole screen. */
export const holding = (material: THREE.Material) => new THREE.Mesh(sheet, material);
