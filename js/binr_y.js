/**
 * @file binr_y animates a grid of zeros and ones on an HTML canvas.
 * Text or a random 16-bit seed determines the initial digit pattern.
 * Options control colors, edge fades and mouse-driven scrolling.
 *
 * @author Pascal Walers
 * @see https://pascal.walers.net
 * @version v26.1230 (56)
 */

const Binry = (() => {
'use strict';

const DEFAULT_SHADES = [
	'rgba(0, 0, 0, 0.24)',
	'rgba(0, 0, 0, 0.16)',
	'rgba(0, 0, 0, 0.12)',
	'rgba(0, 0, 0, 0.06)',
];
const FOCUSED_RATE = 60;
const UNFOCUSED_RATE = 30;
const FOCUSED_PERIOD = 1000 / FOCUSED_RATE;
const UNFOCUSED_PERIOD = 1000 / UNFOCUSED_RATE;
const FRAME_TOLERANCE = 0.5;
const MAX_PIXELS = 1500000;
const UPDATE_RATIO = 0.05;
const SCROLL_INTERVAL = 96;
const STRIP_ROWS = 4;
const EDGE_NAMES = ['top', 'right', 'bottom', 'left'];
const NO_FADE = Object.freeze({ top: 0, right: 0, bottom: 0, left: 0 });
const EDGE_UPDATE_INTERVAL = 120;
const MIN_CELL_SIZE = 12;
const MAX_CELL_SIZE = 48;
// Measure UTF-16 code units before allocating UTF-8 bytes or parsing JSON.
const MAX_SEED_LENGTH = 4096;
const JSON_LIMITS = { cellSize: 32, scroll: 32, edgeRows: 256, shades: 2048 };
const DEFAULT_WIDTH = '640px';
const DEFAULT_HEIGHT = '480px';
const DEFAULT_BACKGROUND = '#e4e4de';
const CANVAS_STYLE_PROPERTIES = ['visibility', 'top', 'left', 'width', 'height'];
const stackingParents = new WeakMap();

// Sibling canvases share a stacking context. Only the last cleanup restores the original style.
function isolateParent(parent) {
	if (!parent) return () => {};

	let state = stackingParents.get(parent);
	if (!state) {
		const { style } = parent;
		state = {
			users: 0,
			value: style.getPropertyValue('isolation'),
			priority: style.getPropertyPriority('isolation'),
		};
		// Keep the canvas above the parent's background and below its content.
		style.setProperty('isolation', 'isolate');
		stackingParents.set(parent, state);
	}
	state.users++;

	return () => {
		if (--state.users) return;
		parent.style.setProperty('isolation', state.value, state.priority);
		stackingParents.delete(parent);
	};
}

function layoutLength(value, minimum, fallback) {
	const valid = typeof value === 'string' && /^-?(?:\d+(?:\.\d+)?|\.\d+)(?:px|%)$/.test(value);
	const amount = valid ? Number.parseFloat(value) : NaN;
	return Number.isFinite(amount) && amount > minimum ? value : fallback;
}

function viewportLength(length, limit) {
	const value = Number.parseFloat(length);
	return Math.min(limit, length.endsWith('%') ? limit * value / 100 : value);
}

function gridLength(requested, limit, cellSize) {
	const requestedCells = Math.ceil(Math.max(0, requested) / cellSize);
	const fittingCells = Math.floor(limit / cellSize);
	return Math.min(requestedCells, fittingCells) * cellSize;
}

// Keep full-depth edges unbounded until the grid dimensions are known after each resize.
function parseEdgeDepths(edgeRows) {
	const perEdge = edgeRows !== null && typeof edgeRows === 'object' && !Array.isArray(edgeRows);
	const values = {};
	for (const name of EDGE_NAMES) {
		const value = perEdge ? (Object.prototype.hasOwnProperty.call(edgeRows, name) ? edgeRows[name] : 0) : edgeRows;
		values[name] = value === -1 ? Infinity : Number.isSafeInteger(value) && value > 0 ? value : 0;
	}
	return EDGE_NAMES.some(name => values[name]) ? values : NO_FADE;
}

function resolveColors(options, theme, context) {
	// Canvas ignores invalid assignments. Two starting colors distinguish rejection from a valid match.
	function valid(color) {
		if (typeof color !== 'string' || !color.trim()) return false;
		context.fillStyle = '#000000';
		context.fillStyle = color;
		const first = context.fillStyle;
		context.fillStyle = '#ffffff';
		context.fillStyle = color;
		return context.fillStyle === first;
	}

	// A bad palette length replaces the whole palette. A bad color replaces only its slot.
	function palette(colors, fallback) {
		if (!Array.isArray(colors) || !colors.length || colors.length > 8) return fallback;
		return Array.from(colors, (color, index) => valid(color) ? color : fallback[index % fallback.length]);
	}

	const cssBackground = theme.getPropertyValue('--binr-y-background').trim();
	const cssShades = theme.getPropertyValue('--binr-y-shades').trim();
	const themed = cssShades ? palette(cssShades.split('|').map(color => color.trim()), DEFAULT_SHADES) : DEFAULT_SHADES;
	const background = valid(options.background) ? options.background
		: valid(cssBackground) ? cssBackground : DEFAULT_BACKGROUND;
	return { background, shades: palette(options.shades, themed) };
}

function resolveSettings(options, theme, context) {
	if (!options || typeof options !== 'object' || Array.isArray(options)) options = {};
	const { cellSize, edgeRows, message, scroll, followPointer } = options;
	const { background, shades } = resolveColors(options, theme, context);
	const pointer = typeof followPointer === 'boolean' ? followPointer : true;
	return {
		sized: options.mode === 'sized',
		width: layoutLength(options.width, 0, DEFAULT_WIDTH),
		height: layoutLength(options.height, 0, DEFAULT_HEIGHT),
		left: layoutLength(options.x, -Infinity, null),
		top: layoutLength(options.y, -Infinity, null),
		message: typeof message === 'string' && message.length <= MAX_SEED_LENGTH ? message : '',
		cellSize: Number.isFinite(cellSize) && cellSize >= MIN_CELL_SIZE && cellSize <= MAX_CELL_SIZE ? cellSize : 16,
		scroll: typeof scroll === 'boolean' ? scroll : pointer,
		depths: parseEdgeDepths(edgeRows),
		background, shades,
	};
}

function sourceBytes(message) {
	if (message) {
		if (typeof TextEncoder === 'function') return new TextEncoder().encode(message);

		// Encode Unicode scalar values, replacing isolated surrogates as TextEncoder does.
		const bytes = [];
		for (const character of message) {
			const code = character.codePointAt(0);
			if (code < 128) bytes.push(code);
			else if (code < 2048) bytes.push(192 | code >> 6, 128 | code & 63);
			else if (code >= 0xd800 && code <= 0xdfff) bytes.push(239, 191, 189);
			else if (code < 65536) bytes.push(224 | code >> 12, 128 | code >> 6 & 63, 128 | code & 63);
			else bytes.push(240 | code >> 18, 128 | code >> 12 & 63, 128 | code >> 6 & 63, 128 | code & 63);
		}
		return new Uint8Array(bytes);
	}

	// Keep the fallback at exactly 16 bits, including leading zeroes.
	const seed = new Uint8Array(2);
	if (typeof crypto !== 'undefined' && crypto.getRandomValues) return crypto.getRandomValues(seed);
	// Only the visual pattern depends on this seed.
	seed[0] = Math.floor(Math.random() * 256);
	seed[1] = Math.floor(Math.random() * 256);
	return seed;
}

// Expand short seeds into a continuous sequence to avoid tiling the input bits across the grid.
function createBitStream(bytes) {
	// Fold the entire seed into one FNV-1a state, including any leading zeroes.
	let state = 0x811c9dc5;
	for (const byte of bytes) state = Math.imul(state ^ byte, 0x01000193);

	// Consume all 32 bits of each Mulberry32 word before generating the next.
	let word = 0;
	let remaining = 0;
	return function nextBit() {
		if (!remaining) {
			state = (state + 0x6d2b79f5) | 0;
			let value = Math.imul(state ^ (state >>> 15), state | 1);
			value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
			word = value ^ (value >>> 14);
			remaining = 32;
		}
		return (word >>> --remaining) & 1;
	};
}

/**
 * Start a renderer with its own grid, animation loop and event listeners.
 * @param {HTMLCanvasElement} canvas Target for the matrix.
 * @param {object} [options] Startup settings described in docs/settings.md.
 * @returns {() => void} Idempotent cleanup to call before reusing the canvas.
 */
function startBinry(canvas, options) {
	const context = canvas.getContext('2d', { alpha: false });
	const atlas = document.createElement('canvas');
	const atlasContext = atlas.getContext('2d', { alpha: false });
	if (!context || !atlasContext) return () => {};

	const theme = getComputedStyle(canvas);
	const {
		sized, scroll, cellSize, depths,
		width: sizedWidth, height: sizedHeight, left: sizedLeft, top: sizedTop,
		message, shades, background,
	} = resolveSettings(options, theme, atlasContext);
	let edgeMask;
	let nextEdgeUpdate = 0;
	const motion = typeof matchMedia === 'function'
		? matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
	const initiallyHidden = canvas.hidden;
	const cleanups = [];
	let stopped = false;

	// Explicit removal also works in browsers that ignore abort signals on listeners.
	function listen(target, type, callback) {
		target.addEventListener(type, callback);
		cleanups.push(() => target.removeEventListener(type, callback));
	}

	// Keep the stream alive across resizes and scrolling so new cells continue the sequence.
	const nextBit = createBitStream(sourceBytes(message));

	// CSS dimensions determine the grid; bitmap dimensions can be smaller.
	let layoutWidth = 0;
	let layoutHeight = 0;
	let bitmapWidth = 0;
	let bitmapHeight = 0;
	let pixelCellHeight = 0;
	let tileWidth = 0;
	let tileHeight = 0;
	let columns = 0;
	let rows = 0;
	let columnEdges;
	let rowEdges;
	let cells = new Uint8Array();
	let origin = 0;
	let strip;
	let cellCount = 0;
	let updatesPerTick = 0;

	let animationFrame;
	let focused = document.hasFocus();
	let nextFrameAt;

	let pointerX;
	let pointerY;
	let originX;
	let originY;
	let nextScrollAt = 0;

	let ready = false;
	let appearAnimation;
	let resizeAnimation;

	// The packed value doubles as an atlas index. Each shade has adjacent tiles for zero and one.
	function nextCell() {
		return (Math.floor(Math.random() * shades.length) << 1) | nextBit();
	}

	function buildAtlas() {
		atlas.width = tileWidth * shades.length * 2;
		atlas.height = tileHeight;

		atlasContext.fillStyle = background;
		atlasContext.fillRect(0, 0, atlas.width, atlas.height);
		atlasContext.font = `${pixelCellHeight}px ${theme.fontFamily}`;
		atlasContext.textAlign = 'center';
		atlasContext.textBaseline = 'top';

		// Rasterize each digit and shade once per resize, with an opaque background.
		for (let shade = 0; shade < shades.length; shade++) {
			atlasContext.fillStyle = shades[shade];
			atlasContext.fillText('0', (shade * 2 + 0.5) * tileWidth, 0, tileWidth);
			atlasContext.fillText('1', (shade * 2 + 1.5) * tileWidth, 0, tileWidth);
		}
	}

	function edgeLimit(name) {
		return name === 'top' || name === 'bottom' ? rows : columns;
	}

	function visibleDepths() {
		if (depths === NO_FADE) return NO_FADE;
		const values = {};
		for (const name of EDGE_NAMES) {
			values[name] = Math.min(depths[name], edgeLimit(name));
		}
		return values;
	}

	function updateEdgeMask() {
		const depth = visibleDepths();
		if (!EDGE_NAMES.some(name => depth[name])) {
			edgeMask = undefined;
			return;
		}
		if (edgeMask && edgeMask.columns === columns && edgeMask.rows === rows
			&& EDGE_NAMES.every(name => edgeMask.depth[name] === depth[name])) return;

		// Start with a repeatable pattern whose density increases inward.
		const horizontal = depth.top || depth.bottom ? [] : null;
		const vertical = depth.left || depth.right ? [] : null;
		const swaps = [];
		function addBand(bands, index, distance, id, limit) {
			// Bands are built from both ends inward, so the nearest edge wins.
			if (bands[index]) return;
			// Horizontal bands own ties. Generate only the span this band owns.
			const side = bands === vertical;
			const inset = distance + (side ? 1 : 0);
			const start = Math.min(inset, side ? depth.top : depth.left);
			const end = (side ? rows : columns) - Math.min(inset, side ? depth.bottom : depth.right);
			if (start >= end) return;
			const length = end - start;
			const coverage = (distance + 0.5) / limit;
			// Scale coverage to the unsigned 32-bit range used by the position hash below.
			const cutoff = coverage * 0x100000000;
			const salt = Math.imul(id, 0x85ebca6b);
			const visible = new Uint8Array(Math.ceil(length / 8));
			for (let i = 0; i < length; i++) {
				const seed = Math.imul(start + i + 1, 0x9e3779b1) ^ salt;
				if ((Math.imul(seed ^ (seed >>> 16), 0x7feb352d) >>> 0) < cutoff) {
					visible[i >>> 3] |= 1 << (i & 7);
				}
			}
			bands[index] = { visible, index, side, start, length, opacity: 0.65 + 0.35 * coverage };
		}

		for (let d = 0; d < Math.max(depth.top, depth.bottom); d++) {
			if (d < depth.top) addBand(horizontal, d, d, 2 * d + 1, depth.top);
			if (d < depth.bottom) addBand(horizontal, rows - 1 - d, d, 2 * d + 2, depth.bottom);
		}
		for (let d = 0; d < Math.max(depth.left, depth.right); d++) {
			if (d < depth.left) addBand(vertical, d, d, -2 * d - 1, depth.left);
			if (d < depth.right) addBand(vertical, columns - 1 - d, d, -2 * d - 2, depth.right);
		}
		// Visit rows before columns to keep the swap order stable in seeded benchmarks.
		function addSwap(band) {
			if (band.length >= 2) swaps.push(band);
		}
		if (horizontal) horizontal.forEach(addSwap);
		if (vertical) vertical.forEach(addSwap);
		edgeMask = { depth, columns, rows, horizontal, vertical, swaps };
		nextEdgeUpdate = 0;
	}

	function isEdgeCellVisible(visible, i) {
		return (visible[i >>> 3] & (1 << (i & 7))) !== 0;
	}

	// Swap adjacent visible and hidden cells to move the fade without changing its density.
	function animateEdges() {
		const now = performance.now();
		if (now < nextEdgeUpdate) return;
		nextEdgeUpdate = now + EDGE_UPDATE_INTERVAL;

		for (const { visible, index, side, start, length } of edgeMask.swaps) {
			const first = Math.floor(Math.random() * (length - 1));
			if (isEdgeCellVisible(visible, first) === isEdgeCellVisible(visible, first + 1)) continue;

			for (let i = first; i <= first + 1; i++) {
				visible[i >>> 3] ^= 1 << (i & 7);
				const column = side ? index : start + i;
				const row = side ? start + i : index;
				if (!drawCell(column, row, readCell(row * columns + column))) clearCell(column, row);
			}
		}
	}

	function clearCell(column, row) {
		const left = columnEdges[column];
		const top = rowEdges[row];
		context.fillRect(left, top, columnEdges[column + 1] - left, rowEdges[row + 1] - top);
	}

	function drawTile(column, row, value) {
		const left = columnEdges[column];
		const top = rowEdges[row];
		const width = columnEdges[column + 1] - left;
		const height = rowEdges[row + 1] - top;

		context.drawImage(
			atlas, value * tileWidth, 0, tileWidth, tileHeight,
			left, top, width, height
		);
	}

	function drawCell(column, row, value, cleared = false) {
		let band = edgeMask && edgeMask.horizontal && edgeMask.horizontal[row];
		let offset = column;
		if (!band || column < band.start || column >= band.start + band.length) {
			band = edgeMask && edgeMask.vertical && edgeMask.vertical[column];
			offset = row;
		}
		if (band) {
			if (!isEdgeCellVisible(band.visible, offset - band.start)) return false;
			if (!cleared) clearCell(column, row);
			context.globalAlpha = band.opacity;
		}
		drawTile(column, row, value);
		if (band) context.globalAlpha = 1;
		return true;
	}

	function drawGrid() {
		context.fillStyle = background;
		context.fillRect(0, 0, canvas.width, canvas.height);

		for (let row = 0; row < rows; row++) {
			const rowStart = row * columns;
			for (let column = 0; column < columns; column++) {
				const value = readCell(rowStart + column);
				if (edgeMask) drawCell(column, row, value, true);
				else drawTile(column, row, value);
			}
		}
	}

	// Each nibble stores a digit in its low bit and a shade in the next three bits.
	// One circular offset suffices: every wrapped boundary cell is replaced.
	function physicalIndex(index) {
		const slot = index + origin;
		return slot < cellCount ? slot : slot - cellCount;
	}

	function unpack(buffer, index) {
		return (buffer[index >>> 1] >>> ((index & 1) << 2)) & 15;
	}

	function readCell(index) {
		return unpack(cells, physicalIndex(index));
	}

	function writeCell(index, value) {
		index = physicalIndex(index);
		const byte = index >>> 1;
		const shift = (index & 1) << 2;

		cells[byte] = (cells[byte] & ~(15 << shift)) | (value << shift);
	}

	function resize({ width: nextWidth, height: nextHeight }) {
		if (nextWidth === layoutWidth && nextHeight === layoutHeight) return;

		layoutWidth = nextWidth;
		layoutHeight = nextHeight;
		rebuildGrid();
	}

	function rebuildGrid() {
		strip = undefined;
		if (!layoutWidth || !layoutHeight) {
			canvas.width = 0;
			canvas.height = 0;
			columns = rows = cellCount = 0;
			cells = new Uint8Array();
			columnEdges = rowEdges = undefined;
			atlas.width = atlas.height = 0;
			syncVisibility();
			return;
		}

		// Cap the backing bitmap resolution on large displays.
		const scale = Math.min(1, Math.sqrt(MAX_PIXELS / (layoutWidth * layoutHeight)));
		bitmapWidth = Math.max(1, Math.floor(layoutWidth * scale));
		bitmapHeight = Math.max(1, Math.floor(layoutHeight * scale));

		const previousOrigin = origin;
		const previousCount = cellCount;
		origin = 0;
		const previousCells = cells;
		const previousColumns = columns;
		const previousRows = rows;
		// Layout snaps both axes to whole cells. Account for fractional CSS pixel rounding.
		columns = Math.round(layoutWidth / cellSize);
		rows = Math.round(layoutHeight / cellSize);
		const pixelCellWidth = cellSize * bitmapWidth / layoutWidth;
		pixelCellHeight = cellSize * bitmapHeight / layoutHeight;
		tileWidth = Math.ceil(pixelCellWidth);
		tileHeight = Math.ceil(pixelCellHeight);

		// Cache shared bitmap boundaries so drawing never rounds each cell separately.
		columnEdges = Uint32Array.from(
			{ length: columns + 1 },
			(_, column) => Math.round(column * pixelCellWidth)
		);
		rowEdges = Uint32Array.from(
			{ length: rows + 1 },
			(_, row) => Math.round(row * pixelCellHeight)
		);

		// Invalidate the tiles so hidden resizes never allocate a drawing bitmap.
		if (atlas.width) atlas.width = atlas.height = 0;

		cellCount = columns * rows;
		updatesPerTick = Math.max(1, Math.floor(cellCount * UPDATE_RATIO));
		cells = new Uint8Array(Math.ceil(cellCount / 2));

		for (let row = 0; row < rows; row++) {
			const rowStart = row * columns;
			const previousRowStart = row * previousColumns;
			for (let column = 0; column < columns; column++) {
				// Read through the old scroll origin so overlapping cells retain their screen positions.
				const value = row < previousRows && column < previousColumns
					? unpack(previousCells, (previousOrigin + previousRowStart + column) % previousCount)
					: nextCell();
				writeCell(rowStart + column, value);
			}
		}

		syncVisibility(true);
	}

	function scrollBinry() {
		if (pointerX === undefined) return false;

		const now = performance.now();
		if (now < nextScrollAt) return false;

		const x = pointerX;
		const y = pointerY;
		pointerX = undefined;
		const dx = x - originX;
		const dy = y - originY;
		const shiftX = Math.abs(dx) >= cellSize ? Math.sign(dx) : 0;
		const shiftY = Math.abs(dy) >= cellSize ? Math.sign(dy) : 0;

		if (!shiftX && !shiftY) return false;

		nextScrollAt = now + SCROLL_INTERVAL;
		if (shiftX) originX = x;
		if (shiftY) originY = y;

		// Move the logical origin instead of copying the grid. Adding two cycles keeps the remainder nonnegative.
		origin = (origin - shiftY * columns - shiftX + 2 * cellCount) % cellCount;

		// Preserve the original traversal order for seeded digits and random shades.
		const newRow = shiftY > 0 ? 0 : rows - 1;
		const newColumn = shiftX > 0 ? 0 : columns - 1;
		if (shiftX) {
			for (let i = 0; i < rows; i++) {
				const row = shiftY > 0 ? rows - 1 - i : i;
				if (!shiftY || row !== newRow) writeCell(row * columns + newColumn, nextCell());
			}
		}
		if (shiftY) {
			for (let i = 0; i < columns; i++) {
				const column = shiftX > 0 ? columns - 1 - i : i;
				writeCell(newRow * columns + column, nextCell());
			}
		}

		paintShift(shiftX, shiftY);
		return true;
	}

	// Scaled grids alternate between two pixel widths and heights. Copying their
	// canvas would accumulate rounding errors, so batch exact tiles into strips.
	function createStrip() {
		const image = context.createImageData(bitmapWidth, tileHeight * STRIP_ROWS);
		const pixels = new Uint32Array(image.data.buffer);
		const surface = document.createElement('canvas');
		surface.width = atlas.width;
		surface.height = tileHeight;
		const paint = surface.getContext('2d', { alpha: false, willReadFrequently: true });
		if (!paint) return null;
		const variants = [];
		function tiles(width, height) {
			const key = (tileWidth - width) * 2 + tileHeight - height;
			if (!variants[key]) {
				for (let i = 0; i < shades.length * 2; i++) {
					paint.drawImage(atlas, i * tileWidth, 0, tileWidth, tileHeight, i * width, 0, width, height);
				}
				const data = new Uint32Array(paint.getImageData(0, 0, surface.width, height).data.buffer);
				variants[key] = Array.from({ length: shades.length * 2 }, (_, value) =>
					Array.from({ length: height }, (_, y) => {
						const start = y * surface.width + value * width;
						return data.subarray(start, start + width);
					}));
			}
			return variants[key];
		}
		return { image, pixels, tiles };
	}

	function paintShift(dx, dy) {
		// The mask stays fixed on screen. Only copy overlapping opaque cells.
		const { top, bottom, left, right } = edgeMask ? edgeMask.depth : NO_FADE;
		const uniform = (!dx || bitmapWidth % columns === 0) && (!dy || bitmapHeight % rows === 0);
		const x0 = left + (uniform && dx > 0 ? 1 : 0);
		const x1 = columns - right - (uniform && dx < 0 ? 1 : 0);
		const y0 = top + (uniform && dy > 0 ? 1 : 0);
		const y1 = rows - bottom - (uniform && dy < 0 ? 1 : 0);
		if (x0 >= x1 || y0 >= y1 || bitmapWidth < columns || bitmapHeight < rows) {
			drawGrid();
			return;
		}
		// A bitmap copy is exact only when cells span equal pixel counts along each shifted axis.
		if (uniform) {
			const w = columnEdges[x1] - columnEdges[x0];
			const h = rowEdges[y1] - rowEdges[y0];
			context.drawImage(canvas, columnEdges[x0 - dx], rowEdges[y0 - dy], w, h,
				columnEdges[x0], rowEdges[y0], w, h);
		} else {
			if (strip === undefined) strip = createStrip();
			if (!strip) {
				drawGrid();
				return;
			}
			paintStrips(x0, y0, x1, y1);
		}
		for (let row = 0; row < rows; row++) {
			if (row < y0 || row >= y1) {
				paintSpan(row, 0, columns);
			} else {
				paintSpan(row, 0, x0);
				paintSpan(row, x1, columns);
			}
		}
	}

	function paintSpan(row, start, end) {
		for (let col = start; col < end; col++) {
			drawCell(col, row, readCell(row * columns + col));
		}
	}

	function paintStrips(x0, y0, x1, y1) {
		const { pixels, image, tiles } = strip;
		let startY = rowEdges[y0];
		for (let row = y0; row < y1; row++) {
			const height = rowEdges[row + 1] - rowEdges[row];
			for (let col = x0; col < x1; col++) {
				const width = columnEdges[col + 1] - columnEdges[col];
				const lines = tiles(width, height)[readCell(row * columns + col)];
				let dst = (rowEdges[row] - startY) * bitmapWidth + columnEdges[col];
				for (let y = 0; y < height; y++) {
					pixels.set(lines[y], dst);
					dst += bitmapWidth;
				}
			}
			if ((row - y0 + 1) % STRIP_ROWS === 0 || row + 1 === y1) {
				context.putImageData(image, 0, startY, columnEdges[x0], 0,
					columnEdges[x1] - columnEdges[x0], rowEdges[row + 1] - startY);
				startY = rowEdges[row + 1];
			}
		}
	}

	function updateCell(index, column, row, value) {
		index = physicalIndex(index);
		const byteIndex = index >>> 1;
		const shift = (index & 1) << 2;
		const packed = cells[byteIndex];
		// Skip the draw when both the digit and its shade are unchanged.
		if (((packed >>> shift) & 15) === value) return;

		cells[byteIndex] = (packed & ~(15 << shift)) | (value << shift);
		if (!edgeMask) drawTile(column, row, value);
		else drawCell(column, row, value);
	}

	function updateGrid() {
		if (edgeMask && edgeMask.swaps.length) animateEdges();
		// A shift already repaints the exposed cells. Defer random updates to the next tick.
		if (scrollBinry()) return;

		// Update a small sample instead of repainting the entire background.
		for (let count = 0; count < updatesPerTick; count++) {
			const index = Math.floor(Math.random() * cellCount);
			updateCell(index, index % columns, Math.floor(index / columns), nextCell());
		}
	}

	function resetPointer() {
		pointerX = undefined;
		originX = undefined;
		originY = undefined;
	}

	function canAnimate() {
		// Focus can return before visibilitychange restores the drawing buffers.
		return !document.hidden && !motion.matches && cellCount > 0
			&& atlas.width > 0 && atlas.height > 0;
	}

	function stopAnimation() {
		if (animationFrame !== undefined) cancelAnimationFrame(animationFrame);
		animationFrame = nextFrameAt = undefined;
		resetPointer();
	}

	function syncAnimation() {
		const active = canAnimate();
		if (!active) {
			stopAnimation();
		} else if (animationFrame === undefined) {
			animationFrame = requestAnimationFrame(renderFrame);
		}
	}

	function renderFrame(now) {
		animationFrame = undefined;
		if (!canAnimate()) {
			stopAnimation();
			return;
		}

		if (nextFrameAt === undefined) nextFrameAt = now;
		const frameTime = now + FRAME_TOLERANCE;
		if (frameTime >= nextFrameAt) {
			const period = focused ? FOCUSED_PERIOD : UNFOCUSED_PERIOD;
			// Keep the cadence anchored and skip missed frames without catching up.
			nextFrameAt += (Math.floor((frameTime - nextFrameAt) / period) + 1) * period;
			updateGrid();
		}

		animationFrame = requestAnimationFrame(renderFrame);
	}

	function syncVisibility(redraw = false) {
		if (depths === NO_FADE) {
			edgeMask = undefined;
		} else if (redraw || !cellCount) {
			updateEdgeMask();
		}

		// Free both drawing surfaces while hidden. Keep the grid and edge mask.
		if (document.hidden) {
			strip = undefined;
			if (appearAnimation) appearAnimation.cancel();
			if (resizeAnimation) resizeAnimation.cancel();
			if (canvas.width || canvas.height) canvas.width = canvas.height = 0;
			if (atlas.width || atlas.height) atlas.width = atlas.height = 0;
		} else if (cellCount && (redraw || !canvas.width || !canvas.height || !atlas.width || !atlas.height)) {
			if (!atlas.width || !atlas.height) buildAtlas();
			if (canvas.width !== bitmapWidth) canvas.width = bitmapWidth;
			if (canvas.height !== bitmapHeight) canvas.height = bitmapHeight;
			drawGrid();

			if (!ready) {
				ready = true;
				canvas.style.setProperty('visibility', 'visible');
				canvas.classList.add('is-ready');
				if (!motion.matches && canvas.animate) {
					appearAnimation = canvas.animate([{ opacity: 0 }, { opacity: 1 }], {
						duration: 400,
						easing: 'ease-out',
					});
				}
			}
		}

		syncAnimation();
	}

	function trackPointer({ pointerType, clientX, clientY }) {
		if ((pointerType && pointerType !== 'mouse') || animationFrame === undefined) return;

		pointerX = clientX;
		pointerY = clientY;
		if (originX === undefined) originX = clientX;
		if (originY === undefined) originY = clientY;
	}

	const observer = typeof ResizeObserver === 'function'
		? new ResizeObserver(([entry]) => resize(entry.contentRect)) : null;
	const previousLayout = CANVAS_STYLE_PROPERTIES.map(property => [
		property,
		canvas.style.getPropertyValue(property),
		canvas.style.getPropertyPriority(property),
	]);
	const restoreParent = isolateParent(canvas.parentElement);

	function applyPosition(width, height) {
		const left = sizedLeft || `calc((100% - ${width}) / 2)`;
		const top = sizedTop || `calc((100% - ${height}) / 2)`;
		canvas.style.setProperty('top', sized ? top : '0px');
		canvas.style.setProperty('left', sized ? left : '0px');
	}

	function applyLayout() {
		const { clientWidth, clientHeight } = document.documentElement;
		const requestedWidth = sized ? viewportLength(sizedWidth, clientWidth) : clientWidth;
		const requestedHeight = sized ? viewportLength(sizedHeight, clientHeight) : clientHeight;
		const width = `${gridLength(requestedWidth, clientWidth, cellSize)}px`;
		const height = `${gridLength(requestedHeight, clientHeight, cellSize)}px`;
		const sizeChanged = canvas.style.getPropertyValue('width') !== width
			|| canvas.style.getPropertyValue('height') !== height;
		const before = sizeChanged && ready && !document.hidden && !motion.matches && canvas.animate
			? canvas.getBoundingClientRect()
			: null;

		applyPosition(width, height);

		// Without ResizeObserver, the snapped CSS dimensions are the layout source.
		if (!observer) resize({ width: parseFloat(width), height: parseFloat(height) });
		if (!sizeChanged) return;

		if (resizeAnimation) resizeAnimation.cancel();
		canvas.style.setProperty('width', width);
		canvas.style.setProperty('height', height);

		if (!before || !before.width || !before.height) return;
		const after = canvas.getBoundingClientRect();
		if (!after.width || !after.height) return;

		// Animate the painted canvas without changing the layout dimensions on each frame.
		const x = before.left - after.left;
		const y = before.top - after.top;
		resizeAnimation = canvas.animate([
			{ transformOrigin: 'top left', transform: `translate(${x}px, ${y}px) scale(${before.width / after.width}, ${before.height / after.height})` },
			{ transformOrigin: 'top left', transform: 'none' },
		], { duration: 180, easing: 'ease-out' });
	}

	// Attach instance listeners and reveal the canvas through its first draw.
	listen(document, 'visibilitychange', () => {
		focused = document.hasFocus();
		syncVisibility();
	});

	function syncMotion() {
		if (motion.matches) {
			if (appearAnimation) appearAnimation.cancel();
			if (resizeAnimation) resizeAnimation.cancel();
		}
		syncAnimation();
	}
	if (motion.addEventListener) {
		listen(motion, 'change', syncMotion);
	} else if (motion.addListener) {
		motion.addListener(syncMotion);
		cleanups.push(() => motion.removeListener(syncMotion));
	}

	const syncFocus = () => {
		const hasFocus = document.hasFocus();
		if (focused === hasFocus) return;
		focused = hasFocus;
		nextFrameAt = undefined;
		syncAnimation();
	};
	listen(window, 'focus', syncFocus);
	listen(window, 'blur', syncFocus);
	listen(window, 'resize', applyLayout);
	if (scroll) {
		listen(window, window.PointerEvent ? 'pointermove' : 'mousemove', trackPointer);
		listen(document.documentElement, window.PointerEvent ? 'pointerleave' : 'mouseleave', resetPointer);
	}

	canvas.style.setProperty('visibility', 'hidden');
	applyLayout();
	canvas.hidden = false;
	if (observer) observer.observe(canvas);

	return () => {
		if (stopped) return;

		stopped = true;
		for (const cleanup of cleanups) cleanup();
		if (observer) observer.disconnect();
		stopAnimation();
		if (appearAnimation) appearAnimation.cancel();
		if (resizeAnimation) resizeAnimation.cancel();
		strip = undefined;
		canvas.hidden = initiallyHidden;
		canvas.classList.remove('is-ready');
		canvas.width = canvas.height = atlas.width = atlas.height = 0;
		for (const [property, value, priority] of previousLayout) {
			canvas.style.setProperty(property, value, priority);
		}
		restoreParent();
	};
}

// Parse each JSON attribute independently so malformed input affects only one setting.
function parseSetting(value, limit) {
	if (typeof value !== 'string' || value.length > limit) return undefined;
	try {
		return JSON.parse(value);
	} catch (error) {
		return undefined;
	}
}

// The deferred script runs after parsing. Manual integrations omit data-binry.
if (typeof document !== 'undefined' && document.querySelectorAll) {
	for (const canvas of Array.from(document.querySelectorAll('canvas[data-binry]'))) {
		const data = canvas.dataset;
		startBinry(canvas, {
			mode: data.mode,
			width: data.width,
			height: data.height,
			x: data.x === 'auto' ? undefined : data.x,
			y: data.y === 'auto' ? undefined : data.y,
			message: data.randomString,
			background: data.background,
			shades: parseSetting(data.shades, JSON_LIMITS.shades),
			cellSize: parseSetting(data.cellSize, JSON_LIMITS.cellSize),
			edgeRows: parseSetting(data.edgeRows, JSON_LIMITS.edgeRows),
			scroll: parseSetting(data.scroll, JSON_LIMITS.scroll),
		});
	}
}

return { startBinry };
})();
