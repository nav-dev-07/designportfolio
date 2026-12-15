/** Floor plan of the sky gallery. Plain data, so the interface can draw it without loading the 3D engine. */
export const HALL_PLAN = { start: 12, end: -124 };
export const halfWidth = (z: number) => 10 + 1.3 * Math.sin(z * 0.085 + 0.6) + 0.6 * Math.sin(z * 0.19);
export const FRAME_PLAN = [-16, -34, -52, -70, -88, -106].map((z, i) => ({ z, side: i % 2 ? 1 : -1 }));
