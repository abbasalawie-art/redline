// Another PDF laid over the drawing, or what changed between two issues. Not built yet: it answers, and is off.
//   app.overlay.toggleAll()    start({ mode })    on: boolean    event 'overlay'
//   app.overlay.drawn(what, area)    the viewer has just put up a sheet, or a part of it: what lies over it follows (viewer.js, `hooks.drawn`)
// What belongs to a drawing is kept as app.doc.over.
// `missing`: only this stand-in has it. While it is set no button and no row of a menu offers an overlay (side.js, menus.js).
export function initOverlay(app) {
  app.overlay = { missing: true, toggleAll() {}, start() {}, drawn() {}, get on() { return false; } };
}
