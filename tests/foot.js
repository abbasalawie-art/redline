// What stands at the foot of the drawing, and whether any of it lies over anything else there or runs out of it. Runs in the page:
//   const { seen, meet, sweep } = foot({ app, T, ok, shot, until, tag });
export function foot({ app, T, ok, shot, until, tag }) {
  const $ = id => document.getElementById(id), { stage } = app.el;
  const NAMES = ['setbar', 'comparebar', 'carrybar', 'pinchip', 'layerchip', 'alikework', 'workbar', 'polybar', 'toast', 'hint', 'btn-prev', 'btn-next', 'btn-fit'], seen = e => !!e && stage.contains(e) && !e.hidden && e.getClientRects().length > 0;
  /** Which of them lie over one another, or run out of the drawing. */
  function meet() {
    const st = stage.getBoundingClientRect(), on = NAMES.filter(n => seen($(n))).map(n => [n, $(n).getBoundingClientRect()]), out = on.filter(([, a]) => a.top < st.top - 1 || a.bottom > st.bottom + 1 || a.left < st.left - 1 || a.right > st.right + 1).map(([n]) => `${n} outside`);
    on.forEach(([n, a], i) => { for (const [m, b] of on.slice(i + 1)) if (a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1) out.push(`${n} over ${m}`); });
    // And within each of them: nothing runs out of it, nothing in it lies over anything, and what it says is not squeezed into a column of single words.
    for (const [n, a] of on.filter(([n]) => /bar$/.test(n))) {
      const parts = [...$(n).querySelectorAll('button, b, .set-say span, .carry-say > span, .cmp-key')].filter(e => e.getClientRects().length && !e.parentElement.closest('button')).map(e => [e, e.getBoundingClientRect()]);
      if (parts.some(([, r]) => r.left < a.left - 1 || r.right > a.right + 1 || r.top < a.top - 1 || r.bottom > a.bottom + 1)) out.push(`${n} runs over its edge`);
      if (parts.some(([, r], k) => parts.slice(k + 1).some(([, q]) => r.left < q.right - 1 && q.left < r.right - 1 && r.top < q.bottom - 1 && q.top < r.bottom - 1))) out.push(`${n} is over itself`);
      if (parts.some(([e, r]) => e.matches('b') && r.width < 150 && r.height > 2.5 * parseFloat(getComputedStyle(e).fontSize))) out.push(`${n} is squeezed`);
    }
    // The two chips stand on what is below them, not somewhere above it.
    for (const [n, c] of on.filter(([n]) => n === 'pinchip' || n === 'layerchip')) { const below = Math.min(st.bottom, ...on.filter(([m, b]) => m !== n && b.top >= c.bottom - 1 && b.left < c.right + 8).map(([, b]) => b.top)); if (below - c.bottom > 80) out.push(`${n} hangs ${Math.round(below - c.bottom)} above what is below it`); }
    return out;
  }
  /** With what is there now: every way in which the rest of them can be there as well. */
  async function sweep(what, bars) {
    ok(bars.every(b => seen($(b))), `${what}: ${bars.join(' and ') || 'no bar'} there`); const bad = new Set(); let n = 0;
    for (const chips of ['', 'pins', 'layers', 'pins, layers']) for (const work of ['', 'alikework', 'workbar']) for (const poly of [false, true]) {
      let end = null;
      if (chips.includes('pins')) app.setAway(m => m.trade !== 'Fire', 'Fire: 2 of 3'); else app.setAway(null);
      $('layerchip').hidden = !chips.includes('layers'); $('layerchip').lastChild.textContent = '2 layers hidden';
      if (work) { const into = work === 'alikework' ? $('alikework') : null; if (into) into.hidden = false; app.work.run('Counting', async job => { job.say('Searching sheet 3 of 9…', 2, 9); await new Promise(res => { end = res; }); }, { into }); }
      $('polybar').hidden = !poly; app.ui.toast('What was done, in a few words. Undo brings it back.'); window.dispatchEvent(new Event('resize')); await T.wait(140);
      n++; for (const b of meet()) bad.add(`${b} (${[chips, work, poly && 'a shape'].filter(Boolean).join(', ') || 'a message'})`);
      if (chips === 'pins, layers' && work === 'alikework' && !poly) await shot(`${tag}-${what.replace(/[^a-z]+/gi, '-')}`);
      if (end) { end(); await until(() => !app.work.on); } $('alikework').hidden = $('polybar').hidden = $('toast').hidden = true;
    }
    $('layerchip').hidden = true; app.setAway(null); ok(!bad.size, `${what}: nothing lies over anything in ${n} ways${bad.size ? `: ${[...bad].slice(0, 8).join('; ')}` : ''}`);
  }
  return { seen, meet, sweep };
}
