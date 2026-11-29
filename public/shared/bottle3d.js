/* NOVI 3D bottle — a label-wrapped bottle rendered with Three.js (window.THREE).
   Used by the website (products section) and the admin product editor (live preview).
   const b = NoviBottle3D.create(containerEl, { label, body, cap, capMetal, front });
   b.spin = radians; b.render(timeSeconds); b.update({...}); b.dispose(); */
(function () {
  const ok = () => { try { const c = document.createElement('canvas'); return !!(window.THREE && (c.getContext('webgl2') || c.getContext('webgl'))); } catch (e) { return false; } };

  function envMap(renderer) {
    const T = window.THREE;
    const s = new T.Scene();
    s.add(new T.Mesh(new T.BoxGeometry(20, 20, 20), new T.MeshBasicMaterial({ color: 0xf4e9ee, side: T.BackSide })));
    const panel = (w, h, x, y, z, ry, k) => { const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: new T.Color(1, 1, 1).multiplyScalar(k), side: T.DoubleSide })); m.position.set(x, y, z); m.rotation.y = ry; s.add(m); };
    panel(6, 12, -7, 2, 3, Math.PI / 2.4, 3.2); panel(4, 12, 7, 1, 2, -Math.PI / 2.4, 2.2); panel(10, 3, 0, 9, 0, 0, 2);
    const pm = new T.PMREMGenerator(renderer);
    const t = pm.fromScene(s, 0.04).texture; pm.dispose(); return t;
  }
  function capBump() {
    const T = window.THREE;
    const c = document.createElement('canvas'); c.width = 256; c.height = 8;
    const x = c.getContext('2d');
    for (let i = 0; i < 256; i += 4) { x.fillStyle = i % 8 ? '#fff' : '#777'; x.fillRect(i, 0, 4, 8); }
    const t = new T.CanvasTexture(c); t.wrapS = T.RepeatWrapping; t.repeat.set(10, 1); return t;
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
    scene.add(new T.HemisphereLight(0xffffff, 0xf3c6d6, 0.9));
    const key = new T.DirectionalLight(0xffffff, 1.6); key.position.set(-4, 5, 6); scene.add(key);
    const rim = new T.DirectionalLight(0xffe6b0, 1.1); rim.position.set(5, 2, -4); scene.add(rim);
    const grp = new T.Group(); scene.add(grp);
    const b = { stage, renderer, scene, cam, grp, spin: 0, drag: 0, tilt: 0, tiltT: 0, H: 4, ready: false, opts: { ...opts } };
    let loadId = 0;

    function clear() {
      while (grp.children.length) { const m = grp.children.pop(); m.geometry?.dispose(); if (m.material) { m.material.map?.dispose(); m.material.bumpMap?.dispose(); m.material.dispose(); } }
    }
    function build(tex) {
      clear();
      const o = b.opts;
      let asp = 3.4;
      if (tex) {
        tex.colorSpace = T.SRGBColorSpace; tex.wrapS = T.RepeatWrapping;
        tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
        tex.offset.x = (Number(o.front) || 0.5) - 0.5; tex.needsUpdate = true;
        asp = Math.max(1.4, Math.min(6, tex.image.width / tex.image.height));
      }
      const R = 1, LH = (2 * Math.PI * R) / asp, bodyH = LH + 0.34;
      const pts = [[0, 0], [0.9, 0], [0.985, 0.04], [1, 0.12], [1, bodyH], [0.985, bodyH + 0.12], [0.92, bodyH + 0.24], [0.8, bodyH + 0.31], [0.72, bodyH + 0.34], [0.72, bodyH + 0.46]].map((a) => new T.Vector2(a[0], a[1]));
      grp.add(new T.Mesh(new T.LatheGeometry(pts, 96), new T.MeshPhysicalMaterial({ color: o.body || '#f4f4f4', roughness: 0.28, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.12 })));
      if (tex) {
        const lab = new T.Mesh(new T.CylinderGeometry(R + 0.006, R + 0.006, LH, 128, 1, true, -Math.PI, Math.PI * 2), new T.MeshPhysicalMaterial({ map: tex, roughness: 0.42, clearcoat: 0.6, clearcoatRoughness: 0.25, envMapIntensity: 0.55 }));
        lab.position.y = 0.17 + LH / 2; grp.add(lab);
      }
      const capH = 0.86, metal = Number(o.capMetal) || 0;
      const cap = new T.Mesh(new T.CylinderGeometry(0.86, 0.86, capH, 96, 1, false), new T.MeshPhysicalMaterial({ color: o.cap || '#f4f4f4', roughness: metal ? 0.25 : 0.45, metalness: metal, bumpMap: capBump(), bumpScale: 0.6, clearcoat: 0.4 }));
      cap.position.y = bodyH + 0.38 + capH / 2; grp.add(cap);
      const top = new T.Mesh(new T.CircleGeometry(0.86, 64), new T.MeshPhysicalMaterial({ color: o.cap || '#f4f4f4', roughness: 0.35, metalness: metal }));
      top.rotation.x = -Math.PI / 2; top.position.y = bodyH + 0.38 + capH + 0.001; grp.add(top);
      b.H = bodyH + 0.38 + capH; grp.position.y = -b.H / 2;
      b.ready = true; fit();
      if (o.onReady) o.onReady(b);
    }
    function load() {
      const id = ++loadId;
      if (!b.opts.label) { build(null); return; }
      new T.TextureLoader().load(b.opts.label, (t) => { if (id === loadId) build(t); else t.dispose(); }, undefined, () => { if (id === loadId) build(null); });
    }
    function fit() {
      const w = stage.clientWidth, h = stage.clientHeight;
      if (!w || !h) return;
      renderer.setSize(w, h, false);
      cam.aspect = w / h;
      const f = 2 * Math.tan(T.MathUtils.degToRad(cam.fov / 2));
      cam.position.set(0, 0.15, Math.max((b.H * 1.18) / f, 2.6 / cam.aspect / f));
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
      const needBuild = ['body', 'cap', 'capMetal', 'front'].some((k) => o[k] !== undefined && o[k] !== b.opts[k]);
      Object.assign(b.opts, o);
      if (needLoad) load();
      else if (needBuild) { const lab = grp.children[1]?.material?.map; if (lab) { const img = lab.image; const t = new T.Texture(img); t.needsUpdate = true; build(t); } else build(null); }
    };
    b.dispose = () => { clear(); renderer.dispose(); renderer.domElement.remove(); ro.disconnect(); };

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
  window.NoviBottle3D = { create, supported: ok };
})();
