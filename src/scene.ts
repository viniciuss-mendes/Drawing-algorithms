import { bezier } from './curve.ts';
import { scanlineFill } from './fill.ts';
import { type Area, type Point, distance } from './geometry.ts';
import { bresenhamCircle, bresenhamEllipse, bresenhamLine, dda, wuLine } from './raster.ts';
import type { Step } from './trace.ts';
import type { Transform } from './transform.ts';

export const SHAPE_KINDS = [
  'dda',
  'bresenham',
  'wu',
  'circle',
  'ellipse',
  'bezier',
  'polygon',
] as const;
export type ShapeKind = (typeof SHAPE_KINDS)[number];

/**
 * What the points mean depends on the kind. Line: its ends. Circle: the centre and a point of the
 * edge. Ellipse: the centre and a corner of the rectangle around it. Bézier curve: one end, the two
 * control points and the other end. Polygon: its corners.
 */
export interface Sketch {
  readonly kind: ShapeKind;
  readonly points: readonly Point[];
}

/** A sketch that is part of a drawing. */
export interface Shape extends Sketch {
  readonly id: number;
}

export interface Scene {
  readonly shapes: readonly Shape[];
  readonly selectedId: number | null;
  readonly clipArea: Area | null;
}

/** Shapes far beyond the screen would only make the page slow. */
export const LIMIT = 300;

const MAX_CORNERS = 20;

const EMPTY: Scene = { shapes: [], selectedId: null, clipArea: null };

export function isLine({ kind }: Sketch): boolean {
  return kind === 'dda' || kind === 'bresenham' || kind === 'wu';
}

/** How many points a kind of shape takes, at least and at most. */
export function pointRange(kind: ShapeKind): { min: number; max: number } {
  if (kind === 'polygon') return { min: 3, max: MAX_CORNERS };
  const count = kind === 'bezier' ? 4 : 2;
  return { min: count, max: count };
}

const known = new WeakMap<Sketch, Step[]>();

/** Sketches never change, so the steps of each one are worked out only once. */
export function stepsOf(sketch: Sketch): Step[] {
  let steps = known.get(sketch);
  if (!steps) {
    steps = workOut(sketch);
    known.set(sketch, steps);
  }
  return steps;
}

function workOut({ kind, points }: Sketch): Step[] {
  const [a, b] = points as [Point, Point];
  switch (kind) {
    case 'dda':
      return dda(a, b);
    case 'bresenham':
      return bresenhamLine(a, b);
    case 'wu':
      return wuLine(a, b);
    case 'circle':
      return bresenhamCircle(a, distance(a, b));
    case 'ellipse':
      return bresenhamEllipse(a, Math.abs(b.x - a.x), Math.abs(b.y - a.y));
    case 'bezier':
      return bezier(points);
    case 'polygon':
      return scanlineFill(points);
  }
}

/** The drawing and what came before it. Scenes never change, so undoing is going back to one. */
export class Drawing {
  #past: Scene[] = [];
  #scene = EMPTY;
  #lastId = 0;

  /** The sketches it starts with cannot be undone. */
  constructor(sketches: readonly Sketch[] = []) {
    if (!sketches.length) return;
    this.load(sketches, null);
    this.#past = [];
  }

  get scene(): Scene {
    return this.#scene;
  }

  get canUndo(): boolean {
    return this.#past.length > 0;
  }

  get selected(): Shape | null {
    return this.#scene.shapes.find(s => s.id === this.#scene.selectedId) ?? null;
  }

  /** Adds a shape and selects it. Returns false when it would be too far away. */
  add(kind: ShapeKind, points: readonly Point[]): boolean {
    const shape = { id: this.#lastId + 1, kind, points };
    if (!fits(shape)) return false;
    this.#lastId++;
    this.#change({ shapes: [...this.#scene.shapes, shape], selectedId: shape.id });
    return true;
  }

  /**
   * Puts another drawing in place of this one, and selects a shape by its position, from 1.
   * Returns false if part of it is too far away.
   */
  load(
    sketches: readonly Sketch[],
    clipArea: Area | null,
    selected: number = sketches.length,
  ): boolean {
    if (!sketches.every(fits)) return false;
    const shapes = sketches.map(sketch => ({ ...sketch, id: ++this.#lastId }));
    this.#change({ shapes, selectedId: shapes[selected - 1]?.id ?? null, clipArea });
    return true;
  }

  /** Transforms the selected shape. Returns false when the result would be too far away. */
  transform(transform: Transform): boolean {
    const shape = this.selected;
    return shape !== null && this.#reshape(shape, shape.points.map(transform));
  }

  /** Moves one point of the selected shape. Returns false when it would be too far away. */
  movePoint(index: number, point: Point): boolean {
    const shape = this.selected;
    return shape !== null && this.#reshape(shape, shape.points.with(index, point));
  }

  removeSelected(): void {
    const shapes = this.#scene.shapes.filter(s => s.id !== this.#scene.selectedId);
    this.#change({ shapes, selectedId: shapes.at(-1)?.id ?? null });
  }

  setClipArea(clipArea: Area | null): void {
    this.#change({ clipArea });
  }

  clear(): void {
    this.#change(EMPTY);
  }

  /** Not a change to the drawing, so it cannot be undone. */
  select(id: number): void {
    this.#scene = { ...this.#scene, selectedId: id };
  }

  undo(): void {
    this.#scene = this.#past.pop() ?? this.#scene;
  }

  #reshape(shape: Shape, points: readonly Point[]): boolean {
    const changed = { ...shape, points };
    if (!fits(changed)) return false;
    this.#change({ shapes: this.#scene.shapes.map(s => (s === shape ? changed : s)) });
    return true;
  }

  #change(change: Partial<Scene>): void {
    this.#past.push(this.#scene);
    this.#scene = { ...this.#scene, ...change };
  }
}

export function fits({ points }: Pick<Sketch, 'points'>): boolean {
  return points.every(({ x, y }) => Math.abs(x) <= LIMIT && Math.abs(y) <= LIMIT);
}
