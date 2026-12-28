// One fixed camera per composition. Rendering stops after the short entrance.
import * as T from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
export function hang(canvas, links, focus, name, style, fallback) {
  const renderer = new T.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: false,
    powerPreference: "low-power",
  });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.65));
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(34, 1, 0.1, 42);
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const metal = 0xe4b869,
    oak = 0x8d4730,
    walnut = 0x52251b,
    ink = 0x121f27;
  const room = new T.Group();
  scene.add(room);
  const mats = new Map(),
    cache = new Map(),
    textures = new Set();
  const solid = (color, gloss = false) => {
    const key = color + "-" + gloss;
    if (!mats.has(key))
      mats.set(
        key,
        new T.MeshPhongMaterial({
          color,
          shininess: gloss ? 50 : 12,
          specular: gloss ? 0x877553 : 0x100e0c,
        }),
      );
    return mats.get(key);
  };
  function mesh(geom, material, x, y, z) {
    const o = new T.Mesh(
      geom,
      material.isMaterial ? material : solid(material, material === metal),
    );
    o.position.set(x, y, z);
    room.add(o);
    return o;
  }
  function box(x, y, z, w, h, d, m, r = 0) {
    const k = [w, h, d, r].join();
    if (!cache.has(k))
      cache.set(
        k,
        r ? new RoundedBoxGeometry(w, h, d, 2, r) : new T.BoxGeometry(w, h, d),
      );
    return mesh(cache.get(k), m, x, y, z);
  }
  function tube(x, y, z, top, bottom, h, m) {
    return mesh(new T.CylinderGeometry(top, bottom, h, 24), m, x, y, z);
  }
  const plain = (color) => new T.MeshBasicMaterial({ color });
  function surface(width, height, draw) {
    const c = document.createElement("canvas");
    c.width = width;
    c.height = height;
    draw(c.getContext("2d"), width, height);
    const map = new T.CanvasTexture(c);
    map.colorSpace = T.SRGBColorSpace;
    textures.add(map);
    return map;
  }
  function print(x, y, z, w, h, map) {
    return mesh(
      new T.PlaneGeometry(w, h),
      new T.MeshBasicMaterial({ map, transparent: true }),
      x,
      y,
      z,
    );
  }
  const brass = plain(0xffdfa2);
  const sign = surface(768, 104, (ctx, w, h) => {
    ctx.fillStyle = "#13242a";
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = "#b79d6e";
    ctx.lineWidth = 4;
    ctx.strokeRect(7, 7, w - 14, h - 14);
    ctx.fillStyle = "#f6dfaf";
    ctx.font = "bold 64px Georgia,serif";
    ctx.textAlign = "center";
    ctx.fillText(name.toUpperCase(), w / 2, 73, w - 124);
    for (const x of [42, w - 42]) {
      ctx.save();
      ctx.translate(x, h / 2);
      ctx.rotate(Math.PI / 4);
      ctx.fillRect(-10, -10, 20, 20);
      ctx.restore();
    }
  });
  const pool = style === "billiards";
  const wall = surface(1024, 512, (c, w, h) => {
    c.fillStyle = pool ? "#133e40" : "#253a59";
    c.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += 11) {
      c.fillStyle = x % 22 ? "#ffffff09" : "#00000004";
      c.fillRect(x, 0, 4, h);
    }
    for (const x of [210, 512, 814]) {
      const g = c.createRadialGradient(x, 220, 0, x, 220, 205);
      g.addColorStop(0, "#ffd8899e");
      g.addColorStop(1, "#f2c56000");
      c.fillStyle = g;
      c.fillRect(x - 205, 0, 410, h);
    }
  });
  const felt = surface(512, 256, (c, w, h) => {
    const g = c.createRadialGradient(245, 128, 5, 256, 128, 265);
    g.addColorStop(0, "#127f73");
    g.addColorStop(1, "#063635");
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
    c.strokeStyle = "#afdec57d";
    c.lineWidth = 1;
    c.beginPath();
    c.moveTo(119, 0);
    c.lineTo(119, h);
    c.arc(119, 128, 42, Math.PI * 0.5, Math.PI * 1.5);
    c.stroke();
  });
  const shadow = surface(64, 64, (c) => {
    const g = c.createRadialGradient(32, 32, 5, 32, 32, 31);
    g.addColorStop(0, "#050602cf");
    g.addColorStop(1, "#05060200");
    c.fillStyle = g;
    c.fillRect(0, 0, 64, 64);
  });
  const hemi = new T.HemisphereLight(0xfff6ed, 0x938497, 1.6);
  scene.add(hemi);
  const key = new T.DirectionalLight(0xfff0cb, 1.6);
  key.position.set(-4, 8, 6);
  scene.add(key);
  const rim = new T.DirectionalLight(0x9acfff, 0.66);
  rim.position.set(5, 3, 1);
  scene.add(rim);
  let targets = [],
    narrow = null,
    alive = true,
    visible = true,
    frame = 0,
    boot = 0;
  const inputs = links.map((a, i) => {
    const img = new Image();
    img.decoding = "async";
    const map = new T.Texture(img);
    map.colorSpace = T.SRGBColorSpace;
    textures.add(map);
    img.onload = () => {
      if (!alive) return;
      if (img.naturalWidth > 1536 || img.naturalHeight > 1536)
        return fallback();
      map.needsUpdate = true;
      if (inputs.every((x) => x.img.naturalWidth > 0)) {
        boot = performance.now();
        resize(true);
      }
    };
    img.onerror = () => alive && fallback();
    img.src = a.dataset.picture;
    return { img, map, link: a, index: i };
  });
  function cases(mobile) {
    // Panelled rear wall, fluted posts and return walls frame the three works.
    const span = mobile ? 3.65 : 6.65;
    const y = mobile ? 6.29 : 5.18;
    print(0, 3, -1.35, span * 2, 7, wall);
    box(0, -0.1, 2, 20, 0.2, 9, 0x392721);
    for (let i = -10; i <= 10; i++)
      box(i * 0.69, 0, 1, 0.676, 0.03, 7, i % 2 ? oak : walnut);
    box(0, 0.83, -1.26, span * 2, 1.67, 0.3, walnut);
    for (let i = -5; i <= 5; i++) {
      const step = span / 5.5;
      box(i * step, 0.85, -1.075, step - 0.12, 1.25, 0.11, oak, 0.05);
      box(i * step, 0.85, -1, step - 0.25, 1.1, 0.05, walnut, 0.035);
    }
    for (const [height, depth, material] of [
      [1.52, 0.12, ink],
      [1.65, 0.22, oak],
      [1.76, 0.048, metal],
      [y + 0.45, 0.18, oak],
      [y + 0.32, 0.046, metal],
      [y + 0.63, 0.3, walnut],
    ]) {
      box(0, height, -1.07, span * 2, depth, 0.55, material, 0.02);
    }
    for (const side of [-1, 1]) {
      box(side * (span + 0.11), 3, 2, 0.3, 8, 7, ink);
      for (let i = 0; i < 9; i++)
        box(
          side * (span - 0.08),
          3,
          -1 + i * 0.55,
          0.12,
          7,
          0.42,
          i % 2 ? walnut : oak,
          0.03,
        );
      for (const x of [side * (span - 0.53), side * (span - 0.12)]) {
        box(x, 3, -1.13, 0.3, 7, 0.44, walnut, 0.04);
        box(x, 3, -0.89, 0.065, 7, 0.06, metal);
        for (const h of [1.62, y + 0.32])
          box(x, h, -1, 0.37, 0.17, 0.62, metal, 0.02);
      }
      const x = side * (span - 0.52);
      box(x, 3.62, -0.75, 0.17, 1, 0.16, brass, 0.05);
      for (const h of [3.05, 4.18]) tube(x, h, -0.75, 0.15, 0.15, 0.18, metal);
      for (const h of [1.1, 2.3, 4.6])
        box(side * (span - 0.18), h, 1, 0.32, 0.12, 5, metal);
    }
    box(0, y, -1, 4.21, 0.63, 0.15, walnut, 0.05);
    print(0, y, -0.9, 4.08, 0.553, sign);
    const slots = mobile
      ? [
          [0, 4.64, 4.95, 2.25],
          [-1.41, 2.32, 2.24, 1.54],
          [1.41, 2.32, 2.25, 1.54],
        ]
      : [
          [0, 3.38, 4.25, 2.18],
          [-4.02, 3.38, 2.8, 2.27],
          [4.02, 3.38, 2.89, 2.22],
        ];
    for (const { map, img, link, index } of inputs) {
      const [x, y, maxW, maxH] = slots[index];
      const ratio = img.naturalWidth / img.naturalHeight;
      const width = Math.min(maxW, maxH * ratio),
        height = width / ratio;
      const screen = link.dataset.film === "true";
      const back = screen ? ink : walnut;
      const backing = box(
        x,
        y,
        -1.05,
        width + 0.39,
        height + 0.4,
        0.43,
        back,
        0.07,
      );
      box(
        x,
        y,
        -0.795,
        width + 0.31,
        height + 0.31,
        0.08,
        screen ? 0x526065 : metal,
        0.035,
      );
      box(
        x,
        y,
        -0.735,
        width + 0.235,
        height + 0.236,
        0.06,
        screen ? ink : 0xf0e4cd,
        0.018,
      );
      box(x, y, -0.694, width + 0.067, height + 0.067, 0.055, ink);
      const face = print(x, y, -0.657, width, height, map);
      if (screen)
        box(
          x + width * 0.4,
          y - height / 2 - 0.112,
          -0.678,
          0.065,
          0.025,
          0.03,
          plain(0x43e8bd),
        );
      const shelf = y - height / 2 - 0.26;
      box(x, shelf, -0.95, width + 0.72, 0.105, 0.9, oak, 0.025);
      box(x, shelf - 0.05, -0.51, width + 0.68, 0.026, 0.09, metal);
      box(x, shelf, -0.44, 0.45, 0.16, 0.06, metal, 0.02);
      if (!mobile) {
        const head = y + height / 2 + 0.34;
        box(x, head, -0.83, 0.13, 0.12, 0.82, walnut);
        box(x, head, -0.39, width * 0.56, 0.129, 0.17, metal, 0.045);
        box(x, head - 0.066, -0.4, width * 0.5, 0.025, 0.16, brass);
      }
      for (const o of [face, backing]) {
        o.userData.link = link;
        targets.push(o);
      }
    }
    if (!pool) return;
    const tz = mobile ? 1.65 : 1.98;
    const top = mobile ? 1.16 : 1.23;
    const width = mobile ? 4.1 : 6.2,
      depth = width * 0.46;
    box(0, top - 0.29, tz, width + 0.2, 0.48, depth + 0.26, walnut, 0.12);
    for (const side of [-1, 1])
      for (const end of [-1, 1]) {
        tube(
          side * (width / 2 - 0.28),
          0.42,
          tz + end * (depth / 2 - 0.22),
          0.23,
          0.17,
          0.83,
          walnut,
        );
        tube(
          side * (width / 2 - 0.28),
          0.13,
          tz + end * (depth / 2 - 0.22),
          0.2,
          0.23,
          0.2,
          metal,
        );
      }
    const cloth = print(0, top, tz, width, depth, felt);
    cloth.rotation.x = -Math.PI / 2;
    cloth.material.transparent = false;
    for (const s of [-1, 1]) {
      box((s * width) / 2, top, tz, 0.2, 0.2, depth + 0.12, oak, 0.05);
      box(0, top, tz + (s * depth) / 2, width + 0.18, 0.2, 0.2, oak, 0.055);
      box(
        0,
        top - 0.18,
        tz + s * (depth / 2 + 0.14),
        width,
        0.035,
        0.04,
        metal,
      );
      for (const x of [-1, 0, 1]) {
        tube(
          x * (width / 2 - 0.085),
          top + 0.105,
          tz + s * (depth / 2 - 0.048),
          0.142,
          0.142,
          0.042,
          metal,
        );
        tube(
          x * (width / 2 - 0.085),
          top + 0.13,
          tz + s * (depth / 2 - 0.048),
          0.103,
          0.103,
          0.033,
          0x090c10,
        );
      }
      for (const x of [-3, -2, -1, 1, 2, 3])
        box(
          (x * width) / 8,
          top + 0.103,
          tz + (s * depth) / 2,
          0.045,
          0.01,
          0.045,
          0xf8e4b4,
        ).rotation.y = 0.785;
    }
    const colors = [
      0xf6eee0, 0xfbbc24, 0x3277cd, 0xc94137, 0xb75498, 0xf47933, 0x2a9968,
      0x8b212b, 0x11151f, 0xf6cf34, 0x316dd9,
    ];
    const ball = (x, z, i) => {
      const r = mobile ? 0.073 : 0.091;
      print(x + 0.032, top + 0.005, z, r * 4, r * 4, shadow).rotation.x =
        -Math.PI / 2;
      mesh(
        new T.SphereGeometry(r, 18, 12),
        solid(colors[i], true),
        x,
        top + r,
        z,
      );
      if (i)
        mesh(
          new T.SphereGeometry(r * 0.35, 12, 8),
          solid(0xfff9ee),
          x,
          top + r * 1.36,
          z + r * 0.77,
        );
    };
    ball(-width * 0.26, tz - 0.11, 0);
    let i = 1;
    for (let col = 0; col < 4; col++)
      for (let j = 0; j <= col; j++)
        ball(
          width * 0.115 + col * (mobile ? 0.137 : 0.17),
          tz + (j - col / 2) * (mobile ? 0.15 : 0.19),
          i++,
        );
    if (!mobile) {
      const cue = tube(
        -1.17,
        top + 0.047,
        tz + 0.69,
        0.025,
        0.044,
        3.15,
        0xf8dba9,
      );
      cue.rotation.z = -1.57;
      cue.rotation.y = 0.14;
      for (const x of [-1, 1]) {
        const cx = x * 2.46;
        tube(cx, 5.91, 1.42, 0.017, 0.017, 1.55, ink);
        tube(cx, 5.12, 1.42, 0.093, 0.128, 0.25, metal);
        tube(cx, 4.9, 1.42, 0.11, 0.48, 0.35, 0x126058);
        tube(cx, 4.73, 1.42, 0.49, 0.49, 0.055, metal);
        tube(cx, 4.692, 1.42, 0.45, 0.45, 0.04, brass);
      }
    }
  }
  function disposeRoom() {
    room.traverse((o) => {
      o.geometry?.dispose();
      o.material?.dispose();
    });
    room.clear();
    mats.clear();
    cache.clear();
    targets = [];
  }
  function render(time) {
    frame = 0;
    if (!alive || !visible || document.hidden || narrow === null) return;
    const t = reduced.matches
      ? 1
      : Math.min(1, Math.max(0, (time - boot) / 680));
    const shift = (1 - t) ** 3;
    const active = inputs.findIndex(
      (input) => input.link.dataset.item === focus,
    );
    const centre = targets[active * 2];
    if (centre) {
      const { x, y } = centre.position;
      const { width, height } = centre.geometry.parameters;
      const dist =
        Math.max(height + 0.9, (width + 0.85) / camera.aspect) /
        2 /
        Math.tan((camera.fov * Math.PI) / 360);
      camera.position.set(x * 0.97, y + 0.3, dist - 0.6 + shift);
      camera.lookAt(x, y, -0.65);
    } else {
      camera.position.set(0.16 * shift, narrow ? 3.8 : 3.65, 9.1 + shift * 0.9);
      camera.lookAt(0, narrow ? 3.29 : 2.74, -1);
    }
    renderer.render(scene, camera);
    canvas.dataset.ready = "true";
    if (t < 1) frame = requestAnimationFrame(render);
  }
  function draw() {
    if (!frame && alive) frame = requestAnimationFrame(render);
  }
  function resize(force = false) {
    const w = canvas.clientWidth,
      h = canvas.clientHeight;
    if (!w || !h || !inputs.every((x) => x.img.naturalWidth)) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    const mobile = w / h < 1.5;
    camera.fov = mobile
      ? Math.max(41, (2 * Math.atan(3.7 / 10 / camera.aspect) * 180) / Math.PI)
      : Math.max(
          33,
          (2 * Math.atan(6.44 / 10 / camera.aspect) * 180) / Math.PI,
        );
    camera.updateProjectionMatrix();
    if (force === true || narrow !== mobile) {
      disposeRoom();
      narrow = mobile;
      cases(mobile);
    }
    draw();
  }
  const ray = new T.Raycaster();
  function hit(e) {
    const rect = canvas.getBoundingClientRect();
    ray.setFromCamera(
      {
        x: ((e.clientX - rect.left) / rect.width) * 2 - 1,
        y: 1 - ((e.clientY - rect.top) / rect.height) * 2,
      },
      camera,
    );
    return ray.intersectObjects(targets, false)[0]?.object.userData.link;
  }
  const events = new AbortController(),
    o = { signal: events.signal };
  canvas.addEventListener("click", (e) => hit(e)?.click(), o);
  canvas.addEventListener(
    "pointermove",
    (e) => canvas.classList.toggle("point", !!hit(e)),
    o,
  );
  canvas.addEventListener("webglcontextlost", fallback, o);
  const bounds = new ResizeObserver(() => resize());
  bounds.observe(canvas);
  const watch = new IntersectionObserver((entries) => {
    visible = entries[0].isIntersecting;
    if (visible) draw();
  });
  watch.observe(canvas);
  document.addEventListener("visibilitychange", draw, o);
  return () => {
    alive = false;
    events.abort();
    bounds.disconnect();
    watch.disconnect();
    cancelAnimationFrame(frame);
    disposeRoom();
    textures.forEach((t) => t.dispose());
    renderer.dispose();
  };
}
