// Letters the PDF font does not have.   node tests/drive.mjs tests/features/letters.js [--ipad] [--phone]
// "≤ 0.8 Ω" used to become "? 0.8 ?" the moment the typing ended.
await T.fresh('/tests/test-a1.pdf'); await T.wait(400);
const field = app.el.editor, last = () => app.markups[app.markups.length - 1];
const write = async words => {
  app.setTool('text'); T.tap(700, 700); await T.wait(60);
  field.value = words; field.dispatchEvent(new Event('input', { bubbles: true }));
  field.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); await T.wait(60);
  const t = last().text; app.undo(); return t;
};
for (const [typed, stands] of [
  ['Zs ≤ 0.8 Ω, insulation ≥ 1 MΩ', 'Zs <= 0.8 ohm, insulation >= 1 Mohm'],
  ['47 μF, 5 − 3 → 2, ⌀25, 3φ', '47 µF, 5 - 3 -> 2, Ø25, 3phi'],
  ['4×2.5 mm² ±5 °C “ok” – don’t €5 ½', '4×2.5 mm² ±5 °C “ok” – don’t €5 ½'],
  ['10⁴ I₂ 2⅓ ㎡ ℃', '10^4 I2 2 1/3 m2 °C'],
  ['A ≠ B, Novák Dvořák', 'A != B, Novák Dvorák'],
  ['why? yes', 'why? yes'],
]) { const t = await write(typed); ok(t === stands, `"${typed}" stands as "${t}"`); }
{
  const toast = document.getElementById('toast'); toast.hidden = true;
  const t = await write('板 5 ≮ 6'); ok(t === '? 5 ? 6', `what cannot be written at all is a question mark, never something else ("${t}")`);
  ok(!toast.hidden && /板/.test(toast.textContent) && /≮/.test(toast.textContent), `and it says which letters those are ("${toast.textContent}")`);
}
{
  // A note that has them already is given another word
  const base = { page: 0, k: 1, id: 'there', type: 'text', color: '#e11d2a', textColor: '#e11d2a', width: 1, opacity: 1, fontSize: 12, border: true, box: { ax: 300, ay: 300, align: 'l', w: null }, text: 'IR ≥ 1 MΩ' };
  app.markups = [base]; app.changed(); app.startEdit(app.markups[0]); await T.wait(40);
  field.value += ' at 500 V'; field.dispatchEvent(new Event('input', { bubbles: true })); app.commitEdit(); await T.wait(40);
  ok(app.markups[0].text === 'IR >= 1 Mohm at 500 V', `a note that had them and is given another word goes on saying the same ("${app.markups[0].text}")`);
}
