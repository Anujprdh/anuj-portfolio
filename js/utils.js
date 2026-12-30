/* ---------------------------------------------------------------------------
   utils.js — small helpers shared by every other script.

   There is no bundler here, so scripts are plain <script> tags loaded in
   order and everything hangs off one global object, window.AP. That keeps the
   global namespace to a single name instead of dozens.
   --------------------------------------------------------------------------- */

window.AP = window.AP || {};

(function (AP) {
  'use strict';

  /* Query helpers. $ returns one element, $$ returns a real array (not the
     array-like NodeList), so .map and .filter work on it. */
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  /* Build a DOM element in one call:
       el('button', { class: 'x', onclick: fn }, ['label'])
     Cheaper and safer than innerHTML because text children are set via
     textContent, which cannot inject markup. */
  function el(tag, props = {}, children = []) {
    const node = document.createElement(tag);
    for (const [key, value] of Object.entries(props)) {
      if (value === null || value === undefined || value === false) continue;
      if (key === 'class') node.className = value;
      else if (key === 'text') node.textContent = value;
      else if (key === 'html') node.innerHTML = value;
      else if (key === 'dataset') {
        for (const [dk, dv] of Object.entries(value)) {
          if (dv !== null && dv !== undefined && dv !== false) node.dataset[dk] = dv;
        }
      }
      else if (key.startsWith('on') && typeof value === 'function') {
        node.addEventListener(key.slice(2).toLowerCase(), value);
      } else if (value === true) node.setAttribute(key, '');
      else node.setAttribute(key, value);
    }
    for (const child of [].concat(children)) {
      if (child === null || child === undefined || child === false) continue;
      node.append(child.nodeType ? child : document.createTextNode(String(child)));
    }
    return node;
  }

  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

  /* Resolves on the next animation frame — used to let the browser paint a
     starting style before a transition is switched on, otherwise the browser
     collapses both styles into one paint and nothing animates. */
  const nextFrame = () =>
    new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));

  const clamp = (n, min, max) => Math.min(Math.max(n, min), max);
  const lerp = (a, b, t) => a + (b - a) * t;

  /* An OS-level accessibility preference. Read it live rather than caching:
     the user can flip it while the page is open. */
  const prefersReducedMotion = () =>
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* The single source of truth for "is this the mobile layout path?".
     Below this width the desk scene and window manager are never built —
     Phase 5 renders a separate single-column document instead. */
  const MOBILE_BREAKPOINT = 900;
  const isMobileLayout = () => window.innerWidth < MOBILE_BREAKPOINT;

  const isTouch = () =>
    window.matchMedia('(hover: none) and (pointer: coarse)').matches;

  /* Storage can throw — private browsing, blocked cookies, a full quota — so
     every read and write is wrapped. A failure degrades to "no memory", never
     to a broken page. */
  function makeStore(backing) {
    return {
      get(key, fallback = null) {
        try {
          const raw = backing.getItem(key);
          return raw === null ? fallback : JSON.parse(raw);
        } catch (_) {
          return fallback;
        }
      },
      set(key, value) {
        try {
          backing.setItem(key, JSON.stringify(value));
          return true;
        } catch (_) {
          return false;
        }
      },
      remove(key) {
        try { backing.removeItem(key); } catch (_) { /* ignore */ }
      },
    };
  }

  const session = makeStore(window.sessionStorage);
  const local = makeStore(window.localStorage);

  /* Reject a promise if it takes too long, so one stalled asset cannot hold
     the boot screen open forever. */
  function withTimeout(promise, ms, label = 'operation') {
    let timer;
    const bell = new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error(`${label} timed out after ${ms}ms`)), ms);
    });
    /* clearTimeout in a finally: without it the timer survives the race and
       keeps the page's event loop busy for the full duration even though
       nothing is listening any more. */
    return Promise.race([promise, bell]).finally(() => clearTimeout(timer));
  }

  AP.util = {
    $, $$, el, sleep, nextFrame, clamp, lerp,
    prefersReducedMotion, isMobileLayout, isTouch,
    session, local, withTimeout,
    MOBILE_BREAKPOINT,
  };
})(window.AP);
