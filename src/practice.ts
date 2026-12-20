import type { Point } from './geometry.ts';
import { type ShapeKind, type Sketch, stepsOf } from './scene.ts';
import type { Step } from './trace.ts';

/** Algorithms with one pixel to guess at a time. */
export const PRACTICE_KINDS = ['bresenham', 'dda', 'circle'] as const satisfies ShapeKind[];
export type PracticeKind = (typeof PRACTICE_KINDS)[number];

export function canPractise(sketch: Sketch): sketch is Sketch & { kind: PracticeKind } {
  return PRACTICE_KINDS.includes(sketch.kind as PracticeKind) && stepsOf(sketch).length > 1;
}

/** An exercise: the first pixel is given, and each of the others has to be guessed. */
export class Practice {
  readonly sketch: Sketch;
  readonly #steps: readonly Step[];
  #done = 1;
  #right = 0;
  #missed = false;

  constructor(sketch: Sketch) {
    this.sketch = sketch;
    this.#steps = stepsOf(sketch);
  }

  /** How many steps are already on display. */
  get done(): number {
    return this.#done;
  }

  get guessed(): number {
    return this.#done - 1;
  }

  /** Steps guessed without any mistake or help. */
  get right(): number {
    return this.#right;
  }

  get total(): number {
    return this.#steps.length - 1;
  }

  /** The step to guess, or null when the exercise is over. */
  get next(): Step | null {
    return this.#steps[this.#done] ?? null;
  }

  /** Moves on when the pixel is right. In a circle, any of the mirrored ones is. */
  answer(point: Point): boolean {
    const right = this.next?.pixels.some(p => p.x === point.x && p.y === point.y) ?? false;
    if (right) this.#advance();
    else this.#missed = true;
    return right;
  }

  /** Shows the step, which then does not count as right. */
  reveal(): void {
    this.#missed = true;
    this.#advance();
  }

  #advance(): void {
    if (!this.next) return;
    if (!this.#missed) this.#right++;
    this.#missed = false;
    this.#done++;
  }
}

/** An exercise that fits in the closest zoom and takes about a dozen guesses. */
export function randomExercise(kind: PracticeKind, random: () => number = Math.random): Sketch {
  const between = (min: number, max: number) => min + Math.floor(random() * (max - min + 1));
  if (kind === 'circle') {
    const radius = between(6, 9);
    return { kind, points: [{ x: 0, y: 0 }, { x: radius, y: 0 }] };
  }
  // Straight and diagonal lines have nothing to decide.
  const long = between(9, 14);
  const short = between(2, long - 2);
  const tall = random() < 0.5;
  const size = tall ? { x: short, y: long } : { x: long, y: short };
  const [signX, signY] = [random() < 0.5 ? 1 : -1, random() < 0.5 ? 1 : -1];
  const a = { x: -signX * Math.floor(size.x / 2), y: -signY * Math.floor(size.y / 2) };
  return { kind, points: [a, { x: a.x + signX * size.x, y: a.y + signY * size.y }] };
}
