// Another PDF laid over the drawing, or what changed between two issues. Not built yet: it answers, and is off.
//   app.overlay.toggleAll()    start({ mode })    on: boolean    event 'overlay'
export function initOverlay(app) {
  app.overlay = { toggleAll() {}, start() {}, get on() { return false; } };
}
