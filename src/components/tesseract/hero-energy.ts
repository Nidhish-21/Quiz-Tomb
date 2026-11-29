/* ==================================================================
   Hero energy channel — pointer tilt + CTA pulse, render-free.
   ==================================================================
   Pointer moves and CTA hovers are plain DOM events. Writing them into
   React state would re-render the canvas host on every mouse move (and
   break the React Compiler rule against setState inside effects), so the
   raw values live in this module and the frame loop smooths them on its
   own clock. Nothing here is React state; nothing here renders.
   ================================================================== */

/** Maximum 4D tilt (radians) applied at the far edges of the viewport. */
const TILT_MAX = 0.4;
/** Focal pull (4D perspective units) toward the top / bottom of the viewport. */
const FOCAL_MAX = 0.3;
/** How much the interaction pulse multiplies rotation speed / breathing depth. */
const PULSE_SPEED = 0.85;
const PULSE_BREATH = 1.1;

export const heroEnergy = {
  /** smoothed pointer position, -1..1, viewport-relative */
  px: 0,
  py: 0,
  /** smoothed XW / YW plane tilt, radians */
  tiltX: 0,
  tiltY: 0,
  /** smoothed focal-depth offset added to the 4D perspective distance */
  focal: 0,
  /** smoothed 0..1 interaction pulse (CTA hover, card focus) */
  pulse: 0,
};

let rawX = 0;
let rawY = 0;
let engaged = 0;

/** Track a passive pointermove anywhere in the hero. */
export function heroPointerMove(clientX: number, clientY: number): void {
  const w = typeof window === "undefined" ? 1 : window.innerWidth || 1;
  const h = typeof window === "undefined" ? 1 : window.innerHeight || 1;
  rawX = (clientX / w) * 2 - 1;
  rawY = (clientY / h) * 2 - 1;
}

/** Pointer (or focus) left the hero: ease the field back to centre. */
export function heroPointerReset(): void {
  rawX = 0;
  rawY = 0;
}

/** A primary CTA / the sample card took the pointer or the keyboard focus. */
export function engageHeroEnergy(): void {
  engaged = Math.min(engaged + 1, 4);
}

export function releaseHeroEnergy(): void {
  engaged = Math.max(engaged - 1, 0);
}

/**
 * Rotation-speed / breathing multipliers for a pulse level (0..1). Every
 * engaged zone adds a little, so two CTAs pulse harder than one.
 */
export function pulseGains(level: number): { speed: number; breath: number } {
  return { speed: 1 + PULSE_SPEED * level, breath: 1 + PULSE_BREATH * level };
}

/**
 * Advance the smoothed values. Called once per rendered frame with the frame
 * delta in seconds, so the easing is frame-rate independent.
 */
export function updateHeroEnergy(dt: number): void {
  const k = Math.min(1, 1 - Math.pow(0.002, dt));
  heroEnergy.px += (rawX - heroEnergy.px) * k;
  heroEnergy.py += (rawY - heroEnergy.py) * k;
  heroEnergy.tiltX = heroEnergy.px * TILT_MAX;
  heroEnergy.tiltY = heroEnergy.py * TILT_MAX;
  heroEnergy.focal = -heroEnergy.py * FOCAL_MAX;
  const target = engaged > 0 ? 1 : 0;
  heroEnergy.pulse += (target - heroEnergy.pulse) * Math.min(1, k * 1.8);
}