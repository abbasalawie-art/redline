// Reads the invented Revu-like drawing and compares every markup with what it should come out as.
// Usage: node tests/foreign-test.mjs
import fs from 'node:fs';
import * as PDFLib from '../app/vendor/pdf-lib/pdf-lib.esm.min.js';
import { makeFont } from '../app/js/text.js';
import { buildShapes, layoutText, DASHES } from '../app/js/shapes.js';
import { readForeign } from '../app/js/foreign.js';

const here = new URL('.', import.meta.url);
const want = JSON.parse(fs.readFileSync(new URL('revu-like.json', here), 'utf8'));
const doc = await PDFLib.PDFDocument.load(fs.readFileSync(new URL('revu-like.pdf', here)));
const font = makeFont(PDFLib);
const { markups, registry } = readForeign(PDFLib, doc, doc.getPages());
const byId = new Map(markups.map(m => [m.id, m]));
let bad = 0, fields = 0;
const fail = (w, what) => { bad++; console.log('WRONG', w.nm, what); };
const near = (a, b, by = 0.06) => typeof a === 'number' && typeof b === 'number' && Math.abs(a - b) <= by;
const same = (w, name, got, exp, by) => {
  fields++;
  const ok = Array.isArray(exp) ? Array.isArray(got) && got.length === exp.length && exp.every((v, i) => (Array.isArray(v) ? v.every((x, j) => near(got[i][j], x, by)) : typeof v === 'number' ? near(got[i], v, by) : got[i] === v))
    : exp && typeof exp === 'object' ? got && Object.keys(exp).every(k => near(got[k], exp[k], by)) : typeof exp === 'number' ? near(got, exp, by) : got === exp;
  if (!ok) fail(w, `${name}: ${JSON.stringify(got)} should be ${JSON.stringify(exp)}`);
};
const low = v => (typeof v === 'string' ? v.toLowerCase() : v);

for (const w of want) {
  const m = byId.get(w.nm);
  if (w.locked) { if (m) fail(w, 'locked markups are left alone'); continue; }
  if (w.want === 'thread') {
    const notes = (registry[w.of] || {}).notes || [];
    if (!notes.some(n => (w.state ? n.state === w.state && n.model === w.model : n.text === w.reply))) fail(w, `not found on ${w.of}: ${JSON.stringify(notes)}`);
    continue;
  }
  if (/REDACT/.test(w.nm)) { if (m) fail(w, 'redaction marks are left alone'); continue; }
  if (!m) { fail(w, 'was not read'); continue; }
  if (w.want === 'picture') { if (m.type !== 'ext') fail(w, `came as ${m.type}`); continue; }
  same(w, 'type', m.type, w.type);
  if (m.type !== w.type) continue;
  same(w, 'page', m.page, w.page - 1);
  if (w.rect) same(w, 'rect', m.rect, w.rect);
  if (w.p1) { same(w, 'p1', [m.p1.x, m.p1.y], w.p1); same(w, 'p2', [m.p2.x, m.p2.y], w.p2); }
  if (w.pts) same(w, 'pts', m.pts, w.pts);
  if (w.strokes) same(w, 'strokes', [m.pts, ...(m.more || [])].flat(), w.strokes.flat());
  if (w.width != null && w.border !== false) same(w, 'width', m.width, w.width);
  if (w.color) same(w, 'colour', m.color, low(w.color));
  if ('fill' in w) same(w, 'fill', m.fill ?? null, low(w.fill));
  if (w.fill && w.fillOpacity != null) same(w, 'fill strength', m.fillOpacity, w.fillOpacity);
  if (w.opacity != null) same(w, 'opacity', m.opacity, w.opacity);
  if ('dash' in w) same(w, 'line type', m.dash ? DASHES[m.dash].pattern : null, w.dash);
  if (w.head) same(w, 'ending', m.head, w.head);
  const shape = buildShapes({ ...m }, font, { get: () => null });
  if (w.box) {
    const tb = shape.textBox, edge = m.type === 'cloudplus' ? (m.border ? m.boxWidth ?? m.width : 0) : m.border ? m.width : 0;
    same(w, 'box', { x: tb.x - edge / 2, y: tb.y - edge / 2, w: tb.w + edge, h: tb.h + edge }, w.box, 0.12);
    same(w, 'lines', layoutText(m, font).lines.map(l => l.s), w.lines);
    same(w, 'words', m.text, w.text);
    same(w, 'text size', m.fontSize, w.fontSize);
    same(w, 'text colour', m.textColor, low(w.textColor));
    if (w.border != null) same(w, 'border', !!m.border, w.border);
  }
  if (w.tip) {
    const leader = shape.parts.find(p => p.leader).leader.map(p => [p.x, p.y]);
    same(w, 'leader', leader, [w.tip, w.knee, w.anchor]);
  }
}
const known = new Set(want.map(w => w.nm).concat(want.map(w => w.partner)));
for (const m of markups) if (!known.has(m.id)) { bad++; console.log('UNEXPECTED', m.id, m.type, m.why || ''); }
const group = markups.filter(m => /^GROUP/.test(m.id));
if (group.length !== 3 || new Set(group.map(m => m.group)).size !== 1 || !group[0].group) { bad++; console.log('WRONG group', group.map(m => m.group)); }
console.log(`${markups.length} markups read, ${markups.filter(m => m.type === 'ext').length} of them as pictures, ${fields} fields compared, ${bad} wrong`);
process.exit(bad ? 1 : 0);
