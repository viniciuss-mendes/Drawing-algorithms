import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Point } from '../src/geometry.ts';
import { PRACTICE_KINDS, Practice, canPractise, randomExercise } from '../src/practice.ts';
import { stepsOf } from '../src/scene.ts';

const p = (x: number, y: number): Point => ({ x, y });

test('only guesses without mistakes or help count as right', () => {
  // Its pixels are (0, 0), (1, 0), (2, 1), (3, 1).
  const practice = new Practice({ kind: 'dda', points: [p(0, 0), p(3, 1)] });
  assert.deepEqual([practice.done, practice.guessed, practice.total], [1, 0, 3]);

  assert.equal(practice.answer(p(1, 1)), false);
  assert.equal(practice.done, 1);
  assert.equal(practice.answer(p(1, 0)), true);
  assert.equal(practice.right, 0);

  assert.equal(practice.answer(p(2, 1)), true);
  assert.equal(practice.right, 1);

  practice.reveal();
  assert.deepEqual([practice.done, practice.guessed, practice.right], [4, 3, 1]);
  assert.equal(practice.next, null);
  assert.equal(practice.answer(p(3, 1)), false);
  practice.reveal();
  assert.equal(practice.done, 4);
});

test('in a circle, any of the mirrored pixels is right', () => {
  const practice = new Practice({ kind: 'circle', points: [p(0, 0), p(7, 0)] });
  assert.equal(practice.answer(p(-7, -1)), true);
  assert.equal(practice.answer(p(2, 7)), true);
  assert.equal(practice.right, 2);
});

test('random exercises fit in the closest zoom and have something to decide', () => {
  for (const kind of PRACTICE_KINDS) {
    for (let i = 0; i < 2000; i++) {
      const sketch = randomExercise(kind);
      assert.ok(canPractise(sketch));
      const steps = stepsOf(sketch);
      assert.ok(steps.length >= 5 && steps.length <= 15);
      for (const { x, y } of steps.flatMap(step => step.pixels)) {
        assert.ok(Math.abs(x) <= 12 && Math.abs(y) <= 9, JSON.stringify(sketch));
      }
      if (kind === 'circle') continue;
      const [a, b] = sketch.points as [Point, Point];
      const sides = [Math.abs(b.x - a.x), Math.abs(b.y - a.y)];
      assert.ok(Math.min(...sides) > 0 && sides[0] !== sides[1]);
    }
  }
});
