# Drawing Algorithms

[![CI](https://github.com/viniciuss-mendes/Drawing-algorithms/actions/workflows/ci.yml/badge.svg)](https://github.com/viniciuss-mendes/Drawing-algorithms/actions/workflows/ci.yml)

The classic algorithms that turn lines and circles into pixels, in TypeScript, on a page that shows
them working **one step at a time**. The drawing uses big pixels on purpose, so that each decision of an
algorithm can be seen. Use it to study, to teach, or to check your own implementation. It has no runtime dependencies.

**[Try it in the browser](https://viniciuss-mendes.github.io/Drawing-algorithms/)**

![The same line drawn by Bresenham and by Wu, with the steps and an explanation, in the dark theme](docs/smooth.png)

<details>
<summary>Clipping, and a line halfway through, in the light theme</summary>

![Two lines and a circle, with a clipping window and the decisions of Cohen-Sutherland](docs/clipping.png)

![The 40th step of a DDA line, marked in the drawing and in the table](docs/steps.png)

</details>

## What it does

| | Algorithms |
| --- | --- |
| Drawing | DDA line, Bresenham line, anti-aliased line (Xiaolin Wu), Bresenham circle, Bresenham ellipse |
| Clipping | Cohen-Sutherland, Liang-Barsky |
| Transformations | Translation, rotation, scale, reflection over X, Y and both |

- Draw by dragging or by typing the coordinates, or start from an example
- Play an algorithm or move through it, with the value of each variable in a table
- Read why a line was accepted, cut or rejected by the clipping window, and compare both algorithms
- Read how each algorithm works, next to the code at the heart of it
- Keep several shapes, transform the selected one and undo anything
- **Share a drawing as a link.** It is all in the address, such as
  [this comparison](https://viniciuss-mendes.github.io/Drawing-algorithms/#shapes=bresenham_-42_4_42_24*wu_-42_-18_42_2),
  and nothing is sent to a server
- **Take it with you:** the drawing as PNG or SVG, and the steps as CSV, to compare with your own code
- Choose the light or the dark theme, which starts as the one of your system

On the drawing, the arrows move the selected shape (with Shift, by 10), Delete removes it and Ctrl+Z
undoes.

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
src/share.ts       a drawing to a link and back
src/export.ts      SVG and CSV
src/guide.ts       the explanations, and examples.ts, the drawings to start from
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
pixel from the ideal line. The two pixels of each step of the anti-aliased line must add up to one,
centred on the ideal line. Circles must be symmetric and close to their radius, and ellipses of every
size up to 30 by 30 must be closed. The two clipping
algorithms, which work in different ways, must agree on 20,000 random lines. Links are tested with broken
and hostile addresses, as anyone can write one.

## History and credits

By [Vinicius Silva Mendes](https://github.com/viniciuss-mendes). It started in 2022 as an assignment for
a computer graphics course, in JavaScript with jQuery, and was rewritten in 2026. The original is in the
[first commit](https://github.com/viniciuss-mendes/Drawing-algorithms/tree/906b097).

The algorithms are the work of Jack Bresenham, Danny Cohen and Ivan Sutherland, and You-Dong Liang and
Brian Barsky, and Xiaolin Wu. The ellipse follows the form given by Alois Zingl.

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
