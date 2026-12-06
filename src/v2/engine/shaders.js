// Shaders for the particle field ("matter") and the pointer trail it reacts to.

const NOISE = /* glsl */ `
vec3 mod289(vec3 x){return x-floor(x*(1./289.))*289.;}
vec4 mod289(vec4 x){return x-floor(x*(1./289.))*289.;}
vec4 permute(vec4 x){return mod289(((x*34.)+1.)*x);}
vec4 taylorInvSqrt(vec4 r){return 1.79284291400159-.85373472095314*r;}
float snoise(vec3 v){
  const vec2 C=vec2(1./6.,1./3.);const vec4 D=vec4(0.,.5,1.,2.);
  vec3 i=floor(v+dot(v,C.yyy));vec3 x0=v-i+dot(i,C.xxx);
  vec3 g=step(x0.yzx,x0.xyz);vec3 l=1.-g;vec3 i1=min(g.xyz,l.zxy);vec3 i2=max(g.xyz,l.zxy);
  vec3 x1=x0-i1+C.xxx;vec3 x2=x0-i2+C.yyy;vec3 x3=x0-D.yyy;
  i=mod289(i);
  vec4 p=permute(permute(permute(i.z+vec4(0.,i1.z,i2.z,1.))+i.y+vec4(0.,i1.y,i2.y,1.))+i.x+vec4(0.,i1.x,i2.x,1.));
  float n_=.142857142857;vec3 ns=n_*D.wyz-D.xzx;
  vec4 j=p-49.*floor(p*ns.z*ns.z);vec4 x_=floor(j*ns.z);vec4 y_=floor(j-7.*x_);
  vec4 x=x_*ns.x+ns.yyyy;vec4 y=y_*ns.x+ns.yyyy;vec4 h=1.-abs(x)-abs(y);
  vec4 b0=vec4(x.xy,y.xy);vec4 b1=vec4(x.zw,y.zw);
  vec4 s0=floor(b0)*2.+1.;vec4 s1=floor(b1)*2.+1.;vec4 sh=-step(h,vec4(0.));
  vec4 a0=b0.xzyw+s0.xzyw*sh.xxyy;vec4 a1=b1.xzyw+s1.xzyw*sh.zzww;
  vec3 p0=vec3(a0.xy,h.x);vec3 p1=vec3(a0.zw,h.y);vec3 p2=vec3(a1.xy,h.z);vec3 p3=vec3(a1.zw,h.w);
  vec4 norm=taylorInvSqrt(vec4(dot(p0,p0),dot(p1,p1),dot(p2,p2),dot(p3,p3)));
  p0*=norm.x;p1*=norm.y;p2*=norm.z;p3*=norm.w;
  vec4 m=max(.6-vec4(dot(x0,x0),dot(x1,x1),dot(x2,x2),dot(x3,x3)),0.);m=m*m;
  return 42.*dot(m*m,vec4(dot(p0,x0),dot(p1,x1),dot(p2,x2),dot(p3,x3)));
}
`;

// Where every particle wants to be: the two shapes it is between, its own beat through the change,
// the storm in flight and the breath at rest. Shared by the simulation and the stateless fallback.
const TARGET = /* glsl */ `
uniform sampler2D uPosA, uPosB;
uniform mat4 uMatA, uMatB;
uniform vec4 uShapeA, uShapeB;   // x: size scale, y: spin, z: breath, w: brightness
uniform vec2 uDepth;             // per-shape depth stretch: pictures split into layers
uniform float uMix, uTime, uSpin, uTurb, uScatter, uBass, uWind, uWave;

${NOISE}

vec3 spin(vec3 p, float s, float t){
  if (s == 0.) return p;
  float r = length(p.xz);
  float a = t * s / (0.35 + r * 1.4);
  float c = cos(a), sn = sin(a);
  return vec3(c * p.x - sn * p.z, p.y, sn * p.x + c * p.z);
}

vec3 layered(vec3 p, float d){
  if (d <= 1.01) return p;
  p.z = floor(p.z * d / 0.045 + 0.5) * 0.045;
  return p;
}

float beat(float mixv, vec4 rnd){
  float t = clamp((mixv - rnd.x * 0.45) / 0.55, 0., 1.);
  return t * t * (3. - 2. * t);
}

vec3 target(vec2 ref, vec4 rnd, float t, float mid){
  vec4 a = texture2D(uPosA, ref);
  vec4 b = texture2D(uPosB, ref);
  vec3 pa = (uMatA * vec4(spin(layered(a.xyz, uDepth.x), uShapeA.y, uSpin), 1.)).xyz;
  vec3 pb = (uMatB * vec4(spin(layered(b.xyz, uDepth.y), uShapeB.y, uSpin), 1.)).xyz;
  vec3 p = mix(pa, pb, t);

  // in flight: a storm. at rest: a breath, which the music swells.
  vec3 np = p * 0.42 + vec3(0., uTime * 0.07, uTime * 0.05);
  vec3 n = vec3(snoise(np), snoise(np + 17.31), snoise(np + 41.7));
  float breath = mix(uShapeA.z, uShapeB.z, t);
  float storm = mid * (1.4 + rnd.y * 2.2) + uScatter * (0.6 + rnd.y);
  p += n * (storm + breath * (1. + uBass * 2.5) + uTurb * 0.5);
  // the flight curls round the vertical axis a little
  float sw = mid * (rnd.z - 0.5) * 2.2;
  p.xz = mat2(cos(sw), -sin(sw), sin(sw), cos(sw)) * p.xz;
  // the wind you hear moves through the dust
  p.x += uWind * (0.25 + rnd.w * 0.5) * snoise(vec3(p.y * 0.35 - uTime * 1.3, p.z * 0.35, rnd.y * 4.));
  // a wave, for whoever says hello
  p.y += uWave * 0.22 * sin(p.x * 1.4 - uTime * 7.);
  // a living shimmer even at rest
  p += 0.012 * vec3(sin(uTime * 0.9 + rnd.z * 40.), cos(uTime * 0.7 + rnd.w * 40.), sin(uTime * 0.5 + rnd.y * 40.));
  return p;
}
`;

// The simulation: every particle keeps a velocity. A spring pulls it to its target; the pointer's
// wake, the gravity well, the scroll and the music push it about. (Texture per particle, ping-pong.)
export const simVelFragment = /* glsl */ `
uniform sampler2D uPos, uVel, uRand, uTrail;
uniform mat4 uViewProj;
uniform vec2 uPointer, uAspect;
uniform float uDt, uK, uDamp, uWell, uBlast, uScroll, uSpark;
varying vec2 vUv;
${TARGET}
void main(){
  vec4 rnd = texture2D(uRand, vUv);
  float t = beat(uMix, rnd);
  float mid = sin(3.14159265 * t);
  vec3 tgt = target(vUv, rnd, t, mid);
  vec3 P = texture2D(uPos, vUv).xyz;
  vec3 v = texture2D(uVel, vUv).xyz;

  float k = uK * (1. - mid * 0.55) * (0.75 + rnd.z * 0.5);
  v += (tgt - P) * k * uDt;

  vec4 clip = uViewProj * vec4(P, 1.);
  float depth = max(0.2, clip.w);
  vec2 ndc = clip.xy / clip.w;
  float ks = depth * 0.315;  // screen units to world units at this depth

  // the pointer's wake throws dust along with it
  vec4 tr = texture2D(uTrail, ndc * 0.5 + 0.5);
  v.xy += tr.rg * tr.b * ks * (5. + rnd.y * 9.) * uDt;
  v.z += tr.b * (rnd.z - 0.4) * 14. * uDt;

  // held down: a gravity well that swallows and swirls; let go: it throws everything back out
  vec2 toP = (uPointer - ndc) * uAspect;
  float dp = length(toP) + 1e-4;
  vec2 dir = toP / dp;
  float well = uWell * smoothstep(1.1, 0.02, dp);
  v.xy += (dir * 26. + vec2(-dir.y, dir.x) * 16.) * well * ks * uDt;
  v.z -= well * 4. * uDt;
  float blast = uBlast * smoothstep(1.4, 0., dp);
  v.xy -= dir * blast * ks * (2.5 + rnd.y * 4.);
  v.z += (rnd.w - 0.5) * blast * 9.;

  // scrolling hard smears the field
  v.y += uScroll * (rnd.w - 0.5) * 48. * uDt;
  // every bell throws a few sparks
  if (rnd.y > 0.94) v += normalize(vec3(rnd.z - 0.5, rnd.w - 0.5, rnd.x - 0.5) + 1e-3) * uSpark * (2. + rnd.x * 4.);

  v *= exp(-uDamp * uDt);
  float heat = clamp(length(v) * 0.05 - 0.04, 0., 1.);
  gl_FragColor = vec4(v, heat);
}
`;

export const simPosFragment = /* glsl */ `
uniform sampler2D uPos, uVel, uRand;
uniform float uDt, uSnap;
varying vec2 vUv;
${TARGET}
void main(){
  if (uSnap > 0.5) {
    vec4 rnd = texture2D(uRand, vUv);
    float t = beat(uMix, rnd);
    gl_FragColor = vec4(target(vUv, rnd, t, sin(3.14159265 * t)), 1.);
    return;
  }
  vec4 P = texture2D(uPos, vUv);
  vec3 v = texture2D(uVel, vUv).xyz;
  gl_FragColor = vec4(P.xyz + v * uDt, 1.);
}
`;

export const matterVertex = /* glsl */ `
attribute vec2 aRef;
attribute vec4 aRand;
uniform sampler2D uColA, uColB, uTrail;
#ifdef SIM
uniform sampler2D uSimPos, uSimVel;
#endif
uniform float uProj, uVel, uHover, uLight, uDay;
uniform vec2 uPointer, uAspect;
varying vec3 vCol;
varying float vAlpha;
varying float vHeat;
${TARGET}

void main(){
  // each particle leaves and lands on its own beat, so a change sweeps instead of popping
  float t = beat(uMix, aRand);
  float mid = sin(3.14159265 * t);

#ifdef SIM
  vec3 p = texture2D(uSimPos, aRef).xyz;
  float motion = texture2D(uSimVel, aRef).w;
#else
  vec3 p = target(aRef, aRand, t, mid);
  float motion = 0.;
#endif

  vec4 mv = modelViewMatrix * vec4(p, 1.);
  vec4 clip = projectionMatrix * mv;
  vec2 suv = clip.xy / clip.w * 0.5 + 0.5;

  // the cursor: a lens that parts the dust around it (and, without the simulation, a wake)
  vec4 tr = texture2D(uTrail, suv);
  float depth = -mv.z;
  float k = depth * 0.42;
  vec2 toP = (clip.xy / clip.w - uPointer) * uAspect;
  float dp = length(toP);
  float lens = smoothstep(0.22, 0.0, dp) * uHover;
  mv.xy += normalize(toP + 1e-5) * lens * 0.16 * k * (0.6 + aRand.w);
#ifndef SIM
  mv.xy += tr.rg * tr.b * k * (0.5 + aRand.y * 1.1);
  mv.z += (tr.b * 1.8) * (aRand.z - 0.35) * 1.6;
  mv.y += uVel * (aRand.w - 0.5) * 0.9;
#endif
  mv.z += lens * 0.6 * (aRand.z - 0.35) * 1.6;

  gl_Position = projectionMatrix * mv;

  float size = mix(texture2D(uPosA, aRef).w * uShapeA.x, texture2D(uPosB, aRef).w * uShapeB.x, t);
  float heat = mid + tr.b * 0.8 + lens * 0.4 + motion;
  gl_PointSize = clamp(uProj * size / max(depth, 0.05) * (1. + mid * 0.5), 1.2, 40.);

  vec3 ca = texture2D(uColA, aRef).rgb * uShapeA.w;
  vec3 cb = texture2D(uColB, aRef).rgb * uShapeB.w;
  vec3 col = pow(mix(ca, cb, t), vec3(2.2));
  // a torch: in the dark rooms only what is near the cursor shows
  col *= mix(1., 0.025 + 1.6 * smoothstep(0.62, 0.0, dp), uLight);
  // Lagos at night: dimmer, fewer awake, and some of them twinkle
  float night = 1. - uDay;
  col *= 1. - night * 0.18;
  if (aRand.z > 0.93) col *= 1. + night * 0.7 * sin(uTime * (1.5 + aRand.y * 4.) + aRand.x * 60.);
  float awake = step(aRand.w, 1. - night * 0.28);

  vCol = col;
  vHeat = clamp(heat, 0., 1.);
  // dust right at the lens would only be a blur: let it fade as it passes
  vAlpha = awake * smoothstep(0.5, 2.4, depth);
  if (awake < 0.5) gl_PointSize = 0.;
}
`;

// Far, faint dust that never takes a shape: it only shows that you are moving through a place.
export const spaceVertex = /* glsl */ `
attribute vec4 aStar;
uniform vec3 uOffset, uBox;
uniform float uProj, uTime, uDay, uAlpha;
varying float vB;
void main(){
  vec3 p = (fract((aStar.xyz * uBox - uOffset) / uBox) - 0.5) * uBox;
  p.z -= uBox.z * 0.5 - 13.;
  vec4 mv = modelViewMatrix * vec4(p, 1.);
  float depth = -mv.z;
  gl_Position = projectionMatrix * mv;
  gl_PointSize = clamp(uProj * (0.014 + aStar.w * 0.02) / max(depth, 0.1), 0.8, 3.2);
  float tw = 1. + (1. - uDay) * 0.8 * sin(uTime * (0.8 + aStar.w * 3.) + aStar.x * 90.);
  vB = (0.05 + 0.3 * aStar.w * aStar.w) * tw * smoothstep(0.6, 3., depth) * smoothstep(uBox.z, uBox.z * 0.55, depth) * uAlpha;
}
`;

export const spaceFragment = /* glsl */ `
varying float vB;
void main(){
  float r = length(gl_PointCoord - 0.5);
  float a = smoothstep(0.5, 0.1, r) * vB;
  if (a < 0.003) discard;
  gl_FragColor = vec4(vec3(a), a);
}
`;

export const matterFragment = /* glsl */ `
varying vec3 vCol;
varying float vAlpha;
varying float vHeat;
void main(){
  vec2 c = gl_PointCoord - 0.5;
  float r = length(c);
  float a = smoothstep(0.5, 0.18, r) * vAlpha;
  if (a < 0.01) discard;
  // at rest the dots cover what is behind them; in flight they add up and glow
  vec3 col = vCol * (1. + vHeat * 1.6) + vHeat * 0.04;
  gl_FragColor = vec4(col * a, a * (1. - vHeat * 0.85));
}
`;

export const quadVertex = /* glsl */ `
varying vec2 vUv;
void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }
`;

// The trail: last frame faded, plus a soft brush where the pointer is, carrying its velocity.
export const trailFragment = /* glsl */ `
uniform sampler2D uPrev;
uniform vec2 uPointer, uPrevPointer, uAspect;
uniform float uDecay, uForce, uRadius;
varying vec2 vUv;
float segDist(vec2 p, vec2 a, vec2 b){
  vec2 pa = p - a, ba = b - a;
  float h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-6), 0., 1.);
  return length(pa - ba * h);
}
void main(){
  vec4 prev = texture2D(uPrev, vUv);
  // let the wake drift a little in its own direction, like smoke
  vec2 back = vUv - prev.rg * 0.006;
  prev = texture2D(uPrev, back) * uDecay;
  vec2 p = (vUv * 2. - 1.) * uAspect;
  float d = segDist(p, uPrevPointer * uAspect, uPointer * uAspect);
  float brush = smoothstep(uRadius, 0., d) * uForce;
  vec2 vel = (uPointer - uPrevPointer) * 18.;
  vec4 next = prev;
  next.rg = mix(prev.rg, vel, clamp(brush * 1.5, 0., 1.));
  next.b = min(1., prev.b + brush);
  gl_FragColor = next;
}
`;

// The sharp picture a held project resolves into: its grains switch on in a scattered order, a
// little earlier near the middle, on the same grid as the dust it replaces.
export const pictureVertex = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.);
}
`;

export const pictureFragment = /* glsl */ `
uniform sampler2D uMap;
uniform float uReveal;
uniform vec2 uGrid;
varying vec2 vUv;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
void main() {
  float h = hash(floor(vUv * uGrid));
  float d = length(vUv - 0.5) * 0.3;
  float a = smoothstep(h + d - 0.12, h + d, uReveal * 1.42 - 0.1);
  vec2 e = smoothstep(vec2(0.), vec2(0.003), vUv) * smoothstep(vec2(0.), vec2(0.003), 1. - vUv);
  a *= e.x * e.y;
  gl_FragColor = vec4(texture2D(uMap, vUv).rgb * 0.97, a);
}
`;
