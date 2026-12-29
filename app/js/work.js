// Work that takes a while: reading a set, counting on every sheet, placing stamps, making lists. One at a time, because each of them fills the
// memory of an iPad by itself. It says how far it is and can be stopped, and one can go on drawing meanwhile, except while the drawing itself
// is being changed or drawn out (ALONE).
//
//   const got = await app.work.run('Counting', async job => {
//     for (let i = 0; i < n; i++) { job.say(`Searching sheet ${i + 1} of ${n}…`, i, n); ...; if (!await job.breath()) return null; }
//     return result;
//   });
//
// `got` is null if it was stopped, or never begun because something else was still at work and the person chose to wait. Also if the drawing it is
// about was closed or got other pages meanwhile: from then on pdf.js gives no answer at all, and whoever waits for one would wait for ever, with every
// long job that comes after him. Work on other PDFs says so with `of: null`.
const ALONE = new Set(['Placing the stamps', 'Making the lists']);
const small = s => s.charAt(0).toLowerCase() + s.slice(1);

/** What work that was called off throws, if it has to throw something. */
export const STOPPED = new Error('stopped');
/** Settles with true when this PDF is closed. `end` stops looking. */
function shut(pdf) {
  let look, end = () => clearInterval(look);
  return { end, over: new Promise(done => { look = setInterval(() => { if (pdf.loadingTask && pdf.loadingTask.destroyed) { end(); done(true); } }, 100); }) };
}
/** What pdf.js is asked for outside of long work, as long as its PDF is open: STOPPED is thrown if it is closed meanwhile. */
export async function whileOpen(pdf, asked) {
  const is = () => !!pdf.loadingTask && pdf.loadingTask.destroyed, gone = shut(pdf);
  try { return await Promise.race([asked(), gone.over.then(() => { throw STOPPED; })]); } catch (e) { throw is() ? STOPPED : e; } finally { gone.end(); }          // asked only after it was closed, pdf.js throws something of its own
}

// As soon as the hand has been heard and the screen drawn. Unlike a timer it is as quick in a window that is covered by another.
const next = []; let post = null;
function soon(fn) {
  if (!post) { const { port1, port2 } = new MessageChannel(); port1.onmessage = () => next.shift()(); post = () => port2.postMessage(0); }
  next.push(fn); post();
}
/**
 * A picture that is not for the stage, of a list or to look for a clear place in: until it is there, or `signal` (job.signal) says that nobody wants it
 * any more. pdf.js draws in slices and waits for the next frame of the screen before each: of three hundred small pictures that was most of the
 * time, and with another window over this one there is no next frame, so that the work stood still until one came back.
 */
export async function offStage(page, task, signal = null) {
  task.onContinue = soon;
  try { for (const { renderTasks } of page._intentStates.values()) for (const t of renderTasks || []) if (t.task === task) t._useRequestAnimationFrame = false; } catch { /* another pdf.js: at the pace of the screen */ }
  if (!signal) return task.promise;
  const off = () => task.cancel();
  if (signal.aborted) off(); else signal.addEventListener('abort', off);
  try { return await task.promise; } finally { signal.removeEventListener('abort', off); }
}

export function initWork(app) {
  const { h } = app.ui, $ = id => document.getElementById(id);
  const bar = h('div', { id: 'workbar', class: 'stage-ui', hidden: true });
  app.el.stage.append(bar);
  let now = null;          // what is at work: { name, text, stop(), over: settles once it has really ended }

  /** The sentence, the bar and Stop. */
  function face(stop) {
    const text = h('span', { class: 'work-text' }), done = h('i'), line = h('div', { class: 'work-line', role: 'progressbar', 'aria-valuemin': 0, 'aria-valuemax': 100 }, done);
    const button = h('button', { type: 'button', class: 'btn slim', onclick: () => { button.disabled = true; stop(); } }, 'Stop');
    const box = h('div', { class: 'work' }, h('div', { class: 'work-say' }, text, line), button);
    return { box, show(says, n, of) {
      text.textContent = says; line.setAttribute('aria-valuetext', says); line.setAttribute('aria-label', says);
      const part = of > 0 ? Math.max(0, Math.min(1, n / of)) : null;
      line.classList.toggle('unsure', part === null);                             // how much there is to do is not known yet
      if (part === null) line.removeAttribute('aria-valuenow'); else line.setAttribute('aria-valuenow', Math.round(part * 100));
      done.style.width = part === null ? '' : `${part * 100}%`;
    } };
  }

  /**
   * Do a piece of long work. `into`: the box of whoever asked, if the bar is to stand in there. `alone`: nothing else can be done meanwhile;
   * in a box of its own that is so anyway. `of`: the PDF it needs open, the one in view if nothing is said.
   */
  async function run(name, work, { into = null, alone = ALONE.has(name), of = app.doc && app.doc.pdf } = {}) {
    while (now) {
      const it = now, pick = await app.ui.choose(`Still ${small(it.name)}`, [it.text, 'Redline does one long job at a time.'].filter(Boolean).join(' '), ['Wait', 'Stop it and go on']);
      if (pick !== 1) return null;
      if (now === it) { it.stop(); await it.over; }
    }
    let stopped = false, end, last = 0;
    const off = new AbortController(), halt = () => { stopped = true; off.abort(); };
    const gone = of && shut(of);
    const me = now = { name, text: '', stop: halt, over: new Promise(res => { end = res; }) }, { box, show } = face(me.stop), veil = alone && !into;
    const say = (text, n, of) => { if (now !== me) return; me.text = /[.!?…]$/.test(text) ? text : `${text}.`; show(text, n, of); };
    if (into) into.replaceChildren(box); else if (veil) { $('busy').append(box); $('busy').dataset.work = ''; app.ui.busy(name); } else { bar.replaceChildren(box); bar.hidden = false; }
    say(`${name}…`);
    try {
      const its = work({
        say, get stopped() { return stopped; },
        /** For what takes long by itself and can be broken off: a dense sheet is drawn for many seconds on an iPad, and Stop is not to wait for its last line. */
        signal: off.signal,
        /** Let the screen draw and the hand be heard. False once it was stopped. Asked often it costs nothing: it waits only when it is time to. */
        async breath() { if (performance.now() - last > 12) { await new Promise(document.hidden ? soon : res => setTimeout(res)); last = performance.now(); } return !stopped; },
      }), got = await (gone ? Promise.race([its, gone.over.then(() => { halt(); return null; })]) : its);
      return stopped ? null : got ?? null;
    } catch (e) {
      if (!stopped) throw e;
      return null;                                                               // what was taken from under it by Stop is no fault
    } finally {
      if (gone) gone.end();
      box.remove();
      if (!into && !veil) bar.hidden = true;
      if (veil) { delete $('busy').dataset.work; app.ui.busy(null); }
      now = null; end();
    }
  }

  /** What lies over everything while something is no job of its own, but takes a dense sheet longer than one waits without a word: `put(text)` says what, `off()` takes it away. `stop` is what its button does. */
  function cover(stop) {
    const veil = $('busy'), { box, show } = face(() => { off(); stop(); }); let said = '';
    const off = () => { if (!said) return; box.remove(); delete veil.dataset.work; if ($('busy-text').textContent === said) app.ui.busy(null); said = ''; };          // what others say there stays
    return { put(text) { if (!said) veil.append(box); veil.dataset.work = ''; app.ui.busy(said = text); show(text, 0, 0); }, off };
  }

  app.work = { run, cover, get on() { return now ? now.name : null; }, /** Settles once it has ended. */ stop() { if (!now) return Promise.resolve(); now.stop(); return now.over; } };
}
