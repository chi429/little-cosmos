/** Eggs: speckled shells that let a little light through, and come open along a jagged line. */
import * as THREE from 'three';
import { NOISE3 } from '../../creatures/coat';
import { OUTPUT } from '../../shaders/noise';
import { EYE } from '../../shaders/planet';
import { sharedUniforms } from '../shared';
import type { Animal } from '../../simulation/herds';
import type { Creature } from '../../types/planet';

/** An egg standing on its end, 1 tall. */
export const eggGeometry = (() => {
  const g = new THREE.SphereGeometry(1, 40, 30);
  const p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i);
    const wide = 0.385 * (1 - 0.17 * y);
    p.setXYZ(i, p.getX(i) * wide, 0.5 + y * 0.5, p.getZ(i) * wide);
  }
  g.computeVertexNormals();
  g.deleteAttribute('uv');
  return g;
})();

/** Which part of an egg is drawn: all of it, or one half of one that has come open. */
export const PART = { whole: 0, cup: 1, cap: 2 } as const;

export const createEggMaterial = () => new THREE.ShaderMaterial({
  side: THREE.DoubleSide,
  uniforms: { ...sharedUniforms, uCenter: { value: new THREE.Vector3() }, uGround: { value: new THREE.Color() }, uSky: { value: new THREE.Color() }, uNear: { value: 0 } },
  vertexShader: /* glsl */ `
    /** Seed, how far it has cracked, how far it has come open, and which part this is. */
    attribute vec4 aEgg;attribute vec3 aShell,aFreckle;
    /** What glows inside, and how brightly. */
    attribute vec4 aGlow;
    varying vec3 vRest,vN,vAt,vShell,vFreckle;varying vec4 vEgg,vGlow;
    void main(){
      vRest=position;vEgg=aEgg;vShell=aShell;vFreckle=aFreckle;vGlow=aGlow;
      vec3 p=position,n=normal;
      if(aEgg.w>1.5){ // the top tips over backwards and comes to rest beside the rest of it
        float o=aEgg.z;float a=-2.35*o*(2.-o);float c=cos(a),s=sin(a);mat3 m=mat3(1.,0.,0.,0.,c,s,0.,-s,c);
        vec3 hinge=vec3(0.,.58,-.36);
        p=hinge+m*(p-hinge)+vec3(.05*o,.16*sin(o*3.1416)-.30*o*o,-.20*o);n=m*n;
      }
      mat3 m=mat3(modelMatrix)*mat3(instanceMatrix);
      vec4 own=instanceMatrix*vec4(p,1.);vAt=mat3(modelMatrix)*own.xyz;vN=normalize(m*n);
      gl_Position=projectionMatrix*modelViewMatrix*own;
    }`,
  fragmentShader: /* glsl */ `
    precision highp float;
    varying vec3 vRest,vN,vAt,vShell,vFreckle;varying vec4 vEgg,vGlow;
    uniform vec3 uSun,uCenter,uGround,uSky;uniform float uEncode,uTime,uNear;
    ${EYE}${NOISE3}
    void main(){
      // An egg that is right in front of the camera thins out, as whoever hatches from it will.
      float off=1./gl_FragCoord.w;
      if(off<uNear&&h13(vec3(gl_FragCoord.xy,7.))>smoothstep(uNear*.5,uNear,off))discard;
      vec3 r=vRest;
      float round_=atan(r.x,r.z)/6.28318+.5;
      float zig=abs(fract(round_*9.+vEgg.x)-.5)*2.;
      float cut=r.y-(.56+.085*(zig-.5)+.02*sin(round_*37.+vEgg.x*20.));
      if((vEgg.w>1.5&&cut<0.)||(vEgg.w>.5&&vEgg.w<1.5&&cut>0.))discard;
      vec3 N=normalize(vN),V=normalize(EYE-vAt),L=normalize(-uCenter-vAt),U=normalize(vAt);
      bool inner=!gl_FrontFacing;if(inner)N=-N;
      float day=smoothstep(-.12,.22,dot(U,L));float dark=1.-day;
      vec3 q=r*vec3(1.,.8,1.)+vEgg.x*7.;
      float soft=n3(q*6.);
      vec3 col=vShell*mix(.86,1.08,soft);
      // Large blotches gather towards the top, with fine speckles all over.
      float blotch=spots(q*7.5,.35)*smoothstep(.25,.75,r.y+(soft-.5)*.5);
      float speck=spots(q*21.,.55);
      float marks=clamp(blotch*.85+speck*.75,0.,1.);
      col=mix(col,vFreckle,marks*.82);
      if(inner)col=mix(vShell,vec3(1.,.96,.88),.6)*.75;
      float nl=dot(N,L);
      vec3 direct=uSun*mix(vec3(1.15,.66,.46),vec3(1.),smoothstep(-.1,.45,nl))*smoothstep(-.4,1.,nl)*1.7*day;
      float shelter=mix(.45,1.,smoothstep(.0,.35,r.y));
      vec3 around=mix(uGround*.34,uSky*.6,.5+.5*dot(N,U))*shelter*(.06+day);
      vec3 lit=col*(direct*shelter+around);
      // With the sun behind it, an egg lights up from within.
      float through=pow(max(dot(-V,L),0.),3.)*smoothstep(-.25,.1,dot(U,L));
      float middle=smoothstep(.0,.9,dot(N,V));
      lit+=vShell*vec3(1.,.55,.30)*uSun*through*(.35+.65*middle)*(1.-marks*.75)*.9;
      // Somebody small is awake in there.
      float beat=.75+.25*sin(uTime*2.4+vEgg.x*30.);
      lit+=vGlow.rgb*vGlow.w*beat*middle*(1.-marks*.6)*(.30+.55*dark);
      lit+=vGlow.rgb*marks*(1.-float(inner))*dark*.55*beat;
      if(inner)lit+=vGlow.rgb*.22;
      // Light runs along the crack as it spreads.
      if(vEgg.y>0.){
        float far=abs(fract(round_-vEgg.x+.5)-.5)*2.;
        float run=smoothstep(vEgg.y*1.1,vEgg.y*1.1-.12,far);
        float seam=smoothstep(.022,.004,abs(cut))*run;
        lit=mix(lit,vec3(.06,.03,.02),smoothstep(.034,.012,abs(cut))*run*.6);
        lit+=(vGlow.rgb*2.2+.5)*seam*(1.-.7*vEgg.z);
      }
      float edge=pow(1.-max(dot(N,V),0.),3.);
      lit+=uSky*edge*.32*(.12+day);
      vec3 H=normalize(L+V);
      lit+=uSun*pow(max(dot(N,H),0.),42.)*.30*day*step(0.,nl)*(1.-float(inner));
      lit+=col*mix(uGround*.02,uSky*.12,.5+.5*dot(N,U))*dark;
      gl_FragColor=vec4(lit,1.);
      ${OUTPUT}
    }`,
});

/** A soft light round every egg, so that they can be found from far above. It fades as the egg itself becomes easy to see. */
export const createHaloMaterial = () => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  uniforms: { uTime: sharedUniforms.uTime, uPixel: sharedUniforms.uPixel },
  vertexShader: /* glsl */ `
    /** Its colour, and how bright it is; and how wide, in pixels. Below 0 it is only a spark, with no ring round it. */
    attribute vec4 aLight;attribute float aWide;varying vec4 vLight;varying float vRing;uniform float uPixel;
    void main(){vLight=aLight;vRing=step(0.,aWide);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_PointSize=abs(aWide)*uPixel;}`,
  fragmentShader: /* glsl */ `
    precision highp float;varying vec4 vLight;varying float vRing;
    void main(){
      float r=length(gl_PointCoord*2.-1.);if(r>1.)discard;
      float glow=pow(1.-r,2.6)*.8+mix(.7*smoothstep(.30,.0,r),.34*smoothstep(.16,.0,abs(r-.62)),vRing);
      gl_FragColor=vec4(vLight.rgb*glow*vLight.w,1.);
      #include <colorspace_fragment>
    }`,
});

/** How tall an egg is, in world radii. */
export const EGG_SIZE: Record<Creature, number> = { grazer: 0.027, whale: 0.03, flyer: 0.019, ray: 0.021, petal: 0.016, firefly: 0.0095, beetle: 0.024, skywhale: 0.06 };
/** Families sleep in larger eggs than they hatched from. */
const GROWN_EGG = 1.35;
export const eggSize = (a: Animal) => EGG_SIZE[a.kind] * (a.young ? 1 : GROWN_EGG);
