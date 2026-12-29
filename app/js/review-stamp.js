// The review stamp (SPEC 5.3): a box with what was decided, the firm, who looked at it and when. The name, the firm and the date fill
// themselves in. Six come with the app and people make their own, with a picture that follows what they type.
//
// Placed, it is a symbol like any other (type 'stamp'): one drawing made of lines and lettering, so it is sharp at every zoom here and in
// Revu, and one annotation in the PDF. What it says is worked out at the moment it is put down and is part of that drawing: tomorrow it
// still says today. What it was made from stands beside it, for changing the words on it later:
//   m.rs = { title, color, firm, name, date, job, rev, note, sign, set }     date: '2026-12-24'; sign: the strokes, or null;
//                                                                            set: the same on all that were put on every sheet at once
// A design is { id, title, color, note } and, true or false, what it shows of name, date, firm, job, rev, sign: app.prefs.reviewStamps.
//
//   app.reviewStamp.open(id?)      the box with all of them
//   entry('review:' + id)          one as kit.js holds symbols, as it would go down now; entries() all of them
//   reword(m), everywhere(m)       change the words of a placed one; put it on every sheet, where it stands on its own
//   ours(m), anew(m)               was it put down by whoever is at this device; a copy of one, as it would be put down now
//   block()                        the line in the Symbols panel
import { icon } from './icons.js';
import { aboveKeyboard } from './pins.js';
import { arcSegments } from './geometry.js';
import { madeNow } from './shapes.js';
import { newId } from './tools.js';
import { COLORS } from './tooldefs.js';
import { inkMap, spots, placeOf, takenBy } from './stampspot.js';
import { numberSpot, spread } from './titleblock.js';
import { wordsFrom } from './carry.js';
import { today, dayText } from './days.js';

const W = 200, PAD = 9, INK = '#111111', TALL = 150;           // points, on a sheet of A3; TALL: with a signature and words
const GREEN = '#15803d', BLUE = '#1d4ed8', RED = '#e11d2a', GREY = '#374151';
const ON = { firm: true, name: true, date: true, job: true, rev: false, sign: false, note: '' };
const FIRST = [['REVIEWED', BLUE], ['REVIEWED WITH COMMENTS', BLUE], ['REVISE AND RESUBMIT', RED], ['APPROVED FOR CONSTRUCTION', GREEN], ['NOT APPROVED', RED], ['FOR INFORMATION ONLY', GREY]]
  .map(([title, color]) => ({ id: title.toLowerCase().replace(/ /g, '-'), title, color, ...ON }));
const LOOK = 640;             // pixels on the longer side of the picture in which a clear place is looked for
const WORDS = 300;            // letters under it

function roundRect(x, y, w, hh, r) {
  return [['M', x + r, y], ['L', x + w - r, y], ...arcSegments(x + w - r, y + r, r, -Math.PI / 2, 0), ['L', x + w, y + hh - r], ...arcSegments(x + w - r, y + hh - r, r, 0, Math.PI / 2),
    ['L', x + r, y + hh], ...arcSegments(x + r, y + hh - r, r, Math.PI / 2, Math.PI), ['L', x, y + r], ...arcSegments(x + r, y + r, r, Math.PI, Math.PI * 1.5), ['Z']];
}
const flat = v => String(v ?? '').replace(/\s+/g, ' ').trim();
/** Its date in words. One that is no day as days.js knows them is what somebody wrote there: it stands as it is. */
const dated = s => dayText(s.date) || flat(s.date);

/**
 * The drawing of a stamp: { w, h, items }, the way symbols are kept (assets.js). `s` is what m.rs holds. A part with nothing
 * in it is left out, never shown empty.
 */
export function drawStamp(font, s) {
  const items = [], inner = W - 2 * PAD, color = s.color || BLUE;
  /** A line of lettering from x, or about x; made smaller, then cut, to stay within `most`. */
  const put = (text, x, y, size, { bold = false, most = inner, least = size * 0.7, middle = false, c = color } = {}) => {
    let t = flat(font.clean(text)), z = size;
    if (font.width(t, z, bold) > most) z = Math.max(least, (z * most) / font.width(t, z, bold));
    while (t.length > 1 && font.width(t, z, bold) > most + 0.01) t = `${t.replace(/…$/, '').slice(0, -1).trimEnd()}…`;
    const w = font.width(t, z, bold);
    items.push({ t: 'text', s: t, x: middle ? x : x + w / 2, y, size: Math.round(z * 100) / 100, color: c, ...(bold ? { bold: true } : {}) });
  };
  const rule = y => items.push({ d: [['M', 0.9, y], ['L', W - 0.9, y]], stroke: color, fill: null, w: 0.7, cap: 'butt' });
  let y = 8;
  if (s.firm) { put(s.firm, W / 2, y + 4, 8.5, { bold: true, middle: true }); y += 12; }
  // The decision, as large as it goes: on one line, or on two if that makes it larger.
  const title = flat(font.clean(s.title || '')) || 'REVIEWED', width = t => font.width(t, 1, true), words = title.split(' ');
  let lines = [title];
  if (inner / width(title) < 13.5 && words.length > 1) {
    const cuts = words.slice(1).map((_, i) => [words.slice(0, i + 1).join(' '), words.slice(i + 1).join(' ')]);
    lines = cuts.sort((a, b) => Math.max(...a.map(width)) - Math.max(...b.map(width)))[0];
  }
  const size = Math.min(lines.length > 1 ? 16 : 18, inner / Math.max(...lines.map(width)));
  for (const l of lines) { put(l, W / 2, y + size * 0.52, size, { bold: true, middle: true, least: 5 }); y += size * 1.1; }
  y += 3;
  // Who, when and what for: two beside each other, each under a small word that says what it is.
  const cells = [['By', s.name], ['Date', dated(s)], ['Job', s.job], ['Revision', s.rev]].filter(c => flat(c[1]));
  for (let i = 0; i < cells.length; i += 2) {
    rule(y);
    const two = cells.slice(i, i + 2), one = two.length === 1, from = y;
    two.forEach(([label, text], n) => {
      const x = PAD + n * (inner / 2 + 4), most = one ? inner : inner / 2 - 4;
      put(label, x, y + 5.2, 5.6, { most });
      put(text, x, y + 13.4, 9, { most, bold: true });
    });
    y += 19.5;
    if (!one) items.push({ d: [['M', W / 2, from], ['L', W / 2, y]], stroke: color, fill: null, w: 0.7, cap: 'butt' });
  }
  const sign = s.sign && Array.isArray(s.sign.strokes) && s.sign.strokes.length ? s.sign : null;
  if (sign) {
    rule(y);
    put('Signed', PAD, y + 5.2, 5.6);
    const room = 22, a = Math.max(0.2, sign.aspect || 3), hh = Math.min(room, 120 / a), w = hh * a, x0 = W / 2 - w / 2, y0 = y + 2.5 + (room - hh) / 2;
    for (const st of sign.strokes) if (st.length) items.push({ d: (st.length > 1 ? st : [st[0], st[0]]).map((p, i) => [i ? 'L' : 'M', x0 + p[0] * w, y0 + p[1] * hh]), stroke: INK, fill: null, w: 1 });
    y += room + 5;
  }
  const note = String(s.note ?? '').trim();
  if (note) {
    rule(y);
    y += 3;
    // Longer words in smaller letters, so that the stamp stays a stamp; below five points it grows instead, and says all of it.
    let z = 7.4, says = [];
    for (; ; z -= 0.4) { says = font.wrap(font.clean(note), z, inner); if (z < 5.4 || y + says.length * z * 1.2 + 4 <= TALL) break; }
    for (const l of says) { if (l) put(l, PAD, y + z * 0.6, z); y += z * 1.2; }
    y += 1.5;
  }
  const hh = Math.round((y + (note ? 2 : cells.length || sign ? 1.5 : 4)) * 10) / 10;
  items.unshift({ d: roundRect(0.9, 0.9, W - 1.8, hh - 1.8, 3), stroke: color, fill: '#ffffff', w: 1.8, join: 'round' });
  return { w: W, h: hh, items };
}
/** Its words, for the comments column in Revu, the list and the search. */
export const stampWords = s => [s.title, s.firm, [s.name, dated(s)].filter(Boolean).join(', '), [s.job && `Job ${s.job}`, s.rev && `Revision ${s.rev}`].filter(Boolean).join(', '), s.sign && 'Signed', s.note].filter(Boolean).join('\n');
/** One that says yes to something, or no, or bears a signature: nobody wants that on eight sheets by a slip of the hand. */
export const weighty = s => !!s.sign || /approved/i.test(s.title || '');

const allOf = n => (n === 2 ? 'both sheets' : `all ${n} sheets`);

export function initReviewStamp(app) {
  const { h } = app.ui, assets = app.assets, ID = 'review:';
  const list = () => (Array.isArray(app.prefs.reviewStamps) && app.prefs.reviewStamps.length ? app.prefs.reviewStamps : FIRST), design = id => list().find(d => d.id === id);
  const keep = l => { app.prefs.reviewStamps = l; app.savePrefs(); };

  /** What a stamp says if it is put down now. */
  const filled = d => ({
    title: d.title, color: d.color, firm: d.firm ? app.me.firm : '', name: d.name ? app.me.name : '', date: d.date ? today() : '', job: d.job ? app.job.now.number : '', rev: d.rev ? app.job.now.rev : '',
    note: d.note || '', sign: d.sign && app.prefs.signature ? app.prefs.signature : null,
  });
  function assetOf(s) {
    const a = drawStamp(app.font, s);
    return { id: assets.hashId('r', JSON.stringify(a.items)), kind: 'vec', ...a };
  }
  /** For placing (kit.js): made new every time it is asked for, so the date is today's. */
  function entry(id) {
    const d = typeof id === 'string' && id.startsWith(ID) ? design(id.slice(ID.length)) : null;
    if (!d) return null;
    const s = filled(d), a = assetOf(s);
    return { id, name: d.title, group: 'Review stamps', asset: a.id, w: a.w, h: a.h, auto: true, asDrawn: true, make: a, more: { rs: s, says: stampWords(s) } };
  }
  const entries = () => list().map(d => entry(ID + d.id));
  /** Nobody puts words into somebody else's mouth: a stamp with another person's name on it is his. */
  const ours = m => !!(m && m.rs) && (m.rs.name ? app.me.is(m.rs.name) : !m.by || app.me.is(m.by));
  /** The same said today, by whoever is at the device now: what one more of it says, wherever the first one is from. */
  const asNow = s => ({ ...s, name: s.name ? app.me.name : '', date: s.date ? today() : '' });
  /** A stamp says something else from now on. It keeps its width; `from` is where its upper edge comes to be, if not where it is. */
  function relabel(m, s, from = null) {
    const a = assetOf(s), { x, y, w } = m.rect;
    Object.assign(m, { sym: a.id, name: s.title, nw: a.w * m.k, nh: a.h * m.k, rs: s, says: stampWords(s), rect: { x, y: from ?? y, w, h: (a.h * w) / a.w } });
    if (!assets.get(a.id)) assets.put(a).then(() => { const now = app.getMarkup(m.id); if (now && now.sym === a.id) app.renderOne(now); });
  }
  /** What a copy of one says (main.js): it is one stamp more, not one of those that were put on every sheet, and it is put down today. `moved`: it comes from another drawing, which may be of another job. */
  function anew(m, moved = false) { const { set, ...s } = m.rs, { number, rev } = app.job.now, now = { ...asNow(s), ...(moved ? { job: s.job ? number : '', rev: s.rev ? rev : '' } : {}) }; if (JSON.stringify(now) === JSON.stringify(s)) m.rs = s; else relabel(m, now); }
  const setOf = m => (m && m.rs && m.rs.set ? app.markups.filter(x => x.rs && x.rs.set === m.rs.set) : []);

  // ---- what is asked once -----------------------------------------------------------------------------------------
  const field = (id, label, value, placeholder, oninput = null, more = {}) => { const i = h('input', { type: 'text', id, placeholder: placeholder || null, autocomplete: 'off', ...more }); i.value = value || ''; if (oninput) i.addEventListener('input', () => oninput(i.value)); return h('div', { class: 'field' }, h('label', { for: id }, label), i); };
  const asked = new Set();          // drawings whose job and revision were asked for, and may have been left empty
  /** The name, the firm, the job and the revision, if a stamp needs them and they are not known yet. True once it can go down. */
  async function known(d) {
    const doc = app.doc;
    if (((d.name && !app.me.name) || (d.firm && !app.me.firm)) && !(await app.me.ask({ firm: d.firm }))) return false;
    if (app.doc !== doc) return false;
    const now = app.job.now, job = d.job && !now.number, rev = d.rev && !now.rev;
    if ((!job && !rev) || asked.has(doc.id)) return true;
    return new Promise(res => {
      let done = false;
      const no = job ? field('rs-job', 'Job number of this drawing', '', 'e.g. 2411') : null, r = rev ? field('rs-rev', 'Revision of this drawing', '', 'e.g. C') : null, of = f => f && f.querySelector('input');
      const take = () => { done = true; asked.add(doc.id); app.job.set({ ...(no ? { number: of(no).value } : {}), ...(r ? { rev: of(r).value } : {}) }); app.ui.closeSheet(); };
      const box = h('div', { class: 'rs-ask' }, no ? app.job.chips(got => { of(no).value = got.number; }, () => ({ number: of(no).value, address: app.job.now.address })) : null, no, r, h('p', { class: 'muted small' }, 'What is left empty does not show on the stamp.'), h('div', { class: 'row' }, h('button', { type: 'button', class: 'btn primary', onclick: take }, 'Done')));
      box.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing && e.target.matches('input')) { e.preventDefault(); take(); } });
      app.ui.openSheet(job && rev ? 'Job and revision' : rev ? 'Which revision' : 'Which job', [box], { onClose: () => res(done && app.doc === doc) });
      aboveKeyboard(box);
      if (app.look.pc) (of(r) || of(no)).focus();
    });
  }

  // ---- by hand, on one sheet ---------------------------------------------------------------------------------------
  // The Symbols tool holds it. How large and how turned the last symbol was says nothing about a stamp: that is put aside and comes back.
  const hand = () => app.prefs.tools.stamp, held = () => String(hand().lib || '').startsWith(ID);
  let aside = null, had = null;
  if (held()) hand().lib = null;            // the app was closed with one in hand
  async function take(id) {
    const d = design(id);
    if (!d || !(await known(d))) return;
    await assets.put(entry(ID + d.id).make);         // it has to be there before it is drawn
    if (!app.doc) return;
    const { lib, scale, rot, row, opacity } = hand();
    aside ||= { lib, scale, rot, row, opacity };
    Object.assign(hand(), { lib: ID + d.id, scale: 1, rot: 0, row: 1, opacity: 1 });
    had = new Set(app.markups.map(m => m.id));
    app.ui.closeSheet({ soft: true });
    app.setTool('stamp');
    app.ui.toast(`${app.look.pc ? 'Click' : 'Tap'} where the stamp goes`);
  }
  app.on('state', () => {
    if (!aside || (app.tool === 'stamp' && held())) return;
    const { lib, ...rest } = aside;
    aside = null;
    Object.assign(hand(), rest, held() ? { lib } : {});
    app.savePrefs();
  });
  // One is placed and that is that: back to Select, where tools.js picks it.
  app.on('change', () => {
    if (!aside || app.tool !== 'stamp') return;
    const m = app.markups[app.markups.length - 1];
    if (!m || !m.rs || had.has(m.id)) return;
    if (!app.lock) app.setTool('select');
    if (!assets.get(m.sym)) assets.put(assetOf(m.rs)).then(() => { const now = app.getMarkup(m.id); if (now) app.renderOne(now); });          // the day has turned since it was taken
  });

  // ---- on every sheet ------------------------------------------------------------------------------------------------
  /** The box round a stamp that is turned. */
  const round = (w, hh, rot) => { const t = ((rot || 0) * Math.PI) / 180, c = Math.abs(Math.cos(t)), s = Math.abs(Math.sin(t)); return { w: w * c + hh * s, h: w * s + hh * c }; };
  /** A small picture of a sheet for finding out where there is room. What came from Revu is on it, unless Redline draws it; what Redline draws counts as boxes, and so does a field that is to be filled in or signed: empty it looks like clear paper. */
  async function look(i, signal) {
    const { w, h: hh, k } = await app.viewer.pageInfo(i), c = await app.viewer.renderRegion(i, { x: 0, y: 0, w, h: hh }, Math.min(1, LOOK / Math.max(w, hh)), { background: '#ffffff', signal });
    try {
      const boxes = app.markups.filter(m => m.page === i && (!app.revu.isGhost(m) || app.revu.isLifted(m))).flatMap(m => takenBy(m.type, app.shapesOf(m), Math.max(w, hh) / 200)).map(b => ({ x: b.x / w, y: b.y / hh, w: b.w / w, h: b.h / hh }));
      const { pdf } = app.doc, { transform: t } = (await pdf.getPage(i + 1)).getViewport({ scale: 1 }), at = (x, y) => [(t[0] * x + t[2] * y + t[4]) / w, (t[1] * x + t[3] * y + t[5]) / hh];
      for (const f of await app.annotsOf(i, pdf)) if (f.subtype === 'Widget' && !f.hidden && Array.isArray(f.rect)) { const [x0, y0] = at(f.rect[0], f.rect[1]), [x1, y1] = at(f.rect[2], f.rect[3]); boxes.push({ x: Math.min(x0, x1), y: Math.min(y0, y1), w: Math.abs(x1 - x0), h: Math.abs(y1 - y0) }); }
      return { w, h: hh, k, map: inkMap(c.getContext('2d').getImageData(0, 0, c.width, c.height).data, c.width, c.height, boxes) };
    } finally { c.width = c.height = 0; }
  }
  /** Where the sheets have their number, and so their title block: { u, v }, or null if the set does not say. */
  async function numberAt() {
    const { pdf, pageCount: n } = app.doc, pages = [];
    if (n < 3) return null;
    try {
      for (const i of spread(n)) {
        const page = await pdf.getPage(i + 1), vp = page.getViewport({ scale: 1 }), text = await page.getTextContent();
        pages.push({ words: wordsFrom(text.items, await app.annotsOf(i, pdf), vp.transform), w: vp.width, h: vp.height });
      }
      return numberSpot(pages);
    } catch (e) { console.warn('title block not found', e && e.message); return null; }
  }
  const nameOf = i => (app.sheets.named ? app.sheets.short(i) : `page ${i + 1}`), names = l => l.slice(0, 12).map(nameOf).join(', ') + (l.length > 12 ? ` and ${l.length - 12} more` : '');

  /**
   * Put it on these sheets, in the same place on all: where `from` stands (one put down by hand), or in a corner that is clear. Where
   * something is drawn there it moves aside. One step of Undo.
   */
  async function putOn(s, pages, from = null) {
    const doc = app.doc, turn = { rot: from ? from.rot || 0 : 0, opacity: from ? from.opacity ?? 1 : 1 }, a = assetOf(s), f = from ? from.rect.w / from.k / a.w : 1, g = from ? from.rect.h / from.k / a.h : 1;
    let done = null;
    try {
      done = await app.work.run('Placing the stamps', async job => {
        job.say('Looking for a clear place…', 0, pages.length);
        const at = await numberAt(), sheets = [];
        for (const [n, i] of pages.entries()) {
          job.say(pages.length > 1 ? `Looking for a clear place: sheet ${i + 1} of ${doc.pageCount}` : 'Looking for a clear place…', n, pages.length);
          if (!(await job.breath())) return null;
          const it = await look(i, job.signal), box = round(a.w * it.k * f, a.h * it.k * g, turn.rot);
          sheets.push(Object.assign(it, { sw: box.w, sh: box.h }));
        }
        let want = null;
        if (from) { const b = round(from.rect.w, from.rect.h, turn.rot), m = { x: from.rect.x + from.rect.w / 2, y: from.rect.y + from.rect.h / 2 }; want = placeOf(await app.viewer.pageInfo(from.page), { x: m.x - b.w / 2, y: m.y - b.h / 2, w: b.w, h: b.h }); }
        await assets.put(a);
        const got = spots(sheets, { want, avoid: at });
        // Which sheets it is about can be said once they have been read, a moment after the drawing was opened.
        if (got.some(p => p.moved || !p.clear) && !app.sheets.named) await Promise.race([app.sheets.full, new Promise(res => setTimeout(res, 4000))]);
        return (await job.breath()) ? { sheets, got } : null;
      });
    } catch (e) { console.error(e); if (app.doc === doc) app.ui.alert('That did not work', 'The stamps could not be placed.'); return null; }
    if (!done || app.doc !== doc) return null;
    const now = from && app.getMarkup(from.id);
    if (from && !now) return null;
    const set = pages.length + (now ? 1 : 0) > 1 ? newId() : null, { sheets, got } = done;
    const made = got.map((p, n) => {
      const { k, sw, sh } = sheets[n], w = a.w * k * f, hh = a.h * k * g;
      return { id: newId(), made: madeNow(), page: pages[n], type: 'stamp', k, sym: a.id, name: s.title, nw: a.w * k, nh: a.h * k, rect: { x: p.x + (sw - w) / 2, y: p.y + (sh - hh) / 2, w, h: hh }, tint: null, ...turn, says: stampWords(s), rs: { ...s, ...(set ? { set } : {}) } };
    });
    app.pushUndo();
    if (now) now.rs = { ...now.rs, set };
    app.markups.push(...made);
    app.changed();
    const aside = pages.filter((_, n) => got[n].moved), over = pages.filter((_, n) => !got[n].clear), all = made.length + (now ? 1 : 0), on = all > 1 ? `On ${all} sheets` : 'On this sheet';
    if (over.length) app.ui.alert(on, `There was no clear place on ${names(over)}. The stamp lies over something there.${aside.length ? ` It was moved aside on ${names(aside)}.` : ''}`);
    else if (all > 1) app.ui.toast(`${on}${aside.length ? `, moved aside on ${names(aside)}` : ''}`);
    if (all === 1) { app.setTool('select'); app.select(made[0].id); }
    return { made, got, all };
  }
  /** Asked once more, if it is one that commits somebody: 0 on all of them, 1 only on this one, else not at all. */
  const sure = (s, n) => (weighty(s) ? app.ui.choose(`Put ${s.title} on ${n} sheets?`, h('span', { class: 'rs-sure' }, [[s.sign ? 'With your signature' : '', s.name, dated(s)].filter(Boolean).join(', ')].filter(Boolean).map(t => `${t}.`)), [`Put on ${allOf(n)}`, 'Only on this sheet', 'Cancel']) : Promise.resolve(0));
  /** One from the box, on all sheets. */
  async function onAll(id) {
    const d = design(id), doc = app.doc;
    if (!d || !(await known(d)) || app.doc !== doc) return null;
    const s = filled(d), n = doc.pageCount, how = await sure(s, n);
    if (app.doc !== doc || (how !== 0 && how !== 1)) return null;
    app.ui.closeSheet({ soft: true });
    return putOn(s, how ? [doc.pageIndex] : Array.from({ length: n }, (_, i) => i));
  }
  /** One that was put down by hand, on all the others as well. */
  async function everywhere(m) {
    const doc = app.doc;
    if (!ours(m) || doc.pageCount < 2) return null;
    const { set, ...was } = m.rs, s = asNow(was);          // the one that is there keeps its day
    if ((await sure(s, doc.pageCount)) !== 0 || app.doc !== doc || !app.getMarkup(m.id)) return null;
    return putOn(s, Array.from({ length: doc.pageCount }, (_, i) => i).filter(i => i !== m.page), app.getMarkup(m.id));
  }
  async function removeSet(m) {
    const all = setOf(m), ids = new Set(all.map(x => x.id)), { doc } = app;
    if (!ids.size || !(await app.mayDelete(all)) || app.doc !== doc || !app.markups.some(x => ids.has(x.id))) return;
    app.pushUndo();
    app.markups = app.markups.filter(x => !ids.has(x.id));
    app.select(null);
    app.changed();
    app.ui.toast(`Taken off ${ids.size} sheets. Undo brings them back.`);
  }
  /** One of those that were put on every sheet: what can be done with all of them. */
  async function about(m) {
    const n = setOf(m).length, can = [...(ours(m) ? [['Change the stamp', () => reword(app.getMarkup(m.id))]] : []), [`Take off ${allOf(n)}`, () => removeSet(m)]];
    const pick = await app.ui.choose(`On ${n} sheets`, 'Moving or deleting one leaves the others where they are.', can.map(c => c[0]));
    if (pick >= 0 && app.getMarkup(m.id)) can[pick][1]();
  }

  // ---- the box ---------------------------------------------------------------------------------------------------------
  /** Paper stays paper, also in the dark. */
  function picture(s, size) {
    const a = assetOf(s), e = h('div', { class: 'rs-pic', 'aria-hidden': 'true', html: assets.thumb(a, size, null, true) }), svg = e.firstChild, pad = Math.max(a.w, a.h) * 0.12;
    if (svg && svg.setAttribute) svg.setAttribute('height', Math.round((size * (a.h + pad)) / (a.w + pad)));
    return e;
  }
  const lines = (text, oninput) => { const t = h('textarea', { class: 'note-in', id: 'rs-note', rows: '3', maxlength: String(WORDS), placeholder: 'e.g. Checked against the design only. Dimensions to be confirmed on site.' }); t.value = text || ''; t.addEventListener('input', () => oninput(t.value)); return h('div', { class: 'field' }, h('label', { for: 'rs-note' }, 'Words under it'), t); };
  const swatches = (now, pick) => h('div', { class: 'rs-colours', role: 'group', 'aria-label': 'Colour' }, [...COLORS.filter(c => [RED, '#ea580c', BLUE, '#7c3aed', '#111111'].includes(c[0])), [GREEN, 'Green'], [GREY, 'Grey']]
    .map(([c, name]) => h('button', { type: 'button', class: 'chip swatch', 'aria-label': name, title: app.look.pc ? name : null, 'aria-pressed': String(now === c), onclick: e => { for (const b of e.currentTarget.parentNode.children) b.setAttribute('aria-pressed', String(b === e.currentTarget)); pick(c); } }, h('span', { class: 'sw', style: `--c:${c}` }))));
  const button = (label, onclick, cls = '', name = null) => h('button', { type: 'button', class: `btn ${cls}`, 'aria-label': name, onclick }, label);

  /** All of them, to choose from: put one down by hand, or on every sheet. */
  function open(id = null) {
    if (!app.doc) return;
    if (app.editing) app.commitEdit();
    let now = (design(id) || design(app.prefs.reviewStamp) || list()[0]).id;
    const n = app.doc.pageCount, who = [app.me.name, app.me.firm].filter(Boolean).join(', ');
    const tiles = list().map(d => h('button', { type: 'button', class: 'rs-tile', 'aria-label': d.title, 'aria-pressed': String(d.id === now), onclick: e => { now = d.id; app.prefs.reviewStamp = d.id; app.savePrefs(); for (const t of tiles) t.setAttribute('aria-pressed', String(t === e.currentTarget)); tell(); } }, picture(filled(d), 180)));
    const says = h('p', { class: 'muted rs-who' }), tell = () => { says.textContent = [who && `${who}.`, design(now).date && 'It gets the date of the day you place it.'].filter(Boolean).join(' '); says.hidden = !says.textContent; };
    tell();
    const grid = h('div', { class: 'rs-grid', role: 'group', 'aria-label': 'Review stamps' }, tiles, h('button', { type: 'button', class: 'rs-tile add', onclick: () => edit({ ...ON, id: newId(), title: 'REVIEWED', color: BLUE }, { isNew: true }) }, h('span', { html: icon('plus', 26) }), h('span', {}, 'New stamp')));
    app.ui.openSheet('Review stamps', [says, grid,
      h('div', { class: 'row' }, button('Place it', () => take(now), 'primary'), n > 1 ? button(`Put on ${allOf(n)}`, () => onAll(now)) : null, app.look.phone ? button('Change', () => edit(design(now)), '', 'Change the stamp') : button('Change the stamp', () => edit(design(now))))], { wide: true });
  }

  /**
   * One design: what it says, its colour, what stands on it. The picture shows it as it would go down now; what is not known yet stands in it as
   * an example. `v` holds what is typed for name, firm, job and revision: they belong to the person and the drawing, and are kept with Save.
   */
  function edit(d0, { isNew = false, v = { name: app.me.name, firm: app.me.firm, number: app.job.now.number, rev: app.job.now.rev } } = {}) {
    const d = { ...d0 }, top = h('div', { class: 'rs-live' }), extra = h('div', { class: 'rs-extra' });
    const paint = () => top.replaceChildren(picture({ ...filled(d), title: flat(d.title).toUpperCase() || 'REVIEWED', name: d.name ? flat(v.name) || 'Your name' : '', firm: d.firm ? flat(v.firm) || 'Your firm' : '', job: d.job ? flat(v.number) || 'Job number' : '', rev: d.rev ? flat(v.rev) || 'A' : '' }, 300));
    const value = (key, id, label, eg) => field(id, label, v[key], eg, t => { v[key] = t; paint(); });
    const fill = () => extra.replaceChildren(...[
      d.name ? value('name', 'rs-name', 'Your name', 'e.g. A. Smith') : null, d.firm ? value('firm', 'rs-firm', 'Your firm', 'e.g. Example Engineers') : null,
      d.job ? app.job.chips(got => { v.number = got.number; fill(); paint(); }, () => ({ number: v.number, address: app.job.now.address })) : null, d.job ? value('number', 'rs-job', 'Job number of this drawing', 'e.g. 2411') : null,
      d.rev ? value('rev', 'rs-rev', 'Revision of this drawing', 'e.g. C') : null,
      d.sign && !app.prefs.signature ? button('Add your signature', () => app.kit.signaturePad({ then: () => edit(d, { isNew, v }) }), 'slim') : null].filter(Boolean));
    const tick = (key, label) => { const i = h('input', { type: 'checkbox', id: `rs-${key}-on` }); i.checked = !!d[key]; i.addEventListener('change', () => { d[key] = i.checked; paint(); fill(); }); return h('label', { class: 'switch', for: i.id }, i, h('span', {}, label)); };
    const save = () => {
      d.title = flat(d.title).toUpperCase() || 'REVIEWED';
      keep(design(d.id) ? list().map(x => (x.id === d.id ? d : x)) : [...list(), d]);
      app.prefs.reviewStamp = d.id; app.savePrefs();
      app.me.set({ ...(d.name && flat(v.name) ? { name: v.name } : {}), ...(d.firm ? { firm: v.firm } : {}) });
      app.job.set({ ...(d.job ? { number: v.number } : {}), ...(d.rev ? { rev: v.rev } : {}) });
      open(d.id);
    };
    const remove = () => {
      const i = list().findIndex(x => x.id === d.id), was = list()[i];
      keep(list().filter(x => x !== was));
      open();
      // Put back where it stood: others may have been made or changed by then.
      app.ui.toast(`${d0.title} is removed`, { label: 'Undo', go: () => { if (!design(d.id)) keep([...list().slice(0, i), was, ...list().slice(i)]); if (grown()) open(d.id); } });
    }, grown = () => app.ui.boxOpen() && !!document.querySelector('.rs-grid');
    paint(); fill();
    app.ui.openSheet(isNew ? 'New review stamp' : 'Change the stamp', [top,
      field('rs-title', 'What it says', d.title, 'e.g. REVIEWED', t => { d.title = t; paint(); }, { class: 'rs-caps', maxlength: '80' }), swatches(d.color, c => { d.color = c; paint(); }),
      h('div', { class: 'rs-ticks' }, tick('name', 'Name'), tick('date', 'Date'), tick('firm', 'Firm'), tick('job', 'Job number'), tick('rev', 'Revision'), tick('sign', 'Drawn signature')), extra,
      lines(d.note, t => { d.note = t; paint(); }),
      h('div', { class: 'row box-foot' }, button('Save', save, 'primary'), button('Cancel', () => open(isNew ? null : d0.id)), isNew || list().length < 2 ? null : button('Remove', remove, 'danger'))]);
    aboveKeyboard(top);
  }

  /** The words of one that is on the drawing. Its date stays that of the day it was placed. `typed`: what was typed there a moment ago. */
  function reword(m, typed = {}) {
    if (!ours(m)) return;
    const s = { ...m.rs, note: String(m.rs.note ?? ''), ...typed }, top = h('div', { class: 'rs-live' }), all = setOf(m).length, paint = () => top.replaceChildren(picture({ ...s, title: flat(s.title).toUpperCase() || 'REVIEWED' }, 300)), doc = app.doc;
    async function save(every) {
      const news = r => ({ ...r, title: flat(s.title).toUpperCase() || 'REVIEWED', rev: flat(s.rev), note: s.note.trim() });
      // On all of them it says from now on what it did not say before: the same question as when it is put there.
      if (every && news(m.rs).title !== m.rs.title) {
        const how = await sure(news(m.rs), all), now = app.doc === doc && app.getMarkup(m.id);
        if (!now) return;
        if (how !== 0 && how !== 1) { const { title, rev, note } = s; reword(now, { title: title.toUpperCase(), rev, note }); return; }
        every = !how;
      }
      const ids = (every ? setOf(m) : [m]).map(x => x.id), high = new Map();
      for (const it of ids.map(app.getMarkup).filter(Boolean)) { await assets.put(assetOf(news(it.rs))); high.set(it.page, (await app.viewer.pageInfo(it.page)).h); }
      if (app.doc !== doc) return;
      app.ui.closeSheet({ soft: true });
      const now = ids.map(app.getMarkup).filter(it => it && it.rs && high.has(it.page));
      if (!now.length) return;
      app.pushUndo();
      for (const it of now) {
        const r = news(it.rs), a = assetOf(r), hh = (a.h * it.rect.w) / a.w, { y, h: was } = it.rect;
        if (!every) delete r.set;                         // it says something else now: it is no longer one of them
        // It keeps its width and the edge of the sheet it hangs from; one that is turned its middle.
        relabel(it, r, it.rot ? y + (was - hh) / 2 : y + was / 2 > high.get(it.page) / 2 ? y + was - hh : y);
      }
      app.changed();
    }
    paint();
    app.ui.openSheet('Change the stamp', [top,
      field('rs-title', 'What it says', s.title, 'e.g. REVIEWED', t => { s.title = t; paint(); }, { class: 'rs-caps', maxlength: '80' }), field('rs-rev', 'Revision', s.rev, 'e.g. C', t => { s.rev = t; paint(); }),
      lines(s.note, t => { s.note = t; paint(); }), dated(s) ? h('p', { class: 'muted small' }, `Placed ${dated(s)}. The date stays.`) : null,
      h('div', { class: 'row box-foot' }, button(all < 2 ? 'Save' : app.look.phone ? `Save on ${allOf(all).replace(' sheets', '')}` : `Save on ${allOf(all)}`, () => save(all > 1), 'primary', all > 1 ? `Save on ${allOf(all)}` : null), all > 1 ? button('Only this one', () => save(false)) : null, button('Cancel', () => app.ui.closeSheet()))]);
    aboveKeyboard(top);
  }

  // ---- in the bar and in the Symbols panel ----------------------------------------------------------------------------------
  app.on('props', ({ m, actions, act }) => {
    if (!m || !m.rs || app.picked().length > 1) return;
    const n = setOf(m).length;
    if (n > 1) actions.unshift(act('pages', `On ${n} sheets`, () => about(app.getMarkup(m.id)))); else if (app.doc.pageCount > 1 && ours(m)) actions.unshift(act('pages', `Put on ${allOf(app.doc.pageCount)}`, () => everywhere(app.getMarkup(m.id))));
    if (ours(m)) actions.unshift(act('edit', 'Change the stamp', () => reword(app.getMarkup(m.id))));
  });
  const block = () => h('div', { class: 'kit-sign kit-review' }, h('button', { type: 'button', class: 'kit-signature', onclick: () => open() }, h('span', { class: 'sig-pic', html: icon('review', 20) }), h('span', {}, 'Review stamps')));

  app.reviewStamp = { ready: true, open, entry, entries, take, reword, everywhere, block, setOf, ours, anew };
}
