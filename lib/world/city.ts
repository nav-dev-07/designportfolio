import * as THREE from 'three';
import { Mesher } from './mesher';
import { PALETTE, rng, world } from './shared';
import { buildWord, type Letter } from './letters';

const C = (hex: string) => new THREE.Color(hex);
const WALLS = ['#f6b394', '#ee9a86', '#f9cda4', '#e58f94', '#dba3c8', '#f2a77c', '#c9a0dc'].map(C);
const TRIM = C('#ffe3c8');
const ROOF = ['#d9604f', '#b9558c', '#8e5fb8', '#e8805a'].map(C);
const STONE = C('#f1c9c4');

export const GROUND_Y = 1.2;
export const TOWER = { x: 0, z: -370, top: 150 };
export const WORDS = ['WEB DEV', 'GRAPHIC DESIGN', 'TYPOGRAPHY', 'VISUAL CONTENT', 'UI/UX'];
export const WORD_Z = [-134, -160, -186, -212, -238];

/** Night swaps the sunlit walls for violet shadow and lights most of the windows. */
export const facade = (night = false) =>
  world(
    new THREE.MeshLambertMaterial({ vertexColors: true }),
    {
      // The seed must be flat: interpolation error in it would give every pixel of a window its own lit/unlit roll.
      vertexPars: 'attribute vec4 aWin; varying vec4 vWin; flat varying float vSeed;',
      vertexMain: 'vWin=aWin; vSeed=aWin.w;',
      fragmentPars: /* glsl */ `varying vec4 vWin; flat varying float vSeed;
        float archSdf(vec2 p,float a,float top,float bot){ return p.y>top? length(p-vec2(0.,top))-a : max(abs(p.x)-a,bot-p.y); }`,
      colour: /* glsl */ `
        ${night ? 'diffuseColor.rgb*=vec3(.15,.10,.46);' : 'diffuseColor.rgb*=mix(vec3(.62,.5,.86),vec3(1.05,1.,.97),smoothstep(-2.,26.,vWPos.y));'}
        if(vWin.z>.5){
          vec2 cell=floor(vWin.xy), f=fract(vWin.xy)-.5; float h=hash12(cell+vSeed*17.31);
          bool arcade=vWin.z>1.5;
          float a=arcade?.34:.2, top=arcade?.06:.1, bot=arcade?-.6:-.26;
          float d=archSdf(f,a,top,bot), aa=max(fwidth(vWin.x),fwidth(vWin.y))*.8;
          float m=smoothstep(aa,-aa,d)*smoothstep(.75,.25,aa);
          float frame=smoothstep(aa,-aa,d-.055)*(1.-m)*smoothstep(.4,.1,aa);
          diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*1.18+.05,frame*.8);
          float inner=smoothstep(aa,-aa,archSdf(f+vec2(.055,.06),a,top,bot));
          vec3 glass=mix(vec3(.10,.035,.2),vec3(.3,.13,.4),inner*(.5+.5*h));
          diffuseColor.rgb=mix(diffuseColor.rgb,glass,m);
          float on=step(arcade?${night ? '.15:.38' : '.45:.8'},h);
          extraGlow+=${night ? 'vec3(1.,.40,.10)' : 'vec3(1.,.48,.16)'}*m*inner*on*(arcade?${night ? '1.:1.1' : '.5:.75'})*(1.-.5*(f.y+.5));
          // At night the lamps go on from the water outwards, each a moment before or after its neighbours.
          float away=length(vWPos.xz-vec2(0.,-18.)), woken=smoothstep(0.,5.,uWave-away-fract(h*7.3)*34.);
          nightGlow+=vec3(1.,.5,.16)*1.25*m*inner*woken*step(.22,fract(h*13.7))*(1.-.45*(f.y+.5));
        }`,
    },
    night ? 'facade-night' : 'facade',
  );

function dome(m: Mesher, x: number, y: number, z: number, r: number, col: THREE.Color) {
  const pts: [number, number, THREE.Color][] = [[r * 1.04, y, TRIM], [r * 1.04, y + r * 0.14, TRIM], [r, y + r * 0.14, col]];
  for (let i = 1; i <= 8; i++) {
    const a = (i / 8) * Math.PI * 0.5;
    pts.push([Math.max(0.02, r * Math.cos(a) * (1 + 0.1 * Math.sin(a * 2))), y + r * 0.14 + r * 1.12 * Math.sin(a), col]);
  }
  pts.push([0.07 * r, y + r * 1.27, TRIM], [0.02, y + r * 1.85, TRIM]);
  m.lathe(x, z, pts, 20);
}

export function building(m: Mesher, R: () => number, x: number, z: number, w: number, d: number, h: number, rot = 0) {
  const col = WALLS[Math.floor(R() * WALLS.length)].clone().offsetHSL((R() - 0.5) * 0.015, 0, (R() - 0.5) * 0.05);
  const roof = ROOF[Math.floor(R() * ROOF.length)], seed = R() * 90, y = GROUND_Y;
  m.box(x, y, z, w, 4.8, d, col, rot, { cell: 3.4, floor: 4.8, type: 2, seed });
  m.box(x, y + 4.8, z, w + 0.7, 0.45, d + 0.7, TRIM, rot);
  const body = h - 5.2;
  m.box(x, y + 5.2, z, w, body, d, col, rot, { cell: 2.7, floor: 3.5, type: 1, seed });
  m.box(x, y + h, z, w + 0.9, 0.6, d + 0.9, TRIM, rot);
  const top = y + h + 0.6, kind = R();
  if (kind < 0.28) dome(m, x, top, z, Math.min(w, d) * 0.34, roof);
  else if (kind < 0.62) {
    const r = Math.max(w, d) * 0.5;
    const geo = new THREE.ConeGeometry(1, 1, 4, 1).rotateY(Math.PI / 4).toNonIndexed();
    geo.computeVertexNormals();
    const mat = new THREE.Matrix4().compose(
      new THREE.Vector3(x, top + r * 0.28, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, rot, 0)),
      new THREE.Vector3(w * 0.72, r * 0.56, d * 0.72),
    );
    m.geometry(geo, mat, roof);
  } else {
    const s = 0.45 + R() * 0.2;
    m.box(x, top, z, w * s, 3.6, d * s, col, rot, { cell: 2.4, floor: 3.6, type: 1, seed: seed + 5 });
    m.box(x, top + 3.6, z, w * s + 0.6, 0.4, d * s + 0.6, TRIM, rot, undefined, roof);
    if (kind > 0.85) dome(m, x, top + 4, z, w * s * 0.3, roof);
  }
}

export function minaret(m: Mesher, R: () => number, x: number, z: number, h: number, r: number) {
  const col = WALLS[Math.floor(R() * 3)], y = GROUND_Y, roof = ROOF[Math.floor(R() * ROOF.length)];
  m.lathe(x, z, [
    [r, y, col, 1], [r * 0.86, y + h * 0.7, TRIM], [r * 1.25, y + h * 0.72, TRIM], [r * 1.25, y + h * 0.75, col, 1],
    [r * 0.8, y + h * 0.75, col, 1], [r * 0.74, y + h, TRIM], [r, y + h + 0.5, roof], [0.02, y + h + r * 3.4, roof],
  ], 8, { cell: 2.2, floor: 4, type: 1, seed: R() * 40 }, true);
}

function buildBridge(m: Mesher) {
  const H = 14.5, half = 74;
  const shape = new THREE.Shape([[-half, -2], [half, -2], [half, H], [-half, H]].map(([x, y]) => new THREE.Vector2(x, y)));
  const arch = (cx: number, r: number, spring: number) => {
    const p = new THREE.Path();
    p.moveTo(cx - r, -1.9);
    p.lineTo(cx - r, spring);
    p.absarc(cx, spring, r, Math.PI, 0, true);
    p.lineTo(cx + r, -1.9);
    p.closePath();
    shape.holes.push(p);
  };
  arch(0, 8, 3.4);
  for (const s of [-1, 1]) [19.5, 35.5, 51.5].forEach((x, i) => arch(s * x, 6.6 - i * 0.2, 3.2));
  const geo = new THREE.ExtrudeGeometry(shape, { depth: 9, bevelEnabled: false, curveSegments: 20 });
  m.geometry(geo, new THREE.Matrix4().makeTranslation(0, 0, -62.5), C('#e7a9c4'));
  for (const z of [-62.7, -53.3]) {
    m.box(0, H, z, half * 2, 0.5, 1.1, TRIM);
    for (let x = -half + 1; x < half; x += 2) m.box(x, H + 0.5, z, 0.4, 1.1, 0.4, TRIM);
    m.box(0, H + 1.6, z, half * 2, 0.3, 0.8, TRIM);
  }
  for (const s of [-1, 1]) for (const x of [11.2, 27.4, 43.4]) m.box(s * x, -2, -58, 2.2, H + 4.4, 11.4, STONE);
}

export function buildTower(m: Mesher, x: number, z: number) {
  const body = C('#f5a98c'), shade = C('#e88f9a'), gold = C('#ffc46e'), y = GROUND_Y;
  const win: Win2 = { cell: 2.2, floor: 4.2, type: 1, seed: 4 };
  m.lathe(x, z, [
    [17, y, body, 2], [16.4, y + 8, TRIM], [17.4, y + 8.4, TRIM], [17.4, y + 9.2, TRIM], [12.6, y + 9.2, body, 1],
    [11.6, y + 22, TRIM], [12.5, y + 22.6, TRIM], [12.5, y + 23.4, TRIM], [9.6, y + 23.4, shade, 1],
    [8, y + 48, TRIM], [9, y + 48.6, TRIM], [9, y + 49.4, TRIM], [7.6, y + 49.4, body, 1],
    [6.5, y + 76, TRIM], [7.5, y + 76.6, TRIM], [7.5, y + 77.4, TRIM], [6.1, y + 77.4, shade, 1],
    [5.3, y + 102, TRIM], [7.2, y + 104, TRIM], [7.2, y + 105.4, TRIM], [4.4, y + 105.4, body, 1], [4, y + 114, TRIM],
    [4.8, y + 114.6, gold], [4.5, y + 117, gold], [3, y + 120.5, gold], [1.1, y + 123.4, gold], [0.5, y + 126, gold],
    [0.3, y + 138, gold], [0.02, y + 149, gold],
  ], 40, win);
  const ring = new THREE.TorusGeometry(2.6, 0.34, 10, 48);
  m.geometry(ring, new THREE.Matrix4().makeTranslation(x, y + 134, z), gold);
}
type Win2 = { cell: number; floor: number; type: number; seed: number };

export function scatterTrees(R: () => number, spots: [number, number, number][], night = false) {
  const group = new THREE.Group();
  const tints = ['#f7a7bd', '#ffbf8f', '#c6a2ee', '#f38fa0', '#b7a98e'].map(C);
  const canopy = new Mesher();
  const ico = new THREE.IcosahedronGeometry(1, 2);
  const pos = ico.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const v = new THREE.Vector3().fromBufferAttribute(pos, i);
    const k = 1 + 0.11 * Math.sin(v.x * 5.1 + 1) * Math.sin(v.y * 4.3) + 0.07 * Math.sin(v.z * 7.7);
    pos.setXYZ(i, v.x * k, v.y * k, v.z * k);
  }
  ico.computeVertexNormals();
  const white = C('#ffffff'), bark = C('#7a4f92');
  const put = (x: number, y: number, z: number, s: number) =>
    canopy.geometry(ico, new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion(), new THREE.Vector3(s, s * 0.88, s)), white);
  put(0, 4.5, 0, 1.75); put(1.2, 3.9, 0.5, 1.2); put(-1.1, 4, -0.5, 1.3); put(0.2, 5.6, -0.4, 1.15);
  const trunk = new Mesher();
  trunk.lathe(0, 0, [[0.3, 0, bark], [0.18, 2.4, bark], [0.14, 4.2, bark]], 7);

  const material = world(new THREE.MeshLambertMaterial({ vertexColors: true }), {
    vertexPars: 'varying float vTop;', vertexMain: 'vTop=transformed.y;', fragmentPars: 'varying float vTop;',
    colour: 'diffuseColor.rgb*=mix(vec3(.6,.45,.85),vec3(1.12,1.04,.98),smoothstep(2.4,6.,vTop));',
  }, 'tree');
  const leaves = new THREE.InstancedMesh(canopy.build(), material, spots.length);
  const stems = new THREE.InstancedMesh(trunk.build(), world(new THREE.MeshLambertMaterial({ vertexColors: true })), spots.length);
  spots.forEach(([x, z, s], i) => {
    const mat = new THREE.Matrix4().compose(
      new THREE.Vector3(x, GROUND_Y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, R() * 6.28, 0)), new THREE.Vector3(s, s * (0.9 + R() * 0.25), s),
    );
    leaves.setMatrixAt(i, mat);
    stems.setMatrixAt(i, mat);
    const tint = tints[Math.floor(R() * tints.length)];
    leaves.setColorAt(i, night ? tint.clone().multiply(new THREE.Color(0.34, 0.24, 0.66)) : tint);
  });
  for (const mesh of [leaves, stems]) { mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false; group.add(mesh); }
  return group;
}

export function createCity(photo: THREE.Texture, portrait: boolean) {
  const group = new THREE.Group();
  const R = rng(19);
  const m = new Mesher();

  buildBridge(m);
  buildTower(m, TOWER.x, TOWER.z);

  // The boulevard, two rows deep.
  for (const side of [-1, 1]) {
    let z = -122;
    while (z > -240) {
      const w = 11 + R() * 6, d = 12 + R() * 4;
      building(m, R, side * (14.5 + d / 2), z - w / 2, d, w, 13 + R() * 12);
      z -= w + (R() < 0.25 ? 3.5 : 0.4);
    }
    for (let k = 0, zz = -124; zz > -240; k++) {
      const w = 13 + R() * 8;
      building(m, R, side * (40 + R() * 5), zz - w / 2, 15, w, 24 + R() * 18);
      if (k % 3 === 1) minaret(m, R, side * (31 + R()), zz, 34 + R() * 14, 2.4);
      zz -= w + 2;
    }
  }
  // Around the About plaza and the tower square.
  for (const side of [-1, 1]) {
    for (let z = -72; z > -116; z -= 15) building(m, R, side * (44 + R() * 4), z, 14, 13, 15 + R() * 10);
    minaret(m, R, side * 33, -113, 38, 2.6);
    for (let z = TOWER.z + 24; z > TOWER.z - 50; z -= 17) building(m, R, side * (66 + R() * 6), z, 15, 14, 18 + R() * 16);
  }
  // Lower houses line the long square between the street and the tower.
  const Q = rng(43);
  for (const side of [-1, 1]) for (let z = -254; z > TOWER.z + 34; z -= 16) building(m, Q, side * (52 + Q() * 8), z, 14, 13, 13 + Q() * 12);
  // Lagoon waterfront, then a hazy far skyline.
  for (const side of [-1, 1]) {
    for (let z = 34; z > -54; z -= 15 + R() * 3) building(m, R, side * (66 + (z + 50) * 0.16 + R() * 4), z, 14, 13.5, 12 + R() * 13);
    for (let z = 20; z > -60; z -= 24) building(m, R, side * (92 + R() * 8), z, 18, 17, 24 + R() * 20);
  }
  for (let i = 0; i < 70; i++) {
    const side = R() < 0.5 ? -1 : 1, x = side * (70 + R() * 190), z = -80 - R() * 300;
    building(m, R, x, z, 14 + R() * 12, 14 + R() * 12, 18 + R() * 46, R() * 0.5);
  }
  for (let i = 0; i < 16; i++) minaret(m, R, (i % 2 ? 1 : -1) * (58 + R() * 150), -90 - R() * 230, 44 + R() * 34, 2.6 + R() * 1.4);

  // Hero terrace: a low curved balustrade the camera looks over.
  for (let i = -13; i <= 13; i++) {
    const a = (i / 13) * 1.2, r = 19, x = Math.sin(a) * r, z = 67 - Math.cos(a) * r;
    m.box(x, 0, z, 0.2, 1.15, 0.2, STONE, -a);
  }
  const rail = new THREE.TorusGeometry(19, 0.16, 8, 60, 2.5).rotateX(Math.PI / 2).rotateY(Math.PI / 2 + 1.25);
  m.geometry(rail, new THREE.Matrix4().makeTranslation(0, 1.2, 67), TRIM);
  m.lathe(0, 67, [[20.5, -2, STONE], [20.5, 0.1, STONE], [0.01, 0.1, STONE]], 64);

  // Lamps on both sides of the route.
  const lamps: [number, number][] = [];
  for (let z = -76; z > TOWER.z + 38; z -= 17) for (const s of [-1, 1]) lamps.push([s * (z < -118 ? 12.4 : 15), z]);
  lamps.push([-11.4, 50.5], [11.4, 50.5]);
  const iron = C('#4a2a78');
  for (const [x, z] of lamps) {
    const y = z > 0 ? 0 : GROUND_Y;
    m.lathe(x, z, [[0.34, y, iron], [0.3, y + 0.6, iron], [0.11, y + 0.8, iron], [0.08, y + 5.2, iron], [0.3, y + 5.3, iron], [0.02, y + 5.45, iron]], 8);
  }
  // Gate beams that carry the street lettering.
  WORD_Z.forEach((z) => {
    for (const s of [-1, 1]) m.box(s * 11.4, GROUND_Y, z, 0.5, 9.2, 0.5, iron);
    m.box(0, GROUND_Y + 9, z, 23.4, 0.45, 0.6, iron);
  });

  const mesh = new THREE.Mesh(m.build(), facade());
  mesh.castShadow = mesh.receiveShadow = true;
  group.add(mesh);

  const globes = new THREE.InstancedMesh(new THREE.SphereGeometry(0.42, 12, 10), new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffd3ac').multiplyScalar(1.12) }), lamps.length);
  lamps.forEach(([x, z], i) => globes.setMatrixAt(i, new THREE.Matrix4().makeTranslation(x, (z > 0 ? 0 : GROUND_Y) + 5.7, z)));
  globes.frustumCulled = false;
  group.add(globes);

  // Ground: rose paving with a lighter avenue down the middle.
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(700, 420).rotateX(-Math.PI / 2).translate(0, GROUND_Y, -272),
    world(new THREE.MeshLambertMaterial({ color: '#eeb0b4' }), {
      colour: /* glsl */ `
        vec2 g=vWPos.xz; float fw=fwidth(g.x)+fwidth(g.y); float fade=smoothstep(.9,.1,fw);
        float road=smoothstep(8.2,8.,abs(g.x))*step(g.y,-112.);
        vec2 t=mix(g/2.2,vec2(g.x/1.6,g.y/5.2),road); t.x+=.5*mod(floor(t.y),2.);
        vec2 e=abs(fract(t)-.5); float line=smoothstep(.5-.02-fw*.4,.5,max(e.x,e.y));
        vec3 base=mix(diffuseColor.rgb,vec3(.80,.50,.72),road*.55);
        base*=.93+.14*hash12(floor(t));
        float kerb=smoothstep(.35,.2,abs(abs(g.x)-8.6))*step(g.y,-112.);
        base=mix(base,vec3(1.,.82,.72),kerb);
        float r=length(g-vec2(0.,-92.)); float rings=smoothstep(.3,.1,abs(mod(r,6.)-3.))*step(r,24.);
        base=mix(base,vec3(1.,.78,.66),rings*.55);
        diffuseColor.rgb=mix(base,base*.72,line*fade);`,
    }, 'ground'),
  );
  ground.receiveShadow = true;
  group.add(ground);

  const spots: [number, number, number][] = [];
  for (let z = -124; z > TOWER.z + 40; z -= 12.5) for (const s of [-1, 1]) spots.push([s * (11 + R() * 0.8), z - R() * 3, 0.82 + R() * 0.35]);
  for (let i = 0; i < 22; i++) { const s = i % 2 ? 1 : -1; spots.push([s * (19 + R() * 16), -70 - R() * 42, 1 + R() * 0.7]); }
  for (let i = 0; i < 26; i++) { const a = R() * 6.28, r = 26 + R() * 14; spots.push([Math.cos(a) * r, TOWER.z + Math.sin(a) * r, 1 + R() * 0.7]); }
  for (const s of [-1, 1]) for (let z = 26; z > -50; z -= 9) spots.push([s * (54 + (z + 50) * 0.16), z, 0.9 + R() * 0.5]);
  group.add(scatterTrees(R, spots));

  // Waterfront quays for the two shores.
  const quay = new Mesher();
  for (const s of [-1, 1]) quay.box(s * 151, -3, -10, 200, GROUND_Y + 3, 190, C('#eeb0b4'), s * -0.16);
  const quayMesh = new THREE.Mesh(quay.build(), facade());
  quayMesh.receiveShadow = true;
  group.add(quayMesh);

  // NAVNISHA, standing in the lagoon.
  const cream = world(new THREE.MeshLambertMaterial({ color: PALETTE.cream }), {
    colour: 'diffuseColor.rgb*=mix(vec3(.9,.7,.95),vec3(1.),smoothstep(0.,9.,vWPos.y)); extraGlow+=diffuseColor.rgb*vec3(.28,.34,.42);',
  }, 'letters');
  const name = new THREE.Group();
  type NameLetter = { mesh: THREE.Mesh; home: THREE.Vector3; side: number; order: number };
  const nameLetters: NameLetter[] = [];
  const rows = portrait ? [{ text: 'NAV', y: 14, h: 12.6 }, { text: 'NISHA', y: 0, h: 12.6 }] : [{ text: 'NAVNISHA', y: 0, h: 21 }];
  for (const row of rows) {
    const word = buildWord(row.text, row.h, portrait ? 3 : 4, 0.06);
    word.letters.forEach((letter: Letter, i) => {
      const mesh3 = new THREE.Mesh(letter.geometry, cream);
      mesh3.castShadow = mesh3.receiveShadow = true;
      const home = new THREE.Vector3(letter.x, row.y - 0.2, 0);
      mesh3.position.copy(home);
      name.add(mesh3);
      nameLetters.push({ mesh: mesh3, home, side: letter.x < -0.01 ? -1 : 1, order: i });
    });
  }
  name.position.set(0, 0, portrait ? -4 : -18);
  group.add(name);

  // What I do, spelled out over the street.
  const words = WORDS.map((text, i) => {
    const size = 4.1, built = buildWord(text, size, 0.9, 0.07), g = new THREE.Group();
    const fit = Math.min(1.25, 21 / built.width);
    for (const letter of built.letters) {
      const lm = new THREE.Mesh(letter.geometry, cream);
      lm.position.x = letter.x;
      g.add(lm);
    }
    g.scale.setScalar(fit);
    g.position.set(0, GROUND_Y + 9.45, WORD_Z[i]);
    group.add(g);
    return g;
  });

  // About: an arched frame in the plaza.
  const W = 7, H = 9.1, archShape = (w: number, h: number) => {
    const s = new THREE.Shape(), r = w / 2;
    s.moveTo(-r, 0); s.lineTo(-r, h - r); s.absarc(0, h - r, r, Math.PI, 0, true); s.lineTo(r, 0); s.closePath();
    return s;
  };
  const frame = new THREE.Group();
  const slab = new THREE.Mesh(new THREE.ExtrudeGeometry(archShape(W + 1.3, H + 0.65), { depth: 1.5, bevelEnabled: true, bevelSize: 0.12, bevelThickness: 0.12, bevelSegments: 2, curveSegments: 40 }).translate(0, 0, -1.62), cream);
  slab.castShadow = true;
  const pic = new THREE.ShapeGeometry(archShape(W, H), 40);
  const uv = pic.attributes.uv, pp = pic.attributes.position;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, pp.getX(i) / W + 0.5, pp.getY(i) / H);
  const picture = new THREE.Mesh(pic, new THREE.MeshBasicMaterial({ map: photo }));
  picture.position.z = 0.06;
  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(6.4, 6.8, 0.7, 48).translate(0, -0.35, -0.6), cream);
  plinth.receiveShadow = plinth.castShadow = true;
  frame.add(slab, picture, plinth);
  frame.position.set(0, GROUND_Y + 0.7, -97);
  group.add(frame);

  return { group, name, nameLetters, words, frame };
}
