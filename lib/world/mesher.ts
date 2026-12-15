import * as THREE from 'three';

export type Win = { cell: number; floor: number; type: number; seed: number };

/** Collects boxes, lathes and loose geometry into one vertex-coloured mesh. */
export class Mesher {
  private p: number[] = [];
  private n: number[] = [];
  private c: number[] = [];
  private w: number[] = [];

  private vert(x: number, y: number, z: number, nx: number, ny: number, nz: number, col: THREE.Color, w: number[]) {
    this.p.push(x, y, z);
    this.n.push(nx, ny, nz);
    this.c.push(col.r, col.g, col.b);
    this.w.push(w[0], w[1], w[2], w[3]);
  }

  box(cx: number, y: number, cz: number, w: number, h: number, d: number, col: THREE.Color, rot = 0, win?: Win, topCol?: THREE.Color) {
    const cos = Math.cos(rot), sin = Math.sin(rot), hw = w / 2, hd = d / 2;
    const at = (x: number, z: number): [number, number] => [cx + x * cos + z * sin, cz - x * sin + z * cos];
    const corners: [number, number][] = [[-hw, hd], [hw, hd], [hw, -hd], [-hw, -hd]];
    const normals: [number, number][] = [[0, 1], [1, 0], [0, -1], [-1, 0]];
    const floors = win ? Math.max(1, Math.round(h / win.floor)) : 0;
    for (let i = 0; i < 4; i++) {
      const a = corners[i], b = corners[(i + 1) % 4];
      const [ax, az] = at(...a), [bx, bz] = at(...b);
      const nx = normals[i][0] * cos + normals[i][1] * sin, nz = -normals[i][0] * sin + normals[i][1] * cos;
      const cells = win ? Math.max(1, Math.round((i % 2 ? d : w) / win.cell)) : 0;
      const t = win?.type ?? 0, s = (win?.seed ?? 0) + i * 3.1;
      const q: [number, number, number, number[]][] = [
        [ax, y, az, [0, 0, t, s]], [bx, y, bz, [cells, 0, t, s]],
        [bx, y + h, bz, [cells, floors, t, s]], [ax, y + h, az, [0, floors, t, s]],
      ];
      for (const k of [0, 1, 2, 0, 2, 3]) this.vert(q[k][0], q[k][1], q[k][2], nx, 0, nz, col, q[k][3]);
    }
    const top = corners.map((c) => at(...c));
    for (const k of [0, 1, 2, 0, 2, 3]) this.vert(top[k][0], y + h, top[k][1], 0, 1, 0, topCol ?? col, [0, 0, 0, 0]);
  }

  /** Surface of revolution. Profile entries are [radius, y, colour, window type]. */
  lathe(cx: number, cz: number, profile: [number, number, THREE.Color, number?][], seg: number, win?: Win, flat = false) {
    for (let i = 0; i < profile.length - 1; i++) {
      const [r0, y0, col, type = 0] = profile[i], [r1, y1] = profile[i + 1];
      const slope = Math.atan2(r0 - r1, y1 - y0), ny = Math.sin(slope), nr = Math.cos(slope);
      const cells = win ? Math.max(1, Math.round((Math.PI * (r0 + r1)) / win.cell)) : 0;
      const floors = win ? Math.max(1, Math.round((y1 - y0) / win.floor)) : 0;
      for (let j = 0; j < seg; j++) {
        const a0 = (j / seg) * Math.PI * 2, a1 = ((j + 1) / seg) * Math.PI * 2, am = (a0 + a1) / 2;
        const n0 = flat ? am : a0, n1 = flat ? am : a1;
        const u0 = (j / seg) * cells, u1 = ((j + 1) / seg) * cells, s = (win?.seed ?? 0) + i;
        const q: [number, number, number, number, number[]][] = [
          [r0, y0, a0, n0, [u0, 0, type, s]], [r1, y1, a0, n0, [u0, floors, type, s]],
          [r1, y1, a1, n1, [u1, floors, type, s]], [r0, y0, a1, n1, [u1, 0, type, s]],
        ];
        for (const k of [0, 1, 2, 0, 2, 3]) {
          const [r, y, a, na, w] = q[k];
          this.vert(cx + Math.cos(a) * r, y, cz + Math.sin(a) * r, Math.cos(na) * nr, ny, Math.sin(na) * nr, col, w);
        }
      }
    }
  }

  geometry(geo: THREE.BufferGeometry, matrix: THREE.Matrix4, col: THREE.Color) {
    const g = (geo.index ? geo.toNonIndexed() : geo.clone()).applyMatrix4(matrix);
    const p = g.attributes.position, n = g.attributes.normal;
    for (let i = 0; i < p.count; i++) this.vert(p.getX(i), p.getY(i), p.getZ(i), n.getX(i), n.getY(i), n.getZ(i), col, [0, 0, 0, 0]);
    g.dispose();
  }

  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.setAttribute('aWin', new THREE.Float32BufferAttribute(this.w, 4));
    return g;
  }
}
