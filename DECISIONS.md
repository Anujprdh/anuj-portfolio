# Decisions

Every judgement call, and why. Newest phase at the bottom.

---

## Phase 0 — Scaffold

**A local server is required; `file://` will not work.**
The brief asked for "runs by opening index.html". It can't, and nothing can
make it. All content is in `/content/*.json` read via `fetch()`, and every
browser blocks `fetch()` on `file://` as a security rule — there is no flag a
visitor would sensibly set. The alternatives were worse: inlining the JSON into
JavaScript would break "edit content without touching code", and a build step
that compiles JSON into JS would break "no build step". So the site detects the
failure and shows a **BOOT HALTED** card with the exact two commands to fix it,
and ships `serve.command` as a double-click. GitHub Pages is a static server, so
the deployed site is unaffected. This is the one place the brief and reality
disagreed.

**Classic `<script>` tags with one global (`window.AP`), not ES modules.**
ES modules would be the modern choice, but `<script type="module">` is *also*
blocked on `file://`, and it gives up nothing here — there is no tree-shaking
without a bundler anyway. One global namespace keeps the page to one name.
Load order is declared in `index.html`; `utils.js` first.

**An image manifest (`content/images.json`), not raw `<img src>`.**
Asked for, and it pays for itself: a missing file renders a labelled
placeholder at the real aspect ratio, so the layout is already correct before
the photos arrive and dropping each one in is a one-step swap. It also puts
every `alt` string in one reviewable place.

**All content JSON was written up front, not just Phase 1's.**
`projects.json`, `skills.json` and the rest already hold the real copy even
though nothing renders them until Phase 4. Cheap now, and it means Phase 4 is
pure rendering with no content decisions left in it.

**Bio copy is a first draft in your voice, not filler.**
`about.json` and the project `problem` fields are written as if you wrote them.
Read them and change anything that doesn't sound like you — that's what they're
there for. The facts in them are only the ones you supplied.

---

## Phase 1 — Preloader and boot sequence

**Progress is weighted, not counted.**
Eight JSON files and one 400 KB photograph are not equal work. Counting files
would put the bar at 90% before the only slow asset started. Weights are in
`boot.js` → `WEIGHT` (json 1, fonts 2, image 6). The denominator grows when
`images.json` parses and reveals how many preloads there are, so the bar can
visibly slow mid-run — which is what an honest loader does.

**Web fonts are part of the progress, via `document.fonts.ready`.**
Otherwise the START card paints in the fallback serif and re-renders a beat
later. Cheap to wait for; jarring not to.

**The log animation and the downloading run concurrently.**
`boot.json` is fetched alone first (nothing can be drawn without it), then the
remaining assets start loading *without* being awaited while the log plays.
Awaiting everything first would have meant a frozen screen followed by a log
animation over an already-full progress bar.

**The minimum duration is 1.8s and it is skipped for anyone who asked.**
The floor only applies to a visitor watching the full sequence. Pressing skip,
returning within the session, or having `prefers-reduced-motion` on all bypass
it — imposing a "deliberate" minimum on someone who just told you to hurry up
is the wrong reading of the request.

**Escape skips too, not just the button.**
Same affordance, no mouse. It also means the skip is discoverable by the people
most likely to want it.

**Skip is remembered in `sessionStorage`, not `localStorage`.**
The intro is the first impression and it is worth seeing once per visit. Per
*visit*, not once ever: `localStorage` would mean someone who came back a month
later never sees the thing you built. Closing the tab resets it.

**Stalled assets have an 8-second ceiling.**
`withTimeout()` in `utils.js`. If the workbench photo hangs, the bar is snapped
to 100%, a warning goes to the console, and the visitor gets the START card
anyway. A portfolio that can be held hostage by one slow request is worse than
one showing a placeholder.

**A missing image resolves rather than rejects.**
`preloadImage()` resolves `{ok: false}` on error. During development *every*
photo is missing; a boot screen that fails on that would be useless to build
against.

**The boot node is removed from the DOM after the fade, not just hidden.**
It is a fixed, full-viewport layer with an `aria-live` region in it. Left in
place it would sit in the accessibility tree and on top of the scene forever.

**The log is `role="log"` with `aria-live="polite"`.**
Polite, not assertive: a screen reader should finish its sentence rather than
be interrupted seventeen times by device enumeration.

**Terminal green is `#8fce9b`, not `#00ff00`.**
Real phosphor green on a dark ground is genuinely hard to read for long. The
muted green holds the reference and clears WCAG AA against the boot background.

**Device list is your actual hardware.**
ESP32-S3, MPU-6050, BMP280, SSD1306, PCA9685 — the parts from ImpactIQ. An
engineer reading the boot log will recognise them, and it quietly says what the
site is about before the first window opens.

---

## Asset change — the desk photo

**The desk photo replaced the first workbench photo (your call, and the right one).**
The monitor in it is a near-rectangular panel of flat blue, which is a far
better compositing surface than a monitor already full of code: live HTML can
sit on it at close to full opacity and still read as being *on* the screen.
The warm lamp also does most of the work the CSS lamp-glow layer was going to
have to fake.

**The screen rectangle lives in `content/images.json` → `screen`, not in CSS.**
Fractions of the photo rather than pixel values in a stylesheet, so re-cropping
or re-shooting the photo is a matter of re-measuring rather than hunting through
CSS. Phase 2 revised what is stored there — see below.

**No component drawers in the new photo, so the hotspot map has to change.**
The original plan mapped drawers → Skills, notebook → Resume, tablet →
Contact, soldering iron → Projects. None of those objects exist in this photo.
Proposed remap, pending your sign-off, is in TODO.md.

**Screen copy lives in `site.json` → `screen`.**
Name, role, focus, location, nav labels, call to action. Same rule as
everything else: text is content, not code.

---

## Phase 2 — Workbench scene

**The stage is the photo's aspect ratio, and everything is positioned in
percentages of it.**
This is the idea the whole file rests on. `.scene__stage` is sized with
`max(100vw, 100vh * ar)` so it always covers the viewport while keeping the
photo's exact shape. Stage and photo being the same shape means the screen
overlay, every hotspot and the lamp glow can be placed with the plain fractions
out of `images.json` and stay correct at every window size. The alternative —
`object-fit: cover` on the image and working out where the photo actually
landed — needs JS layout maths on every resize and is wrong for a frame
whenever it runs late. There is no resize handler in `scene.js` at all.

**The stage is centred with a `-50%` transform, not with grid or flex.**
`place-items: center` looks like the obvious way to centre it. It isn't: an item
larger than its container gets clamped to the start edge by the alignment
rules, so the photo anchored to the top-left and the parallax drifted a black
wedge in from the opposite side. Caught on the first screenshot. A translate has
no such clamp.

**The screen overlay is clipped to a measured quadrilateral, not skewed as a
rectangle.**
The monitor is not square to the camera — its top edge falls at about -6.4° and
its bottom at about -10°, so it is a trapezoid, and no single skew sits on all
four edges at once. Every attempt left a bright sliver of the real screen along
one edge and an overhang onto the bezel along another. So `images.json` now
stores the bounding box *and* the four real corners, the overlay is clipped to
those with `clip-path`, and the skew is applied to the copy inside it instead.
The clip gets the edges exactly right; the skew only has to make the text look
like it is lying on the glass, which one angle does well.

**The screen geometry was measured off the photo's pixels, not by eye.**
The first values were eyeballed and visibly wrong once composited. They are now
found by isolating the blue panel, taking the longest run per column, and
least-squares fitting the top and bottom edges over the solid interior only —
the partial columns at the extreme left and right otherwise drag the fit. Worth
knowing if the photo is ever re-cropped: the numbers are reproducible, not
taste.

**Transform order in the camera push is load-bearing.**
`scale()` sits *before* the push translate in the list, which means the
translate is applied in unscaled units and is simply "move the screen's centre
to the stage's centre". With the scale after it, the same translate would have
to be pre-multiplied by the zoom to land in the same place. The current order is
the one where the numbers in `cameraPush()` are the obvious ones.

**The stage carries no CSS transition by default.**
It is added by `body[data-stage="pushing"]`. Left on permanently, every mouse
move would be animated over `--d-camera` and the parallax would swim. The push
switches it on, forces a style flush, and only then changes the transform.

**The push is ended by a timer, with `transitionend` as a shortcut.**
`transitionend` fires per property and is not fired at all if the tab is
backgrounded mid-transition, which would strand the visitor on the scene
forever. The timer is what is actually relied on.

**Hotspots are `<button>`s, and the decorative ones are not rendered.**
Buttons give keyboard focus, Enter/Space and screen-reader semantics for free.
The mouse in the photo has its geometry measured and sitting in the manifest but
nothing is drawn for it — a disabled button that announces itself and then does
nothing is worse than no button. It is there for the easter egg in TODO.md.

**The discoverability marker is a ring, not a dot.**
A filled amber dot on the lit lampshade read as a dead pixel on the photograph.
A ring with a real drop shadow reads as something sitting on top of the photo,
which is what it is.

**The monitor hotspot sits behind the screen overlay.**
The overlay is itself a target, so clicking the glass anywhere enters and the
nav buttons on it still win, because `onActivate` takes the closest
`[data-target]` to whatever was clicked. The hotspot behind it then only catches
the bezel — and it is what gives keyboard users a focusable way in.

**Parallax is skipped, not just shortened, for reduced motion and touch.**
A pointer that cannot hover has nothing to track. The rAF loop also parks itself
once the drift settles rather than running at 60fps forever.

---

## Phase 3 — The retro desktop

**The monitor shows the real desktop, not a title card.**
The screen used to hold a blue welcome panel and the OS only appeared after the
camera push. It now shows the desktop itself, because that is what makes the
scene read as a computer that is switched on rather than a poster of one. The
same `buildShell()` renders both: once full size into `#os`, once inert and
scaled down onto the glass. They cannot drift apart, because they are the same
code — what you are looking at before you click is what you get.

**The palette deliberately breaks from the rest of the site.**
Everything outside the monitor is a dark room lit by one lamp. The OS is light,
warm grey and high contrast — a lit screen in that room. Keeping the site's dark
amber theme inside the monitor would have been more "consistent" and would have
thrown away the one thing that sells the composite. All the OS tokens are scoped
to `.os-shell` so none of it leaks into the boot screen or the scene.

**The preview is scaled, not reflowed.**
It is laid out at a fixed virtual width and scaled with a transform. A reflowed
miniature would rearrange itself — different window sizes, wrapped chrome — and
stop matching what the click opens. Its virtual HEIGHT is left to float so the
scale stays uniform: the shell is a `1fr` desktop over an `auto` taskbar, so
extra height is simply more desktop, and nothing is stretched.

**The desktop is fitted to the quad's interior, not its bounding box.**
Skewing a box the full height of the screen's bounding box pushes its
lower-left corner out through the clip — which is exactly where the taskbar
lives, so the taskbar vanished. The skewed box is sized to the average of the
quad's two vertical edges and centred between them instead.

**The glass unfolds during the camera push.**
The clip opens out to a plain rectangle and the desktop straightens up while
the stage scales, so what fills the viewport at the end is a square screen
rather than a trapezoid full of tilted text. The alternative was snapping it
square at the end of the move, which reads as a glitch.

**No CRT scanlines on the preview.**
At preview size a 1px scanline lands between device pixels and beats against
the skew into moiré. It is on at full size, where it lands on whole pixels, and
there is a switch for it in the tray.

**Windows are `<section aria-label>`, not `role="dialog"`.**
These are non-modal panes — several can be open, and the desktop behind them is
still live. `dialog` would announce and trap them as modal, which would be a
lie. Dragging uses Pointer Events with `setPointerCapture`, so mouse, pen and
touch are one code path and the drag survives the pointer outrunning the bar.

**Project detail windows are registered on demand.**
One window per project, created the first time it is opened, so each can be
focused, minimised and closed independently like anything else on the desktop
rather than being a mode inside the Projects window.

**Links to placeholder URLs are not rendered at all.**
Every project still carries `PLACEHOLDER_` strings for its repo. A button that
navigates to nothing is worse than no button, so `linkOut()` returns nothing
until a real URL is there.

**`?nointro` was built here rather than left in TODO.md.**
It was already on the list, and without it the scene could not be reached in
development without sitting through the whole boot sequence on every reload.
`?nointro=os&open=projects` lands directly on a window.

**Correction to Phase 2: the screen's side edges are not vertical.**
The first fit assumed the glass had vertical left and right edges and only its
top and bottom were tilted. It does not — the monitor is slightly rotated, and
its left edge is about 5° off vertical, which is why the overlay still hung
over the bezel on one side after Phase 2 called it done. All four edges are now
line-fitted separately and intersected for the corners, so the quad in
`images.json` is a real quadrilateral rather than a tilted rectangle.

---

## Asset change — the second desk photo

**The straight-on photo replaced the angled one (your call, and it removes a
whole class of problem).** The first monitor was rotated and photographed at an
angle, which is why its screen needed a four-corner clip, a skew on the copy
inside it, and a fitted content box to keep the taskbar from being pushed out
through the clip. This monitor faces the camera square on, so the screen is a
plain rectangle: no `corners`, no `skewDeg`, no unfolding during the camera
push. Several of the fiddliest pieces of Phase 2 and 3 are now simply unused.

**The photo is CONTAINED, not covering.**
It is 736 × 785 — taller than it is wide. Covering a 16:9 viewport with it means
showing about 53% of its height, and the monitor and the keyboard are 59% apart,
so there is no crop that keeps both. Cropping to the monitor would throw away
the desk the scene is named after. So the whole photo is shown, fitted, and the
surround is filled with a blurred, darkened, scaled-up copy of the photo itself
— which reads as the unlit rest of the room rather than as letterboxing. The
manifest says which behaviour a photo wants via `fit`, so a landscape
replacement can go back to full-bleed without a code change.

**The backdrop is a real `<img>`, not a pseudo-element.**
It was a `::before` with `background-image: var(--backdrop)` first. The class
and the custom property were both applied and it still painted nothing. Not
worth more time to diagnose when an element does the job, is inspectable, and
lets the stacking order be stated outright.

**The desk clock is relit with the real time.**
A clock frozen at the minute the shutter fired is exactly the detail that tells
a visitor the whole scene is a flat picture. Its face is covered with live
digits, hours above minutes as the real one reads, in the same blue. It is
`aria-hidden` — a screen reader announcing the time on every tick is noise, and
the taskbar carries a real clock. The tick is aligned to the top of each minute
rather than polled on an interval, because minutes are all it shows.

**The photo is credited on the page, not only in the README.**
It is not Anuj's photograph and it is the first thing anyone sees. The credit
string lives in the manifest next to the image, so it cannot drift away from
the file it describes.

---

## The desktop moved onto the monitor

**Clicking the monitor no longer replaces the page — it moves the camera in and
leaves the monitor in shot.** The screen is fitted *inside* the viewport rather
than made to cover it, and held back a further 12%, so a rim of the photograph
stays visible all the way round. It reads as a screen on a desk that you have
walked up to, rather than as the page having been swapped out.

**There is now exactly one desktop, and it never moves.** It used to be built
twice — an inert miniature on the glass, and a second live copy in a
full-viewport `#os`. Entering now just wakes the one on the glass: `inert` comes
off, the placeholder window is swapped for a managed one, and the clock starts.
`#os` and its stylesheet block are gone. Two copies of the same thing that have
to agree is a bug waiting to happen; the miniature is now the real desktop, seen
from across the room.

**Anywhere outside the screen is the way back out**, plus Escape. The desktop
swallows its own clicks, so backing out cannot fire from inside a window. The
desktop is put to sleep rather than destroyed, so going back in is instant.

**The framing is anchored to the screen, not to a fixed point in the photo.**
A fixed focal fraction cannot work when the photo is cropped to fill the window:
how much of it survives depends on the window's proportions, so a value that
frames it well on a laptop cuts the top off the monitor on an ultrawide. The
offset is computed from where the screen needs to land — `screenAt` of the
viewport height — and clamped so the photo still reaches every edge.

**The photo is cropped, and that loses the keyboard. Stated plainly rather than
worked around.** The monitor and the keyboard are about 59% of the photo's
height apart and no widescreen crop is that tall, so "fills the window" and "the
keyboard is clickable" cannot both be true of this image. Filling the window was
the explicit ask, so that is what it does, and every section has a desktop icon
regardless. The honest fix is a wider photograph, and `fit` and `screenAt` are
in the manifest so it is one value either way.

**Search builds its index from the content JSON at open time.**
Not from an index file of its own, which could fall out of step with what the
windows actually show. Every word of a query has to appear in an entry, so a
second word narrows rather than widening the way OR would.

**`music.json` ships as all placeholders, and says so in the window.**
Inventing someone's taste in music and leaving it to be discovered later is
worse than an obviously empty box.

---

## Framing the portrait photo, and a scaling bug it exposed

**Windows were being placed with scaled pixels and sized with unscaled ones.**
The desktop lives inside a CSS transform — shrunk onto the monitor in the desk
shot, grown again when the camera moves in — so `getBoundingClientRect` reports
scaled pixels while every `width`, `left` and `top` written to a window is in
unscaled ones. Mixing them pushed the first window off the right-hand edge as
soon as the zoom was not 1:1, and made dragging jump under the pointer.
`offsetWidth`/`offsetHeight` are layout values and ignore the transform, so
placement uses those, and a `scaleOf()` helper converts only where a pointer
position genuinely has to cross between the two spaces.

**The photo is contained, not cropped, because the keyboard is a hotspot.**
Filling the window was asked for and tried. It cannot work here: the monitor and
the keyboard are about 59% of the photo's height apart and no widescreen crop is
that tall, so filling the frame always costs one of them. Since the keyboard
opens Search, showing the whole photo won.

**What is left either side is a stretched copy of the photo, not a cropped one.**
Stretching horizontally keeps every row of the backdrop at the same height as
the same row of the sharp photo in front of it, so where one fades into the
other the content lines up. A cover crop slides vertically and the seam shows.
The photo's own edges are feathered into it with a mask, and the framed-card
shadow is gone — a picture floating on a background is the thing this should
least look like.

**`fitZoom` buys the size back.** The photo is allowed to grow past the viewport
and be clipped, trading the plain wall at the top and the mat edge at the bottom
for a bigger desk. The ceiling is not a matter of taste: past about 1.24 the
wall calendar and the keyboard start being cut, and both are hotspots. That is
written down next to the value.

---

## Filling the frame, and giving up the keyboard

**The photo fills the window and the bottom of the desk is cropped away.**
Asked for directly, with the keyboard and mouse accepted as the cost. The
monitor and the keyboard are about 59% of the photo's height apart and no
widescreen crop is that tall, so this was always one or the other; filling the
frame won. Both objects keep their measurements in the manifest with a null
target, so nothing is drawn for them — a hotspot that cannot be seen but can
still be reached with Tab is worse than no hotspot. Search is on the desktop.

**The screen rectangle was wrong by two pixels and it showed.**
A sliver of the photo's own screen was visible down the left-hand edge, and the
overlay was five pixels narrow. The earlier measurement had been taken by
sampling a few scan lines by eye. All four edges are now found by scanning
outward until the warm bezel turns into the cool screen and taking the median
across the entire edge, which puts every edge within a pixel. At this scale two
pixels is a bright line against a dark desktop, so it is worth the rigour.

---

## Phase 4 — The content windows

**The Projects window now does what its own copy promised.**
The intro has said "filter by category or by technology" since Phase 0 and
nothing filtered anything. Category is a row of buttons because there are three;
technology is a text field because there are dozens, and it matches on the tech
list and the title rather than on the prose — searching "esp32" should find the
board, not a paragraph that happens to mention it. Featured work sorts first, so
the capstone is never buried by whatever order the JSON is in.

**Every field in the content files is now rendered.**
`featured`, `categories`, `subheading` and each project's `skills` were all
being carried and never shown. Content that exists but never appears is worse
than content that is missing: it looks finished in the file and is invisible on
the site. Only `heading` is still unused, deliberately — the window's own title
bar already says what the window is.

**Skill drawers are `<details>`, not a bespoke accordion.**
The copy calls them drawers, so they open and close like drawers. `<details>`
brings the expand/collapse semantics with it — keyboard, screen reader,
find-in-page — and none of that had to be reimplemented. The first is open so
the window is never just a stack of closed labels.

**The resume is an `<object>`, not a link and not an `<iframe>`.**
`<object>` renders the PDF inline where the browser can and falls back to
whatever is nested inside it where it cannot — including right now, when the
file does not exist yet. No feature detection, and no broken grey frame in the
case that is currently the common one.

**Contact leads with the address and a copy button.**
Copying an email is the thing people actually came to do. The clipboard API
throws on an insecure origin, so the fallback selects the address instead of
failing silently.

**START opens a Start menu.**
It opened the Welcome window before, which is not what a Start button does
anywhere. It also carries the only signposted way back out to the desk —
clicking the photograph works and so does Escape, but neither announces itself.

**Deep links are the point of the window manager.**
`#/projects/impactiq` skips the boot sequence and the camera move entirely and
opens that project, because someone following a link from a job application
wants the work, not the intro. The hash is rewritten with `replaceState` as
windows open, so the address bar always describes what is on screen without
filling the back button with history.

---

## The third desk photo, and a monochrome desktop

**The photo is landscape now, which retires the whole framing saga.**
736 × 450 fills a widescreen window losing only a thin strip of wall and floor,
so cover works with every hotspot in shot and no compromise to document. It is
served as a 92 KB JPEG made from the supplied PNG, not the PNG itself: a quarter
of the weight, and no space in the filename to trip up a URL.

**The screen is the lit area, and the panel's black border is left showing.**
Found by walking inward across the bezel and the thin black border to the first
lit pixel, taking the most common result across each whole edge. The bottom edge
needed its own pass: the lower bezel is in shadow and a naive scan from outside
read the shadow as the border. Real panels have a black border; covering it
made the desktop look pasted on.

**One maximised window instead of a desktop of floating ones.**
Asked for, after the Henry Heffernan reference: a sidebar with the name and the
page list, long-form serif pages beside it, a status bar, and the window
maximised on arrival. The window manager stays, so it still minimises, restores,
closes and drags like a desktop window; pages change inside it rather than each
opening a window of its own. Deep links, the Start menu, the desktop icons and
the hotspots all go through one `navigate(route)`.

**Projects are a long article with numbered figures, not cards and filters.**
That is how the reference writes its work up, and it reads better than a grid
when the projects need paragraphs. The filter row became the category sub-list
under Projects in the sidebar.

**No colour at all.** Asked for white, not blue-and-white. Emphasis is weight,
underline and inversion — black fill, white text — which is how a one-bit
screen would have had to do it. The hotspot markers on the photo went white to
match, and the lamp glow was turned down to a third because the photo was
wanted darker, not brightened back up.

**No clock, for now.** The taskbar clock is gone and the manifest has no `clock`
block, so nothing is drawn over the flip clock in the photo. The overlay code is
still there, switched off, because it is one manifest entry to bring back.

**The sidebar is spaced for this monitor, not for a generic one.**
This panel is wide and short, and the first pass ran Contact, Resume and Search
off the bottom. The name went onto one line and the list tightened until all of
it fits.

---

## Back to the retro desktop, and the screen taken to the bezel

**The monochrome single-window design was reverted, at Anuj's call.** `os.js`,
`os.css`, the projects intro, the hotspot colours and the font request went back
to the teal-and-amber desktop from Phase 4, exactly as it was. What stayed from
that round: the landscape photo, its four hotspots (mic, phone, tablet, books),
and the dimmer lamp glow, which was about the photo being too bright rather
than about the UI. The notes on the monochrome design above are left in place
as a record of what was tried.

**The screen now covers the panel's black border — reversing the call made a
round ago.** Leaving that border showing looked right from across the room and
wrong up close: at 6x zoom a 4px border is a 25px dark band between the desktop
and the bezel, and it read as a misalignment, which is what was reported. The
rectangle now runs from the inner edge of the bezel on all four sides, found by
walking outward from the screen until the bezel starts. A half-pixel bleed hides
the JPEG's soft transition; the right and bottom edges needed a full pixel,
because a thin line still showed there at 1920 x 1080 — the lower bezel is in
shadow, so its edge is the softest. Checked by sampling across all four seams at
1280, 1440, 1512 and 1920 wide rather than by eye.

**Bug: every hotspot opened the last window that had been open.**
Reported as tablet, phone and mic all opening Skills. Opening a window writes
its name into the address bar for deep linking, and entering the desktop let
the address bar win over the hotspot that was clicked. Pulling back out to the
desk never cleared it, so after one window every hotspot reopened that window.
Two fixes: an object clicked on the desk always wins, and the address bar is
only read when nothing was asked for (a deep link, or the monitor itself); and
returning to the desk clears the hash. Reproduced and verified by clicking the
hotspots in sequence in a real browser, not by reading the code.
