/*
 * Fix 2026: options page shown in its own tab, with the settings in numbered steps.
 * Builds the side menu from the sections (fieldsets), highlights the visible one, adds a "Next"
 * link at the end of each section and shows "Unsaved changes" until Save is clicked.
 */
'use strict';

document.addEventListener('DOMContentLoaded', () => {
  // locale.js fills the legends on DOMContentLoaded too; wait for it
  setTimeout(() => {
    const sections = [...document.querySelectorAll('main > fieldset')];
    const nav = document.getElementById('steps');
    const links = sections.map((section, i) => {
      const title = section.querySelector('legend').textContent.trim();
      section.id = section.id || 'step-' + (i + 1);
      section.dataset.step = i + 1;
      section.querySelector('legend').dataset.n = (i + 1) + ' · ';
      const a = document.createElement('a');
      a.href = '#' + section.id;
      a.dataset.step = i + 1;
      a.textContent = title;
      nav.appendChild(a);
      return a;
    });
    // "Next: <section>" at the end of every section but the last
    sections.forEach((section, i) => {
      const next = sections[i + 1];
      if (next) {
        const p = document.createElement('p');
        p.className = 'next';
        const a = document.createElement('a');
        a.href = '#' + next.id;
        a.textContent = locale.get('opt_next') + ' ' + next.querySelector('legend').textContent.trim() + ' →';
        p.appendChild(a);
        section.appendChild(p);
      }
    });
    // highlight the section in view: the observer only reports sections whose visibility changed,
    // so keep the set of visible ones and pick the top-most
    const mark = id => links.forEach(a => a.classList.toggle('active', a.getAttribute('href') === '#' + id));
    const visible = new Set();
    let lockUntil = 0; // while scrolling after a click in the menu, keep the clicked step
    const update = () => {
      if (Date.now() < lockUntil) {
        return;
      }
      const atBottom = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2;
      const list = atBottom ? [sections[sections.length - 1]] :
        sections.filter(s => visible.has(s));
      if (list.length) {
        mark(list[0].id);
      }
    };
    const observer = new IntersectionObserver(entries => {
      entries.forEach(e => e.isIntersecting ? visible.add(e.target) : visible.delete(e.target));
      update();
    }, {
      rootMargin: '-80px 0px -55% 0px'
    });
    sections.forEach(s => observer.observe(s));
    window.addEventListener('scroll', update, {passive: true});
    mark(sections[0].id);
    const go = id => {
      lockUntil = Date.now() + 900;
      mark(id);
      document.getElementById(id).scrollIntoView({behavior: 'smooth', block: 'start'});
      setTimeout(() => {
        lockUntil = 0;
      }, 950);
    };
    // menu and "Next" links
    document.addEventListener('click', e => {
      const a = e.target.closest('#steps a, .next a');
      if (a) {
        e.preventDefault();
        go(a.getAttribute('href').slice(1));
      }
    });
  });

  // unsaved changes
  const bar = document.getElementById('savebar');
  const status = document.getElementById('status');
  const dirty = () => {
    bar.dataset.dirty = 'true';
    status.textContent = locale.get('opt_unsaved');
  };
  document.querySelector('main').addEventListener('input', dirty);
  document.querySelector('main').addEventListener('change', dirty);
  document.getElementById('save').addEventListener('click', () => {
    delete bar.dataset.dirty;
  });
  window.addEventListener('beforeunload', e => {
    if (bar.dataset.dirty === 'true') {
      e.preventDefault();
      e.returnValue = '';
    }
  });
});
