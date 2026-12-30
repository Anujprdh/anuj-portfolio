/* ---------------------------------------------------------------------------
   boot.js — Two-step pure-black intro video -> centered START box.

   Step 1: Plays assets/video/video.mp4 (muted, autoplay, playsinline, no loop)
           centered on #000000 while content JSON & desk photo preload in the
           background.
   Step 2: When the video ends (or on click / Space / Enter / reduced-motion /
           autoplay block), smoothly fades out and hides the video, revealing
           ONLY the centered "Anuj Pradhan — Portfolio" START box.
   --------------------------------------------------------------------------- */

(function (AP) {
  'use strict';

  const { $, el, sleep, prefersReducedMotion } = AP.util;

  const ASSET_TIMEOUT_MS = 8000;
  const VIDEO_FALLBACK_MS = 10000;

  let bootEl = null;
  let videoEl = null;
  let startBtn = null;
  let assetsPromise = null;
  let loadError = null;
  let ready = false;
  let entering = false;
  let autoMuted = false;
  let timers = [];

  function clearTimers() {
    for (const id of timers) clearTimeout(id);
    timers = [];
  }

  function later(fn, ms) {
    const id = setTimeout(fn, ms);
    timers.push(id);
    return id;
  }

  /* --- Background asset preloading ---------------------------------------- */

  async function preloadAll() {
    const fonts = document.fonts ? document.fonts.ready.catch(() => {}) : Promise.resolve();
    await AP.content.loadAll();
    const keys = AP.content.preloadKeys();
    const images = keys.map((key) => AP.content.preloadImage(key));
    await Promise.all([fonts, ...images]);
  }

  function showLoadError(error) {
    const card = $('#boot-card');
    if (!card) return;
    const isFileProtocol = window.location.protocol === 'file:';
    const detail = isFileProtocol
      ? 'Opened as a file:// URL. Serve this folder over http (e.g. python3 -m http.server 8000 or double-click serve.command).'
      : String(error && error.message ? error.message : error);

    card.replaceChildren(
      el('p', { class: 'boot__card-title', text: 'Unable to load portfolio content' }),
      el('p', { class: 'boot__card-sub', text: detail }),
    );
    if (bootEl) {
      bootEl.classList.add('is-skipped', 'is-video-out', 'is-video-gone', 'is-ready');
    }
  }

  /* --- Skip / Step 2 / Enter ---------------------------------------------- */

  function revealBox({ instant = false } = {}) {
    if (ready) return;
    ready = true;
    clearTimers();
    if (!bootEl) return;

    if (videoEl) {
      try { videoEl.pause(); } catch (_) { /* ignore */ }
    }

    if (instant) {
      bootEl.classList.add('is-skipped', 'is-video-out', 'is-video-gone', 'is-ready');
    } else {
      bootEl.classList.add('is-video-out');
      later(() => { if (bootEl) bootEl.classList.add('is-ready'); }, 220);
      later(() => { if (bootEl) bootEl.classList.add('is-video-gone'); }, 480);
    }

    if (startBtn) startBtn.focus({ preventScroll: true });
  }

  async function enterSite() {
    if (entering || !bootEl) return;
    entering = true;
    clearTimers();

    if (startBtn) startBtn.disabled = true;

    if (assetsPromise) {
      try {
        await AP.util.withTimeout(assetsPromise, ASSET_TIMEOUT_MS, 'asset preload');
      } catch (err) {
        if (loadError) {
          entering = false;
          showLoadError(loadError);
          return;
        }
        console.warn('[boot] continuing anyway:', err.message);
      }
    }

    bootEl.classList.add('is-leaving');
    await sleep(prefersReducedMotion() ? 0 : 480);

    bootEl.style.display = 'none';
    bootEl.style.pointerEvents = 'none';
    bootEl.remove();
    bootEl = null;

    document.body.dataset.stage = 'scene';
    AP.scene.enter();
  }

  /* --- Orchestration ------------------------------------------------------ */

  async function init() {
    bootEl = $('#boot');
    videoEl = $('#boot-video');
    startBtn = $('#boot-start');
    if (!bootEl) return;

    /* ?nointro or deep links (#/projects/...) bypass the intro completely. */
    const params = new URLSearchParams(window.location.search);
    const deepLink = window.location.hash.startsWith('#/');
    if (params.has('nointro') || deepLink) {
      try {
        await AP.content.loadAll();
      } catch (error) {
        showLoadError(error);
        return;
      }
      bootEl.remove();
      bootEl = null;
      document.body.dataset.stage = 'scene';
      AP.scene.enter();
      if (deepLink || params.get('nointro') === 'os') AP.scene.skipToOS(params.get('open'));
      return;
    }

    /* Kick off real asset loading silently in the background. */
    assetsPromise = preloadAll().catch((err) => {
      loadError = err;
      throw err;
    });

    if (startBtn) {
      startBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        enterSite();
      });
    }

    /* While the video is playing: if the browser forced it muted, the first
       click unmutes it without skipping out; otherwise clicking skips to Step 2. */
    bootEl.addEventListener('click', () => {
      if (ready) return;
      if (autoMuted && videoEl && !videoEl.paused) {
        videoEl.muted = false;
        autoMuted = false;
        return;
      }
      revealBox({ instant: true });
    });

    /* Space / Enter skips the video in Step 1, or triggers START in Step 2. */
    const onKey = (e) => {
      if (!bootEl) {
        document.removeEventListener('keydown', onKey);
        return;
      }
      if (e.key !== ' ' && e.key !== 'Enter') return;
      e.preventDefault();
      if (!ready) {
        revealBox({ instant: true });
      } else {
        document.removeEventListener('keydown', onKey);
        enterSite();
      }
    };
    document.addEventListener('keydown', onKey);

    /* Reduced motion or missing video element: show only the centered START box. */
    if (prefersReducedMotion() || !videoEl) {
      revealBox({ instant: true });
      return;
    }

    videoEl.addEventListener('ended', () => revealBox({ instant: false }), { once: true });
    videoEl.addEventListener('error', () => revealBox({ instant: true }), { once: true });

    /* Safety fallback timeout in case autoplay is blocked or 'ended' never fires. */
    let fallbackId = later(() => revealBox({ instant: false }), VIDEO_FALLBACK_MS);
    videoEl.addEventListener('loadedmetadata', () => {
      if (Number.isFinite(videoEl.duration) && videoEl.duration > 0) {
        clearTimeout(fallbackId);
        fallbackId = later(
          () => revealBox({ instant: false }),
          Math.ceil(videoEl.duration * 1000) + 1200
        );
      }
    }, { once: true });

    /* Try unmuted autoplay first. If the browser blocks unmuted autoplay before
       a user gesture, fall back to muted playback so the video never stalls on
       a black screen; a click during playback unmutes it. */
    videoEl.muted = false;
    const playPromise = videoEl.play();
    if (playPromise && typeof playPromise.catch === 'function') {
      playPromise.catch(() => {
        if (ready || !videoEl) return;
        autoMuted = true;
        videoEl.muted = true;
        const mutedPlay = videoEl.play();
        if (mutedPlay && typeof mutedPlay.catch === 'function') {
          mutedPlay.catch(() => revealBox({ instant: true }));
        }
      });
    }
  }

  AP.boot = { init };
})(window.AP);
