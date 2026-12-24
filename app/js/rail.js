// The tools (#rail): a button for each, in the order of tooldefs.js. On the PC and the iPad all 24 are there. On the phone
// a row of six: five of the person's own (prefs.dock) and All tools, which brings the 24 up from below.
import { icon } from './icons.js';
import { TOOLS } from './tooldefs.js';

const DOCK = ['select', 'cloudplus', 'callout', 'dim', 'pin'];

export function initRail(app) {
  const { h } = app.ui, rail = document.getElementById('rail');
  const byId = new Map(TOOLS.map(t => [t.id, t]));
  const inHand = () => TOOLS.find(t => t.tools.includes(app.tool));

  function press(t) {
    // Pressing the tool in hand puts it down again.
    if (t.tools.includes(app.tool)) app.setTool('select');
    else if (t.run) t.run(app); else app.setTool(t.id);
  }
  const tip = t => `${t.name}${t.revu ? `, ${t.revu} in Revu` : ''}${t.key ? `   ${t.key}` : ''}`;
  const button = (t, onclick = () => press(t)) => h('button', {
    class: 'tool', 'data-rail': t.id, 'aria-label': t.name, title: app.look.pc ? tip(t) : null, 'aria-pressed': String(t.tools.includes(app.tool)), html: `${icon(t.icon)}<span>${t.name}</span>`, onclick,
  });

  // ---- PC and iPad ----
  const groups = () => [1, 2, 3, 4].map(n => h('div', { class: 'tool-group', role: 'group' }, TOOLS.filter(t => t.group === n).map(t => button(t))));

  // ---- phone ----
  let grid = null;                  // the 24, while they are up
  /** The five of the row. A tool that is not one of them stands in the last place while it is in the hand. */
  function row() {
    const kept = (Array.isArray(app.prefs.dock) ? app.prefs.dock : []).filter((id, i, all) => byId.has(id) && all.indexOf(id) === i);
    const ids = [...kept, ...DOCK.filter(id => !kept.includes(id))].slice(0, DOCK.length), now = inHand();
    if (now && !ids.includes(now.id)) ids[ids.length - 1] = now.id;
    return ids;
  }
  /** Something else is taken from the row while all the tools are up: they go. */
  const putAway = () => { if (grid) app.ui.closeSheet({ soft: true }); };
  function allTools() {
    if (grid) return putAway();
    if (app.editing) app.commitEdit();
    const own = h('div', { class: 'all-tools' }, TOOLS.map(t => button(t, () => { putAway(); press(t); })));
    app.ui.openSheet('All tools', own, { beside: rail, onClose: () => { if (grid === own) { grid = null; paint(); } } });
    grid = own;
    paint();
  }
  const dock = () => [
    ...row().map(id => button(byId.get(id), () => { putAway(); press(byId.get(id)); })),
    h('button', { class: 'tool', 'data-rail': 'all', 'aria-label': 'All tools', 'aria-expanded': String(!!grid), html: `${icon('grid')}<span>All tools</span>`, onclick: allTools }),
  ];

  let drawn = '';                   // what stands in it now
  function paint() {
    const want = app.look.phone ? `phone ${row().join()}` : app.look.name;
    if (want !== drawn) { drawn = want; rail.replaceChildren(...(app.look.phone ? dock() : groups())); }
    for (const b of rail.querySelectorAll('.tool')) {
      const t = byId.get(b.dataset.rail);
      if (t) b.setAttribute('aria-pressed', String(t.tools.includes(app.tool))); else b.setAttribute('aria-expanded', String(!!grid));
    }
  }
  app.on('state', paint);
  app.on('look', () => { putAway(); paint(); });
}
