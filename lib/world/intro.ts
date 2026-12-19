import * as THREE from 'three';
import { PALETTE, clamp, mix, rng, smooth } from './shared';

/**
 * The second half of the opening. A film shows the book and its paper city (see components/curtain); this takes over
 * from its last frame. A page folds itself into the plane, night falls, and the plane flies off over the real city.
 * Times are in seconds from the moment the film hands over.
 */
export const INTRO = {
  page: [0.05, 0.8], dusk: [0.35, 1.15], fold: [0.9, 1.75], reveal: [1.1, 1.75],
  fly: [1.7, 3.75], lights: [1.5, 3.2], name: [1.6, 3.0], sun: [2.6, 3.95], interface: 3.85, end: 4.4,
} as const;

const span = ([a, b]: readonly [number, number], t: number) => clamp((t - a) / (b - a));
const inOut = (k: number) => (k < 0.5 ? 4 * k ** 3 : 1 - (-2 * k + 2) ** 3 / 2);
/** Overshoots a little before it settles, like a paper tab snapping upright. */
export const spring = (k: number) => 1 + 2.4 * (k - 1) ** 3 + 1.4 * (k - 1) ** 2;

/** Printed card: the map on its face, a plain tint on its back, lit by one warm lamp. */
const card = (map: THREE.Texture, back: string) => new THREE.ShaderMaterial({
  side: THREE.DoubleSide, uniforms: { map: { value: map }, uBack: { value: new THREE.Color(back) } },
  vertexShader: 'varying vec2 vUv; varying vec3 vN; void main(){ vUv=uv; vN=normalize(mat3(modelMatrix)*normal); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
  fragmentShader: /* glsl */ `uniform sampler2D map; uniform vec3 uBack; varying vec2 vUv; varying vec3 vN;
    void main(){
      vec3 n=normalize(vN), c=gl_FrontFacing?texture2D(map,vUv,-.5).rgb:uBack; if(!gl_FrontFacing) n=-n;
      float lit=clamp(dot(n,normalize(vec3(-.45,.8,.6)))*.62+.42,0.,1.);
      gl_FragColor=vec4(c*mix(vec3(.58,.42,.78),vec3(1.04,1.,.97),lit),1.);
      #include <colorspace_fragment>
    }`,
});

const canvasTexture = (w: number, h: number, draw: (c: CanvasRenderingContext2D) => void) => {
  const canvas = Object.assign(document.createElement('canvas'), { width: w, height: h });
  draw(canvas.getContext('2d')!);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
};

// The folding page -------------------------------------------------------------

const LONG = 1.6, WIDE = 1.1, NOSE = LONG / 2, SLIM = Math.tan(Math.PI / 8), KEEL = 0.24;
type Corner = { rest: THREE.Vector2; now: THREE.Vector2 };
type Facet = { corners: Corner[]; first: number; second: number };

/** Cut a convex facet along a crease; `side` is positive on the part that moves. */
function slice(facets: Facet[], side: (p: THREE.Vector2) => number, moved: (f: Facet) => void, fold: (p: THREE.Vector2) => THREE.Vector2) {
  return facets.flatMap((facet) => {
    const parts: Corner[][] = [[], []], n = facet.corners.length;
    facet.corners.forEach((a, i) => {
      const b = facet.corners[(i + 1) % n], da = side(a.now), db = side(b.now);
      if (da >= -1e-6) parts[1].push(a);
      if (da <= 1e-6) parts[0].push(a);
      if ((da > 1e-6 && db < -1e-6) || (da < -1e-6 && db > 1e-6)) {
        const k = da / (da - db), corner = { rest: a.rest.clone().lerp(b.rest, k), now: a.now.clone().lerp(b.now, k) };
        parts[0].push(corner);
        parts[1].push(corner);
      }
    });
    return parts.flatMap((corners, i) => {
      if (corners.length < 3 || Math.abs(THREE.ShapeUtils.area(corners.map((c) => c.now))) < 1e-5) return [];
      const part: Facet = { ...facet, corners };
      if (i) { moved(part); part.corners = corners.map((c) => ({ rest: c.rest, now: fold(c.now) })); }
      return [part];
    });
  });
}

/** A printed sheet that folds along real creases: two corners, two edges, then the body. */
class Page {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly points: { x: number; y: number; first: number; second: number; half: number }[] = [];
  private readonly axes = new Map<number, THREE.Vector3>();

  constructor(family: string) {
    const texture = canvasTexture(1600, 1100, (c) => {
      c.fillStyle = '#fff1de';
      c.fillRect(0, 0, 1600, 1100);
      const R = rng(3);
      for (let i = 0; i < 5200; i++) { c.fillStyle = R() < 0.5 ? 'rgb(142 106 196 / 0.05)' : 'rgb(255 255 255 / 0.16)'; c.fillRect(R() * 1600, R() * 1100, 2 + R() * 5, 1.5); }
      c.fillStyle = PALETTE.indigo;
      c.textAlign = 'center';
      c.font = `400 400px ${family}`;
      c.font = `400 ${(400 * 1290) / c.measureText('NAVNISHA').width}px ${family}`;
      const m = c.measureText('NAVNISHA');
      c.fillText('NAVNISHA', 800, 550 + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2);
    });
    const v = (x: number, y: number) => new THREE.Vector2(x, y);
    let facets: Facet[] = [{ first: 0, second: 0, corners: [v(-NOSE, -WIDE / 2), v(NOSE, -WIDE / 2), v(NOSE, WIDE / 2), v(-NOSE, WIDE / 2)].map((p) => ({ rest: p, now: p.clone() })) }];
    const mirror = (s: number, slope: number) => {
      const axis = v(-1, s * slope).normalize();
      return (p: THREE.Vector2) => { const r = p.clone().sub(v(NOSE, 0)); return axis.clone().multiplyScalar(2 * r.dot(axis)).sub(r).add(v(NOSE, 0)); };
    };
    for (const s of [-1, 1]) {
      this.axes.set(s, new THREE.Vector3(-1, s, 0).normalize());
      this.axes.set(s * 2, new THREE.Vector3(-1, s * SLIM, 0).normalize());
      facets = slice(facets, (p) => s * p.y - (NOSE - p.x), (f) => { f.first = s; }, mirror(s, 1));
    }
    for (const s of [-1, 1]) facets = slice(facets, (p) => s * p.y - (NOSE - p.x) * SLIM, (f) => { f.second = s; }, mirror(s, SLIM));
    const same = (p: THREE.Vector2) => p;
    facets = slice(facets, (p) => p.y, () => {}, same);
    for (const s of [-1, 1]) facets = slice(facets, (p) => s * p.y - (KEEL * (NOSE - p.x)) / LONG, () => {}, same);

    const uv: number[] = [];
    for (const { corners, first, second } of facets) {
      const half = Math.sign(corners.reduce((sum, c) => sum + c.now.y, 0));
      const ring = THREE.ShapeUtils.area(corners.map((c) => c.rest)) < 0 ? [...corners].reverse() : corners;
      for (let i = 1; i < ring.length - 1; i++) for (const { rest } of [ring[0], ring[i], ring[i + 1]]) {
        this.points.push({ x: rest.x, y: rest.y, first, second, half });
        uv.push(rest.x / LONG + 0.5, rest.y / WIDE + 0.5);
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.points.length * 3), 3).setUsage(THREE.DynamicDrawUsage));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    this.mesh = new THREE.Mesh(geometry, card(texture, '#e6d2f4'));
    this.mesh.frustumCulled = false;
    this.fold(0, 0, 0);
  }

  /** How far each of the three folds has gone, 0 to 1. */
  fold(corners: number, edges: number, body: number) {
    const position = this.mesh.geometry.attributes.position, p = new THREE.Vector3(), nose = new THREE.Vector3(NOSE, 0, 0);
    const cos = Math.cos(body * 1.28), sin = Math.sin(body * 1.28);
    this.points.forEach(({ x, y, first, second, half }, i) => {
      p.set(x, y, 0).sub(nose);
      // Flaps turn away from the reader, so the printed side stays on show.
      if (first) p.applyAxisAngle(this.axes.get(first)!, first * corners * Math.PI);
      if (second) p.applyAxisAngle(this.axes.get(second * 2)!, second * edges * Math.PI);
      p.add(nose);
      p.z -= 0.004 * ((first ? corners : 0) + (second ? edges * 1.5 : 0));
      const keel = (KEEL * (NOSE - p.x)) / LONG, m = Math.abs(p.y), out = Math.max(0, m - keel);
      const across = Math.min(m, keel) * cos + out;
      position.setXYZ(i, p.x, (body ? half : Math.sign(p.y)) * across, p.z + (Math.min(m, keel) - keel) * sin + out * 0.16 * body);
    });
    position.needsUpdate = true;
    this.mesh.geometry.computeVertexNormals();
  }
}

// The hand-over -----------------------------------------------------------------

export class Intro {
  private readonly behind = new THREE.Scene();
  private readonly air = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera();
  private readonly backdrop: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private readonly page: Page;
  private aspect = 1;
  /** Resolves once the film's last frame is here to carry on from. */
  readonly ready: Promise<unknown>;
  time = 0;

  constructor(shape: string) {
    const still = new THREE.Texture();
    still.generateMipmaps = false;
    still.minFilter = THREE.LinearFilter;
    this.backdrop = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
      transparent: true, depthTest: false, depthWrite: false,
      uniforms: { map: { value: still }, uNight: { value: 0 }, uAlpha: { value: 1 }, uFit: { value: new THREE.Vector2(1, 1) }, uDive: { value: 1 } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }',
      // Cropped just as the page crops the film, so lifting the curtain changes nothing. Then we lean in, and dusk falls.
      fragmentShader: /* glsl */ `uniform sampler2D map; uniform vec2 uFit; uniform float uNight,uAlpha,uDive; varying vec2 vUv;
        void main(){
          vec2 q=(vUv-.5)*uFit+.5, into=vec2(.5,.56); vec3 c=texture2D(map,into+(q-into)/uDive).rgb; float y=1.-vUv.y;
          vec3 night=mix(vec3(.075,.04,.19),vec3(.29,.16,.5),y*y);
          c=mix(c,c*vec3(.62,.42,.86),smoothstep(0.,.45,uNight));
          gl_FragColor=vec4(mix(c,night+c*vec3(.1,.06,.16)*(1.-uNight),smoothstep(.2,1.,uNight)),uAlpha); }`,
    }));
    this.backdrop.frustumCulled = false;
    this.behind.add(this.backdrop);
    const image = new Image();
    image.src = `/intro/${shape}-open.webp`;
    this.ready = image.decode().then(() => { still.image = image; still.needsUpdate = true; this.resize(this.aspect); }, () => { /* Night falls over plain dusk instead. */ });
    this.page = new Page(getComputedStyle(document.documentElement).getPropertyValue('--font-bostone').trim() || 'sans-serif');
    this.air.add(this.page.mesh);
  }

  resize(aspect: number) {
    this.aspect = aspect;
    const { map, uFit } = this.backdrop.material.uniforms, image = map.value.image as HTMLImageElement | null;
    const ratio = image ? aspect / (image.naturalWidth / image.naturalHeight) : 1;
    uFit.value.set(Math.min(1, ratio), Math.min(1, 1 / ratio));
  }

  get parts() { return [this.behind, this.air]; }
  /** Nothing behind the backdrop needs drawing until it starts to clear. */
  get covers() { return this.time < INTRO.reveal[0]; }
  /** The page has become the plane, and the real one can take its place. */
  get landed() { return this.time >= INTRO.fly[1]; }

  /** `plane` is the real paper plane, whose place the folded page flies to. */
  update(camera: THREE.PerspectiveCamera, plane: THREE.Object3D) {
    const t = this.time, { uNight, uAlpha, uDive } = this.backdrop.material.uniforms;
    uNight.value = smooth(...INTRO.dusk, t);
    uAlpha.value = 1 - smooth(...INTRO.reveal, t);
    uDive.value = 1 + 0.55 * clamp(t / INTRO.reveal[1]) ** 2.2;

    const sheet = this.page.mesh, up = span(INTRO.page, t), fold = span(INTRO.fold, t), fly = span(INTRO.fly, t);
    sheet.visible = up > 0 && !this.landed;
    if (!sheet.visible) return;
    this.page.fold(inOut(span([0, 0.42], fold)), inOut(span([0.3, 0.72], fold)), smooth(0.66, 1, fold));
    this.camera.projectionMatrix.copy(camera.projectionMatrix);
    this.camera.projectionMatrixInverse.copy(camera.projectionMatrixInverse);
    const far = 10, tall = 2 * far * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2), full = (0.62 * Math.min(tall * this.aspect * 1.25, tall * 1.5)) / LONG;
    const rise = 1 - (1 - up) ** 3;
    sheet.position.set(0, mix(-0.13, 0.01, rise) * tall + Math.sin(up * Math.PI) * tall * 0.05, -far);
    sheet.rotation.set(mix(-1.15, -0.08, rise), mix(0.5, 0, rise), mix(0.14, 0.03, rise) + fold * 0.32);
    let scale = full * mix(0.03, 1, rise) * mix(1, 0.8, smooth(0, 1, fold)), lateral = 1;
    if (fly > 0) {
      const from = sheet.position.clone(), facing = sheet.quaternion.clone(), wide = tall * this.aspect;
      plane.updateWorldMatrix(true, false);
      const to = plane.getWorldPosition(new THREE.Vector3()).applyMatrix4(camera.matrixWorldInverse);
      // Always the same way round: off to the right, over the top to the upper left, then down and across to its place.
      const route = new THREE.CatmullRomCurve3([from, ...FLIGHT.map(([x, y, z]) => new THREE.Vector3(x * wide * z, y * tall * z, -far * z)), to], false, 'centripetal');
      const along = 0.5 - 0.5 * Math.cos(Math.PI * fly ** 0.92), nose = route.getTangentAt(along), bend = route.getTangentAt(Math.min(1, along + 0.06)).sub(nose);
      route.getPointAt(along, sheet.position);
      // The nose leads, the printed side leans towards us, and the wings bank into the turn.
      const top = new THREE.Vector3(0, 0.62, 0.78).addScaledVector(bend, 1.1), side = top.cross(nose).normalize();
      const flying = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(nose, side, nose.clone().cross(side)));
      const heading = camera.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(plane.getWorldQuaternion(new THREE.Quaternion())).multiply(FROM_PAGE);
      sheet.quaternion.slerpQuaternions(facing, flying, smooth(0, 0.22, fly)).slerp(heading, smooth(0.74, 1, fly));
      scale = mix(scale, (2.2 / LONG) * plane.scale.x, smooth(0, 0.85, fly));
      lateral = mix(1, 1.25, smooth(0.3, 1, fly));
    }
    sheet.scale.set(scale, scale * lateral, scale);
  }

  render(renderer: THREE.WebGLRenderer) {
    if (this.backdrop.material.uniforms.uAlpha.value > 0.001) renderer.render(this.behind, this.camera);
    if (!this.page.mesh.visible) return;
    renderer.clearDepth();
    renderer.render(this.air, this.camera);
  }

  dispose() {
    for (const { geometry, material } of [this.backdrop, this.page.mesh]) {
      geometry.dispose();
      (material.uniforms.map.value as THREE.Texture).dispose();
      material.dispose();
    }
  }
}

/** The way the new plane flies: x and y as fractions of the screen from its middle, then how far off, 1 being where it was folded. */
const FLIGHT = [[0.13, 0.13, 1.05], [0.08, 0.3, 1.15], [-0.12, 0.35, 1.25], [-0.29, 0.26, 1.35], [-0.27, 0.08, 1.42], [-0.06, -0.04, 1.47]];

/** Turns the page's axes (nose along x, print facing z) into the plane's (nose along -z, top facing y). */
const FROM_PAGE = new THREE.Quaternion().setFromRotationMatrix(
  new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 0, -1), new THREE.Vector3(-1, 0, 0), new THREE.Vector3(0, 1, 0)),
);

/** Light fanning out from behind the name as the sun clears the rooftops. */
export function createRays() {
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(300, 150), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uPower: { value: 0 }, uSpin: { value: 0 } },
    vertexShader: 'varying vec2 vP; void main(){ vP=position.xy; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: /* glsl */ `varying vec2 vP; uniform float uPower,uSpin;
      void main(){ float r=length(vP), a=atan(vP.y,vP.x);
        float beams=.5+.5*sin(a*11.+uSpin)*sin(a*7.-uSpin*.7+1.3); beams=mix(.25,1.,beams*beams);
        float fall=exp(-r*.026)*smoothstep(150.,60.,abs(vP.x))*smoothstep(75.,45.,vP.y);
        vec3 c=mix(vec3(1.,.36,.16),vec3(1.,.78,.42),exp(-r*.05));
        gl_FragColor=vec4(c*(beams*fall*.75+exp(-r*.11)*.9)*uPower,1.); }`,
  }));
  mesh.position.set(-31, 15, -47);
  mesh.renderOrder = 15;
  mesh.visible = false;
  return mesh;
}
