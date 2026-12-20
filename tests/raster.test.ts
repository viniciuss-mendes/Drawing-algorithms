import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Point } from '../src/geometry.ts';
import { type Step, bresenhamCircle, bresenhamLine, dda } from '../src/raster.ts';

const pixels = (steps: Step[]) => steps.flatMap(step => step.pixels);
const p = (x: number, y: number): Point => ({ x, y });

const LINES = { dda, bresenhamLine };

for (const [name, line] of Object.entries(LINES)) {
  test(`${name}: every direction starts and ends in the right pixel, without gaps`, () => {
    for (let x = -12; x <= 12; x++) {
      for (let y = -12; y <= 12; y++) {
        const a = p(3, -2);
        const b = p(3 + x, -2 + y);
        const lit = pixels(line(a, b));
        assert.deepEqual(lit[0], a);
        assert.deepEqual(lit.at(-1), b);
        assert.equal(lit.length, Math.max(Math.abs(x), Math.abs(y)) + 1);
        lit.slice(1).forEach((pixel, i) => {
          const before = lit[i]!;
          assert.equal(Math.max(Math.abs(pixel.x - before.x), Math.abs(pixel.y - before.y)), 1);
        });
      }
    }
  });

  test(`${name}: no pixel is more than half a pixel away from the line`, () => {
    for (let x = 1; x <= 20; x++) {
      for (let y = 0; y <= x; y++) {
        for (const pixel of pixels(line(p(0, 0), p(x, y)))) {
          assert.ok(Math.abs(pixel.y - (pixel.x * y) / x) <= 0.5 + 1e-9);
        }
      }
    }
  });
}

test('circle: pixels are symmetric and close to the radius', () => {
  for (let radius = 1; radius <= 40; radius++) {
    const lit = pixels(bresenhamCircle(p(5, -3), radius));
    const keys = new Set(lit.map(q => `${q.x - 5},${q.y + 3}`));
    for (const { x, y } of lit.map(q => p(q.x - 5, q.y + 3))) {
      assert.ok(Math.abs(Math.hypot(x, y) - radius) < 1, `radius ${radius}: ${x},${y}`);
      for (const mirror of [[-x, y], [x, -y], [y, x]]) {
        assert.ok(keys.has(`${mirror[0]! + 0},${mirror[1]! + 0}`));
      }
    }
    for (const edge of [`${radius},0`, `-${radius},0`, `0,${radius}`, `0,-${radius}`]) {
      assert.ok(keys.has(edge));
    }
  }
});

test('circle: no step repeats a pixel, and the smallest is a single one', () => {
  assert.deepEqual(pixels(bresenhamCircle(p(2, 2), 0)), [p(2, 2)]);
  for (const step of bresenhamCircle(p(0, 0), 9)) {
    assert.equal(new Set(step.pixels.map(q => `${q.x},${q.y}`)).size, step.pixels.length);
  }
});
