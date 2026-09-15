/* ---------------------------------------------------------------------------
   os.js — the retro desktop shell inside the monitor.

   PHASE 3 (not built yet): monitor frame, menu strip, taskbar with a live
   clock, desktop icons, the glass/solid chrome toggle, the CRT overlay and
   its off switch.

   enter(target) takes the name of the window the visitor asked for — 'about',
   'projects', 'contact', 'resume' — or null if they just clicked the monitor
   and want the desktop itself. Phase 3 opens that window on arrival; for now
   it is shown on the placeholder so the handoff from the scene is verifiable.
   --------------------------------------------------------------------------- */

(function (AP) {
  'use strict';

  const { $, el } = AP.util;

  function enter(target = null) {
    console.info(`[os] Phase 3 not built yet. Requested: ${target || 'desktop'}`);

    $('#os').replaceChildren(
      el('div', { class: 'os__pending' }, [
        el('p', { text: 'PHASE 3 — OS shell, windows, taskbar, CRT' }),
        el('p', { text: `requested: ${target || 'desktop'}` }),
      ])
    );

    $('#os').classList.add('is-active');
  }

  AP.os = { enter };
})(window.AP);
