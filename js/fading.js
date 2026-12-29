// Only some of the pins, and the others faint. They are there still, but the hand goes through them: no tap, lasso, box, eraser, Tab or Select all takes
// one. A chip on the drawing says which are to be seen, and brings the others back. It is about the screen alone: files, reports and the table have all.
//   app.setAway(test, text)     test(markup): is it faded? `text` is for the chip: "Overdue: 7 of 30". Of this drawing, as it is now: what is drawn from
//                               here on is not faded, and neither is anything of another drawing. With null all are back. The same `test` with
//                               another text only changes the chip, as its number does while one works: another choice is another function.
//   app.away(markup)            is it faded?
//   app.inReach(markup)         can the hand take it: neither it nor one of its group is faded
//   event 'pins'                another choice, or another text
export function initFading(app) {
  const { h, icon } = app.ui;
  let now = null;               // { doc: id, test, text, of: the ids there were when it was chosen }

  const words = h('span'), chip = h('div', { id: 'pinchip', class: 'stage-ui', hidden: true, role: 'status' }, words,
    h('button', { type: 'button', class: 'tb icon', 'aria-label': 'Show all pins', title: 'Show all pins', html: icon('close'), onclick: () => app.setAway(null) }));
  const { stage } = app.el, message = document.getElementById('toast');
  stage.append(chip);
  function paint() { chip.hidden = !now; words.textContent = words.title = now ? now.text : ''; place(); }
  /** At the bottom left, above the bars that come and go there (tapping out a shape, comparing, checking). The note about hidden layers goes above this one by itself, and a message or the bar of long work does that would lie over it. */
  const WORK = '#workbar, #alikework';
  function place() {
    if (chip.hidden) return stage.style.removeProperty('--pinchip');
    const st = stage.getBoundingClientRect(), base = app.look.phone ? 64 : 12, right = chip.getBoundingClientRect().right;
    let up = base;
    for (const o of stage.querySelectorAll('.stage-ui')) {
      const r = o.getBoundingClientRect();
      if (o !== chip && o.id !== 'layerchip' && !o.matches(WORK) && r.width && r.top > st.top + 0.4 * st.height && r.left < right + 8) up = Math.max(up, st.bottom - r.top + 8);
    }
    chip.style.bottom = `${up}px`;
    const wide = Math.max(message.offsetWidth, ...[...stage.querySelectorAll(WORK)].map(o => o.offsetWidth));
    if (wide && st.left + (st.width - wide) / 2 < right + 8) stage.style.setProperty('--pinchip', `${up + chip.offsetHeight + 8}px`); else stage.style.removeProperty('--pinchip');
  }
  const watch = new ResizeObserver(place), watched = new WeakSet([chip]);
  function watchBars() { for (const e of [stage, message, ...stage.querySelectorAll('.stage-ui')]) if (!watched.has(e)) { watched.add(e); watch.observe(e); } }

  app.away = m => !!now && !!m && now.of.has(m.id) && !!now.test(m);
  app.inReach = m => !now || !(app.away(m) || (m.group && app.markups.some(x => x.group === m.group && x.page === m.page && app.away(x))));
  app.setAway = (test = null, text = '') => {
    if (!app.doc || typeof test !== 'function') test = null;
    if (test ? now && now.test === test && now.text === text : !now) return;
    if (test && now && now.test === test && now.doc === app.doc.id) { now.text = text; paint(); app.emit('pins'); return; }
    if (app.editing) app.commitEdit();
    now = test ? { doc: app.doc.id, test, text, of: new Set(app.markups.map(m => m.id)) } : null;
    if (now) { const left = app.picked().filter(m => !app.away(m)); if (left.length < app.picked().length) app.selectMany(left.filter(app.inReach).map(m => m.id)); }
    watchBars();
    paint();
    app.renderAll();
    app.emit('pins');
  };
  /** Somebody goes to these: if one of them is faded, all are back, and that is said. */
  app.bringBack = ms => { if (!now || !ms.some(app.away)) return; app.setAway(null); app.ui.toast('Showing all pins'); };

  /** Another drawing has all its pins. Nothing of it is drawn yet. */
  function drop() { now = null; paint(); app.emit('pins'); }
  app.on('doc', doc => { if (now && now.doc !== doc.id) drop(); });
  app.on('close', () => { if (now) drop(); });
}
