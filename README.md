# Drawing Algorithms

[![CI](https://github.com/viniciuss-mendes/Drawing-algorithms/actions/workflows/ci.yml/badge.svg)](https://github.com/viniciuss-mendes/Drawing-algorithms/actions/workflows/ci.yml)

The classic algorithms that turn lines and circles into pixels, in TypeScript, on a page that shows
them working **one step at a time**. The drawing uses big pixels on purpose, so that each decision of an
algorithm can be seen. It has no runtime dependencies.

**[Try it in the browser](https://viniciuss-mendes.github.io/Drawing-algorithms/)**

![Two lines and a circle, with a clipping window and the decisions of Cohen-Sutherland](docs/clipping.png)

<details>
<summary>A line halfway through, with the variables of each step</summary>

![The 40th step of a DDA line, marked in the drawing and in the table](docs/steps.png)

</details>

## What it does

| | Algorithms |
| --- | --- |
| Drawing | DDA line, Bresenham line, Bresenham circle |
| Clipping | Cohen-Sutherland, Liang-Barsky |
| Transformations | Translation, rotation, scale, reflection over X, Y and both |

- Draw by dragging, or by typing the coordinates
- Play an algorithm or move through it, with the value of each variable in a table
- Read why a line was accepted, cut or rejected by the clipping window, and compare both algorithms
- Keep several shapes, transform the selected one and undo anything

## Running it

You need Node.js 24 or later.

```bash
npm install
npm run dev
```

Then open the address it shows, usually <http://localhost:5173>.

| Command | What it does |
| --- | --- |
| `npm test` | Runs the tests |
| `npm run build` | Checks the types and writes the site to `dist` |
| `npm run preview` | Serves what was built |

Every change on `master` that passes the tests is published to GitHub Pages.

## How it is built

```text
src/geometry.ts    points and areas
src/raster.ts      lines and circles to pixels, step by step
src/clip.ts        the part of a line inside a window, and how it was found
src/transform.ts   functions that move a point
src/scene.ts       the shapes, the selection and undo
src/view.ts        draws a scene on the canvas
src/main.ts        connects the page to the rest
```

- **The algorithms know nothing about the page.** They receive points and return pixels or lines,
  with a record of each step. The page only shows that record.
- **Clipping does not change the shapes.** The window can be moved or removed, and the line is whole
  again.
- **Shapes keep exact coordinates,** which are rounded only to light pixels. Turning a line one degree
  360 times gives the same line.

### Tests

Both line algorithms are checked in every direction: right ends, no gaps, and never more than half a
pixel from the ideal line. Circles must be symmetric and close to their radius. The two clipping
algorithms, which work in different ways, must agree on 20,000 random lines.

## History and credits

By [Vinicius Silva Mendes](https://github.com/viniciuss-mendes). It started in 2022 as an assignment for
a computer graphics course, in JavaScript with jQuery, and was rewritten in 2026. The original is in the
[first commit](https://github.com/viniciuss-mendes/Drawing-algorithms/tree/906b097).

The algorithms are the work of Jack Bresenham, Danny Cohen and Ivan Sutherland, and You-Dong Liang and
Brian Barsky.

The rewrite fixed, among others, these problems of the original:

| Original | Now |
| --- | --- |
| The page only worked inside JSFiddle, because jQuery was loaded too late | It runs anywhere |
| Clipping a line outside the window with Liang-Barsky could freeze the page | The line is hidden |
| The clipping window had to be dragged in one direction | Any two opposite corners work |
| Scale changed only one axis | It changes both |
| A DDA line missed its first pixel and drew one too many at the end | It has exactly the right pixels |

## License

[MIT](LICENSE)
