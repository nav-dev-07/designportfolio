import { chapters } from '../content';
import { FRAME_COUNT } from './plan';

/** Shared between the 3D world and the interface. Chapter order matches `chapters` in lib/content. */
export const WORK_STOP_STEP = 0.75 / (FRAME_COUNT - 1);
export const WORK_STOPS = Array.from({ length: FRAME_COUNT }, (_, i) => 0.115 + i * WORK_STOP_STEP);
/**
 * Skills is a detour: the camera leaves the street, and the rest of the world waits for it.
 * Scenes are timed by the story clock, which stands still at this chapter and runs one behind after it.
 */
export const DETOUR = chapters.findIndex((c) => c.id === 'skills');
export const storyTime = (progress: number) => (progress <= DETOUR ? progress : Math.max(DETOUR, progress - 1));
/** Where "jump to chapter" links land, as local progress through that chapter. */
export const ARRIVE: Record<string, number> = { top: 0, about: 0.42, make: 0.2, skills: 0.38, designs: 0.4, work: WORK_STOPS[0], contact: 1 };
export const ABOUT_WINDOW: [number, number] = [0.22, 0.72];
export const MAKE_WINDOW: [number, number] = [0.12, 0.86];
export const SKILLS_WINDOW: [number, number] = [0.26, 0.79];
export const DESIGNS_WINDOW: [number, number] = [0.1, 0.82];
