// A callout the way Revu has it: one click for what it is about, one for where the note goes.   node tests/drive.mjs tests/features/callout.js
// The second click used to end the typing. The callout was empty and went away, and what was typed next took tools instead.
await T.fresh('/tests/test-a1.pdf'); await T.wait(400);
const field = app.el.editor, near = (a, b) => Math.abs(a - b) < 1, all = () => app.markups.filter(m => m.type === 'callout'), one = () => all()[0];
const words = t => { field.value = t; field.dispatchEvent(new Event('input', { bubbles: true })); };
app.setTool('callout'); T.tap(900, 900); await T.wait(80);
ok(!!app.editing && all().length === 1, 'the first click points at something, and the note is open for typing');
T.tap(1300, 1100); await T.wait(80);
ok(!!app.editing && all().length === 1, 'the second click does not take it away again');
ok(one() && near(one().tip.x, 900) && near(one().tip.y, 900) && near(one().box.ax, 1300) && near(one().box.ay, 1100), `the note is where that click was, and still points at the first (${one() && JSON.stringify([one().tip, one().box])})`);
ok(document.activeElement === field, 'and the keys go into it');
words('Isolate first'); T.tap(1700, 400); await T.wait(80);
ok(!app.editing && one() && one().text === 'Isolate first' && near(one().box.ax, 1300), 'with words in it the next click ends it, as before');
app.undo(); await T.wait(40); ok(!all().length, 'one Undo takes the whole of it back');

app.setTool('callout'); T.tap(900, 900); await T.wait(60); const box = JSON.stringify(one().box); T.tap(902, 901); await T.wait(60);
ok(!!app.editing && JSON.stringify(one().box) === box, 'a double click leaves the note beside the point');
T.tap(500, 900); await T.wait(60); ok(one() && one().box.align === 'r' && near(one().box.ax, 500), 'to the left of the point the line leaves it on the right');
T.tap(500, 1300); await T.wait(60); ok(!app.editing && !all().length, 'a further click with nothing typed drops it');

app.setTool('callout'); T.drag(900, 900, 1200, 700); await T.wait(80); T.tap(400, 400); await T.wait(60);
ok(!app.editing && !all().length, 'one drawn by dragging has its place already: a click with nothing typed drops it');
