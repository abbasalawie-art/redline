// The table of markups under the drawing (#table). Not built yet: until then the sheet of 0.6 comes up, and it stays closed.
//   app.table.toggle()    app.table.open: boolean    event 'table'
// The Markups button, Alt+L and the row in the menu call toggle(); on the phone they open the sheet, app.report.open().
export function initTable(app) {
  app.table = { toggle() { app.report.open(); }, get open() { return false; } };
}
