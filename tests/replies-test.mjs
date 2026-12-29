// Replies: written into the PDF, read back, answered in Revu (played here with pdf-lib) and written again.
// Usage: node tests/replies-test.mjs   (-v for every check; writes tests/out/replies-*.pdf for a look)
//
// revu-reply.pdf is the one file in here that Revu itself had its hands on: revu-like.pdf with replies by Redline, opened in Revu 21.11 on
// 24 Dec 2026, where two replies and a status were typed. Its names are made up.
import fs from 'node:fs';
import * as PDFLib from '../app/vendor/pdf-lib/pdf-lib.esm.min.js';
import { makeFont } from '../app/js/text.js';
import { exportPdf, importPdf } from '../app/js/pdf-export.js';
import { reader, refId, isoOf } from '../app/js/foreign.js';
import { translate } from '../app/js/shapes.js';
import { canon } from '../app/js/revu.js';
import { initDrafts } from '../app/js/drafts.js';
import { talkOf, awaits, isMine, isReply, isRemark, name16, corrected, sameName } from '../app/js/talk.js';

const { PDFName, PDFDict, PDFString, PDFHexString, PDFRef } = PDFLib, N = PDFName.of;
const here = new URL('.', import.meta.url), font = makeFont(PDFLib);
const src = new Uint8Array(fs.readFileSync(new URL('revu-like.pdf', here)));
fs.mkdirSync(new URL('out/', here), { recursive: true });
let bad = 0, n = 0;
const ok = (yes, what) => { n++; if (!yes) { bad++; console.log('FAIL ', what); } else if (process.argv.includes('-v')) console.log('ok   ', what); };
const part = async (name, f) => { try { await f(); } catch (e) { ok(false, `${name}: ${e.stack.split('\n').slice(0, 3).join(' ')}`); } };
const clone = o => JSON.parse(JSON.stringify(o));
const save = (base, markups, registry, more = {}) => exportPdf(PDFLib, base, markups, { font, author: 'Me', registry, ...more });
const load = b => PDFLib.PDFDocument.load(b, { updateMetadata: false });
const annots = doc => doc.getPages().flatMap((p, page) => { const a = p.node.Annots(); return a ? Array.from({ length: a.size() }, (_, i) => ({ ref: a.get(i), d: doc.context.lookup(a.get(i)), page, r: reader(PDFLib, doc.context, doc.context.lookup(a.get(i))) })) : []; });
const byName = (doc, nm) => annots(doc).find(a => a.r.text('NM') === nm);
/** An object of the file as it is written there. */
const text = v => { const b = new Uint8Array(v.sizeInBytes()); v.copyBytesInto(b, 0); return Buffer.from(b).toString('latin1'); };
const objects = doc => new Map(doc.context.enumerateIndirectObjects().map(([k, v]) => [String(k), text(v)]));
/** Somebody, with the other names that are theirs as well (me.js). */
const person = (name, ...also) => ({ name, is: x => [name, ...also].some(y => sameName(x, y)) });
const say = (words, at, by = 'M. Tester') => ({ id: name16(), by, at, text: words });
const T = i => `2026-12-2${i}T03:04:05.000Z`;
const all = r => r.markups.concat(r.foreign.markups), me = person('M. Tester'), her = person('A. Colleague');
const talk = (r, id, who = me) => talkOf(all(r).find(m => m.id === id), r.foreign.registry[id], who);
const heard = list => list.map(q => q.text || q.state).join(' | ');
/** Does everything that answers something answer a thing that is there? */
const whole = doc => { const list = annots(doc); return list.every(q => !q.r.ref('IRT') || list.some(z => z.ref === q.r.ref('IRT'))); };
/** What Revu does when somebody answers: one more annotation, pointing at what was answered. */
async function answerInRevu(bytes, nm, words, by, at, more = {}) {
  const doc = await load(bytes), to = byName(doc, nm), page = doc.getPages()[to.page], R = to.r.nums('Rect');
  page.node.addAnnot(doc.context.register(doc.context.obj({
    Subj: PDFString.of(more.State ? `Set to ${more.State}` : `Re: ${to.r.text('Subj')}`), Type: 'Annot', P: page.ref, F: more.State ? 30 : 28, C: [1, 1, 0], CreationDate: PDFString.of(more.made || at), T: PDFString.of(by), Subtype: 'Text', Name: 'Note', IRT: to.ref,
    Rect: [R[0], R[1], R[0] + 18, R[1] + 20], ...(words ? { Contents: PDFString.of(words), RC: PDFString.of(`<?xml version="1.0"?><body><p>${words}</p></body>`) } : {}), M: PDFString.of(at), NM: PDFString.of(more.nm || name16()), ...(more.State ? { StateModel: PDFString.of('Review'), State: PDFString.of(more.State) } : {}) })));
  return doc.save({ useObjectStreams: false });
}

const first = await importPdf(PDFLib, src), F = first.foreign, SQ = 'SQUAREFILLEDXXXX', CALL = 'CALLOUTCLOSEDXXX', LOCKED = 'SQUARELOCKEDXXXX';

// ---- 0. one that was written here and changed long after: others may have read it in between ---------------
await part('changed here, long after', async () => {
  const m = { ...clone(F.markups.find(x => x.id === SQ)), talk: [{ ...say('First words', T(3)), text: 'Other words', edited: T(4) }] }, said = talkOf(m, F.registry[SQ], me).find(q => q.here);
  ok(said.edited && said.made === T(3) && said.at === T(4), `it says so before it is in a file: ${JSON.stringify(said)}`);
  const out = await save(src, clone(F.markups).map(x => (x.id === SQ ? m : x)), F.registry), a = byName(await load(out), m.talk[0].id), again = talk(await importPdf(PDFLib, out), SQ).find(q => q.text === 'Other words');
  ok(isoOf(a.r.text('CreationDate')) === T(3) && isoOf(a.r.text('M')) === T(4), `in the PDF it was made when it was written, and changed when it was changed: ${a.r.text('CreationDate')} ${a.r.text('M')}`); ok(again && again.edited && again.made === T(3), 'and read from there it says so as well');
});

// Some programs write only one time, that of the last change. When it is changed here, that is all there is to say where in the conversation it belongs.
await part('a reply with one time only, changed here', async () => {
  let b = await answerInRevu(src, SQ, 'Mine, from another program', 'M. Tester', "D:20261221100000Z"); b = await answerInRevu(b, SQ, 'Yours, later', 'A. Colleague', "D:20261222100000Z");
  const doc = await load(b); for (const a of annots(doc)) if (a.r.name('Subtype') === 'Text') a.d.delete(N('CreationDate'));
  const r = await importPdf(PDFLib, await doc.save({ useObjectStreams: false })), ms = clone(all(r)), key = talk(r, SQ).find(q => q.text === 'Mine, from another program').key; ms.find(q => q.id === SQ).talk = [{ ref: key, text: 'Mine, put right', at: T(4) }];
  const was = heard(talkOf(ms.find(q => q.id === SQ), r.foreign.registry[SQ], me)), again = await importPdf(PDFLib, await save(r.baseBytes, ms, r.foreign.registry)), is = talk(again, SQ), mine = is.find(q => q.text === 'Mine, put right');
  ok(/Mine, put right \| Yours, later$/.test(was) && heard(is) === was, `it stays before what came after it: ${heard(is)}, not ${was}`); ok(mine && mine.edited && mine.at === T(4) && mine.made === '2026-12-21T10:00:00.000Z', `and says that it was changed: ${JSON.stringify(mine)}`);
});

// ---- 1. a reply to one of Revu's: the markup and everything else in the file stay as they are ------------
await part('a reply', async () => {
  const ms = clone(F.markups), m = ms.find(x => x.id === SQ), r = say('Noted.\nMoved to grid C, see E102.', T(3));
  m.talk = [r];
  ok(canon(m) === canon(F.registry[SQ].was), 'a reply does not make it a changed markup');
  const bytes = await save(src, ms, F.registry), out = await load(bytes), was = await load(src);
  fs.writeFileSync(new URL('out/replies-1.pdf', here), bytes);
  // Object by object: only the list of annotations of that page is different, and only by what was added.
  const bare = new Set(objects(await load(await save(src, clone(F.markups), F.registry))).keys());       // a save with nothing new in it brings a few of its own
  const A = objects(was), B = objects(out), changed = [...A].filter(([k, v]) => B.get(k) !== v), added = [...B.keys()].filter(k => !A.has(k)), plain = [...bare].filter(k => !A.has(k)).length;
  const e = byName(out, SQ), page = out.getPages()[e.page], list = page.node.get(N('Annots'));
  ok(changed.length === 1 && [String(page.ref), String(list)].includes(changed[0][0]), `untouched: ${changed.length} of ${A.size} objects differ, the list of annotations`);
  ok(added.length === plain + 4, `added: ${added.length - plain} objects: the reply, its picture and two pdf-lib brings when a page gets an annotation`);

  // The keys, exactly as SPEC 9.3 has them: replies written so were seen in Revu.
  const a = byName(out, r.id), keys = a.d.keys().map(k => k.decodeText()).sort().join(' ');
  ok(keys === 'AP C Contents CreationDate F IRT M NM Name P Rect Subj Subtype T Type', `its keys, no more and no fewer: ${keys}`);
  ok(a.r.name('Type') === 'Annot' && a.r.name('Subtype') === 'Text' && a.r.name('Name') === 'Note' && a.r.num('F') === 30 && a.r.nums('C').join() === '1,1,0' && a.r.ref('P') === page.ref && a.r.ref('IRT') === e.ref, 'a yellow note, hidden, that answers the markup');
  ok(a.r.text('Subj') === 'Re: Rectangle' && a.r.text('Contents') === r.text.replace('\n', '\r') && a.r.text('T') === 'M. Tester' && a.r.text('NM') === r.id, `its words, its writer and its subject: ${a.r.text('Subj')}`);
  ok(/^D:20261223\d{6}[+-]\d\d'\d\d'$/.test(a.r.text('CreationDate')) && a.r.text('M') === a.r.text('CreationDate'), `when: ${a.r.text('CreationDate')}`);
  const R = e.r.nums('Rect'), Q = a.r.nums('Rect'), ap = a.r.sub('AP');
  ok(Q[0] === R[0] && Q[1] === R[1] && Math.abs(Q[2] - Q[0] - 18) < 1e-6 && Math.abs(Q[3] - Q[1] - 20) < 1e-6, `18 x 20 at the lower left corner: ${Q}`);
  ok(ap.dict.keys().length === 1 && ap.ref('N'), 'one picture');

  const back = await importPdf(PDFLib, bytes), t = talk(back, SQ), mine = t.filter(x => isMine(x, me));
  ok(back.baseBytes === bytes && back.markups.length === 0 && back.foreign.markups.length === F.markups.length, 'opened again: still theirs, the file as it is');
  ok(mine.length === 1 && mine[0].text === r.text && Date.parse(mine[0].at) === Date.parse(r.at) && t[t.length - 1] === mine[0] && !mine[0].edited, `opened again: the reply is there, last of ${t.length}`);

  // Two on two markups have one picture between them, and a subject with letters of its own comes out right.
  const two = clone(F.markups), [p, q] = [SQ, CALL].map(id => two.find(x => x.id === id)), r1 = say('One', T(3)), r2 = say('Two', T(3));
  p.talk = [r1]; q.talk = [r2];
  const d2 = await load(await save(src, two, F.registry)), [x1, x2] = [r1, r2].map(z => byName(d2, z.id));
  ok(x1.r.sub('AP').ref('N') === x2.r.sub('AP').ref('N') && x2.r.text('Subj') === 'Re: Callout', 'the picture is shared');
  const odd = await load(src); byName(odd, SQ).d.set(N('Subj'), PDFHexString.fromText('Größe (45°)'));
  const rOdd = await importPdf(PDFLib, await odd.save({ useObjectStreams: false })), mOdd = clone(all(rOdd)), s = say('Ä', T(3)); mOdd.find(x => x.id === SQ).talk = [s];
  ok(byName(await load(await save(rOdd.baseBytes, mOdd, rOdd.foreign.registry)), s.id).r.text('Subj') === 'Re: Größe (45°)', 'a subject with umlauts and brackets');

  // ---- 2. other words, answered in Revu, taken back ----
  const ms2 = clone(all(back)), m2 = ms2.find(x => x.id === SQ);
  m2.talk = [{ ref: mine[0].key, text: 'Noted, moved to grid D', at: T(4) }];
  const b2 = await save(back.baseBytes, ms2, back.foreign.registry), n2 = byName(await load(b2), r.id);
  ok(n2.r.text('Contents') === 'Noted, moved to grid D' && n2.r.text('CreationDate') === a.r.text('CreationDate') && /^D:20261224/.test(n2.r.text('M')) && n2.r.text('T') === 'M. Tester', 'changed: other words and another time, made when it was made, by the same');
  const two2 = await answerInRevu(b2, r.id, 'Thanks, D is right', 'A. Colleague', "D:20261225120000+11'00'"), g2 = await importPdf(PDFLib, two2), t2 = talk(g2, SQ);
  fs.writeFileSync(new URL('out/replies-2.pdf', here), two2);
  const x = t2.find(z => isMine(z, me)), y = t2.find(z => z.text === 'Thanks, D is right');
  ok(x && x.text === 'Noted, moved to grid D' && x.edited && t2.indexOf(x) < t2.indexOf(y), 'changed: the new words, in the same place, and it says so');
  ok(y && y.to === x.key && !isMine(y, me) && !y.edited, 'the answer in Revu hangs on the reply');
  const ms3 = clone(all(g2)); ms3.find(z => z.id === SQ).talk = [{ ref: x.key, gone: true }];
  const three = await save(g2.baseBytes, ms3, g2.foreign.registry), g3 = await importPdf(PDFLib, three), t3 = talk(g3, SQ), d3 = await load(three);
  ok(!t3.some(z => isMine(z, me)) && t3.some(z => z.text === 'Thanks, D is right' && !z.to), 'deleted: gone, and what others answered is on the markup itself');
  ok(whole(d3) && !byName(d3, r.id), 'deleted: nothing points at nothing');
  ok(annots(d3).find(z => z.r.text('Contents') === 'Thanks, D is right').r.text('T') === 'A. Colleague', 'deleted: the words of others are theirs');
});

// ---- 3. a whole chain of one's own taken back: the answer of somebody else under it moves up to what is left ----
await part('a chain', async () => {
  const ms = clone(F.markups), a = say('First', T(1)); ms.find(x => x.id === CALL).talk = [a];
  let b = await save(src, ms, F.registry);
  for (const [to, nm, words, by, day] of [[a.id, 'B'.repeat(16), 'Second', 'M. Tester', 22], ['B'.repeat(16), 'C'.repeat(16), 'Third', 'M. Tester', 23], ['C'.repeat(16), 'D'.repeat(16), 'Hers', 'A. Colleague', 24]]) b = await answerInRevu(b, to, words, by, `D:202612${day}120000+11'00'`, { nm });
  const r = await importPdf(PDFLib, b), t = talk(r, CALL), key = w => t.find(q => q.text === w).key;
  ok(heard(t) === 'First | Second | Third | Hers', `a chain of answers is read in order: ${heard(t)}`);
  for (const order of [['First', 'Second', 'Third'], ['Third', 'Second', 'First'], ['Second', 'First'], ['First', 'Third']]) {
    const list = clone(all(r)); list.find(q => q.id === CALL).talk = order.map(w => ({ ref: key(w), gone: true }));
    const out = await save(r.baseBytes, list, r.foreign.registry), doc = await load(out), left = talk(await importPdf(PDFLib, out), CALL);
    ok(whole(doc) && heard(left) === ['First', 'Second', 'Third', 'Hers'].filter(w => !order.includes(w)).join(' | '), `${order.join(', ')} deleted: ${heard(left)}, and all of it hangs on something`);
  }
});

// ---- 4. one's own under another name, and nobody else's --------------------------------------------------
await part('names', async () => {
  let b = await answerInRevu(src, CALL, 'Mine, typed in Revu', 'Tester, M', "D:20261220120000+11'00'", { nm: 'E'.repeat(16), made: "D:20261220115950+11'00'" });
  b = await answerInRevu(b, CALL, 'Hers', 'A. Colleague', "D:20261221120000+11'00'", { nm: 'G'.repeat(16) });
  const r = await importPdf(PDFLib, b), both = person('M. Tester', 'Tester, M'), t = talk(r, CALL, both), mine = t.filter(q => isMine(q, both)), hers = t.find(q => q.text === 'Hers');
  ok(mine.length === 1 && mine[0].text === 'Mine, typed in Revu' && !talk(r, CALL).some(q => isMine(q, me)), 'under another name that is mine as well it is mine, and only then');
  ok(!mine[0].edited && !isMine(hers, both), 'some seconds of typing are no change, and hers is not mine');
  const ms = clone(all(r)); ms.find(q => q.id === CALL).talk = [{ ref: mine[0].key, text: 'Put right here', at: T(4) }];
  const out = await load(await save(r.baseBytes, ms, r.foreign.registry)), e = byName(out, 'E'.repeat(16));
  ok(e.r.text('Contents') === 'Put right here' && !e.r.has('RC') && e.r.text('T') === 'Tester, M', 'changed: the old words with their lettering are gone, the name it was written under stays');
  const was = objects(await load(r.baseBytes)), now = objects(out), diff = [...was].filter(([k, v]) => now.get(k) !== v).map(([k]) => k);
  ok(diff.length === 1 && diff[0] === String(e.ref), `and nothing else in the file: ${diff}`);
  // A note of what to change that names a thing which is no reply on this markup does nothing: neither to a markup, nor to what others said elsewhere.
  const wrong = clone(all(r)), sq = r.foreign.registry[SQ].ref, state = r.foreign.registry[SQ].notes.find(q => q.state).ref;
  wrong.find(q => q.id === CALL).talk = [{ ref: sq, gone: true }, { ref: state, gone: true }, { ref: r.foreign.registry[CALL].ref, text: 'Wrong', at: T(4) }, { ref: '99999R', gone: true }];
  const same = objects(await load(await save(r.baseBytes, wrong, r.foreign.registry)));
  ok([...was].every(([k, v]) => same.get(k) === v), 'a number that belongs to something else changes nothing');
});

// ---- 5. on Redline's own markups, there and back -----------------------------------------------------------
await part('our own markups', async () => {
  const own = { id: 'OWNMARKUPAAAAAAA', page: 0, type: 'text', k: 1, made: "D:20261220090000+11'00'", text: 'Is this wall fire rated?', box: { ax: 200, ay: 200, align: 'l', w: null }, color: '#1d4ed8', textColor: '#1d4ed8', fill: null, border: false, fontSize: 12, width: 1, opacity: 1 };
  const pinned = { id: 'OWNPINBBBBBBBBBB', page: 0, type: 'pin', k: 1, n: 1, note: 'Cover missing', p: { x: 400, y: 300 }, color: '#e11d2a', opacity: 1, photo: null };
  const a = say('Ask the architect', T(1)), b = say('Yes, 60 minutes', T(2)), c = say('Fixed today', T(2));
  own.talk = [a, b]; pinned.talk = [c];
  const one = await save(src, [...clone(F.markups), own, pinned], F.registry), r1 = await importPdf(PDFLib, one);
  fs.writeFileSync(new URL('out/replies-3.pdf', here), one);
  ok(r1.markups.length === 2 && r1.markups.every(m => !m.talk) && !Buffer.from(one).toString('latin1').includes('"talk"'), 'ours: they come back as ours, and the record holds no second copy of the words');
  ok(heard(talk(r1, own.id)) === 'Ask the architect | Yes, 60 minutes' && talk(r1, pinned.id).length === 1, 'ours: the replies are there, on the pin as well');
  ok(r1.foreign.registry[own.id].own && r1.foreign.registry[own.id].replies.length === 2, 'ours: and known for what they are');
  let bytes = await answerInRevu(one, b.id, 'Drawing A-201 says 90', 'B. Builder', "D:20261224090000+11'00'");
  bytes = await answerInRevu(bytes, own.id, '', 'B. Builder', "D:20261224091000+11'00'", { State: 'Accepted' });
  let r2 = await importPdf(PDFLib, bytes), t = talk(r2, own.id);
  ok(r2.markups.length === 2 && t.length === 4 && t[2].text === 'Drawing A-201 says 90' && t[2].to === t[1].key && t[3].state === 'Accepted', 'answered in Revu: still ours, four in the conversation, in order');
  ok(r2.markups.find(m => m.id === own.id).review.state === 'Accepted', 'answered in Revu: the status counts');
  // Moved here, a reply taken back, another written; twice over.
  for (let i = 0; i < 2; i++) {
    const ms = clone(all(r2)), m = ms.find(q => q.id === own.id), k = talk(r2, own.id).find(q => isMine(q, me) && (i ? q.text.startsWith('Right') : q.text.startsWith('Yes')));
    m.box.ax += 10; m.talk = [{ ref: k.key, gone: true }, say(i ? 'Changed to 90' : 'Right, 90 it is', T(5 + i))];
    bytes = await save(r2.baseBytes, ms, r2.foreign.registry); r2 = await importPdf(PDFLib, bytes); t = talk(r2, own.id);
    ok(r2.markups.length === 2 && heard(t) === `Ask the architect | Drawing A-201 says 90 | Accepted | ${i ? 'Changed to 90' : 'Right, 90 it is'}`, `round ${i + 1}: ${heard(t)}`);
    const doc = await load(bytes), main = byName(doc, own.id);
    ok(whole(doc) && annots(doc).filter(q => refId(q.r.ref('IRT') || PDFRef.of(0)) === refId(main.ref)).length === 4, `round ${i + 1}: every one of them points at the markup`);
  }
  fs.writeFileSync(new URL('out/replies-4.pdf', here), bytes);
  const gone = await importPdf(PDFLib, await save(r2.baseBytes, all(r2).filter(m => m.id !== own.id), r2.foreign.registry));
  ok(!annots(await load(gone.baseBytes)).some(q => /architect|A-201|Changed/.test(q.r.text('Contents'))), 'deleted: its replies went with it');
  const flat = await load(await save(r2.baseBytes, all(r2), r2.foreign.registry, { flatten: true }));
  ok(!annots(flat).some(q => q.r.name('Subtype') === 'Text' && q.r.ref('IRT')), 'flattened: no replies left behind');
  const fresh = clone(all(r2)); fresh.find(m => m.id === own.id).talk = [say('Not in a file yet', T(8))];
  ok(!Buffer.from(await (await load(await save(r2.baseBytes, fresh, r2.foreign.registry, { flatten: true }))).save({ useObjectStreams: false })).toString('latin1').includes(Buffer.from('Not in a file yet', 'utf16le').swap16().toString('hex').toUpperCase()), 'flattened: nor one that was in no file yet');
});

// ---- 6. five rounds between two people: each keeps every word of the other ---------------------------------
await part('five rounds', async () => {
  let bytes = src; const said = [];
  for (let i = 0; i < 5; i++) {
    const who = i % 2 ? her : me, r = await importPdf(PDFLib, bytes), ms = clone(all(r)), m = ms.find(q => q.id === CALL), words = `Round ${i + 1}, by ${who.name}`;
    const before = objects(await load(bytes)), foreign = talk(r, CALL, who).filter(q => isReply(q) && !isMine(q, who));
    m.talk = [say(words, `2026-12-20T0${i}:00:00.000Z`, who.name)];
    if (i > 1) { const old = talk(r, CALL, who).find(q => isMine(q, who)); m.talk.push({ ref: old.key, text: `${old.text}+`, at: `2026-12-20T0${i}:30:00.000Z` }); said[said.findIndex(s => s === old.text)] += '+'; }
    if (i === 2) translate(m, 20, -5);          // moved: Revu's drawing of it stays, and what was said moves along
    if (i === 3) m.color = '#00aa00';           // another colour: Redline's from here on, under the same number
    said.push(words);
    bytes = await save(r.baseBytes, ms, r.foreign.registry);
    const now = objects(await load(bytes));
    ok(foreign.every(q => { const k = q.key.replace('R', ' 0 R'), a = before.get(k), b = now.get(k), less = s => (i === 2 ? s.replace(/\/Rect \[[^\]]*\]/, '') : i > 2 ? s.replace(/\/IRT \d+ 0 R/, '') : s); return a && b && less(a) === less(b); }), `round ${i + 1}: what the other wrote is as it was (${foreign.length})`);
    const t = talk(await importPdf(PDFLib, bytes), CALL, who);
    ok(heard(t.filter(isReply)) === said.join(' | '), `round ${i + 1}: ${heard(t)}`);
  }
  fs.writeFileSync(new URL('out/replies-5.pdf', here), bytes);
  const doc = await load(bytes); ok(whole(doc) && annots(doc).length === annots(await load(src)).length + 5, 'five more annotations than at the start, and not one more');
});

// ---- 7. locked in Revu: it cannot be answered, and what was said about it is told ---------------------------
await part('locked', async () => {
  ok(Array.isArray(first.lockedTalk) && !first.lockedTalk.length, 'a locked markup nobody said anything about is not told of');
  let b = await answerInRevu(src, LOCKED, 'Keep this one', 'A. Colleague', "D:20261220120000+11'00'", { nm: 'H'.repeat(16) });
  b = await answerInRevu(b, 'H'.repeat(16), 'Will do', 'M. Tester', "D:20261221120000+11'00'", { nm: 'J'.repeat(16) });
  const r = await importPdf(PDFLib, b), L = r.lockedTalk, l = L[0], doc = await load(b), a = byName(doc, LOCKED), R = a.r.nums('Rect');
  ok(L.length === 1 && l.ref === refId(a.ref) && l.page === 0 && l.kind === 'Rectangle' && l.by === 'Sample Author' && l.text === '' && Date.parse(l.made) === Date.parse('2026-01-05T09:02:00+11:00'), `told of, with who and when: ${JSON.stringify({ ...l, notes: undefined })}`);
  ok(Math.abs(l.rect.w - (R[2] - R[0])) < 0.02 && Math.abs(l.rect.h - (R[3] - R[1])) < 0.02 && l.rect.x >= 0 && l.rect.y >= 0, 'and where it is');
  ok(l.notes.map(q => `${q.by}: ${q.text}`).join(' | ') === 'A. Colleague: Keep this one | M. Tester: Will do' && l.notes[1].to === l.notes[0].ref, `with both replies: ${JSON.stringify(l.notes)}`);
  ok(!all(r).some(m => m.id === LOCKED) && !r.foreign.registry[LOCKED], 'it is no markup of the drawing here');
  // Everything about it goes out as it came, whatever else is written.
  const ms = clone(all(r)); ms.find(m => m.id === SQ).talk = [say('Elsewhere', T(3))]; ms.find(m => m.id === CALL).color = '#00aa00';
  const out = await save(b, ms, r.foreign.registry), A = objects(doc), B = objects(await load(out)), keep = [a.ref, byName(doc, 'H'.repeat(16)).ref, byName(doc, 'J'.repeat(16)).ref].map(String);
  ok(keep.every(k => A.get(k) === B.get(k)), 'in the file it stays untouched, with its replies');
  ok((await importPdf(PDFLib, out)).lockedTalk[0].notes.length === 2, 'and is told of again');
  // The same with Revu's other lock, and one that is hidden as well is none of anybody's business.
  const d2 = await load(b), k = byName(d2, LOCKED); k.d.set(N('F'), PDFLib.PDFNumber.of(4)); k.d.set(N('Locked'), PDFLib.PDFBool.True);
  ok((await importPdf(PDFLib, await d2.save({ useObjectStreams: false }))).lockedTalk.length === 1, 'locked by the other key');
  k.d.set(N('F'), PDFLib.PDFNumber.of(130)); ok(!(await importPdf(PDFLib, await d2.save({ useObjectStreams: false }))).lockedTalk.length, 'locked and hidden: not told of');
  // On a file with markups of Redline's own as well (another way through the reading).
  const mixed = await save(b, [...clone(all(r)), { id: 'OWNPINBBBBBBBBBB', page: 0, type: 'pin', k: 1, n: 1, note: 'Cover missing', p: { x: 400, y: 300 }, color: '#e11d2a', opacity: 1, photo: null }], r.foreign.registry);
  const rm = await importPdf(PDFLib, mixed); ok(rm.markups.length === 1 && rm.lockedTalk.length === 1 && rm.lockedTalk[0].notes.length === 2, 'and with Redline\'s own markups beside it');
});

// ---- 8. the file Revu itself had answered in ---------------------------------------------------------------
await part('answered in Revu 21.11', async () => {
  const revu = new Uint8Array(fs.readFileSync(new URL('revu-reply.pdf', here))), r = await importPdf(PDFLib, revu), t = talk(r, CALL);
  const typed = t.filter(q => q.by === 'R. Viewer'), said = t.filter(isReply);
  ok(typed.length === 2 && typed[0].text === 'Typed in Revu 21: agreed, 25 mm2 it is.' && typed[1].text === 'Typed in Revu 21: an answer to Reply 1.', `two replies typed there: ${heard(typed)}`);
  ok(!typed[0].to && typed[1].to === said.find(q => q.text.startsWith('Reply 1')).key, 'the answer to a reply is under that reply, the other on the markup');
  ok(!t.some(q => q.edited), 'seconds of typing do not say "changed"');
  const st = talk(r, 'PAGETWOCALLOUTXX'); ok(st[st.length - 1].state === 'Rejected' && st[st.length - 1].by === 'R. Viewer' && all(r).find(m => m.id === 'PAGETWOCALLOUTXX').review.state === 'Rejected', 'and the status given there');
  const ms = clone(all(r)), s = say('Answered here', T(5)); ms.find(m => m.id === CALL).talk = [s];
  const out = await save(revu, ms, r.foreign.registry), doc = await load(out), mine = byName(doc, s.id), his = byName(doc, 'FSGMWHZRDKJICAJL');
  ok(mine.r.text('Subj') === 'Re: Callout' && mine.r.text('Subj') === his.r.text('Subj') && mine.r.ref('IRT') === his.r.ref('IRT'), 'ours has the subject Revu gives its own, and answers the same thing');
  const A = objects(await load(revu)), B = objects(doc);
  ok(annots(await load(revu)).filter(q => q.r.text('T') === 'R. Viewer').every(q => B.get(String(q.ref)) === A.get(String(q.ref))), 'what was typed in Revu goes out untouched');
});

// ---- 8b. a very long one ------------------------------------------------------------------------------------
await part('a very long reply', async () => {
  const words = 'abcdefghi '.repeat(2600).trim(), b = await answerInRevu(src, CALL, words, 'M. Tester', "D:20261220120000+11'00'", { nm: 'L'.repeat(16) }), r = await importPdf(PDFLib, b), n = talk(r, CALL).find(q => q.key === 'L'.repeat(16) || (q.text || '').startsWith('abcdefghi'));
  ok(n && n.text.length === 20000 && words.startsWith(n.text) && n.cut, `it is read as far as 20000 letters, and marked as cut: ${n && n.text.length}`);
  const ms = clone(all(r)); ms.find(m => m.id === CALL).talk = [say('Too long to read', T(6))];
  const A = objects(await load(b)), out = await load(await save(b, ms, r.foreign.registry)), k = String(byName(out, 'L'.repeat(16)).ref);
  ok(objects(out).get(k) === A.get(k), 'in the file all of it stays');
});

// ---- 9. whose turn it is -------------------------------------------------------------------------------------
await part('turns', async () => {
  const adam = person('a. smith', 'Smith, Adam'), m = { type: 'callout' }, q = { me: adam, by: 'B. Builder', says: 'Check this' }, st = (list, o = q, x = m) => awaits(x, list, o);
  ok(st([]) && !st([], { ...q, by: 'A.  Smith' }) && !st([], { ...q, by: 'Smith, Adam' }) && !st([], { ...q, by: '' }) && !st([], q, { ...m, review: { state: 'Accepted' } }), 'a remark of somebody else with nothing on it, under none of one\'s names');
  ok(!st([{ by: 'A. Smith', text: 'Done' }]) && !st([{ by: 'Smith, Adam', text: 'Done' }]) && st([{ by: 'A. Smith', text: 'Done' }, { by: 'B. Builder', text: 'Not yet' }]) && !st([{ by: 'B. Builder', text: 'Not yet' }, { by: 'C', state: 'Completed' }]) && st([{ by: 'C', state: 'Completed' }, { by: 'B. Builder', text: 'Still not' }]), 'by who spoke last, unless it was settled');
  ok(st([{ by: 'B. Builder', text: 'Why?' }], { ...q, by: '' }), 'a question on one of our own');
  ok(corrected('J. Smth', 'J. Smith') && corrected('A. Smith', 'Adam Smith') && !corrected('A. Smith', 'B. Jones') && !corrected('A. Smith', 'B. Smith') && !corrected('', 'A. Smith') && !corrected('Al', 'Bo'), 'a name put right, and somebody else');
  ok(isRemark({ type: 'text' }, 'Move this board north') && !isRemark({ type: 'text' }, 'C1') && !isRemark({ type: 'text' }, '2 x GPO 600 AFFL') && isRemark({ type: 'text' }, 'Height?') && isRemark({ type: 'cloudplus' }, 'RCP') && !isRemark({ type: 'cloudplus' }, ' '), 'remarks and lettering');
});
await part('the table asks at each of 2,000 rows whether words are not sent: not through all rows each time', () => {
  let looked = 0;
  const markups = Array.from({ length: 2000 }, (_, i) => ({ type: 'rect', page: 0, get id() { looked++; return `m${i}`; }, talk: [] })), app = { doc: {}, markups, replies: { mine: (id, of) => of !== 'theirs' }, saveSoon() {}, emit() {} };
  initDrafts(app);
  const rows = () => { looked = 0; return markups.filter(m => app.drafts.on(m)).length; };
  let hits = rows(); ok(hits === 0 && looked < 20000, `nothing typed: ${hits} rows, ${looked} looks`);
  app.drafts.set('reply:m7', 'Agreed'); app.drafts.set('reply:m1999', ' More to follow'); app.drafts.set('reply:gone', 'Its markup is deleted'); app.doc.drafts['change:m9:12R'] = { text: 'Said better', at: 1 }; app.doc.drafts['change:m11:theirs'] = { text: 'Not mine to change', at: 2 };
  hits = rows(); ok(hits === 3 && ['reply:m7', 'reply:m1999', 'change:m9:12R'].every(k => app.drafts.on(app.markups[k.split(':')[1].slice(1)])) && looked < 60000, `three with words: ${hits} rows, ${looked} looks`);
  ok(app.drafts.list().map(d => d.id).join() === 'm9,m7,m1999', 'and the list of them is as it was');
});
console.log(`${n} checks, ${bad} failed`);
process.exit(bad ? 1 : 0);
