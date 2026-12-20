import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Point } from '../src/geometry.ts';
import { Drawing } from '../src/scene.ts';
import { reflection, rotation, scaling, translation } from '../src/transform.ts';

const p = (x: number, y: number): Point => ({ x, y });

function near(actual: Point, expected: Point) {
  assert.ok(Math.hypot(actual.x - expected.x, actual.y - expected.y) < 1e-6,
    `${JSON.stringify(actual)} is not ${JSON.stringify(expected)}`);
}

test('each transformation moves a point where it should', () => {
  near(translation(2, -3)(p(1, 1)), p(3, -2));
  near(rotation(90, p(1, 1))(p(3, 1)), p(1, 3));
  near(scaling(2, 3, p(1, 1))(p(2, 2)), p(3, 4));
  near(reflection('x')(p(4, 5)), p(4, -5));
  near(reflection('y')(p(4, 5)), p(-4, 5));
  near(reflection('xy')(p(4, 5)), p(-4, -5));
});

test('a full turn, one degree at a time, does not deform the shape', () => {
  const drawing = new Drawing();
  drawing.add('bresenham', [p(0, 0), p(17, 5)]);
  for (let i = 0; i < 360; i++) drawing.transform(rotation(1, p(0, 0)));
  near(drawing.selected!.points[1]!, p(17, 5));
});

test('only the selected shape changes, and everything can be undone', () => {
  const drawing = new Drawing();
  drawing.add('dda', [p(0, 0), p(5, 5)]);
  drawing.add('circle', [p(1, 1), p(4, 1)]);
  drawing.select(1);
  drawing.transform(translation(1, 0));
  assert.deepEqual(drawing.scene.shapes.map(s => s.points[0]), [p(1, 0), p(1, 1)]);

  drawing.removeSelected();
  assert.equal(drawing.selected!.kind, 'circle');
  drawing.clear();
  assert.equal(drawing.scene.shapes.length, 0);

  while (drawing.canUndo) drawing.undo();
  assert.equal(drawing.scene.shapes.length, 0);
});

test('refuses what would end up too far away', () => {
  const drawing = new Drawing();
  assert.equal(drawing.add('dda', [p(0, 0), p(9999, 0)]), false);
  assert.equal(drawing.add('dda', [p(0, 0), p(Number.NaN, 0)]), false);
  drawing.add('dda', [p(0, 0), p(200, 0)]);
  const before = drawing.scene;
  assert.equal(drawing.transform(scaling(2, 1, p(0, 0))), false);
  assert.equal(drawing.scene, before);
});

test('one point of a shape can be moved, and undone', () => {
  const corners = [p(0, 0), p(8, 0), p(0, 8)];
  const drawing = new Drawing([{ kind: 'polygon', points: corners }]);
  assert.equal(drawing.canUndo, false);
  assert.equal(drawing.movePoint(1, p(9999, 0)), false);
  assert.equal(drawing.movePoint(1, p(9, 1)), true);
  assert.deepEqual(drawing.selected!.points, [p(0, 0), p(9, 1), p(0, 8)]);
  drawing.undo();
  assert.deepEqual(drawing.selected!.points, corners);
});
