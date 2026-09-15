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

  function buildScreen(screenGeom, copy) {
    /* Three bands — header, identity, actions — rather than one centred block.
       The screen is nearly square and a single stack left most of the glass
       empty, which read as a small card floating on the monitor rather than as
       a machine that is switched on and showing something. */
    const inner = el('div', { class: 'screen__inner' }, [
      el('div', { class: 'screen__head' }, [
        el('span', { class: 'screen__header', text: copy.header }),
        el('span', { class: 'screen__status', text: copy.status }),
      ]),

      el('div', { class: 'screen__body' }, [
        el('p', { class: 'screen__greeting' }, [
          copy.greeting,
          copy.wave ? AP.content.image('wave', {
            class: 'screen__wave',
            hideIfMissing: true,
            alt: '',
            eager: true,
          }) : null,
        ]),
        el('h1', { class: 'screen__name', text: copy.name }),
        el('p', { class: 'screen__role', text: copy.role }),
        el('p', { class: 'screen__focus', text: copy.focus }),
        el('p', { class: 'screen__location', text: copy.location }),
      ]),

      el('div', { class: 'screen__foot' }, [
        el('ul', { class: 'screen__nav' },
          copy.nav.map((label) =>
            el('li', {}, [
              el('button', {
                type: 'button',
                class: 'screen__nav-btn',
                dataset: { target: label.toLowerCase() },
              }, [label]),
            ])
          )
        ),
        el('p', { class: 'screen__cta', text: copy.cta }),
      ]),
    ]);

    /* The whole screen is a target, so clicking the glass anywhere enters —
       the nav buttons inside it win because onActivate takes the CLOSEST
       [data-target] to whatever was actually clicked. Keyboard users get the
       same entry from the monitor hotspot sitting behind this. */
    const screen = el('div', { class: 'scene__screen', dataset: { target: 'os' } }, [inner]);
    place(screen, screenGeom);

    /* The screen is a trapezoid in the photograph, not a rectangle, so no
       single skew can sit on all four edges at once — matching the tilt always
       left a sliver of the real screen along one edge and an overhang onto the
       bezel along another. Clipping the box to the measured corners gives exact
       edges, and the skew then only has to make the TEXT look like it is lying
       on the glass, which it does well. That is why the two are on separate
       elements: the clip must not be skewed with the copy. */
    if (screenGeom.corners) {
      const pts = screenGeom.corners.map(([x, y]) => `${x}% ${y}%`).join(', ');
      screen.style.clipPath = `polygon(${pts})`;
    }
    inner.style.transform = `skewY(${screenGeom.skewDeg || 0}deg)`;

    return screen;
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
    const copy = AP.content.get('site').screen;
    const photo = AP.content.meta('workbench');

    geom = images.screen;

    /* Hotspots go in BEFORE the screen so the screen paints on top of the
       monitor hotspot: the hotspot then only catches the bezel around the
       glass, and the nav buttons on the glass stay clickable. */
    stage = el('div', { class: 'scene__stage' }, [
      AP.content.image('workbench', { eager: true, class: 'scene__photo' }),
      el('div', { class: 'scene__lamp', 'aria-hidden': 'true' }),
      el('div', { class: 'scene__hotspots' },
        images.hotspots.items.map(buildHotspot)
      ),
      buildScreen(geom, copy),
    ]);

    /* Aspect ratio drives the cover sizing in CSS; the lamp position drives
       the warm wash; overscan is what gives the parallax room to move without
       ever showing the photo's edge. All data, no magic numbers in the CSS. */
    stage.style.setProperty('--ar', (photo.w / photo.h).toFixed(4));
    stage.style.setProperty('--overscan', (1 + OVERSCAN / 100).toFixed(4));
    stage.style.setProperty('--lamp-x', pct(images.lamp.x));
    stage.style.setProperty('--lamp-y', pct(images.lamp.y));

    $('#scene').replaceChildren(
      stage,
      el('div', { class: 'scene__vignette', 'aria-hidden': 'true' })
    );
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
    const k = Math.max(
      window.innerWidth / (geom.width * box.width),
      window.innerHeight / (geom.height * box.height)
    );

    /* The stage carries no transition while the parallax is running, or every
       mouse move would be animated over --d-camera. Switch it on, force the
       browser to commit that, and only then change the transform. */
    document.body.dataset.stage = 'pushing';
    void stage.offsetWidth;

    /* Any leftover parallax drift would land the screen off-centre by up to
       DRIFT% once multiplied by the zoom, so it unwinds as part of the move. */
    stage.style.setProperty('--px', '0%');
    stage.style.setProperty('--py', '0%');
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
    $('#scene').classList.add('is-gone');
    then();
  }

  /* --- Wiring ------------------------------------------------------------- */

  function onActivate(e) {
    const btn = e.target.closest('[data-target]');
    if (!btn || btn.disabled) return;

    const targetName = btn.dataset.target;
    if (!targetName) return;

    cameraPush(() => AP.os.enter(targetName === 'os' ? null : targetName));
  }

  function enter() {
    build();

    $('#scene').addEventListener('click', onActivate);
    startParallax();

    $('#scene').classList.add('is-active');
  }

  AP.scene = { enter };
})(window.AP);
