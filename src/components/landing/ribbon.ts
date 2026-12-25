import * as THREE from "three";

/*
 * One long strip of paper tickets that never breaks: it loops through the air, falls back while your ticket comes
 * forward, curls into a clock, then stands up as a doorway. Every change is the same paper re-folding from one end
 * to the other. The green ticket is yours.
 */
export type RibbonState = { p: number; hour: number };
const C = { cocoa: "#523E3B", umber: "#916B66", clay: "#C39E99", rose: "#DFC9C5", blush: "#EDDFDC", paper: "#FBF7F6", ink: "#2A1F1D", green: "#2F6B4A", mint: "#9FD6B2" };
const N = 340; // cross-sections along the strip
const W = 0.98; // strip width
const TAU = Math.PI * 2;
const V = (x: number, y: number, z = 0) => new THREE.Vector3(x, y, z);
const smooth = (x: number) => { const c = Math.min(1, Math.max(0, x)); return c * c * (3 - 2 * c); };

/* ── the four shapes: a path, how far the strip leans out of the page, and how many tickets fit on it ── */
type Shape = { at: THREE.Vector3[]; lean: (t: number) => number; cells: number; w: number };
const spaced = (pts: THREE.Vector3[]) => new THREE.CatmullRomCurve3(pts, false, "centripetal").getSpacedPoints(N);
/** Draws a line by how hard it turns: [length, turn in radians] pieces, with every change of turn eased. No lumps. */
function drive(pieces: [number, number][], heading: number, ease: number) {
  const n = 2000, L = pieces.reduce((s, p) => s + p[0], 0), ds = L / n, raw: number[] = [];
  for (const [len, turn] of pieces) for (let i = Math.round(len / ds); i > 0; i--) raw.push(turn / len);
  const r = Math.max(1, Math.round(ease / ds / 2)), bend = [1, 2].reduce((k) => { const sum = [0]; k.forEach((v) => sum.push(sum[sum.length - 1] + v)); return k.map((_, i) => { const a = Math.max(0, i - r), b = Math.min(k.length, i + r + 1); return (sum[b] - sum[a]) / (2 * r + 1); }); }, raw);
  const pts = [V(0, 0)]; let h = heading, x = 0, y = 0;
  bend.forEach((k) => { h += k * ds; x += Math.cos(h) * ds; y += Math.sin(h) * ds; pts.push(V(x, y)); });
  return { at: Array.from({ length: N + 1 }, (_, i) => pts[Math.round((i / N) * (pts.length - 1))].clone()), L };
}
const box = (pts: THREE.Vector3[]) => new THREE.Box3().setFromPoints(pts);
function shapes(): Shape[] {
  // a straight run in, one clean loop, then away up to the right
  const LEAD = 13, LOOP = 12.6, loop = drive([[LEAD, 0.05], [LOOP, TAU], [1.2, 0], [3.6, 1.15], [3.6, -1], [6, 0]], 0.13, 1.6);
  const [i0, i1] = [LEAD + 1.5, LEAD + LOOP - 1.5].map((s) => Math.round((s / loop.L) * N)), mid = box(loop.at.slice(i0, i1)).getCenter(V(0, 0));
  loop.at.forEach((p, i) => { p.sub(mid); p.x += 2.35; p.y += 0.1; p.z = -0.7 + 1.5 * smooth(((i / N) * loop.L - LEAD) / LOOP); });
  const wave = spaced([V(-16, -5.2, -7), V(-9.5, -4.1, -6), V(-3.2, -4.3, -5), V(1.6, 0.3, -5.6), V(5.2, 2.9, -6.4), V(8.4, 0.2, -5.6), V(11.5, -2.6, -5), V(17, -0.8, -7)]);
  // the clock starts and ends at the bottom, so it can open into the doorway
  const ring = Array.from({ length: N + 1 }, (_, i) => { const a = (i / N + 6.5 / 12) * TAU; return V(Math.sin(a) * 2.42, Math.cos(a) * 2.42, 0); });
  // a doorway standing on the ground: up one side, over the top, down the other
  const R = 1.8, LEG = 6, arch = drive([[LEG, 0], [Math.PI * R, -Math.PI], [LEG, 0]], Math.PI / 2, 0.5), top = box(arch.at);
  arch.at.forEach((p) => { p.x -= (top.min.x + top.max.x) / 2; p.y += 2.3 - top.max.y; });
  return [
    { at: loop.at, lean: () => 0.16, cells: Math.round(loop.L / 1.34), w: 1 },
    { at: wave, lean: (t) => 0.35 * Math.sin(t * TAU), cells: 25, w: 1 },
    { at: ring, lean: () => 0, cells: 12, w: 1 },
    { at: arch.at, lean: () => 0.2, cells: Math.round(arch.L / 1.34), w: 1 },
  ];
}

/* where the whole thing sits: wide screens put it right of the words, narrow ones below them */
const POSE = [
  { x: 0, y: 0, yaw: -0.1, pitch: 0.06, s: 1 },
  { x: 0, y: 0, yaw: -0.08, pitch: 0.02, s: 1 },
  { x: 2.95, y: -0.1, yaw: -0.24, pitch: 0.14, s: 0.98 },
  { x: 2.8, y: 0, yaw: -0.24, pitch: 0.03, s: 1 },
];
// your ticket in scenes 1 to 3, in the same space as the strip's pose
const MINE = [
  null,
  { at: V(3.0, 0.05, 1.2), rot: [-0.06, -0.42, 0.1], s: 2.75 },
  null,
  { at: V(0.12, -0.95, 1), rot: [0.02, 0.2, -0.06], s: 1.55 },
] as const;

export function createRibbon(canvas: HTMLCanvasElement, read: () => RibbonState, still: boolean) {
  const gl = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "high-performance" });
  gl.shadowMap.enabled = true; gl.shadowMap.type = THREE.PCFShadowMap; gl.shadowMap.autoUpdate = false;
  const scene = new THREE.Scene();
  const cam = new THREE.PerspectiveCamera(35, 1, 0.1, 60);
  cam.position.z = 12;
  const world = new THREE.Group();
  scene.add(world);

  const sky = new THREE.HemisphereLight("#FFFFFF", "#CBB0AA", 1.9);
  const sun = new THREE.DirectionalLight("#FFFFFF", 2.2);
  sun.position.set(-4, 8, 9); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -8, right: 8, top: 6, bottom: -6, near: 1, far: 30 });
  sun.shadow.radius = 3; sun.shadow.bias = -0.0008; sun.shadow.normalBias = 0.04;
  scene.add(sky, sun);

  /* ── printing: the top row is the queue's tokens, the bottom row the clock's hours ── */
  const face = getComputedStyle(document.querySelector("h1")!).fontFamily;
  const CW = 340, CH = 256;
  const sheet = document.createElement("canvas");
  sheet.width = CW * 12; sheet.height = CH * 2;
  const c = sheet.getContext("2d")!;
  const tones = [[C.cocoa, C.paper], [C.rose, C.ink], [C.umber, C.paper], [C.blush, C.cocoa], [C.clay, C.ink], [C.rose, C.cocoa]];
  const print = (col: number, row: number, bg: string, fg: string, text: string, size: number) => {
    const x = col * CW, y = row * CH;
    c.fillStyle = bg; c.fillRect(x, y, CW, CH);
    c.fillStyle = fg; c.textAlign = "center"; c.textBaseline = "middle";
    c.font = `600 ${size}px ${face}`; c.fillText(text, x + CW / 2, y + CH / 2 + 8);
    c.globalAlpha = 0.45; c.fillRect(x + 28, y + 34, 3, CH - 68); c.globalAlpha = 1;
  };
  for (let i = 0; i < 12; i++) {
    const [bg, fg] = tones[i % 6];
    print(i, 0, bg, fg, `U-0${String(18 + i)}`, 92);
    const quiet = i === 11 || i === 0;
    print(i, 1, quiet ? C.mint : i % 2 ? C.blush : C.paper, C.ink, String(i + 1), 158);
  }
  // punched tear lines between tickets
  c.globalCompositeOperation = "destination-out";
  for (let i = 0; i <= 12; i++) for (let row = 0; row < 2; row++) {
    [0, CH].forEach((y) => { c.beginPath(); c.arc(i * CW, row * CH + y, 24, 0, TAU); c.fill(); });
    for (let k = 1; k < 8; k++) { c.beginPath(); c.arc(i * CW, row * CH + 24 + (k * (CH - 48)) / 8, 5, 0, TAU); c.fill(); }
  }
  const tex = new THREE.CanvasTexture(sheet);
  tex.colorSpace = THREE.SRGBColorSpace; tex.wrapS = THREE.RepeatWrapping; tex.anisotropy = gl.capabilities.getMaxAnisotropy();
  const uHours = { value: 0 };
  const paper = new THREE.MeshLambertMaterial({ map: tex, side: THREE.DoubleSide, alphaTest: 0.5 });
  paper.onBeforeCompile = (s) => {
    s.uniforms.uHours = uHours;
    s.fragmentShader = "uniform float uHours;\n" + s.fragmentShader.replace("#include <map_fragment>", `
      vec4 tokens = texture2D(map, vec2(vMapUv.x, 0.5 + vMapUv.y * 0.5));
      vec4 hours = texture2D(map, vec2(vMapUv.x, vMapUv.y * 0.5));
      vec4 ink = mix(tokens, hours, uHours);
      if (!gl_FrontFacing) ink.rgb = mix(vec3(0.40, 0.24, 0.215), vec3(0.55, 0.36, 0.33), smoothstep(0.02, 0.06, abs(vMapUv.y - 0.5)));
      diffuseColor *= ink;`);
  };
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array((N + 1) * 6), nor = new Float32Array((N + 1) * 6), uv = new Float32Array((N + 1) * 4), idx: number[] = [];
  for (let i = 0; i < N; i++) idx.push(i * 2, i * 2 + 2, i * 2 + 1, i * 2 + 1, i * 2 + 2, i * 2 + 3);
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3)); geo.setAttribute("normal", new THREE.BufferAttribute(nor, 3)); geo.setAttribute("uv", new THREE.BufferAttribute(uv, 2)); geo.setIndex(idx);
  const strip = new THREE.Mesh(geo, paper);
  strip.frustumCulled = false; strip.castShadow = strip.receiveShadow = true;
  world.add(strip);

  /* ── your ticket ── */
  const TW = 1.3, TH = W * 1.06;
  const cut = new THREE.Shape();
  { const w = TW / 2, h = TH / 2, r = 0.09, n = 0.1, q = 0.33;
    cut.moveTo(-w + r, -h); cut.lineTo(q - n, -h); cut.absarc(q, -h, n, Math.PI, 0, true); cut.lineTo(w - r, -h); cut.quadraticCurveTo(w, -h, w, -h + r); cut.lineTo(w, h - r); cut.quadraticCurveTo(w, h, w - r, h);
    cut.lineTo(q + n, h); cut.absarc(q, h, n, 0, Math.PI, true); cut.lineTo(-w + r, h); cut.quadraticCurveTo(-w, h, -w, h - r); cut.lineTo(-w, -h + r); cut.quadraticCurveTo(-w, -h, -w + r, -h); }
  const card = document.createElement("canvas"); card.width = 1040; card.height = Math.round((1040 * TH) / TW);
  { const k = card.getContext("2d")!, h = card.height;
    k.fillStyle = C.green; k.fillRect(0, 0, 1040, h); k.fillStyle = "#fff"; k.textBaseline = "middle"; k.textAlign = "left";
    k.font = `500 58px ${getComputedStyle(document.body).fontFamily}`; k.fillText("Your token", 78, h * 0.2);
    k.font = `600 226px ${face}`; k.fillText("U-017", 66, h * 0.53, 650);
    k.font = `500 50px ${getComputedStyle(document.body).fontFamily}`; k.globalAlpha = 0.85; k.fillText("Utility Services", 78, h * 0.83); k.globalAlpha = 1;
    k.strokeStyle = "rgba(255,255,255,.65)"; k.lineWidth = 5; k.setLineDash([14, 14]); k.beginPath(); k.moveTo(1040 * (0.5 + 0.33 / TW), 96); k.lineTo(1040 * (0.5 + 0.33 / TW), h - 96); k.stroke();
    k.save(); k.translate(920, h / 2); k.rotate(Math.PI / 2); k.textAlign = "center"; k.font = `600 92px ${face}`; k.fillText("NextUp", 0, 6); k.restore(); }
  const cardTex = new THREE.CanvasTexture(card); cardTex.colorSpace = THREE.SRGBColorSpace; cardTex.anisotropy = gl.capabilities.getMaxAnisotropy();
  const slab = new THREE.ExtrudeGeometry(cut, { depth: 0.035, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 2, curveSegments: 14 });
  slab.translate(0, 0, -0.018);
  { const p = slab.attributes.position, u = slab.attributes.uv; for (let i = 0; i < p.count; i++) { if (p.getZ(i) < 0) u.setXY(i, 0.03, 0.5); else u.setXY(i, p.getX(i) / TW + 0.5, p.getY(i) / TH + 0.5); } } // the back is plain green
  const mine = new THREE.Mesh(slab, [new THREE.MeshLambertMaterial({ map: cardTex }), new THREE.MeshLambertMaterial({ color: "#235239" })]);
  mine.castShadow = mine.receiveShadow = true;
  world.add(mine);

  /* ── the clock's hand, only there while the strip is a clock ── */
  const hand = new THREE.Group();
  const rod = (w: number, h: number, colour: string, z: number) => { const m = new THREE.Mesh(new THREE.CapsuleGeometry(w, h, 6, 14), new THREE.MeshLambertMaterial({ color: colour })); m.position.set(0, h / 2, z); m.castShadow = true; return m; };
  const minute = new THREE.Group(), hour = new THREE.Group();
  minute.add(rod(0.035, 1.55, C.rose, 0.08)); hour.add(rod(0.06, 0.62, C.paper, 0.16));
  const hub = new THREE.Mesh(new THREE.SphereGeometry(0.13, 24, 16), new THREE.MeshLambertMaterial({ color: C.paper })); hub.position.z = 0.14;
  hand.add(minute, hour, hub); world.add(hand);

  /* ── the counter's sign over the doorway ── */
  const plate = document.createElement("canvas"); plate.width = plate.height = 512;
  { const k = plate.getContext("2d")!; k.fillStyle = C.cocoa; k.fillRect(0, 0, 512, 512); k.strokeStyle = C.clay; k.lineWidth = 10; k.beginPath(); k.arc(256, 256, 218, 0, TAU); k.stroke(); k.fillStyle = C.paper; k.textAlign = "center"; k.textBaseline = "middle"; k.font = `600 300px ${face}`; k.fillText("3", 256, 272); }
  const plateTex = new THREE.CanvasTexture(plate); plateTex.colorSpace = THREE.SRGBColorSpace; plateTex.anisotropy = 8;
  const sign = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.72, 0.12, 64), [new THREE.MeshLambertMaterial({ color: C.umber }), new THREE.MeshLambertMaterial({ map: plateTex }), new THREE.MeshLambertMaterial({ color: C.umber })]);
  sign.geometry.rotateX(Math.PI / 2).rotateZ(Math.PI / 2); sign.position.set(0, 2.3, 0.42); sign.castShadow = true; world.add(sign);

  /* ── motion ── */
  const S = shapes();
  const side: THREE.Vector3[][] = S.map((s) => s.at.map((p, i) => {
    const t = s.at[Math.min(N, i + 1)].clone().sub(s.at[Math.max(0, i - 1)]).normalize();
    const out = V(0, 0, 1).cross(t).normalize();
    return out.applyAxisAngle(t, s.lean(i / N));
  }));
  const P = Array.from({ length: N + 1 }, () => V(0, 0)), Q = Array.from({ length: N + 1 }, () => V(0, 0));
  const T = V(0, 0), B = V(0, 0), M = new THREE.Matrix4(), tmp = V(0, 0);
  const pulses: { at: number; t0: number }[] = [];
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(9, 9), hitPlane = new THREE.Plane(V(0, 0, 1), 0), poke = V(99, 99), pokeTo = V(99, 99);
  let wide = 1, H = 1, raf = 0, last = 0, clock = 0, on = true, dead = false, tick = 0, quality = 2, slow = 0;
  let yaw = 0, pitch = 0, vy = 0, lx = 0, ly = 0, drag: { x: number; y: number; id: number; moved: number } | null = null, rush = 0, pLast = 0, flow = 0, cells = S[0].cells, along = 0.32, seenFrom = 0, seenTo = 1;

  /** The strip's position, facing and roll at t (0..1), as a pose for something riding on it. */
  const ride = (t: number, off: number, out: { p: THREE.Vector3; q: THREE.Quaternion }) => {
    const x = Math.min(N - 1.001, Math.max(1, t * N)), i = Math.floor(x), f = x - i;
    out.p.lerpVectors(P[i], P[i + 1], f);
    T.subVectors(P[i + 1], P[i - 1]).normalize(); B.lerpVectors(Q[i], Q[i + 1], f).normalize();
    const n = tmp.crossVectors(T, B).normalize(); B.crossVectors(n, T);
    out.p.addScaledVector(n, off);
    out.q.setFromRotationMatrix(M.makeBasis(T, B, n));
  };
  const pose = () => ({ p: V(0, 0), q: new THREE.Quaternion(), s: 1 });
  const from = pose(), to = pose(), eul = new THREE.Euler(), spin = new THREE.Quaternion(), YAX = V(0, 1), UP = V(0, 0, 1);
  const glideTo = pose(), lean = new THREE.Quaternion();
  const mineAt = (k: number, st: RibbonState, out: ReturnType<typeof pose>) => {
    if (k === 0) { // floats just above the paper
      ride(along, 0.2 + (still ? 0 : Math.sin(clock * 1.3) * 0.035), out); if (!still) out.q.copy(lean); out.s = 1.06;
    } else if (k === 2) { // the hour hand's tip, always upright
      const a = (st.hour / 12) * TAU; out.p.set(Math.sin(a) * 1.18, Math.cos(a) * 1.18, 0.32); out.q.identity(); out.s = 0.78;
    } else {
      const m = MINE[k]!; const bob = still ? 0 : Math.sin(clock * 1.1) * 0.07;
      out.p.copy(m.at); out.p.y += bob;
      out.q.setFromEuler(eul.set(m.rot[0] - ly * 0.22, m.rot[1] + lx * 0.4, m.rot[2] + (still ? 0 : Math.sin(clock * 0.8) * 0.03)));
      out.s = m.s;
    }
  };

  function draw(dt: number) {
    clock += dt;
    const st = read(), k = Math.min(2, Math.floor(st.p)), f = st.p - k, e = smooth(f), a = S[k], b = S[k + 1], phone = wide < 1.25;
    rush += (Math.min(1, Math.abs(st.p - pLast) / Math.max(dt, 0.004) / 1.6) - rush) * Math.min(1, dt * 5); pLast = st.p;
    poke.lerp(pokeTo, Math.min(1, dt * 9));
    while (pulses.length && clock - pulses[0].t0 > 2.4) pulses.shift();

    // 1. fold the strip: the change runs along it from one end to the other
    for (let i = 0; i <= N; i++) {
      const t = i / N, g = smooth(f * 1.75 - t * 0.75), p = P[i], q = Q[i], air = Math.sin(g * Math.PI);
      p.lerpVectors(a.at[i], b.at[i], g); q.lerpVectors(side[k][i], side[k + 1][i], g);
      p.z += air * 1.5; p.y += air * 0.3 * Math.sin(t * 4 + st.p * 2);
      // the pointer presses a soft dent into the paper
      const dx = p.x - poke.x, dy = p.y - poke.y, m = Math.exp(-(dx * dx + dy * dy) * 0.6);
      if (m > 0.004) { p.z -= m * 0.4; }
      for (const w of pulses) { const d = Math.abs(t - w.at) - (clock - w.t0) * 0.42, amp = Math.exp(-d * d * 700) * Math.exp(-(clock - w.t0) * 1.1); p.addScaledVector(q, amp * 0.42); p.z += amp * 0.5; }
    }
    // 2. stitch it
    cells = a.cells + (b.cells - a.cells) * e;
    const hoursOn = smooth(1 - Math.abs(st.p - 2) * 2.4);
    flow += dt * (still ? 0 : 0.2 + rush * 0.9) * (1 - hoursOn);
    if (hoursOn > 0) flow += (Math.round((flow - 6) / 12) * 12 + 6 - flow) * (still ? 1 : Math.min(1, hoursOn * dt * 7)); // the dial turns until 12 is at the top
    for (let i = 0; i <= N; i++) {
      T.subVectors(P[Math.min(N, i + 1)], P[Math.max(0, i - 1)]).normalize();
      B.copy(Q[i]).addScaledVector(T, -Q[i].dot(T)).normalize();
      const n = tmp.crossVectors(T, B), p = P[i], o = i * 6, h = (W / 2) * (a.w + (b.w - a.w) * smooth(f * 1.75 - (i / N) * 0.75));
      pos[o] = p.x - B.x * h; pos[o + 1] = p.y - B.y * h; pos[o + 2] = p.z - B.z * h; pos[o + 3] = p.x + B.x * h; pos[o + 4] = p.y + B.y * h; pos[o + 5] = p.z + B.z * h;
      nor[o] = nor[o + 3] = n.x; nor[o + 1] = nor[o + 4] = n.y; nor[o + 2] = nor[o + 5] = n.z;
      const u = ((i / N) * cells - flow) / 12, w = i * 4; uv[w] = u; uv[w + 1] = 0; uv[w + 2] = u; uv[w + 3] = 1;
    }
    geo.attributes.position.needsUpdate = geo.attributes.normal.needsUpdate = geo.attributes.uv.needsUpdate = true;
    uHours.value = hoursOn;

    // 3. your ticket: rides over the strip, then lifts off, turns over once and settles
    // 3a. on the ribbon it glides over the others: a little slower over the top, leaning into each bend
    if (k === 0 && !still) {
      ride(along, 0, glideTo);
      along += (dt * (1.55 - 0.17 * glideTo.p.y) * (1 - smooth(f * 2))) / (S[0].cells * 1.34);
      if (along > seenTo) { along = seenFrom; ride(along, 0, glideTo); lean.copy(glideTo.q); } // comes round again, out of sight
      lean.slerp(glideTo.q, 1 - Math.exp(-dt * 7));
    }
    mineAt(k, st, from); mineAt(k + 1, st, to);
    const j = smooth(f * 1.15);
    mine.position.lerpVectors(from.p, to.p, j); mine.position.z += Math.sin(j * Math.PI) * 1.4; mine.position.y += Math.sin(j * Math.PI) * 0.5;
    mine.quaternion.slerpQuaternions(from.q, to.q, j);
    if (k === 0) mine.quaternion.multiply(spin.setFromAxisAngle(YAX, j * TAU));
    mine.scale.setScalar(Math.max(0.001, from.s + (to.s - from.s) * j));

    // 4. the clock
    const show = smooth(1 - Math.abs(st.p - 2) * 3.2);
    hand.visible = show > 0.01; hand.scale.setScalar(Math.max(0.001, show));
    hour.setRotationFromAxisAngle(UP, -(st.hour / 12) * TAU); minute.setRotationFromAxisAngle(UP, -st.hour * TAU);

    const up3 = smooth((st.p - 2.62) * 3); // the sign drops in once the doorway stands
    sign.visible = up3 > 0.01; sign.scale.setScalar(Math.max(0.001, up3)); sign.position.y = 2.3 + (1 - up3) * 0.7;

    // 5. place it all
    const A = POSE[k], Bp = POSE[k + 1], mix = (x: number, y: number) => x + (y - x) * e;
    if (!drag) { yaw = Math.max(-0.85, Math.min(0.85, yaw + vy * dt)); vy *= Math.exp(-dt * 2.6); yaw *= Math.exp(-dt * 0.9); pitch *= Math.exp(-dt * 1.1); }
    world.rotation.set(mix(A.pitch, Bp.pitch) + pitch - ly * 0.07, mix(A.yaw, Bp.yaw) + yaw + lx * 0.12, 0);
    const seen = 7.56 * wide; // width of the view, in scene units
    if (phone) {
      // words above, shape below: centre each scene's subject and shrink it to fit
      const mid = [2.6, 3.0, 0, 0], fit = [0.6, 0.62, 0.62, 0.64].map((s) => Math.min(s, (seen * 0.94) / 6.2));
      const s = mix(fit[k], fit[k + 1]); world.scale.setScalar(s);
      world.position.set(-mix(mid[k], mid[k + 1]) * s, mix(-1.75, -1.75), 0);
    } else {
      const s = mix(A.s, Bp.s) * Math.min(1, wide / 1.5); world.scale.setScalar(s);
      world.position.set(mix(A.x, Bp.x) * Math.min(1.12, wide / 1.6), mix(A.y, Bp.y), 0);
    }
    if (!still) world.position.y += Math.sin(clock * 0.9) * 0.06 * (1 - smooth((st.p - 1.5) * 2.5)); // the paper floats as one piece
    sky.intensity = mix([1.9, 1.9, 1.5, 1.9][k], [1.9, 1.9, 1.5, 1.9][k + 1]);
    if (still || tick++ % 2 === 0) gl.shadowMap.needsUpdate = true;
    gl.render(scene, cam);
  }

  const resize = () => {
    const w = canvas.clientWidth; H = canvas.clientHeight; wide = w / H;
    gl.setPixelRatio(Math.min(devicePixelRatio || 1, w < 700 ? Math.min(quality, 1.75) : quality)); gl.setSize(w, H, false);
    cam.aspect = wide; cam.updateProjectionMatrix();
    // the stretch of strip that is on screen in the first scene
    const half = 3.78 * wide, near = wide < 1.25, k0 = near ? Math.min(0.6, (7.56 * wide * 0.94) / 6.2) : Math.min(1, wide / 1.5), mid0 = near ? 2.6 : 0, on0 = S[0].at.map((p) => Math.abs((p.x - mid0) * k0) < half + 0.8);
    seenFrom = on0.indexOf(true) / N; seenTo = on0.lastIndexOf(true) / N;
    if (still) draw(0);
  };
  const loop = (now: number) => {
    if (dead) return;
    raf = requestAnimationFrame(loop);
    const dt = Math.min(0.05, (now - last) / 1000 || 0); last = now;
    if (!on) return;
    if (clock > 2 && quality > 1) { slow = dt > 0.024 ? slow + 1 : Math.max(0, slow - 1); if (slow > 45) { quality = quality > 1.5 ? 1.5 : 1; slow = 0; resize(); } }
    draw(dt);
  };

  /* ── hands on ── */
  const locate = (e: PointerEvent) => {
    const r = canvas.getBoundingClientRect(); ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2);
    ray.setFromCamera(ndc, cam); const w = ray.ray.intersectPlane(hitPlane, V(0, 0)); if (w) world.worldToLocal(w); return w;
  };
  const move = (e: PointerEvent) => {
    if (e.pointerType === "mouse") { const w = locate(e); lx = ndc.x; ly = ndc.y; if (w) { if (pokeTo.x > 50) poke.copy(w); pokeTo.copy(w); } }
    if (drag && drag.id === e.pointerId) { const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.moved += Math.abs(dx) + Math.abs(dy); yaw = Math.max(-0.85, Math.min(0.85, yaw + dx * 0.005)); vy = dx * 0.12; if (e.pointerType === "mouse") pitch = Math.max(-0.7, Math.min(0.7, pitch + dy * 0.004)); drag.x = e.clientX; drag.y = e.clientY; }
  };
  const down = (e: PointerEvent) => { drag = { x: e.clientX, y: e.clientY, id: e.pointerId, moved: 0 }; vy = 0; canvas.setPointerCapture(e.pointerId); };
  const up = (e: PointerEvent) => {
    // a tap sends a ripple along the paper from where you touched it
    if (drag && drag.moved < 8) { const w = locate(e); if (w) { let best = 0, d = 1e9; P.forEach((p, i) => { const q = (p.x - w.x) ** 2 + (p.y - w.y) ** 2; if (q < d) { d = q; best = i; } }); pulses.push({ at: best / N, t0: clock }); } }
    drag = null;
  };
  const cancel = () => { drag = null; };
  const leave = () => { pokeTo.set(99, 99, 0); poke.set(99, 99, 0); lx = ly = 0; };
  const host = canvas.parentElement!;
  const ro = new ResizeObserver(resize); ro.observe(canvas);
  const io = new IntersectionObserver(([e]) => (on = e.isIntersecting)); io.observe(canvas);
  if (!still) {
    host.addEventListener("pointermove", move); host.addEventListener("pointerleave", leave);
    canvas.addEventListener("pointerdown", down); canvas.addEventListener("pointerup", up); canvas.addEventListener("pointercancel", cancel);
    raf = requestAnimationFrame(loop);
  }
  resize();
  return () => {
    dead = true; cancelAnimationFrame(raf); ro.disconnect(); io.disconnect();
    host.removeEventListener("pointermove", move); host.removeEventListener("pointerleave", leave);
    canvas.removeEventListener("pointerdown", down); canvas.removeEventListener("pointerup", up); canvas.removeEventListener("pointercancel", cancel);
    geo.dispose(); slab.dispose(); tex.dispose(); cardTex.dispose(); plateTex.dispose(); paper.dispose(); gl.dispose();
  };
}
