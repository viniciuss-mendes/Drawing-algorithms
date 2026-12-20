import assert from 'node:assert/strict';
import { test } from 'node:test';
import { EXAMPLES, FIRST } from '../src/examples.ts';
import { toCsv, toSvg } from '../src/export.ts';
import { areaBetween } from '../src/geometry.ts';
import { wuLine } from '../src/raster.ts';
import { SHAPE_KINDS, pointRange, stepsOf } from '../src/scene.ts';
import {
  type SharedDrawing,
  decode,
  decodeExercise,
  encode,
  encodeExercise,
  parsePoints,
} from '../src/share.ts';

const p = (x: number, y: number) => ({ x, y });

test('a link gives back the same drawing', () => {
  const shapes = SHAPE_KINDS.map((kind, i) => {
    const points = [p(-i, 1.5), p(10.125, -7), p(3, 4), p(0, 9)];
    return { kind, points: points.slice(0, pointRange(kind).max) };
  });
  const full: SharedDrawing = {
    shapes,
    clipArea: areaBetween(p(5, 5), p(-5, -6)),
    clipper: 'liang',
    selected: 2,
    step: 7,
    rival: 'wu',
  };
  const normal = shapes.map(({ kind, points }) => ({
    kind,
    points: points.map(q => p(q.x + 0, q.y)),
  }));
  assert.deepEqual(decode(encode(full)), { ...full, shapes: normal });

  const empty: SharedDrawing = {
    shapes: [],
    clipArea: null,
    clipper: 'cohen',
    selected: 0,
    step: null,
    rival: null,
  };
  assert.deepEqual(decode(encode(empty)), empty);
});

test('links from before curves, steps and comparisons still work', () => {
  assert.deepEqual(decode('shapes=dda_0_0_9_5*circle_0_0_9_0&window=-1_-2_3_4&clipper=liang'), {
    shapes: [
      { kind: 'dda', points: [p(0, 0), p(9, 5)] },
      { kind: 'circle', points: [p(0, 0), p(9, 0)] },
    ],
    clipArea: { min: p(-1, -2), max: p(3, 4) },
    clipper: 'liang',
    selected: 2,
    step: null,
    rival: null,
  });
});

test('an exercise can be sent as a link, but only for the algorithms that have one', () => {
  const sketch = { kind: 'circle' as const, points: [p(0, 0), p(7, 0)] };
  assert.deepEqual(decodeExercise(encodeExercise(sketch)), sketch);
  for (const text of ['', 'practice=', 'practice=wu_0_0_5_2', 'practice=dda_3_3_3_3', 'practice=dda_1']) {
    assert.equal(decodeExercise(text), null, text);
  }
});

test('typed points can be separated freely, and anything else is refused', () => {
  const expected = [p(0, 0), p(10, -5), p(-3, 8)];
  assert.deepEqual(parsePoints('0,0 10,-5 -3,8'), expected);
  assert.deepEqual(parsePoints('  0 , 0   10, -5  -3 ,8 '), expected);
  for (const text of ['', '1', '1,2,3', '1,2 x', '1.5,2', '1,2; 3,4']) {
    assert.equal(parsePoints(text), null, text);
  }
});

test('a broken or hostile link is ignored', () => {
  const broken = [
    '',
    'steps',
    'shapes=dda_1_2_3',
    'shapes=dda_1_2_3_x',
    'shapes=dda_1_2_3_1e99',
    'shapes=dda_0_0_99999_0',
    'shapes=dda_NaN_0_0_0',
    'shapes=constructor_0_0_1_1',
    'shapes=dda_0_0_1_1*',
    'shapes=dda_0_0_1_1&window=1_2',
    'shapes=dda_0_0_1_1_2_2',
    'shapes=bezier_0_0_1_1_2_2',
    'shapes=polygon_0_0_1_1',
    'shapes=polygon_' + Array(21).fill('0_0').join('_'),
    'shapes=dda_0_0_1_1&selected=2',
    'shapes=dda_0_0_1_1&selected=0',
    'shapes=dda_0_0_1_1&step=-1',
    'shapes=dda_0_0_1_1&step=1e9',
    'shapes=dda_0_0_1_1&compare=toString',
    // Each one is allowed, but together they would light millions of pixels.
    'shapes=' + Array(9).fill('polygon_-300_-300_300_-300_300_300_-300_300').join('*'),
    'shapes=' + Array(201).fill('dda_0_0_1_1').join('*'),
  ];
  for (const text of broken) assert.equal(decode(text), null, text.slice(0, 40));
});

test('every example can be opened', () => {
  for (const { name, link } of [...EXAMPLES, { name: 'First', link: FIRST }]) {
    const drawing = decode(link);
    assert.ok(drawing && drawing.shapes.length > 0, name);
    for (const shape of drawing.shapes) assert.ok(stepsOf(shape).length > 0);
  }
});

test('exports have one square for each visible pixel and one line for each step', () => {
  const dot = { color: '#123456', strength: 1 };
  const svg = toSvg(
    [{ x: 0, y: 1, ...dot }, { x: 1, y: 0, ...dot, strength: 0.25 }, { x: 9, y: 0, ...dot }],
    { min: p(-1, -1), max: p(1, 1) },
    '#ffffff',
  );
  assert.match(svg, /viewBox="0 0 3 3"/);
  assert.match(svg, /<rect x="1" y="0" width="1" height="1" fill="#123456"\/>/);
  assert.match(svg, /<rect x="2" y="1" width="1" height="1" fill="#123456" fill-opacity="0.25"\/>/);
  assert.equal(svg.match(/<rect/g)!.length, 3);

  assert.equal(
    toCsv(wuLine(p(0, 0), p(2, 1))),
    'step,x,y,fraction,pixels\n1,0,0,0,0 0\n2,1,0.5,0.5,1 0;1 1\n3,2,1,0,2 1\n',
  );
});
