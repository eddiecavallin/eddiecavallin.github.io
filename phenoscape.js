// Each position on the selected graph path is an actual culture. Cross-fading
// whole point clouds avoids inventing correspondences between individual cells.
(() => {
  const get = (id) => document.getElementById(id);
  const map = get('rh-map').getContext('2d');
  const real = get('rh-real').getContext('2d'),
    sim = get('rh-sim').getContext('2d');
  if (!map || !real || !sim || typeof rhinoMaps === 'undefined') return;
  const { cultures, branch, route, cells } = rhinoMaps;
  const selected = new Set(branch);
  const points = route.map((i) => cultures[i]);
  const slider = get('rh-slider'),
    play = get('rh-play'),
    playLabel = play.querySelector('span'),
    focus = get('rh-focus');
  const stops = [...get('rh-stops').children],
    markers = [...get('rh-markers').children];
  // The first half holds measured cells in path order. The second half
  // holds the corresponding reconstructions, including both training cultures.
  const generatedStart = stops.length;
  if (cells.length !== 2 * generatedStart) return;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const notes = [
    'The orange and yellow cells have high levels of cleaved caspase-3, a marker of programmed cell death.',
    'Cleaved PARP also marks programmed cell death. Compare where the brightest cells cluster in the two plots.',
    'Phosphorylated RB is a marker of cell proliferation. Look for the change in which region lights up.',
  ];
  // The same color limits apply to all ten populations for each marker.
  const ramp = [
    [61, 35, 116],
    [123, 44, 153],
    [194, 52, 115],
    [239, 100, 61],
    [255, 183, 24],
  ];
  function buildPalette(dark) {
    const stops = dark
      ? [
          [167, 151, 249],
          [211, 133, 241],
          [241, 112, 162],
          [255, 151, 85],
          [255, 225, 80],
        ]
      : ramp;
    return Array.from({ length: 32 }, (_, i) => {
      const t = (4 * i) / 31,
        k = Math.min(3, Math.floor(t));
      return (
        'rgb(' + stops[k].map((x, j) => Math.round(x + (t - k) * (stops[k + 1][j] - x))).join(',') + ')'
      );
    });
  }
  let palette;
  const mix = (a, b, t) => a + (b - a) * t;
  const clamp = (x) => Math.min(1, Math.max(0, x));
  const ease = (x) => x * x * (3 - 2 * x);
  let time = 2,
    marker = 0,
    focusAmount = 1,
    playing = false,
    frame,
    zoomFrame;
  let overview = false,
    previousIndex = -1,
    elapsed = 0,
    preview = true;

  // Render both plots in one joint projection. Drawing brighter cells last
  // keeps small groups visible where the cell density is high.
  function layer(rows) {
    const canvas = document.createElement('canvas');
    canvas.width = 620;
    canvas.height = 510;
    const g = canvas.getContext('2d');
    g.globalAlpha = 0.84;
    for (const row of [...rows].sort((a, b) => a[marker + 2] - b[marker + 2])) {
      g.beginPath();
      g.arc(310 + (row[0] - 500) * 0.526, 255 + (row[1] - 500) * 0.526, 5.3, 0, 2 * Math.PI);
      g.fillStyle = palette[row[marker + 2]];
      g.fill();
    }
    return canvas;
  }
  let plots;
  function drawMap() {
    const dark = document.documentElement.dataset.theme === 'dark';
    const scale = mix(0.056, 0.327, focusAmount);
    // Interpolate the camera offset in screen coordinates to keep the entire
    // route in view throughout the zoom.
    const center = [770, -3040].map((x) => (x * 0.327 * focusAmount) / scale);
    const project = (p) => [310 + (p[0] - center[0]) * scale, 255 + (p[1] - center[1]) * scale];
    const dot = (p, r, color, ring) => {
      map.beginPath();
      map.arc(p[0], p[1], r, 0, Math.PI * 2);
      map.fillStyle = color;
      map.fill();
      if (ring) {
        map.lineWidth = 3;
        map.strokeStyle = ring;
        map.stroke();
      }
    };
    map.clearRect(0, 0, 620, 510);
    const muted = dark ? '#bcc7d854' : '#8a9daa70';
    const accent = dark ? '#70d6e1' : '#087689';
    const paper = getComputedStyle(document.documentElement).getPropertyValue('--global-bg-color').trim();
    cultures.forEach((p, i) => {
      if (!selected.has(i)) dot(project(p), 3.7 + 3 * focusAmount, muted);
    });
    for (const i of branch)
      dot(project(cultures[i]), 4.3 + 3 * focusAmount, dark ? '#84c6db88' : '#3385a78a');
    const path = points.map(project);
    map.beginPath();
    for (const [x, y] of path) map.lineTo(x, y);
    map.lineCap = map.lineJoin = 'round';
    map.strokeStyle = paper;
    map.lineWidth = 11;
    map.stroke();
    map.strokeStyle = accent;
    map.lineWidth = 5;
    map.stroke();
    for (const p of path) dot(p, 6.5, paper, accent);
    const i = Math.min(3, Math.floor(time));
    const pos = path[i].map((v, j) => mix(v, path[i + 1][j], time - i));
    dot(pos, 22, '#ee772940');
    dot(pos, 11, '#e5641b', paper);
  }
  function draw(t) {
    time = t;
    slider.value = t;
    const i = Math.min(3, Math.floor(t)),
      j = Math.round(t),
      fade = ease(t - i);
    drawMap();
    for (const [g, offset] of [
      [real, 0],
      [sim, generatedStart],
    ]) {
      g.clearRect(0, 0, 620, 510);
      for (const [k, weight] of [
        [i, 1 - fade],
        [i + 1, fade],
      ]) {
        if (!weight) continue;
        g.globalAlpha = weight;
        g.drawImage(plots[k + offset], 0, 0);
      }
      g.globalAlpha = 1;
    }
    if (j === previousIndex) return;
    previousIndex = j;
    const label = j === 0 || j === stops.length - 1 ? 'Training set' : 'Held out';
    const name = stops[j].textContent;
    const measured = cells[j].length;
    const generated = cells[generatedStart + j].length;
    stops.forEach((b, k) => b.setAttribute('aria-pressed', String(k === j)));
    get('rh-status').textContent = name + ' · ' + label + ' · ' + measured + ' cells';
    slider.setAttribute('aria-valuetext', name + ', ' + label);
    real.canvas.setAttribute('aria-label', name + ', ' + measured + ' measured cells');
    sim.canvas.setAttribute('aria-label', name + ', ' + generated + ' generated cells');
  }
  function setMarker(i) {
    marker = i;
    markers.forEach((button, k) => button.setAttribute('aria-pressed', String(k === i)));
    get('rh-marker-note').textContent = notes[i];
    get('rh-label').textContent = markers[i].textContent;
    palette = buildPalette(document.documentElement.dataset.theme === 'dark');
    plots = cells.map(layer);
    draw(time);
  }
  function zoom(full, animate = true) {
    cancelAnimationFrame(zoomFrame);
    overview = full;
    focus.textContent = full ? 'Zoom to path' : 'Show full map';
    const start = performance.now(),
      from = focusAmount,
      to = full ? 0 : 1;
    function move(now) {
      const f = animate && !reduced.matches ? clamp((now - start) / 700) : 1;
      focusAmount = mix(from, to, ease(f));
      drawMap();
      if (f < 1) zoomFrame = requestAnimationFrame(move);
    }
    move(start);
  }
  function pause() {
    cancelAnimationFrame(frame);
    play.classList.remove('is-playing');
    playLabel.textContent = time === 4 ? 'Replay' : playing || time > 0 ? 'Resume' : 'Play';
    playing = false;
  }
  function seek(t) {
    preview = false;
    draw(t);
    // Invert smoothstep when resuming between two stops.
    elapsed = Number.isInteger(t)
      ? t * 3000 + 750
      : Math.floor(t) * 3000 + 1650 + 1350 * (0.5 - Math.sin(Math.asin(1 - 2 * (t % 1)) / 3));
    pause();
  }
  slider.oninput = () => seek(slider.valueAsNumber);
  slider.onkeydown = (e) => {
    const dir = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key];
    if (!dir) return;
    e.preventDefault();
    seek(Math.max(0, Math.min(4, dir > 0 ? Math.floor(time) + 1 : Math.ceil(time) - 1)));
  };
  stops.forEach((b, i) => (b.onclick = () => seek(i)));
  markers.forEach((b, i) => (b.onclick = () => setMarker(i)));
  focus.onclick = () => zoom(!overview);
  play.onclick = () => {
    if (playing) return pause();
    if (preview || time === 4) {
      elapsed = 0;
      draw(0);
      if (!reduced.matches) zoom(true, false);
    }
    preview = false;
    playing = true;
    play.classList.add('is-playing');
    playLabel.textContent = 'Pause';
    let last = performance.now();
    function step(now) {
      const prev = elapsed;
      elapsed += Math.max(0, Math.min(120, now - last));
      last = now;
      if (prev < 850 && elapsed >= 850) zoom(false);
      const i = Math.floor(elapsed / 3000);
      const progress = clamp(((elapsed % 3000) - 1650) / 1350);
      draw(Math.min(4, i + (reduced.matches ? Math.round(progress) : ease(progress))));
      if (elapsed >= 13400) pause();
      else frame = requestAnimationFrame(step);
    }
    frame = requestAnimationFrame(step);
  };
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && playing) pause();
  });
  new MutationObserver(() => setMarker(marker)).observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['data-theme'],
  });
  setMarker(0);
  get('rhino-demo').classList.add('ready');
  get('rhino-demo').hidden = false;
})();
