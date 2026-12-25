export const MOTION_EASE = [0.16, 1, 0.3, 1] as const;

export const MOTION_DURATION = {
  micro: 0.16,
  standard: 0.24,
  page: 0.32,
  reveal: 0.45,
} as const;

export const MOTION_SPRING = {
  nav: { type: 'spring' as const, stiffness: 440, damping: 38, mass: 0.8 },
  panel: { type: 'spring' as const, stiffness: 360, damping: 34, mass: 0.9 },
};
