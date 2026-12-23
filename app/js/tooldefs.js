// What tools there are: their names, order, icons, keys and prompts, and the colours to draw in. Only facts, nothing that
// touches the page, so every module can read them.

const openSymbols = app => app.ui.togglePanel('symbols');

// Every tool, in the order of the person's own Revu strip. `group` runs from 1 to 4. `revu` is Revu's name where it differs.
// `tools` are the values of app.tool for which the button is lit, `run` what a press does when it is not app.setTool(id).
export const TOOLS = [
  { id: 'select', icon: 'select', group: 1, name: 'Select', revu: null, key: 'V', tools: ['select'] },
  { id: 'lasso', icon: 'lasso', group: 1, name: 'Lasso', revu: null, key: 'Shift+O', tools: ['lasso'] },

  { id: 'text', icon: 'text', group: 2, name: 'Text', revu: 'Text Box', key: 'T', tools: ['text', 'retype'] },
  { id: 'hl', icon: 'hl', group: 2, name: 'Highlight', revu: null, key: 'H', tools: ['hl'] },
  { id: 'pen', icon: 'pen', group: 2, name: 'Pen', revu: null, key: 'P', tools: ['pen'] },
  { id: 'eraser', icon: 'eraser', group: 2, name: 'Eraser', revu: null, key: 'Shift+E', tools: ['eraser'] },
  { id: 'cloud', icon: 'cloud', group: 2, name: 'Cloud', revu: null, key: 'C', tools: ['cloud'] },
  { id: 'cloudplus', icon: 'cloudplus', group: 2, name: 'Cloud+', revu: null, key: 'K', tools: ['cloudplus'] },
  { id: 'callout', icon: 'callout', group: 2, name: 'Callout', revu: null, key: 'Q', tools: ['callout'] },
  { id: 'kit', icon: 'kit', group: 2, name: 'Symbols', revu: 'Stamp', key: 'S', tools: ['stamp', 'sig'], run: openSymbols },
  { id: 'photo', icon: 'photo', group: 2, name: 'Image', revu: null, key: 'I', tools: [], run: app => app.kit.picture() },
  { id: 'snip', icon: 'snip', group: 2, name: 'Snapshot', revu: null, key: 'G', tools: ['snip'] },

  { id: 'line', icon: 'line', group: 3, name: 'Line', revu: null, key: 'L', tools: ['line'] },
  { id: 'arrow', icon: 'arrow', group: 3, name: 'Arrow', revu: null, key: 'A', tools: ['arrow'] },
  { id: 'polyline', icon: 'polyline', group: 3, name: 'Polyline', revu: null, key: 'Shift+N', tools: ['polyline'] },
  { id: 'rect', icon: 'rect', group: 3, name: 'Box', revu: 'Rectangle', key: 'R', tools: ['rect'] },
  { id: 'ellipse', icon: 'ellipse', group: 3, name: 'Ellipse', revu: null, key: 'E', tools: ['ellipse'] },
  { id: 'polygon', icon: 'polygon', group: 3, name: 'Polygon', revu: null, key: 'Shift+P', tools: ['polygon'] },

  { id: 'path', icon: 'path', group: 4, name: 'Run', revu: 'Polylength', key: 'Alt+Shift+Q', tools: ['path'] },
  { id: 'area', icon: 'area', group: 4, name: 'Area', revu: null, key: 'Alt+Shift+A', tools: ['area'] },
  { id: 'dim', icon: 'dim', group: 4, name: 'Length', revu: null, key: 'Alt+Shift+L', tools: ['dim'] },
  { id: 'count', icon: 'tag', group: 4, name: 'Count', revu: null, key: 'Alt+Shift+C', tools: ['count'] },
  { id: 'sketch', icon: 'sketch', group: 4, name: 'To scale', revu: 'Sketch to Scale', key: null, tools: ['sketch'] },
  { id: 'pin', icon: 'pin', group: 4, name: 'Pin', revu: 'Note', key: 'N', tools: ['pin'] },
];

/** The name of every tool, and of every kind of markup: some markups have no button of their own. */
export const TOOL_NAME = {
  ...Object.fromEntries(TOOLS.map(t => [t.id, t.name])),
  retype: 'Retype', stamp: 'Symbol', sig: 'Signature', snip: 'New sticker', legend: 'Legend', ext: 'Markup',
};

/**
 * What to do first with a tool, in the words for a mouse and for a finger. app.ui.hint(null) shows it. The Cloud tool has
 * three ways of drawing, and a prompt for each: `cloud`, `cloud:poly`, `cloud:free`.
 */
const same = text => ({ click: text, tap: text });
export const PROMPT = {
  select: {
    click: 'Click a markup to change it. Drag empty space to move the page. Turn the wheel to zoom.',
    tap: 'Tap a markup to change it. Drag empty space to move the page. Pinch to zoom.',
  },
  lasso: {
    click: 'Draw a loop round markups to pick them. Click one to add it or take it out.',
    tap: 'Draw a loop round markups to pick them. Tap one to add it or take it out.',
  },
  text: { click: 'Click where the text goes.', tap: 'Tap where the text goes.' },
  retype: {
    click: 'Click a line of text to retype it. Or drag a box over anything to cover it and type on top.',
    tap: 'Tap a line of text to retype it. Or drag a box over anything to cover it and type on top.',
  },
  hl: same('Draw over what you want to highlight.'),
  pen: same('Draw on the page.'),
  eraser: same('Rub over pen and highlighter marks to remove them.'),
  cloud: same('Drag a box round the area.'),
  'cloud:poly': { click: 'Click the first corner.', tap: 'Tap the first corner.' },
  'cloud:free': same('Draw a loop round the area.'),
  cloudplus: { click: 'Drag a box, then click for the note.', tap: 'Drag a box, then tap for the note.' },
  callout: {
    click: 'Click what the note is about, or drag from it to where the note goes.',
    tap: 'Tap what the note is about, or drag from it to where the note goes.',
  },
  stamp: { click: 'Click where the symbol goes.', tap: 'Tap where the symbol goes.' },
  sig: { click: 'Click where your signature goes.', tap: 'Tap where your signature goes.' },
  snip: same('Drag a box around what you want to keep as a sticker.'),
  line: same('Drag from one end to the other.'),
  arrow: same('Drag from the tail to the tip.'),
  polyline: { click: 'Click the first point.', tap: 'Tap the first point.' },
  rect: same('Drag from one corner to the other.'),
  ellipse: same('Drag from one corner to the other.'),
  polygon: { click: 'Click the first corner.', tap: 'Tap the first corner.' },
  path: { click: 'Click where the run starts.', tap: 'Tap where the run starts.' },
  area: { click: 'Click the first corner.', tap: 'Tap the first corner.' },
  dim: same('Drag from one end to the other.'),
  count: { click: 'Click each one to count it', tap: 'Tap each one to count it' },
  sketch: { click: 'Click to place one at its true size, or drag out a size.', tap: 'Tap to place one at its true size, or drag out a size.' },
  pin: { click: 'Click where the photo or note belongs.', tap: 'Tap where the photo or note belongs.' },
};

// ---- the rail as it stands today ---------------------------------------------
// Fewer buttons than tools. An entry with several tools remembers which one was used last (`shows`: and wears that tool's
// icon and name), unless it is marked `first`, which always starts with its first tool. RAIL goes when each of TOOLS has a
// button of its own.
export const RAIL = [
  { id: 'select', label: 'Select', tools: ['select', 'lasso'], first: true },
  null,
  { id: 'cloud', label: 'Cloud', tools: ['cloud'] },
  { id: 'cloudplus', label: 'Cloud+', tools: ['cloudplus'] },
  { id: 'callout', label: 'Callout', tools: ['callout'] },
  { id: 'text', label: 'Text', tools: ['text', 'retype'] },
  null,
  { id: 'arrow', label: 'Arrow', tools: ['arrow', 'line', 'polyline'], shows: true },
  { id: 'pen', label: 'Pen', tools: ['pen', 'eraser'], first: true },
  { id: 'hl', label: 'Highlight', tools: ['hl'] },
  { id: 'rect', label: 'Shape', tools: ['rect', 'ellipse', 'polygon', 'sketch'], shows: true },
  null,
  { id: 'kit', label: 'Symbols', tools: ['stamp', 'sig', 'snip'], open: openSymbols },
  { id: 'pin', label: 'Pin', tools: ['pin'] },
  { id: 'dim', label: 'Measure', tools: ['dim', 'path', 'area', 'count'] },
];

/** Sister tools, offered as words in the options bar: tool → [[tool, word]]. */
export const MODES = {};
for (const set of [
  [['text', 'New text'], ['retype', 'Retype']],
  [['select', 'Select'], ['lasso', 'Lasso']],
  [['arrow', 'Arrow'], ['line', 'Line'], ['polyline', 'Polyline']],
  [['pen', 'Pen'], ['eraser', 'Eraser']],
  [['rect', 'Box'], ['ellipse', 'Ellipse'], ['polygon', 'Polygon'], ['sketch', 'To scale']],
  [['dim', 'Length'], ['path', 'Run'], ['area', 'Area'], ['count', 'Count']],
]) for (const [t] of set) MODES[t] = set;

export const COLORS = [
  ['#e11d2a', 'Red'], ['#ea580c', 'Orange'], ['#facc15', 'Yellow'], ['#16a34a', 'Green'], ['#0891b2', 'Teal'], ['#1d4ed8', 'Blue'],
  ['#7c3aed', 'Purple'], ['#db2777', 'Pink'], ['#92400e', 'Brown'], ['#111111', 'Black'], ['#6b7280', 'Grey'], ['#ffffff', 'White'],
];
