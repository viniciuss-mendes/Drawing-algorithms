import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bezier, mix } from '../src/curve.ts';
import { scanlineFill } from '../src/fill.ts';
import { type Point, distance } from '../src/geometry.ts';

const p = (x: number, y: number): Point => ({ x, y });
const keysOf = (corners: Point[]) =>
  scanlineFill(corners).flatMap(step => step.pixels.map(q => `${q.x},${q.y}`));

/** Always the same random numbers, so that a failure can be repeated. */
let state = 11;
const random = () => (state = (state * 48271) % 2147483647) / 2147483647;
const randomPoint = () => p(Math.floor(random() * 41) - 20, Math.floor(random() * 41) - 20);

test('curve: goes from end to end without gaps, close to the exact curve', () => {
  for (let i = 0; i < 300; i++) {
    const controls = [randomPoint(), randomPoint(), randomPoint(), randomPoint()] as const;
    const lit = bezier(controls).flatMap(step => step.pixels);
    assert.deepEqual(lit[0], controls[0]);
    assert.deepEqual(lit.at(-1), controls[3]);
    lit.slice(1).forEach((q, k) => {
      const before = lit[k]!;
      assert.ok(Math.max(Math.abs(q.x - before.x), Math.abs(q.y - before.y)) <= 1);
    });
    // The formula of the curve, instead of the cuts that the algorithm makes.
    const exact = Array.from({ length: 1001 }, (_, k) => {
      const t = k / 1000;
      const weights = [(1 - t) ** 3, 3 * t * (1 - t) ** 2, 3 * t ** 2 * (1 - t), t ** 3];
      const sum = (of: (q: Point) => number) =>
        controls.reduce((total, q, j) => total + weights[j]! * of(q), 0);
      return p(sum(q => q.x), sum(q => q.y));
    });
    for (const q of lit) {
      const gap = Math.min(...exact.map(e => distance(e, q)));
      assert.ok(gap < 1.5, `${JSON.stringify(controls)}: ${JSON.stringify(q)} is ${gap} away`);
    }
  }
});

test('mix: goes from one point to the other', () => {
  assert.deepEqual(mix(p(2, 4), p(6, 0), 0.25), p(3, 3));
});

test('fill: a rectangle has its width times its height, without the right and upper edges', () => {
  const lit = keysOf([p(0, 0), p(3, 0), p(3, 2), p(0, 2)]);
  assert.deepEqual(lit, ['0,0', '1,0', '2,0', '0,1', '1,1', '2,1']);
});

test('fill: lights exactly the pixels that are inside, even in polygons that cross themselves', () => {
  for (let i = 0; i < 300; i++) {
    const corners = Array.from({ length: 3 + (i % 6) }, randomPoint);
    const lit = keysOf(corners);
    const found = new Set(lit);
    assert.equal(found.size, lit.length, 'no pixel twice');
    for (let x = -21; x <= 21; x++) {
      for (let y = -21; y <= 21; y++) {
        assert.equal(found.has(`${x},${y}`), isInside(p(x, y), corners), `${x},${y} of ${JSON.stringify(corners)}`);
      }
    }
  }
});

/** Casts a ray to the left, in whole numbers only, so there is no rounding to disagree about. */
function isInside(q: Point, corners: Point[]): boolean {
  let inside = false;
  corners.forEach((a, i) => {
    const b = corners[(i + 1) % corners.length]!;
    if (a.y <= q.y === b.y <= q.y) return;
    const [low, high] = a.y < b.y ? [a, b] : [b, a];
    const side = (high.x - low.x) * (q.y - low.y) - (q.x - low.x) * (high.y - low.y);
    if (side <= 0) inside = !inside;
  });
  return inside;
}

test('fill: two halves of a polygon neither overlap nor leave a gap', () => {
  for (let i = 0; i < 300; i++) {
    const [a, c] = [p(-15, -12 + (i % 7)), p(14, 9 - (i % 5))];
    const [b, d] = [p(i % 16, -20), p(-(i % 13), 20)];
    const halves = [...keysOf([a, b, c]), ...keysOf([a, c, d])];
    assert.deepEqual(halves.toSorted(), keysOf([a, b, c, d]).toSorted());
  }
});

test('fill: a flat polygon has nothing to light', () => {
  assert.deepEqual(scanlineFill([p(0, 0), p(5, 0), p(9, 0)]), []);
});
