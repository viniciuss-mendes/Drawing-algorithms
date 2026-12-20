import { type ClipResult, cohenSutherland, liangBarsky } from './clip.ts';
import { type Comparison, compare, rivals } from './compare.ts';
import { create, find } from './dom.ts';
import { EXAMPLES, FIRST } from './examples.ts';
import { toCsv, toSvg } from './export.ts';
import { type Area, type Point, areaBetween, distance, pixelAt } from './geometry.ts';
import { GUIDES, explain } from './guide.ts';
import { markStep, showComparison, showGuide, showValues } from './panel.ts';
import { Practice, type PracticeKind, canPractise, randomExercise } from './practice.ts';
import {
  Drawing,
  LIMIT,
  type Scene,
  type Shape,
  type ShapeKind,
  type Sketch,
  isLine,
  pointRange,
  stepsOf,
} from './scene.ts';
import {
  type Clipper,
  type SharedDrawing,
  decode,
  decodeExercise,
  encode,
  encodeExercise,
  parsePoints,
} from './share.ts';
import type { Step } from './trace.ts';
import {
  type Mirror,
  type Transform,
  reflection,
  rotation,
  scaling,
  translation,
} from './transform.ts';
import { type Frame, View } from './view.ts';

type Tool = ShapeKind | 'clip';

const LINE_HINT = 'Drag from one end of the line to the other. Click a shape to select it.';
const HINTS: Record<Tool, string> = {
  dda: LINE_HINT,
  bresenham: LINE_HINT,
  wu: LINE_HINT,
  circle: 'Drag from the centre to the edge of the circle. Click a shape to select it.',
  ellipse: 'Drag from the centre to a corner around the ellipse. Click a shape to select it.',
  bezier:
    'Click four points: one end, two that pull the curve, and the other end. Then drag any of them.',
  polygon: 'Click each corner, and the first one again to finish. Then drag any of them.',
  clip: 'Drag a window. Only the part of the lines inside it keeps its colour.',
};
const LINE_PRACTICE_HINT = 'The orange pixel is the last one. Click the one that comes next.';
const PRACTICE_HINTS: Record<PracticeKind, string> = {
  bresenham: LINE_PRACTICE_HINT,
  dda: LINE_PRACTICE_HINT,
  circle: 'It starts at the top and goes right. Click the next pixel, or any of its mirrored ones.',
};
const EXPLORE_KEYS =
  'On the drawing: arrows move the selected shape, with Shift by 10. Delete removes it, and Ctrl+Z ' +
  'undoes. Space plays, and the comma and the full stop go one step back and forward.';
const PRACTICE_KEYS = 'On the drawing: arrows move the square, and Enter chooses that pixel.';
const TOO_FAR = `That would go beyond ${LIMIT} pixels from the centre.`;
/** Points to start from in the form, for the shapes that take more than two. */
const SAMPLE_POINTS: Partial<Record<Tool, string>> = {
  bezier: '-20,-12 -12,16 10,16 20,-10',
  polygon: '-15,-10 15,-10 0,15',
};
/** How long it takes to play an algorithm, unless its steps would be too fast or too slow. */
const PLAY_MILLIS = 4000;

const first = decode(FIRST)!;
const drawing = new Drawing(first.shapes);
const canvas = find<HTMLCanvasElement>('#canvas');
const view = new View(canvas);
const slider = find<HTMLInputElement>('#step');
const play = find<HTMLButtonElement>('#play');
const rivalList = find<HTMLSelectElement>('#rival');

let tool: Tool = 'bresenham';
let dragStart: Point | null = null;
let dragEnd: Point | null = null;
/** The point of the selected shape being dragged, by its position. */
let handle: number | null = null;
/** Points already clicked of a curve or a polygon that is not finished. */
let placed: readonly Point[] = [];
/** Steps on display, or null for all of them. */
let steps: number | null = first.step;
let rival: ShapeKind | null = null;
let comparison: Comparison | null = null;
let timer = 0;

/** The exercise and what is drawn for it, or null when exploring. */
let practice: { readonly exercise: Practice; readonly scene: Scene } | null = null;
let exerciseKind: PracticeKind = 'bresenham';
let cursor: Point | null = null;
let wrong: Point | null = null;

function clipper(): Clipper {
  return find<HTMLInputElement>('[name=clipper]:checked').value as Clipper;
}

function clip(shape: Shape, area: Area): ClipResult {
  // Lines are drawn between whole pixels, so those are what is clipped.
  const ends = shape.points.map(pixelAt) as [Point, Point];
  return (clipper() === 'cohen' ? cohenSutherland : liangBarsky)(...ends, area);
}

function say(message: string, good = false): void {
  find('#message').textContent = message;
  find('#message').classList.toggle('good', good);
}

/** Runs a change that may be refused, and shows the finished drawing again. */
function change(action: () => boolean | void): void {
  stop();
  steps = null;
  placed = [];
  say(action() === false ? TOO_FAR : '');
  refresh();
}

function refresh(): void {
  document.body.dataset.mode = practice ? 'practise' : 'explore';
  for (const button of document.querySelectorAll<HTMLButtonElement>('[data-set-mode]')) {
    button.ariaPressed = String(button.dataset.setMode === document.body.dataset.mode);
  }
  if (practice) refreshPractice(practice.exercise);
  else refreshExplore();
  paint();
}

function refreshExplore(): void {
  const shape = drawing.selected;

  find('#hint').textContent = HINTS[tool];
  find('#keys').textContent = EXPLORE_KEYS;
  canvas.ariaLabel = 'Drawing. The shapes are listed below it.';
  refreshControls(shape, drawing.scene);
  listShapes();

  const all = shape ? stepsOf(shape) : [];
  if (steps !== null) steps = all.length ? Math.min(steps, all.length) : null;
  slider.max = String(all.length);
  showGuide(shape?.kind ?? (tool === 'clip' ? 'bresenham' : tool));
  showValues(all);
  for (const part of ['#player', '#step-count', '#variables']) find(part).hidden = !all.length;
  find('#steps-empty').hidden = all.length > 0;
  find('#steps-empty').textContent = shape
    ? 'This shape is too thin to light any pixel.'
    : 'Draw something to see how the algorithm works.';
  listRivals(shape);
  showClipping(shape);
  showProgress();
}

/** Enables what makes sense for the selected shape. */
function refreshControls(shape: Shape | null, scene: Scene): void {
  find<HTMLButtonElement>('#undo').disabled = !drawing.canUndo && !placed.length;
  find<HTMLButtonElement>('#remove').disabled = !shape;
  find<HTMLButtonElement>('#clear').disabled = !scene.shapes.length && !scene.clipArea;
  find<HTMLButtonElement>('#remove-clip').disabled = !scene.clipArea;
  find<HTMLButtonElement>('#practise-shape').disabled = !shape || !canPractise(shape);
  find('#finish').hidden = !(tool === 'polygon' && placed.length >= pointRange(tool).min);
  for (const control of find('#transformations').querySelectorAll<
    HTMLInputElement | HTMLButtonElement
  >('input, button')) {
    control.disabled = !shape;
  }
  for (const control of find('#rotate').querySelectorAll<HTMLInputElement>('input, button')) {
    control.disabled = !shape || shape.kind === 'ellipse';
  }
  // Stretched on one axis only, a circle would no longer be one.
  const scaleY = find<HTMLInputElement>('#scale [name=y]');
  scaleY.disabled = !shape || shape.kind === 'circle';
  find('#pivot').textContent =
    shape?.kind === 'circle'
      ? 'A circle turns and grows around its centre, the same on both axes.'
      : shape?.kind === 'ellipse'
        ? 'This algorithm only draws ellipses along the axes, so they cannot be rotated.'
        : 'Rotation and scale keep the first point in place.';
  for (const button of document.querySelectorAll<HTMLButtonElement>('[data-export]')) {
    button.disabled = !scene.shapes.length;
  }
}

function refreshPractice(exercise: Practice): void {
  const { sketch, done, right, guessed, total } = exercise;
  const shown = stepsOf(sketch).slice(0, done);
  const over = !exercise.next;
  find('#hint').textContent = over
    ? 'This is the whole shape. Each step is in the table.'
    : PRACTICE_HINTS[sketch.kind as PracticeKind];
  find('#keys').textContent = PRACTICE_KEYS;
  canvas.ariaLabel = `Exercise: ${describe(sketch)}`;
  find('#score').textContent = `${right} right of ${guessed}, ${total - guessed} to go`;
  find<HTMLButtonElement>('#reveal').disabled = over;
  find('#steps-empty').hidden = true;
  for (const part of ['#step-count', '#variables']) find(part).hidden = false;
  for (const button of document.querySelectorAll<HTMLButtonElement>('[data-export]')) {
    button.disabled = false;
  }
  find('#step-count').textContent = `Step ${done} of ${total + 1}. ${describe(sketch)}`;
  showGuide(sketch.kind);
  showValues(shown);
  markStep(shown, done);
}

function paint(): void {
  find<HTMLButtonElement>('#zoom-in').disabled = !view.canZoomIn;
  find<HTMLButtonElement>('#zoom-out').disabled = !view.canZoomOut;
  view.draw(practice ? practiceFrame(practice.exercise, practice.scene) : exploreFrame());
}

function practiceFrame(exercise: Practice, scene: Scene): Frame {
  return {
    scene,
    draft: null,
    draftArea: null,
    steps: exercise.done,
    comparison: null,
    ideal: find<HTMLInputElement>('#ideal').checked,
    handles: [],
    cursor: exercise.next && cursor,
    wrong,
    clip,
  };
}

function exploreFrame(): Frame {
  let { scene } = drawing;
  const shape = drawing.selected;
  const dragging = dragStart && dragEnd ? ([dragStart, dragEnd] as const) : null;
  let handles = shape && takesClicks(shape.kind) ? shape.points.map(pixelAt) : [];
  let draft: Sketch | null = null;
  if (handle !== null && shape && dragEnd) {
    const moved = { ...shape, points: shape.points.with(handle, dragEnd) };
    scene = { ...scene, shapes: scene.shapes.map(s => (s === shape ? moved : s)) };
    handles = moved.points.map(pixelAt);
  } else if (placed.length) {
    handles = dragEnd ? [...placed, dragEnd] : [...placed];
    draft = unfinished(handles);
  } else if (dragging && tool !== 'clip' && !takesClicks(tool)) {
    draft = { kind: tool, points: dragging };
  }
  return {
    scene,
    draft,
    draftArea: dragging && tool === 'clip' ? areaBetween(...dragging) : null,
    steps,
    comparison,
    ideal: find<HTMLInputElement>('#ideal').checked,
    handles,
    cursor: null,
    wrong: null,
    clip,
  };
}

/** A curve or a polygon as it would be if it ended now. */
function unfinished(points: readonly Point[]): Sketch | null {
  if (tool === 'polygon') return points.length < 3 ? null : { kind: tool, points };
  if (tool !== 'bezier') return null;
  const last = points.at(-1)!;
  return { kind: tool, points: [...points, last, last, last].slice(0, 4) };
}

/**
 * Curves and polygons are drawn with one click for each point, which can be dragged afterwards. The
 * other shapes are drawn by dragging.
 */
function takesClicks(kind: Tool): kind is 'bezier' | 'polygon' {
  return kind === 'bezier' || kind === 'polygon';
}

function listShapes(): void {
  const { shapes, selectedId } = drawing.scene;
  const list = find('#shapes');
  const hadFocus = list.contains(document.activeElement);
  list.replaceChildren(
    ...shapes.map((shape, i) => {
      const button = create('button', { textContent: `${i + 1}. ${describe(shape)}` });
      button.type = 'button';
      button.ariaPressed = String(shape.id === selectedId);
      button.onclick = () => change(() => drawing.select(shape.id));
      return create('li', {}, button);
    }),
  );
  if (!shapes.length) list.append(create('li', { textContent: 'None yet.' }));
  if (hadFocus) list.querySelector<HTMLElement>('[aria-pressed=true]')?.focus();
}

function describe({ kind, points }: Sketch): string {
  const show = (p: Point) => `(${pixelAt(p).x}, ${pixelAt(p).y})`;
  const title = GUIDES[kind].name;
  const [a, b] = points as [Point, Point];
  switch (kind) {
    case 'circle':
      return `${title}, centre ${show(a)}, radius ${Math.round(distance(a, b))}`;
    case 'ellipse': {
      const radii = [b.x - a.x, b.y - a.y].map(r => Math.round(Math.abs(r))).join(' and ');
      return `${title}, centre ${show(a)}, radii ${radii}`;
    }
    case 'polygon':
      return `${title}, ${points.length} corners, from ${show(a)}`;
    default:
      return `${title}, ${show(a)} to ${show(points.at(-1)!)}`;
  }
}

function listRivals(shape: Shape | null): void {
  const options = shape ? rivals(shape) : [];
  find('#comparison').hidden = !options.length;
  if (!options.some(({ kind }) => kind === rival)) rival = null;
  rivalList.replaceChildren(
    new Option('Nothing', ''),
    ...options.map(({ kind }) => new Option(GUIDES[kind].name, kind, false, kind === rival)),
  );
}

/** Shows which step is on display, without building the code and the table again. */
function showProgress(): void {
  const shape = drawing.selected;
  const all = shape ? stepsOf(shape) : [];
  slider.value = String(steps ?? all.length);
  find('#step-count').textContent = `Step ${steps ?? all.length} of ${all.length}`;
  find<HTMLButtonElement>('#previous').disabled = steps === 1 || all.length < 2;
  find<HTMLButtonElement>('#next').disabled = steps === null || steps >= all.length;
  markStep(all, steps);

  const other = shape && rivals(shape).find(({ kind }) => kind === rival);
  comparison = other ? compare(shape, other, steps ?? Infinity) : null;
  find('#versus').hidden = !comparison;
  if (comparison) showComparison(comparison);
}

function showClipping(shape: Shape | null): void {
  const { clipArea } = drawing.scene;
  const visible = Boolean(clipArea && shape && isLine(shape));
  find('#clipping').hidden = !visible;
  if (!visible) return;
  find('#trace').replaceChildren(
    ...clip(shape!, clipArea!).trace.map(text => create('li', { textContent: text })),
  );
}

function goToStep(step: number): void {
  const all = drawing.selected ? stepsOf(drawing.selected) : [];
  if (!all.length) return;
  steps = Math.max(1, Math.min(all.length, step));
  const pixel = all[steps - 1]!.pixels.at(-1);
  if (pixel) view.follow(pixel);
  showProgress();
  paint();
}

function moveStep(by: number): void {
  stop();
  goToStep((steps ?? Number(slider.max)) + by);
}

function stop(): void {
  clearInterval(timer);
  timer = 0;
  play.textContent = 'Play';
}

play.onclick = () => {
  const last = Number(slider.max);
  if (timer || !last) {
    stop();
    return;
  }
  let step = steps === null || steps >= last ? 0 : steps;
  play.textContent = 'Pause';
  const pace = Math.max(40, Math.min(300, PLAY_MILLIS / last));
  timer = window.setInterval(() => {
    step++;
    goToStep(step);
    if (step >= last) stop();
  }, pace);
};

slider.oninput = () => {
  stop();
  goToStep(Number(slider.value));
};
find('#previous').onclick = () => moveStep(-1);
find('#next').onclick = () => moveStep(1);

rivalList.onchange = () => {
  rival = (rivalList.value || null) as ShapeKind | null;
  showProgress();
  paint();
};

canvas.onpointerdown = event => {
  if (event.button !== 0) return;
  canvas.setPointerCapture(event.pointerId);
  dragStart = dragEnd = view.pointAt(event);
  if (practice) {
    moveCursor(dragStart);
    return;
  }
  stop();
  const shape = drawing.selected;
  if (shape && takesClicks(shape.kind) && !placed.length) {
    const index = shape.points.findIndex(p => isNear(pixelAt(p), dragStart!));
    handle = index < 0 ? null : index;
  }
  steps = null;
  refresh();
};

canvas.onpointermove = event => {
  const point = view.pointAt(event);
  if (practice) {
    moveCursor(point);
    return;
  }
  showPosition(point);
  if (!dragStart && !placed.length) return;
  dragEnd = point;
  paint();
};

canvas.onpointerup = () => {
  if (!dragStart || !dragEnd) return;
  const [a, b, moved] = [dragStart, dragEnd, handle];
  dragStart = dragEnd = handle = null;
  if (practice) {
    answer();
    return;
  }
  const still = a.x === b.x && a.y === b.y;
  if (moved !== null && !still) change(() => drawing.movePoint(moved, b));
  else if (takesClicks(tool)) place(b);
  else if (still) {
    const shape = shapeAt(a);
    change(() => shape && drawing.select(shape.id));
  } else if (tool === 'clip') change(() => drawing.setClipArea(areaBetween(a, b)));
  else add(tool, [a, b]);
};

canvas.onpointercancel = () => {
  dragStart = dragEnd = handle = null;
  paint();
};

canvas.onpointerleave = () => {
  find('#position').textContent = '';
};

function add(kind: ShapeKind, points: readonly Point[]): void {
  change(() => drawing.add(kind, points));
}

/** Takes one more point of a curve or a polygon, and ends it with the last one. */
function place(point: Point): void {
  if (!takesClicks(tool)) return;
  const { min, max } = pointRange(tool);
  if (placed.length >= min && isNear(placed[0]!, point)) {
    add(tool, placed);
    return;
  }
  const last = placed.at(-1);
  if (!last || last.x !== point.x || last.y !== point.y) placed = [...placed, point];
  if (placed.length === max) add(tool, placed);
  else refresh();
}

function showPosition({ x, y }: Point): void {
  find('#position').textContent = `x ${x}, y ${y}`;
}

/** Pixels are small to aim at, so the ones around count too. */
function isNear(a: Point, b: Point, reach = 1): boolean {
  return Math.abs(a.x - b.x) <= reach && Math.abs(a.y - b.y) <= reach;
}

/** The shape under a click, or the nearest pixel around it. */
function shapeAt(point: Point): Shape | undefined {
  const near = (reach: number) =>
    drawing.scene.shapes.findLast(shape =>
      stepsOf(shape).some(step => step.pixels.some(p => isNear(p, point, reach))),
    );
  return near(0) ?? near(1);
}

/** The smallest area with every pixel of the shapes, or null when there is none. */
function areaOf(shapes: readonly Sketch[]): Area | null {
  let [left, bottom, right, top] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const shape of shapes) {
    for (const { pixels } of stepsOf(shape)) {
      for (const { x, y } of pixels) {
        left = Math.min(left, x);
        right = Math.max(right, x);
        bottom = Math.min(bottom, y);
        top = Math.max(top, y);
      }
    }
  }
  return left > right ? null : { min: { x: left, y: bottom }, max: { x: right, y: top } };
}

/** Gets as close as it can with all the shapes on display. */
function fit(shapes: readonly Sketch[]): void {
  const area = areaOf(shapes);
  if (area) view.fit(area);
}

/** Typed shapes can be anywhere, so this steps back when part of the new one is out of sight. */
function showWhole(): void {
  const area = drawing.selected && areaOf([drawing.selected]);
  if (!area || (view.shows(area.min) && view.shows(area.max))) return;
  view.fit(area);
  paint();
}

/** What to look at when the zoom changes: the current step, or the middle of the shape. */
function focus(): Point {
  const shape = practice ? practice.exercise.sketch : drawing.selected;
  const shown = practice ? practice.exercise.done : steps;
  if (!shape) return { x: 0, y: 0 };
  const pixel = shown === null ? undefined : stepsOf(shape)[shown - 1]?.pixels[0];
  if (pixel) return pixel;
  const area = areaOf([shape]);
  if (!area) return pixelAt(shape.points[0]!);
  return pixelAt({ x: (area.min.x + area.max.x) / 2, y: (area.min.y + area.max.y) / 2 });
}

find('#zoom-in').onclick = () => {
  view.zoomIn(focus());
  paint();
};
find('#zoom-out').onclick = () => {
  view.zoomOut(focus());
  paint();
};
find('#ideal').onchange = paint;

function practise(sketch: Sketch): void {
  stop();
  say('');
  placed = [];
  wrong = null;
  exerciseKind = sketch.kind as PracticeKind;
  find<HTMLInputElement>(`[name=exercise][value=${exerciseKind}]`).checked = true;
  practice = {
    exercise: new Practice(sketch),
    scene: { shapes: [{ ...sketch, id: 0 }], selectedId: 0, clipArea: null },
  };
  cursor = stepsOf(sketch)[0]!.pixels[0]!;
  fit([sketch]);
  view.follow(cursor);
  refresh();
}

function newExercise(): void {
  practise(randomExercise(exerciseKind));
}

function explore(): void {
  if (!practice) return;
  practice = null;
  say('');
  fit(drawing.scene.shapes);
  refresh();
}

function moveCursor(point: Point): void {
  cursor = point;
  showPosition(point);
  paint();
}

function answer(): void {
  const next = practice?.exercise.next;
  if (!practice || !next || !cursor) return;
  const reason = explain(practice.exercise.sketch.kind, next.trace);
  if (practice.exercise.answer(cursor)) {
    afterStep(practice.exercise, next, `Right. ${reason}`);
  } else {
    wrong = cursor;
    say(`Not (${cursor.x}, ${cursor.y}). ${reason} Try again.`);
    refresh();
  }
}

find('#reveal').onclick = () => {
  const next = practice?.exercise.next;
  if (!practice || !next) return;
  practice.exercise.reveal();
  afterStep(practice.exercise, next, explain(practice.exercise.sketch.kind, next.trace));
};

function afterStep({ next, right, total }: Practice, step: Step, message: string): void {
  wrong = null;
  const result = `Finished: ${right} of ${total} right at the first try.`;
  say(next ? message : `${message} ${result}`, true);
  view.follow(step.pixels[0]!);
  refresh();
}

find('#new-exercise').onclick = newExercise;
for (const input of document.querySelectorAll<HTMLInputElement>('[name=exercise]')) {
  input.onchange = () => {
    exerciseKind = input.value as PracticeKind;
    newExercise();
  };
  if (input.checked) exerciseKind = input.value as PracticeKind;
}
for (const button of document.querySelectorAll<HTMLButtonElement>('[data-set-mode]')) {
  button.onclick = () => {
    if (button.dataset.setMode === 'explore') explore();
    else if (!practice) newExercise();
  };
}
find('#practise-shape').onclick = () => {
  const shape = drawing.selected;
  if (shape && canPractise(shape)) practise({ kind: shape.kind, points: shape.points });
};

/** Also shows the form that suits the tool. */
function useTool(chosen: Tool): void {
  tool = chosen;
  const sample = SAMPLE_POINTS[tool];
  const points = find<HTMLInputElement>('[name=points]');
  points.value = sample ?? '';
  points.disabled = !sample;
  find('#many-points').hidden = !sample;
  find('#two-points').hidden = Boolean(sample);
  for (const input of find('#two-points').querySelectorAll('input')) {
    input.disabled = Boolean(sample);
  }
}

for (const input of document.querySelectorAll<HTMLInputElement>('[name=tool]')) {
  input.onchange = () => {
    useTool(input.value as Tool);
    placed = [];
    refresh();
  };
  // A browser may keep the choice from before the page was reloaded.
  if (input.checked) useTool(input.value as Tool);
}

for (const input of document.querySelectorAll<HTMLInputElement>('[name=clipper]')) {
  input.onchange = refresh;
}

/** Calls the action with the numbers of the form, instead of sending it. */
function onSubmit(selector: string, action: (number: (name: string) => number) => void): void {
  const form = find<HTMLFormElement>(selector);
  form.onsubmit = event => {
    event.preventDefault();
    action(name => form.querySelector<HTMLInputElement>(`[name=${name}]`)!.valueAsNumber);
  };
}

const transform = (make: (shape: Shape) => Transform) =>
  change(() => drawing.transform(make(drawing.selected!)));

onSubmit('#coordinates', number => {
  if (takesClicks(tool)) {
    const points = parsePoints(find<HTMLInputElement>('[name=points]').value);
    const { min, max } = pointRange(tool);
    if (!points || points.length < min || points.length > max) {
      const count = min === max ? min : `${min} to ${max}`;
      say(`Write ${count} points, such as ${SAMPLE_POINTS[tool]}.`);
      return;
    }
    add(tool, points);
  } else {
    const a = { x: number('x1'), y: number('y1') };
    const b = { x: number('x2'), y: number('y2') };
    if (tool === 'clip') {
      change(() => drawing.setClipArea(areaBetween(a, b)));
      return;
    }
    add(tool, [a, b]);
  }
  showWhole();
});
onSubmit('#translate', number => transform(() => translation(number('x'), number('y'))));
onSubmit('#rotate', number => transform(shape => rotation(number('degrees'), shape.points[0]!)));
onSubmit('#scale', number =>
  transform(shape =>
    scaling(number('x'), number(shape.kind === 'circle' ? 'x' : 'y'), shape.points[0]!),
  ),
);
for (const button of document.querySelectorAll<HTMLButtonElement>('[data-mirror]')) {
  button.onclick = () => transform(() => reflection(button.dataset.mirror as Mirror));
}

function undo(): void {
  if (placed.length) {
    placed = placed.slice(0, -1);
    refresh();
  } else if (drawing.canUndo) {
    change(() => drawing.undo());
  }
}

find('#undo').onclick = undo;
find('#finish').onclick = () => add('polygon', placed);
find('#remove').onclick = () => change(() => drawing.removeSelected());
find('#clear').onclick = () => change(() => drawing.clear());
find('#remove-clip').onclick = () => change(() => drawing.setClipArea(null));

for (const { name, link } of EXAMPLES) {
  const button = create('button', { textContent: name });
  button.type = 'button';
  button.onclick = () => show(decode(link)!);
  find('#examples').append(button);
}

function show(shared: SharedDrawing): void {
  practice = null;
  find<HTMLInputElement>(`[name=clipper][value=${shared.clipper}]`).checked = true;
  change(() => drawing.load(shared.shapes, shared.clipArea, shared.selected));
  ({ step: steps, rival } = shared);
  fit(shared.shapes);
  refresh();
}

function openAddress(): void {
  const link = location.hash.slice(1);
  if (!link) return;
  const exercise = decodeExercise(link);
  const shared = decode(link);
  if (exercise) practise(exercise);
  else if (shared) show(shared);
  else say('This link does not have a valid drawing.');
}

function linkToThis(): string {
  if (practice) return encodeExercise(practice.exercise.sketch);
  const { shapes, clipArea, selectedId } = drawing.scene;
  const selected = shapes.findIndex(s => s.id === selectedId) + 1;
  return encode({ shapes, clipArea, clipper: clipper(), selected, step: steps, rival });
}

find('#share').onclick = async () => {
  history.replaceState(null, '', `#${linkToThis()}`);
  try {
    await navigator.clipboard.writeText(location.href);
    say('Link copied.', true);
  } catch {
    say('The link to this drawing is now in the address bar.', true);
  }
};

function download(name: string, content: Blob): void {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(content);
  link.download = name;
  link.click();
  // Only after the browser has started to read it.
  setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
}

find('#png').onclick = () =>
  canvas.toBlob(image => image && download('drawing.png', image), 'image/png');
find('#svg').onclick = () => {
  const frame = practice ? practiceFrame(practice.exercise, practice.scene) : exploreFrame();
  const svg = toSvg(view.dots(frame), view.visible, view.background);
  download('drawing.svg', new Blob([svg], { type: 'image/svg+xml' }));
};
find('#csv').onclick = () => {
  const shape = drawing.selected;
  if (shape) download(`${shape.kind}-steps.csv`, new Blob([toCsv(stepsOf(shape))], { type: 'text/csv' }));
};

const ARROWS: Record<string, Point> = {
  ArrowLeft: { x: -1, y: 0 },
  ArrowRight: { x: 1, y: 0 },
  ArrowUp: { x: 0, y: 1 },
  ArrowDown: { x: 0, y: -1 },
};

const removeSelected = () => {
  if (drawing.selected) change(() => drawing.removeSelected());
};

/** What each key does on the drawing, besides the arrows. */
const EXPLORE_ACTIONS: Record<string, () => void> = {
  Delete: removeSelected,
  Backspace: removeSelected,
  ' ': () => play.click(),
  ',': () => moveStep(-1),
  '.': () => moveStep(1),
  Enter: () => {
    if (!find('#finish').hidden) add('polygon', placed);
  },
  Escape: () => {
    placed = [];
    refresh();
  },
};
const PRACTICE_ACTIONS: Record<string, () => void> = { Enter: answer, ' ': answer };

document.onkeydown = event => {
  // Inside a field, the keys belong to the text.
  if (event.target instanceof HTMLInputElement && /number|text/.test(event.target.type)) return;
  if ((event.ctrlKey || event.metaKey) && !event.shiftKey && event.key.toLowerCase() === 'z') {
    event.preventDefault();
    if (!practice) undo();
    return;
  }
  if (event.ctrlKey || event.metaKey || event.altKey) return;
  const onCanvas = event.target === canvas;
  if (!onCanvas && !find('#shapes').contains(event.target as Node)) return;

  const arrow = ARROWS[event.key];
  const distance = event.shiftKey ? 10 : 1;
  if (arrow) {
    const move = translation(arrow.x * distance, arrow.y * distance);
    event.preventDefault();
    if (practice) moveCursor(view.clamp(move(cursor!)));
    else if (drawing.selected) transform(() => move);
    return;
  }
  // On the list, Enter and Space choose a shape.
  if (!onCanvas && event.key !== 'Delete' && event.key !== 'Backspace') return;
  const action = (practice ? PRACTICE_ACTIONS : EXPLORE_ACTIONS)[event.key];
  if (!action) return;
  event.preventDefault();
  action();
};

const themeButton = find<HTMLButtonElement>('#theme');
const systemTheme = matchMedia('(prefers-color-scheme: dark)');

/** The page already starts with the right theme, set by the script in index.html. */
function setTheme(theme: string): void {
  document.documentElement.dataset.theme = theme;
  themeButton.ariaPressed = String(theme === 'dark');
  view.updateColors();
  paint();
}

themeButton.onclick = () => {
  const theme = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  setTheme(theme);
  try {
    localStorage.setItem('theme', theme);
  } catch {
    // Without storage, the choice lasts until the page closes.
  }
};

/** Follows the system until someone chooses a theme here. */
systemTheme.onchange = () => {
  try {
    if (localStorage.getItem('theme')) return;
  } catch {
    // Nothing was chosen.
  }
  setTheme(systemTheme.matches ? 'dark' : 'light');
};

window.onhashchange = openAddress;

fit(drawing.scene.shapes);
refresh();
openAddress();
setTheme(document.documentElement.dataset.theme ?? 'light');
