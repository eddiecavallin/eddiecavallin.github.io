// GitHub Actions publishes records.json next to this page. The original shelf also works offline.
(() => {
  if (!['http:', 'https:'].includes(location.protocol)) return;

  const shelf = document.querySelector('#records .shelf');
  const saved = [...shelf.children];
  const editions = new Map(saved.map(link => [
    Number(link.pathname.split('/').pop()),
    {
      link,
      image: link.querySelector('img').src,
      country: link.querySelector('small').textContent.split(' · ')[1],
    },
  ]));
  const maxAge = 6 * 60 * 60 * 1000;
  let updated = 0;
  let lastCheck = 0;
  let pending = false;

  function element(tag, text) {
    const node = document.createElement(tag);
    node.textContent = text;
    return node;
  }

  function recordLink(record) {
    if (!Number.isSafeInteger(record.id) || record.id < 1 || !record.title || !record.artist) {
      throw new Error('Invalid release');
    }
    const local = editions.get(record.id);
    const link = document.createElement('a');
    link.href = 'https://www.discogs.com/release/' + record.id;
    const image = new Image(150, 150);
    image.alt = '';
    image.referrerPolicy = 'no-referrer';
    image.loading = 'lazy';
    const noArt = () => {
      const placeholder = element('span', 'No cover');
      placeholder.className = 'no-cover';
      image.replaceWith(placeholder);
    };
    link.append(image);
    if (record.cover || local) {
      image.onerror = () => {
        if (local && image.src !== local.image) image.src = local.image;
        else noArt();
      };
      image.src = record.cover || local.image;
    } else {
      noArt();
    }
    link.append(element('strong', record.title), element('span', record.artist));
    const details = [record.year, record.country || local?.country || record.label].filter(Boolean);
    if (details.length) link.append(element('small', details.join(' · ')));
    return link;
  }

  async function refresh() {
    if (pending || document.hidden) return;
    pending = true;
    lastCheck = Date.now();
    try {
      const response = await fetch('records.json', {cache: 'no-cache', signal: AbortSignal.timeout(12000)});
      if (!response.ok) throw new Error('Collection unavailable');
      const data = await response.json();
      const time = Date.parse(data.updated);
      if (!Number.isFinite(time) || Date.now() - time >= maxAge || !Array.isArray(data.records)) {
        throw new Error('Collection out of date');
      }
      if (time <= updated) return;
      // The HTML sets the featured releases and their order, even with an older full feed.
      const records = new Map(data.records.map(record => [record.id, record]));
      const links = Array.from(editions, ([id, local]) =>
        records.has(id) ? recordLink(records.get(id)) : local.link
      );
      shelf.replaceChildren(...links);
      updated = time;
    } catch {
      // Keep a recent successful response during a temporary interruption.
      if (Date.now() - updated >= maxAge) {
        if (updated) shelf.replaceChildren(...saved);
        updated = 0;
      }
    } finally {
      pending = false;
    }
  }

  refresh();
  setInterval(refresh, 15 * 60 * 1000);
  document.addEventListener('visibilitychange', () => {
    if (Date.now() - lastCheck > 5 * 60 * 1000) refresh();
  });
})();
