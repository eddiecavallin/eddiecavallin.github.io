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

  function setupImageViewer() {
    const viewer = document.createElement('dialog');
    if (!viewer.showModal) return;
    viewer.className = 'image-viewer';
    viewer.setAttribute('aria-label', 'Image viewer');
    viewer.innerHTML = `
      <div class="viewer-controls">
        <button type="button" class="viewer-zoom" aria-label="Zoom in" title="Zoom in">
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <circle cx="10" cy="10" r="7"/><path d="m15 15 6 6M7 10h6"/>
            <path class="viewer-plus" d="M10 7v6"/>
          </svg>
        </button>
        <button type="button" class="viewer-close" aria-label="Close image" title="Close (Esc)" autofocus>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 5l14 14M19 5 5 19"/></svg>
        </button>
      </div>
      <div class="viewer-stage"><img alt="" draggable="false" /></div>`;
    document.body.append(viewer);
    const stage = viewer.querySelector('.viewer-stage');
    const image = stage.querySelector('img');
    const zoom = viewer.querySelector('.viewer-zoom');
    function setZoom(enlarge, point) {
      const box = enlarge && image.getBoundingClientRect();
      if (enlarge && (!box.width || !box.height)) return;
      viewer.classList.toggle('is-zoomed', enlarge);
      stage.tabIndex = enlarge ? 0 : -1;
      zoom.title = enlarge ? 'Zoom out' : 'Zoom in';
      zoom.setAttribute('aria-label', zoom.title);
      image.style.width = enlarge ? Math.max(box.width * 2, image.naturalWidth) + 'px' : '';
      if (enlarge) {
        // Center on the tapped detail, or on the whole image for the toolbar.
        const x = point ? (point.clientX - box.left) / box.width : .5;
        const y = point ? (point.clientY - box.top) / box.height : .5;
        stage.scrollLeft = x * image.offsetWidth - stage.clientWidth / 2;
        stage.scrollTop = y * image.offsetHeight - stage.clientHeight / 2;
      }
    }
    zoom.addEventListener('click', () => setZoom(!viewer.classList.contains('is-zoomed')));
    image.addEventListener('click', event => setZoom(!viewer.classList.contains('is-zoomed'), event));
    viewer.querySelector('.viewer-close').addEventListener('click', () => viewer.close());
    viewer.addEventListener('click', event => {
      if (event.target === stage || event.target === viewer) viewer.close();
    });
    viewer.addEventListener('close', () => {
      if (viewer.open) return;
      setZoom(false);
      image.removeAttribute('src');
    });

    // Keep project links, downloads and modified clicks working normally.
    for (const link of document.querySelectorAll('a[href]:not([download]):not([target])')) {
      if (link.origin !== location.origin || !/\.(svg|jpe?g|png|webp|avif|gif)$/i.test(link.pathname)) continue;
      link.setAttribute('aria-haspopup', 'dialog');
      link.addEventListener('click', event => {
        if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey ||
            event.shiftKey || event.altKey) return;
        event.preventDefault();
        image.alt = link.querySelector('img')?.alt || link.textContent.trim();
        image.src = link.href;
        link.focus({ preventScroll: true });
        viewer.showModal();
      });
    }
  }

  document.addEventListener('DOMContentLoaded', () => {
    applyTheme();
    setupImageViewer();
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
