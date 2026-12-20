import type { Point } from './geometry.ts';

/** Moves a point of the plane. Nothing is rounded here, so repeating it does not deform shapes. */
export type Transform = (p: Point) => Point;

export function translation(dx: number, dy: number): Transform {
  return p => ({ x: p.x + dx, y: p.y + dy });
}

/** Counterclockwise, around the pivot. */
export function rotation(degrees: number, pivot: Point): Transform {
  const angle = (degrees * Math.PI) / 180;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  return p => {
    const x = p.x - pivot.x;
    const y = p.y - pivot.y;
    return { x: pivot.x + x * cos - y * sin, y: pivot.y + x * sin + y * cos };
  };
}

/** Stretches away from the pivot, which stays where it is. */
export function scaling(factorX: number, factorY: number, pivot: Point): Transform {
  return p => ({
    x: pivot.x + (p.x - pivot.x) * factorX,
    y: pivot.y + (p.y - pivot.y) * factorY,
  });
}

export type Mirror = 'x' | 'y' | 'xy';

/** Reflects over the x axis, the y axis or both. */
export function reflection(mirror: Mirror): Transform {
  const signX = mirror === 'x' ? 1 : -1;
  const signY = mirror === 'y' ? 1 : -1;
  return p => ({ x: signX * p.x, y: signY * p.y });
}
