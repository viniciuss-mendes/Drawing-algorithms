import { type Area, type Point, distance } from './geometry.ts';
import {
  type Step,
  bresenhamCircle,
  bresenhamEllipse,
  bresenhamLine,
  dda,
  wuLine,
} from './raster.ts';
import type { Transform } from './transform.ts';

export const SHAPE_KINDS = ['dda', 'bresenham', 'wu', 'circle', 'ellipse'] as const;
export type ShapeKind = (typeof SHAPE_KINDS)[number];

/**
 * A line from a to b, a circle with centre a that passes through b, or an ellipse with centre a
 * inside a rectangle with a corner at b.
 */
export interface Sketch {
  readonly kind: ShapeKind;
  readonly a: Point;
  readonly b: Point;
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

const EMPTY: Scene = { shapes: [], selectedId: null, clipArea: null };

export function isLine({ kind }: Sketch): boolean {
  return kind !== 'circle' && kind !== 'ellipse';
}

export function stepsOf(shape: Sketch): Step[] {
  switch (shape.kind) {
    case 'dda':
      return dda(shape.a, shape.b);
    case 'bresenham':
      return bresenhamLine(shape.a, shape.b);
    case 'wu':
      return wuLine(shape.a, shape.b);
    case 'circle':
      return bresenhamCircle(shape.a, distance(shape.a, shape.b));
    case 'ellipse':
      return bresenhamEllipse(
        shape.a,
        Math.abs(shape.b.x - shape.a.x),
        Math.abs(shape.b.y - shape.a.y),
      );
  }
}

/** The drawing and what came before it. Scenes never change, so undoing is going back to one. */
export class Drawing {
  #past: Scene[] = [];
  #scene = EMPTY;
  #lastId = 0;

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
  add(kind: ShapeKind, a: Point, b: Point): boolean {
    const shape = { id: this.#lastId + 1, kind, a, b };
    if (!fits(shape)) return false;
    this.#lastId++;
    this.#change({ shapes: [...this.#scene.shapes, shape], selectedId: shape.id });
    return true;
  }

  /** Puts another drawing in place of this one. Returns false if part of it is too far away. */
  load(sketches: readonly Sketch[], clipArea: Area | null): boolean {
    if (!sketches.every(fits)) return false;
    const shapes = sketches.map(sketch => ({ ...sketch, id: ++this.#lastId }));
    this.#change({ shapes, selectedId: shapes.at(-1)?.id ?? null, clipArea });
    return true;
  }

  /** Transforms the selected shape. Returns false when the result would be too far away. */
  transform(transform: Transform): boolean {
    const shape = this.selected;
    if (!shape) return false;
    const moved = { ...shape, a: transform(shape.a), b: transform(shape.b) };
    if (!fits(moved)) return false;
    this.#change({ shapes: this.#scene.shapes.map(s => (s === shape ? moved : s)) });
    return true;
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

  #change(change: Partial<Scene>): void {
    this.#past.push(this.#scene);
    this.#scene = { ...this.#scene, ...change };
  }
}

export function fits({ a, b }: Sketch): boolean {
  return [a.x, a.y, b.x, b.y].every(value => Math.abs(value) <= LIMIT);
}
