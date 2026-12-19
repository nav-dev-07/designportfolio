import * as THREE from 'three';
import { TOWER } from './city';
import { buildWord } from './letters';
import { HAZE_APPLY, PALETTE, SKY_GLSL, U, clamp, world } from './shared';

const CARD_W = 6.5, CARD_H = 8.125, STEP = 6.85, SEG = 8;
export const RIBBON_R = 19.5;
const RISE = 27, TURN = Math.PI * 2 * RIBBON_R, SLOPE = Math.atan2(RISE, TURN);
const COS = Math.cos(SLOPE), SIN = Math.sin(SLOPE);

type Card = { mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>; hover: number };

/** The posters, strung along a helix that winds up the tower. */
export class Ribbon {
  readonly group = new THREE.Group();
  readonly cards: Card[] = [];
  readonly rings: THREE.Group[] = [];
  hovered = -1;

  constructor(count: number) {
    const blank = new THREE.DataTexture(new Uint8Array([233, 205, 236, 255]), 1, 1);
    blank.colorSpace = THREE.SRGBColorSpace;
    blank.needsUpdate = true;
    const index: number[] = [];
    for (let i = 0; i < SEG; i++) { const a = i * 2; index.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
    for (let i = 0; i < count; i++) {
      const geometry = new THREE.BufferGeometry();
      const uv: number[] = [];
      for (let k = 0; k <= SEG; k++) uv.push(k / SEG, 0, k / SEG, 1);
      geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array((SEG + 1) * 6), 3).setUsage(THREE.DynamicDrawUsage));
      geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      geometry.setIndex(index);
      const material = new THREE.ShaderMaterial({
        side: THREE.DoubleSide,
        uniforms: { ...U, map: { value: blank }, uHover: { value: 0 } },
        vertexShader: `varying vec2 vUv; varying vec3 vWPos; void main(){ vUv=uv; vWPos=(modelMatrix*vec4(position,1.)).xyz; gl_Position=projectionMatrix*viewMatrix*vec4(vWPos,1.); }`,
        fragmentShader: /* glsl */ `uniform sampler2D map; uniform float uHaze,uHazeFloor,uHover; varying vec2 vUv; varying vec3 vWPos; ${SKY_GLSL}
          void main(){
            vec2 uv=vUv; vec3 n=normalize(cross(dFdx(vWPos),dFdy(vWPos)));
            // Keep artwork readable from inside the coil as well.
            if(!gl_FrontFacing) uv.x=1.-uv.x;
            vec2 b=vec2(.022,.0176); vec2 q=(uv-b)/(1.-2.*b);
            float inside=step(0.,q.x)*step(q.x,1.)*step(0.,q.y)*step(q.y,1.);
            vec3 paper=vec3(1.,.9,.8); vec3 c=mix(paper,texture2D(map,clamp(q,0.,1.)).rgb,inside);
            float shade=.8+.2*abs(dot(n,normalize(vec3(-.55,.35,.75))));
            c*=mix(vec3(.9,.78,.98),vec3(1.),shade); if(!gl_FrontFacing) c*=vec3(.82,.72,.92);
            c*=1.+uHover*.12;
            gl_FragColor=vec4(c,1.); ${HAZE_APPLY}
            #include <colorspace_fragment>
          }`,
      });
      const mesh = new THREE.Mesh(geometry, material);
      mesh.frustumCulled = false;
      mesh.userData.design = i;
      this.group.add(mesh);
      this.cards.push({ mesh, hover: 0 });
    }

    // Giant type coiled between the tower and the posters.
    const cream = world(new THREE.MeshLambertMaterial({ color: PALETTE.cream }), {
      colour: 'extraGlow+=diffuseColor.rgb*.22;',
    }, 'ring');
    const radius = 13.2, circumference = Math.PI * 2 * radius;
    const probe = buildWord('GRAPHIC DESIGNS', 10, 1);
    const height = (10 * (circumference - 7)) / probe.width;
    probe.letters.forEach((l) => l.geometry.dispose());
    const word = buildWord('GRAPHIC DESIGNS', height, 0.9);
    for (const y of [26, 53, 80]) {
      const ring = new THREE.Group();
      for (const letter of word.letters) {
        const a = letter.x / radius, mesh = new THREE.Mesh(letter.geometry, cream);
        mesh.position.set(Math.sin(a) * radius, 0, Math.cos(a) * radius);
        mesh.rotation.y = a;
        ring.add(mesh);
      }
      ring.position.y = y;
      this.rings.push(ring);
      this.group.add(ring);
    }
    this.group.position.set(TOWER.x, 0, TOWER.z);
  }

  setTexture(i: number, texture: THREE.Texture) {
    this.cards[i].mesh.material.uniforms.map.value = texture;
  }

  /** local: progress through the designs chapter. unfurl: how much of the strip has been let out. */
  update(local: number, unfurl: number, time: number, dt: number) {
    const n = this.cards.length;
    const flow = (local - 0.45) * 78 + time * 0.55;
    const span = n * STEP;
    this.cards.forEach((card, i) => {
      card.hover += ((i === this.hovered ? 1 : 0) - card.hover) * (1 - Math.exp(-dt * 9));
      card.mesh.material.uniforms.uHover.value = card.hover;
      const along = (((i * STEP + flow) % span) + span) % span;
      const edge = clamp(Math.min(along, span - along) / (STEP * 2.2));
      const grow = clamp(unfurl * 2.4 - (along / span) * 1.4) * edge;
      const scale = grow * grow * (3 - 2 * grow) * (1 + card.hover * 0.08);
      card.mesh.visible = scale > 0.01;
      const array = card.mesh.geometry.attributes.position.array as Float32Array;
      const centre = along - span * 0.5;
      for (let k = 0; k <= SEG; k++) {
        const s = centre + (k / SEG - 0.5) * CARD_W * scale;
        for (let v = 0; v < 2; v++) {
          const up = (v - 0.5) * CARD_H * scale;
          const arc = s * COS - up * SIN, y = s * SIN + up * COS;
          const a = arc / RIBBON_R;
          const wave = Math.sin(s * 0.09 + time * 0.5) * 0.7;
          const r = RIBBON_R + wave + card.hover * 1.4 + (1 - scale) * 2;
          const o = (k * 2 + v) * 3;
          array[o] = Math.sin(a) * r;
          array[o + 1] = 62 + y;
          array[o + 2] = Math.cos(a) * r;
        }
      }
      card.mesh.geometry.attributes.position.needsUpdate = true;
    });
    this.rings.forEach((ring, i) => {
      ring.rotation.y = (i % 2 ? -1 : 1) * (local * 4.2 + time * 0.03) + i * 1.9;
    });
  }

  prepareRaycast() {
    for (const { mesh } of this.cards) if (mesh.visible) mesh.geometry.computeBoundingSphere();
  }
}
