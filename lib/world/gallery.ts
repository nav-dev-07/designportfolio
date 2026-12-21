import * as THREE from 'three';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';
import { NOISE_GLSL, PALETTE, SKY_GLSL, U, rng, world } from './shared';
import { createClouds, type Puff } from './clouds';
import { FRAME_PLAN, HALL_PLAN, halfWidth } from './plan';

export { halfWidth };
export const HALL = HALL_PLAN;
export const ceiling = (z: number) => 9.8 + 0.9 * Math.sin(z * 0.06 + 1);
export const FRAMES = FRAME_PLAN;
export const FRAME_SIZE = { w: 6.8, h: 3.825, y: 3.75 };
/** Width of the frame around each picture, linen slip included. */
const BORDER = 0.44;
const SKYLIGHTS = [-25, -61, -97];
const E = 0.36;
const glsl = (n: number) => (Number.isInteger(n) ? n.toFixed(1) : n.toFixed(4));
// Arched windows sit on the wall opposite each frame; the sun only comes in through the ones on the -x wall.
const SUN_WINDOWS_GLSL = FRAMES.filter(({ side }) => side > 0).map(({ z }) => `sunArch(W,${glsl(z)},s2,L);`).join('');
const CUT_WINDOWS_GLSL = FRAMES.map(({ z, side }) => `cutWindow(P,${glsl(z)},${glsl(-side)});`).join('');

/** Wall position and yaw for a frame, flush with the undulating plaster. */
export function framePose(i: number) {
  const { z, side } = FRAMES[i];
  const reach = FRAME_SIZE.w / 2 + BORDER, slope = (halfWidth(z + reach) - halfWidth(z - reach)) / (2 * reach);
  // Stand clear of the plaster wherever it bulges towards the room behind the frame.
  let x = Infinity;
  for (let d = -reach; d <= reach; d += reach / 8) x = Math.min(x, halfWidth(z + d) - slope * d);
  return { x: side * (x - 0.36), y: FRAME_SIZE.y, z, yaw: Math.atan2(-side, slope) };
}

const LIGHT_GLSL = /* glsl */ `
const vec3 SUN=vec3(-.742,.598,.303);
float bar(float x,float w,float s){ float f=abs(fract(x)-.5); return smoothstep(w,w+s,.5-f); }
float archIn(vec2 p,float a,float top,float bot,float s){ float d=p.y>top?length(p-vec2(0.,top))-a:max(abs(p.x)-a,bot-p.y); return smoothstep(s,-s,d); }
void sunArch(vec3 W,float zc,float s2,inout float L){ float m=archIn(vec2(W.z-zc,W.y),3.2,4.2,.5,s2);
  m*=bar((W.z-zc)/1.6+.5,.05,s2*.9); L=max(L,m); }
float sunlight(vec3 P){
  float L=0.;
  float t=(9.9-P.y)/SUN.y; vec3 Q=P+SUN*t; float s=.02+t*.008;
  for(int i=0;i<3;i++){ float zc=-25.-36.*float(i); vec2 q=vec2(Q.x/5.,(Q.z-zc)/9.); float m=smoothstep(1.+s*.6,1.-s*.6,length(q));
    m*=bar(Q.x/1.25+.5,.035,s*1.2)*bar((Q.z-zc)/2.25+.5,.02,s*.8); L=max(L,m); }
  float t2=(-10.2-P.x)/SUN.x; vec3 W=P+SUN*t2; float s2=.03+t2*.01;
  if(t2>0.){ ${SUN_WINDOWS_GLSL} }
  return L;
}
vec3 plaster(vec3 P,vec3 N,float H){
  vec3 cool=vec3(.40,.25,.60), warm=vec3(.80,.50,.38), lit=vec3(.88,.69,.55);
  float up=N.y*.5+.5;
  vec3 c=mix(mix(warm,vec3(.72,.44,.50),.35),lit,up);
  c=mix(c,cool,.42*smoothstep(.1,-.9,N.x*SUN.x*-1.)*(1.-.3*up));
  float ao=smoothstep(0.,1.6,P.y)*.28+.72; ao*=mix(.84,1.,smoothstep(0.,2.6,H-P.y+ .8));
  return c*mix(vec3(.42,.28,.62),vec3(1.),ao);
}`;

const surface = (floor = false) =>
  new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: { ...U },
    vertexShader: `varying vec3 vWPos,vN; void main(){ vWPos=(modelMatrix*vec4(position,1.)).xyz; vN=normalize(mat3(modelMatrix)*normal); gl_Position=projectionMatrix*viewMatrix*vec4(vWPos,1.); }`,
    fragmentShader: /* glsl */ `varying vec3 vWPos,vN; uniform float uHaze,uHazeFloor,uStars; ${NOISE_GLSL} ${SKY_GLSL} ${LIGHT_GLSL}
      void cutWindow(vec3 P,float zc,float sd){ vec2 p=vec2(P.z-zc,P.y);
        if(P.x*sd>0.){ float d=p.y>4.2?length(p-vec2(0.,4.2))-3.2:max(abs(p.x)-3.2,.5-p.y); if(d<0.) discard; } }
      void main(){ vec3 P=vWPos; ${floor ? '' : `
        for(int i=0;i<3;i++){ vec2 q=vec2(P.x/5.,(P.z+25.+36.*float(i))/9.); if(P.y>6.&&dot(q,q)<1.) discard; }
        ${CUT_WINDOWS_GLSL}`}
        vec3 N=normalize(vN); if(dot(N,cameraPosition-P)<0.) N=-N;
        vec3 c=plaster(P,N,9.8); c*=.965+.05*vnoise(P.zy*2.4+P.x);
        float sun=sunlight(P+N*.05)*max(dot(N,SUN),0.);
        c+=vec3(.66,.42,.22)*sun*1.1; c=min(c,vec3(1.,.93,.82));
        gl_FragColor=vec4(c,1.);
        #include <colorspace_fragment>
      }`,
  });

function rimTube(points: THREE.Vector3[], r: number, mat: THREE.Material, closed = true) {
  return new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points, closed), points.length * 2, r, 8, closed), mat);
}

/** Wall surface at a given height: the vault leans into the room as it rises. */
const wallAt = (y: number, z: number) => halfWidth(z) * Math.sqrt(1 - Math.min(0.98, (y / ceiling(z)) ** (1 / E)) ** 2) ** E;

/** A picture frame swept from a cross-section, with mitred corners. Each step is [distance out from the picture, depth, colour of the face leading to it]. */
function moulding(w: number, h: number, steps: [out: number, depth: number, color: string][]) {
  const pos: number[] = [], col: number[] = [], c = new THREE.Color();
  const corners = ([out, depth]: [number, number, string]) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => [x * (w / 2 + out), y * (h / 2 + out), depth]);
  for (let i = 1; i < steps.length; i++) {
    const inner = corners(steps[i - 1]), outer = corners(steps[i]);
    c.set(steps[i][2]);
    for (let k = 0; k < 4; k++) {
      const n = (k + 1) % 4;
      for (const p of [outer[k], outer[n], inner[n], outer[k], inner[n], inner[k]]) { pos.push(...p); col.push(c.r, c.g, c.b); }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geometry.computeVertexNormals();
  return geometry;
}

/** The picture itself: a faint canvas weave, and the frame's shadow falling just inside its edges. */
function canvasMaterial() {
  const material = new THREE.MeshBasicMaterial({ color: '#d8c2e8' });
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vCanvas;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvCanvas=uv;');
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vCanvas;')
      .replace('#include <map_fragment>', /* glsl */ `#include <map_fragment>
        { vec2 size=vec2(${glsl(FRAME_SIZE.w)},${glsl(FRAME_SIZE.h)}), p=vCanvas*size, thread=p*34.;
          float weave=sin(thread.x*6.2832)*sin(thread.y*6.2832), seen=1.-smoothstep(.12,.4,max(fwidth(thread.x),fwidth(thread.y)));
          float shade=.34*exp(-(size.y-p.y)*9.)+.16*exp(-min(p.x,size.x-p.x)*12.)+.06*exp(-p.y*14.);
          diffuseColor.rgb*=(1.+.05*weave*seen)*(1.-shade); }`);
  };
  material.customProgramCacheKey = () => 'canvas';
  return material;
}

export function createGallery(resolution: number) {
  const group = new THREE.Group();
  const wall = surface();

  // Shell: one superellipse vault swept along the hall.
  const rows = 138, cols = 96, pos: number[] = [], idx: number[] = [];
  const sp = (v: number) => Math.sign(v) * Math.abs(v) ** E;
  const point = (z: number, t: number) => new THREE.Vector3(halfWidth(z) * sp(Math.cos(t)), ceiling(z) * sp(Math.sin(t)), z);
  for (let i = 0; i <= rows; i++) {
    const z = HALL.start + ((HALL.end - HALL.start) * i) / rows;
    for (let j = 0; j <= cols; j++) {
      // Sample evenly along the arc instead of the angle; superellipses bunch up badly otherwise.
      const s = (j / cols) * 2 - 1, k = Math.sign(s) * Math.abs(s) ** 1;
      const t = Math.PI * 0.5 - k * Math.PI * 0.5;
      const u = t / Math.PI, bent = u < 0.5 ? 0.5 * (2 * u) ** 2.4 : 1 - 0.5 * (2 - 2 * u) ** 2.4;
      const p = point(z, bent * Math.PI);
      pos.push(p.x, Math.max(0, p.y), p.z);
    }
  }
  for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) {
    const a = i * (cols + 1) + j, b = a + cols + 1;
    idx.push(a, b, a + 1, a + 1, b, b + 1);
  }
  const shell = new THREE.BufferGeometry();
  shell.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  shell.setIndex(idx);
  shell.computeVertexNormals();
  group.add(new THREE.Mesh(shell, wall));

  // End wall with the arch that opens on to the sky.
  const end = new THREE.Shape([[-16, 0], [16, 0], [16, 14], [-16, 14]].map(([x, y]) => new THREE.Vector2(x, y)));
  const gate = new THREE.Path();
  gate.moveTo(-4.6, 0.01); gate.lineTo(-4.6, 4.4); gate.absarc(0, 4.4, 4.6, Math.PI, 0, true); gate.lineTo(4.6, 0.01); gate.closePath();
  end.holes.push(gate);
  const endWall = new THREE.Mesh(new THREE.ExtrudeGeometry(end, { depth: 1.8, bevelEnabled: false, curveSegments: 40 }), wall);
  endWall.position.z = HALL.end - 1.2;
  group.add(endWall);

  const lit = (color: string, key = 'plain', glow = 0.14) =>
    world(new THREE.MeshLambertMaterial({ color }), { colour: `extraGlow+=diffuseColor.rgb*${glow.toFixed(2)};` }, `g-${key}-${glow}`);
  const cream = lit(PALETTE.cream), apricot = lit(PALETTE.apricot), indigo = lit('#31165f', 'plain', 0.04), coral = lit(PALETTE.coral), lav = lit(PALETTE.lavender);

  // Skylights: plaster rims and a fine lattice.
  for (const zc of SKYLIGHTS) {
    const ring = Array.from({ length: 48 }, (_, i) => {
      const a = (i / 48) * Math.PI * 2, x = Math.cos(a) * 5, z = zc + Math.sin(a) * 9;
      const c = (Math.abs(x) / halfWidth(z)) ** (1 / E);
      return new THREE.Vector3(x, ceiling(z) * Math.sqrt(Math.max(0, 1 - c * c)) ** E, z);
    });
    group.add(rimTube(ring, 0.28, cream));
    const y = ceiling(zc) + 0.35, bars: THREE.Mesh[] = [];
    for (let x = -3.75; x <= 3.75; x += 1.25) bars.push(new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.14, 18 * Math.sqrt(1 - (x / 5) ** 2)).translate(x, y, zc), lav));
    for (let z = -6.75; z <= 6.75; z += 2.25) bars.push(new THREE.Mesh(new THREE.BoxGeometry(10 * Math.sqrt(1 - (z / 9) ** 2), 0.14, 0.08).translate(0, y, zc + z), lav));
    group.add(...bars);
  }

  // Arched windows facing each frame, with warm timber fins outside.
  FRAMES.forEach(({ z, side }) => {
    const s = -side, rim: THREE.Vector3[] = [];
    const wallX = (y: number, zz: number) => s * halfWidth(zz) * Math.sqrt(1 - Math.min(0.98, (y / ceiling(zz)) ** (1 / E)) ** 2) ** E;
    const add = (dz: number, y: number) => rim.push(new THREE.Vector3(wallX(y, z + dz), y, z + dz));
    for (let y = 0.5; y < 4.2; y += 0.6) add(-3.2, y);
    for (let a = 0; a <= 20; a++) add(-Math.cos((a / 20) * Math.PI) * 3.2, 4.2 + Math.sin((a / 20) * Math.PI) * 3.2);
    for (let y = 4.2; y > 0.5; y -= 0.6) add(3.2, y);
    for (let dz = 3.2; dz > -3.2; dz -= 0.8) add(dz, 0.5);
    group.add(rimTube(rim, 0.2, cream));
    for (let dz = -2.4; dz <= 2.5; dz += 1.6) {
      group.add(new THREE.Mesh(new THREE.BoxGeometry(0.2, 8.4, 0.13).translate(s * (halfWidth(z + dz) + 0.4), 4.1, z + dz), apricot));
    }
    const bench = new THREE.Group();
    bench.add(new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.16, 5), coral).translateY(0.62));
    for (const dz of [-1.9, 1.9]) bench.add(new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.55, 0.2).translate(0, 0.28, dz), indigo));
    bench.position.set(s * (halfWidth(z) - 1.7), 0, z);
    group.add(bench);
  });

  // The work, framed and hung like paintings: gilt moulding, linen slip, and a cord over a brass nail.
  const shadowTex = (() => {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const g = c.getContext('2d')!;
    g.filter = 'blur(9px)';
    g.fillStyle = 'rgba(58,22,96,.8)';
    g.fillRect(20, 20, 88, 88);
    return new THREE.CanvasTexture(c);
  })();
  const LEAN = 0.03;
  const frame = moulding(FRAME_SIZE.w, FRAME_SIZE.h, [
    [0, 0.06, ''], [0.02, 0.1, '#cdb79c'], [0.11, 0.12, '#f6e7cf'], [0.13, 0.15, '#b08a4c'], [0.16, 0.17, '#e3c078'],
    [0.2, 0.15, '#9c7435'], [0.29, 0.2, '#bd9148'], [0.34, 0.28, '#cfa457'], [0.4, 0.28, '#ecca85'], [BORDER, 0.23, '#a87c38'], [BORDER, -0.04, '#765027'],
  ]);
  const gilt = world(new THREE.MeshLambertMaterial({ vertexColors: true }), { colour: 'extraGlow+=diffuseColor.rgb*.16;' }, 'gilt');
  const cord = lit('#6b4a3a', 'plain', 0.04), brass = lit('#e2ab58');
  const nailHead = new THREE.SphereGeometry(0.075, 16, 12);
  const pictures = FRAMES.map((_, i) => {
    const pose = framePose(i), holder = new THREE.Group(), { w, h } = FRAME_SIZE;
    const pic = new THREE.Mesh(new THREE.PlaneGeometry(w, h), canvasMaterial());
    pic.position.z = 0.06;
    pic.userData.project = i;
    // It leans a touch into the room, the way a picture on a cord does.
    const painting = new THREE.Group();
    painting.rotation.x = LEAN;
    painting.add(new THREE.Mesh(frame, gilt), pic);
    // The nail goes into the plaster above; both ends of the cord run down behind the frame.
    const nailY = h / 2 + BORDER + 0.62, nail = new THREE.Vector3(0, nailY, Math.max(0.06, pose.x * Math.sign(pose.x) - wallAt(pose.y + nailY, pose.z) + 0.1));
    for (const x of [-1.5, 1.5]) {
      const from = new THREE.Vector3(x, h / 2 + BORDER - 0.08, 0.06).applyAxisAngle(new THREE.Vector3(1, 0, 0), LEAN);
      holder.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.LineCurve3(from, nail), 1, 0.018, 6), cord));
    }
    const pin = new THREE.Mesh(nailHead, brass);
    pin.position.copy(nail);
    const shadow = new THREE.Mesh(new THREE.PlaneGeometry(w * 1.5, h * 1.62), new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false }));
    shadow.position.set(0.24, -0.4, -0.07);
    holder.add(shadow, painting, pin);
    holder.position.set(pose.x, pose.y, pose.z);
    holder.rotation.y = pose.yaw;
    group.add(holder);
    return pic;
  });

  // A few quiet sculptures to give the hall scale, in the gaps between frames.
  const gap = (i: number) => (FRAMES[i].z + FRAMES[i + 1].z) / 2;
  const archZ = gap(2), orbZ = gap(FRAMES.length - 3);
  const knot = new THREE.Mesh(new THREE.TorusKnotGeometry(1.05, 0.34, 220, 24, 1, 2), cream);
  knot.position.set(4.6, 3, -8); knot.rotation.set(0.3, 0.5, 0.2);
  const plinth = (x: number, z: number, h: number, r: number) => {
    const p = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 1.04, h, 40).translate(x, h / 2, z), cream);
    group.add(p);
  };
  plinth(4.6, -8, 1.2, 1.1);
  group.add(knot);
  [[1.5, coral], [1.05, PALETTE.apricot], [0.62, PALETTE.periwinkle]].forEach(([r, c], i) => {
    const arch = new THREE.Mesh(new THREE.TorusGeometry(r as number, 0.2, 14, 40, Math.PI), typeof c === 'string' ? lit(c) : (c as THREE.Material));
    arch.position.set(-5.6, 0.85, archZ + i * 0.12);
    arch.rotation.y = 0.5;
    group.add(arch);
  });
  plinth(-5.6, archZ, 0.85, 1.9);
  const orb = new THREE.Mesh(new THREE.SphereGeometry(1.15, 40, 28), lav);
  orb.position.set(5.4, 2.05, orbZ);
  plinth(5.4, orbZ, 0.9, 1.25);
  group.add(orb);

  // Polished floor.
  const floorUniforms = { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null }, ...Object.fromEntries(Object.keys(U).map((k) => [k, { value: null }])) };
  const floor = new Reflector(new THREE.PlaneGeometry(30, 138), {
    textureWidth: resolution, textureHeight: resolution, clipBias: 0.01, multisample: 0,
    shader: {
      name: 'GalleryFloor', uniforms: floorUniforms,
      vertexShader: `uniform mat4 textureMatrix; varying vec4 vUvP; varying vec3 vWPos; void main(){ vUvP=textureMatrix*vec4(position,1.); vWPos=(modelMatrix*vec4(position,1.)).xyz; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
      fragmentShader: /* glsl */ `uniform sampler2D tDiffuse; uniform float uHaze,uHazeFloor; varying vec4 vUvP; varying vec3 vWPos; ${NOISE_GLSL} ${SKY_GLSL} ${LIGHT_GLSL}
        void main(){ vec3 P=vWPos; vec3 rd=normalize(P-cameraPosition); vec2 uv=vUvP.xy/vUvP.w; vec3 r=vec3(0.); float w=0.;
          for(int i=-3;i<=3;i++){ float k=float(i); float g=exp(-k*k*.18); r+=texture2D(tDiffuse,uv+vec2(k*.0012,k*.0065)).rgb*g; w+=g; } r/=w;
          vec3 c=vec3(.74,.50,.42)*(.95+.08*vnoise(P.xz*.9)); vec2 e=abs(fract(P.xz/vec2(3.4,3.4))-.5); float fw=fwidth(P.x)+fwidth(P.z);
          c*=1.-.1*smoothstep(.5-.006-fw*.2,.5,max(e.x,e.y))*smoothstep(.8,.1,fw);
          c*=mix(vec3(.6,.42,.78),vec3(1.),smoothstep(0.,2.2,10.-abs(P.x)));
          float sun=sunlight(P+vec3(0.,.02,0.)); c+=vec3(.5,.3,.12)*sun; 
          float f=.2+.62*pow(1.-max(-rd.y,0.),3.); c=mix(c,r,f); c+=vec3(.14,.08,.03)*sun;
          gl_FragColor=vec4(min(c,vec3(1.04,.98,.92)),1.);
          #include <colorspace_fragment>
        }`,
    },
  });
  const fu = (floor.material as THREE.ShaderMaterial).uniforms;
  for (const [key, value] of Object.entries(U)) fu[key] = value;
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, 0, -57);
  group.add(floor);
  // The sea of clouds the gallery floats on.
  const R = rng(77), puffs: Puff[] = [];
  for (let i = 0; i < 80; i++) { const s = i % 2 ? 1 : -1; puffs.push({ x: s * (24 + R() * 70), y: -7 + R() * 4 - R() * 3, z: 14 - R() * 150, s: 16 + R() * 18 }); }
  for (let i = 0; i < 150; i++) {
    const d = R();
    puffs.push({ x: (R() - 0.5) * (80 + d * 270), y: -10 + R() * 4 - d * 2, z: -158 - d * 235, s: 18 + R() * 20 + d * 20 });
  }
  const clouds = createClouds(puffs, 0.96);
  // The floor never mirrors the cloud sea, so skip it in the reflection pass.
  const reflect = floor.onBeforeRender;
  floor.onBeforeRender = (...args) => {
    clouds.visible = false;
    reflect.apply(floor, args);
    clouds.visible = true;
  };

  return { group, clouds, pictures, knot, floor };
}
