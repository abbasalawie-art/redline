// The tools (#rail): a button for each, in the order of tooldefs.js. On the PC and the iPad all 24 are there; on the iPad they
// stand at the side the person chose (prefs.toolSide, in Settings). On the phone a row of six: five of the person's own
// (prefs.dock) and All tools, which brings the 24 up from below. Holding one of those puts it in the row.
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
  /** The person's own five: Select first, then what was put there, filled up with what is there to begin with. */
  function own5() {
    const kept = (Array.isArray(app.prefs.dock) ? app.prefs.dock : []).filter((id, i, all) => byId.has(id) && all.indexOf(id) === i);
    return [...new Set([DOCK[0], ...kept, ...DOCK])].slice(0, DOCK.length);
  }
  /** What stands in the row. A tool that is not one of the five stands in the last place while it is in the hand. */
  function row() {
    const ids = own5(), now = inHand();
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
    const title = own.closest('.sheet-card').querySelector('h2');
    title.after(h('span', { class: 'all-tools-note' }, `Hold one to keep it in the row ${app.look.tall ? 'below' : 'at the side'}`));
    grid = own;
    paint();
  }
  /** What holding a tool offers while all of them are up: the four of the row that can give up their place. Select stays. */
  function swapRows(e) {
    const b = grid && e.target.closest && e.target.closest('.all-tools .tool'), t = b && byId.get(b.dataset.rail);
    if (!t || t.id === DOCK[0]) return null;
    const ids = own5();
    if (ids.includes(t.id)) return [{ title: `${t.name} is in the row already`, icon: t.icon, off: true }];
    return [{ title: `Put ${t.name} in the row`, off: true }, ...ids.filter(id => id !== DOCK[0]).map(id => ({
      title: `In place of ${byId.get(id).name}`, icon: byId.get(id).icon,
      onclick: () => { app.prefs.dock = ids.map(x => (x === id ? t.id : x)); app.savePrefs(); paint(); app.ui.toast(`${t.name} is in the row now`); },
    }))];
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

  /** Left-handed: the tools at the left of the drawing, the strip with the panels at the right. Only the iPad has the two sides. */
  function sideSetting() {
    if (!app.look.pad) return null;
    const seg = h('div', { class: 'seg wide', id: 'set-tools', role: 'group', 'aria-label': 'Tools' }), now = () => (app.prefs.toolSide === 'left' ? 'left' : 'right');
    const show = () => { for (const b of seg.children) b.setAttribute('aria-pressed', String(b.dataset.side === now())); };
    seg.append(...[['right', 'Right'], ['left', 'Left']].map(([id, name]) => h('button', { 'data-side': id, onclick: () => { app.prefs.toolSide = id; app.savePrefs(); app.layout.arrange(); show(); } }, name)));
    show();
    return h('div', { class: 'field' }, h('label', {}, 'Tools'), seg, h('small', {}, 'While the iPad lies, the side of the drawing they stand on. The strip with the panels takes the other side.'));
  }
  // The menus and the settings are set up after the tools, in the same breath.
  queueMicrotask(() => { app.menu.attach(document.getElementById('sheet'), swapRows); app.ui.addSetting({ order: 25, build: sideSetting }); });
}
