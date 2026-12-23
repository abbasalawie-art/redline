// The table of markups under the drawing (#table). Not built yet: it answers, and stays closed.
//   app.table.toggle()    app.table.open: boolean    event 'table'
export function initTable(app) {
  app.table = { toggle() {}, get open() { return false; } };
}
