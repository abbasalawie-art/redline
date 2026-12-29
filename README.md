# Redline

Simple PDF markup for site work on iPad, iPhone and PC. Clouds, callouts, arrows and text; your own legend symbols as stickers; numbered pins with site photos; measuring that catches the lines of the drawing; several drawings open at once; a table of all markups; form filling and signing; a site report in Word, PDF or Excel. Markups save as real PDF markups that Revu can edit, and markups made in Revu can be edited here.

New in version 0.8.0 (30 December 2026), each with what it does, where it is and what it does not do:

- [Count a symbol](#count-a-symbol): tap one light, and the others drawn like it are found and counted.
- [Check a drawing set](#check-a-drawing-set): what does not agree in the title blocks of a set, before you issue it.
- [Replies](#replies) and [review stamps](#review-stamps): answer the comments in a PDF, and stamp the sheets as reviewed.
- [Defects](#defects): a pin is for a trade and has a due date, and each trade gets its own list.
- [Two sheets side by side](#two-sheets-side-by-side): the plan beside its schedule.

None of the five has been tried on a real iPad or iPhone yet, only in Chrome on a PC at the size of their screens, with touches made by a test script. PDFs written by this version have not been opened in Revu. The whole list is in [PLAN.md](PLAN.md#not-tried-yet).

The plan, the feature breakdown and what is next are in [PLAN.md](PLAN.md).

## Try it on this PC

```powershell
node tools/serve.mjs
```

Then open <http://localhost:5173>. Drag a PDF onto the window or use **Open a PDF**.

## Put it on the iPad

Redline is live at **<https://abbasalawie-art.github.io/redline/>** (GitHub Pages). Only the program is hosted. Your PDFs, photos and symbols never leave the device.

1. On the iPad, open that address in **Safari** (not Chrome), tap **Share**, then **Add to Home Screen**.
2. Open Redline from the home screen once while online. After that it opens with no signal.

## Use it on a PC

There are two ways, with the same app in both.

- **The Windows program.** `Redline Setup.exe` puts Redline into the Start menu and on the desktop, for the person who runs it; no administrator is needed. It is not signed, so Windows may warn first: *More info*, then *Run anyway*. It works with no signal, updates itself from the address above, opens PDFs through right-click › *Open with*, and saves straight into them. How it is built and tested: [desktop/README.md](desktop/README.md).
- **In Chrome or Edge**, at **<https://abbasalawie-art.github.io/redline/>**. The install icon at the right-hand end of the address bar gives it a window and an icon of its own.

The program, Chrome and Edge each keep their own drawings and symbols. **File › Back up or restore** brings everything from one into the other.

Across the top are the menus (File, Edit, View, Document, Markup, Measure, Help), under them the properties of the tool in hand or of what is picked. The strip at the left opens the panels, the one at the right holds the tools, and the line at the bottom has the next step, the scale, the snaps, the sheet and the zoom. A right-click on a markup, a row or the paper offers what can be done there.

- **Open** with Ctrl+O, the + beside the tabs, or by dragging PDFs onto the window. Several at once open as a tab each.
- **Save (Ctrl+S)** writes your markups straight back into the PDF you opened, still editable. The first time, a browser asks whether Redline may change that file. **Save as** is Ctrl+Shift+S. A dot on the tab means there are changes that are not in the file yet.
- Revu locks a PDF while it has it open, so close it there before saving from Redline.
- If the file was changed somewhere else since you opened it (the iPad, Revu, a colleague), Save says so and offers to save a separate copy instead.
- Mouse wheel zooms, Shift + wheel moves sideways, the middle button drags the page. The wheel over Width, Opacity or Text size changes it a step.
- **View › Dark mode** turns the window dark, and **View › Dark drawing** the sheet (see *Dark drawings* below). Settings has both, and *Same as this device* for the window.
- Load the symbol set once in each (**Symbols › Symbol set**).

Open and Save in place need Chrome or Edge on a PC. Safari on the iPad cannot write into a file, so there you export.

### Keyboard shortcuts

The same keys as Bluebeam Revu, for everything Redline also does. **F1** shows the full list in the app. Pressing the key of the tool already in hand puts it down.

| | |
|---|---|
| V, Shift+O | Select, Lasso |
| T / W | Text box / Typewriter (text with no box) |
| Q, C, K | Callout, Cloud, Cloud+ |
| A, L, Shift+N | Arrow, Line, Polyline |
| P, Shift+E, H | Pen, Eraser, Highlight |
| R, E, Shift+P | Rectangle, Ellipse, Polygon |
| S, I, G, X | Stamp (the Symbols tray), Image, Snapshot (cut a sticker), Signature |
| N | Note (a pin with a note and photo) |
| M, Shift+M | Measure, next measuring tool |
| Alt+Shift+L / Q / A / C | Length, Polylength (cable run), Area, Count |
| 1 to 9 | Saved tools |
| Ctrl+Z, Ctrl+Y | Undo, Redo |
| Backspace | While a shape is being drawn point by point, take back the last point. Otherwise delete, like Delete |
| Ctrl+C, Ctrl+X, Ctrl+V, Ctrl+Shift+V | Copy, Cut, Paste, Paste in place |
| Ctrl+A | Select everything on the page |
| Shift+click, Shift+drag | Add a markup to what is picked (or take it out), pick everything in a box |
| Ctrl+G, Ctrl+Shift+G | Group, Ungroup |
| Ctrl+Alt+L / R / T / B / E / M | Align left, right, top, bottom, centre, middle |
| Arrow keys, Shift+arrows | Nudge the selected markup |
| F3, F8, Alt held | Snaps on or off, level and upright on or off, no snap for as long as it is held |
| Tab, Shift+Tab | Next snap while a point is being set, otherwise next markup; previous markup |
| F2 | Edit the text |
| Ctrl+] and Ctrl+[ (with Shift: all the way) | Bring forward, send backward |
| Ctrl+O, Ctrl+S, Ctrl+Shift+S | Open, Save, Save as |
| Ctrl+Tab, Ctrl+Shift+Tab, Ctrl+W | Next drawing, previous drawing, close the drawing |
| Ctrl+P, Ctrl+E | Export (to print, email or share) |
| Ctrl+Shift+M | Flatten into a copy |
| Ctrl+Shift+R, Ctrl+Shift+N, Ctrl+Shift+X, Ctrl+Shift+D | Rotate page, blank page, extract pages, delete page |
| Ctrl+9, Ctrl+0, Ctrl+8 | Fit page, fit width, actual size |
| = and - | Zoom in, zoom out |
| PageDown, PageUp, Home, End | Next, previous, first, last page |
| Ctrl+F, F3 | Find, next match while there are any |
| Alt+L, Alt+T, Alt+X | Markups table, Thumbnails (Sheets), Tool Chest (Symbols) |
| Alt+N | Replies: next one to answer |
| Ctrl+Enter | While a reply is being written: put it in |
| Ctrl+2, Ctrl+Shift+2, Ctrl+1 | Two sheets side by side, one sheet again, go to the other of the two |
| Y, N, Backspace | While a count is being checked: yes, no, back to the one before |
| F10 | The menus |

In a browser tab a few keys belong to the browser: Ctrl+W, Ctrl+Tab, Ctrl+Shift+Tab, Ctrl+Shift+N and Ctrl+1. In the Windows program they are Redline's.

### One drawing on the iPad and the PC

Keep the drawing in OneDrive and treat that file as the drawing.

- **On the PC:** open it from the OneDrive folder, mark it up, Ctrl+S.
- **On the iPad:** open the same file through **Open a PDF**, mark it up, then **Export › Editable markups** and save it back to the same OneDrive folder under the same name, replacing the old one. An editable export now keeps the drawing's own name for exactly this.

Either way the markups stay editable, with their symbols, photos, pins and scale. Each device also keeps its own working copy, and when you open a file it already knows:

- the very same file: you carry on where you left off
- a newer version from the other device: it takes the place of the copy on this device
- a version older than your last change here: you carry on with the copy on this device
- a different version while the copy here has work that was never saved or exported: you are asked which to open

Two drawings are only treated as the same if they have the same name and are the same PDF underneath, so an E101.pdf from one job never replaces an E101.pdf from another. Work you have not saved or exported exists only on the device it was done on.

Redline does not reach into OneDrive by itself. You open the file from there and save it back.

### Publishing an update

The `app` folder is the whole app: plain files, no build step. After changing anything in it:

```powershell
node tools/publish.mjs
```

That refreshes the offline file list and uploads the `app` folder to the `gh-pages` branch of the GitHub repository `abbasalawie-art/redline`, which is what the address serves. The site updates within a minute or two. Redline looks for the new version whenever it is opened or brought back to the front while online, and moves onto it a few seconds later. If you are in the middle of something it waits until that is done, and asks. A device keeps a new version only if every file of it arrived whole; otherwise it goes on with the one it has and tries again later. Copies older than 0.5.1 only switch on the launch after they find it: close Redline fully (swipe it away) and open it again.

`node tools/publish.mjs --dry` lists what would go up without uploading. The rest of the project (plan, tools, tests) is on the `main` branch; save it with a normal `git commit` and `git push`.

### Quick look on the iPad without hosting

With the iPad on the same Wi-Fi as this PC:

```powershell
node tools/serve.mjs --lan
```

Open `http://<this PC's IP address>:5173` in Safari on the iPad. This is for a look only: it needs the PC running, and offline use and installing properly need the `https://` address above.

## Using it

On the iPad and the phone, what has no button of its own is behind ☰ at the top left. On a PC the same lines are in the menus: *Drawing scale* under Measure, *Back up or restore* under File, *Compare* is **Document › What changed**.

| Tool | How |
|---|---|
| Select | Tap a markup. Drag to move it, drag the dots to resize. Tap a selected note again to edit its text. Drag empty space to move the page. **Lasso**, beside it in the options bar, picks several at once (see below). |
| Cloud | Drag a box. **Shape** in the options bar switches to *Corners* (tap each corner, then Done) or *Freehand* (draw a loop). |
| Cloud+ | Drag the cloud, then tap where the note goes and type. |
| Callout | Drag from the thing you are pointing at to where the text goes, then type. |
| Text | Tap and type, or drag a box as wide as the text is to be. **Retype** covers existing words (see below). |
| Arrow | Drag. The head is at the end of the drag. The options bar switches between **Arrow**, **Line** (no head) and **Polyline** (tap each point, then Done; it can have an arrowhead on its last point). The rail button shows whichever you used last. |
| Pen, Highlight | Draw. **Eraser**, beside Pen in the options bar, rubs out parts of pen and highlighter strokes. |
| Shape | **Box** and **Ellipse**: drag. **Polygon**: tap each corner, then Done (or tap the first corner again). **To scale**: a box or oval of a true size in millimetres, such as a 600 x 600 light or an 850 x 250 board. Tap to place it at the drawing's scale, or drag out a size. |
| Symbols | Opens the tray. Pick a symbol, then tap the drawing to place it. It keeps placing until you pick another tool. With **Row** set to a number, drag a line and that many go down along it, evenly spaced. |
| Pin | Tap. A numbered marker appears and a box opens for a note, photos, the trade, the due date and its status. The tool stays in the hand for the next one; tapping a pin that is there opens it again. |
| Measure | Length (drag), Run (tap along a cable route, then Done), Area (tap the corners) or Count (tap each item, or have Redline find those drawn alike: see Count a symbol). The scale comes from the PDF where it has one (see Measuring). |
| Lock | Keeps the current tool on instead of dropping back to Select. |

Tapping the tool that is already on turns it off and goes back to Select. A button with a small corner mark holds more than one tool: tap it, then pick the one you want (for example Arrow, Line or Polyline). On a phone **All tools** shows every one with its name.

- Pinch to zoom and two fingers to move the page, in any tool.
- After an Apple Pencil touches the screen, the Pencil draws and a finger moves the page (change this under ☰ › Settings).
- The options bar changes the selected markup, or the next one you draw. What there is no room for is behind its last button, *More options*. Each tool remembers its own options.
- **★ Save** in the options bar keeps a tool with its colours and sizes. Saved tools are at the top of the Symbols tray.
- **Style** in the options bar sets the line type of a line, arrow, polyline, box, ellipse, polygon, cable run or area: solid, dotted, short dash, dashed, dash dot, centre line or long short. They are the same six dashed styles Revu has, and Revu shows them as its own.
- **Snaps** and **Level and upright**: see Snaps below.
- Everything is saved on the device as you go. **Files** lists what is stored.

### Several drawings open

Each PDF you open gets a tab, on the PC and the iPad. On the phone, **Files** lists them under *Open now*. A tab keeps its drawing as you left it: the place, the markups, Undo. Closing one asks nothing, because the drawing stays under **Files** with its markups. If its PDF does not have the last markups yet, a message says so, with a **Save** button. After a restart the tabs are there again.

If you close the Windows program while open PDFs do not have the last markups, it names them and asks once: **Save all**, **Close without saving** or **Go back**. Redline keeps the markups either way.

In a browser a drawing is open in one window at a time. Opened in a second one, the first stores it and puts it down.

### Two sheets side by side

The plan beside its schedule, two levels, or two drawings, on the PC and the iPad.

**Where:** the button after the **+** of the tabs, *Two sheets side by side* under **View** on a PC (Ctrl+2) and behind ☰ on the iPad. On an iPad held upright one sheet is above the other, and the name is *Two sheets*. The button once more brings back one sheet.

- **You work on one of the two at a time.** Its heading is tinted, and the tools, the panels and the bar at the bottom are for it. Click or tap the other one to change over.
- **Which sheet:** tap the name in the heading and choose it from the list. For another drawing, right-click its tab, or hold it, and choose **Open on the other side**. A sheet in the **Sheets** panel has the same line.
- **Move together** (the link in the heading) keeps both on the same place while you move and zoom. If the two are drawn at different places on their sheets, put them as you want them, then right-click or hold the link and choose *Move together: keep them as they are now*.
- **Copy to the other side** puts what is picked onto the other sheet, in the same place.
- Drag the bar between the two to give one more room. **Swap sides** and **Close this side** are in the headings.

**What it does not do**

- It is not on the phone, where there is no room for it.
- It does not show what differs between the two. **What changed** does (see *Laying one drawing over another*).
- Two very dense sheets may be too much for an iPad. This has not been tried on a real one. When both are heavy, the one you are not working on is a still picture until you tap it. If Redline stops with two sheets up, it asks at the next start before it shows two again.

### Snaps

While you set a point (Length, Run, Area, Line, Box and so on), Redline catches the lines of the drawing itself: **Endpoint, Midpoint, Intersection, Centre, Quadrant, Perpendicular, Nearest**. A green mark and its name show what is caught. **Tab** goes to the next one nearby, **Alt** held down turns them off, **F3** switches them on and off; which kinds there are is in the status bar and under **View › Snaps**. On a touch screen a magnifier shows the point under your finger.

They need a PDF plotted from CAD. A scan has no lines to catch, and the status bar says so.

Battens, tray and piers that stand in a row each have their own ends and middle, and a line with dashes is one line. A PDF does not always say which of the two a row of strokes is. Where Redline cannot tell, it offers the end of every stroke.

**Level and upright** (F8): a line drawn within a few degrees of level or upright becomes exactly so, and a symbol or pin placed nearly in line with another clicks into line, with a blue guide.

### Markups table

**Alt+L**, or the *Markups* button at the bottom, opens a table under the drawing with every markup: subject, sheet, comments, replies, measured, author, date, status, colour, and the trade and due date once a pin has one. Type in **Filter**, choose who made them, which trade or which status (*To answer* is one of the choices while something waits for your reply), press a heading to sort. A row picks the markup and brings up its sheet; Shift and Ctrl pick several, over any number of sheets, and Delete, a colour or a status then goes for all of them. The total says how many have no scale. Right-click a heading, or hold it, to choose the columns: the iPad starts without author, date, colour and trade. **Excel** and **Site report** work from here too. The phone has it as a list.

### Panels

The strip at the left opens **Files, Sheets, Layers, Symbols, Properties, Measurements, Defects, Find** and **Replies** beside the drawing, one at a time; the drawing makes room. **Properties** holds the comment on a markup, what it measures, who made it, its layer and status. **Measurements** has the scale and the sums for the sheet. **Defects** and **Replies** have sections of their own below. On the phone they are behind ☰.

### Several markups at once

- **Lasso** (Select, then *Lasso* in the options bar): draw a loop round the markups you want. Another loop adds more. Tap a markup to add it or take it out; tap empty space to start again. Drag any picked markup to move them all.
- On a PC, in Select: **Shift+click** adds a markup or takes it out, **Shift+drag** on empty space picks everything in a box, **Ctrl+A** picks everything on the page.
- With several picked, the options bar changes them together (**Colour**, **Width**, **Style**, **Opacity**) and offers **Line up**, **Group**, **Copy** and **Delete**.
- **Line up** aligns them to the left, centre, right, top, middle or bottom of the space they take up, or spaces three or more evenly across or down.
- **Group** ties them together: from then on a tap on one picks them all and they move as one. **Ungroup** lets them go. Revu sees the same group.

### Markups made in Revu

A PDF that was marked up in Revu opens with those markups ready to use. Tap one to pick it, then move it, change its colour, size or words, or delete it, as if it were made here.

- **Untouched markups are left exactly as Revu made them.** One that was only moved keeps everything else about it. One that was changed is written back under the same identity, so its author, date, replies and groups stay with it.
- **Status** gives a markup one of Revu's review states: Accepted, Rejected, Cancelled, Completed. Revu shows it with who set it and when. Several can be set at once.
- **Replies** made in Revu can be read and answered here: see the next section.
- **Put it back** returns a markup to how it was in the file.
- Stamps, snapshots, photos, turned text and boxes with several text styles have no tool here. They can be moved, deleted, copied and given a status, as a picture.
- Locked and hidden markups are left alone.

### Replies

Read what was said about a markup, and answer it. The markup can be made in Revu or here.

**Where:** pick the markup and press **Reply** in the options bar, or right-click it (hold it on the iPad and the phone) and choose **Reply**. On the phone and on an iPad held upright, where the bar has no room for it, **Status** in the bar leads there. The **Replies** panel shows what was said, with a box for your reply; a status such as *Completed* can go with it. With nothing picked, the panel lists the markups **To answer**, where the last word is somebody else's, and those **With replies**. **Next one** (Alt+N) goes from one that waits to the next, over all sheets.

- Before your first reply Redline asks for your name, once. If the drawing has your name in another spelling, it asks whether that is you, so that it knows whose turn it is.
- Your own replies can be changed and deleted afterwards. Those of others cannot.
- What you typed and did not finish is kept: the panel says *1 reply not finished*, and saving or exporting asks about it.
- In Revu the replies stand under the markup they answer. This was seen in Revu 21.11 with PDFs from the trials for this version, not yet with one the finished version wrote.

**What it does not do**

- It does not send anything. A reply is in the copy of the PDF you wrote it in: save or export that PDF and send it back.
- To a markup that is locked in Revu you can read the replies, but not add one. Unlock it in Revu, or put a callout beside it.
- A flattened copy has no replies in it, and neither has a list for a trade.
- A drawing that has been on the device since before version 0.8 shows its old replies, but you can change your own only after opening the PDF again.

### Review stamps

A stamp that says REVIEWED, REVISE AND RESUBMIT, APPROVED FOR CONSTRUCTION and so on, with your name, your firm and the date.

**Where:** **Markup › Review stamps** on a PC, behind ☰ on the iPad and the phone, and on all three in **Symbols**.

- Six stamps are ready. **New stamp** makes one of your own: what it says, its colour, which of name, firm, date, job number, revision and signature are on it, and words under it.
- **Place it**, then tap the sheet. Or press **Put on all sheets**: Redline looks for a clear place on each and leaves the title block free where it can. One Undo takes them all off again.
- The date is that of the day you place it, and it stays, also when you change the words later.
- Before a stamp goes on all sheets that says *approved* or has your signature on it, Redline asks once more.

**What it does not do**

- The signature is your handwriting as a drawing. It is not a digital signature, and it does not lock the PDF.
- There is not always a clear place. On 263 real sheets one was found for a plain stamp on 252, and for a stamp with signature and words on 223. Redline names the sheets where the stamp lies over something; move it there by hand. White space inside a room counts as clear, so look at the sheets before you send them.
- A stamp somebody else has placed cannot be copied or reworded.
- A stamp belongs to the revision it was put on. *Bring markups to a new revision* leaves it behind, and says so.

### Tool sets from Revu

**Symbols › Symbol set** also takes a Revu tool set (`.btx`) or profile (`.bpx`); on a PC you can drop it on the window. In Revu: *Tool Chest › Manage Tool Sets › Export*. Each set gets its own section in the tray. A tool that is a symbol is placed like any other, at its true size if the set has a scale. A tool that is a style (a cloud, a callout, a count) switches to that tool with its look; **My settings** in the options bar goes back to your own. Whatever cannot be brought in is listed after the import.

### Symbols, stickers and stamps

The tray (the **Symbols** button) holds:

- **Symbol sets.** Legend symbols as true line work: sharp at any zoom, and they can be turned and resized. Tap **Symbol set** and choose a `.redlinekit` file to add one. Symbol sets are kept on the device. A set saved as `app/kits/built-in.redlinekit` comes with the app instead: it is in the tray on every device with nothing to load, but it is then public along with the rest of the hosted app.
- **Markup or Design.** The switch at the top of the tray, and in the options bar while placing, sets how symbols go down. **Markup** puts them in your markup colour (red unless you change **Colour**), so they stand apart from the drawing. **Design** puts them down exactly as they are on the legend. A group the legend already draws in the markup colour (dry fire is red, like the usual markup red) goes down in a second colour instead, pink unless you change it: with one of those symbols in hand, **Colour** sets the second colour and leaves the main one alone. Tap a placed symbol to switch it afterwards. Photos and logos brought in with **Picture** always keep their own colours.
- **Your own stickers.** **New sticker**, then drag a box around anything on any PDF. It is saved to the tray as a picture with a see-through background. **Picture** adds a photo or logo from the device.
- **Stamps.** Words in a box: DEFECT, NOT INSTALLED, RELOCATE and so on. **New stamp** adds your own.
- **Signature.** Sign once with a finger or the Pencil, then tap wherever it goes.
- **Edit** removes things from the tray. Symbols already placed on drawings stay.

Each symbol is saved in the PDF as a stamp named after the symbol, so Revu's markups list can count them too.

#### Making a symbol set from a legend

```powershell
python tools/make-kit.py "legend.pdf" "kits/My legend.redlinekit" --name "My legend" --sheet contact.png
```

This cuts each row of a legend sheet (a vector PDF plotted from CAD) into a symbol with its description as the name, and writes a contact sheet picture to check by eye. Where the columns sit on the sheet is set at the top of the script. It needs Python with PyMuPDF. The `kits` folder is not uploaded anywhere: symbol sets are private.

### Pins, photos and the site report

- A **pin** is a numbered marker with a note, photos and a status, and if you like a trade and a due date (see *Defects*). Tap a selected pin again to change them.
- **Status:** Open, Fixed or Not accepted. Fixed pins turn green with a tick, not-accepted ones amber with a cross, and the date of the change is kept. On a return visit, filter the list to Open and work down it.
- **Photos:** as many as you like on one pin. After taking or choosing a photo you can **draw on it** (circle the fault, point at it) before it is kept, and again later with *Draw on it*. Closing the box keeps the photo too; only *Cancel* drops it.
- **Export** adds a page at the back of the PDF for each photo, with its number, status and note (this can be turned off). Open the file in Redline again and those pages are taken off and the photos go back on their pins. A photo page stays if its pin was changed or deleted in Revu, or if somebody marked the page up.
- The markups table (on the phone the list) shows every pin, measurement and note. Tap a row to jump to it.
- **Counts** in the list are per page and for the whole drawing: every symbol placed, and everything ticked off with the Count tool.
- **Word report**, **PDF report** and **Excel** build a site report: pins grouped by status (open first), each with its note, a picture of where it is on the drawing and its photos; then counts, measurements and notes. If pins have a trade there is also a table by trade, and if markups have replies the comments with their answers. Markups that came with the PDF and have not been changed here are left out of the Word and PDF reports, which say how many there are. Markups you gave a status are listed with it. Once a symbol is in the report, its count is of the whole drawing, as in the list and the legend. Excel lists them all.
- **Report details** sets what goes at the top: title, job number, site address, who prepared it, company and logo. Job number and address are kept with the drawing; the rest is the same for every report.

### Defects

A pin can say which trade it is for and when it is due. Each trade then gets a list with only its own defects.

**On site.** The box of a pin has the trades (Electrical, Fire, Builder and so on; *Other* takes a name of your own) and the due date: 3, 7 or 14 days, or a day from the calendar. A new pin takes both from the pin before it. Its heading says which trade it is for, "Pin 5, Electrical", so look there before you go on.

**The Defects panel** (on a PC also **Markup › Defects**, on the phone ☰ › **Defects**) says how many there are, how many are to do, overdue and fixed, for all trades or for one. What you choose there also fades the other pins on the drawing. The tick at the end of a row sets that pin to Fixed. **Tick several** gives many pins a trade, a date or a status in one go. From the second visit on it also says what is new and what was fixed since the last one.

**Lists for the trades** (in the panel, and in **Export**) makes a list for each trade, as PDF, Word or Excel. It has the defects of that trade with number, note, a picture of the place, photos, due date and a line to fill in when it is done, and the sheets with only the pins of that trade. Then **Share** or **Save** it, on a PC also **Mail**, which prepares a mail with the list in it. The next list says what is new and what was fixed since the last one that was marked as sent.

**What it does not do**

- It does not send anything by itself. An app like this cannot put a file into a mail to a certain person, so you choose the person in the share sheet, or press Send in the prepared mail. The new Outlook may not open the prepared mail as a draft.
- Saving a list does not count as sending it. Press **Mark as sent** once it has gone.
- **Share all 6 together** (**Share both together** if there are two), on the iPad and the phone, gives all the lists to one person. Use it for the builder, not for the trades.
- Other trades' pins, notes, photos and firms are left out. What is printed on the drawing itself is not, and neither is the drawing's name: every trade gets to see those. Comments from others in the PDF go in only if you tick them.
- The lists have the layers that are on the screen. One you have switched off is not in them, and one you have switched on is, so look at the layers before you make them.
- The Excel file has no pictures.
- In the exported PDF the trade, the due date and the status of a pin are columns of Revu's markups list. This follows Revu's own files, but has not been looked at in Revu yet. A pin that was changed in another program comes back as an ordinary markup and is then on no trade's list.

### Counting

**Measure › Count**, then tap each item on the drawing: every downlight, every outlet. Each tap leaves a tick and the options bar shows the running total. **Counting** names what you are counting; **New count** starts another. Tap a finished count to move it, rename it, or **Add more**. In Revu it arrives as Revu's own count.

### Count a symbol

Tap one light, and Redline looks for the others drawn like it, on this sheet or in the whole drawing.

**Where:** take **Count** and choose **All alike** in the options bar. On a PC also **Measure › Count a symbol**, or right-click the symbol. On the iPad and the phone also ☰ › **Count a symbol**.

1. Tap the symbol, or drag a box around it.
2. What Redline is sure of has a green ring and is counted. What it is not sure of has an orange ring with a question mark, and is not counted until you say yes. **Check** goes from one to the next.
3. Tap a ring to take it out or put it in again. Tap anywhere else to add one that was missed.
4. Choose **This sheet** or all sheets: all sheets if you tapped the symbol in the legend. A sheet that could not be searched is named.
5. **Count** at the foot puts an ordinary count on each sheet, which you can change like any other. One Undo takes them all off again. Places you left open are kept with the count, and the legend, the report, the Excel file and the PDF say how many there are.
6. If you searched **This sheet** of a drawing that has more, the legend, the report and the Excel file say "other sheets not searched" beside the number, so that nobody takes it for the whole drawing.

If a code stands beside the symbol (D1, EM1), the panel also says how often that code is written. If the two numbers differ, find out why before you use the count.

**What it does not do**

- It is made for drawings plotted from CAD with the code beside each symbol. On a scan it can only point at places that look alike, and you check every one.
- A symbol that is drawn in another way on another sheet is not found. Where its code is written, the place is given to you to check.
- Two types that are drawn alike and have no code are counted as one.
- A number of three figures or more is taken for a mounting height. DL 100 and DL 150, written with a gap, are counted as one type, DL (DL100 and DL150 are two). A code that is only such a number, 101 or 102, is not seen: the panel says that there is no code.
- Where two codes stand in one narrow gap between two lights, the light you tapped can get the name of its neighbour. The name stands at the head of the panel: look at it before you press **Count**.
- A light that is drawn twice is counted twice: on two sheets, or in an enlarged view at the same scale. A plan that stands for several typical levels is counted once.
- Lights drawn dashed or with a cross over them, as existing or to be removed, are not counted without asking. Struck out with a single line, or drawn only a little thinner, they are counted like the others: tap the ring to take one out.
- A sheet of more than 2.5 million drawing steps is not searched. Most have far fewer; one real lighting plan had more.

How good it is on real drawings: every coded fitting was counted on 13 sets of different offices, 177 sheets and 172 codes. It was sure of 7,616 places. About 280 of them were compared with the drawing: two lights side by side had changed their codes, which is mended, and four came from tapping a piece of cable; all others were right. It asks one or two things for each code of a whole set, and about three where the same ring stands for a dozen types. For 44 of 143 codes it asked nothing. Reading a set of 54 dense sheets takes about 25 seconds on a PC, and each code after that about a second. So answer the questions, and check the number before you order from it.

### Legend with counts

☰ › **Legend with counts** puts a table on the sheet: every symbol placed and everything counted, with how many of each. It keeps itself up to date as you mark up. The options bar sets whether it covers this sheet or the whole drawing, its size, and what each line is called.

### Sheets, links and layers

- **Sheets** (Alt+T) and the page button show sheet names (E101, E102 and so on). They come from the PDF's bookmarks and page labels, or are read off the title blocks where it has none. The list can be filtered by typing.
- **Links** in the PDF work: tap one to go to that sheet, and the arrow that appears takes you back. ☰ › *Show links on this page* lights them up.
- **Layers** lists the layers the drawing was plotted with. Switch them one by one, or **Hide the background** to leave only the services. This changes the view here and the pictures in a report; an exported PDF keeps every layer.

### Check a drawing set

Before you issue a set, Redline reads the title blocks and lists what does not agree: a number used twice, a sheet that is in the drawing list and not in the set, a revision that differs from the revision table or from the drawing list, a title that was copied and not changed, another project name, a scale that is not the one the sheet is drawn at.

**Where:** **Document › Check a drawing set** on a PC, ☰ › **Check a drawing set** on the iPad and the phone, or the same words on the start page. It takes the open drawing, several PDFs, or on a PC a folder.

- The first line says how many things are wrong or missing and how many are only worth a look. *Wrong or missing* comes first in the list, then *Worth a look*, then the sheets that *Could not be read*, which are not counted. Tap a sheet number to go to that sheet; a bar there leads to the next one. **Title block** shows the title blocks in question.
- **Mark as fine** puts a finding away. It stays away when you check the set again, until one of its sheets has another revision or title: then Redline asks again.
- The first time it meets a new design of title block it shows what it read and asks whether that is correct. Tick what is wrong, and Redline does not read that part from this kind of title block again.
- **Excel file** has all the drawings with number, title, revision and date, and the findings.

**What it does not do**

- It helps before you issue. It does not replace your own check. It reads title blocks, not the design.
- It does not notice everything. Of 4,586 mistakes put one at a time into 101 real sets it noticed 88 in 100. One sheet left at an old revision is noticed about 8 times in 10, and so is a title that was copied or left empty. A sheet missing at the end of its row of numbers is noticed only about every second time: without a drawing list on one of the sheets nothing shows that it is missing.
- It can be wrong. On 54 real sets that its rules had not been tried on, 3 of the 58 findings were false, all three under *Worth a look*. About one finding in five is true and still nothing anybody would change, for example a set printed at A3 that was made for A1. Look at the sheet before you change it.
- A title block that is scanned, or whose lettering is only lines, cannot be read. An old title block that lies under a white patch is read as if it were there.
- The scale can be checked only where the CAD program wrote the scale of its views into the PDF, and in one of several PDFs only up to 12 MB. Redline names the larger ones: open such a PDF and check it by itself.
- A folder in OneDrive may hold files that are only in the cloud. Checking the folder downloads them.
- The result is gone when you close Redline. The Excel file stays.

### Moving to a new revision

☰ › **Bring markups to a new revision**, and choose the new PDF. Check which sheet goes where, then every markup is put on the new drawing. If the plan has moved on the sheet, or the new sheet is another size or turned, the markups go with it. A bar then steps through them one by one: keep, move or delete. Replies go along, each with its own name and time, and so do the trade, the due date and the status of a pin. Review stamps stay on the old revision. The old drawing stays as it was.

### Laying one drawing over another

**Overlay another PDF** (☰, or **Document** on a PC), and choose the architect's plan or another trade's. It lies under your lines in one colour, and you mark up as before. Up to four can lie over a drawing at once.

- It lines up by itself, by the words and lines both sheets have, also when it is plotted at another scale or the sheet is turned. The bar under the drawing says how that went: green when it fits, amber when you should check it, red when it could not be done.
- **Line up** does it by hand. *Match points*: click a corner on the overlay, then the same corner on your drawing. One pair moves it, a second far away sets size and turn as well, and the lines close by settle the rest. *Drag it* slides it over. The bar says whether the lines meet.
- **Fade** and the colour are in the bar, the eye hides it, x takes it off, and Undo brings it back. "…" has the rest: its own colours, on top of your lines or under them, another page.
- **What changed** in the bar shows two revisions against each other: what both have is grey, what is only in this drawing blue, what is only in the overlay orange. It compares how dark lines and words are, not their colours: a line that only went from red to blue can stay grey. A wall that is black on one sheet and grey on the other shows in colour, though it has not moved. ☰ › **Compare with another revision** starts there.
- When you open a newer copy of the drawing, the overlay stays where the sheet is the same. Where it has changed, the bar asks you to line it up again.
- A normal export leaves the overlay out and says so. **With the overlay** in the Export box puts it on a page of its own behind each sheet, as a layer that Revu can switch off. Redline opens such a file as a drawing with its overlay again, and Save keeps it in. If the overlay is not on this device, Save asks before it takes it out of the file.

Snaps catch the lines of your drawing, not those of the overlay. A scan can be laid over too, but it often has to be lined up by hand.

### Dark drawings

**Dark drawing** (☰, **View** on a PC, or Settings) shows the sheet dark with light lines, as in AutoCAD. Black lines are white, colours keep their hue and about the contrast they had on paper. Photos stay as they were taken. It is only a way of looking: what you export, print or save is white paper as always. It has nothing to do with Dark mode, which is for the window round it.

### Backup

☰ › **Back up or restore** (also at the foot of the Files screen). **Make a backup** puts every drawing, markup, photo, tray symbol and setting on the device into one zip file, with your name, your jobs, the firms of the trades and your own review stamps: save it to OneDrive. **Restore** brings one back. It adds what is missing and updates drawings that are newer in the backup, and never deletes anything. A drawing that was changed both here and in the backup is kept twice, the one from the backup with that in its name. It is also the way to move everything to another device. A backup holds everything in memory while it is made, so with many large drawing sets on an iPad it can fail: remove what you no longer need first. If something in a backup finds no room when you restore it, the rest comes in all the same and Redline names what is missing: make room and restore the same backup once more.

### What stays on the device

Nothing you put into Redline goes over the internet. The drawings, the markups and photos, your name and firm, your signature, the jobs, and the firms of the trades with their contacts, e-mail addresses and phone numbers are kept on the device, and in the backups you make.

What goes along in a file that you hand on:

- **Editable markups:** your name on each markup you made, the replies, and once a pin has a trade or a due date also the job number, the site, the revision and the names of the firms. Never a contact, an e-mail address or a phone number.
- **A list for a trade:** the site, the job number and the name of the drawing, the firm and the contact of that trade, and as the sender your name, firm, phone number and e-mail address, as far as you typed them in.

### Measuring

Drawings plotted from CAD usually carry their true scale, and Redline uses it. The title block is read as well: if it says something else (1:100 printed on a sheet plotted at 1:50) you are told before you measure. A sheet with several views at different scales measures each view at its own. A measurement that runs from one view into another, or lies outside them all, says which scale it was measured at.

Where the PDF has no scale, the one in the title block is offered. You can also set it yourself (☰ › *Drawing scale*), for this page or every page. If the PDF is a reduced print, draw a Length over a dimension you know, tap it, and tap **Calibrate**. Choose mm or m beside the figure, or type it with its unit. The scale it comes to is shown before you set it, with the length as it was understood where a figure can be read in two ways (12,000 m (12 m)), and Redline asks first when no drawing is made at that scale. Changing the scale updates the measurements already drawn, and Undo puts both back. On a sheet with several views you are asked first, because one scale set by hand then goes for all of them. You are asked too when a scale for every page would change other sheets. A scale set by hand is kept in the exported file. Measurements made in Revu keep the scale they were made at.

In Revu, lengths, runs, areas, sketches to scale and counts arrive as Revu's own measurements, with their values in its columns.

### Forms and signing

Fillable PDFs show their fields tinted blue. In Select, tap a field to type, tick or choose. What you typed is kept however you close the box. Answers are written into the PDF's own form fields on export, or made permanent with *Flattened*. A checklist can be added to a drawing with *Sheets › + › Add a PDF*, more than once: each copy keeps its own answers. Place your signature from the Symbols tray.

### Pages

**Sheets** (or the sheet number) lists the pages with small pictures. *Turn, move, pull out, delete* and **+** at its top act on the page you are viewing, and on a PC the same is under **Document**: Turn, move Earlier or Later, add a Blank page, Add a PDF at the end, Pull out pages into a new PDF, Delete. What was only on the other sheets does not go into a pulled-out PDF, form answers included, except the names of bookmarks. Page changes cannot be undone, and text notes stay upright when a page is turned, so turn pages before marking them up.

### Finding, retyping and copying text

- **Find** (Ctrl+F) searches every page, including lettering AutoCAD draws as lines (SHX fonts), where the PDF was plotted with its hidden text. Matches are highlighted and the bar at the top steps through them.
- **Text › Retype**: tap a line of typed text and it is covered with a white patch carrying the same words, ready to change. On drawings whose text is drawn as lines, drag a box instead to cover it and type on top. The old text is covered, not removed: this is not redaction.
- ☰ › **Text to Word** copies the words of the PDF into a Word file. Layout, tables and pictures are not kept.

### Export

**Export** gives *Editable markups* (Revu can still move and restyle them; the file keeps the drawing's name) or *Flattened* (burnt into the page; named "… (flattened)"). Opening an exported file in Redline again, on any device, brings the markups back as editable, with their symbols and photos. A flattened copy has no replies in it; the box says how many are left out. **Lists for the trades** is here too once there are pins.

## What is where

```
app/            the app (this is what gets hosted)
  js/           geometry, shapes, viewer, tools, export … see PLAN.md section 6
  vendor/       PDF.js (draws pages) and pdf-lib (writes markups), bundled for offline use
desktop/        the Windows program and its setup
tools/          local server, offline-list builder, publisher, symbol-set maker
tests/          export tests and test drawings
docs/           the design of versions 0.7 and 0.8, with pictures
kits/           symbol sets made from legends (private: git ignores this folder)
```

## Tests

```powershell
node tests/export-test.mjs tests/test-2page.pdf tests/out/check.pdf
```

Writes every kind of markup onto a normal page and a rotated page, reads them back, and checks nothing is lost: markups, symbols, photos, the drawing scale and the page count. `tests/secured-test.mjs` does the same on an author-locked PDF (it takes an input and an output file too), and `tests/office-test.mjs` checks what goes into Word and Excel files (given the folder of an untouched 0.7.1, also that the calls of that version still give the same bytes).

| | |
|---|---|
| `tests/foreign-test.mjs` | reads an invented PDF full of Revu-style markups and compares every field |
| `tests/originals-test.mjs` | changes them and checks what is saved |
| `tests/safety-test.mjs`, `tests/pdf-more-test.mjs` | what must never get lost when a file goes back and forth: photos, comments, groups, scales, sheets copied or turned elsewhere |
| `tests/locked-test.mjs` | author-locked PDFs of every kind: read, marked up and saved again with nothing lost |
| `tests/native-test.mjs` | lengths, areas, sketches and counts as Revu's own measurements |
| `tests/toolsets-test.mjs` | Revu tool sets, damaged ones included |
| `tests/scales-test.mjs`, `tests/carry-test.mjs` | scales in a PDF; lining up two revisions |
| `tests/overlay-test.mjs`, `tests/overlay-meet-test.mjs`, `tests/overlay-keep-test.mjs` | an overlay: lined up by itself, whether the lines meet, which sheets of a newer copy are the same |
| `tests/dark-test.mjs` | the colours of a dark drawing |
| `tests/offline-try-test.mjs`, `tests/offline-mixed-test.mjs` | the offline copy: nothing under `/try/` gets into it, it is never made of two versions, and one that finds no room leaves nothing behind |
| `tests/offline-asks-test.mjs`, `tests/release-test.mjs` | a new version asks once, and not on top of what somebody has open; what goes up when the app is published |
| `tests/export-test.mjs`, `tests/secured-test.mjs`, `tests/office-test.mjs`, `tests/off-layers-test.mjs` | what is exported: editable, flattened, from a secured PDF, to Word and Excel, and without what lies on a layer that is off |
| `tests/desktop-test.ps1`, `tests/setup-test.ps1` | the Windows program and its setup |
| `tests/sheets-test.mjs` | sheet numbers read off title blocks; layers a joined PDF forgot to list |
| `tests/shared-test.mjs` | what the features of 0.8 share: days, names, jobs, trades, words not sent, two copies of a drawing put together |
| `tests/alike-test.mjs` | counting a symbol: what is found, matched with its code and asked about, against the made-up sheets of `tests/make-symbols.mjs` |
| `tests/alike-odd-test.mjs` | the same on sheets that are drawn in odd ways, each made in the test: a slanting viewport, a white patch over old lights, a plan plotted twice, dashed lights, circuits beside the code, legends of single words |
| `tests/setcheck-test.mjs` | the check of a drawing set: what is read off made-up title blocks of many kinds, and which findings come of it |
| `tests/replies-test.mjs` | replies written into a PDF, read back, answered as Revu does it and written again; one of its files was answered in Revu itself |
| `tests/stamp-test.mjs` | review stamps: where they go on a set, what is on them, and that their date stays |
| `tests/trades-test.mjs`, `tests/defects-count-test.mjs` | defects by trade: what the next pin gets, what goes on whose list, and the numbers against a count of their own over many days |
| `tests/pin-columns-test.mjs` | trade, due date and status of a pin in the PDF as columns of Revu, and back |
| `tests/off-layers-test.mjs` | what lies on a layer that is switched off comes off the sheets a trade gets, and nothing else does |
| `tests/heavy/lists-memory.mjs` | how much memory the lists for the trades take. It starts a Chrome of its own. Given the folder of an untouched 0.7.1 it compares the two on dense sheets and needs 10 GB of memory free |
| `tests/split-test.mjs` | two drawings side by side: what tells their names apart comes first in the headings |
| `tests/crash-test.mjs` | a browser that is closed, killed or crashed: what Redline knows of it at the next start |
| `tests/last-words-test.mjs` | the page goes while the browser's store is still busy: what was on the screen half a second before is there again |
| `tests/leaves-test.mjs` | what leaves with a PDF: nothing in it that is no longer to be seen or was taken back |
| `tests/unkind-test.mjs` | files from somebody unkind: shown as what they are or left out |
| `tests/style-test.mjs`, `tests/offline-quick-test.mjs` | what the style sheets cost while somebody draws, and how the offline copy finds its files |

`node tests/run-node.mjs` runs all of them that end in `.mjs`, each with what it needs: four at a time, and one by one those that start a browser. It prints one line for each. With part of a name behind it only those are run.

The app itself is tested in a browser of its own, with a script and pictures in `tests/out`:

```powershell
node tests/drive.mjs tests/features/basics.js
```

Add `--phone`, `--ipad`, `--dark` or `--size 1180x820`. There is one script for each feature in `tests/features`; all of them can run side by side. `together.js` and its four sisters have what is new in 0.8 on one drawing. `same-as-07.js` has none of it on a drawing: such a one is kept and exported to the byte as 0.7.1 did it. `old-data.js` opens what versions 0.6.1 and 0.7.1 left on a device and in a backup, and compares what is exported from it byte for byte.

What needs a PC to itself is in `tests/heavy`, to be run one at a time with 10 GB of memory free: `node tests/drive.mjs tests/heavy/find-count-large.js` counts on a sheet of 900,000 drawing steps, `node tests/heavy/lists-memory.mjs` measures the memory that lists for the trades take. Four more work at random beside an account of their own: `walk-test.mjs` does everything a person can do with drawings, `kill-test.mjs` kills the page in the middle of it, `two-people-test.mjs` sends one PDF back and forth between two people, and `update-test.mjs` goes from 0.7.1 to this version and back.

The drawings the scripts use are in `tests`; those of the defects are made by `node tests/make-defects.mjs`, those for two sheets by `node tests/make-split.mjs`.

## Limits worth knowing

Those of the five new things of 0.8.0 are in their sections above, under *What it does not do*.

- Text markups cannot be turned, and characters outside standard Latin become `?`.
- Find sees typed text and AutoCAD's hidden SHX text. Lettering that is only lines, with nothing hidden behind it, cannot be found.
- Stickers you cut yourself are pictures (sharp, but not line work). Symbol sets are line work.
- A markup that is locked in Revu takes no reply. Markups Redline has no tool for (stamps, snapshots, turned text) can be moved but not restyled.
- A count cannot sit inside a Revu group unless it is the first in it: Revu would add its ticks to another count.
- Locked Revu markups are left alone. If you restyle a filled box that a locked note lies on, the box covers the note.
- A symbol or pin that was only moved in Revu is still a symbol or pin here. If it was commented on, locked or turned there, it comes back as a Revu markup, with nothing lost.
- The eraser works on pen and highlighter strokes only, and what is left of a stroke becomes strokes of its own.
- Dashes are drawn to suit the sheet size and the line width. If a markup is restyled in Revu, Revu redraws it with its own fixed dash lengths: the same line type, a little finer on a big sheet.
- PDFs protected by a reader of their own (some standards) can only be opened in that reader.
- A web app cannot appear in the iOS "Open in…" menu. Open PDFs from inside Redline.

## Libraries

- [PDF.js](https://mozilla.github.io/pdf.js/) (Apache 2.0)
- [pdf-lib, cantoo fork](https://github.com/cantoo-scribe/pdf-lib) (MIT)
