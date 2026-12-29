// The bar along the bottom (#status): the sheet, the zoom, the prompt, the snaps, the scale, where the cursor is, the size of
// the paper, the markups. The buttons that change their place with the look stand in its slots (layout.js); the rest is drawn
// here. The words of the prompt come from app.ui.hint(), the snaps from app.snap.
import { icon } from './icons.js';
import { TOOL_NAME } from './tooldefs.js';

const ZOOMS = [25, 50, 75, 100, 125, 150, 200, 400, 800];
// What the lines of a sheet have to say for themselves takes the place of the word "Snap".
const STATES = { reading: 'Reading lines…', none: 'A picture, no lines to snap to', failed: 'The lines of this sheet could not be read' };
const MOMENT = 300;                     // reading is only said if it takes longer than this: most sheets are done before
// What goes, in this order, when the bar is too full or the next step in it is cut (status.css). The zoom goes only for the first,
// and so do the kinds of snap on the PC while a tool is in hand that wants them.
const FOLDS = { pc: ['no-paper', 'no-name', 'no-at', 'no-marks', 'no-zoom'], pad: ['no-marks', 'no-name', 'no-zoom'] };
const MM = 25.4 / 72;
/** Write only what is new. */
const say = (e, text) => { if (e.textContent !== text) e.textContent = text; };

export function initStatus(app) {
  const { h } = app.ui, { stage } = app.el, status = document.getElementById('status'), pages = document.getElementById('btn-pages'), markups = document.getElementById('btn-list');
  const slot = name => status.querySelector(`[data-slot="${name}"]`);

  // ---- the sheet ---------------------------------------------------------------
  // The button opens Sheets. On the PC a click on "2 of 6" is a field to type a number in, as in Revu, and so is typing with the
  // cursor on the button.
  let typing = null;
  function typeSheet(first) {
    if (typing || !app.doc) return;
    const f = typing = h('input', { type: 'text', class: 'st-go', 'aria-label': 'Go to a sheet: its number or its name', autocomplete: 'off', spellcheck: 'false' });
    const close = back => { if (typing !== f) return; typing = null; f.remove(); if (back) pages.focus({ preventScroll: true }); };
    f.value = first || app.sheets.short(app.doc.pageIndex);
    f.addEventListener('keydown', e => {
      if (e.key !== 'Enter' && e.key !== 'Escape') return;
      e.preventDefault(); e.stopPropagation();
      if (e.key === 'Escape') return close(true);
      const i = app.sheets.find(f.value);
      if (i < 0) { app.ui.toast(`No sheet "${f.value.trim().slice(0, 40)}" in this drawing`); return f.select(); }
      close(true);
      if (i !== app.doc.pageIndex) app.goPage(i);
    });
    f.addEventListener('blur', () => close(false));
    f.style.left = `${pages.offsetLeft}px`;
    f.style.width = `${Math.max(120, pages.offsetWidth)}px`;
    pages.closest('.st').append(f);
    f.focus({ preventScroll: true });
    if (!first) f.select();
  }
  pages.addEventListener('click', e => {
    const q = app.look.pc && e.detail && pages.querySelector('.q');
    if (!q || e.clientX < q.getBoundingClientRect().left - 3) return;
    e.stopImmediatePropagation();
    typeSheet();
  }, true);
  pages.addEventListener('keydown', e => {
    // Only when one has come here by keyboard: after a press with the mouse the letters are the tools' again.
    if (!app.look.pc || !/^[\p{L}\p{N}]$/u.test(e.key) || e.ctrlKey || e.metaKey || e.altKey || !pages.matches(':focus-visible')) return;
    e.preventDefault(); e.stopPropagation();
    typeSheet(e.key);
  });

  // ---- the zoom ------------------------------------------------------------------
  /** 100% is the true size on the screen, as in "Actual size". Always app.viewer itself: with two sheets side by side it is another one from time to time. */
  const percent = () => Math.round(app.viewer.view.scale * 75);
  const zoomBy = f => { const r = stage.getBoundingClientRect(); app.viewer.zoomAt(f, r.width / 2, r.height / 2); };
  const step = (id, pic, label, key, f) => h('button', { class: `tb icon ${id}`, 'aria-label': label, title: `${label}   ${key}`, html: icon(pic), onclick: () => zoomBy(f) });
  const figure = h('button', { class: 'st-zoom', 'aria-haspopup': 'true', onclick: () => {
    if (app.ui.popIn(figure)) return app.ui.closePop();
    const list = zoomList();
    app.ui.openPop(figure, list);
    // On the iPad the keyboard would come up over half of the drawing for somebody who only wants 200%.
    const f = list.querySelector('input');
    if (app.look.pc) { f.focus({ preventScroll: true }); f.select(); }
  } });
  function zoomList() {
    const f = h('input', { type: 'text', inputmode: 'decimal', 'aria-label': 'Zoom in per cent', autocomplete: 'off', value: String(percent()) }), now = percent();
    const use = () => {
      const t = /^\s*(\d+(?:[.,]\d+)?)\s*%?\s*$/.exec(f.value), v = t && parseFloat(t[1].replace(',', '.'));
      if (!v) return f.select();
      app.ui.closePop();
      zoomBy(v / 75 / app.viewer.view.scale);
    };
    const row = (text, key, run, on) => h('button', { class: 'st-row', 'aria-pressed': on === undefined ? null : String(on), onclick: () => { app.ui.closePop(); run(); } }, h('span', {}, text), key ? h('span', { class: 'q' }, key) : null);
    const box = h('div', { class: 'st-pop', role: 'group', 'aria-label': 'Zoom' },
      h('label', { class: 'st-field' }, f, h('span', { class: 'q' }, '%')), ...ZOOMS.map(z => row(`${z}%`, '', () => zoomBy(z / 75 / app.viewer.view.scale), z === now)), h('i', { class: 'st-line' }),
      row('Fit page', 'Ctrl+9', () => app.viewer.fit()), row('Fit width', 'Ctrl+0', () => app.viewer.fitWidth()), row('Actual size', 'Ctrl+8', () => app.viewer.actualSize()));
    f.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); use(); } });
    return withArrows(box);
  }
  /** Up and Down go through a list. */
  function withArrows(box) {
    box.addEventListener('keydown', e => {
      const by = { ArrowDown: 1, ArrowUp: -1 }[e.key], all = [...box.querySelectorAll('input, button:not(:disabled)')], i = all.indexOf(document.activeElement);
      if (!by || i < 0) return;
      e.preventDefault(); e.stopPropagation();
      all[(i + by + all.length) % all.length].focus();
    });
    return box;
  }

  // ---- the snaps ---------------------------------------------------------------------
  // On the PC a word that switches them and a small button for each kind. On the iPad one button that says how they stand and
  // opens a list with all of it.
  const snaps = h('div', { class: 'st st-snap' });
  let word = null, marks = [], slow = 0, long = false;
  function buildSnaps() {
    const { pc } = app.look, { kinds } = app.snap;
    word = h('button', { class: 'st-word', onclick: () => (pc ? app.snap.toggle() : app.ui.popIn(snaps) ? app.ui.closePop() : app.ui.openPop(word, snapList())) }, h('span', { class: 'st-said' }), pc ? h('span', { class: 'q' }, 'F3') : null);
    marks = kinds.map(k => (pc ? h('button', { class: 'st-mark', 'aria-label': `Snap: ${k.name}`, title: k.name, html: icon(k.icon, 16), onclick: () => app.snap.setKind(k.id, !app.snap.kinds.find(x => x.id === k.id).on) }) : h('span', { class: 'st-mark', html: icon(k.icon, 17) })));
    if (!pc) { word.setAttribute('aria-haspopup', 'true'); word.append(...marks); }
    snaps.replaceChildren(word, ...(pc ? [h('span', { class: 'st-marks' }, marks)] : []));
  }
  function paintSnaps() {
    const { pc } = app.look, { on, state, kinds } = app.snap;
    // A sheet that is read at once does not make the word jump.
    if (state === 'reading') { if (!slow && !long) slow = setTimeout(() => { slow = 0; long = app.snap.state === 'reading'; paintSnaps(); }, MOMENT); } else { clearTimeout(slow); slow = 0; long = false; }
    const text = on && (state !== 'reading' || long) ? STATES[state] : '';
    say(word.firstChild, text || (pc ? 'Snap' : on ? 'Snap on' : 'Snap off'));
    snaps.classList.toggle('is-on', on);
    snaps.classList.toggle('is-said', !!text);
    snaps.classList.toggle('is-none', on && (state === 'none' || state === 'failed'));
    if (pc) { word.setAttribute('aria-pressed', String(on)); word.title = `Snaps on or off   F3${app.overlay.on && !app.snap.matching ? '\nSnaps to this drawing, not to the overlay.' : ''}`; }
    kinds.forEach((k, i) => { if (pc) { marks[i].setAttribute('aria-pressed', String(k.on)); marks[i].disabled = !on; } else marks[i].hidden = !on || !k.on; });
    if (!pc && app.ui.popIn(snaps)) paintList();
  }
  let paintList = () => {};
  function snapList() {
    const row = (name, pic, press) => h('button', { class: 'st-row', onclick: press }, h('span', { class: 'st-tick' }), h('span', { class: 'st-pic', html: pic ? icon(pic, 20) : '' }), h('span', {}, name));
    const all = row('Snap to lines', '', () => app.snap.toggle()), kinds = app.snap.kinds.map(k => row(k.name, k.icon, () => app.snap.setKind(k.id, !app.snap.kinds.find(x => x.id === k.id).on)));
    const level = row('Level and upright', '', () => { app.snap.level = !app.snap.level; }), note = h('p', { class: 'muted' }, 'Snaps to this drawing, not to the overlay.');
    paintList = () => {
      const set = (b, on, off) => { b.setAttribute('aria-pressed', String(on)); b.disabled = !!off; b.firstChild.innerHTML = on ? icon('check', 18) : ''; };
      set(all, app.snap.on); set(level, app.snap.level);
      app.snap.kinds.forEach((k, i) => set(kinds[i], k.on, !app.snap.on));
      note.hidden = !app.overlay.on || app.snap.matching;
    };
    paintList();
    return withArrows(h('div', { class: 'st-pop', role: 'group', 'aria-label': 'Snap' }, all, note, h('i', { class: 'st-line' }), ...kinds, h('i', { class: 'st-line' }), level));
  }
  app.menu.attach(snaps, () => (app.look.pc ? [
    ...app.snap.kinds.map(k => ({ title: k.name, icon: k.icon, checked: k.on, off: !app.snap.on, onclick: () => app.snap.setKind(k.id, !k.on) })), '-',
    { title: 'Level and upright', key: 'F8', checked: app.snap.level, onclick: () => { app.snap.level = !app.snap.level; } },
    ...(app.overlay.on && !app.snap.matching ? ['-', { title: 'Snaps to this drawing, not to the overlay', off: true }] : []),
  ] : null));

  // ---- the parts ---------------------------------------------------------------------------
  const tool = h('b'), ratio = h('span'), named = h('span', { class: 'q' }, 'Scale');
  const scale = h('button', { title: 'Measurements', onclick: () => app.ui.togglePanel('measure') }, named, ' ', ratio);
  const place = letter => { const v = h('span', { class: 'num' }); return { v, el: h('span', { class: `st-${letter.toLowerCase()}` }, h('span', { class: 'q' }, letter), ' ', v) }; };
  const X = place('X'), Y = place('Y'), paper = h('div', { class: 'st st-paper', title: 'Size of the sheet' });
  const many = h('span', { class: 'st-many' });
  markups.append(many, h('span', { class: 'st-up', html: icon('up', 14) }));
  status.replaceChildren(
    h('div', { class: 'st st-sheet' }, slot('status-sheet')),
    h('div', { class: 'st st-size' }, step('st-out', 'minus', 'Zoom out', '-', 0.8), figure, step('st-in', 'plus', 'Zoom in', '+', 1.25), slot('status-fit')),
    h('div', { class: 'st st-say' }, tool, slot('status-prompt')), snaps,
    h('div', { class: 'st st-scale' }, scale), h('div', { class: 'st st-at' }, X.el, Y.el), paper,
    h('div', { class: 'st st-list' }, slot('status-markups')));

  // ---- where the cursor is --------------------------------------------------------------------
  // From the bottom left corner of the sheet as it is seen, or of the view the cursor is in if that has a scale of its own, in
  // metres: what is read here is what the Length tool measures there. Without a scale in millimetres of paper.
  let mouse = null, asked = 0;
  const far = (points, mpp) => (mpp ? `${(points * mpp).toFixed(Math.abs(points * mpp) < 1000 ? 2 : 1)} m` : `${Math.round(points * MM)} mm`);
  function paintPlace() {
    asked = 0;
    if (!app.look.pc) return;
    const { w, h: high } = app.viewer.size, p = mouse && app.doc ? app.viewer.toPage(mouse.x, mouse.y) : null, on = !!p && p.x >= 0 && p.y >= 0 && p.x <= w && p.y <= high, at = on ? app.scales.placeOf(app.doc.pageIndex, p, high) : null;
    say(X.v, at ? far(at.x, at.mpp) : '');
    say(Y.v, at ? far(at.y, at.mpp) : '');
  }
  const placeLater = () => { if (!asked && app.look.pc) asked = requestAnimationFrame(paintPlace); };
  window.addEventListener('pointermove', e => {
    if (e.pointerType === 'touch') return;
    const was = mouse;
    mouse = stage.contains(e.target) ? { x: e.clientX, y: e.clientY } : null;
    if (mouse || was) placeLater();
  }, { passive: true });
  document.documentElement.addEventListener('pointerleave', () => { mouse = null; placeLater(); });

  // ---- drawing it --------------------------------------------------------------------------------
  function paintZoom() { if (app.doc) { say(figure, `${percent()}%`); figure.setAttribute('aria-label', `Zoom, ${percent()}%`); } }
  let filled = '', gone = 0, due = false;
  const prompt = document.getElementById('hint'), words = document.createRange();
  const cut = () => { if (!prompt.firstChild) return false; words.selectNodeContents(prompt); return words.getBoundingClientRect().width > prompt.getBoundingClientRect().width + 0.05; };
  /**
   * What does not fit goes, the least needed first, until the next step can be read whole. Worked out by measuring. What has gone
   * stays away until another tool, sheet or width: nothing in the bar moves with every step.
   */
  function fold() {
    due = false;
    if (app.look.phone || !app.doc) return;
    const list = FOLDS[app.look.name];
    status.classList.remove(...FOLDS.pc);
    status.classList.add(...list.slice(0, gone));
    for (let over; gone < list.length && ((over = status.scrollWidth > status.clientWidth) || cut()); status.classList.add(list[gone++])) {
      if (!over && (list[gone] === 'no-zoom' || (list[gone] === 'no-marks' && app.look.pc && app.snap.takes(app.tool)))) break;
    }
    prompt.title = app.look.pc && cut() ? prompt.textContent : '';
  }
  /** Once all that changes has changed. */
  const foldLater = () => { if (!due) { due = true; queueMicrotask(fold); } };
  new MutationObserver(foldLater).observe(prompt, { childList: true, characterData: true, subtree: true });
  function paint() {
    if (!app.doc) return;
    say(tool, TOOL_NAME[app.tool] || '');
    const s = app.scales.label(app.doc.pageIndex), none = s === 'not set';
    // "5 scales" says already what it is about.
    named.hidden = none || /scales$/.test(s);
    say(ratio, none ? 'Scale not set' : s);
    ratio.classList.toggle('st-none', none);
    const { w, h: high } = app.viewer.size;
    say(paper, `${Math.round(w * MM)} × ${Math.round(high * MM)} mm`);
    say(many, String(app.markups.reduce((n, m) => n + (m.type !== 'legend'), 0)));
    if (app.look.phone) markups.removeAttribute('aria-pressed'); else markups.setAttribute('aria-pressed', String(app.table.open));
    if (app.look.pc) { pages.title = 'Sheets. Click the figures at the end to type a number.'; figure.title = 'Zoom: type a figure or choose one'; markups.title = 'Markups table   Alt+L'; } else for (const b of [pages, figure, markups]) b.removeAttribute('title');
    paintZoom(); paintSnaps(); placeLater();
    const now = `${app.look.name} ${app.look.tall} ${app.tool} ${pages.textContent} ${ratio.textContent} ${word.textContent} ${many.textContent} ${paper.textContent} ${app.look.pad ? app.snap.kinds.map(k => k.on) : ''}`;
    if (filled !== now) { filled = now; gone = 0; foldLater(); }
  }
  for (const e of ['state', 'page', 'snap', 'overlay', 'table', 'change']) app.on(e, paint);
  app.on('view', () => { paintZoom(); placeLater(); });
  app.on('look', () => { buildSnaps(); filled = ''; if (typing) typing.blur(); paint(); });
  new ResizeObserver(() => { gone = 0; fold(); }).observe(status);
  buildSnaps();
}
