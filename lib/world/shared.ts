import * as THREE from 'three';

/** One palette drives every scene: the old site's violets, pushed into a sunset. */
export const PALETTE = {
  night: '#1b1036',
  indigo: '#3b1775',
  violet: '#5725a4',
  iris: '#8e6ac4',
  periwinkle: '#a09fee',
  lavender: '#c8aff7',
  rose: '#f08fb4',
  coral: '#ff7a59',
  apricot: '#ffb36b',
  cream: '#fff1de',
} as const;

const lin = (hex: string) => new THREE.Color(hex);

type SkyState = Record<'top' | 'midCool' | 'midWarm' | 'lowCool' | 'lowWarm' | 'glow' | 'cloudLit' | 'cloudDark', THREE.Color>;

const sky = (s: Record<keyof SkyState, string>) =>
  Object.fromEntries(Object.entries(s).map(([k, v]) => [k, lin(v)])) as SkyState;

export const SKIES = {
  predawn: sky({
    top: '#0d0724', midCool: '#20125a', midWarm: '#341a6e', lowCool: '#3c2478', lowWarm: '#5b3488',
    glow: '#6a3f96', cloudLit: '#46307f', cloudDark: '#170d3e',
  }),
  sunset: sky({
    top: '#33207f', midCool: '#8259c4', midWarm: '#f0684f', lowCool: '#ee8ba0', lowWarm: '#ffab5e',
    glow: '#ffb35c', cloudLit: '#ffb070', cloudDark: '#93509f',
  }),
  above: sky({
    top: '#7a78d8', midCool: '#c3b0f2', midWarm: '#ffbf9c', lowCool: '#f3cfd8', lowWarm: '#ffe0b4',
    glow: '#ffd08a', cloudLit: '#fff0dc', cloudDark: '#c9a6dc',
  }),
  night: sky({
    top: '#150b30', midCool: '#37207a', midWarm: '#5a2f9c', lowCool: '#7f55b8', lowWarm: '#e0789a',
    glow: '#ff8f7a', cloudLit: '#b48ae0', cloudDark: '#3a2078',
  }),
};

/**
 * The random grid behind every cloud, wave and wall, worked out once instead of for each pixel.
 * A texel holds a cell's four corners, so one fetch does the work of four hashes at full precision.
 */
function noiseGrid() {
  const N = 256, fract = (v: number) => v - Math.floor(v), cells = new Float32Array(N * N), data = new Float32Array(N * N * 4);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    // Same values as hash12() below, with the grid centred on zero.
    const a = fract((x < 128 ? x : x - N) * 0.1031), b = fract((y < 128 ? y : y - N) * 0.1031);
    const d = a * (b + 33.33) + b * (a + 33.33) + a * (a + 33.33);
    cells[y * N + x] = fract((a + d + b + d) * (a + d));
  }
  const at = (x: number, y: number) => cells[(y % N) * N + (x % N)];
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) data.set([at(x, y), at(x + 1, y), at(x, y + 1), at(x + 1, y + 1)], (y * N + x) * 4);
  const texture = new THREE.DataTexture(data, N, N, THREE.RGBAFormat, THREE.FloatType);
  texture.needsUpdate = true;
  return texture;
}

/** Uniform objects shared by reference across every material, so one write moves the whole world. */
export const U = {
  uTime: { value: 0 },
  uNoise: { value: noiseGrid() },
  /** How many layers of detail the clouds get; mirrors make do with fewer. */
  uDetail: { value: 8 },
  uSunDir: { value: new THREE.Vector3(-0.3, 0.105, -1).normalize() },
  uSkyTop: { value: SKIES.sunset.top.clone() },
  uMidCool: { value: SKIES.sunset.midCool.clone() },
  uMidWarm: { value: SKIES.sunset.midWarm.clone() },
  uLowCool: { value: SKIES.sunset.lowCool.clone() },
  uLowWarm: { value: SKIES.sunset.lowWarm.clone() },
  uGlow: { value: SKIES.sunset.glow.clone() },
  uCloudLit: { value: SKIES.sunset.cloudLit.clone() },
  uCloudDark: { value: SKIES.sunset.cloudDark.clone() },
  uStars: { value: 0 },
  uHaze: { value: 0.0042 },
  uHazeFloor: { value: 0.0 },
  /** The opening only: how dark the city is, and how far from the water its windows have been lit. */
  uDusk: { value: 0 },
  uWave: { value: 0 },
};

const KEYS: [keyof SkyState, { value: THREE.Color }][] = [
  ['top', U.uSkyTop], ['midCool', U.uMidCool], ['midWarm', U.uMidWarm], ['lowCool', U.uLowCool],
  ['lowWarm', U.uLowWarm], ['glow', U.uGlow], ['cloudLit', U.uCloudLit], ['cloudDark', U.uCloudDark],
];

export function blendSky(a: SkyState, b: SkyState, t: number) {
  for (const [key, uniform] of KEYS) uniform.value.lerpColors(a[key], b[key], t);
}

export const NOISE_GLSL = /* glsl */ `
uniform highp sampler2D uNoise; uniform float uDetail;
float hash12(vec2 p){ vec3 p3=fract(vec3(p.xyx)*.1031); p3+=dot(p3,p3.yzx+33.33); return fract((p3.x+p3.y)*p3.z); }
float vnoise(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*f*(f*(f*6.-15.)+10.);
  vec4 h=texelFetch(uNoise,ivec2(i)&255,0); return mix(mix(h.x,h.y,f.x),mix(h.z,h.w,f.x),f.y); }
float fbm(vec2 p){ float a=.5,s=0.; for(int i=0;i<5;i++){ s+=a*vnoise(p); p=mat2(1.6,1.2,-1.2,1.6)*p+7.3; a*=.5; } return s; }
float fbmSoft(vec2 p){ float a=.5,s=.0156; for(int i=0;i<4;i++){ s+=a*vnoise(p); p=mat2(1.6,1.2,-1.2,1.6)*p+7.3; a*=.5; } return s; }
float fbmFine(vec2 p){ float a=.5,s=.475; for(int i=0;i<8;i++){ if(float(i)>=uDetail) break; s+=a*(vnoise(p)-.5); p=mat2(1.6,1.2,-1.2,1.6)*p+7.3; a*=i<4?.5:.6; } return s; }
`;

export const SKY_GLSL = /* glsl */ `
uniform vec3 uSunDir,uSkyTop,uMidCool,uMidWarm,uLowCool,uLowWarm,uGlow;
vec3 skyBase(vec3 d){
  float e=max(d.y,0.);
  float az=dot(normalize(d.xz+1e-5),normalize(uSunDir.xz))*.5+.5;
  vec3 low=mix(uLowCool,uLowWarm,pow(az,3.));
  vec3 mid=mix(uMidCool,uMidWarm,pow(az,2.5));
  vec3 c=mix(low,mid,smoothstep(0.,.24,e));
  c=mix(c,uSkyTop,smoothstep(.1,.56,e));
  float s=max(dot(d,uSunDir),0.);
  c+=uGlow*(pow(s,10.)*.22+pow(s,80.)*.35);
  return c;
}
`;

const HAZE_VERT = /* glsl */ `varying vec3 vWPos;`;
const HAZE_FRAG = /* glsl */ `varying vec3 vWPos; uniform float uHaze,uHazeFloor,uDusk,uWave;`;
export const HAZE_APPLY = /* glsl */ `
  {
    vec3 ray=vWPos-cameraPosition; float dist=length(ray); vec3 rd=ray/dist;
    vec3 hz=skyBase(normalize(vec3(rd.x,clamp(rd.y,.0,.12),rd.z)));
    float dens=1.-exp(-pow(dist*uHaze,1.5));
    dens=max(dens, uHazeFloor*smoothstep(14.,-2.,vWPos.y)*smoothstep(0.,60.,dist));
    gl_FragColor.rgb=mix(gl_FragColor.rgb,hz,clamp(dens,0.,1.));
  }
`;

export type Patch = {
  vertexPars?: string;
  vertexMain?: string;
  fragmentPars?: string;
  /** Runs after vertex colours are applied; may edit diffuseColor, extraGlow and nightGlow. */
  colour?: string;
  uniforms?: Record<string, THREE.IUniform>;
};

/** Give a built-in lit material our sky-coloured haze plus optional shader detail. */
export function world<T extends THREE.Material>(material: T, patch: Patch = {}, key = 'plain'): T {
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, U, patch.uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${HAZE_VERT}\n${patch.vertexPars ?? ''}`)
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>
        vec4 wp_=vec4(transformed,1.);
        #ifdef USE_INSTANCING
          wp_=instanceMatrix*wp_;
        #endif
        vWPos=(modelMatrix*wp_).xyz;
        ${patch.vertexMain ?? ''}`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${HAZE_FRAG}\n${SKY_GLSL}\n${NOISE_GLSL}\n${patch.fragmentPars ?? ''}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\nvec3 extraGlow=vec3(0.),nightGlow=vec3(0.);\n${patch.colour ?? ''}`)
      .replace('#include <opaque_fragment>', `outgoingLight=(outgoingLight+extraGlow)*mix(vec3(1.),vec3(.1,.075,.27),uDusk)+nightGlow*uDusk;\n#include <opaque_fragment>\n${HAZE_APPLY}`);
  };
  material.customProgramCacheKey = () => key;
  return material;
}

export function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const smooth = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
