import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mix } from '../src/curve.ts';
import { type Point, pixelAt } from '../src/geometry.ts';
import { GUIDES, explain } from '../src/guide.ts';
import { bresenhamLine } from '../src/raster.ts';
import { type ShapeKind, type Sketch, stepsOf } from '../src/scene.ts';

const p = (x: number, y: number): Point => ({ x, y });

interface Run {
  /** The lines that ran, in order. */
  readonly lines: number[];
  /** The pixels of each time that something was lit, as "x,y". */
  readonly lit: string[][];
}

/**
 * Runs the code that the page shows, with a call before each line that writes down its number. The
 * drawing functions that it mentions are given here.
 */
function runListing(kind: ShapeKind, values: Record<string, unknown>): Run {
  const lines: number[] = [];
  const lit: string[][] = [];
  const light = (...pixels: [number, number][]) =>
    void lit.push([...new Set(pixels.map(([x, y]) => `${Math.round(x) + 0},${Math.round(y) + 0}`))]);
  const around = (x: number, y: number): [number, number][] => [[x, y], [-x, y], [x, -y], [-x, -y]];
  const tools = {
    mix,
    round: pixelAt,
    plot: (x: number, y: number, strength = 1) => light(...(strength > 0 ? [[x, y] as [number, number]] : [])),
    plotFourTimes: (x: number, y: number) => light(...around(x, y)),
    plotEightTimes: (x: number, y: number) => light(...around(x, y), ...around(y, x)),
    drawLine: (a: Point, b: Point) =>
      light(...bresenhamLine(a, b).flatMap(s => s.pixels.map((q): [number, number] => [q.x, q.y]))),
    plotRow: (left: number, right: number, y: number) =>
      light(...Array.from({ length: right - left }, (_, i): [number, number] => [left + i, y])),
    ...values,
  };
  const code = GUIDES[kind].code.split('\n').map((text, i) => {
    const hit = `$hit(${i + 1})`;
    if (/^\s*(\/\/|\})/.test(text)) return text;
    if (/^\s*(while|if) \(/.test(text)) return text.replace('(', `(${hit}, `);
    if (/^\s*for \(/.test(text)) return `${text} ${hit};`;
    return `${hit}; ${text}`;
  });
  new Function('$hit', ...Object.keys(tools), code.join('\n'))(
    (line: number) => void lines.push(line),
    ...Object.values(tools),
  );
  return { lines, lit };
}

/** The same record, from the code that draws. */
function recorded(sketch: Sketch): { lines: number[]; pixels: string[] } {
  const steps = stepsOf(sketch);
  return {
    lines: steps.flatMap(s => [...s.trace, ...(s.end ?? [])]).map(t => t.line),
    pixels: steps.flatMap(s => s.pixels.map(q => `${q.x},${q.y}`)),
  };
}

function checkSame(sketch: Sketch, values: Record<string, unknown>): void {
  const run = runListing(sketch.kind, values);
  const real = recorded(sketch);
  const name = JSON.stringify(sketch);
  assert.deepEqual(run.lines, real.lines, name);
  // Within a step, the order of mirrored pixels does not matter.
  assert.deepEqual(run.lit.flat().toSorted(), real.pixels.toSorted(), name);
}

const ENDS: Point[] = [];
for (let x = -9; x <= 9; x++) for (let y = -9; y <= 9; y++) ENDS.push(p(x, y));

for (const kind of ['dda', 'bresenham', 'wu'] as const) {
  test(`the code on display is the one that draws: ${kind}`, () => {
    for (const end of ENDS) {
      // The listing of Wu says that it is only for these.
      if (kind === 'wu' && Math.abs(end.y) > Math.abs(end.x)) continue;
      const a = p(2, -1);
      const b = p(2 + end.x, -1 + end.y);
      checkSame({ kind, points: [a, b] }, { x0: a.x, y0: a.y, x1: b.x, y1: b.y });
    }
  });
}

test('the code on display is the one that draws: circle and ellipse', () => {
  for (let a = 0; a <= 16; a++) {
    checkSame({ kind: 'circle', points: [p(0, 0), p(a, 0)] }, { r: a });
    for (let b = 0; b <= 16; b++) {
      checkSame({ kind: 'ellipse', points: [p(0, 0), p(a, b)] }, { a, b });
    }
  }
});

test('the code on display is the one that draws: curve and polygon', () => {
  const random = numbers(7);
  const point = () => p(Math.floor(random() * 41) - 20, Math.floor(random() * 41) - 20);
  for (let i = 0; i < 200; i++) {
    const controls = [point(), point(), point(), point()];
    const [p0, p1, p2, p3] = controls;
    const n = stepsOf({ kind: 'bezier', points: controls }).length;
    checkSame({ kind: 'bezier', points: controls }, { p0, p1, p2, p3, n });

    const corners = Array.from({ length: 3 + (i % 6) }, point);
    const heights = corners.map(q => q.y);
    const [bottom, top] = [Math.min(...heights), Math.max(...heights)];
    if (bottom === top) continue;
    const edges = corners.map((q, k) => [q, corners[(k + 1) % corners.length]]);
    checkSame({ kind: 'polygon', points: corners }, { bottom, top, edges });
  }
});

test('the explanation of a step has its values and what was decided', () => {
  const second = stepsOf({ kind: 'bresenham', points: [p(0, 0), p(5, 2)] })[1]!;
  assert.deepEqual(second.pixels, [p(1, 0)]);
  assert.equal(
    explain('bresenham', second.trace),
    'doubled is 6. doubled > -dy is 6 > -2: yes. doubled < dx is 6 < 5: no.',
  );
});

/** Always the same random numbers, so that a failure can be repeated. */
function numbers(seed: number): () => number {
  let state = seed;
  return () => (state = (state * 48271) % 2147483647) / 2147483647;
}
