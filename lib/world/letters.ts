import * as THREE from 'three';
import glyphData from './glyphs.json';

type Cmd = (string | number)[];
const glyphs = glyphData.glyphs as unknown as Record<string, { w: number; c: Cmd[] }>;
const CAP = glyphData.cap;
const KERN = glyphData.kern as Record<string, number>;

function shapesFor(char: string): THREE.Shape[] {
  const contours: THREE.Vector2[][] = [];
  let path = new THREE.Path();
  const close = () => {
    const pts = path.getPoints(7);
    if (pts.length > 2) contours.push(pts);
    path = new THREE.Path();
  };
  for (const [op, ...raw] of glyphs[char].c) {
    const n = raw as number[];
    if (op === 'm') path.moveTo(n[0], n[1]);
    else if (op === 'l') path.lineTo(n[0], n[1]);
    else if (op === 'q') path.quadraticCurveTo(n[0], n[1], n[2], n[3]);
    else close();
  }
  // TrueType: outer contours and counters wind in opposite directions.
  const area = (p: THREE.Vector2[]) => THREE.ShapeUtils.area(p);
  const sorted = contours.sort((a, b) => Math.abs(area(b)) - Math.abs(area(a)));
  if (!sorted.length) return [];
  const sign = Math.sign(area(sorted[0]));
  const solids = sorted.filter((c) => Math.sign(area(c)) === sign).map((c) => new THREE.Shape(c));
  const inside = (p: THREE.Vector2, poly: THREE.Vector2[]) => {
    let hit = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const a = poly[i], b = poly[j];
      if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) hit = !hit;
    }
    return hit;
  };
  for (const hole of sorted.filter((c) => Math.sign(area(c)) !== sign)) {
    const owner = solids.find((s) => inside(hole[0], s.getPoints(1)));
    owner?.holes.push(new THREE.Path(hole));
  }
  return solids;
}

export type Letter = { geometry: THREE.BufferGeometry; x: number; width: number };

/** Extruded display-face glyphs. Each geometry is centred on x, sits on y = 0 and has the given cap height. */
export function buildWord(text: string, height: number, depth: number, tracking = 0.06) {
  const k = height / CAP;
  const letters: Letter[] = [];
  let x = 0;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === ' ') { x += 210 * k; continue; }
    const width = glyphs[ch].w * k;
    const bevel = Math.min(height * 0.012, depth * 0.1);
    const geometry = new THREE.ExtrudeGeometry(shapesFor(ch), {
      depth: depth / k, bevelEnabled: true, bevelSize: bevel / k, bevelThickness: bevel / k, bevelOffset: -bevel / k, bevelSegments: 2, curveSegments: 4,
    });
    geometry.scale(k, k, k);
    geometry.translate(-width / 2, 0, -depth / 2);
    letters.push({ geometry, x: x + width / 2, width });
    x += width + tracking * height + (KERN[ch + (text[i + 1] ?? '')] ?? 0) * k;
  }
  const total = x - tracking * height;
  for (const letter of letters) letter.x -= total / 2;
  return { letters, width: total };
}
