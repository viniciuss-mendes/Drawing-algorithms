import { type Point, distance, pixelAt } from './geometry.ts';
import { GUIDES } from './guide.ts';
import { type ShapeKind, type Sketch, isLine, stepsOf } from './scene.ts';
import type { Step } from './trace.ts';

export interface Operations {
  readonly additions: number;
  /** Times 2 or 4, which for a whole number is only moving its bits. */
  readonly doublings: number;
  readonly multiplications: number;
  readonly comparisons: number;
  readonly roundings: number;
}

export interface Side {
  readonly kind: ShapeKind;
  readonly pixels: number;
  readonly operations: Operations;
}

export interface Comparison {
  readonly first: Side;
  readonly second: Side;
  readonly both: readonly Point[];
  readonly onlyFirst: readonly Point[];
  readonly onlySecond: readonly Point[];
}

/** Algorithms whose numbers have fractions. The others only use whole ones. */
export const WITH_FRACTIONS: ReadonlySet<ShapeKind> = new Set(['dda', 'wu', 'bezier', 'polygon']);

/** The same shape drawn by each of the other algorithms that can do it. */
export function rivals(sketch: Sketch): Sketch[] {
  const { kind, points } = sketch;
  if (isLine(sketch)) {
    return (['dda', 'bresenham', 'wu'] as const)
      .filter(other => other !== kind)
      .map(other => ({ kind: other, points }));
  }
  const [a, b] = points as [Point, Point];
  if (kind === 'circle') {
    const radius = Math.round(distance(a, b));
    return [{ kind: 'ellipse', points: [a, { x: a.x + radius, y: a.y + radius }] }];
  }
  if (kind === 'ellipse') {
    const [radiusX, radiusY] = [Math.round(Math.abs(b.x - a.x)), Math.round(Math.abs(b.y - a.y))];
    // Only a circle can be drawn by both.
    if (radiusX === radiusY) return [{ kind: 'circle', points: [a, { x: a.x + radiusX, y: a.y }] }];
  }
  return [];
}

/** Puts two algorithms side by side, up to a step or until the end. */
export function compare(first: Sketch, second: Sketch, steps = Infinity): Comparison {
  const stepsA = stepsOf(first).slice(0, steps);
  const stepsB = stepsOf(second).slice(0, steps);
  const a = pixelsOf(stepsA);
  const b = pixelsOf(stepsB);
  return {
    first: { kind: first.kind, pixels: a.size, operations: countOperations(first.kind, stepsA) },
    second: { kind: second.kind, pixels: b.size, operations: countOperations(second.kind, stepsB) },
    both: [...a].filter(([key]) => b.has(key)).map(([, p]) => p),
    onlyFirst: [...a].filter(([key]) => !b.has(key)).map(([, p]) => p),
    onlySecond: [...b].filter(([key]) => !a.has(key)).map(([, p]) => p),
  };
}

function pixelsOf(steps: readonly Step[]): Map<string, Point> {
  return new Map(
    steps.flatMap(step => step.pixels.map(p => [`${p.x},${p.y}`, pixelAt(p)] as const)),
  );
}

/** Adds up the operations written in each line of the listing, for every time that it ran. */
export function countOperations(kind: ShapeKind, steps: readonly Step[]): Operations {
  const costs = GUIDES[kind].code.split('\n').map(costOf);
  const total = { additions: 0, doublings: 0, multiplications: 0, comparisons: 0, roundings: 0 };
  for (const { trace, end = [] } of steps) {
    for (const { line } of [...trace, ...end]) {
      const cost = costs[line - 1]!;
      for (const name of Object.keys(total) as (keyof Operations)[]) total[name] += cost[name];
    }
  }
  return total;
}

/** The operations written in a line of code. */
export function costOf(line: string): Operations {
  const code = line
    .replace(/\/\/.*/, '')
    // A number such as -1 is not a subtraction.
    .replace(/([?:(,=]\s*)-(?=\d)/g, '$1');
  const count = (pattern: RegExp) => code.match(pattern)?.length ?? 0;
  const doublings = count(/\b[24] \*/g);
  return {
    additions: count(/\+\+|--|[+-]=?/g),
    doublings,
    multiplications: count(/[*/]/g) - doublings,
    comparisons: count(/[!=]==|[<>]=?|Math\.(abs|max)/g),
    roundings: count(/Math\.(round|floor|ceil)/g),
  };
}
