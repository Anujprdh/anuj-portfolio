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
