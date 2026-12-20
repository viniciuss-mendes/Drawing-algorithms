import type { Area } from './geometry.ts';
import type { Step } from './raster.ts';

/** A lit pixel, with its colour already decided. */
export interface Dot {
  readonly x: number;
  readonly y: number;
  readonly color: string;
  readonly strength: number;
}

/** One square for each pixel, in an image that can grow without losing quality. */
export function toSvg(dots: readonly Dot[], visible: Area, background: string): string {
  const width = visible.max.x - visible.min.x + 1;
  const height = visible.max.y - visible.min.y + 1;
  const squares = dots
    .filter(({ x, y }) =>
      x >= visible.min.x && x <= visible.max.x && y >= visible.min.y && y <= visible.max.y)
    .map(({ x, y, color, strength }) => {
      const opacity = strength < 1 ? ` fill-opacity="${Number(strength.toFixed(3))}"` : '';
      const place = `x="${x - visible.min.x}" y="${visible.max.y - y}"`;
      return `<rect ${place} width="1" height="1" fill="${color}"${opacity}/>`;
    });
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" shape-rendering="crispEdges">`,
    `<rect width="${width}" height="${height}" fill="${background}"/>`,
    ...squares,
    '</svg>\n',
  ].join('\n');
}

/** A line for each step: its number, its variables and the pixels it lit. */
export function toCsv(steps: readonly Step[]): string {
  const names = Object.keys(steps[0]?.values ?? {});
  const lines = steps.map((step, i) => [
    i + 1,
    ...names.map(name => step.values[name]),
    step.pixels.map(p => `${p.x} ${p.y}`).join(';'),
  ]);
  return [['step', ...names, 'pixels'], ...lines].map(line => line.join(',') + '\n').join('');
}
