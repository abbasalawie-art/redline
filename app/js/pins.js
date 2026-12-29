// Pins: a numbered marker on the drawing, with a status, a note and site photos.
import { icon } from './icons.js';
import { PIN_STATUS, statusOf, photosOf } from './shapes.js';
import { canvasBytes, newAssetId } from './assets.js';
import { tradeOf } from './trades.js';
import { dateText as day } from './days.js';

const INKS = ['#e11d2a', '#facc15', '#ffffff', '#111111'];

const watched = new WeakSet();
/**
 * While a box is open, its foot stands above the keyboard of a tablet and its head at the top, so that the field one types in and Done are both in
 * view. The keyboard lies over the page and says so only by what is left of it to see. For the panel beside the drawing the same: `box` is anything in it.
 */
export function aboveKeyboard(box) {
  const view = window.visualViewport, sheet = document.getElementById('sheet');
  if (!view || watched.has(box)) return;
  watched.add(box);
  let low = 0;
  const place = () => {
    const left = !box.isConnected, over = left || view.scale !== 1 ? 0 : window.innerHeight - view.height, up = over > 80;
    sheet.classList.toggle('keyboard', up);
    // The browser may have moved the page up under the keyboard as well: what is above is as far out of view.
    for (const [k, v] of [['--above', view.offsetTop], ['--keyboard', over - view.offsetTop]]) if (up) sheet.style.setProperty(k, `${Math.max(0, Math.round(v))}px`); else sheet.style.removeProperty(k);
    // It has less room now: what one types in stays in view.
    const on = document.activeElement, was = low;
    low = up ? Math.round(over - view.offsetTop) : 0;
    if (up && low !== was && sheet.contains(on) && on.matches('input, textarea')) on.scrollIntoView({ block: 'nearest' });
    if (left) watched.delete(box);
    if (left) for (const t of ['resize', 'scroll']) view.removeEventListener(t, place);
  };
  for (const t of ['resize', 'scroll']) view.addEventListener(t, place);
  new MutationObserver((_, me) => { if (!box.isConnected) { me.disconnect(); place(); } }).observe(sheet, { childList: true });
  place();
}

export function initPins(app) {
  const { h } = app.ui, assets = app.assets, $ = id => document.getElementById(id);
  let cur = null;               // the pin whose sheet is open
  let onPhoto = null;           // what to do with the next photo that comes back from the camera or the library
  const library = h('input', { type: 'file', accept: 'image/*', hidden: true });
  document.body.append(library);
  for (const input of [$('file-camera'), library]) {
    input.addEventListener('change', e => { const f = e.target.files[0]; e.target.value = ''; if (f && onPhoto) onPhoto(f); });
  }

  /** Change a pin and keep the change undoable. */
  function edit(m, fn) {
    const now = app.getMarkup(m.id);         // a photo can come in just after the sheet was closed
    if (!now) return;
    app.pushUndo();
    fn(now);
    app.changed();
  }
  const setPhotos = (m, list) => { m.photos = list; delete m.photo; };

  let finish = null;            // set while a photo is being drawn on: keeps it as it is now
  let keeping = Promise.resolve();            // done when every photo on its way is on its pin
  const onItsWay = p => { keeping = Promise.all([keeping, p]).catch(e => console.error(e)); };
  /**
   * Draw on a photo before it is kept: circle the fault, point at it.
   * Resolves with the asset to keep (a new one if anything was drawn), or null if cancelled. Closing the sheet keeps it as well:
   * a photo from the camera is nowhere else on the device.
   */
  function drawOn(box, a) {
    if (finish) finish();         // one at a time: a double tap, or a second photo, must not leave the first one waiting for ever
    return new Promise(done => {
      let mine = null;
      const over = () => { if (finish === mine) finish = null; }, resolve = v => { over(); done(v); };
      finish = mine = () => resolve(a);
      const img = new Image();
      img.onload = () => {
        if (finish !== mine) return;
        const canvas = h('canvas', { class: 'photo-pad', width: a.w, height: a.h });
        const ctx = canvas.getContext('2d');
        const strokes = [];
        let ink = INKS[0], live = null;
        const paint = () => {
          ctx.drawImage(img, 0, 0, a.w, a.h);
          ctx.lineCap = 'round'; ctx.lineJoin = 'round';
          for (const s of strokes) {
            ctx.strokeStyle = s.ink; ctx.lineWidth = s.w;
            ctx.beginPath();
            s.pts.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])));
            if (s.pts.length === 1) ctx.lineTo(s.pts[0][0] + 0.1, s.pts[0][1]);
            ctx.stroke();
          }
        };
        const at = ev => { const r = canvas.getBoundingClientRect(); return [((ev.clientX - r.left) / r.width) * a.w, ((ev.clientY - r.top) / r.height) * a.h]; };
        canvas.addEventListener('pointerdown', ev => {
          ev.preventDefault();
          try { canvas.setPointerCapture(ev.pointerId); } catch { /* pointer already gone */ }
          live = { ink, w: Math.max(4, Math.max(a.w, a.h) / 150), pts: [at(ev)] };
          strokes.push(live);
          paint();
        });
        canvas.addEventListener('pointermove', ev => {
          if (!live) return;
          const evs = ev.getCoalescedEvents ? ev.getCoalescedEvents() : [];
          for (const e2 of evs.length ? evs : [ev]) live.pts.push(at(e2));
          paint();
        });
        const end = () => { live = null; };
        canvas.addEventListener('pointerup', end);
        canvas.addEventListener('pointercancel', end);
        const chips = h('div', { class: 'row tight' }, INKS.map(c => {
          const b = h('button', { class: 'chip swatch', 'aria-pressed': String(c === ink), 'aria-label': 'Pen colour', onclick: () => { ink = c; for (const x of chips.querySelectorAll('.chip.swatch')) x.setAttribute('aria-pressed', String(x === b)); } },
            h('span', { class: 'sw', style: `--c:${c}` }));
          return b;
        }), h('button', { class: 'btn slim', onclick: () => { strokes.pop(); paint(); } }, 'Undo'));
        const keep = async () => {
          over();
          if (!strokes.length) return resolve(a);
          try {
            const bytes = await canvasBytes(canvas, 'image/jpeg', 0.85);
            resolve(await assets.put({ id: newAssetId(), kind: 'img', mime: 'image/jpeg', w: a.w, h: a.h, bytes, alpha: false }));
          } catch (e) { console.error(e); resolve(a); }
        };
        finish = mine = keep;
        paint();
        box.textContent = '';
        box.append(
          h('p', { class: 'muted' }, 'Draw on the photo to point something out, or just keep it as it is.'),
          canvas, chips,
          h('div', { class: 'row' },
            h('button', { class: 'btn', onclick: () => resolve(null) }, 'Cancel'),
            h('button', { class: 'btn primary', onclick: keep }, 'Keep photo')));
      };
      img.onerror = () => resolve(a);
      img.src = a.url;
    });
  }

  /** "Pin 5, Electrical": the trade came with the pin before, and decides who gets the defect. So it is the first thing one reads. */
  const titleOf = m => [`Pin ${m.n}`, tradeOf(m)].filter(Boolean).join(', ');

  /**
   * The box of a pin: note, photos, trade, date, status. On a pin that was just put down the cursor is in the note, and what is chosen is for the next
   * ones as well. What is typed stays under the cursor whatever else is pressed: the field is made once.
   */
  function open(m, isNew = false) {
    const ids = photosOf(m);
    // Nothing may come between the tap and the cursor in the note, or an iPad leaves the keyboard down. A pin that has photos is not a new one.
    return ids.length ? Promise.resolve(assets.load(ids)).then(() => show(m, isNew)) : show(m, isNew);
  }
  function show(m, isNew) {
    cur = m;
    const now = () => app.getMarkup(m.id) || m, box = h('div', { class: 'pin-box' });
    let note = m.note || '', typed = null;          // typed: { step, was, back } while letters go into the pin: the step from before the first of them, and what the note was
    /** Every letter goes into the pin at once: a page that dies, or that Safari closes behind another app, takes none of them with it. */
    const typing = () => {
      const p = app.getMarkup(m.id);
      if (!p) return;
      if (!typed || !app.undoStack.includes(typed.step)) typed = { was: p.note, back: app.untyped(), step: app.pushUndo() };
      p.note = note.replace(/\s+$/, '');
      app.typing();
    };
    const keepNote = () => {
      const text = note.replace(/\s+$/, ''), p = app.getMarkup(m.id), t = typed && app.undoStack.includes(typed.step) ? typed : null;
      typed = null;
      if (!p) return;
      if (!t) { if (text !== (p.note || '')) edit(p, x => { x.note = text; }); return; }
      if (text !== (t.was || '')) return app.changed();
      // The words are what they were: nothing has changed.
      if (t.was === undefined) delete p.note; else p.note = t.was;
      if (app.undoStack[app.undoStack.length - 1] === t.step) app.dropUndo();
      t.back(); app.ui.refresh();
    };

    async function gotPhoto(file) {
      app.ui.busy('Adding photo…');
      let a = null;
      try { a = await assets.fromFile(file, { max: 2000 }); }
      catch (e) { console.error(e); app.ui.toast('That photo would not open'); }
      finally { app.ui.busy(null); }
      if (!a) return;
      const kept = cur === m ? await drawOn(box, a) : a;
      if (kept) edit(m, x => setPhotos(x, [...photosOf(x), kept.id]));
      if (cur === m) main();
    }
    async function redraw(id) {
      const kept = await drawOn(box, assets.get(id));
      if (kept && kept.id !== id) edit(m, x => setPhotos(x, photosOf(x).map(p => (p === id ? kept.id : p))));
      if (cur === m) main();
    }

    const ta = h('textarea', { class: 'note-in', rows: 3, placeholder: 'What is it? e.g. Exit sign missing above door', 'aria-label': 'Note' });
    ta.value = note;
    ta.addEventListener('input', () => { note = ta.value; typing(); });
    const photos = h('div', { class: 'pin-photos' }), status = h('div', { class: 'pin-status' });
    const get = (pic, name, onclick) => h('button', { type: 'button', class: 'btn', 'aria-label': name, title: app.look.pc ? name : null, html: icon(pic, 24), onclick: () => { keepNote(); onclick(); } });
    const addTo = h('div', { class: 'note-photo' }, app.desktop ? null : get('camera', 'Take photo', () => $('file-camera').click()), get('photo', 'Choose photo', () => library.click()));

    function paintPhotos() {
      const list = photosOf(now()).map(id => assets.get(id)).filter(Boolean);
      photos.replaceChildren(...(list.length ? [h('div', { class: 'photo-grid' }, list.map(a => h('div', { class: 'photo-cell' },
        h('img', { src: a.url, alt: 'Photo for this pin' }),
        h('div', { class: 'row tight' },
          h('button', { class: 'btn slim', onclick: () => { keepNote(); onItsWay(redraw(a.id)); } }, 'Draw on it'),
          h('button', { class: 'btn slim danger', onclick: () => { keepNote(); edit(m, x => setPhotos(x, photosOf(x).filter(p => p !== a.id))); paintPhotos(); app.ui.guard(); } }, 'Remove')))))] : []));
    }
    function paintStatus() {
      const p = now(), is = statusOf(p);
      status.replaceChildren(h('div', { class: 'seg wide', role: 'group', 'aria-label': 'Status' }, Object.entries(PIN_STATUS).map(([id, st]) =>
        h('button', { 'data-key': id, 'aria-pressed': String(id === is), onclick: () => { keepNote(); if (id !== is) app.defects.change([m], { status: id }); app.ui.redraw(status, paintStatus); } }, st.label))),
      h('p', { class: 'muted small' }, is === 'open' ? 'Open: still to be dealt with.' : `${PIN_STATUS[is].label}${p.statusAt ? ` on ${day(p.statusAt)}` : ''}.`));
    }
    function title() { const card = box.closest('.sheet-card'), text = titleOf(now()); if (card) { card.querySelector('h2').textContent = text; card.setAttribute('aria-label', text); } }
    function main() {
      onPhoto = f => onItsWay(gotPhoto(f));
      paintPhotos(); paintStatus();
      box.replaceChildren(
        h('div', { class: 'note-row' }, ta, addTo), photos, app.defects.fields(m, { before: keepNote, after: title, isNew }) || '', status,
        h('p', { class: 'muted small' }, 'Notes, status and photos go into the site report and the lists for the trades. Photos are also added as pages at the back of the exported PDF.'),
        h('div', { class: 'row box-foot' },
          h('button', { class: 'btn danger', onclick: () => { app.ui.closeSheet(); app.select(m.id); app.deleteSelected(); } }, 'Delete'),
          h('button', { class: 'btn primary', onclick: () => app.ui.closeSheet() }, 'Done')));
    }

    main();
    app.ui.openSheet(titleOf(m), box, { onClose: () => { keepNote(); cur = null; onPhoto = null; if (finish) finish(); } });
    aboveKeyboard(box);
    if (isNew) ta.focus({ preventScroll: true });
  }

  app.pins = { open, kept: () => keeping };
}
