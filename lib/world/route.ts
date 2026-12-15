/** Shared between the 3D world and the interface. Chapter order matches `chapters` in lib/content. */
export const WORK_STOPS = [0.115, 0.265, 0.415, 0.565, 0.715, 0.865];
/** Where "jump to chapter" links land, as local progress through that chapter. */
export const ARRIVE: Record<string, number> = { top: 0, about: 0.42, make: 0.2, designs: 0.4, work: WORK_STOPS[0], contact: 1 };
export const ABOUT_WINDOW: [number, number] = [0.22, 0.72];
export const MAKE_WINDOW: [number, number] = [0.12, 0.86];
export const DESIGNS_WINDOW: [number, number] = [0.1, 0.82];
