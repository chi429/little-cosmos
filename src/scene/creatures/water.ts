/** Shadows on the ground, foam where somebody has jumped, and the drops and sparks that fly up. */
import * as THREE from 'three';
import { OUTPUT } from '../../shaders/noise';
import type { Point } from '../../utils/sphere';
import { sharedUniforms } from '../shared';

/** A soft patch of shade under everybody. How dark, and how far it is from their feet: 0 touches the ground, 1 is up in the air. */
export const createShadeMaterial = () => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2,
  vertexShader: 'attribute vec2 aShade;varying vec2 vU,vS;void main(){vU=uv*2.-1.;vS=aShade;gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);}',
  fragmentShader: /* glsl */ `
    varying vec2 vU,vS;
    void main(){
      float a=max(0.,1.-length(vU*vec2(1.05,1.)));a=a*a*(3.-2.*a);
      vec2 f=vec2(abs(vU.x)-.24,min(abs(vU.y+.23),abs(vU.y-.32)));
      float foot=exp(-dot(f,f)/.011)*(1.-vS.y);
      gl_FragColor=vec4(.004,.012,.02,min(.93,(a*.88+foot*.5)*vS.x));
    }`,
});

export const createFoamMaterial = () => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3,
  uniforms: { uEncode: sharedUniforms.uEncode },
  vertexShader: 'attribute vec2 aSplash;varying vec2 vU,vS;void main(){vU=uv*2.-1.;vS=aSplash;gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);}',
  fragmentShader: /* glsl */ `
    varying vec2 vU,vS;uniform float uEncode;
    float h(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
    float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y);}
    void main(){
      float r=length(vU);float t=vS.x;float a=atan(vU.y,vU.x);
      float web=n(vU*7.+vS.y*9.)*.6+n(vU*17.+vS.y*5.)*.4;
      float ring=smoothstep(.16,.0,abs(r-(.18+.70*sqrt(t))))*(.6+.4*sin(a*7.+vS.y*30.));
      float churn=smoothstep(.62*sqrt(t)+.22,.0,r);
      float foam=(ring*.8+churn*1.25)*smoothstep(.30+.45*t,.78,web+.22)*(1.-t)*smoothstep(1.,.85,r);
      gl_FragColor=vec4(vec3(.92,.98,1.)*1.1,clamp(foam*1.5,0.,.95));
      ${OUTPUT}
    }`,
});

interface Splash { at: Point; heading: Point; seed: number; size: number; t: number; /** Sparks of this colour, or water. */ sparks: THREE.Color | null }
export const SPLASHES = 24;
export const SPLASH_SECONDS = 2.6;
export const DROPS = 60;
export const splashes = {
  all: [] as Splash[],
  water(at: Point, heading: Point, size: number) { this.add({ at, heading, size, sparks: null }); },
  /** A puff of light: an egg opening, or somebody singing. */
  sparks(at: Point, heading: Point, size: number, color: string) { this.add({ at, heading, size, sparks: new THREE.Color(color).multiplyScalar(2.2) }); },
  add(s: Omit<Splash, 't' | 'seed'>) { this.all = [...this.all.slice(-(SPLASHES - 1)), { ...s, seed: Math.random(), t: 0 }]; },
  advance(dt: number) { if (this.all.length) this.all = this.all.filter((s) => (s.t += dt / SPLASH_SECONDS) < 1); },
};
