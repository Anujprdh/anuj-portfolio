/* ---------------------------------------------------------------------------
   windows.js — the window manager for the retro desktop.

   Owns nothing about what is IN a window. os.js hands it a registry of
   { id: { title, icon, build() } } and this file does the rest: opening,
   focusing, stacking, dragging, minimising, maximising, closing, and keeping
   the taskbar in step.

   Windows are absolutely positioned inside .os-windows and stack by z-index.
   Positions are plain pixels because the desktop is a fixed-size surface — see
   the scale note in os.css.
   --------------------------------------------------------------------------- */

(function (AP) {
  'use strict';

  const { el, clamp } = AP.util;
  const isPhone = () =>
    window.innerWidth < 768 && window.matchMedia('(orientation: portrait)').matches;

  let surface = null;     /* .os-windows — where window nodes live */
  let taskList = null;    /* .os-tasks   — the taskbar's button strip */
  let registry = {};
  let onChange = () => {};
  let onOpen = () => {};

  /* id -> { node, body, task, prev } where prev holds the pre-maximise rect. */
  const live = new Map();

  let topZ = 10;
  let opened = 0;         /* only ever increases; drives the cascade offset */

  const NEW_AT = { x: 46, y: 34 };
  const CASCADE = 26;
  const MIN_W = 280;
  const MIN_H = 180;

  /* --- Stacking ----------------------------------------------------------- */

  function focus(id) {
    const win = live.get(id);
    if (!win) return;

    if (win.node.dataset.state === 'min') {
      win.node.dataset.state = 'open';
    }

    topZ += 1;
    win.node.style.zIndex = topZ;

    for (const [otherId, other] of live) {
      const active = otherId === id;
      other.node.classList.toggle('is-active', active);
      if (other.task) other.task.classList.toggle('is-active', active);
      /* aria-pressed is what tells a screen reader which task is current. */
      if (other.task) other.task.setAttribute('aria-pressed', String(active));
    }

    onChange();
  }

  const isOpen = (id) => live.has(id);

  /* --- Geometry ----------------------------------------------------------- */

  /* The desktop lives inside a CSS transform — it is scaled down onto the
     monitor in the desk shot and scaled up again when the camera moves in. So
     getBoundingClientRect reports SCALED pixels while every width, height, left
     and top below is written in UNSCALED ones. Mixing the two is what pushed
     windows off the right-hand edge. offsetWidth/Height are layout values and
     ignore the transform; scaleOf converts when a pointer position has to cross
     between the two. */
  const scaleOf = (node) => {
    const w = node.offsetWidth;
    return w ? node.getBoundingClientRect().width / w : 1;
  };

  function place(node, spec) {
    if (isPhone()) {
      node.style.left = '0px';
      node.style.top = '0px';
      node.style.width = '100%';
      node.style.height = '100%';
      return;
    }

    const bounds = { width: surface.offsetWidth, height: surface.offsetHeight };
    const w = Math.min(spec.w || 640, bounds.width - 24);
    const h = Math.min(spec.h || 440, bounds.height - 24);

    /* The first thing a visitor sees is centred; everything after it cascades
       from the top-left, wrapping before it can run off the surface. */
    const step = (opened % 6) * CASCADE;
    const cx = spec.center ? (bounds.width - w) / 2 : NEW_AT.x + step;
    const cy = spec.center ? (bounds.height - h) / 2.4 : NEW_AT.y + step;
    const x = clamp(cx, 8, Math.max(8, bounds.width - w - 8));
    const y = clamp(cy, 8, Math.max(8, bounds.height - h - 8));

    node.style.width = `${w}px`;
    node.style.height = `${h}px`;
    node.style.left = `${x}px`;
    node.style.top = `${y}px`;
  }

  /* Pointer Events rather than mouse events: one code path covers mouse, pen
     and touch, and setPointerCapture keeps the drag alive when the pointer
     outruns the title bar. */
  function makeDraggable(id, node, handle) {
    let dx = 0;
    let dy = 0;
    let dragging = false;

    handle.addEventListener('pointerdown', (e) => {
      if (isPhone()) return;                          /* no dragging on mobile */
      if (e.button !== 0) return;
      if (e.target.closest('.win__btn')) return;      /* the controls are not a grip */
      if (node.dataset.state === 'max') return;       /* a maximised window does not move */

      focus(id);
      dragging = true;
      /* Grab offset measured in unscaled units, so the window does not jump
         under the pointer when the desktop is not at 1:1. */
      const k = scaleOf(surface);
      const r = node.getBoundingClientRect();
      const s = surface.getBoundingClientRect();
      dx = e.clientX / k - (r.left - s.left) / k;
      dy = e.clientY / k - (r.top - s.top) / k;
      handle.setPointerCapture(e.pointerId);
      node.classList.add('is-dragging');
    });

    handle.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      const k = scaleOf(surface);
      const sw = surface.offsetWidth;
      const sh = surface.offsetHeight;
      /* The title bar must stay reachable, so a window may hang off the right
         and bottom but never be dragged out by its own header. */
      node.style.left = `${clamp(e.clientX / k - dx, -node.offsetWidth + 80, Math.max(0, sw - 80))}px`;
      node.style.top = `${clamp(e.clientY / k - dy, 0, Math.max(0, sh - 30))}px`;
    });

    const end = (e) => {
      if (!dragging) return;
      dragging = false;
      node.classList.remove('is-dragging');
      if (handle.hasPointerCapture(e.pointerId)) handle.releasePointerCapture(e.pointerId);
    };
    handle.addEventListener('pointerup', end);
    handle.addEventListener('pointercancel', end);
  }

  /* 8-direction edge + corner resizing, measured in the same unscaled desktop
     coordinates as makeDraggable(). Bounded inside .os-windows so windows
     never disappear off-screen or behind the taskbar. */
  const RESIZE_DIRS = ['n', 's', 'e', 'w', 'ne', 'nw', 'se', 'sw'];

  function makeResizable(id, node) {
    for (const dir of RESIZE_DIRS) {
      const grip = el('div', {
        class: `win__resize win__resize--${dir}`,
        'aria-hidden': 'true',
      });

      let resizing = false;
      let startX = 0, startY = 0;
      let startL = 0, startT = 0, startW = 0, startH = 0;

      grip.addEventListener('pointerdown', (e) => {
        if (isPhone() || node.dataset.state === 'max' || e.button !== 0) return;
        e.stopPropagation();
        focus(id);

        resizing = true;
        const k = scaleOf(surface);
        startX = e.clientX / k;
        startY = e.clientY / k;
        startL = node.offsetLeft;
        startT = node.offsetTop;
        startW = node.offsetWidth;
        startH = node.offsetHeight;

        grip.setPointerCapture(e.pointerId);
        node.classList.add('is-resizing');
      });

      grip.addEventListener('pointermove', (e) => {
        if (!resizing) return;
        const k = scaleOf(surface);
        const dx = e.clientX / k - startX;
        const dy = e.clientY / k - startY;
        const sw = surface.offsetWidth;
        const sh = surface.offsetHeight;

        let nextL = startL;
        let nextT = startT;
        let nextW = startW;
        let nextH = startH;

        if (dir.includes('e')) {
          nextW = clamp(startW + dx, MIN_W, Math.max(MIN_W, sw - startL));
        }
        if (dir.includes('s')) {
          nextH = clamp(startH + dy, MIN_H, Math.max(MIN_H, sh - startT));
        }
        if (dir.includes('w')) {
          const maxL = startL + startW - MIN_W;
          nextL = clamp(startL + dx, 0, maxL);
          nextW = startL + startW - nextL;
        }
        if (dir.includes('n')) {
          const maxT = startT + startH - MIN_H;
          nextT = clamp(startT + dy, 0, maxT);
          nextH = startT + startH - nextT;
        }

        node.style.left = `${Math.round(nextL)}px`;
        node.style.top = `${Math.round(nextT)}px`;
        node.style.width = `${Math.round(nextW)}px`;
        node.style.height = `${Math.round(nextH)}px`;
      });

      const end = (e) => {
        if (!resizing) return;
        resizing = false;
        node.classList.remove('is-resizing');
        if (grip.hasPointerCapture(e.pointerId)) grip.releasePointerCapture(e.pointerId);
      };
      grip.addEventListener('pointerup', end);
      grip.addEventListener('pointercancel', end);

      node.append(grip);
    }
  }

  /* --- Controls ----------------------------------------------------------- */

  function minimize(id) {
    const win = live.get(id);
    if (!win) return;
    win.node.dataset.state = 'min';
    win.node.classList.remove('is-active');
    if (win.task) {
      win.task.classList.remove('is-active');
      win.task.setAttribute('aria-pressed', 'false');
    }
    onChange();
  }

  function toggleMax(id) {
    const win = live.get(id);
    if (!win) return;

    if (win.node.dataset.state === 'max') {
      Object.assign(win.node.style, win.prev);
      win.node.dataset.state = 'open';
    } else {
      const s = win.node.style;
      win.prev = { left: s.left, top: s.top, width: s.width, height: s.height };
      Object.assign(s, { left: '0px', top: '0px', width: '100%', height: '100%' });
      win.node.dataset.state = 'max';
    }
    focus(id);
  }

  function close(id) {
    const win = live.get(id);
    if (!win) return;
    win.node.remove();
    if (win.task) win.task.remove();
    live.delete(id);

    /* Hand focus to whatever is now on top, so the desktop is never left with
       windows open and none of them active. */
    let top = null;
    for (const [otherId, other] of live) {
      if (other.node.dataset.state === 'min') continue;
      const z = Number(other.node.style.zIndex) || 0;
      if (!top || z > top.z) top = { id: otherId, z };
    }
    if (top) focus(top.id);
    onChange();
  }

  /* --- Opening ------------------------------------------------------------ */

  function build(id, spec) {
    const winIcon = el('span', { class: 'win__icon', 'aria-hidden': 'true' });
    if (spec.iconSvg) winIcon.innerHTML = spec.iconSvg;
    else winIcon.textContent = spec.icon || '▣';

    const bar = el('div', { class: 'win__bar' }, [
      winIcon,
      el('span', { class: 'win__title', text: spec.title }),
      el('span', { class: 'win__btns' }, [
        el('button', {
          type: 'button', class: 'win__btn', 'aria-label': `Minimise ${spec.title}`,
          onclick: (e) => { e.stopPropagation(); minimize(id); },
        }, [el('span', { 'aria-hidden': 'true', text: '–' })]),
        el('button', {
          type: 'button', class: 'win__btn', 'aria-label': `Maximise ${spec.title}`,
          onclick: (e) => { e.stopPropagation(); toggleMax(id); },
        }, [el('span', { 'aria-hidden': 'true', text: '□' })]),
        el('button', {
          type: 'button', class: 'win__btn win__btn--close', 'aria-label': `Close ${spec.title}`,
          onclick: (e) => { e.stopPropagation(); close(id); },
        }, [el('span', { 'aria-hidden': 'true', text: '✕' })]),
      ]),
    ]);

    const body = el('div', { class: 'win__body' });

    /* role="dialog" would trap and announce this as modal, which it is not —
       these are non-modal panes, so a labelled region is the honest mapping. */
    const node = el('section', {
      class: 'win',
      dataset: { win: id, state: 'open' },
      'aria-label': spec.title,
      onpointerdown: () => focus(id),
    }, [bar, body]);

    /* Double-clicking the title bar toggles maximise, as it does everywhere. */
    bar.addEventListener('dblclick', (e) => {
      if (e.target.closest('.win__btn')) return;
      toggleMax(id);
    });

    makeDraggable(id, node, bar);
    makeResizable(id, node);
    return { node, body };
  }

  function addTask(id, spec) {
    if (!taskList) return null;
    const taskIcon = el('span', { class: 'os-task__icon', 'aria-hidden': 'true' });
    if (spec.iconSvg) taskIcon.innerHTML = spec.iconSvg;
    else taskIcon.textContent = spec.icon || '▣';

    const btn = el('button', {
      type: 'button',
      class: 'os-task',
      'aria-pressed': 'false',
      onclick: () => {
        const win = live.get(id);
        if (!win) return;
        /* Clicking the active task minimises it, like every taskbar does. */
        if (win.node.dataset.state !== 'min' && win.node.classList.contains('is-active')) minimize(id);
        else focus(id);
      },
    }, [
      taskIcon,
      el('span', { class: 'os-task__label', text: spec.title }),
    ]);
    taskList.append(btn);
    return btn;
  }

  function openWin(id) {
    if (live.has(id)) { focus(id); return; }

    const spec = registry[id];
    if (!spec) { console.warn(`[windows] no such window: ${id}`); return; }

    const { node, body } = build(id, spec);
    body.replaceChildren(spec.build());
    surface.append(node);
    place(node, spec);

    const task = addTask(id, spec);
    live.set(id, { node, body, task, prev: null });
    opened += 1;

    focus(id);
    onOpen(id);
    return node;
  }

  function closeAll() {
    for (const id of Array.from(live.keys())) close(id);
  }

  function init(opts) {
    surface = opts.surface;
    taskList = opts.taskList || null;
    registry = opts.registry || {};
    onChange = opts.onChange || (() => {});
    onOpen = opts.onOpen || (() => {});
    live.clear();
    topZ = 10;
    opened = 0;
  }

  AP.windows = {
    init, open: openWin, close, closeAll, focus, minimize, toggleMax, isOpen,
    get count() { return live.size; },
    ids: () => Array.from(live.keys()),
  };
})(window.AP);
