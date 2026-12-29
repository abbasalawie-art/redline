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
  { id: 'count', icon: 'tag', group: 4, name: 'Count', revu: null, key: 'Alt+Shift+C', tools: ['count', 'alike'] },
  { id: 'sketch', icon: 'sketch', group: 4, name: 'To scale', revu: 'Sketch to Scale', key: null, tools: ['sketch'] },
  { id: 'pin', icon: 'pin', group: 4, name: 'Pin', revu: 'Note', key: 'N', tools: ['pin'] },
];

/** The name of every tool, and of every kind of markup: some markups have no button of their own. */
export const TOOL_NAME = {
  ...Object.fromEntries(TOOLS.map(t => [t.id, t.name])),
  retype: 'Retype', alike: 'Count', stamp: 'Symbol', sig: 'Signature', snip: 'New sticker', legend: 'Legend', ext: 'Markup',
};

/**
 * What to do first with a tool, in the words for a mouse and for a finger. app.ui.hint(null) shows it. The Cloud tool has
 * three ways of drawing, and a prompt for each: `cloud`, `cloud:poly`, `cloud:free`.
 */
const same = text => ({ click: text, tap: text });
const FIRST = { click: 'Click the first point, or drag.', tap: 'Tap the first point, or drag.' };
export const PROMPT = {
  select: {
    click: 'Click a markup to change it.',
    tap: 'Tap a markup to change it.',
  },
  lasso: {
    click: 'Draw a loop round markups to pick them. Click one to add it or take it out.',
    tap: 'Draw a loop round markups to pick them. Tap one to add it or take it out.',
  },
  text: { click: 'Click where the text goes, or drag a box for it.', tap: 'Tap where the text goes, or drag a box for it.' },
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
  line: FIRST,
  arrow: FIRST,
  polyline: { click: 'Click the first point.', tap: 'Tap the first point.' },
  rect: FIRST,
  ellipse: FIRST,
  polygon: { click: 'Click the first corner.', tap: 'Tap the first corner.' },
  path: { click: 'Click where the run starts.', tap: 'Tap where the run starts.' },
  area: { click: 'Click the first corner.', tap: 'Tap the first corner.' },
  dim: FIRST,
  count: { click: 'Click each one to count it.', tap: 'Tap each one to count it.' },
  alike: { click: 'Click one symbol to count all like it, or drag a box round it.', tap: 'Tap one symbol to count all like it, or drag a box round it.' },
  sketch: { click: 'Click to place one at its true size, or drag out a size.', tap: 'Tap to place one at its true size, or drag out a size.' },
  pin: { click: 'Click where the defect is. The tool stays on. Click a pin to open it.', tap: 'Tap where the defect is. The tool stays on. Tap a pin to open it.' },
  'pin:once': { click: 'Click where the defect is. Click a pin to open it.', tap: 'Tap where the defect is. Tap a pin to open it.' },
};

/** Two tools behind one button, told apart by words in the bar: tool → { about, ways: [[tool, word]] }. `about` is read out before the words. */
export const MODES = {};
for (const set of [
  { about: 'New text, or text of the drawing', ways: [['text', 'New text'], ['retype', 'Retype']] },
  { about: 'How to count', ways: [['count', 'One by one'], ['alike', 'All alike']] },
]) for (const [t] of set.ways) MODES[t] = set;

/** On a phone the row of tools is short, so a tool's relatives stand as words in the bar: one step, without All tools. Select and
 *  Lasso are there when something is picked. */
export const RELATIVES = [
  ['select', 'lasso'],
  ['dim', 'path', 'area', 'count'], ['cloud', 'cloudplus', 'callout', 'text'], ['line', 'arrow', 'polyline'], ['rect', 'ellipse', 'polygon'], ['pen', 'hl', 'eraser'],
];

export const COLORS = [
  ['#e11d2a', 'Red'], ['#ea580c', 'Orange'], ['#facc15', 'Yellow'], ['#16a34a', 'Green'], ['#0891b2', 'Teal'], ['#1d4ed8', 'Blue'],
  ['#7c3aed', 'Purple'], ['#db2777', 'Pink'], ['#92400e', 'Brown'], ['#111111', 'Black'], ['#6b7280', 'Grey'], ['#ffffff', 'White'],
];
