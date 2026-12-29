// Test helpers for driving the app from the browser console on this PC:
//   await import('/tests/harness.js')
// T.drag / T.tap act at page coordinates; files the app hands over are saved to tests/out/ instead of downloaded.
const app = window.redline, st = app.el.stage;
window.__errs = window.__errs || [];
window.addEventListener('error', e => window.__errs.push(String(e.message)));
window.addEventListener('unhandledrejection', e => window.__errs.push(`rejected: ${String((e.reason && e.reason.message) || e.reason)}`));

window.T = {
  wait: ms => new Promise(r => setTimeout(r, ms)),
  c(px, py) { const r = st.getBoundingClientRect(), v = app.viewer.view; return [r.left + px * v.scale + v.tx, r.top + py * v.scale + v.ty]; },
  ev(type, x, y, target) {
    (target || st).dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y, pointerId: 7, pointerType: 'mouse', button: 0, buttons: type === 'pointerup' ? 0 : 1, isPrimary: true }));
  },
  drag(x1, y1, x2, y2, n = 6) {
    const [a, b] = this.c(x1, y1), [c, d] = this.c(x2, y2);
    this.ev('pointerdown', a, b, document.elementFromPoint(a, b) || st);
    for (let i = 1; i <= n; i++) this.ev('pointermove', a + ((c - a) * i) / n, b + ((d - b) * i) / n);
    this.ev('pointerup', c, d);
  },
  tap(x, y) { const [a, b] = this.c(x, y); this.ev('pointerdown', a, b, document.elementFromPoint(a, b) || st); this.ev('pointerup', a, b); },
  // ---- with a finger: until these, every pointer in the tests was a mouse ----
  finger(type, x, y, target, id = 11) {
    target.dispatchEvent(new PointerEvent(type, {
      bubbles: true, cancelable: true, clientX: x, clientY: y, pointerId: id, pointerType: 'touch', isPrimary: id === 11, width: 20, height: 20,
      button: type === 'pointermove' ? -1 : 0, buttons: type === 'pointerup' || type === 'pointercancel' ? 0 : 1, pressure: type === 'pointerup' ? 0 : 0.5,
    }));
  },
  /** Tap at a point of the page. */
  touch(x, y) {
    const [a, b] = this.c(x, y), t = document.elementFromPoint(a, b) || st;
    this.finger('pointerdown', a, b, t); this.finger('pointerup', a, b, t);
    t.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, clientX: a, clientY: b }));
  },
  /** Hold a finger still on a point of the page for this long, then lift it. */
  async hold(x, y, ms = 700) {
    const [a, b] = this.c(x, y), t = document.elementFromPoint(a, b) || st;
    this.finger('pointerdown', a, b, t);
    await this.wait(ms);
    this.finger('pointerup', a, b, t);
    t.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, clientX: a, clientY: b }));
  },
  /** Slide a finger along points of the page, [[x, y], ...], and lift at the last. */
  async slide(points, step = 16) {
    const at = points.map(p => this.c(p[0], p[1])), t = document.elementFromPoint(...at[0]) || st;
    this.finger('pointerdown', ...at[0], t);
    for (let i = 1; i < at.length; i++) {
      for (let j = 1; j <= 4; j++) { this.finger('pointermove', at[i - 1][0] + ((at[i][0] - at[i - 1][0]) * j) / 4, at[i - 1][1] + ((at[i][1] - at[i - 1][1]) * j) / 4, t); if (step) await this.wait(step); }
    }
    this.finger('pointerup', ...at[at.length - 1], t);
  },
  /** Object snaps on or off. */
  snaps(on) { if (app.snap && app.snap.on !== on) app.snap.toggle(on); },
  /** Put a file into one of the app's hidden file pickers, as if the user had chosen it. */
  async choose(inputId, url, name, type) {
    const blob = await (await fetch(url)).blob();
    const dt = new DataTransfer();
    dt.items.add(new File([blob], name, { type: type || blob.type }));
    const input = typeof inputId === 'string' ? document.getElementById(inputId) : inputId;
    input.files = dt.files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
  },
  saved: [],
  /** An empty app with this drawing open. Object snaps are off, so that points lie where a test puts them; T.snaps(true) brings them back. */
  async fresh(url, name) {
    this.snaps(false);
    const store = await import('/js/store.js');
    for (const d of await store.listDocs()) await app.removeStored(d.id);
    // What is remembered from one drawing to the next: names, jobs, trades, stamps, answers about a set.
    for (const k of ['me', 'jobs', 'trades', 'lists', 'reviewStamps', 'reviewStamp', 'setFine', 'setBlocks']) delete app.prefs[k];
    app.savePrefs();
    await app.openBytes(name || url.split('/').pop(), new Uint8Array(await (await fetch(url)).arrayBuffer()));
  },
};

// Finished files go to tests/out/ so they can be opened and checked.
app.ui.deliver = async (bytes, name, mime, note) => {
  await fetch(`/__save?name=${encodeURIComponent(name)}`, { method: 'POST', body: bytes });
  window.T.saved.push({ name, size: bytes.length || bytes.byteLength || bytes.size, mime, note });
};
export default window.T;
