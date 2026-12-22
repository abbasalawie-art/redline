// How a legend is drawn: a table of what has been placed and counted. Shared by the screen and the PDF export.

/** { items, box, text } for a legend markup. `tools`: { path, stampItems } from shapes.js. */
export function legendParts(m, font, assets, tools) {
  const box = { x: m.at.x, y: m.at.y, w: m.w || 200, h: 40 };
  return { items: [], box, text: m.title || 'Legend' };
}

/** Drag the corner handle: the legend grows or shrinks as a whole. */
export function dragLegend(m, id, p) {
  if (id === 'se') m.w = Math.max(60, p.x - m.at.x);
}
