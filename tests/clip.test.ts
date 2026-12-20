import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cohenSutherland, liangBarsky } from '../src/clip.ts';
import { type Point, areaBetween } from '../src/geometry.ts';

const p = (x: number, y: number): Point => ({ x, y });
const AREA = areaBetween(p(10, -5), p(-10, 5));

const near = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y) < 1e-6;

for (const clip of [cohenSutherland, liangBarsky]) {
  test(`${clip.name}: known lines`, () => {
    const cases: [Point, Point, [Point, Point] | null][] = [
      [p(-3, 1), p(4, 2), [p(-3, 1), p(4, 2)]], // inside
      [p(-20, 0), p(20, 0), [p(-10, 0), p(10, 0)]], // across, parallel to two sides
      [p(0, 20), p(0, -20), [p(0, 5), p(0, -5)]],
      [p(-20, -20), p(20, 20), [p(-5, -5), p(5, 5)]],
      [p(-20, 6), p(20, 6), null], // parallel and above
      [p(-20, 0), p(0, 20), null], // passes by a corner, beyond no single side
      [p(1, 1), p(1, 1), [p(1, 1), p(1, 1)]],
      [p(30, 1), p(30, 1), null],
    ];
    for (const [a, b, expected] of cases) {
      const { visible } = clip(a, b, AREA);
      if (!expected) {
        assert.equal(visible, null);
      } else {
        assert.ok(visible && near(visible[0], expected[0]) && near(visible[1], expected[1]));
      }
    }
  });
}

test('both algorithms agree on thousands of lines', () => {
  let seed = 1;
  const random = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed / 2147483647) * 60 - 30;
  };
  let seen = 0;
  for (let i = 0; i < 20_000; i++) {
    const a = p(random(), random());
    const b = p(random(), random());
    const one = cohenSutherland(a, b, AREA).visible;
    const other = liangBarsky(a, b, AREA).visible;
    assert.equal(one === null, other === null);
    if (one && other) {
      seen++;
      assert.ok(near(one[0], other[0]) && near(one[1], other[1]));
    }
  }
  assert.ok(seen > 1_000 && seen < 19_000);
});
