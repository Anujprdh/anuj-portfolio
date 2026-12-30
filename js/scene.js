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

  /* Portrait phone: show rotate prompt (and optional portrait desktop fallback).
     Landscape phone: show the FULL workbench desk scene (CRT, keyboard, tower). */
  const isPortraitPhone = () =>
    window.innerWidth < 768 && window.matchMedia('(orientation: portrait)').matches;
  const isLandscapePhone = () =>
    window.matchMedia('(orientation: landscape)').matches &&
    (window.innerHeight <= 560 || (isTouch() && window.innerWidth < 1024));

  let portraitDismissed = false;
  let autoZoomedForPortrait = false;
  let rotateOverlay = null;

  /* --- Interactive desk props (lamp, Web Audio speaker) ------------------- */
  let lampOff = false;
  let soundOn = true;
  let audioCtx = null;
  let toastEl = null;
  let toastTimer = null;

  function ensureAudio() {
    if (!audioCtx) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (Ctx) audioCtx = new Ctx();
    }
    if (audioCtx && audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {});
    }
    return audioCtx;
  }

  /* Unlock Web Audio cleanly on the first user gesture (e.g. clicking START
     or pressing a key) so there are zero browser autoplay warnings. */
  function unlockAudio() {
    if (soundOn) ensureAudio();
    document.removeEventListener('pointerdown', unlockAudio);
    document.removeEventListener('keydown', unlockAudio);
  }
  document.addEventListener('pointerdown', unlockAudio, { passive: true });
  document.addEventListener('keydown', unlockAudio);

  function playTone(freq, duration = 0.045, type = 'square', gainVal = 0.035, delay = 0) {
    const ctx = ensureAudio();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(gainVal, now + 0.005);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.01);
  }

  function playSfx(kind) {
    if (!soundOn && kind !== 'sound-on' && kind !== 'sound-off') return;
    if (kind === 'sound-on') {
      playTone(660, 0.055, 'square', 0.032, 0);
      playTone(990, 0.07, 'square', 0.032, 0.055);
    } else if (kind === 'sound-off') {
      playTone(520, 0.045, 'triangle', 0.03, 0);
      playTone(300, 0.06, 'triangle', 0.025, 0.045);
    } else if (kind === 'lamp') {
      playTone(lampOff ? 240 : 420, 0.032, 'triangle', 0.04, 0);
    } else {
      playTone(880, 0.018, 'triangle', 0.024, 0);
    }
  }

  function showToast(text, anchorBtn) {
    if (!toastEl) return;
    toastEl.textContent = text;
    if (anchorBtn) {
      const l = parseFloat(anchorBtn.style.left) || 50;
      const w = parseFloat(anchorBtn.style.width) || 0;
      const t = parseFloat(anchorBtn.style.top) || 50;
      toastEl.style.left = `${clamp(l + w / 2, 12, 88).toFixed(2)}%`;
      toastEl.style.top = `${clamp(t - 2, 8, 86).toFixed(2)}%`;
    }
    toastEl.classList.add('is-shown');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('is-shown'), 1600);
  }

  function handleAction(action, btn) {
    if (action === 'lamp') {
      lampOff = !lampOff;
      if (stage) stage.classList.toggle('is-lamp-off', lampOff);
      btn.setAttribute('aria-pressed', String(lampOff));
      const lbl = btn.querySelector('.hotspot__label');
      if (lbl) lbl.textContent = lampOff ? 'Lamp: OFF' : 'Lamp: ON';
      playSfx('lamp');
      showToast(lampOff ? 'LAMP OFF' : 'LAMP ON', btn);
      return;
    }

    if (action === 'sound') {
      soundOn = !soundOn;
      btn.setAttribute('aria-pressed', String(soundOn));
      const lbl = btn.querySelector('.hotspot__label');
      if (lbl) lbl.textContent = soundOn ? 'Sound: ON' : 'Sound: OFF';
      playSfx(soundOn ? 'sound-on' : 'sound-off');
      showToast(soundOn ? 'SOUND ON' : 'SOUND OFF', btn);
    }
  }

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
    if (!spot.target && !spot.action) return null;

    const dataset = {};
    if (spot.target) dataset.target = spot.target;
    if (spot.action) dataset.action = spot.action;

    /* A real <button>: keyboard focus, Enter/Space and screen-reader semantics
       all come free, which a clickable <div> would have to reimplement badly. */
    const node = el('button', {
      type: 'button',
      class: `hotspot hotspot--${spot.id}`,
      dataset,
      'aria-pressed': spot.action ? String(spot.action === 'sound' ? soundOn : false) : null,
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

    toastEl = el('div', {
      class: 'scene__toast',
      role: 'status',
      'aria-live': 'polite',
    });

    /* Dim layer sits BEFORE the screen so turning the room lamp off dims the
       desk while keeping the CRT monitor screen bright and readable. Hotspots
       also go before the screen so the monitor hotspot only catches the bezel. */
    stage = el('div', { class: 'scene__stage' }, [
      AP.content.image('desk', { eager: true, class: 'scene__photo' }),
      el('div', { class: 'scene__lamp', 'aria-hidden': 'true' }),
      el('div', { class: 'scene__dim', 'aria-hidden': 'true' }),
      buildClock(images.clock),
      el('div', { class: 'scene__hotspots' },
        images.hotspots.items.map(buildHotspot)
      ),
      buildScreen(geom),
      toastEl,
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

    sceneEl.replaceChildren(...[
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
      photo.credit ? el('p', { class: 'scene__credit', text: photo.credit }) : null,
    ].filter(Boolean));

    /* The miniature desktop is scaled to the screen box, which is a fraction
       of the viewport, so it has to be re-fitted whenever that changes. */
    buildRotateOverlay();
    frameScene();
    fitPreview();

    const onViewportChange = () => {
      syncOrientationMode();
    };
    window.addEventListener('resize', onViewportChange);
    window.addEventListener('orientationchange', onViewportChange);
  }

  /* Retro rotate-phone overlay shown only on portrait phones (< 768px). */
  function buildRotateOverlay() {
    if (rotateOverlay) return;
    const svg =
      '<svg class="rotate-card__icon" viewBox="0 0 48 48" aria-hidden="true">' +
      '<rect x="14" y="6" width="20" height="34" rx="3" fill="none" stroke="currentColor" stroke-width="2.5"/>' +
      '<line x1="21" y1="35" x2="27" y2="35" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"/>' +
      '<path d="M38 18a14 14 0 0 1 2 14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>' +
      '<polyline points="37,29 40,33 43,28" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>' +
      '</svg>';

    const iconWrap = el('div', { class: 'rotate-card__glyph', 'aria-hidden': 'true' });
    iconWrap.innerHTML = svg;

    const continueBtn = el('button', {
      type: 'button',
      class: 'rotate-card__btn',
      text: 'Continue in portrait anyway',
      onclick: () => {
        portraitDismissed = true;
        if (rotateOverlay) rotateOverlay.hidden = true;
      },
    });

    rotateOverlay = el('div', {
      class: 'rotate-overlay',
      role: 'dialog',
      'aria-modal': 'true',
      'aria-label': 'Rotate device for best experience',
      hidden: true,
    }, [
      el('div', { class: 'rotate-card' }, [
        el('div', { class: 'rotate-card__bar' }, [
          el('span', { class: 'rotate-card__title', text: 'Display Notice' }),
        ]),
        el('div', { class: 'rotate-card__body' }, [
          iconWrap,
          el('p', {
            class: 'rotate-card__msg',
            text: 'Rotate your phone sideways for the full desk experience',
          }),
          continueBtn,
        ]),
      ]),
    ]);

    $('#scene').append(rotateOverlay);
  }

  /* Switch smoothly between portrait-phone mode (rotate prompt + optional
     portrait desktop) and landscape/desktop mode (full workbench desk scene). */
  function syncOrientationMode() {
    if (!stage) return;

    if (isPortraitPhone()) {
      if (rotateOverlay) rotateOverlay.hidden = portraitDismissed;
      if (!zoomed) enterPortraitOS();
      else fitPreview();
      return;
    }

    /* Rotated to landscape (or wide desktop): hide rotate overlay immediately. */
    if (rotateOverlay) rotateOverlay.hidden = true;

    /* If we were only zoomed in because of portrait fallback, pull cleanly
       back out so the visitor immediately sees the full desk scene! */
    if (autoZoomedForPortrait) {
      autoZoomedForPortrait = false;
      zoomed = false;
      pushing = false;
      deactivatePreview();
      document.body.dataset.stage = 'scene';
      stage.classList.remove('is-animating');
      stage.style.setProperty('--zoom', '1');
      stage.style.setProperty('--tx', '0%');
      stage.style.setProperty('--ty', '0%');
      stage.style.setProperty('--px', '0%');
      stage.style.setProperty('--py', '0%');
      stage.style.setProperty('--focus', '0%');
      if (screenEl && geom.corners) {
        screenEl.style.clipPath =
          `polygon(${geom.corners.map(([x, y]) => `${x}% ${y}%`).join(', ')})`;
      }
      if (skewEl) skewEl.style.transform = `skewY(${geom.skewDeg || 0}deg)`;
    }

    frameScene();
    fitPreview();
  }

  /* On portrait phones (< 768px & portrait), open the OS desktop directly at
     1:1 scale behind the rotate prompt so tapping "Continue in portrait anyway"
     reveals a ready-to-use mobile desktop immediately. */
  function enterPortraitOS(target = null) {
    autoZoomedForPortrait = true;
    pushing = true;
    zoomed = true;
    stopParallax();

    if (stage) {
      stage.classList.remove('is-animating');
      stage.style.setProperty('--zoom', '1');
      stage.style.setProperty('--tx', '0%');
      stage.style.setProperty('--ty', '0%');
      stage.style.setProperty('--px', '0%');
      stage.style.setProperty('--py', '0%');
      stage.style.setProperty('--focus', '0%');
    }
    if (screenEl) screenEl.style.clipPath = 'none';
    if (skewEl) {
      skewEl.style.transform = 'none';
      skewEl.style.top = '0%';
      skewEl.style.height = '100%';
    }

    document.body.dataset.stage = 'os';
    fitPreview();
    activatePreview(target);
  }

  /* Decide how the photo is framed when it is cropped to fill the viewport.

     A fixed focal fraction cannot work here: how much of a photo survives the
     crop depends on the window's shape, so a value that frames it nicely on a
     laptop cuts the top off the monitor on a wide one. This anchors the framing
     to the SCREEN instead — put the screen's centre at screenAt of the viewport
     height, then clamp so the photo still reaches every edge. Whatever the
     window, the monitor is whole and as much desk as will fit sits under it. */
  function frameScene() {
    if (!stage || zoomed || pushing || isPortraitPhone()) return;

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
    if (!zoomed || isPortraitPhone()) return;
    autoZoomedForPortrait = false;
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
    if (e.target.closest && e.target.closest('.rotate-overlay')) return;

    /* Once the camera is in, anywhere OUTSIDE the screen is the way back out.
       Use composedPath() in addition to closest(): if a click inside the
       desktop removes the clicked element (like a window's X close button),
       e.target is detached by the time the event bubbles here, so
       e.target.closest('.scene__screen') would wrongly return null. */
    if (zoomed) {
      const insideScreen =
        (screenEl && e.composedPath().includes(screenEl)) ||
        Boolean(e.target.closest && e.target.closest('.scene__screen'));
      if (!insideScreen) cameraPullOut();
      return;
    }

    const actionBtn = e.target.closest('[data-action]');
    if (actionBtn && !actionBtn.disabled && actionBtn.dataset.action) {
      handleAction(actionBtn.dataset.action, actionBtn);
      return;
    }

    const btn = e.target.closest('[data-target]');
    if (!btn || btn.disabled || !btn.dataset.target) return;

    const targetName = btn.dataset.target;

    playSfx('click');
    cameraPush(() => activatePreview(targetName === 'os' ? null : targetName));
  }

  function enter() {
    build();

    $('#scene').addEventListener('click', onActivate);

    /* Subtle retro click SFX on UI buttons when the visitor turns sound ON. */
    document.addEventListener('click', (e) => {
      if (!soundOn) return;
      if (e.target.closest('[data-action]')) return;
      if (e.target.closest('button, a.btn-link, summary')) playSfx('click');
    });

    /* Escape backs out of the desktop, the same as clicking the desk. */
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && zoomed && !isPortraitPhone()) cameraPullOut();
    });

    $('#scene').classList.add('is-active');

    if (isPortraitPhone()) {
      if (rotateOverlay) rotateOverlay.hidden = portraitDismissed;
      enterPortraitOS();
      return;
    }

    startParallax();
  }

  /* Used by ?nointro=os to land straight on the desktop, skipping the camera
     move. Deep links into a specific window (TODO.md) will come through here. */
  function skipToOS(target = null) {
    if (isPortraitPhone()) {
      if (rotateOverlay) rotateOverlay.hidden = portraitDismissed;
      enterPortraitOS(target);
      return;
    }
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
