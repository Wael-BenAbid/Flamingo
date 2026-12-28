/** How sharp the sea is drawn: 1 is full. It goes down when the device cannot keep up, and comes back up after. */
export const LOWEST = 0.5;
const SLOW = 27, QUICK = 20, HOPELESS = 95;

export function sharpness() {
  let scale = 1, calm = 0, patience = 4, justRaised = false, rest = 0, stuck = 0;
  /** The first of a series of reductions: did they help? */
  let start: { scale: number; pace: number } | null = null, tries = 0;

  return {
    get scale() { return scale; },
    /** `pace`: usual milliseconds between two images, over the last ones. Says true when the sea should stop. */
    next(pace: number): boolean {
      stuck = pace > HOPELESS && scale <= LOWEST ? stuck + 1 : 0;
      if (stuck >= 3) return true;
      if (rest > 0) { rest--; return false; }
      if (pace > SLOW) {
        calm = 0;
        // Raising was too much: wait longer before the next try.
        if (justRaised) patience = Math.min(64, patience * 2);
        justRaised = false;
        // A phone saving its battery shows 30 images per second whatever we draw: a blur would be for nothing.
        if (start && tries >= 2 && pace < 50 && pace > start.pace * 0.9) {
          scale = start.scale;
          start = null;
          tries = 0;
          rest = 40;
          return false;
        }
        if (scale > LOWEST) {
          start ??= { scale, pace };
          tries++;
          scale = Math.max(LOWEST, scale * (pace > 45 ? 0.7 : 0.86));
        }
        return false;
      }
      start = null;
      tries = 0;
      if (pace > QUICK) { calm = 0; justRaised = false; return false; }
      if (scale < 1 && ++calm >= patience) { scale = Math.min(1, scale * 1.2); calm = 0; justRaised = true; }
      else if (calm > 1) justRaised = false;
      return false;
    },
  };
}
