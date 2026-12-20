import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Point } from '../src/geometry.ts';
import {
  bresenhamCircle,
  bresenhamEllipse,
  bresenhamLine,
  dda,
  wuLine,
} from '../src/raster.ts';
import type { Step } from '../src/trace.ts';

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

test('wu: each step shares one whole pixel, centred on the ideal line', () => {
  for (let x = -15; x <= 15; x++) {
    for (let y = -15; y <= 15; y++) {
      const steps = wuLine(p(2, 1), p(2 + x, 1 + y));
      assert.deepEqual(steps[0]!.pixels, [p(2, 1)]);
      assert.deepEqual(steps.at(-1)!.pixels, [p(2 + x, 1 + y)]);
      for (const { pixels: lit, strengths, values } of steps) {
        assert.equal(strengths!.length, lit.length);
        const sum = (of: (q: Point) => number) =>
          lit.reduce((total, q, i) => total + of(q) * strengths![i]!, 0);
        assert.ok(Math.abs(sum(() => 1) - 1) < 1e-9);
        assert.ok(Math.abs(sum(q => q.x) - values.x!) < 1e-9);
        assert.ok(Math.abs(sum(q => q.y) - values.y!) < 1e-9);
      }
    }
  }
});

test('ellipse: reaches its four ends, is symmetric and has no gaps, even when very thin', () => {
  for (let a = 0; a <= 30; a++) {
    for (let b = 0; b <= 30; b++) {
      const steps = bresenhamEllipse(p(0, 0), a, b);
      const keys = new Set(pixels(steps).map(q => `${q.x + 0},${q.y + 0}`));
      for (const end of [[a, 0], [-a, 0], [0, b], [0, -b]]) {
        assert.ok(keys.has(`${end[0]! + 0},${end[1]! + 0}`), `${a} x ${b}`);
      }
      const corner = steps.map(({ values }) => p(values.x!, values.y!));
      corner.forEach((q, i) => {
        assert.ok(Math.abs(q.x) <= a && q.y <= b, `${a} x ${b}: ${q.x},${q.y}`);
        assert.ok(keys.has(`${-q.x + 0},${q.y}`) && keys.has(`${q.x},${-q.y + 0}`));
        const next = corner[i + 1];
        if (next) assert.equal(Math.max(next.x - q.x, next.y - q.y), 1);
      });
    }
  }
});

test('circle: no step repeats a pixel, and the smallest is a single one', () => {
  assert.deepEqual(pixels(bresenhamCircle(p(2, 2), 0)), [p(2, 2)]);
  for (const step of bresenhamCircle(p(0, 0), 9)) {
    assert.equal(new Set(step.pixels.map(q => `${q.x},${q.y}`)).size, step.pixels.length);
  }
});
