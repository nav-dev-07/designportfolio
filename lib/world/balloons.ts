import * as THREE from 'three';
import { skills } from '../content';
import { SKILLS_STAGE } from './director';
import { HAZE_APPLY, PALETTE, SKY_GLSL, U, clamp, rng, smooth, world } from './shared';

/**
 * Everything about a balloon is measured in pixels of a 1672 x 941 drawing, with the middle of its
 * banner's top edge at the origin. layout() turns those into world units for the screen at hand.
 */
const DRAWING = { w: 1672, h: 941 };
/** Centre x, top of banner, banner width and envelope colours, in the order of `skills`. */
const SPOTS: [x: number, y: number, w: number, stripes: string[]][] = [
  [274, 258, 226, ['#ff9a4d', '#ffe0c2', '#f2604f']],
  [617, 280, 156, ['#7d45cf', '#f6bfd0']],
  [1002, 243, 250, ['#f2604f', '#ffb27a', '#ffe0c2']],
  [1402, 260, 240, ['#6a38c2', '#f9cdbf', '#9a6be0']],
  [467, 518, 214, ['#d93a86', '#f58fb2']],
  [808, 528, 190, ['#ff9a4d', '#ffdcb8']],
  [1196, 530, 200, ['#a57be6', '#f9cdd6']],
  [662, 757, 286, ['#6a38c2', '#c8aff7', '#f6bfd0']],
  [1014, 765, 176, ['#ef5f73', '#ffc9ae']],
];
/** Every laptop shows all nine at once. Only below this scale, on phones and small tablets, do they drift past in columns. Matches globals.css. */
const SMALLEST = 0.52;
const FAR = 50, GORES = 12, INK = PALETTE.indigo;

const familyOf = (name: string) => getComputedStyle(document.documentElement).getPropertyValue(name).trim() || 'sans-serif';

function paintBanner(title: string, items: readonly string[], width: number) {
  const canvas = document.createElement('canvas'), c = canvas.getContext('2d')!, S = 3;
  const display = `400 50px ${familyOf('--font-bostone')}`, body = `700 21px ${familyOf('--font-manrope')}`;
  c.font = body;
  const lines: string[] = [];
  items.forEach((item, i) => {
    const word = item + (i < items.length - 1 ? ',' : ''), joined = lines.length ? `${lines[lines.length - 1]} ${word}` : word;
    if (lines.length && c.measureText(joined).width <= width - 26) lines[lines.length - 1] = joined;
    else lines.push(word);
  });
  c.font = display;
  const cap = c.measureText('H').actualBoundingBoxAscent, top = 19, height = top + cap + 13 + lines.length * 26 + 19;
  canvas.width = Math.round(width * S);
  canvas.height = Math.round(height * S);
  c.scale(S, S);
  c.fillStyle = '#fff1de';
  c.fillRect(0, 0, width, height);
  // A stitched hem.
  c.strokeStyle = 'rgb(142 106 196 / 0.55)';
  c.lineWidth = 1.2;
  c.setLineDash([5, 4]);
  c.strokeRect(6, 6, width - 12, height - 12);
  c.fillStyle = INK;
  c.textAlign = 'center';
  c.font = display;
  c.fillText(title.toUpperCase(), width / 2, top + cap);
  c.font = body;
  lines.forEach((line, i) => c.fillText(line, width / 2, top + cap + 13 + 19 + i * 26));
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return { texture, height };
}

/** Cloth that ripples from its two tied corners. Lit by its own slope, so folds read without extra geometry. */
const cloth = (map: THREE.Texture, phase: number) =>
  new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: { ...U, map: { value: map }, uPhase: { value: phase } },
    vertexShader: /* glsl */ `uniform float uTime,uPhase; varying vec2 vUv; varying vec3 vWPos; varying float vFold;
      void main(){
        vUv=uv; vec3 p=position; float down=1.-uv.y, across=uv.x*2.-1.;
        p.x*=1.+.07*down*down;
        // The top edge sags between its ropes and the hem bows with it.
        p.y-=(1.-across*across)*(3.+4.*down);
        float a=uv.x*7.5-uTime*1.5+uPhase, b=uv.x*3.2+uv.y*3.-uTime*.9+uPhase*2.;
        float loose=down*(.35+.65*down);
        p.z+=(sin(a)*2.6+sin(b)*4.4)*loose;
        vFold=(cos(a)*1.25+cos(b)*.62)*loose;
        vWPos=(modelMatrix*vec4(p,1.)).xyz; gl_Position=projectionMatrix*viewMatrix*vec4(vWPos,1.);
      }`,
    fragmentShader: /* glsl */ `uniform sampler2D map; uniform float uHaze,uHazeFloor; varying vec2 vUv; varying vec3 vWPos; varying float vFold; ${SKY_GLSL}
      void main(){
        vec3 c=texture2D(map,vUv,-.7).rgb;
        c*=mix(vec3(.86,.74,.93),vec3(1.02,1.,.97),clamp(.78-vFold*.2,0.,1.));
        // The basket and balloon shade the top of the cloth.
        c*=mix(vec3(.84,.74,.9),vec3(1.),smoothstep(1.02,.86,vUv.y));
        gl_FragColor=vec4(c,1.); ${HAZE_APPLY}
        // Only a breath of haze on the cloth: these words have to be read.
        gl_FragColor.rgb=mix(c,gl_FragColor.rgb,.25);
        #include <colorspace_fragment>
      }`,
  });

type Tri = [THREE.Vector3, THREE.Vector3, THREE.Vector3];

function geometryFrom(tris: Tri[], colours: THREE.Color[]) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(tris.flat().flatMap((v) => [v.x, v.y, v.z]), 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(colours.flatMap((c) => [c.r, c.g, c.b, c.r, c.g, c.b, c.r, c.g, c.b]), 3));
  g.computeVertexNormals();
  return g;
}

/** Radius and height of the envelope, from its mouth to its crown, for a balloon of radius one. */
const PROFILE: [number, number][] = [[0.17, 0], [0.5, 0.3], [0.83, 0.66], [0.99, 1.0], [0.96, 1.27], [0.79, 1.52], [0.47, 1.7], [0.001, 1.77]];

function envelope(radius: number, stripes: string[], R: () => number) {
  const tints = stripes.map((s) => new THREE.Color(s)), tris: Tri[] = [], colours: THREE.Color[] = [];
  const at = (k: number, j: number) => {
    const a = (j / GORES) * Math.PI * 2;
    return new THREE.Vector3(Math.sin(a) * PROFILE[k][0] * radius, PROFILE[k][1] * radius * 0.87, Math.cos(a) * PROFILE[k][0] * radius);
  };
  for (let j = 0; j < GORES; j++) for (let k = 0; k < PROFILE.length - 1; k++) {
    // Every panel catches the light a little differently, like folded paper.
    const tint = tints[j % tints.length].clone().offsetHSL(0, 0, (R() - 0.5) * 0.045);
    tris.push([at(k, j), at(k, j + 1), at(k + 1, j + 1)], [at(k, j), at(k + 1, j + 1), at(k + 1, j)]);
    colours.push(tint, tint);
  }
  return geometryFrom(tris, colours);
}

/** Basket, its lines, and the two ropes that hold the banner. */
function rigging(width: number, radius: number, lift: number) {
  const tris: Tri[] = [], colours: THREE.Color[] = [];
  const add = (source: THREE.BufferGeometry, colour: string, matrix = new THREE.Matrix4()) => {
    const g = (source.index ? source.toNonIndexed() : source).applyMatrix4(matrix), p = g.attributes.position, c = new THREE.Color(colour);
    for (let i = 0; i < p.count; i += 3) {
      tris.push([0, 1, 2].map((n) => new THREE.Vector3().fromBufferAttribute(p, i + n)) as Tri);
      colours.push(c);
    }
  };
  const rope = (from: THREE.Vector3, to: THREE.Vector3, r: number, colour: string) => {
    const along = to.clone().sub(from);
    add(new THREE.CylinderGeometry(r, r, along.length(), 5), colour, new THREE.Matrix4().compose(
      from.clone().add(to).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), along.normalize()), new THREE.Vector3(1, 1, 1),
    ));
  };
  const b = radius * 0.2, back = -b - 5;
  add(new THREE.CylinderGeometry(b, b * 0.84, 24, 6).translate(0, 0, back), '#c96a3c');
  add(new THREE.CylinderGeometry(b * 1.14, b * 1.14, 5, 6).translate(0, 13, back), '#ffb777');
  for (const x of [-1, 1]) {
    for (const z of [-1, 1]) rope(new THREE.Vector3(x * b * 0.75, 14, back + z * b * 0.6), new THREE.Vector3(x * radius * 0.13, lift + 2, back + z * radius * 0.1), 1.1, '#8d4a5c');
    const corner = new THREE.Vector3(x * (width / 2 - 5), -5, 2);
    rope(new THREE.Vector3(x * radius * 0.4, lift + radius * 0.2, back + radius * 0.2), corner, 1.5, '#ffd9b0');
    add(new THREE.IcosahedronGeometry(4.6, 1), '#ffb777', new THREE.Matrix4().makeTranslation(corner.x, corner.y, corner.z));
  }
  return geometryFrom(tris, colours);
}

type Balloon = { group: THREE.Group; envelope: THREE.Mesh; banner: THREE.Mesh; home: THREE.Vector3; drop: number; pan: number; /** Drawing pixels above and below the top of the banner. */ above: number; below: number };

/** The skills, flown over the rooftops on nine balloons. */
export class Balloons {
  readonly group = new THREE.Group();
  private readonly balloons: Balloon[] = [];
  private half = new THREE.Vector2(1, 1);

  constructor() {
    const R = rng(77);
    const silk = world(new THREE.MeshLambertMaterial({ vertexColors: true }), {
      vertexPars: 'varying float vUp;', vertexMain: 'vUp=transformed.y;', fragmentPars: 'varying float vUp; uniform float uTime;',
      // Sky light from above, and the burner warming the silk from inside.
      colour: `diffuseColor.rgb*=mix(vec3(.8,.66,.94),vec3(1.06,1.02,1.),smoothstep(0.,110.,vUp));
        extraGlow+=diffuseColor.rgb*(.12+vec3(.62,.3,.1)*smoothstep(78.,0.,vUp)*(.86+.14*sin(uTime*5.3+vWPos.x)*sin(uTime*3.1)));`,
    }, 'silk');
    const wicker = world(new THREE.MeshLambertMaterial({ vertexColors: true }), { colour: 'extraGlow+=diffuseColor.rgb*.16;' }, 'wicker');
    skills.forEach(({ title, items }, i) => {
      const [, , width, stripes] = SPOTS[i], radius = clamp(width * 0.48, 80, 112), lift = 30;
      const { texture, height } = paintBanner(title, items, width);
      const group = new THREE.Group();
      const silkMesh = new THREE.Mesh(envelope(radius, stripes, R), silk);
      silkMesh.position.set(0, lift, -radius * 0.2 - 5);
      const banner = new THREE.Mesh(new THREE.PlaneGeometry(width, height, 24, 8).translate(0, -height / 2, 0), cloth(texture, i * 1.7));
      const hook = new THREE.Mesh(rigging(width, radius, lift), wicker);
      group.add(silkMesh, hook, banner);
      this.group.add(group);
      this.balloons.push({ group, envelope: silkMesh, banner, home: new THREE.Vector3(), drop: 1, pan: 0, above: lift + radius * 1.54, below: height });
    });
    // The stage faces the camera's resting place, so every banner reads square-on.
    const eye = new THREE.Vector3(...SKILLS_STAGE.eye), aim = new THREE.Matrix4().lookAt(eye, new THREE.Vector3(...SKILLS_STAGE.look), new THREE.Vector3(0, 1, 0));
    this.group.position.copy(eye);
    this.group.quaternion.setFromRotationMatrix(aim);
    this.group.visible = false;
  }

  /** Put every balloon where it belongs on a screen of this size. */
  layout(w: number, h: number, fov: number) {
    const tan = Math.tan(THREE.MathUtils.degToRad(fov) / 2), all = Math.min(w / DRAWING.w, h / DRAWING.h), still = all >= SMALLEST;
    this.half.set((tan * w) / h, tan);
    const columns = w < 620 ? 1 : w < 800 ? 2 : 3;
    // Short, wide windows have room to spare sideways, so the balloons grow a touch to keep their words readable, and the rows close up to fit.
    const boost = clamp(w / DRAWING.w / all, 1, 1.06), span = 0.85 - (boost - 1) * 0.95;
    const k = still ? all * boost : Math.min(1.15, ((columns === 1 ? w * 0.62 : (w * 0.86) / columns)) / 286, (h * 0.62) / 325);
    const next = Array.from({ length: columns }, (_, c) => h * 0.13 + (c % 2 && columns > 1 ? 70 * k : 0));
    const spots = this.balloons.map((_, i) => {
      if (still) return [(SPOTS[i][0] / DRAWING.w) * w, (0.102 + ((SPOTS[i][1] - 62) / 826) * span) * h];
      const c = i % columns, { above, below } = this.balloons[i], y = next[c] + above * k;
      next[c] = y + (below + 14) * k;
      return [w * (columns === 1 ? (i % 2 ? 0.61 : 0.375) : columns === 2 ? 0.27 + c * 0.46 : 0.2 + c * 0.3), y];
    });
    const last = spots[spots.length - 1][1], travel = still ? 0 : Math.max(0, last - h * 0.4);
    this.balloons.forEach((b, i) => {
      // Different distances give the scene depth, but each is scaled to look the size it was drawn.
      // Higher ones hang nearer, so a balloon rising below slips behind the words above it.
      const row = still ? (i < 4 ? 0 : i < 7 ? 1 : 2) : columns === 3 ? Math.floor(i / 3) : i / columns;
      const depth = 30 + row * (still ? 5 : columns * 2) + (i % 2), unit = (2 * tan * depth) / h, [x, y] = spots[i];
      b.home.set((x - w / 2) * unit, (h / 2 - y) * unit, -depth);
      b.group.scale.setScalar(k * unit);
      b.drop = 2 * tan * depth;
      b.pan = travel * unit;
    });
  }

  /** Where the paper plane circles: behind the banners, so it never crosses the words. */
  orbit(time: number, out: THREE.Vector3) {
    out.set(Math.sin(time * 0.3) * 0.74 * this.half.x * FAR, (0.04 + Math.sin(time * 0.6 + 0.7) * 0.4) * this.half.y * FAR, -FAR);
    return this.group.localToWorld(out);
  }

  /** s: progress through the skills chapter. */
  update(s: number, time: number) {
    this.group.visible = s > 0 && s < 1;
    if (!this.group.visible) return;
    const along = clamp((s - 0.33) / 0.42);
    this.balloons.forEach((b, i) => {
      const order = (i * 4) % 9, up = 1 - (1 - clamp((s - 0.03 - order * 0.013) / 0.24)) ** 3, away = clamp((s - 0.75 - order * 0.006) / 0.17);
      const calm = 0.5 * Math.sin(time * 0.55 + i * 2.4) + 0.22 * Math.sin(time * 0.93 + i);
      b.group.position.set(
        b.home.x + Math.sin(time * 0.31 + i * 1.9) * 0.15 - (1 - up) * b.home.x * 0.35,
        b.home.y + calm * 0.3 + along * b.pan - (1 - up) * b.drop * 1.5 + away * away * b.drop * 1.5,
        b.home.z,
      );
      b.group.rotation.z = Math.sin(time * 0.5 + i * 1.7) * 0.02;
      b.envelope.rotation.y = Math.sin(time * 0.13 + i * 1.3) * 0.5;
      b.banner.rotation.x = (1 - up) * -0.3 * smooth(0, 0.3, up) + Math.sin(time * 0.8 + i) * 0.025;
    });
  }
}
