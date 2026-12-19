import * as THREE from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { building, buildTower, facade, GROUND_Y } from '../world/city';
import { Mesher } from '../world/mesher';
import { rng, world } from '../world/shared';

const C = (hex: string) => new THREE.Color(hex);
const WALLS = ['#ff8472', '#ffa270', '#f2719a', '#ffbd8c', '#b983de', '#ff8f8f'].map(C);
const TRIM = C('#ffe6d2'), STEP = C('#c9809f');
const ROOF = ['#6a3bb0', '#8a48b4', '#c04a7e', '#5836a4'].map(C);
/** The size of one window bay, shared with the shader so arches stay round. */
const BAY = 3.4, FLOOR = 4.4;

/** Plaster, with arched windows drawn in the shader: reveals, glazing bars, sills, and a lamp on behind some. */
const houses = () => world(new THREE.MeshLambertMaterial({ vertexColors: true }), {
  // The seed must be flat, or every pixel of a window would decide for itself whether the light is on.
  vertexPars: 'attribute vec4 aWin; varying vec4 vWin; varying vec3 vFace; flat varying float vSeed;',
  vertexMain: 'vWin=aWin; vSeed=aWin.w; vFace=mat3(modelMatrix)*objectNormal;',
  fragmentPars: /* glsl */ `varying vec4 vWin; varying vec3 vFace; flat varying float vSeed;
    float arch(vec2 p,float a,float top,float bot){ return p.y>top? length(p-vec2(0.,top))-a : max(abs(p.x)-a,bot-p.y); }`,
  colour: /* glsl */ `
    diffuseColor.rgb*=mix(vec3(.7,.5,.86),vec3(1.),smoothstep(-1.,12.,vWPos.y));
    // The sun stands at the end of the street: walls turned to it glow, walls turned to you cool to violet.
    float facing=dot(normalize(vFace),normalize(vec3(0.,.15,-1.)));
    diffuseColor.rgb*=mix(vec3(.66,.5,1.02),vec3(1.34,1.18,.98),smoothstep(-.95,.75,facing));
    // Evening gathers close by and the far houses keep the light, which sets the posters off.
    diffuseColor.rgb*=mix(vec3(.74,.5,.8),vec3(1.06,.96,.94),smoothstep(6.,50.,length(vWPos-cameraPosition)));
    // Shade tucked under the ledge over the shops, and where the walls meet the pavement.
    diffuseColor.rgb*=1.-.38*smoothstep(4.1,4.95,vWPos.y)*step(vWPos.y,5.)-.3*smoothstep(1.6,.4,vWPos.y);
    vec2 wall=vec2(vWPos.x+vWPos.z,vWPos.y);
    diffuseColor.rgb*=.965+.07*fbmSoft(wall*1.3);
    if(vWin.z>.5){
      vec2 cell=floor(vWin.xy), p=(fract(vWin.xy)-.5)*vec2(${BAY.toFixed(1)},${FLOOR.toFixed(1)}); float h=hash12(cell+vSeed*17.31);
      vec2 wide=fwidth(vWin.xy)*vec2(${BAY.toFixed(1)},${FLOOR.toFixed(1)}); bool door=vWin.z>1.5;
      float a=door?.95:.72, top=door?.35:.55, bot=door?-2.4:-1.15;
      float aa=max(wide.x,wide.y)*.8, seen=smoothstep(1.1,.3,aa);
      float d=arch(p,a,top,bot), glass=smoothstep(aa,-aa,d);
      float trim=smoothstep(aa,-aa,d-.2)*(1.-glass);
      float ledge=door?0.:smoothstep(aa,-aa,max(abs(p.x)-1.06,abs(p.y+1.42)-.11));
      float under=door?0.:smoothstep(aa,-aa,max(abs(p.x)-1.,abs(p.y+1.6)-.09));
      vec3 c=diffuseColor.rgb;
      c*=1.-.25*under*seen;
      c=mix(c,min(c*1.2+vec3(.13,.09,.1),vec3(1.)),max(trim,ledge)*seen);
      // A fine dark line where the trim meets the wall.
      c*=1.-.28*smoothstep(aa*1.5,0.,abs(d-.21))*(1.-glass)*seen;
      // The wall is thick, so the glass sits back and its upper left is in shade.
      float back=smoothstep(aa,-aa,arch(p+vec2(-.1,.12),a-.02,top,bot));
      float bars=max(smoothstep(.045+aa,.045-aa,abs(p.x)),smoothstep(.04+aa,.04-aa,abs(p.y-(door?.1:.0))));
      bars=max(bars,door?0.:smoothstep(.04+aa,.04-aa,abs(p.y+.62)));
      float on=step(.64,h);
      vec3 pane=mix(vec3(.035,.012,.12),vec3(.12,.045,.27),smoothstep(-1.3,1.3,p.y)*.8+.2*h);
      pane=mix(c*.3,pane,back);
      pane=mix(pane,on>.5?vec3(.5,.14,.05):vec3(.52,.2,.42),bars*.8*seen);
      diffuseColor.rgb=mix(c,pane*mix(1.,.5,on),glass);
      extraGlow+=glass*back*on*(1.-bars*.75*seen)*mix(vec3(.95,.36,.035),vec3(1.,.6,.12),smoothstep(1.1,-1.1,p.y));
    }`,
}, 'street-house');

function roundHouse(m: Mesher, R: () => number, x: number, z: number, r: number, floors: number) {
  const col = WALLS[Math.floor(R() * WALLS.length)], roof = ROOF[Math.floor(R() * ROOF.length)];
  const base = 5, top = base + 0.5 + floors * FLOOR, win = { cell: BAY, floor: FLOOR, type: 1, seed: R() * 90 };
  m.lathe(x, z, [[r + 0.25, 0, STEP], [r + 0.25, 0.5, STEP], [r, 0.5, STEP]], 48);
  m.lathe(x, z, [[r, 0.5, col, 2], [r, base, TRIM]], 48, { ...win, type: 2 });
  m.lathe(x, z, [[r, base, TRIM], [r + 0.35, base + 0.12, TRIM], [r + 0.35, base + 0.42, TRIM], [r, base + 0.5, TRIM]], 48);
  m.lathe(x, z, [[r, base + 0.5, col, 1], [r, top, TRIM]], 48, win);
  m.lathe(x, z, [[r, top, TRIM], [r + 0.55, top + 0.25, TRIM], [r + 0.55, top + 0.75, TRIM], [r + 0.3, top + 0.75, roof]], 48);
  if (R() < 0.5) m.lathe(x, z, [[r + 0.3, top + 0.75, roof], [r * 0.5, top + r * 0.75, roof], [0.02, top + r * 1.7, roof]], 48);
  else {
    const pts: [number, number, THREE.Color][] = [];
    for (let i = 0; i <= 8; i++) { const a = (i / 8) * Math.PI / 2; pts.push([Math.max(0.02, (r + 0.2) * Math.cos(a)), top + 0.75 + r * 0.8 * Math.sin(a), roof]); }
    m.lathe(x, z, pts, 48);
    m.lathe(x, z, [[0.3, top + r * 0.8 + 0.5, TRIM], [0.02, top + r * 0.8 + 2.4, TRIM]], 10);
  }
}

function flatHouse(m: Mesher, R: () => number, x: number, z: number, deep: number, wide: number, floors: number) {
  const col = WALLS[Math.floor(R() * WALLS.length)], roof = ROOF[Math.floor(R() * ROOF.length)], seed = R() * 90, base = 5, h = floors * FLOOR;
  m.box(x, 0, z, deep + 0.4, 0.5, wide + 0.4, STEP);
  m.box(x, 0.5, z, deep, base - 0.5, wide, col, 0, { cell: BAY, floor: FLOOR, type: 2, seed });
  m.box(x, base, z, deep + 0.6, 0.4, wide + 0.3, TRIM);
  m.box(x, base + 0.4, z, deep, h, wide, col, 0, { cell: BAY, floor: FLOOR, type: 1, seed });
  m.box(x, base + 0.4 + h, z, deep + 1, 0.6, wide + 0.5, TRIM, 0, undefined, roof);
  const cone = new THREE.ConeGeometry(1, 1, 4, 1).rotateY(Math.PI / 4).toNonIndexed();
  cone.computeVertexNormals();
  m.geometry(cone, new THREE.Matrix4().compose(new THREE.Vector3(x, base + 1 + h + wide * 0.14, z), new THREE.Quaternion(), new THREE.Vector3(deep * 0.72, wide * 0.28, wide * 0.72)), roof);
}

/** A striped shop blind with a scalloped edge, leaning out from the wall at x toward the middle of the street. */
function awning(positions: number[], colours: number[], x: number, z: number, wide: number, side: number) {
  const N = 10, out = -side * 2.1, top = 5.1, low = 3.9, cream = C('#fff6ea'), coral = C('#f0506c');
  const tri = (a: number[], b: number[], c: number[], col: THREE.Color) => { positions.push(...a, ...b, ...c); for (let k = 0; k < 3; k++) colours.push(col.r, col.g, col.b); };
  for (let i = 0; i < N; i++) {
    const z0 = z - wide / 2 + (i / N) * wide, z1 = z0 + wide / N, col = i % 2 ? coral : cream, deep = col.clone().multiplyScalar(0.86), rows = 5;
    const at = (k: number): [number, number] => { const a = (k / rows) * Math.PI / 2; return [x + out * Math.sin(a), low + (top - low) * Math.cos(a)]; };
    for (let k = 0; k < rows; k++) {
      const [x0, y0] = at(k), [x1, y1] = at(k + 1);
      tri([x0, y0, z0], [x1, y1, z0], [x1, y1, z1], col); tri([x0, y0, z0], [x1, y1, z1], [x0, y0, z1], col);
    }
    const ex = x + out, mid = (z0 + z1) / 2, r = wide / N / 2;
    for (let k = 0; k < 8; k++) {
      const a0 = (k / 8) * Math.PI, a1 = ((k + 1) / 8) * Math.PI, p = (a: number) => [ex, low - 0.22 - Math.sin(a) * r * 0.75, mid - Math.cos(a) * r];
      const q = (a: number) => [ex, low, mid - Math.cos(a) * r];
      tri(q(a0), p(a0), p(a1), deep); tri(q(a0), p(a1), q(a1), deep);
    }
  }
}

/** Welded, so the light runs round it instead of catching on every triangle. */
function smoothBall() {
  const ico = new THREE.IcosahedronGeometry(1, 20);
  ico.deleteAttribute('normal');
  ico.deleteAttribute('uv');
  return mergeVertices(ico);
}

function topiary(R: () => number, spots: [number, number, number][]) {
  const group = new THREE.Group(), ball = smoothBall(), pos = ball.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const bump = Math.sin(v.x * 21 + v.y * 7) * Math.sin(v.y * 23 + v.z * 6) * Math.sin(v.z * 22 + v.x * 8);
    v.multiplyScalar(1 + bump * 0.07);
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  ball.computeVertexNormals();
  const leaves = new THREE.InstancedMesh(ball, world(new THREE.MeshLambertMaterial({ color: '#ffffff' }), {
    vertexPars: 'varying vec3 vBall;', vertexMain: 'vBall=transformed;', fragmentPars: 'varying vec3 vBall;',
    colour: /* glsl */ `
      vec3 b=normalize(vBall); vec2 q=vec2(atan(b.z,b.x)*4.5,b.y*9.); float leaf=vnoise(q*2.3)*.6+vnoise(q*5.)*.4;
      diffuseColor.rgb*=mix(vec3(.5,.34,.72),vec3(1.14,1.06,1.02),smoothstep(-1.,.8,vBall.y))*(.6+.66*leaf);`,
  }, 'street-leaf'), spots.length);
  const m = new Mesher(), clay = C('#e8705e'), rim = C('#ffa07e'), bark = C('#7a4668'), soil = C('#5b2f63');
  m.lathe(0, 0, [[0.62, 0, clay], [0.82, 1, clay], [0.94, 1, rim], [0.94, 1.28, rim], [0.78, 1.28, rim], [0.78, 1.18, soil], [0.02, 1.2, soil]], 28);
  m.lathe(0, 0, [[0.14, 1.15, bark], [0.11, 2.4, bark]], 10);
  const pots = new THREE.InstancedMesh(m.build(), world(new THREE.MeshLambertMaterial({ vertexColors: true }), { colour: 'diffuseColor.rgb*=mix(vec3(.72,.55,.9),vec3(1.),smoothstep(0.,1.4,vWPos.y));' }, 'street-pot'), spots.length);
  const tints = ['#ff7ba6', '#f8659a', '#ff8fa0', '#b5b03c', '#ff86b8', '#f06ab0'].map(C);
  spots.forEach(([x, z, s], i) => {
    const spin = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), R() * 6.28), r = s * (1.18 + R() * 0.2);
    leaves.setMatrixAt(i, new THREE.Matrix4().compose(new THREE.Vector3(x, s * 3.2, z), spin, new THREE.Vector3(r, r * 0.96, r)));
    leaves.setColorAt(i, tints[Math.floor(R() * tints.length)]);
    pots.setMatrixAt(i, new THREE.Matrix4().compose(new THREE.Vector3(x, 0, z), spin, new THREE.Vector3(s, s, s)));
  });
  for (const mesh of [leaves, pots]) { mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false; group.add(mesh); }
  return group;
}

/** The street: half is the distance from its middle to the walls, stops are how far down it each line hangs. */
export function createStreet(half: number, spacing: number, lines: number) {
  const group = new THREE.Group(), R = rng(27), m = new Mesher(), end = -(lines - 0.35) * spacing;
  const blindsAt: number[] = [], blindColours: number[] = [], trees: [number, number, number][] = [], lamps: [number, number][] = [];
  const narrow = half < 8;
  for (const side of [-1, 1]) {
    for (let i = -2; i < lines; i++) {
      // A house stands at each end of every line, so the ropes always have a wall to hang from.
      const z = -i * spacing, round = (i + (side > 0 ? 1 : 0)) % 3 !== 2, floors = 3 + Math.floor(R() * 3);
      const r = spacing * (0.35 + R() * 0.04);
      if (round) roundHouse(m, R, side * (half + r), z, r, floors);
      else flatHouse(m, R, side * (half + 5), z, 10, r * 2, floors);
      // Between them, a shop set back from the street.
      const gap = z - spacing / 2, wide = spacing * 0.5, set = half + 1.7;
      flatHouse(m, R, side * (set + 4.5), gap, 9, wide, 2 + Math.floor(R() * 3));
      if (gap < end) continue;
      if (R() < 0.72) awning(blindsAt, blindColours, side * set, gap, wide * 0.72, side);
      trees.push([side * (half - (narrow ? 0.5 : 0.9)), gap + wide * (R() < 0.5 ? 0.42 : -0.42), narrow ? 0.72 : 1 + R() * 0.25]);
      if ((i + side) % 2) lamps.push([side * (half - (narrow ? 0.8 : 1.5)), gap - wide * 0.1]);
    }
  }
  const iron = C('#57327f');
  for (const [x, z] of lamps) m.lathe(x, z, [[0.3, 0, iron], [0.26, 0.5, iron], [0.09, 0.7, iron], [0.07, 4.6, iron], [0.26, 4.7, iron], [0.02, 4.85, iron]], 12);
  const walls = new THREE.Mesh(m.build(), houses());

  const blindGeometry = new THREE.BufferGeometry();
  blindGeometry.setAttribute('position', new THREE.Float32BufferAttribute(blindsAt, 3));
  blindGeometry.setAttribute('color', new THREE.Float32BufferAttribute(blindColours, 3));
  blindGeometry.computeVertexNormals();
  const blinds = new THREE.Mesh(blindGeometry, world(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), { colour: 'extraGlow+=diffuseColor.rgb*.14;' }, 'street-blind'));

  // Where the street ends: the tower from the home page, with the rest of the city low around it.
  const far = new Mesher();
  buildTower(far, 0, 0);
  const tower = new THREE.Mesh(far.build(), facade());
  tower.scale.setScalar(0.34);
  tower.position.set(-11, -GROUND_Y * 0.34, end - 112);
  const town = new Mesher();
  for (let i = 0; i < 46; i++) {
    const side = i % 2 ? 1 : -1, z = -30 - R() * 190;
    building(town, R, side * (20 + R() * 90 + (z > -60 ? 10 : 0)), z, 9 + R() * 7, 9 + R() * 7, 8 + R() * 15, R() * 0.5);
  }
  const skyline = new THREE.Mesh(town.build(), tower.material);
  skyline.position.set(0, -GROUND_Y, end - 14);

  for (const mesh of [walls, blinds]) mesh.castShadow = mesh.receiveShadow = true;
  group.add(walls, blinds, tower, skyline, topiary(R, trees));

  const globes = new THREE.InstancedMesh(new THREE.SphereGeometry(0.34, 16, 12), new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffdca8').multiplyScalar(1.15) }), Math.max(1, lamps.length));
  lamps.forEach(([x, z], i) => globes.setMatrixAt(i, new THREE.Matrix4().makeTranslation(x, 5.05, z)));
  globes.frustumCulled = false;
  group.add(globes);

  // Cobbles down the middle, kerbs, and flagstones along the houses.
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(500, 900).rotateX(-Math.PI / 2).translate(0, 0, -300), world(new THREE.MeshLambertMaterial({ color: '#ffffff' }), {
    uniforms: { uHalf: { value: half }, uEnd: { value: end } },
    fragmentPars: 'uniform float uHalf,uEnd;',
    colour: /* glsl */ `
      vec2 g=vWPos.xz; float edge=uHalf-(uHalf<8.?1.4:2.6), open=smoothstep(uEnd,uEnd-6.,g.y);
      float road=smoothstep(edge+.02,edge-.02,abs(g.x))*(1.-open), away=length(vWPos-cameraPosition);
      vec2 size=mix(vec2(1.5,1.5),vec2(.6,.4),road), t=g/size; float course=floor(t.y);
      t.x+=.5*mod(course,2.)+.3*hash12(vec2(course,3.));
      vec2 id=floor(t), f=abs(fract(t)-.5); float px=max(fwidth(g.x),fwidth(g.y)), fade=smoothstep(.2,.04,px), h=hash12(id);
      // Worn setts: rounded corners, narrow joints.
      vec2 e=max(f*size-(size*.5-.11),0.); float rim=length(e), joint=smoothstep(.072,.11,rim), dome=smoothstep(.0,.12,rim);
      // Deep violet at your feet, rose where the sun reaches.
      float near=smoothstep(46.,9.,away);
      vec3 stone=mix(vec3(.56,.17,.32),vec3(.31,.075,.33),road);
      stone=mix(stone,mix(vec3(.17,.05,.34),vec3(.085,.026,.25),road),near);
      stone*=1.+(.42*(h-.5)+.22*(vnoise(g*7.)-.5))*fade;
      stone*=1.+dome*(1.-joint)*fade*(fract(t.y)<.5?.5:-.28);
      stone*=1.-.5*joint*fade;
      float kerb=smoothstep(.24,.2,abs(abs(g.x)-edge))*(1.-open); stone=mix(stone,mix(vec3(.86,.36,.46),vec3(.3,.11,.44),near),kerb);
      stone*=1.-.4*smoothstep(.55,.2,abs(abs(g.x)-edge+.34))*road;
      stone*=mix(vec3(1.),vec3(.42,.36,.62),open*smoothstep(70.,8.,away));
      // Sunlight falling between the houses, in long slanting bars.
      float slant=g.y*.2+g.x*.085, bar=smoothstep(.5,.72,vnoise(vec2(slant*1.9,3.))*.8+.2*vnoise(vec2(slant*7.,g.x*.35)));
      bar*=smoothstep(.02,.3,vnoise(g*vec2(.22,.5)+40.))*smoothstep(8.,17.,away)*smoothstep(110.,45.,away)*(1.-open);
      stone=mix(stone,stone*vec3(2.1,1.9,1.2)+vec3(.27,.075,.05),bar*.9*(1.-joint*fade*.6));
      diffuseColor.rgb=stone;
      // Low sun skating over polished stone, broken up from sett to sett.
      vec3 look=normalize(vWPos-cameraPosition), tilt=normalize(vec3((h-.5)*.2*fade,1.,(hash12(id+9.)-.5)*.2*fade));
      float shine=pow(max(dot(reflect(look,tilt),uSunDir),0.),22.);
      extraGlow+=vec3(1.,.36,.2)*shine*(.35+.65*road)*(1.-joint*fade)*.62*smoothstep(8.,40.,away);`,
  }, 'street-ground'));
  ground.receiveShadow = true;
  group.add(ground);
  return { group, end };
}
