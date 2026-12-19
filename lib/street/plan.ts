/** How the posters are hung. Plain data, so the page can size itself without loading the 3D engine. */
export type Plan = { cols: number; rows: number; perLine: number; lines: number };

export function planFor(count: number, aspect: number): Plan {
  const [cols, rows] = aspect < 0.85 ? [2, 2] : aspect < 1.35 ? [4, 1] : [5, 1];
  const perLine = cols * rows;
  return { cols, rows, perLine, lines: Math.ceil(count / perLine) };
}
