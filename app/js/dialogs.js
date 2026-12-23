// The boxes of the frame itself: More, Export, a finished file, Settings.
import { icon } from './icons.js';
import { photosOf } from './shapes.js';
import * as store from './store.js';

export function initDialogs(app) {
  const { h, toast, busy, alert, openSheet, closeSheet, moreEntries } = app.ui;

  /** Hand a finished file to the user: the iOS share sheet where there is one, a download otherwise. */
  function deliver(bytes, name, mime, note, onDone = null) {
    const file = new File([bytes], name, { type: mime });
    const size = file.size;
    const canShare = !!(navigator.canShare && navigator.canShare({ files: [file] }));
    const share = async () => {
      try { await navigator.share({ files: [file], title: name }); if (onDone) onDone(); closeSheet(); }
      catch (e) { if (e && e.name !== 'AbortError') toast('Sharing did not work. Try Download.'); }
    };
    const download = () => {
      const url = URL.createObjectURL(file);
      const a = h('a', { href: url, download: name });
      document.body.append(a); a.click(); a.remove();
      if (onDone) onDone();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    };
    openSheet('Ready', [
      h('div', { class: 'file-out' }, `${name} · ${size > 1048576 ? `${(size / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(size / 1024))} KB`}`),
      note ? h('p', { class: 'muted' }, note) : null,
      h('div', { class: 'row' },
        canShare ? h('button', { class: 'btn primary', html: `${icon('share', 22)}<span>Share or save</span>`, onclick: share }) : null,
        h('button', { class: canShare ? 'btn' : 'btn primary', html: `${icon('download', 22)}<span>Download</span>`, onclick: download })),
    ]);
  }

  // ---- export -------------------------------------------------------------
  function exportSheet() {
    if (!app.doc) return;
    if (app.editing) app.commitEdit();
    app.tools.cancelPending();
    if (!app.doc.writable) return alert('This PDF cannot be saved to', 'Redline can show this file but cannot write markups into it. Try re-saving it from Revu or printing it to a new PDF first.');
    const n = app.markups.length, photos = app.markups.reduce((t, m) => t + (m.type === 'pin' ? photosOf(m).length : 0), 0);
    const asWas = app.markups.filter(app.revu.isGhost).length;
    const withPhotos = h('input', { type: 'checkbox', id: 'exp-photos', checked: true });
    const run = async flatten => {
      busy('Building PDF…');
      try {
        const bytes = await app.buildPdf({ flatten, photoPages: withPhotos.checked });
        // An editable copy holds everything, so once it has been handed over the drawing counts as saved.
        deliver(bytes, flatten ? app.exportName('flattened') : app.doc.name, 'application/pdf', flatten ? 'Markups are part of the page and cannot be moved.' : 'Markups stay editable in Revu and other PDF apps. Saved over the original, it is the same drawing with your markups in it.', flatten ? null : () => app.markSaved());
      } catch (e) {
        console.error(e);
        alert('Export did not work', String((e && e.message) || e));
      } finally { busy(null); }
    };
    openSheet('Export', [
      h('p', { class: 'muted' }, `${n} ${n === 1 ? 'markup' : 'markups'} on ${new Set(app.markups.map(m => m.page)).size || 0} of ${app.doc.pageCount} ${app.doc.pageCount === 1 ? 'page' : 'pages'}.${asWas ? ` ${asWas} came with the file and ${asWas === 1 ? 'is' : 'are'} unchanged: an editable copy keeps ${asWas === 1 ? 'it' : 'them'} exactly as Revu made ${asWas === 1 ? 'it' : 'them'}.` : ''}`),
      Object.values(app.doc.layers || {}).includes(false) ? h('p', { class: 'muted' }, 'Layers you turned off are only hidden here. They are still in the exported file.') : null,
      photos ? h('label', { class: 'switch', for: 'exp-photos' }, withPhotos, h('span', {}, `Add a page at the back for each photo (${photos})`)) : null,
      h('button', { class: 'choice', onclick: () => run(false) }, h('b', {}, 'Editable markups'), h('span', {}, 'Best for sending to the office. Revu can move, restyle and reply to each markup.')),
      h('button', { class: 'choice', onclick: () => run(true) }, h('b', {}, 'Flattened'), h('span', {}, 'Markups are burnt into the page. Nobody can move or remove them.')),
      h('button', { class: 'choice', onclick: () => app.report.open() }, h('b', {}, 'Site report'), h('span', {}, 'A numbered list of pins, notes and photos, with symbol counts. Word, PDF or Excel.')),
    ]);
  }

  // ---- more ---------------------------------------------------------------
  const MORE_HEADS = { drawing: 'This drawing', revisions: 'Revisions', files: 'Files and settings' };
  function moreSheet() {
    if (app.editing) app.commitEdit();
    const item = l => h('button', { class: 'choice with-icon', onclick: l.onclick, html: `${icon(l.icon, 26)}<span><b>${l.title}</b><span>${typeof l.text === 'function' ? l.text() : l.text}</span></span>` });
    const all = moreEntries();
    openSheet('More', Object.keys(MORE_HEADS).flatMap(g => {
      const lines = all.filter(l => l.group === g && (!l.when || l.when()));
      return lines.length ? [h('h3', { class: 'sheet-group' }, MORE_HEADS[g]), ...lines.map(item)] : [];
    }));
  }

  // ---- settings -----------------------------------------------------------
  async function settingsSheet() {
    const name = h('input', { type: 'text', id: 'set-author', value: app.prefs.author || '', placeholder: 'e.g. A. Smith', autocomplete: 'name' });
    name.addEventListener('change', () => { app.prefs.author = name.value.trim(); store.savePrefs(app.prefs); });
    const finger = h('input', { type: 'checkbox', id: 'set-finger', checked: app.prefs.fingerDraws });
    finger.addEventListener('change', () => { app.prefs.fingerDraws = finger.checked; store.savePrefs(app.prefs); });
    const snap = h('input', { type: 'checkbox', id: 'set-snap', checked: app.prefs.snap !== false });
    snap.addEventListener('change', () => { app.prefs.snap = snap.checked; store.savePrefs(app.prefs); });
    let usage = '';
    try {
      const est = await navigator.storage.estimate();
      usage = `${(est.usage / 1048576).toFixed(1)} MB used on this device.`;
    } catch { /* not available */ }
    openSheet('Settings', [
      h('div', { class: 'field' }, h('label', { for: 'set-author' }, 'Your name on markups'), name, h('small', {}, 'Shown as the author in Revu and on the site report.')),
      h('label', { class: 'switch', for: 'set-finger' }, finger, h('span', {}, 'Draw with a finger even after using Apple Pencil')),
      h('label', { class: 'switch', for: 'set-snap' }, snap, h('span', {}, 'Snap: lines click to level and upright, symbols click into line with each other')),
      h('p', { class: 'muted' }, 'With a keyboard, the keys are the same as Revu. Press F1 for the list.'),
      h('p', { class: 'muted' }, `Redline ${app.version}. ${usage} PDFs, photos and markups stay on this device.`),
    ]);
  }

  Object.assign(app.ui, { deliver, exportSheet, settingsSheet, moreSheet });
}
