# Worth adding later

Not in scope for the six phases; noted while building so they aren't lost.

## Awaiting your sign-off

**Hotspot map for the new desk photo** — now built and live, but these were my
choices, not yours. Each one is a `target` field in `content/images.json` →
`hotspots.items`, so changing any of them is a one-word edit:

| Object in the photo | Opens | Why |
|---|---|---|
| **Monitor** | Enters the desktop | The main path. Visually dominant, as specified. |
| Green 2022 calendar on the wall | Projects | Your pick. |
| Pens on the riser | Experience | Your pick. |
| AirPods-and-phone tray | Contact | Your pick — the things you'd actually reach for to answer someone. |
| Keyboard | *nothing* — below the crop | Was Search. Filling the frame crops the bottom of the desk away; Search is on the desktop instead. |
| Headphones on the pegboard | Music | Your pick. |
| Desk calendar, right | Resume | Freed up when Experience moved to the pens. The only printed thing left on the desk. |
| Glass, bottom right | About | "Sit down with a drink and read about me." |
| Mouse | *nothing* — below the crop | Measured and sitting in the manifest, ready if the framing ever changes. |

**A wider version of the photo would be the single biggest improvement.** It is
736 × 785 — taller than it is wide — so filling a widescreen window crops the
bottom of the desk away, which is where the keyboard and mouse went. An AI
"uncrop"/"outpaint" pass that extends the same picture sideways to roughly 16:9
would let it fill the frame with nothing lost, bring both back, and be close to
a straight file swap. It is also still only 736px wide, so it is being blown up
about 2x either way.

Say the word if you'd rather move any of these.

## Content
- Swap the first-draft bio in `about.json` for your own wording.
- Real ImpactIQ numbers — sample rate, sensor range, how many runs. Specifics
  are what separate a capstone description from a capstone.
- A short "what I'd do differently" line per project. Reads as senior.

## Features
- Deep links: `#/projects/impactiq` opening that window directly, so a project
  can be linked in an application. The window manager is in place now, and
  `?nointro=os&open=<id>` already does most of it — this is the tidy URL form.
- Window resizing by the bottom-right corner. Dragging, focus, minimise and
  maximise are done; resize is the one classic behaviour still missing.
- A Start menu behind the START button. It opens the Welcome window today.
- If the waving GIF works, a second idle GIF that fires after 30s of no input.
- A wallpaper pattern or logo on the desktop, the way every machine of that era
  had one. Plain teal is honest but a little bare.
- Sound: a soft CRT power-on thunk and key clicks, **off by default**, with a
  persistent mute toggle. Never auto-play.
- A real `konami`-style easter egg in the OS — a terminal window that accepts a
  handful of commands (`ls`, `cat about.txt`, `whoami`).
- Print stylesheet so `Cmd-P` on the site produces something resume-shaped.

## Engineering
- Generate the boot device list from `skills.json` so the two can't drift.
- A tiny `check-assets.html` page that lists every manifest key and whether the
  file exists — faster than hunting the console.
- Responsive images (`srcset`) for the workbench photo: a 1200px version for
  laptops would halve the load on the majority of visitors.
- Self-host the two fonts. Removes two DNS lookups and the Google dependency,
  and makes the site work offline.
- A GitHub Action that fails the build if any `PLACEHOLDER_` string survives
  into `main`.

## Nice-to-have polish
- Idle behaviour: after 60s untouched, the CRT dims like a screensaver.
- Window positions remembered in `localStorage` between visits.
- The lamp hotspot toggling a "lights off" mode that darkens the scene and
  makes the monitor the only light source.
