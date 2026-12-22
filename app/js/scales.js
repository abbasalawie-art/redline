// The scale of a drawing: read from the PDF's own views where it has them, or set by hand.

import { scaleLabel } from './ui.js';

/** Scales for a re-opened file, from the measurements in it. */
export function scalesFrom(measures, vps) {
  return { def: measures[0].mpp, pages: Object.fromEntries(measures.map(m => [m.page, m.mpp])) };
}

export function initScales(app) {
  const byHand = i => app.doc.scale.pages[i] ?? app.doc.scale.def ?? null;
  app.scales = {
    ofPage: i => byHand(i),
    label: i => scaleLabel(byHand(i)),
    at: (i, pts) => byHand(i),
    onMeasure() { if (!app.scaleOf(app.doc.pageIndex)) app.ui.scaleSheet(); },
  };
}
