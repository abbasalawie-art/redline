# Redline 0.8: the six new features, for the builders

This text says how the six behave, step by step, with the words on the screen, and what is stored where. Files, owners, interfaces and events are in the plan, `docs/superpowers/plans/2026-12-24-redline-0.8.md`; why it is so is in `docs/superpowers/specs/2026-12-24-redline-0.8-design.md`. For looks, words and behaviour this text wins.

It stands on 0.7 finished. `docs/design-0.7/SPEC.md` goes on being true: its four rules (section 1), colours and sizes (2), panels (6), menus (8) and keys (10) bind everything here. Two lines of its section 1 no longer hold: split view and writing replies now exist.

| Picture | Shows |
|---|---|
| `count-pc.png`, `count-ipad.png`, `count-phone.png` | Count a symbol, all sheets on the PC, one sheet on iPad and phone |
| `count-phone-check.png` | one doubtful place after the other |
| `count-scan.png` | a scan: only places to look at |
| `check-pc.png`, `check-ipad.png`, `check-phone.png` | the set check; on the phone going from sheet to sheet |
| `check-pc-blocks.png` | title blocks opened inside the list |
| `reply-pc.png`, `reply-ipad.png` (dark), `reply-phone.png` | the Replies panel |
| `stamp-pc.png`, `stamp-phone.png`, `stamp-on-sheet.png` | review stamps: the box, the editor, one that is placed |
| `side-pc.png`, `side-ipad.png`, `side-ipad-portrait.png` | two sheets |
| `trade-pc.png`, `trade-ipad-pin.png` | the Defects panel; the box of a new pin |
| `trade-ipad-lists.png`, `trade-phone.png` | lists ready to go |
| `trade-list.png`, `trade-list-sheet.png` | what the electrician gets: first page, and a sheet |
| `drive-pc.png`, `drive-ipad.png`, `drive-phone.png` | Files with OneDrive |
| `drive-ipad-changed.png`, `drive-ipad-setup.png` | somebody else changed it; the set-up |

All drawings, names and firms in them are made up. They are taken from the app itself: `node docs/design-0.8/pictures.mjs` takes them anew. Those of Files with OneDrive (`drive-*.png`) still show the trial. Where a picture differs from this text, the text wins.

Words: **PC** = mouse or trackpad. **iPad** = touch, wider than 720 px. **Phone** = 720 px wide or less, or 500 px high or less. "Click" on the PC, "tap" on touch: `{Tap}` below stands for the right one. **pt** are points of the page (1/72 inch).

---

## 1. Rules for all six

1. **Say what was not done.** Next to every result stands what was not searched, not read, not sent. It stays there after the box is closed: on the count, in the list, in the file.
2. **Nothing that was typed or drawn goes away without a word.** Words are kept at every letter; whatever removes somebody's work names it and can be undone.
3. **Certain and not certain never look alike.** What Redline is not sure of is a question, in words that say what is odd.
4. **A feature that is not used leaves no trace.** A drawing without trades, replies, stamps or new counts is stored and exported byte for byte as in 0.7.
5. **Long work** shows how far it is and has a Stop. After Stop everything is as before.
6. Nothing here asks the internet for anything. The one exception is OneDrive, after the person has set it up, and then only the addresses in 8.10.

---

## 2. What several of them share

### 2.1 Who you are

Settings, first group, "You":

| Field | Text below it |
|---|---|
| **Your name** | "It goes on your markups, replies and stamps, and on the reports. Use the same name as in Revu." |
| **Your firm** | "On review stamps, the site report and the lists for the trades." (the same as "Company" in the report's details) |
| **Phone**, **Email** | "Only on the lists you send to trades." |
| **Also you** | the other spellings, each with a cross: "Names on markups and replies that are yours as well." Not shown while there are none |

- Once a name is in, the group is one line, "M. Tester, Example Engineers", with **Change**, which brings the fields back. The group "Trades" is one line from the start: "10 trades", **Change**.
- Whoever needs the name first (a reply, a stamp, a list) asks for it in its own box, once: the field **Your name**, the names found in the drawing as buttons under it, after "In this drawing:" (the four that are there most often, the rest with **More names**; while one types, those that begin so; none while the name is there and only the firm is missing), and "Asked once. Others see it in Revu, so use the same name there."
- **"Is this you?"** On top of the Replies panel, one line, one name at a time: **"Is “M Tester” you?" Yes / No**. It comes for a name in the open drawing that is like yours (same surname, or initials and surname, or the same letters without dots and spaces). Each name is asked about once, on all drawings. Yes puts it under "Also you"; what was said under it counts as yours: whose turn it is, Change and Delete.
- What is written is always "Your name", never one of the others.
- Changing the name: if the new one is the old one put right (J. Smth, J. Smith), replies written here and not yet in a file take the new one, and the old spelling goes to "Also you". If it is another person's name, they keep the old one.
- **Markups another person made in Redline keep that person's name.** Until 0.7 they took the name of whoever opened the file, and were saved under it. On reading, a Redline markup whose name in the PDF is neither one of yours nor "Redline" gets `by`.

### 2.2 The job

A drawing has a job number and a site (as today) and now a revision. A job is remembered with the number, the site and its firms, so that the next drawing of the same job needs one tap.

- Wherever number and site are asked (Report details, Lists for the trades, review stamp): above the fields **Recent jobs**, the last four as buttons: "2411 · 45 Example Street". One {tap} fills both. Typing a number that is known fills an empty site.
- Firms belong to the job, trade by trade: **Firm, Contact, Email, Phone**. A drawing with neither number nor site keeps them for itself until it gets one; then they go to the job, without replacing what is there.
- 40 jobs are kept; the one not used for longest goes first.
- Backups carry them. The PDF of the drawing carries the job, the site, the revision and the **names** of the firms, and never a contact, an e-mail or a phone number. The list for a trade names that trade's own firm and contact, and no other.

### 2.3 Dates

Everywhere on the screen, on stamps and in files "24 Dec 2026", with the time "24 Dec 2026, 1:37 PM"; this year may be left out in lists ("24 Dec"), and "today", "yesterday" where it says when something was saved. A day that is chosen (a due date, a stamp's date) is stored as "2026-12-24" and never moves with the time zone.

### 2.4 Replies not finished

- What is typed in the reply box of the Replies panel is kept with the drawing at every letter, by markup. Going to another markup, sheet, tab or closing the app loses nothing; coming back, the words are there.
- The panel's overview has on top "1 reply not finished" with **Show it**. A markup with such words shows a pencil in the table's Replies column.
- **Save, Export, Share, Make the lists, Save in OneDrive** ask first, once for the same words: box **"1 reply is not finished"**, "To A. Colleague: “Agreed, changed to…”", **Add it and go on** / **Leave it out** / **Show it**.
- Changing tabs asks nothing. Closing a tab says "1 reply not finished is kept with the drawing". Removing the drawing from the device names it in the question.

### 2.5 Markups table

New columns, in this order: Subject, Sheet, Comments, **Replies**, Measured, **Trade**, **Due**, Author, Date, Status, Colour, Layer.

| Column | Width PC / iPad | Shows | |
|---|---|---|---|
| Replies | 64 / 76 | how many replies; a coloured sign with "To answer" when it is your turn; a pencil with "A reply is not finished" | a click opens the Replies panel at that markup. iPad: only when some markup has a reply, waits for one or has words that are not finished |
| Trade | 104 / not shown | the trade of a pin | only when a pin of the drawing has a trade or a date |
| Due | 100 / 114 | "31 Dec", in red "6 days late" | the same. Sorts by day |

The Status menu of the bar gets **To answer**. A new button **Trade** beside it (only with trades): All trades, each with its number, No trade, Overdue. The table filters the table; it does not fade the drawing.

### 2.6 Report

- A pin's replies stand under the pin's note. Every other markup with replies stands in the section **Comments and replies** (Page, Comment, Replies, Status), and then not again under notes or statuses.
- Summary line: "3 comments with replies · 6 still to answer".
- Excel: sheet **Comments**, a row for each: No, Page, Comment, By, Date, Last reply, By, Date, Status, Open ("To answer"), All of it. Sheet Pins gets Trade, Due, Days late when there are any. Sheet Counts: the column How says "Found by Redline", "Found by Redline, 3 not checked", "…, not searched: E103". The file opens at the first sheet that has any rows: at Counts when there are no pins.
- Review stamps are not counted as symbols, neither here nor in the legend.

### 2.7 Four kinds of "not saved", kept apart

| What | Seen as | Goes away by |
|---|---|---|
| changed since it was last written to a file | the dot of 0.7 on tab and Save | Save, Save as, and the editable export |
| changed since it was last sent to OneDrive | the marks of 8.5 | only when OneDrive has the file |
| a reply not finished | 2.4 | Reply, or emptying the box |
| a list not handed over to its trade | the row in 6.4 | sharing it, or "Mark as sent" |

None of them clears another one.

### 2.8 Long work

One piece of long work at a time: reading a set, counting on all sheets, stamping all sheets, making lists. It has a bar, a sentence that says how far it is, and **Stop**. Whoever starts a second one gets the box **"Still reading the drawing set"** (or "Still counting", "Still placing the stamps", "Still making the lists"), **Wait** / **Stop it and go on**. One can go on drawing meanwhile, except while stamps are being placed or lists made.

### 2.9 Faded pins

The Defects panel can show only some pins (6.3). The others are drawn faint and cannot be picked, lassoed, boxed, erased or reached with Tab; Select all leaves them out. A chip on the drawing says so: "Overdue: 7 of 30" with a cross, "Show all pins". Whoever goes to a faded pin from the table, the report's list, Replies or Find gets all pins back, with "Showing all pins". An export always has all of them.

### 2.10 Deleting something with other people's replies

Delete (key, menu, bar, box of a pin, table) on markups that have replies by somebody else asks: **"Delete a markup with 2 replies?"**, "By A. Colleague and B. Builder. They are deleted with it.", **Delete** / **Keep it**. Several at once: "Delete 6 markups? 2 of them have replies, by A. Colleague." Undo brings all of it back. Without replies by others nothing is asked. The **eraser** cannot ask in the middle of a rub: it leaves such a stroke alone and says once "This stroke has a reply. Pick it and delete it.", or "This stroke has an unfinished reply. …"

### 2.11 Undo on a sheet that is not in view

If a step of Undo or Redo changed only sheets that nobody sees at that moment, the message says where: "Undone on E501". With **Show** in it the sheet comes up. This holds with one sheet as well.

### 2.12 After a crash

Safari closes a page that takes too much memory and starts it again. Redline notes while it is in front that it is running; if it starts and the note is still there, it was closed that way. Then it opens **one** sheet, whatever was open before, and nothing heavy starts by itself (7.6).

### 2.13 A message over an open box

On the phone a box goes down to the edge of the screen, and on the iPad and the PC a tall one nearly does. A message never lies over the buttons at its foot: it stands above them, and moves when the box changes. If other buttons are in the way there too it goes to the next free place, over the box if need be.

---

## 3. Count a symbol

Code: `find-count.js` (tool, panel), `alike.js` (finding), `strokes.js` (reading lines), `alike-picture.js` (scans). Panel name `alike`, not in the strip.

### 3.1 Starting

- Count tool, then in the bar **One by one | All alike** (PC: the grey places that do not apply to a count give way to it; phone: first in "More options", so that Length, Run and Area stay one tap away). PC: also Measure > **Count a symbol**, and right-click on the sheet > **Count all like this**, which starts with the symbol under the pointer. iPad and phone: also in the menu, **Count a symbol**, "Tap one downlight: Redline counts those drawn like it and asks about the ones it is not sure of. This sheet or the whole drawing."
- Prompt: "{Tap} one symbol to count all like it, or drag a box round it."
- With a finger the box is dragged with one finger, until a pen has been used; then one finger moves the sheet, as everywhere. Two fingers always move and zoom.
- Longer than a quarter of a second: "Reading the lines of this sheet…"; on a sheet with more than 200,000 pieces also "Searching this sheet…".

### 3.2 The panel "Count a symbol"

Docked on PC and iPad; on the phone it stands on the lower half of the drawing (at the left when it lies down) and leaves the tapped symbol in sight. From top to bottom:

1. A small picture of the strokes that are looked for, and the **sum** (3.3).
2. **Name**: the code beside the symbol. Empty if nearly every one has another word beside it (device numbers).
3. **This sheet | All 18 sheets** (of two: **Both sheets**). All: "Searching sheet 5 of 18…", the numbers grow; "This sheet" stops it.
4. **To check** (3.4), one line for each kind of doubt, with the number, **Check**, **Yes to all**, **No to all**; where it is only one, **Yes** and **No**.
5. **Not counted: 146 that look like it**, closed. Open, it lists them by kind with **Show** and **Count these too** (one: **Count this too**); only while it is open are they marked on the drawing.
6. **By sheet**, after all sheets were searched: each sheet with its number; one that could not be searched says "not searched" and why, never 0. Sheets with the same number are named: "E101 is there twice, on pages 3 and 9. Both are in this number. If they show the same lights, count only one of them." If only one of them was searched: "Only page 3 is in this number."
7. The old count (3.6), if there is one.
8. **Pick another symbol**.
9. The buttons (3.3), always in view.
10. Grey, always: "Check the number before you order from it. It works on drawings plotted from CAD, with the code beside each symbol."

On the drawing: green ring = counted, orange dashed ring with "?" = to check, grey dotted = left out. Prompt: "{Tap} a mark to take it out or in. {Tap} anywhere else to add one that was missed."

The search belongs to its drawing. Another tab or the other half puts it away; with the drawing it comes back, answers included, until the drawing is closed or its pages are changed. Another panel instead of this one does not end it: the bar of the Count tool then has **Go on counting D1**.

### 3.3 The sum: what is counted against what is written

`written` is how often the code stands on the plan, without the legend, tables and notes. `matched` is how many of these have their symbol. Shown under the number: "D1 is written 24 times." and, if there are any, "(4 more in the legend and in notes)".

| Case | On top | Main button | Beside it |
|---|---|---|---|
| nothing to check | **24** counted. "D1 is written 24 times." | **Count 24** | |
| some to check | **24** counted, 3 to check. "D1 is written 26 times." | **Check 3** | Count 24, leave out 3 |
| far apart: `written - matched` is more than 3 and more than a tenth of `written` | "D1 is written 154 times. 96 have their symbol beside them." No large number | **Check 58** | Count 96, leave out 58 |
| few hits: 3 or fewer, and the code is written at least three times as often | "Only 2 are drawn like the one you picked, but D1 is written 18 times." | **Start from another D1** | Count 2, leave out 16 |
| no code beside it | **24** counted. "There is no code beside this symbol: types that are drawn alike are counted together." | **Count 24** | |
| picked in the legend, and none on this sheet | **0** counted. "Here D1 is only in the legend or in notes." | Count 0, grey | |
| no code, and nothing else like it | **1** counted. "Nothing else is drawn like the one you picked. Pick another one, or drag a box round it." | **Count 1** | |
| a sum above `written` | the line in amber: "That makes 162, more than the 154 times D1 is written. Some may be counted twice." | as above | |

**Start from another D1** searches again from up to five other places where the code is written and has drawing beside it, and keeps the one that finds most: "Started from another D1: 18 found." Marks added by hand stay. If none does better: "No other D1 finds more. Check the places one by one, or count them by hand."

### 3.4 What is asked, and in which words

One light is one question. A symbol without its code and the code without its symbol, near each other, are **one** line, and yes counts one. Each line is a sentence, with its full stop or question mark.

| Words | When |
|---|---|
| "D1 stands a little away from it." | symbol and code belong together by place, but not without doubt |
| "The same symbol, a D2 is nearer." | same shape; a neighbour's code is closer than its own. Never under "Not counted" |
| "The same symbol, without D1 beside it." | no code near |
| "D1 is written there, but no such symbol is beside it." | the code alone |
| "Two touch here. Count one or two?" | two of the same shape that touch or overlap. Buttons **No** / **One** / **Two**, in the list **One each** / **Two each**; asked once for a kind, with "The same for all 24" |
| "The same symbol, marked D2." / "with words beside it: L-01, L-02." | another code, another word |
| "With something more in it, marked EM1." / "With something missing." | strokes too many or too few |
| "The same symbol, in dashed lines." / "in solid lines." / "in thinner lines." / "in thicker lines." | on many plans that is what is there already. With another code of its own it stands under "Not counted" |
| "In another colour." / "In the legend." / "Twice the size. An enlarged view may show the same ones again." | |
| "Half the size on E105. A plan at another scale, or an enlarged view of the same ones." | |
| "With a line of words beside it, as in a legend." | two rows and no heading, or a note beside a light: perhaps a legend |
| "Counted before, but not found now." | a tick of the count that will be replaced (3.6), where nothing is found. Put there by hand, it may be |
| "Only a part is alike." / "Looks alike." (scan) / "Added by you." | |

**Check** goes to each place, near enough to see it and far enough to see where it is: "1 of 3", what is odd about it, **No**, **Yes, count it**, **Back**, **Skip**, **Done**. PC keys Y, N, Backspace, Esc, and under the buttons "Keys: Y for Yes, N for No, Backspace for Back." (two that touch: "Keys: 1 for One, 2 for Two, N for No, Backspace for Back."). After the last one the view goes back to where it was.

### 3.5 When it does not work

"No lines there. {Tap} the symbol itself, or drag a box round it." · "No lines in that box." · "That is a single line. {Tap} the symbol itself, or drag a box round it." · "This symbol is too small to tell apart from dots and dashes. Count it one by one." (none is sure and more than 100 are in doubt, or more than 1000 look alike; the panel then shows no number. Places that all have the same other code beside them are not in doubt that way: they are one question, "The same symbol, marked D1.") · "Too many lines to search. This sheet has millions of lines. Count it one by one." · "This sheet has so many lines that not all of it was searched. The number may be too low." · "This sheet is a picture, not lines. Drag a box round one symbol: Redline looks for places that look like it, and you check each one." (a box there with only paper in it: "No lines in that box.", one too small to compare anything: "Drag the box a little wider, so that more of the symbol is in it.")

### 3.6 Counting, and an old count of the same name

- The result is a Count as today, one on each sheet, in one step of Undo. Message: "39 counted as D1 on 2 sheets", with ", 3 not checked" if so. The tool stays in the hand: the next kind is one tap away.
- If a count of that name is there already: tick **"Replace the count “D1” that is there"**, on, and under it every sheet: "E101: 24 becomes 26", "E102: 15 becomes 15", and for a sheet that was not searched "E103 has a count of 5 from before. It was not searched and stays as it is.". Only counts on searched sheets are ever taken away. The new one takes over the colour, the size, the opacity, the layer and the columns of the old one. Without the tick the new one is added beside the old: "Both stay: D1 will be 24 and 26".
- **Ticks of the old count where nothing is found now** are asked about, as long as it is to be replaced: they may have been put there by hand, and "24 becomes 26" would not say that four are gone. A tick beside a code whose symbol is not found answers to that code's question. Left open, they go with the count (`kind: 'old'`).
- **What was open on a sheet and is looked at there later is not open any more**: another count of that name drops the open places of the sheets that the new search has seen. "Written, but no such symbol" only if the code is the same.
- A sheet whose search found none is a searched sheet: "E104: 5 becomes 0" stands in amber.

### 3.7 Afterwards

- A count made this way remembers what was open: `alike` (9.1). Picked, the bar has **Check the 3 left**: the panel opens with those places, yes adds a tick.
- Legend: a small line under the table, "D1: 3 not checked. E103 not searched." Report: see 2.6. PDF: 9.3.
- **A sheet of which only a part was searched** (out of time, or a large picture among its lines) is told apart from one that was not searched at all: "D1: not all of E102 searched." in the legend of the drawing, "D1: not all of this sheet searched." in the legend of that sheet, "not searched: E102 (not all of it)" or "E102 (its picture)" in the Excel file and the report.
- **Only "This sheet" was searched, and the drawing has more:** wherever the numbers of a name are added up it says "other sheets not searched" (legend of the drawing, Excel file, report, table, properties), until there is a count of that name on every sheet or all sheets were searched. Not in the legend of one sheet, nor on the one count in the PDF: those are the number of that sheet.
- Changed by hand since (ticks added or erased): nothing is lost, and the open places stay open. Yes, where there is a tick by now, closes the place and adds none.
- The legend of a sheet says what is open on **that** sheet, also if nothing was counted there: "D1: 3 not checked." on E103.
- Every sum that leaves Redline has the open places beside it: in the Excel file the row of the sum ("Counted, D1", 39, "6 not checked") and the line of each count, in the table and in the properties ("D1 39, 6 not checked"), and all of them together in the line that says what is in a report ("0 symbols · 73 counted, 6 not checked"; nothing of it if nothing was counted). Two counts that nobody gave a name are two rows, told apart by their colour ("Counted, green"), never one sum.
- If the count that remembers what was open on other sheets is deleted, the next one of the same search remembers it. Undo gives it back.

### 3.8 How symbols and codes are matched (for the builder)

The trial gives each symbol the nearest word within 10 pt and forgets the rest. It becomes one step over the whole sheet, `pairUp(sheet, sym, hits, tags)`, in this order; whatever is matched is out of the next steps:

1. **Drawn together:** the word stands next to the symbol in the drawing steps and within `1.6 × reach` (the trial's rule), as before.
2. **Leader:** a line or polyline of up to three pieces with one end within 2 pt of the symbol's edge and the other within 0.6 letter heights of the word. An arrow head on it is let through.
3. **The usual place:** from the pairs of 1 and 2 take the usual step from symbol to word (median). A free word within 0.6 letter heights of that place belongs to the symbol.
4. **The rest, one to one:** all free symbols of the shape and all free words of any type code, `cost = gap + 0.5 × distance from the usual place`, up to `max(24, 1.2 × size)` pt; pairs are taken from the smallest cost upwards, each symbol and each word once.

   A pair is **sure** if both choose each other and the second best of either is at least 1.5 times as far; else it is a question. The words of **other** types take part as well: that is what keeps a D2 from being counted as D1.
5. What is left: a free symbol and a free word of the same code within 60 pt become one question. Then the lone ones.

`matched` = pairs that are sure or answered yes. The step runs again when an answer changes it. `NOTE`, the pattern for words that are no code, must let codes with a dot through:

```js
const NOTE = /AFF?L|^[+@]?\d{3,}|^\d*\.\d+|^sq$|^m[m2]?$|^\(?typ\.?\)?$/i;      // was /…|\.\d|…/: it threw D1.2 away with the heights
```

It takes such words **away**, and what is left is the code: "WL2 300AFFL" and "WL2 @ 300 AFFL" are a WL2.

**As built** (`alike-pair.js`): instead of the smallest cost first, step 4 pairs one to one with as few as possible left over, because the smallest cost first leaves chains of lights each with its neighbour's code. The usual place also comes from votes over the whole sheet, for drawings where codes and symbols were not drawn one after the other; leaders do not vote. A word that stands nearer to something else of its own is not taken, and a grey line is no leader. If a D1 and a D2 are both possible, only one of the two places is a question, so that "All yes" stays at or below `written`. Two of the same shape that touch share the codes beside them; more than two are one question as well, with **No** beside **One** and **Three**. A list is a legend if LEGEND, SYMBOLS or SCHEDULE stands above it, or if it has three rows and hardly a code twice; with less than that it is asked, because one light of the legend counted as one of the plan is one too many, and the other way round one is missing. A row may be a single word (DOWNLIGHT) if there is a heading, or if codes stand in front of at least three of them. Where the block of the plan itself stands in the legend, its code is at the corner of the symbol and higher than the words of the row: it is the code of that row all the same, also one of letters only (EM), both for a symbol that is picked there and for a count that began on a plan.

What is odd about how a sheet is drawn, and what is made of it (each with a sheet of its own in `tests/alike-odd-test.mjs`):

- **A letter in a symbol is another symbol however small it is plotted** (a W of 1 point in an outlet on a sheet at half size): asked as "With something more in it". Lettering under 0.4 points is not read; that is what some BIM programs hide in a PDF.
- **A line from a light to the word of its neighbour is no leader** where both have a code right beside them: P1 and P2 side by side stay what they are, though a line of the furniture runs between them. Nor is one to the tag of a door further on, if the light has its code right beside it and nothing else is near that. Nor is a cable that comes to a light past the end of a word, if that word stands beside another light just where they all have theirs and this one has another code beside it: two lights at a slant, D4 and D2, keep their own.
- **Two lights drawn first and then their two codes:** the drawing order gives the second light the code of the first. If the first has none then, and each of the two has a code right beside it, much nearer than that, each keeps the one beside it.
- **Two codes near one light, each with its own:** EM1 a little above its light, and the D4 of the light below nearly touching it. Our code with no other symbol near it is that of our light, if what stands nearer has another symbol beside it or is nearer to another of our lights. That holds for the tapped light too, whose code is not known yet: any code is taken for its own then.
- **The usual place is not one far off** for a light that has a code right beside it: lights one under the other in even steps have the code of the next one at one and the same place, and none of them is called by it. Nor is a code further off than that which has another symbol right beside it, in the votes or after them; and a word nearly at that place is not taken if another light, or another symbol, has it closer, and this one has a code much nearer.
- **A second code is a circuit only if it is nobody else's:** a small L3 beside each strip L6, at the same place every time, has its own code; the strip is L6 and not "L3 L6".
- **The tapped light never goes without a name because of its neighbour.** A code between two lights goes to the one that has it in the usual place of that sheet; if it stands nearer to the tapped one, which would have none, it is that of the tapped one. The number is the same, and the other light is asked.
- **A circuit, a switch or a panel beside the code** (D1 C4, D1 a, 4/L2 D1) is no part of the name: the word that comes back with ever another number beside it is the type. If two words do that, it is the one in the legend, or the one most of them have; else the whole is the name and the others are asked. It is a code in one line with its circuit, too, among others that stand alone (D1 C2 beside D11 and D12): the light that was tapped is not taken for one without a code.
- DL1 and dl1, D1 and 2xD1, D1 and D1 (E) may be the same: asked, not left out. `(TYP)` is no part of a code.
- **What stands round a code is no part of it:** (D1), <D1>, "D1", D1. and D1: are a D1. D1=C4 and D1|C4 are a D1 on circuit C4.
- **Long and strange codes** are codes: one word of up to 16 letters and digits with a number in it (DL-LED-01, LED600x600, L01_A, D1&EM1), and several of them in one line (D1 DB01-L12). A light whose code is not known is counted together with every other type of its shape.
- **Drawn twice over:** the same word twice in the same place is one word; the same strokes are one symbol.
- **A code or a letter that stands in the symbol** at some of them and beside it at the others is what it is called, no part of it.
- **What is not to be seen is not counted:** what a viewport with a slanting edge or an L cuts off, and what lies wholly under a solid area painted later (not one that is glassy, blended, a pattern, or a picture).
- **Dashed or much thinner** ones, and those crossed out by two strokes of another colour, are asked.
- **A curve plotted in short strokes** is judged as a whole, whatever the length of the strokes: at 600 dots an inch the grid bends each of them at random.
- **A word that has one of the few values L1, C1, WP, EM and the like beside a code** is the circuit or a remark, not the type: with D1 L1, D2 L1 and D3 L2 the type is D1. A code with a gap in it is one code (DL 1 and DL 2 are two types). A code and a unit number (DB 3.01, DB 3.02) is the code.
- **A second code at a fixed place**, the same in several of them and another in others, belongs to the name: the others are asked. If each has another one, it is a number.
- **Every kind of dash** is a dash: D-1, D–1 and D‑1 are one type, and no other one.
- **A code in grey** is believed if nothing else is written there and most of the symbols have one. A grey word beside a black code is the plan beneath.
- **Something in another pen in the middle of the symbol** (a square round a ring, a bar through it, a letter drawn last) makes another symbol of it. Not a broken line that runs on through it, not a tile or a carpet more than 36 pt wide, and not a desk it stands on: a frame has the symbol in its middle, and is a part of the picked one only if others have the same. A short stroke is meant for the symbol if it goes through its middle, if nothing of its look is round about, or if another one has it in the same place; else it is a line of the plan.
- **Letters plotted as filled outlines** are told apart by area, edge and spread (S and H, not S and E, which are too near one another). A bar whose outline nobody closed is closed first. The stripes of a hatch are cut otherwise in every place: they are compared roughly.
- **A legend may be wide**, with its symbols on the right of the words, or the words far away: rows with a heading or with three codes and more are a legend; with less it is asked. The same symbol coming again below is a column of lights. {Tapped} in the legend, the symbol is called as its row says.
- **A list is known by what else stands in its rows** (`inList`), without a heading and wherever the words stand: codes of three kinds or more one under the other, and beside at least 8 in 10 of them words that all begin at one x. Either hardly a code twice, in rows up to 9 letters high (a legend); or the same codes again and again in rows closer than 3.5 letters (a schedule that goes room by room), six at least; a row that is no plain code (P1(down)) does not end it. A legend put together by hand, with codes up to three letters off the line, is one from eight rows on. The light drawn beside the code there is "In the legend", though it is as large as on the plan, if most rows say what the light is (DOWNLIGHT, WALL MOUNTED, REFER SCHEDULE); if they only say different places (LOBBY, STAIR), it is asked, as they may be the rooms beside a column of lights. The same word beside each (DALI, WET AREA) is no list there. Three rows of three codes that say what the lights are, with one of ours drawn in them, are too few to be sure: it is asked. Rows of words without codes are a legend only if something is drawn, in ink, or a code stands, in 6 of 10 of the other rows as well (a row can be a paragraph, with the symbol beside the middle of it): a light beside a block of notes, or beside a note of three lines with space between them, is asked, where before it went to "In the legend". Grey words of the plan beneath (a note, the names of rooms) say nothing of a light in ink: they make no question. No list: lights under one another of which the same come again; a block of notes that has rows of its own; heights (2200 AFFL).
- **B1ES is a type beside B1E, and A-D4 beside D4**, wherever it stands: before it was only believed where it stood at the usual place, and its lights were asked about as B1E without a code.
- **A plain ring (one stroke) in another colour without a code**, where most of ours have theirs, is something else: told under "Not counted", no question. With our code it is asked, and so is a sign of several strokes.
- **Small lights drawn in pairs** hang together under a tap. If the same code stands there as often as there are lights, the symbol is one of them, though there is a gap between them; with one code for the two they are one fitting.
- **A symbol of many tiny strokes, and a floor full of such strokes** (a sensor of 21 strokes of a point, a carpet of 20,000): what is in the symbol's own colour is looked for first. In another colour, where strokes like its own stand round about by the dozen, all of it has to be of one pen, one that has about as many there as the symbol. Before, such a sheet took 14 s, and the time was up before the search came to the sensors. Whenever the time is up, what was found till then is sorted out all the same: each light once.
- **"TYPE D1" with a line of words right under it** is what the light is called in full, once beside the plan: said with those "in the legend and in notes", if the others are marked D1 alone and no symbol was found for it.

What must hold after it, on the real sheets of the trial (measured by the builder, said without names): nothing that is sure is wrong; on the two lighting sheets of the second look (about 154 and 111 drawn) counted and asked together reach at least 95 in 100 of the codes written; "Yes to all" never goes above `written` there. If that is not reached, 3.3 still tells the truth, and the figures go into section 11.

---

## 4. Check a drawing set

Code: `setcheck.js` (reading, box, bar), `blockread.js` (a title block), `setrules.js` (the rules), `setlist.js` (Excel).

### 4.1 The way in

PC: Document > **Check a drawing set**. iPad and phone: menu, the same words, "Reads the title blocks and shows what does not agree: numbers used twice or missing, revisions that differ. You can save the result as an Excel file." Start page: **Check a drawing set**.

If the open drawing has more than one sheet it is read at once. Otherwise the box **Check a drawing set** says "Reads the title blocks and shows what does not agree: numbers used twice or missing, revisions that differ. You can save the result as an Excel file.", with **Choose PDFs**, **Choose a folder** (only where the browser can: Chrome, Edge and the Windows program) and **Check the open drawing**.

**A result belongs to its set.** The box always names it: "Sample set, checked today at 2:14 PM". When another drawing is in view than the one that was checked, the first button is **Check this drawing** ("E201 Lighting.pdf"). The result is gone when Redline is closed.

**Read again** reads what is there now, as the drawings are mended in CAD in between: a folder is looked through again, so that a sheet that was put beside the others is seen; PDFs that were chosen one by one are read from where they lie. Where the browser gives only copies (iPad, phone, Firefox), a copy never changes: there the button is **Choose them again**. A PDF that is gone or has another name is not called damaged: "1 PDF is no longer there.", "No longer there: E204.pdf. If it has another name now, choose the PDFs once more." If the file of the open drawing was plotted anew since it was opened, the first line says "Sample set.pdf has changed since it was opened here. This is still the one from before.", and the first button is **Open the new one**, which is then read.

### 4.2 Reading

A bar, "Reading sheet 12 of 81" or "Reading E101.pdf, 3 of 32", **Stop**. Stop, or closing the box, leaves the result from before. If pages of the open drawing are turned, added or taken out meanwhile, it begins anew. If none of the PDFs can be read, that is said above the way in: "None of these PDFs could be read. They may be damaged or need a password.", "This PDF could not be read just now. Another program may be writing it, or it has changed since it was chosen.", "These PDFs are no longer there." Files that are only in the cloud are downloaded as they are read. No browser tells which they are, so the box cannot say it first; the guide does.

### 4.3 The result, from the top

1. **What was found:** "3 things wrong or missing and 4 worth a look in 9 sheets", "3 things wrong or missing in 9 sheets", "4 things worth a look in 9 sheets", or "Nothing found in 9 sheets". The person who issues the set in an hour needs the first number. A sheet that could not be read is in neither. **"Nothing found" stands alone only if at least nine in ten sheets gave a number and nine in ten a revision, and no sheet stands under "Could not be read".** Otherwise: "Nothing found, but not everything could be read". Where something was marked as fine it was found all the same: "Nothing else found in 9 sheets, 2 things are marked as fine", or "Nothing else found, but not everything could be read. 1 thing is marked as fine."
2. **What was read**, always: "Read: 9 numbers, 9 titles, 9 revisions, 9 dates." If something is missing it says so and what follows: "Read: 7 numbers, 7 titles, no revisions, no dates. Revisions and dates could not be checked." If nothing was read: "No title blocks could be read here: they are lines or pictures, not text." and no line 1. If all of it is a report or a specification: "There are no drawings here: the pages look like those of a report." With one or two sheets that do have text: "No title block could be read here. It is lines or a picture, not text, or it has no captions: then three sheets of the set are needed to tell what is what."
   Where the sheets are at several revisions, one revision has several dates or the sheets several sizes, **and no finding says so**, a line more: "Revisions: C on 6 sheets, B on E104 and E105.", "Dates of revision C: 9 Oct 2026 on 8 sheets, 2 Oct 2026 on E104." and "Paper: A1 on 8 sheets, A0 on E102." It is no finding, as it may be meant, but "Nothing found" alone would sound as if they were all alike.
3. **The drawing list**, always: "Drawing list on E001: 12 drawings.", over two sheets "Drawing list on E001 and E002: 24 drawings.", with more sheets that are not in it than would be findings "Drawing list on E001: 4 drawings. 5 sheets here are not in it.", or "No drawing list found: only gaps in the numbering can be noticed, not sheets missing at the end or a whole series."
4. **Excel file**, **Read again**, **Choose other PDFs**, **Choose a folder**.
5. **Wrong or missing**: what has to be mended before the issue. It begins in the first screen, whatever else there is.
6. **A title block seen for the first time** (4.4), **Worth a look**, **Could not be read**, **Marked as fine: 2** (folded).
7. Grey notes: "Set.pdf holds the same 24 sheets again, so it was not checked.", where it alone has a sheet "…, so only E109 was checked in it." · "Could not be read: E104.pdf. It may be damaged or need a password." · "Could not be read just now: E103.pdf. Another program may be writing it, or it has changed since it was chosen." (such a drawing is not called missing: its PDF is there) · "The scale was not checked in Set.pdf, as it is larger than 12 MB. Open that PDF and check it by itself." · "Not drawings, left out: …" · "Folders that were not looked into: …" · "3 sheets without a revision that could be read." · "Not read from the title block of E101, as you said: title.", **Read it again** · always last: "This helps before you issue. It does not replace your own check. It reads drawings plotted from CAD, not scans."
8. **Sheets**: PC a table with Sheet, Title, Rev, Date, Status, Scale, Size, Page or File; iPad and phone a list with two lines each. A triangle marks sheets with a finding, a small bookmark or paper sign a value that did not come out of the block. A {tap} goes to the sheet.

**A finding:** bold what, under it why, then a button for each sheet ("E203 p. 7"), six at most and "+ 12". **Title block** opens up to three blocks side by side in the list. **Mark as fine** moves it under "Marked as fine"; there it is **Look at it again**.

**On the drawing:** a {tap} on a sheet closes the box, goes there and shows its title block large. A bar at the bottom: the finding, why, **Next sheet (2 of 2)** (only where it has more than one; the number is that of the sheet it goes to), **Mark as fine** (and on to the next finding), **Next**, **Back to the list**, a cross. On the phone the four do not fit in one row like this: there it is **Fine** and **List**, read out as "Mark as fine" and "Back to the list". With many PDFs the sheet's PDF opens in a tab; the next one takes the place of that tab if nothing was changed in it, so that a folder does not leave ninety tabs. A PDF that was only looked at this way is not kept on the device either, unless it was there before or something was changed in it. The drawing that was open keeps its tab and its undo, as with every change of tab. The bar leaves a panel beside the drawing as it is, and goes when the set is read again. A PDF that was plotted anew since it was read: "E104.pdf has changed since it was checked", **Read again**.

### 4.4 A title block seen for the first time

One card for each design of block that was not seen before, at most three at a time: the picture of the block, and beside it "**Did Redline read this title block correctly?** Number E101 · Title Ground floor lighting · Revision C · Date 9 Oct 2026", **Yes** / **Something is wrong**. The second says "Tick what was read wrong. Redline will not read it from this kind of title block again." and shows Number, Title, Revision, Date to tick, with **Leave out** and **Back**. Findings and list do not wait for the answer. Answers are kept by the design of the block, for all sets. A design that was answered is not asked about again.

### 4.5 The findings

Level W = "Wrong or missing", L = "Worth a look". **A finding that rests on a value from a bookmark or a file name is never W**, and says "from the bookmark" or "from the file name" beside the value.

| Kind | Words | Level |
|---|---|---|
| twice | "E203 is there twice" / "The titles differ: …" or "Same title, revisions B and C. An older one may have been left in."; where no title was read "Revisions B and C. Their titles could not be read.", and where one was not "The titles: “…” and one that could not be read." | W |
| copy of a sheet | one grey note, not a finding: "In two files, the same sheet: E203 in A.pdf and B.pdf." When number, title and revision are the same | – |
| number | "E1O3 has a letter O where the others have a zero" / "It should be E103, like E101 and E102." · "E-103 is not written like the other numbers" / "The others are E101 and E102: this one would be E103."; several at once are one finding. The next rules take it for what it should be | W for a letter, L for a space or a dash |
| list-number | "E203 is E204 in the drawing list" / "Both are “…”. The list is on E001." or, where the titles are only much alike, "It is “…”, and there “…”." · of several "E114 and E115 have other numbers in the drawing list" / "E114 is E104 there and E115 is E105, by their titles. The list is on E001." | W |
| absent | "E103 is not in the set" / "The drawing list on E001 has it: “…”." · of two or three "E103 and E108 are not in the set" / "The drawing list on E001 has them: “…” and “…”.", of more "8 drawings of the list are not in the set" with their numbers. A number that stands in a file name or a bookmark whose block could not be read is there | W; L if there are sheets without a number, and with as many of them as are missing once for all: "3 drawings of the list were not found" / "… They may be there: 4 sheets have no number that could be read." |
| unlisted | "E202 is not in the drawing list", "E202 and E203 are not in the drawing list" | W |
| name | "E104 in the title block, E105 in the file name" · of several "E104 and E105 have other numbers in their file names" / "E104 is in “E105.pdf” and E105 in “E104.pdf”." | W |
| name-rev | "E101: revision C in the title block, B in the file name", "E101 and E102: revision C in the title block, B in the file names" | W |
| table | "E104: revision B in the title block, C in the revision table" / "The last line of the table is C of 9 Oct 2026. The title block was not brought up to date." or "The table ends with B. The line for C was left out.", also where several rows are missing; "… is not there" where the other sheets do not bear it out | W; L for the last |
| placeholder | "E104: the date of revision C is not filled in" / "The table says XX.XX.2026." | W |
| dates | "E104: revision C is dated before revision B" / "The revision table says 9 Oct 2025 for C and 26 Sep 2026 for B." · "E104: revision C is dated 26 Sep 2026, the others 9 Oct 2026" / "26 Sep 2026 is the date of revision B as well. 8 sheets have 9 Oct 2026 for C." · "E104: 26 Sep 2026 in the title block, 9 Oct 2026 in the revision table" | L |
| list-rev | "E202: revision B, the drawing list says C"; if most differ, once: "The drawing list has other revisions for 24 sheets" / "On E001 they are at C, the sheets at D." | W; L for the one |
| set at another revision | "Set.pdf has one sheet at another revision" | L |
| gap | "E103 is not there" / "The numbers go from E102 to E104.", with sheets that have no number "One sheet has no number to read, it may be there." (several missing: "they may be there") | L |
| rev | "E104 is at revision B, the others at C" / "8 sheets of this set are at C. Its date is 2 Sep 2026, theirs 9 Oct 2026.", "E102 and E105 are at revision B, the others at C" / "… Their date is 2 Sep 2026, that of the others 9 Oct 2026." Not of a sheet that is new in this issue (one line in its table, with the date of the others), and not once more what the table, the list or the file name says of it already | L |
| same-title | "E201 and E202 have the same title" / "“Ground floor lighting”. One may have been copied and not changed." For neighbours only if the title is more than general words (elevations, sections, schedules, details, notes, legend); for two of one trade that do not follow each other always. Not where three or more have it, or where the list has them so | L |
| stamp | "E202: marked Preliminary, but the last line of the revision table says For construction" / "It says “For construction”." | L |
| status | "E105 is marked For tender" / "The other 8 are marked For construction." | L |
| name-title, list-title | "E101: the file name says Level 1, the title Level 2" · "E203 has another title in the drawing list" | L |
| another project | once for all: "4 sheets belong to another project: 12 Sample Street" with their buttons. They are then checked on their own, and the other rules do not mix them with the rest | L |
| scale | "E102: the title block says 1:100, the PDF is drawn at 1:50" / "No view there is drawn at the printed scale." | L |
| paper | "9 sheets: made for A1, the page is A3" / "The scale in the title block does not hold on this page.", not where the block gives a scale for each of two sizes ("1:100 @ A1, 1:200 @ A3") and the page is one of them · "E104 is on A3, the others are on A1" / "The title block has shrunk or grown with it, so the whole sheet was printed to another size and its scale does not hold." | L |
| part | "Only part of the set is here: 4 of 12 drawings" | L |
| empty | "E104: no title in the title block" / "It is empty there or could not be read.", the same for number, revision, date and status, where at least four in five of the others have it | L |
| nonumber, unread | "1 sheet without a number" · "3 sheets without a title block to read" / "There is no text there: a cover, or the block is drawn as lines or is a picture." It says what the check cannot do and nothing against the set: not counted in the first line. "Without a number" is not said where no sheet of the set has one | "Could not be read" |

Reading, what changes against the trial:

- Rows of a revision table with a date that is not one yet (XX.XX.XXXX, XX/XX/26, 00/00/0000, TBC) are rows. Until then a table with such a last row was read as ending one row earlier: false "revision C in the block, B in the table".
- The date shown is that of the revision shown. If the row of that revision has none, the date stays empty.
- Titles such as "SHT 2 OF 7", "SHEET 2" or the line of a design record are not titles; the field stays empty.
- Three more kinds of block, each with a made-up example in the tests: the caption **under** its value; no captions at all (place and size learnt from the other sheets); a strip at the right edge with a table of mark and date above the block.
- "Fine" is remembered with the revision and title that were there (`id` = kind, sheet numbers, what differs, and the revision and title of each sheet). "What differs" is both sides: the revision of the others, of the list, of the file name. A later fault on the same sheet is a new finding.
- "-" in the revision field is a revision, the one before A: the sheet that was left there is found, by the others, its table, the list and its file name. "n/a" is not held against table, list and file name, as some offices always have it there.
- The last row of a revision table is the last by name where the names follow each other (A, B, C), else the latest by date. A date typed wrong is said (kind dates) and does not make the title block wrong.
- A drawing list may go on on another sheet: both are one list. A second copy of the same list is not read as well. One in several columns is read in each, with the heads over it. "SPARE" and "NOT USED" in it are no missing drawings.
- One cause is one finding: from two sheets on, the same fault is said once with the buttons of all of them, up to three by their numbers ("E101, E102 and E104"), more as "8 sheets". What the table says is not said once more by the list, and what either says not by the others in the set.
- A paper size is no number ("A3" in a bookmark or a file name), nor is the job number that all file names begin with: then what comes next in them counts. Where not one number was read out of a block, the bookmarks give none either: they number the chapters.
- Pages of sentences are a report: three lines or more as long as a sentence with a third of all letters on the page, standing up or lying on A4. So are the pages between them that are pictures, and the framed first page of a specification. A sheet of general notes has a title block and stays one.
- Text whose font has names for a part of its letters only is read all the same: the others come as their place in the font, 29 less than the letter. On paper nothing can be seen of that.
- DETAILS, NOTES or LEGEND alone in the field of the title are the title, not a caption. A caption may lie in the box of a large title below it.
- A table with a number and a description but no date anywhere is a list of symbols or notes, not of revisions. "08 / 08" is a sheet count.
- A plan used as background brings its own title block. Only captions that stand in one place on at least four in five of the sheets are those of the drawing.
- A revision in the middle or at the end of a file name ("E103-B-GROUND FLOOR", "E103 GROUND FLOOR B") counts only if at least three of the other files bear it out, and seven in ten: else it is a wing or a level.

### 4.6 The Excel file

"Sample set - drawing set check.xlsx". "Drawing list" is only the one printed on a sheet of the set.

- **Drawings**: Sheet, Title, Revision, Date (real dates), Last issue, Status, Scale, Size, File, Page, **Read from** ("Title block", "Bookmark", "File name", several with commas for number, title, revision), To look at (in words). Filter on; prints on the width of a page with the head on each; sheets with a finding amber.
- **Summary**: set, project, number, date of the check, how many sheets, **the first line of the box**, what was read and what could not be checked, the sentence about the drawing list, which revisions and dates are not alike, every finding with why under the same headings as in the box, drawings of the list that are not there, what was marked as fine, notes.
- **Issues**: sheets down, issue dates across, the revision letter in the cell. Only if half the sheets have dated tables.

---

## 5. Replies, and review stamps

Code: `talk.js` (rules), `replies.js` (panel), `foreign.js`, `foreign-write.js` (reading and writing); `review-stamp.js`, `stampspot.js`.

### 5.1 The Replies panel

Panel `replies`, in the strip after Find: PC icon with tooltip, iPad "Replies".

**Opening it.** Picked markup: **Reply** in the bar (or **2 replies**, or **History**); right-click or hold > **Reply**; the strip; the table's Replies cell. iPad upright: status button, then Reply in the small list. Phone: the status button opens the panel from below, and the markup is moved up so that it can be seen above it. The panel follows whatever is picked.

**A markup is picked**, from the top:

1. **9 to answer** and **Next one**.
2. The markup: kind, who, when, its words.
3. What was said, oldest first, statuses in between ("● Completed"). A reply to a reply says "to A. Colleague: …" over it. Your own have **Change** and **Delete** under them; "Reply deleted. Undo brings it back." One that was changed says "changed".
4. **Write a reply**, a box that grows; **Reply**; **Status** with its list (No status, Accepted, Rejected, Cancelled, Completed; for a pin Open, Fixed, Not accepted); "As **M. Tester**" with **Change**. Ctrl+Enter does what **Reply** does.
   On the phone also **Put it back as it was in the file** (0.6), because the bar has no room for it.
5. Grey: "Your reply goes into the PDF when you save it. Send them that PDF so that they see it."

**Nothing picked:** "1 reply not finished" (2.4); "Is this you?" (2.1); **To answer 9** | **With replies 3**, a row for each; "{Tap} a markup on the drawing to read what was said about it, or to reply."

**Next one**, Markup > **Next one to answer**, Alt+N: to the next, across sheets; at the only one "This is the last one to answer", after it "Nothing left to answer".

**Whose turn.** Yours if the last words are somebody else's and no status came after; or if somebody else made a remark that has no reply and no status. A remark is a callout, a Cloud+, a note, or a text box with a question mark or at least three words. Boxes like C1, 2/GPO, 600 AFFL are the design itself. "Somebody else" is everybody who is not in 2.1.

**Locked in Revu.** Markups that are locked are part of the page here. If they have replies they stand in the overview with a lock; the panel shows the conversation and "Locked in Revu: you cannot reply to it here. Unlock it in Revu, or put a callout beside it." It is called what the same kind is called elsewhere here: Box, not Rectangle.

**Drawings kept on the device since before 0.8:** their replies can be read, not changed, until the PDF is opened again.

### 5.2 Export

In the box Export, under **Flattened**: "3 replies are not in a flattened copy." Under **Editable**: nothing if all is in. A trade's list never has replies.

Pulling out sheets asks about replies that are not finished, as Export does, if one of them is on a sheet that is pulled out. What it hands over says of files that are attached to the drawing that they are in it too, by name: "1 page, with its markups still editable. A file attached to the drawing is in it too: quote.xlsx."

**Seen in Revu 21.11 on 24 Dec 2026** (12.1): Revu lists them under the markup they answer. README, first-use text and release notes may say so.

### 5.3 Review stamps

**Box "Review stamps"** (PC Markup > **Review stamps**; touch the menu or Symbols > **Review stamps**): "M. Tester, Example Engineers. It gets the date of the day you place it." (the second sentence only where the stamp picked has a date) Six tiles: REVIEWED, REVIEWED WITH COMMENTS, REVISE AND RESUBMIT, APPROVED FOR CONSTRUCTION, NOT APPROVED, FOR INFORMATION ONLY; and **New stamp**. Buttons **Place it**, **Put on all 8 sheets** (of two: **Put on both sheets**, and so below), **Change the stamp** (on the phone **Change**, so that the three stand in one row; read out in full).

- First time: **Your name and firm** (2.1), **Done**. If the design has a job number or a revision and the drawing none yet: **Job and revision**, or **Which job**, **Which revision** where only one of them is missing. Job number: with recent jobs (2.2).
- **Change the stamp** / **New stamp**: the stamp as it will look, always in view; **What it says**, seven colours, ticks **Name, Date, Firm, Job number, Revision, Drawn signature**, the values, **Words under it**; **Save / Cancel / Remove**.
- **Place it**: {tap} the sheet. Then the tool goes back to Select with the stamp picked.
- **Put on all 8 sheets**: "Looking for a clear place: sheet 3 of 8", Stop. Then "On 8 sheets, moved aside on E106", or the box "There was no clear place on E106. The stamp lies over something there." One step of Undo.
- **Asked once more** if the stamp has a signature or says approved: **"Put APPROVED FOR CONSTRUCTION on 8 sheets?"**, "With your signature, M. Tester, 24 Dec 2026.", **Put on all 8 sheets** / **Only on this sheet** / **Cancel**.
- One that is placed: bar with **Change the stamp** and **Put on all 8 sheets**; if it belongs to several, **On 8 sheets**: **Change the stamp**, **Take off all 8 sheets**. Changing says "Placed 24 Dec 2026. The date stays." and has **Save on all 8 sheets / Only this one / Cancel** (on the phone **Save on all 8**, for one row; read out in full).

**Where it goes** (`stampspot.js`): near a corner, at a place that is clear on most sheets, never on the title block if it can be helped; on a sheet where that is not clear, the nearest clear place. A stamp placed by hand keeps its place on the other sheets unless it would hide something there. Places are measured in the size of the sheet, so A1 and A3 in one set look the same. Size 200 x 88 pt, with signature and words up to 150 high.

---

## 6. Defects

Code: `trades.js` (rules), `defects.js` (box, bar, panel, filter), `trade-lists.js` (the files), `send-lists.js` (choosing and sending), `pin-columns.js` (Revu's columns).

### 6.1 A new pin

{Tap} the place with the Pin tool. The box opens with the cursor in the note.

- **Title: "Pin 5, Electrical"**, in the size of a heading; without a trade "Pin 5". The trade carried over from the pin before must be seen without looking for it, because it decides who gets the defect.
- Note, with the **camera button inside the note's row**, so that it stays above the keyboard. Photos under it.
- Chips: **Electrical, Communications, Security, Fire, Mechanical, Hydraulic, Lift, Builder, Ceilings, Painter, Other**; then **Due** with the day in words and **No date, 3 days, 7 days, 14 days, Pick a date**. {Tap} the chip that is on: none.
- **Status**, then **Delete** and **Done** at the foot, always in view.

A new pin has the trade and the date of the one before; "7 days" is counted from the day the pin is made. A picked date is used until it has gone by. The very first pin has neither. What is chosen on a **new** pin, or in the bar with no pin picked, is for the next ones; putting an older pin right changes only that pin. "Other": **Name of the trade**, **Add**; from then on it is in the list.

**The Pin tool stays in the hand** after Done until another tool or Esc: the next {tap} is the next pin. (0.7 went back to Select. Twenty mixed pins: 97 taps then, about 57 now.) `prefs.tools.pin.stay` is on; "Put the tool down after each pin" in the bar's "More options" turns it off, and so does the padlock beside the name, which is the same switch (the phone has only the line). A {tap} on a pin that is there, and not faded, opens that pin; the tool stays in the hand. The prompt: "{Tap} where the defect is. The tool stays on. {Tap} a pin to open it.", without the second sentence where it does not stay. In the box of a pin: "Notes, status and photos go into the site report and the lists for the trades. Photos are also added as pages at the back of the exported PDF."

**The bar of a picked pin** says which one it is, "Pin 21", and of a colleague's "Pin 21 · A. Colleague". On the phone the number is never cut: where there is no room for all (Not accepted, or a narrow phone), the colour, then **Copy**, then **Reply** go behind "More options".

### 6.2 The panel "Defects"

Panel `defects`, in the strip after Measurements, PC and iPad; in the phone's menu "Defects", "25 to do, 7 overdue. Send each trade its own list.", with all of them fixed "Nothing to do."; PC menu Markup > **Defects**. Without a pin: "No pins on this drawing yet. Take the Pin tool and {tap} where the defect is. Each pin on the drawing is one defect."

From the top:

1. **All trades** (a list: "All trades 25 to do", "Electrical 7 to do", "No trade 2 to do"); **Tick several**.
2. Four counts that filter: **All 30, To do 25, Overdue 7, Fixed 5**.
3. **Since your visit on 18 Dec** (a list with the days of earlier visits), with **Fixed 3, New 4, To do on 18 Dec 20**. Not on a first visit. The panels at the side have room for "Since 18 Dec" only; the name for a screen reader is the long one.
4. **2 Not accepted**, if there are any.
5. The pins, sheet by sheet. A row: the number in the colour of its status, the first line of the note, "E101 · Electrical · 3 days late". On the iPad the trade is never cut: it takes the second line first and the sheet gives way. {Tap}: the drawing goes there. The tick at the end: fixed; once more: open again. A row that no longer fits the filter stays until the filter is chosen again. If there is none: "No pins match."
6. **Per trade, before anything is sent**: "To do: Electrical 7, Fire 4, Mechanical 6, no trade 2", or "Nothing to do."
7. **Lists for the trades**.

**Tick several**: boxes before the rows, "4 ticked", **All 30 / None**, then **Trade, Due, Status**. After it "4 pins: 7 Jan 2027". The lasso and the bar do the same. One step of Undo.

### 6.3 On the drawing

A filter fades the other pins (2.9). It is not kept: a drawing opens with all pins.

### 6.4 Lists for the trades

From the panel, and in Export: **Lists for the trades**, "One PDF, Word or Excel file for each trade, with only its own defects. The drawing itself is the same for all."

**The box**

- "One file for each trade, with only its own defects. The drawing itself is the same for all." The second sentence only where the sheets go along.
- A row for each trade that has something: tick; "7 to do, 2 overdue, last list 18 Dec, 3 new since"; a button with the firm, or **Add firm**: Firm, Contact, Email, Phone (kept with the job, 2.2).
- No row: "There is nothing to send yet. Give your pins a trade: {tap} a pin, or use Tick several in Defects.", or, if they have one, "There is nothing to send. Every pin with a trade is fixed."
- "2 pins have no trade and go to nobody." with **Show them**.
- **PDF | Word | Excel**.
- PDF: **Drawing: Whole sheets | Pictures of the sheets | None**. "Whole sheets" = the real sheets, sharp when zoomed. "Pictures of the sheets" = one picture of each sheet. A picture of each place is in the list in all three. Word: **Pictures of the sheets | None**. Kept as chosen. On the phone "Drawing" stands above the three.
- **"This drawing has 46 comments from others."** tick **Show them in the lists**, off. Only if there are any. Off means: not on the sheets, not in the pictures.
- **"Show my other markups"**, off. Only if there are any.
- Site and job number with **Change** (recent jobs): "12 Sample Street, 2411"; a number alone is "Job 2411".
- **Make 6 lists**.

While it works: "Drawing sheet 2 of 6", "Fire: list 3 of 6", Stop.

**"6 lists are ready"**: a row each with the trade, how many, the size and the address, and

- iPad and phone **Share, Save, Copy address**; PC **Share, Save, Mail** (a prepared mail with the list in it, `.eml`; opens as a draft in the classic Outlook).
- Over 10 MB: "20.8 MB, large for mail." with **Make it smaller**: the same list again with pictures of the sheets; the row then shows the new size and **Back to full quality**.
- Below, iPad: **Share all 6 together**, "Shared together, all of them go to the same person." Of two: **Share both together**, "Shared together, both go to the same person." PC: **Save all in a folder**, else **Save all**.

**Handed over.** Sharing that went through: "Sent 24 Dec" with **Mark as not sent**, which takes it back. Save, Mail and Save all: "Saved, not sent yet" with **Mark as sent**. Only "sent" moves the day from which the next list counts what is new and what was fixed. The state of each row is kept with the drawing, and the same rows stand in the box the next time.

### 6.5 What the trade gets

File name `NH-104 Electrical defects 24 Dec 2026 - <drawing>.pdf`.

1. Head: site, job, drawing, for, from, date, logo. **From** has your name, firm, phone and e-mail (2.1).
2. "7 defects to fix: 2 overdue, 1 not accepted, 3 new since the list of 18 Dec 2026."
3. If its numbers have gaps: "The numbers are those of the whole drawing, so some are missing here."
4. Each defect: picture of the place with the pin, number, note, sheet, "New on this list", due with the days overdue in red, "Looked at again on 18 Dec 2026: not accepted", photos, and a line **"Done: ________  Date: ________"**.
5. "Fixed since the list of 18 Dec 2026": number, what, sheet, day.
6. **"No longer on your list: 1, 2."** For pins that were on the last list and since went to another trade, lost their trade or were deleted. Without saying where they went.
7. The sheets. {Tap} a picture: its place on the sheet; {tap} the pin: back to the list.

Never in it: other trades' pins, notes, photos or firms; replies; comments from the file unless ticked; layers, bookmarks or attachments of the drawing that speak of others. A layer that was switched off in Redline is off on their sheets, and nothing of it is in the file; one that was switched on is there: they get what is on the screen.

Word has the same without the sheets' vector drawing (a picture of each if chosen); Excel has the rows only, "Excel has no pictures in it."

### 6.6 Size and memory

Sheets are drawn **one after the other**: draw, cut out the pictures for all trades, let the page go (`viewer.letGo`, canvas to 1 x 1), then the next. Never two sheets' steps at once. A canvas has at most 15 million dots, on touch 8 million. The trial kept them all and peaked at 6.5 GB on four dense sheets; what is allowed is in the plan.

---

## 7. Two sheets side by side

Code: `split.js`. PC and iPad. Not on the phone; a window made as narrow as a phone puts it away and brings it back.

### 7.1 Making it

- Button **Two sheets side by side** after the + of the tab row, tinted while it is on. Where the window is upright, so on an upright iPad, its name is **Two sheets**, in the menus and in the list of keys as well: one is above the other there. PC also View (with a check mark) and Ctrl+2. iPad also in the menu: "The plan beside its schedule, two levels, or two drawings."
- What comes beside: the sheet looked at before, else the next one. It is the second half, and it is in hand, because the next thing is to choose its sheet.
- A sheet in the Sheets panel, right-click or hold, a drawing in Files and a **tab**: **Open on the other side**, whether two are up already or not. The sheet on the other side is framed in the list and says "(other side)".
- Side by side; one above the other on an upright iPad.
- **iPad: once a sheet is picked for a half, the Sheets panel closes.** With it open each half is only 346 px wide.

### 7.2 Using it

- One half is in hand. Its heading is tinted (`--lit`), the other's plain. Heading: sheet number, name, "2 of 6".
- **Two different drawings: what differs in their names comes first and is never cut.** "rev C · 2024-117 Ground floor lighting" and "rev D · 2024-117 Ground floor lighting", the common part grey behind it. A dot in the heading of whichever has unsaved changes, the one not in hand included, and the OneDrive mark of 8.5.
- **PC:** a press in the other half takes it and already draws, picks or moves. The wheel zooms the half under the pointer without taking it.
- **iPad with a Pencil:** the Pencil as the mouse; fingers move and pinch the half they are on without taking it, a short tap takes it. **"Finger draws", or before a Pencil was seen:** a finger as the mouse.
- Two fingers, one on each half: only the first one draws.
- Ctrl+1 **Go to the other side**; not while an export is being made.
- Name in a heading, **Choose the sheet for this side**: takes the half and opens Sheets.
- The link in the first heading, **Move together**: corner on corner; sheets of another size as far across. Right-click or hold on it, or View: **Move together: same place on both sheets** / **Move together: keep them as they are now**. Two drawings that move together are leafed together, by sheet number, else as many sheets on.
- **Swap sides**, **Close this side** (on each). The bar between: drag, double click for halves, arrow keys; at least 20 % for each. Ctrl+Shift+2 or the button: one sheet again, the one in hand.
- With something picked: **Copy to the other side** (bar, Edit). Same place, or the place that goes with it. The other side is then in hand with the copy picked.

### 7.3 What belongs to which half

| | |
|---|---|
| Panels, bars, status bar, scale, prompts, snaps, magnifier | the half in hand. Changing over keeps the lines read for the snaps of both |
| Undo | the drawing: with one drawing on both sides there is one |
| Markups table, Defects, Replies | the drawing in hand |
| Tabs | a drawing is one tab. The lit tab is the drawing in hand; the other half's tab has the plain tint and says "(other side)". Closing that tab closes the half. {Tap} on it takes that half, it does not open it again |
| Overlay | the half it was laid on; its bar shows when that half is in hand |
| Fading of pins (2.9) | the drawing: both halves if both show it. Taking a half with another drawing takes it off |
| Dark drawing | both, always |
| Layers | the drawing: both halves if both show it |
| Find | the half in hand; results stay when the other half shows another sheet of the same drawing |
| Links | open in the half in hand; Back belongs to the drawing |
| Count a symbol | the drawing in hand (3.2) |
| OneDrive question ("changed by somebody else") | waits until that half is taken; until then the mark in its heading |

### 7.4 Undo that nobody sees

As 2.11: with a sheet on each side, a step on a third sheet says "Undone on E501" and **Show**.

### 7.5 The turning of a sheet belongs to the half that asked for it

Turning a sheet takes time, and in that time the other half can be taken. Whoever asked keeps the job: the page's size, scale and markups go into **that** half, also when it is no longer in hand. In the trial they went to whichever was in hand: a sheet with none of its markups, or with the other sheet's size (1191 x 842 for a sheet of 2384 x 1684).

### 7.6 Memory

- The rule of 0.7 for one sheet, applied to two: if one of the two weighs 250 MB or less, both keep their drawing steps; if both are heavier, only the one read last. Room is made before a sheet is read.
- **On touch, two heavy sheets: the half not in hand is a picture.** Its steps are let go and are not read again until it is taken. It can be moved and zoomed as a picture; zoomed in, it is coarse, with the line "Still picture. Tap to work on it." at its foot. When taken it is read again: 2.4 to 6.3 s on the PC for the heaviest drawings of the trial. `STILL_ON_TOUCH` in `split.js` is the one switch; the test on the real iPad (12.2) says whether it may be turned off.
- **After a crash** (2.12): one sheet, and the box "Two sheets again?", "Redline stopped while two sheets were open. They may be too much for this iPad together.", **One sheet** / **Two sheets again**. The choice "One sheet" also clears `prefs.split.on`.
- The side by side comes back after an ordinary restart.

---

## 8. OneDrive (0.8.1)

Code: `cloud.js`, `cloud-auth.js`, `cloud-files.js`, `cloud-merge.js`, `cloud-ui.js`. Only after the gate (8.1). Not in the Windows program (`app.desktop`): Save goes into the synchronised folder there.

### 8.1 First: the hour with the try page

A page of its own, `try/index.html` with one script, that does nothing but the tests below and writes down what came back. It has two fields for the IDs, keeps them only while it is open or in storage of its own (`redline.try`), loads nothing from anywhere, and is taken off the site afterwards. On the PC it runs at `http://localhost:5173/try/`; for the iPad it has to stand under the address of the app, because the way back from Microsoft is tied to the address, and it has a manifest of its own so that it can be put on the home screen like Redline. **The offline copy of Redline answers for every address below its own**, with Redline: `sw.js` has to let `/try/` through, and a version that does so has to be live before the try page can be opened on a device that has Redline.

| Test | What is done | What it decides |
|---|---|---|
| T1 | sign in from the page on the home screen, come back | whether it can be done on the iPad at all |
| T2 | is Files.ReadWrite granted without an administrator; what is asked the next day | whether IT has to be asked |
| T3 | send 1, 20 and 100 MB in one piece: `PUT …/content` with the token, once with `If-Match`; with a wrong tag | the simple way; whether it refuses to replace a changed file. Its page says 250 MB and nothing about `If-Match`. The notice of 8 October 2026 does not name it among the calls that change |
| T4 | fetch with the Graph token, three ways in this order: `GET /me/drive/items/{id}/contentStream` (v1.0, then beta); Graph's `/content`; SharePoint's address with a token for SharePoint. Microsoft's notice says `contentStream` gives the bytes itself, without a redirect or a ready-made address, and does not change on 1 April 2027; it does not say whether a web page may call it, and readers under the notice say it was still in beta in December 2026. `/content` answers with a redirect until that day, which a browser refuses for a request with a token; from that day it gives the bytes itself | fetching after 1 April 2027. If `contentStream` answers, no second permission is needed for fetching |
| T5 | an upload session whose pieces carry a token, first Graph's, then one for SharePoint, as Microsoft's notice describes | large files after 1 April 2027; which second permission it takes |
| T6 | an upload session with `deferCommit`: send all, change the file on the PC, look at the tag, commit | whether the last gap can be closed |
| T7 | the file is open in Revu on the PC while the iPad sends | what the PC does then |
| T8 | is the fingerprint of the file the same a minute later | whether SharePoint rewrites PDFs |

| T1 | T4 | Sending | Built |
|---|---|---|---|
| no | – | – | not built. The person is told; Export, Save to Files stays. Asked again when iOS changes |
| yes | no | – | not built: it would stop on 1 April 2027 |
| yes | yes | T3 with If-Match | one piece, up to 250 MB; larger ones through T5 if it works, else Export |
| yes | yes | T3 without If-Match | one piece; the tag is looked at right before and right after; 8.6 tells the gap |
| yes | yes | only T5 | pieces with a token; with T6 if it works |

Only then is the text for IT (8.9) made final, once, with the permissions the tests have shown.

### 8.2 Set-up, once per device

Settings, **OneDrive**: "Open drawings from your OneDrive and save back into the same file. Needs a registration with Microsoft first." **Set up OneDrive**.

Box **Set up OneDrive**: "Redline signs in to Microsoft with a registration of your own. Its two IDs are kept on this device only." Fields **Application (client) ID** ("Or paste the link from your other device here: it fills in both.") and **Directory (tenant) ID**. "After that, a drawing you open from OneDrive is saved back to your OneDrive, and to nowhere else. All others stay on this device as before." **Connect and sign in** (grey until both are IDs), **Cancel**. Then Microsoft's page, then back: "Signed in as Sam Test", Files open at OneDrive.

Second device: Settings, **Link for my other devices**. On the iPad the link must be pasted into the box **inside the installed app**: a link that is tapped opens Safari, which has a storage of its own. An offered link is shown for confirmation, never taken silently.

Afterwards Settings say "Signed in as Sam Test. Microsoft asks again after a day." with **Sign out**, **Link for my other devices**, **Remove the set-up**. The last line of Settings: "Drawings you open from OneDrive are saved back to your OneDrive. Everything else stays on this device."

### 8.3 Files

Two places on top, only after set-up: **On this device | OneDrive**. OneDrive: **Up one folder**, the folder's name, **Look again**, **Find in OneDrive**, folders ("3 items"), PDFs ("today at 1:27 PM by Kim Example · 42 KB"), at the foot the name and **Sign out**. The folder of last time is remembered. If the open drawing is not in OneDrive: **Save mine.pdf here**. Export has **Put it in OneDrive**: "Choose a folder there. From then on Save goes straight into that file."

A folder that is only a shortcut to one shared by somebody else is shown with a link sign and, {tapped}, says "This folder belongs to somebody else or to a team. Your administrator would have to let Redline open it."

Empty or failed: "No folders or PDFs in here." · "Nothing found. OneDrive needs a few minutes before a new file can be found." · "No connection. Drawings you opened before are under On this device."

Removing a drawing from the device: "It stays in OneDrive.", or "Your changes have not gone to OneDrive yet and will be lost."

### 8.4 Save

iPad: Save stands beside Export, only for a drawing from OneDrive. Phone: first in the bar at the top right. PC: where it is; Ctrl+S.

1. Replies not finished are asked about (2.4). "Saving…" while the PDF is built and **written down on the device, with the note that it waits**. From here on nothing can be lost by a lost connection, a flat battery or closing the app.
2. It goes up while the person goes on drawing. "Saved in OneDrive".
3. **"Already saved in OneDrive" only if what is in the drawing now is what OneDrive confirmed** (`cloud.sent`), never from `doc.dirty`.

No connection: "Saved on this iPad. It goes to OneDrive when there is a connection." Locked: "Saved on this iPad. The file is locked in OneDrive. It goes up when it is free." Busy: "Saved on this iPad. OneDrive is busy and gets it in a moment." Later, for a drawing that is not in view: "E102.pdf is in OneDrive now". Day over: **"Sign in to send it"**, "Saved on this iPad. Microsoft ends the sign-in after a day. Sign in again and it goes up.", **Sign in / Later**. Full, not allowed: boxes with their own words (`failed()` in the trial). Gone: "The file is no longer in OneDrive", **Put it back / Keep it on this iPad only / Decide later**.

**Whatever covers the screen has an end.** "Saving to OneDrive…", "Fetching…" and the like go away in every outcome, a lost connection, a deleted folder and an answer that never comes (30 s without anything moving) included, with what happened and "Your markups are still on this iPad."

What waits goes up only while Redline is open. The badge on the drawing says so.

### 8.5 How a drawing stands

Words under the name in Files, in both places; the same on Save, its tab and its heading: "saved in OneDrive" · "changes not sent" (dot) · "going up, 40%" (a line that grows) · "waiting for a connection" (arrow) · "waiting for you to sign in" · "waiting, OneDrive is busy" · "waiting, locked in OneDrive" · "waiting, OneDrive is full" · "not taken by OneDrive" · "no longer in OneDrive" · "changed in OneDrive" (amber diamond).

**Only OneDrive clears them.** Export, Share, Save as, a backup and the editable export leave them alone.

### 8.6 Changed by somebody else

Noticed when the drawing comes up, when the app comes to the front, and right before anything is replaced. "Somebody else" is a name; if it is yours: "you, on another device".

**"This drawing was changed in OneDrive"**: "Kim Example saved it today at 1:28 PM, after you opened it here. Nothing was replaced: that copy is in OneDrive, yours is on this iPad."

- **Put my markups on the newer copy.** It is fetched and what is yours is put on it, then shown, not sent: "On the newer copy now: 3 markups, 1 reply, 2 form answers, your scale for E101. Save when it looks right."
  - Markups changed on both sides: "1 markup had been changed here and in OneDrive. Both are on the sheet, one over the other. Delete the one that is wrong, then save."
  - Replies come together by their own ids: both people's stay.
  - **Everything that is not a markup** (form answers, scale, job, trades and lists handed over, overlay, replies not finished) goes along where the newer copy still has what I started from. Where both changed it, it is named, and the newer copy's stays until one says otherwise: "Different in both: “Checked by”: M. Tester here, K. Example there." **Use mine / Keep theirs**.
  - **My old copy stays on the device until the merged one has been sent**: "Your copy from before is kept until this one is in OneDrive." In Files, under the drawing: **Copy from before**.
- **Save mine as a copy beside it**: "E101 (my copy).pdf"; the drawing belongs to the copy from then on.
- **Decide later**: nothing happens; Save asks again.

No changes here, a newer one there: "There is a newer copy in OneDrive", **Open the newer copy / Not now**.

**The gap that stays**, unless T3 or T6 closes it, said in the guide: if somebody saves the same file in the same seconds, their save can be replaced; OneDrive's version history has it.

### 8.7 Signing out, a lost iPad

**Sign out of OneDrive?** First the open drawing is written down, then what waits is counted from what is stored, not from a list made earlier: "2 drawings with changes that are not in OneDrive yet stay on this iPad." "Drawings you opened stay here unless you remove them." **Sign out / Sign out and remove them / Cancel**. "Remove them" never removes one that waits; it is named.

A lost iPad (guide and Settings): "Ask your administrator to choose Revoke sessions for your account. The sign-in on the iPad ends within the hour. Drawings on it stay as they are." Not: "change your password", which is not certain to do it.

### 8.8 What the person does, once (10 to 15 minutes, an estimate)

1. Decide that Redline stays at `https://abbasalawie-art.github.io/redline/`, and that no other web page is published under that account: pages of one address share their storage, and the sign-in lies in it.
2. On the PC <https://entra.microsoft.com>, signed in with the work account. **App registrations**, **New registration**.
3. Name `Redline`. **Single tenant only**. **Register**.
4. Copy **Application (client) ID** and **Directory (tenant) ID** into a note. They are not passwords, but they do not belong in public places.
5. **Authentication**, **Add Redirect URI**, **Single-page application**: `https://abbasalawie-art.github.io/redline/`, exactly, with the slash. For the try page also `https://abbasalawie-art.github.io/redline/try/` and `http://localhost:5173/try/`; both are taken out again afterwards.
6. No secret, no certificate.

If "New registration" is missing or refused, IT has to do it: 8.9, **but not before the tests are done**, or IT is asked twice.

### 8.9 For IT (a draft: made final after the tests)

"Please register an app named Redline in our directory: single tenant, platform Single-page application, redirect address https://abbasalawie-art.github.io/redline/, no secret. Delegated Microsoft Graph permission Files.ReadWrite, with openid, profile and offline_access *[and the SharePoint permission the tests have shown, if any]*. If user consent is switched off, please grant admin consent. Send me the Application (client) ID and the Directory (tenant) ID. It reaches only the files of whoever signs in, the sign-in ends after 24 hours, and there is no server behind it. *[It does not use the pre-authenticated addresses that end on 1 April 2027.]*"

It says nothing about the page being unable to reach other addresses unless 8.10 is in and tested.

### 8.10 Safety

- Sign-in: code flow with PKCE, S256, answer in the fragment. No secret, no library.
- Sign-in data lies in `redline.cloud.session` in localStorage, not in the preferences, not in a backup, not in the PDF. It is worth at most 24 hours.
- **What the page may reach** (`index.html`): `default-src 'self'`; `connect-src 'self' blob: data: https://login.microsoftonline.com https://graph.microsoft.com https://<the one SharePoint host pattern the tests need>`; `img-src 'self' blob: data:`; `script-src 'self' 'wasm-unsafe-eval'` (PDF.js decodes JPEG 2000 and JBIG2 with it: try with a PDF that holds both); `style-src 'self' 'unsafe-inline'`; `font-src 'self' blob: data:`; `worker-src 'self' blob:`; `frame-src 'none'`; `object-src 'none'`; `base-uri 'none'`; `form-action 'none'`. In the trial only `connect-src` was there, and pictures, frames and scripts could still reach out.
- A token is given to `graph.microsoft.com` and to the one SharePoint host, and to nothing else; the address is compared, not searched for a word.
- Shown names and file names are text, never HTML.

---

## 9. What is stored where

A drawing, tray or setting of 0.7 opens unchanged: everything below may be missing. No new version of the database.

### 9.1 On a markup

```
count   alike = { by: 'redline', code: 'D1', written: 26, n: 24, open: [{ x, y, kind, page }], missed: ['E103 (a scan)'], at: '2026-12-24T…' }
                 on each sheet's count, for that sheet; `missed` on the first one. All open places, however many: their number is
                 told. Those of a sheet where nothing was counted are on the first count. If its sheet is taken out of the set,
                 they and `missed` go to the next count of that name. Also in `open` where it applies: r (how large
                 the symbol is), tag (the other code), n (how many touch), times (another size), look (other lines)
                 `part`: 'lines' or 'picture', if not all of its sheet was searched; `only`: how many sheets the drawing
                 had, if this one alone was searched
pin     trade: 'Electrical'   due: '2026-12-31'   hist: [[ms, status], …]    hist only from the second change of status, at most 20
any     talk = [ { id: 16 capitals (= /NM), by, at: ISO, text, edited },     a reply written here; `edited`: ISO, if it got other words ten minutes later or more
                 { ref: '12R', text, at }, { ref: '12R', gone: true } ]      one's own in the file: other words, taken back
stamp   rs = { title, color, firm, name, date: '2026-12-24', job, rev, note, sign: { aspect, strokes } | null, set }
any     by: 'K. Example'                                                      made in Redline by somebody else (2.1)
```

`talk` lives until the PDF is written; after that the PDF is the only copy, so that a change made in Revu counts. A copy of a markup loses `talk`, `alike` and `rs.set` (`THEIRS` in `main.js`).

### 9.2 With the drawing, in the preferences, elsewhere

```
drawing    job = { number, address, rev }
           trades = { Electrical: { last: { at, pins: [[id, number], …] }, before, saved: { at, pins } } }      plus firm, contact, email, phone while the drawing has no job
           drafts = { 'reply:<markup id>': { text, at, asked }, 'change:<markup id>:<reply>': the same, for one's own reply that is being changed }
           lockedTalk = [{ ref, page, rect, kind, by, made, text, notes }]
           cloud = { drive, id, parent, name, path, tag, hash, at, size, base, sent: { changedAt, sum }, wait, there, was }      0.8.1
prefs      author (as today)    me = { also: [], not: [], phone, email }    report.company (as today)
           jobs = [{ key, number, address, rev, at, firms: { Electrical: { firm, contact, email, phone, at } }, used }]       at most 40; `used` says only
                  which comes first, `at` when it was typed: of two copies the later one is right. A firm taken off stays as { at }
           trades = [names] or missing = the usual ones      tools.pin = { …, trade, due: { days } | { on } | null, stay }
           lists = { kind, sheets: 'sheets' | 'pictures' | 'none', others, theirs }
           reviewStamps = [{ id, title, color, firm, name, date, job, rev, sign, note }]    reviewStamp = id
           setFine = { '<project>': [finding ids] }  40 projects      setBlocks = [{ mark, ok, wrong: ['title'], at }]  60
           split = { on, at, act, together, halves: [{ id, page }, { id, page }] }
localStorage   redline.prefs: the preferences 0.7.1 knows      redline.more: me, jobs, trades, lists, reviewStamps, reviewStamp, setFine, setBlocks, split,
                  as a window of 0.7.1 that is still open writes redline.prefs whole. `app.prefs` is both together (store.js)
               redline.alive (2.12)
               redline.cloud, redline.cloud.session, redline.cloud.trip     0.8.1; never in the preferences, so never in a backup
files store    more.<drawing id>    trades, drafts, lockedTalk, cloud of a drawing that has any, a second time: 0.7.1 leaves them off when it stores the drawing again
               up:<drawing id>    the PDF that waits, as a Blob             was:<drawing id>    the copy from before (8.6)
```

**Backup and restore** take: markups with all of 9.1; `job`, `trades`, `drafts`; `me`, `jobs`, `trades`, `reviewStamps`, `setFine`, `setBlocks`. Not: `cloud.wait`, `cloud.there`, `cloud.was`, the IDs, the sign-in, `split`. A drawing that waited is marked as changed.

**Bringing markups to a new revision** (0.6) takes replies along, each under its own name and time; trade, date, status and what is known of the last lists; what is still open on a count, each place the way its sheet goes; `job` without `rev`. Review stamps stay with the revision they were put on, and the box says so.

### 9.3 In the PDF (editable export)

| | |
|---|---|
| Reply | `/Annot /Text`, `Subj (Re: ` + the subject of what is answered + `)` as Revu writes it, `F 30` (hidden: nothing on the page, in no program; Revu's own have 28 and leave it to each program not to draw them), `C [1 1 0]`, `CreationDate`, `M`, `T`, `Name /Note`, `NM`, `Contents`, `IRT` = the markup, `Rect` 18 x 20 at its lower left corner, `AP/N` a small yellow note shared by all. `IRT` of an answer to a reply = that reply. No `RT`, `Popup`: Revu writes none. No `RC`, `AP/D`, `BSIColumnData`: Revu writes them and does not need them |
| Reply made in Revu | the same with `F 28`, `RC`, `AP/D`, `BSIColumnData`. `M` is when the typing ended, some seconds after `CreationDate`: "changed" only from ten minutes on. Its yellow note is not drawn on the sheet (in 0.7: `prepare` in `revu.js`, test `reply-notes`) |
| Own reply, changed | `Contents` and `M` new, `RC` removed. Deleted: taken out; answers to it move one step up |
| Review stamp | one `/Stamp`, `Subj` = the title, `Contents` = all its words, `AP/N` lines and Helvetica, no picture |
| Pins, only if some pin has a trade or a date | catalog `/BSIAnnotColumns` with "Trade" (choice), "Due" (text), "Pin status" (choice) after any that are there; `/BSIColumnData` on each pin; the comment's second line "Electrical, due 31 Dec 2026" |
| Catalog `/RedlineInfo`, under the same condition | JSON: job, site, revision, trades with the firm's **name** and the last lists. Never contact, e-mail, phone. Only in the editable export of the whole drawing; never in a flattened copy, in pages pulled out, or in a trade's list |
| A count found by Redline with something open | `Contents`: "D1: 24. Found by Redline, 3 not checked, E103 not searched." With nothing open as today |
| Photo pages | upright, also when the page tree of the drawing turns every page (7 of 330 real files; wrong in 0.6.1 and 0.7) |

A flattened copy has the stamps, pins and counts as drawn, and none of the replies, columns or `/RedlineInfo`. What was drawn into the page or was hidden is not in the file a second time as an object: no comment made in Revu, its author, its words or the file it held; no hidden field of a form that was filled in here, no earlier answer. A form nobody typed in here stays a form. The layers, bookmarks, attached files and properties the drawing came with stay as they are.

An editable copy has nothing in it that was taken back: a comment that another program deleted and left in the file, the look of a form before its last answer, and Redline's own record (`/RedlineData`) of a markup that was changed in another program since. That markup is what the other program made of it.

With an overlay: what its own PDF does not show, on a layer that is switched off, is not in the file. Its layers are as they are on the screen.

### 9.4 What comes in

A PDF, a symbol set, a tool set or a backup may have been made by anybody. Redline takes its own records out of them only if everything in them is what it should be (`info.js`): a place is two numbers and no more than a million points out, a colour is a colour, a drawn symbol has lines with places. In a PDF a markup with a record that is not is still the annotation it is in the file. Of a symbol set what can be drawn comes in. Of a backup too, and it says what does not: "3 markups in it could not be read and were left out." A markup of a kind that is not known here, from a later Redline, is kept and not drawn. A logo is taken only as a picture, never as an address on the web. Words are shown as words, whatever is in them. If nothing can be used, a sentence says so.

---

## 10. Menus, strip, keys, settings

| New line | PC | iPad | Phone |
|---|---|---|---|
| Count a symbol | Measure > Count a symbol; right-click on the sheet | menu; Count tool | menu; Count tool |
| Check a drawing set | Document; start page | menu; start page | menu; start page |
| Replies | strip; Markup > Replies, Next one to answer | strip | menu; status button |
| Review stamps | Markup > Review stamps; Symbols | All tools: Symbols; menu | the same |
| Defects | strip; Markup | strip | menu |
| Lists for the trades | Export; Defects | the same | Export |
| Two sheets side by side, upright: Two sheets | tab row; View | tab row; menu | – |
| Open from OneDrive, Save in OneDrive (0.8.1) | Files; Save | Files; Save | Files; Save |

**Strip**, new order: Files, Sheets, Layers, Symbols, Properties, Measurements, **Defects**, Find, **Replies**, a rule, Overlay; Settings at the bottom. On an iPad lying down that is 11 buttons of 54: 594 of about 700 px. Upright 1024 high and more: fits. If the height is less than the buttons need, Overlay and Settings stay and the rest scrolls.

| Key | Does |
|---|---|
| Alt+N | Replies: next one to answer |
| Ctrl+Enter | in the reply box: add the reply |
| Ctrl+2, Ctrl+Shift+2 | two sheets, one sheet (as in Revu) |
| Ctrl+1 | the other side. The browser keeps it in an ordinary tab: it works in the installed window and in the Windows program |
| Y, N, Backspace, 1, 2 | in "Check" of a count only |
| Esc | order 35: ends "Check", then the search; before a half-drawn shape |

F1 lists them. **Settings**, new groups: **You** (2.1), **Trades** ("One on each line, in the order you want to see them."), **OneDrive** (0.8.1).

---

## 11. Limits, with their numbers

To be said in the guide in these words or shorter, and in the feature itself where it matters.

| Feature | Limit |
|---|---|
| Count | Drawings plotted from CAD, code beside the symbol: right on all sheets of that kind that were tried (113 of 113, 61 of 61, 40 of 40, …). Code further away, or a neighbour's code nearer (3.8), measured on real plans: three dense lighting sheets with the code written 154, 116 and 110 times: 146, 115 and 110 counted without a question, 8, 1 and 0 asked, whichever light is tapped (before 3.8: 96 of about 154). 16 more symbols on 15 other sheets: 3,970 codes written, 3,414 counted without a question, the rest asked (535 of them because they are drawn in another shade on two sheets). Nothing that was sure was found wrong. "Far apart" is said of a sheet with two plans on top of each other, of a schematic with two codes at each symbol, and of battens. From the tap to the number: 0.1 s on such a sheet, 0.3 s on a made-up one of 900,000 steps, 30 sheets in 2 s (PC). Scans: only places to look at. A symbol drawn differently on another sheet is not found; it is reported if it has a code. Types drawn alike with no code cannot be told apart. An enlarged view at the same scale, or the same lights on two sheets, count twice. Sheets of more than 2.5 million steps are refused; one real lighting plan had 3.6 million. A second look at 46 more sheets, drawn at random from as many files (lighting, power, fire, communications; 600 {taps}): of 132 kinds with a code 73 without any question; 1,349 codes written, 922 counted without a question, and never fewer or more than are written without the panel saying so. After what it found was mended (3.8), nothing that was sure was found wrong. Not told apart: S and E as blocky outlines; codes that are only a number (101, 102) are read as heights, and the panel says that there is no code; DL 100 and DL 150 with a gap are one kind, because the number may be a height. A third look took off every coded fitting of 13 sets from as many offices as there were (177 sheets, 172 codes): 7,616 counted as sure; of about 280 of them looked at in pictures all were the right light under the right code, but for one pair of neighbours that had changed their codes (mended) and four where the trial had tapped a piece of cable. Questions: 189 for 143 codes on 123 sheets, 1.3 a code for the whole of a set (1.65 before), 44 codes with none; about 3 a code on a set of 54 sheets, where the same ring is used for twelve types. 987 lights tapped one after the other: the same name for all but one kind (mended), the same number for all but 23, where one or two went from sure to asked. On plans made at random, with every light known: 1 mark in about 5,000 on the light next to the right one, and none missing without a word. The 54 sheets, 108,000 strokes on the fullest, are read in 24 s and then searched for one code in 1 s, for a sensor of 21 tiny strokes in 11 s (277 s before, and half of the sheets not to the end); 2 s for the slowest sheet (PC). **Where two codes stand in one narrow gap between two lights, the light can get the name of its neighbour**: that name stands at the head of the panel, and is to be looked at there |
| Set check | **Does it cry wolf?** 60 real sets drawn at random, one from each of 60 kinds, and every finding read against the words and pictures of the pages: about 20 were false, none of them plainly so under "Wrong or missing". The rules that caused them were mended. The same 60 sets now have 78 findings in 37 sets, 23 sets have none: 64 are true and useful, 14 are true but nobody would mind them (a set at A3 that was made for A1, typical details with one title), none is false. Then 54 other sets that nobody had tuned the rules to: 58 findings, 3 false, all three under "Worth a look", which is one set in eighteen; they are mended too. **Does it still find what is wrong?** Mistakes of an office put one at a time into 101 real sets (4,586 in 1,914 sheets): 88 % are said, as before the false ones were mended; for the first version of 0.8 it was 53 %. Still weakest: a sheet left out at the end of its row, 48 %, as without a drawing list nothing shows that it is missing (with one nearly all); a title copied or left empty, 82 %, as the words of the plan are read in its place; a letter O or a space in a number, 84 %, where the sheets have no captions or few others are numbered alike. What is not said stands mostly in the grey line. 300 sheets in one PDF take 1.6 s, as 300 PDFs 2.4 s (48 s before they shared one thread of pdf.js). On 2,357 real sheets the block gave the number of 2,067, the title of about 2,000, the revision of 1,673, the date of 1,689. 87 sheets, nearly each of another design, were compared by eye with pictures of their blocks by somebody who had not built it: number, title and revision are right or left empty on 85 of them. Wrong are a supplier's sheet in two languages and a survey without captions, which got the revision of a table that belongs to another drawing on it. Six made-up kinds of title block that the trial read badly (42 sheets) are read in full now, but they were looked at while the rules were mended. **With a firm never seen, up to one finding in four was wrong** in the trial; after the rules were mended on the person's own drawings, 3 of 164 were. Nothing newer is known about firms never seen: that is why each new title block is asked about once. A block drawn as lines or scanned cannot be read. An old block under a white patch is read as if it were there. No browser says which files are only in the cloud: reading a folder downloads them. A help before issuing, not a sign-off |
| Replies | Locked markups take no reply. Replies live in the copy they were written in. Not in a flattened copy |
| Review stamps | A clear place was found on 252 of 263 sheets for the plain stamp, on 223 of 263 with signature and words; where there is none the app says which. White space inside a room is "clear" as well |
| Defects | No web page can put a file into a mail to a named person: the share sheet or the prepared mail does it with one more tap. Several lists in one share go to one person. New Outlook may not open the prepared mail as a draft |
| Two sheets | Two very dense sheets may be too much for an iPad; not tested. Not on the phone |
| OneDrive | Sign in once a day, fixed by Microsoft. Only one's own OneDrive. Sends only while Redline is open. A 188 MB drawing takes about 1.1 GB of memory, with or without OneDrive |

---

## 12. What must be seen on the real things

### 12.1 In Revu, by the person (ten minutes)

`docs/design-0.8/trials/revu/what-to-see-in-revu.md` with `replies-for-revu.pdf` and `stamps-for-revu.pdf`. **The file that comes back with a reply typed in Revu is the first genuine example**: it becomes a test file if nothing private is in it (both files are made up, so it should not be), and the keys of 9.3 follow it. If Revu does not show ours, add in this order and look again: `/RT /R`, `/RC`, a `/Popup`. Still to do: a third file with trades: do the columns show, can Trade be chosen from its list, does a change come back.

**Done on 24 Dec 2026 in Revu 21.11.** All replies of ours stand under the markup they answer, with names, times, umlauts and quotes right, the statuses Completed and Accepted with who set them, the cloud as one row, no yellow note on the page. A reply to a reply is offered and lands one step in. Two replies and a status were made there and saved: `docs/design-0.8/trials/revu/answered-in-revu.pdf` (the name of who typed them replaced by "R. Viewer", nothing else touched). The trial read all three. Stamps: type, subject and words right on all 8 sheets; one was moved and one drawn larger by its corner, as one thing. The moved one comes back as a stamp whose words can be changed, the larger one as a picture of a stamp that keeps its words. **Not tried there:** changing or deleting a reply of ours, 800 %, Print to PDF, Flatten.

### 12.2 On the iPad

1. Two dense sheets side by side, zoomed, for several minutes. Does Safari close the page? With `STILL_ON_TOUCH` on and off.
2. Pencil and palm on both halves, fingers beside the Pencil, the keyboard while the iPad is upright.
3. A box drawn with a finger for Count; how near a fingertip has to be at a small zoom; a heavy sheet.
4. The box of a new pin with the keyboard up: note, camera and Done in reach; the calendar; Share with one and with six files; how much memory six lists of a dense drawing take.
5. Choosing 30 PDFs for the set check; files still in iCloud.
6. A stamp on all sheets of a long A1 set.
7. For 0.8.1 the hour of 8.1.

---

## 13. What is measured, what is read, what is guessed

**Measured** by the trials and by a second person, in headless Chrome on one PC with real drawings: the figures of section 11 and of the design document. **Read** in Microsoft's and Apple's documents: the 24 hours, the permissions, If-Match, the pieces, the end of the ready-made addresses on 1 April 2027 (Microsoft 365 Developer Blog, 8 October 2026, "Pre-authenticated (tempauth) URLs are retiring"; Message Center MC1492958). The list with addresses is in the trial's patch and in the notes of the build. **Guessed**: everything about a real iPad and Safari; that Revu shows the replies; what Microsoft's service does in practice; "about 57 taps"; the widths of the new columns.

One figure to read with care: the "end" memory of the side-by-side trial was taken after the browser had been made to tidy up. Without that, drawing 94 stood at 5.4 GB after zooming both halves, 4.8 at the end, 6.0 at the most; one of its sheets alone at 2.7.

## 14. Settled here, easy to change

| Question | Built as | To change it |
|---|---|---|
| "Far apart" for a count | more than 3 and more than a tenth | two numbers in `find-count.js` |
| Reach from symbol to code | 24 pt | `REACH` in `alike-pair.js` |
| When "Nothing found" may stand alone | nine in ten numbers and revisions read, and no file left unread | `ENOUGH` in `setrules.js` |
| Comments from others in trade lists | off | `prefs.lists.theirs` |
| Pin tool stays | on | `prefs.tools.pin.stay` |
| Second heavy sheet on the iPad | a picture | `STILL_ON_TOUCH` |
| Large for mail | 10 MB | `send-lists.js` |
| Order of the strip | 10 | `order` in `registerPanel` |
| Usual trades | ten | `TRADES`, or Settings |
| What asks once more before "Put on all sheets" | signature, or "approved" in the title | `review-stamp.js` |

---

## 15. The trials

`docs/design-0.8/trials/`: one patch each, made against the bare frame of 0.7, without test PDFs and `sw.js`. `node docs/design-0.8/trials/take.mjs count` takes the **new** files out of a patch (`--list` only shows them). The changes to files that were there are to be read and written anew: tabs, table, snaps and overlay did not exist yet.

| Patch | Take as they are | Take and change |
|---|---|---|
| `count` | `strokes.js`, `alike-picture.js`, `make-symbols.mjs` | `alike.js` (3.8), `find-count.js` (3.2 to 3.7; `keptSteps` comes from `snap-lines.js`), `features/find-count.js` |
| `check` | `made-set.mjs` | `blockread.js`, `setrules.js`, `setlist.js`, `setcheck.js` (4.3 to 4.6). Do not tidy the numbers in the first two: nearly every line answers a real drawing |
| `reply` | `stampspot.js`, `make-set.mjs`, `stamp-test.mjs` | `talk.js` (names), `replies.js`, `review-stamp.js`, `replies-test.mjs` |
| `trade` | `make-defects.mjs`, `defects-set.js` | `trades.js` (dates go to `days.js`), `defects.js`, `trade-lists.js`, `send-lists.js`, `pin-columns.js` |
| `side` | `make-split.mjs` | `split.js` (7.5, 7.6; the halves live in the tabs' store), the three scripts |
| `drive` | `cloud-merge.js`, `fake-graph.mjs`, `cloud-drive.mjs` | `cloud.js`, `cloud-auth.js`, `cloud-files.js`, `cloud-ui.js`, `cloud-test.mjs` |

Traps the trials fell into, so that nobody falls in again:

- **Count:** take the drawing steps from the page as shown; asking PDF.js again costs seconds. `annotationMode: 0`, or markups are counted. Plotters round to 1/600 inch: judge a circle as a whole. Some plots draw everything twice, or all fills first. `sheet.each` stops when its callback returns true.
- **Set check:** wrong findings do more harm than missed ones: every rule is silent when in doubt. `input.value = ''` empties the list of files just read: copy it first. `closeSheet` on the way to a sheet must not stop a reading.
- **Replies:** the type is `cloudplus`. Wait for `assets.put` before `app.changed()`. Annotations with `F 30` are drawn by nobody: look at the tree, not at a picture. Opening an exported file under the same name asks a question; tests use another name.
- **Defects:** `navigator.share` only right after a tap: make everything first, then show the buttons. `/M` changes with every edit in Revu. The date field lies unseen over its chip; `showPicker()` on the PC only; on an iPad `change` may come several times, so the choice is taken when the calendar goes. With `exportPdf` on empty pages the layer of a markup must come off.
- **Side by side:** a finished render task of PDF.js holds all the steps of its page: set it to null. Whoever keeps `#base`, `#layer`, `#detail` or `app.viewer` in a variable is wrong after a change of sides. `pages.map(app.sheets.nameOf)` hands the index in as second argument.
- **OneDrive:** the redirect address is compared letter by letter. The answer to the sign-in can come into a page that never went away. `doc.changedAt` when the PDF was built decides what was sent. `tools/serve.mjs` opens `connect-src` to localhost for tests: never in `app/index.html`.
