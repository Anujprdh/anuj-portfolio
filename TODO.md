# Worth adding later

Not in scope for the six phases; noted while building so they aren't lost.

## Awaiting your sign-off

**Hotspot map for the new desk photo** — now built and live, but these were my
choices, not yours. Each one is a `target` field in `content/images.json` →
`hotspots.items`, so changing any of them is a one-word edit:

| Object in the photo | Opens | Why |
|---|---|---|
| **Monitor** | Enters the desktop | The main path. Visually dominant, as specified. |
| Framed print above the monitor | Projects | Work put up on the wall to be looked at. |
| Desk calendar, right | Experience | Dates and a history — the most literal match on the desk. |
| Keyboard | Contact | Where you'd type a message from. |
| Headphones on the pegboard | Skills | The weakest of the six. Say the word and it can move. |
| Glass, bottom right | About | "Sit down with a drink and read about me." |
| Mouse | *nothing* — cursor easter egg only | Measured and sitting in the manifest, ready for the easter egg below. |

Resume has no hotspot — it has a desktop icon like everything else, and a
seventh marker started to make the photo look busy.

**The keyboard's Search hotspot is below the fold on a widescreen window.** The
photo is taller than it is wide, so filling the window crops it, and the monitor
and keyboard are further apart than any 16:9 crop is tall. Lower `screenAt` in
`content/images.json` to bring the keyboard into shot at the cost of the top of
the frame, or supply a wider version of the photo — an AI "uncrop"/"outpaint"
pass on the same image would fix it outright.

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
