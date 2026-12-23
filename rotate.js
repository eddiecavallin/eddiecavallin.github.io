// Orthographic 3D viewer for chain A of 1ZAJ. The camera rotates the backbone,
// voxel axes, voxel centers and ligand together. No remote viewer is needed.
(() => {
  const get = (id) => document.getElementById(id);
  const canvas = get('protein3d'),
    g = canvas.getContext('2d');
  if (!g || typeof aldolase === 'undefined') return;
  const { chain, structure, axes, grid, ligand } = aldolase;
  const { width, height } = canvas;
  const reference = grid.filter((v) => v[3]);
  const center = [0, 1, 2].map((k) => reference.reduce((sum, p) => sum + p[k], 0) / reference.length);
  // The final voxel field stores the floor of the sigmoid score times 100.
  const threshold = 30;
  const initialZoom = 1.15;
  const play = get('run3');
  const playLabel = play.querySelector('span');
  let dark = document.documentElement.dataset.theme === 'dark';
  const buttons = [...get('modes3').children];
  const slider = get('vp-slider');
  const stageMs = 3000, duration = stageMs * buttons.length;
  const fadeStart = 0.68;
  const descriptions = [
    'The ribbon follows the backbone of aldolase A. The wider sections show helices and strands.',
    'The input grid has 32 voxels along each axis. Only the 2,220 voxels containing protein atoms are shown here.',
    'Orange voxels are the binding pocket predicted by VoxPocket at a threshold of 0.30.',
    'The blue voxels contain protein atoms within 4.5 Å of the bound ligand, shown in charcoal.',
    'Teal marks agreement. Blue voxels belong only to the reference pocket, and orange voxels belong only to the prediction.',
  ];
  const colors = ['#416dc8', '#008478', '#df7724', '#84b5db'];
  const scale = (a, t) => a.map((x) => x * t);
  const sub = (a, b) => a.map((v, i) => v - b[i]);
  const add = (a, b) => a.map((v, i) => v + b[i]);
  const unit = (v) => scale(v, 1 / Math.max(0.0001, Math.hypot(...v)));
  const cross = ([a, b, c], [x, y, z]) => [b * z - c * y, c * x - a * z, a * y - b * x];
  const dot = (a, b) => a.reduce((s, x, k) => s + x * b[k], 0);
  const lerp = (a, b, t) => a + (b - a) * t;
  const smooth = (t) => t * t * (3 - 2 * t);
  const cap = (x) => Math.min(1, Math.max(0, x));

  // Round the backbone path, orient a flattened ellipse along each helix or
  // strand, then sweep the cross-section down a Catmull–Rom spline.
  const rings = [],
    segments = 10;
  function buildRibbon() {
    const end = chain.length - 1;
    const p = chain.map((v, i) => {
      if (!i || i === end) return v;
      const k = structure[i] === 'H' ? 0.12 : 0.23;
      return add(scale(v, 1 - 2 * k), scale(add(chain[i - 1], chain[i + 1]), k));
    });
    const point = (i) => p[Math.max(0, Math.min(i, end))];
    let previous = [1, 0, 0];
    const controls = chain.map((v, i) => {
      const helix = structure[i] === 'H',
        sheet = structure[i] === 'E';
      let normal = helix
        ? sub(point(i + 2), point(i - 2))
        : sheet
          ? sub(add(point(i - 1), point(i + 1)), scale(v, 2))
          : previous;
      normal = unit(normal);
      if (dot(normal, previous) < 0) normal = scale(normal, -1);
      previous = normal;
      return {
        normal,
        wide: helix ? 1.72 : sheet ? 1.48 : 0.49,
        thin: helix ? 0.31 : sheet ? 0.28 : 0.49,
      };
    });
    let last = null;
    for (let i = 0; i < end; i++) {
      if (Math.hypot(...sub(chain[i + 1], chain[i])) > 5) {
        last = null;
        continue;
      }
      const a = point(i - 1),
        b = p[i],
        c = p[i + 1],
        d = point(i + 2);
      const dx = sub(c, a),
        q = b.map((v, j) => 2 * a[j] - 5 * v + 4 * c[j] - d[j]);
      const r = b.map((v, j) => 3 * (v - c[j]) + d[j] - a[j]);
      for (let n = 0; n < 6 || (i === end - 1 && n === 6); n++) {
        const t = n / 6,
          f = smooth(t);
        const position = b.map((v, k) => v + t * 0.5 * (dx[k] + t * (q[k] + t * r[k])));
        const tangent = unit(dx.map((v, k) => v + t * (2 * q[k] + 3 * t * r[k])));
        const u = controls[i],
          v = controls[i + 1];
        let minor = unit(
          cross(
            tangent,
            u.normal.map((w, k) => lerp(w, v.normal[k], f)),
          ),
        );
        if (last && dot(minor, last) < 0) minor = scale(minor, -1);
        const major = cross(minor, tangent);
        const w = lerp(u.wide, v.wide, f),
          h = lerp(u.thin, v.thin, f);
        const ring = [];
        for (let j = 0; j < segments; j++) {
          const angle = (2 * Math.PI * j) / segments,
            x = Math.cos(angle),
            y = Math.sin(angle);
          const vertex = add(position, add(scale(major, w * x), scale(minor, h * y)));
          const normal = unit(add(scale(major, x / w), scale(minor, y / h)));
          ring.push([...vertex, ...normal]);
        }
        rings.push({ ring, join: !!last });
        last = minor;
      }
    }
  }
  buildRibbon();

  // A depth buffer makes self-occlusion stable as the chain turns. Shade
  // triangle vertices and interpolate their light levels across each face.
  const offscreen = document.createElement('canvas');
  offscreen.width = width;
  offscreen.height = height;
  const ctx = offscreen.getContext('2d'),
    image = ctx.createImageData(width, height);
  const pixels = image.data,
    zBuffer = new Float32Array(width * height);
  function triangle(a, b, c) {
    const bx = b[0] - a[0],
      by = b[1] - a[1],
      cx = c[0] - a[0],
      cy = c[1] - a[1];
    const det = bx * cy - by * cx;
    if (Math.abs(det) < 0.001) return;
    const left = Math.max(0, Math.ceil(Math.min(a[0], b[0], c[0])));
    const right = Math.min(width - 1, Math.floor(Math.max(a[0], b[0], c[0])));
    const top = Math.max(0, Math.ceil(Math.min(a[1], b[1], c[1])));
    const bottom = Math.min(height - 1, Math.floor(Math.max(a[1], b[1], c[1])));
    for (let y = top; y <= bottom; y++) {
      let u = ((left - a[0]) * cy - (y - a[1]) * cx) / det;
      let v = ((y - a[1]) * bx - (left - a[0]) * by) / det;
      for (let x = left; x <= right; x++, u += cy / det, v -= by / det) {
        if (u < 0 || v < 0 || u + v > 1) continue;
        const index = y * width + x;
        const z = a[2] + (b[2] - a[2]) * u + (c[2] - a[2]) * v;
        if (z <= zBuffer[index]) continue;
        zBuffer[index] = z;
        const light = a[3] + (b[3] - a[3]) * u + (c[3] - a[3]) * v;
        const k = index * 4;
        pixels[k] = (dark ? 28 : 12) + light * 80;
        pixels[k + 1] = (dark ? 74 : 45) + light * 117;
        pixels[k + 2] = (dark ? 120 : 85) + light * 134;
        pixels[k + 3] = 255;
      }
    }
  }
  function ribbon(project, rotate, opacity) {
    pixels.fill(0);
    zBuffer.fill(-Infinity);
    let prev;
    for (const { ring, join } of rings) {
      const row = ring.map((v) => {
        const p = project(v),
          n = rotate(v[3], v[4], v[5]);
        const light = Math.max(0, -0.35 * n[0] + 0.58 * n[1] + 0.73 * n[2]);
        const glint = Math.pow(Math.max(0, -0.18 * n[0] + 0.3 * n[1] + 0.936 * n[2]), 12);
        p[3] = 0.22 + 0.72 * light + 0.38 * glint + 0.14 * cap(p[2] / 55 + 0.5);
        return p;
      });
      if (join)
        for (let i = 0; i < segments; i++) {
          const j = (i + 1) % segments;
          triangle(prev[i], row[i], row[j]);
          triangle(prev[i], prev[j], row[j]);
        }
      prev = row;
    }
    ctx.putImageData(image, 0, 0);
    g.globalAlpha = opacity;
    g.drawImage(offscreen, 0, 0);
    g.globalAlpha = 1;
  }
  // The three faces oriented toward the viewer are shared by every voxel.
  function cubeFaces(rotate, s) {
    const vectors = axes.map((axis) => {
      const v = rotate(...axis);
      const sign = v[2] >= 0 ? 1 : -1;
      return [sign * v[0] * s * 0.46, -sign * v[1] * s * 0.46, sign * v[2] * s * 0.46];
    });
    return vectors.map((axis, i) => {
      const u = vectors[(i + 1) % 3],
        v = vectors[(i + 2) % 3];
      const corners = [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
      ].map(([a, b]) => [axis[0] + a * u[0] + b * v[0], axis[1] + a * u[1] + b * v[1]]);
      const n = unit(axis);
      const light = 0.73 + 0.38 * Math.max(0, -n[0] * 0.42 - n[1] * 0.7 + n[2] * 0.57);
      const shades = colors.map(
        (hex) =>
          'rgb(' +
          hex
            .slice(1)
            .match(/../g)
            .map((a) => Math.round(parseInt(a, 16) * light))
            .join(',') +
          ')',
      );
      return { corners, shades };
    });
  }
  function cubes(list, faces, opacity) {
    if (opacity <= 0) return;
    g.globalAlpha = opacity;
    g.strokeStyle = 'rgba(255,255,255,.36)';
    g.lineWidth = 0.85;
    for (const [x, y, , color] of list) {
      for (const face of faces) {
        g.fillStyle = face.shades[color];
        g.beginPath();
        for (const p of face.corners) g.lineTo(x + p[0], y + p[1]);
        g.closePath();
        g.fill();
        g.stroke();
      }
    }
    g.globalAlpha = 1;
  }
  function showLigand(project, s, opacity) {
    if (opacity <= 0) return;
    g.globalAlpha = opacity;
    const atoms = ligand.map(project);
    g.lineWidth = s * 0.35;
    g.strokeStyle = '#242c3c';
    for (let i = 0; i < atoms.length; i++)
      for (let j = 0; j < i; j++) {
        if (Math.hypot(...sub(ligand[i], ligand[j])) > 1.93) continue;
        g.beginPath();
        g.moveTo(...atoms[i]);
        g.lineTo(...atoms[j]);
        g.stroke();
      }
    for (const [x, y] of atoms.sort((a, b) => a[2] - b[2])) {
      const r = s * 0.56,
        color = g.createRadialGradient(x - r * 0.35, y - r * 0.4, 0, x, y, r);
      color.addColorStop(0, '#acb5bd');
      color.addColorStop(0.45, '#3e4657');
      color.addColorStop(1, '#131c2b');
      g.beginPath();
      g.arc(x, y, r, 0, 2 * Math.PI);
      g.fillStyle = color;
      g.fill();
    }
    g.globalAlpha = 1;
  }

  let angle = 0,
    tilt = 0,
    stage = 4,
    magnification = initialZoom;
  let frame = null,
    elapsed = 0,
    selected = -1;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  function score() {
    let shared = 0,
      predicted = 0;
    for (const v of grid)
      if (v[4] >= threshold) {
        predicted++;
        shared += v[3];
      }
    const totals = [reference.length - shared, shared, predicted - shared];
    const keys = get('stats3').querySelectorAll('b');
    totals.forEach((n, i) => {
      keys[i].textContent = n;
      get('v-bars').children[i].style.flex = n + ' 1 0';
    });
    get('v-dice').textContent = ((2 * shared) / (reference.length + predicted)).toFixed(3);
  }
  function draw() {
    canvas.classList.toggle('close-up', magnification > 1.24);
    slider.value = stage;
    const mode = Math.round(stage);
    if (mode !== selected) {
      selected = mode;
      buttons.forEach((b, i) => b.setAttribute('aria-pressed', String(i === mode)));
      slider.setAttribute('aria-valuetext', buttons[mode].textContent);
      get('v-caption').textContent = descriptions[mode];
      canvas.setAttribute('aria-label', 'Aldolase A · 1ZAJ · ' + buttons[mode].textContent);
    }
    const sine = Math.sin(angle),
      cosine = Math.cos(angle),
      up = Math.sin(tilt),
      forward = Math.cos(tilt);
    function rotate(x, y, z) {
      const depth = z * cosine - x * sine;
      return [x * cosine + z * sine, y * forward - depth * up, depth * forward + y * up];
    }
    const s = 10.1 * magnification;
    const target = scale(center, cap((magnification - 1) * 1.3));
    function project(v) {
      const [x, y, z] = rotate(v[0] - target[0], v[1] - target[1], v[2] - target[2]);
      return [width / 2 + s * x, height / 2 - s * y, z];
    }
    g.clearRect(0, 0, width, height);
    const opacity = dark
        ? [1, 0.07, 0.61, 0.57, 0.62]
        : [1, 0.07, 0.38, 0.35, 0.4];
    const lo = Math.floor(stage),
      hi = Math.ceil(stage),
      fade = stage - lo;
    ribbon(project, rotate, lerp(opacity[lo], opacity[hi], fade));
    const faces = cubeFaces(rotate, s);
    function layer(i, alpha) {
      if (i === 0 || alpha <= 0) return;
      const voxels = [];
      for (const v of grid) {
        const known = v[3],
          pred = v[4] >= threshold;
        if ((i === 2 && !pred) || (i === 3 && !known) || (i === 4 && !known && !pred)) continue;
        const color = i === 1 ? 3 : i === 2 ? 2 : i === 3 ? 0 : known ? (pred ? 1 : 0) : 2;
        const p = project(v);
        if (p[0] < -2 * s || p[0] > width + 2 * s || p[1] < -2 * s || p[1] > height + 2 * s) continue;
        voxels.push([...p, color]);
      }
      cubes(
        voxels.sort((a, b) => a[2] - b[2]),
        faces,
        alpha * (i === 3 ? 0.67 : 1),
      );
      if (i === 3) showLigand(project, s, alpha);
    }
    layer(lo, 1 - fade);
    layer(hi, fade);
  }

  // This is a guided tour of one prediction. The camera motion and fades
  // explain each layer and do not represent successive inference steps.
  function pause() {
    cancelAnimationFrame(frame);
    frame = null;
    play.classList.remove('is-playing');
    playLabel.textContent = elapsed >= duration ? 'Replay' : elapsed ? 'Resume' : 'Play';
  }
  function renderTime() {
    const t = elapsed / stageMs;
    const i = Math.floor(t);
    const fade = smooth(cap((t - i - fadeStart) / (1 - fadeStart)));
    stage = Math.min(buttons.length - 1, i + (reduced.matches ? Math.round(fade) : fade));
    angle = reduced.matches ? 0 : (2 * Math.PI * t) / buttons.length;
    tilt = reduced.matches ? 0 : 0.21 * Math.sin(t * Math.PI * 0.8);
    magnification = reduced.matches ? 1 : 1 + 0.75 * smooth(cap((t - 1.35) / 1.3)) - 0.47 * smooth(cap(t - 4));
    draw();
  }
  function seek(value, keepPose = false) {
    // Map the distance between labeled stops back to the time in the crossfade.
    const i = Math.floor(value), fraction = value - i;
    const phase = fraction ? fadeStart + (1 - fadeStart) *
      (0.5 - Math.sin(Math.asin(1 - 2 * fraction) / 3)) : 0;
    elapsed = value === buttons.length - 1 ? duration : (i + phase) * stageMs;
    pause();
    if (keepPose) {
      // Let the reader compare layers at the same rotation and zoom.
      stage = value;
      draw();
    } else {
      renderTime();
    }
  }
  slider.oninput = () => seek(slider.valueAsNumber);
  slider.onkeydown = (e) => {
    const dir = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key];
    if (!dir) return;
    e.preventDefault();
    const next = dir > 0 ? Math.floor(slider.valueAsNumber) + 1 : Math.ceil(slider.valueAsNumber) - 1;
    seek(Math.max(0, Math.min(buttons.length - 1, next)));
  };
  buttons.forEach((button, i) => {
    button.onclick = () => seek(i, true);
  });

  let last;
  function tick(now) {
    if (frame === null) return;
    elapsed = Math.min(duration, elapsed + Math.min(90, Math.max(0, now - last)));
    last = now;
    renderTime();
    if (elapsed === duration) pause();
    else frame = requestAnimationFrame(tick);
  }
  play.onclick = () => {
    if (frame !== null) return pause();
    if (elapsed >= duration) elapsed = 0;
    play.classList.add('is-playing');
    playLabel.textContent = 'Pause';
    renderTime();
    if (get('modes3').getBoundingClientRect().bottom > window.innerHeight) {
      const viewer = get('spin3');
      const target = viewer.offsetHeight < window.innerHeight ? viewer : get('modes3');
      target.scrollIntoView({ block: 'nearest', behavior: reduced.matches ? 'instant' : 'smooth' });
    }
    last = performance.now();
    frame = requestAnimationFrame(tick);
  };
  get('reset3').onclick = () => {
    elapsed = 0;
    pause();
    angle = tilt = 0;
    stage = buttons.length - 1;
    magnification = initialZoom;
    draw();
  };

  function zoomBy(factor) {
    const next = Math.min(3.6, Math.max(0.8, magnification * factor));
    if (next === magnification) return false;
    pause();
    magnification = next;
    draw();
    return true;
  }
  canvas.addEventListener(
    'wheel',
    (e) => {
      if (e.deltaY === 0 || e.metaKey || (!e.ctrlKey && document.activeElement !== canvas)) return;
      const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? canvas.clientHeight : 1;
      const speed = e.ctrlKey ? 0.009 : 0.0016;
      // Let page scrolling continue once the viewer reaches either zoom limit.
      if (zoomBy(Math.exp(-e.deltaY * unit * speed))) e.preventDefault();
    },
    { passive: false },
  );

  // Use the previous positions of the active pointers for each movement.
  // Lifting one finger mid-pinch leaves the other ready to rotate without a jump.
  const pointers = new Map();
  const spacing = (a, b) => Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
  canvas.onpointerdown = (e) => {
    if (e.button !== 0 || pointers.size >= 2) return;
    pause();
    canvas.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, e);
  };
  canvas.onpointermove = (e) => {
    const before = pointers.get(e.pointerId);
    if (!before) return;
    pointers.set(e.pointerId, e);
    if (pointers.size === 2) {
      const other = [...pointers.values()].find((p) => p.pointerId !== e.pointerId);
      const oldDistance = spacing(before, other),
        newDistance = spacing(e, other);
      if (oldDistance > 1 && newDistance > 1) zoomBy(newDistance / oldDistance);
      return;
    }
    angle += (e.clientX - before.clientX) * 0.012;
    tilt += (e.clientY - before.clientY) * 0.012;
    draw();
  };
  canvas.onpointerup =
    canvas.onpointercancel =
    canvas.onlostpointercapture =
      (e) => {
        pointers.delete(e.pointerId);
      };
  canvas.onkeydown = (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (['+', '=', '-'].includes(e.key)) {
      e.preventDefault();
      zoomBy(e.key === '-' ? 1 / 1.15 : 1.15);
      return;
    }
    const step = { ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowDown: [0, 1], ArrowUp: [0, -1] }[e.key];
    if (!step) return;
    e.preventDefault();
    pause();
    angle += step[0] * 0.13;
    tilt += step[1] * 0.13;
    draw();
  };
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && frame !== null) pause();
  });
  new MutationObserver(() => {
    dark = document.documentElement.dataset.theme === 'dark';
    draw();
  }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  score();
  draw();
  get('spin3').classList.add('ready');
})();
