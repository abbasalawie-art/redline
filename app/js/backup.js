// Backup and restore: every drawing, photo and symbol on this device in one file.
// The file is an ordinary zip: the drawings inside are plain PDFs, the markups and settings are in backup.json.
import * as store from './store.js';
import { zipParts, unzip } from './office.js';
import { newId } from './tools.js';
import { keysOf, merge } from './overlay-keep.js';

/** When a drawing was last changed. `updated` moves on when it is only looked at. */
const stateOf = d => d.changedAt || d.updated || 0;
const withState = (d, ...more) => [...new Set([...(d.synced || []), ...more])].slice(-60);
/** Is this state in the drawing as it is now? One that only came in as a second copy ("apart") is known to it, but not in it. */
const holds = (d, state) => stateOf(d) === state || ((d.synced || []).includes(state) && !(d.apart || []).includes(state));

/** The PDFs that lie over drawings (overlay.js), each once. */
const oversOf = docs => new Set(docs.flatMap(d => keysOf(d.over)));

/** What lies over a drawing, without when that was last touched. */
const plainly = over => (over ? { ...over, at: 0, layers: over.layers } : null);

export function initBackup(app) {
  const { h } = app.ui;
  const pick = h('input', { type: 'file', hidden: true });
  document.body.append(pick);

  async function make() {
    app.ui.closeSheet({ soft: true });
    app.ui.busy('Packing everything…');
    try {
      await app.saveNow();
      const docs = await store.listDocs(), files = [], meta = {
        redlineBackup: 1, made: new Date().toISOString(), app: app.version, docs: [], assets: {},
        library: await store.listLibrary(), prefs: { ...app.prefs, lastDoc: null },
      };
      for (const d of docs) {
        const buf = await store.loadFile(d.id);
        if (!buf) continue;
        // Each drawing carries the states it has been through in backups: that tells a newer copy from one changed on two devices.
        await remember(d, stateOf(d));
        const { handle, ...plain } = d;           // a link to a file on this PC means nothing anywhere else
        meta.docs.push(plain);
        files.push({ name: `drawings/${d.id}.pdf`, data: new Uint8Array(buf) });
      }
      for (const key of oversOf(meta.docs)) { const buf = await store.loadFile(key); if (buf) files.push({ name: `overlays/${key}.pdf`, data: new Uint8Array(buf) }); }
      let pictures = 0;
      for (const id of await store.assetKeys()) {
        const a = await store.getAsset(id);
        if (!a) continue;
        if (a.kind === 'vec') meta.assets[id] = { kind: 'vec', w: a.w, h: a.h, items: a.items };
        else { meta.assets[id] = { kind: 'img', mime: a.mime, w: a.w, h: a.h, alpha: !!a.alpha }; files.push({ name: `pictures/${id}`, data: a.bytes }); pictures++; }
      }
      files.unshift({ name: 'backup.json', data: JSON.stringify(meta) });
      const blob = new Blob(zipParts(files), { type: 'application/zip' });
      const stamp = new Date().toLocaleDateString('sv');          // 2026-12-31, by the clock on the wall
      app.ui.busy(null);
      app.ui.deliver(blob, `Redline backup ${stamp}.zip`, 'application/zip',
        `${meta.docs.length} ${meta.docs.length === 1 ? 'drawing with its markups' : 'drawings with their markups'}, ${pictures} ${pictures === 1 ? 'photo or picture' : 'photos and pictures'}, ${meta.library.length} tray symbols and your settings. Save it to OneDrive.`);
    } catch (e) {
      console.error(e);
      app.ui.busy(null);
      app.ui.alert('The backup did not build', 'There may not be enough free memory for everything at once. Remove drawings you no longer need from Files and try again.');
    }
  }

  /** Note that this device's copy of a drawing has these states of it behind it. */
  async function remember(d, ...states) {
    d.synced = withState(d, ...states);
    if (app.doc && app.doc.id === d.id) Object.assign(app.doc, { synced: d.synced, apart: d.apart });
    await store.saveDoc(d);
  }
  /** The scales set by hand: empty if there are none. */
  const scaleOf = d => { const { def, pages } = d.scale || {}; return def || Object.keys(pages || {}).length ? JSON.stringify([def || null, pages || {}]) : ''; };
  const same = (a, b) => ['markups', 'form'].every(k => JSON.stringify(a[k] || null) === JSON.stringify(b[k] || null)) && scaleOf(a) === scaleOf(b);
  /**
   * What to do with a drawing in a backup (`d`) that is here as well (`have`): 'keep' what is here, 'update' it, or have 'both'
   * because each was changed since they were last the same. `samePages()`: is the PDF of both the same, no page turned, moved or added?
   */
  async function compare(have, d, samePages) {
    const a = stateOf(have), b = stateOf(d);
    if (a === b || (have.synced || []).includes(b)) return 'keep';
    if ((d.synced || []).includes(a)) return 'update';
    // Nothing on it that could be lost: no markups, no form answers, no scales or pages of its own.
    const alike = have.pageCount === d.pageCount && await samePages(), blank = x => !(x.markups || []).length && !Object.keys(x.form || {}).length;
    const bare = (x, y) => alike && blank(x) && (!scaleOf(x) || scaleOf(x) === scaleOf(y));
    if (alike && (same(have, d) || (bare(have, d) && bare(d, have)))) return a > b ? 'keep' : 'update';
    if (!d.synced) return a > b ? 'keep' : have.dirty && !bare(have, d) ? 'both' : 'update';      // a backup from before this was kept
    return bare(have, d) ? 'update' : blank(have) && bare(d, have) ? 'keep' : 'both';
  }

  /**
   * What lies over a drawing is no change to it, so nothing else tells which of the two is newer. A copy here that is up to date and has the same sheets gets what
   * the backup has and is not here, unless it was taken off here; of what both have the newer one counts.
   */
  async function bringOver(have, theirs) {
    const over = merge((app.doc && app.doc.id === have.id ? app.doc : have).over, theirs);
    if (JSON.stringify(plainly(over)) === JSON.stringify(plainly(have.over))) return;
    if (!app.doc || app.doc.id !== have.id) return store.saveDoc({ ...have, over, updated: have.updated + 1 });          // the date tells one that waits behind its tab to be read again
    app.doc.over = over;
    app.overlay.renew();
    await app.saveNow();
  }

  /** Bring a backup in. It only adds and updates: nothing on this device is deleted. */
  async function restore(file) {
    let settled = () => {};
    app.ui.busy('Reading the backup…');
    try {
      if (app.editing) app.commitEdit();
      await app.saveNow();
      const entries = unzip(new Uint8Array(await file.arrayBuffer()));
      const head = entries.get('backup.json');
      const meta = head ? JSON.parse(new TextDecoder().decode(head)) : null;
      if (!meta || meta.redlineBackup !== 1) throw new Error('not a Redline backup');

      const haveAssets = new Set(await store.assetKeys());
      for (const [id, a] of Object.entries(meta.assets || {})) {
        if (haveAssets.has(id)) continue;
        if (a.kind === 'vec') await store.putAsset({ id, kind: 'vec', w: a.w, h: a.h, items: a.items });
        else { const bytes = entries.get(`pictures/${id}`); if (bytes) await store.putAsset({ id, kind: 'img', mime: a.mime, w: a.w, h: a.h, alpha: !!a.alpha, bytes: bytes.slice() }); }
      }

      for (const d of await store.listDocs()) if ((meta.docs || []).some(x => x.id === d.id)) await app.windows.own(d.id);          // open in another window it would be stored over again from there
      app.ui.busy('Reading the backup…');
      settled = await app.overlay.expect(oversOf(meta.docs || []));          // no drawing that is stored names them yet: another window that clears up leaves them
      const haveFiles = new Set(await store.fileKeys());
      for (const key of oversOf(meta.docs || [])) { const bytes = entries.get(`overlays/${key}.pdf`); if (bytes && !haveFiles.has(key)) await store.saveFile(key, bytes.slice().buffer); }

      const mine = new Map((await store.listDocs()).map(d => [d.id, d]));
      let added = 0, updated = 0, kept = 0, again = 0, reopen = null;
      const both = [];
      // What came in as a second copy is not in the drawing itself. Once no drawing has it any more, here or in the backup, it is not up to date.
      const all = [...(meta.docs || []), ...mine.values()], gone = (x, state) => (x.apart || []).includes(state) && !all.some(y => y.id !== x.id && holds(y, state));
      for (const d of meta.docs || []) {
        const pdf = entries.get(`drawings/${d.id}.pdf`), have = mine.get(d.id);
        if (!pdf) continue;
        const samePages = async () => { const f = new Uint8Array(await store.loadFile(d.id) || 0); return f.length === pdf.length && f.every((v, i) => v === pdf[i]); };
        // What is known here and still here does not come a second time, whatever is missing in the one that comes in.
        const known = have && (have.synced || []).includes(stateOf(d));
        const what = !have ? 'add' : gone(have, stateOf(d)) || (!known && gone(d, stateOf(have))) ? 'both' : await compare(have, d, samePages), synced = withState(d, stateOf(d));
        if (what === 'keep') { if (d.over && await samePages()) await bringOver(have, d.over); kept++; continue; }
        if (what === 'both') {
          const taken = new Set((await store.listDocs()).map(x => x.name)), named = n => d.name.replace(/(\.pdf)?$/i, ` (from the backup)${n > 1 ? ` ${n}` : ''}.pdf`);
          let n = 1;
          while (taken.has(named(n))) n++;
          const name = named(n);
          await store.saveBoth({ ...d, id: newId(), name, synced }, pdf.slice().buffer);
          have.apart = [...new Set([...(have.apart || []), ...synced.filter(s => !(have.synced || []).includes(s))])].slice(-60);
          await remember(have, ...synced);                                         // seen: the same backup does not bring it a second time
          both.push(d.name);
          continue;
        }
        if (have && app.doc && app.doc.id === d.id) app.holdSave(d.id);          // from here on what is stored is newer than what is on screen
        // A job number or address typed here stays if the backup has none: they are not a change to the drawing, so nothing else tells of them.
        const job = { ...(have && have.job), ...Object.fromEntries(Object.entries(d.job || {}).filter(([, v]) => v)) };
        // What the one that comes in does not hold is noted: what was only a second copy here, and all from here if it came in as such over there.
        const states = have ? withState(d, ...(have.synced || []), stateOf(d)) : synced, other = have && (d.apart || []).includes(stateOf(have));
        const apart = have ? states.filter(s => !holds(d, s) && (other || !holds(have, s))) : d.apart;
        // What was laid over it here stays, on the sheets as they come in. Both may have been worked on: neither is dropped for the other.
        const here = have && have.over && (await samePages() ? { over: have.over, changed: [], gone: 0 } : await app.overlay.along(have.over, () => store.loadFile(d.id), pdf));
        if (here && (here.changed.length || here.gone || here.unsure)) again++;
        const over = here ? merge(here.over, d.over) : d.over;
        await store.saveBoth({ ...d, job, over, synced: states, apart, ...(have && have.handle ? { handle: have.handle, fileTime: have.fileTime, srcSize: have.srcSize, srcSum: have.srcSum, dirty: true } : {}) }, pdf.slice().buffer);
        if (have) updated++; else added++;
        if (have && app.doc && app.doc.id === d.id) reopen = d.id;
      }

      const haveLib = new Set((await store.listLibrary()).map(e => e.id));
      const newLib = (meta.library || []).filter(e => !haveLib.has(e.id));
      if (newLib.length) await store.putLibrary(newLib);

      // Settings: fill in what is missing here, never overwrite what is set.
      const p = meta.prefs || {}, q = app.prefs;
      if (!q.author && p.author) q.author = p.author;
      if (!q.signature && p.signature) q.signature = p.signature;
      q.favourites = [...(q.favourites || []), ...(p.favourites || []).filter(f => !(q.favourites || []).some(x => x.id === f.id))];
      q.stamps = [...new Set([...(q.stamps || []), ...(p.stamps || [])])];
      if (p.report) q.report = { ...p.report, ...Object.fromEntries(Object.entries(q.report || {}).filter(([, v]) => v)) };
      app.savePrefs();

      await app.kit.reload();
      app.ui.busy(null);
      if (reopen) { await app.openStored(reopen, { replaced: true }); await app.saveNow(); }
      else if (!app.doc || !document.getElementById('home').hidden) app.ui.showHome(true);
      const bits = [`${added} ${added === 1 ? 'drawing' : 'drawings'} added`];
      if (updated) bits.push(`${updated} updated`);
      if (kept) bits.push(`${kept} already up to date`);
      if (newLib.length) bits.push(`${newLib.length} tray symbols added`);
      const two = !both.length ? '' : both.length === 1 ? ` ${both[0]} was changed here and in the backup, so you now have both: the one that came in has "(from the backup)" in its name.`
        : ` ${both.length} drawings were changed here and in the backup, so you now have both: the ones that came in have "(from the backup)" in their names.`;
      const lined = again ? ` On ${again === 1 ? 'one of them' : `${again} of them`} a sheet with an overlay has changed: line that up again.` : '';
      app.ui.alert('Backup restored', `${bits.join(', ')}.${two}${lined} Nothing on this device was removed.`);
    } catch (e) {
      console.error(e);
      app.ui.busy(null);
      app.ui.alert('That backup would not open', 'Choose a "Redline backup … .zip" file made by this app. If iOS unpacked it into a folder, pick the original zip instead.');
    } finally { app.holdSave(null); settled(); app.overlay.sweep().catch(() => {}); }
  }
  pick.addEventListener('change', e => { const f = e.target.files[0]; e.target.value = ''; if (f) { app.ui.closeSheet({ soft: true }); restore(f); } });

  async function open() {
    let size = '';
    try { const est = await navigator.storage.estimate(); size = ` About ${(est.usage / 1048576).toFixed(0)} MB is stored here now.`; } catch { /* not available */ }
    app.ui.openSheet('Back up or restore', [
      h('p', {}, 'Everything in Redline lives on this device only. A backup puts every drawing, markup, photo, tray symbol and setting into one file.'),
      h('button', { class: 'choice', onclick: make }, h('b', {}, 'Make a backup'), h('span', {}, `Then save the file to OneDrive.${size}`)),
      h('button', { class: 'choice', onclick: () => pick.click() }, h('b', {}, 'Restore from a backup'), h('span', {}, 'Adds what is missing and updates drawings that are newer in the backup. A drawing changed in both places is kept twice. Nothing here is deleted. Also the way to move everything to another device.')),
    ]);
  }

  app.backup = { open, make, restore };
}
