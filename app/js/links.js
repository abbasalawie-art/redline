// The links inside a PDF. A tap with the Select tool follows one: to another sheet, a web page (always asked first),
// or another drawing that is on this device. "Back to E101" returns to the page and view the tap was made from.
import { el } from './render-svg.js';
import { MAX_SCALE } from './viewer.js';
import { clamp } from './geometry.js';
import * as store from './store.js';

const WEB = new Set(['http:', 'https:', 'mailto:', 'tel:']);       // the only addresses that are ever opened
const ACTIONS = new Set(['NextPage', 'PrevPage', 'FirstPage', 'LastPage', 'GoBack', 'GoForward']);
const MAX_LINKS = 3000;           // on one page: a file with more than this is not a drawing anyone can tap
const FINGER = 8;                 // a finger may miss a link by this many pixels
const FEW_PAGES = 3;              // turn this many pages by hand and "Back" is no longer wanted
const MAX_TRAIL = 50;
const EDGE = 12;                  // space left round the page, the same as the viewer leaves
const CORNER = { x: 44, y: 92 };  // where a place lands on the screen: top left, clear of the Back button

const num = v => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const plain = s => String(s ?? '').replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2066-\u2069\ufeff]/g, '').trim();
const cut = (s, n) => (s.length > n ? `${s.slice(0, n)}…` : s);

/** A PDF rectangle in page view units, kept inside the page. (pdf.js 6 has no convertToViewportRectangle any more.) */
function boxOn(vp, r) {
  const [ax, ay] = vp.convertToViewportPoint(r[0], r[1]), [bx, by] = vp.convertToViewportPoint(r[2], r[3]);
  const x = clamp(Math.min(ax, bx), 0, vp.width), y = clamp(Math.min(ay, by), 0, vp.height);
  return { x, y, w: clamp(Math.max(ax, bx), 0, vp.width) - x, h: clamp(Math.max(ay, by), 0, vp.height) - y };
}

/** Where a destination (a name, or an array starting with a page) goes: { page, dest }, or null if nowhere. */
export async function placeOf(pdf, dest) {
  try {
    if (typeof dest === 'string') dest = await pdf.getDestination(dest);
    if (!Array.isArray(dest)) return null;
    const to = dest[0], page = Number.isInteger(to) ? to : to && typeof to === 'object' ? await pdf.getPageIndex(to) : -1;
    return page >= 0 && page < pdf.numPages ? { page, dest } : null;
  } catch { return null; }          // it points at a page that is not in the file
}

/** Names are compared without case, folders, extension, %20, or the marks between the words. */
export function looseName(name) {
  let s = plain(name).replace(/[?#].*$/, '');
  try { s = decodeURIComponent(s); } catch { /* a stray % sign is part of the name */ }
  return s.replace(/\\/g, '/').replace(/\/+$/, '').split('/').pop()
    .replace(/\.[a-z]{3,4}$/i, '').replace(/ \((markup|flattened|\d+)\)$/i, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
}

/** "folder/E900%20-%20DETAILS.pdf#[0,{…}]" → { name: 'E900 - DETAILS.pdf', dest } */
function readFile(raw) {
  const m = /^(.*?\.pdf)(?:[?#](.*))?$/i.exec(raw) || /^([^#]*)(?:#(.*))?$/.exec(raw);
  if (!m) return null;
  let path = m[1].replace(/^file:/i, '').replace(/\\/g, '/');
  try { path = decodeURIComponent(path); } catch { /* as it is */ }
  const name = path.replace(/\/+$/, '').split('/').pop().trim();
  if (!name) return null;
  let dest = [0, { name: 'Fit' }];
  const at = (m[2] || '').trim(), page = /^page=(\d+)/i.exec(at);
  if (at.startsWith('[')) { try { const d = JSON.parse(at); if (Array.isArray(d)) dest = d; } catch { /* the first page will do */ } }
  else if (page) dest = [Math.max(0, Number(page[1]) - 1), { name: 'Fit' }];
  else if (at) dest = at.replace(/^nameddest=/i, '');
  return { kind: 'file', name, dest };
}

/** What a link annotation does, or null if it is nothing Redline can follow. */
export function readLink(a) {
  if (a.dest != null) return typeof a.dest === 'string' || Array.isArray(a.dest) ? { kind: 'page', dest: a.dest } : null;
  if (typeof a.action === 'string') return ACTIONS.has(a.action) ? { kind: 'action', action: a.action } : null;
  const raw = plain(typeof a.url === 'string' && a.url ? a.url : a.unsafeUrl);
  if (!raw) return null;
  // Two letters or more before the colon is an address of some kind; one is a drive ("C:\…").
  const scheme = /^([a-z][a-z0-9+.-]+):/i.exec(raw);
  if (scheme && !(/^file$/i.test(scheme[1]) && /\.pdf([?#]|$)/i.test(raw))) return { kind: 'web', url: raw };
  return readFile(raw);
}

export function initLinks(app) {
  const { h, icon } = app.ui, stage = app.el.stage;
  const layer = el('g', { id: 'links' }), landed = el('g', { id: 'landed' });
  app.el.svg.insertBefore(layer, app.el.fields);        // under the form fields and the markups: those win a tap
  app.el.svg.appendChild(landed);

  let shown = [];                 // the links of the page in view, smallest last
  let trail = [], ahead = [];     // the views links were tapped from, and the ones Back came from
  let moving = false;             // a link is being followed: the page changes that come with it are not the user's
  let quietUntil = 0;             // the second tap of a double tap is not for whatever is on the page it lands on
  let seen = -1, turned = 0, flashes = 0, showTimer = 0, said = '';

  // ---- on the page ----------------------------------------------------------
  const cache = new WeakMap();    // pdf → Map(page → promise of its links)
  function linksOf(i) {
    const pdf = app.doc.pdf;
    if (!cache.has(pdf)) cache.set(pdf, new Map());
    const pages = cache.get(pdf);
    if (!pages.has(i)) { const p = readPage(pdf, i).catch(e => { console.warn('links not read', e && e.message); return []; }).then(list => (p.list = list)); pages.set(i, p); }
    return pages.get(i);
  }
  async function readPage(pdf, i) {
    const found = (await app.annotsOf(i, pdf)).filter(a => a && a.subtype === 'Link' && !((a.annotationFlags || 0) & (2 | 32)));       // hidden, or not for the screen
    if (!found.length) return [];
    const vp = (await pdf.getPage(i + 1)).getViewport({ scale: 1 }), out = [];
    for (const a of found.slice(0, MAX_LINKS)) {
      if (!Array.isArray(a.rect) || a.rect.length !== 4 || a.rect.some(v => num(v) == null)) continue;
      const act = readLink(a);
      if (!act) continue;
      const rect = boxOn(vp, a.rect);
      if (rect.w >= 0.5 && rect.h >= 0.5) out.push({ ...act, rect });
    }
    out.sort((a, b) => b.rect.w * b.rect.h - a.rect.w * a.rect.h);
    out.forEach((l, k) => { l.id = `${i}:${k}`; });
    return out;
  }

  async function draw() {
    const doc = app.doc, pdf = doc && doc.pdf, i = doc && doc.pageIndex;
    wipe();
    if (!doc) return;
    const p = linksOf(i), list = p.list || await p;          // read before, they are there at once: the press that has just taken this half in hand may be on one
    if (app.doc !== doc || doc.pdf !== pdf || doc.pageIndex !== i) return;
    layer.textContent = '';
    const all = document.createDocumentFragment();
    for (const l of list) all.append(el('rect', { class: 'lnk', 'data-link': l.id, x: l.rect.x, y: l.rect.y, width: l.rect.w, height: l.rect.h }));
    layer.append(all);
    shown = list;
  }
  function wipe() {
    layer.textContent = ''; landed.textContent = '';
    unlight();
    shown = [];
  }
  /** Put the lights out, and take down the line that came with them unless another has taken its place. */
  function unlight() {
    clearTimeout(showTimer);
    layer.classList.remove('show');
    if (said && document.getElementById('hint').textContent === said) app.ui.hint(null);
    said = '';
  }

  /** With a mouse: say where a link goes while the pointer rests on it. */
  layer.addEventListener('pointerover', async e => {
    const l = e.pointerType === 'mouse' && shown.find(x => x.id === e.target.dataset.link);
    if (!l || e.target.firstChild) return;
    const title = el('title'), doc = app.doc;
    e.target.append(title);
    const to = l.kind === 'page' ? await placeOf(doc.pdf, l.dest) : null;
    if (app.doc !== doc) return;
    title.textContent = l.kind === 'page' ? (to ? `Go to ${app.sheets.nameOf(to.page)}` : 'Goes to a page that is missing') : l.kind === 'action' ? { NextPage: 'Next page', PrevPage: 'Previous page', FirstPage: 'First page', LastPage: 'Last page', GoBack: 'Back', GoForward: 'Forward' }[l.action] : cut(l.url || l.name, 200);
  });

  /** A tap at this place on the screen: follow the link there. Gives false if there is none. */
  function tapAt(e) {
    if (!app.doc || !shown.length) return false;
    const p = app.viewer.toPage(e.clientX, e.clientY), slack = e.pointerType === 'mouse' ? 0 : FINGER / app.viewer.view.scale;
    // Inside a link, the smallest one there. Otherwise the nearest that a finger could have meant.
    let best = null, by = Infinity;
    for (const l of shown) {
      const r = l.rect, off = Math.hypot(Math.max(r.x - p.x, 0, p.x - r.x - r.w), Math.max(r.y - p.y, 0, p.y - r.y - r.h));
      if (off <= slack && off <= by) { best = l; by = off; }
    }
    if (best) tap(best.id);
    return !!best;
  }
  async function tap(id) {
    const l = shown.find(x => x.id === id);
    if (!l || moving || performance.now() < quietUntil) return;
    if (l.kind === 'web') return askWeb(l.url);
    if (l.kind === 'file') return otherFile(l);
    if (l.kind === 'action') return named(l.action);
    return follow(l.dest);
  }
  async function follow(dest) {
    const { doc, view } = app, to = await placeOf(doc.pdf, dest);
    if (app.doc !== doc || app.view !== view || moving) return;          // the other half may have been taken in hand: the link was not on that sheet
    if (!to) return app.ui.toast('The page this link goes to is not in this drawing');
    return go(to.page, to.dest);
  }

  /** From the More list: light up the links for a few seconds, and count them. */
  async function show() {
    app.ui.closeSheet({ soft: true });
    if (!app.doc) return;
    const doc = app.doc, i = doc.pageIndex, n = (await linksOf(i)).length;
    if (app.doc !== doc || doc.pageIndex !== i) return;
    if (!n) return app.ui.toast('No links on this page');
    if (app.tool !== 'select') app.setTool('select');
    said = `${n} ${n === 1 ? 'link' : 'links'} on this page. Tap one to follow it.`;
    app.ui.hint(said);
    layer.classList.add('show');
    clearTimeout(showTimer);
    showTimer = setTimeout(unlight, 5000);
  }

  // ---- going there ----------------------------------------------------------
  const stageBox = () => ({ w: stage.clientWidth, h: stage.clientHeight });
  function here() {
    const v = app.viewer.view, st = stageBox(), i = app.doc.pageIndex;
    return { doc: app.doc.id, page: i, name: placeName(i), scale: v.scale, tx: v.tx, ty: v.ty, w: st.w, h: st.h, fit: Math.abs(v.scale - app.viewer.fitScale) < 1e-6 };
  }
  function placeName(i) { const s = app.sheets.short(i); return s === String(i + 1) ? `page ${s}` : s; }

  /** Follow to a page of this drawing, and remember the way back. */
  async function go(page, dest) {
    const from = here();
    moving = true;
    try {
      app.select(null);
      const spot = await arrive(page, dest, from.scale);
      if (!spot) return;
      remember(from);
      flash(spot);
    } finally { moved(); }
  }
  function remember(from) {
    trail.push(from);
    if (trail.length > MAX_TRAIL) trail.shift();
    ahead = [];
  }
  function moved() { moving = false; turned = 0; quietUntil = performance.now() + 300; paintBack(); }

  /** Show the page, and the part of it the destination asks for. Gives what to light up, or null if it did not get there. */
  async function arrive(page, dest, scaleBefore) {
    const { doc, view } = app;
    if (page !== doc.pageIndex) await app.goPage(page);
    const pg = await doc.pdf.getPage(page + 1);
    if (app.doc !== doc || app.view !== view || doc.pageIndex !== page) return null;
    const vp = pg.getViewport({ scale: 1 }), st = stageBox(), { w: W, h: H } = app.viewer.size, fit = app.viewer.fitScale;
    const how = dest[1] && dest[1].name, n = dest.slice(2, 6).map(num), whole = { x: 0, y: 0, w: W, h: H };
    /** Put a point of the page at the top left, but never leave empty space where the page could be. */
    const put = (scale, x, y, to = { x: EDGE, y: EDGE }) => {
      scale = clamp(scale, fit, Math.max(MAX_SCALE, fit * 4));
      const along = (room, size, at, want) => (size + 2 * EDGE <= room ? (room - size) / 2 : clamp(want - at * scale, room - size - EDGE, EDGE));
      app.viewer.setView({ scale, tx: along(st.w, W * scale, x, to.x), ty: along(st.h, H * scale, y, to.y) }, { settle: true });
    };
    if (how === 'XYZ' && (n[0] != null || n[1] != null)) {
      const at = vp.convertToViewportPoint(n[0] ?? vp.viewBox[0], n[1] ?? vp.viewBox[3]), x = clamp(at[0], 0, W), y = clamp(at[1], 0, H);
      // A zoom of 1 is actual size: 1 pt = 1/72 inch. None given means keep the zoom there was.
      put(n[2] > 0 ? (n[2] * 96) / 72 : scaleBefore, x, y, CORNER);
      return { point: { x, y } };
    }
    if (how === 'FitR' && n.length === 4 && n.every(v => v != null)) {
      const r = boxOn(vp, n);
      if (r.w > 1 && r.h > 1) {
        const scale = clamp(Math.min((st.w - 4 * EDGE) / r.w, (st.h - 4 * EDGE) / r.h), fit, Math.max(MAX_SCALE, fit * 4));
        app.viewer.setView({ scale, tx: st.w / 2 - (r.x + r.w / 2) * scale, ty: st.h / 2 - (r.y + r.h / 2) * scale }, { settle: true });
        return { rect: r };
      }
    }
    if ((how === 'FitH' || how === 'FitBH') && n[0] != null) {
      put((st.w - 2 * EDGE) / W, 0, clamp(vp.convertToViewportPoint(vp.viewBox[0], n[0])[1], 0, H));
      return { rect: whole };
    }
    if ((how === 'FitV' || how === 'FitBV') && n[0] != null) {
      put((st.h - 2 * EDGE) / H, clamp(vp.convertToViewportPoint(n[0], vp.viewBox[3])[0], 0, W), 0);
      return { rect: whole };
    }
    app.viewer.fit();
    return { rect: whole };
  }

  /** Light up the place for a moment, once the page can be seen. */
  async function flash({ point, rect }) {
    const { doc, view } = app, { layer: sheet } = app.el, i = doc.pageIndex, mine = ++flashes;
    landed.textContent = '';
    for (let t = 0; t < 5000 && sheet.classList.contains('loading'); t += 60) await new Promise(r => setTimeout(r, 60));
    if (mine !== flashes || app.doc !== doc || app.view !== view || doc.pageIndex !== i) return;
    const s = app.viewer.view.scale;
    const mark = point ? el('circle', { cx: point.x, cy: point.y, r: 24 / s }) : el('rect', { x: rect.x, y: rect.y, width: rect.w, height: rect.h });
    landed.append(mark);
    setTimeout(() => mark.remove(), 1800);
  }

  function named(action) {
    const i = app.doc.pageIndex, last = app.doc.pageCount - 1;
    if (action === 'GoBack') return trail.length ? back() : app.ui.toast('There is nothing to go back to');
    if (action === 'GoForward') return ahead.length ? forward() : app.ui.toast('There is nothing to go forward to');
    const to = { NextPage: i + 1, PrevPage: i - 1, FirstPage: 0, LastPage: last }[action];
    if (to < 0 || (to === i && !i)) return app.ui.toast('This is the first page');
    if (to > last || to === i) return app.ui.toast('This is the last page');
    return go(to, [to, { name: 'Fit' }]);
  }

  // ---- back -----------------------------------------------------------------
  const bar = h('div', { id: 'linkback', class: 'stage-ui', hidden: true });
  stage.append(bar);
  function paintBack() {
    const to = app.doc && trail[trail.length - 1];
    bar.hidden = !to;
    bar.textContent = '';
    if (!to) return;
    const same = to.doc === app.doc.id;
    const label = same && to.page === app.doc.pageIndex ? 'Back to the last view' : `Back to ${same ? placeName(to.page) : to.name}`;
    bar.append(
      h('button', { class: 'linkback-go', html: icon('left', 20), onclick: back }, h('span', {}, label)),
      h('button', { class: 'tb icon', 'aria-label': 'Close', html: icon('close', 20), onclick: forget }));
  }
  function forget() { trail = []; ahead = []; turned = 0; paintBack(); }

  /** Open the other drawing. If it stands on the other side of two sheets that half is in hand then, and the way back goes along as ever. */
  async function cross(id) {
    crossing = true;
    try { await app.openStored(id); } finally { crossing = false; }
    half = app.view;
    return !!app.doc && app.doc.id === id;
  }
  /** Exactly the page and view it was. Opens the other drawing first if it was in another one. */
  async function visit(to) {
    if (to.doc !== app.doc.id && !(await cross(to.doc))) return false;
    const { doc, view } = app;
    if (to.page >= doc.pageCount) return false;
    if (to.page !== doc.pageIndex) await app.goPage(to.page);
    if (app.doc !== doc || app.view !== view || doc.pageIndex !== to.page) return false;
    const st = stageBox(), dx = (st.w - to.w) / 2, dy = (st.h - to.h) / 2;       // the screen may have been turned since
    if (to.fit && (dx || dy)) app.viewer.fit();
    else app.viewer.setView({ scale: to.scale, tx: to.tx + dx, ty: to.ty + dy }, { settle: true });
    return true;
  }
  async function step(from, onto) {
    const to = from[from.length - 1];
    if (!to || moving || !app.doc) return;
    const was = here();
    moving = true;
    try {
      app.select(null);
      landed.textContent = '';
      if (await visit(to)) { from.pop(); onto.push(was); } else if (app.view === half) { trail = []; ahead = []; }
    } finally { moved(); }
  }
  const back = () => step(trail, ahead), forward = () => step(ahead, trail);

  // ---- web pages ------------------------------------------------------------
  function refuse(address) {
    app.ui.alert('This link was not opened', `It points to "${cut(plain(address), 200)}". Redline only opens web pages, email addresses and phone numbers from a drawing.`);
  }
  /** Whoever made the PDF chose this address, so it is shown in full and never opened without asking. */
  function askWeb(address) {
    let u = null;
    try { u = new URL(address); } catch { /* not an address at all */ }
    if (!u || !WEB.has(u.protocol)) return refuse(address);
    const call = u.protocol === 'tel:', only = call && !!app.desktop;          // the Windows program passes on web pages and email addresses only
    const title = u.protocol === 'mailto:' ? 'Write an email?' : only ? 'A phone number' : call ? 'Call this number?' : 'Open this web page?';
    const text = only ? plain(u.pathname) : u.href, box = h('div', { class: 'file-out link-address' }, text);
    const copy = async e => {
      const btn = e.currentTarget;
      let done = true;
      try { await navigator.clipboard.writeText(text); }
      catch { getSelection().selectAllChildren(box); done = document.execCommand('copy'); }        // the older way, where the new one is not allowed
      if (!done) { btn.textContent = 'Could not copy'; return; }
      app.ui.closeSheet();
      app.ui.toast(only ? 'Number copied' : 'Address copied');
    };
    app.ui.openSheet(title, [
      only ? null : h('p', {}, ...(u.host ? ['This link leaves Redline. It goes to ', h('b', {}, u.host), '. The full address is:'] : ['This link leaves Redline. The full address is:'])),
      box,
      h('div', { class: 'row' },
        only ? null : h('button', { class: 'btn primary', onclick: () => { window.open(u.href, '_blank', 'noopener,noreferrer'); app.ui.closeSheet(); } }, 'Open'),
        h('button', { class: only ? 'btn primary' : 'btn', onclick: copy }, only ? 'Copy the number' : 'Copy address'),
        h('button', { class: 'btn', onclick: () => app.ui.closeSheet() }, 'Cancel')),
    ]);
  }

  // ---- other drawings -------------------------------------------------------
  async function otherFile(l) {
    const { doc, view } = app, want = looseName(l.name), name = cut(l.name, 120);
    if (want && looseName(doc.name) === want) return follow(l.dest);                      // the link is to the very drawing it is in
    let docs = [];
    try { docs = await store.listDocs(); } catch { /* storage unavailable */ }
    if (app.doc !== doc || app.view !== view) return;
    const hit = want && docs.find(d => looseName(d.name) === want);
    if (hit) {
      const pick = await app.ui.choose(`Open ${cut(hit.name, 120)}?`, 'This link goes to another drawing, and it is on this device. Your markups here are kept.', ['Open it', 'Stay here']);
      if (pick === 0 && app.doc === doc) await openOther(hit.id, l.dest);
      return;
    }
    // Sheets linked to each other as single files are often bound into one set afterwards: the sheet may be right here.
    const code = app.sheets.codeOf(l.name), at = code ? app.sheets.find(code) : -1;
    if (at >= 0 && at !== doc.pageIndex && looseName(app.sheets.short(at)) === looseName(code)) {
      const pick = await app.ui.choose(`Go to ${app.sheets.short(at)} in this drawing?`, `The link is to a file called "${name}", which is not on this device. This drawing has a sheet with the same number.`, ['Go to the sheet', 'Stay here']);
      if (pick === 0 && app.doc === doc) await go(at, [at, { name: 'Fit' }]);
      return;
    }
    app.ui.alert('That drawing is not on this device', `This link goes to "${name}". Open that PDF in Redline once, then the link will work.`);
  }
  async function openOther(id, dest) {
    const from = here();
    moving = true;
    try {
      if (!(await cross(id))) { trail = []; ahead = []; return; }              // it would not open, and that has been said
      remember(from);
      const doc = app.doc, to = await placeOf(doc.pdf, dest);
      if (app.doc !== doc || app.view !== half) return;
      if (!to) return app.ui.toast('The page this link goes to is not in that drawing');
      const spot = await arrive(to.page, to.dest, 0);
      if (spot) flash(spot);
    } finally { moved(); }
  }

  // ---- what the rest of the app does ----------------------------------------
  // Each drawing that is open has a way back of its own, but for a link that leads from one to the other: that one goes along.
  const ways = new WeakMap();             // drawing → { trail, ahead }
  let on = null;                          // the drawing the trail at hand belongs to
  let half = app.view, crossing = false;          // the half of two sheets it was made in; a link, or Back, is opening another drawing
  app.on('doc', doc => {
    wipe(); seen = -1;
    if (on && on !== doc) ways.set(on, { trail: [...trail], ahead: [...ahead] });
    const same = on === doc, was = ways.get(doc);
    on = doc;
    if (moving && (crossing || app.view === half)) return;
    forget();                             // another drawing, or this one with its pages changed
    if (was && !same) { ({ trail, ahead } = was); paintBack(); }
  });
  app.on('close', () => { wipe(); seen = -1; on = null; forget(); });
  app.on('page', i => {
    draw();
    const changed = i !== seen && app.view === half;          // the other half taken in hand is no sheet turned
    seen = i; half = app.view;
    if (moving || !trail.length) return;
    if (!changed) return paintBack();
    const last = trail[trail.length - 1];
    if (last.doc === app.doc.id && last.page === i) { trail.pop(); turned = 0; }           // back there by hand
    else if (++turned >= FEW_PAGES) return forget();
    paintBack();
  });
  app.on('sheets', paintBack);                                              // the names have been read: "Back to E101", not "page 1"

  app.ui.addMore('drawing', {
    order: 25, icon: 'link', title: 'Show links on this page', text: 'Lights up everything on the page that goes to another sheet or a web page.',
    when: () => shown.length > 0, onclick: show,
    menu: 'view', menuTitle: 'Links on this sheet', part: 3, menuOrder: 20,
  });

  app.links = { tapAt, tap, show, back, forward, list: () => shown.slice(), get trail() { return trail.length; } };
}
