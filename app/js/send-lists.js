// Handing the lists over: which trades, as what, who they go to; then a row for each file that was made, and what became of it.
// Everything is made before anything is shared: a browser lets a page open the share sheet only straight after a tap.
// A list counts as sent only when it went through the share sheet or somebody says so. That it was saved, or put into a mail, says nothing of the kind.
import { icon } from './icons.js';
import { tradeOf, isTodo, ofTrade } from './trades.js';
import { buildLists, contentOf } from './trade-lists.js';
import { NO_COMMENT, isClip } from './bare-sheets.js';
import { aboveKeyboard } from './pins.js';
import { today, dayOf, dayText } from './days.js';

const KINDS = [['pdf', 'PDF'], ['docx', 'Word'], ['xlsx', 'Excel']], SHEETS = [['sheets', 'Whole sheets'], ['pictures', 'Pictures of the sheets'], ['none', 'None']];
const BIG = 10e6;                        // bytes. More than this and many a mail system turns it away
const HIDDEN = 2 | 32;                   // the flags of a comment that nobody sees
const NAME = 'Making the lists';         // to app.work: nothing else is done meanwhile
const sizeOf = n => (n >= 1e6 ? `${(n / 1e6).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1e3))} kB`);
const plural = (n, one) => `${n} ${n === 1 ? one : `${one}s`}`;

/** By the first name. An initial or a title alone is no way to greet anybody ("Hi A.,"): then the whole name. */
const greeted = c => { const w = c.split(' ')[0]; return /^\p{L}$|\.$|^(mr|mrs|ms|miss|mx|dr|prof|sir)$/iu.test(w) ? c : w; };
/** The words of a mail with a list in it. */
export function mailText(list, { firm = {}, job = {}, me = {} }) {
  const site = job.address || job.number || '', name = list.title.replace(/^\p{Lu}(?=\p{Ll})/u, c => c.toLowerCase());          // "fire defects", and "HVAC defects"
  return {
    to: firm.email || '',
    subject: [list.title, site, dayText(dayOf(list.at))].filter(Boolean).join(', '),
    body: `${firm.contact ? `Hi ${greeted(firm.contact)},` : 'Hello,'}\n\nAttached is the list of ${name}${site ? ` at ${site}` : ''}: ${plural(list.n, 'defect')} to fix.\n\n${[me.name, me.firm, me.phone].filter(Boolean).join('\n')}\n`,
  };
}
/** A mail that is not sent yet, as a file: classic Outlook opens it as a draft with the list attached. */
export function draftMail({ to, subject, body }, file) {
  const b64 = bytes => { let s = ''; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000)); return btoa(s).replace(/(.{76})/g, '$1\r\n'); };
  const enc = new TextEncoder(), one = s => s.replace(/[\r\n]+/g, ' ').trim(), edge = `=_redline_${Date.now().toString(36)}`;
  // A subject with letters mail does not know goes in pieces: none may be longer than 75 characters, and none may end within a letter.
  const word = s => { if (/^[\x20-\x7e]*$/.test(s)) return s; const out = []; let cur = ''; for (const ch of s) { if (enc.encode(cur + ch).length > 45) { out.push(cur); cur = ''; } cur += ch; } return [...out, cur].map(t => `=?UTF-8?B?${b64(enc.encode(t)).trim()}?=`).join('\r\n '); };
  const plain = file.name.replace(/[^\x20-\x7e]/g, '_').replace(/["\\]/g, "'"), full = encodeURIComponent(file.name).replace(/['()*]/g, c => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
  return enc.encode([
    ...(one(to) ? [`To: ${one(to)}`] : []), `Subject: ${word(one(subject))}`, 'X-Unsent: 1', 'MIME-Version: 1.0', `Content-Type: multipart/mixed; boundary="${edge}"`, '',
    `--${edge}`, 'Content-Type: text/plain; charset=utf-8', 'Content-Transfer-Encoding: base64', '', b64(enc.encode(body.replace(/\n/g, '\r\n'))), '',
    `--${edge}`, `Content-Type: ${file.mime}; name="${plain}"`, 'Content-Transfer-Encoding: base64', `Content-Disposition: attachment; filename="${plain}"; filename*=UTF-8''${full}`, '', b64(file.bytes), '',
    `--${edge}--`, '',
  ].join('\r\n'));
}

export function initSendLists(app, { trades, pins }) {
  const { h, toast } = app.ui, opts = () => (app.prefs.lists = { kind: 'pdf', sheets: 'sheets', others: false, theirs: false, ...app.prefs.lists });
  const firmOf = t => ofTrade(app.job.firms(), t) || {}, lastOf = t => app.defects.handed(t).last;
  const own = m => app.me.wrote(m), rest = () => app.markups.filter(m => m.type !== 'pin' && !isClip(m));
  const work = (names, o, into) => app.work.run(NAME, job => buildLists(app, names, o, job), { into });
  // What goes along besides the defects is chosen for one drawing, not for the next: there it would be sent to somebody without having been looked at.
  app.on('doc', () => { const o = app.prefs.lists; if (o && (o.others || o.theirs)) { o.others = o.theirs = false; app.savePrefs(); } });

  /** What became of the last list of a trade; in the box of finished ones of that very list. What is said here can be taken back or made good. */
  function standing(trade, list, paint) {
    const { last, sent, saved } = app.defects.handed(trade), is = x => !!x && (!list || x.at === list.at);
    const say = (words, name, fn) => h('p', { class: 'send-state', 'data-state': name === 'Mark as not sent' ? 'sent' : 'saved' }, h('span', {}, words), h('button', { class: 'link', 'data-key': `${trade} ${name}`, 'aria-label': `${trade}: ${name}`, onclick: () => { fn(); paint(); } }, name));
    if (is(saved)) return say('Saved, not sent yet', 'Mark as sent', () => app.defects.handedOver(trade, saved));
    if (sent && is(last)) return say(`Sent ${dayText(dayOf(last.at), { year: dayOf(last.at).slice(0, 4) !== today().slice(0, 4) })}`, 'Mark as not sent', () => { app.defects.notSent(trade); const { doc } = app; toast(`${trade}: not marked as sent`, { label: 'Mark as sent', go: () => { if (!app.split.to(doc, 'to mark it as sent')) return; app.defects.handedOver(trade, last); paint(); } }); });          // by then another drawing may be in view, with a list for the same trade
    return null;
  }

  // ---- which lists ---------------------------------------------------------------------------------
  let now = null;                     // the box that is open: { chosen: the trades ticked, editing: a trade, 'job' or null, at work }

  function open(names = null) {
    if (!app.doc) return;
    if (app.editing) app.commitEdit();
    if (!app.doc.writable) return void app.ui.alert('This PDF cannot be written', 'Redline can show this file but cannot make a list from it. Save it again from Revu, or print it to a new PDF first.');
    const me = now = { chosen: null, editing: null, busy: false, locked: 0, box: h('div', { class: 'send' }), who: app.me.name ? null : app.me.fields({ firm: true, phone: true }), doc: app.doc };
    const have = rows();
    me.chosen = new Set(have.filter(x => x.c.todo.length && (!names || names.includes(x.t))).map(x => x.t));
    paint();
    app.ui.openSheet('Lists for the trades', me.box, { onClose: () => { if (me.busy) app.work.stop(); if (now === me) now = null; } });
    aboveKeyboard(me.box);
    unread(me).then(n => { if (n && now === me && !me.busy) { me.locked = n; paint(); } }).catch(() => { /* its PDF is closed */ });
  }
  const rows = () => trades().map(t => ({ t, c: contentOf(app.markups, t, lastOf(t)) })).filter(({ c }) => c.todo.length || c.fixed.length || c.gone.length);
  /** Comments that are not in Redline's list, because they are locked or of a kind it cannot read, are comments all the same. Looked for on the sheets the lists are about. */
  async function unread(me) {
    const known = new Set(Object.values(me.doc.revu || {}).flatMap(e => [e.ref, ...(e.also || [])])); let n = 0;
    for (const p of new Set(pins().filter(m => isTodo(m) && tradeOf(m)).map(m => m.page))) {
      if (now !== me) return 0;
      for (const a of await (await me.doc.pdf.getPage(p + 1)).getAnnotations()) if (!known.has(a.id) && !(a.annotationFlags & HIDDEN) && !['Link', 'Widget', ...NO_COMMENT].includes(a.subtype) && !(a.inReplyTo && a.replyType !== 'Group') && !(a.titleObj && a.titleObj.str === 'AutoCAD SHX Text')) n++;
    }
    return n;
  }
  function paint() { const me = now; if (me && !me.busy && app.doc === me.doc) app.ui.redraw(me.box, () => me.box.replaceChildren(...content(me))); }
  app.on('job', () => { if (now && !now.editing) paint(); });

  function content(me) {
    const o = opts(), have = rows(), none = pins().filter(m => !tradeOf(m) && isTodo(m)).length, job = app.job.now, drawn = o.kind !== 'xlsx';
    const set = (k, v) => { o[k] = v; app.savePrefs(); paint(); };
    const seg = (name, list, on, fn) => h('div', { class: 'seg wide', role: 'group', 'aria-label': name }, list.map(([id, label]) => h('button', { 'data-key': id, 'aria-pressed': String(on === id), onclick: () => fn(id) }, label)));
    const tick = (id, says, text) => { const i = h('input', { type: 'checkbox', id: `send-${id}`, checked: !!o[id], onchange: () => set(id, i.checked) }); return h('div', { class: 'send-more' }, says ? h('p', {}, says) : null, h('label', { class: 'switch', for: i.id }, i, h('span', {}, text))); };
    const said = rest().filter(m => !own(m)).length + me.locked, mine = rest().some(own), n = me.chosen.size, names = have.map(x => x.t).filter(t => me.chosen.has(t));
    return [
      h('p', { class: 'muted' }, `One file for each trade, with only its own defects.${drawn && o.sheets !== 'none' ? ' The drawing itself is the same for all.' : ''}`),
      have.length ? h('div', { class: 'send-rows' }, have.map(x => tradeRow(me, x))) : h('p', {}, pins().some(tradeOf) ? 'There is nothing to send. Every pin with a trade is fixed.' : `There is nothing to send yet. Give your pins a trade: ${app.look.pc ? 'click' : 'tap'} a pin, or use Tick several in Defects.`),
      none ? h('p', { class: 'send-none' }, h('span', {}, none === 1 ? '1 pin has no trade and goes to nobody.' : `${none} pins have no trade and go to nobody.`), h('button', { class: 'link', 'aria-label': `${none === 1 ? 'Show it' : 'Show them'}: pins without a trade`, onclick: () => { app.ui.closeSheet(); app.defects.show({ trade: '', show: 'todo' }); app.defects.open(); } }, none === 1 ? 'Show it' : 'Show them')) : null,
      seg('Kind of file', KINDS, o.kind, v => set('kind', v)),
      // Word cannot take a sheet as it is: a picture of it is what it gets.
      drawn ? h('div', { class: 'send-drawing' }, h('span', {}, 'Drawing'), seg('Drawing', SHEETS.filter(([id]) => o.kind === 'pdf' || id !== 'sheets'), o.kind === 'docx' && o.sheets === 'sheets' ? 'pictures' : o.sheets, v => set('sheets', v))) : h('p', { class: 'muted' }, 'Excel has no pictures in it.'),
      drawn && said ? tick('theirs', `This drawing has ${plural(said, 'comment')} from others.`, 'Show them in the lists') : null,
      drawn && mine ? tick('others', '', 'Show my other markups') : null,
      me.editing === 'job' ? jobFields(me) : h('p', { class: 'send-job' }, h('span', { class: job.address || job.number ? '' : 'muted' }, job.address ? [job.address, job.number].filter(Boolean).join(', ') : job.number ? `Job ${job.number}` : 'No site or job number yet'), h('button', { class: 'link', 'data-key': 'job', 'aria-label': 'Change site and job number', onclick: () => edit('job') }, job.address || job.number ? 'Change' : 'Add')),
      me.who,
      h('div', { class: 'row box-foot' }, h('button', { class: 'btn primary', 'data-key': 'make', disabled: !n, onclick: () => make(names) }, n === 1 ? 'Make 1 list' : `Make ${n} lists`)),
    ].filter(Boolean);
  }
  function edit(what) {
    now.editing = now.editing === what ? null : what;
    paint();
    const first = now.editing && now.box.querySelector('.send-fields input');
    if (first) first.focus();
    else if (!now.editing) { const from = now.box.querySelector(`[data-key="${what === 'job' ? 'job' : `firm-${CSS.escape(what)}`}"]`); if (from) from.focus({ preventScroll: true }); }          // back to what opened it
  }
  const field = (id, label, value, attrs, onto) => { const i = h('input', { type: 'text', id, value, ...attrs }); onto(i); i.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); i.blur(); edit(now.editing); } }); return h('div', { class: 'field' }, h('label', { for: id }, label), i); };

  function jobFields() {
    const { number, address } = app.job.now, site = {}, no = {};
    // The number of a job that is known brings its site along, which is then seen here.
    const keep = () => { app.job.set({ number: no.i.value, address: site.i.value }); const j = app.job.now; if (!site.i.value.trim()) site.i.value = j.address; };
    const fields = [field('send-site', 'Site', address, { autocomplete: 'street-address' }, i => { site.i = i; }), field('send-number', 'Job number', number, { autocomplete: 'off' }, i => { no.i = i; })];
    for (const { i } of [site, no]) i.addEventListener('change', keep);
    return h('div', { class: 'send-open' }, app.job.chips(() => { now.editing = null; paint(); }, () => ({ number: no.i.value, address: site.i.value })), h('div', { class: 'send-fields' }, fields), h('div', { class: 'row tight' }, h('button', { class: 'btn slim', onclick: () => { keep(); edit('job'); } }, 'Done')));
  }

  function tradeRow(me, { t, c }) {
    const f = firmOf(t), last = lastOf(t), id = `send-${t.replace(/\W+/g, '-')}`, box = h('input', { type: 'checkbox', id, checked: me.chosen.has(t) }), who = [f.firm, f.contact].filter(Boolean).join(', ') || f.email || f.phone || '', on = me.editing === t;
    box.addEventListener('change', () => { if (box.checked) me.chosen.add(t); else me.chosen.delete(t); paint(); });
    const say = [`${c.todo.length} to do`, c.late.length && `${c.late.length} overdue`, last && `last list ${dayText(dayOf(last.at), { year: false })}`, last && c.fresh.length && `${c.fresh.length} new since`, c.fixed.length && `${c.fixed.length} fixed since`].filter(Boolean).join(', ');
    const row = h('div', { class: 'send-row' }, h('label', { class: 'send-tick', for: id }, box, h('span', { class: 'send-what' }, h('b', {}, t), h('span', { class: 'muted' }, say))),
      h('button', { class: `btn slim send-firm${who ? '' : ' none'}`, 'data-key': `firm-${t}`, 'aria-label': who ? `${t}: ${who}. Change` : `${t}: Add firm`, 'aria-expanded': String(on), onclick: () => edit(t) }, h('span', {}, who || 'Add firm')));
    const state = standing(t, null, paint);
    if (!on) return h('div', { class: 'send-one' }, row, state);
    const fields = [['firm', 'Firm', { autocomplete: 'off' }], ['contact', 'Contact', { autocomplete: 'off' }], ['email', 'Email', { inputmode: 'email', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false' }], ['phone', 'Phone', { inputmode: 'tel', autocomplete: 'off' }]].map(([k, name, attrs]) =>
      field(`firm-${k}`, name, f[k] || '', attrs, i => i.addEventListener('input', () => app.job.setFirm(t, { [k]: i.value }))));
    return h('div', { class: 'send-one send-open' }, row, state, h('div', { class: 'send-fields' }, fields), h('div', { class: 'row tight' }, h('button', { class: 'btn slim', onclick: () => edit(t) }, 'Done')));
  }

  // ---- making them -------------------------------------------------------------------------------------
  async function make(names) {
    const doc = app.doc, o = { ...opts() }, { who, chosen } = now;
    if (who && !app.me.name && !who.take()) return;
    if (!await app.drafts.settle('lists')) return;                    // it asks once about answers that are not sent; whoever wants to see them first goes there
    if (app.work.on && !await app.work.run(NAME, async () => true)) return;          // something else is at work: whether to wait is asked in a box of its own
    if (app.doc !== doc) return;
    if (!now) { open(); now.chosen = chosen; paint(); }                // a question took the place of the box
    const me = now, { box } = me, slot = h('div', { class: 'send-work' });
    me.editing = null; paint(); me.busy = true;
    for (const e of box.children) e.inert = true;
    box.querySelector('.box-foot').replaceWith(slot); app.ui.guard();          // the button that was pressed has gone: the cursor stays in the box
    let got = null, wrong = false;
    try { got = await work(names, o, slot); } catch (e) { console.error(e); wrong = true; }
    me.busy = false;
    if (app.doc !== doc) return;
    if (got && got.lists.length) return ready(got, o);
    if (wrong || got) return void app.ui.alert('No list was made', 'Something in this drawing got in the way. Try it without the drawing, or as Excel.');
    if (now === me) { paint(); app.ui.guard(); }                         // stopped: everything is as it was
  }

  // ---- they are ready ------------------------------------------------------------------------------------
  const fileOf = l => new File([l.bytes], l.name, { type: l.mime }), canShare = files => { try { return !!(navigator.canShare && navigator.canShare({ files })); } catch { return false; } };
  const at = l => ({ at: l.at, pins: l.pins });

  function ready({ lists, failed }, o) {
    const doc = app.doc, box = h('div', { class: 'send' }), pc = app.look.pc, many = lists.length > 1;
    let files = lists.map(fileOf), busy = false, up = 0;
    const share = async which => {
      if (up && Date.now() - up < 1000) return;                            // a second tap while the share sheet comes up: the browser would refuse it, and it would be said that sharing did not work
      up = Date.now();
      try { await navigator.share({ files: which.map(l => files[lists.indexOf(l)]) }); } catch (e) { if (e && e.name !== 'AbortError') toast('Sharing did not work. Save the file instead.'); return; } finally { up = 0; }
      if (app.doc !== doc) return;
      for (const l of which) app.defects.handedOver(l.trade, at(l));
      draw();
    };
    const kept = l => { if (app.doc === doc) app.defects.saved(l.trade, at(l)); };
    const save = async l => { if (await app.ui.saveFile(l)) kept(l); draw(); };
    const saveAll = async () => { for (const l of lists) if (await app.ui.saveFile(l)) { kept(l); await new Promise(r => setTimeout(r, 300)); } draw(); };          // a browser swallows downloads that come all at once
    async function folder() {
      let dir; const left = [];
      try { dir = await window.showDirectoryPicker({ id: 'lists', mode: 'readwrite', startIn: 'documents' }); } catch (e) { if (!e || e.name !== 'AbortError') toast('That folder cannot be used. Save the files one by one instead.'); return; }
      const there = async n => { try { await dir.getFileHandle(n); return true; } catch { return false; } };
      for (const l of lists) try {
        // A list of the same day may be there already, perhaps with what somebody wrote into it.
        let { name } = l; for (let i = 2; await there(name); i++) name = l.name.replace(/(\.\w+)$/, ` (${i})$1`);
        const w = await (await dir.getFileHandle(name, { create: true })).createWritable(); await w.write(l.bytes); await w.close(); kept(l);
      } catch (e) { console.error(e); left.push(l.trade); }
      toast(left.length ? `Not saved there: ${left.join(', ')}` : `${lists.length} files are in ${dir.name}`);
      draw();
    }
    const mail = async l => {
      const m = mailText(l, { firm: firmOf(l.trade), job: app.job.now, me: app.me });
      if (!await app.ui.saveFile({ name: l.name.replace(/\.\w+$/, '.eml'), mime: 'message/rfc822', bytes: draftMail(m, l) })) return;
      kept(l); draw();
      toast(app.desktop ? 'Open the file: it is a mail with the list in it' : 'Open the file that was saved: it is a mail with the list in it');
    };
    /** The same list with pictures of the sheets in place of the sheets; the large one is kept, to go back to. */
    async function smaller(l, i) {
      const slot = h('div', { class: 'send-work' });
      for (const e of box.querySelectorAll('.send-file')) e.inert = e.dataset.trade !== l.trade;
      box.querySelector(`.send-file[data-trade="${CSS.escape(l.trade)}"]`).replaceChildren(h('b', {}, l.trade), slot);
      busy = true;
      let got = null, wrong = false;
      try { got = await work([l.trade], { ...o, sheets: 'pictures', of: l }, slot); } catch (e) { console.error(e); wrong = true; }
      busy = false;
      if (app.doc !== doc || !box.isConnected) return;
      if (got && got.lists.length) put(i, { ...got.lists[0], large: l }); else { if (got || wrong) toast('That did not work. The list is as it was.'); draw(); }
    }
    const put = (i, l) => { lists[i] = l; files[i] = fileOf(l); draw(); };
    const act = (l, name, label, fn, first = false) => h('button', { class: `btn slim${first ? ' primary' : ''}`, 'data-key': `${l ? l.trade : 'all'} ${label}`, 'aria-label': l ? `${label}: ${l.trade}` : null, html: `${icon(name, 18)}<span>${label}</span>`, onclick: fn });

    function row(l, i) {
      const f = firmOf(l.trade), can = canShare([files[i]]), state = standing(l.trade, l, draw), sent = state && state.dataset.state === 'sent', first = !state;
      return h('div', { class: 'send-file', 'data-trade': l.trade },
        h('div', { class: 'send-what' }, h('b', {}, l.trade), h('span', { class: 'muted' }, [`${l.n} to do`, l.size > BIG ? null : sizeOf(l.size), [f.contact, f.email].filter(Boolean).join(', ')].filter(Boolean).join('  ·  ')),
          l.size > BIG ? h('p', { class: 'send-big' }, h('span', { class: 'late' }, `${sizeOf(l.size)}, large for mail.`), l.mime === 'application/pdf' && o.sheets === 'sheets' && !l.large ? h('button', { class: 'link', 'data-key': `${l.trade} smaller`, 'aria-label': `Make it smaller: ${l.trade}`, onclick: () => smaller(l, i) }, 'Make it smaller') : null) : null,
          l.large ? h('p', { class: 'send-big' }, h('span', { class: 'muted' }, 'With pictures of the sheets.'), h('button', { class: 'link', 'data-key': `${l.trade} large`, 'aria-label': `Back to full quality: ${l.trade}`, onclick: () => put(i, l.large) }, 'Back to full quality')) : null,
          state),
        h('div', { class: 'row tight' }, can ? act(l, 'share', 'Share', () => share([l]), first && !sent) : null, act(l, 'download', 'Save', () => save(l), first && !can),
          pc ? act(l, 'mail', 'Mail', () => mail(l)) : f.email ? act(l, 'copy', 'Copy address', async () => { try { await navigator.clipboard.writeText(f.email); toast(`${f.email} copied`); } catch { toast(f.email); } }) : null));
    }
    function draw() {
      if (busy || !box.isConnected && box.children.length) return;
      app.ui.redraw(box, () => box.replaceChildren(...[
        failed.length ? h('p', { class: 'send-none' }, `No list was made for ${failed.join(', ')}.`) : null,
        h('div', { class: 'send-rows' }, lists.map(row)),
        many ? h('div', { class: 'row send-all' }, !pc && canShare(files) ? act(null, 'share', files.length === 2 ? 'Share both together' : `Share all ${files.length} together`, () => share([...lists])) : null,
          pc && window.showDirectoryPicker ? act(null, 'folder', 'Save all in a folder', folder) : pc || !canShare(files) ? act(null, 'download', 'Save all', saveAll) : null) : null,
        many && !pc && canShare(files) ? h('p', { class: 'muted small' }, `Shared together, ${files.length === 2 ? 'both' : 'all of them'} go to the same person.`) : null,
      ].filter(Boolean)));
    }
    draw();
    app.ui.openSheet(many ? `${lists.length} lists are ready` : 'The list is ready', box, { onClose: () => { if (busy) app.work.stop(); } });
  }

  return { open };
}
