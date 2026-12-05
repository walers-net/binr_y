# binr_y

binr_y is a browser JavaScript module that turns a text message into an animated binary matrix on a 2D canvas. It cycles through the message's UTF-8 bytes from the most significant bit to the least significant bit. The animation refreshes cells at random and can shift the grid in response to mouse movement.

![binr_y demo with a red title over the binary matrix](docs/demo.png)

## Design and deploy

Use [`binr_y.js`](js/binr_y.js) while designing the layout. Use [`binr_y.raw.js`](js/binr_y.raw.js) in production. Both modules expose `startBinry(canvas, options)`. The production module omits the debug overlay, keyboard shortcuts, and performance counters.

1. Preview the page with `binr_y.js`, or open [the local demo](index.html), which includes the same design controls. Press `d` to open the overlay. Use the [debug controls](#debug-controls) to position and size the canvas against your page content.
2. Record your settings before closing the overlay. Copy the layout mode, font size, rows per edge, and scroll state into `mode`, `cellSize`, `edgeRows`, and `scroll`. In sized mode, read the canvas's inline CSS `width` and `height` in your browser's inspector, since the overlay reports bitmap dimensions. For a fixed position, wait for the resize transition to finish and copy the overlay's `x` and `y` values with their `px` suffix. For a responsive layout, use percentage values for the dimensions you want to scale and omit `x` or `y` on any axis you want centered.
3. Pass the recorded settings to `startBinry`, switch the import to `binr_y.raw.js`, and preview the production layout at the viewport sizes you support.

## Embed the production module

Copy [`binr_y.raw.js`](js/binr_y.raw.js) and [`binr_y.css`](css/binr_y.css) into your project. Serve the module over HTTP(S) with a JavaScript MIME type. Place the canvas inside the element whose content should appear in front of it. Use `aria-hidden="true"` for a decorative canvas.

```html
<link rel="stylesheet" href="./css/binr_y.css">
<canvas id="binr_y" class="binr_y" aria-hidden="true" hidden></canvas>

<script type="module">
  import { startBinry } from './js/binr_y.raw.js';

  const canvas = document.getElementById('binr_y');
  const stop = startBinry(canvas, {
    mode: 'sized',
    width: '60%',
    height: '50%',
    cellSize: 17,
    edgeRows: 8,
    scroll: false,
  });

  // Call stop() before removing or reinitializing the canvas.
</script>
```

The example centers the matrix on both axes. With no options, the renderer fills the viewport with whole cells. The returned function stops the renderer, disconnects its observer and listeners, clears the drawing buffers, and restores the canvas's original inline styles and hidden state.

## Options and layout

| Option | Default | Effect |
| --- | --- | --- |
| `mode` | `'fullscreen'` | Cover the viewport, or use `'sized'` for a custom rectangle. |
| `width` | `'640px'` | Positive width in CSS pixels or as a percentage of the viewport width. |
| `height` | `'480px'` | Positive height in CSS pixels or as a percentage of the viewport height. |
| `x` | Centered | Offset from the left in CSS pixels or as a percentage of the viewport width. |
| `y` | Centered | Offset from the top in CSS pixels or as a percentage of the viewport height. |
| `message` | `'This is binr_y by Pascal Walers (https://pascal.walers.net)'` | Optional text to encode. Omit it to use the default. An empty string uses `'0'`. |
| `cellSize` | `16` | Character size, cell side length, and mouse movement threshold in CSS pixels. Accepted range is 12 to 48. |
| `edgeRows` | `0` | Number of rows to dissolve at each edge, capped at half the grid height rounded down so the bands never overlap. Pass a non-negative integer. Zero disables the effect. |
| `shades` | Black at 40%, 30%, 20%, and 10% opacity | Pass one to eight CSS colors to replace the default palette. Translucent colors are blended onto the opaque background when the tiles are built. |
| `background` | `'#e4e4de'` | Opaque canvas background color. Pass the page's background color to blend the canvas into a themed page. |
| `scroll` | `true` | Allow mouse movement to shift the grid. Set to `false` to disable shifting while keeping random updates active. |

`followPointer` is an alias for `scroll` when `scroll` is omitted.

In sized mode, percentages use the viewport width or height. Each dimension rounds up to a whole cell, capped at the largest whole-cell size that fits. An omitted `x` or `y` centers the rounded rectangle on that axis. Explicit offsets are measured from the left or top and may extend outside the viewport. In fullscreen mode, the rounded grid starts at the top-left and the sized layout settings are ignored. If either viewport dimension is too small for one cell, the matrix stops drawing.

The demo requests 100% width and 90% height with 17 px cells and a dissolve of up to 16 rows at each edge. At a 1280 × 800 CSS-pixel viewport, the centered canvas measures 1275 × 731 px and starts at x=2.5 px, y=34.5 px.

## Theme and fonts

The demo uses the browser's generic `monospace` family for page text, matrix digits, and the debug overlay. You can open it offline with the fonts already available on your system.

To customize an embedded matrix, load your stylesheet after `binr_y.css`. Set `--binr-y-background` to an opaque color and `--binr-y-shades` to one to eight CSS colors separated by `|`. Explicit `background` and `shades` options take precedence. Set `--binr-y-font-family` on the canvas to override `monospace` for the digits and debug overlay. If you use a web font, load it before calling `startBinry` so the renderer can use it when it builds the digit tiles.

## Debug controls

Press `d` to open the overlay. Press it again to close the overlay and restore the original settings.

| Key | Action while the overlay is open |
| --- | --- |
| `s` | Toggle mouse-driven scrolling. |
| `x` | Toggle the edge dissolve and fade together when a positive row count is selected. |
| `2` / `8` | Decrease or increase the fade by one row per edge. Zero turns it off. |
| `f` | Switch between fullscreen and sized mode using the configured rectangle. |
| `m` / `M` | Decrease or increase the character size by 1 CSS pixel, within 12–48 px. |
| `w` / `W` | Decrease or increase the canvas width by one cell in sized mode. |
| `h` / `H` | Decrease or increase the canvas height by one cell in sized mode. |
| Arrow keys | Move the canvas by 1 CSS pixel in sized mode. |
| Shift + arrow | Move the canvas by 10 CSS pixels in sized mode. |

Hold a movement, dimension, edge-row, or character-size key to repeat it. The overlay displays the bitmap dimensions, which can be smaller than the CSS layout dimensions when the pixel budget applies.

The counters sample once per second while the overlay is open. `FPS` counts updates that draw, `u/s` counts all updates, and `ms/u` measures average synchronous update time. Sampling pauses when the tab is hidden, reduced motion is enabled, or the grid is empty.

## Rendering and lifecycle

- The canvas fades in over 400 ms after its first draw. Resize transitions take 180 ms, preserve overlapping cells, and start from the currently displayed rectangle if interrupted. Transitions skip animation when the Web Animations API is unavailable or reduced motion is enabled.
- The renderer caches digit tiles and packs two cells into each byte. A random update samples about 5% of the grid. Mouse-driven shifts are spaced at least 96 ms apart, and animated edge swaps at least 120 ms apart.
- The main bitmap is capped at 1.5 million pixels. The animation targets 60 updates per second when focused and 30 when visible but unfocused. A hidden tab suspends updates and releases the canvas and atlas bitmaps. Reduced motion keeps the matrix static.

## Project files

| File | Role |
| --- | --- |
| [`index.html`](index.html) | Demo markup and matrix configuration. |
| [`css/base.css`](css/base.css) | Demo layout, typography, and matrix theme. |
| [`css/binr_y.css`](css/binr_y.css) | Default matrix colors for reuse. |
| [`js/binr_y.js`](js/binr_y.js) | Design module with interactive layout controls and performance counters. |
| [`js/binr_y.raw.js`](js/binr_y.raw.js) | Production module. |
| [`js/binr_y.classic.js`](js/binr_y.classic.js) | Generated design script used by the local demo. |

The demo uses the classic bundle so `index.html` works from a local file. After editing `js/binr_y.js`, regenerate that bundle with `node scripts/build-classic.mjs`. Update the version and build number in the module header using the Luxembourg date in `YY.MMDD` format.
