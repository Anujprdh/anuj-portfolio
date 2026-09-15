/* ---------------------------------------------------------------------------
   content.js — loads everything in /content/*.json and owns the image manifest.

   Two rules this file enforces for the rest of the site:
     1. No copy is ever written in JavaScript. It is read from JSON.
     2. No <img src> is ever written by hand. Images are referenced by a key in
        content/images.json, so a missing file renders a labelled placeholder
        at the correct aspect ratio instead of a broken-image icon.
   --------------------------------------------------------------------------- */

(function (AP) {
  'use strict';

  const { el } = AP.util;

  /* Which JSON files to load, and what to call them on AP.content. */
  const FILES = {
    site: 'content/site.json',
    boot: 'content/boot.json',
    about: 'content/about.json',
    experience: 'content/experience.json',
    projects: 'content/projects.json',
    skills: 'content/skills.json',
    contact: 'content/contact.json',
    music: 'content/music.json',
    images: 'content/images.json',
  };

  const data = {};
  let manifest = {};

  /* fetch() returns a Response for 404s too — it only rejects on network
     failure — so the status has to be checked explicitly. */
  async function loadJSON(path) {
    const res = await fetch(path, { cache: 'no-cache' });
    if (!res.ok) throw new Error(`${path} → HTTP ${res.status}`);
    return res.json();
  }

  /* Load a single content file by its key in FILES. Used by the boot screen,
     which needs boot.json before it can start drawing anything. */
  async function loadFile(key) {
    if (data[key]) return data[key];
    data[key] = await loadJSON(FILES[key]);
    if (key === 'images') manifest = data.images.images || {};
    return data[key];
  }

  /* Load every remaining content file at once. Promise.all runs them in
     parallel and rejects as soon as any single one fails. onStep fires per
     file so the boot progress bar moves on real work, not a timer. */
  async function loadAll(onStep = () => {}) {
    await Promise.all(
      Object.keys(FILES).map(async (key) => {
        await loadFile(key);
        onStep(key);
      })
    );
    return data;
  }

  const meta = (key) => manifest[key] || null;

  /* A labelled box standing in for a photo that has not been supplied yet.
     It reserves the exact aspect ratio of the real file so dropping the image
     in later does not reflow the page. */
  function placeholder(key, opts = {}) {
    const m = meta(key);
    const w = (m && m.w) || 16;
    const h = (m && m.h) || 9;
    const label = (m && m.label) || key.toUpperCase();
    const box = el('div', {
      class: `img-placeholder ${opts.class || ''}`.trim(),
      role: 'img',
      'aria-label': `Placeholder for ${label.toLowerCase()}`,
      style: `aspect-ratio: ${w} / ${h};`,
    }, [
      el('b', { text: label }),
      el('span', { text: `${w} × ${h}` }),
    ]);
    return box;
  }

  /* Return an <img> for a manifest key. If the file is missing the element
     swaps itself for the placeholder on the error event — one-step swap when
     the real photo arrives, no code change.

     opts.hideIfMissing removes the element instead of showing a placeholder.
     For decoration (the waving GIF on the monitor) a dashed "MISSING" box is
     worse than simply nothing being there. */
  function image(key, opts = {}) {
    const m = meta(key);
    if (!m) {
      console.warn(`[content] unknown image key: ${key}`);
      return opts.hideIfMissing ? el('span', { hidden: true }) : placeholder(key, opts);
    }

    const img = el('img', {
      src: m.src,
      alt: opts.alt !== undefined ? opts.alt : m.alt || '',
      width: m.w,
      height: m.h,
      class: opts.class || null,
      /* loading="lazy" tells the browser to defer offscreen images. Never put
         it on something above the fold — it delays what the visitor sees. */
      loading: opts.eager ? 'eager' : 'lazy',
      decoding: 'async',
    });

    img.addEventListener('error', () => {
      if (opts.hideIfMissing) img.remove();
      else img.replaceWith(placeholder(key, opts));
    }, { once: true });

    return img;
  }

  /* Preload the images flagged preload:true in the manifest. Resolves whether
     the image loaded or failed — a missing file must not block the boot. */
  function preloadImage(key) {
    const m = meta(key);
    if (!m) return Promise.resolve({ key, ok: false });
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => resolve({ key, ok: true });
      img.onerror = () => resolve({ key, ok: false });
      img.src = m.src;
    });
  }

  const preloadKeys = () =>
    Object.keys(manifest).filter((k) => manifest[k].preload);

  AP.content = {
    FILES,
    data,
    loadFile,
    loadAll,
    meta,
    image,
    placeholder,
    preloadImage,
    preloadKeys,
    get: (key) => data[key],
  };
})(window.AP);
