// The trade, the date and the status of pins in columns of their own in Revu's markups list, and back again.
// No DOM in here: it runs the same in the browser and in Node tests.
//
// Revu keeps custom columns in the file: the catalog says which there are (/BSIAnnotColumns, a list of dictionaries), and each markup
// has its values in the same order (/BSIColumnData, a list of texts). Whoever opens the file sees them, with nothing to set up. The
// keys below are those of files that Revu wrote itself. A file may already have columns of somebody else's: ours go after them, and are
// found again by their names.
import { PIN_STATUS, statusOf } from './shapes.js';
import { tradeOf, dueOf, cleanTrade, setPinStatus, tradeLine } from './trades.js';
import { dayOf, readDay } from './days.js';
import { isoOf } from './foreign.js';

const KEY = 'BSIAnnotColumns', DATA = 'BSIColumnData';
const NAMES = { trade: 'Trade', due: 'Due', status: 'Pin status' };
const LABEL = Object.fromEntries(Object.entries(PIN_STATUS).map(([id, s]) => [id, s.label]));
const textOf = v => { try { return v.decodeText(); } catch { return ''; } };
const trimmed = list => { const out = (list || []).map(t => String(t || '')); while (out.length && !out[out.length - 1]) out.pop(); return out; };

/** The words that go with a pin in the file: what Revu shows under Comments. Its last line says whose it is and by when. */
export const pinWords = m => `${m.n}${statusOf(m) !== 'open' ? ` (${LABEL[statusOf(m)]})` : ''}${m.note ? `: ${m.note}` : ''}${tradeLine(m) ? `\n${tradeLine(m)}` : ''}`;

/** Where our columns stand in this file: { trade: 0, due: 1, status: 2 }, those that are there. */
export function columnsIn(PDFLib, doc) {
  const { PDFArray, PDFDict, PDFName } = PDFLib, out = {};
  try {
    const defs = doc.catalog.lookup(PDFName.of(KEY));
    if (defs instanceof PDFArray) for (let i = 0; i < defs.size(); i++) {
      const d = defs.lookup(i), name = d instanceof PDFDict ? textOf(d.lookup(PDFName.of('Name'))) : '';
      for (const k in NAMES) if (name === NAMES[k] && out[k] === undefined) out[k] = i;
    }
  } catch (e) { console.warn('columns not read', e && e.message); }
  return out;
}
/** Is it a file that Redline has written with these columns? Then what stands in them, or in the comment of a pin, was meant for the pin. */
export const allColumns = at => Object.keys(NAMES).every(k => at[k] !== undefined);

/** A column "Trade" that we made: one can type into it what is not in its list. Somebody else's is only used. */
const own = (PDFLib, d) => d instanceof PDFLib.PDFDict && String(d.lookup(PDFLib.PDFName.of('AllowCustom'))) === 'true';

/** Put our columns into the file, after those it has, for these pins; `trades` is what Revu offers. Gives where each stands. */
export function addColumns(PDFLib, doc, trades, pins) {
  const { PDFArray, PDFDict, PDFName, PDFString, PDFHexString, PDFNumber } = PDFLib, N = PDFName.of, ctx = doc.context, at = columnsIn(PDFLib, doc);
  let defs = doc.catalog.lookup(N(KEY));
  if (!(defs instanceof PDFArray)) { defs = ctx.obj([]); doc.catalog.set(N(KEY), ctx.register(defs)); }
  const orders = defs.asArray().map(r => ctx.lookup(r)).map(d => { const v = d instanceof PDFDict ? d.lookup(N('DisplayOrder')) : null; return v instanceof PDFNumber ? v.asNumber() : -1; });
  let order = Math.max(-1, ...orders) + 1;
  const items = list => ctx.obj(list.map(t => (/^[\x20-\x7e]*$/.test(t) ? PDFString.of(t.replace(/([\\()])/g, '\\$1')) : PDFHexString.fromText(t))));
  const add = (k, keys) => { if (at[k] === undefined) { at[k] = defs.size(); defs.push(ctx.obj({ Name: PDFString.of(NAMES[k]), DisplayOrder: order++, ...keys })); } };
  const choice = list => ({ Subtype: 'Choice', Format: 'Normal', Precision: 2, Items: items(list), DefaultValues: [], AllowCustom: true });
  add('trade', choice(trades));
  add('due', { Subtype: 'Text', Multiline: false });
  add('status', choice(Object.values(LABEL)));
  // Our column of trades from an earlier save: with the trades that have come since. Somebody else's gets only what is on a pin.
  const d = defs.lookup(at.trade), had = d instanceof PDFDict ? d.lookup(N('Items')) : null;
  if (had instanceof PDFArray) { const has = new Set(had.asArray().map(r => textOf(ctx.lookup(r)))), more = (own(PDFLib, d) ? trades : [...new Set(pins.map(tradeOf))]).filter(t => t && !has.has(t)); if (more.length) d.set(N('Items'), items([...has, ...more])); }
  return at;
}

/**
 * Take our columns out again: of a drawing whose pins have no trade any more, and of a flattened copy. Only where they are the last ones and
 * nobody has written anything into them: the values of a markup are known by their place alone.
 */
export function dropColumns(PDFLib, doc) {
  const { PDFArray, PDFDict, PDFName } = PDFLib, N = PDFName.of, at = columnsIn(PDFLib, doc);
  if (!allColumns(at)) return;
  const defs = doc.catalog.lookup(N(KEY)), n = defs.size(), ours = [n - 1, n - 2, ...(at.trade === n - 3 && own(PDFLib, defs.lookup(n - 3)) ? [n - 3] : [])];
  if (at.status !== n - 1 || at.due !== n - 2) return;
  let most = -1;          // the last column with something in it
  for (const p of doc.getPages()) {
    const annots = p.node.Annots();
    for (let i = 0; annots && i < annots.size(); i++) {
      const d = annots.lookup(i), v = d instanceof PDFDict ? d.lookup(N(DATA)) : null;
      if (v instanceof PDFArray) v.asArray().forEach((r, k) => { if (textOf(doc.context.lookup(r))) most = Math.max(most, k); });
    }
  }
  for (const i of ours) { if (i <= most) return; defs.remove(i); }
  if (!defs.size()) doc.catalog.delete(N(KEY));
}

/** The values of one pin, for /BSIColumnData. What the pin had in columns of somebody else's stays in its place. The date sorts as it is written. */
export function columnData(m, at) {
  const out = (m.cols || []).map(t => String(t || ''));
  while (out.length <= Math.max(at.trade, at.due, at.status)) out.push('');
  out[at.trade] = tradeOf(m); out[at.due] = dueOf(m); out[at.status] = LABEL[statusOf(m)];
  return out;
}

/**
 * A pin that somebody changed in Revu: moved, a word in its comment, another trade, date or status in our columns. `cols` are the values in the
 * file, `words` its comment, `at` where our columns stand, `when` its date of change. Gives the pin as it is now, or null if something was done
 * to columns that are not ours: then it stays the markup it is in the file.
 */
export function pinFrom(m, { cols, words, at, when }) {
  const had = trimmed(m.cols), now = [...(cols || [])], out = { ...m }, moment = Date.parse(isoOf(when)) || Date.now();
  const col = k => (at[k] !== undefined && cols && cols.length > at[k] ? cleanTrade(now[at[k]]) : null);
  const got = { trade: col('trade'), due: col('due'), status: col('status') };
  for (const i of Object.values(at)) if (i < now.length) now[i] = had[i] || '';
  if (cols && String(trimmed(now)) !== String(had)) return null;

  // The comment: our number in front and our line at the end come off, what is left is the note. Somebody who wrote all of it anew has made a new note.
  const text = String(words || '').replace(/\r\n?/g, '\n').trim();
  if (text !== pinWords(m).trim()) {
    let rest = text;
    const line = tradeLine(m), head = new RegExp(`^${m.n}(?: \\((?:${Object.values(LABEL).join('|')})\\))?(?::\\s*|\\s*(?=\\n)|$)`);
    if (line && rest.endsWith(line)) rest = rest.slice(0, -line.length).trimEnd();
    out.note = rest.replace(head, '').trim();
  }
  if (got.trade !== null && got.trade !== tradeOf(m)) { if (got.trade) out.trade = got.trade; else delete out.trade; }
  if (got.due !== null && got.due !== dueOf(m)) {
    const day = readDay(got.due, dayOf(moment));
    if (day) out.due = day; else if (!got.due) delete out.due; else out.note = [out.note, `Due: ${got.due}`].filter(Boolean).join('\n');         // "after handover" is no date, but it was said
  }
  if (got.status !== null && got.status !== LABEL[statusOf(m)]) {
    const id = Object.keys(LABEL).find(k => LABEL[k].toLowerCase() === got.status.toLowerCase());
    if (id) setPinStatus(out, id, moment);
  }
  return out;
}
