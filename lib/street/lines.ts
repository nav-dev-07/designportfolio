import * as THREE from 'three';
import { Mesher } from '../world/mesher';
import { HAZE_APPLY, SKY_GLSL, U, clamp, mix, smooth, world } from '../world/shared';
import type { Plan } from './plan';

export const CARD_W = 3.2, CARD_H = 4, GAP = 0.36, ROW = CARD_H + 0.72;
const SAG = 0.75, CORD = 40, PEG_AT = 0.4;
/** How far a poster has drawn aside, by how far ahead its line still is (1 is where you stop to look). Outermost go first. */
const aside = (ahead: number, order: number) => 1 - smooth(0.4 + order * 0.045, 0.88 + order * 0.045, ahead);
/** Far less haze than the houses get, so the artwork keeps its true colours; only the third line and beyond sink into the evening. */
const CLEAR_AIR = HAZE_APPLY.replace('dist*uHaze', 'dist*uHaze*.33').replace('uHazeFloor*smoothstep(14.,-2.,vWPos.y)*smoothstep(0.,60.,dist)', 'smoothstep(uFar*.75,uFar*1.25,dist)*.2');

type Card = {
  index: number; line: number; pivot: THREE.Group; mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  home: number; row: number; side: number; order: number; phase: number; hover: number; x: number; tilt: number; tiltSpeed: number;
};
export type Geometry = { half: number; spacing: number; distance: number; ropeY: number; eye: number };

const poster = (map: THREE.Texture, phase: number, far: number) => new THREE.ShaderMaterial({
  side: THREE.DoubleSide,
  uniforms: { ...U, map: { value: map }, uHover: { value: 0 }, uWind: { value: 1 }, uPhase: { value: phase }, uFar: { value: far } },
  vertexShader: /* glsl */ `
    uniform float uTime,uWind,uPhase,uHover; varying vec2 vUv; varying vec3 vWPos,vNor;
    void main(){
      vUv=uv; float down=1.-uv.y, side=(uv.x-.5)*2., t=uTime+uPhase; vec3 p=position;
      // Pinned by two pegs: the top edge dips between them, and the breeze only finds the loose end.
      p.y-=.05*(1.-side*side)*smoothstep(.2,0.,down);
      float loose=down*down*uWind*(1.-uHover*.7), a=p.x*1.25+t*1.5, b=p.y*1.5-t*2.1;
      p.z+=loose*(.1*sin(a)+.07*sin(b)+.16*side*side);
      float dx=loose*(.125*cos(a)+.2*side), dy=loose*.105*cos(b)-2.*down*.25*uWind*(.1*sin(a)+.07*sin(b)+.16*side*side);
      vNor=normalize(mat3(modelMatrix)*vec3(-dx,-dy,1.));
      vWPos=(modelMatrix*vec4(p,1.)).xyz; gl_Position=projectionMatrix*viewMatrix*vec4(vWPos,1.);
    }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D map; uniform float uHaze,uFar,uHover; varying vec2 vUv; varying vec3 vWPos,vNor; ${SKY_GLSL}
    void main(){
      vec2 uv=vUv; if(!gl_FrontFacing) uv.x=1.-uv.x;
      vec2 b=vec2(.026,.0208), q=(uv-b)/(1.-2.*b), px=fwidth(q)*.7;
      vec2 in2=smoothstep(-px,px,q)*smoothstep(-px,px,1.-q);
      vec3 paper=mix(vec3(1.,.87,.79),vec3(1.,.2,.1),uHover);
      vec3 c=mix(paper,texture2D(map,clamp(q,0.,1.),-.7).rgb,in2.x*in2.y);
      // Each peg leaves a small shadow on the paper.
      vec2 at=(vec2(abs(uv.x-.492)-${PEG_AT.toFixed(2)},1.-uv.y))*vec2(${CARD_W.toFixed(1)},${CARD_H.toFixed(1)});
      c*=1.-.42*smoothstep(.13,.05,abs(at.x))*smoothstep(.42,.3,at.y);
      vec3 n=normalize(vNor); float lit=dot(n,normalize(vec3(-.5,.35,.8)));
      // Kept close to the real artwork; light only models the folds.
      c*=mix(vec3(.74,.62,.86),vec3(1.03,1.,.985),smoothstep(.15,.86,lit));
      if(!gl_FrontFacing) c*=vec3(.8,.66,.84);
      c*=1.+uHover*.05;
      gl_FragColor=vec4(c,1.); ${CLEAR_AIR}
      #include <colorspace_fragment>
    }`,
});

/** Two bevelled wooden jaws, pinched by a steel spring. */
function clothesPeg() {
  const m = new Mesher(), jaw = new THREE.Shape();
  jaw.moveTo(-0.052, 0.24); jaw.lineTo(0.052, 0.24); jaw.lineTo(0.078, 0.05); jaw.lineTo(0.078, -0.26);
  jaw.quadraticCurveTo(0.074, -0.36, 0.034, -0.38); jaw.lineTo(-0.034, -0.38); jaw.quadraticCurveTo(-0.074, -0.36, -0.078, -0.26); jaw.lineTo(-0.078, 0.05); jaw.closePath();
  const wood = new THREE.ExtrudeGeometry(jaw, { depth: 0.045, bevelEnabled: true, bevelSize: 0.014, bevelThickness: 0.014, bevelSegments: 2, curveSegments: 6 });
  m.geometry(wood, new THREE.Matrix4().makeTranslation(0, 0, 0.03), new THREE.Color('#f3b568'));
  m.geometry(wood, new THREE.Matrix4().makeTranslation(0, 0, -0.09), new THREE.Color('#b56f38'));
  const coil = new THREE.TorusGeometry(0.052, 0.013, 6, 16).rotateY(Math.PI / 2), steel = new THREE.Color('#d9cfe8');
  for (let i = 0; i < 5; i++) m.geometry(coil, new THREE.Matrix4().makeTranslation((i - 2) * 0.046, 0.02, 0.075), steel);
  return m.build();
}

/** The posters, pegged to ropes strung across the street. */
export class Lines {
  readonly group = new THREE.Group();
  readonly cards: Card[] = [];
  hovered = -1;
  private readonly ropes: THREE.Group[] = [];
  private readonly cords: { open: number; sides: { geometry: THREE.BufferGeometry; rest: Float32Array }[] }[] = [];
  /** How far above its resting height a line hangs when it is 0, 1, 2... lines further down the street. */
  private readonly lifts: number[];

  constructor(count: number, private readonly plan: Plan, private readonly shape: Geometry) {
    const { half, spacing, distance, ropeY, eye } = shape, { cols, rows, perLine, lines } = plan;
    const blank = new THREE.DataTexture(new Uint8Array([240, 200, 214, 255]), 1, 1);
    blank.colorSpace = THREE.SRGBColorSpace;
    blank.needsUpdate = true;

    // Each line clears the top of the one in front of it, as seen from where the visitor stands.
    const block = CARD_H + (rows - 1) * ROW + 0.5;
    this.lifts = [0];
    for (let k = 1, top = (ropeY - eye) / distance; k < 6; k++) {
      const away = distance + k * spacing, bottom = top + (k < 3 ? 0.052 : 0.014);
      top = bottom + block / away;
      this.lifts.push(eye + top * away - ropeY);
    }

    // Two lengths of rope meet in the middle, so the line can open along with its posters.
    const cords = [-1, 1].map((side) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(Array.from({ length: 14 }, (_, i) => {
      const x = side * (i / 13) * this.reach;
      return new THREE.Vector3(x, this.sag(x), 0);
    })), CORD, 0.06, 8));
    const twine = world(new THREE.MeshLambertMaterial({ color: '#f6cf9e' }), {
      vertexPars: 'varying vec2 vTwist; varying vec3 vOut;', vertexMain: 'vTwist=uv; vOut=normal;', fragmentPars: 'varying vec2 vTwist; varying vec3 vOut;',
      colour: `float strand=fract(vTwist.x*${(half * 5).toFixed(1)}+vTwist.y*2.), blur=fwidth(vTwist.x)*${(half * 5).toFixed(1)};
        float ply=smoothstep(0.,.3,strand)*smoothstep(1.,.62,strand);
        diffuseColor.rgb*=mix(mix(vec3(.3,.15,.2),vec3(1.1,1.06,1.),ply),vec3(.8,.72,.74),smoothstep(.25,.8,blur));
        diffuseColor.rgb*=mix(vec3(.5,.33,.46),vec3(1.08),smoothstep(-.7,.6,normalize(vOut).y)); extraGlow+=diffuseColor.rgb*.4;`,
    }, 'street-rope');

    const pegs = clothesPeg(), timber = world(new THREE.MeshLambertMaterial({ vertexColors: true }), {
      vertexPars: 'varying vec3 vAt,vOut;', vertexMain: 'vAt=transformed; vOut=normal;', fragmentPars: 'varying vec3 vAt,vOut;',
      colour: /* glsl */ `
        float grain=vnoise(vec2(vAt.x*70.+vWPos.x*.0,vAt.y*5.))*.6+vnoise(vec2(vAt.x*160.,vAt.y*9.))*.4, clear=smoothstep(.02,.004,fwidth(vAt.x));
        diffuseColor.rgb*=1.+(grain-.5)*.5*clear;
        // Lit from the upper left, so the bevelled edges draw a crisp outline.
        float edge=dot(normalize(vOut),normalize(vec3(-.6,.55,.6)));
        diffuseColor.rgb*=mix(vec3(.42,.28,.4),vec3(1.12,1.08,1.),smoothstep(-.35,.75,edge));
        extraGlow+=diffuseColor.rgb*.42;`,
    }, 'street-peg');
    const sheet = new THREE.PlaneGeometry(CARD_W, CARD_H, 14, 16).translate(0, -CARD_H / 2 - 0.06, 0);

    for (let l = 0; l < lines; l++) {
      const line = new THREE.Group(), here = Math.min(perLine, count - l * perLine), own = cords.map((c) => c.clone());
      for (let r = 0; r < Math.ceil(here / cols); r++) {
        for (const cord of own) {
          const mesh = new THREE.Mesh(cord, twine);
          mesh.position.y = -r * ROW;
          mesh.frustumCulled = false;
          line.add(mesh);
        }
      }
      line.position.z = -l * spacing;
      this.cords.push({ open: 0, sides: own.map((geometry) => ({ geometry, rest: Float32Array.from(geometry.attributes.position.array) })) });
      for (let i = 0; i < here; i++) {
        const row = Math.floor(i / cols), inRow = Math.min(cols, here - row * cols), col = i % cols;
        const home = (col - (inRow - 1) / 2) * (CARD_W + GAP), index = l * perLine + i;
        // A poster in the very middle goes left on one line and right on the next.
        const side = Math.abs(home) < 0.01 ? (l + row) % 2 ? 1 : -1 : Math.sign(home);
        const pivot = new THREE.Group(), mesh = new THREE.Mesh(sheet, poster(blank, index * 1.7, distance + 2 * spacing));
        mesh.userData.design = index;
        mesh.frustumCulled = false;
        pivot.add(mesh);
        for (const s of [-1, 1]) { const p = new THREE.Mesh(pegs, timber); p.position.set(s * CARD_W * PEG_AT, 0.02, 0); pivot.add(p); }
        line.add(pivot);
        this.cards.push({ index, line: l, pivot, mesh, home, row, side, order: Math.abs(home) / (CARD_W + GAP), phase: index * 2.4, hover: 0, x: side * half, tilt: 0, tiltSpeed: 0 });
      }
      this.ropes.push(line);
      this.group.add(line);
    }
  }

  /** How far each half of a rope runs, from the middle of the street to just inside the wall. */
  private get reach() { return this.shape.half + 1.2; }

  /** Draw a rope back from the middle, keeping to the same curve the posters slide along. */
  private part(l: number, open: number) {
    const cord = this.cords[l];
    if (Math.abs(cord.open - open) < 1e-4) return;
    cord.open = open;
    cord.sides.forEach(({ geometry, rest }, s) => {
      const side = s ? 1 : -1, inner = open * (this.shape.half - 1.4), array = geometry.attributes.position.array as Float32Array;
      for (let ring = 0; ring <= CORD; ring++) {
        const x = (ring / CORD) * this.reach, to = inner + (x / this.reach) * (this.reach - inner), dx = side * (to - x), dy = this.sag(to) - this.sag(x);
        for (let k = 0; k <= 8; k++) { const o = (ring * 9 + k) * 3; array[o] = rest[o] + dx; array[o + 1] = rest[o + 1] + dy; }
      }
      geometry.attributes.position.needsUpdate = true;
    });
  }

  private sag(x: number) { return SAG * (x / this.shape.half) ** 2; }

  private lift(away: number) {
    if (away <= 0) return 0;
    const i = Math.min(this.lifts.length - 2, Math.floor(away)), f = away - i, p = (k: number) => this.lifts[clamp(k, 0, this.lifts.length - 1)];
    // Settles gently onto its resting height, and curves smoothly between the others.
    if (i === 0) return p(1) * f * f * (2 - f) + (p(2) - p(0)) * 0.5 * f * f * (f - 1);
    const a = p(i - 1), b = p(i), c = p(i + 1), d = p(i + 2);
    return b + 0.5 * f * (c - a + f * (2 * a - 5 * b + 4 * c - d + f * (3 * (b - c) + d - a)));
  }

  setTexture(i: number, texture: THREE.Texture) { this.cards[i].mesh.material.uniforms.map.value = texture; }

  /** walk: lines walked past so far. arrive: seconds since the street appeared. breeze: how hard the walking stirs the paper. */
  update(walk: number, arrive: number, breeze: number, time: number, dt: number, still: boolean) {
    const { half, spacing, distance } = this.shape;
    this.ropes.forEach((rope, l) => {
      const away = l - walk;
      rope.visible = away < 3.6 && away * spacing + distance > -1;
      if (!rope.visible) return;
      rope.position.y = this.shape.ropeY + this.lift(away);
      this.part(l, aside(away * spacing / distance + 1, 0));
    });
    for (const card of this.cards) {
      const rope = this.ropes[card.line];
      if (!rope.visible) continue;
      const away = card.line - walk, ahead = (away * spacing + distance) / distance;
      // Posters draw aside along the rope as you come up to it, and draw in when the street opens.
      
      const start = 0.25 + Math.max(0, Math.round(away)) * 0.28 + card.order * 0.11, drawn = still ? 1 : 1 - (1 - clamp((arrive - start) / 1.25)) ** 4;
      const open = Math.max(aside(ahead, card.order), 1 - drawn);
      card.hover += ((card.index === this.hovered ? 1 : 0) - card.hover) * (1 - Math.exp(-dt * 10));
      const x = mix(card.home, card.side * (half - 0.9 - (2 - Math.min(2, card.order)) * 0.24), open);
      const speed = clamp((x - card.x) / Math.max(dt, 0.001), -26, 26);
      card.x = x;
      // Loose paper trails behind the pegs, then swings back.
      if (still) card.tilt = 0;
      else {
        card.tiltSpeed += ((-speed * 0.02 - card.tilt) * 60 - card.tiltSpeed * 6.5) * dt;
        card.tilt = clamp(card.tilt + card.tiltSpeed * dt, -0.6, 0.6);
      }
      const { pivot, hover } = card, calm = 1 - hover, sway = still ? 0 : calm;
      pivot.position.set(x, this.sag(x) - card.row * ROW, open * card.order * 0.2 + hover * 0.55);
      pivot.rotation.set(
        (Math.sin(time * 1.15 + card.phase) * 0.028 - breeze) * sway,
        open * card.side * -1.2,
        (2 * SAG * x) / half ** 2 * 0.55 * calm + card.tilt + Math.sin(time * 0.8 + card.phase * 1.3) * 0.009 * sway,
      );
      pivot.scale.setScalar(1 + hover * 0.07);
      const { uniforms } = card.mesh.material;
      uniforms.uHover.value = hover;
      uniforms.uWind.value = still ? 0.35 : 1 + Math.min(1.4, Math.abs(breeze) * 5);
    }
  }

  get targets() { return this.cards.filter((c) => this.ropes[c.line].visible).map((c) => c.mesh); }
}
