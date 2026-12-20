import { type Area, type Point, areaBetween } from './geometry.ts';
import { SHAPE_KINDS, type Scene, type ShapeKind, type Sketch, fits } from './scene.ts';

export type Clipper = 'cohen' | 'liang';

/** What a link carries. */
export interface SharedDrawing {
  readonly shapes: readonly Sketch[];
  readonly clipArea: Area | null;
  readonly clipper: Clipper;
}

const MAX_SHAPES = 200;

/** Writes a drawing as the end of an address, such as "shapes=dda_0_0_9_5*circle_0_0_9_0". */
export function encode(scene: Pick<Scene, 'shapes' | 'clipArea'>, clipper: Clipper): string {
  const fields = new URLSearchParams();
  fields.set('shapes', scene.shapes.map(s => [s.kind, ...numbers(s.a, s.b)].join('_')).join('*'));
  if (scene.clipArea) {
    fields.set('window', numbers(scene.clipArea.min, scene.clipArea.max).join('_'));
    fields.set('clipper', clipper);
  }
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
    const [kind, ...rest] = part.split('_');
    const ends = points(rest);
    if (!SHAPE_KINDS.includes(kind as ShapeKind) || !ends) return null;
    shapes.push({ kind: kind as ShapeKind, a: ends[0], b: ends[1] });
  }
  const window = fields.get('window');
  const corners = window === null ? null : points(window.split('_'));
  if (window !== null && !corners) return null;
  return {
    shapes,
    clipArea: corners && areaBetween(...corners),
    clipper: fields.get('clipper') === 'liang' ? 'liang' : 'cohen',
  };
}

function numbers(a: Point, b: Point): number[] {
  return [a.x, a.y, b.x, b.y].map(value => Number(value.toFixed(3)) + 0);
}

function points(texts: readonly string[]): [Point, Point] | null {
  if (texts.length !== 4 || !texts.every(text => /^-?\d+(\.\d+)?$/.test(text))) return null;
  const [ax, ay, bx, by] = texts.map(Number) as [number, number, number, number];
  const ends: [Point, Point] = [{ x: ax, y: ay }, { x: bx, y: by }];
  return fits({ kind: 'dda', a: ends[0], b: ends[1] }) ? ends : null;
}
