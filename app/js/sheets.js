// Sheet names and the links between sheets.
export function initSheets(app) {
  app.sheets = { nameOf: i => `Page ${i + 1}`, label: i => `${i + 1} / ${app.doc.pageCount}` };
}
