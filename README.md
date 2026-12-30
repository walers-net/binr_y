# binr_y

binr_y is a dependency-free JavaScript renderer for animated backgrounds made of zeros and ones. It draws the grid on an HTML canvas, refreshes individual cells and can shift the grid as the mouse moves. You can set the grid size, colors and fade depth on each edge directly in HTML.

Open [the demo](index.html) and move the mouse to shift the grid. Press `d` to inspect the live settings.

![Red binr_y title over an animated grid of binary digits fading at the top and bottom](docs/demo.gif)

[Settings reference](docs/settings.md) · [Debug controls](#debug-controls)

## Quick start

**Build 61 embeds directly in an existing page with two files.** Copy [css/binr_y.css](css/binr_y.css) and [js/binr_y.js](js/binr_y.js). No wrapper, page class or initialization code is required.

Add these lines to `<head>` after your site styles. Adjust the paths to match your site.

```html
<link rel="stylesheet" href="./css/binr_y.css">
<script src="./js/binr_y.js" defer></script>
```

Place the background canvas immediately inside `<body>`, before the existing content.

```html
<canvas data-binry aria-hidden="true" hidden></canvas>
```

`data-binry` activates both the dedicated styles and automatic startup. The renderer reveals the canvas after its first draw. The default grid uses 16 px cells, follows mouse movement and has no edge fade. The canvas lets clicks and taps pass through to the page.

**Host page compatibility.** The renderer leaves the parent’s styles and stacking context untouched. Keep `css/base.css` and `body.binry-demo` on the demo page only. If the grid disappears behind an opaque background, see [integration troubleshooting](docs/settings.md#integrating-with-an-existing-page).

For settings supplied by a template, see [escaping dynamic canvas attributes](docs/settings.md#escaping-dynamic-canvas-attributes).

## Production and demo scripts

Load **one script per page** with `defer`. Both support automatic startup from canvas attributes and the [manual JavaScript API](docs/settings.md#manual-start-and-cleanup).

| Script | Build | Features |
| --- | --- | --- |
| [binr_y.js](js/binr_y.js) | 61 | Standalone production snapshot with 11 canvas settings. Always respects the system reduced-motion preference when available. |
| [binr_y.dbg.js](js/binr_y.dbg.js) | 61 | The same settings plus a [reduced-motion override](docs/settings.md#text-input-and-motion), keyboard controls and a live performance panel. |

The production snapshot is refreshed only on request. For development, replace the production script tag with `<script src="./js/binr_y.dbg.js" defer></script>`. The same canvas markup works with both scripts. Production ignores `data-reduced-motion` and debug buttons.

When upgrading from build 51, rename `data-message` to `data-random-string`. The string seeds the digit sequence. Missing, empty or oversized input generates a random 16-bit seed. See [input limits](docs/settings.md#input-limits).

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

The demo uses the project description as its seed. The same seed and grid size reproduce the initial digits. Shades and update positions vary. The matrix is centered and fades only at the top and bottom. At a 1280 × 800 CSS-pixel viewport, the grid rounds to 1275 × 720 px and starts at x=2.5 px, y=40 px. Remove `data-background` and `data-shades` to inherit the [CSS theme](#theme-and-fonts).

## Canvas styling and layout

### Properties controlled by CSS

The [dedicated stylesheet](css/binr_y.css) targets only `canvas[data-binry]` and `canvas.binr_y`, including their hidden states. It resets common host styles on those canvases before applying the defaults below.

| Property | Default | Effect |
| --- | --- | --- |
| `position` | `fixed` | Anchors the canvas to the viewport, which the renderer uses for layout calculations. |
| `z-index` | `-1` | Places the canvas behind normal content in the existing stacking context. The renderer leaves the parent’s styles untouched. |
| `right`, `bottom` | `auto` | Leaves placement to the top and left coordinates calculated by the renderer. |
| `display` | `block` | Removes the inline baseline gap. The renderer stylesheet switches it to `none` while the HTML `hidden` attribute is present. |
| Box sizing | `border-box` | Zero margin, padding and border keep grid measurements aligned. The renderer removes maximum width and height constraints. |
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

Load overrides after `binr_y.css` and before starting the renderer. This example darkens the digits for both automatic and manual canvases. Omit `data-shades` to use the CSS palette.

```css
canvas[data-binry],
canvas.binr_y {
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

### Upgrading to build 61

- Update the stylesheet and your chosen script together. The renderer no longer sets or restores `isolation` on the parent. Check pages that relied on that stacking context.
- Existing canvases with both `class="binr_y"` and `data-binry` still work. For a manually started canvas, keep the class and omit the automatic startup marker.
- Use the [new canvas selectors](docs/settings.md#stylesheet-scope) for theme overrides. The old `.binr_y` selector alone has lower specificity.
- For older demos, remove `data-demo` and set `--binr-y-background` to match the page. See [production and demo scripts](#production-and-demo-scripts) for the seed attribute migration.

## Debug controls

Press `d` to open the panel. Press it again to close it and restore the startup settings. Save changes you want to keep in the canvas attributes or manual options. The script applies panel styles directly in JavaScript and switches to two columns on short, wide screens. The canvas still uses [binr_y.css](css/binr_y.css).

With one canvas, shortcuts work outside editable fields. With several, focus a canvas or activate its [dedicated debug button](docs/settings.md#debugging-multiple-canvases). Shortcuts affect only the selected canvas.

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

The panel groups keyboard shortcuts under **Motion & edges** and **Layout**. The renderer refreshes counters about once per second while the overlay is open, using the existing animation loop. `FPS` counts updates that draw, `u/s` counts all updates, and `ms/u` measures average synchronous update time. Sampling pauses when the tab is hidden, reduced motion blocks updates, or the grid is empty.

## Rendering and lifecycle

- The canvas fades in over 400 ms after its first draw. Resize transitions take 180 ms, preserve overlapping cells, and start from the currently displayed rectangle if interrupted. Transitions skip animation when the Web Animations API is unavailable or reduced motion is enabled.
- The renderer caches digit tiles and packs two cells into each byte. A random update samples about 5% of the grid. Mouse-driven shifts are spaced at least 96 ms apart, and animated edge swaps at least 120 ms apart.
- The main bitmap is capped at 1.5 million pixels. The animation targets 60 updates per second when focused and 30 when visible but unfocused. A hidden tab suspends updates and releases the canvas and atlas bitmaps. Reduced motion keeps the matrix static by default. The debug script offers a [per-canvas opt-in](docs/settings.md#text-input-and-motion) for grid updates only. Production build 61 ignores this option.

## Project files

| File | Role |
| --- | --- |
| [`docs/settings.md`](docs/settings.md) | Canvas attributes, options, defaults and examples. |
| [`index.html`](index.html) | Demo markup and matrix configuration. |
| [`css/base.css`](css/base.css) | Demo layout and page typography. |
| [`css/binr_y.css`](css/binr_y.css) | Canvas layout, matrix font and default colors. |
| [`js/binr_y.js`](js/binr_y.js) | Standalone production snapshot, updated on request. |
| [`js/binr_y.dbg.js`](js/binr_y.dbg.js) | Renderer with interactive layout controls and performance counters. |

