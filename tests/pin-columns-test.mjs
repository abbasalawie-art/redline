// Pins with a trade and a date through the PDF and back, and what Revu makes of them:  node tests/pin-columns-test.mjs
// Revu itself is not used here: what somebody does there is done to the file with pdf-lib, in the form files from Revu have.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as L from '../app/vendor/pdf-lib/pdf-lib.esm.min.js';
import { makeFont } from '../app/js/text.js';
import { exportPdf, importPdf } from '../app/js/pdf-export.js';
import { infoOf, infoFrom } from '../app/js/info.js';
import * as T from '../app/js/trades.js';
import { sampleAssets } from './sample-assets.mjs';

const here = path.dirname(fileURLToPath(import.meta.url)), src = new Uint8Array(fs.readFileSync(path.join(here, 'defects.pdf'))), font = makeFont(L), N = L.PDFName.of;
let bad = 0;
const ok = (c, what) => { console.log(c ? '  ok  ' : 'FAIL  ', what); if (!c) bad++; }, eq = (a, b, what) => { const same = JSON.stringify(a) === JSON.stringify(b); ok(same, `${what}${same ? '' : `\n        got  ${JSON.stringify(a)}\n        want ${JSON.stringify(b)}`}`); };
const pin = (n, more = {}) => ({ id: `PIN${String(n).padStart(13, 'A')}`, made: "D:20261211090000+11'00'", page: 0, type: 'pin', k: 1, n, p: { x: 300 + n * 40, y: 400 }, color: '#e11d2a', size: 1, opacity: 1, note: `Defect ${n}`, photo: null, ...more });
const save = (markups, bytes = src, more = {}) => exportPdf(L, bytes, markups, { font, author: 'M. Tester', assets: sampleAssets(), title: 'Defects', ...more });
const load = b => L.PDFDocument.load(b, { updateMetadata: false });
const annots = doc => doc.getPages().flatMap(p => (p.node.Annots() ? p.node.Annots().asArray() : []).map(r => doc.context.lookup(r)));
const text = v => (v && v.decodeText ? v.decodeText() : v === undefined ? undefined : String(v));
const mains = doc => annots(doc).filter(d => d.has(N('RedlineData')));
const cols = d => { const a = d.lookup(N('BSIColumnData')); return a ? a.asArray().map(text) : null; };
const defs = doc => { const a = doc.catalog.lookup(N('BSIAnnotColumns')); return a ? a.asArray().map(r => doc.context.lookup(r)) : []; };
const names = doc => defs(doc).map(d => text(d.lookup(N('Name'))));
const byN = (list, n) => list.find(m => m.n === n);
/** Every object of the file, unpacked, as one text: what is not in here is not in the file. */
async function everything(bytes) {
  const doc = await load(bytes), out = [];
  for (const [, o] of doc.context.enumerateIndirectObjects()) {
    const walk = (v, deep = 0) => { if (deep > 40 || !v) return; if (v.decodeText) out.push(v.decodeText()); if (v instanceof L.PDFDict) for (const [k, x] of v.entries()) { out.push(k.decodeText()); walk(x, deep + 1); } else if (v.dict) walk(v.dict, deep + 1); else if (v.asArray) for (const x of v.asArray()) walk(x, deep + 1); };
    walk(o);
    if (o instanceof L.PDFRawStream) try { out.push(new TextDecoder('latin1').decode(L.decodePDFRawStream(o).decode())); } catch { /* a picture */ }
  }
  return out.join('\n');
}
/** What somebody does to pin n in Revu. */
async function inRevu(bytes, n, fn) { const doc = await load(bytes), d = mains(doc).find(x => (text(x.lookup(N('Contents'))) || '').startsWith(String(n))); fn(d, doc); d.set(N('M'), L.PDFString.of("D:20261222100000+11'00'")); return doc.save({ useObjectStreams: true }); }
const setCol = (d, i, v) => { const a = d.lookup(N('BSIColumnData')), now = a ? a.asArray() : []; while (now.length <= i) now.push(L.PDFString.of('')); now[i] = L.PDFHexString.fromText(v); d.set(N('BSIColumnData'), d.context.obj(now)); };

console.log('a drawing without trades is written as it always was');
{
  const doc = await load(await save([pin(1), pin(2, { status: 'fixed', note: '' })]));
  ok(!doc.catalog.has(N('BSIAnnotColumns')) && !doc.catalog.has(N('RedlineInfo')) && mains(doc).every(d => !d.has(N('BSIColumnData'))), 'no columns, nothing in the catalog');
  eq(mains(doc).map(d => text(d.lookup(N('Contents')))), ['1: Defect 1', '2 (Fixed)'], 'the words are the same');
}

const set = [pin(1, { trade: 'Electrical', due: '2026-12-31' }), pin(2, { trade: 'Fire', due: '2026-12-21', status: 'rejected', statusAt: 1.79e12, photos: ['jPHOTO'] }), pin(3), pin(4, { due: '2027-01-05', note: '' }), pin(5, { trade: 'Lüftung & "Kälte" (neu)', note: 'Zwei\nZeilen' })];
const firms = { Electrical: { firm: 'Brightline', contact: 'Sam Porter', email: 'sam@brightline.example', phone: '0400 000 104' }, Fire: { contact: 'Lee Tran', email: 'jobs@harbourfire.example', phone: '0400 000 105' } };
const last = { at: 1.78e12, pins: [['PINX', 7]] }, info = infoOf({ doc: { job: { number: 'NH-104', address: '45 Example Street' }, trades: { Electrical: { last, ...firms.Electrical } } }, markups: set, firms });
const out = await save(set, src, { info, trades: ['Electrical', 'Fire', 'Builder'] });
console.log('there');
{
  const doc = await load(out), d = defs(doc);
  eq(d.map(x => [text(x.lookup(N('Name'))), String(x.lookup(N('Subtype')))]), [['Trade', '/Choice'], ['Due', '/Text'], ['Pin status', '/Choice']], 'three columns in the file');
  eq(d[0].lookup(N('Items')).asArray().map(text), ['Electrical', 'Fire', 'Builder', 'Lüftung & "Kälte" (neu)'], 'the trades to choose from: the person\'s, then the one on the drawing');
  eq(mains(doc).map(cols), [['Electrical', '2026-12-31', 'Open'], ['Fire', '2026-12-21', 'Not accepted'], ['', '', 'Open'], ['', '2027-01-05', 'Open'], ['Lüftung & "Kälte" (neu)', '', 'Open']], 'each pin has its values');
  eq(mains(doc).map(x => text(x.lookup(N('Contents')))), ['1: Defect 1\nElectrical, due 31 Dec 2026', '2 (Not accepted): Defect 2\nFire, due 21 Dec 2026', '3: Defect 3', '4\nDue 5 Jan 2027', '5: Zwei\nZeilen\nLüftung & "Kälte" (neu)'], 'the comment says it too, a pin without a trade as before');
}
console.log('who is asked for at a firm is in no export of the drawing');
{
  const whole = await everything(out), secret = ['Sam Porter', 'sam@brightline', '0400 000 104', 'Lee Tran', 'harbourfire', '0400 000 105'];
  ok(whole.includes('Brightline') && whole.includes('NH-104') && whole.includes('RedlineInfo'), 'the editable one has the name of the firm and the job');
  eq(secret.filter(w => whole.includes(w)), [], 'and no contact, e-mail or phone number');
  const flat = await save(set, src, { info, flatten: true }), t = await everything(flat);
  eq(['RedlineInfo', 'BSIAnnotColumns', 'Pin status', 'Brightline', 'NH-104', ...secret].filter(w => t.includes(w)), [], 'a flattened copy has no job, no firms and no columns');
  const again = await everything(await save(set, out, { flatten: true }));
  eq(['RedlineInfo', 'Pin status', 'Brightline'].filter(w => again.includes(w)), [], 'nor when it is made from a file that has them');
}
console.log('and back');
{
  const back = await importPdf(L, out);
  eq(back.markups, set.map(m => ({ ...m })), 'every pin is exactly as it was');
  eq(infoFrom(back.info), { job: { number: 'NH-104', address: '45 Example Street' }, trades: { Electrical: { firm: 'Brightline', last } } }, 'the job, the firm and the last list are back');
  ok(!(await load(back.baseBytes)).catalog.has(N('RedlineInfo')), 'and not in the PDF the drawing goes on with');
  const again = await importPdf(L, await save(back.markups, back.baseBytes, { info, trades: ['Electrical', 'Fire', 'Builder'] })), doc = await load(await save(again.markups, again.baseBytes, { info }));
  ok(defs(doc).length === 3 && Math.abs(again.baseBytes.length - back.baseBytes.length) < 400, `a second time: still three columns, the file does not grow (${again.baseBytes.length - back.baseBytes.length} bytes)`);
  const none = await load(await save([pin(1), pin(3)], back.baseBytes));
  ok(!none.catalog.has(N('BSIAnnotColumns')), 'no pin has a trade any more: no columns either');
}
console.log('changed in Revu');
{
  const one = async (n, fn) => { const back = await importPdf(L, await inRevu(out, n, fn)); return byN(back.markups, n) || back.markups.find(m => m.type !== 'pin') || {}; };
  let m = await one(1, d => { setCol(d, 0, 'Fire'); setCol(d, 1, '14/01/2027'); });
  eq([m.type, m.trade, m.due, m.note, m.status], ['pin', 'Fire', '2027-01-14', 'Defect 1', undefined], 'another trade and date in the columns');
  m = await one(2, d => setCol(d, 2, 'Fixed'));
  eq([m.type, m.status, new Date(m.statusAt).toISOString(), (m.photos || []).length, T.statusOn(m, '2026-12-21')], ['pin', 'fixed', '2026-12-21T23:00:00.000Z', 1, 'rejected'], 'fixed in the column: with the day it was done, its photo and what it was before');
  m = await one(1, d => setCol(d, 0, ''));
  eq([m.type, 'trade' in m, m.due], ['pin', false, '2026-12-31'], 'trade taken away');
  m = await one(1, d => setCol(d, 1, '7 Jan'));
  eq([m.type, m.due], ['pin', '2027-01-07'], 'a day without a year is the next one after the day it was typed');
  m = await one(1, d => setCol(d, 1, 'after handover'));
  eq([m.type, m.due, m.note], ['pin', '2026-12-31', 'Defect 1\nDue: after handover'], 'words where a date should be are kept in the note');
  m = await one(1, d => d.set(N('Contents'), L.PDFHexString.fromText('1: Defect 1, second floor too\rElectrical, due 31 Dec 2026')));
  eq([m.type, m.note, m.trade], ['pin', 'Defect 1, second floor too', 'Electrical'], 'a word more in the comment is a word more in the note');
  m = await one(1, d => d.set(N('Contents'), L.PDFHexString.fromText('1: Replaced on Monday')));
  eq([m.type, m.note, m.trade, m.due], ['pin', 'Replaced on Monday', 'Electrical', '2026-12-31'], 'the comment written anew: a new note, the same trade');
  m = await one(1, d => d.delete(N('BSIColumnData')));
  eq([m.type, m.trade, m.due], ['pin', 'Electrical', '2026-12-31'], 'a program that throws the columns away changes nothing');
  m = await one(3, d => d.set(N('Contents'), L.PDFHexString.fromText('3: Defect 3, urgent')));
  eq([m.type, m.note], ['pin', 'Defect 3, urgent'], 'a pin without a trade as well');
  m = await one(1, d => { const r = d.lookup(N('Rect')).asArray().map(v => v.asNumber()); d.set(N('Rect'), d.context.obj([r[0] + 30, r[1] - 10, r[2] + 30, r[3] - 10])); setCol(d, 0, 'Builder'); });
  eq([m.type, m.trade, Math.round(m.p.x), Math.round(m.p.y)], ['pin', 'Builder', 370, 410], 'moved and given to another trade at once');
}
console.log('a file with columns of somebody else');
{
  const doc = await load(src);
  doc.catalog.set(N('BSIAnnotColumns'), doc.context.obj([{ Subtype: 'Text', Name: L.PDFString.of('Room'), DisplayOrder: 1, Multiline: false }, { Subtype: 'Choice', Name: L.PDFString.of('Trade'), DisplayOrder: 2, Items: [L.PDFString.of('Sparky')], AllowCustom: false }]));
  const own = await doc.save(), b = await save([pin(1, { trade: 'Electrical', cols: ['0.12', ''] })], own), d = defs(await load(b));
  eq(d.map(x => [text(x.lookup(N('Name'))), x.lookup(N('DisplayOrder')).asNumber()]), [['Room', 1], ['Trade', 2], ['Due', 3], ['Pin status', 4]], 'theirs stay, one called Trade is used, ours go after them');
  eq(d[1].lookup(N('Items')).asArray().map(text), ['Sparky', 'Electrical'], 'its list has our trade as well');
  eq(cols(mains(await load(b))[0]), ['0.12', 'Electrical', '', 'Open'], 'and what the pin had in their column is still there');
  const back = await importPdf(L, b);
  eq([back.markups[0].type, back.markups[0].cols, back.markups[0].trade], ['pin', ['0.12', ''], 'Electrical'], 'back as it was');
  const room = await importPdf(L, await inRevu(b, 1, x => setCol(x, 0, '0.14')));
  eq([room.markups.length, room.foreign.markups.length], [0, 1], 'changed in a column that is not ours: it stays the markup it is in the file');
  eq(names(await load(await save([pin(1, { cols: ['0.12', ''] })], back.baseBytes))), ['Room', 'Trade'], 'with no trade left ours are out again, and theirs stand');
  const typed = await load(b), other = typed.context.obj({ Type: 'Annot', Subtype: 'Square', Rect: [10, 10, 50, 50], BSIColumnData: ['', '', 'soon'] });
  typed.getPage(0).node.addAnnot(typed.context.register(other));
  eq(names(await load(await save([pin(1)], await typed.save()))), ['Room', 'Trade', 'Due', 'Pin status'], 'unless somebody has written into them');
}
console.log('a drawing that turns every page in it');
{
  const doc = await load(src); doc.catalog.lookup(N('Pages')).set(N('Rotate'), L.PDFNumber.of(90));
  const b = await load(await save([pin(1, { trade: 'Fire', photos: ['jPHOTO'] })], await doc.save()));
  eq(b.getPages().map(p => p.getRotation().angle), [90, 90, 90, 0], 'the page of a photo stands upright all the same');
}
console.log(bad ? `${bad} FAILED` : 'all good');
process.exit(bad ? 1 : 0);
