/* ---------------------------------------------------------------------------
   boot.js — the POST / boot sequence and the START card.

   Two things run concurrently:
     1. Real asset loading (content JSON, fonts, preloaded photos). The
        progress bar reads from this, not from a timer.
     2. The boot log animation, one line at a time.

   The START card appears when BOTH have finished and at least
   boot.json -> minDurationMs has elapsed, so a fast connection still gets a
   sequence that reads as deliberate rather than a flash.
   --------------------------------------------------------------------------- */

(function (AP) {
  'use strict';

  const { $, el, sleep, nextFrame, clamp, prefersReducedMotion, session } = AP.util;

  const SKIP_KEY = 'ap.boot.seen';
  const ASSET_TIMEOUT_MS = 8000;

  /* --- Progress accounting -------------------------------------------------
     Units are weighted by rough cost: a JSON file is cheap, a full-bleed
     photograph is not. Without weighting, loading eight tiny JSON files would
     push the bar to 90% before the one asset that actually matters starts. */
  const WEIGHT = { json: 1, fonts: 2, image: 6 };

  const progress = {
    done: 0,
    total: 0,
    add(units) { this.total += units; },
    complete(units) {
      this.done = Math.min(this.done + units, this.total);
      render();
    },
    get ratio() { return this.total ? this.done / this.total : 0; },
  };

  let bar, pct, logEl, cardEl, statusEl;

  function render() {
    const value = Math.round(clamp(progress.ratio, 0, 1) * 100);
    if (!bar) return;
    bar.style.width = `${value}%`;
    pct.textContent = `${value}%`;
    /* The role="progressbar" is on .boot__bar, the fill's parent — assistive
       tech reads aria-valuenow, not the CSS width. */
    bar.parentElement.setAttribute('aria-valuenow', value);
  }

  /* --- The log ------------------------------------------------------------ */

  function lineNode(line) {
    const node = el('div', {
      class: `boot__line${line.head ? ' boot__line--head' : ''}`,
    }, [
      el('span', { class: 'boot__line-text', text: line.t }),
      line.s
        ? el('span', {
            class: `boot__status${line.s === 'WARN' ? ' boot__status--warn' : ''}`,
            text: `[ ${line.s} ]`,
          })
        : null,
    ]);
    return node;
  }

  function appendLine(line) {
    /* The log column is justified to flex-end with overflow hidden, so
       appending pushes older lines up out of view on their own — no scrolling
       involved, and nothing to keep in sync. */
    logEl.append(lineNode(line));
  }

  function renderAllLinesInstantly(lines) {
    const frag = document.createDocumentFragment();
    lines.forEach((line, i) => frag.append(lineNode({ ...line, head: i === 0 })));
    logEl.replaceChildren(frag);
  }

  async function playLog(lines, shouldStop) {
    for (let i = 0; i < lines.length; i += 1) {
      if (shouldStop()) {
        /* Skipped mid-run: dump the remaining lines at once so the log is
           complete rather than truncated. */
        lines.slice(i).forEach(appendLine);
        return;
      }
      appendLine({ ...lines[i], head: i === 0 });
      await sleep(lines[i].d || 100);
    }
  }

  /* --- Asset loading ------------------------------------------------------ */

  /* Loads everything except boot.json (which the caller has already fetched,
     because nothing can be drawn without it). Returns a promise; the caller
     deliberately does NOT await it straight away, so the log animation and
     the downloading happen at the same time. */
  async function loadRemainingAssets() {
    /* document.fonts.ready resolves once web fonts have finished loading, so
       the START card is never painted mid font-swap. */
    const fonts = (document.fonts ? document.fonts.ready : Promise.resolve())
      .then(() => progress.complete(WEIGHT.fonts))
      .catch(() => progress.complete(WEIGHT.fonts));

    await AP.content.loadAll((key) => {
      if (key !== 'boot') progress.complete(WEIGHT.json);
    });

    /* Image weights are only known once images.json has been parsed, so the
       denominator grows here. The bar can therefore slow down mid-run — which
       is what a real loader does. */
    const keys = AP.content.preloadKeys();
    progress.add(keys.length * WEIGHT.image);
    render();

    const images = keys.map((key) =>
      AP.content.preloadImage(key).then((result) => {
        if (!result.ok) {
          console.warn(`[boot] missing asset "${key}" — a placeholder will be shown.`);
        }
        progress.complete(WEIGHT.image);
        return result;
      })
    );

    await Promise.all([fonts, ...images]);
  }

  /* --- The START card ----------------------------------------------------- */

  function buildCard(card) {
    const start = el('button', {
      class: 'terminal-btn boot__start',
      type: 'button',
      id: 'boot-start',
      text: `[ ${card.button} ]`,
    });

    start.addEventListener('click', enterSite, { once: true });

    cardEl.replaceChildren(
      el('div', { class: 'boot__card-inner', role: 'group', 'aria-label': 'Start the portfolio' }, [
        el('p', { class: 'boot__card-heading', text: card.heading }),
        el('p', { class: 'boot__card-warning', text: card.warning }),
        el('p', { class: 'boot__card-prompt', text: card.prompt }),
        el('div', { class: 'boot__card-actions' }, [start]),
      ])
    );

    cardEl.hidden = false;
    start.focus({ preventScroll: true });
  }

  /* Shown when the content layer cannot be read at all. The overwhelmingly
     likely cause is the page being opened as a file:// URL, where browsers
     block fetch() outright — so say that plainly and give the fix, rather than
     printing a raw TypeError at someone. */
  function buildErrorCard(error) {
    const isFileProtocol = window.location.protocol === 'file:';
    const detail = isFileProtocol
      ? 'Opened as a file:// URL. Browsers block fetch() on local files, so /content/*.json cannot be read.'
      : String(error.message || error);

    cardEl.replaceChildren(
      el('div', { class: 'boot__card-inner' }, [
        el('p', { class: 'boot__card-heading', text: 'BOOT HALTED — content could not be loaded' }),
        el('p', { class: 'boot__card-warning', text: detail }),
        el('p', { class: 'boot__card-prompt', text: 'Serve the folder over http instead:' }),
        el('pre', {
          class: 'boot__card-prompt',
          text: '  cd anuj-portfolio\n  python3 -m http.server 8000\n  open http://localhost:8000',
        }),
        el('p', {
          class: 'boot__card-prompt',
          text: 'Or double-click serve.command in the project folder. GitHub Pages serves over http, so the deployed site is unaffected.',
        }),
      ])
    );
    cardEl.hidden = false;
  }

  /* --- Leaving the boot screen -------------------------------------------- */

  async function enterSite() {
    const boot = $('#boot');
    session.set(SKIP_KEY, true);

    boot.classList.add('is-leaving');
    /* Wait for the fade before removing the node, so the transition is seen.
       transitionend can be missed if the element is hidden early, so this is a
       plain timed wait matched to --d-slow. */
    await sleep(prefersReducedMotion() ? 0 : 520);
    boot.remove();

    document.body.dataset.stage = 'scene';
    AP.scene.enter();
  }

  /* --- Orchestration ------------------------------------------------------ */

  async function init() {
    logEl = $('#boot-log');
    cardEl = $('#boot-card');
    bar = $('#boot-bar-fill');
    pct = $('#boot-pct');
    statusEl = $('#boot-status');

    /* ?nointro sends a visitor straight past the sequence — useful for linking
       someone directly to the work, and the only way to reach the scene during
       development without sitting through the boot every reload.
       ?nointro=os goes one further and opens the desktop. */
    /* A deep link such as #/projects/impactiq is a request for that window, so
       the boot sequence and the camera move are both beside the point. */
    const params = new URLSearchParams(window.location.search);
    const deepLink = window.location.hash.startsWith('#/');
    if (params.has('nointro') || deepLink) {
      try {
        await AP.content.loadAll();
      } catch (error) {
        statusEl.textContent = 'ERROR';
        buildErrorCard(error);
        return;
      }
      $('#boot').remove();
      document.body.dataset.stage = 'scene';
      AP.scene.enter();
      if (deepLink || params.get('nointro') === 'os') AP.scene.skipToOS(params.get('open'));
      return;
    }

    const skipBtn = $('#boot-skip');
    let skipped = false;

    function skip() { skipped = true; }
    skipBtn.addEventListener('click', skip);
    /* Escape skips too — the same affordance without reaching for the mouse. */
    document.addEventListener('keydown', function onEsc(e) {
      if (e.key === 'Escape') { skip(); document.removeEventListener('keydown', onEsc); }
    });

    const startedAt = performance.now();

    /* A returning visitor in the same tab, or anyone whose OS asks for reduced
       motion, goes straight to the START card. sessionStorage (not local) is
       deliberate: the intro is worth seeing once per visit, not once ever. */
    const returning = session.get(SKIP_KEY, false) === true;
    const fastPath = prefersReducedMotion() || returning;
    if (fastPath) { skipped = true; skipBtn.hidden = true; }

    /* Count the units we already know about: one per JSON file, plus fonts. */
    progress.add(Object.keys(AP.content.FILES).length * WEIGHT.json);
    progress.add(WEIGHT.fonts);

    /* boot.json first and on its own — there is no sequence without it. */
    let bootData;
    try {
      bootData = await AP.content.loadFile('boot');
      progress.complete(WEIGHT.json);
    } catch (error) {
      statusEl.textContent = 'ERROR';
      skipBtn.hidden = true;
      buildErrorCard(error);
      return;
    }

    /* Kick off the rest WITHOUT awaiting: the bar fills while the log plays. */
    const assets = loadRemainingAssets();
    assets.catch(() => {}); // handled below; this just avoids an unhandled rejection

    const lines = bootData.lines || [];
    if (skipped) {
      renderAllLinesInstantly(lines);
    } else {
      statusEl.textContent = 'POST';
      await playLog(lines, () => skipped);
    }

    /* Now wait for the real work, with a ceiling so a stalled request cannot
       hold the visitor on the boot screen indefinitely. */
    try {
      await AP.util.withTimeout(assets, ASSET_TIMEOUT_MS, 'asset preload');
    } catch (error) {
      console.warn('[boot] continuing anyway:', error.message);
      progress.done = progress.total;   // never strand the bar mid-way
      render();
    }

    /* Minimum on-screen time, so a warm cache does not flash the sequence.
       Skipped or reduced-motion runs are exempt — those visitors asked for
       it to be over. */
    if (!fastPath && !skipped) {
      const elapsed = performance.now() - startedAt;
      const min = bootData.minDurationMs || 1800;
      if (elapsed < min) await sleep(min - elapsed);
    }

    statusEl.textContent = 'READY';
    logEl.append(el('div', { class: 'boot__line' }, [
      el('span', { class: 'boot__line-text' }, [
        'boot complete ',
        el('span', { class: 'boot__cursor', 'aria-hidden': 'true' }),
      ]),
    ]));

    await nextFrame();
    buildCard(bootData.card);
    skipBtn.hidden = true;
  }

  AP.boot = { init };
})(window.AP);
