// Set the palette before CSS loads. Follow the device until the reader chooses.
(() => {
  const root = document.documentElement;
  const key = 'ecav22-color-theme';
  const system = matchMedia('(prefers-color-scheme: dark)');
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const local = location.protocol === 'file:';
  const valid = value => value === 'light' || value === 'dark';
  let choice = local ? new URLSearchParams(location.search).get('theme') : null;
  try {
    if (valid(choice)) localStorage.setItem(key, choice);
    else choice = localStorage.getItem(key);
  } catch { /* The theme controls still work without storage. */ }
  // Discard a one-time local handoff so a refresh keeps the latest selection.
  if (local && location.search.includes('theme=')) {
    const here = new URL(location.href);
    here.searchParams.delete('theme');
    try { history.replaceState(history.state, '', here); } catch { /* Restricted file origin. */ }
  }
  root.classList.add('js');
  const currentTheme = () => valid(choice) ? choice : (system.matches ? 'dark' : 'light');
  function applyTheme() {
    const mode = currentTheme();
    root.dataset.theme = mode;
    for (const button of document.querySelectorAll('#theme-toggle button')) {
      button.setAttribute('aria-pressed', String(button.dataset.mode === mode));
    }
  }
  // Only fade an actual change. Initial rendering and navigation stay immediate.
  function changeTheme() {
    if (root.dataset.theme === currentTheme()) return;
    if (reducedMotion.matches || document.hidden || !document.startViewTransition ||
        !CSS.supports('selector(:active-view-transition)')) {
      applyTheme();
      return;
    }
    document.startViewTransition(applyTheme);
  }
  applyTheme();
  system.addEventListener('change', changeTheme);
  window.addEventListener('storage', event => {
    if (event.key !== key && event.key !== null) return;
    choice = event.newValue;
    changeTheme();
  });

  document.addEventListener('DOMContentLoaded', () => {
    applyTheme();
    for (const button of document.querySelectorAll('#theme-toggle button')) {
      button.addEventListener('click', () => {
        choice = button.dataset.mode;
        try { localStorage.setItem(key, choice); } catch { /* Session only. */ }
        changeTheme();
      });
    }

    // Browsers can give individual local HTML files separate storage.
    if (local) {
      document.addEventListener('click', event => {
        const link = event.target.closest('a[href]');
        if (!link || event.defaultPrevented || !valid(choice) || event.button !== 0 ||
            event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        const url = new URL(link.href);
        if (url.protocol !== 'file:' || !url.pathname.endsWith('.html') ||
            url.pathname === location.pathname) return;
        url.searchParams.set('theme', choice);
        event.preventDefault();
        location.assign(url.href);
      });
    }

    // The two disclosures share dismissal behavior, including on keyboard navigation.
    const toggles = document.querySelectorAll('button[aria-expanded][aria-controls]');
    function setOpen(button, open) {
      button.setAttribute('aria-expanded', String(open));
      document.getElementById(button.getAttribute('aria-controls')).classList.toggle('is-open', open);
    }
    for (const button of toggles) {
      const panel = document.getElementById(button.getAttribute('aria-controls'));
      const expanded = () => button.getAttribute('aria-expanded') === 'true';
      button.addEventListener('click', () => {
        setOpen(button, !expanded());
        if (expanded() && panel.id === 'sections') panel.querySelector('a').focus();
      });
      for (const event of ['click', 'focusin']) {
        document.addEventListener(event, ({target}) => {
          if (!button.contains(target) && !panel.contains(target)) setOpen(button, false);
        });
      }
      document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && expanded()) {
          setOpen(button, false);
          button.focus();
        }
      });
    }
    matchMedia('(min-width: 44em)').addEventListener('change', () => {
      toggles.forEach(button => setOpen(button, false));
    });
    matchMedia('(min-width: 57.8125em)').addEventListener('change', () => {
      toggles.forEach(button => setOpen(button, false));
    });
  });
})();
