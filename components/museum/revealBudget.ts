/**
 * Paces how many runway models appear for the first time in one frame.
 *
 * A model's first frame on screen uploads its texture and builds its mipmaps.
 * Thirty of those in one frame, plus the walls and reflections, made a single
 * GPU job long enough that the Intel driver reset the chip (it allows about
 * 0.64 s before it must hand the GPU to the desktop): the hall went white on
 * a cold load. One new model per frame spreads that over half a second.
 */
export const MAX_FIRST_REVEALS_PER_FRAME = 1;

let currentFrame = -1;
let revealedThisFrame = 0;

/** True if a model may appear for the first time during `frame`. */
export function takeFirstReveal(frame: number): boolean {
  if (frame !== currentFrame) {
    currentFrame = frame;
    revealedThisFrame = 0;
  }
  if (revealedThisFrame >= MAX_FIRST_REVEALS_PER_FRAME) return false;
  revealedThisFrame += 1;
  return true;
}

/** For tests. */
export function resetRevealBudget() {
  currentFrame = -1;
  revealedThisFrame = 0;
}
