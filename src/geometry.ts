/** A point of the plane. The origin is the centre of the drawing and y grows upwards. */
export interface Point {
  readonly x: number;
  readonly y: number;
}

export type Segment = readonly [Point, Point];

/** A rectangle parallel to the axes. */
export interface Area {
  readonly min: Point;
  readonly max: Point;
}

/** The area between two opposite corners, given in any order. */
export function areaBetween(a: Point, b: Point): Area {
  return {
    min: { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y) },
    max: { x: Math.max(a.x, b.x), y: Math.max(a.y, b.y) },
  };
}

/** The pixel nearest to a point. Adding 0 turns -0 into 0. */
export function pixelAt(p: Point): Point {
  return { x: Math.round(p.x) + 0, y: Math.round(p.y) + 0 };
}

export function distance(a: Point, b: Point): number {
  return Math.hypot(b.x - a.x, b.y - a.y);
}
