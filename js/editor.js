// Typing into a text box: a real text field laid exactly over the markup.
import { layoutText, textPad } from './shapes.js';
import { LINE_HEIGHT, ASCENT } from './text.js';

export function initEditor(app) {
  const ta = app.el.editor;
  let cur = null;       // { m, isNew, before, prevView }
  const coarse = () => window.matchMedia('(pointer: coarse)').matches;

  function position() {
    if (!cur) return;
    const m = cur.m, v = app.viewer.view;
    const tb = layoutText(m, app.font), pad = textPad(m);
    // iOS zooms the whole page if a focused field's font is under 16 px, so the field is
    // always laid out at 16 px or more and shrunk with a transform when zoomed out.
    const S = Math.max(v.scale, 16 / m.fontSize);
    const inner = m.box.w != null ? m.box.w - 2 * pad : m.fontSize * 18;
    const at = app.viewer.toStage(tb.x, tb.lines[0].y - ASCENT * tb.size - pad);
    Object.assign(ta.style, {
      fontWeight: m.bold ? 'bold' : 'normal',
      textAlign: m.talign || 'left',
      fontSize: `${m.fontSize * S}px`,
      lineHeight: String(LINE_HEIGHT),
      padding: `${pad * S}px`,
      width: `${(inner + 2 * pad) * S + 2}px`,
      height: `${(tb.h + tb.lh) * S}px`,
      color: app.darkSheet.words(m),
      transform: `translate(${at.x}px, ${at.y}px) scale(${v.scale / S})`,
    });
  }

  /** On a touch screen, bring the text box to where the keyboard will not cover it. */
  function bringIntoView() {
    if (!coarse()) return;
    const m = cur.m, v = app.viewer.view, st = app.el.stage.getBoundingClientRect();
    const tb = layoutText(m, app.font);
    const scale = Math.max(v.scale, 15 / m.fontSize);
    const at = app.viewer.toStage(tb.x, tb.y);
    const fine = scale === v.scale && at.x >= 12 && at.x <= st.width * 0.6 && at.y >= 12 && at.y + tb.h * v.scale <= st.height * 0.4;
    if (fine) return;
    cur.prevView = { ...v };
    app.viewer.setView({ scale, tx: st.width * 0.16 - tb.x * scale, ty: st.height * 0.18 - tb.y * scale }, { settle: true });
  }

  app.startEdit = (m, isNew = false) => {
    if (cur && cur.m.id === m.id) return ta.focus({ preventScroll: true });          // "Edit" pressed while it is being typed in
    if (cur) app.commitEdit();
    if (!isNew) app.pushUndo();
    cur = { m, isNew, before: m.text || '', prevView: null, step: app.undoStack[app.undoStack.length - 1], back: app.untyped() };
    app.editing = m.id;
    app.revu.sync();            // the original goes out of the picture while its words are being changed
    ta.value = m.text || '';
    cur.opened = ta.value;
    bringIntoView();
    ta.style.display = 'block';
    position();
    ta.focus({ preventScroll: true });
    ta.setSelectionRange(ta.value.length, ta.value.length);
    app.renderAll();            // the lot: what lies over it may have to be drawn here for now
    app.ui.refresh();
  };

  app.commitEdit = () => {
    if (!cur) return;
    const { m, isNew, before, opened, prevView, step, kept, typed, back } = cur;
    cur = null;
    app.editing = null;
    ta.blur();
    ta.style.display = 'none';
    if (!isNew && ta.value === opened) {
      // Only looked at: it stays letter for letter what it was, and nothing has changed.
      m.text = before;
      if (dropStart(step, kept) && typed) back();          // it was stored with letters that are gone again
      if (prevView) app.viewer.setView(prevView, { settle: true });
      window.scrollTo(0, 0);
      app.revu.sync();
      app.renderAll(); app.ui.refresh();
      return;
    }
    m.text = app.font.clean(ta.value).replace(/\s+$/, '');
    const lost = app.font.lost(ta.value);
    if (lost) app.ui.toast(`There is now a question mark for ${lost}: a PDF note cannot show it`);
    let removed = false;
    // Emptied, a note is deleted. With what somebody else wrote to it that is not done in passing.
    if (!m.text && !isNew && before && app.repliedTo(m)) { m.text = before; app.ui.toast('This note has a reply. Pick it and delete it.'); }
    if (!m.text) {
      if (m.type === 'cloudplus') { m.type = 'cloud'; delete m.box; delete m.text; }
      else { app.markups = app.markups.filter(x => x.id !== m.id); if (app.sel === m.id) app.sel = null; removed = true; }
    }
    if (isNew && removed) app.dropUndo(); else if (!isNew && m.text === before) dropStart(step, kept);
    if (prevView) app.viewer.setView(prevView, { settle: true });
    window.scrollTo(0, 0);
    app.changed();
  };

  /**
   * What is stored of the markups while a new note has no words yet: what would be left of it if the typing were over now. With the note itself among them,
   * a page that dies here would leave a note behind that nobody can see.
   */
  app.withoutBlank = list => {
    if (!cur || !cur.isNew || cur.m.text.trim() || !list.includes(cur.m)) return list;
    const { box, text, ...rest } = cur.m;
    return cur.m.type === 'cloudplus' ? list.map(m => (m === cur.m ? { ...rest, type: 'cloud' } : m)) : list.filter(m => m !== cur.m);
  };

  /** The words are what they were: the step put down when the typing began is for nothing. An option changed since has its own, which stays. True if nothing was changed at all. */
  function dropStart(step, kept) {
    const s = app.undoStack, i = s.lastIndexOf(step);
    if (i === s.length - 1 && !kept) { app.dropUndo(); return true; }
    if (s[i - 1] === step) s.splice(i, 1);
    return false;
  }
  /** An option changed while there are no words in the note puts down no step: the one from when the typing began is the one to go back to. */
  app.keepStart = () => { if (cur) cur.kept = true; };

  app.editorReposition = position;

  ta.addEventListener('input', () => {
    if (!cur) return;
    cur.m.text = ta.value; cur.typed = true;
    app.typing();
    position();
    app.renderOne(cur.m);
    app.renderSelection();
  });
  ta.addEventListener('keydown', e => {
    if (e.key === 'Escape' || (e.key === 'Enter' && (e.metaKey || e.ctrlKey))) { e.preventDefault(); app.commitEdit(); }
    e.stopPropagation();
  });
  // A press on an option must not end the typing first: that draws the bar again, and the press lands on nothing.
  for (const id of ['props', 'pop']) document.getElementById(id).addEventListener('mousedown', e => { if (cur && !e.target.closest('input, select, textarea')) e.preventDefault(); });
  ta.addEventListener('blur', () => { setTimeout(() => { if (cur && document.activeElement !== ta) app.commitEdit(); }, 0); });
}
