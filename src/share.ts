import { type Area, type Point, areaBetween, pixelAt } from './geometry.ts';
import { type PracticeKind, canPractise } from './practice.ts';
import { SHAPE_KINDS, type ShapeKind, type Sketch, fits, pointRange } from './scene.ts';

export type Clipper = 'cohen' | 'liang';

/** What a link carries. */
export interface SharedDrawing {
  readonly shapes: readonly Sketch[];
  readonly clipArea: Area | null;
  readonly clipper: Clipper;
  /** The position of the selected shape, from 1. */
  readonly selected: number;
  /** The step on display, or null for the finished drawing. */
  readonly step: number | null;
  /** The algorithm that the selected shape is compared with. */
  readonly rival: ShapeKind | null;
}

const MAX_SHAPES = 200;
/** Enough for dozens of polygons as big as the screen, without letting a link freeze the page. */
const MAX_FILLED = 500_000;

/** Writes a drawing as the end of an address, such as "shapes=dda_0_0_9_5*circle_0_0_9_0". */
export function encode(drawing: SharedDrawing): string {
  const { shapes, clipArea, clipper, selected, step, rival } = drawing;
  const fields = new URLSearchParams();
  fields.set('shapes', shapes.map(write).join('*'));
  if (clipArea) {
    fields.set('window', numbers([clipArea.min, clipArea.max]).join('_'));
    fields.set('clipper', clipper);
  }
  if (selected && selected !== shapes.length) fields.set('selected', String(selected));
  if (step !== null) fields.set('step', String(step));
  if (rival) fields.set('compare', rival);
  return fields.toString();
}

/** Reads what {@link encode} wrote. Anyone can write a link, so anything unexpected gives null. */
export function decode(text: string): SharedDrawing | null {
  const fields = new URLSearchParams(text);
  const written = fields.get('shapes');
  if (written === null) return null;
  const parts = written === '' ? [] : written.split('*');
  if (parts.length > MAX_SHAPES) return null;
  const shapes: Sketch[] = [];
  for (const part of parts) {
    const shape = read(part);
    if (!shape) return null;
    shapes.push(shape);
  }
  if (shapes.reduce((total, shape) => total + filled(shape), 0) > MAX_FILLED) return null;

  const window = fields.get('window');
  const corners = window === null ? null : points(window.split('_'));
  if (window !== null && corners?.length !== 2) return null;
  const selected = whole(fields.get('selected'));
  const step = whole(fields.get('step'));
  const rival = fields.get('compare');
  if (selected === undefined || step === undefined) return null;
  if (selected !== null && selected > shapes.length) return null;
  if (rival !== null && !isKind(rival)) return null;
  return {
    shapes,
    clipArea: corners && areaBetween(corners[0]!, corners[1]!),
    clipper: fields.get('clipper') === 'liang' ? 'liang' : 'cohen',
    selected: selected ?? shapes.length,
    step,
    rival,
  };
}

export function encodeExercise(sketch: Sketch): string {
  return new URLSearchParams({ practice: write(sketch) }).toString();
}

/** Reads what {@link encodeExercise} wrote, or gives null. */
export function decodeExercise(text: string): (Sketch & { kind: PracticeKind }) | null {
  const written = new URLSearchParams(text).get('practice');
  const sketch = written === null ? null : read(written);
  return sketch && canPractise(sketch) ? sketch : null;
}

function write({ kind, points }: Sketch): string {
  return [kind, ...numbers(points)].join('_');
}

function read(text: string): Sketch | null {
  const [kind = '', ...rest] = text.split('_');
  const ends = points(rest);
  if (!isKind(kind) || !ends) return null;
  const { min, max } = pointRange(kind);
  return ends.length >= min && ends.length <= max ? { kind, points: ends } : null;
}

function isKind(text: string): text is ShapeKind {
  return (SHAPE_KINDS as readonly string[]).includes(text);
}

/** How many pixels a polygon could have. The other shapes are only as long as their outline. */
function filled({ kind, points }: Sketch): number {
  if (kind !== 'polygon') return 0;
  const [xs, ys] = [points.map(p => p.x), points.map(p => p.y)];
  return (Math.max(...xs) - Math.min(...xs)) * (Math.max(...ys) - Math.min(...ys));
}

function numbers(points: readonly Point[]): number[] {
  return points.flatMap(({ x, y }) => [x, y]).map(value => Number(value.toFixed(3)) + 0);
}

function points(texts: readonly string[]): Point[] | null {
  if (texts.length % 2 !== 0 || !texts.every(text => /^-?\d+(\.\d+)?$/.test(text))) return null;
  const found: Point[] = [];
  for (let i = 0; i < texts.length; i += 2) {
    found.push({ x: Number(texts[i]), y: Number(texts[i + 1]) });
  }
  return fits({ points: found }) ? found : null;
}

/** A number from 1, null when there is none, or undefined when it is something else. */
function whole(text: string | null): number | null | undefined {
  if (text === null) return null;
  return /^[1-9]\d{0,4}$/.test(text) ? Number(text) : undefined;
}

/** Reads points typed by hand, such as "0,0 10,5 -3,8". */
export function parsePoints(text: string): Point[] | null {
  const pairs = text.trim().split(/\s+(?=-?\d+\s*,)/);
  if (!pairs.every(pair => /^-?\d+\s*,\s*-?\d+$/.test(pair))) return null;
  return pairs.map(pair => {
    const [x, y] = pair.split(',').map(Number) as [number, number];
    return pixelAt({ x, y });
  });
}
