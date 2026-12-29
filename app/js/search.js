// The words on the pages: finding them, covering and retyping them, and copying them out to Word.
import { icon } from './icons.js';
import { el } from './render-svg.js';
import { textPad, madeNow } from './shapes.js';
import { LINE_HEIGHT, ASCENT } from './text.js';
import { clamp } from './geometry.js';
import { newId } from './tools.js';
import { docx, DOCX_MIME } from './office.js';
import { findField, count, walk } from './panel-parts.js';

const MANY = 300;               // matches listed at a time

const r2 = n => Math.round(n * 100) / 100;

/**
 * AutoCAD draws lettering in its own (SHX) fonts as plain lines, and leaves the words beside it in a hidden note with
 * a box round them. Gives those words the same shape as typed text, or null for any other annotation.
 */
export function shxItem(a, vp) {
  if (a.subtype !== 'Square' || !a.titleObj || a.titleObj.str !== 'AutoCAD SHX Text' || !Array.isArray(a.rect)) return null;
  const str = ((a.contentsObj && a.contentsObj.str) || '').replace(/\s+/g, ' ').trim();
  if (!str) return null;
  const t = vp.transform, at = (x, y) => [t[0] * x + t[2] * y + t[4], t[1] * x + t[3] * y + t[5]];
  const [ax, ay] = at(a.rect[0], a.rect[1]), [bx, by] = at(a.rect[2], a.rect[3]);
  const x = Math.min(ax, bx), y = Math.min(ay, by), w = Math.abs(bx - ax), ht = Math.abs(by - ay);
  if (!(w > 0) || !(ht > 0)) return null;
  // The note does not say which way the words run. Taller than it is wide, with more than one letter: they run up the page.
  if (str.length > 1 && ht > w * 1.2) { const size = w / 1.1; return { str, x: x + w - 0.24 * size, base: y + ht, w: ht, size, ang: -Math.PI / 2 }; }
  const size = ht / 1.1;
  return { str, x, base: y + ht - 0.24 * size, w, size, ang: 0 };
}

export function initSearch(app) {
  const { h } = app.ui, { pdfjs } = app;
  let cache = new Map();          // page index → [{ str, x, base, w, size, ang }] in page view units
  let results = [], at = -1, query = '';

  const bar = h('div', { id: 'findbar', class: 'stage-ui', hidden: true });
  app.el.stage.append(bar);

  // `query` is what the matches are of, `word` what was typed last: that stays in the field when another drawing comes up.
  let word = '', turn = 0;
  function reset() { cache = new Map(); results = []; at = -1; query = ''; turn++; bar.hidden = true; app.el.found.textContent = ''; }

  async function itemsOf(i) {
    if (cache.has(i)) return cache.get(i);
    const doc = app.doc, list = [];
    const page = await doc.pdf.getPage(i + 1);
    const vp = page.getViewport({ scale: 1 });
    const tc = await page.getTextContent();
    for (const it of tc.items) {
      if (!it.str || !it.str.trim()) continue;
      const t = pdfjs.Util.transform(vp.transform, it.transform);
      list.push({ str: it.str, x: t[4], base: t[5], w: it.width, size: Math.hypot(t[2], t[3]) || it.height || 10, ang: Math.atan2(t[1], t[0]) });
    }
    for (const a of await app.annotsOf(i, doc.pdf)) { const it = shxItem(a, vp); if (it) list.push(it); }
    if (app.doc === doc) cache.set(i, list);
    return list;
  }

  /** Corners of the part of a text item between fractions a and b of its length. */
  function quad(it, a, b) {
    const ux = Math.cos(it.ang), uy = Math.sin(it.ang), nx = uy, ny = -ux;       // n points up from the baseline
    const pt = (s, v) => [it.x + ux * s * it.w + nx * v * it.size, it.base + uy * s * it.w + ny * v * it.size];
    return [pt(a, -0.24), pt(b, -0.24), pt(b, 0.86), pt(a, 0.86)];
  }

  // ---- find ---------------------------------------------------------------
  /** Every place the words stand, sheet by sheet, on each from top to bottom. `stale()` is asked after every sheet: then it is no longer wanted. */
  async function find(q, onProgress, stale = () => false) {
    const doc = app.doc, needle = q.trim().toLowerCase();
    const out = [];
    if (needle) {
      for (let i = 0; i < doc.pageCount; i++) {
        const items = await itemsOf(i), here = [];
        if (app.doc !== doc || stale()) return null;
        items.forEach((it, k) => {
          const s = it.str.toLowerCase();
          for (let from = 0, idx; (idx = s.indexOf(needle, from)) >= 0; from = idx + needle.length) {
            here.push({ page: i, item: k, a: idx / s.length, b: (idx + needle.length) / s.length, text: it.str, y: Math.round(it.base / 12), x: it.x });
          }
        });
        out.push(...here.sort((m, n) => m.y - n.y || m.x - n.x || m.a - n.a));
        if (onProgress && i % 4 === 3) onProgress(i + 1, doc.pageCount);
      }
    }
    return out;
  }

  function render() {
    const g = app.el.found;
    g.textContent = '';
    if (!app.doc || !results.length) return;
    const list = cache.get(app.doc.pageIndex);
    if (!list) return;
    results.forEach((r, i) => {
      if (r.page !== app.doc.pageIndex) return;
      const q = quad(list[r.item], r.a, r.b);
      g.appendChild(el('path', { d: `M${q.map(p => `${r2(p[0])} ${r2(p[1])}`).join('L')}Z`, class: i === at ? 'found now' : 'found' }));
    });
  }

  function paintBar() {
    bar.hidden = !results.length;
    app.ui.redraw(bar, () => bar.replaceChildren(...(!results.length ? [] : [
      h('button', { class: 'tb icon', 'aria-label': 'Previous match', title: 'Previous match   Shift+F3', html: icon('prev'), onclick: () => step(-1) }),
      h('button', { class: 'findbar-label', onclick: () => open() }, at < 0 ? `“${query}”  ${count(results.length, 'match', 'matches')}` : `“${query}”  ${at + 1} of ${results.length}`),
      h('button', { class: 'tb icon', 'aria-label': 'Next match', title: 'Next match   F3', html: icon('next'), onclick: () => step(1) }),
      h('button', { class: 'tb icon', 'aria-label': 'Stop finding', title: 'Stop finding', html: icon('close'), onclick: () => { results = []; at = -1; query = word = ''; turn++; render(); paintBar(); if (panel) panel.fresh(); } })])), [app.doc]);
    if (panel) panel.mark();
  }

  async function show(i) {
    at = i;
    const r = results[i], { view: mine } = app;
    if (!r) return;
    if (r.page !== app.doc.pageIndex) await app.goPage(r.page); else render();
    if (at !== i || !app.doc) return;
    if (r.page !== app.doc.pageIndex || app.view !== mine || !cache.get(r.page)) return paintBar();          // gone on already: the bar still says which one is up
    const it = cache.get(r.page)[r.item], q = quad(it, r.a, r.b);
    const cx = (q[0][0] + q[2][0]) / 2, cy = (q[0][1] + q[2][1]) / 2;
    const st = app.el.stage.getBoundingClientRect(), v = app.viewer.view;
    const scale = Math.max(v.scale, Math.min(app.viewer.fitScale * 3, 26 / it.size));
    app.viewer.setView({ scale, tx: st.width / 2 - cx * scale, ty: st.height / 2 - cy * scale }, { settle: true });
    render();
    paintBar();
  }

  // ---- the panel ------------------------------------------------------------
  let panel = null;             // what is made once: the field, what is said below it, and the matches

  function make() {
    const input = h('input', { type: 'search', class: 'line-in', placeholder: 'Word, room, circuit', 'aria-label': 'Find text', enterkeyhint: 'search', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false' });
    const status = h('p', { class: 'muted fi-status', role: 'status' }), list = h('div', { class: 'fi-list' });
    let rows = [], listed = 0, group = null, entered = '', wait = 0;

    const hint = () => (word && !query ? 'Press Enter to look for it in this drawing.' : 'Finds typed words and CAD lettering on every sheet.');
    const say = text => { if (status.textContent !== text) status.textContent = text; };
    const told = () => {
      if (!query) return hint();
      if (!results.length) return 'Nothing found. Scanned pages, and lettering the CAD program saved only as lines, cannot be searched.';
      const sheets = new Set(results.map(r => r.page)).size;
      return app.doc.pageCount > 1 ? `${count(results.length, 'match', 'matches')} on ${count(sheets, 'sheet')}` : count(results.length, 'match', 'matches');
    };
    /** The words round a match, cut between words. */
    function around(r) {
      const from = Math.round(r.a * r.text.length), to = Math.round(r.b * r.text.length), pre = r.text.slice(0, from), post = r.text.slice(to);
      const lead = pre.length > 26 ? `…${pre.slice(-24).replace(/^\S*\s/, '')}` : pre, tail = post.length > 60 ? `${post.slice(0, 58).replace(/\s\S*$/, '')}…` : post;
      return [lead, h('mark', {}, r.text.slice(from, to)), tail];
    }
    /** The next few hundred lines of the list, under the sheet they are on. */
    function more(upTo = listed + MANY) {
      const old = list.querySelector('.fi-more');
      if (old) old.remove();
      for (; listed < Math.min(results.length, upTo); listed++) {
        const i = listed, r = results[i];
        if (!group || group.page !== r.page) {
          group = { page: r.page, box: h('div', { class: 'rows' }) };
          const { number, name } = app.sheets.label(r.page);
          let n = 0;
          while (results[i + n] && results[i + n].page === r.page) n++;
          list.append(h('section', { class: 'fi-sheet' }, h('h3', {}, number ? h('span', { class: 'num' }, number) : null, h('span', { class: 'fi-name' }, name), h('span', { class: 'fi-n' }, String(n))), group.box));
        }
        const row = h('button', { class: 'rowbtn', onclick: () => { app.ui.closeSheet({ soft: true }); show(i); } }, h('span', { class: 'row-main' }, around(r)));
        rows.push(row); group.box.append(row);
      }
      if (listed < results.length) list.append(h('button', { class: 'btn slim fi-more', onclick: () => { more(); mark(); } }, `Show ${Math.min(MANY, results.length - listed)} more`));
    }
    let now = null;
    /** Which one is up. Gone to with F3, it is brought into view in the list too. */
    function mark() {
      if (at >= listed) more(Math.ceil((at + 1) / MANY) * MANY);
      const row = rows[at] || null;
      if (row === now) return;
      if (now) now.removeAttribute('aria-current');
      now = row;
      if (row) { row.setAttribute('aria-current', 'true'); if (list.isConnected) row.scrollIntoView({ block: 'nearest' }); }
    }
    function fresh() {
      list.textContent = ''; rows = []; listed = 0; group = null; now = null;
      if (input.value !== word) input.value = word;
      more(); mark();
      say(told());
    }
    async function go() {
      clearTimeout(wait);
      word = input.value;
      const q = word.trim(), my = ++turn;
      if (!q) { results = []; at = -1; query = ''; render(); paintBar(); return fresh(); }
      if (q === query) return;
      say('Looking…');
      const got = await find(q, (done, of) => { if (my === turn) say(`Looking… page ${done} of ${of}`); }, () => my !== turn);
      if (!got || my !== turn) return;
      results = got; query = q; at = -1;
      render(); paintBar(); fresh();
      list.scrollTop = 0;
    }
    // It looks while one types, after a short pause; Enter looks at once, and pressed again goes on to the next match.
    input.addEventListener('input', () => { clearTimeout(wait); word = input.value; entered = ''; wait = setTimeout(go, word.trim().length === 1 ? 900 : 300); });
    input.addEventListener('keydown', e => {
      if (e.key === 'ArrowDown' && rows[0]) { e.preventDefault(); rows[Math.max(0, at)].focus(); return; }
      if (e.key !== 'Enter') return;
      e.preventDefault();
      const q = input.value.trim();
      if (q && q === query && q === entered && results.length) { app.ui.closeSheet({ soft: true }); return step(e.shiftKey ? -1 : 1); }
      entered = q;
      if (!app.look.pc) input.blur();                          // the keyboard goes away, and the list can be seen
      go();
    });
    list.addEventListener('keydown', e => { if (e.target.closest('.rowbtn')) walk(e, rows); });
    const root = h('div', { class: 'find-panel' }, h('div', { class: 'fi-top' }, findField(h, input, h('button', { class: 'btn primary slim', onclick: go }, 'Find')), status), list);
    return { root, input, fresh, mark };
  }

  /** `again`: only to show the drawing that is open now, nobody asked for the cursor. */
  function open(how) {
    if (!app.doc) return;
    if (app.editing) app.commitEdit();
    panel = panel || make();
    app.ui.openSheet('Find text', panel.root, { panel: 'find' });
    panel.fresh();
    if (!how || !how.again) setTimeout(() => { if (panel.root.isConnected) { panel.input.focus(); panel.input.select(); } }, 60);
  }

  // ---- cover and retype ---------------------------------------------------
  /** Tap on a line of text: put a white patch over it with the same words, ready to change. */
  async function retypeAt(p) {
    const page = app.doc.pageIndex, k = app.doc.pageInfo.k, { doc, view } = app, words = await itemsOf(page);
    if (app.doc !== doc || app.view !== view) return;          // the other half is in hand by now: this was not for that one
    const hits = words.filter(it => Math.abs(it.ang) < 0.03 && p.x >= it.x - 2 && p.x <= it.x + it.w + 2 && p.y >= it.base - it.size && p.y <= it.base + it.size * 0.3);
    if (!hits.length) return app.ui.toast('No typed text there. Drag a box over it to cover it and type on top.');
    const it = hits.sort((a, b) => a.w * a.size - b.w * b.size)[0];
    const size = clamp(Math.round(it.size * 10) / 10, 4, 144);
    const text = app.font.clean(it.str.trim());
    const m = { id: newId(), made: madeNow(), page, type: 'text', k, color: '#111111', textColor: '#111111', fill: '#ffffff', border: false, width: k, opacity: 1, fontSize: size, text, box: null };
    const pad = textPad(m), lh = size * LINE_HEIGHT;
    m.box = { ax: it.x - pad, ay: it.base - ASCENT * size + lh / 2, align: 'l', w: null };
    // The patch has to hide all of the old words, even where Redline's own lettering runs narrower.
    m.box.w = Math.max(it.w, app.font.width(text, size)) + 2 * pad;
    app.pushUndo();
    app.markups.push(m);
    if (!app.lock) app.setTool('select');
    app.changed();
    app.select(m.id);
    app.startEdit(m, true);
  }

  /** Drag a box: a white patch the size of the box, and text to type on top of it. */
  function cover(rect) {
    const page = app.doc.pageIndex, k = app.doc.pageInfo.k;
    app.pushUndo();
    app.markups.push({ id: newId(), made: madeNow(), page, type: 'rect', k, color: '#ffffff', fill: '#ffffff', fillOpacity: 1, width: 0.5, opacity: 1, rect: { ...rect } });
    app.changed();
    const size = clamp(Math.min(12 * k, rect.h * 0.7), 5, 72);
    const m = { id: newId(), made: madeNow(), page, type: 'text', k, color: '#111111', textColor: '#111111', fill: null, border: false, width: k, opacity: 1, fontSize: size, text: '', box: null };
    const pad = textPad(m);
    m.box = { ax: rect.x, ay: rect.y + pad + (size * LINE_HEIGHT) / 2, align: 'l', w: Math.max(rect.w, size * 3) };
    app.pushUndo();
    app.markups.push(m);
    if (!app.lock) app.setTool('select');
    app.changed();
    app.select(m.id);
    app.startEdit(m, true);
  }

  // ---- text to Word -------------------------------------------------------
  /** One page's words as paragraphs, read left to right, top to bottom. */
  function paragraphs(items) {
    const flat = items.filter(it => Math.abs(it.ang) < 0.03).sort((a, b) => a.base - b.base || a.x - b.x);
    const lines = [];
    for (const it of flat) {
      const ln = lines[lines.length - 1];
      if (ln && Math.abs(ln.base - it.base) < Math.max(ln.size, it.size) * 0.45) ln.items.push(it);
      else lines.push({ base: it.base, size: it.size, items: [it] });
    }
    const paras = [];
    let prev = null;
    for (const ln of lines) {
      ln.items.sort((a, b) => a.x - b.x);
      let text = '', end = null;
      for (const it of ln.items) {
        if (end != null && it.x - end > it.size * 0.2 && !/\s$/.test(text) && !/^\s/.test(it.str)) text += it.x - end > it.size * 2.5 ? '    ' : ' ';
        text += it.str;
        end = it.x + it.w;
      }
      text = text.replace(/\s+$/, '');
      if (!text) continue;
      if (prev && ln.base - prev.base < Math.max(prev.size, ln.size) * 1.7) paras[paras.length - 1] += `\n${text}`;
      else paras.push(text);
      prev = ln;
    }
    const turned = items.filter(it => Math.abs(it.ang) >= 0.03).map(it => it.str.trim()).filter(Boolean);
    if (turned.length) paras.push(turned.join('\n'));
    return paras;
  }

  async function textToWord() {
    const doc = app.doc;
    if (!doc) return;
    app.ui.closeSheet({ soft: true });
    app.ui.busy('Reading the words…');
    try {
      const title = doc.name.replace(/\.pdf$/i, '');
      const blocks = [{ h: title, level: 0 }, { p: 'Text copied out of the PDF by Redline. Layout, tables and pictures are not kept.', muted: true }];
      let words = 0;
      for (let i = 0; i < doc.pageCount; i++) {
        const paras = paragraphs(await itemsOf(i));
        if (doc.pageCount > 1) blocks.push({ h: app.sheets.nameOf(i), level: 1 });
        for (const p of paras) { blocks.push({ p }); words += p.split(/\s+/).length; }
        if (!paras.length) blocks.push({ p: '(no text on this page)', muted: true });
      }
      app.ui.busy(null);
      if (!words) return app.ui.alert('No text to copy', 'This PDF has no typed text in it. Its words are drawn as lines, or it is a scan.');
      app.ui.deliver(docx(blocks, { title, author: app.me.name || 'Redline' }), app.exportName('text', 'docx'), DOCX_MIME, `${words} words from ${doc.pageCount} ${doc.pageCount === 1 ? 'page' : 'pages'}. Plain text only.`);
    } catch (e) {
      console.error(e);
      app.ui.busy(null);
      app.ui.alert('That did not work', 'The words could not be read from this PDF.');
    }
  }

  /** Step to the next or previous match, or open Find if nothing has been searched for yet. */
  function step(dir) {
    if (!results.length) return open();
    if (at >= 0) return show((at + dir + results.length) % results.length);
    // The first one: on the sheet in view, or after it (before it, going back).
    const here = app.doc.pageIndex, i = dir > 0 ? results.findIndex(r => r.page >= here) : results.findLastIndex(r => r.page <= here);
    return show(i >= 0 ? i : dir > 0 ? 0 : results.length - 1);
  }
  app.ui.registerPanel('find', { title: 'Find', icon: 'search', open });
  app.search = { reset, render, open, step, textToWord, itemsOf, get found() { return results.length; } };
  app.retype = { at: retypeAt, cover };
}
