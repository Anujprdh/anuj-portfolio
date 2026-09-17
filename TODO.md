# Worth adding later

Not in scope for the six phases; noted while building so they aren't lost.

## Awaiting your sign-off

**Photo credit.** The page still says "Photograph sourced from Pinterest." — that
was true of the previous photo. If this one is yours, delete `credit` from the
`desk` entry in `content/images.json` and the line disappears.

## Content
- **`content/music.json` is entirely placeholders.** Every string in it says so
  on the page. It is the one window that will read as unfinished to a visitor.
- Swap the first-draft bio in `about.json` for your own wording.
- Real ImpactIQ numbers — sample rate, sensor range, how many runs. Specifics
  are what separate a capstone description from a capstone.
- A short "what I'd do differently" line per project. Reads as senior.

## Features
- Draw the live time over the flip clock in the new photo. The overlay exists;
  it needs a `clock` block in `content/images.json` measured off that clock.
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
- Responsive images (`srcset`) for the desk photo, once a larger version exists.
- Self-host the two fonts. Removes two DNS lookups and the Google dependency,
  and makes the site work offline.
- A GitHub Action that fails the build if any `PLACEHOLDER_` string survives
  into `main`.

## Nice-to-have polish
- Idle behaviour: after 60s untouched, the CRT dims like a screensaver.
- Window positions remembered in `localStorage` between visits.
- The lamp hotspot toggling a "lights off" mode that darkens the scene and
  makes the monitor the only light source.
