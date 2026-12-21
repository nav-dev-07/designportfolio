import * as THREE from 'three';
import { Balloons } from './balloons';
import { TOWER, createCity } from './city';
import { createClouds, createMist, type Puff } from './clouds';
import { cityRoute, planeRoute, skyRoute } from './director';
import { createGallery, framePose } from './gallery';
import { INTRO, Intro, createRays, spring } from './intro';
import { createLagoon } from './lagoon';
import { PaperPlane } from './plane';
import { Ribbon } from './ribbon';
import { DETOUR, storyTime } from './route';
import { SKIES, U, blendSky, clamp, mix, rng, smooth } from './shared';
import { createSky } from './sky';
import { createWater, fitWater } from './water';

export type Pick = { kind: 'design' | 'project'; index: number };
type Options = { designs: string[]; projects: string[]; photo: string; reduced: boolean; /** Carry on from the film of the book once it has played. */ intro: { shape: string; film: Promise<void> } | null; onReady: () => void; onIntroEnd: () => void };

const SWITCH = 3.99;

export class World {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly camera = new THREE.PerspectiveCamera(48, 1, 0.3, 900);
  private readonly city = new THREE.Scene();
  private readonly above = new THREE.Scene();
  private readonly mistScene = new THREE.Scene();
  private readonly sky = createSky();
  private readonly mist = createMist();
  private readonly plane = new PaperPlane();
  private readonly ribbon: Ribbon;
  private readonly balloons = new Balloons();
  private readonly cityParts: ReturnType<typeof createCity>;
  private readonly gallery: ReturnType<typeof createGallery>;
  private readonly lagoon: ReturnType<typeof createLagoon>;
  private readonly water: ReturnType<typeof createWater>;
  private readonly routes: { city: ReturnType<typeof cityRoute>; sky: ReturnType<typeof skyRoute> };
  private readonly bitmaps = new THREE.ImageBitmapLoader().setOptions({ imageOrientation: 'flipY', premultiplyAlpha: 'none' });
  private readonly images = new THREE.ImageLoader();
  private readonly raycaster = new THREE.Raycaster();
  private readonly pointer = new THREE.Vector2();
  private readonly eased = new THREE.Vector2();
  private readonly portrait: boolean;
  private readonly sun: THREE.DirectionalLight;
  private target = 0;
  /** Progress down the page, and the story clock the scenes run on. */
  private page = 0;
  private t = 0;
  private time = 0;
  private last = 0;
  private frame = 0;
  private readonly rays = createRays();
  private opening: Intro | null = null;
  private waiting = false;
  /** Frames in a row that arrived on time; the page stays put until the page has caught its breath. */
  private steady = 0;
  /** Pages still to be drawn once out of sight, when the opening has put that off. */
  private chilled: number[] = [];
  private introClock = 0;
  private intro = 0;
  private cut = 0;
  private cutting: (() => void) | null = null;
  private started = false;
  private disposed = false;
  private focus = 0;
  private focused = 0;
  private wantsFocus = false;
  private dpr = 1;
  private readonly sharpest: number;
  private slow = 0;
  private calm = 0;
  private patience = 3;
  private readonly uploads: (() => void)[] = [];
  private turn = 0;
  /** Measured on resize only: asking the page for its size every frame forces a layout every frame. */
  private readonly size = new THREE.Vector2(1, 1);
  private readonly pose = new Array<number>(8).fill(0);
  private readonly offset = new Array<number>(3).fill(0);

  constructor(private readonly canvas: HTMLCanvasElement, private readonly options: Options) {
    const { innerWidth: w, innerHeight: h } = window;
    this.portrait = w / h < 0.85;
    const small = Math.min(w, h) < 600;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.dpr = this.sharpest = Math.min(window.devicePixelRatio || 1, small ? 1.75 : 2);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.autoClear = false;
    this.camera.layers.enable(1);

    const photo = this.texture(options.photo);
    this.cityParts = createCity(photo, this.portrait);
    this.city.add(this.cityParts.group);
    this.water = createWater(small ? 512 : 1024);
    this.city.add(this.water);
    this.ribbon = new Ribbon(options.designs.length);
    this.city.add(this.ribbon.group, this.balloons.group, this.rays);
    if (options.intro) { this.opening = new Intro(options.intro.shape); this.waiting = true; }

    const R = rng(31), puffs: Puff[] = [];
    for (let i = 0; i < 130; i++) {
      const a = R() * Math.PI * 2, r = 9 + R() * 75;
      puffs.push({ x: Math.sin(a) * r, y: 112 + R() * 22 + r * 0.04, z: TOWER.z + Math.cos(a) * r, s: 16 + R() * 22 });
    }
    for (let i = 0; i < 26; i++) {
      const a = R() * Math.PI * 2, r = 44 + R() * 60;
      puffs.push({ x: Math.sin(a) * r, y: 58 + R() * 46, z: TOWER.z + Math.cos(a) * r, s: 14 + R() * 16 });
    }
    this.city.add(createClouds(puffs, 0.86));

    // Low sun from the left, with violet skylight filling the shadows.
    this.sun = new THREE.DirectionalLight('#ffa868', 4.4);
    this.sun.position.set(-150, 92, 10);
    this.sun.target.position.set(0, 0, -130);
    this.sun.castShadow = true;
    const s = this.sun.shadow;
    s.mapSize.setScalar(small ? 2048 : 4096);
    Object.assign(s.camera, { left: -215, right: 215, top: 120, bottom: -120, near: 1, far: 420 });
    s.bias = -0.0012;
    s.normalBias = 0.25;
    s.radius = 2.5;
    this.city.add(this.sun, this.sun.target, new THREE.HemisphereLight('#b9a4ff', '#ff8f94', 2.0));
    this.renderer.shadowMap.autoUpdate = false;

    this.gallery = createGallery(small ? 384 : 640);
    const key = new THREE.DirectionalLight('#ffd9b0', 2.3);
    key.position.set(-74, 60, 40);
    this.lagoon = createLagoon(small ? 512 : 1024, this.portrait);
    this.above.add(this.gallery.group, this.gallery.clouds, this.lagoon.group, key, new THREE.HemisphereLight('#e6dcff', '#ffc2ae', 2.1));
    this.mistScene.add(this.mist.mesh);
    this.routes = { city: cityRoute(this.portrait), sky: skyRoute(this.portrait) };

    // A blank picture from the start, so swapping the real one in never rebuilds the shader.
    const blank = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
    blank.colorSpace = THREE.SRGBColorSpace;
    blank.needsUpdate = true;
    options.projects.forEach((url, i) => {
      const material = this.gallery.pictures[i].material as THREE.MeshBasicMaterial;
      material.map = blank;
      const map = this.texture(url, () => {
        material.color.set('#ffffff');
        material.map = map;
      });
    });

    this.resize();
    void this.prepare();
  }

  private texture(url: string, done?: () => void) {
    const t = new THREE.Texture();
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    const ready = () => {
      if (this.disposed) return;
      // Images wait their turn for the graphics card, so no single frame pays for several.
      this.uploads.push(() => {
        t.needsUpdate = true;
        this.renderer.initTexture(t);
        done?.();
      });
    };
    // Bitmaps are unpacked off the main thread; a plain image is the fallback.
    this.bitmaps.load(url, (image) => { t.image = image; t.flipY = false; ready(); }, undefined,
      () => this.images.load(url, (image) => { t.image = image; ready(); }));
    return t;
  }

  /** Compile everything before the curtain lifts, so the first scroll never hitches. */
  private async prepare() {
    const { opening } = this, from = this.page, above = () => this.compile(this.above, this.gallery.floor, this.lagoon.water);
    this.place(0, 0);
    this.loadArt();
    await this.compile(this.city, this.water);
    if (opening) await Promise.all([opening.ready, ...opening.parts.map((scene) => this.compile(scene))]);
    else await above();
    if (this.disposed) return;
    // Draw every part of the journey once behind the curtain: uploads it now instead of mid-scroll.
    if (!opening) {
      this.warm(this.city, [0.6, 2.3, 3.5, 4.2]);
      this.warm(this.above, [5.05, 6.9]);
      // Pictures that made it in time go up now; stragglers follow a few frames apart.
      while (this.uploads.length) this.uploads.shift()!();
    } else {
      for (const time of [0.5, 2.2, 0]) {
        opening.time = time;
        opening.update(this.camera, this.plane.body);
        opening.render(this.renderer);
      }
    }
    // Shadows are drawn once, with the first view of the city. Have that happen before anyone is looking.
    this.seek(from);
    U.uDusk.value = opening ? 1 : 0;
    this.renderer.shadowMap.needsUpdate = true;
    this.warm(this.city, [from]);
    opening?.render(this.renderer);
    if (opening) await this.options.intro!.film;
    if (this.disposed) return;
    this.started = true;
    this.last = performance.now();
    this.frame = requestAnimationFrame(this.tick);
    this.options.onReady();
  }

  /** Mirrors draw with their own versions of every shader; left out, those would all compile in one long freeze. */
  private async compile(scene: THREE.Scene, ...mirrors: ReturnType<typeof createWater>[]) {
    if (scene === this.city || scene === this.above) scene.add(this.sky, this.plane.group);
    try {
      const jobs = [null, ...mirrors.map((m) => m.getRenderTarget())].map((target) => () => {
        this.renderer.setRenderTarget(target);
        const job = this.renderer.compileAsync(scene, this.camera);
        this.renderer.setRenderTarget(null);
        return job;
      });
      for (const job of jobs) await job();
    } catch { /* Compilation then happens on first use. */ }
  }

  private warm(scene: THREE.Scene, pages: number[]) {
    const from = this.page;
    scene.add(this.sky, this.plane.group);
    for (const page of pages) {
      this.seek(page);
      this.place(0, 0);
      if (scene === this.city) this.animateCity(this.t);
      else this.showAbove(this.t);
      this.renderer.render(scene, this.camera);
    }
    this.seek(from);
  }

  /** The rest of the page, readied a piece at a time while the visitor takes in the name. */
  private async thaw() {
    const idle = () => new Promise<void>((done) => { setTimeout(done, 350); });
    await idle();
    if (!this.disposed) await this.compile(this.above, this.gallery.floor, this.lagoon.water);
    await idle();
    this.chilled = [0.6, 2.3, 3.5, 4.2, 5.05, 6.9];
  }

  private loadArt() {
    this.options.designs.forEach((url, i) => {
      const t = this.texture(url, () => { if (!this.disposed) this.ribbon.setTexture(i, t); });
    });
  }

  private seek(page: number) { this.page = page; this.t = storyTime(page); }
  private get skills() { return clamp(this.page - DETOUR); }

  setProgress(page: number) { this.target = page; }
  /** Skip the easing, e.g. for a restored scroll position. */
  snap(page: number) { this.target = page; this.seek(page); this.plane.clearTrail(); }
  /** Leave the opening early, behind a bank of cloud. */
  skipIntro() { if (this.opening && !this.cutting) this.cutting = () => this.endIntro(); }

  private endIntro() {
    if (!this.opening) return;
    this.opening.dispose();
    this.opening = null;
    void this.thaw();
    this.introClock = 1;
    U.uDusk.value = 0;
    this.rays.visible = false;
    this.setSun(1);
    if (this.waiting) { this.waiting = false; this.options.onIntroEnd(); }
  }

  /** 0 is below the horizon, 1 is where it hangs for the rest of the journey. */
  private setSun(up: number) { U.uSunDir.value.set(-0.3, mix(-0.2, 0.105, up), -1).normalize(); }

  /** The city's side of the opening: night, lamps, the name coming up out of the water, sunrise. */
  private animateOpening(opening: Intro, dt: number) {
    if (opening.time > 0 || this.steady > 5 || this.time > 1.5) opening.time += dt;
    const time = opening.time, up = Math.max(smooth(...INTRO.sun, time), this.cut);
    U.uDusk.value = 1 - up;
    U.uWave.value = smooth(...INTRO.lights, time) * 330;
    U.uStars.value = 1 - smooth(0, 0.5, up);
    blendSky(SKIES.predawn, SKIES.sunset, up);
    this.setSun(1 - (1 - up) ** 1.6);
    const burst = smooth(2.8, 3.4, time) * (1 - smooth(3.4, INTRO.end, time));
    U.uGlow.value.multiplyScalar(1 + burst * 0.9);
    this.rays.visible = burst > 0;
    const { uPower, uSpin } = (this.rays.material as THREE.ShaderMaterial).uniforms;
    uPower.value = burst;
    uSpin.value = time * 0.5;
    if (this.waiting && time >= INTRO.interface) { this.waiting = false; this.options.onIntroEnd(); }
    if (time >= INTRO.end) this.endIntro();
  }

  setPointer(x: number, y: number) { this.pointer.set(x, y); }
  /** Cross a long distance behind a bank of cloud instead of racing through every scene. */
  cutTo(whenHidden: () => void) { this.cutting = whenHidden; }
  get current() { return this.page; }
  get eye() { return this.camera.position; }

  focusProject(index: number | null) {
    this.wantsFocus = index !== null;
    if (index !== null) this.focused = index;
  }

  pick(x: number, y: number): Pick | null {
    this.raycaster.setFromCamera(new THREE.Vector2(x, y), this.camera);
    if (this.skills > 0 && this.skills < 1) return null;
    if (this.t > 2.85 && this.t < SWITCH - 0.08) {
      this.ribbon.prepareRaycast();
      const hit = this.raycaster.intersectObjects(this.ribbon.cards.filter((c) => c.mesh.visible).map((c) => c.mesh), false)[0];
      if (hit && hit.distance < 90) return { kind: 'design', index: hit.object.userData.design };
    } else if (this.t > 4.04 && this.t < 5) {
      const hit = this.raycaster.intersectObjects(this.gallery.pictures, false)[0];
      if (hit && hit.distance < 45) return { kind: 'project', index: hit.object.userData.project };
    }
    return null;
  }

  hoverDesign(index: number) { this.ribbon.hovered = index; }

  resize() {
    const w = this.canvas.clientWidth || window.innerWidth, h = this.canvas.clientHeight || window.innerHeight;
    this.size.set(w, h);
    this.renderer.setPixelRatio(this.dpr);
    this.renderer.setSize(w, h, false);
    const mirror = Math.min(1, 1152 / (Math.max(w, h) * this.dpr)) * this.dpr;
    for (const water of [this.water, this.lagoon.water]) fitWater(water, w * mirror, h * mirror);
    const aspect = w / h;
    this.camera.aspect = aspect;
    // Hold a minimum horizontal field of view so tall screens still see the whole scene.
    const horizontal = THREE.MathUtils.degToRad(aspect < 1 ? 46 : 60);
    const needed = THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(horizontal / 2) / aspect));
    this.camera.fov = clamp(needed, 46, 74);
    this.camera.updateProjectionMatrix();
    this.balloons.layout(w, h, this.camera.fov);
    this.opening?.resize(aspect);
    this.mist.uniforms.uAspect.value = aspect;
  }

  private readonly look = new THREE.Vector3();

  private place(dt: number, time: number) {
    const cam = this.camera, t = this.t, inCity = t < SWITCH;
    if (inCity) this.routes.city.at(this.page, this.pose);
    else this.routes.sky.at(t, this.pose);
    const p = this.pose;
    let [sx, sy] = [p[6], p[7]];
    cam.position.set(p[0], p[1], p[2]);
    this.look.set(p[3], p[4], p[5]);

    this.focus += ((this.wantsFocus && !inCity ? 1 : 0) - this.focus) * (dt ? 1 - Math.exp(-dt * 3.6) : 0);
    if (this.focus > 0.001) {
      const f = this.focus * this.focus * (3 - 2 * this.focus), pose = framePose(this.focused), dist = this.portrait ? 14.5 : 9.6;
      cam.position.lerp(new THREE.Vector3(pose.x + Math.sin(pose.yaw) * dist, 3.7, pose.z + Math.cos(pose.yaw) * dist), f);
      this.look.lerp(new THREE.Vector3(pose.x, pose.y, pose.z), f);
      sx = mix(sx, this.portrait ? 0 : 0.17, f);
      sy = mix(sy, this.portrait ? 0.29 : 0, f);
    }

    const lift = 1 - this.intro;
    if (inCity && lift > 0.001) { cam.position.y += lift * lift * 16; cam.position.z += lift * lift * 20; this.look.y += lift * lift * 10; }
    if (!this.options.reduced) {
      cam.position.y += Math.sin(time * 0.6) * 0.07;
      cam.position.x += Math.sin(time * 0.41) * 0.07;
    }
    cam.lookAt(this.look);
    const sway = 1 - this.focus * 0.7;
    cam.rotateY(-this.eased.x * 0.05 * sway);
    cam.rotateX(this.eased.y * 0.03 * sway);
    const { x: w, y: h } = this.size;
    cam.setViewOffset(w, h, sx * w, sy * h, w, h);
    cam.updateMatrixWorld();
  }

  private readonly tick = (now: number) => {
    if (this.disposed) return;
    this.frame = requestAnimationFrame(this.tick);
    const raw = (now - this.last) / 1000, dt = clamp(raw, 0.001, 0.05);
    this.last = now;
    this.time += this.options.reduced ? dt * 0.25 : dt;
    U.uTime.value = this.time;
    this.adapt(raw);
    if (this.chilled.length && this.steady > 20 && this.target === this.page) { const page = this.chilled.shift()!; this.warm(storyTime(page) < SWITCH ? this.city : this.above, [page]); }

    if (!this.opening || this.opening.time > INTRO.reveal[0]) this.introClock = Math.min(1, this.introClock + dt / 2.8);
    this.intro = 1 - (1 - this.introClock) ** 3;
    this.cut = clamp(this.cut + (this.cutting ? dt / 0.55 : -dt / 0.9));
    if (this.cut === 1 && this.cutting) { this.cutting(); this.cutting = null; }
    // Chapter jumps can span the whole world; ordinary scrolling just gets a soft tail.
    const page = this.options.reduced ? this.target : this.page + (this.target - this.page) * (1 - Math.exp(-dt * 9));
    this.seek(Math.abs(this.target - page) < 1e-5 ? this.target : page);
    const t = this.t, inCity = t < SWITCH, scene = inCity ? this.city : this.above;
    this.steady = raw < 0.03 ? this.steady + 1 : 0;
    // Pictures further down the page can wait for the opening to finish.
    if (this.uploads.length && !this.opening && ++this.turn % 3 === 0) this.uploads.shift()!();
    this.eased.lerp(this.pointer, 1 - Math.exp(-dt * 3));

    this.place(dt, this.time);

    // Light: golden hour, then the pale world above the clouds, then night.
    if (t < 4.4) blendSky(SKIES.sunset, SKIES.above, smooth(3.45, 4, t));
    else blendSky(SKIES.above, SKIES.night, smooth(4.78, 5.36, t));
    U.uStars.value = smooth(5.08, 5.45, t);
    U.uHaze.value = inCity ? mix(0.0022, 0.0058, smooth(3.4, 4, t)) : mix(0.0034, 0.0016, smooth(5.2, 5.6, t));
    U.uHazeFloor.value = inCity ? 0.1 : 0;
    const opening = this.opening;
    if (opening) this.animateOpening(opening, dt);
    const veil = Math.max(smooth(3.8, 3.97, t) * (1 - smooth(4.0, 4.085, t)), opening ? 0 : 1 - smooth(0.08, 0.85, this.intro), smooth(0, 1, this.cut));
    this.mist.uniforms.uAmount.value = veil;

    if (inCity) this.animateCity(t);
    else this.animateAbove(t);

    planeRoute.at(t, this.offset);
    const spread = Math.min(1, this.camera.aspect * 0.72), o = this.offset, cam = this.camera;
    const forward = new THREE.Vector3(0, 0, -1).applyQuaternion(cam.quaternion);
    const at = new THREE.Vector3(
      o[0] * spread + Math.sin(this.time * 0.7) * 0.35, o[1] + Math.sin(this.time * 1.1) * 0.22, -o[2],
    ).applyQuaternion(cam.quaternion).add(cam.position);
    const level = new THREE.Vector3(forward.x + Math.cos(this.time * 0.35) * 0.25, 0.05 + forward.y * 0.4, forward.z).normalize();
    // Among the balloons it slips away to circle behind them, then comes back to lead on.
    const s = this.skills, aloft = smooth(0.1, 0.3, s) * (1 - smooth(0.74, 0.93, s));
    if (aloft > 0) at.lerp(this.balloons.orbit(this.time, new THREE.Vector3()), aloft);
    // The plane comes down on the water and turns into the boat.
    const landing = smooth(5.5, 5.72, t), folded = smooth(5.7, 5.78, t);
    if (landing > 0) at.lerp(this.lagoon.boat.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(0, 0.8 + (1 - landing) * 5, 0)), landing);
    this.plane.update(at, level, this.time, dt, (inCity ? mix(1, 1.6, aloft) : mix(0.62, 1.3, landing)) * Math.max(0.001, 1 - folded));
    this.plane.group.visible = this.focus < 0.6 && folded < 1 && (!this.opening || this.opening.landed);
    this.opening?.update(cam, this.plane.body);
    if (this.opening && !this.opening.landed) this.plane.clearTrail();

    if (this.sky.parent !== scene) scene.add(this.sky, this.plane.group);
    this.renderer.clear();
    if (!this.opening?.covers) this.renderer.render(scene, cam);
    this.opening?.render(this.renderer);
    if (veil > 0.002) this.renderer.render(this.mistScene, cam);
  };

  /** The hall is behind the camera by the time the lagoon is needed, so only one of them ever renders. */
  private showAbove(t: number) {
    this.gallery.group.visible = t < 5.1;
    this.lagoon.group.visible = t >= 5.1;
  }

  private animateAbove(t: number) {
    this.showAbove(t);
    this.gallery.knot.rotation.y = this.time * 0.18;
    // The cloud sea thins as the camera sinks, so the sun never leaves the frame.
    const thin = 1 - smooth(5.13, 5.36, t);
    this.gallery.clouds.visible = thin > 0.01;
    (this.gallery.clouds.material as THREE.ShaderMaterial).uniforms.uOpacity.value = 0.96 * thin;
    if (t < 5.1) return;
    this.lagoon.letters.forEach((letter, i) => {
      const k = smooth(5.34 + i * 0.04, 5.62 + i * 0.04, t);
      letter.position.y = -24 * (1 - k) - 0.3 + Math.sin(this.time * 0.7 + i * 0.8) * 0.12;
    });
    const { boat } = this.lagoon;
    boat.scale.setScalar(Math.max(0.001, smooth(5.7, 5.78, t)) * 2.1);
    boat.position.y = -0.25 + Math.sin(this.time * 1.1) * 0.12;
    boat.rotation.set(Math.sin(this.time * 0.8) * 0.05, 0.35 + Math.sin(this.time * 0.3) * 0.12, Math.sin(this.time * 1.1 + 1) * 0.06);
  }

  private animateCity(t: number) {
    // The name opens like a gate as the camera crosses the water.
    const open = smooth(0.2, 0.66, t);
    for (const { mesh, home, side, order } of this.cityParts.nameLetters) {
      const reach = 1 + Math.abs(home.x) * 0.02;
      mesh.position.set(home.x + side * open * 21 * reach, home.y + Math.sin(this.time * 0.8 + order) * 0.07 - open * 1.2, home.z + open * Math.abs(home.x) * 0.25);
      mesh.rotation.y = -side * open * 0.55;
      // In the opening the letters swing up out of the water, one after another.
      const risen = this.opening ? spring(clamp((this.opening.time - INTRO.name[0] - order * 0.085) / 0.8)) : 1;
      mesh.rotation.x = (1 - risen) * 1.25;
      mesh.position.y -= (1 - Math.min(1, risen)) * 23;
    }
    this.cityParts.name.visible = t < 1.05;
    this.water.visible = t < 1.2;
    const stand = smooth(0.26, 0.66, t);
    this.cityParts.frame.visible = stand > 0;
    this.cityParts.frame.position.y = 1.9 - (1 - stand) * 12;
    this.cityParts.words.forEach((word, i) => {
      const k = smooth(1.72 + i * 0.05, 2.02 + i * 0.07, t);
      word.visible = k > 0.001 && t < 3.3;
      word.position.y = 10.65 - (1 - k) * 4;
      word.rotation.x = (1 - k) * -1.3;
    });
    this.balloons.update(this.skills, this.time);
    const spiral = t > 2.45;
    this.ribbon.group.visible = spiral;
    if (spiral) this.ribbon.update(clamp(t - 3, -0.6, 1), smooth(0.8, 1.12, this.page - DETOUR), this.time, 1 / 60);
  }

  /**
   * Ease resolution down if the machine can't hold a smooth frame rate, but only one step, so it never looks soft,
   * and bring it back once things have been smooth for a while. Each relapse makes the next try wait longer.
   */
  private adapt(raw: number) {
    if (this.introClock < 1 || raw > 0.25) return;
    this.slow = this.slow * 0.97 + (raw > 0.022 ? 0.03 : 0);
    this.calm = this.slow < 0.05 ? this.calm + raw : 0;
    const floor = this.sharpest * 0.82;
    if (this.slow > 0.6 && this.dpr > floor) {
      this.dpr = Math.max(floor, this.dpr * 0.82);
      this.patience = Math.min(60, this.patience * 2);
    } else if (this.dpr < this.sharpest && this.calm > this.patience && Math.abs(this.target - this.page) < 1e-4) {
      this.dpr = Math.min(this.sharpest, this.dpr / 0.82);
    } else return;
    this.slow = this.calm = 0;
    this.resize();
  }

  dispose() {
    this.disposed = true;
    this.opening?.dispose();
    U.uDusk.value = 0;
    this.setSun(1);
    cancelAnimationFrame(this.frame);
    for (const scene of [this.city, this.above, this.mistScene]) {
      scene.traverse((node) => {
        const mesh = node as THREE.Mesh;
        if (!mesh.isMesh) return;
        mesh.geometry.dispose();
        for (const material of [mesh.material].flat()) {
          const map = (material as THREE.MeshBasicMaterial).map;
          map?.dispose();
          material.dispose();
        }
        (mesh as unknown as { dispose?: () => void }).dispose?.();
      });
    }
    this.renderer.dispose();
  }
}
