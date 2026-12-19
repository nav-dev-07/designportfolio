import * as THREE from 'three';
import { SKIES, U, blendSky, clamp, mix, smooth } from '../world/shared';
import { createSky } from '../world/sky';
import { createStreet } from './build';
import { CARD_H, CARD_W, GAP, Lines, ROW, type Geometry } from './lines';
import type { Plan } from './plan';

type Options = { designs: readonly string[]; plan: Plan; reduced: boolean; onReady: () => void };

/** Pinker and more violet than the home page's sunset, so the coral houses stand clear of it. */
const DUSK: typeof SKIES.sunset = { ...SKIES.sunset, ...Object.fromEntries(Object.entries({
  top: '#2f1f8f', midCool: '#6f45c8', midWarm: '#c2469c', lowCool: '#f07ba4', lowWarm: '#ffad6b', glow: '#ff9a50', cloudLit: '#ff9a9c', cloudDark: '#6237b4',
}).map(([key, hex]) => [key, new THREE.Color(hex)])) };
const HOME_SUN = new THREE.Vector3(-0.3, 0.105, -1).normalize();

/** The street of posters. Scrolling walks the camera down it, one line of washing at a time. */
export class Street {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(44, 1, 0.2, 900);
  private readonly lines: Lines;
  private readonly shape: Geometry;
  private readonly raycaster = new THREE.Raycaster();
  private readonly bitmaps = new THREE.ImageBitmapLoader().setOptions({ imageOrientation: 'flipY', premultiplyAlpha: 'none' });
  private readonly images = new THREE.ImageLoader();
  private readonly uploads: (() => void)[] = [];
  private readonly pointer = new THREE.Vector2();
  private readonly eased = new THREE.Vector2();
  private readonly size = new THREE.Vector2(1, 1);
  private readonly sharpest: number;
  private dpr: number;
  private target = 0;
  private walk = 0;
  private breeze = 0;
  private time = 0;
  private arrive = 0;
  private last = 0;
  private frame = 0;
  private turn = 0;
  private slow = 0;
  private disposed = false;

  constructor(private readonly canvas: HTMLCanvasElement, private readonly options: Options) {
    const w = canvas.clientWidth || window.innerWidth, h = canvas.clientHeight || window.innerHeight, small = Math.min(w, h) < 600;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    // Plain screens get extra resolution too: it keeps ropes, pegs and glazing bars crisp.
    this.dpr = this.sharpest = small ? Math.min(window.devicePixelRatio || 1, 1.75) : clamp(window.devicePixelRatio || 1, 1.5, 2);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.shadowMap.autoUpdate = false;

    const { cols, rows, lines } = options.plan, tall = rows > 1;
    this.lens(w, h);
    const slope = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2)), block = CARD_H + (rows - 1) * ROW;
    const wide = cols * CARD_W + (cols - 1) * GAP + (tall ? 1.9 : 4.4);
    const distance = Math.max(wide / (2 * slope * (w / h)), block / (2 * slope * (tall ? 0.56 : 0.39)));
    // Standing in the street, not over it: the posters hang at eye level and the houses rise above.
    const eye = tall ? 6.2 : 3.2, view = 2 * slope * distance;
    // The next line is far enough off to be less than half the size of the nearest.
    this.shape = { half: tall ? 5.8 : 12.5, spacing: distance * 1.3, distance, eye, ropeY: eye + view * (tall ? 0.19 : 0.165) };
    this.lines = new Lines(options.designs.length, options.plan, this.shape);

    const street = createStreet(this.shape.half, this.shape.spacing, lines), middle = street.end / 2;
    const sun = new THREE.DirectionalLight('#ffcfa6', 4.6);
    sun.position.set(-52, 80, middle - 130);
    sun.target.position.set(0, 0, middle);
    sun.castShadow = true;
    sun.shadow.mapSize.setScalar(small ? 2048 : 4096);
    // Seen from a low sun the long street foreshortens, so the shadow map can be spent on its width.
    const reach = (-middle + 30) * 0.56 + 14;
    Object.assign(sun.shadow.camera, { left: -52, right: 52, top: reach, bottom: -reach, near: 1, far: 420 });
    sun.shadow.bias = -0.0008;
    sun.shadow.normalBias = 0.12;
    sun.shadow.radius = 3;
    const fill = new THREE.DirectionalLight('#ffc6cc', 1.15);
    fill.position.set(30, 24, 60);
    this.scene.add(street.group, this.lines.group, createSky(), sun, sun.target, fill, new THREE.HemisphereLight('#d6c6ff', '#ffa6a0', 2.0));

    this.resize();
    void this.prepare();
  }

  private texture(url: string, done: (texture: THREE.Texture) => void) {
    return new Promise<void>((resolve) => {
      const t = new THREE.Texture();
      t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = 8;
      const ready = () => {
        // Pictures take turns going to the graphics card, so no single frame pays for several.
        if (!this.disposed) this.uploads.push(() => { t.needsUpdate = true; this.renderer.initTexture(t); done(t); });
        resolve();
      };
      this.bitmaps.load(url, (image) => { t.image = image; t.flipY = false; ready(); }, undefined,
        () => this.images.load(url, (image) => { t.image = image; ready(); }, undefined, () => resolve()));
    });
  }

  /** Everything is compiled and the nearest posters are in place before anyone sees the street. */
  private async prepare() {
    this.light();
    const nearest = Math.floor(this.target) * this.options.plan.perLine, first: Promise<void>[] = [];
    this.options.designs.forEach((url, i) => {
      const job = this.texture(url, (t) => this.lines.setTexture(i, t));
      if (i >= nearest && i < nearest + this.options.plan.perLine * 2) first.push(job);
    });
    await Promise.all([Promise.race([Promise.all(first), new Promise((done) => setTimeout(done, 4000))]), this.renderer.compileAsync(this.scene, this.camera).catch(() => undefined)]);
    if (this.disposed) return;
    while (this.uploads.length) this.uploads.shift()!();
    this.walk = this.target;
    this.renderer.shadowMap.needsUpdate = true;
    this.pose(0);
    this.renderer.render(this.scene, this.camera);
    this.last = performance.now();
    this.frame = requestAnimationFrame(this.tick);
    this.options.onReady();
  }

  /** The sky is shared with the home page, so it is set here and handed back on the way out. */
  private light() {
    const tall = this.options.plan.rows > 1;
    blendSky(DUSK, DUSK, 0);
    U.uSunDir.value.set(0.004, tall ? 0.25 : 0.32, -1).normalize();
    U.uHazeFloor.value = 0.02;
    U.uStars.value = U.uDusk.value = 0;
  }

  /** Lines walked past: 0 stands before the first, and one per line after that. */
  setProgress(walk: number) { this.target = walk; }
  snap(walk: number) { this.target = this.walk = walk; }
  setPointer(x: number, y: number) { this.pointer.set(x, y); }
  hover(index: number) { this.lines.hovered = index; }

  pick(x: number, y: number): number {
    this.raycaster.setFromCamera(new THREE.Vector2(x, y), this.camera);
    return this.raycaster.intersectObjects(this.lines.targets, false)[0]?.object.userData.design ?? -1;
  }

  private lens(w: number, h: number) {
    const aspect = w / h, across = THREE.MathUtils.degToRad(70);
    this.camera.aspect = aspect;
    this.camera.fov = clamp(THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(across / 2) / aspect)), 38, 58);
  }

  resize() {
    const w = this.canvas.clientWidth || window.innerWidth, h = this.canvas.clientHeight || window.innerHeight;
    this.size.set(w, h);
    this.renderer.setPixelRatio(this.dpr);
    this.renderer.setSize(w, h, false);
    this.lens(w, h);
    this.camera.updateProjectionMatrix();
  }

  private pose(dt: number) {
    const { distance, spacing, eye } = this.shape, cam = this.camera, still = this.options.reduced, tall = this.options.plan.rows > 1;
    const settle = still ? 0 : (1 - smooth(0, 2.4, this.arrive)) ** 2;
    cam.position.set(this.eased.x * (tall ? 0.2 : 0.7), eye + this.eased.y * 0.25 + (still ? 0 : Math.sin(this.time * 0.6) * 0.04) + settle * 1.2, distance - this.walk * spacing + settle * 5);
    cam.rotation.set(0, -this.eased.x * 0.02, 0);
    // Shifting the lens, rather than tilting the camera, keeps the houses upright.
    const ending = smooth(this.options.plan.lines - 1, this.options.plan.lines, this.walk);
    cam.setViewOffset(this.size.x, this.size.y, 0, mix(tall ? 0.03 : -0.05, -0.12, ending) * this.size.y, this.size.x, this.size.y);
    cam.updateMatrixWorld();
    // The air clears for the view of the tower.
    U.uHaze.value = mix(0.0038, 0.0024, ending);
    this.lines.update(this.walk, this.arrive, this.breeze, this.time, dt, still);
  }

  private readonly tick = (now: number) => {
    if (this.disposed) return;
    this.frame = requestAnimationFrame(this.tick);
    const raw = (now - this.last) / 1000, dt = clamp(raw, 0.001, 0.04);
    this.last = now;
    this.time += dt;
    this.arrive += dt;
    U.uTime.value = this.time;
    if (this.uploads.length && ++this.turn % 3 === 0) this.uploads.shift()!();
    const before = this.walk;
    this.walk = this.options.reduced ? this.target : mix(this.walk, this.target, 1 - Math.exp(-dt * 10));
    const push = clamp(((this.walk - before) / dt) * 0.11, -0.3, 0.3);
    this.breeze += (push - this.breeze) * (1 - Math.exp(-dt * 4));
    if (!this.options.reduced) this.eased.lerp(this.pointer, 1 - Math.exp(-dt * 3));
    this.pose(dt);
    this.renderer.render(this.scene, this.camera);
    this.adapt(raw);
  };

  /** One step down in resolution if the machine cannot keep up; never enough to look soft. */
  private adapt(raw: number) {
    if (this.arrive < 3 || raw > 0.25 || this.dpr < this.sharpest) return;
    this.slow = this.slow * 0.97 + (raw > 0.022 ? 0.03 : 0);
    if (this.slow < 0.6) return;
    this.dpr *= 0.8;
    this.resize();
  }

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frame);
    U.uSunDir.value.copy(HOME_SUN);
    this.scene.traverse((node) => {
      const mesh = node as THREE.Mesh;
      if (!mesh.isMesh) return;
      mesh.geometry.dispose();
      for (const material of [mesh.material].flat()) {
        ((material as THREE.ShaderMaterial).uniforms?.map?.value as THREE.Texture | undefined)?.dispose();
        material.dispose();
      }
      (mesh as unknown as { dispose?: () => void }).dispose?.();
    });
    this.renderer.dispose();
  }
}
