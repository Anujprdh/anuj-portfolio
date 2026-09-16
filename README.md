# Anuj Pradhan — Portfolio

A retro-computing "desk scene" portfolio. Boot screen → photographic
electronics workbench → camera push into the monitor → a windowed retro OS
holding the real content.

Plain HTML, CSS and vanilla JavaScript. **No build step, no npm, no framework.**

---

## Running it locally

```bash
cd anuj-portfolio
python3 -m http.server 8000
# then open http://localhost:8000
```

Or double-click **`serve.command`** in Finder — it does the same thing and
opens the browser for you.

### Why not just double-click `index.html`?

All the site's text lives in `/content/*.json` and is read with `fetch()`.
Browsers block `fetch()` on `file://` URLs, so opening the file directly shows
a "BOOT HALTED" card with these instructions on it. Any static server works;
GitHub Pages is a static server, so the deployed site has no such problem.

---

## Deploying to GitHub Pages

1. Create a repo and push this folder to it.
   ```bash
   git init
   git add .
   git commit -m "Portfolio"
   git branch -M main
   git remote add origin https://github.com/Anujprdh/<repo-name>.git
   git push -u origin main
   ```
2. On GitHub: **Settings → Pages → Build and deployment**
   → Source: *Deploy from a branch* → Branch: `main`, folder: `/ (root)` → Save.
3. It goes live at `https://anujprdh.github.io/<repo-name>/` in about a minute.

Every path in the project is relative (`css/…`, not `/css/…`), which is what
makes a project-subfolder URL like that work. Don't change them to absolute.

> If you name the repo `Anujprdh.github.io` it serves from the root domain
> instead, with no subfolder.

---

## Adding or editing content

**You should never have to touch a `.js` file to change what the site says.**

| File | What's in it |
|---|---|
| `content/site.json` | Name, title, email, links, meta description |
| `content/boot.json` | The boot log lines, timings, START card text |
| `content/about.json` | Bio paragraphs, education, certifications, languages |
| `content/experience.json` | Roles and their bullet points |
| `content/projects.json` | Every project |
| `content/skills.json` | Skill drawers and their contents |
| `content/contact.json` | Contact copy and the Formspree endpoint |
| `content/music.json` | What you listen to — **every string in it is a placeholder** |
| `content/images.json` | The image manifest, plus where the monitor screen and the clickable objects sit inside the desk photo — see below |

### Adding a project

Append an object to `items` in `content/projects.json`:

```json
{
  "id": "my-project",
  "title": "My Project",
  "subtitle": "One line under the title",
  "category": "Embedded",
  "dates": "2026",
  "summary": "One sentence for the card in the grid.",
  "thumb": "myproject-thumb",
  "gallery": ["myproject-1", "myproject-2"],
  "what": "What it is.",
  "problem": "The problem it solves.",
  "tech": ["ESP32", "C"],
  "achievements": ["…"],
  "skills": ["…"],
  "links": { "github": "https://github.com/…", "demo": null }
}
```

Then add `myproject-thumb` and each gallery key to `content/images.json`.
`category` must be one of the strings in the `categories` array (add a new one
there first if you need it). Set `"github": null` for a hardware project with
no repo. **That's it — no code change.**

### Linking straight to something

The address bar carries the window. **`#/projects/impactiq` opens that project
directly** — no boot sequence, no camera move — which is what you want when a
job application links one piece of work. The hash is rewritten as you open
windows, so whatever is on screen can be copied out of the address bar and sent.

| Link | Lands on |
|---|---|
| `#/about`, `#/skills`, `#/contact`, … | that window |
| `#/projects/<id>` | that project, `id` being the one in `projects.json` |

`?nointro` goes to the desk scene without the boot sequence, and `?nointro=os`
to the desktop. Both are mostly for not sitting through the intro on every
reload while building.

### Adding an image

Every image is referenced by a *key*, never by a path. Add an entry to
`content/images.json`:

```json
"myproject-1": {
  "src": "assets/img/projects/myproject-1.jpg",
  "alt": "A sentence describing the photo for screen readers.",
  "w": 1600, "h": 1000,
  "label": "MY PROJECT PHOTO 1"
}
```

If the file isn't there yet, the site draws a labelled placeholder box at the
right aspect ratio instead of a broken-image icon. Drop the file in later and
it appears — nothing else to change. `"preload": true` makes the boot progress
bar wait for that image (only `workbench` has it).

### Moving a hotspot, or what's on the monitor

The bottom of `content/images.json` describes where things are **inside the desk
photo**, as 0–1 fractions of it — `0.5` means halfway across. Nothing here is
duplicated in the CSS, so these are the only numbers to change.

- **`screen`** — the monitor's glass, where the desktop is drawn. This monitor
  faces the camera square on, so it is a plain rectangle with no corner list and
  no skew. Measured off the photo's own pixels. Only worth touching if the photo
  is re-cropped.
- **`clock`** — the face of the little digital clock on the riser. A live time
  is drawn over it so it is not frozen at the minute the photo was taken.
- **`hotspots.items`** — the clickable objects. Change a `target` to point an
  object at a different window, or nudge `left/top/width/height` to move the
  box. `"target": null` means the object is measured but nothing is drawn for it.
- **`lamp`** — the centre of the warm light wash over the scene.

The current map: the monitor opens the desktop, the green wall calendar →
Projects, the pens on the riser → Experience, the AirPods-and-phone tray →
Contact, the headphones → Music, the desk calendar → Resume, and the glass →
About. Every section also has an icon on the desktop itself, so nothing is ever
only reachable behind a hotspot.

The keyboard and the mouse are measured in the manifest but have no target:
they sit below the crop on a widescreen window, and a hotspot nobody can see
that can still be tabbed to is worse than no hotspot. Search is on the desktop.

### How the photo is framed

The photo is **taller than it is wide (736 × 785)**, so filling a widescreen
window means cropping it — roughly the bottom fifth of the desk goes, taking the
keyboard and mouse with it. That is the deliberate choice: filling the frame
matters more than those two hotspots.

Two values control it:

- **`"fit": "cover"`** — fill the window and crop. `"contain"` instead shows the
  whole photo and fills the surround with a blurred, horizontally stretched copy
  of itself, with the photo's edges feathered into it. Use that if the keyboard
  ever needs to be reachable again.
- **`"screenAt": 0.38`** — where the monitor's screen sits vertically in the
  viewport, `0` top, `1` bottom. Raising it shows more wall above the monitor;
  lowering it shows more desk below. The framing is recomputed from this on
  every resize, so the monitor is always whole whatever shape the window is — a
  fixed crop cannot manage that, because how much of the photo survives depends
  on the window's proportions.

**A wider photograph would remove the trade-off entirely** — the same picture
extended sideways, which is what an AI "uncrop" or "outpaint" pass does. Nothing
would need cropping and the keyboard would come back.

Mobile is a separate layout path and is not built yet (Phase 5). None of this
applies there.

---

## What I still need from you

Drop these into the paths below. **Nothing needs renaming in code** — the
manifest already points at these exact filenames.

| File to supply | Path | Target size | Notes |
|---|---|---|---|
| **Desk photo — bigger version** | `assets/img/desktop.png` | **~1600 × 1700**, JPEG **quality 75–80, under 450 KB** | **Supplied, but at 736 × 785**, so it is being blown up roughly 2× and looks soft. Everything is measured against this exact framing, so a larger version of *the same image* is a one-file swap with no code change. It is also a 780 KB PNG — the same picture as a JPEG would be a fraction of that, and it is the one asset the boot bar waits on. |
| Waving hand GIF | `assets/img/wave.gif` | 240 × 240, **transparent background**, under 300 KB | Optional. Sits beside "Hi, I'm" in the Welcome window. Until the file exists the line simply closes up — nothing looks broken. See "About the GIF" below. |
| Photo of you | `assets/img/portrait.jpg` | 800 × 800 square, under 120 KB | About window |
| ImpactIQ thumb | `assets/img/projects/impactiq-thumb.jpg` | 640 × 400, under 90 KB | Project grid card |
| ImpactIQ photos ×3 | `assets/img/projects/impactiq-1/-2/-3.jpg` | 1600 × 1000, under 250 KB each | Rig, wiring, dashboard |
| API thumb | `assets/img/projects/api-thumb.jpg` | 640 × 400 | |
| API screenshots ×2 | `assets/img/projects/api-1.png`, `api-2.png` | 1600 × 1000 | Front end + FastAPI docs page |
| Student DB thumb + shot | `assets/img/projects/studentdb-thumb.jpg`, `studentdb-1.png` | 640 × 400 / 1600 × 1000 | Terminal session |
| Rectifier thumb + photos ×2 | `assets/img/projects/rectifier-thumb.jpg`, `rectifier-1.jpg`, `rectifier-2.jpg` | 640 × 400 / 1600 × 1000 | Breadboard, multimeter reading |
| Cube thumb | `assets/img/projects/cube-thumb.jpg` | 640 × 400 | |
| Social share card | `assets/img/og-card.jpg` | 1200 × 630 | Optional; shown when the link is pasted into Slack/LinkedIn |
| Resume | `assets/anuj-pradhan-resume.pdf` | — | Linked from the Resume window and About |

### Text placeholders still to fill in

| Placeholder | Where | What it needs |
|---|---|---|
| `PLACEHOLDER_GITHUB_IMPACTIQ` | `content/projects.json` | Repo URL |
| `PLACEHOLDER_GITHUB_BACKEND_API` | `content/projects.json` | Repo URL |
| `PLACEHOLDER_DEMO_BACKEND_API` | `content/projects.json` | Live demo URL, or `null` |
| `PLACEHOLDER_GITHUB_STUDENT_DB` | `content/projects.json` | Repo URL |
| `PLACEHOLDER_GITHUB_SPINNING_CUBE` | `content/projects.json` | Repo URL |
| `PLACEHOLDER_FORMSPREE_ENDPOINT` | `content/contact.json` | `https://formspree.io/f/xxxxxxx`, or set `"enabled": false` |
| `og:url` | `index.html` | The live GitHub Pages URL, once it exists |

### Compressing the desk photo

Under 450 KB matters more than any other single thing for load time. `sips`
ships with macOS, so nothing needs installing:

```bash
sips -Z 2400 -s format jpeg -s formatOptions 78 \
     original.jpg --out assets/img/workbench.jpg
ls -lh assets/img/workbench.jpg    # aim for under ~450 KB
```

`-Z 2400` scales the longest side to 2400px and keeps the aspect ratio.

Photos carry EXIF metadata including GPS coordinates. Before this goes in a
public repo, check and strip it:

```bash
mdls -name kMDItemLatitude -name kMDItemLongitude assets/img/workbench.jpg
```

If that prints coordinates rather than `(null)`, re-export the photo from
Preview (**File → Export**, untick *Location information*) — `sips` does not
reliably remove it.

### About the GIF

A waving-hand GIF can go beside your name on the monitor screen. Three things
determine whether it looks good:

- **Transparent background.** A GIF with a white box around it will look pasted
  onto the screen. GIF transparency is 1-bit, so edges against the dark screen
  may look jagged — if you have the source video, send that instead and it can
  become a WebM/APNG with proper soft edges.
- **Size.** Looping GIFs get heavy fast. Under 300 KB; trim to 1–2 seconds.
- **Reduced motion.** A GIF cannot be paused, so it ignores
  `prefers-reduced-motion`. The site handles this with a `<picture>` element
  that serves a still first frame (`wave-still.png`) to anyone who has that
  setting on. The still is generated from your GIF with
  `sips -s format png wave.gif --out wave-still.png`.

---

## Project layout

```
index.html            One page; boot / scene / OS are regions inside it
serve.command         Double-click to run locally
css/
  reset.css           Browser defaults flattened
  theme.css           EVERY colour, font, space, easing curve — edit here
  scene.css           Boot sequence + workbench stage
  os.css              Retro desktop shell + window contents
  responsive.css      Breakpoints; mobile is a separate path, not a squeeze
js/
  utils.js            Shared helpers, on window.AP.util
  content.js          JSON loading + the image manifest
  boot.js             Boot sequence and START card
  scene.js            Workbench, parallax, hotspots   (Phase 2)
  os.js               Desktop shell and what is in each window
  windows.js          Window manager: open/focus/drag/minimise/close
content/              All copy, as JSON
assets/img/           Photos and screenshots
assets/icons/         Hand-drawn SVG — no icon library
DECISIONS.md          Judgement calls and why
TODO.md               Worth adding later
```

There is no bundler, so the scripts load in order as `<script defer>` tags and
share one global, `window.AP`. Load order is set in `index.html` and matters:
`utils.js` must come first.

---

## Build status

- [x] **Phase 0** — scaffold, content layer, image manifest
- [x] **Phase 1** — preloader and boot sequence
- [x] **Phase 2** — workbench scene, parallax, hotspots, camera push
- [x] **Phase 3** — OS shell, windows, taskbar, CRT
- [x] **Phase 4** — content windows
- [ ] **Phase 5** — mobile path, accessibility, performance
- [ ] **Phase 6** — handoff
