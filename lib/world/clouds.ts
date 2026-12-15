import * as THREE from 'three';
import { NOISE_GLSL, SKY_GLSL, U, rng } from './shared';

let puff: THREE.DataTexture | null = null;
function puffTexture() {
  if (puff) return puff;
  const N = 128, data = new Uint8Array(N * N * 4), R = rng(5), grid = Array.from({ length: 4096 }, () => R());
  const noise = (x: number, y: number) => {
    const xi = Math.floor(x), yi = Math.floor(y), f = x - xi, g = y - yi;
    const at = (a: number, b: number) => grid[(((a * 57 + b * 131) % 4096) + 4096) % 4096];
    const u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g);
    return (at(xi, yi) * (1 - u) + at(xi + 1, yi) * u) * (1 - v) + (at(xi, yi + 1) * (1 - u) + at(xi + 1, yi + 1) * u) * v;
  };
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = (i / N) * 2 - 1, y = (j / N) * 2 - 1;
    let n = 0, amp = 0.5, f = 3;
    for (let o = 0; o < 5; o++) { n += amp * noise(x * f + 40 + o * 9, y * f + 40); amp *= 0.52; f *= 2; }
    const d = Math.hypot(x, y * 1.12);
    const a = Math.min(1, Math.max(0, (1 - d * 1.04 + (n - 0.5) * 0.95) * 1.5)) * Math.min(1, Math.max(0, (0.97 - d) * 5));
    const o = (j * N + i) * 4;
    data[o] = data[o + 1] = data[o + 2] = Math.round(n * 255);
    data[o + 3] = Math.round(a * a * (3 - 2 * a) * 255);
  }
  puff = new THREE.DataTexture(data, N, N);
  puff.magFilter = THREE.LinearFilter;
  puff.minFilter = THREE.LinearMipmapLinearFilter;
  puff.generateMipmaps = true;
  puff.needsUpdate = true;
  return puff;
}

export type Puff = { x: number; y: number; z: number; s: number };

export function createClouds(puffs: Puff[], opacity = 0.9) {
  // An octagon around the round puff: a square's empty corners would still cost a fifth of the work.
  const base = new THREE.CircleGeometry(0.542, 8), corner = base.attributes.position;
  for (let i = 0; i < corner.count; i++) base.attributes.uv.setXY(i, corner.getX(i) + 0.5, corner.getY(i) + 0.5);
  const geometry = new THREE.InstancedBufferGeometry();
  geometry.index = base.index;
  geometry.setAttribute('position', base.attributes.position);
  geometry.setAttribute('uv', base.attributes.uv);
  const sorted = [...puffs].sort((a, b) => a.z - b.z);
  const R = rng(puffs.length);
  geometry.setAttribute('aPuff', new THREE.InstancedBufferAttribute(new Float32Array(sorted.flatMap((p) => [p.x, p.y, p.z, p.s])), 4));
  geometry.setAttribute('aRand', new THREE.InstancedBufferAttribute(new Float32Array(sorted.map(() => R())), 1));
  const material = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { ...U, map: { value: puffTexture() }, uOpacity: { value: opacity } },
    vertexShader: /* glsl */ `attribute vec4 aPuff; attribute float aRand; uniform float uTime; varying vec2 vUv; varying vec4 vHaze; varying float vR,vNear,vV,vSun; uniform float uHaze,uHazeFloor; ${SKY_GLSL}
      void main(){
        float a=(aRand-.5)*1.1; vec2 q=position.xy; vV=q.y+.5; q=mat2(cos(a),sin(a),-sin(a),cos(a))*q;
        vUv=aRand>.5?vec2(1.-uv.x,uv.y):uv; vR=aRand;
        vec3 c=aPuff.xyz; c.x+=sin(uTime*.05+aRand*30.)*aPuff.w*.08;
        vec4 mv=viewMatrix*modelMatrix*vec4(c,1.); vNear=smoothstep(2.,aPuff.w*.55+4.,-mv.z);
        mv.xy+=q*aPuff.w*vec2(1.5,.95);
        // Haze and sun change slowly across a puff, so its corners work them out instead of every pixel.
        vec3 wp=(modelMatrix*vec4(c,1.)).xyz+vec3(0.,q.y*aPuff.w,0.), ray=wp-cameraPosition; float dist=length(ray); vec3 rd=ray/dist;
        float dens=max(1.-exp(-pow(dist*uHaze,1.5)),uHazeFloor*smoothstep(14.,-2.,wp.y)*smoothstep(0.,60.,dist));
        vHaze=vec4(skyBase(normalize(vec3(rd.x,clamp(rd.y,.0,.12),rd.z))),clamp(dens,0.,1.)); vSun=pow(max(dot(rd,uSunDir),0.),5.);
        gl_Position=vNear<.02?vec4(0.,0.,9.,1.):projectionMatrix*mv;
      }`,
    fragmentShader: /* glsl */ `uniform sampler2D map; uniform float uOpacity; uniform vec3 uCloudLit,uCloudDark,uGlow; varying vec2 vUv; varying vec4 vHaze; varying float vR,vNear,vV,vSun;
      void main(){ vec4 t=texture2D(map,vUv); float a=t.a*uOpacity*vNear; if(a<.004) discard;
        float light=clamp(vV*1.05+(t.r-.5)*1.1+(vR-.5)*.22,0.,1.);
        vec3 c=mix(uCloudDark,uCloudLit,light); c+=uGlow*vSun*.3*(1.-t.a*.6);
        gl_FragColor=vec4(mix(c,vHaze.rgb,vHaze.a),a);
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 20;
  // A layer only the main camera sees: these are wide and see-through, too costly to draw again in every mirror.
  mesh.layers.set(1);
  return mesh;
}

/** Full-screen cloud bank used to cross between worlds. */
export function createMist() {
  const uniforms = { ...U, uAmount: { value: 1 }, uAspect: { value: 1 } };
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(2, 2),
    new THREE.ShaderMaterial({
      transparent: true, depthTest: false, depthWrite: false, uniforms,
      vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }',
      fragmentShader: /* glsl */ `varying vec2 vUv; uniform float uAmount,uAspect,uTime; uniform vec3 uCloudLit,uCloudDark; ${NOISE_GLSL} ${SKY_GLSL}
        void main(){ vec2 p=vec2(vUv.x*uAspect,vUv.y); float n=fbm(p*2.1+vec2(uTime*.05,-uAmount*1.6)); n=mix(n,fbm(p*4.+n*2.),.35);
          float edge=n*.8+(1.-vUv.y)*.35; float a=smoothstep(1.16-uAmount*1.35,1.5-uAmount*1.35,edge+.18);
          vec3 c=mix(mix(uLowWarm,uCloudDark,.28),uCloudLit,smoothstep(.2,.75,n)); gl_FragColor=vec4(c,a);
          #include <colorspace_fragment>
        }`,
    }),
  );
  mesh.frustumCulled = false;
  mesh.renderOrder = 1000;
  return { mesh, uniforms };
}
