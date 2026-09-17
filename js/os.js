/* ---------------------------------------------------------------------------
   os.js — the retro desktop that lives inside the monitor.

   One maximised window holds the whole portfolio, laid out like a personal
   site from the late nineties: a sidebar with the name and the page list, and
   long-form pages beside it. The window manager (windows.js) still owns the
   chrome — minimise, maximise, close, drag — so it behaves like a desktop;
   this file says what is in the window and how its pages change.

   The same shell is rendered once. It sits inert on the monitor in the desk
   shot and is woken up in place when the camera moves in, so what is on the
   glass before the click is exactly what the click opens.
   --------------------------------------------------------------------------- */

(function (AP) {
  'use strict';

  const { el } = AP.util;

  /* --- Small shared pieces ------------------------------------------------ */

  const para = (t) => el('p', { text: t });
  const h1 = (t) => el('h1', { class: 'page__title', text: t });
  const h2 = (t) => el('h2', { class: 'page__h2', text: t });
  const h3 = (t) => el('h3', { class: 'page__h3', text: t });
  const bullets = (items) => el('ul', { class: 'page__list' }, items.map((t) => el('li', { text: t })));

  /* A link that is only rendered when the URL is real. Projects carry
     PLACEHOLDER_ strings until the repos are filled in, and a dead link is
     worse than no link. */
  function linkOut(label, url) {
    if (!url || String(url).startsWith('PLACEHOLDER_')) return null;
    return el('a', { href: url, target: '_blank', rel: 'noopener noreferrer', text: label });
  }

  const slug = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');

  /* --- Pages ---------------------------------------------------------------
     Each page returns the nodes that go in the content column. `nav` is how a
     page moves to another page, so a link inside the Search results or the
     home page goes through the same route as the sidebar. */

  function pageHome(nav) {
    const site = AP.content.get('site');
    const s = site.screen;

    return [
      el('p', { class: 'home__greeting' }, [
        s.greeting,
        /* hideIfMissing: until the GIF is supplied the line simply closes up. */
        s.wave ? AP.content.image('wave', { class: 'home__wave', hideIfMissing: true, alt: '', eager: true }) : null,
      ]),
      el('h1', { class: 'home__name', text: site.name }),
      el('p', { class: 'home__role', text: s.role }),
      el('p', { class: 'home__meta', text: `${s.focus} · ${s.location}` }),
      el('hr', { class: 'page__rule' }),
      el('p', {}, [
        'Thanks for stopping by. This is a small desktop holding my work — the ',
        navLink('projects', 'projects', nav), ' I have built, the ',
        navLink('experience', 'places I have worked', nav), ', and how to ',
        navLink('contact', 'get in touch', nav), '. Use the list on the left to move around.',
      ]),
      el('p', { class: 'home__status' }, [
        el('span', { class: 'home__dot', 'aria-hidden': 'true' }),
        site.availability,
      ]),
    ];
  }

  function navLink(route, label, nav) {
    return el('a', {
      href: `#/${route}`,
      text: label,
      onclick: (e) => { e.preventDefault(); nav(route); },
    });
  }

  function pageAbout() {
    const a = AP.content.get('about');
    const ed = a.education;

    return [
      h1('About Me'),
      el('figure', { class: 'page__portrait' }, [AP.content.image(a.portrait)]),
      ...a.body.map(para),
      h2('Education'),
      el('p', {}, [
        el('b', { text: ed.credential }), el('br'),
        `${ed.school} · ${ed.year} · GPA ${ed.gpa}`,
      ]),
      ed.honours && ed.honours.length ? bullets(ed.honours) : null,
      h2('Certifications'),
      el('ul', { class: 'page__list' }, a.certifications.map((c) =>
        el('li', {}, [el('b', { text: c.name }), ` — ${c.detail} (${c.year})`])
      )),
      h2('Languages'),
      bullets(a.languages.map((l) => `${l.name} — ${l.level}`)),
    ];
  }

  function pageExperience() {
    const x = AP.content.get('experience');
    return [
      h1('Experience'),
      ...x.roles.flatMap((r) => [
        el('div', { class: 'role__head' }, [
          el('h2', { class: 'page__h2', text: r.company }),
          el('span', { class: 'role__dates', text: `${r.start} – ${r.end}` }),
        ]),
        el('p', { class: 'role__title' }, [el('b', { text: r.title }), ` · ${r.location}`]),
        para(r.summary),
        bullets(r.bullets),
      ]),
    ];
  }

  /* Projects read as one long article, a section per project with numbered
     figures, the way a personal site of that era would have written them up.
     `filter` is a category name, or null for all of them. */
  function pageProjects(filter) {
    const p = AP.content.get('projects');
    const items = p.items
      .filter((it) => !filter || it.category === filter)
      .slice()
      .sort((a, b) => (b.featured === true) - (a.featured === true));

    let figure = 0;
    const fig = (key, caption) => {
      figure += 1;
      return el('figure', { class: 'page__figure' }, [
        AP.content.image(key),
        el('figcaption', {}, [el('b', { text: `Figure ${figure}:` }), ` ${caption}`]),
      ]);
    };

    return [
      h1(filter ? `Projects — ${filter}` : 'Projects'),
      filter ? null : para(p.intro),
      ...items.flatMap((it) => {
        const links = [linkOut('GitHub', it.links.github), linkOut('Live demo', it.links.demo)].filter(Boolean);
        return [
          el('section', { class: 'proj', dataset: { project: it.id } }, [
            h2(it.title),
            el('p', { class: 'proj__meta', text: [it.subtitle, it.category, it.dates, it.tag].filter(Boolean).join(' · ') }),
            fig(it.thumb, `${it.title} — ${it.subtitle}`),
            para(it.what),
            h3('The problem'),
            para(it.problem),
            h3('What I did'),
            bullets(it.achievements),
            el('p', {}, [el('b', { text: 'Built with: ' }), it.tech.join(', ')]),
            it.skills && it.skills.length
              ? el('p', {}, [el('b', { text: 'What it taught me: ' }), it.skills.join(', ')])
              : null,
            ...(it.gallery || []).map((k, i) => fig(k, `${it.title}, photo ${i + 1}`)),
            links.length
              ? el('ul', { class: 'page__list' }, links.map((a) => el('li', {}, [a])))
              : null,
          ]),
        ];
      }),
    ];
  }

  function pageSkills() {
    const data = AP.content.get('skills');
    return [
      h1('Skills'),
      para(data.intro),
      ...data.drawers.flatMap((d) => [
        h2(d.label),
        el('ul', { class: 'page__list page__list--cols' }, d.items.map((t) => el('li', { text: t }))),
      ]),
    ];
  }

  function pageMusic() {
    const m = AP.content.get('music');
    const links = [
      linkOut('Spotify', m.links.spotify),
      linkOut('Apple Music', m.links.appleMusic),
      linkOut('Last.fm', m.links.lastfm),
    ].filter(Boolean);

    return [
      h1('Music'),
      para(m.intro),
      h2('While I work'),
      para(m.whileWorking),
      h2('On repeat'),
      bullets(m.genres),
      h2('Artists'),
      el('ul', { class: 'page__list' }, m.artists.map((a) =>
        el('li', {}, [el('b', { text: a.name }), ` — ${a.note}`])
      )),
      links.length ? el('ul', { class: 'page__list' }, links.map((a) => el('li', {}, [a]))) : null,
      m.note ? el('p', { class: 'page__note', text: m.note }) : null,
    ];
  }

  function pageContact() {
    const c = AP.content.get('contact');
    const site = AP.content.get('site');
    const enabled = c.form.enabled && !String(c.form.endpoint).startsWith('PLACEHOLDER_');

    const address = el('p', { class: 'contact__address', text: site.email });

    /* Copying the address is what people come here to do. The clipboard API
       throws on an insecure origin, so the fallback selects the text instead
       of failing silently. */
    const copy = el('button', { type: 'button', class: 'btn', text: 'Copy address' });
    copy.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(site.email);
        copy.textContent = 'Copied';
      } catch (_) {
        copy.textContent = 'Press ⌘C to copy';
        const r = document.createRange();
        r.selectNodeContents(address);
        const sel = window.getSelection();
        sel.removeAllRanges();
        sel.addRange(r);
      }
      setTimeout(() => { copy.textContent = 'Copy address'; }, 2200);
    });

    return [
      h1('Contact'),
      para(c.intro),
      address,
      el('p', { class: 'page__actions' }, [
        el('a', { class: 'btn', href: `mailto:${site.email}`, text: 'Email me' }),
        copy,
      ]),
      el('ul', { class: 'page__list' }, [linkOut('GitHub', site.github), linkOut('LinkedIn', site.linkedin)]
        .filter(Boolean).map((a) => el('li', {}, [a]))),
      h2('Availability'),
      para(c.availability),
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
            el('button', { type: 'submit', class: 'btn', text: 'Send' }),
          ])
        : el('p', { class: 'page__note', text: c.form.note }),
    ];
  }

  function pageResume() {
    const site = AP.content.get('site');
    return [
      h1('Resume'),
      el('p', { class: 'page__actions' }, [
        el('a', { class: 'btn', href: site.resume, target: '_blank', rel: 'noopener', text: 'Open in a new tab' }),
        el('a', { class: 'btn', href: site.resume, download: '', text: 'Download' }),
      ]),
      /* <object> renders the PDF inline where it can and falls back to what is
         nested inside it where it cannot — including while the file does not
         exist yet. */
      el('object', { class: 'resume__viewer', data: site.resume, type: 'application/pdf', 'aria-label': 'Resume' }, [
        el('p', { class: 'page__note', text: `The resume PDF has not been added yet. Drop it in at ${site.resume} and it appears here.` }),
      ]),
    ];
  }

  /* The search index is built from the content JSON when the page opens, not
     kept in a file of its own, so it cannot drift from what the pages show. */
  function buildIndex() {
    const out = [];
    const add = (title, detail, where, route) => out.push({
      title, detail, where, route, hay: `${title} ${detail} ${where}`.toLowerCase(),
    });

    for (const it of AP.content.get('projects').items) {
      add(it.title, `${it.subtitle} — ${it.summary}`, 'Projects', `projects/${it.id}`);
      for (const t of it.tech) add(t, `Used in ${it.title}`, 'Projects', `projects/${it.id}`);
    }
    for (const d of AP.content.get('skills').drawers) {
      for (const item of d.items) add(item, d.label, 'Skills', 'skills');
    }
    for (const r of AP.content.get('experience').roles) {
      add(r.title, `${r.company} · ${r.start} – ${r.end}`, 'Experience', 'experience');
    }
    const about = AP.content.get('about');
    add(about.education.credential, about.education.school, 'About', 'about');
    for (const c of about.certifications) add(c.name, c.detail, 'About', 'about');
    for (const l of about.languages) add(l.name, l.level, 'About', 'about');

    const site = AP.content.get('site');
    add('Email', site.email, 'Contact', 'contact');
    add('Resume', 'The one-page PDF', 'Resume', 'resume');
    return out;
  }

  function pageSearch(nav, interactive) {
    const index = buildIndex();
    const results = el('ul', { class: 'search__results' });
    const status = el('p', { class: 'page__note', role: 'status' });
    const input = el('input', {
      type: 'search', class: 'search__input', autocomplete: 'off',
      placeholder: 'Search projects, skills, experience…',
      'aria-label': 'Search the portfolio',
    });

    function render(q) {
      const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
      if (!words.length) {
        results.replaceChildren();
        status.textContent = `${index.length} things to search. Start typing.`;
        return;
      }
      /* Every word must appear in an entry, so a second word narrows. */
      const hits = index.filter((e) => words.every((w) => e.hay.includes(w))).slice(0, 40);
      status.textContent = hits.length
        ? `${hits.length} result${hits.length === 1 ? '' : 's'}`
        : `Nothing matches “${q.trim()}”.`;
      results.replaceChildren(...hits.map((e) => el('li', {}, [
        navLink(e.route, e.title, nav),
        el('span', { class: 'search__where', text: ` — ${e.where}` }),
        el('br'),
        el('span', { class: 'search__detail', text: e.detail }),
      ])));
    }

    input.addEventListener('input', () => render(input.value));
    render('');
    if (interactive) requestAnimationFrame(() => input.focus({ preventScroll: true }));

    return [h1('Search'), input, status, results];
  }

  /* --- Routes --------------------------------------------------------------
     A route is the part of the address after '#/': 'about', 'projects',
     'projects/embedded' (a category) or 'projects/impactiq' (one project,
     shown in the full list and scrolled to). */

  function categories() {
    return AP.content.get('projects').categories;
  }

  function resolve(route) {
    const parts = String(route || '').replace(/^#?\/?/, '').split('/').filter(Boolean);
    const head = parts[0] || 'home';
    if (head === 'projects' && parts[1]) {
      const cat = categories().find((c) => slug(c) === parts[1]);
      if (cat) return { page: 'projects', category: cat, route: `projects/${slug(cat)}` };
      const item = AP.content.get('projects').items.find((it) => it.id === parts[1]);
      if (item) return { page: 'projects', project: item.id, route: `projects/${item.id}` };
      return { page: 'projects', route: 'projects' };
    }
    if (PAGES[head]) return { page: head, route: head };
    return null;
  }

  const PAGES = {
    home: { label: 'Home' },
    about: { label: 'About' },
    experience: { label: 'Experience' },
    projects: { label: 'Projects' },
    skills: { label: 'Skills' },
    music: { label: 'Music' },
    contact: { label: 'Contact' },
    resume: { label: 'Resume' },
    search: { label: 'Search' },
  };

  /* Hotspots and the Start menu name pages by these same ids, so anything
     that is not a page lands on the home page rather than on nothing. */
  const routeFor = (target) => (target && resolve(target) ? resolve(target).route : 'home');

  /* --- The portfolio window ------------------------------------------------ */

  function createPortfolio(initialRoute, { interactive }) {
    const site = AP.content.get('site');

    const main = el('main', { class: 'show__main', tabindex: '-1' });
    const navList = el('ul', { class: 'show__nav' });
    const links = new Map();   /* route -> <a> */

    function go(route) {
      const r = resolve(route) || resolve('home');
      const nav = (next) => go(next);

      let nodes;
      if (r.page === 'home') nodes = pageHome(nav);
      else if (r.page === 'about') nodes = pageAbout();
      else if (r.page === 'experience') nodes = pageExperience();
      else if (r.page === 'projects') nodes = pageProjects(r.category || null);
      else if (r.page === 'skills') nodes = pageSkills();
      else if (r.page === 'music') nodes = pageMusic();
      else if (r.page === 'contact') nodes = pageContact();
      else if (r.page === 'resume') nodes = pageResume();
      else nodes = pageSearch(nav, interactive);

      main.replaceChildren(el('article', { class: `page page--${r.page}` }, nodes.filter(Boolean)));

      /* The current page is marked in the list, and so is its parent when a
         project category is showing. */
      for (const [key, a] of links) {
        const current = key === r.route || (key === 'projects' && r.page === 'projects');
        a.classList.toggle('is-current', current);
        if (key === r.route) a.setAttribute('aria-current', 'page');
        else a.removeAttribute('aria-current');
      }

      /* Scroll the column, never the page: scrollIntoView would also scroll
         the scene's overflow-hidden ancestors and knock the desk out of frame. */
      main.scrollTop = 0;
      if (r.project) {
        const target = main.querySelector(`[data-project="${r.project}"]`);
        if (target) main.scrollTop = target.offsetTop - 12;
      }

      if (interactive) {
        const hash = `#/${r.route}`;
        if (window.location.hash !== hash) window.history.replaceState(null, '', hash);
      }
    }

    function item(route, label, sub = false) {
      const a = el('a', {
        href: `#/${route}`,
        class: `show__link${sub ? ' show__link--sub' : ''}`,
        text: label,
        tabindex: interactive ? null : '-1',
        onclick: (e) => { e.preventDefault(); go(route); },
      });
      links.set(route, a);
      return a;
    }

    for (const [id, page] of Object.entries(PAGES)) {
      const li = el('li', {}, [item(id, page.label)]);
      if (id === 'projects') {
        li.append(el('ul', { class: 'show__subnav' },
          categories().map((c) => el('li', {}, [item(`projects/${slug(c)}`, c, true)]))));
      }
      navList.append(li);
    }

    const node = el('div', { class: 'show' }, [
      el('aside', { class: 'show__side' }, [
        el('p', { class: 'show__name', text: site.name }),
        el('p', { class: 'show__tag', text: 'Portfolio' }),
        el('nav', { 'aria-label': 'Pages' }, [navList]),
      ]),
      main,
      el('p', { class: 'show__status', text: site.copyright }),
    ]);

    go(initialRoute);
    return { node, go };
  }

  /* --- Shell -------------------------------------------------------------- */

  const WINDOW_ID = 'portfolio';
  let portfolio = null;

  function windowSpec() {
    const site = AP.content.get('site');
    return {
      title: `${site.name} — Portfolio`,
      icon: '▣',
      w: 820, h: 540, center: true,
      build: () => portfolio.node,
    };
  }

  /* Open the portfolio at a page. If the window was closed it is rebuilt and
     maximised again; if it is open or minimised it is brought forward. */
  function navigate(route) {
    if (!AP.windows.isOpen(WINDOW_ID)) {
      portfolio = createPortfolio(route, { interactive: true });
      AP.windows.open(WINDOW_ID);
      AP.windows.toggleMax(WINDOW_ID);
    } else {
      AP.windows.focus(WINDOW_ID);
      portfolio.go(route);
    }
  }

  const DESKTOP_ICONS = [
    { route: 'home', label: 'My Portfolio', glyph: '▣' },
    { route: 'projects', label: 'Projects', glyph: '▦' },
    { route: 'resume', label: 'Resume', glyph: '▤' },
    { route: 'contact', label: 'Contact', glyph: '✉' },
  ];

  function buildShell({ interactive }) {
    const site = AP.content.get('site');
    const tab = interactive ? null : '-1';

    const icons = el('ul', { class: 'os-icons' }, DESKTOP_ICONS.map((ic) => el('li', {}, [
      el('button', {
        type: 'button', class: 'os-icon', tabindex: tab,
        onclick: interactive ? () => navigate(ic.route) : null,
      }, [
        el('span', { class: 'os-icon__glyph', 'aria-hidden': 'true', text: ic.glyph }),
        el('span', { class: 'os-icon__label', text: ic.label }),
      ]),
    ])));

    const surface = el('div', { class: 'os-windows' });
    const taskList = el('div', { class: 'os-tasks' });
    const crt = el('div', { class: 'os-crt', 'aria-hidden': 'true' });

    /* The Start menu lists the pages and carries the one signposted way back
       out to the desk — clicking the photo and Escape both work, but neither
       announces itself. */
    function closeMenu() {
      menu.hidden = true;
      startBtn.setAttribute('aria-expanded', 'false');
    }
    function toggleMenu() {
      const opening = menu.hidden;
      menu.hidden = !opening;
      startBtn.setAttribute('aria-expanded', String(opening));
      if (opening) menu.querySelector('.os-menu__item').focus({ preventScroll: true });
    }

    const menu = el('div', { class: 'os-menu', hidden: true }, [
      el('div', { class: 'os-menu__rail', 'aria-hidden': 'true' }, [el('span', { text: site.name })]),
      el('ul', { class: 'os-menu__list' }, [
        ...Object.entries(PAGES).map(([id, page]) => el('li', {}, [
          el('button', {
            type: 'button', class: 'os-menu__item',
            onclick: () => { closeMenu(); navigate(id); },
          }, [page.label]),
        ])),
        el('li', { class: 'os-menu__sep', role: 'separator' }),
        el('li', {}, [
          el('button', {
            type: 'button', class: 'os-menu__item',
            onclick: () => { closeMenu(); if (AP.scene && AP.scene.pullOut) AP.scene.pullOut(); },
          }, ['← Back to the desk']),
        ]),
      ]),
    ]);

    const startBtn = el('button', {
      type: 'button', class: 'os-start', tabindex: tab,
      'aria-haspopup': 'true', 'aria-expanded': 'false',
      onclick: interactive ? (e) => { e.stopPropagation(); toggleMenu(); } : null,
    }, [
      el('span', { class: 'os-start__glyph', 'aria-hidden': 'true', text: '■' }),
      'Start',
    ]);

    const taskbar = el('div', { class: 'os-taskbar' }, [
      startBtn,
      taskList,
      el('div', { class: 'os-tray' }, [
        el('button', {
          type: 'button', class: 'os-tray__btn', title: 'Toggle CRT effect',
          'aria-label': 'Toggle CRT effect', tabindex: tab,
          onclick: interactive ? (e) => {
            const shell = e.target.closest('.os-shell');
            const off = shell.classList.toggle('crt-off');
            e.currentTarget.setAttribute('aria-pressed', String(!off));
            AP.util.local.set('ap.crt', !off);
          } : null,
        }, ['CRT']),
      ]),
    ]);

    const shell = el('div', { class: 'os-shell' }, [
      el('div', { class: 'os-desktop' }, [icons, surface, crt, menu]),
      taskbar,
    ]);

    if (interactive) {
      shell.addEventListener('click', (e) => {
        if (!menu.hidden && !e.target.closest('.os-menu') && !e.target.closest('.os-start')) closeMenu();
      });
      shell.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && !menu.hidden) { e.stopPropagation(); closeMenu(); startBtn.focus(); }
      });
      if (AP.util.local.get('ap.crt', true) === false) shell.classList.add('crt-off');
    }

    return { shell, surface, taskList };
  }

  /* --- The preview on the monitor ----------------------------------------- */

  /* The portfolio window as it looks maximised, built without the manager.
     It only has to look right from across the room. */
  function staticWindow() {
    const spec = windowSpec();
    const still = createPortfolio('home', { interactive: false });
    return el('section', { class: 'win is-active', dataset: { state: 'max' } }, [
      el('div', { class: 'win__bar' }, [
        el('span', { class: 'win__icon', 'aria-hidden': 'true', text: spec.icon }),
        el('span', { class: 'win__title', text: spec.title }),
        el('span', { class: 'win__btns' }, ['–', '□', '✕'].map((g) =>
          el('span', { class: 'win__btn', 'aria-hidden': 'true', text: g })
        )),
      ]),
      el('div', { class: 'win__body' }, [still.node]),
    ]);
  }

  /* Laid out at a fixed virtual WIDTH and scaled uniformly into the screen;
     the height floats, so the chrome is never stretched whatever shape the
     monitor is. */
  const PREVIEW_W = 1040;

  function buildPreview() {
    const { shell, surface, taskList } = buildShell({ interactive: true });
    surface.append(staticWindow());

    const inner = el('div', { class: 'os-preview__inner', style: `width:${PREVIEW_W}px;` }, [shell]);
    const frame = el('div', { class: 'os-preview' }, [inner]);

    /* Inert while it is scenery on the far side of the room. */
    frame.inert = true;
    frame.setAttribute('aria-hidden', 'true');

    function activate(target = null) {
      frame.inert = false;
      frame.removeAttribute('aria-hidden');

      surface.replaceChildren();
      AP.windows.init({ surface, taskList, registry: { [WINDOW_ID]: windowSpec() } });

      /* A deep link in the address bar wins over whatever the hotspot asked for. */
      const fromHash = resolve(window.location.hash);
      navigate(fromHash ? fromHash.route : routeFor(target));
    }

    function deactivate() {
      frame.inert = true;
      frame.setAttribute('aria-hidden', 'true');
      AP.windows.closeAll();
      portfolio = null;
      surface.replaceChildren(staticWindow());
      /* Back at the desk, the address should not claim a page is open. */
      window.history.replaceState(null, '', window.location.pathname + window.location.search);
    }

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

  AP.os = { buildPreview, navigate, resolve };
})(window.AP);
