// A drawing with all the new things of 0.8 on it at once, and what is to be read off it again after something was done with it. Runs in the page:
//   const { ready, go, rich, facts, words, revision } = together({ app, T, until });
//   await rich('Rev A.pdf')         the nine made-up sheets of test-symbols.pdf with: D1 counted on all of them (one place open on E101, one on E105, and
//                                   those of E109, where nothing was counted; E103 is a scan and was not searched), a review stamp on every sheet, three pins
//                                   with trade, date, status and replies, a callout that was answered, and words that were not sent
//   facts()                         all of that in words, sheet by sheet under the numbers of the sheets: the same before and after is what is asked for
//   words()                         the words not sent, by what they are for
// The people, the firms and the site are made up.
import { madeNow } from '/js/shapes.js';
export function together({ app, T, until }) {
  const $ = id => document.getElementById(id), touch = matchMedia('(pointer: coarse)').matches;
  const ready = async () => { await until(() => app.doc && app.doc.pageInfo && $('busy').hidden && !app.opening() && !app.el.layer.classList.contains('loading')); await until(() => app.sheets.named, 3000); await T.wait(80); };          // (a drawing of one page has no names)
  const go = async i => { if (app.doc.pageIndex !== i) { await app.goPage(i); await ready(); } };
  const DUE = '2031-03-04', PAST = '2026-01-15', AT = Date.parse('2026-12-20T01:00:00Z');
  const pin = (n, page, x, y, k, more) => ({ id: `PIN${n}AAAAAAAAAAAA`, type: 'pin', page, k, n, p: { x, y }, color: '#e11d2a', size: 1, opacity: 1, photo: null, made: madeNow(new Date(AT)), ...more });

  /** D1 by a tap on one of them, then on all sheets; what is not sure stays open. */
  async function count(at) {
    app.setTool('select'); await go(0); app.alike.start(); app.viewer.setView({ scale: 1.6, tx: 200 - at[0] * 1.6, ty: 200 - at[1] * 1.6 }); await T.wait(80); (touch ? T.touch : T.tap).call(T, at[0] + 2.8, at[1]);
    await until(() => app.alike.showing); const key = k => document.querySelector(`.alike [data-k="${k}"]`); key('all').click(); await until(() => app.alike.run && app.alike.run.all && !app.alike.run.busy); await T.wait(60); key('make').click(); await until(() => !app.alike.showing); app.setTool('select'); await T.wait(60);
  }
  /** A stamp on every sheet, through the box. */
  async function stamps(title = 'REVIEWED') {
    app.reviewStamp.open(); await until(() => document.querySelector('.rs-tile')); [...document.querySelectorAll('.rs-tile')].find(t => t.getAttribute('aria-label') === title).click(); await T.wait(60); const before = app.markups.length;
    [...$('sheet').querySelectorAll('button')].find(b => /^Put on all \d+ sheets$/.test(b.textContent.trim())).click(); await until(() => app.markups.length > before && !app.work.on); app.ui.closeSheet(); await T.wait(60);
  }
  async function rich(name = 'Rev A.pdf', { url = '/tests/test-symbols.pdf' } = {}) {
    const truth = await (await fetch('/tests/test-symbols.json')).json();
    app.ui.closeSheet(); await T.fresh(url, name); await ready(); $('toast').hidden = true;
    app.me.set({ name: 'M. Tester', firm: 'Example Engineers' }); app.job.set({ number: 'NH-104', address: '45 Example Street', rev: 'A' }); app.job.setFirm('Electrical', { firm: 'Emu Electrical', contact: 'Dana Example', email: 'dana@emu.example', phone: '02 5550 0101' });
    await count(truth.E101.D1[7]); await stamps(); await go(0);
    const k = app.doc.pageInfo.k; app.pushUndo();
    app.markups.push(
      pin(1, 0, 300, 420, k, { note: 'Downlight not working', trade: 'Electrical', due: PAST, status: 'rejected', statusAt: AT + 3e6, hist: [[AT + 1e6, 'fixed'], [AT + 3e6, 'rejected']], talk: [{ id: 'REPLYONEAAAAAAAA', by: 'A. Colleague', at: '2026-12-21T03:00:00.000Z', text: 'It is the driver, one is on order' }, { id: 'REPLYTWOAAAAAAAA', by: 'M. Tester', at: '2026-12-21T04:00:00.000Z', text: 'When does it come? Tell me the day.', edited: '2026-12-21T05:30:00.000Z' }] }),
      pin(2, 1, 420, 300, k, { note: 'Exit sign missing', trade: 'Fire', due: DUE }), pin(3, 8, 500, 400, k, { note: 'Light in the car park flickers', trade: 'Electrical', due: DUE }),
      { id: 'CALLOUTAAAAAAAAA', type: 'callout', page: 1, k, tip: { x: 600, y: 300 }, box: { ax: 700, ay: 200, w: 180, h: 40 }, text: 'Is this the right fitting?', color: '#e11d2a', textColor: '#e11d2a', fill: null, width: 2, fontSize: 14, pad: 5, opacity: 1, made: madeNow(new Date(AT)), talk: [{ id: 'REPLYTHREEAAAAAA', by: 'M. Tester', at: '2026-12-22T01:00:00.000Z', text: 'Yes, see the schedule' }] });
    app.changed(); app.drafts.set('reply:PIN2AAAAAAAAAAAA', 'Half a sentence about the exit'); app.drafts.set('change:CALLOUTAAAAAAAAA:REPLYTHREEAAAAAA', 'Yes, see the schedule on E109');
    await app.saveNow(); await T.wait(80);
  }

  const said = m => app.replies.talk(m).map(n => `${n.by || (n.here ? 'me' : '')}: ${n.text || n.state || ''}${n.edited ? ' (changed)' : ''}`), nameOf = i => app.sheets.label(i).number || `page ${i + 1}`;
  /** By sheet: { E101: ['count D1 24, open 1, …', …] }. The first count's list of what is open elsewhere is told by sheet as well. */
  function facts({ stamps: withStamps = true, only = null } = {}) {
    const out = {}, sets = new Map(), setOf = m => { if (!m.rs.set) return 'alone'; if (!sets.has(m.rs.set)) sets.set(m.rs.set, app.markups.filter(x => x.rs && x.rs.set === m.rs.set).length); return `one of ${sets.get(m.rs.set)}`; };
    for (let i = 0; i < app.doc.pageCount; i++) {
      const all = app.markups.filter(m => m.page === i), list = [];
      for (const m of all.filter(m => m.type === 'count')) {
        const a = m.alike, open = {}; for (const o of (a && a.open) || []) { const s = nameOf(o.page ?? m.page); open[s] = (open[s] || 0) + 1; }
        list.push(`count ${m.label} ${m.pts.length}${a ? `, by Redline${Object.keys(open).length ? `, open ${Object.entries(open).sort().map(([s, n]) => `${s} ${n}`).join(' ')}` : ''}${(a.missed || []).length ? `, not searched ${a.missed.join(' and ')}` : ''}` : ''}`);
      }
      for (const m of all.filter(m => m.type === 'pin')) list.push(`pin ${m.n} ${m.note}, ${m.trade || 'no trade'}, ${m.due || 'no date'}, ${m.status || 'open'}${m.hist ? ` after ${m.hist.length} changes` : ''}${said(m).length ? `, said ${said(m).join(' / ')}` : ''}`);
      for (const m of all.filter(m => m.type === 'callout')) list.push(`callout ${m.text}${said(m).length ? `, said ${said(m).join(' / ')}` : ''}`);
      if (withStamps) for (const m of all.filter(m => m.rs)) list.push(`stamp ${m.rs.title} of ${m.rs.name}, ${m.rs.job} ${m.rs.rev}, ${setOf(m)}`);
      const key = out[nameOf(i)] ? `${nameOf(i)} again` : nameOf(i); if (!only || only.includes(key)) out[key] = list;
    }
    return out;
  }
  const words = () => app.drafts.list().map(d => { const [what, id] = d.key.split(':'), m = app.getMarkup(id); return `${what} ${m ? m.note || m.text : 'nobody'}: ${d.text}`; }).sort();

  /** The nine sheets with a few words on E109 that are there only once: by such words one can tell how far a plan has moved. Gives an address for them. */
  async function named() {
    const { PDFDocument, StandardFonts } = app.PDFLib, pdf = await PDFDocument.load(new Uint8Array(await (await fetch('/tests/test-symbols.pdf')).arrayBuffer())), font = await pdf.embedFont(StandardFonts.Helvetica), p = pdf.getPage(8);
    ['BICYCLES', 'LIFT LOBBY', 'RAMP UP', 'STORE 14', 'PLANT 3', 'BINS', 'STAIR 2', 'PUMP ROOM', 'EXIT TO LANE'].forEach((s, i) => p.drawText(s, { x: 150 + 290 * (i % 3), y: 160 + 200 * Math.floor(i / 3), size: 11, font })); return URL.createObjectURL(new Blob([await pdf.save()], { type: 'application/pdf' }));
  }
  /** The same nine sheets as the architect sends them the next time: everything on them 24 further right and 16 further down, one sheet turned, one left out. */
  async function revision({ without = [], turn = null, url = '/tests/test-symbols.pdf', note = 'REVISION B' } = {}) {
    const { PDFDocument, PDFName, PDFString, StandardFonts, degrees } = app.PDFLib, pdf = await PDFDocument.load(new Uint8Array(await (await fetch(url)).arrayBuffer())), font = await pdf.embedFont(StandardFonts.Helvetica);
    pdf.getPages().forEach((p, i) => { p.translateContent(24, -16); p.drawText(note, { x: 60, y: 60, size: 14, font }); if (i === turn) p.setRotation(degrees((p.getRotation().angle + 90) % 360)); });
    // Whoever plots a set again gives the pages their own numbers again.
    const names = pdf.getPages().map((p, i) => app.sheets.label(i).number || String(i + 1)).filter((n, i) => !without.includes(i)); for (const i of [...without].sort((a, b) => b - a)) pdf.removePage(i);
    pdf.catalog.set(PDFName.of('PageLabels'), pdf.context.obj({ Nums: names.flatMap((n, i) => [i, pdf.context.obj({ P: PDFString.of(n) })]) }));
    return pdf.save();
  }
  return { ready, go, count, stamps, rich, facts, words, named, revision, DUE, PAST };
}
