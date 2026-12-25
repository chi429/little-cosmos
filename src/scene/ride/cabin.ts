/** What there is inside the ship: a bubble of glass, a brass shelf round it, a lamp, and two small things that nobody has tied down. */
import * as THREE from 'three';
import { damp, smoothstep } from '../../utils/math';

/** The light in here is whatever comes in through the glass, so it is taken from the view itself: what is overhead, and what is underneath. */
const OUTSIDE = /* glsl */ `
uniform sampler2D uSeen;
vec3 part(float from){vec3 c=vec3(0.);for(int i=0;i<6;i++)for(int j=0;j<3;j++)c+=min(texture2D(uSeen,vec2((float(i)+.5)/6.,from+(float(j)+.5)*.16)).rgb,vec3(2.5));return c/18.;}
void look(){vAbove=part(.52)*.95+.008;vBelow=part(.0)*.95+.006;}
`;
const VERTEX = /* glsl */ `
varying vec3 vN,vAt,vOwn,vAbove,vBelow;
${OUTSIDE}
void main(){look();vOwn=position;vec4 w=modelMatrix*vec4(position,1.);vAt=w.xyz;vN=normalize(mat3(modelMatrix)*normal);gl_Position=projectionMatrix*viewMatrix*w;}
`;
/** Lit by whatever is outside, from above and from below, and by the ship's own lamp. Metal has no colour of its own but what it mirrors. */
const FRAGMENT = /* glsl */ `
varying vec3 vN,vAt,vOwn,vAbove,vBelow;uniform vec3 uTint,uPencil,uAlong,uStar;uniform float uShine,uBulb,uLampOn;
/** What there is to be mirrored: light above, less of it below, and the dark ribs and edges of the ship in between. */
vec3 round_(vec3 r){
  float up=smoothstep(-.35,.55,r.y),bars=smoothstep(.10,.42,abs(sin(atan(r.x,r.z)*3.+.5)));
  float patch_=.55+.45*sin(r.x*5.3+sin(r.y*6.+1.)*1.4)*sin(r.z*4.1+r.y*5.2);
  return mix(vBelow*.75,vAbove*1.25,up)*mix(.22,1.,bars)*(.30+1.05*patch_*patch_);
}
/** How much of the light gets past something that lies on the shelf, or hangs over it. */
float under(vec3 at,vec3 from,float wide){float high=max(from.y-at.y,0.);vec2 off=at.xz-from.xz;return 1.-.62*exp(-dot(off,off)/(wide*wide+high*high*.35))/(1.+high*7.);}
void main(){
  vec3 n=normalize(vN),w=normalize(vAt);if(dot(n,w)>0.)n=-n;
  vec3 from=vec3(0.,.98,0.)-vAt,to=normalize(from);float near_=1./(.4+dot(from,from));
  vec3 lamp=vec3(1.25,.98,.68)*uLampOn*near_;
  float shade=1.;
  if(uShine>.7&&uBulb<.5){
    float s=clamp(dot(vAt-uPencil,uAlong),-.16,.17);
    shade=under(vAt,uPencil+uAlong*s,.030)*under(vAt,uStar,.052);
    // Turned on a lathe, so it is all fine rings, and each throws the light a little its own way.
    float turned=sin(length(vOwn.xz)*1400.)*.5+sin(length(vOwn.xz)*610.+1.)*.5;
    n=normalize(n+vec3(normalize(vOwn.xz+1e-4)*turned*.055,0.).xzy);
  }
  vec3 r=reflect(w,n);float rim=pow(1.-max(dot(n,-w),0.),5.);
  vec3 plain=uTint*(mix(vBelow,vAbove,n.y*.5+.5)*(.35+.65*max(dot(n,normalize(vec3(.35,.8,.45))),0.))+lamp*max(dot(n,to),0.)*.75+.010);
  vec3 metal=mix(uTint,vec3(1.),rim)*(round_(r)*1.05+lamp*(pow(max(dot(r,to),0.),24.)*2.6+.10)+.008);
  gl_FragColor=vec4(mix(plain,metal,uShine)*shade+vec3(1.9,1.45,.92)*uBulb*uLampOn,1.);
}
`;
const GLASS = /* glsl */ `
varying vec3 vN,vAt,vOwn,vAbove,vBelow;uniform float uLampOn;
void main(){
  vec3 d=normalize(vAt);
  // Only what it throws back can be seen of it: the lamp, twice over, and the shelf along the bottom.
  float a=pow(max(dot(d,normalize(vec3(.52,.42,-.74))),0.),260.),b=pow(max(dot(d,normalize(vec3(-.60,.30,-.74))),0.),900.);
  float arc=smoothstep(.030,.0,abs(length(d.xy-vec2(.30,.10))-.62))*smoothstep(.1,.7,d.x)*smoothstep(.0,.5,-d.z);
  gl_FragColor=vec4(vec3(1.,.86,.66)*(a*.16+b*.22)*uLampOn+(vAbove*.5+vBelow*.5+.02)*arc*.055,0.);
}
`;
/** What only shines leaves the view behind it as it was. */
const DUST = /* glsl */ `
attribute float aOwn;uniform float uTime,uDrift,uSize;varying float vB;varying vec3 vAbove,vBelow;
${OUTSIDE}
void main(){look();
  vec3 p=position+vec3(sin(uTime*.11+aOwn*40.),sin(uTime*.09+aOwn*23.),cos(uTime*.10+aOwn*31.))*(.03+.09*uDrift);
  p.y=mix(max(p.y-.45,-.84),p.y,uDrift);
  vec4 v=modelViewMatrix*vec4(p,1.);vB=(.35+.65*fract(aOwn*17.))*mix(.25,1.,uDrift);gl_PointSize=uSize*(.5+fract(aOwn*9.))/-v.z;gl_Position=projectionMatrix*v;
}
`;
const DUST_FRAGMENT = /* glsl */ `
varying float vB;varying vec3 vAbove,vBelow;uniform float uLampOn;
void main(){float d=length(gl_PointCoord-.5);gl_FragColor=vec4((vec3(.9,.74,.52)*uLampOn*.5+(vAbove+vBelow)*.35)*vB*smoothstep(.5,.1,d),0.);}
`;

/** A star folded out of a strip of paper: five fat points, and a middle that stands up. */
function paperStar(size: number) {
  const at: number[] = [];
  const rim = Array.from({ length: 10 }, (_, i) => { const a = (i / 10) * Math.PI * 2 + Math.PI / 2, r = i % 2 ? size * 0.56 : size; return [Math.cos(a) * r, Math.sin(a) * r, 0]; });
  for (const side of [1, -1]) rim.forEach((p, i) => { const q = rim[(i + 1) % 10]!; const top = [0, 0, side * size * 0.42]; at.push(...(side > 0 ? [...top, ...p, ...q] : [...top, ...q, ...p])); });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  g.computeVertexNormals();
  return g;
}

/** Something loose: where it lies, and where it hangs once nothing pulls on it. */
interface Loose { thing: THREE.Object3D; rest: THREE.Vector3; lies: THREE.Quaternion; hangs: THREE.Vector3; spin: THREE.Vector3; own: number }

export class Cabin {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(62, 1, 0.02, 10);
  private readonly shared = { uSeen: { value: null as THREE.Texture | null }, uLampOn: { value: 1 }, uPencil: { value: new THREE.Vector3() }, uAlong: { value: new THREE.Vector3(1, 0, 0) }, uStar: { value: new THREE.Vector3() } };
  private readonly dust: THREE.ShaderMaterial;
  private readonly loose: Loose[];
  private readonly made: { dispose(): void }[] = [];
  private float = 0;
  /** How far to either side there is room for things to hang, and how much higher they do where the window is tall. */
  private room = { side: 1, up: 0 };
  private readonly turning = new THREE.Quaternion();
  private readonly angles = new THREE.Euler();
  private readonly place = new THREE.Vector3();

  constructor() {
    const { scene } = this;
    const stuff = (tint: string, shine = 0, bulb = 0) => this.keep(new THREE.ShaderMaterial({ vertexShader: VERTEX, fragmentShader: FRAGMENT, side: THREE.DoubleSide, uniforms: { ...this.shared, uTint: { value: new THREE.Color(tint) }, uShine: { value: shine }, uBulb: { value: bulb } } }));
    const add = (to: THREE.Object3D, g: THREE.BufferGeometry, m: THREE.Material) => { const mesh = new THREE.Mesh(this.keep(g), m); to.add(mesh); return mesh; };
    const brass = stuff('#c79a55', 0.96);
    const shelf = [[0.84, -0.865], [0.985, -0.865], [1.0, -0.855], [1.012, -0.835], [1.03, -0.83], [1.045, -0.845], [1.045, -0.885], [1.02, -0.9], [0.85, -0.895], [0.835, -0.88], [0.84, -0.865]].map(([x, y]) => new THREE.Vector2(x, y));
    add(scene, new THREE.LatheGeometry(shelf, 128), brass);
    for (const turn of [1, 3, 5]) {
      const rib = add(scene, new THREE.TorusGeometry(1.35, 0.016, 10, 64, Math.PI * 0.72), brass);
      rib.rotation.set(0, (turn * Math.PI) / 3 + Math.PI / 2, 0);
      rib.geometry.rotateZ(-Math.PI * 0.22);
    }
    add(scene, new THREE.CylinderGeometry(0.1, 0.13, 0.05, 40), brass).position.y = 1.33;
    add(scene, new THREE.SphereGeometry(0.06, 24, 16), stuff('#fff2d8', 0, 1)).position.y = 1.26;

    const pencil = new THREE.Group();
    const along = (g: THREE.BufferGeometry, x: number, color: string, shine = 0.12) => { g.rotateZ(-Math.PI / 2); add(pencil, g, stuff(color, shine)).position.x = x; };
    along(new THREE.CylinderGeometry(0.0125, 0.0125, 0.25, 6), 0, '#e0a11d', 0.22);
    along(new THREE.CylinderGeometry(0.004, 0.0125, 0.032, 12), 0.141, '#dcb98a', 0);
    along(new THREE.CylinderGeometry(0.0004, 0.004, 0.012, 10), 0.163, '#2b2b30');
    along(new THREE.CylinderGeometry(0.0132, 0.0132, 0.022, 16), -0.136, '#b9bcc2', 0.7);
    along(new THREE.CylinderGeometry(0.0118, 0.0124, 0.02, 16), -0.157, '#d98a86', 0);
    const star = new THREE.Group();
    add(star, paperStar(0.06), stuff('#e9785f'));
    scene.add(pencil, star);
    const turned = (x: number, y: number, z: number) => new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z));
    this.loose = [
      { thing: pencil, rest: new THREE.Vector3(-0.2, -0.853, -0.885), lies: turned(0, 0.3, 0), hangs: new THREE.Vector3(-0.3, -0.2, -0.86), spin: new THREE.Vector3(0.24, 0.05, 0.17), own: 1 },
      { thing: star, rest: new THREE.Vector3(0.24, -0.84, -0.87), lies: turned(-Math.PI / 2 + 0.05, 0, 0.4), hangs: new THREE.Vector3(0.3, -0.05, -0.84), spin: new THREE.Vector3(0.16, 0.22, 0.08), own: 5 },
    ];

    const many = 90;
    const dust = new THREE.BufferGeometry();
    dust.setAttribute('position', new THREE.Float32BufferAttribute(Array.from({ length: many }, () => { const v = new THREE.Vector3().randomDirection().multiplyScalar(0.35 + 0.55 * Math.random()); return [v.x, v.y, v.z]; }).flat(), 3));
    dust.setAttribute('aOwn', new THREE.Float32BufferAttribute(Array.from({ length: many }, Math.random), 1));
    this.dust = this.keep(new THREE.ShaderMaterial({ vertexShader: DUST, fragmentShader: DUST_FRAGMENT, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, premultipliedAlpha: true, uniforms: { ...this.shared, uTime: { value: 0 }, uDrift: { value: 0 }, uSize: { value: 3 } } }));
    scene.add(new THREE.Points(this.keep(dust), this.dust));
    const glass = add(scene, new THREE.SphereGeometry(1.4, 48, 32), this.keep(new THREE.ShaderMaterial({ vertexShader: VERTEX, fragmentShader: GLASS, side: THREE.BackSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, premultipliedAlpha: true, uniforms: this.shared })));
    glass.renderOrder = 2;
    scene.traverse((o) => { o.frustumCulled = false; });
  }
  private keep<T extends { dispose(): void }>(x: T) { this.made.push(x); return x; }
  dispose() { for (const x of this.made) x.dispose(); }

  /** `pull` is how much anything weighs, next to on top of the world. */
  advance(dt: number, pull: number, seen: THREE.Texture, lamp: number, calm: boolean) {
    this.shared.uSeen.value = seen;
    this.shared.uLampOn.value = lamp;
    // They lift off very gently, a while before the middle.
    this.float = damp(this.float, 1 - smoothstep(0.02, 0.15, pull), calm ? 40 : 0.9, dt);
    const t = (this.dust.uniforms.uTime!.value += dt * (calm ? 0.3 : 1));
    this.dust.uniforms.uDrift!.value = this.float;
    for (const { thing, rest, lies, hangs, spin, own } of this.loose) {
      const { side, up } = this.room;
      thing.position.set(rest.x * side, rest.y, rest.z).lerp(this.place.set(hangs.x * side, hangs.y + up, hangs.z), this.float);
      thing.position.x += Math.sin(t * 0.31 + own) * 0.035 * this.float;
      thing.position.y += Math.sin(t * 0.23 + own * 2) * 0.03 * this.float;
      this.turning.setFromEuler(this.angles.set(t * spin.x + own, t * spin.y, t * spin.z));
      thing.quaternion.slerpQuaternions(lies, this.turning, smoothstep(0, 1, this.float));
    }
    const [pencil, star] = this.loose as [Loose, Loose];
    this.shared.uPencil.value.copy(pencil.thing.position);
    this.shared.uAlong.value.set(1, 0, 0).applyQuaternion(pencil.thing.quaternion);
    this.shared.uStar.value.copy(star.thing.position);
  }
  /** Puts everything back where it belongs, for the next time. */
  tidy() { this.float = 0; }
  size(height: number) {
    this.dust.uniforms.uSize!.value = height * 0.0042;
    const tall = this.camera.aspect < 1;
    this.room = { side: tall ? 0.62 : 1, up: tall ? 0.2 : 0 };
  }
}
