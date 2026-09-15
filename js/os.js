/* ---------------------------------------------------------------------------
   os.js — the retro desktop that lives inside the monitor.

   Builds the shell (desktop, icons, taskbar, clock, CRT overlay) and every
   window's contents. The window MANAGER is windows.js; this file only says
   what the windows are and what goes in them.

   The same shell is rendered twice: once full size into #os, and once, inert
   and scaled down, onto the monitor in the desk scene — so what you see on the
   glass before you click is the real thing, not a picture of it.
   --------------------------------------------------------------------------- */

(function (AP) {
  'use strict';

  const { $, el } = AP.util;

  const ICON = {
    home: '⌂', about: '▤', experience: '⌸', projects: '▦',
    skills: '⚙', contact: '✉', resume: '▧', project: '▪',
    search: '⌕', music: '♫',
  };

  let clockTimer = null;

  /* --- Small shared pieces ------------------------------------------------ */

  const section = (title, children) =>
    el('section', { class: 'doc__section' }, [
      el('h3', { class: 'doc__h3', text: title }),
      ...[].concat(children),
    ]);

  const para = (t) => el('p', { class: 'doc__p', text: t });

  const chips = (items) =>
    el('ul', { class: 'chips' }, items.map((t) => el('li', { class: 'chip', text: t })));

  const bullets = (items) =>
    el('ul', { class: 'doc__list' }, items.map((t) => el('li', { text: t })));

  /* A link that is only rendered when the URL is real. Every project has
     PLACEHOLDER_ strings in it until the repos are filled in, and a dead link
     is worse than no link. */
  function linkOut(label, url) {
    if (!url || String(url).startsWith('PLACEHOLDER_')) return null;
    return el('a', {
      class: 'btn-link', href: url, target: '_blank', rel: 'noopener noreferrer', text: label,
    });
  }

  /* --- Window contents ---------------------------------------------------- */

  function buildHome() {
    const site = AP.content.get('site');
    const s = site.screen;

    const nav = ['about', 'experience', 'projects', 'contact'].map((id) =>
      el('button', {
        type: 'button', class: 'home__nav-btn',
        onclick: () => AP.windows.open(id),
      }, [id.toUpperCase()])
    );

    return el('div', { class: 'home' }, [
      el('div', { class: 'home__main' }, [
        el('p', { class: 'home__greeting' }, [
          s.greeting,
          /* The waving GIF lives here now that the monitor shows the desktop
             rather than a title card. hideIfMissing means the line simply
             closes up until the file is supplied. */
          s.wave ? AP.content.image('wave', {
            class: 'home__wave', hideIfMissing: true, alt: '', eager: true,
          }) : null,
        ]),
        el('h2', { class: 'home__name', text: site.name }),
        el('p', { class: 'home__role', text: s.role }),
        el('p', { class: 'home__meta', text: `${s.focus}  ·  ${s.location}` }),
        el('nav', { class: 'home__nav', 'aria-label': 'Sections' }, nav),
      ]),
      el('p', { class: 'home__status' }, [
        el('span', { class: 'dot', 'aria-hidden': 'true' }),
        site.availability,
      ]),
    ]);
  }

  function buildAbout() {
    const a = AP.content.get('about');
    const ed = a.education;

    return el('article', { class: 'doc' }, [
      el('div', { class: 'doc__lede' }, [
        el('div', { class: 'doc__portrait' }, [AP.content.image(a.portrait, { class: 'portrait' })]),
        el('div', {}, a.body.map(para)),
      ]),
      section('Education', [
        el('p', { class: 'doc__p' }, [
          el('b', { text: ed.credential }), el('br'),
          `${ed.school} · ${ed.year} · GPA ${ed.gpa}`,
        ]),
        ed.honours && ed.honours.length ? bullets(ed.honours) : null,
      ]),
      section('Certifications',
        el('ul', { class: 'doc__list' }, a.certifications.map((c) =>
          el('li', {}, [el('b', { text: c.name }), ` — ${c.detail} (${c.year})`])
        ))
      ),
      section('Languages', chips(a.languages.map((l) => `${l.name} — ${l.level}`))),
    ]);
  }

  function buildExperience() {
    const x = AP.content.get('experience');
    return el('article', { class: 'doc' }, x.roles.map((r) =>
      el('section', { class: 'role' }, [
        el('h3', { class: 'role__title', text: r.title }),
        el('p', { class: 'role__meta', text: `${r.company} · ${r.location}` }),
        el('p', { class: 'role__dates', text: `${r.start} — ${r.end}` }),
        para(r.summary),
        bullets(r.bullets),
      ])
    ));
  }

  function buildProjects() {
    const p = AP.content.get('projects');

    return el('article', { class: 'doc' }, [
      para(p.intro),
      el('ul', { class: 'cards' }, p.items.map((item) =>
        el('li', {}, [
          el('button', {
            type: 'button', class: 'card',
            onclick: () => openProject(item.id),
          }, [
            el('span', { class: 'card__thumb' }, [AP.content.image(item.thumb, { alt: '' })]),
            el('span', { class: 'card__text' }, [
              el('span', { class: 'card__title', text: item.title }),
              el('span', { class: 'card__sub', text: item.subtitle }),
              el('span', { class: 'card__summary', text: item.summary }),
              el('span', { class: 'card__tags', text: `${item.category} · ${item.dates}` }),
            ]),
          ]),
        ])
      )),
    ]);
  }

  function buildProject(item) {
    return el('article', { class: 'doc' }, [
      el('p', { class: 'doc__kicker', text: `${item.category} · ${item.dates}${item.tag ? ' · ' + item.tag : ''}` }),
      para(item.what),
      section('The problem', para(item.problem)),
      section('Built with', chips(item.tech)),
      section('What I did', bullets(item.achievements)),
      item.gallery && item.gallery.length
        ? section('Photos', el('div', { class: 'gallery' },
            item.gallery.map((k) => AP.content.image(k, { class: 'gallery__img' }))))
        : null,
      (() => {
        const links = [linkOut('View on GitHub', item.links.github), linkOut('Live demo', item.links.demo)]
          .filter(Boolean);
        return links.length ? el('p', { class: 'doc__actions' }, links) : null;
      })(),
    ]);
  }

  function buildSkills() {
    const s = AP.content.get('skills');
    return el('article', { class: 'doc' }, [
      para(s.intro),
      ...s.drawers.map((d) => section(d.label, chips(d.items))),
    ]);
  }

  function buildContact() {
    const c = AP.content.get('contact');
    const site = AP.content.get('site');
    const enabled = c.form.enabled && !String(c.form.endpoint).startsWith('PLACEHOLDER_');

    return el('article', { class: 'doc' }, [
      para(c.intro),
      el('p', { class: 'doc__actions' }, [
        el('a', { class: 'btn-link', href: `mailto:${site.email}`, text: site.email }),
        linkOut('GitHub', site.github),
        linkOut('LinkedIn', site.linkedin),
      ]),
      section('Availability', para(c.availability)),
      enabled
        ? el('form', { class: 'form', method: 'POST', action: c.form.endpoint }, [
            el('label', { class: 'form__row' }, [
              el('span', { text: 'Your email' }),
              el('input', { type: 'email', name: 'email', required: true, autocomplete: 'email' }),
            ]),
            el('label', { class: 'form__row' }, [
              el('span', { text: 'Message' }),
              el('textarea', { name: 'message', rows: '5', required: true }),
            ]),
            el('button', { type: 'submit', class: 'btn-link', text: 'Send' }),
          ])
        : el('p', { class: 'doc__note', text: c.form.note }),
    ]);
  }

  /* --- Search --------------------------------------------------------------
     The index is built from the content JSON when the window opens rather than
     kept in a file of its own, so it can never fall out of step with what the
     windows actually show. Everything searchable already exists; this only
     flattens it. */
  function buildIndex() {
    const out = [];
    const add = (title, detail, where, open) => out.push({
      title, detail, where, open,
      hay: `${title} ${detail} ${where}`.toLowerCase(),
    });

    for (const it of AP.content.get('projects').items) {
      add(it.title, `${it.subtitle} \u2014 ${it.summary}`, 'Projects', () => openProject(it.id));
      for (const t of it.tech) add(t, `Used in ${it.title}`, 'Projects', () => openProject(it.id));
    }
    for (const d of AP.content.get('skills').drawers) {
      for (const item of d.items) add(item, d.label, 'Skills', () => AP.windows.open('skills'));
    }
    for (const r of AP.content.get('experience').roles) {
      add(r.title, `${r.company} \u00b7 ${r.start} \u2013 ${r.end}`, 'Experience',
          () => AP.windows.open('experience'));
    }

    const about = AP.content.get('about');
    add(about.education.credential, about.education.school, 'About Me', () => AP.windows.open('about'));
    for (const c of about.certifications) add(c.name, c.detail, 'About Me', () => AP.windows.open('about'));
    for (const l of about.languages) add(l.name, l.level, 'About Me', () => AP.windows.open('about'));

    const site = AP.content.get('site');
    add('Email', site.email, 'Contact', () => AP.windows.open('contact'));
    add('Resume', 'The one-page PDF', 'Resume', () => AP.windows.open('resume'));
    return out;
  }

  function buildSearch() {
    const index = buildIndex();
    const results = el('div', { class: 'search__results' });
    const status = el('p', { class: 'search__status', role: 'status' });
    const input = el('input', {
      type: 'search', class: 'search__input', autocomplete: 'off',
      placeholder: 'Search projects, skills, experience\u2026',
      'aria-label': 'Search the portfolio',
    });

    function render(q) {
      const query = q.trim().toLowerCase();
      if (!query) {
        results.replaceChildren();
        status.textContent = `${index.length} things to search. Start typing.`;
        return;
      }
      /* Every word must appear somewhere in the entry, so a second word
         narrows the result rather than widening it the way OR would. */
      const words = query.split(/\s+/);
      const hits = index.filter((e) => words.every((wd) => e.hay.includes(wd))).slice(0, 40);

      status.textContent = hits.length
        ? `${hits.length} result${hits.length === 1 ? '' : 's'}`
        : `Nothing matches \u201c${q.trim()}\u201d.`;

      results.replaceChildren(...hits.map((e) =>
        el('button', { type: 'button', class: 'search__hit', onclick: e.open }, [
          el('span', { class: 'search__hit-title', text: e.title }),
          el('span', { class: 'search__hit-detail', text: e.detail }),
          el('span', { class: 'search__hit-where', text: e.where }),
        ])
      ));
    }

    input.addEventListener('input', () => render(input.value));
    render('');
    /* A search window that needs a click before you can type is just a box. */
    requestAnimationFrame(() => input.focus({ preventScroll: true }));

    return el('div', { class: 'search' }, [
      el('div', { class: 'search__bar' }, [
        el('span', { class: 'search__icon', 'aria-hidden': 'true', text: ICON.search }),
        input,
      ]),
      status,
      results,
    ]);
  }

  function buildMusic() {
    const m = AP.content.get('music');
    const links = [
      linkOut('Spotify', m.links.spotify),
      linkOut('Apple Music', m.links.appleMusic),
      linkOut('Last.fm', m.links.lastfm),
    ].filter(Boolean);

    return el('article', { class: 'doc' }, [
      para(m.intro),
      section('While I work', para(m.whileWorking)),
      section('On repeat', chips(m.genres)),
      section('Artists',
        el('ul', { class: 'doc__list' }, m.artists.map((a) =>
          el('li', {}, [el('b', { text: a.name }), ` \u2014 ${a.note}`])
        ))
      ),
      links.length ? el('p', { class: 'doc__actions' }, links) : null,
      m.note ? el('p', { class: 'doc__note', text: m.note }) : null,
    ]);
  }

  function buildResume() {
    const site = AP.content.get('site');
    return el('article', { class: 'doc' }, [
      para('The one-page version, as a PDF.'),
      el('p', { class: 'doc__actions' }, [
        el('a', { class: 'btn-link', href: site.resume, target: '_blank', rel: 'noopener', text: 'Open resume (PDF)' }),
      ]),
      el('p', { class: 'doc__note', text: 'If this does not open, the PDF has not been added to the project yet.' }),
    ]);
  }

  /* --- Registry ----------------------------------------------------------- */

  const REGISTRY = {
    home:       { title: 'Welcome',    icon: ICON.home,       w: 760, h: 410, center: true, build: buildHome },
    about:      { title: 'About Me',   icon: ICON.about,      w: 680, h: 520, build: buildAbout },
    experience: { title: 'Experience', icon: ICON.experience, w: 640, h: 480, build: buildExperience },
    projects:   { title: 'Projects',   icon: ICON.projects,   w: 720, h: 540, build: buildProjects },
    skills:     { title: 'Skills',     icon: ICON.skills,     w: 600, h: 480, build: buildSkills },
    contact:    { title: 'Contact',    icon: ICON.contact,    w: 560, h: 460, build: buildContact },
    resume:     { title: 'Resume',     icon: ICON.resume,     w: 480, h: 280, build: buildResume },
    search:     { title: 'Search',     icon: ICON.search,     w: 580, h: 500, build: buildSearch },
    music:      { title: 'Music',      icon: ICON.music,      w: 560, h: 500, build: buildMusic },
  };

  /* Project detail windows are registered on demand — one per project, so each
     can be open, focused and closed independently like any other window. */
  function openProject(id) {
    const key = `project:${id}`;
    if (!REGISTRY[key]) {
      const item = AP.content.get('projects').items.find((p) => p.id === id);
      if (!item) return;
      REGISTRY[key] = {
        title: item.title, icon: ICON.project, w: 700, h: 560,
        build: () => buildProject(item),
      };
    }
    AP.windows.open(key);
  }

  const DESKTOP_ICONS = ['about', 'experience', 'projects', 'skills', 'music', 'contact', 'resume', 'search'];

  /* --- Shell -------------------------------------------------------------- */

  function clockText() {
    return new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  }

  function buildShell({ interactive }) {
    const site = AP.content.get('site');

    const icons = el('ul', { class: 'os-icons' }, DESKTOP_ICONS.map((id) => {
      const spec = REGISTRY[id];
      return el('li', {}, [
        el('button', {
          type: 'button', class: 'os-icon',
          onclick: interactive ? () => AP.windows.open(id) : null,
          tabindex: interactive ? null : '-1',
        }, [
          el('span', { class: 'os-icon__glyph', 'aria-hidden': 'true', text: spec.icon }),
          el('span', { class: 'os-icon__label', text: spec.title }),
        ]),
      ]);
    }));

    const surface = el('div', { class: 'os-windows' });
    const taskList = el('div', { class: 'os-tasks' });
    const clock = el('span', { class: 'os-clock', text: clockText() });

    const crt = el('div', { class: 'os-crt', 'aria-hidden': 'true' });

    const taskbar = el('div', { class: 'os-taskbar' }, [
      el('button', {
        type: 'button', class: 'os-start',
        onclick: interactive ? () => AP.windows.open('home') : null,
        tabindex: interactive ? null : '-1',
      }, [
        el('span', { class: 'os-start__glyph', 'aria-hidden': 'true', text: '◩' }),
        'START',
      ]),
      taskList,
      el('div', { class: 'os-tray' }, [
        el('button', {
          type: 'button', class: 'os-tray__btn', title: 'Toggle CRT effect',
          'aria-label': 'Toggle CRT effect',
          onclick: interactive ? (e) => {
            const shell = e.target.closest('.os-shell');
            const on = shell.classList.toggle('crt-off');
            e.currentTarget.setAttribute('aria-pressed', String(!on));
            AP.util.local.set('ap.crt', !on);
          } : null,
          tabindex: interactive ? null : '-1',
        }, ['CRT']),
        clock,
      ]),
    ]);

    const shell = el('div', { class: 'os-shell' }, [
      el('div', { class: 'os-desktop' }, [icons, surface, crt]),
      taskbar,
    ]);

    if (interactive && AP.util.local.get('ap.crt', true) === false) {
      shell.classList.add('crt-off');
    }

    return { shell, surface, taskList, clock };
  }

  /* --- The preview on the monitor ----------------------------------------- */

  /* A window built without the manager: no dragging, no taskbar entry, no
     focus tracking. The preview only has to look right. */
  function staticWindow(spec) {
    /* Placed in percentages, not pixels: the preview's virtual canvas grows and
       shrinks with the monitor's shape, and a pixel rect would drift off it. */
    return el('section', {
      class: 'win is-active',
      dataset: { state: 'open' },
    }, [
      el('div', { class: 'win__bar' }, [
        el('span', { class: 'win__icon', 'aria-hidden': 'true', text: spec.icon }),
        el('span', { class: 'win__title', text: spec.title }),
        el('span', { class: 'win__btns' }, ['–', '□', '✕'].map((g) =>
          el('span', { class: 'win__btn', 'aria-hidden': 'true', text: g })
        )),
      ]),
      el('div', { class: 'win__body' }, [spec.build()]),
    ]);
  }

  /* The preview is laid out at a fixed virtual WIDTH and scaled uniformly to
     whatever box it lands in. Its virtual HEIGHT is then whatever fills that
     box — the shell is a 1fr desktop over an auto taskbar, so extra height is
     simply more desktop. Scaling uniformly and letting the height float keeps
     the chrome undistorted at any monitor shape; fixing both dimensions would
     stretch it. */
  const PREVIEW_W = 1040;

  function buildPreview() {
    /* Built interactive from the start but held inert, so entering is a matter
       of letting the clicks through rather than throwing this away and
       rendering a second copy somewhere else. There is only ever one desktop. */
    const { shell, surface, taskList, clock } = buildShell({ interactive: true });
    surface.append(staticWindow(REGISTRY.home));

    const inner = el('div', { class: 'os-preview__inner', style: `width:${PREVIEW_W}px;` }, [shell]);
    const frame = el('div', { class: 'os-preview' }, [inner]);

    /* inert keeps the desktop out of the tab order and away from the
       accessibility tree while it is only scenery on the far side of the room.
       Entering lifts it. */
    frame.inert = true;
    frame.setAttribute('aria-hidden', 'true');

    /* Wake the desktop where it stands. The placeholder window is swapped for
       a real managed one, so it can be dragged, minimised and closed. */
    function activate(target = null) {
      frame.inert = false;
      frame.removeAttribute('aria-hidden');

      surface.replaceChildren();
      AP.windows.init({ surface, taskList, registry: REGISTRY });

      if (clockTimer) clearInterval(clockTimer);
      clockTimer = setInterval(() => { clock.textContent = clockText(); }, 15000);

      AP.windows.open(target && REGISTRY[target] ? target : 'home');
    }

    /* Put it back to sleep when the camera pulls out, so what is left on the
       glass is the same still frame the visitor first saw. */
    function deactivate() {
      frame.inert = true;
      frame.setAttribute('aria-hidden', 'true');
      if (clockTimer) { clearInterval(clockTimer); clockTimer = null; }
      AP.windows.closeAll();
      surface.replaceChildren(staticWindow(REGISTRY.home));
    }

    /* offsetWidth/Height, not getBoundingClientRect: the frame sits inside a
       skewed parent on the monitor, and a bounding rect would report the
       skewed box and scale the desktop wrong. */
    const fit = () => {
      const w = frame.offsetWidth;
      const h = frame.offsetHeight;
      if (!w || !h) return;
      const k = w / PREVIEW_W;
      frame.style.setProperty('--k', k.toFixed(5));
      inner.style.height = `${Math.round(h / k)}px`;
    };

    return { frame, fit, activate, deactivate };
  }

  AP.os = { buildPreview, openProject, REGISTRY };
})(window.AP);
