import assert from 'node:assert/strict';
import { test } from 'node:test';
import { EXAMPLES } from '../src/examples.ts';
import { toCsv, toSvg } from '../src/export.ts';
import { areaBetween } from '../src/geometry.ts';
import { wuLine } from '../src/raster.ts';
import { SHAPE_KINDS, stepsOf } from '../src/scene.ts';
import { decode, encode } from '../src/share.ts';

const p = (x: number, y: number) => ({ x, y });

test('a link gives back the same drawing', () => {
  const shapes = SHAPE_KINDS.map((kind, i) => ({ id: i, kind, a: p(-i, 1.5), b: p(10.125, -7) }));
  const clipArea = areaBetween(p(5, 5), p(-5, -6));

  const read = decode(encode({ shapes, clipArea }, 'liang'));

  assert.deepEqual(read, {
    shapes: shapes.map(({ kind, a, b }) => ({ kind, a: p(a.x + 0, a.y), b })),
    clipArea,
    clipper: 'liang',
  });
  assert.deepEqual(decode(encode({ shapes: [], clipArea: null }, 'cohen')), {
    shapes: [],
    clipArea: null,
    clipper: 'cohen',
  });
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
    'shapes=' + Array(201).fill('dda_0_0_1_1').join('*'),
  ];
  for (const text of broken) assert.equal(decode(text), null, text.slice(0, 40));
});

test('every example can be opened', () => {
  for (const { name, link } of EXAMPLES) {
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
