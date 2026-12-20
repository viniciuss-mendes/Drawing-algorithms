import type { Point, Segment } from './geometry.ts';

/** A line of the listing in guide.ts that ran, counted from 1. */
export interface TraceLine {
  readonly line: number;
  /** The same line with the values of that moment, such as "6 > -4". */
  readonly note?: string;
  /** For a condition, whether it was true. */
  readonly taken?: boolean;
}

/** What an algorithm did to reach its next pixels: the lines it ran, and its variables then. */
export interface Step {
  readonly pixels: readonly Point[];
  /** How strong each pixel is, from 0 to 1. Without it, all of them are fully lit. */
  readonly strengths?: readonly number[];
  readonly values: Readonly<Record<string, number>>;
  readonly trace: readonly TraceLine[];
  /** Only in the last step: what still ran after it, until the algorithm ended. */
  readonly end?: readonly TraceLine[];
  /** Lines that help to see where the pixels come from. */
  readonly guides?: readonly Segment[];
}

/** Writes down the steps of an algorithm while it runs. */
export class Recorder {
  readonly #steps: Step[] = [];
  #trace: TraceLine[] = [];

  run(...lines: number[]): void {
    for (const line of lines) this.#trace.push({ line });
  }

  /** A line that gives a value worth seeing. */
  note(line: number, value: number | string): void {
    this.#trace.push({ line, note: typeof value === 'number' ? short(value) : value });
  }

  /** A condition. Returns its result, so that the record and the algorithm cannot disagree. */
  check(line: number, left: number, operator: Operator, right: number): boolean {
    const taken = COMPARE[operator](left, right);
    this.#trace.push({ line, note: `${short(left)} ${operator} ${short(right)}`, taken });
    return taken;
  }

  /** Ends a step, with everything that ran since the one before. */
  step(step: Omit<Step, 'trace' | 'end'>): void {
    this.#steps.push({ ...step, trace: this.#trace });
    this.#trace = [];
  }

  finish(): Step[] {
    const last = this.#steps.pop();
    return last ? [...this.#steps, { ...last, end: this.#trace }] : [];
  }
}

const COMPARE = {
  '<': (a: number, b: number) => a < b,
  '<=': (a: number, b: number) => a <= b,
  '>': (a: number, b: number) => a > b,
  '>=': (a: number, b: number) => a >= b,
};
type Operator = keyof typeof COMPARE;

/** At most two decimals, and never "-0". */
export function short(value: number): string {
  return String(Number(value.toFixed(2)) + 0);
}
