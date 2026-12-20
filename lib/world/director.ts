import { TOWER } from './city';
import { FRAMES, FRAME_SIZE, halfWidth } from './gallery';
import { LAGOON } from './lagoon';
import { DETOUR, WORK_STOP_STEP, WORK_STOPS } from './route';

/** t, camera xyz, look-at xyz, subject shift x / y (fraction of the viewport, landscape / portrait). */
type Key = [t: number, px: number, py: number, pz: number, lx: number, ly: number, lz: number, sx?: number, sy?: number];

const fill = (keys: Key[]) => keys.map((k) => Array.from({ length: 9 }, (_, i) => k[i] ?? 0));

/** Monotone cubic interpolation: smooth speed changes, no overshoot through walls. */
class Track {
  private readonly m: number[][];
  constructor(private readonly keys: number[][]) {
    const n = keys.length, dims = keys[0].length - 1;
    this.m = keys.map(() => new Array<number>(dims).fill(0));
    for (let d = 0; d < dims; d++) {
      const slope = (i: number) => (keys[i + 1][d + 1] - keys[i][d + 1]) / (keys[i + 1][0] - keys[i][0]);
      for (let i = 1; i < n - 1; i++) {
        const a = slope(i - 1), b = slope(i), ha = keys[i][0] - keys[i - 1][0], hb = keys[i + 1][0] - keys[i][0];
        this.m[i][d] = a * b <= 0 ? 0 : (3 * (ha + hb)) / ((2 * hb + ha) / a + (hb + 2 * ha) / b);
      }
    }
  }
  at(t: number, out: number[]) {
    const k = this.keys, n = k.length;
    if (t <= k[0][0]) { for (let d = 0; d < out.length; d++) out[d] = k[0][d + 1]; return out; }
    if (t >= k[n - 1][0]) { for (let d = 0; d < out.length; d++) out[d] = k[n - 1][d + 1]; return out; }
    let i = 0;
    while (t > k[i + 1][0]) i++;
    const h = k[i + 1][0] - k[i][0], s = (t - k[i][0]) / h, s2 = s * s, s3 = s2 * s;
    for (let d = 0; d < out.length; d++) {
      out[d] = (2 * s3 - 3 * s2 + 1) * k[i][d + 1] + (s3 - 2 * s2 + s) * h * this.m[i][d] + (-2 * s3 + 3 * s2) * k[i + 1][d + 1] + (s3 - s2) * h * this.m[i + 1][d];
    }
    return out;
  }
}

/** Where the camera rests among the balloons: over the rooftops, with the sun low on the left. */
export const SKILLS_STAGE = { eye: [-80, 61, -240] as const, look: [-78, 88, -335] as const };

/** Timed by page progress, unlike the other routes, because it includes the skills detour. */
export function cityRoute(portrait: boolean) {
  const p = portrait;
  const keys: Key[] = [
    [0, 0, 4.5, p ? 62 : 61, 0, p ? 12 : 10.5, -18, 0, 0],
    [0.3, 0, 4.2, 48, 0, 9.5, -22, 0, 0],
    [0.62, 0, 3.3, 8, 0, 7, -58, 0, 0],
    [0.86, 0, 3.6, -26, 0, 5.4, -80, 0, 0],
    [1.06, 0, 4.4, -56, 0, 5.4, -97, 0, 0],
    [1.24, p ? 0 : 1, 5.2, p ? -75 : -78, 0, 6, -97, p ? 0 : 0.2, p ? 0.2 : 0],
    [1.68, p ? 0.6 : 2.2, 5, p ? -77 : -80.5, 0, 6, -97, p ? 0 : 0.2, p ? 0.2 : 0],
    [1.86, 9.4, 5, -90, 3, 6.2, -116, 0, 0],
    [2.0, 7.2, 4.6, -107, 0, 8.6, -140, 0, 0],
    [2.16, 1.6, 4.1, -118, 0, 8.4, -150, 0, p ? 0.06 : 0],
    [2.4, -1.8, 4, -151, 0, 8.6, -186, 0, p ? 0.06 : 0],
    [2.64, 1.8, 4, -190, 0, 9, -228, 0, p ? 0.06 : 0],
    [2.86, 0, 4.4, -228, 0, 18, -290, 0, 0],
  ];
  // Spiral up the tower.
  const turns = 1.3, steps = 18, far = p ? 52 : 41;
  for (let i = 0; i <= steps; i++) {
    const k = i / steps, a = k * turns * Math.PI * 2, r = far - k * 5;
    const y = 9 + 100 * k ** 1.06, t = 3.04 + k * 0.84;
    keys.push([t, TOWER.x + Math.sin(a) * r, y, TOWER.z + Math.cos(a) * r, TOWER.x, y + 13 * (1 - k * 1.1), TOWER.z, p ? 0 : -0.13 * Math.min(1, k * 6), p ? 0.1 : 0]);
  }
  for (const key of keys) if (key[0] >= DETOUR) key[0] += 1;
  // Up off the street, a slow drift among the balloons, then one long glide down across the square to the foot of the tower.
  const { eye: [ex, ey, ez], look: [lx, ly, lz] } = SKILLS_STAGE, d = DETOUR;
  const detour: Key[] = [
    [d, -2, 13, -244, -6, 36, -320],
    [d + 0.13, -36, 44, -246, -62, 72, -328],
    [d + 0.3, ex, ey, ez + 0.8, lx, ly, lz],
    [d + 0.76, ex, ey + 0.2, ez - 0.8, lx, ly + 0.2, lz],
    [d + 0.9, -46, 41, -286, -16, 50, TOWER.z],
  ];
  keys.splice(keys.findIndex((k) => k[0] > d), 0, ...detour);
  const last = keys[keys.length - 1];
  keys.push([5.02, last[1] * 0.8, 136, TOWER.z + (last[3] - TOWER.z) * 0.8, 0, 150, TOWER.z - 10, 0, 0]);
  return new Track(fill(keys));
}

export function skyRoute(portrait: boolean) {
  const keys: Key[] = [[3.96, 0, 3.6, 9, 0, 4, -22, 0, 0], [4.02, 0, 3.5, 5, 0, 3.8, -26, 0, 0]];
  // The camera lingers at each frame for a fixed share of the distance between stops.
  const { y } = FRAME_SIZE, linger = WORK_STOP_STEP * 0.28;
  FRAMES.forEach(({ z, side }, i) => {
    const t = 4 + WORK_STOPS[i], wall = side * (halfWidth(z) - 0.4);
    const cx = portrait ? -side * 5.6 : -side * 1.6, dz = portrait ? 3.4 : 5.4;
    const shift = portrait ? 0 : -side * 0.03;
    keys.push([t - linger, cx, 3.3, z + dz + 0.7, wall, y, z + 0.15, shift, portrait ? 0.1 : 0]);
    keys.push([t + linger, cx + side * 0.25, 3.3, z + dz - 0.7, wall, y, z - 0.15, shift, portrait ? 0.1 : 0]);
    // Swing back to the middle of the hall two thirds of the way to the next frame.
    const next = FRAMES[i + 1];
    if (next) keys.push([t + WORK_STOP_STEP / 2, 0, 3.5, z + dz - 0.7 + 0.675 * (next.z - z + 1.4), 0, 4.1, z - 32, 0, 0]);
  });
  keys.push(
    [4.95, 0, 3.6, -114, 0, 4.4, -150, 0, 0],
    [5.08, 0, 4.6, -131, 0, 6.4, -195, 0, 0],
    [5.2, 0, -1, -146, 0, 0.6, -210, 0, 0],
    // Down through the cloud sea and out underneath it, facing the same sun all the way.
    [5.34, 0, -24, -162, 0, -25, -230, 0, 0],
    [5.56, 0, LAGOON.y + 13, LAGOON.z + 8, 0, LAGOON.y + 12, LAGOON.z - 62, 0, 0],
    [5.78, 0, LAGOON.y + 6.6, LAGOON.z + 2, 0, LAGOON.y + 7.4, LAGOON.z - 70, 0, portrait ? 0.08 : 0.04],
    [6, 0, LAGOON.y + 6, LAGOON.z, 0, LAGOON.y + 7, LAGOON.z - 70, 0, portrait ? 0.08 : 0.04],
  );
  return new Track(fill(keys));
}

/** Plane position relative to the camera: right, up, forward. */
export const planeRoute = new Track([
  [0, 5.6, -1.9, 15], [0.35, 3.4, -0.4, 14], [0.7, 0.4, -0.6, 13], [1.05, 0, 0.2, 14], [1.3, -6.4, 2.6, 15], [1.66, -7, 2.9, 15],
  [1.9, 0.6, 0.2, 13], [2.2, 2.2, -0.7, 13], [2.5, -2.4, -0.5, 13], [2.8, 0.6, 0.6, 13], [3.1, -5.4, 1, 15], [3.5, -6.6, 3, 16], [3.88, -2, 3, 14],
  // In the gallery it crosses to the wall opposite each frame.
  [4.04, 0.8, 0.8, 9], ...WORK_STOPS.map((s, i) => [4 + s, i % 2 ? -4 : 4, 1.9, 9]), [4.95, 0, 0.6, 10],
  [5.2, 1.6, 1.2, 13], [5.5, 0.5, 1.4, 16], [6, 0, 1, 16],
]);
