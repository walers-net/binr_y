# binr_y settings

[Quick start](../README.md#quick-start) · [Full canvas example](../README.md#options-and-layout) · [CSS layout](../README.md#canvas-styling-and-layout) · [Debug shortcuts](../README.md#debug-controls)

[Production build 61](../js/binr_y.js) supports 11 canvas settings. [Debug build 61](../js/binr_y.dbg.js) adds `data-reduced-motion` and supports [separate debug controls for each canvas](#debugging-multiple-canvases). See [browser compatibility](../README.md#browser-compatibility).

Load one script with `defer`. The script reads each marked canvas once when it runs. The presence of `data-binry` enables automatic startup, even when its value is `"false"`. Remove the attribute for [manual startup](#manual-start-and-cleanup). Changing a data attribute after startup has no effect on a running instance.

## All settings

Defaults apply when a setting is missing or invalid. The demo overrides several defaults. Each canvas has its own settings.

| Canvas attribute | JavaScript option | Accepted values | Default |
| --- | --- | --- | --- |
| `data-mode` | `mode` | `fullscreen` or `sized` | `fullscreen` |
| `data-width` | `width` | Positive length in `px` or `%` of viewport width | `640px` in sized mode |
| `data-height` | `height` | Positive length in `px` or `%` of viewport height | `480px` in sized mode |
| `data-x` | `x` | `auto` or signed length from the left in `px` or `%` | Center horizontally |
| `data-y` | `y` | `auto` or signed length from the top in `px` or `%` | Center vertically |
| `data-random-string` | `message` | Plain text, including Unicode | Random 16-bit seed per startup |
| `data-cell-size` | `cellSize` | Finite number from 12 to 48 inclusive, in CSS pixels | `16` |
| `data-edge-rows` | `edgeRows` | `-1`, `0`, a positive safe integer or a per-side object | `0` on all sides |
| `data-background` | `background` | Canvas-compatible CSS color. Choose an opaque color matching the page. | CSS theme, then `#e4e4de` |
| `data-shades` | `shades` | Array of 1–8 CSS color strings | CSS theme, then black at 24%, 16%, 12% and 6% opacity |
| `data-scroll` | `scroll` | Boolean `true` or `false` | `true` |
| `data-reduced-motion` | `animateWithReducedMotion` | Boolean, debug only | `false` |

### Attribute syntax and fallbacks

Use plain text for mode, lengths, message and background. The script parses `data-cell-size`, `data-edge-rows`, `data-shades`, `data-scroll` and `data-reduced-motion` as JSON. Use lowercase booleans, numbers without units, double quotes around JSON keys and strings, and single quotes around static HTML attributes that contain JSON double quotes.

- `data-cell-size="17"` selects 17 px cells. `data-cell-size="17px"` falls back to 16.
- `data-scroll="false"` disables mouse shifts. An empty attribute or `"off"` falls back to true.
- Malformed JSON resets only that setting. Valid settings on the same canvas still apply.

## Escaping dynamic canvas attributes

When a server template builds the canvas, keep the attribute names fixed and quote every value. Use the template’s HTML attribute encoder once, at the point where it writes each value. If your template already escapes quoted attributes, pass it the unescaped text or serialized JSON.

- For `data-random-string`, escape the original text directly.
- For `data-shades` and other JSON settings, serialize the value first, then escape the entire JSON string for the surrounding HTML attribute. JSON serialization alone leaves characters that can end the attribute. A backslash before a quote has no special meaning to the HTML parser.

This PHP example uses both quote styles. Replace the sample values with your application’s settings.

```php
<?php
$seed = 'Ada\'s "A & B" <demo>';
$shades = ['#112233', 'rgba(0, 0, 0, 0.25)'];
$palette = json_encode($shades, JSON_THROW_ON_ERROR);
?>
<canvas class="binr_y" data-binry aria-hidden="true" hidden
	data-random-string="<?= htmlspecialchars($seed, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8') ?>"
	data-shades='<?= htmlspecialchars($palette, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8') ?>'></canvas>
```

The browser decodes HTML character references before the renderer reads the attributes. The seed arrives as `Ada's "A & B" <demo>` and the palette parses as two colors. See [OWASP’s guidance on HTML attribute encoding](https://cheatsheetseries.owasp.org/cheatsheets/Cross_Site_Scripting_Prevention_Cheat_Sheet.html#output-encoding-for-html-attribute-contexts) and [PHP’s htmlspecialchars reference](https://www.php.net/manual/en/function.htmlspecialchars.php).

If the values already exist in JavaScript, omit `data-binry` and use the [manual API](#manual-start-and-cleanup). Pass native values directly, for example `Binry.startBinry(canvas, { message: seed, shades })`. This avoids building an HTML string.

## Input limits

Both scripts check JavaScript string length in UTF-16 code units. The limits are inclusive. For example, `A` counts as one unit and `🌙` counts as two. Attribute values are measured after HTML decoding, including JSON whitespace and punctuation.

| Input | Maximum | Result when exceeded |
| --- | ---: | --- |
| `data-random-string` or manual `message` | 4,096 | Generate a random 16-bit seed before either UTF-8 encoder runs. |
| `data-cell-size` | 32 | Use 16 CSS pixels. |
| `data-scroll` | 32 | Enable mouse scrolling. |
| `data-reduced-motion` (debug only) | 32 | Respect reduced motion. |
| `data-edge-rows` | 256 | Disable all fades. |
| `data-shades` | 2,048 | Use the CSS palette, then built-in shades. |

The renderer skips JSON parsing for each oversized attribute and keeps the remaining settings. Manual options already contain native values, so only the seed length limit applies to them. These checks bound renderer work after the browser has read the HTML.

## Stylesheet scope

Load [binr_y.css](../css/binr_y.css) with [binr_y.js](../js/binr_y.js) for production. The stylesheet matches marked canvases only. The script looks for `canvas[data-binry]` once, after parsing the document. Reserve these markers for matrices so charts and other canvases retain their own styles.

| Markup | Matrix styles | Automatic startup |
| --- | --- | --- |
| `<canvas data-binry></canvas>` | Yes | Yes |
| `<canvas data-binry="false"></canvas>` | Yes | Yes |
| `<canvas class="binr_y"></canvas>` | Yes | No |
| `<canvas></canvas>` | No | No |
| `<div class="binr_y"></div>` | No | No |

A canvas can use both markers, as in the demo. To override defaults in build 61, use `canvas.binr_y` for class-based markup or `canvas[data-binry]` for attribute-only markup. A bare `.binr_y` selector has lower specificity. Use an ID to style just one matrix.

### Integrating with an existing page

For a page with an existing chart, add a separate decorative canvas. Leave the chart’s attributes unchanged. Here the matrix uses a light background and a 12-row fade on the top and bottom.

```html
<canvas data-binry aria-hidden="true" hidden
	data-background="#f8fafc"
	data-edge-rows='{"top":12,"bottom":12}'></canvas>
<canvas id="chart"></canvas>
```

The renderer sets `width`, `height`, `left`, `top` and `visibility` on the matrix canvas. It never writes to the parent’s style, even during resize or cleanup. Mouse movement is observed on the window, so the canvas can keep `pointer-events: none`. Set `data-scroll="false"` to disable mouse shifts.

Load the dedicated stylesheet after the site’s general styles. It resets ordinary canvas styles on the matrix with `all: initial` before setting its layout and theme. Custom properties still participate in the cascade. Load intentional theme overrides afterward.

- **Shifted or clipped matrix** — Place the canvas directly inside `body`, outside transformed or clipped content wrappers. A transformed ancestor can change the containing block for fixed positioning.
- **Hidden background** — The renderer only styles the canvas and leaves the parent’s stacking context unchanged. With the default `z-index: -1`, opaque ancestors or sections can cover the matrix. Use transparent backgrounds where the pattern should show. Set `data-background` to match the page color because the canvas itself is opaque.
- **Unexpected styling** — More specific site selectors, inline styles and `!important` can override the dedicated stylesheet. Narrow conflicting rules to the intended host canvas.

## Size and position

`fullscreen` starts at the top left and ignores width, height, x and y. `sized` rounds each requested dimension up to a whole cell and caps it at the largest grid that fits the viewport. Drawing stops when either viewport dimension cannot fit one cell.

Lengths accept decimals such as `62.5%`. Include the unit even for zero. Use `0px` to align an axis to the origin and `auto` to center it. In JavaScript, omit the corresponding option to center it. Negative offsets are allowed and can move the canvas partly offscreen. A percentage offset positions the upper-left corner of the canvas.

```html
<canvas class="binr_y" data-binry aria-hidden="true" hidden
	data-mode="sized" data-width="75%" data-height="320px"
	data-x="auto" data-y="24px"></canvas>
```

## Text input and motion

`data-random-string="Hello"` seeds the digit generator with the UTF-8 bytes of `Hello`. Missing, empty or oversized text generates a random 16-bit seed once per startup. The initial grid, new cells exposed by scrolling and random updates all draw from one continuous sequence. The generator keeps going across row boundaries, so short inputs do not tile the grid. Natural runs of identical digits can still occur.

The same seed gives the same initial digits at the same grid size. Shades and update positions vary independently. The manual option remains `message` and uses the same fallback for missing, empty or non-string values.

When upgrading from production build 51, replace `data-message` with `data-random-string`. The manual option is still `message`. The matrix no longer repeats the literal input bits.

Cell size controls digit size, grid spacing and the mouse movement threshold. Setting `scroll` to false keeps random updates and edge animation active. System reduced motion keeps the matrix static by default. Hidden tabs suspend updates.

In the debug script, use `data-reduced-motion="true"` or start an unmarked canvas manually after the visitor explicitly chooses motion.

```js
const stop = Binry.startBinry(canvas, { animateWithReducedMotion: true });
```

Only boolean `true` enables the override. Missing, invalid and false values follow the system preference at startup and whenever it changes. The override applies only to that canvas’s grid updates. Entrance and resize transitions still respect reduced motion. Production build 61 ignores the option.

Motion can cause discomfort for people who request reduced motion. Keep the default unless the visitor opts in, and provide a way to stop the animation. Call `stop()` to dispose of the renderer before restarting it with different settings.

## Edge fades

One number sets all four sides. An object sets `top`, `right`, `bottom` and `left` independently.

| Value | Result |
| --- | --- |
| `0` | Disable that edge. With all edges disabled, the renderer skips the mask and edge animation. |
| Positive integer | Fade over that many rows for top and bottom, or columns for left and right. Depth is capped at the grid size. |
| `-1` | Use the full height or width and follow the grid on resize. |

Omitted and invalid sides use zero. Unknown keys are ignored. The nearest enabled edge controls overlaps. Use numeric `-1` for full depth. The string `"full"` is invalid.

```html
<canvas class="binr_y" data-binry aria-hidden="true" hidden
	data-edge-rows='{"top":8,"right":0,"bottom":16,"left":-1}'></canvas>
```

## Colors and fonts

The renderer checks explicit attributes or manual options first, then the canvas CSS theme, then built-in colors. A palette with zero or more than eight entries falls back as a whole. A rejected color within a valid-length palette uses the corresponding fallback entry, wrapping around a shorter palette. Translucent shades blend into the background.

```html
<canvas class="binr_y" data-binry aria-hidden="true" hidden
	data-background="#101820"
	data-shades='["#ffffff66","#ffffff33","#ffffff1a"]'></canvas>
```

To share colors across canvases, omit both color attributes and load your overrides after [binr_y.css](../css/binr_y.css). CSS uses a vertical bar between shades.

```css
canvas[data-binry],
canvas.binr_y {
	--binr-y-background: #101820;
	--binr-y-shades: #ffffff66 | #ffffff33 | #ffffff1a;
	font-family: monospace;
	--binr-y-font-family: monospace;
}
```

`font-family` controls the digits. `--binr-y-font-family` controls only the debug overlay. Both default to monospace. Restart the renderer to apply new startup colors.

## Debugging multiple canvases

Load `binr_y.dbg.js` and give each canvas a unique ID. Add `data-binry-debug` to a native button and point `aria-controls` at that ID. The buttons let keyboard users choose a target while the decorative canvases stay out of the tab order. Include these buttons only on pages that load the debug script.

```html
<canvas id="upper" class="binr_y" data-binry aria-hidden="true" hidden
	data-mode="sized" data-width="100%" data-height="45%" data-y="0px"
	data-edge-rows='{"bottom":3}'></canvas>
<canvas id="lower" class="binr_y" data-binry aria-hidden="true" hidden
	data-mode="sized" data-width="100%" data-height="45%" data-y="55%"
	data-edge-rows='{"top":6}'></canvas>

<button type="button" data-binry-debug aria-controls="upper">Debug upper grid</button>
<button type="button" data-binry-debug aria-controls="lower">Debug lower grid</button>
```

1. Tab to **Debug upper grid** and press Enter or Space to open its panel. Press `8` to increase the bottom fade from three cells to four.
2. Tab to **Debug lower grid**. The first panel hides and keeps its edits. Press `d` to open the second panel. Its top fade remains six cells.
3. Return focus to the first button to see its panel again. Press `d` to close it and restore the original depth.

With multiple instances, [shortcuts](../README.md#debug-controls) require focus on a registered canvas or its button. Editable fields do not trigger commands. When only one renderer remains, its shortcuts work without selecting a target.

The debug script sets panel styles directly on the generated elements. It needs no separate panel stylesheet or injected style block. The panel groups **Motion & edges** and **Layout** side by side at viewport widths of at least 560 px and heights of at most 520 px. It scales down when needed. The bitmap row appears only when the drawing buffer differs from the CSS size.

## Manual start and cleanup

Keep `class="binr_y"` for the canvas styles. Omit `data-binry` and pass native JavaScript values to `Binry.startBinry`. Manual calls read the supplied options and CSS. They do not merge in canvas data attributes. With a deferred script in the head, wait for `DOMContentLoaded` before calling the API from an inline script.

```html
<canvas id="matrix" class="binr_y" aria-hidden="true" hidden></canvas>
<script>
	document.addEventListener('DOMContentLoaded', () => {
		const canvas = document.getElementById('matrix');
		const stop = Binry.startBinry(canvas, {
			mode: 'sized',
			width: '75%',
			height: '320px',
			y: '24px',
			message: 'Hello',
			cellSize: 18,
			edgeRows: { top: 8, bottom: 8 },
			scroll: false,
		});

		// Call stop() before removing or restarting this canvas.
	});
</script>
```

Omitting the options object or passing `null` uses defaults. The legacy JavaScript option `followPointer` supplies a boolean fallback only when `scroll` is missing or invalid. Use `scroll` for new integrations.

The returned `stop()` function disconnects listeners and the resize observer, cancels animation, clears drawing buffers and restores the original inline layout and hidden state. Automatic startup does not expose a stop handle. Choose manual startup for canvases that will be replaced or reconfigured.
