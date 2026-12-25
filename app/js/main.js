// Start-up and the app's shared state.
import * as pdfjs from '../vendor/pdfjs/pdf.min.mjs';
import * as PDFLib from '../vendor/pdf-lib/pdf-lib.esm.min.js';
import { makeFont } from './text.js';
import { buildShapes, translate, TEXT_TYPES, FILL_TYPES, HEAD_TYPES, SHAPE_FILL_TYPES, MEASURE_TYPES, DASH_TYPES, statusOf, pinColour, scalePoints, fitSketch, madeNow } from './shapes.js';
import { el, drawMarkup, drawSelection, drawPicked, setAssets } from './render-svg.js';
import { createViewer } from './viewer.js';
import { initDark } from './dark.js';
import { exportPdf, importPdf } from './pdf-export.js';
import { clamp } from './geometry.js';
import * as store from './store.js';
import * as assets from './assets.js';
import { initTools, newId } from './tools.js';
import { PROMPT } from './tooldefs.js';
import { initEditor } from './editor.js';
import { initLayout } from './layout.js';
import { initUI } from './ui.js';
import { initKit } from './kit.js';
import { initPins } from './pins.js';
import { initForms } from './forms.js';
import { initPages } from './pages.js';
import { initSearch } from './search.js';
import { initReport } from './report.js';
import { initFiles } from './files.js';
import { initKeys } from './keys.js';
import { initBackup } from './backup.js';
import { initCompare } from './compare.js';
import { initScales, scalesFrom } from './scales.js';
import { initLayers } from './layers.js';
import { initSheets } from './sheets.js';
import { initRevu } from './revu.js';
import { initToolsets } from './toolsets.js';
import { initLegend } from './legend.js';
import { initCarry } from './carry.js';
import { initExtPics } from './ext-pics.js';
import { initRevuPanel } from './revu-panel.js';
import { initMenu } from './menu.js';
import { initMenus } from './menus.js';
import { initSnap } from './snap.js';
import { initOverlay } from './overlay.js';
import { initTabs } from './tabs.js';
import { initWindows } from './windows.js';
import { initTable } from './table.js';
import { initStatus } from './status.js';
import { initSide } from './side.js';
import { initDesktop } from './desktop.js';

const VERSION = '0.7.1';
const asset = p => new URL(p, import.meta.url).href;
pdfjs.GlobalWorkerOptions.workerSrc = asset('../vendor/pdfjs/pdf.worker.min.mjs');

const RED = '#e11d2a', BLUE = '#1d4ed8';
const TOOL_DEFAULTS = {
  cloud: { color: RED, fill: null, fillOpacity: 0.25, width: 2, opacity: 1, shape: 'box' },
  cloudplus: { color: RED, fill: null, fillOpacity: 0.25, textColor: RED, fontSize: 'auto', width: 2, head: 'none', border: false, opacity: 1 },
  callout: { color: RED, fill: null, textColor: RED, fontSize: 'auto', width: 2, head: 'closed', border: true, opacity: 1 },
  text: { color: RED, fill: null, textColor: RED, fontSize: 'auto', width: 1, border: false, opacity: 1 },
  arrow: { color: RED, width: 2, head: 'closed', opacity: 1 },
  line: { color: RED, width: 2, opacity: 1 },
  polyline: { color: RED, width: 2, head: 'none', opacity: 1 },
  polygon: { color: RED, fill: null, fillOpacity: 0.25, width: 2, opacity: 1 },
  eraser: { size: 1 },
  pen: { color: RED, width: 2, opacity: 1 },
  hl: { color: '#facc15', width: 14, opacity: 0.45 },
  rect: { color: RED, fill: null, fillOpacity: 0.25, width: 2, opacity: 1 },
  ellipse: { color: RED, fill: null, fillOpacity: 0.25, width: 2, opacity: 1 },
  stamp: { lib: null, scale: 1, rot: 0, mode: 'markup', markColor: RED, altColor: '#db2777', opacity: 1, row: 1 },
  count: { color: '#16a34a', size: 1, label: '' },
  pin: { color: RED, size: 1, opacity: 1 },
  dim: { color: BLUE, width: 1.5, fontSize: 'auto', opacity: 1 },
  path: { color: BLUE, width: 1.5, fontSize: 'auto', opacity: 1 },
  area: { color: BLUE, fill: null, fillOpacity: 0.15, width: 1.5, fontSize: 'auto', opacity: 1 },
  sig: { color: '#111111', width: 1, opacity: 1 },
  sketch: { shape: 'rect', mm: { w: 600, h: 600 }, color: BLUE, fill: null, fillOpacity: 0.25, width: 1.5, fontSize: 'auto', tag: true, opacity: 1 },
};

const $ = id => document.getElementById(id);
const saved = store.loadPrefs();
const app = {
  version: VERSION, PDFLib, pdfjs, font: makeFont(PDFLib), assets,
  el: { stage: $('stage'), layer: $('layer'), base: $('base'), detail: $('detail'), svg: $('overlay'), marks: $('marks'), draft: $('draft'), sel: $('sel'), editor: $('editor'), fields: $('fields'), found: $('found') },
  doc: null,              // { id, name, pdf, bytes, pageCount, pageIndex, pageInfo, writable, password, srcSize, form, scale }
  markups: [], tool: 'select', lock: false, editing: null, penSeen: false,
  undoStack: [], redoStack: [],
  prefs: {
    author: '', fingerDraws: false, lastDoc: null, signature: null, favourites: [], stamps: null, snap: true,
    report: { title: 'Site report', company: '', logo: null }, ...saved,
    tools: Object.fromEntries(Object.entries(TOOL_DEFAULTS).map(([k, v]) => [k, { ...v, ...((saved.tools || {})[k] || {}) }])),
  },
};
window.redline = app;     // handy for testing from the console
setAssets(assets);

// Things modules can listen for: 'doc' (a drawing has just become app.doc, or its pages were edited; nothing drawn yet),
// 'pages' (just before that, when pages were added, moved, turned or taken out: { map, turned }; map(old) is the new number
// or -1, turned is { page, quarters } or null),
// 'page' (a page is up, markups drawn), 'change' (markups changed, about to be redrawn), 'close' (no drawing is open),
// 'props' (the options bar is being filled: { m, type, props, actions, act }),
// 'tool' (another tool is in hand: its id), 'state' (the tool, what is picked, undo or a name may have changed: whatever shows
// one of them redraws itself), 'view' (the drawing was moved or zoomed), 'layers' (a layer was switched), 'panel' (which panel is open),
// and 'look', 'table', 'tabs', 'overlay', 'snap' from the modules of those names.
const heard = new Map();
app.on = (name, fn) => { heard.set(name, [...(heard.get(name) || []), fn]); };
app.emit = (name, ...args) => { for (const fn of heard.get(name) || []) { try { fn(...args); } catch (e) { console.error(e); } } };

/** The PDF's own annotations on a page, as pdf.js reads them. Read once per page and kept while that PDF is in use. */
const annotCache = new WeakMap();
app.annotsOf = (i, pdf = app.doc && app.doc.pdf) => {
  if (!pdf) return Promise.resolve([]);
  if (!annotCache.has(pdf)) annotCache.set(pdf, new Map());
  const pages = annotCache.get(pdf);
  if (!pages.has(i)) pages.set(i, pdf.getPage(i + 1).then(p => p.getAnnotations({ intent: 'display' })).catch(e => { console.warn('annotations not read', e && e.message); return []; }));
  return pages.get(i);
};
app.hasFields = async (pdf, i) => (await app.annotsOf(i, pdf)).some(a => a.subtype === 'Widget');

app.savePrefs = () => store.savePrefs(app.prefs);
{
  // The L key used to turn the Arrow tool into a line by taking its head off. Line is now a tool of its own.
  const a = app.prefs.tools.arrow;
  if (a.lastHead) { if (a.head === 'none') a.head = a.lastHead; delete a.lastHead; }
}

// ---- what is picked -----------------------------------------------------------
// One markup or several. `app.sel` is the id when exactly one is picked, which is all most of the app asks about.
let picks = [];
Object.defineProperty(app, 'sel', { get: () => (picks.length === 1 ? picks[0] : null), set: id => { picks = id ? [id] : []; } });

// ---- markups on screen ------------------------------------------------------
const groups = new Map();
app.getMarkup = id => app.markups.find(m => m.id === id);
app.selected = () => (app.sel ? app.getMarkup(app.sel) || null : null);
/** Everything that is picked: one markup, several, or none. */
app.picked = () => picks.map(app.getMarkup).filter(Boolean);
/** The table goes through every sheet, so what is picked can lie on several. Is it all on one? */
app.onOneSheet = () => new Set(app.picked().map(m => m.page)).size < 2;
/** Why what is picked cannot be moved, lined up or put in order, in one line: nobody would see what happens on another sheet. '' if it can. */
app.notHere = (to, them = to) => {
  const ms = app.picked(), n = new Set(ms.map(m => m.page)).size;
  return n > 1 ? `These are on ${n} sheets. Pick on one sheet to ${them}.` : n && app.doc.pageIndex !== ms[0].page ? `Go to ${ms.length > 1 ? 'their' : 'its'} sheet to ${ms.length > 1 ? them : to}.` : '';
};
const refused = why => { if (why) app.ui.toast(why); return !!why; };
/** Do something to a markup where it is seen: on its own sheet, which comes up first if another is in view. */
app.atMarkup = async (m, fn) => {
  if (m.page !== app.doc.pageIndex) { const { id } = m; await app.reveal(m); m = app.doc && app.getMarkup(id); if (!m || m.page !== app.doc.pageIndex) return; }
  fn(m);
};
app.shapesOf = (m, how) => buildShapes(m, app.font, assets, how);
const unionBox = (a, b) => { const x = Math.min(a.x, b.x), y = Math.min(a.y, b.y); return { x, y, w: Math.max(a.x + a.w, b.x + b.w) - x, h: Math.max(a.y + a.h, b.y + b.h) - y }; };

/** Draw one markup, or draw it again. `above`: what is to lie right over it, if it is new. `bare`: a measurement without its figure. */
app.renderOne = (m, { above = null, bare = false } = {}) => {
  let g = groups.get(m.id);
  if (!g) { g = el('g', { 'data-id': m.id }); groups.set(m.id, g); app.el.marks.insertBefore(g, above); }
  g.classList.toggle('editing', app.editing === m.id);
  // A markup made in Revu that has not been changed here is already in the picture of the page: only its grab areas are needed.
  drawMarkup(g, app.shapesOf(m, { bare }), { dark: app.darkSheet.on, ghost: app.revu.isGhost(m) && (!app.revu.isLifted(m) || !app.layers.isOn(m.oc)) && app.editing !== m.id });
};
/** Take one markup off the screen: it has been removed or replaced. Gives what lies right above it, for renderOne to put something in its place. */
app.dropOne = id => { const g = groups.get(id), above = g ? g.nextSibling : null; if (g) { g.remove(); groups.delete(id); } return above; };
app.renderAll = () => {
  app.el.marks.textContent = '';
  groups.clear();
  if (app.doc) for (const m of app.markups) if (m.page === app.doc.pageIndex) app.renderOne(m);
  app.renderSelection();
};
app.renderSelection = () => {
  const px = 1 / app.viewer.view.scale;
  const ms = app.doc ? app.picked().filter(m => m.page === app.doc.pageIndex) : [];
  // Several at once, or anything picked with the lasso: outlines only, no handles.
  if (ms.length && (picks.length > 1 || app.tool === 'lasso')) return drawPicked(app.el.sel, ms.map(m => app.shapesOf(m).bbox), px);
  const m = ms[0];
  drawSelection(app.el.sel, m ? app.shapesOf(m) : null, px, { editing: !!m && app.editing === m.id, fine: app.mouse });
};
app.renderDraft = (m, { bare = false } = {}) => drawMarkup(app.el.draft, app.shapesOf(m, { bare }), { hit: false, dark: app.darkSheet.on });
/** Several things at once in the draft layer: a row of symbols, or a symbol and its guide lines. */
app.renderDrafts = list => {
  app.el.draft.textContent = '';
  for (const m of list) { const g = el('g'); app.el.draft.appendChild(g); drawMarkup(g, app.shapesOf(m), { hit: false, dark: app.darkSheet.on }); }
};
app.clearDraft = () => { app.el.draft.textContent = ''; };

// ---- changes, undo ----------------------------------------------------------
let saveTimer = 0;
/** A short sum of a file: two versions of a drawing often have the very same number of bytes. */
function sumOf(b) { let x = 0x811c9dc5, y = b.length | 0; for (let i = 0; i < b.length; i++) { x = Math.imul(x ^ b[i], 16777619); y = (Math.imul(y, 31) + b[i]) | 0; } return `${b.length}.${x >>> 0}.${y >>> 0}`; }
/** What is stored of a drawing: the one in view, or one that is put aside ({ doc, markups }). */
const metaOf = ({ doc, markups } = app) => ({
  id: doc.id, name: doc.name, updated: Date.now(), pageCount: doc.pageCount, pageIndex: doc.pageIndex,
  markups, writable: doc.writable, srcSize: doc.srcSize, srcSum: doc.srcSum, form: doc.form, scale: doc.scale, job: doc.job,
  dirty: !!doc.dirty, handle: doc.handle || undefined, fileTime: doc.fileTime || undefined,
  fp: doc.fp || undefined, changedAt: doc.changedAt || undefined, backAt: doc.backAt || undefined,
  vps: doc.vps || undefined, layers: doc.layers || undefined, lost: doc.lost || undefined, revu: doc.revu || undefined, carried: doc.carried || undefined,
  synced: doc.synced || undefined, apart: doc.apart || undefined, over: doc.over && doc.over.layers ? { ...doc.over, of: doc.pageCount } : doc.over || undefined, overIn: doc.overIn || undefined,          // `of`: overlay.js, the drawing's 'doc'
});
let held = null;          // a drawing whose stored copy is newer than what is on screen (a backup is coming in): not to be written over
app.holdSave = id => { held = id; };
const bufferOf = b => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);
let warned = false;       // it has been said that nothing can be kept, and it is still so
/** The device is full, or its storage cannot be opened. If a second try fails as well that is said once, in a message that stays, as soon as nothing else is open. */
function warnNotKept() {
  if (warned) return;
  warned = true;
  const say = async again => {
    if ((again && await saveNow()) || !warned) return;
    if (!$('sheet').hidden || !$('busy').hidden) return void setTimeout(say, 400);
    app.ui.alert('Your changes are not being kept', `Redline cannot store this drawing on this device. The disk may be full. ${app.files.canPick ? 'Save it into its PDF with Ctrl+S' : 'Export it, so that your work is not lost'}, then make some room. Redline tries again with every change.`);
  };
  setTimeout(say, 1000, true);
}
/**
 * Write a drawing as it stands, and its pages with it if they are not stored yet (`loose`): without them it could not be opened again.
 * False if it could not be written; it never rejects.
 */
function write(r) {
  const { doc } = r, meta = metaOf(r), pages = doc.loose ? doc.bytes : null;
  return (pages ? store.saveBoth(meta, bufferOf(pages)) : store.saveDoc(meta))
    .then(() => { if (pages === doc.bytes) doc.loose = false; doc.stamp = meta.updated; return true; }, err => { console.warn('autosave', err); return false; });
}
/** Keep the drawing in view as it stands, and those behind it that found no room before. False if one of them could not be written; it never rejects. */
async function saveNow() {
  clearTimeout(saveTimer);
  let ok = !app.doc || app.doc.id === held || await write(app);
  for (const r of [...aside.values()]) if (ok && !r.kept) ok = await r.saved || aside.get(r.doc.id) !== r || await keepAside(r);
  if (ok) warned = false; else warnNotKept();
  return ok;
}
const scheduleSave = () => { clearTimeout(saveTimer); saveTimer = setTimeout(saveNow, 400); };
app.saveSoon = scheduleSave;

/** `backAt` was for the state that it had after an Undo (timeTravel): with it, a change by a clock that is behind would count as that state still. */
const touched = () => { if (app.doc) { app.doc.dirty = true; app.doc.changedAt = Date.now(); app.doc.backAt = null; } };
app.changed = () => { touched(); app.emit('change'); app.renderAll(); app.ui.refresh(); scheduleSave(); };
/** Something other than a markup changed (a form answer): remember it, and that the drawing now differs from its file. */
app.touch = () => { touched(); if (app.doc) app.doc.filed = null; app.ui.refresh(); scheduleSave(); };
/** The drawing as it stands has just been written to a file or exported. */
app.markSaved = bytes => { if (!app.doc) return; app.doc.dirty = false; app.doc.filed = null; if (bytes) { app.doc.srcSize = bytes.length; app.doc.srcSum = sumOf(bytes); } app.ui.refresh(); saveNow(); };
app.saveNow = saveNow;
app.sumOf = sumOf;
/** The file behind the open drawing was read just now: Save asks if somebody else changes it after this. With the copy here carried on instead of that file, it asks in any case (1). */
app.sawFile = (handle, bytes, time) => { if (!handle || !app.doc || app.doc.handle !== handle) return; app.doc.fileTime = app.sameFile(bytes) ? time : 1; saveNow(); };
app.sameFile = b => (app.doc.srcSum ? app.doc.srcSum === sumOf(b) : app.doc.srcSize === b.length);
/** An undo step: the markups, and the scale they were measured at. */
const stepNow = () => JSON.stringify({ markups: app.markups, def: app.doc.scale.def, pages: app.doc.scale.pages });
/** The markups in a step, whether or not it has a scale with it. */
app.stepMarkups = s => { const was = JSON.parse(s); return Array.isArray(was) ? was : was.markups; };
let undone = [];          // what could be redone before the last step was put down
/** The step that is in the file is noted as it is left: come back to with Undo or Redo, there is nothing to save any more, and the drawing is as old as it was. */
const leaveStep = () => { const step = stepNow(); if (!app.doc.dirty) app.doc.filed = { step, at: app.doc.changedAt }; return step; };
/** A step that is about an overlay alone (`act` in overlay.js says what is in it): the markups are not touched, and it is no change to the drawing. */
const overStep = over => JSON.stringify({ over, markups: [] });
/** Put a step down: the drawing as it is now, or what takes back something done to an overlay. Gives the step. */
app.pushUndo = over => {
  const step = over ? overStep(over) : leaveStep();
  app.undoStack.push(step);
  // A drawing with hundreds of markups makes long steps: keep the last hundred, or fewer if they take up too much room.
  if (app.undoStack.length > 100 || (app.undoStack.length > 10 && app.undoStack.length * app.undoStack[app.undoStack.length - 1].length > 4e7)) app.undoStack.shift();
  undone = app.redoStack.splice(0);
  return step;
};
/** The step just put down was for nothing: nothing has changed since. */
app.dropUndo = () => { app.undoStack.pop(); if (!app.redoStack.length) app.redoStack.push(...undone); undone = []; };
function timeTravel(from, to) {
  if (!from.length) return;
  if (app.editing) app.commitEdit();
  app.tools.cancelPending();
  app.tools.abort();
  if (!from.length) return;
  const step = from.pop(), was = JSON.parse(step);
  if (was.over) { to.push(overStep(app.overlay.step(was.over))); return app.ui.refresh(); }
  to.push(leaveStep());
  app.markups = app.stepMarkups(step);
  const sc = app.doc.scale, old = sc.pages, scaled = was.pages && JSON.stringify([sc.def, old]) !== JSON.stringify([was.def, was.pages]);
  let on = app.doc.pageIndex, many = false;          // the one sheet with another scale, or that there are several
  if (scaled) {
    const moved = Object.keys({ ...old, ...was.pages }).filter(k => old[k] !== was.pages[k]);
    many = sc.def !== was.def || moved.length > 1;
    if (!many) on = Number(moved[0]);
    sc.def = was.def; sc.pages = was.pages;
  }
  app.sel = null;
  app.changed();
  const { filed } = app.doc;
  if (filed && filed.step === step && stepNow() === step) {
    app.doc.dirty = false; app.doc.changedAt = filed.at;
    // As old as it was, beside its file. A backup has it with what was taken back just now: for the next one it is something new, or the other device keeps that.
    if ((app.doc.synced || []).some(s => s > filed.at)) app.doc.backAt = Date.now();
    app.ui.refresh();
  }
  // Nothing on the sheet shows it.
  if (many && !(sc.def && !Object.keys(sc.pages).length)) app.ui.toast('The scale of every page is as it was before');
  else if (scaled) app.ui.toast(`Scale ${app.scales.label(on)} on ${many ? 'every page' : on === app.doc.pageIndex ? 'this page' : app.sheets.nameOf(on)}`);
}
// While an overlay is lined up by hand, Undo is about that. Half-way through a shape it takes back its last point.
app.undo = () => { if (app.overlay && app.overlay.hand.now) app.overlay.hand.undo(); else if (!app.tools.takeBack()) timeTravel(app.undoStack, app.redoStack); };
app.redo = () => { if (!(app.overlay && app.overlay.hand.now)) timeTravel(app.redoStack, app.undoStack); };

/** A markup and everything grouped with it. */
const withGroup = m => (m.group ? app.markups.filter(x => x.group === m.group && x.page === m.page) : [m]);
function pick(ids) {
  if (ids.length === picks.length && ids.every((id, i) => id === picks[i])) return;
  picks = ids;
  app.renderSelection();
  app.ui.refresh();
}
/** Pick one markup (with its group, if it is in one), or nothing. */
app.select = id => { const m = id ? app.getMarkup(id) : null; pick(m ? withGroup(m).map(x => x.id) : []); };
/** Pick several markups at once. Anything grouped brings the rest of its group. */
app.selectMany = ids => {
  const want = new Set();
  for (const id of ids) { const m = app.getMarkup(id); if (m) for (const x of withGroup(m)) want.add(x.id); }
  pick(app.markups.filter(m => want.has(m.id)).map(m => m.id));
};
/** Add a markup (and its group) to what is picked, or take it out again. */
app.toggleSelect = id => {
  const m = app.getMarkup(id);
  if (!m) return;
  const ids = withGroup(m).map(x => x.id);
  app.selectMany(ids.every(x => picks.includes(x)) ? picks.filter(x => !ids.includes(x)) : [...picks, ...ids]);
};
app.selectAll = () => {
  if (!app.doc) return;
  if (app.editing) app.commitEdit();
  if (app.tool !== 'select' && app.tool !== 'lasso') app.setTool('select');
  app.selectMany(app.markups.filter(m => m.page === app.doc.pageIndex).map(m => m.id));
};
app.setTool = t => {
  if (!Object.hasOwn(PROMPT, t)) throw new Error(`There is no tool called "${t}"`);         // a mistake in the program: the next stroke would make a markup nobody can draw
  app.toolsets.release();                 // a tool out of a Revu tool set goes back in the box
  if (app.editing) app.commitEdit();
  app.tools.cancelPending();
  app.ui.hint(null);
  app.clearDraft();
  if (t !== app.tool) app.tools.resetCount();
  app.tool = t;
  app.el.stage.dataset.tool = t;
  if (t !== 'select' && t !== 'lasso') app.sel = null;
  app.renderSelection();
  app.ui.refresh();
  if (MEASURE_TYPES.has(t) && app.doc) app.scales.onMeasure();
  app.emit('tool', t);
};
app.deleteSelected = () => {
  if (!picks.length) return;
  if (app.editing) app.commitEdit();
  const gone = new Set(app.picked().map(m => m.id));
  if (!gone.size) return;
  app.pushUndo();
  app.markups = app.markups.filter(x => !gone.has(x.id));
  app.sel = null;
  app.changed();
};
app.nextPin = () => Math.max(0, ...app.markups.filter(m => m.type === 'pin').map(m => m.n || 0)) + 1;
/**
 * Copies of markups with ids of their own. Copies of a group are a group of their own; pins take the next numbers. A copy of
 * something made in Revu is yours, not its author's; if Redline has no tool for it, the copy is a symbol with its picture.
 */
const THEIRS = ['by', 'made', 'review', 'cols', 'oc', 'ownScale'];
/** A markup Redline has no tool for, as a symbol with its picture. Null while there is no picture; any other markup as it is. */
app.asSymbol = m => {
  if (m.type !== 'ext') return m;
  if (!m.pic || !assets.get(m.pic)) return null;
  const { pic, why, ...rest } = m;
  return { ...rest, type: 'stamp', sym: pic, name: m.subj || 'Picture', nw: m.rect.w, nh: m.rect.h, rot: m.rot || 0, tint: null };
};
function copiesOf(list, page = null) {
  const groupIds = new Map();
  let pin = app.nextPin();
  const able = list.map(app.asSymbol).filter(Boolean);
  if (able.length < list.length) app.ui.toast('Stamps and pictures from Revu cannot be copied until their picture is ready');
  return able.map(m => {
    const c = JSON.parse(JSON.stringify(m));
    for (const k of THEIRS) delete c[k];
    c.made = madeNow();
    c.id = newId();
    if (page != null) c.page = page;
    if (c.group) { if (!groupIds.has(c.group)) groupIds.set(c.group, newId()); c.group = groupIds.get(c.group); }
    if (c.type === 'pin') c.n = pin++;
    return c;
  });
}
app.duplicateSelected = () => {
  if (!picks.length) return;
  if (app.editing) app.commitEdit();
  const src = app.picked();
  if (!src.length) return;
  app.pushUndo();
  const copies = copiesOf(src);
  if (!copies.length) return app.dropUndo();
  for (const c of copies) translate(c, 14 * c.k, 14 * c.k);
  app.rescale(copies);
  app.markups.push(...copies);
  picks = copies.map(c => c.id);
  app.changed();
};

// ---- copy and paste, nudging, order -------------------------------------------
let clip = [];
/** The markups of a drawing that is open, and those its Undo and Redo could bring back, as far as they can have a picture. */
const inHand = r => [...r.markups, ...[...r.undo, ...r.redo].filter(s => /"(sym|pic|photos?)":/.test(s)).flatMap(app.stepMarkups)];
assets.alsoKeep(() => [...clip, ...inHand({ markups: app.markups, undo: app.undoStack, redo: app.redoStack }), ...[...aside.values()].flatMap(inHand)]);
app.copySelected = () => { const ms = app.picked(); if (ms.length) clip = JSON.parse(JSON.stringify(ms)); return ms.length > 0; };
app.cutSelected = () => { if (app.copySelected()) app.deleteSelected(); };
Object.defineProperty(app, 'canPaste', { get: () => clip.length > 0 });
/** Paste what was copied onto the page in view: where it was (`inPlace`), with its middle on a point of the page (`at`), or in the middle of the screen. */
app.paste = (inPlace, at = null) => {
  if (!clip.length || !app.doc) return;
  if (app.editing) app.commitEdit();
  const copies = copiesOf(clip, app.doc.pageIndex);
  if (!copies.length) return;
  if (!inPlace) {
    const b = copies.map(c => app.shapesOf(c).bbox).reduce(unionBox), st = app.el.stage.getBoundingClientRect(), v = app.viewer.view, s = app.viewer.size;
    const cx = clamp(at ? at.x : (st.width / 2 - v.tx) / v.scale, 0, s.w), cy = clamp(at ? at.y : (st.height / 2 - v.ty) / v.scale, 0, s.h);
    for (const c of copies) translate(c, cx - (b.x + b.w / 2), cy - (b.y + b.h / 2));
  }
  app.rescale(copies);
  app.pushUndo();
  app.markups.push(...copies);
  if (app.tool !== 'select' && app.tool !== 'lasso') app.setTool('select');
  picks = copies.map(c => c.id);
  app.changed();
};
let nudged = { step: null, sel: '', at: 0 };
app.nudge = (dx, dy) => {
  if (!picks.length) return;
  if (app.editing) app.commitEdit();
  const ms = app.picked();
  if (!ms.length || refused(app.notHere('move it', 'move them'))) return;
  // One press after another is one move, and one step back.
  const sel = picks.join(), now = Date.now(), more = now - nudged.at < 1000 && nudged.sel === sel && nudged.step === app.undoStack[app.undoStack.length - 1] && !app.redoStack.length;
  if (!more) app.pushUndo();
  nudged = { step: app.undoStack[app.undoStack.length - 1], sel, at: now };
  for (const m of ms) translate(m, dx, dy);
  app.rescale(ms);
  app.changed();
};
/** Move what is picked in front of or behind the other markups on its page: 'up', 'down', 'front' or 'back'. */
app.reorder = where => {
  const ms = app.picked();
  if (!ms.length || refused(app.notHere('change its order', 'change their order'))) return;
  const page = ms[0].page, set = new Set(ms), was = app.markups.filter(x => x.page === page);
  let peers = was.slice();
  if (where === 'front') peers = [...peers.filter(x => !set.has(x)), ...peers.filter(x => set.has(x))];
  else if (where === 'back') peers = [...peers.filter(x => set.has(x)), ...peers.filter(x => !set.has(x))];
  else if (where === 'up') { for (let i = peers.length - 2; i >= 0; i--) if (set.has(peers[i]) && !set.has(peers[i + 1])) [peers[i], peers[i + 1]] = [peers[i + 1], peers[i]]; }
  else for (let i = 1; i < peers.length; i++) if (set.has(peers[i]) && !set.has(peers[i - 1])) [peers[i], peers[i - 1]] = [peers[i - 1], peers[i]];
  if (peers.every((x, i) => x === was[i])) return;
  app.pushUndo();
  let k = 0;
  app.markups = app.markups.map(x => (x.page === page ? peers[k++] : x));
  app.changed();
};

// ---- several at once: group, line up, space out ---------------------------------
app.group = () => {
  if (app.editing) app.commitEdit();
  const ms = app.picked();
  if (ms.length < 2 || refused(!app.onOneSheet() && app.notHere('group them'))) return;
  app.pushUndo();
  const id = newId();
  for (const m of ms) m.group = id;
  app.changed();
  app.ui.toast(`${ms.length} markups grouped. They now move as one.`);
};
app.ungroup = () => {
  const ms = app.picked().filter(m => m.group);
  if (!ms.length) return;
  app.pushUndo();
  for (const m of ms) delete m.group;
  app.changed();
  app.ui.toast('Ungrouped');
};
const boxOf = m => (m.type === 'stamp' ? m.rect : app.shapesOf(m).bbox);
/** What gets lined up: each group as one piece, each loose markup on its own. One group by itself lines up its members. */
function pieces() {
  const ms = app.picked(), by = new Map();
  for (const m of ms) { const key = m.group || m.id; by.set(key, [...(by.get(key) || []), m]); }
  const list = by.size === 1 ? ms.map(m => [m]) : [...by.values()];
  return list.map(members => ({ members, box: members.map(boxOf).reduce(unionBox) }));
}
/** Line up what is picked: to the 'left', 'centre', 'right', 'top', 'middle' or 'bottom' of the space it takes up. */
app.align = how => {
  if (app.editing) app.commitEdit();
  if (refused(app.notHere('line them up'))) return;
  const ps = pieces();
  if (ps.length < 2) return;
  const all = ps.map(p => p.box).reduce(unionBox);
  app.pushUndo();
  for (const { members, box } of ps) {
    const dx = how === 'left' ? all.x - box.x : how === 'right' ? all.x + all.w - box.x - box.w : how === 'centre' ? all.x + all.w / 2 - box.x - box.w / 2 : 0;
    const dy = how === 'top' ? all.y - box.y : how === 'bottom' ? all.y + all.h - box.y - box.h : how === 'middle' ? all.y + all.h / 2 - box.y - box.h / 2 : 0;
    for (const m of members) translate(m, dx, dy);
  }
  app.rescale(ps.flatMap(p => p.members));
  app.changed();
};
/** Space what is picked evenly between the two outermost: 'across' or 'down'. */
app.spread = dir => {
  if (app.editing) app.commitEdit();
  if (refused(app.notHere('space them evenly'))) return;
  const ax = dir === 'across' ? 'x' : 'y', sz = dir === 'across' ? 'w' : 'h';
  const mid = p => p.box[ax] + p.box[sz] / 2;
  const ps = pieces().sort((a, b) => mid(a) - mid(b));
  if (ps.length < 3) return app.ui.toast('Pick three or more to space them evenly');
  const first = mid(ps[0]), step = (mid(ps[ps.length - 1]) - first) / (ps.length - 1);
  app.pushUndo();
  ps.forEach((p, i) => { const d = first + step * i - mid(p); for (const m of p.members) translate(m, ax === 'x' ? d : 0, ax === 'y' ? d : 0); });
  app.rescale(ps.flatMap(p => p.members));
  app.changed();
};
app.selectNext = dir => {
  if (!app.doc) return;
  const list = app.markups.filter(m => m.page === app.doc.pageIndex);
  if (!list.length) return;
  if (app.editing) app.commitEdit();
  // Step on from what is picked now to the next markup that is not part of it (a group counts as one stop).
  const cur = app.picked(), n = list.length;
  let i = cur.length ? list.indexOf(cur[dir > 0 ? cur.length - 1 : 0]) : dir > 0 ? -1 : n, next = null;
  for (let step = 0; step < n && !next; step++) { i = (i + dir + n) % n; if (!cur.includes(list[i])) next = list[i]; }
  if (!next) return;
  if (app.tool !== 'select') app.setTool('select');
  app.select(next.id);
};

// ---- styles -----------------------------------------------------------------
/** The look a new markup gets on this page, from the tool's remembered options. */
/** The options a tool draws with: those of a Revu tool while one is in hand (toolsets.js), otherwise the user's own. */
app.optionsOf = tool => app.toolsets.styleFor(tool) || app.prefs.tools[tool] || {};
app.newStyle = tool => {
  const d = app.optionsOf(tool), k = d.k || app.doc.pageInfo.k;
  const s = { k, color: d.color, opacity: d.opacity ?? 1, width: (d.width ?? 2) * k };
  if (FILL_TYPES.has(tool)) s.fill = d.fill ?? null;
  if (SHAPE_FILL_TYPES.has(tool)) s.fillOpacity = d.fillOpacity ?? 0.25;
  if (TEXT_TYPES.has(tool)) { s.textColor = d.textColor; s.fontSize = d.fontSize === 'auto' ? 12 * k : d.fontSize; s.border = !!d.border; if (d.bold) s.bold = true; if (d.talign && d.talign !== 'left') s.talign = d.talign; }
  if (MEASURE_TYPES.has(tool)) { s.fontSize = d.fontSize === 'auto' ? 10 * k : d.fontSize; s.mpp = app.scaleOf(app.doc.pageIndex); }
  if (tool === 'sketch') { s.shape = d.shape || 'rect'; s.tag = d.tag !== false; }
  if (HEAD_TYPES.has(tool)) s.head = d.head;
  if (d.dash && d.dash !== 'solid' && (DASH_TYPES.has(tool) || tool === 'line')) s.dash = d.dash;
  if (d.also) Object.assign(s, d.also);      // what only Revu's tools carry: bump size, margins, subject
  return s;
};
/** One markup's value for an option that several markups can share, or undefined where the option means nothing to it. */
const sharedValue = (m, key) => {
  if (key === 'color') return m.type === 'stamp' ? (app.kit.canTint(m) ? m.tint || null : undefined) : m.type === 'pin' ? pinColour(m) : m.color;
  if (key === 'width') return m.width != null && m.type !== 'hl' && m.type !== 'sig' ? Math.round((m.width / m.k) * 100) / 100 : undefined;
  if (key === 'dash') return DASH_TYPES.has(m.type) ? m.dash || 'solid' : undefined;
  if (key === 'opacity') return m.type === 'ext' ? undefined : m.opacity ?? 1;
  return undefined;
};
app.sharedValue = sharedValue;
/** The note of a Cloud+ out of Revu may have a line of its own. A colour or width chosen here is for the whole of it. */
function oneLine(m, key) { if (key === 'color') delete m.boxColor; if (key === 'width' && m.boxWidth) delete m.boxWidth; }
function setShared(ms, key, value) {
  app.pushUndo();
  for (const m of ms) {
    if (sharedValue(m, key) === undefined) continue;
    if (key === 'color') {
      if (m.type === 'stamp') m.tint = value;
      else if (m.type === 'pin') { if (statusOf(m) === 'open') m.color = value; }
      else { m.color = value; if (TEXT_TYPES.has(m.type)) m.textColor = value; }
    } else if (key === 'width') m.width = value * m.k;
    else if (key === 'dash') { if (value === 'solid') delete m.dash; else m.dash = value; }
    else if (key === 'opacity') m.opacity = value;
    oneLine(m, key);
  }
  app.changed();
}
/** One markup's value for an option, as the option is set: picked or not. */
app.valueOf = (m, key) => {
  if (key === 'dash') return m.dash || 'solid';
  if (key === 'width') return Math.round((m.width / m.k) * 100) / 100;
  if (key === 'fillOpacity') return m.fillOpacity ?? (m.type === 'area' ? 0.15 : 1);
  if (key === 'scale') return m.nw ? Math.round((m.rect.w / m.nw) * 100) / 100 : 1;
  if (key === 'rot') return m.rot || 0;
  if (key === 'status') return m.status || 'open';
  if (key === 'mode' && m.type === 'stamp') return m.tint ? 'markup' : 'design';
  if (key === 'markColor' && m.type === 'stamp') return m.tint || app.prefs.tools.stamp.markColor;
  if (key === 'size') return m.size ?? 1;
  if (key === 'tag') return m.tag !== false;
  return m[key] ?? null;
};
app.propValue = key => {
  if (key === 'sketchShape') key = 'shape';
  if (picks.length > 1) {
    // Several picked: the value they all share, or null when they differ.
    const vals = app.picked().map(m => sharedValue(m, key)).filter(v => v !== undefined);
    return vals.length && vals.every(v => v === vals[0]) ? vals[0] : null;
  }
  const m = app.selected();
  if (m) return app.valueOf(m, key);
  if (key === 'dash') return app.optionsOf(app.tool).dash || 'solid';
  if (app.tool === 'stamp' && key === 'markColor') return app.kit.currentTint() || app.prefs.tools.stamp.markColor;
  return app.optionsOf(app.tool)[key] ?? null;
};
app.setProp = (key, value) => {
  if (key === 'sketchShape') key = 'shape';
  if (picks.length > 1) return setShared(app.picked(), key, value);
  const m = app.selected();
  if (!m && app.toolsets.change(key, value)) return app.ui.refresh();       // a Revu tool in hand: not remembered as the user's own
  // A line is an arrow with no head: its options are remembered for the Line tool, not the Arrow tool.
  const type = m ? (m.type === 'arrow' && m.head === 'none' && key !== 'head' ? 'line' : m.type) : app.tool;
  if (!app.prefs.tools[type]) return;
  if (type === 'stamp' && (key === 'mode' || key === 'markColor')) {
    // Markup or Design, and the markup colour: remembered for the next symbols, applied to the one selected.
    const d = app.prefs.tools.stamp;
    if (key === 'mode') d.mode = value; else app.kit.rememberColour(value, m);
    store.savePrefs(app.prefs);
    if (!m) return app.ui.refresh();
    app.pushUndo();
    m.tint = key === 'markColor' ? value : value === 'design' ? null : app.kit.markupTint(m.sym);
    return app.changed();
  }
  if (m && type === 'sketch' && key === 'mm') {
    // A true size typed for one sketch is that sketch's own; the tool keeps the size it had.
    if (!value) return;
    app.pushUndo();
    m.mm = { w: value.w, h: value.h };
    fitSketch(m);
    return app.changed();
  }
  // Taking the head off one arrow does not turn the Arrow tool into a line tool.
  if (!(m && m.type === 'arrow' && key === 'head' && value === 'none')) app.prefs.tools[type][key] = value;
  if (type === 'text' && key === 'textColor') app.prefs.tools.text.color = value;
  store.savePrefs(app.prefs);
  if (!m) { if (key === 'shape') app.tools.cancelPending({ discard: true }); return app.ui.refresh(); }
  if (app.editing !== m.id || m.text) app.pushUndo(); else app.keepStart();          // a note with nothing typed in it is not a step to go back to
  const oneColour = !m.border || m.color === m.textColor;
  if (key === 'width') m.width = value * m.k;
  else if (key === 'status') { m.status = value; m.statusAt = Date.now(); }
  else if (key === 'dash') { if (value === 'solid') delete m.dash; else m.dash = value; }
  else if (key === 'bold') { if (value) m.bold = true; else delete m.bold; }
  else if (key === 'talign') { if (value === 'left') delete m.talign; else m.talign = value; }
  else if (key === 'fontSize') m.fontSize = value === 'auto' ? (MEASURE_TYPES.has(m.type) ? 10 : 12) * m.k : value;
  else if (key === 'scale') {
    const r = m.rect, cx = r.x + r.w / 2, cy = r.y + r.h / 2, w = (m.nw || r.w) * value, h = (m.nh || r.h) * value;
    m.rect = { x: cx - w / 2, y: cy - h / 2, w, h };
  } else m[key] = value;
  if (m.type === 'text' && key === 'textColor' && oneColour) m.color = value;
  oneLine(m, key);
  app.changed();
  if (app.editing === m.id) app.editorReposition();
};

// ---- drawing scale ----------------------------------------------------------
// Metres per page point. Scales set by hand win; otherwise the PDF's own views (doc.vps) say. See scales.js.
/** For a page as a whole, or null if it has no scale (or its views differ and none has been chosen). */
app.scaleOf = i => (app.doc ? app.scales.ofPage(i) : null);
/** At the given points ([[x, y], …]) on a page: a sheet can hold views at different scales. */
app.scaleAt = (i, pts) => (app.doc ? app.scales.at(i, pts) : null);
app.scaleFor = m => app.scaleAt(m.page, scalePoints(m));
/** A measurement made in Revu keeps the scale it was made at, as it does there. */
const theirScale = m => !!m.ownScale || !!(app.revu.entryOf(m) || {}).ref;
app.theirScale = theirScale;
/** Measurements that were moved or reshaped, or whose page has a new scale: work them out again. */
app.rescale = list => {
  for (const m of list) {
    if (!MEASURE_TYPES.has(m.type) || theirScale(m)) continue;
    const mpp = app.scaleFor(m);
    app.scales.remark(m, mpp);
    if (!mpp || mpp === m.mpp) continue;
    m.mpp = mpp;
    if (m.type === 'sketch') fitSketch(m);       // its true size stays; what it takes up on the sheet changes
  }
};
/** Set the scale by hand for the page in view or every page, or with null go back to what the PDF says. */
app.setScale = (mpp, allPages) => {
  const sc = app.doc.scale, here = app.doc.pageIndex, was = JSON.stringify([sc.def, sc.pages]);
  app.pushUndo();
  if (allPages) { sc.def = mpp; sc.pages = {}; } else if (mpp) sc.pages[here] = mpp; else delete sc.pages[here];
  const list = app.markups.filter(m => MEASURE_TYPES.has(m.type) && !theirScale(m) && (allPages || m.page === here) && (app.scaleFor(m) || m.mpp) !== m.mpp);
  if (!list.length && JSON.stringify([sc.def, sc.pages]) === was) app.dropUndo();
  app.rescale(list);
  app.changed();
};

// ---- documents --------------------------------------------------------------
/** Free a pdf.js document (newer pdf.js closes it through its loading task). */
function closePdf(pdf) {
  try {
    const p = pdf.destroy ? pdf.destroy() : pdf.loadingTask.destroy();
    if (p && p.catch) p.catch(() => {});
  } catch { /* already closed */ }
}

async function loadPdfjs(bytes, doc) {
  const task = pdfjs.getDocument({
    data: bytes.slice(),                 // pdf.js takes ownership of the buffer it is given
    standardFontDataUrl: asset('../vendor/pdfjs/standard_fonts/'),
    wasmUrl: asset('../vendor/pdfjs/wasm/'),
    iccUrl: asset('../vendor/pdfjs/iccs/'),
    isEvalSupported: false,
  });
  let known = doc.password, asked = false;          // `known`: it was put away with its tab and is read again
  task.onPassword = give => {
    if (known) { const pw = known; known = null; return give(pw); }
    const pw = window.prompt(asked ? 'That password did not work. Try again:' : `${doc.of || 'This PDF'} needs a password:`);
    if (pw == null) { task.destroy(); return; }
    asked = true;
    doc.password = pw;
    give(pw);
  };
  return task.promise;
}
app.loadPdfjs = (bytes, lock = { password: app.doc && app.doc.password }) => loadPdfjs(bytes, lock);          // `lock` is given the password that opened it; `of`: what asks for it
app.closePdf = closePdf;

// ---- several drawings open ------------------------------------------------------
// app.doc is the one in view. The others that have a tab (tabs.js) are put aside as they stand: markups, Undo and Redo, where on the sheet
// one was looking and the finished picture of it. The last few keep their PDF open and are back at once. Of the others it is closed, and read
// again from the device; what else there is of them stays until the tab is closed. After a restart a tab is a name, until it is pressed.
const aside = new Map();          // id → { doc, markups, undo, redo, undone, at (viewer.leave), kept: it is stored as it stands here, saved: the writing of it }, the one left last at the end
/** How many besides the one in view keep their PDF open. One on an iPad, and none that is very large: it closes a page that takes too much memory. */
const READY = { pc: 2, touch: 1, most: 40e6 };
const wait = ms => new Promise(res => setTimeout(res, ms));

/** Store one that is put aside, as it stands. */
function keepAside(r) {
  r.kept = false;
  return (r.saved = write(r).then(ok => { r.kept = ok; if (ok && !r.doc.pdf) r.doc.bytes = null; return ok; }));
}
/** Close the PDF of one that is put aside. Its pages stay in memory as long as they are nowhere else. */
function closeAside(r) {
  app.viewer.shrink(r.at);
  if (r.doc.pdf) closePdf(r.doc.pdf);
  r.doc.pdf = null;
  if (r.kept) r.doc.bytes = null;
}
/** No more of them ready than there may be; `more`: another is about to be opened. */
function thin(more = 0) {
  const ready = [...aside.values()].filter(r => r.doc.pdf), n = Math.max(0, (app.look.pc ? READY.pc : READY.touch) - more);
  ready.forEach((r, i) => { if (i < ready.length - n || (!app.look.pc && r.doc.bytes.length > READY.most)) closeAside(r); });
}
/** Undo of all that are put aside takes no more room together than that of one drawing may (pushUndo). The oldest steps of the one left longest go first; ten stay of each. */
function lighten() {
  let all = 0;
  for (const r of aside.values()) for (const s of [...r.undo, ...r.redo]) all += s.length;
  for (const r of aside.values()) while (all > 4e7 && r.undo.length > 10) all -= r.undo.shift().length;
}
/** What was put aside of a drawing is not wanted any more. */
function forget(id) { const r = aside.get(id); aside.delete(id); if (r) { app.viewer.dropLeft(r.at); closeAside(r); } }

/** Every drawing that is open, the one in view first: { doc, undo, redo }. */
app.drawings = () => [...(app.doc ? [{ doc: app.doc, undo: app.undoStack, redo: app.redoStack }] : []), ...aside.values()];

/** A hand on the drawing, a note being typed, a line half tapped out, an overlay being lined up: finished as it stands, the way it is when a sheet is turned. */
function letGo() {
  if (app.editing) app.commitEdit();
  if (app.overlay && app.overlay.hand.now) app.overlay.hand.stop(true);
  app.tools.abort();
  app.tools.cancelPending();
}
/** Before another drawing comes into view: what is half done belongs to this one. A photo on its way in is waited for, and so are a Save and a change of the pages. */
async function finish() {
  app.ui.closeSheet({ soft: true });
  if (app.editing) app.commitEdit();
  for (let t = 0; app.tools.dragging && t < 10000; t += 30) await wait(30);          // the stroke is drawn to its end
  letGo();
  await app.pins.kept();
  await app.files.idle();
  await app.pagesTool.idle();
}

/** A drawing as the app has it while it is open, from what is stored of it. */
const docFrom = (meta, bytes) => ({
  id: meta.id, name: meta.name, bytes, pdf: null, pageCount: 0, pageIndex: 0, pageInfo: null,
  writable: meta.writable !== false, password: meta.password, srcSize: meta.srcSize, srcSum: meta.srcSum,
  form: meta.form || {}, scale: { def: null, pages: {}, ...(meta.scale || {}) }, job: { number: '', address: '', ...(meta.job || {}) },
  // dirty = it has changes that are not in any file yet. Drawings from before this was tracked count as changed if marked up.
  dirty: meta.dirty ?? (meta.markups || []).length > 0, handle: meta.handle || null, fileTime: meta.fileTime || null,
  fp: meta.fp || null, changedAt: meta.changedAt || meta.updated || null,
  backAt: meta.backAt || null,    // when Undo brought it back to what is in its file, if a backup had seen it with more on it since (backup.js)
  vps: meta.vps || null,          // the scaled views on each page, as the PDF gives them
  layers: meta.layers || null,    // layers switched on or off here: { name: true | false }
  lost: meta.lost || null,        // layers the PDF has but does not list (ocg.js)
  revu: meta.revu || null,        // markups made elsewhere: { id: { ref, page, pure } }
  carried: meta.carried || null,  // markups brought over from an earlier revision and still to be looked at
  synced: meta.synced || null,    // the states of this drawing that have been in a backup (backup.js)
  apart: meta.apart || null,      // those of them that came in as a second copy
  over: meta.over || null,        // PDFs laid over this one (overlay.js)
  overIn: meta.overIn || null,    // overlays that its file has and this device has not, by name: Save would take them out of the file
  loose: !!meta.loose,            // its pages are not stored yet
  stamp: null,                    // `updated` of what is stored, if that was written here
});

/** Open a drawing and bring it into view. `instead`: the id of an older copy it takes the place of. */
async function showDoc(meta, bytes, pdf, { instead = null } = {}) {
  thin(1);
  const doc = docFrom(meta, bytes);
  doc.pdf = pdf || await loadPdfjs(bytes, doc);
  doc.pageCount = doc.pdf.numPages;
  doc.pageIndex = clamp(meta.pageIndex || 0, 0, doc.pageCount - 1);
  if (!doc.fp) doc.fp = (doc.pdf.fingerprints || [])[0] || null;
  await assets.load(assets.idsOf(meta.markups));
  await takeUp({ doc, markups: meta.markups || [], undo: [], redo: [], undone: [], at: null }, instead);
}

/** Bring a drawing that is ready into view, in place of the one that is there: that one is put aside. */
async function takeUp({ doc, markups, undo, redo, undone: undoneThere, at }, instead = null) {
  const old = app.doc;
  // While this one was read the hand may have gone on. From here to the change nothing waits, so nothing can fall between the two.
  if (old) letGo();
  clearTimeout(saveTimer);
  const over = !!old && (old.id === doc.id || old.id === held || (old.id === instead && !old.dirty));          // it is the same drawing, or this one replaces it
  if (instead && (over || !old || old.id !== instead)) { app.tabs.swap(instead, doc.id); forget(instead); }
  if (old && !over) {
    const r = { doc: old, markups: app.markups, undo: app.undoStack, redo: app.redoStack, undone, at: app.viewer.leave(), kept: false, saved: null };
    aside.set(old.id, r);
    keepAside(r).then(ok => { if (!ok) warnNotKept(); });
    lighten();
  }
  aside.delete(doc.id);
  app.doc = doc; held = null;
  app.markups = markups;
  app.sel = null; app.undoStack = undo; app.redoStack = redo; undone = undoneThere;
  const inHand = app.tool;
  app.tool = 'select'; app.el.stage.dataset.tool = 'select';
  if (app.compare) app.compare.stop();
  app.viewer.setDocument(doc.pdf, at);
  app.search.reset();
  app.forms.reset();
  if (inHand !== app.tool) app.emit('tool', app.tool);           // put down with the old drawing
  app.emit('doc', doc);
  app.ui.showHome(false);
  app.ui.closeSheet({ soft: true });
  app.ui.hint(null);
  await app.goPage(doc.pageIndex);
  app.prefs.lastDoc = doc.id;
  store.savePrefs(app.prefs);
  if (over && old.pdf) closePdf(old.pdf);
  thin();
}

/** Are the pages of a drawing kept here still under the same numbers in `pdf`, a newer copy of it, in whatever order? Another program may have numbered them anew. */
async function samePages(kept, pdf) {
  if (kept.password) return false;          // it would be asked for once more
  const old = await loadPdfjs(new Uint8Array(await store.loadFile(kept.id)), {});
  const nums = async d => { const all = []; for (let i = 1; i <= old.numPages; i++) all.push((await d.getPage(i)).ref.num); return String(all.sort((a, b) => a - b)); };       // the photo pages of an export come after these
  try { return await nums(old) === await nums(pdf); } finally { closePdf(old); }
}

// One drawing opens at a time: a file handed over while another is still loading waits its turn.
let opening = Promise.resolve(), queued = 0;
const inTurn = fn => { queued++; const p = opening.then(fn, fn).finally(() => { queued--; if (!queued) app.windows.settle([...(app.doc ? [app.doc.id] : []), ...aside.keys()]); }); opening = p.catch(() => {}); return p; };
/**
 * For a file or a tab that is asked for while long work goes on (an export, pages being moved, a backup coming in): over when that is. Such
 * work opens drawings itself with openStored and openBytes, so those do not wait for it.
 */
app.whenFree = async () => { while (queued || !$('busy').hidden) await wait(30); };
/** Another drawing comes into view, or this one goes: page work that began while that waited its turn is done first, in the drawing it belongs to. */
const workDone = async () => { while (!$('busy').hidden) await wait(30); };
/** Is another drawing on its way into view, or this one out of it? Then nothing is begun on this one that takes a while: it would end on the other. */
app.opening = () => queued > 0;

/**
 * Open a PDF. `handle` (PC only) is the file it came from, so Save can write back into it; `modified` is when
 * the file was last changed.
 *
 * The same drawing may already be on this device. "The same" means the same file name and the same PDF identity
 * (the ID inside the file, which stays with it through every save), so that two different E101.pdf from two jobs
 * are never taken for each other. Then:
 *   - the very same file: carry on where it was left
 *   - a different version, and the copy here has unsaved work: ask
 *   - a different version that is older than the last change made here: carry on with the copy here
 *   - otherwise the file is the newer one and takes the place of the copy here
 * `behind`: one of several; it gets its tab, and the drawing in view stays. `quiet`: whoever calls says what did not open.
 * False if it would not open, null if that was called off.
 */
app.openBytes = (name, bytes, { handle = null, modified = 0, behind = false, quiet = false, says = 'Opening…' } = {}) => inTurn(async () => {
  // What is half done in a sheet (a note, an answer, a photo being drawn on) belongs to the drawing on screen: it is kept there first.
  if (!behind) await finish();
  app.ui.busy(says);
  const sum = sumOf(bytes);
  const probe = { password: undefined };
  let pdf = null, came = null;
  try {
    // What is on screen may have changed a moment ago: put it on record first, so the check below sees it.
    const all = await saveNow(), only = all ? [] : [app, ...aside.values()].filter(r => r.doc && !r.kept).map(metaOf);          // those that are nowhere but in memory
    let here = await store.listDocs().catch(() => []), moved = false;
    for (const d of here.filter(x => x.name === name)) {          // open in another window it is put down there first, and stored as it stands
      const own = await app.windows.own(d.id);
      if (!own) return null;
      moved ||= own !== true;
    }
    if (moved) { here = await store.listDocs().catch(() => []); app.ui.busy(says); }
    const named = [...only, ...here.filter(d => !only.some(o => o.id === d.id))].filter(d => d.name === name);
    let replaces = null, before = null;          // the copy whose place it takes, and the one it comes after: that may stay as well
    if (named.length) {
      pdf = await loadPdfjs(bytes, probe);
      const fp = (pdf.fingerprints || [])[0] || null;
      const mine = named.filter(d => (d.fp ? d.fp === fp : d.srcSize === bytes.length));
      const twin = mine.find(d => (d.srcSum ? d.srcSum === sum : d.srcSize === bytes.length));
      let old = twin;          // one whose pages could not be stored has nothing to carry on with, unless this is the very same file
      for (const d of mine) if (!old && (only.includes(d) || await store.hasFile(d.id))) old = d;
      let keep = !!twin;
      if (old && !twin) {
        if (old.dirty ?? (old.markups || []).length > 0) {
          app.ui.busy(null);
          const pick = await app.ui.choose('This drawing is already on this device',
            `${quiet ? `${name}: the` : 'The'} copy here has changes that were never saved or exported. Opening the file keeps that copy as well, under the same name.`,
            ['Open the file', 'Carry on with my copy']);
          if (pick !== 0 && pick !== 1) { closePdf(pdf); return null; }
          keep = pick === 1;
          app.ui.busy(says);
        } else if (modified && old.changedAt && modified < old.changedAt) keep = true;
        else replaces = old;
        if (!keep) before = old;
      }
      if (keep) {
        closePdf(pdf);
        const more = twin && !(twin.dirty ?? (twin.markups || []).length > 0) && (await app.overlay.lacking(twin)).length ? await overlaysAgain(twin.id, bytes, probe.password) : null;          // the file has an overlay that is not here. With changes that are not in the file its sheets may be others by now
        const pages = async () => (await importPdf(PDFLib, bytes, probe.password)).baseBytes;
        if (behind) await joinTab((more && await store.getDoc(old.id)) || old, { handle, pages, time: (old.srcSum ? old.srcSum === sum : old.srcSize === bytes.length) ? modified : 1 });
        else await openStoredNow(old.id, handle, { pages, again: true });
        if (!twin && !behind) app.ui.toast('Carried on with the copy on this device');
        if (more && !behind) { const also = app.overlay.tell(more.over ? more : null); app.ui.toast([more.said || (also ? '' : 'Opened again, with the overlay that was missing here'), also ? also.text : ''].filter(Boolean).join(' '), (also && also.act) || undefined); }
        return;
      }
    }
    if (!pdf) pdf = await loadPdfjs(bytes, probe);
    const imp = await importPdf(PDFLib, bytes, probe.password, new Set(await store.assetKeys().catch(() => [])));
    for (const a of imp.assets || []) await assets.put(a);
    const changed = imp.baseBytes !== bytes;
    const meta = {
      id: newId(), name, pageIndex: 0, markups: imp.markups, writable: imp.writable, password: probe.password, srcSize: bytes.length, srcSum: sum,
      dirty: false, handle, fp: (pdf.fingerprints || [])[0] || null, changedAt: modified || Date.now(),
    };
    // The scale set by hand is in the file. A file from before it was: pick it up from the measurements, which carry theirs.
    meta.scale = imp.scale || scalesFrom(imp.markups.filter(m => MEASURE_TYPES.has(m.type) && !m.ownScale), imp.vps);
    // A newer copy of a drawing that was here, on the same sheets: what was answered here about its scales still stands.
    const plots = list => JSON.stringify((list || []).map(v => v || []));
    if (replaces && replaces.scale && replaces.scale.settled && plots(replaces.vps) === plots(imp.vps)) {
      const answers = Object.entries(replaces.scale.settled), to = [];          // an answer goes with its sheet, which may have been moved there
      for (const [i, a] of answers) to.push(a.page ? String(await pdf.getPageIndex(a.page).catch(() => i)) : i);
      const moved = answers.some(([i], k) => i !== to[k]) && await samePages(replaces, pdf).catch(() => false);
      meta.scale = { ...meta.scale, settled: Object.fromEntries(answers.map(([i, a], k) => [moved ? to[k] : i, a])) };
    }
    // What lay over the copy that was here lies over this one: in the same place where the sheet is the same, to be lined up again where it is not.
    let laid = before && before.over ? await app.overlay.along(before.over, () => pagesOf(before.id), imp.baseBytes, { passwords: [before.password || probe.password, probe.password] }) : null;
    // A file with the overlay in it: it is one here too, not a page of the drawing.
    came = await overlaysOf(imp, laid && laid.over);
    const short = came ? came.said : '';
    if (came && came.missing.length) meta.overIn = came.missing;
    if (laid) { meta.over = laid.over; delete meta.over.filed; }
    if (came && came.over) { meta.over = came.over; laid = { over: came.over, changed: [...new Set([...(laid ? laid.changed : []), ...came.changed])].sort((a, b) => a - b), gone: (laid ? laid.gone : 0) + came.gone, unsure: !!laid && laid.unsure }; }
    meta.vps = imp.vps;
    meta.lost = imp.lost;
    // Markups made in Revu (or anywhere else): editable here, and left exactly as they are in the file until changed.
    const theirs = imp.foreign ? imp.foreign.markups : [];
    if (imp.foreign) {
      const at = imp.foreign.order || new Map(), all = [...theirs, ...imp.markups];
      meta.markups = all.sort((a, b) => a.page - b.page || (at.get(a.id) ?? 1e9) - (at.get(b.id) ?? 1e9));
      meta.revu = imp.foreign.registry;
    }
    await store.saveFile(meta.id, bufferOf(imp.baseBytes)).catch(err => { console.warn('could not keep a copy', err); meta.loose = true; });
    const instead = replaces && !(behind && app.doc && app.doc.id === replaces.id) ? replaces.id : null;          // two versions picked together, and the first is in view: both stay
    if (changed) { closePdf(pdf); pdf = null; }
    const word = !imp.writable ? ['View only', 'Redline can show this PDF but cannot write markups into it. Re-save it from Revu, or print it to a new PDF, to mark it up.']
      : imp.secured ? ['This PDF is locked by its author', 'Whoever made it set it to block changes. Redline can still add your markups, but the copy you export will not carry that lock. Only go ahead if you are allowed to mark up this drawing.'] : null;
    if (behind) await putBehind({ ...meta, fileTime: handle ? modified : null }, imp.baseBytes, pdf, { instead, word, laid });
    else { await showDoc(meta, imp.baseBytes, pdf, { instead }); if (came) await saveNow(); else saveNow(); }
    if (instead && !aside.has(instead)) { await store.removeDoc(instead).catch(() => {}); assets.sweep(); }
    if (behind) return;
    const said = app.overlay.tell(laid), over = short ? { text: [short, said && said.text].filter(Boolean).join(' '), act: said && said.act } : said;
    if (word) app.ui.alert(...(over ? [word[0], `${word[1]} ${over.text}`] : word));
    else if (replaces || over) app.ui.toast([replaces ? 'Opened the newer copy of this drawing' : '', over ? over.text : ''].filter(Boolean).join('. '), (over && over.act) || undefined);
    else if (imp.markups.length || theirs.length) {
      const n = theirs.length, mine = imp.markups.length;
      app.ui.toast(!n ? `${mine} Redline ${mine === 1 ? 'markup is' : 'markups are'} editable again` : !mine ? `${n} ${n === 1 ? 'markup' : 'markups'} from Revu can be edited here` : `${mine + n} markups can be edited, ${n} of them from Revu`);
    }
  } catch (e) {
    console.error(e);
    if (!quiet) app.ui.alert('That file would not open', e && e.name === 'PasswordException' ? 'A password is needed to open it.' : 'It may not be a PDF, or it may be damaged.');
    return false;
  } finally { if (came) came.done(); app.ui.busy(null); }
});

/** The overlays that a file had in it, for a drawing that has `had` over it already (fromFile in overlay.js). Null if it had none. */
const overlaysOf = async (imp, had) => (imp.over ? app.overlay.fromFile(imp.over, had).catch(e => {
  console.warn('the overlay in the file', e);
  return { over: null, missing: imp.over.over.layers.map(l => l.name), said: 'The overlay in it would not open here: that is only in the file.', done() {} };
}) : null);
/** The very file that a drawing here came from has overlays that this device has not: they are taken out of it once more, and all else of the drawing stays as it is. */
async function overlaysAgain(id, bytes, password) {
  const r = app.doc && app.doc.id === id ? app : aside.get(id), d = r ? r.doc : await store.getDoc(id), came = d && await overlaysOf(await importPdf(PDFLib, bytes, password), d.over);
  if (!came) return null;
  try {
    if (came.over) d.over = came.over;
    d.overIn = came.missing.length ? came.missing : null;
    if (r === app) { app.overlay.renew(); await saveNow(); } else if (r) await keepAside(r); else await store.saveDoc(d);
    return came;
  } finally { came.done(); }
}
/** The pages of a drawing that is here, as they are stored, or in memory if there was no room for them. */
async function pagesOf(id) { const { doc } = app.drawings().find(r => r.doc.id === id) || {}; return (doc && doc.loose && doc.bytes) || store.loadFile(id); }
/** A new drawing that is not to be shown now: it is stored, and waits behind the one in view. `word`, `laid`: what is to be said about it when it is first looked at. */
async function putBehind(meta, bytes, pdf, { instead, word, laid }) {
  const doc = docFrom(meta, bytes), p = pdf || await loadPdfjs(bytes, doc);          // its pages may not be those of the file: the photo pages of an export are left off
  doc.pageCount = p.numPages;
  closePdf(p);
  const r = { doc, markups: meta.markups || [], undo: [], redo: [], undone: [], at: null, kept: false, saved: null, word, laid };
  if (instead) { app.tabs.swap(instead, doc.id); forget(instead); }
  aside.set(doc.id, r);
  if (!(await keepAside(r))) warnNotKept();
  app.tabs.add(doc);
}
/** One of several files is a drawing that is here already: it gets its tab, and knows the file it was opened from. */
async function joinTab(d, { handle, pages, time }) {
  const r = aside.get(d.id), doc = app.doc && app.doc.id === d.id ? app.doc : r && r.doc;
  if (doc) {
    if (handle) Object.assign(doc, { handle, fileTime: time });
    if (r) await keepAside(r); else saveNow();
  } else {
    const meta = handle ? { ...d, handle, fileTime: time } : d, there = await store.hasFile(d.id);
    if (!there) await store.saveBoth(meta, bufferOf(await pages())); else if (handle) await store.saveDoc(meta);
  }
  app.tabs.add(doc || (handle ? { ...d, handle } : d));
}

/**
 * Bring back one that was put aside, as it was left. False if there is something newer to show: what is stored was written by somebody else
 * since (a backup that was brought in, another window).
 */
async function bringBack(r, handle) {
  const { doc } = r;
  await r.saved;
  if (r.kept) {
    const [there, pages] = await Promise.all([store.getDoc(doc.id), store.hasFile(doc.id)]).catch(() => [null, true]);
    if (there && there.updated !== doc.stamp) return false;
    if ((there === undefined || !pages) && !doc.bytes) return false;                       // removed somewhere else
    if (there === undefined || !pages) { doc.loose = true; r.kept = false; }               // that too, but in memory it is whole: it is stored again
    if (there) { doc.synced = there.synced || null; doc.apart = there.apart || null; }     // noted by a backup in the meantime
  }
  if (!doc.pdf) {
    thin(1);
    const buf = doc.bytes || await store.loadFile(doc.id);
    if (!buf) return false;
    const bytes = doc.bytes || new Uint8Array(buf);
    doc.pdf = await loadPdfjs(bytes, doc);
    doc.bytes = bytes;
  }
  await assets.load(assets.idsOf(r.markups));
  if (handle) doc.handle = handle;
  await takeUp(r);
  const over = app.overlay.tell(r.laid);
  if (r.word) app.ui.alert(...r.word);
  else if (over) app.ui.toast(over.text, over.act);
  return true;
}

/** `again`: opened from its file while it is open here. `replaced`: what is stored is newer than what is in memory. `stay`: if it does not open, what is in view stays. */
async function openStoredNow(id, handle = null, { replaced = false, pages = null, again = false, stay = false } = {}) {
  let known = null;
  if (replaced) forget(id); else await finish();
  const r = aside.get(id);
  if (!r || !r.doc.pdf) {
    // The picture of the sheet as it was left comes at once. The veil only if it takes longer than a moment.
    $('busy').classList.add('soon');
    app.ui.busy('Opening…');
    if (r) app.viewer.coverWith(r.at);
  }
  try {
    if (!(await app.windows.own(id))) { if (!app.doc) app.ui.showHome(true); return; }
    if (app.doc && app.doc.id === id && !replaced) await saveNow();        // it is open already: what was done to it a moment ago counts
    if (again && app.doc && app.doc.id === id) {
      if (handle) { app.doc.handle = handle; saveNow(); }
      app.ui.showHome(false);
      return app.ui.refresh();
    }
    if (r) { if (await bringBack(r, handle)) return void (handle && saveNow()); forget(id); }
    app.ui.busy('Opening…');
    const [meta, buf] = await Promise.all([store.getDoc(id), store.loadFile(id)]);
    known = meta;
    if (!meta || (!buf && !pages)) throw new Error('missing');
    if (!buf) meta.loose = true;          // there was no room for its pages; the file it came from has them
    if (handle) meta.handle = handle;
    else meta.handle = await app.tabs.link(meta);        // if there is none, Save asks where
    await showDoc(meta, buf ? new Uint8Array(buf) : await pages());
    if (handle || !buf) saveNow();
  } catch (e) {
    console.error(e);
    app.ui.alert('That file would not open', known ? 'There was no room to store its pages on this device. Open the PDF it came from: your markups are kept and go back onto it.' : 'It is no longer stored on this device.');
    if (!stay || !app.doc) app.ui.showHome(true);
  } finally { app.viewer.uncover(); app.ui.busy(null); $('busy').classList.remove('soon'); }
}
/** Open a drawing kept on this device. `replaced`: what is stored is newer than what is on screen (a backup was brought in). */
app.openStored = (id, how = {}) => inTurn(async () => { if (how.stay) await workDone(); return openStoredNow(id, null, how); });

/** With no drawing in view: the start page is what is left. */
function putDown() {
  clearTimeout(saveTimer);
  app.viewer.setDocument(null);
  closePdf(app.doc.pdf);
  app.doc = null; app.markups = []; app.sel = null; app.undoStack = []; app.redoStack = []; undone = [];
  app.prefs.lastDoc = null; store.savePrefs(app.prefs);
  app.emit('close');
  app.renderAll();
  app.forms.reset();
  app.ui.refresh();
}
/** Is a drawing that is open stored as it stands, with all that is half done on it? Tried now. False if there is no room for it. */
app.keepDrawing = id => inTurn(async () => {
  const mine = app.doc && app.doc.id === id;
  if (mine) await finish();
  const r = mine ? app : aside.get(id), ok = !r || (mine ? id === held || await write(app) : r.kept || await r.saved || await keepAside(r));
  if (!ok) warnNotKept();
  return ok;
});
/** What was put aside of a drawing is let go of, for good: its Undo goes with it. False if it is not stored as it stands: then it stays. */
app.dropAside = id => inTurn(async () => {
  const r = aside.get(id);
  if (r && !(await r.saved) && !r.kept) return false;
  forget(id);
  if (r && r.doc.over) app.overlay.sweep().catch(() => {});          // what Undo might have brought back is not wanted any more
  return true;
});
/** Put the drawing in view away and show none. It stays on the device. False if it could not be stored: then it stays in view. */
app.leaveDoc = () => inTurn(async () => {
  await workDone();
  if (!app.doc) return true;
  await finish();
  if (app.doc.id !== held && !(await write(app))) { warnNotKept(); return false; }
  putDown();
  return true;
});

/**
 * Another window opens a drawing that is open here (windows.js): it is stored and put down, and only its tab stays. Not if there was no room to
 * store it. Long work that goes on here is waited for before this takes its turn: it may open a drawing itself, which would wait for this one.
 * This window may have been asleep, or busy, for longer than the other one waits. What was drawn there since is newer than what is here, and stays.
 * `wanted`: does the other one still want it? If not, it stays open here.
 */
app.handOver = async (id, wanted = () => true) => {
  await app.whenFree();
  await inTurn(async () => {
    if (!wanted()) return;
    if (app.doc && app.doc.id === id) {
      const { doc } = app;
      await finish();
      const there = await store.getDoc(id).catch(() => null), other = !!there && there.updated !== doc.stamp, newer = other && there.changedAt > (doc.changedAt || 0);
      // What lies over it is no change to it, and is looked at by itself.
      const over = other ? app.overlay.merge(there.over, doc.over) : doc.over;
      if (newer && over) await store.saveDoc({ ...there, over, updated: there.updated + 1 }).catch(() => {}); else doc.over = over;
      if (id !== held && !newer && !(await write(app))) return warnNotKept();
      if (!wanted()) return;
      putDown();
      app.ui.showHome(true);
      app.ui.toast(`${doc.name} is open in the other window now`);
    } else {
      const r = aside.get(id);
      if (r && ((await r.saved) || r.kept) && wanted()) forget(id);
    }
  });
};

/** For good, with its markups. What is going on with it (a page being added) is done first: it would be stored again. */
app.removeStored = async id => {
  await app.whenFree();
  await inTurn(async () => {
    if (!(await app.windows.own(id))) return;
    if (app.doc && app.doc.id === id) clearTimeout(saveTimer);
    forget(id);
    await store.removeDoc(id);
    app.tabs.gone(id);
    if (app.doc && app.doc.id === id) putDown();
    assets.sweep();
  });
  app.overlay.sweep().catch(() => {});
};

/**
 * Swap the open drawing's pages for an edited set (pages turned, added, removed, moved).
 * The markups given are already on their new pages; undo history does not survive this. `map` says where each page went
 * (its new number, or -1) and `turned` which one was turned, for whoever keeps something else by page. All of it changes at
 * once, when the new pages have been read; if they cannot be, or the drawing has gone meanwhile, nothing does.
 */
app.replaceBytes = async (bytes, markups, pageIndex, { vps = null, revu = null, lost = null, map = null, turned = null } = {}) => {
  const doc = app.doc;
  if (!doc) return;
  if (app.editing) app.commitEdit();
  app.tools.cancelPending({ discard: true });
  const pdf = await loadPdfjs(bytes, doc), old = doc.pdf;
  if (app.doc !== doc) return closePdf(pdf);
  doc.bytes = bytes; doc.pdf = pdf;
  touched(); doc.filed = null;
  doc.pageCount = pdf.numPages;
  doc.vps = vps; doc.revu = revu; doc.lost = lost;
  app.markups = markups;
  app.sel = null; app.undoStack = []; app.redoStack = [];
  app.viewer.setDocument(doc.pdf);
  app.search.reset();
  app.forms.reset();
  doc.pageIndex = clamp(pageIndex, 0, doc.pageCount - 1);           // before anybody hears of it: the old number may be past the end
  if (map) app.emit('pages', { map, turned });
  app.emit('doc', doc);
  clearTimeout(saveTimer);
  await store.saveBoth(metaOf({ doc, markups }), bufferOf(bytes)).then(() => { doc.loose = false; }, err => { console.warn('could not keep the new pages', err); doc.loose = true; });
  closePdf(old);
  if (app.doc !== doc) return;
  await app.goPage(doc.pageIndex);
  saveNow();
};

let goes = 0, going = null;
/** Show a sheet. Done when it is there, or, if another was asked for in the meantime, when that one is. */
app.goPage = i => { const n = ++goes; return (going = goNow(i, n)); };
async function goNow(i, n) {
  if (app.editing) app.commitEdit();
  app.tools.cancelPending();
  const doc = app.doc;
  doc.pageIndex = clamp(i, 0, doc.pageCount - 1);
  app.tools.resetCount();
  app.sel = null;
  app.el.marks.textContent = ''; groups.clear(); app.el.sel.textContent = '';
  app.el.fields.textContent = ''; app.el.found.textContent = '';
  const info = await app.viewer.showPage(doc.pageIndex);
  if (!info) return n === goes ? undefined : going;          // turned on already: the call that came later does the rest
  if (app.doc !== doc) return;
  doc.pageInfo = info;
  app.renderAll();
  app.forms.render();
  app.search.render();
  app.emit('page', doc.pageIndex);
  app.ui.refresh();
  scheduleSave();
}

/** Show a markup: go to its page, select it and bring it to the middle of the screen. */
app.reveal = async m => {
  if (m.page !== app.doc.pageIndex) await app.goPage(m.page);
  if (!app.doc || m.page !== app.doc.pageIndex) return;          // turned on already
  if (app.tool !== 'select') app.setTool('select');
  app.select(m.id);
  const b = app.shapesOf(m).bbox, st = app.el.stage.getBoundingClientRect(), v = app.viewer.view;
  const scale = Math.max(v.scale, Math.min(app.viewer.fitScale * 2.5, 3));
  app.viewer.setView({ scale, tx: st.width / 2 - (b.x + b.w / 2) * scale, ty: st.height / 2 - (b.y + b.h / 2) * scale }, { settle: true });
};

app.buildPdf = async ({ flatten = false, photoPages = true, markups = app.markups, bytes = app.doc.bytes } = {}) => {
  const { password, form, fp, name, revu, scale } = app.doc;       // all of it as it is now: the list and the registry must be of the same moment
  const matrices = {};
  for (const p of new Set(markups.map(m => m.page))) matrices[p] = (await app.viewer.pageInfo(p)).matrix;
  await assets.load(assets.idsOf(markups));
  return exportPdf(PDFLib, bytes, markups, {
    font: app.font, author: app.prefs.author || 'Redline', flatten, matrices, password,
    assets, form, photoPages, title: name.replace(/\.pdf$/i, ''), docId: fp,
    registry: revu, scale: { def: scale.def, pages: { ...scale.pages } },
  });
};
app.exportName = (suffix = 'markup', ext = 'pdf') => {
  const base = app.doc.name.replace(/\.pdf$/i, '').replace(/ \((markup|flattened|report|text|pages|with overlay)\)$/i, '');
  return `${base} (${suffix}).${ext}`;
};

// ---- start ------------------------------------------------------------------
async function start() {
  app.viewer = createViewer(app.el, view => { app.renderSelection(); if (app.editing) app.editorReposition(); app.emit('view', view); }, {
    options: pdf => ({ ...app.layers.renderOptions(pdf), ...app.revu.renderOptions(pdf) }),
    prepare: (pdf, i) => app.revu.prepare(pdf, i),
    hasFields: app.hasFields,
    drawn: (what, area) => app.overlay.drawn(what, area),
    PATH: pdfjs.OPS.constructPath,
  });
  initLayout(app);         // which look, and which button stands where: the others build on it
  initUI(app);
  initKeys(app);           // early: the others say here what Esc does in them
  initMenu(app);
  initDark(app);           // before anything is drawn on the sheet
  initScales(app);
  initLayers(app);
  initSheets(app);
  initRevu(app);
  initExtPics(app);
  initRevuPanel(app);
  initTools(app);
  initEditor(app);
  initKit(app);
  initPins(app);
  initForms(app);
  initPages(app);
  // Asked for while another drawing is on its way into view, a page is turned, added or deleted in that one, when it is there.
  for (const k of ['turn', 'blank', 'extract', 'remove']) { const now = app.pagesTool[k]; app.pagesTool[k] = async (...how) => { while (app.opening()) await app.whenFree(); return app.doc ? now(...how) : undefined; }; }
  initSearch(app);
  initReport(app);
  initFiles(app);
  initBackup(app);
  initCompare(app);
  initToolsets(app);
  initLegend(app);
  initCarry(app);
  initSnap(app);
  initOverlay(app);
  initTabs(app);
  initTable(app);
  initStatus(app);
  initMenus(app);
  initDesktop(app);
  initSide(app);           // last: the panels have said by now what they are called
  initWindows(app);
  app.ui.refresh();

  $('file').addEventListener('change', e => {
    const files = [...e.target.files];
    e.target.value = '';
    app.files.openAll(files.map(f => ({ name: f.name, file: f })));
  });
  window.addEventListener('dragover', e => e.preventDefault());
  window.addEventListener('drop', async e => {
    e.preventDefault();
    const files = [...(e.dataTransfer?.files || [])], items = [...(e.dataTransfer?.items || [])].filter(x => x.kind === 'file');
    const kit = files.find(x => /\.(redlinekit|json|btx|bpx)$/i.test(x.name));
    // On a PC a dropped file can be written back to: all of them are asked for before the event is over.
    const pdfs = files.map((file, i) => ({ name: file.name, file, item: items[i] })).filter(x => /pdf$/i.test(x.file.type) || /\.pdf$/i.test(x.name))
      .map(({ item, ...x }) => ({ ...x, handle: item && item.getAsFileSystemHandle ? item.getAsFileSystemHandle().then(got => (got && got.kind === 'file' ? got : null), () => null) : null }));
    if (kit) await app.kit.importFile(kit);
    app.files.openAll(pdfs);
  });
  document.addEventListener('visibilitychange', () => { if (document.hidden) saveNow(); });
  window.addEventListener('pagehide', saveNow);
  store.keepStorage();

  const q = new URLSearchParams(location.search).get('open');     // for testing: ?open=some.pdf on this site
  try {
    if (q && new URL(q, location.href).origin === location.origin) {
      const r = await fetch(q);
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      await app.openBytes(decodeURIComponent(q.split('/').pop()), new Uint8Array(await r.arrayBuffer()));
    } else if (app.prefs.lastDoc && await store.getDoc(app.prefs.lastDoc) && await app.windows.own(app.prefs.lastDoc, { ask: false })) {
      await app.openStored(app.prefs.lastDoc);
    } else {
      app.ui.showHome(true);
    }
  } catch (e) {
    console.error(e);
    app.ui.showHome(true);
  }

  if ('serviceWorker' in navigator && location.protocol === 'https:') keepUpToDate();
}

/**
 * Offline copy and updates. The app runs from the copy kept on the device; a new version downloads in the
 * background and takes over. Then the open app moves onto it: straight away if it was only just opened (or brought
 * back to the front) and nothing is half-done, otherwise it asks. Opening it from the home screen after a while also
 * looks for an update, not only a fresh start, because iOS keeps the app in memory.
 */
function keepUpToDate() {
  const sw = navigator.serviceWorker, hadOne = !!sw.controller;
  let shownAt = performance.now(), swapping = false;
  sw.register('sw.js').then(reg => {
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) return;
      shownAt = performance.now();
      reg.update().catch(() => {});
    });
  }).catch(err => console.warn('offline cache not set up', err));
  const swap = async () => {
    if (swapping) return;
    swapping = true;
    if (app.editing) app.commitEdit();
    if (await saveNow()) location.reload(); else swapping = false;          // what is not stored would be gone
  };
  sw.addEventListener('controllerchange', async () => {
    if (!hadOne || swapping) return;          // the very first install: this page already is the newest
    const quiet = !app.editing && !app.tools.tapping && !app.tools.pending && !app.ui.boxOpen();
    if (quiet && performance.now() - shownAt < 20000) return swap();
    const pick = await app.ui.choose('Redline has been updated', 'The new version is ready. Everything you have done is kept.', ['Use it now', 'Later']);
    if (pick === 0) swap();
  });
}
app.started = start();          // over when the last drawing, or the start page, is up
