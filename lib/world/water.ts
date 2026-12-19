import * as THREE from 'three';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';
import { HAZE_APPLY, NOISE_GLSL, SKY_GLSL, U } from './shared';

/** Match the mirror to the screen, so reflections are as sharp as what they reflect. */
export function fitWater(water: Reflector, width: number, height: number) {
  const target = water.getRenderTarget(), w = Math.round(width), h = Math.round(height);
  if (target.width !== w || target.height !== h) target.setSize(w, h);
}

export function createWater(resolution: number, width = 320, depth = 150, deepness = 1) {
  const shader = {
    name: 'Lagoon',
    uniforms: {
      color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null },
      ...Object.fromEntries(Object.keys(U).map((k) => [k, { value: null }])),
    },
    vertexShader: /* glsl */ `uniform mat4 textureMatrix; varying vec4 vUvP; varying vec3 vWPos;
      void main(){ vUvP=textureMatrix*vec4(position,1.); vWPos=(modelMatrix*vec4(position,1.)).xyz; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader: /* glsl */ `uniform sampler2D tDiffuse; uniform float uTime,uHaze,uHazeFloor,uDusk; varying vec4 vUvP; varying vec3 vWPos;
      ${NOISE_GLSL} ${SKY_GLSL}
      float wave(vec2 p){ return vnoise(p*vec2(.22,.5)+vec2(uTime*.12,uTime*.32))*.6+vnoise(p*vec2(.7,1.5)-vec2(uTime*.2,-uTime*.4))*.28+vnoise(p*vec2(2.2,4.6)+uTime*.6)*.14; }
      void main(){
        vec3 v=vWPos-cameraPosition; float dist=length(v); vec3 rd=v/dist; vec2 p=vWPos.xz; float e=.12;
        float h=wave(p); vec2 grad=vec2(wave(p+vec2(e,0.))-h,wave(p+vec2(0.,e))-h)/e;
        float calm=1./(1.+dist*.018);
        vec3 n=normalize(vec3(-grad.x*.22*calm,1.,-grad.y*.3*calm));
        vec2 uv=vUvP.xy/vUvP.w+vec2(n.x*.16,n.z*.2);
        vec3 refl=texture2D(tDiffuse,uv).rgb;
        refl*=vec3(.86,.8,1.02); float fres=.2+.74*pow(1.-max(dot(-rd,n),0.),2.6);
        vec3 deep=mix(vec3(.06,.04,.34),vec3(.2,.13,.6),h);
        deep*=float(${deepness.toFixed(2)})*(1.-.72*uDusk); vec3 c=mix(deep,refl,clamp(fres,0.,1.));
        vec3 r=reflect(rd,n); float s=max(dot(r,uSunDir),0.);
        c+=uGlow*(pow(s,260.)*.9+pow(s,40.)*.1);
        gl_FragColor=vec4(c,1.);
        ${HAZE_APPLY}
        #include <colorspace_fragment>
      }`,
  };
  const water = new Reflector(new THREE.PlaneGeometry(width, depth), {
    textureWidth: resolution, textureHeight: resolution, clipBias: 0.02, multisample: 0, shader,
  });
  const uniforms = (water.material as THREE.ShaderMaterial).uniforms;
  for (const [key, value] of Object.entries(U)) uniforms[key] = value;
  // Ripples hide fine cloud detail, so the mirrored sky is drawn with less of it.
  const mirror = water.onBeforeRender;
  water.onBeforeRender = (...args) => {
    U.uDetail.value = 4;
    mirror.apply(water, args);
    U.uDetail.value = 8;
  };
  water.rotation.x = -Math.PI / 2;
  water.position.set(0, 0, 8);
  return water;
}
