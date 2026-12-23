// The tool rail: a button for each tool, or for a few that belong together, and the lock that keeps a tool in the hand.
import { icon } from './icons.js';
import { RAIL, TOOL_NAME } from './tooldefs.js';

export function initRail(app) {
  const { h, toast } = app.ui, rail = document.getElementById('rail');
  const last = {};        // rail entry → the tool it used last
  for (const entry of RAIL) {
    if (!entry) { rail.append(h('div', { class: 'rail-gap' })); continue; }
    rail.append(h('button', {
      class: entry.tools.length > 1 ? 'tool more' : 'tool', 'data-rail': entry.id, 'aria-label': entry.label, html: `${icon(entry.id)}<span>${entry.label}</span>`,
      onclick: () => {
        // Tapping the tool already in hand puts it down again.
        if (entry.id === 'select' || entry.tools.includes(app.tool)) return app.setTool('select');
        return entry.open ? entry.open(app) : app.setTool(entry.first ? entry.tools[0] : last[entry.id] || entry.tools[0]);
      },
    }));
  }
  const lockBtn = h('button', {
    class: 'tool lock', 'aria-label': 'Keep the tool on',
    onclick: () => { app.lock = !app.lock; app.ui.refresh(); toast(app.lock ? 'Tool stays on until you change it' : 'Back to Select after each markup'); },
  });
  rail.append(lockBtn);
  // On a phone the rail scrolls sideways: fade the edge that has more tools past it.
  const railEdges = () => {
    rail.classList.toggle('more-left', rail.scrollLeft > 2);
    rail.classList.toggle('more-right', rail.scrollLeft + rail.clientWidth < rail.scrollWidth - 2);
  };
  rail.addEventListener('scroll', railEdges, { passive: true });
  window.addEventListener('resize', railEdges);
  requestAnimationFrame(railEdges);

  /** Light the button of the tool in hand. */
  function refresh() {
    for (const entry of RAIL) {
      if (!entry) continue;
      const on = entry.tools.includes(app.tool);
      if (on) last[entry.id] = app.tool;
      const btn = rail.querySelector(`[data-rail="${entry.id}"]`);
      btn.setAttribute('aria-pressed', String(on));
      // A button that stands for several tools wears the one it will pick up.
      const shown = entry.shows ? last[entry.id] || entry.tools[0] : null;
      if (shown && btn.dataset.shown !== shown) { btn.dataset.shown = shown; btn.innerHTML = `${icon(shown)}<span>${TOOL_NAME[shown]}</span>`; btn.setAttribute('aria-label', TOOL_NAME[shown]); }
    }
    lockBtn.setAttribute('aria-pressed', String(app.lock));
    lockBtn.innerHTML = `${icon(app.lock ? 'lock' : 'unlock')}<span>${app.lock ? 'Locked' : 'Lock'}</span>`;
  }

  app.on('state', refresh);
}
