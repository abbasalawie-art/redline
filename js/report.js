// The markups list, counts, and the site report (Word, PDF or Excel).
import { icon } from './icons.js';
import { measureOf, fmtLength, fmtArea, MEASURE_TYPES, TEXT_TYPES, PIN_STATUS, statusOf, photosOf, pinColour } from './shapes.js';
import { docx, xlsx, DOCX_MIME, XLSX_MIME } from './office.js';
import { TOOL_NAME } from './tooldefs.js';
import { canvasBytes } from './assets.js';
import { isoOf } from './foreign.js';
import { today, dayOf, dayText, dateText as day } from './days.js';
import { anyTrades, tradeOf, dueOf, daysLate, tally, tradesFor, sameTrade } from './trades.js';
import { isReply } from './talk.js';
import { countWords, howCounted, openWords } from './counted.js';

const firstLine = s => String(s || '').split('\n')[0];
const oneLine = s => String(s || '').slice(0, 600).replace(/\s+/g, ' ').trim();
const restOf = s => String(s || '').split('\n').slice(1).join('\n').trim();
const NO_SCALE = 'no scale';                               // stands where a figure would, in the table, the panel and every report
const STATUS_ORDER = ['open', 'rejected', 'fixed'];        // what still needs doing comes first

/** What a colour is called: those of Revu are not the twelve that Redline draws in. '' for what is no colour. */
function colourName(hex) {
  if (!/^#[0-9a-f]{6}$/i.test(hex || '')) return '';
  const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255), most = Math.max(r, g, b), least = Math.min(r, g, b), d = most - least, light = (most + least) / 2;
  if (d < 0.12) return light < 0.2 ? 'Black' : light > 0.93 ? 'White' : 'Grey';
  const hue = 60 * (most === r ? ((g - b) / d + 6) % 6 : most === g ? (b - r) / d + 2 : (r - g) / d + 4);
  return hue < 15 || hue >= 345 ? 'Red' : hue < 42 ? (light < 0.36 ? 'Brown' : 'Orange') : hue < 70 ? 'Yellow' : hue < 165 ? 'Green' : hue < 197 ? 'Teal' : hue < 252 ? 'Blue' : hue < 315 ? 'Purple' : 'Pink';
}

function dataUrlBytes(url) {
  const bin = atob(url.split(',')[1]);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export function initReport(app) {
  const { h } = app.ui, assets = app.assets;
  let filter = 'all', who = 'all';
  const MANY = 200;                       // rows shown at first in one list: a set from Revu can hold thousands

  /** Read from the file, not drawn here. */
  const fromFile = m => !!app.revu.entryOf(m);
  const author = m => m.by || (fromFile(m) ? '' : app.me.name);
  const pageName = i => (app.sheets.named ? app.sheets.short(i) : `p ${i + 1}`);
  /** What to call a markup: its own subject if it was given one, else the tool that makes it. */
  const kindOf = m => m.subj || (m.type === 'arrow' && m.head === 'none' ? 'Line' : m.type === 'stamp' ? m.name || 'Symbol' : TOOL_NAME[m.type] || m.type);
  const wordsOf = m => (m.type === 'pin' ? m.note : m.text) || m.says || '';

  // ---- what the table (table.js) and the list in Excel say of a markup besides that ----
  const subjectOf = m => (m.type === 'pin' ? `${kindOf(m)} ${m.n}` : kindOf(m));
  /** Its words in one line: what is counted, the note of a pin and how many photos it has, the size of what is drawn to scale. */
  function commentOf(m) {
    const words = oneLine(wordsOf(m)), photos = m.type === 'pin' ? photosOf(m).length : 0;
    if (m.type === 'count') return words || oneLine(m.label);
    if (m.type === 'sketch') return words || measureOf(m).label;
    return [words, photos ? `${photos} photo${photos === 1 ? '' : 's'}` : ''].filter(Boolean).join(', ');
  }
  /** What it measures as a number: { value, unit, kind }, lengths before areas before counts. Null if it measures nothing, or its scale is not known. */
  function amountOf(m) {
    if (m.type === 'count') return { value: m.pts.length, unit: '', kind: 2 };
    if (!MEASURE_TYPES.has(m.type)) return null;
    const q = measureOf(m), area = m.type === 'area' || m.type === 'sketch', value = area ? q.area : q.length;
    return Number.isFinite(value) ? { value, unit: area ? 'm²' : 'm', kind: area ? 1 : 0 } : null;
  }
  function amountText(m) {
    if (m.type === 'count') return String(m.pts.length);
    return MEASURE_TYPES.has(m.type) ? measureRow(m)[m.type === 'sketch' ? 2 : 1] : '';
  }
  /**
   * What markups of one kind come to: { sum, missing, figure, note, text }. `missing` is how many have no scale and so are not in the
   * sum; the note says so. `sum` is null if none has one. Whatever shows a total takes it from here, so that none can leave one out
   * without a word.
   */
  function sumOf(list) {
    const known = list.map(amountOf).filter(Boolean), missing = list.length - known.length, sum = known.length ? known.reduce((n, a) => n + a.value, 0) : null;
    const figure = !known.length ? NO_SCALE : [fmtLength, fmtArea, String][known[0].kind](sum), note = known.length && missing ? `${missing} without scale` : '';
    return { sum, missing, figure, note, text: note ? `${figure}, ${note}` : figure };
  }
  /** What a count goes under. Without names, two kinds of thing are told apart by the colour of their ticks, as in the legend: added up they would be a number of nothing. */
  function countNames(list) {
    const hues = new Set(list.filter(m => m.type === 'count' && !m.label).map(m => colourName(m.color)));
    return m => m.label || (hues.size > 1 && colourName(m.color) ? `Counted, ${colourName(m.color).toLowerCase()}` : 'Counted');
  }
  /** The totals of a list of markups: lengths with runs, areas, and each thing that was counted by itself: [{ name, kind, of, ...sumOf }]. */
  function totalsOf(list) {
    const named = new Map(), nameOf = countNames(list);
    for (const m of list) if (m.type === 'count') { const name = nameOf(m); if (!named.has(name)) named.set(name, []); named.get(name).push(m); }
    const all = [['Length', 0, list.filter(m => m.type === 'dim' || m.type === 'path')], ['Area', 1, list.filter(m => m.type === 'area')], ...[...named].sort((a, b) => a[0].localeCompare(b[0])).map(([name, of]) => [name, 2, of])];
    return all.filter(([, , of]) => of.length).map(([name, kind, of]) => ({ name, kind, of, ...sumOf(of) })).map(t => { const note = t.kind === 2 ? openWords(t.of).join(', ') : ''; return note ? { ...t, note, text: `${t.figure}, ${note}` } : t; });          // what Redline counted and nobody has looked at
  }
  /** When it was made, or null: markups of version 0.6 do not say. */
  const madeAt = m => { const iso = isoOf(m.made); return iso ? new Date(iso) : null; };
  function colourOf(m) {
    const hex = (m.type === 'text' && m.textColor) || app.sharedValue(m, 'color'), name = colourName(hex);
    return { hex: name ? hex : '', name };
  }
  const layerNames = new WeakMap();       // PDF → { done, names }: a markup of Revu knows its layer only by a number
  function readLayers() {
    const pdf = app.doc && app.doc.pdf;
    if (!pdf) return Promise.resolve();
    let got = layerNames.get(pdf);
    if (!got) {
      got = { names: null };
      layerNames.set(pdf, got);
      got.done = Promise.resolve(app.layers.renderOptions(pdf).optionalContentConfigPromise || pdf.getOptionalContentConfig())
        .then(oc => { got.names = new Map([...oc].map(([id, g]) => [id, typeof g.name === 'string' ? g.name : ''])); })
        .catch(e => { got.names = new Map(); console.warn('layers of markups not read', e && e.message); })
        .then(() => { if (app.doc && app.doc.pdf === pdf) app.ui.refresh(); });
    }
    return got.done;
  }
  /** The layer Revu put it on, once that is read. */
  function layerOf(m) {
    if (!m.oc || !app.doc) return '';
    readLayers();
    const got = layerNames.get(app.doc.pdf);
    return (got && got.names && got.names.get(m.oc)) || '';
  }

  /**
   * A markup that was given a status. Somebody looked at it and decided: that belongs in the report, whether or not the markup
   * itself is in it. Left out is a status that came with the PDF, unless it was given on another device: under the name in
   * Settings, or as "Redline" where there was no name.
   */
  const judged = m => {
    if (!m.review) return false;
    const was = ((app.revu.entryOf(m) || {}).was || {}).review;
    return !was || was.state !== m.review.state || was.at !== m.review.at || (!!m.review.by && (m.review.by === 'Redline' || app.me.is(m.review.by)));
  };

  /** Everything on the drawing (or the part `keep` lets through), sorted into what the list and the report show. */
  function gather(keep = () => true) {
    const all = app.markups.filter(m => m.type !== 'legend' && keep(m)).sort((a, b) => a.page - b.page);
    const pins = all.filter(m => m.type === 'pin').sort((a, b) => a.n - b.n);
    const notes = all.filter(m => TEXT_TYPES.has(m.type) && (m.text || '').trim());
    const measures = all.filter(m => MEASURE_TYPES.has(m.type));
    const stamps = all.filter(m => (m.type === 'stamp' && !m.rs) || (m.type === 'ext' && m.why === 'a stamp'));       // those from Revu too, as in the legend; a review stamp is no symbol
    const tallies = all.filter(m => m.type === 'count');
    const rest = all.filter(m => (m.rs || !['pin', 'stamp', 'count'].includes(m.type)) && !MEASURE_TYPES.has(m.type) && !(TEXT_TYPES.has(m.type) && (m.text || '').trim()));
    // name → { total, pages: Map(page → n), kind, of: the markups }: placed symbols and things ticked off with the count tool
    const counts = new Map();
    const add = (name, kind, m, n) => {
      const key = `${kind}|${name}`, c = counts.get(key) || { name, kind, total: 0, pages: new Map(), of: [] };
      c.total += n; c.pages.set(m.page, (c.pages.get(m.page) || 0) + n); c.of.push(m);
      counts.set(key, c);
    };
    for (const m of stamps) add(m.type === 'ext' ? m.subj || 'Stamp' : m.name || 'Symbol', 'Symbol', m, 1);
    const countName = countNames(tallies);
    for (const m of tallies) add(countName(m), 'Counted', m, m.pts.length);
    const sorted = [...counts.values()].sort((a, b) => a.kind.localeCompare(b.kind) * -1 || a.name.localeCompare(b.name));
    const byStatus = Object.fromEntries(STATUS_ORDER.map(s => [s, pins.filter(m => statusOf(m) === s)]));
    return { all, pins, byStatus, notes, measures, stamps, tallies, rest, counts: sorted };
  }
  const pagesText = c => [...c.pages].sort((a, b) => a[0] - b[0]).map(([p, n]) => `p${p + 1}: ${n}`).join(', ');
  const measureRow = m => { const q = measureOf(m); return !Number.isFinite(q.area ?? q.length) ? [m.type === 'path' ? 'Run' : TOOL_NAME[m.type], NO_SCALE, ''] : m.type === 'sketch' ? ['To scale', q.label, `${(Math.round(q.area * 100) / 100)} m²`] : m.type === 'area' ? [TOOL_NAME.area, q.label, `${q.length.toFixed(2)} m round`] : [m.type === 'path' ? 'Run' : 'Length', q.label, '']; };
  const late = m => { const n = daysLate(m); return n ? `${n} ${n === 1 ? 'day' : 'days'} late` : ''; };
  const statusLine = m => [statusOf(m) === 'open' ? 'Open' : `${PIN_STATUS[statusOf(m)].label}${m.statusAt ? ` ${day(m.statusAt)}` : ''}`, tradeOf(m), dueOf(m) && `due ${dayText(dueOf(m))}`, late(m)].filter(Boolean).join(' · ');
  /** How things stand with each trade. None while no pin has a trade or a date: then the report is what it was before there were any. */
  const TRADES = ['Trade', 'To do', 'Overdue', 'Fixed'];
  const tradeRows = g => (!anyTrades(g.pins) ? [] : [...tradesFor(app.prefs.trades, g.pins), ''].map(t => [t || 'No trade', g.pins.filter(m => sameTrade(tradeOf(m), t))]).filter(([, of]) => of.length).map(([t, of]) => { const n = tally(of); return [t, n.todo, n.late, n.fixed]; }));

  // ---- the list -----------------------------------------------------------
  function open() {
    if (!app.doc) return;
    if (app.editing) app.commitEdit();
    app.tools.cancelPending();
    const theirs = app.markups.filter(fromFile).length;
    if (!theirs || theirs === app.markups.length) who = 'all';
    const g = gather(who === 'all' ? undefined : m => fromFile(m) === (who === 'file')), here = app.doc.pageIndex;
    const go = m => { app.ui.closeSheet({ soft: true }); app.reveal(m); };
    const row = (lead, main, m, extra) => h('button', { class: 'rowbtn', onclick: () => go(m) },
      lead, h('span', { class: 'row-main' }, main || h('i', {}, 'no note')), extra || null, app.revuPanel.chip(m), h('span', { class: 'row-p' }, pageName(m.page)));
    const tag = t => h('span', { class: 'row-n' }, t);
    /** The rows of one list, the first couple of hundred at once and the rest when asked for. */
    const rows = (list, make) => {
      const box = h('div', { class: 'rows' }, list.slice(0, MANY).map(make));
      if (list.length > MANY) box.append(h('button', { class: 'btn slim', onclick: e => { e.currentTarget.remove(); box.append(...list.slice(MANY).map(make)); } }, `Show the other ${list.length - MANY}`));
      return box;
    };
    const left = app.replies.ready ? app.replies.waiting().length : 0;
    const by = m => (fromFile(m) && author(m) ? h('span', { class: 'row-ic' }, author(m)) : null);
    const body = [];

    body.push(h('div', { class: 'row tight' },
      h('button', { class: 'btn slim', html: `${icon('doc', 20)}<span>Word report</span>`, onclick: () => build('docx') }),
      h('button', { class: 'btn slim', html: `${icon('doc', 20)}<span>PDF report</span>`, onclick: () => build('pdf') }),
      h('button', { class: 'btn slim', html: `${icon('pages', 20)}<span>Excel</span>`, onclick: () => build('xlsx') }),
      h('button', { class: 'btn slim', html: `${icon('edit', 20)}<span>Report details</span>`, onclick: () => details() })));

    if (left) body.push(h('div', { class: 'rp-next' }, h('span', {}, `${left} to answer`), h('button', { class: 'btn slim', html: `<span>Next one</span>${icon('right', 20)}`, 'aria-label': 'Next one to answer', onclick: () => { app.ui.closeSheet({ soft: true }); app.replies.next(); } })));
    if (theirs && theirs < app.markups.length) {
      const chip = (id, label, n) => h('button', { 'aria-pressed': String(who === id), onclick: () => { who = id; open(); } }, `${label} ${n}`);
      body.push(h('div', { class: 'seg wide' }, chip('all', 'All', app.markups.length), chip('here', 'Made here', app.markups.length - theirs), chip('file', 'From Revu', theirs)));
    }
    if (!g.all.length) body.push(h('div', { class: 'empty' }, 'Nothing marked on this drawing yet.'));

    if (g.counts.length) {
      const t = h('table', { class: 'counts' }, h('tr', {}, h('th', {}, 'Count'), h('th', {}, 'This page'), h('th', {}, 'Whole drawing')));
      for (const c of g.counts) t.append(h('tr', {}, h('td', {}, c.name, c.kind === 'Counted' ? h('span', { class: 'muted' }, `  · ${['counted', ...openWords(c.of)].join(', ')}`) : null), h('td', {}, String(c.pages.get(here) || 0)), h('td', {}, String(c.total))));
      if (g.stamps.length) t.append(h('tr', { class: 'sum' }, h('td', {}, 'All symbols placed'), h('td', {}, String(g.stamps.filter(m => m.page === here).length)), h('td', {}, String(g.stamps.length))));
      body.push(h('h3', {}, 'Counts'), t);
    }
    if (g.pins.length) {
      if (filter !== 'all' && !g.byStatus[filter].length) filter = 'all';
      const shown = filter === 'all' ? g.pins : g.byStatus[filter];
      const chip = (id, label, n) => h('button', { 'aria-pressed': String(filter === id), onclick: () => { filter = id; open(); } }, `${label} ${n}`);
      body.push(h('h3', {}, `Pins · ${g.pins.length}`),
        h('div', { class: 'seg wide' }, chip('all', 'All', g.pins.length), ...STATUS_ORDER.map(s => chip(s, PIN_STATUS[s].label, g.byStatus[s].length))),
        rows(shown, m => row(
          h('span', { class: 'row-n pin-dot', style: `--c:${pinColour(m)}` }, String(m.n)), firstLine(m.note), m,
          h('span', { class: 'row-ic' }, statusOf(m) === 'open' ? '' : PIN_STATUS[statusOf(m)].label, photosOf(m).length ? h('span', { html: icon('camera', 18) }) : null))));
    }
    if (g.measures.length) {
      body.push(h('h3', {}, `Measurements · ${g.measures.length}`), rows(g.measures, m => { const r = measureRow(m); return row(tag(m.subj || r[0]), `${r[1]}${r[2] ? ` · ${r[2]}` : ''}`, m, by(m)); }));
    }
    if (g.notes.length) {
      body.push(h('h3', {}, `Notes · ${g.notes.length}`), rows(g.notes, m => row(tag(kindOf(m)), oneLine(m.text), m, by(m))));
    }
    if (g.rest.length) {
      body.push(h('h3', {}, `Other markups · ${g.rest.length}`), rows(g.rest, m => row(tag(kindOf(m)), oneLine(wordsOf(m)) || ' ', m, by(m))));
    }
    app.ui.openSheet('Markups', body, { wide: true });
  }

  // ---- what goes at the top of a report -------------------------------------
  /** `back`: where Done leads to, for whoever asks from another box. Else it is the list of markups. */
  function details(back) {
    const { doc } = app, r = app.prefs.report, job = app.job.now;
    const field = (id, label, value, placeholder) => {
      const input = h('input', { type: 'text', id, value: value || '', placeholder: placeholder || '' });
      return [h('div', { class: 'field' }, h('label', { for: id }, label), input), input];
    };
    const [fTitle, title] = field('rep-title', 'Report title', r.title, 'Site report');
    const [fJob, jobNo] = field('rep-job', 'Job number', job.number, 'e.g. 2411');
    const [fAddr, addr] = field('rep-addr', 'Site address or project', job.address, 'e.g. 45 Example St, Sydney');
    const [fBy, by] = field('rep-by', 'Prepared by', app.me.name, 'Your name');
    const [fCo, co] = field('rep-co', 'Company', r.company, '');
    const logoBox = h('div', { class: 'logo-box' });
    const pick = h('input', { type: 'file', accept: 'image/*', hidden: true });
    const paintLogo = () => {
      logoBox.textContent = '';
      logoBox.append(r.logo ? h('img', { src: r.logo, alt: 'Logo' }) : h('span', { class: 'muted' }, 'No logo'),
        h('button', { class: 'btn slim', onclick: () => pick.click() }, r.logo ? 'Change logo' : 'Choose logo'),
        r.logo ? h('button', { class: 'btn slim danger', onclick: () => { r.logo = null; app.savePrefs(); paintLogo(); } }, 'Remove') : '', pick);
    };
    pick.addEventListener('change', async e => {
      const f = e.target.files[0];
      e.target.value = '';
      if (!f) return;
      try {
        // Kept small: it is stored with the settings and goes into every report.
        const bmp = await createImageBitmap(f), s = Math.min(1, 600 / Math.max(bmp.width, bmp.height));
        const c = document.createElement('canvas');
        c.width = Math.max(1, Math.round(bmp.width * s)); c.height = Math.max(1, Math.round(bmp.height * s));
        c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
        Object.assign(r, { logo: c.toDataURL('image/png'), logoW: c.width, logoH: c.height });
        app.savePrefs();
        paintLogo();
      } catch (err) { console.error(err); app.ui.toast('That picture would not open'); }
    });
    paintLogo();
    const save = () => {
      r.title = title.value.trim() || 'Site report';
      app.savePrefs();
      app.me.set({ name: by.value, firm: co.value });
      if (app.doc === doc) app.job.set({ number: jobNo.value, address: addr.value });
    };
    // A number that is known brings its site: shown at once, so that one sees what will be on the report.
    jobNo.addEventListener('change', () => { if (app.doc !== doc || addr.value.trim()) return; app.job.set({ number: jobNo.value, address: '' }); addr.value = app.job.now.address; });
    app.ui.openSheet('Report details', [
      h('p', { class: 'muted' }, 'These go at the top of the site report. Job number and address are kept with this drawing; the rest is the same for every report.'),
      fTitle, app.job.chips(got => { jobNo.value = got.number; addr.value = got.address; }, () => ({ number: jobNo.value, address: addr.value })), fJob, fAddr, fBy, fCo, h('div', { class: 'field' }, h('label', {}, 'Logo'), logoBox),
      h('div', { class: 'row' }, h('button', { class: 'btn primary', onclick: () => { save(); if (typeof back === 'function') back(); else open(); } }, 'Done')),
    ], { onClose: save });
  }

  // ---- pictures for the report -------------------------------------------
  /** A picture of the drawing around a pin, with every markup on it. */
  async function snapshot(pdf, m, keep) {
    const info = await app.viewer.pageInfo(m.page);
    const w = Math.min(info.w, 320 * info.k), hh = Math.min(info.h, w * 0.62);
    const r = { x: Math.max(0, Math.min(info.w - w, m.p.x - w / 2)), y: Math.max(0, Math.min(info.h - hh, m.p.y - hh / 2)), w, h: hh };
    const canvas = await app.viewer.renderRegion(m.page, r, 820 / w, { background: '#ffffff', source: pdf, keep });
    const { width, height } = canvas;
    try { return { bytes: await canvasBytes(canvas, 'image/jpeg', 0.82), mime: 'image/jpeg', w: width, h: height }; }
    finally { canvas.width = canvas.height = 0; }          // a report can have a hundred of them
  }

  /** `keep`: only these markups, for the list in Excel; the site report chooses by itself. */
  async function build(kind, { keep } = {}) {
    app.ui.closeSheet({ soft: true });
    if (!(await app.drafts.settle('export'))) return;
    app.ui.busy('Building report…');
    try {
      // The site report is about what was found on site: markups that came with the file, still as they were, stay out of it.
      const g = gather(kind === 'xlsx' ? keep : m => !app.revu.isGhost(m)), r = app.prefs.report, job = app.doc.job;
      // But how many there are of a thing is how many are on the drawing, as in the list and the legend: once one is in the report, all are counted.
      if (!(kind === 'xlsx' && keep)) g.counts = gather().counts.filter(c => g.counts.some(x => x.kind === c.kind && x.name === c.name));
      g.stamps = g.counts.filter(c => c.kind === 'Symbol').flatMap(c => c.of);
      // What was talked about stands in a list of its own, with every answer, and then not again among the notes or the statuses. Also what came with the file.
      g.talks = kind === 'xlsx' ? [] : app.markups.filter(m => m.type !== 'pin' && app.replies.count(m) > 0).sort((a, b) => a.page - b.page);
      if (g.talks.length) g.notes = g.notes.filter(m => !g.talks.includes(m));
      g.judged = kind === 'xlsx' ? [] : app.markups.filter(m => judged(m) && !g.notes.includes(m) && !g.talks.includes(m)).sort((a, b) => a.page - b.page);       // notes have it with their words
      const told = new Set([...g.judged, ...g.talks, ...g.counts.flatMap(c => c.of)]), left = kind === 'xlsx' ? 0 : app.markups.filter(m => app.revu.isGhost(m) && !told.has(m)).length;
      const drawing = app.doc.name.replace(/\.pdf$/i, '');
      if (kind === 'xlsx' && g.all.some(m => m.oc)) await readLayers();
      const when = dayText(today());
      await assets.load(g.pins.flatMap(photosOf));
      const snaps = new Map();
      if (kind !== 'xlsx' && g.pins.length) {
        const pdf = await app.loadPdfjs(await app.buildPdf({ flatten: true, photoPages: false }));
        const by = [...g.pins].sort((a, b) => a.page - b.page);         // sheet by sheet, so that each is read once
        try { for (const [i, m] of by.entries()) snaps.set(m.id, await snapshot(pdf, m, !!by[i + 1] && by[i + 1].page === m.page)); } finally { app.closePdf(pdf); }
      }
      const photos = g.pins.reduce((n, m) => n + photosOf(m).filter(id => assets.get(id)).length, 0);
      const plural = (n, w) => `${n} ${n === 1 ? w : `${w}s`}`;
      const talks = kind === 'xlsx' ? g.all.filter(m => m.type !== 'pin' && app.replies.count(m) > 0).length : g.talks.length, waits = (kind === 'xlsx' ? g.all : app.markups).filter(app.replies.waits).length, ticked = g.counts.filter(c => c.kind === 'Counted').flatMap(c => c.of);
      const summary = [
        g.pins.length ? `${plural(g.pins.length, 'pin')} (${STATUS_ORDER.filter(s => g.byStatus[s].length).map(s => `${g.byStatus[s].length} ${PIN_STATUS[s].label.toLowerCase()}`).join(', ')})` : '0 pins',
        plural(photos, 'photo'), plural(g.stamps.length, 'symbol'), ...(ticked.length ? [[`${ticked.reduce((n, m) => n + m.pts.length, 0)} counted`, ...openWords(ticked)].join(', ')] : []), plural(g.measures.length, 'measurement'),
        ...(g.judged.length ? [`${plural(g.judged.length, 'markup')}${allTheirs(g) ? ' from the PDF' : ''} given a status`] : []),
        ...(talks ? [`${plural(talks, 'comment')} with replies`] : []), ...(waits ? [`${waits} still to answer`] : []),
      ].join(' · ') + (left ? `. ${plural(left, 'markup')} that came with the PDF ${left === 1 ? 'is' : 'are'} not in this report. Excel lists them.` : '');
      const head = [
        ['Drawing', drawing], ['Job number', job.number], ['Site', job.address], ['Date', when], ['Prepared by', app.me.name], ['Company', app.me.firm],
      ].filter(x => x[1]);
      const logo = r.logo ? { bytes: dataUrlBytes(r.logo), mime: 'image/png', w: r.logoW || 300, h: r.logoH || 100 } : null;
      const data = { g, title: r.title || 'Site report', head, logo, snaps, summary };
      let bytes, mime, ext;
      if (kind === 'docx') { bytes = word(data); mime = DOCX_MIME; ext = 'docx'; }
      else if (kind === 'xlsx') { bytes = excel(data); mime = XLSX_MIME; ext = 'xlsx'; }
      else { bytes = await pdfReport(data); mime = 'application/pdf'; ext = 'pdf'; }
      app.ui.busy(null);
      app.ui.deliver(bytes, app.exportName('report', ext), mime, summary);
    } catch (e) {
      console.error(e);
      app.ui.busy(null);
      app.ui.alert('The report did not build', String((e && e.message) || e));
    }
  }

  const howOf = c => (c.kind === 'Counted' ? howCounted(c.of) : 'Symbol placed');
  const countRows = g => g.counts.map(c => [c.name, howOf(c), c.total, pagesText(c)]);
  const pageCell = i => (app.sheets.named ? app.sheets.short(i) : i + 1);
  /** What it says of itself, or how big it is. */
  const saysOf = m => wordsOf(m) || (MEASURE_TYPES.has(m.type) ? measureRow(m)[1] : '');
  const measureRows = g => g.measures.map(m => { const r = measureRow(m); return [r[0], `${r[1]}${r[2] ? ` (${r[2]})` : ''}`, pageCell(m.page)]; });
  /** Under the measurements: what they come to, where there is more than one of a kind. */
  const totalRows = g => totalsOf(g.measures).filter(t => t.of.length > 1).map(t => [`Total ${t.name.toLowerCase()}`, t.text, '']);
  const noteRows = g => g.notes.map(m => [pageCell(m.page), `${kindOf(m)}${m.review ? ` (${m.review.state})` : ''}`, m.text]);
  const judgedRows = g => g.judged.map(m => [pageCell(m.page), kindOf(m), saysOf(m), m.review.state, [m.review.by, m.review.at ? day(m.review.at) : ''].filter(Boolean).join(', ')]);
  const allTheirs = g => g.judged.every(m => !(app.revu.entryOf(m) || { own: true }).own);
  const judgedTitle = g => (allTheirs(g) ? 'Status of markups that came with the PDF' : 'Status of markups');
  const JUDGED = ['Page', 'Markup', 'Words', 'Status', 'Set by'];

  // ---- what was said, for the reports (talk.js) ----
  const lineOf = n => `${[n.by || 'No name', day(n.made || n.at)].filter(Boolean).join(', ')}: ${n.state ? (n.state === 'None' ? 'status taken off' : n.state) : n.text}`;
  const talkText = m => app.replies.talk(m).map(lineOf).join('\n');
  const TALK = ['Page', 'Comment', 'Replies', 'Status'], stateOf = m => (m.review && m.review.state !== 'None' ? m.review.state : '');
  const talkRows = g => g.talks.map(m => [pageCell(m.page), `${saysOf(m) || kindOf(m)}\n${[author(m) || 'No name', day(isoOf(m.made))].filter(Boolean).join(', ')}`, talkText(m), stateOf(m) || (app.replies.waits(m) ? 'To answer' : '')]);
  /** Every remark and every conversation, a row for each: the list that goes back to whoever looked through the drawings. */
  const REGISTER = ['No', 'Page', 'Comment', 'By', 'Date', 'Last reply', 'By', 'Date', 'Status', 'Open', 'All of it'];
  const dated = at => { const d = dayOf(at); return d ? { day: d } : ''; }, clip = s => (s.length > 32000 ? `${s.slice(0, 32000)}…` : s);          // a cell in Excel holds no more
  const register = g => g.all.filter(m => app.replies.count(m) > 0 || app.replies.waits(m) || (fromFile(m) && m.type !== 'pin' && stateOf(m))).map((m, i) => {
    const said = app.replies.talk(m).filter(isReply), last = said[said.length - 1], pin = m.type === 'pin';
    return [i + 1, pageCell(m.page), clip(`${pin ? `Pin ${m.n}. ` : ''}${saysOf(m) || (pin ? 'No note' : kindOf(m))}`), author(m), dated(isoOf(m.made)), last ? clip(last.text) : '', last ? last.by || 'No name' : '', last ? dated(last.made || last.at) : '', pin ? PIN_STATUS[statusOf(m)].label : stateOf(m), app.replies.waits(m) ? 'To answer' : '', said.length > 1 ? clip(talkText(m)) : ''];
  });
  const picsOf = (m, snaps) => [snaps.get(m.id), ...photosOf(m).map(id => assets.get(id))].filter(Boolean);

  // ---- Word ---------------------------------------------------------------
  function word({ g, title, head, logo, snaps, summary }) {
    const b = [];
    if (logo) b.push({ img: logo, width: Math.min(5, (2.2 * logo.w) / logo.h) });
    b.push({ h: title, level: 0 }, { table: head.map(([k, v]) => [{ p: k, muted: true }, v]), widths: [3.5, 13] }, { p: summary });
    const trades = tradeRows(g);
    if (trades.length) b.push({ h: 'By trade', level: 1 }, { table: [TRADES, ...trades], header: true, widths: [8.5, 2.6, 2.6, 2.8] });
    for (const s of STATUS_ORDER) {
      const list = g.byStatus[s];
      if (!list.length) continue;
      b.push({ h: `${PIN_STATUS[s].label} · ${list.length}`, level: 1 });
      for (const m of list) {
        b.push({ h: `${m.n}. ${firstLine(m.note) || 'No note'}`, level: 2 });
        b.push({ p: `${app.sheets.nameOf(m.page)} · ${statusLine(m)}${restOf(m.note) ? `\n${restOf(m.note)}` : ''}`, muted: !restOf(m.note) });
        if (app.replies.count(m)) b.push({ p: talkText(m) });
        const pics = picsOf(m, snaps);
        for (let i = 0; i < pics.length; i += 2) {
          const pair = pics.slice(i, i + 2).map(p => ({ img: p, width: p.w >= p.h ? 8 : 5.2 }));
          b.push(pair.length === 2 ? { table: [pair], widths: [8.4, 8.4] } : { img: pair[0].img, width: 9 });
        }
      }
    }
    if (g.counts.length) b.push({ h: 'Counts', level: 1 }, { table: [['Item', 'How', 'Count', 'Where'], ...countRows(g)], header: true, widths: [6.5, 4, 2, 4] });
    if (g.measures.length) b.push({ h: 'Measurements', level: 1 }, { table: [['Type', 'Value', 'Page'], ...measureRows(g), ...totalRows(g)], header: true, widths: [5, 9, 2.5] });
    if (g.notes.length) b.push({ h: 'Notes on the drawing', level: 1 }, { table: [['Page', 'Markup', 'Note'], ...noteRows(g)], header: true, widths: [2, 3, 11.5] });
    if (g.talks.length) b.push({ h: 'Comments and replies', level: 1 }, { table: [TALK, ...talkRows(g)], header: true, widths: [2, 5.5, 6.7, 2.3] });
    if (g.judged.length) b.push({ h: judgedTitle(g), level: 1 }, { table: [JUDGED, ...judgedRows(g)], header: true, widths: [2, 3, 6, 2.3, 3.2] });
    return docx(b, { title, author: app.me.name || 'Redline' });
  }

  // ---- Excel --------------------------------------------------------------
  /** Measured, its unit, the date in a form that sorts, the colour and the layer. */
  function moreCells(m) {
    const a = amountOf(m), d = madeAt(m), p = n => String(n).padStart(2, '0');
    return [a ? Math.round(a.value * 1000) / 1000 : MEASURE_TYPES.has(m.type) ? NO_SCALE : '', a ? a.unit : '', d ? `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}` : '', colourOf(m).name, layerOf(m)];
  }
  function excel({ g, head }) {
    const pages = [...new Set([...g.stamps, ...g.tallies].map(m => m.page))].sort((a, b) => a - b);
    const r3 = v => Math.round(v * 1000) / 1000, sums = totalsOf(g.all).map(t => [['Lengths, m', 'Areas, m²', t.of.some(m => m.label) ? `Counted, ${t.name}` : t.name][t.kind], t.sum === null ? NO_SCALE : r3(t.sum), t.note]);
    // Whose a pin is and when it is due, and what was said: only where there is any of it, else the file is as it always was.
    const whose = anyTrades(g.pins), said = register(g);
    return xlsx([
      { name: 'Pins', widths: [6, 14, 14, 6, 60, 8, ...(whose ? [18, 12, 10] : [])], rows: [['No', 'Status', 'Status date', 'Page', 'Note', 'Photos', ...(whose ? ['Trade', 'Due', 'Days late'] : [])], ...g.pins.map(m => [m.n, PIN_STATUS[statusOf(m)].label, m.statusAt && statusOf(m) !== 'open' ? day(m.statusAt) : '', pageCell(m.page), m.note || '', photosOf(m).length,
        ...(whose ? [tradeOf(m), dueOf(m) ? { day: dueOf(m) } : '', daysLate(m) || ''] : [])])] },
      { name: 'Counts', widths: [36, 22, 8, ...pages.map(() => 9)], rows: [['Item', 'How', 'Total', ...pages.map(p => app.sheets.nameOf(p))], ...g.counts.map(c => [c.name, howOf(c), c.total, ...pages.map(p => c.pages.get(p) || 0)])] },
      { name: 'Measurements', widths: [12, 12, 8, 14, 18, 12], rows: [['Type', 'Value', 'Unit', 'Perimeter (m)', 'Size', 'Page'], ...g.measures.map(m => {
        const q = measureOf(m), p = pageCell(m.page);
        if (!amountOf(m)) return [m.subj || measureRow(m)[0], NO_SCALE, '', '', '', p];
        if (m.type === 'area') return [m.subj || 'Area', r3(q.area), 'm²', r3(q.length), '', p];
        if (m.type === 'sketch') return [m.subj || 'To scale', r3(q.area), 'm²', r3(q.length), q.label, p];
        return [m.subj || (m.type === 'path' ? 'Run' : 'Length'), r3(q.length), 'm', '', '', p];
      })] },
      { name: 'Notes', widths: [6, 12, 80], rows: [['Page', 'Markup', 'Note'], ...noteRows(g)] },
      ...(said.length ? [{ name: 'Comments', widths: [5, 12, 50, 18, 12, 50, 18, 12, 11, 11, 60], wrap: true, rows: [REGISTER, ...said] }] : []),
      // One line for every markup, so a set marked up in Revu can be sorted and filtered here.
      { name: 'All markups', widths: [12, 22, 60, 20, 14, 12, 12, 6, 17, 10, 20], rows: [['Page', 'Markup', 'Words', 'Author', 'Status', 'From', 'Measured', 'Unit', 'Date', 'Colour', 'Layer'], ...g.all.map(m => [pageCell(m.page), kindOf(m), m.type === 'count' ? countWords(m) || commentOf(m) : saysOf(m), author(m), m.review ? m.review.state : m.type === 'pin' ? PIN_STATUS[statusOf(m)].label : '', fromFile(m) ? 'The PDF' : 'Redline', ...moreCells(m)])] },
      { name: 'Details', widths: [30, 60, 18], rows: [['Detail', 'Value'], ...head, ...sums] },
    ]);
  }

  // ---- PDF ----------------------------------------------------------------
  async function pdfReport({ g, title, head, logo, snaps, summary }) {
    const { PDFLib, font } = app;
    const pdf = await PDFLib.PDFDocument.create();
    const reg = await pdf.embedFont(PDFLib.StandardFonts.Helvetica), bold = await pdf.embedFont(PDFLib.StandardFonts.HelveticaBold);
    const W = 595.28, H = 841.89, M = 42, ink = PDFLib.rgb(0.08, 0.09, 0.11), grey = PDFLib.rgb(0.4, 0.44, 0.5), line = PDFLib.rgb(0.8, 0.82, 0.85);
    let page = pdf.addPage([W, H]), y = H - M;
    const room = need => { if (y - need < M) { page = pdf.addPage([W, H]); y = H - M; } };
    const wrapWith = (f, text, size, width) => {
      const out = [];
      for (const para of font.clean(text).split('\n')) {
        let cur = '';
        for (const wd of para.split(' ')) {
          const cand = cur ? `${cur} ${wd}` : wd;
          if (f.widthOfTextAtSize(cand, size) <= width || !cur) cur = cand; else { out.push(cur); cur = wd; }
        }
        out.push(cur);
      }
      return out;
    };
    const text = (s, { size = 10.5, f = reg, color = ink, x = M, width = W - 2 * M, gap = 4 } = {}) => {
      for (const ln of wrapWith(f, s, size, width)) { room(size * 1.3); y -= size * 1.25; if (ln) page.drawText(ln, { x, y, size, font: f, color }); }
      y -= gap;
    };
    const heading = (s, size) => { room(size * 3); y -= size * 0.7; text(s, { size, f: bold, gap: 5 }); };
    const table = (rows, widths, header = true) => {
      const total = widths.reduce((a, b) => a + b, 0), ws = widths.map(w => (w / total) * (W - 2 * M));
      rows.forEach((r, ri) => {
        const f = header && ri === 0 ? bold : reg, cells = r.map((c, ci) => wrapWith(f, String(c ?? ''), 9.5, ws[ci] - 8));
        const hh = Math.max(...cells.map(c => c.length)) * 12 + 6;
        room(hh);
        if (header && ri === 0) page.drawRectangle({ x: M, y: y - hh, width: W - 2 * M, height: hh, color: PDFLib.rgb(0.93, 0.945, 0.96) });
        let cx = M;
        cells.forEach((lines, ci) => { lines.forEach((ln, k) => { if (ln) page.drawText(ln, { x: cx + 4, y: y - 13 - k * 12, size: 9.5, font: f, color: ink }); }); cx += ws[ci]; });
        y -= hh;
        page.drawLine({ start: { x: M, y }, end: { x: W - M, y }, thickness: 0.5, color: line });
      });
      y -= 10;
    };
    const cache = new Map();
    const embed = async im => { if (!cache.has(im)) cache.set(im, await (im.mime === 'image/png' ? pdf.embedPng(im.bytes) : pdf.embedJpg(im.bytes))); return cache.get(im); };

    let under = y;                       // the table is as wide as the page, so it starts below the logo
    if (logo) {
      const lh = Math.min(54, (150 * logo.h) / logo.w), lw = (lh * logo.w) / logo.h;
      page.drawImage(await embed(logo), { x: W - M - lw, y: H - M - lh, width: lw, height: lh });
      under -= lh + 6;
    }
    text(title, { size: 24, f: bold, gap: 6, width: W - 2 * M - 170 });
    y = Math.min(y, under);
    table(head, [3, 13], false);
    text(summary, { gap: 8 });
    const trades = tradeRows(g);
    if (trades.length) { heading('By trade', 15); table([TRADES, ...trades], [8, 2, 2, 2]); }

    const colW = (W - 2 * M - 12) / 2;
    const hOf = p => Math.min((colW * p.h) / p.w, 260);
    const firstBlock = m => { const pics = picsOf(m, snaps); return 44 + (pics.length ? Math.max(...pics.slice(0, 2).map(hOf)) : 0); };
    for (const s of STATUS_ORDER) {
      const list = g.byStatus[s];
      if (!list.length) continue;
      room(50 + firstBlock(list[0]));                     // a heading never sits alone at the foot of a page
      heading(`${PIN_STATUS[s].label} · ${list.length}`, 15);
      for (const m of list) {
        const pics = picsOf(m, snaps);
        room(firstBlock(m));
        text(`${m.n}. ${firstLine(m.note) || 'No note'}`, { size: 12, f: bold, gap: 1 });
        if (restOf(m.note)) text(restOf(m.note), { gap: 1 });
        text(`${app.sheets.nameOf(m.page)} · ${statusLine(m)}`, { size: 9.5, color: grey, gap: 5 });
        if (app.replies.count(m)) text(talkText(m), { size: 9.5, gap: 5 });
        for (let i = 0; i < pics.length; i += 2) {
          const pair = pics.slice(i, i + 2), rowH = Math.max(...pair.map(hOf));
          room(rowH + 10);
          for (let k = 0; k < pair.length; k++) {
            const p = pair[k], ph = hOf(p), pw = Math.min(colW, (ph * p.w) / p.h);
            page.drawImage(await embed(p), { x: M + k * (colW + 12), y: y - ph, width: pw, height: ph });
          }
          y -= rowH + 10;
        }
        y -= 4;
      }
    }
    if (g.counts.length) { heading('Counts', 15); table([['Item', 'How', 'Count', 'Where'], ...countRows(g)], [7, 4.5, 2, 4]); }
    if (g.measures.length) { heading('Measurements', 15); table([['Type', 'Value', 'Page'], ...measureRows(g), ...totalRows(g)], [4, 9, 2]); }
    if (g.notes.length) { heading('Notes on the drawing', 15); table([['Page', 'Markup', 'Note'], ...noteRows(g)], [1.5, 3, 12]); }
    if (g.talks.length) { heading('Comments and replies', 15); table([TALK, ...talkRows(g)], [1.5, 5.5, 6.8, 2.2]); }
    if (g.judged.length) { heading(judgedTitle(g), 15); table([JUDGED, ...judgedRows(g)], [1.5, 3, 6.5, 2.3, 3.2]); }
    return pdf.save();
  }

  app.report = { open, gather, details, build, kindOf, wordsOf, authorOf: author, measureRow, fromFile, subjectOf, commentOf, amountOf, amountText, sumOf, totalsOf, madeAt, colourOf, layerOf };
}
