/* ---------------------------------------------------------------------------
   scene.js — the workbench stage.

   The desk photograph fills the viewport, live HTML sits on the monitor's
   screen, and the objects on the desk are clickable. Moving the mouse drifts
   the whole scene a little; clicking the monitor pushes the camera into it and
   hands over to the OS.

   The one idea worth knowing before reading this file: .scene__stage is sized
   to the photo's exact aspect ratio and scaled up until it covers the viewport.
   Because the stage and the photo are always the same shape, anything pinned to
   the photo — the screen, every hotspot, the lamp glow — can be positioned in
   plain percentages taken straight from content/images.json. Nothing has to be
   recomputed on resize, and there is no JS layout maths anywhere below.
   --------------------------------------------------------------------------- */

(function (AP) {
  'use strict';

  const { $, el, clamp, lerp, prefersReducedMotion, isTouch, isMobileLayout } = AP.util;

  /* How far the scene drifts with the pointer, as a percentage of the stage.
     The stage is drawn OVERSCAN% larger than it needs to be, and the drift is
     capped at half of that, so the photo's edges can never come into view. */
  const OVERSCAN = 6;
  const DRIFT = OVERSCAN / 2 - 0.4;

  /* Damping for the pointer follow: each frame moves this fraction of the
     remaining distance. Lower is heavier and slower to settle. */
  const DAMP = 0.075;

  /* Below this the drift is imperceptible, so the loop parks itself rather
     than running forever at 60fps for nothing. */
  const REST = 0.0005;

  let stage = null;
  let geom = null;
  let rafId = null;
  let pushing = false;

  /* The screen overlay and its two jobs: screenEl carries the clip onto the
     monitor's real edges, skewEl tilts the desktop inside it. fitPreview
     rescales the miniature desktop when the window size changes. */
  let screenEl = null;
  let skewEl = null;
  let fitPreview = () => {};

  /* The desk clock in the photograph, relit with the real time. */
  let clockEl = null;
  let clockTimer = null;

  /* The desktop on the glass, and how to wake it up. There is only one — the
     camera moves in on it rather than handing over to a second copy. */
  let activatePreview = () => {};
  let deactivatePreview = () => {};
  let zoomed = false;
  let focusOffset = '0%';

  /* How much of the viewport the monitor's screen fills once the camera has
     arrived. Short of 1 on purpose: a rim of the photograph stays visible all
     the way round, so it still reads as a screen on a desk rather than as the
     page having simply been replaced. */
  const FILL = 0.88;

  /* Where the monitor's screen sits vertically in the viewport, 0 = top,
     1 = bottom. Overridable per photo from the manifest. Lower values push the
     monitor up the frame and bring more of the desk below it into shot. */
  let screenAt = 0.32;

  /* Target is where the pointer says to be, current is where we actually are;
     the gap between them is the whole parallax effect. Both are -1..1. */
  const target = { x: 0, y: 0 };
  const current = { x: 0, y: 0 };

  /* --- Build ------------------------------------------------------------- */

  function pct(n) {
    return `${(n * 100).toFixed(3)}%`;
  }

  /* Position an absolutely-placed element onto a rect given in photo
     fractions. Every overlay in the scene goes through here. */
  function place(node, rect) {
    node.style.left = pct(rect.left);
    node.style.top = pct(rect.top);
    node.style.width = pct(rect.width);
    node.style.height = pct(rect.height);
    return node;
  }

  function buildScreen(screenGeom) {
    /* What sits on the glass is the real desktop — the same shell os.js builds
       for full screen, rendered inert and scaled down — not a picture of it.
       So the thing you are looking at before you click is the thing you get. */
    const { frame, fit, activate, deactivate } = AP.os.buildPreview();
    fitPreview = fit;
    activatePreview = activate;
    deactivatePreview = deactivate;

    /* Two nested elements on purpose. The screen is a trapezoid in the
       photograph, so the CLIP has to stay unskewed to land on its real edges,
       while the desktop inside it is skewed to look like it is lying on the
       glass. One element cannot do both. */
    skewEl = el('div', { class: 'screen__skew' }, [frame]);

    screenEl = el('div', { class: 'scene__screen', dataset: { target: 'os' } }, [skewEl]);
    place(screenEl, screenGeom);

    const corners = screenGeom.corners;
    if (corners) {
      screenEl.style.clipPath =
        `polygon(${corners.map(([x, y]) => `${x}% ${y}%`).join(', ')})`;

      /* The desktop must fill the QUAD, not the quad's bounding box. Skewing a
         box the full height of the bounding box pushes its lower-left corner
         out through the clip — which is exactly where the taskbar lives, so the
         taskbar vanished. Size the skewed box to the average of the quad's two
         vertical edges instead, centred on the midpoint between them, and the
         whole desktop lands inside the glass. */
      const [tl, tr, br, bl] = corners;
      const leftH = bl[1] - tl[1];
      const rightH = br[1] - tr[1];
      const mid = ((tl[1] + bl[1]) / 2 + (tr[1] + br[1]) / 2) / 2;
      const h = (leftH + rightH) / 2;
      skewEl.style.top = `${(mid - h / 2).toFixed(3)}%`;
      skewEl.style.height = `${h.toFixed(3)}%`;
    }
    skewEl.style.transform = `skewY(${screenGeom.skewDeg || 0}deg)`;

    return screenEl;
  }

  /* The photographed desk clock, running. Its face is covered with a live one
     rather than being left frozen at whatever minute the shutter caught — a
     stopped clock is the kind of detail that quietly tells a visitor the whole
     scene is a flat picture.

     Returns null when the manifest has no clock block, so a photo without one
     simply has no clock and nothing else has to change. */
  function buildClock(clockGeom) {
    if (!clockGeom) return null;

    const hh = el('span', { class: 'clock__digits' });
    const mm = el('span', { class: 'clock__digits' });

    /* aria-hidden: it is scenery. A screen reader announcing the time every
       time it ticks would be noise, and the OS taskbar carries a real one. */
    /* Hours above minutes, stacked, because that is how the clock in the
       photograph reads — one pair of digits per row, not HH:MM on a line. */
    const node = el('div', { class: 'scene__clock', 'aria-hidden': 'true' }, [hh, mm]);
    place(node, clockGeom);
    if (clockGeom.skewDeg) node.style.transform = `skewY(${clockGeom.skewDeg}deg)`;

    const pad = (n) => String(n).padStart(2, '0');
    const paint = () => {
      const now = new Date();
      let h = now.getHours();
      if (clockGeom.hour12) h = h % 12 || 12;
      hh.textContent = pad(h);
      mm.textContent = pad(now.getMinutes());
    };
    paint();

    /* It only shows hours and minutes, so align the tick to the top of the
       next minute instead of polling on an arbitrary interval. */
    const align = () => {
      const ms = 60000 - (Date.now() % 60000);
      clockTimer = setTimeout(() => { paint(); align(); }, ms + 50);
    };
    if (clockTimer) clearTimeout(clockTimer);
    align();

    clockEl = node;
    return node;
  }

  function buildHotspot(spot) {
    /* Geometry for the decorative objects is measured and kept in the manifest,
       but nothing is drawn for them yet — a disabled button that announces
       itself to a screen reader and then does nothing is worse than no button.
       The mouse easter egg in TODO.md is where this becomes useful. */
    if (!spot.target) return null;

    /* A real <button>: keyboard focus, Enter/Space and screen-reader semantics
       all come free, which a clickable <div> would have to reimplement badly. */
    const node = el('button', {
      type: 'button',
      class: `hotspot hotspot--${spot.id}`,
      dataset: { target: spot.target },
      'aria-label': spot.hint ? `${spot.label} — ${spot.hint}` : spot.label,
    }, [
      el('span', { class: 'hotspot__ring', 'aria-hidden': 'true' }),
      el('span', { class: 'hotspot__label', text: spot.label }),
    ]);
    return place(node, spot);
  }

  function build() {
    const images = AP.content.get('images');
    const photo = AP.content.meta('desk');

    geom = images.screen;

    /* Hotspots go in BEFORE the screen so the screen paints on top of the
       monitor hotspot: the hotspot then only catches the bezel around the
       glass, and the nav buttons on the glass stay clickable. */
    stage = el('div', { class: 'scene__stage' }, [
      AP.content.image('desk', { eager: true, class: 'scene__photo' }),
      el('div', { class: 'scene__lamp', 'aria-hidden': 'true' }),
      buildClock(images.clock),
      el('div', { class: 'scene__hotspots' },
        images.hotspots.items.map(buildHotspot)
      ),
      buildScreen(geom),
    ]);

    /* Aspect ratio drives the cover sizing in CSS; the lamp position drives
       the warm wash; overscan is what gives the parallax room to move without
       ever showing the photo's edge. All data, no magic numbers in the CSS. */
    if (typeof photo.screenAt === 'number') screenAt = photo.screenAt;

    stage.style.setProperty('--ar', (photo.w / photo.h).toFixed(4));
    if (photo.fitZoom) stage.style.setProperty('--fit-zoom', String(photo.fitZoom));
    stage.style.setProperty('--overscan', (1 + OVERSCAN / 100).toFixed(4));
    stage.style.setProperty('--lamp-x', pct(images.lamp.x));
    stage.style.setProperty('--lamp-y', pct(images.lamp.y));

    const sceneEl = $('#scene');

    /* A portrait photograph cannot cover a landscape viewport without throwing
       away either the top or the bottom of the desk, so the manifest says which
       it wants. 'contain' shows the whole photo and fills the surround with a
       blurred, darkened copy of itself — which reads as the dark room the desk
       is standing in rather than as empty letterboxing. */
    const contained = photo.fit === 'contain';
    sceneEl.classList.toggle('is-contained', contained);

    sceneEl.replaceChildren(
      contained
        ? el('img', {
            class: 'scene__backdrop', src: photo.src, alt: '',
            'aria-hidden': 'true', decoding: 'async',
          })
        : null,
      stage,
      el('div', { class: 'scene__vignette', 'aria-hidden': 'true' }),
      /* Photo credit, if the manifest carries one. Kept small and out of the
         way, but on the page rather than only in the README — the photograph
         is the first thing a visitor sees and it is not Anuj's. */
      photo.credit ? el('p', { class: 'scene__credit', text: photo.credit }) : null
    );

    /* The miniature desktop is scaled to the screen box, which is a fraction
       of the viewport, so it has to be re-fitted whenever that changes. */
    frameScene();
    fitPreview();
    window.addEventListener('resize', () => { frameScene(); fitPreview(); });
  }

  /* Decide how the photo is framed when it is cropped to fill the viewport.

     A fixed focal fraction cannot work here: how much of a photo survives the
     crop depends on the window's shape, so a value that frames it nicely on a
     laptop cuts the top off the monitor on a wide one. This anchors the framing
     to the SCREEN instead — put the screen's centre at screenAt of the viewport
     height, then clamp so the photo still reaches every edge. Whatever the
     window, the monitor is whole and as much desk as will fit sits under it. */
  function frameScene() {
    if (!stage || zoomed || pushing) return;

    const H = stage.offsetHeight;          /* layout height, before transforms */
    const vh = window.innerHeight;
    const centre = geom.top + geom.height / 2;

    const want = vh * screenAt - (vh / 2 + (centre - 0.5) * H);
    const limit = Math.max(0, (H - vh) / 2);

    focusOffset = `${(clamp(want, -limit, limit) / H * 100).toFixed(3)}%`;
    stage.style.setProperty('--focus', focusOffset);
  }

  /* --- Parallax ----------------------------------------------------------- */

  function tick() {
    current.x = lerp(current.x, target.x, DAMP);
    current.y = lerp(current.y, target.y, DAMP);

    stage.style.setProperty('--px', `${(current.x * DRIFT).toFixed(4)}%`);
    stage.style.setProperty('--py', `${(current.y * DRIFT).toFixed(4)}%`);

    const settled =
      Math.abs(target.x - current.x) < REST && Math.abs(target.y - current.y) < REST;

    rafId = settled ? null : requestAnimationFrame(tick);
  }

  function wake() {
    if (rafId === null && !pushing) rafId = requestAnimationFrame(tick);
  }

  function onPointerMove(e) {
    /* Normalise to -1..1 from the centre of the viewport. The scene moves
       AGAINST the pointer, which is what reads as depth rather than as the
       page sliding around. */
    target.x = -clamp((e.clientX / window.innerWidth) * 2 - 1, -1, 1);
    target.y = -clamp((e.clientY / window.innerHeight) * 2 - 1, -1, 1);
    wake();
  }

  function onPointerLeave() {
    target.x = 0;
    target.y = 0;
    wake();
  }

  function startParallax() {
    /* No parallax where it would be wrong: a pointer that cannot hover has
       nothing to track, and reduced-motion means exactly this. */
    if (prefersReducedMotion() || isTouch() || isMobileLayout()) return;
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    document.addEventListener('pointerleave', onPointerLeave);
  }

  function stopParallax() {
    window.removeEventListener('pointermove', onPointerMove);
    document.removeEventListener('pointerleave', onPointerLeave);
    if (rafId !== null) cancelAnimationFrame(rafId);
    rafId = null;
  }

  /* --- Camera push -------------------------------------------------------- */

  /* Scale and shift the stage so the monitor's screen rect fills the viewport,
     then hand over. The maths is only the two lines in the middle:

       k  — how much bigger the screen rect has to get to cover the viewport.
       T  — how far the screen's centre is from the stage's centre, which is
            also the viewport centre, so moving by -T centres the screen.

     Both are expressed against the stage's own box, so they stay correct at
     any window size without being recalculated.  */
  function cameraPush(then) {
    if (pushing) return;
    pushing = true;
    stopParallax();

    if (prefersReducedMotion()) {
      finish(then);
      return;
    }

    const box = stage.getBoundingClientRect();
    /* min, not max: the screen is fitted INSIDE the viewport rather than made
       to cover it, and FILL then holds it back a little further so the monitor
       and the desk around it stay in shot. */
    const k = Math.min(
      window.innerWidth / (geom.width * box.width),
      window.innerHeight / (geom.height * box.height)
    ) * FILL;

    /* The stage carries no transition while the parallax is running, or every
       mouse move would be animated over --d-camera. Switch it on, force the
       browser to commit that, and only then change the transform. */
    document.body.dataset.stage = 'zooming';
    stage.classList.add('is-animating');
    void stage.offsetWidth;

    /* Any leftover parallax drift would land the screen off-centre by up to
       DRIFT% once multiplied by the zoom, so it unwinds as part of the move. */
    stage.style.setProperty('--px', '0%');
    stage.style.setProperty('--py', '0%');
    /* The framing offset has to unwind too, or the screen lands off centre by
       exactly that much. */
    stage.style.setProperty('--focus', '0%');
    /* The glass unfolds as the camera comes in: the clip opens out to a plain
       rectangle and the desktop straightens up, so what fills the viewport at
       the end is a square screen rather than a trapezoid full of tilted text. */
    screenEl.style.clipPath = 'polygon(0% 0%, 100% 0%, 100% 100%, 0% 100%)';
    skewEl.style.transform = 'skewY(0deg)';
    skewEl.style.top = '0%';
    skewEl.style.height = '100%';

    stage.style.setProperty('--zoom', k.toFixed(4));
    stage.style.setProperty('--tx', pct(-(geom.left + geom.width / 2 - 0.5)));
    stage.style.setProperty('--ty', pct(-(geom.top + geom.height / 2 - 0.5)));

    /* transitionend can fire per-property and can be missed entirely if the
       tab is backgrounded mid-transition, so a timer is the thing actually
       relied on; the listener just makes the common case feel immediate. */
    let done = false;
    const settle = () => {
      if (done) return;
      done = true;
      finish(then);
    };
    stage.addEventListener('transitionend', (e) => {
      if (e.propertyName === 'transform') settle();
    }, { once: true });
    setTimeout(settle, 1400);
  }

  function finish(then) {
    document.body.dataset.stage = 'os';
    zoomed = true;
    then();
  }

  /* Back out to the desk. The desktop is put to sleep rather than destroyed,
     so coming back in is instant. */
  function cameraPullOut() {
    if (!zoomed) return;
    zoomed = false;
    pushing = false;
    deactivatePreview();

    document.body.dataset.stage = 'scene';
    stage.classList.add('is-animating');
    stage.style.setProperty('--zoom', '1');
    stage.style.setProperty('--tx', '0%');
    stage.style.setProperty('--ty', '0%');
    stage.style.setProperty('--focus', focusOffset);

    setTimeout(() => stage.classList.remove('is-animating'), 1400);
    startParallax();
  }

  /* --- Wiring ------------------------------------------------------------- */

  function onActivate(e) {
    /* Once the camera is in, anywhere OUTSIDE the screen is the way back out —
       the desktop itself swallows its own clicks, so this cannot fire from
       inside a window. */
    if (zoomed) {
      if (!e.target.closest('.scene__screen')) cameraPullOut();
      return;
    }

    const btn = e.target.closest('[data-target]');
    if (!btn || btn.disabled) return;

    const targetName = btn.dataset.target;
    if (!targetName) return;

    cameraPush(() => activatePreview(targetName === 'os' ? null : targetName));
  }

  function enter() {
    build();

    $('#scene').addEventListener('click', onActivate);

    /* Escape backs out of the desktop, the same as clicking the desk. */
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && zoomed) cameraPullOut();
    });

    startParallax();

    $('#scene').classList.add('is-active');
  }

  /* Used by ?nointro=os to land straight on the desktop, skipping the camera
     move. Deep links into a specific window (TODO.md) will come through here. */
  function skipToOS(target = null) {
    /* Same arrival as the camera push, without the move. */
    pushing = true;
    stopParallax();

    const box = stage.getBoundingClientRect();
    const k = Math.min(
      window.innerWidth / (geom.width * box.width),
      window.innerHeight / (geom.height * box.height)
    ) * FILL;

    stage.style.setProperty('--px', '0%');
    stage.style.setProperty('--py', '0%');
    stage.style.setProperty('--focus', '0%');
    stage.style.setProperty('--zoom', k.toFixed(4));
    stage.style.setProperty('--tx', pct(-(geom.left + geom.width / 2 - 0.5)));
    stage.style.setProperty('--ty', pct(-(geom.top + geom.height / 2 - 0.5)));

    document.body.dataset.stage = 'os';
    zoomed = true;
    activatePreview(target);
  }

  AP.scene = { enter, skipToOS, pullOut: cameraPullOut };
})(window.AP);
