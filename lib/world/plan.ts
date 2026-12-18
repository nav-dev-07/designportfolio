import { projects } from '../content';

/** Floor plan of the sky gallery. Plain data, so the interface can draw it without loading the 3D engine. */
export const HALL_PLAN = { start: 12, end: -124 };
export const halfWidth = (z: number) => 10 + 1.3 * Math.sin(z * 0.085 + 0.6) + 0.6 * Math.sin(z * 0.19);
/** One frame per project, alternating walls, spread evenly from z -16 to -106. */
export const FRAME_COUNT = projects.length;
export const FRAME_SPACING = 90 / (FRAME_COUNT - 1);
export const FRAME_PLAN = Array.from({ length: FRAME_COUNT }, (_, i) => ({ z: -16 - i * FRAME_SPACING, side: i % 2 ? 1 : -1 }));
