# Redline

Simple PDF markup for site work on iPad, iPhone and PC. Clouds, callouts, arrows and text; your own legend symbols as stickers; numbered pins with site photos; measuring that catches the lines of the drawing; several drawings open side by side; a table of all markups; form filling and signing; a site report in Word, PDF or Excel. Markups save as real PDF markups that Revu can edit, and markups made in Revu can be edited here.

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
| F10 | The menus |

In a browser tab a few keys belong to the browser: Ctrl+W, Ctrl+Tab, Ctrl+Shift+Tab and Ctrl+Shift+N. In the Windows program they are Redline's.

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

### Publishing an update

The `app` folder is the whole app: plain files, no build step. After changing anything in it:

```powershell
node tools/publish.mjs
```

That refreshes the offline file list and uploads the `app` folder to the `gh-pages` branch of the GitHub repository `abbasalawie-art/redline`, which is what the address serves. The site updates within a minute or two. Redline looks for the new version whenever it is opened or brought back to the front while online, and moves onto it a few seconds later. If you are in the middle of something it asks first. A device keeps a new version only if every file of it arrived whole; otherwise it goes on with the one it has and tries again later. Copies older than 0.5.1 only switch on the launch after they find it: close Redline fully (swipe it away) and open it again.

`node tools/publish.mjs --dry` lists what would go up without uploading. The rest of the project (plan, tools, tests) is on the `main` branch; save it with a normal `git commit` and `git push`.

### Quick look on the iPad without hosting

With the iPad on the same Wi-Fi as this PC:

```powershell
node tools/serve.mjs --lan
```

Open `http://<this PC's IP address>:5173` in Safari on the iPad. This is for a look only: it needs the PC running, and offline use and installing properly need the `https://` address above.

## Using it

On the iPad and the phone, what has no button of its own is behind ⋯. On a PC the same lines are in the menus: *Drawing scale* under Measure, *Back up or restore* under File, *Compare* is **Document › What changed**.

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
| Pin | Tap. A numbered marker appears and a sheet opens for its status, a note and photos. |
| Measure | Length (drag), Run (tap along a cable route, then Done), Area (tap the corners) or Count (tap each item). The scale comes from the PDF where it has one (see Measuring). |
| Lock | Keeps the current tool on instead of dropping back to Select. |

Tapping the tool that is already on turns it off and goes back to Select. A button with a small corner mark holds more than one tool: tap it, then pick the one you want (for example Arrow, Line or Polyline). On a phone **All tools** shows every one with its name.

- Pinch to zoom and two fingers to move the page, in any tool.
- After an Apple Pencil touches the screen, the Pencil draws and a finger moves the page (change this under ⋯ › Settings).
- The options bar changes the selected markup, or the next one you draw. What there is no room for is behind its last button, *More options*. Each tool remembers its own options.
- **★ Save** in the options bar keeps a tool with its colours and sizes. Saved tools are at the top of the Symbols tray.
- **Style** in the options bar sets the line type of a line, arrow, polyline, box, ellipse, polygon, cable run or area: solid, dotted, short dash, dashed, dash dot, centre line or long short. They are the same six dashed styles Revu has, and Revu shows them as its own.
- **Snaps** and **Level and upright**: see Snaps below.
- Everything is saved on the device as you go. **Files** lists what is stored.

### Several drawings open

Each PDF you open gets a tab, on the PC and the iPad. On the phone, **Files** lists them under *Open now*. A tab keeps its drawing as you left it: the place, the markups, Undo. Closing one asks nothing, because the drawing stays under **Files** with its markups. If its PDF does not have the last markups yet, a message says so, with a **Save** button. After a restart the tabs are there again.

If you close the Windows program while open PDFs do not have the last markups, it names them and asks once: **Save all**, **Close without saving** or **Go back**. Redline keeps the markups either way.

In a browser a drawing is open in one window at a time. Opened in a second one, the first stores it and puts it down.

### Snaps

While you set a point (Length, Run, Area, Line, Box and so on), Redline catches the lines of the drawing itself: **Endpoint, Midpoint, Intersection, Centre, Quadrant, Perpendicular, Nearest**. A green mark and its name show what is caught. **Tab** goes to the next one nearby, **Alt** held down turns them off, **F3** switches them on and off; which kinds there are is in the status bar and under **View › Snaps**. On a touch screen a magnifier shows the point under your finger.

They need a PDF plotted from CAD. A scan has no lines to catch, and the status bar says so.

Battens, tray and piers that stand in a row each have their own ends and middle, and a line with dashes is one line. A PDF does not always say which of the two a row of strokes is. Where Redline cannot tell, it offers the end of every stroke.

**Level and upright** (F8): a line drawn within a few degrees of level or upright becomes exactly so, and a symbol or pin placed nearly in line with another clicks into line, with a blue guide.

### Markups table

**Alt+L**, or the *Markups* button at the bottom, opens a table under the drawing with every markup: subject, sheet, comments, measured, author, date, status, colour. Type in **Filter**, choose who made them or which status, press a heading to sort. A row picks the markup and brings up its sheet; Shift and Ctrl pick several, over any number of sheets, and Delete, a colour or a status then goes for all of them. The total says how many have no scale. **Excel** and **Site report** work from here too. The phone has it as a list.

### Panels

The strip at the left opens **Files, Sheets, Layers, Symbols, Properties, Measurements** and **Find** beside the drawing, one at a time; the drawing makes room. **Properties** holds the comment on a markup, what it measures, who made it, its layer, status and the replies from Revu. **Measurements** has the scale and the sums for the sheet.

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
- **Replies** made in Revu can be read here, not written.
- **Put it back** returns a markup to how it was in the file.
- Stamps, snapshots, photos, turned text and boxes with several text styles have no tool here. They can be moved, deleted, copied and given a status, as a picture.
- Locked and hidden markups are left alone.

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

- A **pin** is a numbered marker with a status, a note and photos. Tap a selected pin again to change them.
- **Status:** Open, Fixed or Not accepted. Fixed pins turn green with a tick, not-accepted ones amber with a cross, and the date of the change is kept. On a return visit, filter the list to Open and work down it.
- **Photos:** as many as you like on one pin. After taking or choosing a photo you can **draw on it** (circle the fault, point at it) before it is kept, and again later with *Draw on it*. Closing the box keeps the photo too; only *Cancel* drops it.
- **Export** adds a page at the back of the PDF for each photo, with its number, status and note (this can be turned off). Open the file in Redline again and those pages are taken off and the photos go back on their pins. A photo page stays if its pin was changed or deleted in Revu, or if somebody marked the page up.
- The markups table (on the phone the list) shows every pin, measurement and note. Tap a row to jump to it.
- **Counts** in the list are per page and for the whole drawing: every symbol placed, and everything ticked off with the Count tool.
- **Word report**, **PDF report** and **Excel** build a site report: pins grouped by status (open first), each with its note, a picture of where it is on the drawing and its photos; then counts, measurements and notes. Markups that came with the PDF and have not been changed here are left out of the Word and PDF reports, which say how many there are. Markups you gave a status are listed with it. Once a symbol is in the report, its count is of the whole drawing, as in the list and the legend. Excel lists them all.
- **Report details** sets what goes at the top: title, job number, site address, who prepared it, company and logo. Job number and address are kept with the drawing; the rest is the same for every report.

### Counting

**Measure › Count**, then tap each item on the drawing: every downlight, every outlet. Each tap leaves a tick and the options bar shows the running total. **Counting** names what you are counting; **New count** starts another. Tap a finished count to move it, rename it, or **Add more**. In Revu it arrives as Revu's own count.

### Legend with counts

⋯ › **Legend with counts** puts a table on the sheet: every symbol placed and everything counted, with how many of each. It keeps itself up to date as you mark up. The options bar sets whether it covers this sheet or the whole drawing, its size, and what each line is called.

### Sheets, links and layers

- **Sheets** (Alt+T) and the page button show sheet names (E101, E102 and so on). They come from the PDF's bookmarks and page labels, or are read off the title blocks where it has none. The list can be filtered by typing.
- **Links** in the PDF work: tap one to go to that sheet, and the arrow that appears takes you back. ⋯ › *Show links on this page* lights them up.
- **Layers** lists the layers the drawing was plotted with. Switch them one by one, or **Hide the background** to leave only the services. This changes the view here and the pictures in a report; an exported PDF keeps every layer.

### Moving to a new revision

⋯ › **Bring markups to a new revision**, and choose the new PDF. Check which sheet goes where, then every markup is put on the new drawing. If the plan has moved on the sheet, or the new sheet is another size or turned, the markups go with it. A bar then steps through them one by one: keep, move or delete. The old drawing stays as it was.

### Laying one drawing over another

**Overlay another PDF** (⋯, or **Document** on a PC), and choose the architect's plan or another trade's. It lies under your lines in one colour, and you mark up as before. Up to four can lie over a drawing at once.

- It lines up by itself, by the words and lines both sheets have, also when it is plotted at another scale or the sheet is turned. The bar under the drawing says how that went: green when it fits, amber when you should check it, red when it could not be done.
- **Line up** does it by hand. *Match points*: click a corner on the overlay, then the same corner on your drawing. One pair moves it, a second far away sets size and turn as well, and the lines close by settle the rest. *Drag it* slides it over. The bar says whether the lines meet.
- **Fade** and the colour are in the bar, the eye hides it, x takes it off, and Undo brings it back. "…" has the rest: its own colours, on top of your lines or under them, another page.
- **What changed** in the bar shows two revisions against each other: what both have is grey, what is only in this drawing blue, what is only in the overlay orange. It compares how dark lines and words are, not their colours: a line that only went from red to blue can stay grey. A wall that is black on one sheet and grey on the other shows in colour, though it has not moved. ⋯ › **Compare with another revision** starts there.
- When you open a newer copy of the drawing, the overlay stays where the sheet is the same. Where it has changed, the bar asks you to line it up again.
- A normal export leaves the overlay out and says so. **With the overlay** in the Export box puts it on a page of its own behind each sheet, as a layer that Revu can switch off. Redline opens such a file as a drawing with its overlay again, and Save keeps it in. If the overlay is not on this device, Save asks before it takes it out of the file.

Snaps catch the lines of your drawing, not those of the overlay. A scan can be laid over too, but it often has to be lined up by hand.

### Dark drawings

**Dark drawing** (⋯, **View** on a PC, or Settings) shows the sheet dark with light lines, as in AutoCAD. Black lines are white, colours keep their hue and about the contrast they had on paper. Photos stay as they were taken. It is only a way of looking: what you export, print or save is white paper as always. It has nothing to do with Dark mode, which is for the window round it.

### Backup

⋯ › **Back up or restore** (also at the foot of the Files screen). **Make a backup** puts every drawing, markup, photo, tray symbol and setting on the device into one zip file: save it to OneDrive. **Restore** brings one back. It adds what is missing and updates drawings that are newer in the backup, and never deletes anything. A drawing that was changed both here and in the backup is kept twice, the one from the backup with that in its name. It is also the way to move everything to another device. A backup holds everything in memory while it is made, so with many large drawing sets on an iPad it can fail: remove what you no longer need first. If something in a backup finds no room when you restore it, the rest comes in all the same and Redline names what is missing: make room and restore the same backup once more.

### Measuring

Drawings plotted from CAD usually carry their true scale, and Redline uses it. The title block is read as well: if it says something else (1:100 printed on a sheet plotted at 1:50) you are told before you measure. A sheet with several views at different scales measures each view at its own. A measurement that runs from one view into another, or lies outside them all, says which scale it was measured at.

Where the PDF has no scale, the one in the title block is offered. You can also set it yourself (⋯ › *Drawing scale*), for this page or every page. If the PDF is a reduced print, draw a Length over a dimension you know, tap it, and tap **Calibrate**. Choose mm or m beside the figure, or type it with its unit. The scale it comes to is shown before you set it, with the length as it was understood where a figure can be read in two ways (12,000 m (12 m)), and Redline asks first when no drawing is made at that scale. Changing the scale updates the measurements already drawn, and Undo puts both back. On a sheet with several views you are asked first, because one scale set by hand then goes for all of them. You are asked too when a scale for every page would change other sheets. A scale set by hand is kept in the exported file. Measurements made in Revu keep the scale they were made at.

In Revu, lengths, runs, areas, sketches to scale and counts arrive as Revu's own measurements, with their values in its columns.

### Forms and signing

Fillable PDFs show their fields tinted blue. In Select, tap a field to type, tick or choose. What you typed is kept however you close the box. Answers are written into the PDF's own form fields on export, or made permanent with *Flattened*. A checklist can be added to a drawing with *Sheets › + › Add a PDF*, more than once: each copy keeps its own answers. Place your signature from the Symbols tray.

### Pages

**Sheets** (or the sheet number) lists the pages with small pictures. *Turn, move, pull out, delete* and **+** at its top act on the page you are viewing, and on a PC the same is under **Document**: Turn, move Earlier or Later, add a Blank page, Add a PDF at the end, Pull out pages into a new PDF, Delete. What was only on the other sheets does not go into a pulled-out PDF, form answers included, except the names of bookmarks. Page changes cannot be undone, and text notes stay upright when a page is turned, so turn pages before marking them up.

### Finding, retyping and copying text

- **Find** (Ctrl+F) searches every page, including lettering AutoCAD draws as lines (SHX fonts), where the PDF was plotted with its hidden text. Matches are highlighted and the bar at the top steps through them.
- **Text › Retype**: tap a line of typed text and it is covered with a white patch carrying the same words, ready to change. On drawings whose text is drawn as lines, drag a box instead to cover it and type on top. The old text is covered, not removed: this is not redaction.
- ⋯ › **Text to Word** copies the words of the PDF into a Word file. Layout, tables and pictures are not kept.

### Export

**Export** gives *Editable markups* (Revu can still move and restyle them; the file keeps the drawing's name) or *Flattened* (burnt into the page; named "… (flattened)"). Opening an exported file in Redline again, on any device, brings the markups back as editable, with their symbols and photos.

## What is where

```
app/            the app (this is what gets hosted)
  js/           geometry, shapes, viewer, tools, export … see PLAN.md section 6
  vendor/       PDF.js (draws pages) and pdf-lib (writes markups), bundled for offline use
desktop/        the Windows program and its setup
tools/          local server, offline-list builder, publisher, symbol-set maker
tests/          export tests and test drawings
kits/           symbol sets made from legends (private: git ignores this folder)
```

## Tests

```powershell
node tests/export-test.mjs tests/test-2page.pdf tests/out/check.pdf
```

Writes every kind of markup onto a normal page and a rotated page, reads them back, and checks nothing is lost: markups, symbols, photos, the drawing scale and the page count. `tests/secured-test.mjs` does the same on an author-locked PDF (it takes an input and an output file too), and `tests/office-test.mjs` writes a sample Word and Excel file.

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
| `tests/offline-try-test.mjs`, `tests/offline-mixed-test.mjs` | the offline copy: nothing under `/try/` gets into it, and it is never made of two versions |
| `tests/desktop-test.ps1`, `tests/setup-test.ps1` | the Windows program and its setup |
| `tests/sheets-test.mjs` | sheet numbers read off title blocks; layers a joined PDF forgot to list |

The app itself is tested in a browser of its own, with a script and pictures in `tests/out`:

```powershell
node tests/drive.mjs tests/features/basics.js
```

Add `--phone`, `--ipad` or `--dark`. There is one script for each feature in `tests/features`.

## Limits worth knowing

- Text markups cannot be turned, and characters outside standard Latin become `?`.
- Find sees typed text and AutoCAD's hidden SHX text. Lettering that is only lines, with nothing hidden behind it, cannot be found.
- Stickers you cut yourself are pictures (sharp, but not line work). Symbol sets are line work.
- Replies to a markup can be read but not written, and they are not brought over to a new revision. Markups Redline has no tool for (stamps, snapshots, turned text) can be moved but not restyled.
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
