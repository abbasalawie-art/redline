// The Properties panel: what the bar has no room for. What a markup says, what it measures, who made it and when, its layer,
// its status, the replies on it, and the way back to how it came with the file; under that every field the bar has. For several
// markups what they have in common and what they come to together. With nothing picked, what there is on this sheet.
import { MEASURE_TYPES, TEXT_TYPES, measureOf, photosOf, fmtLength, fmtArea, statusOf } from './shapes.js';
import { isoOf } from './foreign.js';
import { PROPS } from './props.js';
import { TOOLS } from './tooldefs.js';
import { count, dayOf, onceAFrame, unlessPressed } from './panel-parts.js';

/** What can be given a comment here. The rest has words of its own (a note, a pin, the name of what is counted), or a figure in that place in Revu. */
const COMMENTED = new Set(['cloud', 'rect', 'ellipse', 'polygon', 'line', 'arrow', 'polyline', 'pen', 'hl']);
const NOT_HERE = new Set(['shape', 'row', 'mode', 'markColor', 'status']);         // of the tool, not of a markup; the status has a line of its own
const FEW = 12;                 // notes shown on one markup; the rest are a press away

export function initPropsPanel(app) {
  const { h, icon } = app.ui, top = h('div', {}), rest = h('div', {});
  const said = h('textarea', { class: 'note-in pp-says', rows: '2', 'aria-label': 'Comment', placeholder: 'Add a comment' });
  const comment = h('div', { class: 'pp-part', hidden: true }, h('h4', {}, 'Comment'), said);
  const list = h('div', { class: 'props-panel' }, top, comment, rest);

  const pic = (name, size = 18) => h('span', { class: 'pp-pic', html: icon(name, size) });
  const part = (title, ...kids) => { const all = kids.flat().filter(Boolean); return all.length ? h('div', { class: 'pp-part' }, title ? h('h4', {}, title) : null, all) : null; };
  const line = (name, value, cls = '') => (value ? h('div', { class: 'pp-line' }, h('span', { class: 'lbl' }, name), h('span', { class: cls }, value)) : null);
  const figure = (name, value) => line(name, value, 'num');
  const words = text => h('p', { class: 'pp-words' }, text);
  const pickWord = () => (app.look.pc ? 'Click' : 'Tap');
  /** What a kind of markup is drawn with, for the picture in front of its name. */
  const iconOf = m => {
    if (m.type === 'arrow' && m.head === 'none') return 'line';
    const own = { ext: 'kit', sig: 'sign', legend: 'legend' }[m.type], tool = own ? null : TOOLS.find(t => t !== '-' && t.tools && t.tools.includes(m.type));
    return own || (tool ? tool.icon : 'edit');
  };

  // ---- the comment ------------------------------------------------------------
  // It goes into the markup while it is typed, one undo step for as long as the cursor is in the field, and is kept a moment later.
  let about = null, typed = false, later = 0;
  function settle() {
    clearTimeout(later);
    if (!typed) return;
    typed = false;
    app.changed();
  }
  said.addEventListener('input', () => {
    const m = about && app.getMarkup(about);
    if (!m) return;
    if (!typed) { app.pushUndo(); typed = true; }
    const text = said.value.replace(/\r\n?/g, '\n').slice(0, 4000);
    if (text.trim()) m.says = text; else delete m.says;
    clearTimeout(later);
    later = setTimeout(settle, 1500);
    grow();
  });
  said.addEventListener('blur', settle);
  said.addEventListener('keydown', e => {
    if (e.key === 'Escape' || (e.key === 'Enter' && (e.ctrlKey || e.metaKey))) { e.preventDefault(); e.stopPropagation(); said.blur(); }
  });
  const grow = () => { said.style.height = ''; if (said.scrollHeight > said.clientHeight) said.style.height = `${Math.min(220, said.scrollHeight + said.offsetHeight - said.clientHeight)}px`; };
  function sayComment(m) {
    const on = !!m && COMMENTED.has(m.type), id = on ? m.id : null;
    if (id !== about) { settle(); about = id; said.scrollTop = 0; }
    comment.hidden = !on;
    // What is being typed is not touched; a step back is seen at once.
    if (on && !typed && said.value !== (m.says || '')) said.value = m.says || '';
    if (on) grow();
  }

  // ---- the parts --------------------------------------------------------------
  /** The words of a markup that has some: pressing them changes them where they stand. */
  function ownWords(m) {
    const text = app.report.wordsOf(m), change = TEXT_TYPES.has(m.type) && m.box ? () => app.atMarkup(m, app.startEdit) : m.type === 'pin' ? () => app.pins.open(m) : m.type === 'count' ? () => app.ui.nameCount(m) : null;
    if (COMMENTED.has(m.type)) return null;
    const what = m.type === 'count' ? m.label : text, photos = m.type === 'pin' ? photosOf(m).length : 0;
    if (!change) return what ? part('Comment', words(what)) : null;
    const shown = [what || h('span', { class: 'muted' }, m.type === 'count' ? 'Not named' : m.type === 'pin' ? 'No note' : 'No words'), photos ? h('span', { class: 'muted' }, count(photos, 'photo')) : null];
    return part(m.type === 'count' ? 'Counting' : m.type === 'pin' ? 'Note' : 'Words',
      h('button', { class: 'pp-edit', 'aria-label': m.type === 'count' ? 'Name' : m.type === 'pin' ? 'Note and photos' : 'Edit the words', onclick: change }, h('span', { class: 'pp-words' }, shown), pic('pen', 16)));
  }
  /** What it comes to: one measurement, or several of them added up. One without a scale is in no sum, and the sum says so; what is counted under another name is another line. */
  function measured(ms) {
    const one = ms.length === 1, got = ms.filter(m => MEASURE_TYPES.has(m.type)), known = got.filter(m => m.mpp), { sumOf, totalsOf } = app.report;
    const areas = got.filter(m => measureOf(m).area !== undefined), runs = got.filter(m => !areas.includes(m)), round = areas.filter(m => known.includes(m)).reduce((n, m) => n + measureOf(m).length, 0);
    const scales = known.length === got.length ? [...new Set(got.map(m => app.scales.name(m.mpp)))] : [], counts = totalsOf(ms.filter(m => m.type === 'count')), ticks = one || counts.length === 1;
    return part('Measured',
      !known.length && got.length ? h('p', { class: 'muted' }, 'No scale is set, so there is no figure.') : null,
      one && known.length && ms[0].type === 'sketch' ? figure('True size', measureOf(ms[0]).label) : null,
      known.length && runs.length ? figure(one ? 'Length' : count(runs.length, 'length'), sumOf(runs).text) : null,
      known.length && areas.length ? [figure(one ? 'Area' : count(areas.length, 'area'), sumOf(areas).text), round ? figure('Round', fmtLength(round)) : null] : null,
      counts.map(t => figure(ticks ? 'Count' : t.name, t.text)),
      scales.length ? figure('Scale', scales.length === 1 ? scales[0] : 'Several') : null);
  }
  /** Who, when and on which layer; for several what they share. */
  function origin(ms) {
    const same = f => { const all = new Set(ms.map(f)); return all.size === 1 ? [...all][0] : null; };
    const by = same(m => app.report.authorOf(m)), one = ms.length === 1;
    const layer = same(m => (m.oc && app.layers.nameOf(m.oc)) || '');
    return part('',
      line('Author', by === null ? count(new Set(ms.map(m => app.report.authorOf(m) || '')).size, 'person', 'people') : by),
      one ? line('Date', dayOf(isoOf(ms[0].made), true)) : null,
      line('Layer', layer === null ? 'Several' : layer));
  }
  /** The status, with its sign, and who gave it. The choices drop down from it, the same as on the drawing and in the table. */
  function standing(ms) {
    const s = app.statusFor(ms), is = s.choices.find(c => c.id === s.now), one = ms.length === 1 ? ms[0] : null, ids = ms.map(m => m.id);
    if (!s.choices.length || ms.every(m => m.type === 'legend')) return null;
    const name = is ? is.name : 'Mixed';
    const b = h('button', { class: 'prop pp-status', 'data-key': 'review', 'aria-haspopup': 'menu', 'aria-label': `Status: ${name}`, 'data-state': String(s.now || '').toLowerCase(), onclick: () => app.menu.open(app.statusFor(ids.map(app.getMarkup)).choices.map(c => ({ title: c.name, checked: c.id === s.now, onclick: () => app.setStatus(ids.map(app.getMarkup).filter(Boolean), c.id) })), b) },
      h('span', { class: 'lbl' }, 'Status'), is && is.sign ? h('span', { class: 'pp-sign', html: icon(is.sign, 16) }) : null, h('span', {}, name), h('span', { class: 'car', html: icon('caret', 14) }));
    const given = one && (one.type === 'pin' ? (one.statusAt && statusOf(one) !== 'open' ? dayOf(one.statusAt, true) : '') : one.review && one.review.state !== 'None' ? [one.review.by, dayOf(one.review.at, true)].filter(Boolean).join(', ') : '');
    return part('', b, given ? h('p', { class: 'muted pp-by' }, given) : null);
  }
  function replies(m) {
    const { notes, note } = app.revuPanel, all = notes(m), says = all.some(n => n.text);
    if (all.length < 2 && !says) return null;                   // one status is said above already
    return part(says ? 'Replies' : 'History', h('div', { class: 'rv-notes' }, all.slice(-FEW).map(note)),
      all.length > FEW ? h('button', { class: 'btn slim', onclick: () => app.revuPanel.showReplies(app.getMarkup(m.id)) }, `Read all ${all.length}`) : null,
      says ? h('p', { class: 'muted small' }, 'New ones are written in Revu.') : null);
  }
  const wayBack = ms => (app.revuPanel.canPutBack(ms) ? part('', h('p', { class: 'muted' }, ms.length === 1 ? 'Changed since it came with the file.' : 'Some were changed since they came with the file.'),
    h('button', { class: 'btn slim', html: `${icon('undo', 18)}<span>${ms.length === 1 ? 'Put it back' : 'Put them back'}</span>`, onclick: () => app.revuPanel.putBack(app.picked()) })) : null);
  const looks = (type, keys) => (keys.length ? part('Appearance', keys.map(key => app.ui.propButton(type, key))) : null);

  /** Rows of "what, how many"; pressing one picks them all. */
  function kinds(ms) {
    const by = new Map();
    for (const m of ms) {
      const name = (m.type === 'count' && m.label) || app.report.kindOf(m), key = `${m.type === 'count'} ${name}`, x = by.get(key) || { name, m, ids: [], n: 0 };
      x.ids.push(m.id); x.n += m.type === 'count' ? m.pts.length : 1;
      by.set(key, x);
    }
    const all = [...by.values()].sort((a, b) => b.n - a.n || a.name.localeCompare(b.name));
    return h('div', { class: 'pp-kinds' }, all.slice(0, 200).map(x => h('button', { class: 'pp-kind', title: `Pick ${x.ids.length === 1 ? 'it' : 'them all'}`, onclick: () => app.selectMany(x.ids) }, pic(iconOf(x.m)), h('span', { class: 'pp-name' }, x.name), h('span', { class: 'num' }, String(x.n)))));
  }

  // ---- together -----------------------------------------------------------------
  function none() {
    const here = app.markups.filter(x => x.page === app.doc.pageIndex && x.type !== 'legend');
    top.replaceChildren(h('h3', {}, 'On this sheet'), h('p', { class: 'muted' }, here.length ? `${count(here.length, 'markup')}. ${pickWord()} one on the drawing to see what it is, or a line here to pick all of its kind.` : 'No markups on this sheet yet.'));
    rest.replaceChildren(...(here.length ? [kinds(here)] : []));
  }
  function several(ms) {
    const sheets = new Set(ms.map(m => m.page)).size;
    top.replaceChildren(h('h3', {}, `${ms.length} picked${sheets > 1 ? ` on ${sheets} sheets` : ''}`), kinds(ms));
    rest.replaceChildren(...[measured(ms), standing(ms), origin(ms), wayBack(ms), looks('many', ['color', 'width', 'dash', 'opacity'].filter(key => ms.some(x => app.sharedValue(x, key) !== undefined)))].filter(Boolean));
  }
  function single(m) {
    top.replaceChildren(h('h3', {}, pic(iconOf(m), 20), h('span', {}, app.report.kindOf(m))), ...[ownWords(m)].filter(Boolean));
    const keys = (PROPS[m.type] || []).filter(k => !NOT_HERE.has(k) && (k !== 'fillOpacity' || app.propValue('fill') || m.type === 'area') && (k !== 'color' || m.type !== 'pin' || statusOf(m) === 'open'));
    rest.replaceChildren(...[measured([m]), standing([m]), origin([m]), replies(m), wayBack([m]), looks(m.type, keys)].filter(Boolean));
  }
  function draw() {
    const ms = app.picked(), m = ms.length === 1 ? ms[0] : null;
    sayComment(m);
    if (m) single(m); else if (ms.length) several(ms); else none();
  }
  const isUp = () => app.ui.panel === 'props' && !!app.doc;
  const pop = document.getElementById('pop');
  const paint = () => unlessPressed([list, pop], () => { if (isUp()) app.ui.redraw(list, draw, [app.doc, ...app.picked()]); });

  app.ui.registerPanel('props', { title: 'Properties', icon: 'props', open() { if (!app.doc) return; app.ui.openSheet('Properties', list, { panel: 'props', onClose: settle }); paint(); } });
  app.on('state', onceAFrame(paint));
  app.on('page', onceAFrame(paint));
}
