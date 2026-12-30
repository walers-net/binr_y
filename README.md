# binr_y

binr_y is a dependency-free JavaScript renderer for animated backgrounds made of zeros and ones. It draws the grid on an HTML canvas, refreshes individual cells and can shift the grid as the mouse moves. You can set the grid size, colors and fade depth on each edge directly in HTML.

The demo uses the project description as its seed. The same `data-random-string` and grid size reproduce the initial digit pattern. Shades and update positions still vary.

![Red binr_y title over an animated grid of binary digits fading at the top and bottom](docs/demo.gif)

[Settings reference](docs/settings.md) · [Debug controls](#debug-controls)

## Quick start

Copy [the stylesheet](css/binr_y.css) and [the production script](js/binr_y.js). Load both in the document head and place the canvas in the body. The deferred script starts each canvas marked with `data-binry`.

```html
<!DOCTYPE html>
<html lang="en">
<head>
	<meta charset="utf-8">
	<title>Binary matrix</title>
	<link rel="stylesheet" href="./css/binr_y.css">
	<script src="./js/binr_y.js" defer></script>
</head>
<body>
	<canvas class="binr_y" data-binry aria-hidden="true" hidden></canvas>
</body>
</html>
```

This creates a fullscreen grid with 16 px cells, mouse scrolling and no edge fade. Add only the attributes you want to change. If a template supplies the settings, follow the [guide to escaping dynamic canvas attributes](docs/settings.md#escaping-dynamic-canvas-attributes).

## Production and demo scripts

Load **one** script per page. Both support the [manual JavaScript API](docs/settings.md#manual-start-and-cleanup). Both scripts now use `data-random-string` to seed the digits. When upgrading production from build 51, rename `data-message` to `data-random-string`. The text now seeds a pseudorandom sequence instead of repeating its UTF-8 bits. An empty, omitted or oversized seed generates a random 16-bit value. See the [input limits](docs/settings.md#input-limits) for seed text and JSON attributes.

| Script | When to use it |
| --- | --- |
| [binr_y.js](js/binr_y.js) | Production. This standalone snapshot has no keyboard shortcuts, overlay or performance counters. It is refreshed only on explicit request. |
| [binr_y.dbg.js](js/binr_y.dbg.js) | Development. Open [index.html](index.html) locally or over HTTP(S) and press `d` to try the controls. Closing the overlay restores the startup settings. |

If you used the old `binr_y.js` for debugging, switch its URL to `js/binr_y.dbg.js`. Save any changes you want to keep in the canvas attributes or manual options.

## Browser compatibility

Both standalone scripts target ES2015 syntax and require Canvas 2D, typed arrays and `requestAnimationFrame`.

- Without `ResizeObserver`, the grid uses its calculated dimensions on startup, window resize and layout changes. External CSS size changes alone are not observed.
- Mouse events handle scrolling when Pointer Events are unavailable. Older media query listeners support changes to reduced motion. Without `matchMedia`, the script cannot detect that preference.
- Browsers without Web Animations draw immediately. Use comma-separated `rgba()` colors for older canvas implementations.
- The script can encode UTF-8 seeds without `TextEncoder`. If Web Crypto is unavailable, the visual seed uses `Math.random()`.

## Options and layout

The [complete settings reference](docs/settings.md) lists all 12 demo settings, their JavaScript equivalents, accepted values, defaults and fallbacks. This is the demo configuration.

```html
<canvas id="binr_y" class="binr_y" aria-hidden="true" hidden
	data-binry
	data-mode="sized"
	data-width="100%"
	data-height="90%"
	data-x="auto"
	data-y="auto"
	data-random-string="binr_y animates a grid of zeros and ones on an HTML canvas. Customize the colors, edge fades and mouse movement, or use text to seed the pattern."
	data-cell-size="15"
	data-edge-rows='{"top":18,"right":0,"bottom":18,"left":0}'
	data-background="#e4e4de"
	data-shades='["rgb(0 0 0 / 24%)","rgb(0 0 0 / 16%)","rgb(0 0 0 / 12%)","rgb(0 0 0 / 6%)"]'
	data-scroll="true"
	data-reduced-motion="false"></canvas>
```

The matrix is centered and fades only at the top and bottom. At a 1280 × 800 CSS-pixel viewport, the grid rounds to 1275 × 720 px and starts at x=2.5 px, y=40 px. Remove `data-background` and `data-shades` to inherit the [CSS theme](#theme-and-fonts).

## Canvas styling and layout

### Properties controlled by CSS

The renderer leaves these properties to [`css/binr_y.css`](css/binr_y.css). Override them in a stylesheet loaded afterward. The `.binr_y` class applies to every matrix. Use an ID such as `#binr_y` to target one canvas.

| Property | Default | Effect |
| --- | --- | --- |
| `position` | `fixed` | Anchors the canvas to the viewport, which the renderer uses for layout calculations. |
| `z-index` | `-1` | Places the canvas behind the parent’s content. JavaScript isolates the parent’s stacking context while the renderer runs. |
| `right`, `bottom` | `auto` | Leaves placement to the top and left coordinates calculated by the renderer. |
| `display` | `block` | Removes the inline baseline gap. The `.binr_y[hidden]` rule switches it to `none` while the HTML `hidden` attribute is present. |
| `pointer-events` | `none` | Lets clicks and taps reach the page beneath the canvas. |

### Properties controlled by JavaScript

| Property or behavior | How to control it |
| --- | --- |
| Inline `width`, `height`, `left` and `top` | Use the [layout options](#options-and-layout) or debug controls. The renderer recalculates the rectangle on resize. |
| `hidden` attribute and inline `visibility` | Startup removes `hidden` for measurement and keeps the canvas invisible until the first draw. Calling `stop()` restores the original state. |
| Bitmap resolution and digit size | The renderer sets the canvas pixel dimensions. Use `cellSize` to change the grid and digit size. |
| Fade-in and resize transitions | The renderer animates these changes when supported and respects reduced motion. |

## Theme and fonts

JavaScript reads the following CSS values to draw the matrix and style the debug overlay. Standard CSS `color` and `background-color` do not recolor the pixels drawn inside the canvas.

Load your overrides after `binr_y.css` and before starting the renderer. For example, this restores the darker palette used before build 44.

```css
.binr_y {
	--binr-y-shades: rgb(0 0 0 / 40%) | rgb(0 0 0 / 30%) | rgb(0 0 0 / 20%) | rgb(0 0 0 / 10%);
}
```

| CSS property | What it controls |
| --- | --- |
| `--binr-y-background` | Opaque canvas color. Match the page background to blend the edges into the page. |
| `--binr-y-shades` | One to eight digit colors separated by `\|`. |
| `font-family` | Matrix digits. Defaults to `monospace`. The `cellSize` option sets the digit size. |
| `--binr-y-font-family` | Debug overlay only. Defaults to `monospace`. |

Canvas attributes or manual options take precedence over CSS, followed by built-in defaults. An invalid palette length falls back to the entire next palette. An invalid shade uses the corresponding fallback shade, cycling through shorter fallback palettes. Restart the renderer to pick up new color values.

### Upgrading to build 44

- Load the updated stylesheet alongside the script. Fixed positioning, stacking and pointer handling moved from JavaScript to `.binr_y`.
- Remove `data-demo` from the canvas. The lighter demo palette is now the default. If your page uses a different background, set `--binr-y-background` explicitly.
- For older module or classic bundle integrations, choose one of the [two standalone scripts](#production-and-demo-scripts).

## Debug controls

The debug script styles its own panel without a stylesheet. With `binr_y.dbg.js` loaded, press `d` to open the overlay. Press it again to close the overlay and restore the original settings.

With one running canvas, shortcuts work anywhere except in editable fields. With multiple canvases, focus the canvas to debug or Tab to a dedicated button like this one. Set `aria-controls` to the canvas ID. This keeps decorative canvases out of the tab order.

```html
<button type="button" data-binry-debug aria-controls="binr_y">Debug background</button>
```

Activate the button or press `d` while it has focus to toggle that canvas’s panel. Switching targets hides the previous panel and preserves its settings. With no target focused, shortcuts leave all canvases alone. Stopping all but one renderer restores single-canvas shortcuts.

| Key | Action while the overlay is open |
| --- | --- |
| `s` | Toggle mouse-driven scrolling. |
| `t` / `b` / `l` / `r` | Toggle the top, bottom, left or right edge independently. |
| `x` | Toggle the fade and dissolve for all selected edges without losing the selection. With no depth set, the effect starts at 16 cells. |
| `e` | Cycle the adjustment target through all enabled edges, top, right, bottom and left. |
| `2` / `8` | Decrease or increase the target depth by one cell. Adjusting an individual edge enables it at a positive depth. Zero turns it off. |
| `f` | Switch between fullscreen and sized mode using the configured rectangle. |
| `m` / `M` | Decrease or increase the character size by 1 CSS pixel, within 12–48 px. |
| `w` / `W` | Decrease or increase the canvas width by one cell in sized mode. |
| `h` / `H` | Decrease or increase the canvas height by one cell in sized mode. |
| Arrow keys | Move the canvas by 1 CSS pixel in sized mode. |
| Shift + arrow | Move the canvas by 10 CSS pixels in sized mode. |

Hold a movement, dimension, edge depth, or character-size key to repeat it. Width and height show CSS layout pixels. A separate bitmap line appears when the backing dimensions differ.

The panel groups keyboard shortcuts under **Motion & edges** and **Layout**. The three counters show drawing rate, update rate and average update time. The renderer refreshes counters about once per second while the overlay is open, using the existing animation loop. `FPS` counts updates that draw, `u/s` counts all updates, and `ms/u` measures average synchronous update time. Sampling pauses when the tab is hidden, reduced motion blocks updates, or the grid is empty.

## Rendering and lifecycle

- The canvas fades in over 400 ms after its first draw. Resize transitions take 180 ms, preserve overlapping cells, and start from the currently displayed rectangle if interrupted. Transitions skip animation when the Web Animations API is unavailable or reduced motion is enabled.
- The renderer caches digit tiles and packs two cells into each byte. A random update samples about 5% of the grid. Mouse-driven shifts are spaced at least 96 ms apart, and animated edge swaps at least 120 ms apart.
- The main bitmap is capped at 1.5 million pixels. The animation targets 60 updates per second when focused and 30 when visible but unfocused. A hidden tab suspends updates and releases the canvas and atlas bitmaps. Reduced motion keeps the matrix static by default. Debug build 57 adds a [per-canvas opt-in](docs/settings.md#text-input-and-motion) for grid updates only. Production build 56 ignores this option.

## Project files

| File | Role |
| --- | --- |
| [`docs/settings.md`](docs/settings.md) | Canvas attributes, options, defaults and examples. |
| [`index.html`](index.html) | Demo markup and matrix configuration. |
| [`css/base.css`](css/base.css) | Demo layout and page typography. |
| [`css/binr_y.css`](css/binr_y.css) | Canvas layout, matrix font and default colors. |
| [`js/binr_y.js`](js/binr_y.js) | Standalone production snapshot, updated on request. |
| [`js/binr_y.dbg.js`](js/binr_y.dbg.js) | Renderer with interactive layout controls and performance counters. |

