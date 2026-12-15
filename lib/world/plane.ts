import * as THREE from 'three';
import { PALETTE, world } from './shared';

const TRAIL = 46;

/** The paper plane that leads the way. */
export class PaperPlane {
  readonly group = new THREE.Group();
  readonly body: THREE.Mesh;
  private readonly trail: THREE.Mesh;
  private readonly history: THREE.Vector3[] = [];
  private readonly velocity = new THREE.Vector3(0, 0, -1);
  private bank = 0;
  private clock = 0;

  constructor() {
    const nose = [0, 0, -1.25], tail = 0.95;
    const tris = [
      [nose, [-0.95, 0.16, tail], [-0.1, 0.1, tail]], [nose, [0.1, 0.1, tail], [0.95, 0.16, tail]],
      [nose, [-0.1, 0.1, tail], [0, -0.38, tail * 0.9]], [nose, [0, -0.38, tail * 0.9], [0.1, 0.1, tail]],
    ];
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(tris.flat(2), 3));
    geometry.computeVertexNormals();
    this.body = new THREE.Mesh(geometry, world(new THREE.MeshLambertMaterial({ color: '#fff6ea', side: THREE.DoubleSide }), { colour: 'extraGlow+=diffuseColor.rgb*.3;' }, 'paper'));
    this.body.castShadow = false;

    const strip = new THREE.BufferGeometry();
    strip.setAttribute('position', new THREE.BufferAttribute(new Float32Array(TRAIL * 6), 3).setUsage(THREE.DynamicDrawUsage));
    strip.setAttribute('aFade', new THREE.Float32BufferAttribute(Array.from({ length: TRAIL * 2 }, (_, i) => 1 - Math.floor(i / 2) / (TRAIL - 1)), 1));
    const idx: number[] = [];
    for (let i = 0; i < TRAIL - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    strip.setIndex(idx);
    this.trail = new THREE.Mesh(strip, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uC: { value: new THREE.Color(PALETTE.cream) } },
      vertexShader: 'attribute float aFade; varying float f; void main(){ f=aFade; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }',
      fragmentShader: 'varying float f; uniform vec3 uC; void main(){ gl_FragColor=vec4(uC,f*f*.75);\n#include <colorspace_fragment>\n}',
    }));
    this.trail.frustumCulled = false;
    this.trail.renderOrder = 30;
    this.group.add(this.body, this.trail);
  }

  clearTrail() { this.history.length = 0; }

  jump(to: THREE.Vector3) {
    this.body.position.copy(to);
    this.history.length = 0;
  }

  update(target: THREE.Vector3, forward: THREE.Vector3, time: number, dt: number, scale: number) {
    const before = this.body.position.clone();
    if (before.distanceToSquared(target) > 3600) this.jump(target);
    else this.body.position.lerp(target, 1 - Math.exp(-dt * 4.2));
    const step = this.body.position.clone().sub(before).divideScalar(Math.max(dt, 0.001));
    const heading = step.add(forward.clone().multiplyScalar(6));
    const turn = new THREE.Vector3().crossVectors(this.velocity, heading).y;
    this.velocity.lerp(heading, 1 - Math.exp(-dt * 3.2));
    this.bank += (THREE.MathUtils.clamp(turn * 0.06, -0.8, 0.8) + Math.sin(time * 0.9) * 0.12 - this.bank) * (1 - Math.exp(-dt * 3));
    const dir = this.velocity.clone().normalize();
    this.body.lookAt(this.body.position.clone().sub(dir));
    this.body.rotateZ(this.bank);
    this.body.rotateX(Math.sin(time * 1.3) * 0.05);
    this.body.scale.setScalar(scale);

    this.clock += dt;
    if (this.clock > 1 / 60 || !this.history.length) {
      this.clock = 0;
      this.history.unshift(this.body.localToWorld(new THREE.Vector3(0, 0, 0.9)));
      if (this.history.length > TRAIL) this.history.pop();
    }
    const array = this.trail.geometry.attributes.position.array as Float32Array;
    const side = new THREE.Vector3(1, 0, 0).applyQuaternion(this.body.quaternion).multiplyScalar(0.06 * scale);
    for (let i = 0; i < TRAIL; i++) {
      const p = this.history[Math.min(i, this.history.length - 1)], k = 1 - i / TRAIL;
      array.set([p.x - side.x * k, p.y - side.y * k + 0.01, p.z - side.z * k, p.x + side.x * k, p.y + side.y * k - 0.01, p.z + side.z * k], i * 6);
    }
    this.trail.geometry.attributes.position.needsUpdate = true;
  }
}
