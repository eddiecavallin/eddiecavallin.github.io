// Draw a backbone cartoon directly from the two TrpCage traces. All rendering is
// local so the controls also work on file:// and in browsers without WebGL.
(() => {
  const canvas = document.getElementById('folding-snapshot');
  const context = canvas.getContext('2d');
  if (!context || typeof trpCagePaths === 'undefined') return;
  const { width, height } = canvas;
  const pixels = context.createImageData(width, height);
  const depth = new Float32Array(width * height);
  const tint = new Float32Array(depth.length);
  const mix = (a, b, t) => a + t * (b - a);
  const clamp = x => Math.max(0, Math.min(1, x));
  const length = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

  // Catmull–Rom interpolation passes through each recorded position. Apply
  // short distance corrections only *between* saved frames, so that adjacent
  // Cα positions stay connected even during the larger conformational changes.
  function spline(a, b, c, d, t) {
    return b + .5 * t * (c - a + t * (2*a - 5*b + 4*c - d + t * (3*(b-c) + d-a)));
  }
  function atFrame(frames, time) {
    const i = Math.floor(time), t = time - i;
    if (t === 0) return frames[i];
    const a = frames[i-1] || frames[i], b = frames[i];
    const c = frames[i+1], d = frames[i+2] || c;
    const points = b.map((p, j) =>
      p.map((x, k) => spline(a[j][k], x, c[j][k], d[j][k], t)));
    const lengths = b.slice(1).map((p, j) =>
      mix(length(b[j], p), length(c[j], c[j+1]), t));
    for (let pass = 0; pass < 12; pass++) {
      for (let j = 0; j < lengths.length; j++) {
        const p = points[j], q = points[j+1];
        const shift = .5 * (1 - lengths[j] / Math.max(.001, length(p, q)));
        for (let k = 0; k < 3; k++) {
          const delta = shift * (q[k] - p[k]);
          p[k] += delta;
          q[k] -= delta;
        }
      }
    }
    return points;
  }

  // Sweep a rounded cross section through the backbone, keeping the nearest
  // surface in a depth buffer. Overlapping loops then occlude one another.
  function sphere(x, y, z, radius, purple) {
    const r2 = radius * radius;
    const top = Math.max(0, Math.ceil(y - radius));
    const bottom = Math.min(height - 1, Math.floor(y + radius));
    for (let row = top; row <= bottom; row++) {
      const span2 = r2 - (row - y) ** 2;
      const span = Math.sqrt(span2);
      const left = Math.max(0, Math.ceil(x - span));
      const right = Math.min(width - 1, Math.floor(x + span));
      let n = row * width + left;
      for (let col = left; col <= right; col++, n++) {
        const front = z + Math.sqrt(span2 - (col - x) ** 2);
        if (front > depth[n]) {
          depth[n] = front;
          tint[n] = purple;
        }
      }
    }
  }

  // A drawing convention, not a secondary structure assignment. Broaden the
  // ribbon as i to i+4 distances approach those of a helix, averaging over
  // adjacent models to keep the ribbon edge steady during playback.
  const widths = trpCagePaths.map(frames => {
    const weights = frames.map(points => {
      let error = 0;
      for (let i = 2; i <= 4; i++) error += (length(points[i], points[i+4]) - 6.25) ** 2;
      return Math.exp(-error / 8);
    });
    return weights.map((w, i) => .5*w + .25*((weights[i-1] ?? w) + (weights[i+1] ?? w)));
  });
  function backbone(points, scale, broadening) {
    const p = points.map((v, i) => i === 0 || i === points.length-1 ? v :
      v.map((x, k) => .76*x + .12*(points[i-1][k] + points[i+1][k])));
    const axis = [0, 1, 2].map(k =>
      p[9][k] + p[8][k] + p[7][k] - p[2][k] - p[3][k] - p[4][k]);
    const norm = Math.max(.001, Math.hypot(...axis));
    for (let j = 0; j < p.length - 1; j++) {
      const a = p[j-1] || p[j], b = p[j], c = p[j+1], d = p[j+2] || c;
      const count = Math.ceil(length(b, c) * scale * .65);
      for (let step = 0; step <= count; step++) {
        const t = step / count, residue = 1 + j + t;
        const purple = clamp((9.8 - residue) * 1.8);
        const spread = broadening * purple * clamp(residue - 1.1);
        const radius = scale * (.56 - .2 * spread);
        const half = scale * 1.42 * spread;
        const slices = Math.ceil(half / 1.65);
        const [x, y, z] = b.map((v, k) => scale * spline(a[k], v, c[k], d[k], t));
        for (let l = -slices; l <= slices; l++) {
          const f = l / (slices || 1), s = half * f / norm;
          sphere(width/2 + x + s*axis[0], height/2 - y - s*axis[1] - scale,
            z + s*axis[2], radius * (1 - .22*f*f), purple);
        }
      }
    }
  }

  function shade() {
    // Finite differences give the surface normal. Ignore discontinuities
    // between separate parts of the chain when calculating highlights.
    const out = pixels.data;
    const slope = (a, b, z) => {
      const left = z - a, right = b - z;
      return Math.abs(left - right) < 3 ? (left + right) / 4 :
        (Math.abs(left) < Math.abs(right) ? left : right) / 2;
    };
    for (let n = 0; n < depth.length; n++) {
      const z = depth[n], k = n * 4;
      if (z === -10000) { out[k+3] = 0; continue; }
      const dx = slope(depth[n-2], depth[n+2], z);
      const dy = slope(depth[n-2*width], depth[n+2*width], z);
      const inv = 1 / Math.sqrt(1 + dx*dx + dy*dy);
      const diffuse = Math.max(0, (.36*dx + .55*dy + .75) * inv);
      const light = (.49 + .65*diffuse) * (.93 + .14*clamp(z/160 + .5));
      const shine = 74 * Math.pow(Math.max(0, (.19*dx + .29*dy + .938) * inv), 24);
      const f = tint[n];
      out[k]   = mix(23, 163, f) * light + shine;
      out[k+1] = mix(144, 53, f) * light + shine;
      out[k+2] = mix(157, 166, f) * light + shine;
      out[k+3] = 255;
    }
    context.putImageData(pixels, 0, 0);
  }

  const get = id => document.getElementById(id);
  const slider = get('stage'), play = get('play'), note = get('fold-note');
  const playLabel = play.querySelector('span');
  const notes = [
    note.textContent.trim(),
    'On Path II, the purple segment forms an α‑helix while the rest of the chain is still extended.'
  ];
  const buttons = [...get('paths').querySelectorAll('button')];
  const end = Number(slider.max);
  let path = 0, time = Number(slider.defaultValue), request = null, preview = true;

  function draw(frame) {
    time = frame;
    const points = atFrame(trpCagePaths[path], frame);
    depth.fill(-10000);
    // Ease in from the wider view needed for the extended chain.
    const zoom = clamp((frame - 3) / 12);
    const weight = mix(widths[path][Math.floor(frame)], widths[path][Math.ceil(frame)], frame % 1);
    backbone(points, mix(path ? 18.3 : 20, 21.3, zoom * zoom * (3 - 2 * zoom)), weight);
    shade();
    slider.value = frame;
    const label = 'Frame ' + Math.floor(frame) + ' / ' + end;
    if (get('iter').value !== label) get('iter').value = label;
    slider.setAttribute('aria-valuetext', Number.isInteger(frame)
      ? 'Frame ' + frame + ' of ' + end
      : 'Between frames ' + Math.floor(frame) + ' and ' + Math.ceil(frame));
  }

  // Spend longer on larger changes. Frames are model steps, not units of
  // physical time. The slider, keyboard and captions all use saved frame IDs.
  const durations = trpCagePaths.map(frames => frames.slice(1).map((frame, i) => {
    const mean = frame.reduce((s, p, j) => s + length(p, frames[i][j]), 0) / frame.length;
    return 148 + 104 * mean;
  }));
  function pause() {
    cancelAnimationFrame(request);
    request = null;
    play.classList.remove('is-playing');
    playLabel.textContent = preview || !time ? 'Play' : time === end ? 'Replay' : 'Resume';
  }
  play.onclick = () => {
    if (request !== null) return pause();
    if (preview || time >= end) draw(0);
    preview = false;
    play.classList.add('is-playing');
    playLabel.textContent = 'Pause';
    let previous = performance.now();
    function advance(now) {
      const elapsed = Math.min(80, Math.max(0, now - previous));
      previous = now;
      draw(Math.min(end, time + elapsed / durations[path][Math.floor(time)]));
      if (time < end) request = requestAnimationFrame(advance);
      else pause();
    }
    request = requestAnimationFrame(advance);
  };
  slider.oninput = () => {
    preview = false;
    draw(slider.valueAsNumber);
    pause();
  };
  // Pointer scrubbing is continuous. Arrow keys land on exact saved models.
  slider.onkeydown = e => {
    const direction = {ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1}[e.key];
    if (!direction) return;
    e.preventDefault();
    slider.value = direction > 0 ? Math.floor(time) + 1 : Math.ceil(time) - 1;
    slider.oninput();
  };
  function select(index) {
    path = index;
    buttons.forEach((btn, i) => btn.setAttribute('aria-pressed', String(index === i)));
    note.textContent = notes[index];
    canvas.setAttribute('aria-label', 'TrpCage backbone, Path ' + (path ? 'II' : 'I'));
    draw(time);
    pause();
  }
  buttons.forEach((btn, i) => btn.onclick = () => select(i));
  document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
  select(path);
  get('dream-demo').classList.add('ready');
})();
