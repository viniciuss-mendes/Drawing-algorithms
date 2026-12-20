import assert from 'node:assert/strict';
import { test } from 'node:test';
import { compare, costOf, rivals } from '../src/compare.ts';
import type { Point } from '../src/geometry.ts';
import type { ShapeKind, Sketch } from '../src/scene.ts';

const p = (x: number, y: number): Point => ({ x, y });
const sketch = (kind: ShapeKind, ...points: Point[]): Sketch => ({ kind, points });
const against = (first: Sketch, kind: ShapeKind, steps?: number) =>
  compare(first, rivals(first).find(r => r.kind === kind)!, steps);

test('counts the operations written in a line', () => {
  const none = { additions: 0, doublings: 0, multiplications: 0, comparisons: 0, roundings: 0 };
  const cases: [string, Partial<typeof none>][] = [
    ['const stepX = x0 < x1 ? 1 : -1;', { comparisons: 1 }],
    ['  if (x === x1 && y === y1) break;', { comparisons: 2 }],
    ['  if (doubled > -dy) {', { comparisons: 1, additions: 1 }],
    ['    error -= dy; x += stepX;', { additions: 2 }],
    ['    decision += 4 * (x - y) + 10;', { additions: 3, doublings: 1 }],
    ['    x++; changeX += 2 * b * b;', { additions: 2, doublings: 1, multiplications: 1 }],
    ['const n = Math.max(Math.abs(dx), Math.abs(dy));', { comparisons: 3 }],
    ['  plot(Math.round(x), Math.round(y)); // not + this', { roundings: 2 }],
  ];
  for (const [line, expected] of cases) assert.deepEqual(costOf(line), { ...none, ...expected }, line);
});

test('Bresenham needs neither multiplications nor roundings, and DDA needs both', () => {
  // 11 pixels: the DDA listing has two products and two roundings for each, and two divisions.
  const { first, second } = against(sketch('dda', p(0, 0), p(10, 4)), 'bresenham');
  assert.equal(first.operations.multiplications, 2 * 11 + 2);
  assert.equal(first.operations.roundings, 2 * 11);
  assert.equal(second.operations.multiplications, 0);
  assert.equal(second.operations.roundings, 0);
  assert.equal(second.operations.doublings, 10);
});

test('DDA and Bresenham differ only where the line is halfway between two pixels', () => {
  const ties = against(sketch('dda', p(-20, -10), p(20, 10)), 'bresenham');
  assert.equal(ties.both.length, 21);
  assert.equal(ties.onlyFirst.length, 20);
  assert.equal(ties.onlySecond.length, 20);

  for (let x = 1; x <= 15; x++) {
    for (let y = 0; y <= x; y++) {
      const { onlyFirst } = against(sketch('dda', p(0, 0), p(x, y)), 'bresenham');
      for (const q of onlyFirst) assert.equal(Math.abs((q.x * y) / x - q.y), 0.5, `(${x}, ${y})`);
    }
  }
});

test('the circle and the ellipse algorithms light the same circle', () => {
  for (let radius = 1; radius <= 40; radius++) {
    const circle = sketch('circle', p(3, -2), p(3 + radius, -2));
    const result = against(circle, 'ellipse');
    assert.equal(result.onlyFirst.length + result.onlySecond.length, 0, `radius ${radius}`);
  }
});

test('a comparison can stop at any step', () => {
  const { both, first } = against(sketch('dda', p(0, 0), p(9, 0)), 'bresenham', 4);
  assert.deepEqual(both, [p(0, 0), p(1, 0), p(2, 0), p(3, 0)]);
  assert.equal(first.operations.roundings, 8);
});

test('only shapes that two algorithms can draw are compared', () => {
  assert.deepEqual(rivals(sketch('ellipse', p(0, 0), p(5, 3))), []);
  assert.deepEqual(rivals(sketch('polygon', p(0, 0), p(5, 3), p(1, 9))), []);
  assert.deepEqual(rivals(sketch('ellipse', p(0, 0), p(5, -5))).map(r => r.kind), ['circle']);
});
