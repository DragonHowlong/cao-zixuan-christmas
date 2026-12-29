/* 曹梓萱粒子圣诞树 — 对照 refs 裁出的笔记本屏幕重绘
 * 交互顺序参考 MIT 开源粒子树（Timo8848 / lecrix 等）：先成树，点击散开，再旋转上传。
 * 画面为原创 Canvas，不贴入抖音截图或他人照片。
 */
(function () {
  const canvas = document.getElementById("stage");
  const ctx = canvas.getContext("2d", { alpha: false });

  const STATE = {
    phase: "tree", // tree | burst | fireworks
    yaw: 0.02,
    pitch: -0.46, // slightly more top-down than -0.36; larger +pitch approaches eye-level
    burstT: 0,
    time: 0,
  };

  let W = 0, H = 0, DPR = 1;
  let particles = [];
  let stars = [];
  let meteors = [];
  let sparks = [];
  let polaroids = [];
  let gifts = [];
  let ornaments = [];
  let glowCache = {};

  // Warm gold / pink / soft cream — from ref crops, not cold blue
  const PALETTE = [
    [255, 252, 240],
    [255, 244, 220],
    [255, 232, 190],
    [255, 218, 160],
    [255, 205, 150],
    [255, 190, 165],
    [255, 178, 175],
    [255, 168, 185],
    [255, 200, 210],
    [255, 226, 200],
  ];

  const ORNAMENT_COLORS = [
    [255, 186, 196],
    [255, 214, 206],
    [255, 214, 164],
    [255, 196, 188],
    [255, 226, 196],
    [248, 188, 176],
  ];

  const LAYERS = 5;
  const rand = (a, b) => a + Math.random() * (b - a);
  const pick = (a) => a[(Math.random() * a.length) | 0];
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const easeOut = (t) => 1 - Math.pow(1 - t, 3);

  function resize() {
    DPR = Math.min(window.devicePixelRatio || 1, 2);
    W = window.innerWidth;
    H = window.innerHeight;
    canvas.width = Math.floor(W * DPR);
    canvas.height = Math.floor(H * DPR);
    canvas.style.width = W + "px";
    canvas.style.height = H + "px";
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    buildStars();
    buildMeteors();
  }

  function glowSprite(rgb) {
    const key = rgb.join(",");
    if (glowCache[key]) return glowCache[key];
    const size = 48;
    const c = document.createElement("canvas");
    c.width = c.height = size;
    const g = c.getContext("2d");
    const grd = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    grd.addColorStop(0, "rgba(255,255,255,1)");
    grd.addColorStop(0.08, "rgba(" + rgb.join(",") + ",0.95)");
    grd.addColorStop(0.22, "rgba(" + rgb.join(",") + ",0.4)");
    grd.addColorStop(0.55, "rgba(" + rgb.join(",") + ",0.08)");
    grd.addColorStop(1, "rgba(" + rgb.join(",") + ",0)");
    g.fillStyle = grd;
    g.fillRect(0, 0, size, size);
    glowCache[key] = c;
    return c;
  }

  function buildStars() {
    const n = Math.floor((W * H) / 1600);
    stars = [];
    for (let i = 0; i < n; i++) {
      const bright = Math.random() < 0.18;
      stars.push({
        x: Math.random() * W,
        y: Math.random() * H,
        r: bright ? rand(1.1, 2.2) : rand(0.3, 0.95),
        a: bright ? rand(0.55, 1) : rand(0.25, 0.75),
        tw: rand(0.4, 2.2),
        ph: rand(0, Math.PI * 2),
        warm: Math.random() < 0.65,
        cross: bright && Math.random() < 0.35,
      });
    }
  }

  function buildMeteors() {
    meteors = [];
    for (let i = 0; i < 7; i++) {
      meteors.push(spawnMeteor(true));
    }
    // Guarantee one long trail visible behind the tree at start
    meteors[0] = {
      x: W * 0.15, y: H * 0.12, len: 150, speed: 280, ang: 0.72,
      life: 1.6, age: 0.25, wait: 0, thick: 2.0, warm: true,
    };
  }

  function spawnMeteor(initial) {
    return {
      x: rand(-0.2, 1.1) * W,
      y: rand(-0.15, 0.45) * H,
      len: rand(90, 190),
      speed: rand(240, 460),
      ang: rand(0.5, 1.0), // down-right
      life: rand(0.7, 1.6),
      age: initial ? rand(0, 0.9) : 0,
      wait: initial ? rand(0, 1.2) : rand(0.35, 2.2),
      thick: rand(1.0, 2.2),
      warm: Math.random() < 0.7,
    };
  }

  /** Layered Christmas cone: each tier flares wide at bottom, tapers at top.
   *  Inter-layer valleys stay sparse so the silhouette reads as stacked boughs. */
  function treePoint() {
    // Pointed crown, narrow upper tree, wider base. Continuous taper, no shelves, no round mound.
    const yNorm = Math.pow(Math.random(), 0.8);
    const y = lerp(1.12, -0.86, yNorm);
    const maxR = radiusAtY(y);
    const fill = Math.random();
    let shell;
    if (fill < 0.34) shell = rand(0.78, 1.0);
    else shell = Math.pow(Math.random(), 0.55);
    const ang = Math.random() * Math.PI * 2;
    // Soft uneven foliage edge so the silhouette is rounded and irregular, not a ruled triangle.
    const lobe = 1 + 0.07 * Math.sin(ang * 3 + yNorm * 5.5) + 0.045 * Math.sin(ang * 5 - yNorm * 3.2);
    const r = maxR * shell * lobe;
    return { x: Math.cos(ang) * r, y, z: Math.sin(ang) * r, t: 1 - yNorm, layer: 0, local: yNorm, maxR };
  }

  function radiusAtY(y) {
    const yNorm = clamp((1.12 - y) / 1.98, 0, 1);
    // 02:57 plump cone: pointed bright tip, fuller crown and shoulders, wide open base.
    // Convex sides, no shelf steps, not a round mound, not a straight-sided triangle.
    // Narrower bright crown, shoulders that swell, base still open. Not a screen-wide straight triangle.
    // Fuller shoulders and open base, shorter body so it is not a tall straight triangle.
    // Rounded plump crown and shoulders, full belly, open base. Curved sides, not a straight triangle.
    // Pointed narrow tip, then rounded plump shoulders and a full belly, open base.
    if (yNorm < 0.16) return 0.012 + 1.15 * yNorm;
    const u = (yNorm - 0.16) / 0.84;
    const swell = Math.pow(Math.sin(Math.min(1, u / 0.96) * Math.PI * 0.5), 0.62);
    return 0.196 + 1.02 * swell;
  }

  function buildParticles() {
    const count = W < 500 ? 15000 : 19000;
    particles = [];
    for (let i = 0; i < count; i++) {
      const p = treePoint();
      let rgb;
      const roll = Math.random();
      // Outer tips / lower layers: pink-gold; tip: warm white; avoid overblown white core
      if (p.t > 0.82) rgb = pick(PALETTE.slice(0, 4));
      else if (p.local > 0.7 || roll < 0.45) rgb = pick(PALETTE.slice(2, 8));
      else if (roll < 0.8) rgb = pick(PALETTE.slice(4, 9));
      else rgb = pick(PALETTE.slice(0, 3));
      // Slightly dimmer near trunk so layers don't fuse into one white triangle
      const trunkDim = p.x * p.x + p.z * p.z < (p.maxR * 0.22) * (p.maxR * 0.22);
      particles.push({
        tx: p.x, ty: p.y, tz: p.z,
        x: p.x, y: p.y, z: p.z,
        rgb,
        size: rand(0.36, 0.86) * (p.local > 0.75 ? 1.18 : 1) * (trunkDim ? 0.95 : 1),
        tw: rand(1.0, 3.4),
        ph: rand(0, Math.PI * 2),
        bx: 0, by: 0, bz: 0,
        layer: p.layer,
      });
    }
    // Soft warm accents along branch tips only (keep fine, avoid snow blobs)
    for (let i = 0; i < 90; i++) {
      const p = treePoint();
      if (p.local < 0.6) continue;
      particles.push({
        tx: p.x, ty: p.y, tz: p.z,
        x: p.x, y: p.y, z: p.z,
        rgb: [255, 236, 210],
        size: rand(0.4, 0.7),
        tw: rand(1, 2.2),
        ph: rand(0, Math.PI * 2),
        bx: 0, by: 0, bz: 0,
        layer: p.layer,
      });
    }
    // Bright warm tip cluster, like the 02:57 crown.
    for (let i = 0; i < 280; i++) {
      const yNorm = Math.pow(Math.random(), 1.8) * 0.10;
      const y = lerp(1.12, -0.86, yNorm);
      const maxR = radiusAtY(y) * 0.72;
      const r = maxR * Math.pow(Math.random(), 0.6);
      const ang = Math.random() * Math.PI * 2;
      const x = Math.cos(ang) * r;
      const z = Math.sin(ang) * r;
      particles.push({
        tx: x, ty: y, tz: z,
        x, y, z,
        rgb: pick([[255, 248, 236], [255, 240, 220], [255, 232, 210], [255, 226, 214]]),
        size: rand(0.45, 0.95),
        tw: rand(1.2, 3.0),
        ph: rand(0, Math.PI * 2),
        bx: 0, by: 0, bz: 0,
        layer: 0,
      });
    }
  }

  let beams = []; // thick uneven columnar beams (02:42 approved look)

  function assignBurst() {
    // 02:42 candidate: distinct thick columns with gaps, not a packed fan.
    beams = [
      { ang: -3.142, elev: 0.000, len: 1.87, thick: 0.080, bright: 0.98, ph: 0.00 },
      { ang: -2.887, elev: 0.209, len: 2.96, thick: 0.269, bright: 0.77, ph: 0.73 },
      { ang: -2.790, elev: -0.278, len: 1.15, thick: 0.206, bright: 0.85, ph: 1.46 },
      { ang: -2.652, elev: 0.162, len: 2.96, thick: 0.185, bright: 0.97, ph: 2.19 },
      { ang: -2.368, elev: 0.062, len: 1.88, thick: 0.275, bright: 0.69, ph: 2.92 },
      { ang: -2.162, elev: -0.245, len: 2.67, thick: 0.105, bright: 0.91, ph: 3.65 },
      { ang: -2.082, elev: 0.264, len: 2.48, thick: 0.259, bright: 0.94, ph: 4.38 },
      { ang: -1.891, elev: -0.107, len: 2.14, thick: 0.224, bright: 0.64, ph: 5.11 },
      { ang: -1.603, elev: -0.122, len: 2.88, thick: 0.163, bright: 0.95, ph: 5.84 },
      { ang: -1.451, elev: 0.269, len: 1.45, thick: 0.279, bright: 0.88, ph: 0.37 },
      { ang: -1.361, elev: -0.237, len: 3.00, thick: 0.130, bright: 0.73, ph: 1.10 },
      { ang: -1.119, elev: 0.047, len: 1.59, thick: 0.246, bright: 0.98, ph: 1.83 },
      { ang: -0.854, elev: 0.175, len: 2.82, thick: 0.240, bright: 0.82, ph: 2.56 },
      { ang: -0.747, elev: -0.280, len: 2.25, thick: 0.140, bright: 0.81, ph: 3.29 },
      { ang: -0.622, elev: 0.198, len: 2.38, thick: 0.280, bright: 0.98, ph: 4.02 },
      { ang: -0.344, elev: 0.016, len: 2.75, thick: 0.153, bright: 0.74, ph: 4.75 },
      { ang: -0.123, elev: -0.219, len: 1.75, thick: 0.231, bright: 0.88, ph: 5.48 },
      { ang: -0.041, elev: 0.276, len: 2.98, thick: 0.254, bright: 0.96, ph: 0.01 },
      { ang: 0.134, elev: -0.149, len: 1.28, thick: 0.115, bright: 0.65, ph: 0.74 },
      { ang: 0.424, elev: -0.078, len: 2.93, thick: 0.277, bright: 0.93, ph: 1.47 },
      { ang: 0.591, elev: 0.253, len: 1.99, thick: 0.176, bright: 0.92, ph: 2.20 },
      { ang: 0.676, elev: -0.258, len: 2.59, thick: 0.213, bright: 0.68, ph: 2.93 },
      { ang: 0.903, elev: 0.092, len: 2.57, thick: 0.265, bright: 0.97, ph: 3.66 },
      { ang: 1.178, elev: 0.136, len: 2.03, thick: 0.090, bright: 0.86, ph: 4.39 },
      { ang: 1.296, elev: -0.273, len: 2.92, thick: 0.272, bright: 0.77, ph: 5.12 },
      { ang: 1.409, elev: 0.228, len: 1.32, thick: 0.197, bright: 0.98, ph: 5.85 },
      { ang: 1.678, elev: -0.031, len: 2.99, thick: 0.194, bright: 0.78, ph: 0.38 },
      { ang: 1.914, elev: -0.187, len: 1.71, thick: 0.273, bright: 0.84, ph: 1.11 },
      { ang: 2.001, elev: 0.280, len: 2.76, thick: 0.095, bright: 0.97, ph: 1.84 },
      { ang: 2.160, elev: -0.186, len: 2.36, thick: 0.263, bright: 0.70, ph: 2.57 },
      { ang: 2.449, elev: -0.032, len: 2.28, thick: 0.217, bright: 0.90, ph: 3.30 },
      { ang: 2.633, elev: 0.229, len: 2.81, thick: 0.172, bright: 0.94, ph: 4.03 },
      { ang: 2.713, elev: -0.273, len: 1.62, thick: 0.278, bright: 0.63, ph: 4.76 },
      { ang: 2.926, elev: 0.135, len: 3.00, thick: 0.119, bright: 0.95, ph: 5.49 },
    ];

    for (const p of particles) {
      p.sx = p.x; p.sy = p.y; p.sz = p.z;
      const roll = Math.random();
      if (roll < 0.42) {
        const b = pick(beams);
        const t = Math.pow(Math.random(), 0.55);
        const along = 0.06 + t * b.len;
        const spread = b.thick * 0.55 * Math.pow(Math.random(), 0.7);
        const dx = Math.cos(b.ang) * Math.cos(b.elev);
        const dy = Math.sin(b.elev);
        const dz = Math.sin(b.ang) * Math.cos(b.elev);
        const px = -Math.sin(b.ang), pz = Math.cos(b.ang);
        p.bx = dx * along + px * rand(-1, 1) * spread;
        p.by = dy * along + rand(-1, 1) * spread * 0.6;
        p.bz = dz * along + pz * rand(-1, 1) * spread;
        p.inCore = t < 0.18;
        p.size = rand(0.35, 1.05);
      } else if (roll < 0.78) {
        const theta = Math.random() * Math.PI * 2;
        const phi = Math.acos(rand(-1, 1));
        const dist = Math.pow(Math.random(), 0.8) * rand(0.04, 0.38);
        p.bx = Math.sin(phi) * Math.cos(theta) * dist;
        p.by = Math.cos(phi) * dist * 0.9;
        p.bz = Math.sin(phi) * Math.sin(theta) * dist;
        p.inCore = true;
        p.size = rand(0.7, 1.4);
      } else {
        const theta = Math.random() * Math.PI * 2;
        const phi = Math.acos(rand(-1, 1));
        const dist = rand(0.7, 2.2);
        p.bx = Math.sin(phi) * Math.cos(theta) * dist;
        p.by = Math.cos(phi) * dist * 0.95;
        p.bz = Math.sin(phi) * Math.sin(theta) * dist;
        p.inCore = false;
        p.size = rand(0.25, 0.7);
      }
    }

    sparks = [];
    const n = W < 500 ? 160 : 240;
    for (let i = 0; i < n; i++) {
      const b = pick(beams);
      const dx = Math.cos(b.ang) * Math.cos(b.elev);
      const dy = Math.sin(b.elev);
      const dz = Math.sin(b.ang) * Math.cos(b.elev);
      const speed = rand(1.0, 2.8);
      sparks.push({
        x: rand(-0.05, 0.05), y: rand(-0.03, 0.08), z: rand(-0.05, 0.05),
        vx: dx * speed, vy: dy * speed, vz: dz * speed,
        life: rand(0.7, 1.6),
        age: 0,
        rgb: pick(PALETTE.slice(0, 6)),
        size: rand(0.45, 1.3),
      });
    }
  }

  /** Empty polaroid content: flat gray until the user uploads a local photo. */
  function makeEmptyGray() {
    const c = document.createElement("canvas");
    c.width = 420; c.height = 500;
    const g = c.getContext("2d");
    const grd = g.createLinearGradient(0, 0, 0, 500);
    grd.addColorStop(0, "#9a9a9a");
    grd.addColorStop(0.5, "#8a8a8a");
    grd.addColorStop(1, "#7a7a7a");
    g.fillStyle = grd;
    g.fillRect(0, 0, 420, 500);
    // subtle paper grain
    const img = g.getImageData(0, 0, 420, 500);
    for (let i = 0; i < img.data.length; i += 16) {
      const n = (Math.random() - 0.5) * 10;
      img.data[i] = clamp(img.data[i] + n, 0, 255);
      img.data[i + 1] = clamp(img.data[i + 1] + n, 0, 255);
      img.data[i + 2] = clamp(img.data[i + 2] + n, 0, 255);
    }
    g.putImageData(img, 0, 0);
    // soft inner vignette so it reads as an empty photo slot
    const v = g.createRadialGradient(210, 230, 40, 210, 250, 300);
    v.addColorStop(0, "rgba(255,255,255,0.04)");
    v.addColorStop(1, "rgba(40,40,40,0.18)");
    g.fillStyle = v;
    g.fillRect(0, 0, 420, 500);
    return c;
  }

  function hangOnTree(y, outward, sideBias) {
    const r0 = radiusAtY(y);
    const r = r0 * outward;
    let ang = Math.random() * Math.PI * 2;
    if (sideBias === "front") ang = rand(-1.1, 1.1);
    else if (sideBias === "spread") ang = rand(-Math.PI, Math.PI);
    return {
      x: Math.cos(ang) * r,
      y,
      z: Math.sin(ang) * r,
      ang,
    };
  }

  function buildPolaroids() {
    // Photos only on middle and lower tree, plus around the base. Upper crown stays ornaments.
    // ang: 0 = +x right, PI = left, PI/2 = front.
    const slots = [
      { y: 0.12, out: 0.72, ang: 2.5, ox: -1.25, oy: 0.55, oz: 0.3, rot: -0.16, s: 0.24 },
      { y: 0.02, out: 0.72, ang: 0.25, ox: 1.3, oy: 0.45, oz: 0.2, rot: 0.18, s: 0.24 },
      { y: -0.1, out: 0.72, ang: 1.45, ox: -0.2, oy: 0.85, oz: 0.8, rot: -0.06, s: 0.23 },
      { y: -0.22, out: 0.72, ang: 2.85, ox: -1.35, oy: -0.15, oz: -0.15, rot: -0.22, s: 0.23 },
      { y: -0.32, out: 0.72, ang: 0.6, ox: 1.35, oy: -0.25, oz: 0.35, rot: 0.2, s: 0.24 },
      { y: -0.42, out: 0.72, ang: 1.7, ox: 0.15, oy: -0.95, oz: 0.7, rot: 0.08, s: 0.23 },
      { y: -0.52, out: 0.72, ang: 2.4, ox: -1.2, oy: -0.7, oz: 0.35, rot: -0.14, s: 0.23 },
      { y: -0.62, out: 0.72, ang: -0.1, ox: 1.15, oy: -0.85, oz: -0.2, rot: 0.14, s: 0.23 },
      { y: -0.74, out: 0.7, ang: 1.2, ox: -0.1, oy: -1.2, oz: 0.4, rot: -0.04, s: 0.23 },
      { y: -0.48, out: 0.78, ang: 3.2, ox: -1.4, oy: -0.45, oz: -0.4, rot: -0.26, s: 0.22 },
      { y: -0.28, out: 0.78, ang: 0.05, ox: 1.45, oy: 0.1, oz: -0.35, rot: 0.24, s: 0.22 },
      { y: -0.68, out: 0.74, ang: 2.0, ox: 0.7, oy: -1.15, oz: 0.55, rot: 0.1, s: 0.22 },
    ];
    polaroids = slots.map((slot, i) => {
      const r0 = radiusAtY(slot.y) * slot.out;
      const x = Math.cos(slot.ang) * r0;
      const z = Math.sin(slot.ang) * r0;
      return {
        img: makeEmptyGray(),
        user: false,
        x, y: slot.y, z,
        tx: x, ty: slot.y, tz: z,
        fx: slot.ox, fy: slot.oy, fz: slot.oz,
        rot: slot.rot,
        scale: slot.s,
        delay: i * 0.025,
        appear: 1,
      };
    });
  }

  function buildOrnaments() {
    ornaments = [];
    const colors = ORNAMENT_COLORS;
    function place(y, ang, size, inset, kind) {
      const r = radiusAtY(y) * inset;
      ornaments.push({
        kind: kind || "bauble",
        x: Math.cos(ang) * r,
        y,
        z: Math.sin(ang) * r,
        rgb: pick(colors),
        size,
        rot: rand(-0.12, 0.12),
        ph: rand(0, Math.PI * 2),
      });
    }
    // Small glowing hanging lights embedded in the particles. Uneven spacing.
    const spots = [
      [0.78, 0.55, 0.70, "bauble"],
      [0.70, 2.40, 0.62, "bauble"],
      [0.64, 4.30, 0.74, "bauble"],
      [0.56, 5.60, 0.66, "bauble"],
      [0.50, 1.35, 0.78, "bauble"],
      [0.44, 3.15, 0.60, "bauble"],
      [0.38, 5.05, 0.72, "bauble"],
      [0.30, 0.20, 0.68, "bauble"],
      [0.24, 2.05, 0.76, "bauble"],
      [0.18, 4.00, 0.58, "bauble"],
      [0.12, 5.75, 0.70, "bauble"],
      [0.06, 1.05, 0.64, "bauble"],
      [0.00, 3.45, 0.74, "bauble"],
      [-0.08, 2.55, 0.62, "bauble"],
      [-0.14, 4.70, 0.78, "bauble"],
      [-0.20, 0.75, 0.66, "bauble"],
      [-0.26, 5.35, 0.60, "bauble"],
      [-0.32, 1.85, 0.72, "bauble"],
      [-0.36, 3.70, 0.68, "bauble"],
      [-0.22, 6.05, 0.56, "bauble"],
      [0.46, 4.55, 0.54, "bauble"],
      [-0.04, 5.20, 0.58, "bauble"],
    ];
    spots.forEach((u, i) => place(u[0], u[1], (i % 3 === 0 ? rand(0.040, 0.050) : rand(0.034, 0.044)), u[2], u[3]));
  }

  function buildGifts() {
    // Base gifts: keep RIGHT / front-right so left copy「曹梓萱」stays clear
    gifts = [];
    const colors = [
      ["#f2b8c8", "#f7e1a0"],
      ["#f7e8c8", "#d4a574"],
      ["#e8a0b8", "#f5d0a8"],
      ["#c9a0e0", "#f0d0c0"],
      ["#f0c898", "#e87890"],
      ["#ffe8c8", "#c87898"],
    ];
    for (let i = 0; i < 6; i++) {
      // angles mostly on the right / front (avoid left name area)
      const ang = lerp(-0.35, 1.55, i / 5) + rand(-0.08, 0.08);
      const r = 0.48 + (i % 3) * 0.07;
      gifts.push({
        x: Math.cos(ang) * r + 0.12,
        y: -1.08,
        z: Math.sin(ang) * r,
        w: rand(0.12, 0.18),
        h: rand(0.1, 0.16),
        d: rand(0.1, 0.15),
        rot: ang + rand(-0.15, 0.15),
        colors: colors[i % colors.length],
      });
    }
  }

  function project(x, y, z) {
    const cy = Math.cos(STATE.yaw), sy = Math.sin(STATE.yaw);
    const cp = Math.cos(STATE.pitch), sp = Math.sin(STATE.pitch);
    let x1 = x * cy - z * sy;
    let z1 = x * sy + z * cy;
    let y1 = y * cp - z1 * sp;
    let z2 = y * sp + z1 * cp;
    const fov = Math.min(W, H) * 1.7;
    const cam = 3.05;
    const depth = cam + z2;
    const s = fov / Math.max(0.28, depth);
    return {
      x: W * 0.52 + x1 * s,
      y: H * 0.46 - y1 * s,
      s, z: z2,
    };
  }

  function drawBackground() {
    const g = ctx.createRadialGradient(W * 0.5, H * 0.38, 8, W * 0.5, H * 0.5, Math.max(W, H) * 0.8);
    g.addColorStop(0, "#24162c");
    g.addColorStop(0.45, "#100a16");
    g.addColorStop(1, "#040308");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);

    // Bright background dots / sparkles
    for (const st of stars) {
      const a = st.a * (0.55 + 0.45 * Math.sin(STATE.time * st.tw + st.ph));
      ctx.fillStyle = st.warm
        ? "rgba(255, 240, 210," + a.toFixed(3) + ")"
        : "rgba(235, 220, 255," + (a * 0.85).toFixed(3) + ")";
      ctx.beginPath();
      ctx.arc(st.x, st.y, st.r, 0, Math.PI * 2);
      ctx.fill();
      if (st.cross) {
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        ctx.strokeStyle = st.warm
          ? "rgba(255, 236, 200," + (a * 0.45).toFixed(3) + ")"
          : "rgba(230, 220, 255," + (a * 0.35).toFixed(3) + ")";
        ctx.lineWidth = 0.7;
        const L = st.r * 4.5;
        ctx.beginPath(); ctx.moveTo(st.x - L, st.y); ctx.lineTo(st.x + L, st.y); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(st.x, st.y - L * 0.7); ctx.lineTo(st.x, st.y + L * 0.7); ctx.stroke();
        ctx.restore();
      }
    }

    // Shooting stars behind the tree
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    for (const m of meteors) {
      if (m.wait > 0) continue;
      const t = clamp(m.age / m.life, 0, 1);
      const fade = t < 0.15 ? t / 0.15 : t > 0.7 ? (1 - t) / 0.3 : 1;
      const dx = Math.cos(m.ang) * m.len;
      const dy = Math.sin(m.ang) * m.len;
      const grd = ctx.createLinearGradient(m.x - dx, m.y - dy, m.x, m.y);
      if (m.warm) {
        grd.addColorStop(0, "rgba(255,200,160,0)");
        grd.addColorStop(0.55, "rgba(255,230,200," + (0.35 * fade).toFixed(3) + ")");
        grd.addColorStop(1, "rgba(255,255,255," + (0.95 * fade).toFixed(3) + ")");
      } else {
        grd.addColorStop(0, "rgba(200,210,255,0)");
        grd.addColorStop(0.55, "rgba(230,235,255," + (0.3 * fade).toFixed(3) + ")");
        grd.addColorStop(1, "rgba(255,255,255," + (0.9 * fade).toFixed(3) + ")");
      }
      ctx.strokeStyle = grd;
      ctx.lineWidth = m.thick;
      ctx.beginPath();
      ctx.moveTo(m.x - dx, m.y - dy);
      ctx.lineTo(m.x, m.y);
      ctx.stroke();
      ctx.fillStyle = "rgba(255,255,255," + (0.9 * fade).toFixed(3) + ")";
      ctx.beginPath();
      ctx.arc(m.x, m.y, m.thick * 1.2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawFloorGlow() {
    if (STATE.phase !== "tree") return;
    ctx.save();
    const rings = [
      { r: 0.98, fill: "rgba(6, 4, 10, 0.62)" },
      { r: 0.78, fill: "rgba(14, 9, 18, 0.34)" },
    ];
    for (const ring of rings) {
      const pts = [];
      const n = 72;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2;
        pts.push(project(Math.cos(a) * ring.r, -1.12, Math.sin(a) * ring.r));
      }
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
      ctx.closePath();
      ctx.fillStyle = ring.fill;
      ctx.fill();
      ctx.strokeStyle = "rgba(70, 52, 68, 0.35)";
      ctx.lineWidth = 1.1;
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawGift(gift, alpha) {
    const p = project(gift.x, gift.y, gift.z);
    const s = p.s / 210;
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(gift.rot * 0.15);
    ctx.globalAlpha = alpha;
    const w = gift.w * 110 * s;
    const h = gift.h * 110 * s;
    ctx.fillStyle = gift.colors[0];
    ctx.fillRect(-w / 2, -h / 2, w, h);
    ctx.fillStyle = gift.colors[1];
    ctx.fillRect(-w * 0.08, -h / 2, w * 0.16, h);
    ctx.fillRect(-w / 2, -h * 0.08, w, h * 0.16);
    ctx.beginPath();
    ctx.arc(-w * 0.12, -h / 2 - 2, w * 0.12, 0, Math.PI * 2);
    ctx.arc(w * 0.12, -h / 2 - 2, w * 0.12, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    ctx.globalAlpha = 1;
  }

  function drawOrnament(o, alpha) {
    const p = project(o.x, o.y, o.z);
    const sc = p.s / 210;
    const r = Math.max(5.6, o.size * 205 * sc);
    const tw = 0.88 + 0.12 * Math.sin(STATE.time * 1.7 + (o.ph || 0));
    const rgb = o.rgb;
    const depth = clamp(1.08 - p.z * 0.06, 0.7, 1);
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(o.rot || 0);
    ctx.globalAlpha = Math.min(1, alpha * tw * depth);

    ctx.globalCompositeOperation = "lighter";
    const halo = ctx.createRadialGradient(0, r * 0.08, 0, 0, r * 0.08, r * 2.0);
    halo.addColorStop(0, "rgba(" + rgb.join(",") + ",0.46)");
    halo.addColorStop(0.5, "rgba(" + rgb.join(",") + ",0.16)");
    halo.addColorStop(1, "rgba(" + rgb.join(",") + ",0)");
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(0, r * 0.06, r * 2.0, 0, Math.PI * 2);
    ctx.fill();

    // Small hanging bauble, bright enough to read as an ornament, soft enough to sit in the particles.
    ctx.strokeStyle = "rgba(255, 226, 188, 0.85)";
    ctx.lineWidth = Math.max(0.8, r * 0.07);
    ctx.beginPath();
    ctx.moveTo(0, -r * 1.55);
    ctx.quadraticCurveTo(r * 0.12, -r * 0.98, 0, -r * 0.78);
    ctx.stroke();

    ctx.fillStyle = "rgba(255, 224, 176, 0.95)";
    ctx.beginPath();
    ctx.ellipse(0, -r * 0.68, r * 0.26, r * 0.14, 0, 0, Math.PI * 2);
    ctx.fill();

    const body = ctx.createRadialGradient(-r * 0.22, -r * 0.18, r * 0.04, 0, r * 0.02, r * 0.86);
    body.addColorStop(0, "rgba(255, 250, 244, 1)");
    body.addColorStop(0.22, "rgba(" + rgb.join(",") + ",0.98)");
    body.addColorStop(0.68, "rgba(" + Math.min(255, rgb[0]) + "," + Math.round(rgb[1] * 0.78) + "," + Math.round(rgb[2] * 0.82) + ",0.92)");
    body.addColorStop(1, "rgba(" + rgb.join(",") + ",0.28)");
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.arc(0, r * 0.02, r * 0.70, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "rgba(255, 252, 248, 0.95)";
    ctx.beginPath();
    ctx.ellipse(-r * 0.22, -r * 0.18, r * 0.14, r * 0.22, -0.45, 0, Math.PI * 2);
    ctx.fill();

    ctx.globalCompositeOperation = "lighter";
    for (let i = 0; i < 5; i++) {
      const a = (o.ph || 0) + i * 1.35;
      const dist = r * (0.95 + (i % 3) * 0.22);
      ctx.fillStyle = "rgba(255, 230, 206, 0.45)";
      ctx.beginPath();
      ctx.arc(Math.cos(a) * dist, Math.sin(a) * dist * 0.72 + r * 0.05, r * 0.07, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "source-over";
  }

  function drawPolaroid(card, alpha) {
    const p = project(card.x, card.y, card.z);
    const w = 78 * card.scale * (p.s / 205);
    const h = w * 1.2;
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(card.rot);
    ctx.globalAlpha = alpha * (card.appear || 1);
    ctx.shadowColor = "rgba(0,0,0,0.5)";
    ctx.shadowBlur = 14;
    ctx.shadowOffsetY = 5;
    ctx.fillStyle = "#fbf7f0";
    roundRect(-w / 2, -h / 2, w, h, 2);
    ctx.fill();
    ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
    const pad = w * 0.07;
    const bottom = h * 0.17;
    const iw = w - pad * 2;
    const ih = h - pad - bottom;
    ctx.save();
    ctx.beginPath();
    ctx.rect(-w / 2 + pad, -h / 2 + pad, iw, ih);
    ctx.clip();
    const img = card.img;
    const ir = img.width / img.height;
    const tr = iw / ih;
    let dw = iw, dh = ih, dx = -w / 2 + pad, dy = -h / 2 + pad;
    if (ir > tr) { dw = ih * ir; dx -= (dw - iw) / 2; }
    else { dh = iw / ir; dy -= (dh - ih) / 2; }
    ctx.drawImage(img, dx, dy, dw, dh);
    ctx.restore();
    ctx.restore();
    ctx.globalAlpha = 1;
  }

  function roundRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  /** Cross star (十字星) with elongated horizontal flare rays. */
  function drawStar(x, y, scale, alpha) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    ctx.globalAlpha = alpha;
    ctx.globalCompositeOperation = "lighter";

    // Soft halo
    const flare = ctx.createRadialGradient(0, 0, 1, 0, 0, 78);
    flare.addColorStop(0, "rgba(255,255,255,0.98)");
    flare.addColorStop(0.15, "rgba(255, 236, 200, 0.65)");
    flare.addColorStop(0.45, "rgba(255, 200, 160, 0.22)");
    flare.addColorStop(1, "rgba(255,180,140,0)");
    ctx.fillStyle = flare;
    ctx.beginPath(); ctx.arc(0, 0, 78, 0, Math.PI * 2); ctx.fill();

    // Long horizontal rays (pulled long like the reference)
    const hx = 210;
    const hy = 52;
    const hRay = ctx.createLinearGradient(-hx, 0, hx, 0);
    hRay.addColorStop(0, "rgba(255,220,180,0)");
    hRay.addColorStop(0.35, "rgba(255,240,210,0.55)");
    hRay.addColorStop(0.5, "rgba(255,255,255,0.95)");
    hRay.addColorStop(0.65, "rgba(255,240,210,0.55)");
    hRay.addColorStop(1, "rgba(255,220,180,0)");
    ctx.fillStyle = hRay;
    ctx.beginPath();
    ctx.moveTo(-hx, 0);
    ctx.quadraticCurveTo(-28, -1.15, 0, -0.85);
    ctx.quadraticCurveTo(28, -1.15, hx, 0);
    ctx.quadraticCurveTo(28, 1.15, 0, 0.85);
    ctx.quadraticCurveTo(-28, 1.15, -hx, 0);
    ctx.fill();

    // Vertical rays (shorter)
    const vRay = ctx.createLinearGradient(0, -hy, 0, hy);
    vRay.addColorStop(0, "rgba(255,220,180,0)");
    vRay.addColorStop(0.4, "rgba(255,245,220,0.5)");
    vRay.addColorStop(0.5, "rgba(255,255,255,0.9)");
    vRay.addColorStop(0.6, "rgba(255,245,220,0.5)");
    vRay.addColorStop(1, "rgba(255,220,180,0)");
    ctx.fillStyle = vRay;
    ctx.beginPath();
    ctx.moveTo(0, -hy);
    ctx.quadraticCurveTo(-2.2, -16, -1.6, 0);
    ctx.quadraticCurveTo(-2.2, 16, 0, hy);
    ctx.quadraticCurveTo(2.2, 16, 1.6, 0);
    ctx.quadraticCurveTo(2.2, -16, 0, -hy);
    ctx.fill();

    // Thin diagonal sparkles
    ctx.strokeStyle = "rgba(255, 236, 210, 0.35)";
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(-36, -28); ctx.lineTo(36, 28); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(36, -28); ctx.lineTo(-36, 28); ctx.stroke();

    // Bright cross core (not a 5-point star body, not Claude radial)
    ctx.globalCompositeOperation = "source-over";
    ctx.fillStyle = "#fff8ec";
    ctx.shadowColor = "rgba(255, 210, 150, 0.95)";
    ctx.shadowBlur = 18;
    ctx.fillRect(-11, -2.2, 22, 4.4);
    ctx.fillRect(-2.2, -11, 4.4, 22);
    ctx.beginPath();
    ctx.arc(0, 0, 5.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
    ctx.globalAlpha = 1;
    ctx.shadowBlur = 0;
    ctx.globalCompositeOperation = "source-over";
  }

  function drawRays(alpha) {
    const c = project(0, 0.05, 0);
    ctx.save();
    ctx.globalCompositeOperation = "lighter";

    const list = beams.length ? beams.slice() : [];
    list.sort((a, b) => a.elev - b.elev);

    function glitterColumn(a, elev, lenPx, width, bright, ph, beads, major) {
      const flick = 0.82 + 0.18 * Math.sin(STATE.time * 2.1 + ph);
      const stretch = 1 + 0.05 * Math.sin(STATE.time * 1.2 + ph * 1.3);
      const back = elev < 0;
      const depthMul = back ? 0.55 : 1;
      const foreshort = 0.62 + 0.38 * Math.cos(elev);
      const len = lenPx * foreshort * stretch;
      const ex = c.x + Math.cos(a) * len;
      const ey = c.y + Math.sin(a) * len * (0.9 + 0.12 * Math.sin(elev));
      const ba = alpha * bright * flick * depthMul;
      const dx = ex - c.x, dy = ey - c.y;
      const dl = Math.hypot(dx, dy) || 1;
      const nx = -dy / dl, ny = dx / dl;
      const w = width * (back ? 0.74 : 1);

      if (major) {
        const glow = ctx.createLinearGradient(c.x, c.y, ex, ey);
        glow.addColorStop(0, "rgba(255,188,176," + (0.38 * ba).toFixed(3) + ")");
        glow.addColorStop(0.4, "rgba(255,168,158," + (0.16 * ba).toFixed(3) + ")");
        glow.addColorStop(1, "rgba(255,140,150,0)");
        ctx.strokeStyle = glow;
        ctx.lineWidth = Math.max(3, w * 0.85);
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(c.x, c.y);
        ctx.lineTo(ex, ey);
        ctx.stroke();
      }

      for (let k = 0; k < beads; k++) {
        const u = Math.pow((k + 0.12) / beads, 0.86);
        const jitter = Math.sin(k * 12.9898 + ph * 7.1) * 43758.5453;
        const rnd = jitter - Math.floor(jitter);
        const jitter2 = Math.sin(k * 78.233 + ph * 3.7) * 23421.631;
        const rnd2 = jitter2 - Math.floor(jitter2);
        const jitter3 = Math.sin(k * 39.425 + ph * 5.3) * 19283.173;
        const rnd3 = jitter3 - Math.floor(jitter3);
        const knot = 0.45 + 0.55 * Math.pow(0.5 + 0.5 * Math.sin(u * 22 + ph * 2.4), 1.4);
        const lane = (rnd * 2 - 1) * w * (0.12 + 0.88 * rnd2) * (major ? 1 : 0.35);
        const flickK = 0.58 + 0.42 * Math.sin(STATE.time * 3.8 + k * 0.47 + ph);
        const fade = (1 - u * 0.18) * (0.42 + 0.58 * rnd2) * flickK * knot;
        const x0 = c.x + dx * u + nx * lane;
        const y0 = c.y + dy * u + ny * lane;
        const spine = Math.abs(lane) < w * 0.30;
        const seg = (major ? 6.5 : 8.0) + rnd * (major ? 14 : 16);
        const u1 = Math.min(1.04, u + seg / dl);
        const aa = Math.min(1, (spine ? 1.2 : 0.75) * ba * fade * (major ? 1.12 : 0.85));
        const pink = rnd3 > 0.38;
        ctx.strokeStyle = pink
          ? "rgba(255, 176, 176," + aa.toFixed(3) + ")"
          : (spine
            ? "rgba(255, 226, 206," + aa.toFixed(3) + ")"
            : "rgba(255, 186, 176," + aa.toFixed(3) + ")");
        ctx.lineWidth = (spine ? 1.05 : 0.6) + rnd * (major ? 0.9 : 0.45);
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(x0, y0);
        ctx.lineTo(c.x + dx * u1 + nx * lane * 0.9, c.y + dy * u1 + ny * lane * 0.9);
        ctx.stroke();

        if (major && (knot > 0.72 || rnd2 > 0.55)) {
          const beadR = (spine ? 1.9 : 1.15) + rnd * 2.1;
          const ba2 = Math.min(1, aa * 1.25);
          ctx.fillStyle = pink
            ? "rgba(255, 186, 184," + ba2.toFixed(3) + ")"
            : "rgba(255, 236, 214," + ba2.toFixed(3) + ")";
          ctx.beginPath();
          ctx.arc(x0, y0, beadR, 0, Math.PI * 2);
          ctx.fill();
          if (spine && rnd > 0.55) {
            ctx.fillStyle = "rgba(255, 248, 236," + Math.min(1, ba2).toFixed(3) + ")";
            ctx.beginPath();
            ctx.arc(x0, y0, beadR * 0.42, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }
    }

    function thinRay(a, elev, lenPx, bright, ph) {
      const flick = 0.8 + 0.2 * Math.sin(STATE.time * 2.4 + ph);
      const back = elev < 0;
      const len = lenPx * (0.7 + 0.3 * Math.cos(elev));
      const ex = c.x + Math.cos(a) * len;
      const ey = c.y + Math.sin(a) * len;
      const ba = alpha * bright * flick * (back ? 0.6 : 1);
      const grd = ctx.createLinearGradient(c.x, c.y, ex, ey);
      grd.addColorStop(0, "rgba(255, 220, 210," + (1.0 * ba).toFixed(3) + ")");
      grd.addColorStop(0.55, "rgba(255, 186, 186," + (0.42 * ba).toFixed(3) + ")");
      grd.addColorStop(1, "rgba(255, 170, 176,0)");
      ctx.strokeStyle = grd;
      ctx.lineWidth = 1.05 + (ph % 1) * 0.7;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(c.x, c.y);
      ctx.lineTo(ex, ey);
      ctx.stroke();
      const dx = ex - c.x, dy = ey - c.y;
      const n = 7 + Math.floor((ph * 3) % 6);
      for (let k = 0; k < n; k++) {
        const u = (k + 0.3) / n;
        const x = c.x + dx * u;
        const y = c.y + dy * u;
        ctx.fillStyle = "rgba(255, 220, 210," + Math.min(1, 0.7 * ba * (1 - u * 0.4)).toFixed(3) + ")";
        ctx.beginPath();
        ctx.arc(x, y, 0.8 + (k % 3) * 0.35, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    for (let i = 0; i < list.length; i++) {
      const b = list[i];
      const major = b.thick >= 0.18 && b.len >= 1.85;
      const lenPx = Math.min(W, H) * (major ? (0.38 + 0.78 * (b.len / 3.2)) : (0.42 + 0.62 * (b.len / 3.2)));
      if (!major) {
        thinRay(b.ang, b.elev, lenPx, 0.72 + b.bright * 0.28, b.ph);
        continue;
      }
      const width = 14 + b.thick * 50;
      const beads = 640 + Math.round(b.len * 140) + Math.round(b.thick * 180);
      glitterColumn(b.ang, b.elev, lenPx, width, Math.min(1, b.bright + 0.1), b.ph, beads, true);
    }

    // long thin rays between columns, uneven lengths, like 02:42
    for (let i = 0; i < 36; i++) {
      const a = (i / 36) * Math.PI * 2 + 0.09 + Math.sin(i * 1.9) * 0.07;
      const len = Math.min(W, H) * (0.34 + 0.72 * Math.abs(Math.sin(i * 1.37 + 0.5)));
      thinRay(a, ((i % 5) - 2) * 0.1, len, 0.62 + 0.36 * Math.abs(Math.sin(i * 2.1)), i * 0.53);
    }

    const pulse = 0.94 + 0.06 * Math.sin(STATE.time * 1.8);
    const r0 = Math.min(W, H) * 0.09 * pulse;
    const r1 = Math.min(W, H) * 0.18;
    const r2 = Math.min(W, H) * 0.32;
    const ox = 2.2 * Math.sin(STATE.time * 0.6);
    const oy = 1.6 * Math.cos(STATE.time * 0.5);

    const halo = ctx.createRadialGradient(c.x, c.y, r1 * 0.3, c.x, c.y, r2);
    halo.addColorStop(0, "rgba(255,196,186," + (0.26 * alpha).toFixed(3) + ")");
    halo.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = halo;
    ctx.beginPath(); ctx.arc(c.x, c.y, r2, 0, Math.PI * 2); ctx.fill();

    const coreB = ctx.createRadialGradient(c.x + ox, c.y + oy, r0 * 0.25, c.x, c.y, r1);
    coreB.addColorStop(0, "rgba(255,226,210," + (0.82 * alpha).toFixed(3) + ")");
    coreB.addColorStop(0.55, "rgba(255,186,176," + (0.32 * alpha).toFixed(3) + ")");
    coreB.addColorStop(1, "rgba(255,140,150,0)");
    ctx.fillStyle = coreB;
    ctx.beginPath(); ctx.arc(c.x, c.y, r1, 0, Math.PI * 2); ctx.fill();

    const coreA = ctx.createRadialGradient(c.x - ox, c.y - oy, 0, c.x - ox * 0.4, c.y - oy * 0.4, r0);
    coreA.addColorStop(0, "rgba(255,255,252," + (1 * alpha).toFixed(3) + ")");
    coreA.addColorStop(0.45, "rgba(255,232,214," + (0.8 * alpha).toFixed(3) + ")");
    coreA.addColorStop(1, "rgba(255,196,176,0)");
    ctx.fillStyle = coreA;
    ctx.beginPath(); ctx.arc(c.x - ox * 0.4, c.y - oy * 0.4, r0, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  function update(dt) {
    // Meteors
    for (let i = 0; i < meteors.length; i++) {
      const m = meteors[i];
      if (m.wait > 0) {
        m.wait -= dt;
        continue;
      }
      m.age += dt;
      m.x += Math.cos(m.ang) * m.speed * dt;
      m.y += Math.sin(m.ang) * m.speed * dt;
      if (m.age >= m.life || m.x > W + 80 || m.y > H + 80) {
        meteors[i] = spawnMeteor(false);
      }
    }

    if (STATE.phase === "tree") {
      for (const p of particles) { p.x = p.tx; p.y = p.ty; p.z = p.tz; }
      for (const c of polaroids) { c.x = c.tx; c.y = c.ty; c.z = c.tz; c.appear = 1; }
      return;
    }
    STATE.burstT += dt;
    const t = clamp(STATE.burstT / 1.4, 0, 1);
    for (const p of particles) {
      if (t < 0.25) {
        const k = t / 0.25;
        p.x = lerp(p.sx, p.sx * 0.12, k);
        p.y = lerp(p.sy, p.sy * 0.12, k);
        p.z = lerp(p.sz, p.sz * 0.12, k);
      } else {
        const k = easeOut((t - 0.25) / 0.75);
        p.x = lerp(p.sx * 0.12, p.bx, k);
        p.y = lerp(p.sy * 0.12, p.by, k);
        p.z = lerp(p.sz * 0.12, p.bz, k);
      }
    }
    for (const s of sparks) {
      s.age += dt;
      s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt;
      s.vx *= 0.984; s.vy *= 0.984; s.vz *= 0.984;
    }
    for (const card of polaroids) {
      const local = clamp((STATE.burstT - card.delay) / 1.2, 0, 1);
      const k = easeOut(local);
      card.x = lerp(card.tx, card.fx, k);
      card.y = lerp(card.ty, card.fy, k);
      card.z = lerp(card.tz, card.fz, k);
      card.appear = 1;
    }
    if (t >= 1 && STATE.phase === "burst") STATE.phase = "fireworks";
  }

  function render() {
    drawBackground();
    const giftAlpha = STATE.phase === "tree" ? 1 : clamp(1 - STATE.burstT * 1.4, 0, 1);
    const ornAlpha = STATE.phase === "tree" ? 1 : clamp(1 - STATE.burstT * 1.6, 0, 1);
    drawFloorGlow();

    const items = [];
    for (const p of particles) items.push({ k: "p", p, pr: project(p.x, p.y, p.z) });
    if (STATE.phase !== "tree") {
      for (const s of sparks) {
        if (s.age < s.life) items.push({ k: "s", p: s, pr: project(s.x, s.y, s.z) });
      }
    }
    for (const c of polaroids) items.push({ k: "c", p: c, pr: project(c.x, c.y, c.z) });
    if (giftAlpha > 0.02) {
      for (const g of gifts) items.push({ k: "g", p: g, pr: project(g.x, g.y, g.z), alpha: giftAlpha });
    }
    if (ornAlpha > 0.02) {
      for (const o of ornaments) items.push({ k: "o", p: o, pr: project(o.x, o.y, o.z), alpha: ornAlpha });
    }
    items.sort((a, b) => b.pr.z - a.pr.z);

    const burstAlpha = STATE.phase === "tree" ? 0 : clamp(1.05 - STATE.burstT * 0.1, 0.45, 1);
    if (STATE.phase !== "tree") drawRays(burstAlpha);

    ctx.globalCompositeOperation = "lighter";
    for (const it of items) {
      if (it.k === "c") {
        // Tree phase: only user-uploaded photos. Burst/fireworks keep the 02:42 gray frames.
        if (STATE.phase === "tree" && !it.p.user) continue;
        ctx.globalCompositeOperation = "source-over";
        drawPolaroid(it.p, 1);
        ctx.globalCompositeOperation = "lighter";
        continue;
      }
      if (it.k === "g") {
        ctx.globalCompositeOperation = "source-over";
        drawGift(it.p, it.alpha);
        ctx.globalCompositeOperation = "lighter";
        continue;
      }
      if (it.k === "o") {
        ctx.globalCompositeOperation = "source-over";
        drawOrnament(it.p, it.alpha);
        ctx.globalCompositeOperation = "lighter";
        continue;
      }
      const p = it.p;
      const tw = 0.55 + 0.45 * Math.sin(STATE.time * p.tw + p.ph);
      const depthFade = clamp(1.2 - it.pr.z * 0.16, 0.35, 1);
      let size = p.size * (it.pr.s / 215);
      let alpha = tw * depthFade;
      if (it.k === "s") alpha *= clamp(1 - p.age / p.life, 0, 1);
      const spr = glowSprite(p.rgb);
      const inBurst = STATE.phase !== "tree";
      const bloom = inBurst
        ? (p.inCore ? 4.4 : 3.6)
        : 6.3;
      const d = Math.max(1.1, size) * bloom;
      let a = clamp(alpha, 0, 1);
      if (inBurst && p.inCore) a = Math.min(1, a * 1.15);
      if (inBurst && !p.inCore) a *= 0.9;
      ctx.globalAlpha = a;
      ctx.drawImage(spr, it.pr.x - d / 2, it.pr.y - d / 2, d, d);
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "source-over";

    const top = project(0, 1.2, 0);
    const starScale = (Math.min(W, H) / 390) * (STATE.phase === "tree" ? 1.12 : 0.85);
    const starAlpha = STATE.phase === "tree" ? 1 : clamp(1 - STATE.burstT * 0.55, 0.2, 1);
    drawStar(top.x, top.y, starScale * (1 + 0.04 * Math.sin(STATE.time * 2)), starAlpha);
  }

  let last = performance.now();
  let pointer = null;
  let moved = false;
  let dragging = false;

  function frame(now) {
    const rawDt = Math.max(0, (now - last) / 1000);
    last = now;
    // Burst needs larger catch-up under throttled rAF (headless / background tabs)
    const dt = Math.min(STATE.phase === "tree" ? 0.033 : 0.1, rawDt || 0.016);
    STATE.time += dt;
    if (STATE.phase === "tree") STATE.yaw += dt * 0.08;
    else if (!dragging) STATE.yaw += dt * 0.1;
    update(dt);
    render();
    requestAnimationFrame(frame);
  }

  function onDown(e) {
    pointer = { x: e.clientX, y: e.clientY, t: performance.now(), yaw: STATE.yaw, pitch: STATE.pitch };
    moved = false; dragging = false;
  }
  function onMove(e) {
    if (!pointer) return;
    const dx = e.clientX - pointer.x, dy = e.clientY - pointer.y;
    if (Math.hypot(dx, dy) > 10) moved = true;
    if (STATE.phase === "tree") return;
    if (!moved) return;
    dragging = true;
    STATE.yaw = pointer.yaw + dx * 0.008;
    STATE.pitch = clamp(pointer.pitch + dy * 0.004, -0.45, 0.55);
  }
  function onUp(e) {
    if (!pointer) return;
    const dx = e.clientX - pointer.x, dy = e.clientY - pointer.y;
    const dt = performance.now() - pointer.t;
    const wasDrag = moved || Math.hypot(dx, dy) > 12;
    pointer = null; dragging = false;
    if (STATE.phase !== "tree") return;
    if (wasDrag || dt > 800) return;
    explode();
  }

  function settleBurst() {
    if (STATE.phase === "tree") assignBurst();
    STATE.phase = "fireworks";
    STATE.burstT = 1.5;
    for (const p of particles) {
      if (p.bx === undefined) continue;
      p.x = p.bx; p.y = p.by; p.z = p.bz;
    }
    for (const card of polaroids) {
      card.x = card.fx; card.y = card.fy; card.z = card.fz; card.appear = 1;
    }
    for (const s of sparks) {
      s.age = Math.min(s.life * 0.45, s.life);
      s.x += s.vx * 0.35;
      s.y += s.vy * 0.35;
      s.z += s.vz * 0.35;
    }
    const tap = document.getElementById("tap-hint");
    if (tap) tap.classList.add("hide");
    const panel = document.getElementById("upload-panel");
    if (panel) { panel.classList.add("show"); panel.setAttribute("aria-hidden", "false"); }
  }

  function explode() {
    if (STATE.phase !== "tree") return;
    assignBurst();
    STATE.phase = "burst";
    STATE.burstT = 0;
    const tap = document.getElementById("tap-hint");
    if (tap) tap.classList.add("hide");
    const panel = document.getElementById("upload-panel");
    if (panel) { panel.classList.add("show"); panel.setAttribute("aria-hidden", "false"); }
  }

  function addUserPhoto(file) {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = function () {
      const c = document.createElement("canvas");
      c.width = img.naturalWidth; c.height = img.naturalHeight;
      c.getContext("2d").drawImage(img, 0, 0);
      URL.revokeObjectURL(url);
      let target = polaroids.find((p) => !p.user);
      if (!target) {
        target = {
          x: 0, y: 0, z: 0, tx: 0, ty: 0, tz: 0,
          fx: rand(-1.2, 1.2), fy: rand(-0.8, 0.9), fz: rand(-0.4, 0.5),
          rot: rand(-0.4, 0.4), scale: 1, delay: 0, appear: 1,
        };
        polaroids.push(target);
      }
      target.img = c; target.user = true; target.appear = 1;
      if (STATE.phase !== "tree") {
        target.x = target.fx; target.y = target.fy; target.z = target.fz;
      } else {
        target.x = target.tx; target.y = target.ty; target.z = target.tz;
      }
    };
    img.src = url;
  }

  document.getElementById("file-input").addEventListener("change", (e) => {
    const files = Array.from(e.target.files || []).filter((f) => f.type.startsWith("image/"));
    e.target.value = "";
    files.forEach(addUserPhoto);
  });

  window.addEventListener("resize", resize);
  canvas.addEventListener("pointerdown", onDown);
  window.addEventListener("pointermove", onMove);
  window.addEventListener("pointerup", onUp);

  resize();
  buildParticles();
  buildPolaroids();
  buildOrnaments();
  buildGifts();
  requestAnimationFrame(frame);

  window.__caoTree = { state: STATE, explode, settleBurst, polaroids, get phase() { return STATE.phase; }, get burstT() { return STATE.burstT; } };
})();
