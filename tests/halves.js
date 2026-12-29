// Two sheets side by side, for the tests that have more than that to look at (together-split*.js). Runs in the page:
//   const { part, calm, take, over, to, drawn, faint, onSheet, whole, begin, key } = halves({ app, T, hand, ok, log, until, touch });
export function halves({ app, T, hand, ok, log, until, touch }) {
  const $ = id => document.getElementById(id), { split } = app;
  /** Both sheets are drawn, and nothing goes on any more. */
  const calm = async () => { await until(() => $('busy').hidden && !app.opening() && app.views.every(v => v.viewer.page && !v.viewer.turning && !v.viewer.working && !v.el.layer.classList.contains('loading'))); await T.wait(80); };
  const part = async (what, fn) => { log(`--- ${what}`); try { await fn(); } catch (e) { ok(false, `${what}: ${e.stack || e.message}`); } finally { app.ui.closeSheet(); for (let i = 0; i < 2; i++) if (app.alike.showing) app.alike.close(); app.setTool('select'); app.select(null); app.setAway(null); await calm().catch(() => {}); } };
  /** The other half is pressed, beside its sheet. */
  const over = async () => { const was = split.act, r = document.querySelector('.glass').getBoundingClientRect(), x = r.left + r.width / 2, y = r.bottom - 30; await (touch ? hand.tap(x, y) : hand.click(x, y)); const went = await until(() => split.act !== was, 3000); await calm(); return went; };
  const to = async i => { if (split.act !== i) await over(); return split.act === i; };
  /** The same with Ctrl+1: that presses nothing on the sheet. */
  const take = async i => { if (split.act !== i) split.take(i); await calm(); return split.act === i; };
  /** What is drawn on the sheet of half `i`: the ids of the markups. `faint`: those that are. `onSheet`: what should be there; of the drawing in hand, or of `list`. */
  const groups = i => [...app.views[i].el.marks.children], drawn = i => groups(i).map(g => g.getAttribute('data-id')), faint = i => groups(i).filter(g => Number(getComputedStyle(g).opacity) < 0.5).map(g => g.getAttribute('data-id'));
  const onSheet = (i, list = app.markups) => list.filter(m => m.page === app.views[i].page).map(m => m.id), whole = (i, list) => JSON.stringify(drawn(i)) === JSON.stringify(onSheet(i, list));
  const key = k => document.querySelector(`.alike [data-k="${k}"]`);
  /** The symbol at a point of the sheet is tapped with "Count all alike", and what is found on this sheet is there. */
  const begin = async ([x, y]) => { app.alike.start(); app.viewer.setView({ scale: 1.6, tx: 200 - x * 1.6, ty: 200 - y * 1.6 }); await T.wait(80); (touch ? T.touch : T.tap).call(T, x + 2.8, y); await until(() => app.alike.showing && !app.alike.run.busy); };
  return { part, calm, over, to, take, drawn, faint, onSheet, whole, key, begin };
}
