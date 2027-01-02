/** Every duration (in seconds) and easing of the shop. The layout gives the same values to the stylesheet. */
export const MOTION = {
  /** Button presses, colour changes. */
  tap: 0.12,
  feedback: 0.16,
  /** Bag drawer and the "added" panel. */
  panel: 0.2,
  /** Wall: into a product, or back. At most 0.5. */
  zoom: 0.4,
  /** Wall: one product to the next. At most 0.4. */
  step: 0.32,
  /** Product image to the bag. */
  fly: 0.42,
} as const;

export const EASE = { move: 'power3.out', css: 'cubic-bezier(.22,.8,.2,1)' } as const;

export const motionVars = {
  '--ease': EASE.css,
  ...Object.fromEntries(Object.entries(MOTION).map(([name, seconds]) => [`--t-${name}`, `${seconds}s`])),
} as React.CSSProperties;

export const reducedMotion = () => window.matchMedia('(prefers-reduced-motion:reduce)').matches;
