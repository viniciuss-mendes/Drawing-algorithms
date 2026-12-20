import type { ClipResult } from './clip.ts';
import type { Comparison } from './compare.ts';
import type { Dot } from './export.ts';
import { type Area, type Point, distance, pixelAt } from './geometry.ts';
import { type Scene, type Shape, type Sketch, isLine, stepsOf } from './scene.ts';
import type { Step } from './trace.ts';

/** From the widest to the closest: pixels from the centre to each edge, and the size of each one. */
const ZOOMS = [
  { halfWidth: 48, halfHeight: 36, cell: 10 },
  { halfWidth: 24, halfHeight: 18, cell: 20 },
  { halfWidth: 12, halfHeight: 9, cell: 40 },
] as const;
const ORIGIN: Point = { x: 0, y: 0 };

/** The colours come from the style sheet, as --canvas-background and so on. */
const COLORS = [
  'background',
  'grid',
  'axis',
  'shape',
  'selected',
  'clipped',
  'accent',
  'ideal',
  'wrong',
] as const;
type Colors = Record<(typeof COLORS)[number], string>;

export interface Frame {
  readonly scene: Scene;
  /** The shape being drawn, which is not in the scene yet. */
  readonly draft: Sketch | null;
  readonly draftArea: Area | null;
  /** How many steps of the selected shape to show, or null for the finished drawing. */
  readonly steps: number | null;
  /** The selected shape against another algorithm, which then takes its place. */
  readonly comparison: Comparison | null;
  /** Whether to draw the exact shape over the pixels of the selected one. */
  readonly ideal: boolean;
  /** Points that can be dragged. */
  readonly handles: readonly Point[];
  readonly cursor: Point | null;
  readonly wrong: Point | null;
  readonly clip: (shape: Shape, area: Area) => ClipResult;
}

/** Draws the scene as big pixels on a canvas. */
export class View {
  readonly #canvas: HTMLCanvasElement;
  readonly #context: CanvasRenderingContext2D;
  #colors: Colors;
  #zoom = 0;
  #centre = ORIGIN;

  constructor(canvas: HTMLCanvasElement) {
    const context = canvas.getContext('2d');
    if (!context) throw new Error('This browser has no canvas');
    this.#canvas = canvas;
    this.#context = context;
    this.#colors = readColors(canvas);
    this.#look(0, ORIGIN);
  }

  get background(): string {
    return this.#colors.background;
  }

  get visible(): Area {
    const { halfWidth, halfHeight } = ZOOMS[this.#zoom]!;
    const { x, y } = this.#centre;
    return {
      min: { x: x - halfWidth, y: y - halfHeight },
      max: { x: x + halfWidth, y: y + halfHeight },
    };
  }

  get canZoomIn(): boolean {
    return this.#zoom < ZOOMS.length - 1;
  }

  get canZoomOut(): boolean {
    return this.#zoom > 0 || this.#centre.x !== 0 || this.#centre.y !== 0;
  }

  /** For when the theme changes. */
  updateColors(): void {
    this.#colors = readColors(this.#canvas);
  }

  zoomIn(around: Point): void {
    if (this.canZoomIn) this.#look(this.#zoom + 1, around);
  }

  /** The widest zoom always has the origin in the centre. */
  zoomOut(around: Point): void {
    const zoom = Math.max(0, this.#zoom - 1);
    this.#look(zoom, zoom === 0 ? ORIGIN : around);
  }

  /** Gets as close as possible with everything on display, and the origin in the centre if it can. */
  fit(area: Area): void {
    const middle = {
      x: Math.round((area.min.x + area.max.x) / 2),
      y: Math.round((area.min.y + area.max.y) / 2),
    };
    for (let zoom = ZOOMS.length - 1; zoom >= 0; zoom--) {
      for (const centre of [ORIGIN, middle]) {
        this.#look(zoom, centre);
        if (this.shows(area.min) && this.shows(area.max)) return;
      }
    }
  }

  shows({ x, y }: Point): boolean {
    const { min, max } = this.visible;
    return x >= min.x && x <= max.x && y >= min.y && y <= max.y;
  }

  /** Moves the centre, only if the point would be out of sight. */
  follow(point: Point): void {
    if (!this.shows(point)) this.#look(this.#zoom, pixelAt(point));
  }

  /** The pixel of the drawing under the pointer, kept inside the edges. */
  pointAt(event: PointerEvent): Point {
    const box = this.#canvas.getBoundingClientRect();
    const { min, max } = this.visible;
    const column = Math.floor(((event.clientX - box.left) / box.width) * (max.x - min.x + 1));
    const row = Math.floor(((event.clientY - box.top) / box.height) * (max.y - min.y + 1));
    return this.clamp({ x: min.x + column, y: max.y - row });
  }

  /** The nearest point that is on display. */
  clamp({ x, y }: Point): Point {
    const { min, max } = this.visible;
    return {
      x: Math.max(min.x, Math.min(max.x, x)),
      y: Math.max(min.y, Math.min(max.y, y)),
    };
  }

  draw(frame: Frame): void {
    this.#drawGrid();
    const context = this.#context;
    const { cell } = ZOOMS[this.#zoom]!;
    for (const dot of this.dots(frame)) {
      if (!this.shows(dot)) continue;
      const corner = this.#place(dot);
      context.fillStyle = dot.color;
      context.globalAlpha = dot.strength;
      // The line of the grid stays visible between one pixel and the next.
      context.fillRect(corner.x - cell / 2 + 1, corner.y - cell / 2 + 1, cell - 1, cell - 1);
    }
    context.globalAlpha = 1;

    const selected = frame.scene.shapes.find(s => s.id === frame.scene.selectedId);
    if (selected && frame.ideal) this.#drawIdeal(selected);
    if (selected && frame.steps !== null && !frame.comparison) {
      for (const [a, b] of stepsOf(selected)[frame.steps - 1]?.guides ?? []) {
        this.#stroke([a, b], this.#colors.accent);
      }
    }
    if (frame.handles.length) {
      this.#stroke(frame.handles, this.#colors.ideal, true);
      for (const handle of frame.handles) this.#drawHandle(handle);
    }
    if (frame.wrong) this.#drawCross(frame.wrong);
    if (frame.cursor) this.#outline({ min: frame.cursor, max: frame.cursor });
    const area = frame.draftArea ?? frame.scene.clipArea;
    if (area) this.#outline(area);
  }

  /** The lit pixels, those in front last. */
  dots({ scene, draft, steps, comparison, clip }: Frame): Dot[] {
    const colors = this.#colors;
    const dots: Dot[] = [];
    const light = (lit: readonly Pick<Step, 'pixels' | 'strengths'>[], color: string) => {
      for (const { pixels, strengths } of lit) {
        pixels.forEach((p, i) => dots.push({ ...p, color, strength: strengths?.[i] ?? 1 }));
      }
    };
    for (const shape of scene.shapes) {
      const selected = shape.id === scene.selectedId;
      const color = selected ? colors.selected : colors.shape;
      if (selected && comparison) {
        light([{ pixels: comparison.both }], colors.shape);
        light([{ pixels: comparison.onlyFirst }], colors.selected);
        light([{ pixels: comparison.onlySecond }], colors.accent);
      } else if (selected && steps !== null) {
        const shown = stepsOf(shape).slice(0, steps);
        light(shown.slice(0, -1), color);
        light(shown.slice(-1), colors.accent);
      } else if (scene.clipArea && isLine(shape)) {
        light(stepsOf(shape), colors.clipped);
        const { visible } = clip(shape, scene.clipArea);
        if (visible) light(stepsOf({ kind: shape.kind, points: visible }), color);
      } else {
        light(stepsOf(shape), color);
      }
    }
    if (draft) light(stepsOf(draft), colors.accent);
    return dots;
  }

  #look(zoom: number, centre: Point): void {
    this.#zoom = zoom;
    this.#centre = centre;
    const { halfWidth, halfHeight, cell } = ZOOMS[zoom]!;
    const [width, height] = [(2 * halfWidth + 1) * cell, (2 * halfHeight + 1) * cell];
    // Setting the size, even to the same one, clears the canvas.
    if (this.#canvas.width !== width) this.#canvas.width = width;
    if (this.#canvas.height !== height) this.#canvas.height = height;
  }

  /** The middle of a point of the plane, on the canvas. */
  #place({ x, y }: Point): Point {
    const { min, max } = this.visible;
    const { cell } = ZOOMS[this.#zoom]!;
    return { x: (x - min.x + 0.5) * cell, y: (max.y - y + 0.5) * cell };
  }

  #drawGrid(): void {
    const { width, height } = this.#canvas;
    const { cell } = ZOOMS[this.#zoom]!;
    const context = this.#context;
    const origin = this.#place(ORIGIN);
    context.fillStyle = this.#colors.background;
    context.fillRect(0, 0, width, height);
    context.fillStyle = this.#colors.axis;
    context.fillRect(origin.x - cell / 2, 0, cell, height);
    context.fillRect(0, origin.y - cell / 2, width, cell);
    context.fillStyle = this.#colors.grid;
    for (let x = 0; x < width; x += cell) context.fillRect(x, 0, 1, height);
    for (let y = 0; y < height; y += cell) context.fillRect(0, y, width, 1);
  }

  /** The shape that the pixels try to look like, through the middle of its points. */
  #drawIdeal({ kind, points }: Sketch): void {
    const { cell } = ZOOMS[this.#zoom]!;
    const ends = points.map(pixelAt);
    const placed = ends.map(p => this.#place(p));
    const [a, b, c, d] = placed as [Point, Point, Point, Point];
    const path = new Path2D();
    if (kind === 'circle' || kind === 'ellipse') {
      // Measured like the algorithms do, before rounding.
      const [centre, edge] = points as [Point, Point];
      const radius = distance(centre, edge);
      const [radiusX, radiusY] =
        kind === 'circle'
          ? [radius, radius]
          : [Math.abs(edge.x - centre.x), Math.abs(edge.y - centre.y)];
      path.ellipse(a.x, a.y, Math.round(radiusX) * cell, Math.round(radiusY) * cell, 0, 0, 7);
    } else {
      path.moveTo(a.x, a.y);
      if (kind === 'bezier') path.bezierCurveTo(b.x, b.y, c.x, c.y, d.x, d.y);
      else for (const p of placed.slice(1)) path.lineTo(p.x, p.y);
      if (kind === 'polygon') path.closePath();
    }
    // A border in the colour of the background keeps it visible over the pixels.
    this.#context.strokeStyle = this.#colors.background;
    this.#context.lineWidth = 5;
    this.#context.stroke(path);
    this.#context.strokeStyle = this.#colors.ideal;
    this.#context.lineWidth = 2;
    this.#context.stroke(path);
  }

  #stroke(points: readonly Point[], color: string, dashed = false): void {
    const context = this.#context;
    context.strokeStyle = color;
    context.lineWidth = 2;
    context.setLineDash(dashed ? [6, 6] : []);
    context.beginPath();
    for (const { x, y } of points.map(p => this.#place(p))) context.lineTo(x, y);
    context.stroke();
    context.setLineDash([]);
  }

  #drawHandle(point: Point): void {
    const { x, y } = this.#place(point);
    const context = this.#context;
    context.beginPath();
    context.arc(x, y, 8, 0, 7);
    context.fillStyle = this.#colors.background;
    context.fill();
    context.strokeStyle = this.#colors.accent;
    context.lineWidth = 3;
    context.stroke();
  }

  #drawCross(point: Point): void {
    const { x, y } = this.#place(point);
    const reach = ZOOMS[this.#zoom]!.cell / 4;
    const context = this.#context;
    context.strokeStyle = this.#colors.wrong;
    context.lineWidth = 4;
    context.beginPath();
    context.moveTo(x - reach, y - reach);
    context.lineTo(x + reach, y + reach);
    context.moveTo(x + reach, y - reach);
    context.lineTo(x - reach, y + reach);
    context.stroke();
  }

  #outline({ min, max }: Area): void {
    const { cell } = ZOOMS[this.#zoom]!;
    const corner = this.#place({ x: min.x, y: max.y });
    this.#context.strokeStyle = this.#colors.accent;
    this.#context.lineWidth = 3;
    this.#context.strokeRect(
      corner.x - cell / 2,
      corner.y - cell / 2,
      (max.x - min.x + 1) * cell,
      (max.y - min.y + 1) * cell,
    );
  }
}

function readColors(canvas: HTMLCanvasElement): Colors {
  const style = getComputedStyle(canvas);
  return Object.fromEntries(
    COLORS.map(name => [name, style.getPropertyValue(`--canvas-${name}`).trim()]),
  ) as Colors;
}
