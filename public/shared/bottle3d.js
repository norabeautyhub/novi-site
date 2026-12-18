/* NOVI 3D bottle — a label-wrapped bottle rendered with Three.js (window.THREE).
   Used by the website (products section) and the admin product editor (live preview).

   const b = NoviBottle3D.create(containerEl, { label, body, cap, capMetal, front, shape, labelScale, labelOffset });
   b.spin = radians; b.render(timeSeconds); b.update({...}); await b.snapshot(); b.dispose();

   shape (optional) comes from NoviBottle3D.analyzePhoto(url): the real outline of a bottle photo
   { pts:[[r,y]…] (r: radius, body = 1; y: height from the bottom, same units), H, capY, labelY0, labelY1 }.
   Without a shape a standard capsule bottle is drawn. */
(function () {
  const ok = () => { try { const c = document.createElement('canvas'); return !!(window.THREE && (c.getContext('webgl2') || c.getContext('webgl'))); } catch (e) { return false; } };

  function envMap(renderer) {
    const T = window.THREE;
    const s = new T.Scene();
    s.add(new T.Mesh(new T.BoxGeometry(20, 20, 20), new T.MeshBasicMaterial({ color: 0xefefef, side: T.BackSide })));
    const panel = (w, h, x, y, z, ry, k) => { const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: new T.Color(1, 1, 1).multiplyScalar(k), side: T.DoubleSide })); m.position.set(x, y, z); m.rotation.y = ry; s.add(m); };
    panel(6, 12, -7, 2, 3, Math.PI / 2.4, 3.2); panel(4, 12, 7, 1, 2, -Math.PI / 2.4, 2.2); panel(10, 3, 0, 9, 0, 0, 2);
    const pm = new T.PMREMGenerator(renderer);
    const t = pm.fromScene(s, 0.04).texture; pm.dispose(); return t;
  }
  function capBump(repeat) {
    const T = window.THREE;
    const c = document.createElement('canvas'); c.width = 256; c.height = 8;
    const x = c.getContext('2d');
    for (let i = 0; i < 256; i += 4) { x.fillStyle = i % 8 ? '#fff' : '#777'; x.fillRect(i, 0, 4, 8); }
    const t = new T.CanvasTexture(c); t.wrapS = T.RepeatWrapping; t.repeat.set(repeat || 10, 1); return t;
  }
  const SHAPE_V = 2; // raise when the way the shape is read from a photo improves
  const clamp = (v, a, z) => Math.max(a, Math.min(z, v));
  const num = (v, d) => (Number.isFinite(Number(v)) ? Number(v) : d);
  const validShape = (s) => s && Array.isArray(s.pts) && s.pts.length >= 6 && num(s.H, 0) > 0.5 && num(s.capY, 0) > 0;
  // radius of the shape at height y (linear between points)
  function rAt(pts, y) {
    if (y <= pts[0][1]) return pts[0][0];
    for (let i = 1; i < pts.length; i++) if (pts[i][1] >= y) { const a = pts[i - 1], b = pts[i]; const t = (y - a[1]) / ((b[1] - a[1]) || 1); return a[0] + (b[0] - a[0]) * t; }
    return pts[pts.length - 1][0];
  }

  function create(stage, opts) {
    if (!ok()) return null;
    const T = window.THREE;
    const renderer = new T.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    renderer.outputColorSpace = T.SRGBColorSpace;
    renderer.domElement.className = 'b3d';
    stage.appendChild(renderer.domElement);
    const scene = new T.Scene();
    scene.environment = envMap(renderer);
    const cam = new T.PerspectiveCamera(28, 1, 0.1, 100);
    // neutral white studio light (no colour tint); the colour tools in the admin change it per product
    const hemi = new T.HemisphereLight(0xffffff, 0xdcdcdc, 0.55); scene.add(hemi);
    const key = new T.DirectionalLight(0xffffff, 1.05); key.position.set(-4, 5, 6); scene.add(key);
    const rim = new T.DirectionalLight(0xffffff, 0.6); rim.position.set(5, 2, -4); scene.add(rim);
    const WARM = new T.Color('#ffcf94'), COOL = new T.Color('#bcd6ff'), WHITE = new T.Color('#ffffff');
    function tone() {
      const o = b.opts, br = clamp(num(o.bright, 1), 0.4, 1.8), li = clamp(num(o.light, 1), 0.2, 2), w = clamp(num(o.warm, 0), -1, 1);
      const tint = WHITE.clone().lerp(w >= 0 ? WARM : COOL, Math.abs(w) * 0.75);
      hemi.intensity = 0.7 * br * (1.35 - 0.35 * li); key.intensity = 1.05 * br * li; rim.intensity = 0.6 * br * li;
      key.color.copy(tint); rim.color.copy(tint); hemi.color.copy(WHITE.clone().lerp(tint, 0.5));
      grp.traverse((m) => { const mt = m.material; if (!mt) return; if (mt.userData.env === undefined) mt.userData.env = mt.envMapIntensity; mt.envMapIntensity = mt.userData.env * br; });
    }
    const grp = new T.Group(); scene.add(grp);
    const b = { stage, renderer, scene, cam, grp, spin: 0, drag: 0, tilt: 0, tiltT: 0, H: 4, W: 1, ready: false, opts: { ...opts }, tex: null };
    let loadId = 0;

    function clear() {
      while (grp.children.length) { const m = grp.children.pop(); m.geometry?.dispose(); if (m.material) { if (m.material.map && m.material.map !== b.tex) m.material.map.dispose(); m.material.bumpMap?.dispose(); m.material.dispose(); } }
    }
    // dark bottles reflect less of the bright studio, so black stays deep black like on the photo
    const lum = (c) => { const x = new T.Color(c || '#f4f4f4'); return 0.2126 * x.r + 0.7152 * x.g + 0.0722 * x.b; };
    // the studio lights make colours about twice as bright as on the photo; dark colours are pulled down
    // so a black bottle renders black (white bottles stay bright white)
    const darkFix = (c) => new T.Color(c || '#f4f4f4');
    const shine = (o) => clamp(num(o.shine, 0.5), 0, 1) * 2; // 1 = normal
    const bodyMat = (o) => { const d = lum(o.body) < 0.2, k = shine(o); return new T.MeshPhysicalMaterial({ color: darkFix(o.body), roughness: clamp((d ? 0.34 : 0.28) + (1 - k) * 0.25, 0.05, 0.9), metalness: 0, clearcoat: clamp((d ? 0.55 : 1) * k, 0, 1), clearcoatRoughness: d ? 0.2 : 0.12, envMapIntensity: (d ? 0.3 : 0.6) * k, side: T.DoubleSide }); };
    const capMat = (o, rep) => { const metal = num(o.capMetal, 0), d = !metal && lum(o.cap) < 0.2; return new T.MeshPhysicalMaterial({ color: metal ? o.cap || '#f4f4f4' : darkFix(o.cap), roughness: metal ? 0.25 : d ? 0.55 : 0.45, metalness: metal, bumpMap: capBump(rep), bumpScale: 0.6, clearcoat: d ? 0.15 : 0.3, envMapIntensity: (metal ? 1 : d ? 0.35 : lum(o.cap) > 0.45 ? 0.55 : 0.45) * shine(o), side: T.DoubleSide }); };
    function labelMesh(tex, radius, height, centerY) {
      const lb = clamp(num(b.opts.labelBright, 1), 0.4, 1.8);
      const m = new T.Mesh(new T.CylinderGeometry(radius, radius, height, 128, 1, true, -Math.PI, Math.PI * 2), new T.MeshPhysicalMaterial({ map: tex, color: new T.Color(0xc8c8c8).multiplyScalar(lb), emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.35 * lb, roughness: 0.5, clearcoat: 0.35, clearcoatRoughness: 0.3, envMapIntensity: 0.22 }));
      m.position.y = centerY; m.name = 'label'; return m;
    }

    function build() {
      clear(); tone();
      const o = b.opts, tex = b.tex;
      let asp = 3.4;
      if (tex) {
        tex.colorSpace = T.SRGBColorSpace; tex.wrapS = T.RepeatWrapping;
        tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
        tex.offset.x = num(o.front, 0.5) - 0.5; tex.needsUpdate = true;
        asp = Math.max(1.2, Math.min(8, tex.image.width / tex.image.height));
      }
      const scale = Math.max(0.3, Math.min(2.5, num(o.labelScale, 1)));
      const shift = Math.max(-0.5, Math.min(0.5, num(o.labelOffset, 0)));
      const s = o.useShape !== false && validShape(o.shape) ? o.shape : null;

      if (s) {
        /* ----- bottle from the photo outline ----- */
        const pts = s.pts.map((p) => [Math.max(0.02, num(p[0], 1)), num(p[1], 0)]).sort((a, c) => a[1] - c[1]);
        const H = num(s.H, pts[pts.length - 1][1]), capY = Math.min(H - 0.05, Math.max(0.2, num(s.capY, H * 0.8)));
        const bodyP = [[0, 0], ...pts.filter((p) => p[1] < capY), [rAt(pts, capY), capY], [0, capY]];
        const capP = [[0, capY - 0.002], [rAt(pts, capY) * 1.01, capY - 0.002], ...pts.filter((p) => p[1] > capY).map((p) => [p[0] * 1.01, p[1]]), [0, H]];
        grp.add(new T.Mesh(new T.LatheGeometry(bodyP.map((a) => new T.Vector2(a[0], a[1])), 96), bodyMat(o)));
        grp.add(new T.Mesh(new T.LatheGeometry(capP.map((a) => new T.Vector2(a[0], a[1])), 96), capMat(o, 12)));
        if (tex) {
          const y0 = num(s.labelY0, 0.15), y1 = num(s.labelY1, capY * 0.85);
          const mid = (y0 + y1) / 2 + shift * H;
          const rL = rAt(pts, mid) * 1.008;
          // the label covers the same height as on the photo (Label height slider still makes it bigger/smaller)
          const zone = y1 - y0 > 0.2 ? y1 - y0 : (2 * Math.PI * rL) / asp;
          const h = Math.min(H, zone * scale);
          grp.add(labelMesh(tex, rL, h, mid));
        }
        b.H = H; b.W = Math.max(...pts.map((p) => p[0]));
      } else {
        /* ----- standard capsule bottle ----- */
        const R = 1, LH = (2 * Math.PI * R) / asp, bodyH = LH + 0.34;
        const pts = [[0, 0], [0.9, 0], [0.985, 0.04], [1, 0.12], [1, bodyH], [0.985, bodyH + 0.12], [0.92, bodyH + 0.24], [0.8, bodyH + 0.31], [0.72, bodyH + 0.34], [0.72, bodyH + 0.46]].map((a) => new T.Vector2(a[0], a[1]));
        grp.add(new T.Mesh(new T.LatheGeometry(pts, 96), bodyMat(o)));
        if (tex) grp.add(labelMesh(tex, R + 0.006, LH * scale, 0.17 + LH / 2 + shift * bodyH));
        const capH = 0.6;
        const cap = new T.Mesh(new T.CylinderGeometry(0.76, 0.76, capH, 96, 1, false), capMat(o, 10));
        cap.position.y = bodyH + 0.4 + capH / 2; grp.add(cap);
        b.H = bodyH + 0.4 + capH; b.W = 1;
      }
      grp.position.y = -b.H / 2; tone();
      b.ready = true; fit();
      if (o.onReady) o.onReady(b);
    }
    function load() {
      const id = ++loadId;
      if (!b.opts.label) { if (b.tex) b.tex.dispose(); b.tex = null; build(); return; }
      new T.TextureLoader().load(b.opts.label, (t) => { if (id !== loadId) { t.dispose(); return; } if (b.tex) b.tex.dispose(); b.tex = t; build(); }, undefined, () => { if (id === loadId) { b.tex = null; build(); } });
    }
    function fit() {
      const w = stage.clientWidth, h = stage.clientHeight;
      if (!w || !h) return;
      renderer.setSize(w, h, false);
      cam.aspect = w / h;
      const f = 2 * Math.tan(T.MathUtils.degToRad(cam.fov / 2));
      // keep the whole bottle in view: add the radius (the front of the cap/body sits closer to the camera) and a margin for the tilt
      cam.position.set(0, 0.1, Math.max((b.H * 1.3) / f, (2.8 * b.W) / cam.aspect / f) + b.W * 1.1);
      cam.lookAt(0, 0, 0); cam.updateProjectionMatrix();
    }
    b.fit = fit;
    b.render = (t = performance.now() / 1000) => {
      if (!b.ready) return;
      b.tilt += (b.tiltT - b.tilt) * 0.08;
      grp.rotation.y = b.spin + b.drag;
      grp.rotation.z = Math.sin(t * 0.9) * 0.03 + b.tilt * 0.4;
      grp.rotation.x = 0.06;
      renderer.render(scene, cam);
    };
    b.update = (o) => {
      const needLoad = o.label !== undefined && o.label !== b.opts.label;
      const keys = ['body', 'cap', 'capMetal', 'front', 'labelScale', 'labelOffset', 'useShape', 'shine', 'labelBright'];
      const needBuild = keys.some((k) => o[k] !== undefined && o[k] !== b.opts[k]) || (o.shape !== undefined && JSON.stringify(o.shape) !== JSON.stringify(b.opts.shape));
      Object.assign(b.opts, o); tone();
      if (needLoad) load(); else if (needBuild) build();
    };
    // Front view of the bottle as a transparent image (Blob, webp), cropped to the bottle.
    b.snapshot = (height = 1400) => new Promise((resolve, reject) => {
      if (!b.ready) return reject(new Error('The 3D bottle is not ready yet'));
      const W0 = stage.clientWidth, H0 = stage.clientHeight, pr = renderer.getPixelRatio();
      const w = Math.round(height * 0.8), h = height;
      const keep = { spin: b.spin, drag: b.drag, tilt: b.tilt, rz: grp.rotation.z };
      renderer.setPixelRatio(1); renderer.setSize(w, h, false); cam.aspect = w / h;
      const f = 2 * Math.tan(T.MathUtils.degToRad(cam.fov / 2));
      cam.position.set(0, 0.1, Math.max((b.H * 1.12) / f, (2.5 * b.W) / cam.aspect / f) + b.W * 1.1); cam.lookAt(0, 0, 0); cam.updateProjectionMatrix();
      grp.rotation.set(0.06, 0, 0);
      renderer.render(scene, cam);
      const url = renderer.domElement.toDataURL('image/png');
      renderer.setPixelRatio(pr); b.spin = keep.spin; b.drag = keep.drag; b.tilt = keep.tilt;
      renderer.setSize(W0, H0, false); fit();
      const img = new Image();
      img.onload = () => {
        const c = document.createElement('canvas'); c.width = w; c.height = h;
        const x = c.getContext('2d'); x.drawImage(img, 0, 0);
        const d = x.getImageData(0, 0, w, h).data;
        let x0 = w, y0 = h, x1 = 0, y1 = 0;
        for (let yy = 0; yy < h; yy++) for (let xx = 0; xx < w; xx++) if (d[(yy * w + xx) * 4 + 3] > 8) { if (xx < x0) x0 = xx; if (xx > x1) x1 = xx; if (yy < y0) y0 = yy; if (yy > y1) y1 = yy; }
        if (x1 <= x0) return reject(new Error('Nothing to capture'));
        const pad = 12, cw = x1 - x0 + pad * 2, ch = y1 - y0 + pad * 2;
        const o = document.createElement('canvas'); o.width = cw; o.height = ch;
        o.getContext('2d').drawImage(c, x0 - pad, y0 - pad, cw, ch, 0, 0, cw, ch);
        o.toBlob((bl) => (bl ? resolve(bl) : reject(new Error('Could not create the image'))), 'image/webp', 0.92);
      };
      img.onerror = () => reject(new Error('Could not create the image'));
      img.src = url;
    });
    b.dispose = () => { clear(); if (b.tex) b.tex.dispose(); renderer.dispose(); renderer.domElement.remove(); ro.disconnect(); };

    const ro = new ResizeObserver(fit); ro.observe(stage);
    let down = null;
    stage.addEventListener('pointerdown', (e) => { down = { x: e.clientX, d: b.drag }; try { stage.setPointerCapture(e.pointerId); } catch (_) {} });
    stage.addEventListener('pointermove', (e) => {
      if (down) b.drag = down.d + (e.clientX - down.x) * 0.012;
      else { const r = stage.getBoundingClientRect(); b.tiltT = ((e.clientX - r.left) / r.width - 0.5) * 0.25; }
    });
    const up = () => { down = null; };
    stage.addEventListener('pointerup', up); stage.addEventListener('pointercancel', up);
    stage.addEventListener('pointerleave', () => { b.tiltT = 0; });
    load();
    return b;
  }

  /* ---------- read a bottle's shape, cap and colours from a photo ---------- */
  const hex = (c) => '#' + c.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
  const dist = (a, c) => Math.sqrt((a[0] - c[0]) ** 2 + (a[1] - c[1]) ** 2 + (a[2] - c[2]) ** 2);
  function median(list) {
    if (!list.length) return [240, 240, 240];
    const m = (k) => { const v = list.map((c) => c[k]).sort((a, c) => a - c); return v[v.length >> 1]; };
    return [m(0), m(1), m(2)];
  }
  function analyzePhoto(src) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onerror = () => reject(new Error('Could not open the photo'));
      img.onload = () => {
        try {
          const sc = Math.min(1, 700 / img.naturalHeight, 700 / img.naturalWidth);
          const w = Math.max(20, Math.round(img.naturalWidth * sc)), h = Math.max(20, Math.round(img.naturalHeight * sc));
          const c = document.createElement('canvas'); c.width = w; c.height = h;
          const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(img, 0, 0, w, h);
          const p = x.getImageData(0, 0, w, h).data;
          const px = (i) => [p[i * 4], p[i * 4 + 1], p[i * 4 + 2]];
          // background colour from the corners
          const corners = [];
          for (const [cx, cy] of [[0, 0], [w - 6, 0], [0, h - 6], [w - 6, h - 6]]) for (let yy = cy; yy < cy + 6; yy++) for (let xx = cx; xx < cx + 6; xx++) { const i = yy * w + xx; if (p[i * 4 + 3] > 20) corners.push(px(i)); }
          const bg = median(corners);
          // a plain, even background lets us use a tight threshold (white bottle on a light background)
          const spread = corners.length ? Math.sqrt(corners.reduce((s, c) => s + dist(c, bg) ** 2, 0) / corners.length) : 0;
          const thr = Math.max(11, Math.min(40, spread * 4 + 9));
          // flood the background in from the edges
          const isBg = new Uint8Array(w * h), st = [];
          const bgLike = (i) => p[i * 4 + 3] < 25 || dist(px(i), bg) < thr;
          for (let i = 0; i < w; i++) st.push(i, (h - 1) * w + i);
          for (let j = 0; j < h; j++) st.push(j * w, j * w + w - 1);
          while (st.length) { const i = st.pop(); if (isBg[i] || !bgLike(i)) continue; isBg[i] = 1; const xx = i % w, yy = (i / w) | 0; if (xx > 0) st.push(i - 1); if (xx < w - 1) st.push(i + 1); if (yy > 0) st.push(i - w); if (yy < h - 1) st.push(i + w); }
          // width of the bottle on every row
          const L = new Int32Array(h).fill(-1), Rr = new Int32Array(h).fill(-1);
          for (let yy = 0; yy < h; yy++) { let a = -1, bb = -1; for (let xx = 0; xx < w; xx++) if (!isBg[yy * w + xx]) { if (a < 0) a = xx; bb = xx; } L[yy] = a; Rr[yy] = bb; }
          const half = Array.from({ length: h }, (_, yy) => (L[yy] >= 0 ? (Rr[yy] - L[yy] + 1) / 2 : 0));
          const maxW = Math.max(...half);
          if (maxW < 8) throw new Error('Could not find the bottle in the photo. Use a photo with a plain, light background.');
          let top = 0, bot = h - 1;
          while (top < h && half[top] < maxW * 0.08) top++;
          while (bot > top && half[bot] < maxW * 0.08) bot--;
          const rowsH = bot - top + 1;
          if (rowsH < 20) throw new Error('The bottle in the photo is too small');
          // smooth the widths (median of 5 rows)
          const sm = half.map((_, yy) => { const v = []; for (let k = -2; k <= 2; k++) { const q = Math.min(bot, Math.max(top, yy + k)); v.push(half[q]); } return v.sort((a, c) => a - c)[2]; });
          const body = [...sm.slice(top, bot + 1)].sort((a, c) => a - c)[Math.floor(rowsH * 0.9)] || maxW;
          // average colour of the middle band of each row
          const rowCol = new Array(h).fill(null);
          for (let yy = top; yy <= bot; yy++) {
            const cx = (L[yy] + Rr[yy]) / 2, hw = Math.max(1, (Rr[yy] - L[yy]) * 0.3);
            let r = 0, g = 0, bl = 0, n = 0;
            for (let xx = Math.round(cx - hw); xx <= Math.round(cx + hw); xx++) { const i = yy * w + xx; if (xx < 0 || xx >= w || isBg[i]) continue; r += p[i * 4]; g += p[i * 4 + 1]; bl += p[i * 4 + 2]; n++; }
            rowCol[yy] = n ? [r / n, g / n, bl / n] : null;
          }
          const meanRows = (a, z) => { let r = 0, g = 0, bl = 0, n = 0; for (let yy = Math.max(top, a); yy <= Math.min(bot, z); yy++) if (rowCol[yy]) { r += rowCol[yy][0]; g += rowCol[yy][1]; bl += rowCol[yy][2]; n++; } return n ? [r / n, g / n, bl / n] : null; };
          // cap: first look at the outline. The cap is the top part with an even width; it ends where the
          // width changes (the neck gets thinner or the shoulder gets wider). This works even when the cap
          // and the bottle are the same colour (black cap on a black bottle) and when the photo has a label.
          const k = Math.max(3, Math.round(rowsH * 0.025));
          let capRow = -1, best = 0, byShape = false;
          {
            const a0 = top + Math.round(rowsH * 0.02), a1 = top + Math.round(rowsH * 0.07);
            const ref = [...sm.slice(a0, a1 + 1)].sort((x, y) => x - y);
            const capW = ref[ref.length >> 1] || 0, tol = Math.max(2, body * 0.045);
            let run = 0;
            for (let yy = a1; yy < top + rowsH * 0.55; yy++) {
              if (Math.abs(sm[yy] - capW) > tol) { if (++run >= 3) { capRow = yy - 2; byShape = true; break; } } else run = 0;
            }
            // the cap is as wide as the body: the outline can't tell, use colour below
            if (byShape && capW > body * 0.94 && sm[capRow + 3] > capW) byShape = false;
            if (byShape) best = 99;
          }
          if (!byShape) {
            // colour: the first clear colour/width change from the top
            const scores = [];
            for (let yy = top + k; yy < top + rowsH * 0.6; yy++) {
              const a = meanRows(yy - k, yy - 1), c2 = meanRows(yy + 1, yy + k);
              if (!a || !c2) { scores.push([yy, 0]); continue; }
              const wA = (sm[yy - k] + sm[yy - 1]) / 2, wB = (sm[yy + 1] + sm[yy + k]) / 2;
              const sc = dist(a, c2) + Math.abs(wA - wB) / body * 60;
              scores.push([yy, sc]); if (sc > best) best = sc;
            }
            const firm = Math.max(22, best * 0.55);
            for (let i = 0; i < scores.length; i++) if (scores[i][1] >= firm) { let j = i; while (j + 1 < scores.length && scores[j + 1][1] >= scores[j][1]) j++; capRow = scores[j][0]; break; }
          }
          if (best < 22 || capRow < 0) {
            // nothing clear: the cap starts where the neck narrows most, going up from the middle
            capRow = top + Math.round(rowsH * 0.2);
            for (let yy = top + Math.round(rowsH * 0.5); yy > top; yy--) if (sm[yy] < body * 0.82) { capRow = yy; break; }
          }
          const yOf = (row) => (bot - row) / body;
          // label zone = the longest straight part of the body (below the cap)
          // tidy the outline: a bottle is round and smooth, so remove the dents a busy photo or a white-on-white
          // edge leaves behind. Sides between the base and the shoulder are straight, the shoulder only gets
          // narrower going up, and the cap has one even width.
          {
            let sTop = -1, bEnd = -1;
            for (let yy = capRow + 2; yy <= bot; yy++) if (sm[yy] >= body * 0.93) { sTop = yy; break; }
            for (let yy = bot; yy > capRow; yy--) if (sm[yy] >= body * 0.93) { bEnd = yy; break; }
            if (sTop > 0 && bEnd > sTop) {
              for (let yy = sTop; yy <= bEnd; yy++) sm[yy] = Math.max(sm[yy], body);
              for (let yy = bEnd + 1, m = body; yy <= bot; yy++) { m = Math.min(m, sm[yy]); sm[yy] = m; } // base only gets narrower going down
              for (let yy = sTop - 1, m = body; yy > capRow; yy--) { m = Math.min(m, sm[yy]); sm[yy] = m; } // shoulder/neck only narrower going up
            }
            const cw = [...sm.slice(top, capRow + 1)].sort((a, c) => a - c), capW = cw[Math.floor(cw.length * 0.6)] || 0;
            const round = Math.max(1, Math.round((capRow - top) * 0.08));
            for (let yy = top; yy <= capRow; yy++) sm[yy] = yy - top < round ? Math.min(capW, Math.max(sm[yy], capW * 0.9)) : capW;
          }
          let runA = -1, runB = -1, curA = -1;
          for (let yy = bot; yy >= capRow; yy--) {
            const straight = sm[yy] >= body * 0.95;
            if (straight && curA < 0) curA = yy;
            if ((!straight || yy === capRow) && curA >= 0) { const end = straight ? yy : yy + 1; if (curA - end > runA - runB) { runA = curA; runB = end; } curA = -1; }
          }
          if (runA < 0) { runA = bot - Math.round(rowsH * 0.08); runB = capRow + Math.round((bot - capRow) * 0.25); }
          const inset = Math.round((runA - runB) * 0.04);
          // outline points from the bottom up
          const N = 64, pts = [];
          for (let i = 0; i <= N; i++) { const row = Math.round(bot - (rowsH - 1) * (i / N)); pts.push([+(sm[row] / body).toFixed(4), +yOf(row).toFixed(4)]); }
          // bottle colour: the plain part between the cap and the label (the shoulder) when there is one —
          // the label area would give the label's colour on a mockup photo
          const shoulder = Array.from({ length: Math.max(0, runB - capRow - 4) }, (_, i) => rowCol[capRow + 3 + i]).filter(Boolean);
          const bodyCol = median(shoulder.length >= 3 ? shoulder : Array.from({ length: Math.max(1, runA - runB) }, (_, i) => rowCol[runB + i]).filter(Boolean));
          const capCol = median(Array.from({ length: Math.max(1, capRow - top - 2) }, (_, i) => rowCol[top + 1 + i]).filter(Boolean));
          resolve({
            shape: { v: SHAPE_V, pts, H: +yOf(top).toFixed(4), capY: +yOf(capRow).toFixed(4), labelY0: +yOf(runA - inset).toFixed(4), labelY1: +yOf(runB + inset).toFixed(4) },
            body: hex(bodyCol), cap: hex(capCol), confident: best >= 22,
            // where the bottle sits in the photo (to draw the outline over it) and whether it is cut off at a side
            trace: (() => {
              const mids = []; for (let yy = top; yy <= bot; yy++) if (L[yy] >= 0) mids.push((L[yy] + Rr[yy]) / 2);
              mids.sort((a, c) => a - c);
              let cutL = 0, cutR = 0; for (let yy = top; yy <= bot; yy++) { const e = 0; if (L[yy] >= 0 && L[yy] <= e) cutL++; if (Rr[yy] >= w - 1 - e) cutR++; }
              return { w, h, cx: mids[mids.length >> 1] || w / 2, unit: body, bot, cutOff: cutL > rowsH * 0.15 || cutR > rowsH * 0.15 || top <= 0 };
            })(),
          });
        } catch (e) { reject(e); }
      };
      img.src = src;
    });
  }

  window.NoviBottle3D = { SHAPE_V, create, supported: ok, analyzePhoto };
})();
