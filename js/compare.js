// Compare two revisions: another PDF is laid over the drawing, and what differs shows in colour.
import { icon } from './icons.js';

export function initCompare(app) {
  const { h } = app.ui;
  let other = null;       // { pdf, name, view: the half it is laid over (app.views); its bar shows when that one is in hand }
  const pick = h('input', { type: 'file', accept: 'application/pdf,.pdf', hidden: true });
  const bar = h('div', { id: 'comparebar', class: 'stage-ui', hidden: true });
  document.body.append(pick);
  app.el.stage.append(bar);
  new ResizeObserver(() => { if (other) app.el.stage.style.setProperty('--comparebar', `${bar.offsetHeight}px`); }).observe(bar);

  function paint() {
    const here = !!other && other.view === app.view;
    bar.hidden = !here;
    app.el.stage.classList.toggle('comparing', here);
    bar.textContent = '';
    if (!here) return;
    const key = (c, t) => h('span', { class: 'cmp-key' }, h('span', { class: 'sw', style: `--c:${c}` }), t);
    bar.append(
      h('span', { class: 'cmp-name' }, `Compared with ${other.name}`),
      key('var(--here)', 'only in this drawing'), key('var(--there)', 'only in the other'),
      h('button', { class: 'tb icon', 'aria-label': 'Stop comparing', html: icon('close'), onclick: () => stop() }));
  }

  /** `view`: only if it is there. */
  function stop(view = null) {
    if (!other || (view && other.view !== view)) return;
    const { pdf, view: { viewer } } = other;
    other = null;
    viewer.setCompare(null);
    app.closePdf(pdf);
    paint();
  }
  /** Something else is laid over the drawing now (carry.js, overlay.js). */
  app.on('split', () => { if (other) paint(); });
  function taken() { const { pdf } = other; other = null; paint(); setTimeout(() => app.closePdf(pdf), 0); }

  async function begin(file) {
    app.ui.busy('Opening the other revision…');
    try {
      const pdf = await app.loadPdfjs(new Uint8Array(await file.arrayBuffer()));
      stop();
      other = { pdf, name: file.name, view: app.view };
      app.viewer.setCompare(pdf, null, taken);
      paint();
      const mine = app.doc.pageCount, theirs = pdf.numPages;
      app.ui.toast(theirs === 1 || theirs === mine ? 'Grey is the same in both. Colour is what changed.' : `The other PDF has ${theirs} pages and this one has ${mine}: pages are matched by number.`);
    } catch (e) {
      console.error(e);
      app.ui.alert('That file would not open', 'It may not be a PDF, or it may be damaged.');
    } finally { app.ui.busy(null); }
  }
  pick.addEventListener('change', e => { const f = e.target.files[0]; e.target.value = ''; if (f && app.doc) begin(f); });

  /** From the More menu: choose the other revision, or stop if a comparison is on. */
  function start() {
    app.ui.closeSheet({ soft: true });
    if (other) return stop();
    pick.click();
  }

  app.compare = { start, stop, begin, get on() { return !!other; } };
}
