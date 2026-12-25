import { LESS, WIDE } from '../simulation/insides';

/** The wedge that is missing from an opened world. Everything outside leaves it out, and what is inside is painted there. */
export const OPENING = /* glsl */ `
/** How far it is open, 0-1, and which way it faces. uShut closes every world for its portrait. */
uniform float uOpen,uCut,uShut;
/** How far into the opening this is, for one that reaches this far to either side: above 0 there is nothing. */
float gap(vec3 p,float half_){
  float a=uCut-half_,b=uCut+half_;
  return min(dot(p.xz,vec2(-sin(a),cos(a))),dot(p.xz,vec2(sin(b),-cos(b))));
}
#define WIDE_ (${WIDE.toFixed(2)}*uOpen)
#define LESS_ (${LESS.toFixed(2)}*smoothstep(.35,1.,uOpen))
#define TAKEN_AWAY(p) (uOpen>.002&&uShut<.5&&gap(p,WIDE_)>0.)
`;
