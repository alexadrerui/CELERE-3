// mesh generators: ground, podium, crystals, bridges, terrain
// normals at both ends of each profile segment, averaged unless the corner is sharper than `crease`; solid on the right
const profNormals = (prof, crease = 50) => {
  const cr = cos(crease * DEG), n = prof.length, sn = [], out = [];
  for (let i = 0; i < n - 1; i++) { const a = prof[i + 1][0] - prof[i][0], b = prof[i + 1][1] - prof[i][1], l = hypot(a, b) || 1; sn.push([-b / l, a / l, l]); }
  for (let i = 0; i < n - 1; i++) {
    const e = (k) => { const a = sn[i], b = sn[k]; if (!b || !b[2] || a[0] * b[0] + a[1] * b[1] < cr) return a; const x = a[0] + b[0], y = a[1] + b[1], l = hypot(x, y) || 1; return [x / l, y / l]; };
    out.push([e(i - 1), e(i + 1)]);
  }
  return out;
};

// city ground: rings of land, quay walls, canal floors
// one cross-section from podium to outer shelf, swept around; walls take their boundary curve's normal
const NT = 1440; // steps around the circle
const FLOOR_Y = { moat: 3.2, mid: 3.0, ch: 4.6, out: 2.8 };
// Low: a third of the steps and no coping bevels (30k triangles, not 160k), except near the river mouth
function meshCityGround() {
  const mb = new MB(1 << 17), low = LV > 1;
  // bank on the `land` side (+1 out, -1 in) of radius R
  const bank = (R, land, fy) => {
    const p = low ? [[0, fy, M.QUAY], [0, 10, M.TRIM], [-0.07, 10.3, M.TRIM], [0.66, 10.3, M.TRIM], [0.66, 10, M.GROUND]]
      : [[0, fy, M.QUAY], [0, 9.98, M.TRIM], [-0.07, 10.03, M.TRIM], [-0.07, 10.26, M.TRIM], [-0.03, 10.3, M.TRIM], [0.62, 10.3, M.TRIM], [0.66, 10.26, M.TRIM], [0.66, 10, M.GROUND]];
    return (land > 0 ? p : p.reverse().map((q, i, a) => [q[0], q[1], i < a.length - 1 ? a[i + 1][2] : M.GROUND])).map((q) => [R + q[0] * land, q[1], q[2]]);
  };
  const names = ['moat', 'civ', 'mid', 'chi', 'cho', 'gar', 'out'];
  let prev = null;
  for (let j = 0; j <= NT; j++) {
    const t = j / NT * TAU, c = cos(t), s = sin(t);
    if (low && j % 3 && abs(angd(t, RIV_MOUTH.t)) * RIV_MOUTH.r > RIV_GAP + 12) continue;
    const R = names.map((k) => RB[k](t)), dR = names.map((k) => (RB[k](t + 1e-3) - RB[k](t - 1e-3)) / 2e-3);
    // boundary normals, pointing outwards
    const bn = R.map((r, k) => { const tx = dR[k] * c - r * s, tz = dR[k] * s + r * c, l = hypot(tx, tz); return [tz / l, -tx / l]; });
    const prof = [], own = []; // which boundary a point's normal follows (-1 = up)
    const add = (pts, k) => { for (const p of pts) { prof.push(p); own.push(k); } };
    add([[85, FLOOR_Y.moat, M.FLOOR]], -1);
    add(bank(R[0], 1, FLOOR_Y.moat), 0); add(bank(R[1], -1, FLOOR_Y.mid), 1); prof[prof.length - 1][2] = M.FLOOR;
    add(bank(R[2], 1, FLOOR_Y.mid), 2); add(bank(R[3], -1, FLOOR_Y.ch), 3); prof[prof.length - 1][2] = M.FLOOR;
    add(bank(R[4], 1, FLOOR_Y.ch), 4); add(bank(R[5], -1, FLOOR_Y.out), 5); prof[prof.length - 1][2] = M.FLOOR;
    // at the river mouth the outer quay is open: the canal floor runs into the river bed (the quay bridges it, city.js)
    const gap = abs(angd(t, RIV_MOUTH.t)) * RIV_MOUTH.r < RIV_GAP, wall = bank(R[6], 1, FLOOR_Y.out);
    add(gap ? wall.map((q, i) => [R[6] + 0.66 * i / (wall.length - 1), FLOOR_Y.out, M.FLOOR]) : wall, 6);
    const pn = profNormals(prof), ring = [];
    for (let i = 0; i < prof.length - 1; i++) {
      const a = prof[i], b = prof[i + 1];
      mb.mat = a[2]; mb.ea = 0;
      const V = (p, n, k) => {
        const hn = k < 0 ? [c, s] : bn[k];
        // baked occlusion in the corner at each wall's foot
        const ao = a[2] === M.QUAY ? 0.62 + 0.38 * sstep(3, 7.5, p[1]) : a[2] === M.FLOOR ? 0.8 : 1;
        return mb.v(p[0] * c, p[1], p[0] * s, n[0] * hn[0], n[1], n[0] * hn[1], ao);
      };
      ring.push(V(a, pn[i][0], own[i]), V(b, pn[i][1], own[i + 1] < 0 ? own[i] : own[i + 1]));
    }
    if (prev) for (let i = 0; i < ring.length; i += 2) if (hypot(prof[i / 2][0] - prof[i / 2 + 1][0], prof[i / 2][1] - prof[i / 2 + 1][1]) > 1e-4) mb.quad(prev[i], ring[i], ring[i + 1], prev[i + 1]);
    prev = ring;
  }
  return mb.build();
}

// sanctuary podium
// three marble tiers with a ring pool, a drum for the lotus and six stairways along the spokes; light-liquid
// wells over a slot at each tier edge
const POOL = [21, 43.5], STAIR = { r0: 92, y0: 14, r1: 58, y1: 40, hw: 6 };
const stairY = (r) => mix(STAIR.y0, STAIR.y1, clamp((STAIR.r0 - r) / (STAIR.r0 - STAIR.r1), 0, 1));
function meshPodium() {
  const mb = new MB(1 << 16);
  // tier edge from outside going up: face, lip, slot, kerb, walkway
  const edge = (R, y0, y1) => [[R, y0, M.MARBLE], [R, y1 - 0.3, M.TRIM], [R - 0.05, y1 - 0.2, M.TRIM], [R - 0.2, y1 - 0.15, M.TRIM], [R - 0.25, y1 - 0.5, M.TRIM], [R - 1.0, y1 - 0.5, M.TRIM], [R - 1.0, y1 + 0.42, M.TRIM], [R - 1.04, y1 + 0.46, M.TRIM], [R - 1.36, y1 + 0.46, M.TRIM], [R - 1.4, y1 + 0.42, M.TRIM], [R - 1.4, y1, M.PAVE]];
  const trough = (R, y) => [[R + 2.4, y, M.TRIM], [R + 2.4, y - 0.45, M.TRIM], [R, y - 0.45, M.MARBLE]];
  // plaza, pool, drum (no cuts)
  const inner = [[56.6, 40, M.PAVE], [44.2, 40, M.TRIM], [44.2, 40.32, M.TRIM], [44.16, 40.36, M.TRIM], [43.54, 40.36, M.TRIM], [43.5, 40.32, M.TRIM], [43.5, 39.2, M.FLOOR], [21, 39.2, M.MARBLE],
    [21, 41.9, M.TRIM], [20.95, 42, M.TRIM], [20.8, 42.05, M.TRIM], [20.75, 41.7, M.TRIM], [20.1, 41.7, M.TRIM], [20.1, 42.2, M.PAVE], [15.5, 42.2, M.MARBLE],
    [15.5, 44.3, M.TRIM], [15.45, 44.4, M.TRIM], [15.3, 44.45, M.TRIM], [15.25, 44.1, M.TRIM], [14.6, 44.1, M.TRIM], [14.6, 44.6, M.PAVE], [9.6, 44.6, M.GOLD], [9.6, 45.3, M.GOLD], [9.5, 45.4, M.GOLD], [8.3, 45.4, M.GOLD], [8.3, 44.4, M.GOLD]];
  mb.lathe(inner, { seg: 144, ao: (r, y) => (y < 39.9 ? 0.75 : 1) });
  // one sixth of the tiers between two stairways, copied around
  const sec = new MB(1 << 14), hw = STAIR.hw, cut = (r) => asin(min(hw / r, 1));
  const tiers = [[85, 3.2, M.QUAY], ...edge(85, 3.2, 20).slice(1), [72.9, 20, M.TRIM], ...trough(70.5, 20), ...edge(70.5, 19.55, 30).slice(1), [60.4, 30, M.TRIM], ...trough(58, 30), ...edge(58, 29.55, 40).slice(1), [56.6, 40, M.PAVE]];
  sec.lathe(tiers, { seg: 40, a0: (r) => cut(r), a1: (r) => PI / 3 - cut(r), ao: (r, y) => (r > 84.9 ? 0.62 + 0.38 * sstep(3, 7.5, y) : 1) });
  // stairway cut walls, on planes parallel to the spoke
  for (const sd of [0, 1]) {
    const ax = sd ? PI / 3 : 0, dx = cos(ax), dz = sin(ax), lx = sd ? sin(ax) : -sin(ax), lz = sd ? -cos(ax) : cos(ax); // l: from the axis towards this sector
    sec.mat = M.MARBLE;
    for (let i = 0; i < tiers.length - 1; i++) {
      const a = tiers[i], b = tiers[i + 1]; if (abs(a[0] - b[0]) < 1e-4) continue;
      const P = (r, y) => { const u = sqrt(r * r - hw * hw); return sec.v(dx * u + lx * hw, y, dz * u + lz * hw, -lx, 0, -lz, 0.8); };
      sec.quad(P(a[0], a[1]), P(b[0], b[1]), P(b[0], 2), P(a[0], 2));
    }
  }
  const secM = sec.build();
  for (let k = 0; k < 6; k++) mb.add(secM, 0, 0, 0, -(SPOKES[k]));
  return mb.build();
}
// a stairway along +x, origin STAIR_C. lod 1 is a plain ramp (sub-pixel steps only shimmer), lined by the material
const STAIR_C = [75, 27];
function meshPodiumStair(lod) {
  const st = new MB(1 << 13), hw = STAIR.hw, n = round((STAIR.y1 - STAIR.y0) / 0.18), tread = (STAIR.r0 - STAIR.r1) / n;
  st.fr = [-STAIR_C[0], -STAIR_C[1], 0, 1, 0, 1];
  st.mat = M.STEP;
  if (lod) { st.eb = 255; st.quad(st.v(STAIR.r0, STAIR.y0, -hw, 0, 1, 0, 0.85), st.v(STAIR.r0, STAIR.y0, hw, 0, 1, 0, 0.85), st.v(STAIR.r1, STAIR.y1, hw, 0, 1, 0, 0.85), st.v(STAIR.r1, STAIR.y1, -hw, 0, 1, 0, 0.85)); st.eb = 0; }
  else for (let i = 0; i < n; i++) {
    const r = STAIR.r0 - i * tread, y = STAIR.y0 + i * 0.18;
    st.quad(st.v(r, y, -hw, 1, 0, 0, 0.7), st.v(r, y, hw, 1, 0, 0, 0.7), st.v(r, y + 0.18, hw, 1, 0, 0, 1), st.v(r, y + 0.18, -hw, 1, 0, 0, 1));
    st.quad(st.v(r, y + 0.18, -hw, 0, 1, 0, 1), st.v(r, y + 0.18, hw, 0, 1, 0, 1), st.v(r - tread, y + 0.18, hw, 0, 1, 0, 0.75), st.v(r - tread, y + 0.18, -hw, 0, 1, 0, 0.75));
  }
  // top landing, and the stair block's foot in the moat
  st.mat = M.PAVE; st.quad(st.v(STAIR.r1, 40, -hw, 0, 1, 0), st.v(STAIR.r1, 40, hw, 0, 1, 0), st.v(56.5, 40, hw, 0, 1, 0), st.v(56.5, 40, -hw, 0, 1, 0));
  st.mat = M.QUAY; st.quad(st.v(STAIR.r0, STAIR.y0, -hw - 0.6, 1, 0, 0), st.v(STAIR.r0, STAIR.y0, hw + 0.6, 1, 0, 0), st.v(STAIR.r0, 3, hw + 0.6, 1, 0, 0, 0.6), st.v(STAIR.r0, 3, -hw - 0.6, 1, 0, 0, 0.6));
  for (const sg of [-1, 1]) {
    // stair block side and sloping cheek wall
    const z0 = sg * (hw - 0.03), z1 = sg * (hw + 0.6), y = (r) => stairY(r) + 0.95, S = lod ? 6 : 24;
    st.mat = M.TRIM; { const r = STAIR.r0, t = y(r); st.poly([[r, t - 1.2, z0], [r, t - 1.2, z1], [r, t, z1], [r, t + 0.06, z1 - sg * 0.05], [r, t + 0.06, z0 + sg * 0.05], [r, t, z0]], [1, 0, 0]); } // its foot
    for (let k = 0; k < S; k++) {
      const ra = mix(STAIR.r0, STAIR.r1 - 1, k / S), rb = mix(STAIR.r0, STAIR.r1 - 1, (k + 1) / S), ya = y(ra), yb = y(rb), sl = 0.63;
      st.mat = M.MARBLE;
      st.quad(st.v(ra, ya, z1, 0, 0, sg), st.v(rb, yb, z1, 0, 0, sg), st.v(rb, 2, z1, 0, 0, sg, 0.6), st.v(ra, 2, z1, 0, 0, sg, 0.6));
      st.quad(st.v(ra, ya, z0, 0, 0, -sg), st.v(rb, yb, z0, 0, 0, -sg), st.v(rb, yb - 1.2, z0, 0, 0, -sg, 0.6), st.v(ra, ya - 1.2, z0, 0, 0, -sg, 0.6));
      st.mat = M.TRIM;
      st.quad(st.v(ra, ya + 0.06, z0 + sg * 0.05, -sl * 0.5, 0.8, -sg * 0.4), st.v(rb, yb + 0.06, z0 + sg * 0.05, -sl * 0.5, 0.8, -sg * 0.4), st.v(rb, yb + 0.06, z1 - sg * 0.05, -sl * 0.5, 0.8, sg * 0.4), st.v(ra, ya + 0.06, z1 - sg * 0.05, -sl * 0.5, 0.8, sg * 0.4));
      st.quad(st.v(ra, ya + 0.06, z0 + sg * 0.05, -sl * 0.5, 0.8, -sg * 0.4), st.v(rb, yb + 0.06, z0 + sg * 0.05, -sl * 0.5, 0.8, -sg * 0.4), st.v(rb, yb, z0, 0, 0.2, -sg), st.v(ra, ya, z0, 0, 0.2, -sg));
      st.quad(st.v(ra, ya + 0.06, z1 - sg * 0.05, -sl * 0.5, 0.8, sg * 0.4), st.v(rb, yb + 0.06, z1 - sg * 0.05, -sl * 0.5, 0.8, sg * 0.4), st.v(rb, yb, z1, 0, 0.2, sg), st.v(ra, ya, z1, 0, 0.2, sg));
    }
  }
  return st.build();
}

// crystals
const PETAL_W = (t) => 0.3 * pow(sin(PI * pow(t, 0.62)), 0.75) * (1 - 0.2 * t); // half width along a petal
// lotus petal: pointed crystal leaf along +y, unit length, faceted both sides, slightly cupped
// carved sandstone petal: a smooth, thick lens in section, cupped, unit length along +y; darker towards its foot,
// where the petals crowd
function meshPetal() {
  const mb = new MB(1024), S = 16, A = 14; mb.ea = WEATHERED; const bend = (t) => -0.22 * t * t, th = (t) => 0.055 * pow(sin(PI * pow(t, 0.6)), 0.8) + 0.004, ring = [];
  for (let i = 0; i <= S; i++) {
    const t = i / S, w = PETAL_W(t) + 0.004, d = th(t), row = [];
    for (let j = 0; j <= A; j++) { const a = j / A * TAU, c = cos(a), s = sin(a); row.push(mb.v(c * w, t, bend(t) - 0.02 * sin(PI * t) * (1 - abs(s)) + s * d, c * d, 0.15 * (1 - t), s * w, 0.5 + 0.5 * sstep(0.05, 0.55, t))); }
    ring.push(row);
  }
  for (let i = 0; i < S; i++) for (let j = 0; j < A; j++) mb.quad(ring[i][j], ring[i][j + 1], ring[i + 1][j + 1], ring[i + 1][j]);
  return mb.build();
}
// pale-gold rim along a petal's edge
function meshPetalRim() {
  const mb = new MB(512), S = 18, edge = PETAL_W, bend = (t) => -0.22 * t * t;
  mb.mat = M.GOLD;
  for (const sd of [1, -1]) { const pts = []; for (let i = 0; i <= S; i++) { const t = i / S; pts.push([sd * edge(t), t, bend(t) - 0.02 * sin(PI * t), 0.0045]); } mb.tube(pts, 4, false); }
  return mb.build();
}
// tower trim: plinth, gold spiral band and cage over the point (the shaft is a crystal mesh)
const TOWER = { h: 78, r0: 3.3, r1: 2.75, tip: 9 };
// east first
const TOWER_HS = [80, 88, 72, 80, 72, 88];
const towerR = (y) => (y < TOWER.h - TOWER.tip ? mix(TOWER.r0, TOWER.r1, y / (TOWER.h - TOWER.tip)) : TOWER.r1 * (TOWER.h - y) / TOWER.tip);
function meshTowerTrim() {
  const mb = new MB(1 << 13);
  // round stepped island in the bay
  mb.lathe([[10.5, FLOOR_Y.mid - 0.2, M.QUAY], [10.5, 7.6, M.TRIM], [10.42, 7.7, M.TRIM], [9.3, 7.7, M.QUAY], [9.3, 9.2, M.TRIM], [9.22, 9.3, M.TRIM], [7.6, 9.3, M.MARBLE], [7.6, 11.2, M.TRIM], [7.5, 11.3, M.PAVE], [5.2, 11.3, M.TRIM], [5.2, 12.1, M.TRIM], [5.1, 12.2, M.TRIM], [4.3, 12.2, M.GOLD], [4.3, 12.7, M.GOLD], [4.2, 12.8, M.GOLD], [3.2, 12.8, M.GOLD]], { seg: 40, ao: (r, y) => (y < 8 ? 0.62 + 0.38 * sstep(3, 7.5, y) : 1) });
  return mb.build();
}
// the great obelisk on the lotus drum: height and half width at its foot
const OBELISK = { h: 92, b: 5.2 };

// balustrade: marble posts, and panels: a crystal slab between two rails (they reach into the posts, so that a leaning one
// leaves no gap)
const BAL = 2.6; // module length
function meshBalPost(lod) {
  const mb = new MB(512); mb.mat = M.TRIM; const b = lod ? 0 : 0.035;
  mb.box(-0.24, 0, -0.24, 0.24, 1.12, 0.24, b, false); mb.box(-0.3, 1.12, -0.3, 0.3, 1.24, 0.3, b * 0.8);
  if (!lod) { mb.box(-0.2, 1.24, -0.2, 0.2, 1.36, 0.2, 0.05); mb.box(-0.28, 0, -0.28, 0.28, 0.16, 0.28, 0.03, false); }
  return mb.build();
}
// lozenge facets across a thin crystal slab
function meshBalPanel(lod) {
  const mb = new MB(512), b = lod ? 0 : 0.035, x0 = 0.26, x1 = BAL - 0.26, y0 = 0.22, y1 = 0.9, n = lod ? 1 : 4, w = (x1 - x0) / n;
  mb.eb = 28; mb.ea = 1; // slab, 0.11 m thick
  for (const f of [1, -1]) for (let k = 0; k < n; k++) {
    const a = x0 + k * w, c = [a + w / 2, (y0 + y1) / 2, f * 0.055], cs = [[a, y0, f * 0.012], [a + w, y0, f * 0.012], [a + w, y1, f * 0.012], [a, y1, f * 0.012]];
    for (let e = 0; e < 4; e++) { const p = cs[e], q = cs[(e + 1) % 4]; let nn = vnorm(vcross([q[0] - p[0], q[1] - p[1], q[2] - p[2]], [c[0] - p[0], c[1] - p[1], c[2] - p[2]])); if (nn[2] * f < 0) nn = nn.map((v) => -v); mb.tri(mb.v(p[0], p[1], p[2], nn[0], nn[1], nn[2]), mb.v(q[0], q[1], q[2], nn[0], nn[1], nn[2]), mb.v(c[0], c[1], c[2], nn[0], nn[1], nn[2])); }
  }
  mb.ea = mb.eb = 0; mb.mat = M.TRIM;
  mb.box(0.18, 0.95, -0.09, BAL - 0.18, 1.06, 0.09, b * 0.7); mb.box(0.18, 0.06, -0.08, BAL - 0.18, 0.17, 0.08, b * 0.7);
  if (!lod) { mb.mat = M.GOLD; mb.box(0.24, 0.9, -0.03, BAL - 0.18, 0.95, 0.03, 0.01); mb.box(0.24, 0.17, -0.03, BAL - 0.24, 0.215, 0.03, 0.01); }
  return mb.build();
}

// the walk along the outer quay: paving and a low kerb on the grass side, from each avenue's bridge to the next (it ends
// against their slopes) and to the slopes of the quay's bridge over the river mouth
function meshQuayWalk() {
  const mb = new MB(1 << 14), { a, b, y } = QWALK, foot = 5.15;
  const P = [[a, y, 0], [(a + b) / 2, y, 0], [b - 0.3, y, 1], [b - 0.3, y + 0.05, 1], [b - 0.26, y + 0.07, 1], [b - 0.04, y + 0.07, 1], [b, y + 0.04, 1], [b, LAND - 0.25, 1]], pn = profNormals(P);
  // ends: [angle, sideways distance at a point `o` out from the bank]
  const slope = (o) => mix(6.35, foot, clamp((o - 0.68) / 3.2, 0, 1)), cuts = SPOKES.map((t) => [t, slope]); cuts.push([RIV_MOUTH.t, () => MOUTH.end + 3.1]);
  for (const c of cuts) c[0] = (c[0] + TAU * 2) % TAU; cuts.sort((p, q) => p[0] - q[0]);
  for (let k = 0; k < cuts.length; k++) {
    const [t0, l0] = cuts[k], [t1, l1] = cuts[(k + 1) % cuts.length], T1 = t1 > t0 ? t1 : t1 + TAU, n = ceil((T1 - t0) * 420 / (LV > 1 ? 8 : 3.5));
    let prev = null;
    for (let i = 0; i <= n; i++) {
      const V = (q, N) => {
        const e = (t, l, sg) => { let u = t; for (let m = 0; m < 4; m++) u = t + sg * asin(l(q[0]) / (RB.out(u) + q[0])); return u; };
        const t = mix(e(t0, l0, 1), e(T1, l1, -1), i / n), r = RB.out(t) + q[0], d = (RB.out(t + 1e-3) - RB.out(t - 1e-3)) / 2e-3 / r, h = hypot(1, d), c = cos(t), s = sin(t);
        return mb.v(r * c, q[1], r * s, N[0] * (c + d * s) / h, N[1], N[0] * (s - d * c) / h);
      };
      const ring = []; for (let j = 0; j < P.length - 1; j++) { mb.mat = P[j][2] ? M.TRIM : M.PAVE; ring.push(V(P[j], pn[j][0]), V(P[j + 1], pn[j][1])); }
      if (prev) for (let j = 0; j < ring.length; j += 2) mb.quad(prev[j], ring[j], ring[j + 1], prev[j + 1]);
      prev = ring;
    }
  }
  return mb.build();
}

// kerbs along lines of [x, y, z] (y: the ground), relative to c
function meshKerb(lines, c) {
  const mb = new MB(1 << 12), w = KERB.w, P = [[-w, -0.45], [-w, 0.09], [-w + 0.05, 0.13], [w - 0.05, 0.13], [w, 0.09], [w, -0.45]], pn = profNormals(P); mb.mat = M.TRIM;
  for (const l of lines) {
    let prev = null;
    l.forEach((p, i) => {
      const a = l[max(i - 1, 0)], b = l[min(i + 1, l.length - 1)], L = hypot(b[0] - a[0], b[2] - a[2]), nx = -(b[2] - a[2]) / L, nz = (b[0] - a[0]) / L, ring = [];
      const V = (q, n) => mb.v(p[0] + nx * q[0] - c[0], p[1] + q[1] - c[1], p[2] + nz * q[0] - c[2], nx * n[0], n[1], nz * n[0]);
      for (let j = 0; j < P.length - 1; j++) ring.push(V(P[j], pn[j][0]), V(P[j + 1], pn[j][1]));
      if (prev) for (let j = 0; j < ring.length; j += 2) mb.quad(prev[j], ring[j], ring[j + 1], prev[j + 1]);
      if (!i || i === l.length - 1) { const s = i ? 1 : -1, N = [nz * s, 0, -nx * s]; mb.poly(P.map((q) => [p[0] + nx * q[0] - c[0], p[1] + q[1] - c[1], p[2] + nz * q[0] - c[2]]), N); }
      prev = ring;
    });
  }
  return mb.build();
}

// bridges
// marble deck (x0, z0) -> (x1, z1) over `arches`, heights ya -> yb with a hump, half width hw, piers to `floor`.
// e0, e1 (v): how far each end reaches along the deck at v across it, so that it follows a bank it meets at an angle
function bridge(mb, x0, z0, x1, z1, hw, ya, yb, hump, arches, floor, sea = 0, e0 = () => 0, e1 = e0, water = WATER) {
  const L = hypot(x1 - x0, z1 - z0), ux = (x1 - x0) / L, uz = (z1 - z0) / L, vx = -uz, vz = ux;
  const top = (u) => mix(ya, yb, u / L) + hump * sin(PI * u / L), pier = min(1.5, L * 0.06), span = (L - pier * (arches + 1)) / arches, wl = sea ? 0 : water;
  const spring = wl + 0.5;
  // lower outline (u, y): piers to the floor, half-ellipse arches up to just under the deck
  const low = [[0, floor]];
  for (let k = 0; k < arches; k++) {
    const a = pier + k * (span + pier), cx = a + span / 2, rise = min(top(cx) - 0.75 - spring, span * 0.5);
    low.push([a, floor], [a, spring]);
    for (let i = 1; i < 14; i++) { const an = PI * (1 - i / 14); low.push([cx + cos(an) * span / 2, spring + sin(an) * rise]); }
    low.push([a + span, spring], [a + span, floor]);
  }
  low.push([L, floor]);
  const at = (u, v) => { const w = u + mix(e0(v), e1(v), u / L); return [x0 + ux * w + vx * v, z0 + uz * w + vz * v]; };
  const P = (u, v, y, nx, ny, nz, ao) => mb.v(at(u, v)[0], y, at(u, v)[1], ux * nx + vx * nz, ny, uz * nx + vz * nz, ao);
  const ln = profNormals(low.map((p) => [p[0], -p[1]]), 40);
  for (let i = 0; i < low.length - 1; i++) {
    const a = low[i], b = low[i + 1], n0 = ln[i][0], n1 = ln[i][1];
    mb.mat = M.QUAY; mb.ea = sea ? 255 : 0;
    if (hypot(a[0] - b[0], a[1] - b[1]) > 1e-4 && (a[1] > floor + 0.01 || b[1] > floor + 0.01)) mb.quad(P(a[0], -hw, a[1], n0[0], -n0[1], 0, 0.5), P(a[0], hw, a[1], n0[0], -n0[1], 0, 0.5), P(b[0], hw, b[1], n1[0], -n1[1], 0, 0.5), P(b[0], -hw, b[1], n1[0], -n1[1], 0, 0.5));
    if (abs(a[0] - b[0]) > 1e-4) for (const sd of [-1, 1]) mb.quad(P(a[0], sd * hw, a[1], 0, 0, sd, 0.85), P(b[0], sd * hw, b[1], 0, 0, sd, 0.85), P(b[0], sd * hw, top(b[0]) - 0.34, 0, 0, sd, 0.95), P(a[0], sd * hw, top(a[0]) - 0.34, 0, 0, sd, 0.95));
  }
  mb.ea = 0;
  // deck and its moulded edge: a kerb for the balustrade, a fascia below
  const S = max(8, round(L / 2.5)), EDGE = [[-0.5, 0], [-0.5, 0.3], [-0.46, 0.34], [0.08, 0.34], [0.12, 0.3], [0.12, -0.02], [0.06, -0.1], [0, -0.34]], EN = profNormals(EDGE);
  for (let i = 0; i < S; i++) {
    const a = L * i / S, b = L * (i + 1) / S, ta = top(a), tb = top(b);
    mb.mat = M.PAVE; for (let k = 0; k < 4; k++) { const v = (hw - 0.5) * (k / 2 - 1), w = (hw - 0.5) * ((k + 1) / 2 - 1); mb.quad(P(a, v, ta, 0, 1, 0), P(a, w, ta, 0, 1, 0), P(b, w, tb, 0, 1, 0), P(b, v, tb, 0, 1, 0)); }
    mb.mat = M.TRIM;
    for (const sd of [-1, 1]) for (let k = 0; k < EDGE.length - 1; k++) {
      const p = EDGE[k], q = EDGE[k + 1], n0 = EN[k][0], n1 = EN[k][1];
      mb.quad(P(a, sd * (hw + p[0]), ta + p[1], 0, n0[1], sd * n0[0]), P(b, sd * (hw + p[0]), tb + p[1], 0, n0[1], sd * n0[0]), P(b, sd * (hw + q[0]), tb + q[1], 0, n1[1], sd * n1[0]), P(a, sd * (hw + q[0]), ta + q[1], 0, n1[1], sd * n1[0]));
    }
  }
  return { L, ux, uz, vx, vz, top, at };
}
// where a deck meets the bank: a stone block under the last post on each side (the kerb ends in it) and, over the bank's
// coping, a short slope down to the paving at yg. b: what `bridge` returned; end: 0 or 1; run: the slope's length (0: none), narrowing to half width `wide` at its foot
const POST_IN = 0.36;
function bridgeEnd(mb, b, hw, end, yg, run = 3.2, wide = hw - 0.5) {
  const u = end ? b.L : 0, sg = end ? 1 : -1, y = b.top(u);
  mb.mat = M.TRIM;
  for (const sd of [-1, 1]) { const p = b.at(u, sd * (hw - 0.19)), i = POST_IN * sg; mb.fr = [p[0] - b.ux * i, 0, p[1] - b.uz * i, b.ux, -b.uz, 1]; mb.box(-0.43, 9.5, -0.41, 0.43, b.top(u - i) + 0.37, 0.41, 0.04); mb.fr = null; }
  if (!run) return;
  const W = hw - 0.5, n = [b.ux * sg * (y - yg) / run, 1, b.uz * sg * (y - yg) / run], V = (v, out, yy, N, ao) => { const p = b.at(u, v), k = out * run * sg, w = out * v * (wide / W - 1); return mb.v(p[0] + b.ux * k + b.vx * w, yy, p[1] + b.uz * k + b.vz * w, N[0], N[1], N[2], ao); };
  mb.mat = M.PAVE; for (let k = 0; k < 4; k++) { const v = W * (k / 2 - 1), w = W * ((k + 1) / 2 - 1); mb.quad(V(v, 0, y, n), V(w, 0, y, n), V(w, 1, yg, n), V(v, 1, yg, n)); }
  mb.mat = M.TRIM; for (const sd of [-1, 1]) { const N = [b.vx * sd, 0, b.vz * sd]; mb.quad(V(sd * W, 0, y, N), V(sd * W, 1, yg, N), V(sd * W, 1, yg - 0.3, N, 0.7), V(sd * W, 0, yg - 0.3, N, 0.7)); }
}

// terrain: outer shelf, coast, mountains, sea bed
// polar grid from the outer coping to 7 km (~4 m cells at the canal, 9 m to beyond the mountains, then growing),
// cut into 16 sectors x 6 bands [{ mesh, c }] for culling. Vertex params a, b, c: steepness averaged over a few cells
// (per-vertex normals showed the grid on cliffs), river proximity, hollow or crest. heightAt(x, z) is the mesh's own
// height, which anything standing on the land must use (the analytic land is up to a metre off between vertices).
function meshTerrain() {
  const radii = [0]; let step = 3.4;
  while (radii[radii.length - 1] < 6800) { const r = radii[radii.length - 1]; radii.push(r + step); step = r < 3150 ? min(step * 1.013, 9) : step * 1.07; }
  const NR = radii.length, NA = NT, W1 = NA + 1, P = new Float32Array(NR * W1 * 3), N = new Float32Array(NR * W1 * 3), E = new Uint8Array(NR * W1 * 3);
  for (let j = 0; j <= NA; j++) {
    const t = (j % NA) / NA * TAU, c = cos(t), s = sin(t), r0 = RB.out(t) + 0.66;
    for (let i = 0; i < NR; i++) {
      const r = r0 + radii[i], o = (i * W1 + j) * 3, x = r * c, z = r * s, rd = r < 3600 ? riverDist(x, z) : 1e9; P[o] = x; P[o + 2] = z;
      // the first ring is the quay coping's back, except where the river passes under it
      P[o + 1] = i === 0 && rd > RIV_GAP - 0.4 ? LAND : terrainH(x, z); E[o + 1] = 255 * (inDam(x, z) ? damWet(x, z) : 1 - sstep(RIV_SHELF - 5, RIV_SHELF + 6, rd));
    }
  }
  const S = new Float32Array(NR * W1), S2 = new Float32Array(NR * W1), at = (i, j) => clamp(i, 0, NR - 1) * W1 + (j + NA) % NA;
  for (let i = 0; i < NR; i++) for (let j = 0; j <= NA; j++) {
    const o = (i * W1 + j) * 3, a = (min(i + 1, NR - 1) * W1 + j) * 3, b = (max(i - 1, 0) * W1 + j) * 3, c = (i * W1 + (j + 1) % NA) * 3, d = (i * W1 + (j + NA - 1) % NA) * 3;
    const ux = P[a] - P[b], uy = P[a + 1] - P[b + 1], uz = P[a + 2] - P[b + 2], vx = P[c] - P[d], vy = P[c + 1] - P[d + 1], vz = P[c + 2] - P[d + 2];
    N[o] = vy * uz - vz * uy; N[o + 1] = vz * ux - vx * uz; N[o + 2] = vx * uy - vy * ux;
    S[i * W1 + j] = 1 - abs(N[o + 1]) / (hypot(N[o], N[o + 1], N[o + 2]) || 1);
    // hollow or crest: land two cells away on four sides vs here
    E[o + 2] = clamp(128 + ((P[at(i + 2, j) * 3 + 1] + P[at(i - 2, j) * 3 + 1] + P[at(i, j + 2) * 3 + 1] + P[at(i, j - 2) * 3 + 1]) / 4 - P[o + 1]) * 22, 0, 255);
  }
  // steepness, blurred (two passes of a 3x3 box)
  for (const [A, B] of [[S, S2], [S2, S]]) for (let i = 0; i < NR; i++) for (let j = 0; j <= NA; j++) { let s = 0; for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) s += A[at(i + di, j + dj)]; B[i * W1 + j] = s / 9; }
  for (let i = 0; i < NR * W1; i++) E[i * 3] = clamp(S[i] * 400, 0, 255);
  // Medium/Low: chunks from every k-th vertex (Medium 1, 2, 4; Low 2, 4, 8). Things stand at full-mesh heights (trunks
  // start 0.4 m under). By the river a kept vertex takes the lowest height around, so the water is never buried; a skirt
  // runs down and outwards from each edge to hide cracks between levels (outwards so it faces up).
  const hk = (i, j, k) => {
    let y = P[(i * W1 + j % NA) * 3 + 1];
    if (k > 1 && i > 0 && radii[i] < 3600) { let wet = false, lo = y; for (let a = -k + 1; a < k; a++) for (let b = -k + 1; b < k; b++) { const q = at(i + a, j + b) * 3; if (E[q + 1] > 12) wet = true; if (P[q + 1] < lo) lo = P[q + 1]; } if (wet) y = lo; }
    return y;
  };
  const coarse = (i0, i1, j0, j1, c, k) => {
    const is = [], js = []; for (let i = i0; i < i1; i += k) is.push(i); is.push(i1); for (let j = j0; j < j1; j += k) js.push(j); js.push(j1);
    const mb = new MB((is.length + 2) * (js.length + 2)), drop = k * 2.5; mb.mat = M.TERRAIN;
    // di, dj: skirt direction out of the chunk
    const V = (i, j, di = 0, dj = 0) => {
      const o = (i * W1 + j % NA) * 3; let y = hk(i, j, k), x = P[o], z = P[o + 2];
      if (di || dj) { const q = (clamp(i - di, 0, NR - 1) * W1 + (j - dj + NA) % NA) * 3, ox = x - P[q], oz = z - P[q + 2], l = hypot(ox, oz) || 1; x += ox / l * drop; z += oz / l * drop; y -= drop; }
      mb.ea = E[o]; mb.eb = E[o + 1]; mb.ec = E[o + 2];
      return mb.v(x - c[0], y - c[1], z - c[2], N[o], N[o + 1], N[o + 2], 1 - 0.3 * clamp((E[o + 2] - 128) / 90, 0, 1));
    };
    const g = is.map((i) => js.map((j) => V(i, j))), ni = is.length, nj = js.length;
    for (let a = 0; a < ni - 1; a++) for (let b = 0; b < nj - 1; b++) mb.quad(g[a][b], g[a][b + 1], g[a + 1][b + 1], g[a + 1][b]);
    for (const [a, di] of [[0, -1], [ni - 1, 1]]) { if (is[a] === 0) continue; let p = V(is[a], js[0], di, 0); for (let b = 1; b < nj; b++) { const q = V(is[a], js[b], di, 0); mb.quad(g[a][b - 1], g[a][b], q, p); p = q; } }
    for (const [b, dj] of [[0, -1], [nj - 1, 1]]) { let p = V(is[0], js[b], 0, dj); for (let a = 1; a < ni; a++) { const q = V(is[a], js[b], 0, dj); mb.quad(g[a - 1][b], g[a][b], q, p); p = q; } }
    return mb.build();
  };
  const out = [], CA = 16, cuts = [0, 150, 420, 900, 1700, 3200, 1e9].map((d) => { let i = 0; while (i < NR - 1 && radii[i] < d) i++; return i; });
  for (let b = 0; b < cuts.length - 1; b++) for (let k = 0; k < CA; k++) {
    const i0 = cuts[b], i1 = cuts[b + 1], j0 = k * NA / CA, j1 = (k + 1) * NA / CA, nj = j1 - j0 + 1; if (i1 <= i0) continue;
    const co = (((i0 + i1) >> 1) * W1 + ((j0 + j1) >> 1)) * 3, c = [P[co], P[co + 1], P[co + 2]];
    if (LV) { out.push({ lods: (LV > 1 ? [2, 4, 8] : [1, 2, 4]).map((k) => coarse(i0, i1, j0, j1, c, k)), c }); continue; }
    const mb = new MB((i1 - i0 + 1) * nj + 4);
    mb.mat = M.TERRAIN;
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { const o = (i * W1 + j) * 3; mb.ea = E[o]; mb.eb = E[o + 1]; mb.ec = E[o + 2]; mb.v(P[o] - c[0], P[o + 1] - c[1], P[o + 2] - c[2], N[o], N[o + 1], N[o + 2], 1 - 0.3 * clamp((E[o + 2] - 128) / 90, 0, 1)); }
    for (let i = 0; i < i1 - i0; i++) for (let j = 0; j < nj - 1; j++) { const a = i * nj + j; mb.quad(a, a + 1, a + nj + 1, a + nj); }
    out.push({ lods: [mb.build()], c });
  }
  // quads split from the inner lower-angle corner to the outer higher one; no allocation (collision runs it every frame)
  // (nat: before the way to the north avenue was levelled, see gN in city.js)
  const V = (o, nat) => (nat === 3 ? landUnplotted(P[o - 1], P[o + 1]) : nat === 2 ? landUncut(P[o - 1], P[o + 1]) : nat ? landWas(P[o - 1], P[o + 1]) : P[o]);
  const heightAt = (x, z, nat = false) => {
    let t = atan2(z, x); if (t < 0) t += TAU;
    const fj = t / TAU * NA, j = min(floor(fj), NA - 1), a = fj - j, rel = hypot(x, z) - RB.out(t) - 0.66; if (rel <= 0) return LAND;
    let lo = 0, hi = NR - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (radii[m] <= rel) lo = m; else hi = m; }
    const b = clamp((rel - radii[lo]) / (radii[hi] - radii[lo]), 0, 1), o0 = (lo * W1 + j) * 3 + 1, o1 = (hi * W1 + j) * 3 + 1, h00 = V(o0, nat), h01 = V(o0 + 3, nat), h10 = V(o1, nat), h11 = V(o1 + 3, nat);
    return a >= b ? h00 + a * (h01 - h00) + b * (h11 - h01) : h00 + b * (h10 - h00) + a * (h11 - h10);
  };
  // the land as drawn, for collision: the mesh on High/Medium; on Low the finest level (every 2nd vertex, up to a metre or
  // two off), followed triangle by triangle as `coarse` cuts it
  const SJ = NA / CA, drawnK = (x, z, k) => {
    let t = atan2(z, x); if (t < 0) t += TAU;
    const fj = t / TAU * NA, j = min(floor(fj), NA - 1), rel = hypot(x, z) - RB.out(t) - 0.66; if (rel <= 0) return LAND;
    let lo = 0, hi = NR - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (radii[m] <= rel) lo = m; else hi = m; }
    let b = 0; while (b < cuts.length - 2 && cuts[b + 1] <= lo) b++;
    const i0 = cuts[b], i1 = cuts[b + 1], ia = i0 + floor((lo - i0) / k) * k, ib = min(ia + k, i1), j0 = floor(j / SJ) * SJ, ja = j0 + floor((j - j0) / k) * k, jb = min(ja + k, j0 + SJ);
    const a = (fj - ja) / (jb - ja), q = clamp((rel - radii[ia]) / (radii[ib] - radii[ia]), 0, 1), h00 = hk(ia, ja, k), h01 = hk(ia, jb, k), h10 = hk(ib, ja, k), h11 = hk(ib, jb, k);
    return a >= q ? h00 + a * (h01 - h00) + q * (h11 - h01) : h00 + q * (h10 - h00) + a * (h11 - h10);
  };
  // its look at x, z: normal, steepness, wetness, hollow (what is laid on it takes them at its edge: meshQuayBank)
  const lookAt = (x, z) => {
    let t = atan2(z, x); if (t < 0) t += TAU;
    const fj = t / TAU * NA, j = min(floor(fj), NA - 1), a = fj - j, rel = hypot(x, z) - RB.out(t) - 0.66;
    let lo = 0, hi = NR - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (radii[m] <= rel) lo = m; else hi = m; }
    const b = clamp((rel - radii[lo]) / (radii[hi] - radii[lo]), 0, 1), o = (lo * W1 + j) * 3, q = (hi * W1 + j) * 3, f = (A, c) => mix(mix(A[o + c], A[o + 3 + c], a), mix(A[q + c], A[q + 3 + c], a), b);
    return [vnorm([f(N, 0), f(N, 1), f(N, 2)]), f(E, 0), f(E, 1), f(E, 2)];
  };
  return { chunks: out, heightAt, lookAt, drawnAt: LV > 1 ? (x, z) => drawnK(x, z, 2) : heightAt };
}

// water surfaces
// flat ring between two boundaries at height y; param a: 0 canal water, 1 indigo light-liquid, 2 sea
function waterRing(mb, r0, r1, y, kind, n = NT / 2) {
  mb.mat = 0; mb.ea = kind;
  let pa = -1, pb = -1;
  for (let j = 0; j <= n; j++) { const t = (j % n) / n * TAU, c = cos(t), s = sin(t), a = typeof r0 === 'function' ? r0(t) : r0, b = typeof r1 === 'function' ? r1(t) : r1, A = mb.v(a * c, y, a * s, 0, 1, 0), B = mb.v(b * c, y, b * s, 0, 1, 0); if (pa >= 0) mb.quad(pa, A, B, pb); pa = A; pb = B; }
  mb.ea = 0;
}
// open sea: rings out to the horizon that follow the camera (the vertex shader adds its position and the swell), each
// SEA_GROW wider so cells stay near-square. Low: SEAK = 2, a quarter of the triangles.
function meshSea() {
  const mb = new MB(1 << 16); mb.mat = M.SEA; mb.ea = 2;
  const n = 192 / SEAK, c = mb.v(0, 0, 0, 0, 1, 0); let prev = null;
  for (let r = 1.5; r < 95000; r *= SEA_GROW ** SEAK) {
    const ring = []; for (let j = 0; j <= n; j++) { const t = j / n * TAU; ring.push(mb.v(r * cos(t), 0, r * sin(t), 0, 1, 0)); }
    for (let j = 0; j < n; j++) { if (prev) mb.quad(prev[j], prev[j + 1], ring[j + 1], ring[j]); else mb.tri(c, ring[j], ring[j + 1]); }
    prev = ring;
  }
  return mb.build();
}
// light-liquid falls over the podium tiers: sheet, foam, mist in one mesh, drawn in this order (blended, unsorted).
// Param a: 3 sheet, 4 foam, 5 mist. Sheet: b, c = height above the pool and drop below the lip (in 16 m x 255);
// foam and mist: b strength, c 0-1 outwards / upwards.
function meshCascades() {
  const mb = new MB(1 << 14); mb.mat = 0;
  // band between rings of section [r, y, b, c] swept through the sector
  const sweep = (sec, a0, a1, S) => {
    let prev = null;
    for (let i = 0; i <= S; i++) {
      const a = mix(a0, a1, i / S), cx = cos(a), sz = sin(a), ring = sec.map((q, j) => {
        const p0 = sec[max(j - 1, 0)], p1 = sec[min(j + 1, sec.length - 1)], dr = p1[0] - p0[0], dy = p1[1] - p0[1]; // normal across the section, away from the wall
        mb.eb = round(clamp(q[2], 0, 1) * 255); mb.ec = round(clamp(q[3], 0, 1) * 255);
        return mb.v(q[0] * cx, q[1], q[0] * sz, -dy * cx, dr, -dy * sz);
      });
      if (prev) for (let j = 0; j < sec.length - 1; j++) mb.quad(prev[j], ring[j], ring[j + 1], prev[j + 1]);
      prev = ring;
    }
  };
  // R: tier edge, y1: liquid level behind the lip, y0: pool below, pool: its reach from the wall
  const fall = (R, y1, y0, cutHw, pool) => {
    const H = y1 - y0, big = min(1, H / 10), reach = 0.1 + 0.3 * big, mh = 0.5 + 2.9 * big;
    for (let k = 0; k < 6; k++) {
      const c = cutHw ? asin(cutHw / R) + 0.004 : 0, a0 = SPOKES[k] + c, a1 = SPOKES[k] + PI / 3 - c, S = cutHw ? 36 : 12;
      // sheet: over the lip in a short curve, then down, leaning out as it speeds up
      const sec = [[R - 0.24, y1 + 0.02], [R - 0.1, y1 + 0.03], [R, y1 - 0.02], [R + 0.05, y1 - 0.15]];
      for (let j = 1; j <= 6; j++) { const t = j / 6; sec.push([R + 0.05 + reach * sqrt(t), y1 - 0.15 - (H - 0.15) * t]); }
      mb.ea = 3; sweep(sec.map((q) => [q[0], q[1], (q[1] - y0) / 16, (y1 + 0.03 - q[1]) / 16]), a0, a1, S);
      // foam on the pool, outwards from under the sheet
      mb.ea = 4; sweep([0, 0.3, 0.65, 1].map((t) => [R - 0.05 + (reach + pool) * t, y0 + 0.05, big, t]), a0, a1, S);
      // mist: two shells leaning away from the fall's foot
      mb.ea = 5;
      for (const j of [0, 1]) sweep([0, 0.25, 0.6, 1].map((t) => [R + reach * 0.5 + j * 0.45 + (0.8 + j * 0.9) * big * t * (0.6 + 0.4 * t) + 0.25 * t, y0 + 0.03 + mh * (0.75 + 0.25 * j) * t, big, t]), a0, a1, S);
    }
  };
  fall(85.03, 19.84, WATER, STAIR.hw + 0.7, 4.2); fall(70.53, 29.84, 19.9, STAIR.hw, 2.2); fall(58.03, 39.84, 29.9, STAIR.hw, 2.2); fall(21.02, 42.04, 39.95, 0, 1.6); fall(15.52, 44.44, 42.0, 0, 1.6);
  mb.ea = mb.eb = mb.ec = 0;
  return mb.build();
}

// Egypt: obelisks, pyramids, sphinxes, temples
// sandstone (M.MARBLE) drawn with eb = GLYPH shows incised hieroglyphs in columns (fs in sh_scene.js)
const GLYPH = 255, COURSES = 100, WEATHERED = 60, PAINT = 204;
// painted plaster (M.PLASTER, eb = PAINT), the pigment by ea: 0 red ochre, 1 Egyptian blue, 2 yellow ochre, 3 white, 4 black, 5 green
const RED = 0, BLUE = 1, OCHRE = 2, WHITE = 3, BLACK = 4;
const paint = (mb, k) => { mb.mat = M.PLASTER; mb.eb = PAINT; mb.ea = k * 51; };
// a second set of pigments (eb = PAINT2): 0 turquoise, 1 teal-green dyed cloth, 2 madder red cloth, 3 cedar, 4 dark timber,
// 5 reed
const PAINT2 = 216, TURQ = 0, TEAL = 1, MADDER = 2, CEDAR = 3, TIMBER = 4, REED = 5;
const paint2 = (mb, k) => { mb.mat = M.PLASTER; mb.eb = PAINT2; mb.ea = k * 51; };
const unpaint = (mb, m = M.MARBLE) => { mb.mat = m; mb.eb = mb.ea = 0; }; // ea = WEATHERED (eb 0): coarse, pitted, wind-scoured stone // eb = COURSES: big stepped courses of weathered blocks (the pyramids)
// four-sided block battered from half sizes (hx0, hz0) at y0 to (hx1, hz1) at y1 around (cx, cz); flat faces, no bottom
function frustum(mb, cx, cz, hx0, hz0, hx1, hz1, y0, y1, top = true) {
  const S = [[-1, -1], [1, -1], [1, 1], [-1, 1]], P = (k, y, hx, hz) => [cx + S[k][0] * hx, y, cz + S[k][1] * hz];
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4, a0 = P(i, y0, hx0, hz0), b0 = P(j, y0, hx0, hz0), a1 = P(i, y1, hx1, hz1), b1 = P(j, y1, hx1, hz1);
    const ex = b0[0] - a0[0], ez = b0[2] - a0[2], el = hypot(ex, ez), nx = ez / el, nz = -ex / el, inset = abs(nx) > 0.5 ? hx0 - hx1 : hz0 - hz1, n = vnorm([nx * (y1 - y0), inset, nz * (y1 - y0)]);
    const V = (p, ao = 1) => mb.v(p[0], p[1], p[2], n[0], n[1], n[2], ao);
    mb.quad(V(a0, 0.8), V(a1), V(b1), V(b0, 0.8));
  }
  if (top) { const V = (k) => { const p = P(k, y1, hx1, hz1); return mb.v(p[0], p[1], p[2], 0, 1, 0); }; mb.quad(V(0), V(3), V(2), V(1)); }
}
// Egyptian cornice over a block of half sizes (hx, hz) at y: torus roll, flaring cavetto, flat crown
function cornice(mb, cx, cz, hx, hz, y, s) {
  const m = mb.mat; mb.mat = M.TRIM; const e = mb.eb; mb.eb = 0;
  mb.box(cx - hx - 0.12 * s, y, cz - hz - 0.12 * s, cx + hx + 0.12 * s, y + 0.3 * s, cz + hz + 0.12 * s, 0.1 * s); // (its underside shows where it overhangs)
  frustum(mb, cx, cz, hx + 0.05 * s, hz + 0.05 * s, hx + 0.32 * s, hz + 0.32 * s, y + 0.3 * s, y + 0.9 * s, false);
  frustum(mb, cx, cz, hx + 0.36 * s, hz + 0.36 * s, hx + 0.36 * s, hz + 0.36 * s, y + 0.9 * s, y + 1.1 * s);
  mb.mat = m; mb.eb = e;
}
// obelisk H tall, half width b at the foot, glyphs on the shaft, electrum pyramidion; on a stepped plinth unless bare
function meshObelisk(H, b, bare = false) {
  const mb = new MB(1024), t = b * 0.66, ph = t * 2.6;
  // glyphs scaled with the shaft (ea: 1 + 20 x ea/255 times the normal size), so a colossus is legible from afar
  mb.mat = M.MARBLE; mb.eb = GLYPH; mb.ea = max(6, round(clamp((b * 0.7 - 1) / 20, 0, 1) * 255)); frustum(mb, 0, 0, b, b, t, t, 0, H - ph, false); mb.eb = mb.ea = 0;
  mb.mat = M.GOLD; frustum(mb, 0, 0, t, t, 0.02, 0.02, H - ph, H);
  if (!bare) { mb.mat = M.TRIM; mb.box(-b * 1.6, -1.5, -b * 1.6, b * 1.6, 0, b * 1.6, 0.08, false); mb.box(-b * 2.3, -3, -b * 2.3, b * 2.3, -1.5, b * 2.3, 0.08, false); }
  return mb.build();
}
// pyramid of half base B and height H: the casing stripped from its lower part, leaving stepped courses of core
// blocks (a riser and a tread each, ~2.3 m, a little ragged), smooth casing above, capped with electrum
function meshPyramid(B, H) {
  const mb = new MB(1 << 13), c = 0.035, top = 0.8, k = B / H, n = round(H * top / 2.3), rng = RNG(round(B * 7));
  mb.mat = M.MARBLE; mb.eb = COURSES;
  const Y = (i) => i * H * top / n, W = []; for (let i = 0; i < n; i++) W.push((H - Y(i + 1)) * k + 1.1 + 0.4 * rng());
  W.push(H * (1 - top) * k);
  for (let i = 0; i < n; i++) {
    frustum(mb, 0, 0, W[i], W[i], W[i] - 0.05, W[i] - 0.05, i ? Y(i) : -4, Y(i + 1), false); // riser
    frustum(mb, 0, 0, W[i] - 0.05, W[i] - 0.05, W[i + 1], W[i + 1], Y(i + 1), Y(i + 1) + 0.03, false); // tread
  }
  mb.eb = 0; frustum(mb, 0, 0, H * (1 - top) * k, H * (1 - top) * k, B * c, B * c, H * top, H * (1 - c), false); // casing
  mb.eb = 0; mb.mat = M.GOLD; frustum(mb, 0, 0, B * c, B * c, 0.05, 0.05, H * (1 - c), H);
  return mb.build();
}
// ======== the winged sphinx (after the kit's Royal Palace, group Sphinx): to lie near the pyramids in place of the great one ========
// Drawn from its measured sections, not from the kit's mesh: rays from an axis (or a point) out to the surface, at stations closer
// together where it bends; the generator lays a smooth net over them, half the figure, and mirrors it. Facing +x, its middle at the
// origin, metres, 22 m long. WS: x stations, t angles in degrees, r reach in cm, the head's and the rear's in quarters of one (unWS: each number less what its left, upper and upper
// left neighbours foretell, a sign apiece)
const WS = {
  body: { x: [-9,-8.66,-8.32,-7.99,-7.66,-7.37,-7.15,-7,-6.86,-6.71,-6.54,-6.33,-6.08,-5.82,-5.64,-5.49,-5.36,-5.23,-5.11,-5,-4.89,-4.77,-4.62,-4.43,-4.2,-3.97,-3.76,-3.58,-3.43,-3.3,-3.18,-3.06,-2.91,-2.68,-2.37,-2.04,-1.68,-1.3,-.91,-.53,-.21,-.05,.03,.1,.17,.24,.3,.37,.45,.53,.62,.72,.82,.93,1.04,1.17,1.39,1.57,1.74,1.9,2.05,2.2,2.34,2.5,2.66,2.82,2.98,3.16,3.34,3.53,3.72,3.94,4.15,4.32,4.45,4.59,4.72,4.86,5], t: [4,6.2,9.3,13.7,17.7,21.5,25.1,28.4,31.8,35.4,39.1,43,46.3,49.3,52.4,56.3,59.9,63,65.7,68.2,70.7,73.2,75.8,78.5,81.4,84.3,87.2,90], r: '~>CSSWXYYXZZZYXVVUSSQPQQQQPOOO_PQQQRQQPQRRRRPQOOPPOPPOPQPPYPQQQQRRQQRRRPQPQOPPPPPQPPQPVPPPQQRRQSQRRQOPQPOOPPOQRQPQTPQPPPPRQQSSPQROQPOOLPRRQPPPOPPRPPQRQPQRRQQSONONLHWSRQQQINOQSSPPSSPPSRQQPONOPIOURQPOHPMJGKkRRQSPQQRQPQONOMNSRPOPMPRPRM3NmSRQPSQQQOPPOOKRQQQPOQPQQQPM3cZQQQRRRPPOONLQRPPPPPQOQQQRQ>Q]RPSQSQOONMLQQQPOOQPVQOMORSKLSRSSRQNPNNKQOPQQNORSOSRRNNLNRRSTPNPOQLNQOOPQOPOLQIZQPPNRPQSTGROPOH[PPPOPOOOLMRI]ROOOPRRONNOPMN^NPPOPNPIHJJQgTPOPPOTIVJPNF]XQOPQOAKPPOP@a_SPQNPPMQOPLDgSPQPPQ=PPPOPH~=r~>xpSPPPNKSNOIOeRPPPQO>QOPPOPH~=N~=P~?cTRONQMOH=sVROPQOQ@OQOPOPP]N~=P~?cVVIeIH~?n~?}qRPPQOQO?POQOPT^KVP~=Y;~@(Y2~?Pf~?gVPQPPPQOPEQPOPSTOUPPPL~=i~?%b~?:fPQOPPQPPQPKOPPUNSPPPPPOQGI]RQPPQPQPPPOBUTRPSPPPPPPPPCVWPPPPPQOQPOQOPPQPPPPPPPPPTAYRRPOPPOQPPQPPPPPPPPPPPPPQ~>@~>YUSPPPNPPPPPQOPPPPPPPPPPPPPQOSPRNOPQNPOQPQPPPPPPPPPPPPo2TOQOPOQOPNQPOQPPPPPPTQQMMTOSNOPOPPPOPOPPPPQPPRPPMKPUT]FOOOOQOQOPOPOPQPXQOKMMLRUMSUQNPOPOQOPPOPPPOPFJMPNUWULW_LNONPOOPQOOPPOPPPKQOQRNNRVYNQONNOPPPOOPPOPOQPKOQUQQRSWQPOMNPMOOQOPPNPOPOQUPPPOSTXNOPPNMNONQOPPOPOOOPOLQWNWRXNPOONMONOPPPPQQONOOOOUPQSPTQOOOOMPNQPPOOPRRQPNNOPWOQPRSNPOPMOORPPPOPPQQQNNQPOVQOQOPRPQPONPPPSOPNRPRNLPOOQTPPQQOPRPOQQOQQPONQQRONOLOPPWOPOOQOPRPPPPPQPPPQQRPMNNNPPPQPQPQOPPPRPQPOOPPRRTLLOPQRTQOQPPPPPPQPORPOPOQQUXLGNQPQnPPQPPPPPPPPQPOPPPRPdEPRFPQPWPQOPQPQOOQPPQPPOQP]KLQWFOPQQQOQPPPPPPPPQPOPQOQaEOP~BL~AbOPRPQPPPPQOPPPQOPPQOQQULPPH~BH~AbOQQQPPQPPPOPPPQOQOPP[INORIQUORPRPPOPQOPPPOQQOQOQ]DPQQGRVOaCRPOQPPPOPPPQOQOPRTKNSRGPVQUMQQPPQOOQPPOQOPPQPQNNTPJPZLUMQPPQQOQPPOOPQOPPQOLPUQJN^KSOQPPQQOPPPPPPOQOPTGOUPRMMVRTNQPPQQOQPOPPPPOPQSEXRKRNNSSTNQPQOQQOQOOQPPOQPPORQNNPORSRPQPPQQPPOPOPPPPPSPQNRQHPPVQUMRPPRQOQNOORNORSRQPRQMMMTRSRMQOQPQROPNROOQQRSQOTMOMPPS^INSPOOPQPPRQMPQQQRRRNONOPOVFlKQPQPPPQPQPNPQRQRORPNOPNSQHkSRQOPOQPPSMQPQQQPPRNQNNQTFPoPTPNOQOPSSLORQPPPQQPNPNUEPPVHTOQPNOQUKPQQROPOQQPONRIOPQAPUQNQOPQVGQQROQOPOQQOOQGQPO6PSPRORQYDOPQRPOQQLSOONIQPOQ5PWPPQPUQCQRQQOPQOOPPOTEOPQP~B.PUQQRS[:PQPROQQOPOPNPIPQPPOPPRXRQ_=JQRPOOROPORNPOHOPPPQPPeOOa?CPSPQQONOMPQRNTDPPPPPPPeR[AAPRRQPONNNNOUONIPQPPPPPPvT:APQRQPOLNNPOMWOKJPPPPPPPPdBPPQQRQOLMLQOOXLKOHPPQPQOPQTPPPQTQLLONOMPUOKJXCPPPPPQPOSPPQSOMNNOOPOUPLKKPPQPPQOPPQSPPPSMMOQONPWMNMJJE]PPPPQPPPOQPQPPOPNPTSLONKJHGUPQPPPQPOOQPQPOQOPSPMNPMKGFC_PDORQOPQPPPPPPPPSNONOMNGJKXNN9SNORPOPPQOPPPPRMNOLNJIJKg6(uPRPPQP' },
  back: { x: [6.7,13.5,20.1,26.7,31.8,36.4,41.8,46.6,51.5,59.1,68.9,78.9,90], r: '~EgSYfkoompvtrhecd[YWTTSUTRNLN~E-PNNQLIKHCGGLNPMUOOROQONLPSR~DXNNQHINNJHFMKKKQJQQPSRQPUSSS%POIMLKINMKHNNLLRPROQQQRRTRO1QNNNPLNMMOMNNOOMOKQPXSTONNN7PPLNLONOQQNOOONPPTNOGNLOPRT6NPNMNOPONPROORRQPKONNLMOOOO:QPOMPOOOQEMNPNMNOTTRQQRPPOO?OPOONLLLKUOPOONNONNNMOPPQPP:QNONLNNNOOONOONMMNMMPOOOOPN:OQOOOPOPNOMOMMMNNNOPOOOPOOQEPOPOPNONPNPNPOPOPOPOPOPOPOOPPPPPOPPPOPOPOPOPOPOPOPOPOPP' },
  front: { x: [0,2.6,5.7,9.8,14.9,19.9,23.4,26.6,29.6,32.3,34.9,37.5,40.3,44.3,49.9,54.8,59.8,64.9,71.8,77.1,84.1,90], r: '~?(OORYSTTYVZ^]]YTOFkJ~?aJLMLOOOQPOQOPOPNQLLKJJLIP?8~?=RPPQPOQQOQPOPPOLOLGIMNMQR=kPQQQQNROQQPQNPPNMLIFGINRSTXQRPQPPQLPTOQPOQPPNFJMOKGHQSRRRRRQOOQOUQPQPPNOOPPPLLKFJLQPRQPPQPQPUOPQQPMOOQQPQ~>-]aVONROPPOQPQQUQOQOONPPPPP~=~~={PPPRQOOOORPQPPVOQONPNQQP~=|X~=sPPQPQPPQPPOQPPP?ONKPPULT~=x~=sQPPQPOQQPOPPQOPPQ;QPOOPQ~=yJ~=pPQPQOQPQPOPPPPPQPP~>%OOOOMK~=qQPQPQOQOQPPPPPQOPPQOHPPPPPPQPPQPPQPOQPPQPPPPPPPQGOQOPPQPQQPPQPNQQQQOPQOOQPPPEQOPPOQQPQQPQMRRSONPQOQQNQOPIOPQOPQPQPPQLXPPMPPQOQPPOPPPHRQOPPPQPQPQSLQPPQPPPPPPPOQPHRQPPPQPPPQPQPPPQOQOQPOQSQPPIPQRPPPPQPQPPQPQOQOQPPQOPPPPMPPPQPPQPQOQPPPPQOQPPPOQPPPPMPPPPQQPQPQPQOQPPQPPPPPPPPPPOPPPPPPPPPPPPQPPPPPPPPQPPPPP' },
  leg: { x: [5.75,5.82,5.89,5.97,6.06,6.15,6.24,6.33,6.44,6.6,6.81,6.95,7.13,7.26,7.33,7.39,7.45,7.52,7.63,7.8,7.9,7.96,8.03,8.09,8.14,8.21,8.29,8.4,8.54,8.7,8.87,9.03,9.19,9.36,9.53,9.7], b: [8.8,15.9,22.1,27.8,34.2,41.5,47.4,52.6,57.5,62.6,67.7,73.1,79.1,84.7,90], t: [4,6.4,9.9,17.8,26.2,34.5,43.7,51.6,59.4,66.9,74.9,82.9,90.5,98.4,104.9,110.2,115.9,121.6,126.9,132.3,138.4,145.4,151.4,155.8,159.7,163.8,167.7,170.9,173.6,176], r: '~;{SPQS]_a^XRQRQNNUVC=@CHKMMNOPOQPOPPPPPPOQOOONNOIaPPPPPPPPPPPPPPPQOPPPOPQOPONLNJbPPPPPPPPPPQNQOQPPPOQPPPPPOPNNKZPPPPPPPPPOQOQOQQOPOPPQPNQPPOQLUPPPPPPPPOQPOQQOPOPQPPPPOOPQPOOSPPPPPPPUJQPOQPPOPPPPPPPOQPORMNUPPPPPPOORPPPQNPOQPPQPOPOPQOROLPTQPPPOQPPPPOOPQOQPPQOOQPPPPPPPLPRRQOPOPQOPPNQPPQPPOQOQPPPQPOPONNTOPPOPPOPPOPQPQQMQQOQPPPPQPOPPOOOQPQOPOOQPQPOQOQPPPPQOPPPQPNQNPKQQOOPOPQPPOROPPQPPPQPPPPPPPOPPPQOPOQOQPOQPPPPPPQPPPPPPQQOOQPPPPOQPOPPPPPQOPPPQPPPPPTLPQOPPPQOQOPQOQPPPQNQPPOQPPPOQPQOOPQPOPPQOPPOQPPRNPQOQPPZPQKSPLOOQQOPPPQOOPQPPROPOQPOROPPPPPPOPPPPPQOPOQOQPQQPOPPOQPPPPPPDUOPPQPPOPPPOPPQPRPPOOQPQOPPPPOOOPPPPPPPQOPOQORQQNOQOQQOPPPF[PNQPQOPQPOPOQOQPRPOPPPPPPPPPQPQOPPPPPPPPPQPOOQQRNPPPOROLTGYQOOOQPPQOQOQOPORPQQNPPOQPPKQTPPQOPPPQOPPQOPPPPPRQRKPQPQOQKUPPPOPQOPPQOPPPPPOQQPTQKOQPGYQOPQOUPOPPQOPPPPOPQPPQRSRNLKUPOQPPPPPQONQPPOPQOPPPPQQTQRPMOOPPQOKOPQPPPPOPPOPOPPPQRQSQPQOPPPOQQNQOQQOPPOPPOPPOPPOTRQOOPPPPPPPPOPQQPOPOPNPPOPPOPNTSPPPPPPPPPPPPPPPPOMNTNOQPORPMOVQPPPPPPPPPPPPPPPPMNQPORNPQQQMTQPPPPPPPPOQQOPOQOMPQOORPNRRPPORPPPPPPPPPPQPOPPPOPOPORONRRPOPQPPPPPPPPQOPPQOQPOPPNPQQNQRPOPPPPPPPPPPOTNQORPSPNNOPQPOQQQNNWPQOQPPOPSPPPQOQRRNQNOPQPOPQNEQVRQPPPPQTPPQPPPQSPRNOQOPPPPOKDPRRQQQPPUQPOPPPOMVOSPPPNNPQQPNKLNPOPPPXOPQPPNIPUNPSNOQJRQUTOOOPNQNQO[PPPOOIKRSPOQPPQHPUTVSOPPPOPPPXPPNMKMQXPMPPPRRMGQSTVSRPPPPOQNQOONOPUTNOOQOPQSIJQSTUQRQQRPPMOPPPPSSOMOPPOPRSOKIRRSRQRPPQPOPQPRRQLMLNRQOQQQUOOHNOQQQQPPPUPOQOPNMLOPQPOQPRRSRPLMMOOPPOPWPPNOLMONPOTPOOQRPRQRRPQPOPOQPNPPPOOOOOOSSPMQPORPQQQQQPQPQPPJPPPOPPQRRQOPONPQPPQPQQPPPQPPPNPPPQQPPPPPPOOOOOOPOPPPPPPOPPP' },
  hind: { x: [-6.1,-5.95,-5.74,-5.57,-5.39,-5.22,-5.06,-4.87,-4.71,-4.51,-4.33,-4.2], b: [13.9,22.3,28.7,35,42,47.7,53,59.6,68.7,79.8,90], t: [5,8.9,17.3,30,39.4,45.9,53.1,61.7,70.7,82.1,93.9,106.8,117.2,124.1,130,138.2,152.5,170], r: '~;VMP^USHKLKOUSINLJOQPPPXRMMOQQMSOOOPOKTQOTP[ONPPQQMOOOONRPPPZPPPOPQPONOOPPOPQOQRZOOPPQNOOOOPPPOPPSQVPPPPNOPNNRNOPOQQPTTPPQNPNNMNRPOPPNQPTPRLPPPPPONSPOONQQRPQOPPPPPMSPPPMQPOOTPPPPPPPRNPQOPOOQOQQPPPPPPPQQNPQOQNPPPQPPPPPWOPNPPPNPSPQU[FJLTTPPQRIQQSNSUMOOOOQUOROPKPRNPPPUSOOOOUQNPGTPSNOOHYUUOONUONNNROQPONMGaP]OLQQONNLWJTPMREOaMaOPPPOQPLQNOQPOBZZPXPQROPMNOMPRPPOEP]UUNMOOQOMPPOOQQQPINQPQONNOPQPNNPPQPRQQPOPPPPPPPNNOPOPOP' },
  face: { x: [-62,-60.3,-58.4,-56.2,-53.9,-51.8,-49.8,-47.8,-45.8,-44,-42.1,-40.1,-37.9,-35.8,-33.9,-32.2,-30.7,-29.1,-27.3,-24.8,-21.4,-18,-15.1,-12.3,-9.5,-6.8,-4.4,-2.3,-.3,1.9,4.5,7.5,10.7,13.6,16.3,18.6,20.6,22.4,24.2,26.1,28.1,30.2,32.3,34.4,36.7,39,41.3,43.4,45.4,47.3,49.2,50.9,52.7,54.6,57.1,60.3,63.9,67.5,71.5,75.8,80.3,84.3,87.5,90], t: [0,.02,.039,.059,.079,.1,.121,.143,.165,.187,.208,.231,.255,.28,.307,.331,.352,.374,.4,.44,.48,.523,.572,.622,.675,.728,.773,.815,.856,.893,.923,.948,.972,1], r: '~CyKULUJTJTSJSRQQGUSPQPN+EKRQRQOPRRR&YDXNONXNOMONMXXDONUMAqWUPPNOQSONN3JWLMWNNNNYNPSFQWNRJR[SUQMOPMNMOPQ8QPPPPQPOPQPOOROPQOQOWRPLNLMPRPPPOJQPPQOOPQQNROPOQPOMLQOPKONOPOMOPPPQLWMKWKTJTUGTPOQEMQQQPLOOMOOOPPPQOQZDYONOOXNEYNON@XPPQOJOOLPOORQONNO[MRMQNWHONYNPN;[OORNLOPLOOOQPNOPPPSPNOXGPVOPNPOB]NPQNONOLOPOQOMQQPPPWQMPNYPPOOONGSSPOPPKNPMQNPOMPNOPOQ[CYQQOOOOOOPRSOOOOMOONOOOPOPONNPPOQZOQOOOOOPRQPRPONMOOONPMPLOPOPPNPPjEQMNPPQRYMMOPNOPONOMOMOMOONOPNOOPUZPOPPPXMESSOMPPPOOMOMNMOPNPONPPPNiQOQPNOD_PLJNOPPOPOMONNOMOQPNOQONQrOQPONMPTLN?QROOOOOPNONNPPOMQPOQOPfPOONPlL7l0LPOQOROOPMPONPOOPOQOOPQ~E(PPPRS?QH-SRLOOPORQNONQOPONPPOQOPPvKNGIE>HQQbTURNPPMPPRNNQONPOPPPPQQ1RPROORRSPVaQPRPNPONPSNNQNOPOPPQQP/QPNRSSTSVUQSRSOQPMOOMSPMPOPPQPQRQ>QOSOQQNUUQRQRPPQONNOPNQOROPQQRQQP^PPMLLDQORWROOOSNOOOONPPQQQQQQQRQQAPPSQRXPSRMPQONMROQONPNPQRPRRRRSPRWPSOPLOOPLQQORQPMQNPOOPPPPSSRQRPSQ?XOLLSSVQTROQPOQOORPNOPPPQTRQURRPPu=:NRTNOSPPPSNQNROQNQOPPQPUPXRQQOPuFYJQDDHQPOQOQRPPQOQPQOOQQTSjRAOQN][SNBEJSPPQPPRPRPRPPPOOQOTNpLOZKEIMPO8FUcZPPPQPSPSOQQQOPPOQOS[PUTRWQBQ?KVeVOOPPRPQQQRQSPPOPQNOZDRWVTQV;OAd[OSPOPQPQQRQSPQQQQPNPNOGOVUWaY:POVVPOPSSPQRORORQPTROPQPOHHGX]ZTY@MUSRPNXSQRQOONPOSPTPRPOPOPNG@VeWWJVSOOFRLSSPQRRRPQROPSPPQPOPOSB9_ebRQSVKSHNRXUNOLKRPPQOQQPOPPMOSNKIgRRQgOPVYFANSMROSPMKQMQPQPPONNQQT~Bf(OXPZ[RNP[WFHOOLNLNLOONPPPOQNMPQRYPSXSPT^YKHPOMQMRLNNPNNOPPPPONNPW~BS~C&i5VRQSNRXVOLONNNQMOQNNPPQOQOMVT^NCQKTPQPSOQPMPPPPUQPPOOQOROPPP^ZQU?GOKVPPPOPOOPPOQQRQUSSUHPNPPNQO^[DEn*OYQONQPPQSPPRSQPQRTRZHCMQPPRRTkI(MNaNMNOPPRQOQPOPVUUNLQULLNQOIJ]I@PNOyKEGOPQOOQPOQRPPOUYONVOGMQI@=NSMQQgPUJLNPQNQPPPQROQQPaRQLTFOKF>=LWORbPPSMNPPRPPPQOPRQPQQ_XOJTIKIEKKKROcQRPOMOOPQQPOPQQQQQQS_WPKMUIFGKPQYgOPNNOPOPPPPQPPPQPRRSUhSNKIQTOKJTQfPNQNOMPOPPQPPPPOQPSSSTiXPKKKLLVSQWRRRQOPOOPPPPPPQPOQQRSTWd^QNKOTQOUPPPSTSQPPOPPOPQOQQPQPRSU]daVSNWOUOKQRTTRPPQPPOPQPQOQPPRQQSSWce[^NWPWNQQTRRPPPPPPPPOQQPQPQPRPSRRWc]VJH;QOQQRSRPOPPPQPPPPQPQPQPQPQQOOOPOKK^RPOOOOQOOOPOQQPQQQPQRPQOPPOLKJKLMaPRPPOPOPPOPQNOPPOQQQPQPPNMNOMNNMOSRQRRQQPPPPPOPQOPOOPOPOPOOPONPOOQOPPQQQRPRQQPPPQOQOQPOPOOOOPOOPOPOPPVPPQPOQPQPQPQOPPPPPPOPQOQPPOPPPPOP[PPPPQPPPPPQOPQOPPPPPPPPOPOQOOOPPP^PPQPPPPPPPPPPOQPPOPPOOOPOOOPOOOOPaPPOPPPPPPPOQPPOPPPOPOPPONPONOOONOTPPPPPPPPPPPOPPPPOPPOPOOOPOOPPPPQP' },
  cloth: { t: [0,.082,.154,.222,.287,.351,.414,.475,.536,.596,.655,.714,.772,.83,.887,.944,1], r: '~Ga;nQ;PTXdQD?QWwp~Gt?MPPPPPPPPPPX]DHP@JFFbRJPGPbnPLNAUAU;VLWYMQ^WJLMV>]HXOQULRPSMLIRNPG]J[TMRMNTLJJQTRQEXKZPQPOQMKKPVOQHUQOWQOPSKKLOTROPJVNRWQNQNHLPTPOQPLRPTYMQPEKQQQNROQONQU_MMAMORPOQPPPOOQb[@=KOWPOORNTNMRSi>=NWSOMQQSQNPONYg*QVQPNMSUQRMONXMl~GNUTMPOWSOPPONPUPV;SMRUTQMQPPPMNWQKKNTVMQQPPQLRLVQOHMSTNQRPPPLRRSOPP@VSQQRQPQPMVMRNPPDTTOQROORTQPNNPQQHPRRPLQSUPSMOOPQPAWRNOSXRONPOPPOPRBXNTWUMOMNRPPOPRPBXVQOPPRNPPPPOLWPHVPRPQPOPOORLWRLOJURPQQNOPMNVSKUKQLSRQQPLOTRSJSMOQNLUNSQORPNTPKORNPPLSRRPRQRLONQNOPQMPPUNQPROPMPNOQPNOPUOQPPPNOPOOQOPLQMXNPRQPNOOOQNQPLVPTPQQOOOPPPNPOOSSTQPPPPOORMOOQLMZOVOQPOOOQMRNLPTMUMTQMNOOSQNNRRLTSKQQVQPJLPWQNPRMOSLO_NRPTOMKROKNRLPPOYPOPNSRMNQNMPPOQNVUNPOONPPONPPPOOPRYNOONQOOOPPNQPNPRVPOOPOPPNPOPNPPQbGOPOPPNOQNOROOQObEOPQPNQONPPPPPPPZGRQPQONQOPPOPPPQNSQQQPOPNQPPQOOPQCYVQRONPPOQRQOOPPIUSROPPOPRQPNPQPPPORQPORPPOPPQPPQPPPRPOPPOPRQPPRPOQVLPNPPPQQPQQQPQPNWLLPPQPRQQQQPPPOORKPPRQQPQQPQPQPPPMROQQQQRPQPPQPPOPMQRQPQQPQPQPPPPPP' },
  rim: [[-62,-56,-50,-44,-36,-28,-20,-12,-4,4,12,20,28,36,44,52,90], [38,53,62.5,69.8,74.5,78.2,81.5,84.8,86.4,86.5,86.2,85.2,84.2,82.2,79.2,74.8,74.8]],
  hem: [[69.8,75,80,84,90,97,105,120,135,150,160,168,172,175,180], [-44,-41,-33.5,-27,-23,-17.5,-13,-7.5,-4,-2,-2,-2,2,8,10]],
  lappet: { y: [5.35,5,4.7,4.35,4,3.6,3.2,2.95,2.82], a: [.95,.84,.86,.83,.78,.73,.69,.7,.78], b: [2.28,2.28,2.12,1.92,1.75,1.65,1.5,1.33,1.1], r: '~@RRUTTSfMPPOQYUNNPNcONOOO_PPPOOaPQPPQbROQPO^OOOONSMPNOQ' },
  beard: { t: [0,14,26,33,38,44,55], r: '~;FOOPPPROPPOPPNSPPQOQKTPQPRPITQQPOOMVOPQQOKPQRPPKT' } };
const unWS = (s, m, u = 100) => { const A = "!#%&()*+,-./0123456789:;=>?@ABCDEFGHIJKLMNOPQRSTUVWXYZ[]^_abcdefghijklmnopqrstuvwxyz{|}~", B = A.length, mid = (B - 1) >> 1, o = []; let k = 0;
  for (let i = 0; k < s.length; i++) { const r = []; o.push(r); for (let j = 0; j < m; j++) { const c = A.indexOf(s[k++]), p = (j ? r[j - 1] : 0) + (i ? o[i - 1][j] : 0) - (i && j ? o[i - 1][j - 1] : 0); if (c < B - 1) r.push(p + c - mid); else { r.push(A.indexOf(s[k]) * B + A.indexOf(s[k + 1]) - 2000); k += 2; } } }
  return o.map((r) => r.map((v) => v / u)); };
const SPHINX_STONE = 240; // eb on PLASTER: the kit's grey stone; ea 255: the dark gem
function meshWingedSphinx(lod) {
  const mb = new MB(1 << 15), O = [4.2, 5.9], dist = (a, b) => hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]), every = (n) => { const o = []; for (let i = 0; i < n; i += lod ? 2 : 1) o.push(i); if (o[o.length - 1] !== n - 1) o.push(n - 1); return o; };
  const at = (x, [X, Y]) => { let i = 0; while (i < X.length - 2 && x > X[i + 1]) i++; return mix(Y[i], Y[i + 1], clamp((x - X[i]) / (X[i + 1] - X[i]), 0, 1)); };
  // a smooth net over points P[i][j], and its mirror image; each cell cut along its shorter diagonal
  const net = (P, flip) => {
    const n = P.length, m = P[0].length, N = P.map((r, i) => r.map((_, j) => { const a = P[max(0, i - 1)][j], b = P[min(n - 1, i + 1)][j], c = r[max(0, j - 1)], d = r[min(m - 1, j + 1)]; return vcross(b.map((v, k) => v - a[k]), d.map((v, k) => v - c[k])).map((v) => (flip ? -v : v)); }));
    for (const z of [1, -1]) {
      const I = P.map((r, i) => r.map((p, j) => { const q = N[i][j]; return mb.v(p[0], p[1], p[2] * z, q[0], q[1], abs(p[2]) < 1e-6 ? 0 : q[2] * z); }));
      for (let i = 0; i < n - 1; i++) for (let j = 0; j < m - 1; j++) { const a = I[i][j], b = I[i + 1][j], c = I[i + 1][j + 1], d = I[i][j + 1], k = dist(P[i][j], P[i + 1][j + 1]) <= dist(P[i + 1][j], P[i][j + 1]); if (flip === (z > 0)) { if (k) mb.quad(a, d, c, b); else mb.quad(b, a, d, c); } else if (k) mb.quad(a, b, c, d); else mb.quad(b, c, d, a); }
    } };
  const stone = () => { mb.mat = M.PLASTER; mb.ea = 0; mb.eb = SPHINX_STONE; }, gold = () => { mb.mat = M.GOLD; mb.ea = mb.eb = 0; }, foot = (r) => [[r[0][0], -0.12, r[0][2]], ...r]; // (on down into the sand)
  stone();
  // body: a fan of rays from the ground at each station (leaning forward about the haunch, as its folds do); then round its front and its rear
  { const T = WS.body, R = unWS(T.r, T.t.length), F = WS.front, Q = unWS(F.r, T.t.length), J = every(T.t.length), top = T.t.length - 1, si = (j) => sin(T.t[j] * DEG), co = (j) => (j === top ? 0 : cos(T.t[j] * DEG)), lean = (x, j) => (abs(x + 5.5) < 3.5 ? x + 1.5 * cos(PI / 2 * (x + 5.5) / 3.5) ** 2 * (si(j) - 0.5) : x);
    const P = every(T.x.length).map((i) => J.map((j) => [lean(T.x[i], j), R[i][j] * si(j), R[i][j] * co(j)]));
    { const B = WS.back, q = unWS(B.r, T.t.length, 400); for (const i of every(B.x.length)) { const s = sin(B.x[i] * DEG), c = i === B.x.length - 1 ? 0 : cos(B.x[i] * DEG); P.unshift(J.map((j) => [T.x[0] - q[i][j] * s, q[i][j] * c * si(j), q[i][j] * c * co(j)])); } }
    for (const i of every(F.x.length).slice(1)) { const s = sin(F.x[i] * DEG), c = i === F.x.length - 1 ? 0 : cos(F.x[i] * DEG); P.push(J.map((j) => [5 + Q[i][j] * s, Q[i][j] * c * si(j), Q[i][j] * c * co(j)])); }
    net(P.map(foot), false); }
  // paws, fore and hind, the same way
  for (const [T, z0] of [[WS.leg, 1.75], [WS.hind, 1.6]]) {
    const R = unWS(T.r, T.t.length), J = every(T.t.length), n = T.x.length, xe = T.x[n - 1], row = (i) => J.map((j) => { const b = i < n ? 0 : T.b[i - n] * DEG, r = R[i][j], c = b > 1.57 ? 0 : cos(b); return [i < n ? T.x[i] : xe + r * sin(b), r * c * sin(T.t[j] * DEG), z0 + r * c * cos(T.t[j] * DEG)]; });
    net(every(R.length).map((i) => { const r = row(i), q = r[r.length - 1]; return [...foot(r), [q[0], -0.12, q[2]]]; }), false); }
  // head: rays from its middle (elevation, bearing); the face as far as the headcloth's rim, the cloth from there back, down to its hem
  { const T = WS.face, n = T.t.length, R = unWS(T.r, n, 400), C = WS.cloth, m = C.t.length, S = unWS(C.r, m, 400), I = every(T.x.length), k0 = T.x.findIndex((e) => e >= -44.01), rim = (e) => at(e, WS.rim);
    const pt = (a, e, r) => [O[0] + r * cos(a * DEG) * cos(e * DEG), O[1] + r * sin(e * DEG), a === 0 || a === 180 || e === 90 ? 0 : r * sin(a * DEG) * cos(e * DEG)], inn = (p, k) => [O[0] + (p[0] - O[0]) * k, O[1] + (p[1] - O[1]) * k, p[2] * k];
    net(I.map((i) => every(n).map((j) => pt(T.t[j] * rim(T.x[i]), T.x[i], R[i][j]))), false);
    const Ic = [...new Set([k0, ...I.filter((i) => i >= k0)])], Q = Ic.map((i) => { const e = T.x[i], q = (e + 44) / 134; return every(m).map((j) => { const v = C.t[j], a = v === 1 ? 180 : mix(rim(e), 180, v), w = v ** 0.25; return pt(a, i === T.x.length - 1 ? 90 : mix(e, mix(at(a, WS.hem), 90, q), w), S[i - k0][j]); }); });
    net(Q, false); net(Ic.map((i, k) => [inn(Q[k][0], min(1, (R[i][n - 1] - 0.08) / S[i - k0][0])), Q[k][0]]), false); net([Q[0].map((p) => inn(p, 0.7)), Q[0]], false); } // its rim turned in to the cheek, its hem turned under
  const throat = [[2.75, 3, 3.3, 3.7, 4.3, 4.7, 5.1, 5.5, 5.9], [5.16, 5.13, 5.04, 4.88, 4.7, 4.52, 4.31, 4.17, 4.1]];
  net(throat[0].map((y, i) => [0, 0.5, 1].map((k) => [at(y, throat), y, k * [1.1, 1.25, 1.35, 1.4, 1.45, 1.45, 1.5, 1.5, 1.5][i]])), false); // the throat and the chest behind the beard
  // the cloth's lappets on the chest; the beard, in sections square to its slope
  { const L = WS.lappet, X = unWS(L.r, 6), P = L.y.map((y, i) => X[i].map((x, k) => [x + 0.025, y, mix(L.a[i], L.b[i], k / 5)])), back = (p) => [p[0] - 0.3, p[1], p[2]], e = P[P.length - 1];
    net(P, true); net(P.map((r) => [back(r[0]), r[0]]), true); net(P.map((r) => [r[5], back(r[5])]), true); net([e, e.map(back)], true); }
  { const T = WS.beard, R = unWS(T.r, T.t.length), l = hypot(0.4, 1.75), ux = 0.4 / l, uy = -1.75 / l, under = (x) => at(x, [[5, 5.4, 5.8, 6.3, 6.6], [3.08, 3.24, 3.44, 3.6, 3.7]]);
    const P = R.map((row, k) => { const q = 0.08 + 0.15 * k, ox = 5.45 + 0.4 * q, oy = 5.25 - 1.75 * q, p = (c, z) => { const x = ox - uy * c; return [x, k === R.length - 1 ? under(x) : oy + ux * c, z]; }; // (a block, its sides run back into the chest)
      return [...row.map((v, j) => { const r = v * (k ? 1 : 0.8) + 0.02; return p(r * cos(T.t[j] * DEG), j ? r * sin(T.t[j] * DEG) : 0); }), p(0.05, 0.4), p(-0.3, 0.37), p((at(oy - 0.15, throat) - 0.12 - ox) / -uy, 0.36)]; }), e = P[P.length - 1];
    net(P, true); net([e, e.map((p) => [p[0], p[1], 0])], true); }
  // tail, on one side only; a curled horn over each wing's root
  const tube = (P, s) => { const o = []; P.forEach((p, i) => { o.push(p); if (lod || i === P.length - 1) return; const a = P[max(0, i - 1)], b = P[i + 1], c = P[min(P.length - 1, i + 2)]; o.push(p.map((v, k) => (9 * (v + b[k]) - a[k] - c[k]) / 16)); }); mb.tube(o, s); }; // (rounded between its points)
  tube([[-4.28, 4.4, -1.0, 0.12], [-4.2, 3.6, -1.4, 0.2], [-4.25, 2.6, -1.62, 0.22], [-4.45, 1.9, -1.92, 0.25], [-4.95, 1.35, -2.15, 0.28], [-5.8, 0.98, -2.6, 0.31], [-7, 0.8, -2.78, 0.33], [-8.3, 0.65, -2.7, 0.35], [-9.5, 0.55, -2.3, 0.36], [-10.4, 0.52, -1.5, 0.36], [-10.72, 0.53, -0.6, 0.35], [-10.7, 0.56, -0.05, 0.36], [-10.5, 0.72, 0.35, 0.36], [-10.15, 1.0, 0.55, 0.34]], lod ? 5 : 8);
  for (const z of [1, -1]) tube([[1.15, 4.95, 1.15, 0.3], [0.65, 5.36, 1.45, 0.3], [0, 5.55, 1.47, 0.2], [-0.6, 5.78, 1.47, 0.17], [-1.15, 6.02, 1.46, 0.15], [-1.5, 6.32, 1.38, 0.14], [-1.58, 6.65, 1.22, 0.14], [-1.42, 6.88, 1.02, 0.13], [-1.3, 6.9, 0.92, 0.1]].map((p) => [p[0], p[1], p[2] * z, p[3]]), lod ? 4 : 7);
  // three gold feathers a wing: centre, along, across, [distance along, its two edges], half thickness; the rim raised round a sunk face
  gold(); for (const [o, a, w, S, t0] of [
    [[-3.837, 5.602, 1.86], [0.98, -0.158, -0.117], [-0.011, -0.636, 0.772], [[-4.79, -0.5, -0.36], [-4.6, -0.6, -0.03], [-3.95, -0.63, 0.43], [-3.18, -0.62, 0.75], [-2.4, -0.61, 0.86], [-1.62, -0.6, 0.86], [-0.07, -0.59, 0.73], [1.48, -0.58, 0.59], [3.04, -0.56, 0.46], [4.59, -0.54, 0.36]], 0.08],
    [[-3.846, 4.78, 2.438], [0.972, -0.017, -0.236], [0.186, -0.558, 0.809], [[-3.62, -0.5, -0.35], [-3.45, -0.52, 0], [-2.87, -0.53, 0.53], [-2.19, -0.51, 0.72], [-1.52, -0.52, 0.75], [-0.85, -0.53, 0.71], [0.49, -0.53, 0.58], [1.84, -0.52, 0.5], [3.18, -0.52, 0.39], [4.53, -0.51, 0.3]], 0.07],
    [[-2.804, 4.098, 2.629], [0.955, 0.087, -0.284], [0.248, -0.757, 0.604], [[-2.76, -0.28, -0.13], [-2.6, -0.3, 0.1], [-2.14, -0.32, 0.39], [-1.61, -0.34, 0.54], [-1.08, -0.37, 0.59], [-0.55, -0.39, 0.59], [0.52, -0.44, 0.48], [1.58, -0.49, 0.35], [2.64, -0.5, 0.22], [3.71, -0.52, 0.08]], 0.06]]) {
    const n = vcross(a, w), I = every(S.length).map((i) => S[i]), e = (I[0][1] + I[0][2]) / 2;
    net([[I[0][0] - 0.01, e, e, 0], ...I].map(([l, e0, e1, t = t0]) => { const W = e1 - e0, b = min(0.05, W * 0.2), c = min(0.15, W * 0.35), d = max(0, t - 0.035), m = (e0 + e1) / 2;
      return (lod ? [[e0, 0], [m, t], [e1, 0], [m, -t], [e0, 0]] : [[e0, 0], [e0 + b, t], [e0 + c, d], [e1 - c, d], [e1 - b, t], [e1, 0], [e1 - b, -t], [e1 - c, -d], [e0 + c, -d], [e0 + b, -t], [e0, 0]]).map(([x, h]) => o.map((v, k) => v + a[k] * l + w[k] * x + n[k] * h)); }), false); }
  // gold bracelets: two rims and a sunk band crossed by bars, the girth measured every 6 degrees at both edges; a dark gem on top
  { const G = [[119, 121, 125, 131, 137, 145, 153, 160, 166, 171, 174, 177, 179, 181, 182, 182, 182, 180, 176, 171, 164, 157, 149, 141, 133, 127, 121, 117, 111], [111, 115, 118, 121, 128, 135, 142, 149, 155, 159, 162, 164, 165, 166, 168, 169, 171, 172, 171, 169, 163, 156, 149, 140, 133, 127, 122, 119, 113]], B = [22, 42, 62, 118, 138, 158];
    const A = [-6, 4, ...(lod ? [20, 40, 60, 80, 100, 120, 140, 160] : [...B.flatMap((c) => [c - 5, c - 3, c + 3, c + 5]), 76, 90, 104]), 176, 186].sort((p, q) => p - q), bar = (t) => t < 10 || t > 170 || (t > 70 && t < 110) || B.some((c) => abs(t - c) < 4);
    const g = (t, x) => { const i = clamp((t - 6) / 6, 0, 27.999), k = floor(i); return mix(mix(G[0][k], G[0][k + 1], i - k), mix(G[1][k], G[1][k + 1], i - k), x - 7.25) / 100; };
    net((lod ? [[7.13, -0.2], [7.13, 0], [8.37, 0], [8.37, -0.2]] : [[7.13, -0.2], [7.13, -0.02], [7.16, 0.01], [7.36, 0.01], [7.42, 9], [8.06, 9], [8.12, 0.01], [8.34, 0.01], [8.37, -0.02], [8.37, -0.2]]).map(([x, h]) => A.map((t) => { const r = g(t, x) + (h === 9 ? (bar(t) ? -0.015 : -0.09) : h); return [x, r * sin(t * DEG), 1.75 + r * cos(t * DEG)]; })), false);
    stone(); mb.ea = 255; const m = lod ? 8 : 14; net((lod ? [0, 50, 90] : [-15, 15, 40, 65, 90]).map((e) => Array.from({ length: m + 1 }, (_, i) => { const c = cos(e * DEG), a = i / m * TAU; return [7.9 + 0.37 * c * cos(a), 1.62 + 0.235 * sin(e * DEG) - 0.06 * c * cos(a), 1.745 + 0.365 * c * sin(a)]; })), false); }
  mb.ea = mb.eb = 0; return mb.build();
}
// the slab it lies on: black granite, 80 x 28.8 m, half a metre above the ground (and on down into the sand); drawn as its stone (ea 100)
const SLAB_H = 0.5;
function meshSphinxSlab() { const mb = new MB(64); mb.mat = M.PLASTER; mb.eb = SPHINX_STONE; mb.ea = 100; mb.box(-40, -0.8, -14.4, 40, SLAB_H, 14.4, 0.06, false); return mb.build(); }
// sphinx on its plinth, facing +x: lion body, haunches, forepaws, a human head in a striped nemes. ~8 m long
function meshSphinx(lod) {
  const mb = new MB(2048), bv = lod ? 0 : 1;
  mb.mat = M.TRIM; mb.box(-4.2, 0, -1.55, 4.2, 1.3, 1.55, 0.05 * bv, false); mb.box(-4.35, 1.3, -1.7, 4.35, 1.5, 1.7, 0.05 * bv);
  // rounded masses (tubes; TRIM, the same stone: tubes carry a parameter MARBLE reads as "hovering")
  const sides = lod ? 6 : 12; mb.mat = M.TRIM;
  mb.tube([[-3.45, 2.0, 0, 0.45], [-3.0, 2.25, 0, 0.86], [-1.9, 2.38, 0, 0.92], [-0.5, 2.42, 0, 0.88], [0.6, 2.58, 0, 0.98], [1.25, 2.75, 0, 0.82]], sides); // back and belly
  mb.tube([[0.7, 2.3, 0, 0.82], [1.35, 3.25, 0, 0.66], [1.62, 4.05, 0, 0.5]], sides); // chest and neck
  for (const sd of [-1, 1]) {
    mb.tube([[-3.15, 1.6, sd * 0.62, 0.38], [-2.75, 2.2, sd * 0.7, 0.62], [-2.05, 2.38, sd * 0.68, 0.56], [-1.35, 1.95, sd * 0.72, 0.4]], sides); // haunch
    mb.tube([[-1.75, 1.72, sd * 0.86, 0.22], [-0.7, 1.7, sd * 0.92, 0.2], [-0.35, 1.68, sd * 0.92, 0.17]], lod ? 4 : 7); // hind paw
    mb.tube([[0.95, 2.35, sd * 0.52, 0.34], [1.45, 1.8, sd * 0.52, 0.28], [2.3, 1.72, sd * 0.48, 0.24], [3.55, 1.7, sd * 0.46, 0.22]], lod ? 5 : 8); // foreleg and paw
  }
  if (!lod) mb.tube([[-3.4, 1.75, 0.95, 0.11], [-2.6, 1.62, 1.18, 0.1], [-1.4, 1.62, 1.2, 0.09], [-0.8, 1.76, 1.08, 0.11]], 5); // tail
  // head: the nemes headcloth falling in lappets either side of the face, a striped crown, a beard
  frustum(mb, 1.55, 0, 0.42, 0.98, 0.48, 0.6, 3.45, 5.0, false);
  mb.box(1.08, 4.92, -0.64, 2.18, 5.48, 0.64, 0.24 * bv + 0.04);
  mb.mat = M.MARBLE; mb.box(1.62, 4.0, -0.42, 2.36, 5.02, 0.42, 0.14 * bv + 0.02); // face
  mb.box(2.32, 4.28, -0.08, 2.5, 4.62, 0.08, 0.04 * bv); // nose
  mb.mat = M.TRIM; mb.box(2.12, 3.45, -0.1, 2.34, 4.05, 0.1, 0.05 * bv); // beard
  mb.mat = M.GOLD; mb.box(2.15, 5.15, -0.07, 2.36, 5.6, 0.07, 0); // uraeus
  return mb.build();
}
// papyrus-bundle column r in radius, h tall, closed-bud capital and abacus, centred at (cx, cz) from y
// (after KitBash3D PropColumn_D: a bulging foot of bound stems, a shaft tapering to ~0.86 r, tie bands, a swelling bud)
function column(mb, cx, cz, y, r, h, lod, seg = 0) {
  const H = (t) => y + h * t, prof = [[r * 1.25, y, M.TRIM], [r * 1.25, y + 0.35], [r * 1.02, y + 0.4, M.MARBLE], [r * 1.16, H(0.05)], [r * 1.12, H(0.09)], [r * 1.0, H(0.14)], [r * 0.95, H(0.3)], [r * 0.86, H(0.72)],
    [r * 0.9, H(0.725), M.TRIM], [r * 0.9, H(0.745)], [r * 0.86, H(0.75), M.MARBLE], [r * 0.86, H(0.76), M.TRIM], [r * 0.9, H(0.765)], [r * 0.9, H(0.785)], [r * 0.85, H(0.79), M.MARBLE],
    [r * 1.0, H(0.83)], [r * 1.1, H(0.87)], [r * 1.07, H(0.91)], [r * 0.92, H(0.95)], [r * 0.72, H(0.975), M.TRIM], [r * 0.7, H(1)]];
  mb.eb = GLYPH; mb.lathe(prof, { seg: seg || (lod > 1 ? 6 : lod ? 10 : 16), cx, cz, crease: 40 }); mb.eb = 0;
  mb.mat = M.TRIM; mb.box(cx - r * 0.95, y + h, cz - r * 0.95, cx + r * 0.95, y + h + 0.45, cz + r * 0.95, lod ? 0 : 0.03);
}
// temple of size R facing +x: twin-towered pylon with a cornice, flagpole niches and a gate; a pair of obelisks in
// front; a court of papyrus columns under architraves; a sanctuary block behind. Pylon faces carved with glyphs.
// Returns { mesh, top }
function meshTemple(R, lod) {
  const mb = new MB(1 << 14), s = R / 18, H = 15 * s, px = R * 0.62;
  mb.mat = M.TERRACE; mb.box(-R * 1.05, -0.6, -R * 0.66, R * 1.2, 0.45, R * 0.66, 0.05, false);
  mb.mat = M.STEP; for (let i = 1; i < 3; i++) mb.box(R * 1.2, -0.6, -R * 0.2, R * 1.2 + 0.4 * (3 - i), 0.15 * i, R * 0.2, 0.02, false);
  // pylon: two battered towers either side of the gate
  for (const sd of [-1, 1]) {
    const cz = sd * R * 0.33; mb.mat = M.MARBLE; mb.eb = GLYPH;
    frustum(mb, px, cz, 2.6 * s, R * 0.27, 2.0 * s, R * 0.22, 0.45, 0.45 + H, false); mb.eb = 0;
    cornice(mb, px, cz, 2.0 * s, R * 0.22, 0.45 + H, s);
    // torus roll up the tower's corners and round it at ~55% height (after KitBash3D BldgMdMumificationTemple_A)
    if (!lod) {
      mb.mat = M.TRIM; const t = 0.55, hx = 2.6 * s - 0.6 * s * t, hz = R * 0.27 - R * 0.05 * t, yb = 0.45 + H * t, r = 0.22 * s;
      mb.tube([[px - hx, yb, cz - hz, r], [px + hx, yb, cz - hz, r], [px + hx, yb, cz + hz, r], [px - hx, yb, cz + hz, r], [px - hx, yb, cz - hz, r]], 6, false);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) mb.tube([[px + sx * 2.6 * s, 0.45, cz + sz * R * 0.27, r], [px + sx * 2.0 * s, 0.45 + H, cz + sz * R * 0.22, r]], 6, false);
    }
    if (!lod) { mb.mat = M.GOLD; for (const o of [-0.4, 0.4]) mb.tube([[px + 2.7 * s, 0.45, cz + o * R * 0.2, 0.18 * s], [px + 2.5 * s, 0.45 + H * 1.25, cz + o * R * 0.2, 0.12 * s]], 5); }
  }
  // gate: a dark doorway deep in the passage (the leaves open into shadow), jambs and lintel between the towers
  mb.mat = M.CORE; mb.box(px - 1.9 * s, 0.45, -R * 0.07, px - 1.6 * s, 0.45 + H * 0.12, R * 0.07, 0, false);
  mb.mat = M.MARBLE; mb.eb = GLYPH; mb.box(px - 1.8 * s, 0.45, -R * 0.11, px + 1.8 * s, 0.45 + H * 0.12, -R * 0.07, 0.04 * s, false); mb.box(px - 1.8 * s, 0.45, R * 0.07, px + 1.8 * s, 0.45 + H * 0.12, R * 0.11, 0.04 * s, false);
  mb.box(px - 1.8 * s, 0.45 + H * 0.12, -R * 0.11, px + 1.8 * s, 0.45 + H * 0.72, R * 0.11, 0.04 * s, false); mb.eb = 0;
  cornice(mb, px, 0, 1.8 * s, R * 0.11, 0.45 + H * 0.72, s * 0.8);
  // court: side walls, two rows of columns, architraves
  const ch = H * 0.62, cr = 0.75 * s, x0 = -R * 0.38, x1 = px - 3.4 * s, nc = max(3, round((x1 - x0) / (3.3 * s)));
  for (const sd of [-1, 1]) {
    mb.mat = M.MARBLE; mb.eb = GLYPH; frustum(mb, (x0 + px) / 2 - 1, sd * R * 0.58, (px - x0) / 2, 0.7 * s, (px - x0) / 2, 0.55 * s, 0.45, 0.45 + ch * 0.8, false); mb.eb = 0;
    cornice(mb, (x0 + px) / 2 - 1, sd * R * 0.58, (px - x0) / 2, 0.55 * s, 0.45 + ch * 0.8, s * 0.6);
    for (let i = 0; i <= nc; i++) column(mb, mix(x0, x1, i / nc), sd * R * 0.36, 0.45, cr, ch, lod);
    mb.mat = M.TRIM; mb.box(x0 - cr, 0.45 + ch + 0.45, sd * R * 0.36 - cr, x1 + cr, 0.45 + ch + 1.3 * s, sd * R * 0.36 + cr, lod ? 0 : 0.04);
  }
  // sanctuary behind the court
  const sx = -R * 0.72, sh = H * 0.7; mb.mat = M.MARBLE; mb.eb = GLYPH; frustum(mb, sx, 0, R * 0.33, R * 0.5, R * 0.3, R * 0.47, 0.45, 0.45 + sh, false); mb.eb = 0;
  cornice(mb, sx, 0, R * 0.3, R * 0.47, 0.45 + sh, s);
  // obelisks before the pylon
  const ob = meshObelisk(H * 1.35, 0.75 * s, true);
  for (const sd of [-1, 1]) { mb.mat = M.TRIM; mb.box(px + 5 * s - 1.2 * s, 0.45, sd * R * 0.2 - 1.2 * s, px + 5 * s + 1.2 * s, 1.5 * s + 0.45, sd * R * 0.2 + 1.2 * s, 0.05, false); mb.add(ob, px + 5 * s, 1.5 * s + 0.45, sd * R * 0.2); }
  return { mesh: mb.build(), top: 0.45 + H + 1.1 * s };
}

// the great pyramid (kit: BuildingB), 99 m high, in the project's black granite: plain faces, half PYR_HALF(y) wide at y; a
// gilt cap standing a hand proud of them, reaching lower at the corners, a triangle and a chevron in relief on each side
function meshPyramidCased() {
  const mb = new MB(1024), { face, gold } = kitTools(mb, 0), E = 0.12, Y0 = 79.56, Y1 = 81.6, H = (y) => PYR_HALF(y) + E, YA = (PYR_BASE + E) / PYR_RUN;
  mb.mat = M.MARBLE; mb.eb = COURSES; mb.ea = 255; { const a = PYR_HALF(-2.5), b = PYR_HALF(82.4); frustum(mb, 0, 0, a, a, b, b, -2.5, 82.4, false); } // (its head inside the cap)
  gold(); const l = hypot(1, PYR_RUN), nh = 1 / l, ny = PYR_RUN / l;
  for (const [ax, az] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    // a point on this side: u along it, at height y, d out from the cap's face; `at`: a direction, along and out
    const Q = (u, h, y) => (ax ? [ax * h, y, u] : [u, y, az * h]), P = (u, y, d = 0) => Q(u, H(y) + d * nh, y + d * ny), at = (u, h, y) => Q(u, h, y), out = at(0, nh, ny);
    face([P(-H(Y1), Y1), P(H(Y1), Y1), P(0, YA)], out); // the cap
    face([Q(-10, H(Y1), Y1), Q(10, H(Y1), Y1), Q(10, PYR_HALF(Y1) - 0.1, Y1), Q(-10, PYR_HALF(Y1) - 0.1, Y1)], [0, -1, 0]); // its foot between the corners
    for (const s of [-1, 1]) { const a = 12.2, b = 10, i0 = PYR_HALF(Y0) - 0.1, i1 = PYR_HALF(Y1) - 0.1; // a corner's skirt, its foot and its inner edge
      face([P(s * a, Y0), P(s * H(Y0), Y0), P(s * H(Y1), Y1), P(s * b, Y1)], out); face([Q(s * a, H(Y0), Y0), Q(s * H(Y0), H(Y0), Y0), Q(s * i0, i0, Y0), Q(s * a, i0, Y0)], [0, -1, 0]); face([Q(s * a, H(Y0), Y0), Q(s * b, H(Y1), Y1), Q(s * b, i1, Y1), Q(s * a, i0, Y0)], at(-s, 0, 0)); }
    const relief = (pts, open = -1) => { const cu = pts.reduce((t, p) => t + p[0], 0) / pts.length, cy = pts.reduce((t, p) => t + p[1], 0) / pts.length, D = 0.25; face(pts.map(([u, y]) => P(u, y, D)), out);
      pts.forEach((p, i) => { if (i === open) return; const q = pts[(i + 1) % pts.length], du = q[0] - p[0], dy = (q[1] - p[1]) * l, k = dy * ((p[0] + q[0]) / 2 - cu) - du * ((p[1] + q[1]) / 2 - cy) * l < 0 ? -1 : 1; face([P(...p), P(...q), P(...q, D), P(...p, D)], at(k * dy, k * du * ny, -k * du * nh)); }); }; // (open: an edge where two halves meet)
    relief([[-9.2, 84.75], [9.2, 84.75], [0.5, 92.75], [-0.5, 92.75]]); for (const s of [-1, 1]) relief([[s * 11.05, 84.75], [s * 13.25, 84.75], [s * 0.5, 97.3], [0, 97.3], [0, 95]], 3);
  }
  mb.eb = mb.ea = 0; return mb.build();
}
// freestanding monumental gate, front and back facing -z/+z: two carved piers and a lintel, slightly battered, a torus
// roll up the corners, a cavetto cornice, a gold winged sun disc on the cornice over the opening on both faces.
// W wide, D deep, H to the top of the cornice; the opening a third of the width and ~2/3 of the height.
function meshGate(W = 14, D = 5, H = 22, lod = 0) {
  const mb = new MB(4096), w = W / 2, d = D / 2, ow = W / 6, oh = H * 0.62, hc = H - 3.3, pc = (w + ow) / 2, ph = (w - ow) / 2;
  mb.mat = M.MARBLE; mb.eb = GLYPH; mb.ea = 30; // glyphs ~2.2x their normal size: registers of relief legible from the avenue
  for (const sd of [-1, 1]) frustum(mb, sd * pc, 0, ph, d, ph - 0.15, d - 0.1, 0, hc, false); // piers
  mb.box(-ow - 0.2, oh, -d + 0.1, ow + 0.2, hc, d - 0.1, 0); // lintel over the opening
  mb.eb = mb.ea = 0;
  // torus roll up the four outer corners and across under the cornice
  if (!lod) { mb.mat = M.TRIM; for (const sx of [-1, 1]) for (const sz of [-1, 1]) mb.tube([[sx * w, 0, sz * d, 0.28], [sx * (w - 0.15), hc, sz * (d - 0.1), 0.26]], 10, false); }
  cornice(mb, 0, 0, w - 0.1, d - 0.05, hc, 3); // a deep, flaring cavetto over its torus roll
  mb.mat = M.TRIM; mb.box(-w - 0.4, -0.4, -d - 0.6, w + 0.4, 0.25, d + 0.6, 0.05); // threshold platform
  // winged sun disc on the cavetto, both faces
  mb.mat = M.GOLD;
  for (const sz of [-1, 1]) {
    // on the cavetto's face, which leans out ~0.9 m over its height: disc and wings set on that slope
    const z = sz * (d + 0.85), y = hc + 1.7;
    const n = lod ? 12 : 24, ring = []; for (let i = 0; i < n; i++) { const a = i / n * TAU; ring.push([1.25 * cos(a), y + 1.25 * sin(a), z + sz * 0.25]); }
    mb.poly(ring, [0, 0, sz], 1); // disc face
    mb.tube([...ring, ring[0]].map((p) => [p[0], p[1], p[2] - sz * 0.1, 0.12]), 4, false); // its rim
    // wings: three tiers of feathers, the lower ones shorter, curving slightly up at the tips; a uraeus each side
    for (const sx of [-1, 1]) for (let k = 0; k < 3; k++) {
      const x0 = sx * 1.2, len = 5.2 - k * 1.2, y0 = y + 0.5 - k * 0.42, zz = z + sz * (0.12 - k * 0.04);
      const xs = [x0, x0 + sx * len * 0.5, x0 + sx * len];
      mb.poly([[xs[0], y0 + 0.38, zz], [xs[1], y0 + 0.36, zz], [xs[2], y0 + 0.5, zz], [xs[2], y0 + 0.2, zz], [xs[1], y0, zz], [xs[0], y0, zz]], [0, 0, sz], 1);
      if (!lod) for (let f = 1; f < 8; f++) { const xf = x0 + sx * len * f / 8; mb.box(min(xf, xf + sx * 0.04), y0, zz - 0.03, max(xf, xf + sx * 0.04), y0 + 0.36, zz + sz * 0.05, 0); } // feather ribs
    }
  }
  return mb.build();
}
// one bay of the avenue colonnade, rows along z: a papyrus-bud column (after KitBash3D PropColumn_D, ~2.4x) on a square
// plinth, carrying its length L of a continuous architrave with a cornice
function meshColonnadeBay(L, lod) {
  const mb = new MB(2048), r = 1.05, h = 11.5;
  mb.mat = M.TRIM; mb.box(-1.45, 0, -1.45, 1.45, 0.7, 1.45, lod ? 0 : 0.05);
  column(mb, 0, 0, 0.7, r, h, lod, [28, 14, 8][lod]);
  const y = 0.7 + h + 0.45; mb.mat = M.MARBLE; mb.eb = GLYPH; mb.box(-1.0, y, -L / 2, 1.0, y + 1.4, L / 2, 0); mb.eb = 0;
  if (!lod) { mb.mat = M.TRIM; mb.box(-1.15, y + 1.4, -L / 2, 1.15, y + 1.75, L / 2, 0.06); mb.box(-1.25, y + 1.75, -L / 2, 1.25, y + 1.95, L / 2, 0.03); }
  return mb.build();
}
// a prism: the convex outline pts ([x, y], counter-clockwise) extruded along z from z0 to z1, around x = cx
function extrude(mb, pts, cx, z0, z1, ends = true) {
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length], ex = b[0] - a[0], ey = b[1] - a[1], l = hypot(ex, ey) || 1, n = [ey / l, -ex / l, 0];
    mb.quad(mb.v(cx + a[0], a[1], z0, ...n), mb.v(cx + b[0], b[1], z0, ...n), mb.v(cx + b[0], b[1], z1, ...n), mb.v(cx + a[0], a[1], z1, ...n));
  }
  if (ends) { mb.poly(pts.map((p) => [cx + p[0], p[1], z0]), [0, 0, -1], 1); mb.poly(pts.map((p) => [cx + p[0], p[1], z1]), [0, 0, 1], 1); }
}
// a pointed (ogival) arch outline, hw half wide, vertical sides from y0 to the springing ys, two arcs of radius 1.6 hw
// meeting at the apex (ys + 1.48 hw); counter-clockwise from the right foot
function ogive(hw, ys, y0 = 0, n = 8, k = 1.6) { // (k: arc radius / hw; the rise is hw * sqrt(2k - 1))
  const R = k * hw, c = R - hw, ta = Math.acos(c / R), pts = [[hw, y0]];
  for (let k = 0; k <= n; k++) { const t = ta * k / n; pts.push([-c + R * cos(t), ys + R * sin(t)]); }
  for (let k = n - 1; k >= 0; k--) { const t = ta * k / n; pts.push([c - R * cos(t), ys + R * sin(t)]); }
  pts.push([-hw, y0]); return pts;
}
// unlit fire bowl after the kit's FireBowlA (lost city: ash and charred logs, no flame): a shallow, wide bronze dish
// standing on the ground, r across its rim, about 0.4 r tall, a low domed heap of ash in it, three logs across it
function fireBowl(mb, x, y, z, r, seg = 12) {
  mb.mat = M.ALLOY; mb.eb = mb.ea = 0;
  mb.lathe([[r * 0.55, y], [r * 0.8, y + r * 0.12], [r * 0.97, y + r * 0.3], [r, y + r * 0.36], [r * 0.93, y + r * 0.36], [r * 0.86, y + r * 0.298]], { seg, cx: x, cz: z, crease: 40 }); /* (no bottom: it stands on the slab; inside, down only to the ash) */
  mb.mat = M.CORE; mb.lathe([[r * 0.86, y + r * 0.298], [r * 0.6, y + r * 0.36], [r * 0.3, y + r * 0.4], [0, y + r * 0.42]], { seg, cx: x, cz: z, crease: 60 }); // ash, a low mound just above the rim
  mb.mat = M.BARK; for (const a of [0.3, 1.4, 2.6]) mb.tube([[x + cos(a) * r * 0.55, y + r * 0.3, z + sin(a) * r * 0.55, r * 0.07], [x - cos(a) * r * 0.45, y + r * 0.46, z - sin(a) * r * 0.45, r * 0.06]], 5);
}
// the kit complex's entrance (after KitBash3D BldgLgPyramid_A's BuildingA, ~2.4x, measured off its front and side
// elevations). Front faces -z, the wall line at z = 0:
// - centre: no block, a tall arch with a domed (rounded-pointed) head, a proud sandstone frame round a white panel,
//   two nested rectangular door frames and a narrow pointed doorway; a tapered drop and bars round a gilt disc in the
//   head, a stone disc on the apex
// - either side: a tower battered on its OUTER face only (the inner face plumb), framed by thin sandstone fillets, a
//   tapered pendant under a striped cavetto with a gilt torus and an overhanging slab, a striped red band low down, a
//   carved band at its foot, an unlit fire bowl on top; plain walls with ochre cartouche slots between
// - behind: the hall's boat-shaped roof, rising in a long curve from the ground at the back to the arch's head
// the great pyramid's measure (kit): half its width at height y
const PYR_BASE = 106.88, PYR_RUN = 1.0786;
function PYR_HALF(y) { return PYR_BASE - PYR_RUN * y; }
// its south face in the entrance's own frame (it stands at z KP.entranceZ): z on the face at height y
const PYR_FACE = (y) => -PYR_HALF(y) - KP.entranceZ;
// the pyramid's face on its front side, as the entrance's own z (its wall line at 0) at height y
const PYR_Z = (y) => PYR_FACE(y) + KP.entranceZ;
// the entrance (kit: BuildingA), rebuilt from its measured sections, in the complex's own z (its front faces -z) and mirrored
// about x = 0; returned about KP.entranceZ. Everything runs on into the pyramid, a stone band following the face round it. In all:
// - an arch 48 m high in a thick stone frame, a battered door in it, a passage behind; a long hall falling back to the pyramid
// - a tower either side, its outer face battered, a deep niche in it, a striped cornice, a fire bowl on top
// - between tower and arch a wall in two steps with gilt slots; behind the towers blocks sloping down to the pyramid
function meshKitEntrance(lod) {
  const mb = new MB(1 << 16); mb.fr = [0, 0, -KP.entranceZ, 1, 0, 1];
  // every face is cut off at the pyramid's own, a finger's breadth inside it (what runs on into it is never seen)
  const upTo = (p, f) => { const d = p.map(f), q = []; if (d.every((v) => v <= 0)) return p; p.forEach((a, i) => { const j = (i + 1) % p.length, b = p[j]; if (d[i] <= 0) q.push(a); if ((d[i] < 0 && d[j] > 0) || (d[i] > 0 && d[j] < 0)) { const t = d[i] / (d[i] - d[j]); q.push(a.map((v, k) => v + (b[k] - v) * t)); } }); return q; }; // (the part of p where f <= 0)
  const clip = (p) => upTo(p, ([, y, z]) => z - PYR_Z(y) - 0.02);
  const K = kitTools(mb, lod, clip), { white, red, tan, gold, pave, stone, glyphs, ink, face, solid, rect, block, batter, bar, plate, cornice } = K;
  const X = [1, 0, 0], UP = [0, 1, 0], F = [0, 0, -1], B = [0, 0, 1];
  // a wall's courses from its foot up: plain stone, an inscribed band, white, a band of painted reeds, white; P(u, y) places it
  const COURSES_ = [[-2, 1.55, 'stone'], [1.55, 5.15, 'glyphs'], [5.15, 7.5, 'white'], [7.5, 8.5, 'reeds'], [8.5, 99, 'white']];
  const courses = (P, u0, u1, out, y0, y1) => { const at = (u, y) => (typeof u === 'function' ? u(y) : u); for (const [a0, b0, m] of COURSES_) { const a = max(a0, y0), b = min(b0, y1); if (b - a < 1e-3) continue; const ql = (s, t) => [P(mix(at(u0, a), at(u1, a), s), a), P(mix(at(u0, a), at(u1, a), t), a), P(mix(at(u0, b), at(u1, b), t), b), P(mix(at(u0, b), at(u1, b), s), b)];
    if (m === 'reeds' && !lod) { const n = max(1, round(abs(at(u1, a) - at(u0, a)) / 0.4)); for (let i = 0; i < n; i++) { ink(i % 8); face(ql(i / n, (i + 1) / n), out); } } else { if (m === 'reeds') red(); else K[m](); face(ql(0, 1), out); } } };
  const ZF = -130.65, ZB = -118.42, OX = (y) => 34 - 0.2687 * y, TOP = 31.43, FL = 0.32;
  // the platform it stands on, and the way in
  stone(); block(-36.1, 36.1, -1.5, FL, -133.7, -122.1); pave(); face(rect(-2.14, 2.14, FL, -122.1, -70), UP);
  for (const s of [-1, 1]) {
    const SX = [s, 0, 0], NX = [-s, 0, 0], E = [s * 0.966, 0.26, 0], fx = (z) => (x, y, d = 0) => [s * x, y, z - d], bx = (z) => (x, y, d = 0) => [s * x, y, z + d], oz = (z, y, d = 0) => [s * (OX(y) + d), y, z], iz = (z, y, d = 0) => [s * (14 - d), y, z];
    const slab = (x0, x1, ...r) => block(min(s * x0, s * x1), max(s * x0, s * x1), ...r);
    // ---- the tower: front, back, inner side, outer side with its niche
    courses(fx(ZF), 14, OX, F, -2, 29.2); courses(bx(ZB), 14, OX, B, -2, 29.2); courses(iz, ZF, ZB, NX, -2, 29.2);
    const Z0 = -127.79, Z1 = -126.22, YN = 15.07; courses(oz, ZF, Z0, E, -2, YN); courses(oz, Z1, -123.3, E, -2, 7.5); courses(oz, -119.9, ZB, E, -2, 7.5); /* (the enclosure wall runs into it between) */ courses(oz, Z1, ZB, E, 7.5, YN); courses(oz, ZF, ZB, E, YN, 29.2);
    K.unpaint(); { const xb = 30.33, yb = 13.66; /* (where the plumb back meets the battered face) */ face([[s * xb, -2, Z0], [s * xb, -2, Z1], [s * xb, yb, Z1], [s * xb, yb, Z0]], SX); for (const [z, o] of [[Z0, B], [Z1, F]]) face([[s * xb, -2, z], oz(z, -2), oz(z, yb)], o); face([[s * xb, yb, Z0], [s * xb, yb, Z1], oz(Z1, YN), oz(Z0, YN)], SX); }
    stone(); for (const [a, b] of [[-128.68, Z0], [Z1, -125.33]]) { const q = (d) => [oz(a, -1, d), oz(b, -1, d), oz(b, 14.9, d), oz(a, 14.9, d)]; solid(q(0), q(0.55)); } { const q = (d) => [oz(-128.75, 14.83, d), oz(-125.29, 14.83, d), oz(-125.29, 15.82, d), oz(-128.75, 15.82, d)]; solid(q(-0.2), q(0.62)); }
    if (!lod) { red(); const xo = (y) => OX(y) - 0.72; for (const P of [fx(ZF), bx(ZB)]) { bar(P, [15.07, -1], [15.07, 27.75]); bar(P, [xo(-1), -1], [xo(27.75), 27.75]); bar(P, [14.97, 27.85], [xo(27.85) + 0.1, 27.85]); }
      for (const z of [-129.9, -119.1]) bar(oz, [z, -1], [z, 27.75]); bar(oz, [-130, 27.85], [-119, 27.85]); bar(iz, [-129.65, -1], [-129.65, 27.85]); }
    // its cornice, all the way round; the roof inside the rim, four marks on it, the bowl
    { const x0 = s * 14, x1 = s * 26.2; cornice([[x0, TOP, ZF], [x1, TOP, ZF], [x1, TOP, ZB], [x0, TOP, ZB], [x0, TOP, ZF]], [F, SX, B, NX], 0.935);
      white(); face(rect(min(x0, x1) - 0.08, max(x0, x1) + 0.08, 31, ZF - 0.08, ZB + 0.08), UP); red(); const cx = s * 20.12, cz = -124.54; for (const a of [-1, 1]) for (const b of [-1, 1]) plate([[3, 3.25], [3.25, 3], [5.25, 5], [5, 5.25]].map(([u, v]) => [cx + a * u, cz + b * v]), 30.9, 31.1);
      fireBowl(mb, cx, 31, cz, 2.8, lod ? 8 : 14); mb.eb = mb.ea = 0; }
    // the stone keys hanging from its slab, on the front and on the outer side
    stone(); { const q = (h, y, z) => [[s * 20.13 - h, y, ZF + 0.1], [s * 20.13 + h, y, ZF + 0.1], [s * 20.13 + h, y, z], [s * 20.13 - h, y, z]]; solid(q(0.46, 16.9, -131.12), q(1.1, 30.6, -131.77), []); const r = (h, y) => [[s * 25.6, y, -124.54 - h], [s * 27.6, y, -124.54 - h], [s * 27.6, y, -124.54 + h], [s * 25.6, y, -124.54 + h]]; solid(r(1.25, 25.14), r(1.67, 30.6), []); }
    // ---- the wall beside the arch: a pier against the tower, then a panel with two slots, both with sloping tops
    const ZP = -128.32, ZW = -127.7, ZM = -127.05; courses(fx(ZP), 12.35, 14, F, -2, 25.2); white(); face([[s * 12.35, 25.2, ZP], [s * 14, 25.2, ZP], [s * 14, 25.8, ZP]], F); face([[s * 12.35, 25.2, ZP], [s * 14, 25.8, ZP], [s * 14, 25.8, ZM], [s * 12.35, 25.2, ZM]], UP);
    courses((z, y) => [s * 12.35, y, z], ZP, ZM, NX, -2, 25.2);
    { const cx = 10.15, R = 0.7, n = lod ? 4 : 10, xs = Array.from({ length: n + 1 }, (_, i) => cx - R * cos(i / n * PI)), h = xs.map((x) => sqrt(max(0, R * R - (x - cx) ** 2))), P = (x, y) => [s * x, y, ZW], G = [9.4, 9.9, 13.15, 14.6, 21.75, 22.6]; // (G: the levels its slots start and end at)
      courses(fx(ZW), 7.7, 12.35, F, -2, G[0]); white(); for (const [a, b] of [[7.7, cx - R], [cx + R, 12.35]]) face([P(a, G[0]), P(b, G[0]), P(b, G[5]), P(a, G[5])], F); face([P(7.7, G[5]), P(12.35, G[5]), P(12.35, 24.35), P(7.7, 22.95)], F); face([[s * 7.7, 22.95, ZW], [s * 12.35, 24.35, ZW], [s * 12.35, 24.35, ZM], [s * 7.7, 22.95, ZM]], UP);
      for (let i = 0; i < n; i++) { const a = xs[i], b = xs[i + 1], ha = h[i], hb = h[i + 1]; white(); for (const [y0, ya, y1, yb] of [[G[0], 0, G[1] + R, -1], [G[2] - R, 1, G[3] + R, -1], [G[4] - R, 1, G[5], 0]]) face([P(a, y0 + ya * ha), P(b, y0 + ya * hb), P(b, y1 + yb * hb), P(a, y1 + yb * ha)], F);
        for (const [y0, y1] of [[G[1], G[2]], [G[3], G[4]]]) for (const [y, k] of [[y0 + R, -1], [y1 - R, 1]]) { const p = P(a, y + k * ha), q = P(b, y + k * hb); face([p, q, [q[0], q[1], ZW + 0.18], [p[0], p[1], ZW + 0.18]], [-s * ((a + b) / 2 - cx), -k * (ha + hb) / 2, 0]); } }
      for (const [y0, y1] of [[G[1], G[2]], [G[3], G[4]]]) { white(); for (const k of [-1, 1]) face([P(cx + k * R, y0 + R), P(cx + k * R, y1 - R), [s * (cx + k * R), y1 - R, ZW + 0.18], [s * (cx + k * R), y0 + R, ZW + 0.18]], [-s * k, 0, 0]); gold(); face([...xs.map((x, i) => [s * x, y0 + R - h[i], ZW + 0.18]), ...xs.map((x, i) => [s * x, y1 - R + h[i], ZW + 0.18]).reverse()], F); } }
    // ---- the block behind the tower, flat, then sloping into the pyramid; a false door in its side, red frames; a stone step on it
    const SL = 0.337, top = (z) => 26.85 - SL * max(0, z + 116.85), top2 = (z) => 30.2 - SL * max(0, z + 117.2), ZE = -78, XB = 19, O = (z, y, d = 0) => [s * (XB + d), y, z], D0 = -105.81, D1 = -104.23, YD = 20.7;
    white(); face([[s * 7.7, 22.9, ZM], [s * 14.1, 22.9, ZM], [s * 14.1, 26.85, ZM], [s * 7.7, 26.85, ZM]], F); for (const [a, b] of [[ZM, -116.85], [-116.85, ZE]]) face([[s * 7.7, top(a), a], [s * XB, top(a), a], [s * XB, top(b), b], [s * 7.7, top(b), b]], UP);
    face([O(ZB, -2), O(-116.85, -2), O(-116.85, 26.85), O(ZB, 26.85)], SX); face([O(-116.85, -2), O(D0, -2), O(D0, top(D0)), O(-116.85, 26.85)], SX); face([O(D0, YD), O(D1, YD), O(D1, top(D1)), O(D0, top(D0))], SX); face([O(D1, -2), O(ZE, -2), O(ZE, top(ZE)), O(D1, top(D1))], SX);
    K.unpaint(); face([O(D0, -2, -1.05), O(D1, -2, -1.05), O(D1, YD, 0), O(D0, YD, 0)], SX); for (const [z, o] of [[D0, B], [D1, F]]) face([O(z, -2, -1.05), O(z, -2), O(z, YD)], o);
    stone(); for (const [a, b] of [[-106.69, D0], [D1, -103.35]]) { const q = (d) => [O(a, -1, d), O(b, -1, d), O(b, top(b) - 1.9, d), O(a, top(a) - 1.9, d)]; solid(q(0), q(0.26)); } { const q = (d) => [O(-106.77, 20.75, d), O(-103.31, 20.23, d), O(-103.31, 21.9, d), O(-106.77, 22.56, d)]; solid(q(0), q(0.22)); }
    if (!lod) { red(); const t = (z) => top(z) - 1.35, zf = (y) => PYR_Z(y) - 1.6; let y1 = 15; for (let i = 0; i < 30; i++) y1 = t(zf(y1)); let y0 = 5; for (let i = 0; i < 60; i++) y0 += (-102.55 - zf(y0)) * 0.5; bar(O, [-116.7, -1], [-116.7, t(-116.7)]); bar(O, [-107.5, -1], [-107.5, t(-107.5)]); bar(O, [-116.8, t(-116.8)], [-107.4, t(-107.4)]); bar(O, [-102.55, y0], [-102.55, t(-102.55)]); bar(O, [-102.65, t(-102.65)], [zf(y1), y1]); bar(O, [-102.55, y0], [zf(y1), y1]); }
    stone(); { const xa = 7.5, xb = 10.72, z0 = -119.55; face([[s * xa, 26, z0], [s * xb, 26, z0], [s * xb, 30.2, z0], [s * xa, 30.2, z0]], F); for (const [a, b] of [[z0, -117.2], [-117.2, ZE + 4]]) { face([[s * xa, top2(a), a], [s * xb, top2(a), a], [s * xb, top2(b), b], [s * xa, top2(b), b]], UP); face([[s * xb, top(a) - 0.6, a], [s * xb, top(b) - 0.6, b], [s * xb, top2(b), b], [s * xb, top2(a), a]], SX); } }
    // ---- the hall: plumb walls, a pointed roof, its ridge bowed and then straight; reeds painted by the ridge, carving below
    const RZ = (lod ? [-130, -121, -113.6, -66] : [-130, -126, -123, -120, -117, -113.6, -66]), rg = (z) => (z > -113.6 ? 46.17 - 0.319 * (z + 113.6) : 48.31 - 0.0079 * max(0, z + 130) ** 2), HS = [[7.94, -50], [7.94, -13.45], [7.1, -10.56], [6.1, -7.98], [5.1, -5.84], [4.07, -3.94], [2.9, -2.1], [2.24, -1.17], [2.53, -0.95], [2.53, -0.75], [1.85, 0], [0, 0]];
    for (let j = 0; j + 1 < RZ.length; j++) for (let i = 0; i + 1 < HS.length; i++) { const [za, zb] = [RZ[j], RZ[j + 1]], [p, q] = [HS[i], HS[i + 1]], V = ([x, d], z) => [s * x, max(-2, rg(z) + d), z], nx = q[1] - p[1], ny = p[0] - q[0], out = [s * nx, ny, 0], reeds = i === 5 || i === 6;
      if (reeds && !lod) { const n = round((zb - za) / 0.75), l = hypot(nx, ny), on = (c, e) => [c[0] + (q[0] - p[0]) / l * e, c[1] + (q[1] - p[1]) / l * e], p1 = i === 5 ? on(p, -0.02) : p, q1 = i === 6 ? on(q, 0.03) : q; /* (lapping the long faces either side: no pinholes along the seam) */ for (let k = 0; k < n; k++) { ink(k); const a = mix(za, zb, k / n), b = mix(za, zb, (k + 1) / n); face([V(p1, a), V(p1, b), V(q1, b), V(q1, a)], out); } continue; }
      if (reeds) red(); else if (i > 1 && i < 5) glyphs(); else tan(); face([V(p, za), V(p, zb), V(q, zb), V(q, za)], out); }
    // the band where it all meets the pyramid: along the block's side and top, the step, the hall's wall and its roof
    { const on = (f) => { let y = 20; for (let i = 0; i < 60; i++) y = f(PYR_Z(y)); return y; }, ya = on(top), yb = on(top2), S = [[XB, -1.5], [XB, ya], [10.72, ya], [10.72, yb], [7.94, yb], ...HS.slice(1, 7).map(([x, d]) => [x, on((z) => rg(z) + d)])], w = 0.28, L = S.length - 1; stone();
      const nr = S.slice(1).map((q, i) => { const l = hypot(q[0] - S[i][0], q[1] - S[i][1]); return [(q[1] - S[i][1]) / l, (S[i][0] - q[0]) / l]; }), off = S.map((_, i) => { const a = nr[max(0, i - 1)], b = nr[min(L - 1, i)], c = 1 + a[0] * b[0] + a[1] * b[1]; return [(a[0] + b[0]) / c, (a[1] + b[1]) / c]; });
      const at = (i, k, dz) => { const x = S[i][0] + off[i][0] * k, y = S[i][1] + off[i][1] * k; return [s * x, y, PYR_Z(y) + dz]; }; for (let i = 0; i < L; i++) { const n = nr[i]; face([at(i, w, -0.75), at(i + 1, w, -0.75), at(i + 1, w, 0.4), at(i, w, 0.4)], [s * n[0], n[1], 0]); face([at(i, -0.02, -0.75), at(i + 1, -0.02, -0.75), at(i + 1, w, -0.75), at(i, w, -0.75)], F); } }
    // ---- the arch's front: its frame, thick and rounded, swept up one side and over the crown
    { const A = [[7.94, -2], [7.94, 34.86], [7.1, 37.75], [6.1, 40.33], [5.1, 42.47], [4.07, 44.37], [2.9, 46.21], [1.95, 47.55], [0, 47.85]], L = A.length - 1, nr = A.slice(1).map((q, i) => { const l = hypot(q[0] - A[i][0], q[1] - A[i][1]); return [(q[1] - A[i][1]) / l, (A[i][0] - q[0]) / l]; });
      const off = A.map((_, i) => { if (i === L) return [0, 1]; const a = nr[max(0, i - 1)], b = nr[i], c = 1 + a[0] * b[0] + a[1] * b[1]; return [(a[0] + b[0]) / c, (a[1] + b[1]) / c]; });
      const C = lod ? [[-0.94, -130.1], [-0.94, -131.02], [0.45, -131.02], [0.45, -129.65], [-0.05, -129.65]] : [[-0.94, -130.1], [-0.94, -130.72], [-0.82, -130.93], [-0.6, -131.02], [0.1, -131.02], [0.33, -130.93], [0.45, -130.72], [0.45, -129.65], [-0.05, -129.65]], at = (i, [k, z]) => [s * (A[i][0] + off[i][0] * k), A[i][1] + off[i][1] * k, z];
      stone(); for (let i = 0; i < L; i++) for (let j = 0; j + 1 < C.length; j++) { const [p, q] = [C[j], C[j + 1]], a = q[1] - p[1], b = q[0] - p[0]; face([at(i, p), at(i + 1, p), at(i + 1, q), at(i, q)], [s * nr[i][0] * a, nr[i][1] * a, -b]); } }
    // its face, the door in it and the passage; a frame of stone round the door, red rods beside it
    const ZA = -130.17, P = fx(ZA), DO = [[2.14, -2], [2.14, 19.7], [0.3, 24.37], [0, 24.37]]; white();
    face([P(2.14, -2), P(7.1, -2), P(7.1, 19.7), P(2.14, 19.7)], F); face([P(2.14, 19.7), P(7.1, 19.7), P(7.1, 24.37), P(0.3, 24.37)], F); face([P(0, 24.37), P(7.1, 24.37), P(7.1, 34.9), P(6.3, 37.6), P(5.3, 40.1), P(4.3, 42.1), P(3.3, 44), P(2.1, 45.9), P(1.6, 47.1), P(0, 47.1)], F);
    K.unpaint(); for (let i = 0; i < 3; i++) { const [a, b] = [DO[i], DO[i + 1]], o = [-s * (b[1] - a[1]), b[0] - a[0], 0]; face([[s * a[0], a[1], ZA], [s * b[0], b[1], ZA], [s * b[0], b[1], -72], [s * a[0], a[1], -72]], o); }
    stone(); { const I = [[1.97, -1], [1.97, 19.66], [0.24, 24.2], [0, 24.2]], Q = [[2.68, -1], [2.68, 19.85], [0.62, 24.87], [0, 24.87]]; for (let i = 0; i < 3; i++) { const q = (d) => [P(...I[i], d), P(...Q[i], d), P(...Q[i + 1], d), P(...I[i + 1], d)]; solid(q(-0.25), q(0.24), []); } }
    if (!lod) { red(); for (const [x, y] of [[3.55, 26.1], [6.08, 29.4]]) { bar(P, [x, -1], [x, y + 0.1]); bar(P, [0, y], [x - 0.1, y]); } }
    // the stone wings over the door, a red stripe across; gilt stars
    stone(); { const q = (d) => [P(1.95, 31.75, d), P(7.2, 30.86, d), P(7.2, 35.16, d), P(1.95, 34.3, d)]; solid(q(0), q(0.5)); } red(); bar((u, v, d) => P(u, v, 0.5 + d), [1.97, 33.05], [7, 33.05], 0.42, 0.04);
    const star = (x, y, r, t) => { const c = P(x, y, 0.2), T = Array.from({ length: 8 }, (_, i) => { const a = t + i * PI / 4, l = i & 1 ? r * 0.38 : r; return P(x + l * cos(a), y + l * sin(a), 0.1); }); gold(); for (let i = 0; i < 8; i++) { const a = T[i], b = T[(i + 1) % 8]; face([c, a, b], F); face([a, b, [b[0], b[1], ZA], [a[0], a[1], ZA]], [(a[0] + b[0]) / 2 - s * x, (a[1] + b[1]) / 2 - y, 0]); } };
    star(2.45, 37.65, 1.4, 1.2); if (s > 0) star(0, 33.4, 1.15, PI / 4 + 0.12);
  }
  // the stone wedge hanging from the crown, the gilt disc under it, the sun on top
  { const P = (x, y, d = 0) => [x, y, -130.17 - d], wedge = (h0, h1, d0, d1, y0 = 38.88) => { const q = (d) => [P(-h0, y0, d), P(h0, y0, d), P(h1, 47.05, d), P(-h1, 47.05, d)]; solid(q(d0), q(d1)); }; stone(); wedge(1.3, 2.05, 0, 0.5); red(); wedge(0.42, 0.52, 0.5, 0.55, 38.9);
    const disc = (y, r, z0, z1, back) => { const n = lod ? 10 : 24, C = (z) => Array.from({ length: n }, (_, i) => [r * cos(i / n * TAU), y + r * sin(i / n * TAU), z]), a = C(z0), b = C(z1); face(a, F); if (back) face(b, B); for (let i = 0; i < n; i++) { const j = (i + 1) % n; face([a[i], a[j], b[j], b[i]], [a[i][0] + a[j][0], a[i][1] + a[j][1] - 2 * y, 0]); } };
    gold(); disc(36.1, 0.98, -130.3, -130.17, false); disc(50.5, 1.35, -131.09, -130.64, true); solid([[-1.13, 48.15, -130.74], [1.13, 48.15, -130.74], [1.13, 48.15, -126.1], [-1.13, 48.15, -126.1]], [[-0.4, 50.7, -130.66], [0.4, 50.7, -130.66], [0.4, 50.7, -130.2], [-0.4, 50.7, -130.2]]); }
  // the gilt horns on the ridge where it meets the pyramid
  gold(); { let y = 34; for (let i = 0; i < 60; i++) y = 46.17 - 0.319 * (PYR_Z(y) + 113.6); const z = PYR_Z(y), Q = (p, w) => { const O = p.map(([dz, dy]) => [z + dz, y + dy]), cz = O.reduce((s, q) => s + q[0], 0) / O.length, cy = O.reduce((s, q) => s + q[1], 0) / O.length;
    const show = (p, k, out) => { p = upTo(p, ([, v, u]) => 46.17 - 0.319 * (u + 113.6) - k - v); if (p.length > 2) face(p, out); }; // (only what stands out of the hall's roof, k below its ridge there)
    for (const s of [-1, 1]) show(O.map(([a, b]) => [s * w, b, a]), 0.6, [s, 0, 0]);
    O.forEach((a, i) => { const b = O[(i + 1) % O.length]; if (abs(a[0] - z + 2.4) + abs(b[0] - z + 2.4) < 1e-6) return; /* (where the two pieces meet) */ const n = [b[1] - a[1], a[0] - b[0]], k = n[0] * ((a[0] + b[0]) / 2 - cz) + n[1] * ((a[1] + b[1]) / 2 - cy) < 0 ? -1 : 1;
      const deep = [a, b].some(([u, v]) => v < 46.17 - 0.319 * (u + 113.6)); for (const [x0, x1, e] of deep ? [[-w, -1.83, 0.6], [-1.83, 1.83, 0.02], [1.83, w, 0.6]] : [[-w, w, 9]]) show([[x0, a[1], a[0]], [x1, a[1], a[0]], [x1, b[1], b[0]], [x0, b[1], b[0]]], e, [0, k * n[1], k * n[0]]); }); }; Q([[-7.6, 1.3], [-4.8, 3.2], [-2.4, 2.1], [-2.4, 0], [-7.4, 1.1]], 2.3); Q([[-2.4, 0], [-2.4, 2.1], [0.6, 3], [4, 3], [4, 0]], 2.3); }
  mb.fr = null; mb.eb = mb.ea = 0; return mb.build();
}
// an urn of coals beside the entrance's door (kit: TorchBowl), 2.8 m tall
function meshKitUrn() {
  const mb = new MB(512), L = (p) => mb.lathe(p, { seg: 14, cx: 0, cz: 0, crease: 40 }); paint(mb, RED);
  L([[0, 0], [0.55, 0], [0.55, 0.14], [0.42, 0.24], [0.4, 0.4], [0.5, 1.5], [0.56, 1.9], [0.7, 2.2], [0.7, 2.34], [0.6, 2.34], [0.5, 2.15], [0, 2.1]]);
  paint(mb, OCHRE); for (const [y, r] of [[0.55, 0.415], [1.62, 0.52]]) L([[r - 0.02, y], [r + 0.035, y], [r + 0.045, y + 0.14], [r, y + 0.14]]);
  unpaint(mb, M.CORE); L([[0.52, 2.18], [0.3, 2.42], [0, 2.5]]); return mb.build();
}
// the tools the complex's buildings are made with: pigments and stones, flat faces turned the right way, closed solids, slabs
// proud of a wall, painted reeds, and the kit's cornice swept along a path
function kitTools(mb, lod, clip) { // (clip: what to keep of a face's corners, before it is laid)
  const white = () => paint(mb, WHITE), red = () => paint(mb, RED), tan = () => unpaint(mb, M.TRIM), gold = () => unpaint(mb, M.GOLD), pave = () => unpaint(mb, M.PAVE), stone = () => { mb.mat = M.MARBLE; mb.eb = 0; mb.ea = WEATHERED; }, glyphs = () => { mb.mat = M.MARBLE; mb.eb = GLYPH; mb.ea = 12; };
  const sub = (a, b) => a.map((v, i) => v - b[i]), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], lin = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
  // a flat convex face, its corners in order round it, turned to face `out`
  const face = (p, out) => { if (clip) p = clip(p); p = p.filter((v, i) => { const w = p[(i || p.length) - 1]; return hypot(v[0] - w[0], v[1] - w[1], v[2] - w[2]) > 1e-5; }); if (p.length < 3) return; /* (corners that coincide) */ let n = vnorm(vcross(sub(p[1], p[0]), sub(p[2], p[0]))); if (dot(n, out) < 0) { p = p.slice().reverse(); n = n.map((v) => -v); } mb.poly(p, n, 1); };
  // a six-sided solid from its foot's four corners and its head's; skip: 0 foot, 1 head, 2-5 sides
  const solid = (A, B, skip = [0]) => { const all = [...A, ...B], c = [0, 1, 2].map((k) => all.reduce((s, p) => s + p[k], 0) / 8), F = [A, B, ...[0, 1, 2, 3].map((i) => [A[i], A[(i + 1) % 4], B[(i + 1) % 4], B[i]])];
    F.forEach((f, i) => { if (!skip.includes(i)) face(f, sub(f[0].map((v, k) => (v + f[2][k]) / 2), c)); }); };
  const rect = (x0, x1, y, w0, w1) => [[x0, y, w0], [x1, y, w0], [x1, y, w1], [x0, y, w1]];
  const block = (x0, x1, y0, y1, w0, w1, skip) => solid(rect(x0, x1, y0, w0, w1), rect(x0, x1, y1, w0, w1), skip);
  const batter = (y0, y1, a, b, skip) => solid(rect(a[0], a[1], y0, a[2], a[3]), rect(b[0], b[1], y1, b[2], b[3]), skip);
  // a slab standing d0..d1 proud of a face; P(u, v, d) places it
  const proud = (P, u0, u1, v0, v1, d1, d0 = 0, skip) => { const q = (d) => [P(u0, v0, d), P(u1, v0, d), P(u1, v1, d), P(u0, v1, d)]; solid(q(d0), q(d1), skip); };
  const pig = [RED, OCHRE, RED, OCHRE, RED, BLUE, RED, OCHRE, WHITE, OCHRE], ink = (i) => paint(mb, pig[i % pig.length]);
  const striped = (P, u0, u1, v0, v1, d, out, pitch) => { const n = max(1, round((u1 - u0) / pitch)); for (let i = 0; i < n; i++) { if (lod) red(); else ink(i); const a = u0 + (u1 - u0) * i / n, b = u0 + (u1 - u0) * (i + 1) / n; face([P(a, v0, d), P(b, v0, d), P(b, v1, d), P(a, v1, d)], out); if (lod) { face([P(b, v0, d), P(u1, v0, d), P(u1, v1, d), P(b, v1, d)], out); break; } } };
  // the cornice: a gilt roll, a striped cavetto, a slab; swept along N (points on the wall's face at the slab's top level),
  // S: each stretch's outward side; its corners mitred in plan, and in height where it turns down a stair
  const cav = lod ? [[0.08, -2.39], [1.15, -1.03]] : [[0.08, -2.39], [0.16, -1.8], [0.5, -1.3], [1.15, -1.03]];
  const cornice = (N, S, sy = 1) => { /* (sy: its height, to scale; a path that ends where it starts goes all the way round) */
    const D = N.slice(1).map((p, i) => vnorm(sub(p, N[i]))), U = D.map((d) => vnorm([-d[0] * d[1], 1 - d[1] * d[1], -d[2] * d[1]])), L = N.length - 1, ring = L > 2 && hypot(...sub(N[L], N[0])) < 1e-6;
    const off = N.map((_, i) => (ring && (!i || i === L) ? S[0].map((v, k) => v + S[L - 1][k]) : !i ? S[0] : i === L ? S[L - 1] : dot(S[i - 1], S[i]) > 0.9 ? S[i] : S[i].map((v, k) => v + S[i - 1][k]))), up = N.map((_, i) => { if (!i || i === L) return U[i ? L - 1 : 0]; const c = 1 + dot(U[i - 1], U[i]); return U[i].map((v, k) => (v + U[i - 1][k]) / c); });
    const at = (i, [n, v]) => N[i].map((p, k) => p + off[i][k] * n + up[i][k] * v * sy), out = (i, a, b) => S[i].map((s, k) => s * (b[1] - a[1]) - U[i][k] * (b[0] - a[0]));
    const run = (prof) => { for (let i = 0; i < L; i++) for (let j = 0; j + 1 < prof.length; j++) face([at(i, prof[j]), at(i + 1, prof[j]), at(i + 1, prof[j + 1]), at(i, prof[j + 1])], out(i, prof[j], prof[j + 1])); };
    gold(); run(lod ? [[0, -2.74], [0.5, -2.74], [0.5, -2.39], [0.08, -2.39]] : [[0, -2.74], [0.4, -2.74], [0.54, -2.64], [0.54, -2.49], [0.4, -2.39], [0.08, -2.39]]);
    for (let i = 0; i < L; i++) { const n = max(1, round(hypot(...sub(N[i + 1], N[i])) / (lod ? 5 : 0.5))); for (let k = 0; k < n; k++) { if (lod) paint(mb, k % 3 === 2 ? OCHRE : RED); else ink(k); for (let j = 0; j + 1 < cav.length; j++) { const [a, b] = [cav[j], cav[j + 1]], q = (t, p) => lin(at(i, p), at(i + 1, p), t); face([q(k / n, a), q((k + 1) / n, a), q((k + 1) / n, b), q(k / n, b)], out(i, a, b)); } } }
    stone(); run([[1.15, -1.03], [1.5, -1.03], [1.5, 0], [0.05, 0], [0.05, -1.4]]);
  };
  // a plate Q ([x, z], convex, in order) from y0 to y1
  const plate = (Q, y0, y1) => { const cx = Q.reduce((s, q) => s + q[0], 0) / Q.length, cz = Q.reduce((s, q) => s + q[1], 0) / Q.length; face(Q.map(([x, w]) => [x, y1, w]), [0, 1, 0]); Q.forEach((a, i) => { const b = Q[(i + 1) % Q.length], ex = b[0] - a[0], ez = b[1] - a[1], n = [ez, 0, -ex]; face([[a[0], y0, a[1]], [b[0], y0, b[1]], [b[0], y1, b[1]], [a[0], y1, a[1]]], n[0] * ((a[0] + b[0]) / 2 - cx) + n[2] * ((a[1] + b[1]) / 2 - cz) > 0 ? n : n.map((v) => -v)); }); };
  // a thin bar along a face from a to b ([u, v] on it), w wide, d proud
  const bar = (P, a, b, w = 0.19, d = 0.13) => { const l = hypot(b[0] - a[0], b[1] - a[1]), x = (b[0] - a[0]) / l, y = (b[1] - a[1]) / l, o = w / 2, ends = [[a, 1], [b, 1], [b, -1], [a, -1]], q = (e) => ends.map(([p, k]) => P(p[0] - y * o * k, p[1] + x * o * k, e)); solid(q(0), q(d)); };
  return { white, red, tan, gold, pave, stone, glyphs, unpaint: () => unpaint(mb), ink, sub, dot, lin, face, solid, rect, block, batter, proud, striped, cornice, plate, bar };
}
// square rings swept up a profile of [half width, y]: each stretch a face on each of the four sides, facing outward
// (up or down the profile's own way); `n` stripes a side, `each(i)` choosing the colour
function squareLoft(face, prof, n = 1, each) {
  for (const [ax, az] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) for (let i = 0; i < n; i++) { if (each) each(i); const a = i / n * 2 - 1, b = (i + 1) / n * 2 - 1;
    for (let j = 0; j + 1 < prof.length; j++) { const [h0, y0] = prof[j], [h1, y1] = prof[j + 1], P = (f, h, y) => (ax ? [ax * h, y, f * h] : [f * h, y, az * h]), o = y1 - y0, up = h0 - h1;
      face([P(a, h0, y0), P(b, h0, y0), P(b, h1, y1), P(a, h1, y1)], [ax * o, up, az * o]); } }
}
// the obelisk at each corner of the enclosure (kit: ObeliskA), 38 m high: a panelled plinth under a gilt roll, a striped
// cavetto and a slab; a white shaft drawn in to a waist, out, and in again to its head, a banded channel sunk in each
// face, gilt wings on the arrises above its widest; a gilt cap
function meshKitObelisk(lod) {
  const mb = new MB(1 << 13), K = kitTools(mb, lod), { white, red, tan, gold, stone, glyphs, ink, face, proud } = K, SIDES = [[0, 1], [1, 0], [0, -1], [-1, 0]];
  // a point on a side: u along it (the same way round on all four), y up, h out from the axis
  const on = ([ax, az]) => (u, y, h) => [ax * h + az * u, y, az * h - ax * u], body = () => { white(); mb.ea += 20; }; // (a monolith: no courses)
  // ---- plinth
  glyphs(); squareLoft(face, [[6.03, 0.3], [6.03, 1.9]]);
  red(); squareLoft(face, [[6.19, -2], [6.19, 0.38], [6.0, 0.38]]); squareLoft(face, [[6.0, 1.8], [6.19, 1.8], [6.19, 2.13]]);
  for (const s of SIDES) { const P = on(s); for (const u of [-5.34, -3.97, -2.21, -0.08, 1.75, 3.65, 5.34]) proud((x, y, d) => P(x, y, 6.03 + d), u - 0.16, u + 0.16, 0.36, 1.82, 0.15, 0, [0, 2, 4]); /* (its ends lie in the rails) */ }
  gold(); squareLoft(face, lod ? [[6.0, 2.11], [6.36, 2.11], [6.36, 2.39], [5.98, 2.39]] : [[6.0, 2.11], [6.23, 2.11], [6.34, 2.16], [6.38, 2.25], [6.34, 2.34], [6.23, 2.39], [5.98, 2.39]]);
  squareLoft(face, lod ? [[5.98, 2.39], [6.18, 3.05], [7.2, 3.42]] : [[5.98, 2.39], [5.98, 2.5], [6.03, 2.8], [6.18, 3.05], [6.42, 3.25], [6.75, 3.38], [7.2, 3.42]], lod ? 9 : 30, (i) => (lod ? paint(mb, i % 3 === 2 ? OCHRE : RED) : ink(i)));
  stone(); squareLoft(face, [[7.2, 3.42], [7.27, 3.49], [7.27, 4.13], [7.2, 4.2], [4.6, 4.2]]);
  // ---- shaft: [y, its half width, the channel floor's distance from the axis]
  const S = [[4.15, 5.68, 5.15], [7.16, 4.66, 4.13], [10.6, 6.97, 6.46], [33.04, 2.463, 1.95]], TOP = [33.96, 2.29], W = (y) => { const i = y < S[2][0] ? 1 : 2, a = S[i], b = S[i + 1] || a; return a[1] + (b[1] - a[1]) * (y - a[0]) / (b[0] - a[0]); };
  for (const s of SIDES) { const P = on(s), c = s[0] ? 0.69 : 0.85, dir = (u, y, h) => on(s)(u, y, h);
    for (let i = 0; i + 1 < S.length; i++) { const [ya, wa, fa] = S[i], [yb, wb, fb] = S[i + 1], o = dir(0, wa - wb, yb - ya);
      for (const k of [-1, 1]) { body(); face([P(k * c, ya, wa), P(k * wa, ya, wa), P(k * wb, yb, wb), P(k * c, yb, wb)], o); tan(); face([P(k * c, ya, wa), P(k * c, yb, wb), P(k * c, yb, fb), P(k * c, ya, fa)], dir(-k, 0, 0)); }
      const n = max(1, round(hypot(yb - ya, fb - fa) / (lod ? 1.6 : 0.48))), band = lod ? [[0, 0.5, gold], [0.5, 1, red]] : [[0, 0.36, gold], [0.36, 0.7, red], [0.7, 1, white]]; // the channel's bands
      for (let j = 0; j < n; j++) for (const [p, q, col] of band) { const t = (j + p) / n, v = (j + q) / n, L = (k) => [ya + (yb - ya) * k, fa + (fb - fa) * k], [y0, h0] = L(t), [y1, h1] = L(v); col(); face([P(-c, y0, h0), P(c, y0, h0), P(c, y1, h1), P(-c, y1, h1)], o); } }
    const [yt, wt, ft] = S[3]; body(); face([P(-wt, yt, wt), P(wt, yt, wt), P(TOP[1], TOP[0], TOP[1]), P(-TOP[1], TOP[0], TOP[1])], dir(0, 0.2, 1)); tan(); face([P(-c, yt, wt), P(c, yt, wt), P(c, yt, ft), P(-c, yt, ft)], [0, -1, 0]); // over the channel
    // the gilt wings: [y, inner edge], a hand proud, meeting round the arris
    const G = [[10.68, 4.82], [13.8, 4.52], [17.01, 4.14], [20.21, W(20.21) + 0.07]], H = (y) => W(y) + 0.07; gold();
    for (const k of [-1, 1]) { for (let i = 0; i < 3; i++) { const [ya, ua] = G[i], [yb, ub] = G[i + 1]; face([P(k * ua, ya, H(ya)), P(k * H(ya), ya, H(ya)), P(k * H(yb), yb, H(yb)), P(k * ub, yb, H(yb))], dir(0, 0.2, 1)); const e = i < 2 ? dir(-k, 0, 0) : dir(-k, 0.5, 0); face([P(k * ua, ya, H(ya)), P(k * ub, yb, H(yb)), P(k * ub, yb, W(yb) - 0.02), P(k * ua, ya, W(ya) - 0.02)], e); }
      face([P(k * G[0][1], 10.68, H(10.68)), P(k * H(10.68), 10.68, H(10.68)), P(k * (W(10.68) - 0.02), 10.68, W(10.68) - 0.02), P(k * G[0][1], 10.68, W(10.68) - 0.02)], [0, -1, 0]); } }
  // ---- cap
  gold(); squareLoft(face, [[2.2, 33.96], [2.43, 33.96], [2.43, 34.15], [1.22, 36.08], [1.1, 36.08], [1.1, 36.13], [1.19, 36.13], [0.18, 37.94]]); face([[-0.18, 37.94, -0.18], [0.18, 37.94, -0.18], [0.18, 37.94, 0.18], [-0.18, 37.94, 0.18]], [0, 1, 0]);
  mb.eb = mb.ea = 0; return mb.build();
}
// the kit entrance's causeway (part of the kit's terrain): from the entrance's plinth at z0 it narrows over 65 m to the
// slim obelisk's round pavement, a step proud of the sand, its edges buried
function meshKitCauseway(z0) {
  const mb = new MB(512), z1 = z0 - 65.5, up = [0, 1, 0], yc = 0.25;
  const slab = (w0, w1, ya, za0, za1) => { mb.poly([[-w0, ya, za0], [w0, ya, za0], [w1, ya, za1], [-w1, ya, za1]], up, 1);
    for (const sd of [-1, 1]) { const n = vnorm([sd * (za0 - za1), 0, sd * (w0 - w1)]); mb.quad(mb.v(sd * w0, -2, za0, ...n), mb.v(sd * w0, ya, za0, ...n), mb.v(sd * w1, ya, za1, ...n), mb.v(sd * w1, -2, za1, ...n)); }
    mb.quad(mb.v(-w1, -2, za1, 0, 0, -1), mb.v(-w1, ya, za1, 0, 0, -1), mb.v(w1, ya, za1, 0, 0, -1), mb.v(w1, -2, za1, 0, 0, -1)); };
  mb.mat = M.PAVE; slab(16.4, 5.8, yc, z0, z1);
  // the paler flags down its middle, a joint either side of the walk
  const strip = (a, b, y) => mb.poly([[a, y, z0], [b, y, z0], [b, y, z1 + 0.1], [a, y, z1 + 0.1]], up, 1);
  paint(mb, WHITE); strip(-4.15, 4.15, yc + 0.03); unpaint(mb, M.TRIM); for (const s of [-1, 1]) strip(s * 2.12 - 0.09, s * 2.12 + 0.09, yc + 0.05);
  return mb.build();
}
// the slim obelisk at the end of the entrance's causeway (part of the kit's BuildingA), 23.6 m high: a gilt foot, an
// inscribed length, a white shaft, a gilt head; it stands on a round pavement
function meshKitPost() {
  const mb = new MB(1 << 10), { white, gold, glyphs, face, plate } = kitTools(mb, 0);
  white(); plate(Array.from({ length: 28 }, (_, i) => [3.3 * cos(i / 28 * TAU), 3.3 * sin(i / 28 * TAU)]), -0.6, 0.32);
  gold(); squareLoft(face, [[0.94, -0.2], [0.92, 0.81]]); glyphs(); squareLoft(face, [[0.92, 0.81], [0.83, 6.89]]); white(); mb.ea += 20; squareLoft(face, [[0.83, 6.89], [0.614, 21.09]]);
  gold(); squareLoft(face, [[0.614, 21.09], [0.63, 21.09], [0.6, 22.67], [0.05, 23.62]]); face([[-0.05, 23.62, -0.05], [0.05, 23.62, -0.05], [0.05, 23.62, 0.05], [-0.05, 23.62, 0.05]], [0, 1, 0]);
  mb.eb = mb.ea = 0; return mb.build();
}
// one of the three stone beams lying in a fan beyond it, 11.8 m long, along z
function meshKitBeam() { const mb = new MB(64); mb.mat = M.MARBLE; mb.ea = WEATHERED; mb.box(-0.98, -0.6, -5.9, 0.98, 0.33, 5.9, 0.05, true); mb.ea = 0; return mb.build(); }
// the terrace building (kit: BuildingC), rebuilt from its measured sections. All it needs is here and in KP's terrace
// entries, so it can be left out whole (KP.terraceOn). Written in the complex's own x (its front faces -x) and mirrored
// about its middle, w = 0 (the kit's z = -0.75); returned about its block's centre, x = -131.6. In all:
// - a lower storey with a hall inside, a roof terrace, a stair down either side to the court
// - two pavilions before it, each a battered passage into the hall; between them a stretch of crenellated wall
// - an upper storey set back, its front sloping, with false doors in stone frames and an open portal into a room
// - on the pyramid behind, a slab with an inscribed strip between white rails, and two gilt ones
function meshKitTerrace(lod) {
  const mb = new MB(1 << 16); mb.fr = [131.6, 0, 0, 1, 0, 1];
  const { white, red, tan, gold, pave, stone, glyphs, face, solid, block, rect, batter, proud, striped, cornice, plate } = kitTools(mb, lod);
  const X = [1, 0, 0], NX = [-1, 0, 0], UP = [0, 1, 0], Z = (s) => [0, 0, s];
  // a wall across the front at x, w0..w1, up to y1, open where a battered passage goes through it at c
  const pierced = (x, out, w0, w1, y1, c) => { const P = (w, y) => [x, y, w]; face([P(w0, -2), P(c - 4.45, -2), P(c - 3.35, 8.5), P(c - 3.35, y1), P(w0, y1)], out); face([P(c - 3.35, 8.5), P(c + 3.35, 8.5), P(c + 3.35, y1), P(c - 3.35, y1)], out); face([P(w1, -2), P(c + 4.45, -2), P(c + 3.35, 8.5), P(c + 3.35, y1), P(w1, y1)], out); };
  // the frames of thin rods round each panel of a wall: P as above, a bar either side and one across the top
  const rods = (P, u0, u1, v0, v1) => { if (lod) return; red(); for (const u of [u0, u1]) proud(P, u - 0.09, u + 0.09, v0, v1 - 0.09, 0.14); proud(P, u0 - 0.09, u1 + 0.09, v1 - 0.09, v1 + 0.09, 0.14); };
  // a square column half in the wall: carved stone below, painted reeds above, a flaring capital
  const column = (x, w, hx, hw) => { const b = [x - hx, x + hx, w - hw, w + hw]; tan(); block(b[0], b[1], -2, 9.5, b[2], b[3], [0, 1]);
    for (const [P, h, o] of [[(u, v) => [x + u, v, w - hw], hx, Z(-1)], [(u, v) => [x + u, v, w + hw], hx, Z(1)], [(u, v) => [x - hx, v, w + u], hw, NX], [(u, v) => [x + hx, v, w + u], hw, X]]) striped(P, -h, h, 9.5, 13.9, 0, o, 0.21);
    tan(); batter(13.9, 14.9, b, [b[0] - 0.24, b[1] + 0.24, b[2] - 0.28, b[3] + 0.28]); };
  const W = 29.1, XF = -176.8, XI = -176.37, T = 17.66, SA = -123.09, SB = -117.17, BEND = 32.85, FOOT = 62.75, YF = T - (FOOT - BEND) * 0.6405; // the lower storey; its stairs between SA and SB
  // ---- the lower storey
  const holes = (x, out, w) => { pierced(x, out, 0, w, 15.1, 13); pierced(x, out, -w, 0, 15.1, -13); };
  white(); holes(XF, NX, W); for (const s of [-1, 1]) face([[XF, -2, s * W], [-84, -2, s * W], [-84, 15.1, s * W], [XF, 15.1, s * W]], Z(s));
  cornice([[SA, YF, -FOOT], [SA, T, -BEND], [SA, T, -W], [XF, T, -W], [XF, T, W], [SA, T, W], [SA, T, BEND], [SA, YF, FOOT]], [NX, NX, Z(-1), NX, Z(1), NX, NX]);
  for (const s of [-1, 1]) cornice([[SB, YF, s * FOOT], [SB, T, s * BEND], [SB, T, s * W], [-84, T, s * W]], [X, X, Z(s)]);
  pave(); face(rect(XF - 0.08, -84, 17.2, -W - 0.08, W + 0.08), UP); for (const s of [-1, 1]) face(rect(SA - 0.08, SB + 0.08, 17.2, s * (W + 0.08), s * 32.75), UP);
  for (const s of [-1, 1]) {
    white(); for (const [x, o] of [[SA, NX], [SB, X]]) face([[x, -2, s * W], [x, -2, s * 58.9], [x, 15.1, s * 32.2], [x, 15.1, s * W]], o); // the stair's walls
    const n = lod ? 13 : 26, st = 26 / n, x0 = SA - 0.08, x1 = SB + 0.08; tan(); for (let i = 0; i < n; i++) { const a = 32.75 + 1.063 * st * i, b = a + 1.063 * st, y0 = i ? 17.38 - 0.68 * st * i : 17.2, y1 = 17.38 - 0.68 * st * (i + 1); face([[x0, y0, s * a], [x1, y0, s * a], [x1, y1, s * a], [x0, y1, s * a]], Z(s)); face(rect(x0, x1, y1, s * a, s * b), UP); }
    const P = (u, v, d) => [u, v, s * (W + d)]; rods(P, -174.8, -157.6, -0.2, 14.45); rods(P, -154.65, -135.8, -0.2, 14.45); rods(P, -132.9, -123.95, -0.2, 14.45); rods(P, -116.3, -95.2, -0.2, 14.45);
    column(-156.22, s * W, 0.82, 0.42); column(-134.37, s * W, 0.82, 0.42); column(-176.1, s * 28.47, 0.83, 0.83); for (const x of [-123.34, -116.92]) column(x, s * 29.52, 0.12, 0.12);
    rods((u, v, d) => [XF - d, v, u], s > 0 ? 1.85 : -26.75, s > 0 ? 26.75 : -1.85, 10.9, 14.45);
  }
  column(XF, 0.2, 0.32, 0.82);
  // the hall inside it: brick walls, three piers before its back wall
  unpaint(mb); holes(XI, X, 27.5); for (const s of [-1, 1]) face([[XI, -2, s * 27.5], [-107.9, -2, s * 27.5], [-107.9, 15, s * 27.5], [XI, 15, s * 27.5]], Z(-s));
  face([[-107.9, -2, -27.5], [-107.9, -2, 27.5], [-107.9, 15, 27.5], [-107.9, 15, -27.5]], NX); tan(); face(rect(XI, -107.9, 15, -27.5, 27.5), [0, -1, 0]); pave(); face(rect(XI, -107.9, 0.08, -27.5, 27.5), UP);
  for (const w of [-19.95, 0, 19.95]) { const q = (h) => [-114.28 - h, -114.28 + h, w - h, w + h]; stone(); batter(-1, 1.1, q(3.1), q(3.1)); batter(1.1, 12.9, q(2.88), q(2.88), [0, 1]); batter(12.9, 14.6, q(2.88), q(3.35), [0, 1]); batter(14.6, 15, q(3.35), q(3.35), [0, 1]); }
  // ---- the pavilions and their passages
  const PF = -191.65, PT = 13.33;
  for (const s of [-1, 1]) {
    const c = s * 13, a = s > 0 ? 4.25 : -21.75, b = s > 0 ? 21.75 : -4.25;
    white(); pierced(PF, NX, a, b, 10.8, c); face([[PF, -2, a], [XF, -2, a], [XF, 10.8, a], [PF, 10.8, a]], Z(-1)); face([[PF, -2, b], [XF, -2, b], [XF, 10.8, b], [PF, 10.8, b]], Z(1));
    for (const k of [-1, 1]) face([[PF, -2, c + k * 4.45], [XI, -2, c + k * 4.45], [XI, 8.5, c + k * 3.35], [PF, 8.5, c + k * 3.35]], Z(-k)); face(rect(PF, XI, 8.5, c - 3.35, c + 3.35), [0, -1, 0]); // the passage
    pave(); block(-192.85, XI, -0.5, 0.08, c - 3.6, c + 3.6); face(rect(PF - 0.08, XF, 12.8, a - 0.08, b + 0.08), UP);
    cornice([[XF, PT, a], [PF, PT, a], [PF, PT, b], [XF, PT, b]], [Z(-1), NX, Z(1)]);
    for (const k of [-1, 1]) { // either leg: a false door of stone, a battered footing that goes on down the passage
      const m = c + k * 6.38, P = (u, v, d) => [PF - d, v, m + u]; stone();
      for (const j of [-1, 1]) { const u0 = j > 0 ? 0.8 : -1.68, q = (d0, d1) => [P(u0, 0, d0), P(u0 + 0.88, 0, d0), P(u0 + 0.88, 9.3, d1), P(u0, 9.3, d1)]; solid(q(0, 0), q(0.42, 0.2)); }
      unpaint(mb); face([P(-0.8, 0, 0.1), P(0.8, 0, 0.1), P(0.8, 9.3, 0.06), P(-0.8, 9.3, 0.06)], NX); glyphs(); proud(P, -1.73, 1.73, 9.27, 10.2, 0.3); stone();
      const o = c + k * 10.08, i = c + k * 2.95, o1 = c + k * 9.55, i1 = c + k * 3.45, mm = (p, q) => [min(p, q), max(p, q)];
      batter(-0.3, 1.41, [-193.44, -188.9, ...mm(o, i)], [-192.9, -188.9, ...mm(o1, i1)]); batter(-0.3, 1.41, [-188.9, -175.6, ...mm(c + k * 5, i)], [-188.9, -175.6, ...mm(c + k * 5, i1)], [0, 2, 4].slice(0, 1));
    }
  }
  // between the pavilions: the enclosure wall's own section, a crenel in its middle
  glyphs(); face([[-189.08, -1, -4.25], [-189.08, -1, 4.25], [-189.08, 5.15, 4.25], [-189.08, 5.15, -4.25]], NX);
  { const P = (u, v, d) => [-189.08 - d, v, u]; red(); proud(P, -3.75, 3.75, 4.5, 4.7, 0.12); for (const u of [-3.65, 3.65]) proud(P, u - 0.1, u + 0.1, 1.3, 4.5, 0.12); stone(); batter(-0.3, 1.37, [-190.56, -189, -4.25, 4.25], [-190, -189, -4.25, 4.25]);
    white(); const F = (u, v, x = -189.53) => [x, v, u]; face(rect(-189.53, -189.08, 5.15, -4.25, 4.25), [0, -1, 0]); face([F(-4.25, 5.15), F(4.25, 5.15), F(4.25, 7.48), F(-4.25, 7.48)], NX);
    for (const k of [-1, 1]) { face([F(k * 4.25, 7.48), F(k * 1.4, 7.48), F(k * 1.65, 10.6), F(k * 4.25, 10.6)], NX); face([F(k * 1.4, 7.48), F(k * 1.65, 10.6), F(k * 1.65, 10.6, -188.4), F(k * 1.4, 7.48, -189.38)], Z(-k)); }
    tan(); face(rect(-189.53, -189.38, 7.48, -1.4, 1.4), UP); face([F(-1.4, 7.48, -189.38), F(1.4, 7.48, -189.38), F(1.65, 10.6, -188.4), F(-1.65, 10.6, -188.4)], [-1, 0.3, 0]); face(rect(-188.4, XF, 10.6, -4.25, 4.25), UP); for (const k of [-1, 1]) face(rect(-189.53, -188.4, 10.6, k * 1.65, k * 4.25), UP); }
  // ---- the upper storey
  const V = 17.5, Y0 = 17.2, YT = 26.14, slope = (y) => -152.6 + (y - 16.92) * 0.809;
  white(); for (const s of [-1, 1]) { face([[slope(Y0), Y0, s * V], [-76, Y0, s * V], [-76, 23.8, s * V], [slope(23.8), 23.8, s * V]], Z(s)); face([[slope(Y0), Y0, s * 3.3], [slope(Y0), Y0, s * V], [slope(23.8), 23.8, s * V], [slope(23.8), 23.8, s * 3.3]], [-1, 0.8, 0]); face([[slope(Y0), Y0, s * 3.3], [slope(23.8), 23.8, s * 3.3], [slope(23.8), Y0, s * 3.3]], Z(-s)); }
  cornice([[-76, YT, -V], [-147, YT, -V], [-147, YT, V], [-76, YT, V]], [Z(-1), NX, Z(1)]); pave(); face(rect(-147.08, -76, 25.78, -V - 0.08, V + 0.08), UP);
  // its portal, and the room behind it
  stone(); for (const s of [-1, 1]) { block(-149.25, -145.66, Y0 - 0.1, 23.8, ...(s > 0 ? [1.75, 3.36] : [-3.36, -1.75]), [0, 1]); if (!lod) { for (const k of [2.0, 2.4, 2.8]) block(-149.37, -149.2, 21, 23.8, ...(s > 0 ? [k, k + 0.3] : [-k - 0.3, -k])); red(); for (const y of [19.9, 20.4]) block(-149.32, -149.2, y, y + 0.2, ...(s > 0 ? [1.75, 3.36] : [-3.36, -1.75])); stone(); } }
  block(-149.55, -145.66, 23.8, 25.14, -3.53, 3.53, []); striped((u, v, d) => [-149.55 - d, v, u], -3.4, 3.4, 24.1, 24.85, 0.03, NX, 0.3);
  unpaint(mb); { const x0 = -145.66, x1 = -88.9, H = 24.9, R = 15.1; for (const s of [-1, 1]) { face([[x0, Y0, s * R], [x1, Y0, s * R], [x1, H, s * R], [x0, H, s * R]], Z(-s)); face([[x0, Y0, s * 1.75], [x0, Y0, s * R], [x0, H, s * R], [x0, H, s * 1.75]], X); } face([[x0, 23.8, -1.75], [x0, 23.8, 1.75], [x0, H, 1.75], [x0, H, -1.75]], X); face([[x1, Y0, -R], [x1, Y0, R], [x1, H, R], [x1, H, -R]], NX); tan(); face(rect(x0, x1, H, -R, R), [0, -1, 0]); }
  // false doors on its sloping front, P(u across, v up the slope from the roof, d out)
  for (const s of [-1, 1]) {
    const P = (u, v, d) => [-152.6 + 0.6288 * v - 0.7776 * d, 16.92 + 0.7776 * v + 0.6288 * d, u];
    for (const m of [7.16, 14.23]) { stone(); for (const j of [-1.27, 1.27]) proud(P, s * m + j - 0.44, s * m + j + 0.44, 1.2, 6.5, 0.5); glyphs(); proud(P, s * m - 1.73, s * m + 1.73, 6.45, 7.35, 0.75); white(); face([P(s * m - 0.83, 1.2, 0.12), P(s * m + 0.83, 1.2, 0.12), P(s * m + 0.83, 6.45, 0.12), P(s * m - 0.83, 6.45, 0.12)], [-1, 0.8, 0]); }
    rods(P, s > 0 ? 4 : -17.1, s > 0 ? 17.1 : -4, 1.8, 7.9);
    // and along its sides, a bench of stone between them
    const Q = (u, v, d) => [u, v, s * (V + d)];
    for (const x of [-138.33, -128.84, -119.5, -110.26, -100.92, -91.7]) { stone(); for (const j of [-1.31, 1.31]) proud(Q, x + j - 0.44, x + j + 0.44, Y0, 21.7, 0.61); proud(Q, x - 2.28, x + 2.28, 21.69, 22.35, 0.77); striped(Q, x - 2.15, x + 2.15, 21.8, 22.24, 0.79, Z(s), 0.29); white(); face([Q(x - 0.87, Y0, 0.4), Q(x + 0.87, Y0, 0.4), Q(x + 0.87, 21.7, 0.4), Q(x - 0.87, 21.7, 0.4)], Z(s)); rods(Q, x - 3, x + 3, 18.4, 23.1); }
    if (!lod) { red(); proud(Q, -144.33, -144.15, 18.4, 23.1, 0.14); solid(...[0, 0.14].map((d) => [Q(-150.95, 18.4, d), Q(-150.72, 18.4, d), Q(-146.95, 23.1, d), Q(-147.18, 23.1, d)])); proud(Q, -147.1, -144.33, 23.0, 23.18, 0.14); }
    stone(); const w0 = s * 17, w1 = s * 18.73, w2 = s * 18.22, bench = (a, b, a1, b1) => batter(16.95, 18.5, [a, b, min(w0, w1), max(w0, w1)], [a1, b1, min(w0, w2), max(w0, w2)]);
    for (const [a, b] of [[-137.11, -130.16], [-127.65, -120.7], [-118.3, -111.35], [-108.96, -102.01], [-99.74, -92.78], [-90.71, -86.42]]) bench(a, b, a + 0.12, b - 0.12);
    { const L = (e, w, x1) => [[-152.78 + e, s * 3.15], [-152.78 + e, w], [x1, w], [x1, s * 17], [-151.06, s * 17], [-151.06, s * 3.15]], b = L(0, w1, -139.55), t = L(0.52, w2, -139.67), at = (l, i, y) => [l[i][0], y, l[i][1]]; // the bench round the corner
      for (const [i, j, o] of [[0, 1, NX], [1, 2, Z(s)], [2, 3, X], [5, 0, Z(-s)]]) face([at(b, i, 16.95), at(b, j, 16.95), at(t, j, 18.5), at(t, i, 18.5)], o); face([[-152.26, 18.5, s * 3.15], [-152.26, 18.5, w2], [-151.06, 18.5, w2], [-151.06, 18.5, s * 3.15]], UP); face([[-151.06, 18.5, s * 17], [-151.06, 18.5, w2], [-139.67, 18.5, w2], [-139.67, 18.5, s * 17]], UP); }
  }
  // ---- what is inlaid on both roofs, a hand proud of them: a plate Q ([x, w], convex, in order) from y0 to y1
  const bar = (x0, x1, w0, w1, y0, y1) => plate([[x0, w0], [x1, w0], [x1, w1], [x0, w1]], y0, y1), nr = lod ? 2 : 6;
  for (const [dx, y] of [[0, 17.41], [58.5, 25.93]]) {
    stone(); const y0 = y - 0.3, R = []; for (const s of [-1, 1]) for (let i = 0; i <= nr; i++) { const t = (s < 0 ? 1 - i / nr : i / nr) * PI / 2; R.push([-167.6 + dx - 1.82 * cos(t), s * (3.9 + 1.82 * sin(t))]); } plate([...R, [-145.85 + dx, 5.72], [-145.85 + dx, -5.72]], y0, y);
    bar(-174.09 + dx, -172.95 + dx, -6, 6, y0, y); for (const s of [-1, 1]) plate([[-172.95 + dx, s * 4.2], [-172.95 + dx, s * 6], [-171.14 + dx, s * 6], [-171.14 + dx, s * 5.75], [-172.3 + dx, s * 5.4]], y0, y);
  }
  gold(); for (const s of [-1, 1]) { plate([[-163.81, s * 9.72], [-161.4, s * 11.85], [-152.57, s * 11.85], [-152.57, s * 9.72]], 17.1, 17.49);
    plate([[-136.8, s * 13.25], [-133.3, s * 9.75], [-78.4, s * 9.75], [-78.4, s * 13.25]], 25.6, 25.92); bar(-133.3, -127.8, ...(s > 0 ? [1.7, 9.75] : [-9.75, -1.7]), 25.6, 25.92); }
  bar(-144, -122.4, -1.7, 1.7, 25.6, 25.92); plate([[-145.87, -3], [-145.87, 3], [-144, 1.7], [-144, -1.7]], 25.6, 25.92); plate(Array.from({ length: lod ? 8 : 20 }, (_, i, n = lod ? 8 : 20) => [-120.6 + 2.15 * cos(i / n * TAU), 2.15 * sin(i / n * TAU)]), 25.6, 25.95);
  // ---- up the pyramid's face
  for (const s of [-1, 1]) {
    white(); extrudeZ(mb, [[-83.6, 26.1], [-61.8, 45.2], [-55.5, 45.2], [-74, 25.4], [-83.6, 25.4]], ...(s > 0 ? [2.78, 5.82] : [-5.82, -2.78]));
    gold(); extrudeZ(mb, [[-79.2, 25.9], [-69.9, 34.55], [-68.9, 35.21], [-67.5, 35.0], [-74, 25.4], [-79.2, 25.4]], ...(s > 0 ? [9.75, 13.25] : [-13.25, -9.75]));
  }
  glyphs(); face([[-82.7, 24, -2.8], [-61.76, 45.2, -2.8], [-61.76, 45.2, 2.8], [-82.7, 24, 2.8]], [-1, 1, 0]);
  white(); batter(25.4, 26.66, [-84.94, -76, -5.95, 5.95], [-83.1, -76, -5.95, 5.95]); stone(); extrudeZ(mb, [[-62.17, 45], [-59.9, 47.05], [-54, 47.7], [-54, 43.1], [-60.5, 43.1]], -5.95, 5.95);
  mb.fr = null; mb.eb = mb.ea = 0; return mb.build();
}
// a banner after the kit's BannerA-F (~2.4x): a tapered stone pedestal, an 18 m pole with a bronze finial, a red-brown
// cloth 2.8 m wide hanging from a crossbar near the top, cut straight across at about half the height
function meshKitBanner() {
  const mb = new MB(512);
  mb.mat = M.TRIM; frustum(mb, 0, 0, 0.95, 0.95, 0.7, 0.7, -2, 0.8); mb.box(-0.55, 0.8, -0.55, 0.55, 1.05, 0.55, 0.04);
  mb.mat = M.BARK; mb.tube([[0, 0.9, 0, 0.2], [0, 17.9, 0, 0.15]], 6); mb.box(-0.08, 17.32, -1.5, 0.08, 17.48, 1.5, 0);
  mb.mat = M.ALLOY; frustum(mb, 0, 0, 0.25, 0.25, 0.02, 0.02, 17.9, 19);
  paint(mb, RED); mb.box(0.18, 6.4, -1.4, 0.3, 17.3, 1.4, 0);
  paint(mb, OCHRE); for (const y of [15.5, 12.4]) mb.box(0.16, y, -1.42, 0.32, y + 0.4, 1.42, 0);
  paint(mb, BLUE); mb.box(0.16, 7.0, -1.42, 0.32, 7.4, 1.42, 0);
  mb.eb = mb.ea = 0; return mb.build();
}
// a standing torch after the kit's StandingTochA (~2.4x, 0.8 m across its bowl, 3.6 m tall): a wide base disc, a slender
// red shaft with painted bands, flaring to a wide shallow bowl, unlit
function meshKitTorch() {
  const mb = new MB(512); paint(mb, RED);
  mb.lathe([[0, 0], [0.34, 0], [0.34, 0.12], [0.22, 0.2], [0.13, 0.28], [0.12, 3.0], [0.15, 3.08], [0.15, 3.14], [0.22, 3.2], [0.44, 3.48], [0.48, 3.53], [0.48, 3.58], [0.4, 3.56], [0, 3.5]], { seg: 14, cx: 0, cz: 0, crease: 40 }); // a short cup flaring at the top (~0.5 m)
  paint(mb, OCHRE); for (const y of [0.45, 1.4, 2.75]) mb.lathe([[0.11, y], [0.135, y], [0.135, y + 0.12], [0.11, y + 0.12]], { seg: 12, cx: 0, cz: 0, crease: 40 });
  mb.mat = M.CORE; mb.eb = mb.ea = 0; mb.lathe([[0.42, 3.55], [0.2, 3.62], [0, 3.66]], { seg: 14, cx: 0, cz: 0, crease: 60 }); // ash heaped in the cup
  return mb.build();
}
// a group of clay pots after the kit's ClayPots (~2.4x): a big squat white pot with a wide open mouth and no neck, a blue
// lotus band round its shoulder; behind it, left and right, two small black jugs with a red band
function meshKitPots(jugs = true) {
  const mb = new MB(1024), L = (prof, x, z) => mb.lathe(prof, { seg: 14, cx: x, cz: z, crease: 40 });
  paint(mb, WHITE); L([[0, 0], [0.75, 0], [1.25, 0.6], [1.55, 1.5], [1.58, 2.15], [1.42, 2.75], [1.33, 2.95], [1.4, 3.05], [1.3, 3.08], [1.2, 2.9], [0, 2.4]], 0, 0);
  paint(mb, BLUE); L([[1.5, 1.85], [1.6, 1.85], [1.6, 2.35], [1.52, 2.35]], 0, 0);
  paint(mb, BLACK); L([[1.52, 1.95], [1.62, 1.95], [1.62, 2.02], [1.52, 2.02]], 0, 0);
  if (jugs) for (const [x, z] of [[1.95, -0.6], [-0.9, 1.95]]) { // (the kit's: either side of the big pot, a little behind it)
    paint(mb, BLACK); L([[0, 0], [0.35, 0], [0.66, 0.35], [0.72, 0.7], [0.55, 1.05], [0.26, 1.2], [0.24, 1.45], [0.32, 1.52], [0.2, 1.54], [0, 1.3]], x, z);
    paint(mb, RED); L([[0.68, 0.5], [0.75, 0.5], [0.75, 0.75], [0.68, 0.75]], x, z);
  }
  mb.eb = mb.ea = 0; return mb.build();
}
// the enclosure wall (kit: Wall), one measured section swept along every run, its ends mitred at the corners, so no two
// runs share space. n: metres in from the upper band's outer face (the run's line); y up. Outside: a battered footing, a
// recessed band of inscribed panels between posts, a white band standing out over them, crenels every ~6.6 m with sloped
// backs. Court side: a lower wall with a coping and pilasters. Square towers with striped cavettos where runs meet.
const WALL_G = 6.643; // the crenels' pitch
const WALL_RUNS = (() => {
  const D = 0.37, G = (a, n, p = WALL_G) => Array.from({ length: n }, (_, i) => a + i * p), N = G(-120.75, 12), P = G(46.5, 12), plN = [-105.6, -89.75, -73.95, -58.05], plP = [56.95, 72.75, 88.6, 104.45], poN = [-109.7, -96.4, -83.1, -69.8, -56.55], poP = [55.35, 68.65, 81.95, 95.2, 108.5];
  // bay: 1 only with the terrace building (the bay out round it), 0 only without it (that side closed straight)
  // ax: the axis it runs along; o: its line; s: the court's side; u0, u1; c0, c1: a mitred corner at that end; e: an open end to close;
  // d: how much further out the panels, posts and footing stand (the sides and the bay); d0, d1: the same of the run round that corner
  return [
    { ax: 0, o: -124.1, s: 1, u0: 30.8, u1: 123.7, c1: 1, d1: D, gaps: G(34.05, 14), posts: [34.9, 42.8, 56.1, 69.4, 82.7, 95.95, 109.25], pil: [39.85, 55.6, 71.45, 87.25, 103.15] }, // front, either side of the entrance
    { ax: 0, o: -124.1, s: 1, u0: -143.2, u1: -30.8, c0: 1, d0: D, gaps: G(-139.85, 17), posts: [-128.7, -115.4, -102.1, -88.85, -75.55, -62.25, -49, -34.7], pil: [-122.55, -106.75, -90.9, -75.05, -59.25, -43.45] },
    { ax: 0, o: 122.9, s: -1, u0: -143.2, u1: 123.7, c0: 1, c1: 1, d0: D, d1: D, gaps: [...G(-139.85, 17), ...G(-26.7, 6, 6.79), ...G(14.05, 3, 6.68), ...G(34.05, 14)], posts: [-128.7, -115.4, -102.1, -88.85, -58.4, -45.15, -30.85, -17.9, 11.8, 26.1, 39.35, 52.65, 82.7, 95.95, 109.25], pil: [-122.55, -106.75, -90.9, -56.85, -38.55, -18.8, 13.15, 30.75, 50.45, 85.25, 101.1] }, // back
    { ax: 1, o: 123.7, s: -1, u0: -124.1, u1: -39.6, c0: 1, d: D, gaps: N, posts: poN, pil: plN }, // +x side, its middle 0.3 m out
    { ax: 1, o: 124.0, s: -1, u0: -39.6, u1: 41.5, gaps: [...G(-32.75, 6, 6.8), ...G(7.95, 5, 6.65)], posts: [-26.05, -12.75, 0.2, 14.5, 27.8], pil: [-29.05, -13.25, 6.45, 24.75] },
    { ax: 1, o: 123.7, s: -1, u0: 41.5, u1: 122.9, c1: 1, d: D, gaps: P, posts: poP, pil: plP },
    { ax: 1, o: -143.2, s: 1, u0: -124.1, u1: -39.6, c0: 1, d: D, gaps: N, posts: poN, pil: plN }, // the terrace's side
    { ax: 1, o: -143.2, s: 1, u0: 38.4, u1: 122.9, c1: 1, d: D, gaps: P, posts: poP, pil: plP },
    { bay: 0, ax: 1, o: -143.2, s: 1, u0: -39.6, u1: 38.4, d: D, gaps: G(-33.8, 11, 6.64), posts: [-26.05, -12.75, 0.2, 14.5, 27.8], pil: [-28.4, -14.5, -0.6, 13.3, 27.2] },
    { bay: 1, ax: 0, o: -41.5, s: 1, u0: -189.5, u1: -141, c0: 1, d: D, d0: D, gaps: G(-186.35, 7, 6.285), posts: [-174.2, -157.9], pil: [-168.65, -152.85] }, // the bay round the terrace
    { bay: 1, ax: 0, o: 40.3, s: -1, u0: -189.5, u1: -141, c0: 1, d: D, d0: D, gaps: G(-186.35, 7, 6.285), posts: [-174.2, -157.9], pil: [-168.65, -152.85] },
    { bay: 1, ax: 1, o: -189.5, s: 1, u0: -41.5, u1: -21.6, c0: 1, e1: 1, d: D, d0: D, gaps: G(-38.15, 3), posts: [], pil: [-22.85] },
    { bay: 1, ax: 1, o: -189.5, s: 1, u0: 20.4, u1: 40.3, c1: 1, e0: 1, d: D, d1: D, gaps: G(23.7, 3), posts: [], pil: [21.7] },
  ];
})();
const WALL_TOWERS = [[-73.3, 120.5], [-2.25, 120.5], [67.4, 120.5], [121.7, -39.55], [121.7, 41.5], [-141.1, -39.55], [-141.1, 38.4]];
const WALL_CORNERS = [[123.7, -124.1], [-143.2, -124.1], [-143.2, 122.9], [123.7, 122.9], [-189.5, -41.5], [-189.5, 40.3]];
function meshEnclosure(lod, bay = KP.terraceOn) {
  const mb = new MB(1 << 15), white = () => paint(mb, WHITE), tan = () => unpaint(mb, M.TRIM), stone = () => { mb.mat = M.MARBLE; mb.eb = 0; mb.ea = WEATHERED; }, gold = () => { mb.mat = M.GOLD; mb.eb = mb.ea = 0; };
  // a flat face from its corners in order round it, turned to face `out`
  // a run's stretches between the towers standing on it: [from, to, which ends are the run's own]
  const runs = WALL_RUNS.filter((r) => r.bay === undefined || r.bay === +bay), TW = 2.87;
  const spans = (r) => { const cut = WALL_TOWERS.map((t) => (r.ax ? [t[1], t[0]] : [t[0], t[1]])).filter(([u, o]) => abs(o - r.o) < 3.2 && u > r.u0 - TW && u < r.u1 + TW).map(([u]) => u).sort((a, b) => a - b); let a = r.u0, own = 1; const S = [];
    for (const u of cut) { if (u - TW > a) S.push([a, u - TW, own, 0]); a = u + TW; own = 0; } if (a < r.u1) S.push([a, r.u1, own, 1]); return S; };
  // what stands against the wall is carved off where it runs on inside it: its section as three boxes a little within its faces
  const inside = runs.flatMap((r) => spans(r).flatMap(([a, b, k0, k1]) => [[0.78 - (r.d || 0), 4.22, -3, 7.45], [1.13, 4.22, 7.44, 9.57], [1.13, 3.12, 9.56, 10.59]].map(([n0, n1, y0, y1]) => ({ ax: r.ax, u0: a + (k0 && r.c0 ? max(n0, 0.78) : 0), u1: b - (k1 && r.c1 ? max(n0, 0.78) : 0), n: [r.o + r.s * n0, r.o + r.s * n1].sort((a, b) => a - b), y0, y1 }))));
  const side = (p, k, v, s) => { const q = []; p.forEach((a, i) => { const b = p[(i + 1) % p.length], da = (a[k] - v) * s, db = (b[k] - v) * s; if (da >= 0) q.push(a); if (da * db < 0) { const t = da / (da - db); q.push(a.map((x, j) => x + (b[j] - x) * t)); } }); return q; }; // the part of p past v on axis k
  const solidArea = (p) => { let s = [0, 0, 0]; for (let i = 1; i + 1 < p.length; i++) { const c = vcross(p[i].map((v, k) => v - p[0][k]), p[i + 1].map((v, k) => v - p[0][k])); s = s.map((v, k) => v + c[k]); } return hypot(...s) / 2; };
  const carve = (p) => { let out = [p]; for (const b of inside) { const un = b.ax ? 2 : 0, H = [[2 - un, b.n[0], 1], [2 - un, b.n[1], -1], [un, b.u0, 1], [un, b.u1, -1], [1, b.y0, 1], [1, b.y1, -1]];
    out = out.flatMap((q) => { if (H.some(([k, v, s]) => q.every((a) => (a[k] - v) * s <= 1e-6))) return [q]; const keep = []; for (const [k, v, s] of H) { const o = side(q, k, v, -s); if (o.length > 2 && solidArea(o) > 1e-4) keep.push(o); q = side(q, k, v, s); if (q.length < 3) break; } return keep; }); } return out; };
  let carving = false;
  const face = (P0, out) => { for (let p of carving ? carve(P0) : [P0]) flat(p, out); };
  const flat = (p, out) => { const e = [0, 1, 2].map((k) => p[1][k] - p[0][k]), f = [0, 1, 2].map((k) => p[2][k] - p[0][k]), n = vnorm(vcross(e, f)), d = n[0] * out[0] + n[1] * out[1] + n[2] * out[2]; if (d < 0) { p = p.slice().reverse(); for (let k = 0; k < 3; k++) n[k] = -n[k]; } mb.poly(p, n, 1); };
  // a square or oblong pier's rings: R = [[y, half across, half deep], ...], between consecutive rings; sk: sides left out
  const rings = (P, R, sides = [0, 1, 2, 3]) => { for (let i = 0; i + 1 < R.length; i++) { const [ya, a, b] = R[i], [yb, c, d] = R[i + 1]; for (const k of sides) { const q = [[-1, -1], [1, -1], [1, 1], [-1, 1]], [p0, p1] = [q[k], q[(k + 1) % 4]], O = [[0, -1], [1, 0], [0, 1], [-1, 0]][k], o = P(O[0], 0, O[1]), z = P(0, 0, 0);
    const flat = abs(yb - ya) < 1e-6; face([P(p0[0] * a, ya, p0[1] * b), P(p1[0] * a, ya, p1[1] * b), P(p1[0] * c, yb, p1[1] * d), P(p0[0] * c, yb, p0[1] * d)], flat ? [0, c < a ? 1 : -1, 0] : [o[0] - z[0], 0, o[2] - z[2]]); } } };
  const cove = (y0, y1, a, b, k = 4) => Array.from({ length: k + 1 }, (_, i) => { const t = i / k; return [mix(y0, y1, t), a + (b - a) * (1 - sqrt(max(0, 1 - t * t)))]; }); // (a quarter round, upright at its foot)
  const seg = lod ? 1 : 4;
  for (const R0 of runs) for (const [i0, [a0, b0, k0, k1]] of spans(R0).entries()) {
    const near = (w) => (u) => u + w > a0 && u - w < b0, r = { ...R0, u0: a0, u1: b0, c0: k0 && R0.c0, c1: k1 && R0.c1, e0: k0 && R0.e0, e1: k1 && R0.e1, gaps: R0.gaps.filter(near(1.65)), posts: R0.posts.filter(near(0)), pil: R0.pil.filter(near(0)) };
    const Pt = (u, y, n) => (r.ax ? [r.o + r.s * n, y, u] : [u, y, r.o + r.s * n]), E0 = (n) => r.u0 + (r.c0 ? n : 0), E1 = (n) => r.u1 - (r.c1 ? n : 0);
    const d = r.d || 0, d0 = r.d0 || 0, d1 = r.d1 || 0, low = (n0, y0, n1, y1, out, k0 = 1, k1 = 1) => face([Pt(E0(n0 - k0 * d0), y0, n0 - k0 * d), Pt(E1(n0 - k0 * d1), y0, n0 - k0 * d), Pt(E1(n1 - k1 * d1), y1, n1 - k1 * d), Pt(E0(n1 - k1 * d0), y1, n1 - k1 * d)], out); // (a piece below the band)
    const dir = (n, y) => (r.ax ? [r.s * n, y, 0] : [0, y, r.s * n]), al = (k) => (r.ax ? [0, 0, k] : [k, 0, 0]);
    const strip = (n0, y0, n1, y1, out) => face([Pt(E0(n0), y0, n0), Pt(E1(n0), y0, n0), Pt(E1(n1), y1, n1), Pt(E0(n1), y1, n1)], out); // a piece of the section swept from end to end
    if (!i0) { const E = [r.u0, r.u1, r.c0, r.c1]; [r.u0, r.u1, r.c0, r.c1] = [R0.u0, R0.u1, R0.c0, R0.c1]; stone(); low(-1.1, -2, 0, 1.4, dir(-1, 0.3)); low(0, 1.4, 0.75, 1.4, [0, 1, 0]); [r.u0, r.u1, r.c0, r.c1] = E; } // the footing (it runs on past the towers' feet)
    mb.mat = M.MARBLE; mb.eb = GLYPH; mb.ea = 20; low(0.75, 1.4, 0.75, 5.15, dir(-1, 0)); mb.eb = mb.ea = 0; // the inscribed panels
    white(); low(0.75, 5.15, 0, 5.15, [0, -1, 0], 1, 0); // the upper band's soffit
    strip(4.25, -2, 4.25, 8.1, dir(1, 0)); strip(4.25, 8.1, 4.75, 8.1, [0, -1, 0]); strip(4.75, 8.1, 4.75, 9.6, dir(1, 0)); // the court's lower wall and its coping
    tan(); strip(4.75, 9.6, 3.15, 9.6, [0, 1, 0]); strip(3.15, 9.6, 3.15, 10.62, dir(1, 0));
    // the upper band, cell by cell: solid, crenel, solid... (its foot cut at the same places, so no edge meets a corner midway)
    const cell = (a, b, fa, fb) => { white(); face([Pt(a(0, 5.15), 5.15, 0), Pt(b(0, 5.15), 5.15, 0), Pt(b(0, 7.48), 7.48, 0), Pt(a(0, 7.48), 7.48, 0)], dir(-1, 0)); if (fa) { face([Pt(a(0, 7.48), 7.48, 0), Pt(b(0, 7.48), 7.48, 0), Pt(b(0, 10.62), 10.62, 0), Pt(a(0, 10.62), 10.62, 0)], dir(-1, 0)); tan(); face([Pt(a(0, 10.62), 10.62, 0), Pt(b(0, 10.62), 10.62, 0), Pt(b(1.1, 10.62), 10.62, 1.1), Pt(a(1.1, 10.62), 10.62, 1.1)], [0, 1, 0]); }
      tan(); face([Pt(a(1.1, 10.62), 10.62, 1.1), Pt(b(1.1, 10.62), 10.62, 1.1), Pt(b(3.15, 10.62), 10.62, 3.15), Pt(a(3.15, 10.62), 10.62, 3.15)], [0, 1, 0]); };
    const g = (y) => 1.4 + 0.25 * clamp((y - 7.48) / 3.14, 0, 1); // half a crenel's width at y
    const lim = (n, u) => clamp(u, E0(n), E1(n)); let left = (n) => E0(n);
    for (const c of r.gaps) { const L = (n, y) => lim(n, c - g(y)), R = (n, y) => lim(n, c + g(y)); cell(left, L, true); cell(L, R, false);
      tan(); face([Pt(c - g(7.48), 7.48, 0), Pt(c + g(7.48), 7.48, 0), Pt(c + g(7.48), 7.48, 0.15), Pt(c - g(7.48), 7.48, 0.15)], [0, 1, 0]); face([Pt(c - g(7.48), 7.48, 0.15), Pt(c + g(7.48), 7.48, 0.15), Pt(c + g(10.62), 10.62, 1.1), Pt(c - g(10.62), 10.62, 1.1)], dir(-1, 0.3)); // its sill and sloped back
      white(); for (const k of [-1, 1]) face([Pt(c + k * g(7.48), 7.48, 0), Pt(c + k * g(10.62), 10.62, 0), Pt(c + k * g(10.62), 10.62, 1.1), Pt(c + k * g(7.48), 7.48, 0.15)], al(-k)); // its cheeks
      left = R; }
    cell(left, (n) => E1(n), true);
    for (const [on, u, k] of [[r.e0, r.u0, -1], [r.e1, r.u1, 1]]) if (on) { stone(); face([[-1.1, -2], [0.75, -2], [0.75, 1.4], [0, 1.4]].map(([n, y]) => Pt(u, y, n - d)), al(k)); white(); for (const [a, b, c, e] of [[0.75 - d, 4.25, -2, 5.15], [0, 4.25, 5.15, 8.1], [0, 4.75, 8.1, 9.6], [0, 3.15, 9.6, 10.62]]) face([Pt(u, c, a), Pt(u, c, b), Pt(u, e, b), Pt(u, e, a)], al(k)); } // an open end
    // the red frame round each panel: along the top, and beside every post
    carving = true; const at = (u, n) => (x, y, z) => Pt(u + x, y, n + z), bar = (u0, u1, y0, y1, ends) => { const P = at((u0 + u1) / 2, 0.75 - d), a = (u1 - u0) / 2; rings(P, [[y0, a, 0.1], [y1, a, 0.1]], ends ? [0, 1, 3] : [0]); if (ends) return; for (const [y, ny] of [[y0, -1], [y1, 1]]) face([P(-a, y, -0.1), P(a, y, -0.1), P(a, y, 0), P(-a, y, 0)], [0, ny, 0]); };
    const po = [...(r.c0 ? [E0(1.2)] : []), ...r.posts, ...(r.c1 ? [E1(1.2)] : [])]; paint(mb, RED);
    if (!lod) { bar(E0(0.65), E1(0.65), 4.65, 4.9, false); for (const u of po) for (const k of [-1, 1]) { const c = u + k * 1.4; if (c > E0(1.9) && c < E1(1.9)) bar(c - 0.13, c + 0.13, 1.4, 4.65, true); } }
    // the posts: white, a gilt ring, flaring to the band over them
    for (const u of r.posts) { const P = at(u, 0.75 - d), cap = min(0.5, 0.73 - d); white(); rings(P, [[1.4, 0.8, 0.25], [4.3, 0.8, 0.25], ...(lod ? [[5.15, 1.2, cap]] : cove(4.3, 5.15, 0, 1).slice(1).map(([y, t]) => [y, 0.8 + 0.4 * t, 0.25 + (cap - 0.25) * t]))], [0, 1, 3]); if (!lod) { gold(); rings(P, [[4.27, 0.8, 0.25], [4.27, 0.85, 0.3], [4.37, 0.85, 0.3], [4.37, 0.8, 0.25]], [0, 1, 3]); } }
    // the court's pilasters: a stepped base, a gilt ring, a capital whose slab lies on the coping
    for (const u of r.pil) { const c = r.e0 || r.e1 ? 3.9 : 3.15, P = at(u, c), f = (n) => n - c; /* (at an open end: a free pier, all four sides) */ stone(); rings(P, [[-2, 1.65, f(5.15)], [0.8, 1.65, f(5.15)], [0.8, 1.52, f(5.03)], [1.1, 1.52, f(5.03)], [1.1, 1.45, f(4.95)], [8.1, 1.45, f(4.95)], ...cove(8.1, 9.45, 0, 1, seg).slice(1).map(([y, t]) => [y, 1.45 + 0.5 * t, f(4.95 + 0.5 * t)]), [9.87, 1.95, f(5.45)]], r.e0 || r.e1 ? [0, 1, 2, 3] : [1, 2, 3]);
      face([[-1.95, r.e0 || r.e1 ? -f(5.45) : 0], [1.95, r.e0 || r.e1 ? -f(5.45) : 0], [1.95, f(5.45)], [-1.95, f(5.45)]].map(([x, z]) => P(x, 9.87, z)), [0, 1, 0]); if (!lod) { gold(); rings(P, [[7.95, 1.45, f(4.95)], [7.95, 1.52, f(5.02)], [8.12, 1.52, f(5.02)], [8.12, 1.45, f(4.95)]], [1, 2, 3]); } }
    carving = false;
  }
  // the posts outside each corner and the pilasters in the court's corners
  carving = true;
  for (const [x, z] of WALL_CORNERS) {
    if (!bay && x < -150) continue;
    const sx = x > 0 ? -1 : 1, sz = z > 0 ? -1 : 1, P = (n) => (a, y, b) => [x + sx * n + a, y, z + sz * n + b];
    white(); rings(P(1.1), [[1.4, 0.85, 0.85], [4.3, 0.85, 0.85], ...cove(4.3, 5.15, 0.85, 1.08, seg).slice(1).map(([y, a]) => [y, a, a])]); if (!lod) { gold(); rings(P(1.1), [[4.27, 0.85, 0.85], [4.27, 0.9, 0.9], [4.37, 0.9, 0.9], [4.37, 0.85, 0.85]]); }
    const R = [[-2, 1.62], [0.8, 1.62], [0.8, 1.49], [1.1, 1.49], [1.1, 1.42], [8.1, 1.42], ...cove(8.1, 9.45, 1.42, 1.92, seg).slice(1), [9.87, 1.92]]; stone(); rings(P(4.18), R.map(([y, a]) => [y, a, a])); face([[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => P(4.18)(a * 1.92, 9.87, b * 1.92)), [0, 1, 0]);
    if (!lod) { gold(); rings(P(4.18), [[7.95, 1.42, 1.42], [7.95, 1.49, 1.49], [8.12, 1.49, 1.49], [8.12, 1.42, 1.42]]); } }
  // the towers: sandstone, a gilt ring, a striped cavetto, a slab
  const pig = [RED, OCHRE, BLUE, RED, WHITE, OCHRE, RED, OCHRE], ns = lod ? 8 : 40, sqr = (R) => R.map(([y, a]) => [y, a, a]);
  for (const [x, z] of WALL_TOWERS) { const P = (a, y, b) => [x + a, y, z + b];
    stone(); rings(P, sqr([[-2, 3.15], [0.8, 3.15], [0.8, 3.0], [1.1, 3.0], [1.1, 2.9], [10.62, 2.9]])); rings(P, sqr([[12.15, 3.3], [12.15, 3.4], [12.6, 3.4]])); face([[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => P(a * 3.4, 12.6, b * 3.4)), [0, 1, 0]);
    gold(); rings(P, sqr([[10.62, 2.9], [10.62, 3.03], [10.86, 3.03], [10.86, 2.9]]));
    const C = cove(10.86, 12.15, 2.9, 3.3, seg); for (let k = 0; k < 4; k++) for (let i = 0; i < ns; i++) { paint(mb, pig[(i * 5 + (i >> 2)) % pig.length]); const t0 = i / ns * 2 - 1, t1 = (i + 1) / ns * 2 - 1, Q = (t, y, a) => P(...[[t * a, y, -a], [a, y, t * a], [-t * a, y, a], [-a, y, -t * a]][k]), O = [[0, -1], [1, 0], [0, 1], [-1, 0]][k];
      for (let j = 0; j < seg; j++) face([Q(t0, ...C[j]), Q(t1, ...C[j]), Q(t1, ...C[j + 1]), Q(t0, ...C[j + 1])], [O[0], 0, O[1]]); } }
  mb.eb = mb.ea = 0; return mb.build();
}
// the far complex's plan, measured off the kit (tools/kitlab/pyr_plan.py, reference/kb3d/plan/plan.json)
// metres at 2.4x, relative to the pyramid's centre; x mirrored from the kit (its east, the terrace's side, is -x here)
const KP = {
  terraceOn: false, // the terrace building, still on trial: false takes away all that is its own (the building, the wall's bay round it, the
  // banners and torches beside it, what stands on it) and closes the wall straight
  terrace: [-131.6, -0.75], // the terrace building's block centre (its front, the pavilions, facing -x)
  entranceZ: -125.1, // the entrance's wall line (its towers 5.7 m out from the wall)
  obelisks: [[-154.3, -118.8], [135.5, -118.8], [135.5, 117.6], [-154.3, 117.6]],
  banners: [[-131.3, 46.3], [-110, -93.2], [-111.5, -59.7], [-131.3, -41.1], [-110, 63.4], [-111.5, 96.9]],
  torches: [[-123.9, 63.4], [-116.5, 63.4], [-123.9, 97], [-116.5, 97], [-123.9, -93.2], [-116.5, -93.2], [-123.9, -63], [-116.5, -63], // at the stairs' feet
  ],
  torchesDoors: [[-194.5, -20.1], [-194.5, -7], [-194.5, 5.7], [-194.5, 18.7]], // before the terrace's pavilions' doors
  torchesHall: [-175.2, -110].flatMap((x) => [-20.1, -7, 5.7, 18.7].map((z) => [x, z])), potsHall: [-149.3, -130.3].flatMap((x) => [-13.5, -0.8, 12.1].map((z) => [x, z])), // in the terrace's hall
  torchesHigh: [[-116.5, -29], [-124.1, -29], [-153.8, -8.1], [-153.8, 7]], // on the terrace (17.2 m up)
  pots: [[-175.9, -22, 0.4], [-174.8, 26.5, 2.1], [-174.5, -27.7, 1.2]], // on the terrace
};
// a prism: the outline Q ([z, y], convex) extruded along x from x0 to x1
function extrudeX(mb, Q, x0, x1) {
  let a2 = 0; for (let i = 0; i < Q.length; i++) { const p = Q[i], q = Q[(i + 1) % Q.length]; a2 += p[0] * q[1] - q[0] * p[1]; } if (a2 < 0) Q = Q.slice().reverse();
  for (let i = 0; i < Q.length; i++) { const a = Q[i], b = Q[(i + 1) % Q.length], ez = b[0] - a[0], ey = b[1] - a[1], l = hypot(ez, ey) || 1, n = [0, -ez / l, ey / l];
    mb.quad(mb.v(x0, a[1], a[0], ...n), mb.v(x0, b[1], b[0], ...n), mb.v(x1, b[1], b[0], ...n), mb.v(x1, a[1], a[0], ...n)); }
  mb.poly(Q.map(([z, y]) => [x0, y, z]), [-1, 0, 0], 1); mb.poly(Q.map(([z, y]) => [x1, y, z]), [1, 0, 0], 1);
}
// a prism: the outline C ([x, y], convex) extruded along z from z0 to z1
function extrudeZ(mb, C, z0, z1) {
  let a2 = 0; for (let i = 0; i < C.length; i++) { const p = C[i], q = C[(i + 1) % C.length]; a2 += p[0] * q[1] - q[0] * p[1]; } if (a2 < 0) C = C.slice().reverse();
  extrude(mb, C, 0, z0, z1);
}
// the river end: a stone quay with a stair of steps down to the water (-z), and the paved avenue and forecourt behind it
function meshFarQuay(F) {
  const mb = new MB(1 << 13), y = F.y + 0.12, zq = F.quay, za = F.aveA, zi = za + 48;
  // quay block (waterline from sea level), carried inland past the natural shore; its top a little below the flags
  // laid on it, so no two surfaces share a plane
  mb.mat = M.QUAY; mb.ea = 255; mb.box(-46, -4, zq, 46, y - 0.08, zi, 0.1); mb.ea = 0;
  mb.mat = M.TRIM; mb.box(-46.3, y - 0.05, zq - 0.3, 46.3, y + 0.35, zq + 0.9, 0.08); // coping along the water
  for (let x = -42; x <= 42; x += 7) if (abs(x) > 20) mb.lathe([[0.32, y + 0.3], [0.3, y + 0.9], [0.4, y + 1.05], [0.25, y + 1.2], [0, y + 1.25]], { seg: 10, cx: x, cz: zq + 0.5 }); // bollards
  mb.mat = M.STEP; for (let i = 0, n = round(y / 0.25); i < n; i++) { const yy = y - (i + 1) * 0.25, z1 = zq - i * 0.4; mb.box(-18, -2, z1 - 0.4, 18, yy + 0.25, z1, 0); }
  // flags (blocks, as in the city): the quay's deck either side of the avenue, the avenue up to the gate, a small
  // square round the gate; past the gate the ground is sand
  mb.mat = M.PAVE;
  mb.box(-46, y - 0.3, zq + 0.9, 46, y, za, 0.05);
  mb.box(-46, y - 0.3, za, -20, y, zi, 0.05); mb.box(20, y - 0.3, za, 46, y, zi, 0.05);
  mb.box(-20, F.y - 1, za, 20, y, F.gate - 6, 0.05); // avenue
  mb.box(-24, F.y - 1, F.gate - 6, 24, y, F.gate + 6, 0.05); // round the gate
  return mb.build();
}

// ---- the horned bell
// The bell is the same four times round (0° the front, 90° a side), so one quarter is measured: the black ground's radius
// under the relief, [height, r at 0°, 15° … 90°], in its three stretches, each standing inside the one above.
const BELL = {
  skirt: [[0.15, 0.574, 0.568, 0.563, 0.571, 0.588, 0.596, 0.599], [0.25, 0.526, 0.52, 0.511, 0.513, 0.526, 0.54, 0.545], [0.35, 0.477, 0.473, 0.466, 0.467, 0.478, 0.494, 0.502], [0.44, 0.43, 0.425, 0.42, 0.419, 0.429, 0.447, 0.458], [0.53, 0.38, 0.377, 0.375, 0.373, 0.38, 0.4, 0.413]],
  body: [[0.545, 0.408, 0.41, 0.412, 0.416, 0.423, 0.428, 0.431], [0.62, 0.386, 0.385, 0.384, 0.385, 0.389, 0.393, 0.394], [0.71, 0.357, 0.354, 0.352, 0.352, 0.354, 0.355, 0.355], [0.81, 0.324, 0.322, 0.32, 0.321, 0.322, 0.32, 0.319], [0.92, 0.275, 0.275, 0.278, 0.281, 0.281, 0.276, 0.274], [1.0, 0.232, 0.234, 0.24, 0.245, 0.243, 0.24, 0.234], [1.055, 0.208, 0.209, 0.211, 0.214, 0.213, 0.211, 0.208]],
  neck: [[1.09, 0.209, 0.209, 0.209, 0.206, 0.204, 0.205, 0.207], [1.17, 0.188, 0.187, 0.187, 0.191, 0.19, 0.187, 0.184], [1.26, 0.162, 0.163, 0.168, 0.172, 0.17, 0.165, 0.162], [1.34, 0.152, 0.152, 0.157, 0.164, 0.153, 0.152, 0.152], [1.39, 0.148, 0.148, 0.15, 0.158, 0.15, 0.151, 0.151]],
  // the gilt bands lying on it: stretch, width, how far proud, path [degrees, height of its middle]
  bands: [
    ['skirt', 0.034, 0.018, [[0, 0.192], [15, 0.183], [37, 0.181]]], // the foot's
    ['skirt', 0.026, 0.012, [[0, 0.455], [10, 0.45]]], // under the great arc
    ['skirt', 0.045, 0.021, [[52, 0.321], [60, 0.325], [75, 0.329], [90, 0.331]]],
    ['body', 0.041, 0.014, [[39, 0.7], [50, 0.695], [60, 0.693], [90, 0.692]]],
    ['body', 0.036, 0.013, [[17, 0.76], [35, 0.748]]],
    ['body', 0.03, 0.011, [[0, 1.014], [18, 1.018], [30, 1.012], [45, 1.005], [55, 1.0], [65, 0.986], [75, 0.967], [83, 0.94], [85.5, 0.93]]], // the garland the side ankhs hang from
    ['neck', 0.038, 0.011, [[0, 1.355], [25, 1.352]]],
  ],
  // the curved relief: stretch, copies (4: mirrored to every quarter, 2: front and back, as measured across the middle),
  // caps (its cut ends show), stations [one edge: degrees, height, the other edge: degrees, height, how far proud]
  relief: [
    ['body', 4, 0, [[0, 0.46, 0, 0.548, 0.024], [5, 0.463, 4.5, 0.551, 0.022], [10, 0.473, 9.5, 0.561, 0.021], [15, 0.488, 14, 0.574, 0.019], [20, 0.507, 18.5, 0.592, 0.018], [25, 0.534, 22.5, 0.615, 0.02], [30, 0.574, 26.5, 0.645, 0.021], [34, 0.608, 30, 0.68, 0.022], [37.5, 0.65, 33.5, 0.727, 0.02], [40, 0.7, 36.5, 0.775, 0.018], [42.5, 0.755, 38, 0.81, 0.013], [44.2, 0.825, 39.5, 0.845, 0.013]]], // the great arc
    ['body', 4, 0, [[12, 1.056, 29, 1.054, 0.018], [9, 1.035, 20.5, 1.03, 0.018], [7.7, 1.01, 17, 1.01, 0.019], [7.6, 0.99, 16.5, 0.99, 0.018], [8.5, 0.965, 17.3, 0.97, 0.017], [11, 0.935, 19.5, 0.945, 0.018], [15, 0.912, 23, 0.929, 0.019], [20, 0.893, 28, 0.916, 0.021], [27, 0.881, 32, 0.911, 0.02], [37, 0.874, 37, 0.909, 0.02]]], // from the collar to the upper medallion
    ['skirt', 4, 0, [[9.6, 0.48, 15.3, 0.495, 0.018], [9.6, 0.435, 15, 0.44, 0.019], [10.2, 0.4, 15.4, 0.405, 0.018], [11.5, 0.365, 17, 0.365, 0.018], [14, 0.33, 19.5, 0.332, 0.018], [17.5, 0.297, 23, 0.308, 0.016], [23, 0.267, 27, 0.293, 0.017], [33, 0.244, 33, 0.284, 0.017]]], // from the great arc to the lower medallion
    ['skirt', 4, 0, [[35.2, 0.53, 40.6, 0.53, 0.019], [35, 0.49, 40.2, 0.49, 0.017], [35.6, 0.445, 41, 0.445, 0.02], [37, 0.41, 42.5, 0.41, 0.022], [41, 0.36, 47, 0.36, 0.022], [44, 0.33, 49, 0.33, 0.022]]],
    ['skirt', 4, 0, [[11.3, 0.4, 13.7, 0.37, 0.012], [11.5, 0.28, 14.1, 0.28, 0.01], [12.3, 0.176, 14.5, 0.176, 0.02]]], // the skirt's upright bars
    ['skirt', 4, 0, [[60.6, 0.53, 66, 0.53, 0.013], [60, 0.45, 65.1, 0.45, 0.012], [59.3, 0.335, 63.8, 0.335, 0.012]]],
    ['skirt', 4, 0, [[52.5, 0.21, 55.6, 0.265, 0.02], [53.7, 0.18, 57.8, 0.2, 0.02], [54.9, 0.14, 59.8, 0.14, 0.02]]],
    ['body', 2, 0, [[-2.3, 0.85, 2.3, 0.85, 0.007], [-3, 1.01, 3, 1.01, 0.007]]], ['body', 2, 0, [[-1.8, 0.54, 1.8, 0.54, 0.013], [-1.9, 0.655, 1.9, 0.655, 0.013]]], // over and under the front ring
    ['neck', 4, 1, [[60.9, 1.42, 60.9, 1.381, 0.02], [52, 1.422, 52, 1.38, 0.025], [45, 1.42, 47, 1.377, 0.025], [36, 1.41, 42, 1.367, 0.027], [29, 1.392, 38.5, 1.352, 0.029], [24, 1.365, 36.3, 1.335, 0.029], [21.8, 1.33, 35.6, 1.32, 0.027], [22.5, 1.305, 36.6, 1.305, 0.027], [25.5, 1.28, 39, 1.287, 0.027], [31, 1.257, 43, 1.273, 0.027], [39, 1.239, 50, 1.267, 0.025], [50, 1.23, 55, 1.267, 0.024], [62.3, 1.234, 61.4, 1.269, 0.022]]], // the neck's open rings
    ['neck', 4, 0, [[24.5, 1.1, 36.5, 1.096, 0.017], [20.5, 1.13, 30.5, 1.128, 0.017], [18, 1.16, 27.2, 1.155, 0.017], [17.6, 1.18, 26.7, 1.18, 0.017], [19, 1.21, 29, 1.21, 0.017], [23, 1.235, 33, 1.227, 0.017], [31, 1.26, 40, 1.242, 0.017], [38, 1.268, 46, 1.25, 0.015]]], // the hoop round each boss
    ['neck', 4, 0, [[57, 1.265, 52, 1.243, 0.017], [62, 1.25, 56, 1.229, 0.017], [67, 1.236, 60.5, 1.214, 0.017], [71, 1.21, 63, 1.193, 0.017], [72.7, 1.18, 64, 1.175, 0.017], [72.2, 1.14, 63, 1.14, 0.016], [71.4, 1.085, 62.5, 1.085, 0.016]]],
    ['neck', 4, 0, [[0, 1.324, 0, 1.3, 0.015], [5, 1.32, 2.2, 1.298, 0.015], [9.5, 1.308, 3.3, 1.29, 0.016], [11.2, 1.292, 3.1, 1.28, 0.017], [9.5, 1.272, 1.8, 1.266, 0.018], [5, 1.247, 0, 1.257, 0.018], [3, 1.234, 0, 1.238, 0.015]]], // the front ankh: loop, arms, stem
    ['neck', 4, 1, [[0, 1.229, 0, 1.247, 0.016], [5, 1.228, 5, 1.247, 0.016], [14, 1.221, 14, 1.25, 0.017]]], ['neck', 2, 1, [[-6.1, 1.131, 6.1, 1.131, 0.016], [-4, 1.18, 4, 1.18, 0.015], [-3.3, 1.235, 3.3, 1.235, 0.016]]],
    ['body', 4, 0, [[90, 1.003, 90, 0.983, 0.008], [86, 0.995, 88.2, 0.977, 0.007], [83.2, 0.97, 87.4, 0.965, 0.007], [84.5, 0.945, 88.3, 0.949, 0.006], [86.8, 0.932, 90, 0.944, 0.006], [88.6, 0.924, 90, 0.934, 0.006]]], // the side ankh: loop, drop, arms
    ['body', 4, 0, [[88.6, 0.93, 90, 0.922, 0.006], [87, 0.914, 90, 0.905, 0.006], [85, 0.89, 88.8, 0.885, 0.006], [83.3, 0.862, 88, 0.866, 0.006], [84.4, 0.838, 88.4, 0.852, 0.007], [87, 0.823, 89.1, 0.846, 0.007], [90, 0.819, 90, 0.844, 0.007]]],
    ['body', 4, 1, [[83, 0.915, 83, 0.933, 0.008], [90, 0.915, 90, 0.935, 0.008]]],
  ],
  // the medallions, flat discs leaning on the cone: centre, the way they face, sides round; gilt section [r, height off
  // the disc] from the rim in, then the black dome's
  discs: [
    [[0.3844, 0.2615, -0.406], [0.607, 0.315, -0.729], 20, [[0.117, -0.06], [0.1155, -0.011], [0.104, -0.004], [0.084, 0.004], [0.071, 0.004]], [[0.071, 0.003], [0.058, 0.0135], [0.034, 0.0225], [0, 0.026]]],
    [[0.2509, 0.8982, -0.1987], [0.695, 0.388, -0.605], 18, [[0.0885, -0.05], [0.087, -0.01], [0.08, -0.005], [0.066, 0.003], [0.05, 0.006]], [[0.05, 0.006], [0.041, 0.012], [0.024, 0.018], [0, 0.021]]],
    [[0, 0.756, -0.3644], [0, 0.308, -0.951], 24, [[0.114, -0.05], [0.111, -0.016], [0.104, -0.007], [0.084, 0.001], [0.067, 0.005], [0.06, 0.001], [0.054, -0.045]], null], // the front ring, open
    [[0.1566, 1.1804, -0.1566], [0.683, 0.075, -0.727], 16, [[0.0505, -0.05], [0.0495, -0.009], [0.043, -0.003], [0.024, 0.002], [0, 0.004]], null], // the neck's gilt bosses
  ],
  ring: [[0.1495, -0.053], [0.1495, 0.051], [0.134, 0.0735], [0.0715, 0.0735], [0.0555, 0.05], [0.0555, -0.053], [0.0715, -0.076], [0.134, -0.076], [0.1495, -0.053]], // the hanging ring's section [r, forward], round (0, 1.5665)
  // the horns, one side (the other mirrored). axis: [way along from near the tip, x, y, z]; girth: [way along, r] of the
  // black; hoops: the gilt bands, leaning rings [way along, lean about the axis' two sides (cos, sin), width]
  horns: [
    { tip: -0.043, cap: 0.004, axis: [[-0.043, 0.2915, 1.886, 0.108], [0, 0.2555, 1.879, 0.0969], [0.03, 0.2354, 1.8597, 0.0863], [0.06, 0.2196, 1.8375, 0.0772], [0.1, 0.207, 1.8022, 0.0657], [0.14, 0.2049, 1.7648, 0.0593], [0.18, 0.2145, 1.7278, 0.056], [0.22, 0.234, 1.6943, 0.0497], [0.26, 0.2553, 1.6616, 0.0416], [0.3, 0.2707, 1.6267, 0.0332], [0.34, 0.2697, 1.5899, 0.0252], [0.38, 0.2545, 1.5541, 0.0191], [0.42, 0.2299, 1.5235, 0.0138], [0.48, 0.193, 1.477, 0.006]],
      girth: [[-0.043, 0.0002], [-0.038, 0.013], [-0.025, 0.018], [0, 0.021], [0.03, 0.025], [0.06, 0.031], [0.1, 0.04], [0.14, 0.049], [0.18, 0.055], [0.22, 0.059], [0.26, 0.062], [0.3, 0.066], [0.34, 0.068], [0.38, 0.066], [0.42, 0.062], [0.48, 0.05]],
      hoops: [[0.026, -0.0037, -0.0063, 0.02], [0.0617, -0.0002, 0.002, 0.02], [0.1261, -0.0148, -0.0108, 0.022], [0.1914, -0.0239, -0.0072, 0.024], [0.2597, 0.0036, -0.0035, 0.026], [0.3431, 0.0269, 0.0019, 0.026], [0.4081, 0.0085, -0.0094, 0.024], [0.437, 0.006, -0.003, 0.02]] },
    { tip: -0.074, cap: -0.03, axis: [[-0.074, 0.42, 1.724, 0.1125], [-0.035, 0.452, 1.705, 0.104], [0, 0.4708, 1.6766, 0.095], [0.03, 0.4808, 1.6506, 0.0846], [0.06, 0.4872, 1.6236, 0.0749], [0.1, 0.4881, 1.5862, 0.0628], [0.14, 0.4812, 1.5489, 0.0513], [0.18, 0.4658, 1.5141, 0.0412], [0.22, 0.4439, 1.4826, 0.0324], [0.26, 0.4169, 1.4551, 0.0244], [0.3, 0.385, 1.433, 0.018], [0.34, 0.3496, 1.4173, 0.0132], [0.38, 0.3118, 1.4093, 0.0088], [0.42, 0.2746, 1.4092, 0.0046]],
      girth: [[-0.074, 0.0002], [-0.069, 0.011], [-0.055, 0.016], [-0.03, 0.02], [0, 0.0255], [0.04, 0.0325], [0.08, 0.04], [0.12, 0.0455], [0.16, 0.051], [0.2, 0.054], [0.24, 0.056], [0.28, 0.0565], [0.32, 0.054], [0.36, 0.05], [0.42, 0.045]],
      hoops: [[-0.013, 0, 0.002, 0.018], [0.0399, 0.0036, 0.0022, 0.02], [0.1056, -0.0087, 0.0011, 0.022], [0.1852, 0.0158, -0.0049, 0.022], [0.2375, 0.024, 0.0009, 0.024], [0.2996, 0.0117, 0.0019, 0.022], [0.3454, 0.0133, -0.011, 0.022], [0.3882, 0.0118, -0.01, 0.022]] },
  ],
  // the ropes at their root: girth in the horns' plane and across it, each strand's width along the rope, strands (their
  // sign the way they wind), axis [x, y, z, share of the girth]
  ropes: [
    [0.045, 0.056, 0.04, 2, [[0.15, 1.2, 0, 0.75], [0.18, 1.27, 0, 1], [0.199, 1.326, 0, 1], [0.214, 1.375, 0.001, 1], [0.226, 1.42, 0.002, 0.8]]], // out of the neck
    [0.048, 0.071, 0.038, -3, [[0.09, 1.61, 0, 0.5], [0.133, 1.572, 0.001, 0.97], [0.155, 1.54, 0.002, 1], [0.19, 1.485, 0.003, 1], [0.228, 1.434, 0.003, 1.06], [0.265, 1.409, 0.004, 1.15], [0.296, 1.408, 0.007, 1.13], [0.312, 1.41, 0.009, 0.7], [0.345, 1.416, 0.013, 0.5]]], // from the ring down into the lower horn
    [0.026, 0.028, 0, 0, [[0.082, 1.488, -0.034, 1], [0.145, 1.452, -0.038, 1], [0.215, 1.405, -0.018, 0.9]]], [0.026, 0.028, 0, 0, [[0.082, 1.488, 0.034, 1], [0.145, 1.452, 0.038, 1], [0.215, 1.405, 0.018, 0.9]]], // two strands under the ring
  ],
  // the turned rings: their section [r, height] at the front and at the sides, foot to head
  lip: [[[0.6, 0.003], [0.638, 0.0], [0.664, 0.009], [0.668, 0.018], [0.619, 0.148], [0.611, 0.157], [0.566, 0.166]], [[0.6, 0.003], [0.643, 0.0], [0.666, 0.009], [0.672, 0.018], [0.636, 0.134], [0.628, 0.141], [0.585, 0.151]]],
  rim: [[[0.37, 0.527], [0.394, 0.527], [0.41, 0.534], [0.413, 0.541], [0.39, 0.553]], [[0.4, 0.526], [0.417, 0.526], [0.433, 0.533], [0.437, 0.54], [0.41, 0.555]]],
  collar: [[[0.203, 1.052], [0.244, 1.055], [0.248, 1.062], [0.243, 1.1], [0.238, 1.106], [0.2, 1.107]], [[0.205, 1.037], [0.241, 1.039], [0.245, 1.046], [0.242, 1.083], [0.236, 1.089], [0.2, 1.093]]],
  crown: [[[0.146, 1.387], [0.163, 1.392], [0.166, 1.398], [0.165, 1.428], [0.159, 1.433]], [[0.148, 1.385], [0.163, 1.39], [0.166, 1.396], [0.164, 1.427], [0.158, 1.433]]],
};
const DARKMETAL = 255; // gold's material with this eb: burnished dark metal (fs in sh_scene.js)
function meshHornedBell(lod) {
  const mb = new MB(8192), step = lod ? 15 : 7.5, black = () => { unpaint(mb, M.GOLD); mb.eb = DARKMETAL; }, gold = () => unpaint(mb, M.GOLD), quarter = (t) => { t = ((t % 180) + 180) % 180; return t > 90 ? 180 - t : t; };
  const mix = (a, b, k) => a + (b - a) * k, polar = (r, y, t) => [r * sin(t * DEG), y, -r * cos(t * DEG)];
  const across = (row, t) => { const u = quarter(t) / 15, i = min(5, Math.floor(u)); return mix(row[i + 1], row[i + 2], u - i); };
  const ground = (Q, y, t) => { let i = 0; while (i < Q.length - 2 && y > Q[i + 1][0]) i++; return mix(across(Q[i], t), across(Q[i + 1], t), (y - Q[i][0]) / (Q[i + 1][0] - Q[i][0])); };
  // a surface wound round the bell: at(j, t) the point of its row j at t degrees; smooth round, and up it too unless `hard`
  const wrap = (rows, at, hard, t0 = 0, t1 = 360) => { const n = round((t1 - t0) / step), tn = (j, k, t) => { const a = at(j, t), b = at(k, t), c = at(j, t - 1), d = at(j, t + 1); return vnorm(vcross(d.map((v, i) => v - c[i]), b.map((v, i) => v - a[i])).map((v) => -v)); };
    const ring = (j, norm) => { const i0 = mb.nv; for (let s = 0; s <= n; s++) { const t = t0 + (t1 - t0) * s / n; mb.v(...at(j, t), ...norm(t)); } return i0; };
    const join = (a, b) => { for (let s = 0; s < n; s++) mb.quad(a + s, b + s, b + s + 1, a + s + 1); };
    if (hard) for (let j = 0; j + 1 < rows; j++) { const f = (t) => tn(j, j + 1, t); join(ring(j, f), ring(j + 1, f)); }
    else { let p = -1; for (let j = 0; j < rows; j++) { const q = ring(j, (t) => { const a = max(0, j - 1), b = min(rows - 1, j + 1), P = at(a, t), Q = at(b, t), c = at(j, t - 1), d = at(j, t + 1); return vnorm(vcross(d.map((v, i) => v - c[i]), Q.map((v, i) => v - P[i])).map((v) => -v)); }); if (p >= 0) join(p, q); p = q; } } };
  const turned = ([A, B], dip = 0, ...span) => wrap(A.length, (j, t) => { const k = sin(quarter(t) * DEG) ** 2; return polar(mix(A[j][0], B[j][0], k) - dip * sin(2 * t * DEG) ** 2, mix(A[j][1], B[j][1], k), t); }, true, ...span);
  black(); for (const Q of [BELL.skirt, BELL.body, BELL.neck]) wrap(Q.length, (j, t) => polar(across(Q[j], t), Q[j][0], t));
  { const y = 1.4325, i0 = mb.v(0, y, 0, 0, 1, 0), n = 360 / step; for (let s = 0; s <= n; s++) mb.v(...polar(0.16, y, s * step), 0, 1, 0); for (let s = 0; s < n; s++) mb.tri(i0, i0 + s + 2, i0 + s + 1); } // its head
  { const U = [[0.01, 0.322], [0.42, 0.322], [0.55, 0.17], [0.6, 0.003]]; wrap(U.length, (j, t) => polar(U[j][0], U[j][1], t)); } // hollow underneath
  gold(); turned(BELL.lip, 0.0075); /* (a little squarer than round) */ turned(BELL.collar); turned(BELL.crown); turned(BELL.rim, 0, 15, 165); turned(BELL.rim, 0, 195, 345); // (the great arcs cover the rest of the rim)
  // a band laid along a path on the ground: a flat top between two bevels
  const strip = (Q, w, h, path) => { const N = path.length, foot = path.map(([t, y]) => polar(ground(Q, y, t), y, t)), nor = path.map(([t, y]) => { const a = polar(ground(Q, y - 0.01, t), y - 0.01, t), b = polar(ground(Q, y + 0.01, t), y + 0.01, t), c = polar(ground(Q, y, t - 1), y, t - 1), d = polar(ground(Q, y, t + 1), y, t + 1); return vnorm(vcross(b.map((v, i) => v - a[i]), d.map((v, i) => v - c[i]))); });
    const sec = [[-w / 2, -0.004], [-w / 2 + h * 0.45, h], [w / 2 - h * 0.45, h], [w / 2, -0.004]], up = foot.map((p, i) => { const a = foot[max(0, i - 1)], b = foot[min(N - 1, i + 1)]; return vnorm(vcross(nor[i], b.map((v, k) => v - a[k]))); });
    for (let j = 0; j < 3; j++) { const i0 = mb.nv, [a, b] = [sec[j], sec[j + 1]], l = hypot(b[0] - a[0], b[1] - a[1]), nu = -(b[1] - a[1]) / l, nn = (b[0] - a[0]) / l; for (let i = 0; i < N; i++) for (const [u, d] of [a, b]) mb.v(...foot[i].map((v, k) => v + up[i][k] * u + nor[i][k] * d), ...nor[i].map((v, k) => v * nn + up[i][k] * nu)); for (let i = 0; i + 1 < N; i++) mb.quad(i0 + i * 2, i0 + i * 2 + 1, i0 + i * 2 + 3, i0 + i * 2 + 2); } };
  for (const [Q, w, h, path] of BELL.bands) { // each laid four times, or twice where it runs on through the front or a side
    const t0 = path[0][0], t1 = path[path.length - 1][0], n = max(1, Math.ceil((t1 - t0) / step)), P = []; for (let i = 0; i <= n; i++) { const t = mix(t0, t1, i / n); let k = 0; while (k < path.length - 2 && t > path[k + 1][0]) k++; const [a, b] = [path[k], path[k + 1]]; P.push([t, mix(a[1], b[1], (t - a[0]) / (b[0] - a[0]))]); }
    const flip = (c) => P.map(([t, y]) => [c - t, y]).reverse(), runs = t0 === 0 ? [[...flip(0).slice(0, -1), ...P]] : t1 === 90 ? [[...P, ...flip(180).slice(1)]] : [P, flip(180)];
    for (const r of runs) for (const o of [0, 180]) strip(BELL[Q], w, h, r.map(([t, y]) => [t + o, y])); }
  // the curved relief: a flat top between two bevels, its edges given station by station
  const on = (Q, t, y, d) => { const e = 0.01, p = (a, b) => polar(ground(Q, b, a), b, a), A = p(t, y - e), B = p(t, y + e), C = p(t - 1, y), D = p(t + 1, y), n = vnorm(vcross(B.map((v, i) => v - A[i]), D.map((v, i) => v - C[i]))); return [p(t, y).map((v, i) => v + n[i] * d), n]; };
  const sub = (a, b) => a.map((v, i) => v - b[i]), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const ribbon = (Q, S, turn, caps) => { const mir = (t) => (turn[0] < 0 ? turn[1] - t : turn[1] + t), sec = S.map(([a, ya, b, yb, d]) => { const [A] = on(Q, mir(a), ya, 0), [B] = on(Q, mir(b), yb, 0), w = hypot(...sub(A, B)), k = min(0.3, d * 0.45 / w), at = (u, h) => on(Q, mir(mix(a, b, u)), mix(ya, yb, u), h), deep = (y) => (Q === BELL.body && y < 0.54 ? -0.035 : -0.004); return [at(0, deep(ya)), at(k, d), at(1 - k, d), at(1, deep(yb))]; }); // (the great arc hangs off the body, down to the skirt)
    const N = S.length; for (let j = 0; j < 3; j++) { const nn = sec.map((s, i) => { if (j === 1) return [s[1][1], s[2][1]]; const a = sec[max(0, i - 1)], b = sec[min(N - 1, i + 1)]; let n = vnorm(vcross(sub(s[j + 1][0], s[j][0]), sub(b[j][0], a[j][0]))); if (dot(n, s[1][1]) < 0) n = n.map((v) => -v); return [n, n]; });
      const i0 = mb.nv; sec.forEach((s, i) => { mb.v(...s[j][0], ...nn[i][0]); mb.v(...s[j + 1][0], ...nn[i][1]); });
      for (let i = 0; i + 1 < N; i++) { const [p, q, r] = [sec[i][j][0], sec[i][j + 1][0], sec[i + 1][j + 1][0]], a = i0 + i * 2; if (dot(vcross(sub(q, p), sub(r, p)), nn[i][0]) > 0) mb.quad(a, a + 1, a + 3, a + 2); else mb.quad(a, a + 2, a + 3, a + 1); } }
    if (caps) for (const [i, k] of [[0, 1], [N - 1, N - 2]]) { let p = sec[i].map((q) => q[0]), n = vnorm(vcross(sub(p[1], p[0]), sub(p[2], p[0]))); if (dot(n, sub(p[0], sec[k][0][0])) < 0) { p = p.reverse(); n = n.map((v) => -v); } mb.poly(p, n); } };
  for (const [Q, copies, caps, S0] of BELL.relief) { const S = lod ? S0.filter((_, i) => i % 2 === 0 || i === S0.length - 1) : S0; for (const turn of copies === 2 ? [[1, 0], [1, 180]] : [[1, 0], [-1, 0], [1, 180], [-1, 180]]) ribbon(BELL[Q], S, turn, caps); }
  const disc = (c, n, seg, prof) => { const ux = vnorm(vcross([0, 1, 0], n)), uy = vcross(n, ux), m = lod ? seg / 2 : seg; // turned about its own axis
    for (let j = 0; j + 1 < prof.length; j++) { const [a, b] = [prof[j], prof[j + 1]], tip = b[0] === 0, nr = (i) => { const e = (k) => { const p = prof[k], q = prof[k + 1], l = hypot(q[0] - p[0], q[1] - p[1]); return [(q[1] - p[1]) / l, (p[0] - q[0]) / l]; }, f = e(j), g = i === j ? j && e(j - 1) : j + 2 < prof.length && e(j + 1); return g && f[0] * g[0] + f[1] * g[1] > 0.75 ? [f[0] + g[0], f[1] + g[1]] : i > j && tip ? [0, 1] : f; };
      const put = ([r, h], [nu, nn]) => { const i0 = mb.nv; for (let s = 0; s <= m; s++) { const x = cos(s / m * TAU), y = sin(s / m * TAU); mb.v(...c.map((v, k) => v + (ux[k] * x + uy[k] * y) * r + n[k] * h), ...n.map((v, k) => v * nn + (ux[k] * x + uy[k] * y) * nu)); } return i0; }, A = put(a, nr(j)), B = put(b, nr(j + 1));
      for (let s = 0; s < m; s++) if (tip) mb.tri(A + s, A + s + 1, B + s); else mb.quad(A + s, A + s + 1, B + s + 1, B + s); } };
  for (const [c, n, seg, rim, dome] of BELL.discs) for (const sx of c[0] ? [1, -1] : [1]) for (const sz of [1, -1]) { const C = [c[0] * sx, c[1], c[2] * sz], N = [n[0] * sx, n[1], n[2] * sz]; gold(); disc(C, N, seg, rim); if (dome) { black(); disc(C, N, seg, dome); } }
  gold(); disc([0, 1.5665, 0], [0, 0, -1], 28, BELL.ring);
  // round an axis: its point at s, and the two directions square to it there
  const table = (T, s) => { let i = 0; while (i < T.length - 2 && s > T[i + 1][0]) i++; const [a, b] = [T[i], T[i + 1]], k = (s - a[0]) / (b[0] - a[0]); return a.slice(1).map((v, n) => mix(v, b[n + 1], k)); };
  const frame = (T, s) => { const t = vnorm(sub(table(T, s + 0.015), table(T, s - 0.015)).slice(0, 3)), a = vnorm(vcross(t, [0, 0, 1])); return [table(T, s), a, vcross(t, a)]; };
  // a skin of rows, each a function of the angle; mirrored when side < 0. soft: the normal of the whole surface there
  const skin = (rows, m, side, nor) => { const M = (p) => [p[0] * side, p[1], p[2]], A = (s) => s / m * TAU, base = [];
    for (let j = 0; j + 1 < rows.length; j++) { const [f, g] = [rows[j], rows[j + 1]], i0 = mb.nv;
      for (let s = 0; s <= m; s++) { const w = A(s), p = f(w), q = g(w), n = nor ? null : vnorm(vcross(sub(f(w + 0.05), f(w - 0.05)), sub(q, p))); mb.v(...M(p), ...M(nor ? nor(j, w) : n)); mb.v(...M(q), ...M(nor ? nor(j + 1, w) : n)); }
      for (let s = 0; s < m; s++) { const a = i0 + s * 2; if (side > 0) mb.quad(a, a + 2, a + 3, a + 1); else mb.quad(a, a + 1, a + 3, a + 2); } } };
  for (const side of [1, -1]) {
    for (const H of BELL.horns) { const m = lod ? 7 : 10, on = (s, w, h) => { const [c, a, b] = frame(H.axis, s), r = table(H.girth, s)[0] + h; return c.map((v, i) => v + (a[i] * cos(w) + b[i] * sin(w)) * r); };
      const row = ([s, a, b], h = 0) => (w) => on(s + a * cos(w) + b * sin(w), w, h), edge = ([s, a, b, wide], e, h) => (w) => { const c = s + a * cos(w) + b * sin(w), k = 0.02 / hypot(...sub(on(c + 0.01, w, h), on(c - 0.01, w, h))); return on(c + e * wide / 2 * min(k, 1.6), w, h); }, /* (as wide on the outside of the bend as on the inside) */ smooth = (L) => skin(L.map((q) => row(q)), m, side, (j, w) => { const [s, a, b] = L[j], f = row(L[j]), e = 0.006; return vnorm(vcross(sub(f(w + 0.05), f(w - 0.05)), sub(on(s + a * cos(w) + b * sin(w) + e, w, 0), on(s + a * cos(w) + b * sin(w) - e, w, 0)))); });
      const T0 = H.tip; gold(); smooth([T0, T0 + 0.005, mix(T0, H.cap, 0.4), H.cap].map((s) => [s, 0, 0]));
      let last = [H.cap, 0, 0]; H.hoops.forEach(([s, a, b, w]) => { const lo = [s - w * 0.3, a, b], hi = [s + w * 0.3, a, b], mid = last.map((v, i) => (v + lo[i]) / 2); black(); smooth(lod || lo[0] - last[0] < 0.02 ? [last, lo] : [last, mid, lo]); gold(); { const q = [s, a, b, w]; skin([edge(q, -1, -0.002), edge(q, -0.9, 0.0065), edge(q, 0.9, 0.0065), edge(q, 1, -0.002)], m, side); }; last = hi; });
      black(); smooth([last, [last[0] + 0.05, 0, 0]]); }
    gold(); for (const [ra, rb, d, n, P] of BELL.ropes) { const T = []; P.forEach((p, i) => T.push([i ? T[i - 1][0] + hypot(...sub(p.slice(0, 3), P[i - 1])) : 0, ...p])); const L = T[T.length - 1][0], S = lod ? [0, 0.5, 1] : [0, 0.22, 0.78, 1], round1 = (u) => 0.7 + 0.3 * max(0, sin(PI * u)) ** 0.6, reach = abs(n) * d;
      const at = (q, k, w) => { const s = max(0, min(L, q + n * d * w / TAU)), [c, a, b] = frame(T, s); return a.map((v, i) => c[i] + (v * cos(w) * ra + b[i] * sin(w) * rb) * k * c[3]); };
      if (!n) { skin(P.map((_, i) => (w) => at(T[i][0], 1, w)), lod ? 5 : 8, side, (j, w) => vnorm(sub(at(T[j][0], 1, w), P[j]))); continue; }
      for (let q = n > 0 ? -reach : 0; q < (n > 0 ? L : L + reach); q += d) { const f = (u) => (w) => at(q + u * d, round1(u), w); skin(S.map(f), lod ? 6 : 8, side, (j, w) => { const u = S[j], P = f(u); return vnorm(vcross(sub(P(w + 0.05), P(w - 0.05)), sub(f(min(1, u + 0.12))(w), f(max(0, u - 0.12))(w)))); }); } } // each strand's turn, its rows wound with it
  }
  return mb.build();
}

// ---- the bell's support. Black slime wells up at the four corners of the pyramid's gold cap; the two
// corners on each side join into an arm with an open hand, and from the two wrists a rope of slime holds the bell in the
// air by its ring. It runs down the pyramid (moved in the vertex shader), and three words circle the bell.
// Metres, in the pyramid's own frame. The slime is one blended volume (smooth union of tapered capsules), meshed here.
const SLIME = 18; // ea = how far it swells, eb = how much it swings with the bell (the rope: none at the wrist, all at the ring)
const BELL_K = 28.2, BELL_Y = 103, SLIME_TIP = (PYR_BASE + 0.12) / PYR_RUN; // the bell's scale (38 m wide, as the cap) and its foot's height
const slimeTop = (x, z) => (PYR_BASE + 0.12 - max(abs(x), abs(z))) / PYR_RUN; // the pyramid's face under a point
// the two arms, no two alike: wrist's height, how far it leans out, the hand's tilt (degrees, out +), the fingers' curl
const SLIME_ARMS = [{ side: 1, wrist: 177, out: -3, tilt: -5, curl: 0.9, seed: 77 }, { side: -1, wrist: 160, out: 5, tilt: 14, curl: 1.35, seed: 41 }], SLIME_HAND = 0.5; // the hand's size
function slimeShape({ wrist, out, tilt, curl, seed }) { // one arm, as if at x > 0: capsules [a, b, ra, rb, blend], and its wrist
  // drawn for a wrist at 170 m, then stretched or lowered from the shoulder up
  const lift = ([x, y, z, ...r]) => { const u = max(0, (y - 80) / 90); return [x + out * u * u, 80 + (y - 80) * (y > 80 ? (wrist - 80) / 90 : 1), z, ...r]; };
  const C = [], rng = RNG(seed), r01 = () => rng();
  const path = (P, k = 1.5) => { for (let i = 0; i + 1 < P.length; i++) C.push([P[i], P[i + 1], P[i][3], P[i + 1][3], k]); };
  // a path rounded off (Catmull-Rom), n pieces a span
  const curve = (P, n) => { const o = []; for (let i = 0; i + 1 < P.length; i++) for (let j = 0; j < n; j++) { const t = j / n, a = P[max(0, i - 1)], b = P[i], c = P[i + 1], d = P[min(P.length - 1, i + 2)]; o.push(b.map((v, k) => 0.5 * (2 * v + (c[k] - a[k]) * t + (2 * a[k] - 5 * v + 4 * c[k] - d[k]) * t * t + (3 * v - a[k] - 3 * c[k] + d[k]) * t * t * t))); } o.push(P[P.length - 1]); return o; };
  const drip = (x, y, z, l, r = 0.75) => { path([[x, y, z, r], [x, y - l * 0.7, z, r * 0.68], [x, y - l, z, r * 1.1]], 1); };
  for (const s of [-1, 1]) { // the two roots, their strands to the elbow, one looser than the other
    path(curve([[27, 74, s * 27, 2.6], [23.5, 78, s * 23.5, 4.6], [27, 86, s * 19.5, 3.3], [34 + s * 1.6, 101, s * 10.5, 2.4], [40.5 + s * 1.3, 114, s * 4.4, 2.5], [44, 121, s * 1.4, 2.8]].map(lift), 3), 1.8);
    path(curve([[18.6, 82, s * 17, 2], [22.5, 90, s * 13, 1.3], [28, 105, s * 6, 1.15], [40, 118.5, s * 0.5, 1.5]].map(lift), 3), 1.4);
    path(curve([[44, 120, s * 2, 2.6], [48.5 + s * 2.3, 134, s * 2.2, 1.9], [54.5 + s * 1.7, 151, s * 1.4, 1.35], [60, 167, s * 0.7, 1.15]].map(lift), 3), 1.4); // the forearm's two
  }
  path(curve([[43, 118, -3, 1.2], [47.5, 129, 3.4, 1], [52, 141, -3, 0.9], [57, 157, 1.8, 0.85]].map(lift), 4), 1.3); // a tendon wound round them
  const W = lift([61.5, 170, 0]), K = SLIME_HAND; C.push([lift([43.5, 118, 0]), lift([44.5, 121.5, 0]), 3.6, 3.2, 2.4], [lift([59.6, 165.5, 0]), W, 1.6, 1.65, 1.6]); // elbow, wrist
  // the hand: palm and five fingers, angles from upright (outward +), each phalanx [length, turn]
  const F5 = [[-62, 5.5, -2.2, [[7.5, 8], [6, 22]], 1.35], [-10, 10, -2.8, [[8, -4], [6.5, 14], [5, 26]], 1.25], [9, 11, -0.9, [[9, 2], [7, 13], [5.5, 24]], 1.3], [27, 10.5, 1.1, [[8.5, 2], [6.5, 10], [5, 22]], 1.2], [47, 9, 2.8, [[7, 0], [5.5, 6], [4.2, 16]], 1.05]];
  for (const [a0, l0, zz, ph, rr] of F5) { let a = a0 + tilt; const r = rr * K * 1.08, z0 = zz * K; let p = [W[0] + sin(a * DEG) * l0 * K, W[1] + cos(a * DEG) * l0 * K, z0]; C.push([[W[0], W[1] - 0.5, z0 * 0.35], p, 2 * K, r * 1.25, 1.7 * K]);
    let z = z0; ph.forEach(([l, turn], i) => { a -= turn * curl * (a0 < -30 ? -1 : 1); z -= (0.5 + i * 0.5) * K * curl; const q = [p[0] + sin(a * DEG) * l * K, p[1] + cos(a * DEG) * l * K, z], last = i === ph.length - 1, ra = r * (1.22 - i * 0.18), m = p.map((v, k) => (v + q[k]) / 2), rm = r * (0.8 - i * 0.1); C.push([p, m, ra, rm, 0.8 * K], [m, q, rm, last ? 0.24 : ra * 0.88, 0.8 * K]); p = q; }); }
  // the rope, wrist to ring: two strands wound loosely round a sagging line, parting into loops; it goes before the ring
  // and through it (the bell's horns lean back, clear of it)
  const RY = BELL_Y + 1.5665 * BELL_K, end = lift([60, 167, -0.7]), line = curve([end, [end[0] * 0.78, 157.5 + (end[1] - 167) * 0.55, -1.4], [33, 152 + (end[1] - 167) * 0.2, -2], [19, 149.6, -2.8], [10, 149.6, -3.1], [5.6, 149.3, -3.3], [3, 148.3, -3.2], [1.1, RY + 0.2, -2], [0.75, RY, 0.4], [1.7, RY, 2.9], [4.2, RY + 0.5, 2.7], [5.3, RY + 1.4, 0.2], [4.6, RY + 1.8, -2.6]], 8), at = (u) => { const f = u * (line.length - 1), i = min(line.length - 2, Math.floor(f)); return line[i].map((v, k) => v + (line[i + 1][k] - v) * (f - i)); };
  for (const s of [0, PI]) { const P = []; for (let i = 0; i <= 44; i++) { const u = i / 44, [x, y, z] = at(u), end = sstep(0.56, 0.4, u) * sstep(0, 0.06, u), o = 0.35 + (0.5 + 0.95 * sin(u * 31) ** 2) * end, w = u * 24 + s; P.push([x + 0.25 * o * cos(w), y + o * cos(w), z + o * sin(w), 0.86 + 0.06 * end]); } path(P, 0.7); }
  for (const [a, b, sag] of [[0.05, 0.17, 4.5], [0.15, 0.26, 3], [0.27, 0.4, 3.6]]) { const A = at(a), B = at(b), P = []; for (let i = 0; i <= 6; i++) { const t = i / 6; P.push([A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t - sag * 4 * t * (1 - t), A[2] + (B[2] - A[2]) * t, 0.7 + 0.2 * abs(2 * t - 1)]); } path(P, 0.8); } // slack loops under it
  for (const [u, l] of [[0.03, 7], [0.1, 9], [0.17, 5], [0.21, 8], [0.29, 6], [0.35, 4]]) { const [x, y, z] = at(u); drip(x, y - 0.6, z, l * (x > 45 && y < 153 ? 0.6 : 1), 0.75 + 0.2 * r01()); }
  for (const [x, y, z, l] of [[43.5, 117, -2, 9], [45, 118, 2.5, 6], [36, 104, -9, 6], [36.5, 105, 8.5, 8], [50, 137, -3, 8], [55, 151, 2, 7], [30, 91, -16.5, 4], [30, 91, 16.5, 4]]) { const q = lift([x, y, z]); drip(q[0], q[1], q[2], l * (0.8 + 0.4 * r01()), 0.8 + 0.25 * r01()); }
  drip(W[0] + 0.6, W[1] + 0.5, -1, 3.4, 0.5); drip(W[0] + 5.2 + tilt * 0.06, W[1] + 5.4 - tilt * 0.1, 0.7, 3, 0.42); // off the hand
  // runs of slime down the faces: from the roots
  const run = (x, z, l, r) => { const side = abs(x) >= abs(z), P = [], n = max(3, round(l / 4)), f0 = r01() * 9, y0 = slimeTop(x, z); let t = side ? z : x; for (let i = 0; i <= n; i++) { const y = y0 - (l * i / n) * 0.68, h = PYR_BASE + 0.12 - PYR_RUN * y; t += sin(f0 + i * 1.9) * 0.75; const k = max(-h + 0.5, min(h - 0.5, t)); P.push(side ? [h - 0.15, y, k, 0] : [k, y, sign(z) * (h - 0.15), 0]); P[i][3] = max(1.0, r * (1 - 0.35 * i / n)) * (i === n ? 1.25 : 1); } path(P, 1.4); };
  const sign = Math.sign; for (const s of [-1, 1]) { run(24, s * 21, 34, 1.5); run(21, s * 24, 30, 1.4); run(27.01, s * 27, 26, 1.7);
    // and a thin one down the pyramid's edge to the ground, straying a little to one face and the other, gathering at the foot
    const P = [], c0 = C.length; for (let i = 0; i <= 37; i++) { const y = 74.5 - i * 2, k = i / 37, h = PYR_BASE + 0.12 - PYR_RUN * y - 0.3, w = (sin(i * 0.9 + s + seed) * 0.4 + sin(i * 0.37 + seed * s) * 0.35) * sstep(0, 0.1, k); P.push([h - max(0, w), y, s * (h - max(0, -w)), 1.6 - 0.45 * k + 0.12 * sin(i * 1.3 + seed) + 0.9 * sstep(0.95, 1, k)]); } path(P, 1); for (let i = c0 + 1; i < C.length; i++) C[i].edge = i - c0; }
  return { C, W };
}
// surface of the blended volume: naive surface nets on a grid of `cell` metres, worked only near the capsules
function slimeNet(C, cell, keep) {
  const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9], pad = 2.5; for (const [a, b, ra, rb] of C) for (let k = 0; k < 3; k++) { const r = max(ra, rb) + pad; lo[k] = min(lo[k], a[k] - r, b[k] - r); hi[k] = max(hi[k], a[k] + r, b[k] + r); }
  const B = 6, nb = [0, 1, 2].map((k) => ceil((hi[k] - lo[k]) / cell / B)), N = nb.map((v) => v * B + 1), sx = 1, sy = N[0], sz = N[0] * N[1], V = new Float32Array(N[0] * N[1] * N[2]).fill(9), cells = new Map();
  C.forEach((c, i) => { const [a, b, ra, rb] = c, r = max(ra, rb) + pad, A = [0, 1, 2].map((k) => max(0, floor((min(a[k], b[k]) - r - lo[k]) / cell / B))), Z = [0, 1, 2].map((k) => min(nb[k] - 1, floor((max(a[k], b[k]) + r - lo[k]) / cell / B)));
    for (let z = A[2]; z <= Z[2]; z++) for (let y = A[1]; y <= Z[1]; y++) for (let x = A[0]; x <= Z[0]; x++) { const q = x + nb[0] * (y + nb[1] * z); let l = cells.get(q); if (!l) cells.set(q, l = []); l.push(i); } });
  const S = new Float64Array(C.length * 12); C.forEach(([a, b, ra, rb, k], i) => { const d = b.map((v, n) => v - a[n]); S.set([a[0], a[1], a[2], d[0], d[1], d[2], d[0] * d[0] + d[1] * d[1] + d[2] * d[2] + 1e-9, ra, rb - ra, k], i * 12); });
  const eva = (L, x, y, z) => { let d = 9; for (let n = 0; n < L.length; n++) { const i = L[n] * 12, bx = S[i + 3], by = S[i + 4], bz = S[i + 5], k = S[i + 9], px = x - S[i], py = y - S[i + 1], pz = z - S[i + 2]; let t = (px * bx + py * by + pz * bz) / S[i + 6]; t = t < 0 ? 0 : t > 1 ? 1 : t;
    const qx = px - bx * t, qy = py - by * t, qz = pz - bz * t, e = Math.sqrt(qx * qx + qy * qy + qz * qz) - S[i + 7] - S[i + 8] * t, g = d - e, h = g < k && g > -k ? (k - (g < 0 ? -g : g)) / k : 0; d = (g < 0 ? d : e) - h * h * k * 0.25; } return d; };
  // blocks the surface can't reach (the volume's distance grows at most a metre a metre) are left out
  const mid = B * cell / 2, reach = mid * sqrt(3) + cell; for (const [q, L] of cells) { const x = q % nb[0], y = floor(q / nb[0]) % nb[1], z = floor(q / nb[0] / nb[1]); if (eva(L, lo[0] + (2 * x + 1) * mid, lo[1] + (2 * y + 1) * mid, lo[2] + (2 * z + 1) * mid) > reach) cells.delete(q); }
  for (const [q, L] of cells) { const bx = q % nb[0], by = floor(q / nb[0]) % nb[1], bz = floor(q / nb[0] / nb[1]);
    for (let z = 0; z <= B; z++) for (let y = 0; y <= B; y++) for (let x = 0; x <= B; x++) { const X = bx * B + x, Y = by * B + y, Z = bz * B + z, i = X + sy * Y + sz * Z; if (V[i] === 9) V[i] = eva(L, lo[0] + X * cell, lo[1] + Y * cell, lo[2] + Z * cell); } }
  const at = new Map(), P = [], G = [], R = [], Q = [], o = [0, sx, sy, sx + sy, sz, sx + sz, sy + sz, sx + sy + sz], E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  for (const [q, L] of cells) { const bx = q % nb[0], by = floor(q / nb[0]) % nb[1], bz = floor(q / nb[0] / nb[1]);
    for (let z = 0; z < B; z++) for (let y = 0; y < B; y++) for (let x = 0; x < B; x++) { const X = bx * B + x, Y = by * B + y, Z = bz * B + z, i = X + sy * Y + sz * Z; let m = 0; for (let k = 0; k < 8; k++) if (V[i + o[k]] < 0) m |= 1 << k; if (!m || m === 255) continue;
      let cx = 0, cy = 0, cz = 0, n = 0; for (const [a, b] of E) { const u = V[i + o[a]], v = V[i + o[b]]; if ((u < 0) === (v < 0)) continue; const t = u / (u - v); cx += (a & 1) + t * ((b & 1) - (a & 1)); cy += (a >> 1 & 1) + t * ((b >> 1 & 1) - (a >> 1 & 1)); cz += (a >> 2) + t * ((b >> 2) - (a >> 2)); n++; }
      const p = [lo[0] + (X + cx / n) * cell, lo[1] + (Y + cy / n) * cell, lo[2] + (Z + cz / n) * cell], e = 0.15, d0 = eva(L, ...p), g = vnorm([eva(L, p[0] + e, p[1], p[2]) - eva(L, p[0] - e, p[1], p[2]), eva(L, p[0], p[1] + e, p[2]) - eva(L, p[0], p[1] - e, p[2]), eva(L, p[0], p[1], p[2] + e) - eva(L, p[0], p[1], p[2] - e)]);
      for (let k = 0; k < 3; k++) p[k] -= g[k] * max(-cell * 0.5, min(cell * 0.5, d0)); // (snapped to the surface)
      let th = 9; for (const c of L) { const [a, b, ra, rb] = C[c]; const e2 = segD(p, a, b) ; if (e2 - max(ra, rb) < 0.6) th = min(th, max(ra, rb)); }
      at.set(i, P.length); P.push(p); G.push(g); R.push(th === 9 ? 1 : th); } }
  for (const [i] of at) { const z = floor(i / sz), y = floor((i % sz) / sy), x = i % sy, a = V[i] < 0; const quad = (p, r, j) => { const c = [i, i - p, i - p - r, i - r].map((w) => at.get(w)); if (c.some((w) => w === undefined)) return; if (keep && !c.some((w) => keep(P[w]))) return; Q.push(j ? c : c.reverse()); };
    if (y && z && a !== V[i + sx] < 0) quad(sy, sz, a); if (x && z && a !== V[i + sy] < 0) quad(sz, sx, a); if (x && y && a !== V[i + sz] < 0) quad(sx, sy, a); }
  // where the surface folds tighter than the grid, the volume's normal disagrees with the faces drawn: take the faces' own
  const T = Q.flatMap(([a, b, c, d]) => [[a, b, c], [a, c, d]]), fn = T.map(([a, b, c]) => vcross(P[b].map((v, k) => v - P[a][k]), P[c].map((v, k) => v - P[a][k]))), A = P.map(() => [0, 0, 0]), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  let turn = 0; T.forEach((t, i) => { for (const v of t) { turn += dot(fn[i], G[v]); for (let k = 0; k < 3; k++) A[v][k] += fn[i][k]; } }); turn = Math.sign(turn);
  T.forEach((t, i) => { const l = hypot(...fn[i]) || 1; for (const v of t) if (dot(fn[i], G[v]) * turn < 0.15 * l) G[v] = vnorm(A[v].map((q) => q * turn)); });
  return { P, G, R, T, own: T.map((t, i) => { const g = t.reduce((s, v) => s + dot(fn[i], G[v]), 0) * turn; return g < 0.3 * hypot(...fn[i]) ? vnorm(fn[i].map((q) => q * turn)) : null; }) }; // (own: a face at a pinch, drawn with its own normal)
}
const segD = (p, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], x = p[0] - a[0], y = p[1] - a[1], z = p[2] - a[2], t = max(0, min(1, (x * dx + y * dy + z * dz) / (dx * dx + dy * dy + dz * dz + 1e-9))), u = x - dx * t, v = y - dy * t, w = z - dz * t; return Math.sqrt(u * u + v * v + w * w); };
function meshSlimeArms(lod) {
  // the hand finest, the rope and forearm finely, the arm and the runs coarser; each overlaps the next a little
  const mb = new MB(1 << 16); mb.mat = SLIME; mb.eb = mb.ec = 0;
  for (const arm of SLIME_ARMS) { const m = arm.side, { C, W } = slimeShape(arm), top = (c) => max(c[0][1], c[1][1]), w = W[1];
    const swing = (p) => p[1] > 130 ? 255 * sstep(6, 40, armX(p[1]) - p[0]) : 0;
    // the forearm's line at a height: what lies well inside it, above 130 m, is the rope's
    const armX = (y) => { const v = 80 + (y - 80) * 90 / (w - 80); return 44 + (v - 120) * 0.36 + arm.out * ((v - 80) / 90) ** 2; }, rope = (p, d) => p[1] > 130 && p[0] < armX(p[1]) - d;
    // each net: capsules, cell, what it keeps, and how far it dips inside where it ends under its neighbour
    const nets = [[C.filter((c) => top(c) > w - 9 && c[0][0] > 46), lod ? 0.9 : 0.46, (p) => p[1] > w - 4, (p) => 0.35 * sstep(w - 2.4, w - 3.8, p[1])],
      [C.filter((c) => top(c) > 128), lod ? 1.5 : 0.84, (p) => (p[1] > 140 || rope(p, 5.5)) && p[1] < w, (p) => (rope(p, 5.5) ? 0 : 0.5 * sstep(142.8, 140.5, p[1])) + 0.35 * sstep(w - 1.6, w - 0.2, p[1])],
      [C.filter((c) => c.edge), lod ? 1.4 : 0.8, (p) => p[1] > slimeTop(p[0], p[2]) - 1.6, () => 0], // (the runs down the edges, thin)
      [C.filter((c) => min(c[0][1], c[1][1]) < 152 && !(c.edge > 2)), lod ? 2.2 : 1.35, (p) => p[1] < 146.5 && !rope(p, 6.5) && p[1] > slimeTop(p[0], p[2]) - 0.9, (p) => 0.5 * sstep(143.6, 146, p[1])]].map(([c, cell, keep, dip]) => { const S = slimeNet(c, cell, keep); S.P.forEach((p, i) => { const d = dip(p); if (d) S.P[i] = p.map((v, k) => v - S.G[i][k] * d); }); return S; });
    for (const S of nets) { const used = new Int32Array(S.P.length).fill(-1);
      const v = (i) => { if (used[i] < 0) { const p = S.P[i], g = S.G[i]; mb.ea = min(255, S.R[i] * 60); mb.eb = swing(p); used[i] = mb.v(m * p[0], p[1], p[2], m * g[0], g[1], g[2]); } return used[i]; };
      S.T.forEach((q, i) => { const g = S.own[i], w = m > 0 ? q : [q[2], q[1], q[0]]; if (g) mb.ea = 0; mb.tri(...w.map(g ? (k) => (mb.eb = swing(S.P[k]), mb.v(m * S.P[k][0], S.P[k][1], S.P[k][2], m * g[0], g[1], g[2])) : v)); }); } }
  mb.ea = mb.eb = mb.ec = 0; return mb.build();
}
// what the camera can't fly into (collide.js), in the pyramid's frame: the slime's capsules [a, b, ra, rb], and the bell's
// half widths (x, z), measured on its mesh, at BELL_ROWS + 1 heights from its foot up to BELL_TOP (in the bell's units)
const BELL_ROWS = 32, BELL_TOP = 1.9;
function bellSolid() {
  const caps = SLIME_ARMS.flatMap((arm) => slimeShape(arm).C.flatMap(([a, b, ra, rb]) => [arm.side * a[0], a[1], a[2], arm.side * b[0], b[1], b[2], ra, rb]));
  const { vb, ib } = meshHornedBell(1), f = new Float32Array(vb), rows = new Float64Array(2 * BELL_ROWS + 2);
  for (let i = 0; i < ib.length; i++) { const a = ib[i] * 5, b = ib[i % 3 === 2 ? i - 2 : i + 1] * 5; // along every edge
    for (let k = 0; k < 12; k++) { const t = k / 12, r = max(0, min(BELL_ROWS, round((f[a + 1] + (f[b + 1] - f[a + 1]) * t) / BELL_TOP * BELL_ROWS))) * 2; rows[r] = max(rows[r], abs(f[a] + (f[b] - f[a]) * t)); rows[r + 1] = max(rows[r + 1], abs(f[a + 2] + (f[b + 2] - f[a + 2]) * t)); } }
  return { caps: new Float64Array(caps), rows: rows.map((v, i) => max(v, rows[i - 2] || 0, rows[i + 2] || 0)) }; // (each as wide as its neighbours: no corner sticks out)
}
// the words, in the user's own lettering (Esp, one sign a letter; it has no "ã", so an "a"): 64 x 64 bits a sign, "conheimtrpla"
const SIGIL_WORDS = ['conhecimento', 'morte', 'contemplacao'], SIGIL_LETTERS = 'conheimtrpla';
const SIGIL_BITS = 'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAwAAAAAAP/ABgAAAAAH//wAAAAAAB/z/gQAAAAAf4B/gAAAAADgAB/gAAAAA4AAA/AAAAAGAAAB/AAAAAQAAAB+AAAAAAAAAH8AAAAAAgAAP4AAAAAcAHAfgAAAADgB/A+AAAAAfgeAD9AAAAD8DwAHwAAAAfwPwAPgAAAB+B/AY+AAAAPwP58B8AAAB+E+PwHwAAAH4Xx/gPgAAA/B+f/A+AAAD8P7/+B8AAAPg/f/4HwAAB8D9+PwfAAAHwP34fB8AAAfA/fg+HwAAB4D/+B4fAAAngP/8Hh+AAC/A//4fH4AAP8D//w8fgAA/QP9/Dx+AAD9AfyAPH4AAPwB/AA8fgAA/AH8AHz8AAB8AP4AePwAAHwA/gDw+AAAfAB/AfD4AAA+AH//4fAAAD4AP//h8AAAPgAf/4HgAAAfBgf/A8AAAA8DgfAPgAAAD4HAAB8AAAAHwOAA/gAAAAPgOYf4AAAAAfgP//AAAAAA/AOP4AAAAAB/AAAAAAAAAD+AAAAAAAAAH/AAAAAAAAAP/gAAAAAAAAB/4AAAAAAAAAY8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAH+AAAAAAAAAH+AAAAAAAAA8MAAAAAAAAH4AAAAAAAAAfAAAAAAAAAD8AAAAAAAAB+ABAAAAAAAHwAAAAAAAAAeAAAAAAAAAD4AB8AAAAAAPAA/gAAAAAB8AH/AAAAAAPwA/+AAAAAA+AHf/mAAAAD4AeTw8AAAAPgD/n/4AAAA+AO///wAAAD4A+fw/gAAAPgD//g/AAAAfAH++A+AAAB8A//4B8AAAHwD//8D4AAAPgf//8PwAAA//+//4fEAAB/////w+QAAD////9j5AgAHv//5/PwAAAP+/vD8/AIAAP/+4Hz8BgAAf+zg7P8EAAA87OHM/wQAAHjM4Iz/DAAAeODgHP4IAAB4YOA8/BgAAHjocDh8GAAAPHh7+PwwAAA8eD/g+DAAADw4H4H4YAAAPDwAAfBgAAA+PAAD5MAAAD4fAA/hwAAAHw+AP8GAAAAfB///A4AAAA+D//4HAAAAD+D/+A8AAAAH4B+AHgAAAAPwAAB8AAAAAd4AAPwAAAAA54A/+AAAAAB7///gAAAAAD///8AAAAAAD///AAAAAAAB//gAAAAAAAAPAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAIAAAAAAAAACgAAAAAAAAALAAAAAABgAB8AAAAAAMAH/8AAAAABwAP/8AAAAAHAH8H4AAAAAcAHgHhgAAADwA5geAAAAAPADMB8AAAAA8ANhDwAAAADwhsCPAAABAPmGwE8YAAOA+QaADxwAA4D4AsAPHAADgHyD8B8cAAfAfMB+HxwAA8B+YDg/GAAD4D8wAD84AAPwH5gA/zgAA/hP3CH4OAAD/Gf/P/h4AAH/B///4vgAAf+H///D+AAB//P//0PwAAH/+P/+w/AAAP/////H4AAA///+DofAAAD///+MD8AAAH4///k/gAAAfA////8AAAB+Af///gAAAH4A////AAAAPwAf//4AAAA/AAP//wAAAB+AAH/gAAAAH8AAAQAAAAAP4AAAAAAAAAfgAAAAAAAAB/AAAAAAAAAD+AAAAAAAAAD4AAAAAAAAAHwAAAAAAAAAfgAAAAAAAAA/AAAAAAAAAB+AAAAAAAAAH8AAAAAAAAAH4AAAAAAAAAPwAAAAAAAAAPgAAAAAAAAAfgAAAAAAAAA/gAAAAAAAAA6AAAAAAAAABgAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAYAAAAAAAAAfAAAAAAAAAH/gAAAAAAAA/+AAAAAAAAH58AAAAAAAA+HwAAAAAAAHwfAAAAAAAA+B8AAAAAAADwHwAAAAAAAeA/AAAAAAADwH8AAAAAAAOQfwAAAAAAA4D/AAAAAAADAf4AAAAAAAMB/gAAAAADBgP8AAAAAAcGB/wAAAAABgYP+AAAAAAOBh/4AAAAAA4EP/AAAAAADAB/8AAAAAAcAP/gAAAAABwB++AAAAAAPAP3wAAAAAA4B+eAAAAAAngPz4AAAAACeD/fAAAAAAbw//8AAAAAB/P/fgAAAAAH9/78AAAAAAf/HfwAAAAAD/4/+AAAAAAP/H/wAAAAAA/g//AAAAAAD8H/4AAAAAAH4/ngAAAAAAf/88AAAAAAB//DgAAAAAAH/4eAAAAAAAf/BwAAAAAAB94OAAAAAAAL/h4AAAAAAAvMHAAAAAAACxg4AAAAAAALGDgAAAAAAAMwcAAAAAAAAmBgAAAAAAAEwOAAAAAAAA2BwAAAAAAACwGAAAAAAAAOAwAAAAAAAAAGAAAAAAAAAA4AAAAAAAAAHAAAAAAAAAA4AAAAAAAAAGAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPwAAAAAAAAH/AAAAAAAAB/+AAAAAAAAf/4AAAAAAAH+fwAAAAAAB/AfgAAAAAAf4B+AAAAAAD+AH4AAAAAAfwAfAAAAAAD/AD8AAAAAAf4APgAAAAAD/gB8AAAAAAf4APgAAAAADeAB8AAAAAAPwAPgAYAAAA+AAcAzgAAAB4AAAD8AAAAPAAAD/wAAAA8AAD//kAAADwAD///AAAAfAAf//8AAAB8A////4AAEH4f/8H/gAAwf/n/AH+AADB/w/wAf8AAOH//8AB/wAA4P//gAH/AADwP/4AAf8AAPgP+cAD/gAAf//3wAP8AAAf/u+AB/wAAAAA3wAP/AAAAAAfAB/4AAAAAD+Af/gAAAAAPv///AAAAAC+A//8AAAAAP4///gAAAAAP///+AAAAAAf/8PwAAAAAA/+B/AAAAAAAAAH4AAAAAAAAA/gAAAAAAAAH8AAAAAAAAA/wAAAAAAAAD+AAAAAAAAAfwAAAAAAAAD/AAAAAAAAAf4AAAAAAAAD/AAAAAAAAA/4AAAAAAAAP/AAAAAAAAD/4AAAAAAAB/+AAAAAAAAAfwAAAAAAAAA8AAAAAAAAADAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAwAAAAAAAAAYAAAAAAAAAAAAAAAAAAAAHwAAAAAAAABzgAAAAAAAAfsAAAAAAAAn/wAAAAAAANz/AAAAAAABuf8AAAAAAAJ//gAAAAAABP/+AAAAAAAJ//4AAAAAABv//AAAAAAAN/58AAAAAAB//PgAAAAAAH/4+AAAAAAA3/HwAAAAAAG/8fAAAAAAAXxn4AAAAAAC+G/gAAAAAAbwf8AAAAAABeB/gAAAAAAP4H8AAAAAAA/A/wAAAAAAD4H+AAAAAAAfh/wAAAAAAB+BeAAAAAAAPwBwAAAAAAA+AOAAAAAAAH8BwAAAAAAAeAOAAAAAAAD4BgAAAAAAAPgAAAAAAAAB/AAAAAAAAAHwQAAAAAAAA+AAAAAAAAAD4AAAAAAAAAfAAAAAAAAAB8AAAAAAAAAHwAAAAAAAAA+AAAAAAAAAD4AAAAAAAAAPgAAAAAAAAB8AAAAAAAAAHwAAAAAAAAAfAAAAAAAAAD8AAAAAAAAAPgAAAAAAAAA+AAAAAAAAAD4AAAAAAAAAPgAAAAAAAAA+AAAAAAAAADwAAAAAAAAAGAAAAAAAAAAQAAAAAAAAABAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAgAAAAAAAAADgAAAAAAAAAHAAAAAAAAAAeAAAAAAAAAB4AAAAAAHgADwAAAAAAPmMPQAAAACZ//+9AAAAADB/+/8AAAAB/////wAAAA//////AAAAH//5//8AAAAAf+HvfwAwAAP/wef/ADAAA//g8/8AMAAE9+Dx/wAwABnn8Hj+ADAAM8HweP4AMABngPB8fgBgAM+A+Hx+AGABnwB4fH8AYAE/AHg4f4DAAH4AODh/gcAAfgA/+P+HgAD8AD/5/4eAAbwAP/n/jwABvAA+e/+eAAN4ADx//74AAngAPH///AAGeAAcfz/4AAR4AB//f/gADHAAP/x/8AAMcAQv+H/gAAhwhg///uAAAHBHhv//gAAAcGOC7/8AAABwY8Ef/gAAAHAx4Af4AAAAcAD8D/AAAABwBD//AAAAAHADn/+AAAAAMAAGAAAAAAAwAAAAAAAAADAAAAAAAAAAOEAAAAAAAAAYYAAAAAAAABwgAAAAAAAAHBAAAAAAAAAOCAAAAAAAAA8AAAAAAAAAB8AAAAAAAAAD4AAAAAAAAAGAAAAAAAAAAEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAByAAAAAAAAAA8AAAAAAAAAB8AAAAAAAAAf5AAAAAAAA//yAAAAAAAAA/uAAAAAAAAAfcAAAAAAAAAewAAAAAAAAA94AAAAAAAAA/gAAAAAAAAB+AAAAAAAAAD4AAAAAAAAIHgAAAAAAAAwfAAAAAAAABB8AAAAAAAAGDwAAAAAAAAYPAAAAAAAABx+AAAAAAAADn4AAAAAAAAPfgAAAAAABA/+AAAAAAAGD+4AAAAAAAMP7gAAAAAAAw/uAAAAAAADh+4AAAAAAAOH7gAAAAAAAcfuAAAAAAfhx74AAAAAD/HvngAAAAAf+e+eAAAAADwc/54AAAAAeB7/ngAAAADwDv++AAAAAODOf7wAAAABwe9/vAAAAAHDf3+8AAAAAcJ+f/wAAAABwN57+AAAAAHAPHv4AAAAAcM48/AAAAAI4fHz8AAAAAjgB/PwAAAACOAf8+AAAAAE8AfnwAAAAAR4D+/AAAAAAn4/z4AAAAADP//fAAAAAAEf+/8AAAAAAIQ7/gAAAAAAQAf8AAAAAAMgD/gAAAAAAaA/8AAAAAABwP/gAAAAAADx/wAAAAAAAB/4QAAAAAAAB/GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAACAAAAAAAAAAFAAAAAAAAAAeAAAAAAAAAA4AAAAAAAAADgAAAAAAAAAGAAAAAAAIAAYAAAAAADAAAwAAAAAAIAADAAAAAABgAAMAAAAAAGAAAwAAAAAAY8ADgAAAAABn8AOAAAAAAM/4A8AAAAAAzfwBwAAAAADM/gHAAAAAANx+AeAAAAAA3n8B4AAAAAD//4HgAAAAAP//geAAAAAA//+B4AAAAAD//+DgAAAAAPn/+eAAAAAAcf/x4AAAAAB7/fHgAAAAAH9/8eAAAAAAfn/x4AAAAAY4f/3gAAAAADz7/8AAAAAAP/v/wAAAAAAfe//AAAAAAAH7/4AAAAABAPv/gAAAAACA+/+AAAAAAMD//4AAAAAAQP+fAAAAAABg/58AAAAAAGH/jwAAAAAAMf8PAAAAAAAf/g8AAAAAAB/8HwAAAAAAD/gfAAAAAAAH+B/AAAAAAA/gPIAAAAAAD8A5gAAAAAAbgHgAAAAAAAeA8AAAAAAABwDxAAAAAAAeAewAAAAAABwH8AAAAAAAeg+AAAAAAAJwHwAAAAAAIfAfAAAAAAADwDIAAAAAAAcAYAAAAAAAAADAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAEAAAAAAAAABQAAAAAAAAAEgAAAAAAAAADAAAAAAAAAAOAAAAAAAAAA8AAAAAAAAAH4AAAAAAAgAfgAAAAAAAAB+AAAAAAAAAH4AAAAAAAAA/gAAAAAAAAH+AAAAAAAAA/4AAAAAAAAP/gAAAAAAAA/+AAAAAAAAH/4AAAAAAcA//gAAAAABwD/+AAAAAAPAf/wAAAAAA8D//AAAAAADgf/8AAAAAAOD//wAAAAAB4f3/AAAAAAHn/f4AAAAAAe/9/gAAAAAB//v8AAAAAAH/8/wAAAAAA//z/AAAAAJ/7eP4AAAA+//x//gAAAAfw+H/8AAAAAAD4//wAAAAAAPj/+AAAAAAAeeD4AAAAAAD/4fAAAAAAAP/h8AAAAAAA/vPwAAAAAAP8f/AAAAAAB7x/8AAAAAAPPDmwAAAAAB4cAWAAAAAAHB+CwAAAAAA8Dz+AAAAAAHAHBwAAAAAA4Af/AAAAAADgB/AAAAAAAcgDgAAAAAABwAPgAAAAAAPAA/gAAAAAA8AbHgAAAAADwAEAAAAAAAPAAAAAAAAAA+AgAAAAAAAB4GAAAAAAAAH/wAAAAAAAAH+AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD8AAAAAAAAAeAAAAAAAAAOYAAAAAAAAH/gAAAAAAAD/fAAAAAAAA/w8gAAAAAAP8B2AAAAAAB/AGYAAAAAAPwA7oAAAAAB4EPvgAAAAAPA/+8AAAAAB4H//wAAAAAPA/PeAAAAAB4H8/4AAAAAPA/b/AAAAAB4Dzf4AAAAAPAeV/gAAAAA4Bz/8AAAAAHAPb/wAAAAA4B5v/AAAAADAHH/4AAAAAYA8f+AAAAADAHh3wAAAAAAA+G+AAAAAAAD43wAAAAAAAfC/AAAAAAAB8H/+AAAAAIHw//8AAAABg+H//wAAAAGH4//fgAAAA4fn/x+AAAADj8/+DwAAAAePn/geAAAABx+/4B4AAAAHP//APAAAAAf/84A6AAAAB//HAH4AAAAD/4cAfAAAAAH/ByD4AAAAQD8fweAAAABIP39DwAAAAEe/h4eAAAAAQH4ADwAAAABAOgAeAAAAAEA6AD4AAAAAYDgAfAAAAABgOAD4AAAAACA4AfAAAAAAID4D4AAAAAAAPgfAAAAAAAB8n4AAAAAAAP/+AAAAAAAAf/gAAAAAAAB/4AAAAAAAAD8AAAAAAAAACAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADAAAAAAAAAA/AAAAAAAAB9+AAAAAAADAfeAAAAAAAHA/9wAAAAAAOL///wAAAAAP///gIAAAAA///wAAAAAAH///AAAAAAA///8gAAAAAP///+AAAAAB/+f/4AAAAAP/4//gAABABv4z/+AAAEAN/AH/4AAAYBv4AP/gAAAgd/AA/+AAADDvwAB/4AAAGf+AAH/gAAAd/wAA/+AAAA//AAO/4AAAD/4ADj/gAAAP/EB4/+AAAA/8H8f/4AAAG////7/gAAAf/f/8H+AAABf///A/wAAAB///gH/AAAAHwAAB/8AAAAfAAAc/gAAAD8AIeD+AAAAPwD+AP4AAAA/Ab/4/AAAAD8Df7z8AAAAfwb/PPgAAAB/BP49+AAAADkN/j3wAAAAOAv9e/AAAAA4G/n/4AAAADgX///gAAAALD///8AAAAAsPv//gAAAACA+//+AAAAAAH7//wAAAAAAfh/+AAAAAAF+D7wAAAAAAX4IfAAAAAAAPgD4AAAAAAE/A/gAAAAAAT//0AAAAAAAH/+AAAAAAAEv/wAAAAAAAbP8AAAAAAAA3/gAAAAAAAB/4AAAAAAAAD+AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA';
// the words as cards, all placed in the vertex shader: position (corner x, y, place in the word); ea word slot, eb its
// length, ec the sign (255: a spark)
function meshSigils(hand) { // hand: the smaller ring, its slots numbered from 16
  const mb = new MB(1024); mb.mat = 19;
  const card = (k, i, n, s) => { mb.ea = k; mb.eb = n; mb.ec = s; const a = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => mb.v(x, y, i, 0, 0, 1)); mb.quad(...a); };
  const k0 = hand ? 16 : 0; for (let k = k0; k < k0 + (hand ? 6 : 8); k++) { const w = SIGIL_WORDS[k % SIGIL_WORDS.length]; [...w].forEach((c, i) => card(k, i, w.length, SIGIL_LETTERS.indexOf(c))); }
  for (let k = k0; k < k0 + (hand ? 24 : 90); k++) card(k, 0, 0, 255);
  return mb.build();
}
function sigilAtlas() { // 12 signs of 64 px: r the stroke, softened a little, g its glow
  const by = Uint8Array.from(atob(SIGIL_BITS), (c) => c.charCodeAt(0)), W = 768, px = new Float32Array(W * 64); for (let g = 0; g < 12; g++) for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) px[y * W + g * 64 + x] = by[g * 512 + y * 8 + (x >> 3)] >> (7 - (x & 7)) & 1;
  const blur = (s, r) => { let a = s; for (const [dx, dy] of [[1, 0], [0, 1], [1, 0], [0, 1]]) { const o = new Float32Array(a.length); for (let y = 0; y < 64; y++) for (let x = 0; x < W; x++) { let v = 0; for (let k = -r; k <= r; k++) { const X = x + k * dx, Y = y + k * dy; if (X >> 6 === x >> 6 && Y >= 0 && Y < 64) v += a[Y * W + X]; } o[y * W + x] = v / (2 * r + 1); } a = o; } return a; };
  const A = blur(px, 1), B = blur(px, 4), T = new Uint8Array(W * 256); for (let i = 0; i < A.length; i++) { const x = i & 63, y = floor(i / W); if (x && x < 63 && y && y < 63) { T[i * 4] = A[i] * 255; T[i * 4 + 1] = min(1, B[i] * 1.3) * 255; } } return T;
}
// ======== the stone dam of the pyramids' lake ========
// y = 0 is the river's level below it, 12 the lake's behind. It faces the river (-z); the pyramids are at -x. x = 0 is the
// middle of its gates, over the valley's deepest line
const DAM_W = { x0: -98, x1: 80, top: 16.2, pitch: 9, gate: 24, ribs: [-83, -70, -57, -44, 44, 57, 70], flank: 29 };
function meshDam(lod) {
  const mb = new MB(1 << 15), { x0, x1, top, pitch, gate, ribs, flank } = DAM_W, bv = lod ? 0 : 0.06, B = kitTools(mb, lod), { face, solid, rect } = B, bed = -7;
  const wall = () => unpaint(mb), trim = () => unpaint(mb, M.TRIM), pave = () => unpaint(mb, M.PAVE), gold = () => unpaint(mb, M.GOLD), bronze = () => { mb.mat = M.GOLD; mb.eb = 255; mb.ea = 0; }, glyphs = (k = 30) => { mb.mat = M.MARBLE; mb.eb = GLYPH; mb.ea = k; };
  const zf = (y) => -3.5 - (14.6 - y) * 0.12, zb = (y) => 3.5 + (top - y) * 0.06; // the wall's faces: the river's side leans in more
  const block = (a, b, y0, y1, z0, z1, skip) => solid(rect(a, b, y0, z0, z1), rect(a, b, y1, z0, z1), skip);
  // the wall: solid between the gates and its ends, thinner behind the gates (their leaves stand in the recess)
  for (const [a, b] of [[x0, -gate], [gate, x1]]) { wall(); solid(rect(a, b, bed, zf(bed), zb(bed)), rect(a, b, top - 0.3, zf(top - 0.3), zb(top - 0.3)), [0, 1]); /* (its foot is buried, its head under the flags) */
    // a string course, and the frieze of signs between it and the cornice
    for (const y of [10.9]) { trim(); block(a, b, y, y + 0.5, zf(y) - 0.28, zf(y) + 0.3, [4]); }
    glyphs(20); solid(rect(a, b, 11.4, zf(11.4) - 0.06, zf(11.4) + 0.3), rect(a, b, 14.2, zf(14.2) - 0.06, zf(14.2) + 0.3), [0, 1, 4]); }
  wall(); solid(rect(-gate, gate, bed, -1.6, zb(bed)), rect(-gate, gate, top - 0.3, -1.6, zb(top - 0.3)), [0, 1]);
  block(-gate, gate, bed, 1, -6.4, -1.5, [0, 4]); // the gates' sill
  glyphs(30); block(-gate, gate, 10.4, 14.2, -4.9, -1.5, [1, 4]); wall(); // the lintel over them
  trim(); block(x0, x1, 14, 14.5, zb(14) - 0.3, zb(14) + 0.25, [2]); // a course along the lake's side
  // cornice along the crest: roll, cavetto, slab (flush under the parapet)
  const crest = (a, b, z) => { trim(); mb.box(a, 14.2, z - 0.35, b, 14.7, z + 0.4, lod ? 0 : 0.16);
    const C = lod ? [[0, 14.7], [0.75, 15.7]] : [[0, 14.7], [0.08, 15.1], [0.3, 15.45], [0.75, 15.7]]; for (let i = 0; i + 1 < C.length; i++) { const [p, y] = C[i], [q, w] = C[i + 1]; face([[a, y, z - p], [b, y, z - p], [b, w, z - q], [a, w, z - q]], [0, p - q, -1]); }
    block(a, b, 15.7, top + 0.02, z - 0.85, z + 1.2, []); };
  crest(x0, -gate, -3.45); crest(gate, x1, -3.45); crest(-gate, gate, -4.9);
  // the way along the crest: flags between two parapets with copings
  pave(); mb.box(x0, top - 0.4, -2.6, x1, top + 0.08, 3.6, bv, false); // (its underside lies on the wall)
  const parapet = (a, b, z) => { wall(); block(a, b, top - 0.35, 17.2, z - 0.32, z + 0.32, [0]); trim(); mb.box(a, 17.18, z - 0.42, b, 17.42, z + 0.42, bv); };
  for (const [a, b] of [[x0, -flank], [flank, x1]]) parapet(a, b, -3.75);
  parapet(-gate, gate, -5.2);
  parapet(x0, x1, 3.75);
  // a buttress: thick at the foot, its back a hollow curve from under the crest out to its toe, a pale coping laid along it
  const rib = (cx, w0, w1, y1, out, toe, n = lod ? 7 : 16) => { const y0 = toe, P = [[zf(y1) - 3.4, y1 + 0.7], [zf(y1) - 3.4, y1 - 2.2]], a = P[0][0], Y = y1 - 2.2;
    for (let i = 1; i <= n; i++) { const t = i / n, u = 1 - (1 - t) ** 1.7; P.push([a - out * (1 - (1 - u) ** 0.42) * 1, Y + (y0 - Y) * u]); }
    P.push([a - out, bed]);
    const hw = (y) => mix(w1, w0, clamp((y1 - y) / (y1 - y0), 0, 1.2)) / 2, L = P.length;
    for (let i = 0; i + 1 < L; i++) { const [za, ya] = P[i], [zc, yc] = P[i + 1], ha = hw(ya), hc = hw(yc), zi = i ? -1.5 : -3.6; wall(); // (its head stops at the parapet, off the crest's way)
      if (abs(ya - yc) > 1e-4) for (const s of [-1, 1]) face([[cx + s * ha, ya, zi], [cx + s * ha, ya, za], [cx + s * hc, yc, zc], [cx + s * hc, yc, zi]], [s, 0, 0]);
      face([[cx - ha, ya, za], [cx + ha, ya, za], [cx + hc, yc, zc], [cx - hc, yc, zc]], [0, za - zc, yc - ya]);
      if (i < L - 2) { trim(); // the coping: a strip proud of the back, wider than it
        const nl = (i) => { const p = P[max(i - 1, 0)], q = P[min(i + 1, L - 2)], dz = q[0] - p[0], dy = q[1] - p[1], l = hypot(dz, dy); return [dy / l * 0.34, -dz / l * 0.34]; }, A = nl(i), C = nl(i + 1), k = 0.22;
        const o = [[cx - ha - k, ya + A[1], za + A[0]], [cx + ha + k, ya + A[1], za + A[0]], [cx + hc + k, yc + C[1], zc + C[0]], [cx - hc - k, yc + C[1], zc + C[0]]], v = [[cx - ha - k, ya, za + 0.05], [cx + ha + k, ya, za + 0.05], [cx + hc + k, yc, zc + 0.05], [cx - hc - k, yc, zc + 0.05]];
        face(o, [0, A[1], A[0]]); face([v[0], v[3], o[3], o[0]], [-1, 0, 0]); face([v[1], v[2], o[2], o[1]], [1, 0, 0]); face(v, [0, -A[1], -A[0]]);
        if (i === L - 3) face([v[2], v[3], o[3], o[2]], [0, -1, -0.3]); } }
    trim(); if (w1 > 9) mb.box(cx - 5.75, y1 + 0.65, P[0][0] - 0.75, cx + 5.75, y1 + 1.25, -3, bv); /* (the slab a pylon stands on) */ else mb.box(cx - w1 / 2 - 0.3, y1 + 0.65, P[0][0] - 0.45, cx + w1 / 2 + 0.3, y1 + 1.15, -3.45, bv); }; // its head, a flat slab at the crest
  for (const x of ribs) rib(x, 4.4, 3.2, 16.4, 17, 2);
  for (const s of [-1, 1]) rib(s * flank, 11, 9.6, 15.2, 21, 1.6); // the two great ones, either side of the gates
  // the apron at their feet: a floor between the buttresses, closed by a low wall from toe to toe
  const sides = [[x0, -flank - 5.4], [flank + 5.4, x1]];
  for (const [a, b] of sides) { pave(); block(a, b, bed, 0.9, -23.6, zf(0.9) + 0.5, [0, 4]); wall(); block(a, b, bed, 2.1, -24.6, -23.4, [0]); trim(); mb.box(a, 2.08, -24.8, b, 2.4, -23.2, bv); }
  // below the gates, three broad steps down into the water (dry over its waves)
  pave(); [[0.78, -11], [0.5, -14], [-1.3, -17]].forEach(([y, z], i) => block(-gate, gate, bed, y, z, -6.3 - i * 0.02, [0, 4]));
  // the gates, shut: bronze leaves in the recess, ribbed, a gilt sun on each; cutwaters between
  for (let i = -2; i <= 2; i++) { const c = i * pitch, w = 3.02; bronze(); block(c - w, c + w, 0.9, 10.5, -2.5, -1.55, [0, 1, 4]);
    for (const y of [1.4, 3.6, 5.8, 8, 9.9]) mb.box(c - w, y - 0.2, -2.85, c + w, y + 0.2, -2.45, bv); if (!lod) for (const x of [-2, 0, 2]) mb.box(c + x - 0.16, 1, -2.72, c + x + 0.16, 10.4, -2.45, 0.03);
    gold(); const R = [], n = lod ? 14 : 28; for (let k = 0; k < n; k++) { const t = k / n * TAU; R.push([c + 1.35 * cos(t), 5.8 + 1.35 * sin(t)]); } extrudeZ(mb, R, -3.12, -2.6); }
  for (let i = -2; i < 2; i++) { const c = (i + 0.5) * pitch; wall(); block(c - 1.5, c + 1.5, 0.9, 10.5, -5.3, -1.55, [0, 4]);
    const Q = [[c + 1.5, -5.25], [c + 1.1, -6.9], [c, -7.7], [c - 1.1, -6.9], [c - 1.5, -5.25]], up = (y0, y1, k) => Q.forEach((q, j) => { if (j === 4) return; const r = Q[j + 1], g = (p) => c + (p[0] - c) * k; face([[g(q), y0, q[1] * k - (k - 1) * -5], [g(r), y0, r[1] * k - (k - 1) * -5], [g(r), y1, r[1] * k - (k - 1) * -5], [g(q), y1, q[1] * k - (k - 1) * -5]], [(q[0] + r[0]) / 2 - c, 0, -1]); });
    up(-4, 7.6, 1); trim(); up(7.5, 8, 1.12); face(Q.map((q) => [c + (q[0] - c) * 1.12, 7.5, q[1] * 1.12 + 0.6]), [0, -1, 0]); const T = [c, 9.6, -4.9]; for (let j = 0; j < 4; j++) face([[c + (Q[j][0] - c) * 1.12, 8, Q[j][1] * 1.12 + 0.6], [c + (Q[j + 1][0] - c) * 1.12, 8, Q[j + 1][1] * 1.12 + 0.6], T], [Q[j][0] - c, 1, -1]); }
  for (const s of [-1, 1]) { wall(); const a = s * (gate - 3.02), b = s * gate; block(min(a, b), max(a, b), 0.9, 10.5, -5.3, -1.55, [0, 4]); }
  // the winged sun over the middle gate
  { const z = -5.0, y = 12.3; gold(); const R = [], n = lod ? 16 : 32; for (let k = 0; k < n; k++) { const t = k / n * TAU; R.push([1.55 * cos(t), y + 1.55 * sin(t)]); } extrudeZ(mb, R, z - 0.5, z + 0.1);
    // its wings: a gilt arm along the top, three rows of long feathers under it, each shorter than the one above
    for (const s of [-1, 1]) { const X = (t) => s * (1.2 + t), top = (t) => y + 1.0 + 0.004 * t * t, bar = (a, b, yo, h, d) => solid([[X(a), top(a) + yo, z + 0.1], [X(b), top(b) + yo, z + 0.1], [X(b), top(b) + yo + h, z + 0.1], [X(a), top(a) + yo + h, z + 0.1]], [[X(a), top(a) + yo, z - d], [X(b), top(b) + yo, z - d], [X(b), top(b) + yo + h, z - d], [X(a), top(a) + yo + h, z - d]]);
      gold(); for (let j = 0; j < 4; j++) bar(j * 2.9, (j + 1) * 2.9, 0, 0.3, 0.32);
      for (let k = 0; k < 3; k++) { const len = [11.4, 8.4, 5.4][k], m = lod ? 1 : round(len / 0.6), h = 0.72; for (let j = 0; j < m; j++) { paint(mb, [[BLUE, OCHRE], [RED, OCHRE], [BLUE, WHITE]][k][j % 2]); bar(len * j / m, len * (j + 1) / m, -h * (k + 1), h, 0.24 - k * 0.05 + (j % 2) * 0.03); } } } }
  // the two pylons over the great buttresses, the crest's way running through them
  for (const s of [-1, 1]) { const c = s * flank, y0 = top - 0.2, H = 27.5, hx = (y) => 5.2 - (y - y0) * 0.07, za = (y) => -7 + (y - y0) * 0.08, zc = (y) => 4.6 - (y - y0) * 0.06, half = (y, z0, z1) => rect(c - hx(y), c + hx(y), y, z0, z1);
    glyphs(24); solid(half(y0, za(y0), -0.4), half(H, za(H), -0.4), [0, 1]); wall(); solid(half(y0, 2.8, zc(y0)), half(H, 2.8, zc(H)), [0, 1]); solid(half(20.8, -0.45, 2.85), half(H, -0.45, 2.85), [1, 2, 4]);
    trim(); for (const f of [-1, 1]) { const X = (y) => c + f * hx(y); solid(rect(X(20.8) - 0.22, X(20.8) + 0.22, 20.8, -1, 3.4), rect(X(21.5) - 0.22, X(21.5) + 0.22, 21.5, -1, 3.4), []); } // lintels over its doorways
    const zm = (za(H) + zc(H)) / 2; { const a = hx(H) - 0.05, b = (zc(H) - za(H)) / 2 - 0.05; cornice(mb, c, zm, a, b, H, 2.1); trim(); mb.box(c - a - 0.79, H + 1.87, zm - b - 0.79, c + a + 0.79, H + 2.36, zm + b + 0.79, bv); }
    if (!lod) { trim(); for (const f of [-1, 1]) for (const g of [za, zc]) mb.tube([[c + f * hx(y0), y0, g(y0), 0.24], [c + f * hx(H), H, g(H), 0.22]], 8, false); } }
  // between them, over the gates, the gallery they are raised from: piers and a roof, a bronze drum and two chains to each leaf
  const ga = -flank + 4.6, gb = flank - 4.6; for (let i = -3; i <= 2; i++) { const c = (i + 0.5) * pitch; for (const z of [-4.7, -0.9]) { wall(); block(c - 0.65, c + 0.65, top, 21, z - 0.6, z + 0.6, [0, 1]); trim(); mb.box(c - 0.85, 20.5, z - 0.8, c + 0.85, 21.05, z + 0.8, bv); } }
  glyphs(12); block(ga, gb, 21, 22.3, -5.5, -0.1, []); { trim(); mb.box(ga, 22.28, -5.75, gb, 22.62, 0.15, bv); face([[ga, 22.6, -5.5], [gb, 22.6, -5.5], [gb, 23.3, -6], [ga, 23.3, -6]], [0, -0.5, -1]); face([[ga, 22.6, -0.1], [gb, 22.6, -0.1], [gb, 23.3, 0.4], [ga, 23.3, 0.4]], [0, -0.5, 1]); block(ga, gb, 23.3, 23.65, -6.1, 0.5, []); }
  for (let i = -2; i <= 2; i++) { const c = i * pitch, sg = lod ? 8 : 14; bronze(); mb.tube([[c - 4.2, 19.2, -2.8, 0.16], [c + 4.2, 19.2, -2.8, 0.16]], 8, false); mb.tube([[c - 1.9, 19.2, -2.8, 0.5], [c + 1.9, 19.2, -2.8, 0.5]], sg); extrudeX(mb, Array.from({ length: sg }, (_, k) => [-2.8 + 0.95 * cos(k / sg * TAU), 19.2 + 0.95 * sin(k / sg * TAU)]), c + 1.95, c + 2.2); extrudeX(mb, Array.from({ length: sg }, (_, k) => [-2.8 + 0.95 * cos(k / sg * TAU), 19.2 + 0.95 * sin(k / sg * TAU)]), c - 2.2, c - 1.95);
    for (const x of [-1.3, 1.3]) { mb.tube([[c + x, 19.2, -2.32, 0.09], [c + x, top - 0.2, -2.32, 0.09]], 6, false); mb.box(c + x - 0.45, top + 0.02, -2.6, c + x + 0.45, top + 0.14, -1.9, 0.02); } }
  wall(); for (let i = -3; i <= 2; i++) { const c = (i + 0.5) * pitch; block(c - 0.4, c + 0.4, 18.7, 19.7, -4.2, -1.4, [2, 4]); } // the beams the drums turn in, pier to pier
  // its ends: a pier either side of the way, gilt-capped; on the pyramids' side steps go down to their ground
  for (const x of [x0, x1]) for (const z of [-3.75, 3.75]) { wall(); mb.box(x - 1.1, bed, z - 1.1, x + 1.1, 18.4, z + 1.1, bv, false); trim(); mb.box(x - 1.3, 18.38, z - 1.3, x + 1.3, 18.8, z + 1.3, bv); gold(); frustum(mb, x, z, 1.05, 1.05, 0.02, 0.02, 18.8, 20.2, false); }
  unpaint(mb, M.STEP); { const n = 7; for (let i = 0; i < n; i++) { const y = top + 0.08 - (i + 1) * 0.31, x = x0 - i * 0.6; block(x - 0.6, x, -1, y, -2.6, 2.6, [0, 3]); } trim(); for (const z of [-2.95, 2.95]) solid([[x0 - 4.8, -1, z - 0.35], [x0, -1, z - 0.35], [x0, -1, z + 0.35], [x0 - 4.8, -1, z + 0.35]], [[x0 - 4.8, 14.5, z - 0.35], [x0, 16.9, z - 0.35], [x0, 16.9, z + 0.35], [x0 - 4.8, 14.5, z + 0.35]]); }
  return mb.build();
}
// ======== the harbours' quays, stairs and boats ========
// a quay swept along P ([x, z]; land on the left hand: (-dz, dx)), its deck at y, w wide, its foot at y0; wl: its waterline
// (ea of M.QUAY). Corners mitred; ends closed
function quayRun(mb, P, y, w, y0, wl) {
  const S = [[[0, y0], [0, y - 0.35], M.QUAY], [[0, y - 0.35], [-0.18, y - 0.35], M.TRIM], [[-0.18, y - 0.35], [-0.18, y + 0.1], M.TRIM], [[-0.18, y + 0.1], [0.9, y + 0.1], M.TRIM], [[0.9, y + 0.1], [0.9, y], M.TRIM], [[0.9, y], [w - 0.5, y], M.PAVE], [[w - 0.5, y], [w - 0.5, y + 0.14], M.TRIM], [[w - 0.5, y + 0.14], [w, y + 0.14], M.TRIM], [[w, y + 0.14], [w, y - 5], M.TRIM]];
  const D = P.slice(1).map((p, i) => { const l = hypot(p[0] - P[i][0], p[1] - P[i][1]); return [(p[0] - P[i][0]) / l, (p[1] - P[i][1]) / l]; });
  const off = P.map((_, i) => { const a = D[max(i - 1, 0)], b = D[min(i, D.length - 1)], k = 1 + a[0] * b[0] + a[1] * b[1]; return [-(a[1] + b[1]) / k, (a[0] + b[0]) / k]; });
  const at = (i, q) => [P[i][0] + off[i][0] * q[0], q[1], P[i][1] + off[i][1] * q[0]];
  for (let i = 0; i < D.length; i++) { const [dx, dz] = D[i]; for (const [a, b, m] of S) { unpaint(mb, m); if (m === M.QUAY) mb.ea = wl;
    const o = b[1] - a[1], r = b[0] - a[0], N = [dz * o, r, -dx * o], A = at(i, a), B = at(i + 1, a), C = at(i + 1, b), E = at(i, b); if (a[0] < b[0] || o) mb.quad(...[A, B, C, E].map((p) => mb.v(...p, ...(m === M.TRIM && !o && r < 0 ? [0, -1, 0] : N)))); else mb.quad(...[A, B, C, E].map((p) => mb.v(...p, 0, -1, 0))); } }
  for (const [i, s] of [[0, -1], [P.length - 1, 1]]) { const d = D[i ? i - 1 : 0]; unpaint(mb, M.TRIM); for (const Q of [[[0, y0], [w, y0], [w, y], [0, y]], [[w - 0.5, y], [w, y], [w, y + 0.14], [w - 0.5, y + 0.14]], [[-0.18, y - 0.35], [0, y - 0.35], [0, y + 0.1], [-0.18, y + 0.1]], [[0, y], [0.9, y], [0.9, y + 0.1], [0, y + 0.1]]]) mb.poly(Q.map((q) => at(i, q)), [d[0] * s, 0, d[1] * s]); }
}
// steps from y down toward -z, W wide, n of them, h by t; solid to y0; a cheek wall either side
function waterStair(mb, W, y, n, y0, h = 0.25, t = 0.42) {
  unpaint(mb, M.STEP); for (let i = 0; i < n; i++) mb.box(-W / 2, y0, -(i + 1) * t, W / 2, y - (i + 1) * h, -i * t, 0, false);
  unpaint(mb, M.TRIM); for (const s of [-1, 1]) { const a = s * (W / 2 + 0.45) - 0.45, b = a + 0.9, L = n * t; extrudeX(mb, [[0.3, y0], [0.3, y + 0.5], [-0.6, y + 0.5], [-L, y - n * h + 0.7], [-L - 0.9, y - n * h + 0.7], [-L - 0.9, y0]].reverse(), a, b); }
}
// a mooring post
// a rod closed at both ends
const rod = (mb, P, sides) => { const [a, b] = P, l = hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]); mb.tube([[a[0] - (b[0] - a[0]) / l * 0.03, a[1] - (b[1] - a[1]) / l * 0.03, a[2] - (b[2] - a[2]) / l * 0.03, 0.002], ...P], sides); };
function meshBollard(lod) { const mb = new MB(256); unpaint(mb, M.TRIM); mb.lathe([[0.42, -0.05], [0.42, 0.12], [0.27, 0.2], [0.24, 0.75], [0.4, 0.92], [0.4, 1.05], [0.2, 1.2], [0, 1.22]], { seg: lod ? 6 : 12 }); return mb.build(); }
// a pier's end post, gilt-capped, as at the dam's ends
const quayPost = (mb, x, y, z, bv) => { unpaint(mb); mb.box(x - 0.8, y - 1, z - 0.8, x + 0.8, y + 1.9, z + 0.8, bv); unpaint(mb, M.TRIM); mb.box(x - 0.95, y + 1.88, z - 0.95, x + 0.95, y + 2.2, z + 0.95, bv); unpaint(mb, M.GOLD); frustum(mb, x, z, 0.75, 0.75, 0.02, 0.02, y + 2.2, y + 3.2, false); };
// where the north avenue's paving meets the causeway to the sphinx (heading -z from W.P[0]): a stone sill, a ramp up to
// it, a post each side over the ends of the kerbs. g(x, z): the avenue's height, from W.P[0]
function meshSill(W, g) {
  const mb = new MB(1024), Y = W.Y[0][1], w = W.hw + 0.05, bv = 0.05; unpaint(mb, M.TRIM); mb.box(-w, Y - 1, -0.5, w, Y + 0.05, 1.5, 0.03, false);
  unpaint(mb, M.PAVE); const L = 3.6, n = vnorm([0, L - 1.5, Y - g(0, L)]), f = (x, z) => [x, max(g(x, z) + 0.04, mix(Y + 0.03, g(x, L) + 0.04, (z - 1.5) / (L - 1.5))), z];
  for (let i = 0; i < 8; i++) for (let j = 0; j < 3; j++) { const a = mix(-w, w, i / 8), b = mix(-w, w, (i + 1) / 8), c = mix(L, 1.5, j / 3), d = mix(L, 1.5, (j + 1) / 3); mb.quad(...[f(a, c), f(b, c), f(b, d), f(a, d)].map((p) => mb.v(...p, ...n))); }
  for (const s of [-1, 1]) quayPost(mb, s * (W.hw + 0.55), Y, 0.6, bv); return mb.build();
}
// the pyramids' side of the lake, from the dam to their harbour, round its channel and basin, and on up the shore
// (relative to LQ); with the stairs down to the water: [x, z, unit vector toward the water, width]
const LQ = [-1112, -1425];
const lakeQuayPath = () => { const E = damWorks().bank(1), P = [], [cx0, cz0, , cz1] = damWorks().chan, [bx0, bz0, bx1, bz1] = damWorks().basin, on = (z) => { const i = E.findIndex((p) => p[1] < z), a = E[i - 1], b = E[i], t = (z - a[1]) / (b[1] - a[1]); return [mix(a[0], b[0], t), z, i]; };
  P.push([E[0][0] + 1.4, E[0][1] + 2.4]); const s = on(cz1), n = on(cz0); for (let i = 0; i < s[2]; i++) if (E[i][1] > cz1 + 8) P.push(E[i]); P.push([s[0], cz1], [bx0, cz1], [bx0, bz1], [bx1, bz1], [bx1, bz0], [bx0, bz0], [bx0, cz0], [n[0], cz0]); for (let i = n[2]; i < 21; i++) if (i > n[2] || E[i][1] < cz0 - 8) P.push(E[i]); return P; };
const LAKE_STAIRS = [[-1075, -1425, -1, 0, 22], [-1125.7, -1248, -0.898, 0.44, 12]];
function meshLakeQuay(lod) {
  const mb = new MB(1 << 14), P = lakeQuayPath().map((p) => [p[0] - LQ[0], p[1] - LQ[1]]); quayRun(mb, P, HARB.y, HARB.w, 4, 100);
  for (const [x, z, dx, dz, W] of LAKE_STAIRS) { const s = new MB(1024); waterStair(s, W, HARB.y, 12, 5); mb.add(s.build(), x - LQ[0], 0, z - LQ[1], atan2(-dx, -dz)); }
  return mb.build();
}
// the river harbour, in the dam's own frame (x along it, z upstream): a quay on the pyramids' side, two piers, steps to the
// water between them, and the great stair up to the pyramids' ground
const RQ = { x: -41, z0: -166, z1: -23.7, piers: [-58, -122], mid: -90, W: 14, x1: -76, x2: -90 };
function meshRiverQuay(lod) {
  const mb = new MB(1 << 14), bv = lod ? 0 : 0.05, y = HARB.ry, Y = HARB.y, xb = RQ.x - HARB.rw; quayRun(mb, [[RQ.x, RQ.z0], [RQ.x, RQ.z1]], y, HARB.rw, -7, 255);
  for (const z of RQ.piers) { const x0 = RQ.x - 0.5, x1 = RQ.x + 20, h = 2.3; const hull = (o, a, b, m, top) => { const Q = [[x0, z - h - o], [x1, z - h - o], [x1 + 2.4 + o, z], [x1, z + h + o], [x0, z + h + o]]; unpaint(mb, m); if (m === M.QUAY) mb.ea = 255;
      Q.forEach((q, i) => { const r = Q[(i + 1) % 5]; if (i === 4) return; mb.quad(...[[q, a], [r, a], [r, b], [q, b]].map(([p, v]) => mb.v(p[0], v, p[1], r[1] - q[1], 0, q[0] - r[0]))); }); if (top) mb.poly(Q.map((q) => [q[0], b, q[1]]), [0, 1, 0]); if (o) mb.poly(Q.map((q) => [q[0], a, q[1]]), [0, -1, 0]); };
    hull(0, -7, y - 0.35, M.QUAY); hull(0.18, y - 0.35, y + 0.04, M.TRIM, true); unpaint(mb, M.PAVE); mb.box(x0, y, z - h + 0.7, x1 - 0.3, y + 0.09, z + h - 0.7, 0, false); quayPost(mb, x1 + 0.4, y, z, bv); }
  { const s = new MB(1024); waterStair(s, 18, y, 14, -7); mb.add(s.build(), RQ.x, 0, RQ.mid, -PI / 2); }
  // the great stair: two flights and a landing between cheek walls, posts at its foot, landing and head
  { const n = 23, h = (Y - y) / (2 * n), t = (xb - RQ.x1 - 5) / (2 * n), W = RQ.W / 2, z0 = RQ.mid - W, z1 = RQ.mid + W, foot = -1; let x = xb, v = y; unpaint(mb, M.STEP);
    for (let k = 0; k < 2; k++) { for (let i = 0; i < n; i++) { v += h; mb.box(x - t, foot, z0, x, v, z1, 0, false); x -= t; } if (!k) { unpaint(mb, M.PAVE); mb.box(x - 5, foot, z0, x, v + 0.01, z1, 0, false); x -= 5; unpaint(mb, M.STEP); } }
    unpaint(mb, M.PAVE); mb.box(RQ.x2, 8, z0 - 3, RQ.x1, Y, z1 + 3, bv, false); unpaint(mb, M.TRIM); mb.box(RQ.x2 - 0.2, 8, z0 - 3.5, RQ.x1 + 0.5, Y + 0.12, z0 - 2.9, bv, false); mb.box(RQ.x2 - 0.2, 8, z1 + 2.9, RQ.x1 + 0.5, Y + 0.12, z1 + 3.5, bv, false);
    const xm = xb - n * t, ym = y + n * h; for (const s of [-1, 1]) { const a = RQ.mid + s * (W + 0.6) - 0.6, C = [[xb + 0.4, foot], [xb + 0.4, y + 1], [xb, y + 1], [xm, ym + 1], [xm - 5, ym + 1], [RQ.x1, Y + 1], [RQ.x1 - 0.4, Y + 1], [RQ.x1 - 0.4, foot]];
      for (let i = 1; i < 6; i++) { const [p, q] = [C[i], C[i + 1]], R = [[p[0], foot], p, q, [q[0], foot]]; if (p[0] - q[0] < 0.01) continue; unpaint(mb); for (const zz of [a, a + 1.2]) mb.poly(R.map((c) => [c[0], c[1], zz]), [0, 0, zz === a ? -1 : 1]); unpaint(mb, M.TRIM); const dx = p[0] - q[0], dy = q[1] - p[1], N = [dy, dx, 0], up = 0.22;
        mb.quad(...[[p[0], p[1] + up, a - 0.12], [q[0], q[1] + up, a - 0.12], [q[0], q[1] + up, a + 1.32], [p[0], p[1] + up, a + 1.32]].map((c) => mb.v(...c, ...N))); for (const [zz, o] of [[a - 0.12, -1], [a + 1.32, 1]]) mb.poly([[p[0], p[1], zz], [q[0], q[1], zz], [q[0], q[1] + up, zz], [p[0], p[1] + up, zz]], [0, 0, o]); mb.poly([[p[0], p[1], a - 0.12], [q[0], q[1], a - 0.12], [q[0], q[1], a + 1.32], [p[0], p[1], a + 1.32]], [-dy, -dx, 0]); }
      for (const [px, py] of [[xb + 0.5, y], [xm - 2.5, ym], [RQ.x1 - 0.4, Y]]) quayPost(mb, px, py, a + 0.6, bv); } }
  return mb.build();
}
// limestone blocks for the pyramids, waiting on the quay on their timbers
function meshBlocks(lod) { const mb = new MB(512); for (const [x, y, z, a] of [[-1.7, 0.25, 0, 0], [0.75, 0.25, 0.1, 0.03], [-0.5, 1.5, 0.05, -0.05], [3.6, 0.25, -0.3, 0.12]]) { mb.fr = [x, y, z, cos(a), sin(a), 1]; unpaint(mb); mb.ea = WEATHERED; mb.box(-1.1, 0, -0.85, 1.1, 1.22, 0.85, lod ? 0 : 0.07); } mb.fr = null; paint2(mb, TIMBER); for (const z of [-0.6, 0.6]) mb.box(-3.2, 0, z - 0.13, 5.1, 0.25, z + 0.13, 0); return mb.build(); }
// a hull along x (bow +x), riding at y = 0: L half long, b half beam, its sheer y(t) and keel k(t) for t = -1..1; bands of
// paint [from, to, painter] down its side, u = 0 the gunwale to 1 the keel; a deck at yd
function hull(mb, lod, { L, b, full, sheer, keel, yd, bands, deck }) {
  const n = lod ? 14 : 36, iw = max(0.22, b * 0.08), hb = (t) => b * max(0.03, 1 - abs(t) ** full) ** 0.75, at = (t, u, s, k = 1) => { const q = u * PI / 2; return [L * t, mix(sheer(t), keel(t), sin(q) ** 1.15), s * hb(t) * k * max(0.0, cos(q)) ** 0.62]; };
  const nor = (t, u, s) => { const e = 0.012, a = at(max(-1, t - e), u, s), c = at(min(1, t + e), u, s), p = at(t, max(0, u - e), s), q = at(t, min(1, u + e), s), v = vcross([c[0] - a[0], c[1] - a[1], c[2] - a[2]], [q[0] - p[0], q[1] - p[1], q[2] - p[2]]), w = vnorm(v); return w.map((x) => -s * x); };
  for (const s of [-1, 1]) for (const [u0, u1, ink] of bands) { ink(); const m = max(1, round((u1 - u0) * (lod ? 4 : 9))); for (let j = 0; j < m; j++) { const ua = mix(u0, u1, j / m), ub = mix(u0, u1, (j + 1) / m); let A = null; for (let i = 0; i <= n; i++) { const t = i / n * 2 - 1, V = [ua, ub].map((u) => mb.v(...at(t, u, s), ...nor(t, u, s), u > 0.6 ? 0.7 : 1)); if (A) mb.quad(A[0], V[0], V[1], A[1]); A = V; } } }
  for (const t of [-1, 1]) { bands[0][2](); mb.quad(...[[0.06, -1], [0.06, 1], [-0.02, 1], [-0.02, -1]].map(([o, s]) => mb.v(L * t, sheer(t) + o, s * hb(t), t, 0, 0))); }
  for (const t of [-1, 1]) for (const [u0, u1, ink] of bands) { ink(); const m = max(1, round((u1 - u0) * (lod ? 4 : 9))); for (let j = 0; j < m; j++) { const a = mix(u0, u1, j / m), b = mix(u0, u1, (j + 1) / m); mb.quad(...[[a, -1], [a, 1], [b, 1], [b, -1]].map(([u, s]) => mb.v(...at(t, u, s), t, 0, 0))); } } // the stem and the stern
  // gunwale, the bulwark's inner side, the deck
  const z = (t, w) => max(0, hb(t) - w), zd = (t, y) => { const q = clamp((sheer(t) - y) / (sheer(t) - keel(t)), 0, 1) ** (1 / 1.15); return max(0, min(z(t, iw), hb(t) * sqrt(1 - q * q) ** 0.62 - (lod ? 0.3 : 0.1))); }; /* (the deck keeps inside the narrowing sides) */ for (const s of [-1, 1]) for (let i = 0; i < n; i++) { const t = i / n * 2 - 1, v = (i + 1) / n * 2 - 1, Y = (q) => sheer(q) + 0.06, d = (q) => min(max(yd, keel(q) + 0.12), sheer(q) - 0.05);
    bands[0][2](); mb.quad(...[[t, 0], [v, 0], [v, iw], [t, iw]].map(([q, w]) => mb.v(L * q, Y(q), s * z(q, w), 0, 1, 0))); mb.quad(...[[t, 0], [v, 0]].map(([q]) => mb.v(L * q, Y(q), s * z(q, 0), 0, 0, s)), ...[v, t].map((q) => mb.v(L * q, sheer(q) - 0.02, s * z(q, 0), 0, 0, s)));
    deck(); mb.quad(...[[t, Y(t)], [v, Y(v)], [v, d(v)], [t, d(t)]].map(([q, y], k) => mb.v(L * q, y, s * (k < 2 ? z(q, iw) : zd(q, y)), 0, 0, -s))); }
  for (let i = 0; i < n; i++) { const t = i / n * 2 - 1, v = (i + 1) / n * 2 - 1, d = (q) => min(max(yd, keel(q) + 0.12), sheer(q) - 0.05); deck(); mb.quad(...[[t, -1], [v, -1], [v, 1], [t, 1]].map(([q, s]) => mb.v(L * q, d(q), s * zd(q, d(q)), 0, 1, 0, 0.85))); }
}
// the solar barque, after the one buried by the great pyramid: 26 m of cedar, its ends rising as papyrus stems, a cabin
// amidships under a canopy, oars along its sides and two to steer by
function meshBarque(lod) {
  const mb = new MB(1 << 13), cedar = () => paint2(mb, CEDAR), dark = () => paint2(mb, TIMBER), gold = () => unpaint(mb, M.GOLD), sg = lod ? 5 : 10, L = 11.5, sheer = (t) => 1.05 + 2.3 * abs(t) ** 3.2, keel = (t) => -0.75 + 3.5 * abs(t) ** 4;
  hull(mb, lod, { L, b: 2.35, full: 2.6, sheer, keel, yd: 0.95, deck: () => paint2(mb, REED), bands: [[0, 0.14, () => paint(mb, BLUE)], [0.14, 0.24, () => paint(mb, OCHRE)], [0.24, 1, cedar]] });
  // stem and stern: bundled papyrus, bound with gilt rings, an open umbel at the head
  for (const [s, C] of [[1, [[10.6, 2.35, 0.42], [11.9, 3.3, 0.4], [12.9, 4.6, 0.33], [13.3, 6.1, 0.28]]], [-1, [[10.6, 2.35, 0.42], [12.0, 3.4, 0.4], [12.8, 4.9, 0.33], [12.6, 6.4, 0.28], [11.7, 7.3, 0.25]]]]) {
    cedar(); mb.tube((lod ? C : curveOf(C, 4)).map(([x, y, r]) => [x * s, y, 0, r]), sg + 2, false); gold(); for (let i = 1; i < C.length - 1; i++) { const [x, y, r] = C[i], [q, w] = C[i + 1], l = hypot(q - x, w - y); rod(mb, [[x * s, y, 0, r + 0.06], [(x + (q - x) / l * 0.3) * s, y + (w - y) / l * 0.3, 0, r + 0.05]], sg + 2); }
    const e = C[C.length - 1], p = C[C.length - 2], d = vnorm([(e[0] - p[0]) * s, e[1] - p[1], 0]), o = (k, r) => [e[0] * s + d[0] * k, e[1] + d[1] * k, 0, r]; paint(mb, GREEN_PIG); mb.tube([o(-0.05, 0.27), o(0.35, 0.36), o(0.75, 0.62)], sg + 2, false); gold(); rod(mb, [o(0.72, 0.64), o(0.84, 0.64)], sg + 2); }
  // the cabin: cedar walls between painted posts, a cavetto and a shallow vaulted roof
  const y = 0.95, x0 = -4.6, x1 = 1.2, w = 1.35, h = 2.1; cedar(); mb.box(x0, y - 0.1, -w, x1, y + h, w, 0, false); for (let i = 0; i <= 5; i++) { const x = mix(x0, x1, i / 5); paint(mb, i % 2 ? OCHRE : RED); for (const s of [-1, 1]) mb.box(x - 0.1, y - 0.05, s * w - 0.07, x + 0.1, y + h, s * w + 0.07, 0, false); }
  dark(); mb.box(x1 - 0.02, y, -0.5, x1 + 0.05, y + 1.7, 0.5, 0, false); { const a = { }; unpaint(mb, M.GOLD); mb.box(x0 - 0.12, y + h - 0.02, -w - 0.14, x1 + 0.12, y + h + 0.1, w + 0.14, 0); paint(mb, BLUE); mb.box(x0 - 0.2, y + h + 0.1, -w - 0.22, x1 + 0.2, y + h + 0.3, w + 0.22, 0);
    const R = [], m = lod ? 4 : 8; for (let i = 0; i <= m; i++) { const t = i / m * PI; R.push([(w + 0.15) * cos(t), y + h + 0.29 + 0.45 * sin(t)]); } paint(mb, WHITE); extrudeX(mb, R, x0 - 0.1, x1 + 0.1); }
  // the canopy before it, and the steersman's: slim posts with lotus heads, a cloth
  for (const [a, b, c, t] of [[1.9, 5.8, 1.25, MADDER], [-8.0, -5.6, 1.0, MADDER]]) { for (const x of [a, b]) for (const s of [-1, 1]) { cedar(); mb.tube([[x, y, s * c, 0.07], [x, y + 2.2, s * c, 0.06]], lod ? 4 : 6, false); if (!lod) { gold(); rod(mb, [[x, y + 2.0, s * c, 0.08], [x, y + 2.25, s * c, 0.16]], 6); } }
    paint2(mb, t); mb.box(a - 0.35, y + 2.22, -c - 0.35, b + 0.35, y + 2.32, c + 0.35, 0); paint(mb, WHITE); for (const s of [-1, 1]) mb.box(a - 0.36, y + 2.02, s * (c + 0.33) - 0.03, b + 0.36, y + 2.24, s * (c + 0.33) + 0.03, 0); }
  // oars, shipped along the rail with their blades clear of the water; the two great ones at the stern
  for (const s of [-1, 1]) { if (!lod) for (let i = 0; i < 5; i++) { const x = -3.4 + i * 1.75; dark(); rod(mb, [[x + 0.5, 1.75, s * 1.6, 0.045], [x - 1.2, 0.55, s * 3.6, 0.045]], 5); paint(mb, OCHRE); rod(mb, [[x - 1.2, 0.55, s * 3.6, 0.05], [x - 1.45, 0.38, s * 3.9, 0.17], [x - 2.0, 0.0, s * 4.55, 0.13]], 4); }
    dark(); rod(mb, [[-6.6, 3.5, s * 0.9, 0.07], [-9.6, 0.5, s * 1.75, 0.08]], 6); paint(mb, BLUE); rod(mb, [[-9.6, 0.5, s * 1.75, 0.09], [-10.1, 0.0, s * 1.9, 0.3], [-11, -0.9, s * 2.15, 0.2]], 5); dark(); mb.tube([[-7.9, 0.9, s * 1.35, 0.08], [-7.9, 2.35, s * 1.35, 0.07]], 5); }
  return mb.build();
}
// a cargo barge: broad and blunt, limestone blocks lashed on its deck, a mast stepped forward with its sail furled
function meshBarge(lod) {
  const mb = new MB(1 << 13), cedar = () => paint2(mb, CEDAR), dark = () => paint2(mb, TIMBER), sg = lod ? 4 : 8;
  hull(mb, lod, { L: 10.5, b: 3.3, full: 5, sheer: (t) => 1.15 + 1.0 * abs(t) ** 4, keel: (t) => -0.9 + 1.9 * abs(t) ** 5, yd: 0.85, deck: dark, bands: [[0, 0.16, dark], [0.16, 1, cedar]] });
  dark(); for (const s of [-1, 1]) mb.box(s * 10.3 - 0.35, 1.6, -0.9, s * 10.3 + 0.35, 2.35, 0.9, lod ? 0 : 0.05);
  for (const x of [-4.8, -1.9, 1]) dark(), mb.box(x - 0.14, 0.84, -2.4, x + 0.14, 1.06, 2.4, 0);
  for (const [x, z, y, a] of [[-4.0, -1.05, 1.05, 0], [-4.0, 1.0, 1.05, 0.02], [-1.3, -1.0, 1.05, -0.02], [-1.3, 1.05, 1.05, 0], [-2.7, 0.02, 2.28, 0.03]]) { mb.fr = [x, y, z, cos(a), sin(a), 1]; unpaint(mb); mb.ea = WEATHERED; mb.box(-1.15, 0, -0.9, 1.15, 1.22, 0.9, lod ? 0 : 0.07); } mb.fr = null;
  if (!lod) { paint2(mb, REED); for (const x of [-4.6, -3.4, -1.9, -0.7]) { const P = x < -3.6 || x > -1 ? [[x, 0.9, -2.7], [x, 2.32, -1.9], [x, 2.32, 1.9], [x, 0.9, 2.7]] : [[x, 0.9, -2.7], [x, 2.36, -1.9], [x, 3.54, -0.9], [x, 3.54, 0.9], [x, 2.36, 1.9], [x, 0.9, 2.7]]; rod(mb, P.map((p) => [...p, 0.05]), 4); } }
  cedar(); mb.tube([[4.2, 0.6, 0, 0.2], [4.2, 10.5, 0, 0.12]], sg); rod(mb, [[3.95, 4.2, -4.6, 0.07], [3.95, 4.35, 0, 0.12], [3.95, 4.2, 4.6, 0.07]], sg); paint(mb, WHITE); { const P = [], n = lod ? 5 : 13; for (let i = 0; i < n; i++) { const t = i / (n - 1) * 2 - 1; P.push([3.85, 4.62 - 0.12 * t * t, t * 4.2, 0.13 + 0.15 * (1 - t * t) + (i % 2 ? 0.05 : 0)]); } rod(mb, P, sg); }
  if (!lod) { paint2(mb, REED); for (const [a, b] of [[[4.2, 10.2, 0], [10.2, 2.0, 0]], [[4.2, 10.2, 0], [-9.8, 2.1, 0]], [[4.2, 8.6, 0], [2.6, 1.2, 3.1]], [[4.2, 8.6, 0], [2.6, 1.2, -3.1]]]) mb.tube([[...a, 0.035], [...b, 0.035]], 3); }
  dark(); rod(mb, [[-6.4, 2.9, 0.7, 0.08], [-9.4, 1.0, 1.4, 0.09]], 5); cedar(); rod(mb, [[-9.4, 1.0, 1.4, 0.1], [-10.2, 0.4, 1.6, 0.34], [-11.2, -0.5, 1.85, 0.2]], 5); dark(); for (const s of [-1, 1]) mb.tube([[-8.2, 0.8, s * 1.3, 0.09], [-8.2, 2.3, s * 1.3, 0.09]], 5); rod(mb, [[-8.2, 2.2, -1.6, 0.08], [-8.2, 2.2, 1.6, 0.08]], 5);
  return mb.build();
}
// a fishing boat: a small open hull, its lateen sail furled along the raked yard, or (set) spread: the yard's foot at the
// bow, its peak aft, the sail bellied to leeward (+z) and sheeted to the stern
function meshSkiff(lod, set) {
  const mb = new MB(1 << 12), cedar = () => paint2(mb, CEDAR), dark = () => paint2(mb, TIMBER), sg = lod ? 4 : 7;
  hull(mb, lod, { L: 4.6, b: 1.15, full: 2.4, sheer: (t) => 0.62 + 0.75 * abs(t) ** 2.6, keel: (t) => -0.4 + 1.3 * abs(t) ** 4, yd: 0.28, deck: () => paint2(mb, REED), bands: [[0, 0.2, () => paint2(mb, TURQ)], [0.2, 1, cedar]] });
  dark(); for (const x of [-2.2, -0.6, 1.6]) mb.box(x - 0.14, 0.42, -0.92, x + 0.14, 0.5, 0.92, 0);
  cedar(); mb.tube([[0.9, 0.2, 0, 0.09], [1.15, 5.2, 0, 0.06]], sg);
  if (set) {
    const T = [4.1, 1.35], Q = [-1.38, 7.32], C = [-2.7, 1.55], n = lod ? 5 : 12, m = lod ? 4 : 9, at = (u, v) => [mix(mix(T[0], Q[0], u), C[0], v), mix(mix(T[1], Q[1], u), C[1], v), 0.17 + 3.4 * v * (1 - v) * (0.35 + 2.6 * u * (1 - u))];
    rod(mb, [[...T, 0.12, 0.05], [mix(T[0], Q[0], 0.55), mix(T[1], Q[1], 0.55), 0.12, 0.065], [...Q, 0.12, 0.035]], sg);
    paint(mb, WHITE); mb.ea += 20; // (whole cloth: no courses)
    for (const s of [-1, 1]) { const V = []; for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) { const u = i / n, v = j / m, e = 0.02, w = min(v, 0.97), a = at(u - e, w), b = at(u + e, w), c = at(u, w - e), d = at(u, w + e), N = vnorm(vcross([b[0] - a[0], b[1] - a[1], b[2] - a[2]], [d[0] - c[0], d[1] - c[1], d[2] - c[2]])), k = s * (N[2] < 0 ? -1 : 1), p = at(u, v); V.push(mb.v(p[0], p[1], p[2] + s * 0.012, N[0] * k, N[1] * k, N[2] * k)); }
      for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const o = i * (m + 1) + j; mb.quad(V[o], V[o + 1], V[o + m + 2], V[o + m + 1]); } }
    paint2(mb, REED); if (!lod) rod(mb, [[C[0], C[1], 0.17, 0.025], [-3.9, 1.0, 0.3, 0.025]], 3);
  } else {
  rod(mb, [[-2.7, 1.9, 0.16, 0.05], [0.9, 4.6, 0.16, 0.065], [3.6, 7.0, 0.16, 0.035]], sg);
  paint(mb, WHITE); { const P = [], n = lod ? 5 : 12; for (let i = 0; i < n; i++) { const t = i / (n - 1); P.push([mix(-2.4, 3.0, t), mix(1.98, 6.3, t), 0.16, 0.07 + 0.13 * sin(PI * t ** 0.8) + (i % 2 ? 0.03 : 0)]); } rod(mb, P, sg); }
  }
  if (!lod) { paint2(mb, REED); mb.tube([[1.15, 5.1, 0, 0.025], [4.4, 1.3, 0, 0.025]], 3); mb.tube([[1.15, 5.1, 0, 0.025], [-4.3, 1.2, 0, 0.025]], 3); }
  dark(); rod(mb, [[-3.4, 1.35, 0.3, 0.045], [-4.6, 0.35, 0.75, 0.05]], 5); cedar(); rod(mb, [[-4.6, 0.35, 0.75, 0.06], [-5.0, 0.0, 0.9, 0.17], [-5.4, -0.35, 1.05, 0.1]], 5);
  return mb.build();
}
const GREEN_PIG = 5;
// where the boats lie: the river harbour's in the dam's frame [mesh, x, z, yaw]; the lake's in the world's
const RIVER_BOATS = [['barge', -30, -52.0, 0], ['barge', -31, -128.6, 0], ['skiff', -32, -118.0, PI], ['skiff', -31, -62.0, 0], ['skiff', -39.0, -146, PI / 2]], LAKE_BOATS = [['barque', -1112, -1470, 0], ['barge', -1112, -1379.2, PI], ['skiff', -1076.9, -1398, PI / 2], ['skiff', -1181, -1438.2, 0]];
const boatMesh = (k, lod) => (k === 'barque' ? meshBarque(lod) : k === 'barge' ? meshBarge(lod) : meshSkiff(lod, k === 'sail'));
// ======== the pyramids' causeways (layout: pyrWays) ========
// one of them, relative to c: a deck and its flights of steps between low kerbs, on walls that go into the ground; no kerb
// and no wall across another's paving. lod 1: flights as slopes
function meshCauseway(W, c, lod) {
  const mb = new MB(1 << 13), { P, hw, Y, dirt } = W, kw = dirt ? 0 : 0.7, kh = 0.36, dp = 5, n = P.length, all = pyrWays();
  const D = P.slice(1).map((p, i) => { const l = p[2] - P[i][2]; return [(p[0] - P[i][0]) / l, (p[1] - P[i][1]) / l]; });
  const off = P.map((_, i) => { const a = D[max(i - 1, 0)], b = D[min(i, n - 2)], k = 1 + a[0] * b[0] + a[1] * b[1]; return [-(a[1] + b[1]) / k, (a[0] + b[0]) / k]; });
  const seg = (s) => { let i = 0; while (i < n - 2 && P[i + 1][2] <= s + 1e-6) i++; return i; };
  // the place at s along it, o to its left (corners mitred): i, its stretch
  const at = (s, o, i) => { const a = P[i], b = P[i + 1], d = D[i], m = -d[1] * o, q = d[0] * o, k = (e) => off[e][0] * d[0] + off[e][1] * d[1]; // (along it, the mitre's lean)
    const u = s + (s - a[2] < 2e-3 ? k(i) * o : b[2] - s < 2e-3 ? k(i + 1) * o : 0) - a[2]; return [a[0] + d[0] * u + m - c[0], a[1] + d[1] * u + q - c[1]]; };
  const covered = (x, z) => all.some((V) => { if (V === W) return false; for (let i = 0; i + 1 < V.P.length; i++) { const a = V.P[i], b = V.P[i + 1], l = b[2] - a[2], dx = (b[0] - a[0]) / l, dz = (b[1] - a[1]) / l, t = (x - a[0]) * dx + (z - a[1]) * dz, v = abs((z - a[1]) * dx - (x - a[0]) * dz); if (t > -0.01 && t < l + 0.01 && v < V.hw + 0.02) return true; } return false; });
  const Q = (p, N) => mb.quad(...p.map((q) => mb.v(...q, ...N)));
  const S = [...new Set([...Y.map((y) => y[0]), ...P.map((p) => p[2])].map((v) => round(v * 1000) / 1000))].sort((a, b) => a - b), deck = () => { if (dirt) paint2(mb, REED); else unpaint(mb, M.PAVE); };
  for (let j = 0; j + 1 < S.length; j++) {
    const a = S[j], b = S[j + 1], L = b - a; if (L < 1e-3) continue; const i = seg((a + b) / 2), d = D[i], ya = pyrY(W, a), yb = pyrY(W, b), g = (yb - ya) / L, up = [-d[0] * g, 1, -d[1] * g];
    const top = (s0, s1, y0, y1, N) => { const A = at(s0, -hw, i), B = at(s1, -hw, i), C = at(s1, hw, i), E = at(s0, hw, i); Q([[A[0], y0, A[1]], [B[0], y1, B[1]], [C[0], y1, C[1]], [E[0], y0, E[1]]], N); };
    if (g > 0.2 && !lod) { const m = round((yb - ya) / 0.26), h = (yb - ya) / m, t = L / m; unpaint(mb, M.STEP);
      for (let k = 0; k < m; k++) { const s0 = a + k * t, y = ya + k * h, A = at(s0, -hw, i), E = at(s0, hw, i); Q([[A[0], y, A[1]], [A[0], y + h, A[1]], [E[0], y + h, E[1]], [E[0], y, E[1]]], [-d[0], 0, -d[1]]); top(s0, s0 + t, y + h, y + h, [0, 1, 0]); } }
    else { if (g > 0.2) { unpaint(mb, M.STEP); mb.eb = 255; } else deck(); top(a, b, ya, yb, g > 0.2 ? [0, 1, 0] : up); }
    // kerbs and walls, but for the gaps
    for (const sd of [-1, 1]) { const o0 = hw * sd, o1 = (hw + kw) * sd, side = [-d[1] * sd, d[0] * sd], open = (s) => { const q = at(s, o0 + (o1 - o0) / 2, i); return covered(q[0] + c[0], q[1] + c[1]); };
      const y = (s) => ya + g * (s - a), wall = (s0, s1, kerb) => {
        const p = (s, o, Yv) => { const q = at(s, o, i); return [q[0], Yv, q[1]]; }, F = (v, N) => Q(sd > 0 ? v : v.slice().reverse(), N);
        if (dirt) { deck(); const f = (s) => p(s, o0 + sd * 5, y(s) - 3.4); F([p(s0, o0, y(s0)), p(s1, o0, y(s1)), f(s1), f(s0)], [side[0] * 0.55, 1, side[1] * 0.55]); return; }
        const t = kerb ? kh : -0.06; unpaint(mb); F([p(s0, o1, y(s0) + t), p(s1, o1, y(s1) + t), p(s1, o1, y(s1) - dp), p(s0, o1, y(s0) - dp)], [side[0], 0, side[1]]);
        if (!kerb) return; unpaint(mb, M.TRIM); F([p(s0, o0, y(s0) + kh), p(s1, o0, y(s1) + kh), p(s1, o1, y(s1) + kh), p(s0, o1, y(s0) + kh)], up); F([p(s0, o0, y(s0) - 0.05), p(s1, o0, y(s1) - 0.05), p(s1, o0, y(s1) + kh), p(s0, o0, y(s0) + kh)], [-side[0], 0, -side[1]]);
        for (const [s, k] of [[s0, -1], [s1, 1]]) if (s < 0.01 || s > W.len - 0.01 || open(s + k * 0.06)) F(k < 0 ? [p(s, o0, y(s) - 0.05), p(s, o0, y(s) + kh), p(s, o1, y(s) + kh), p(s, o1, y(s) - 0.05)] : [p(s, o0, y(s) + kh), p(s, o0, y(s) - 0.05), p(s, o1, y(s) - 0.05), p(s, o1, y(s) + kh)], [d[0] * k, 0, d[1] * k]); };
      const m = max(1, ceil(L / 0.5)); let from = a, was = open(a + 0.01); for (let k = 1; k <= m; k++) { const s = a + L * k / m, now = k < m ? open(s) : null; if (now !== was) { let e = s; if (k < m) { let u = s - L / m; for (let q = 0; q < 10; q++) { const v = (u + e) / 2; if (open(v) === was) u = v; else e = v; } } wall(from, e, !was); from = e; was = now; } } }
  }
  // its ends: a wall down into the ground (with a kerb over it, where asked)
  if (!dirt) for (const [s, k] of [[0, -1], [W.len, 1]]) { const i = k < 0 ? 0 : n - 2, d = D[i], y = pyrY(W, s), A = at(s, -(hw + kw), i), B = at(s, hw + kw, i), N = [d[0] * k, 0, d[1] * k], F = (v, N) => Q(k > 0 ? v : v.slice().reverse(), N);
    unpaint(mb); F([[A[0], y - dp, A[1]], [A[0], y, A[1]], [B[0], y, B[1]], [B[0], y - dp, B[1]]], N);
    if (W.ends) { const E = 0.7, m = 104; let from = null; const op = (o) => { const q = at(s, o, i); return covered(q[0] + c[0] + d[0] * k * 0.4, q[1] + c[1] + d[1] * k * 0.4); };
      for (let j = 0; j <= m; j++) { const o = -(hw + kw) + (2 * (hw + kw)) * j / m, shut = j < m && !op(o + (hw + kw) / m); if (shut && from === null) from = o; if (!shut && from !== null) { unpaint(mb, M.TRIM); const p = at(s, from, i), q = at(s, o, i), x = d[0] * k * E, z = d[1] * k * E, t = y + kh;
        const V = [[p[0], p[1]], [q[0], q[1]], [q[0] + x, q[1] + z], [p[0] + x, p[1] + z]], C = [(V[0][0] + V[2][0]) / 2, (V[0][1] + V[2][1]) / 2]; Q((k > 0 ? V : V.slice().reverse()).map((v) => [v[0], t, v[1]]), [0, 1, 0]);
        V.forEach((v, h) => { const w = V[(h + 1) % 4], N = [w[1] - v[1], 0, v[0] - w[0]], f = N[0] * ((v[0] + w[0]) / 2 - C[0]) + N[2] * ((v[1] + w[1]) / 2 - C[1]) > 0 ? 1 : -1, r = [[v[0], y - dp, v[1]], [v[0], t, v[1]], [w[0], t, w[1]], [w[0], y - dp, w[1]]]; Q(f > 0 ? r : r.reverse(), N.map((e) => e * f)); }); from = null; } } } }
  if (dirt) { paint2(mb, TIMBER); for (let s = 2.2; s < W.len - 1; s += lod ? 5.2 : 2.6) { const i = seg(s), d = D[i], y = pyrY(W, s), w = hw - 0.9 + 0.35 * sin(s * 7.3), q = 0.17, a = [-1, 1].map((k) => at(s, k * w + 0.3 * sin(s * 3.1), i)), e = [-1, 1].map((k) => at(s + 0.24 * sin(s * 5.7), k * w + 0.3 * sin(s * 3.1), i)); if (P.some((p) => abs(p[2] - s) < 1.2)) continue; rod(mb, [[a[0][0], y - 0.03, a[0][1], q], [e[1][0], y - 0.03, e[1][1], q]], lod ? 4 : 6); } }
  for (const s of W.posts || []) for (const sd of [-1, 1]) { const q = at(s, sd * (hw + 0.35), seg(s)), d = D[seg(s)]; mb.fr = [q[0], pyrY(W, s), q[1], d[0], -d[1], 1]; quayPost(mb, 0, 0, 0, lod ? 0 : 0.05); mb.fr = null; }
  return mb.build();
}
// the pyramid still being built: its white casing up to 26.7 m, stepped courses of great blocks over it, and an open top
// where more blocks lie on the sand of the fill. Its middle at the origin, on the ground at y = 0 (sizes from the kit's
// BldgLgPyramidConstruction_A, 2.4x). RISE_TOP: the top's blocks [x, z, half length (< 0: along z), level]
const MONO = 90; // ea on MARBLE: weathered stone in one piece, no courses drawn on it
const RISE_HALF = (y) => 101 - 0.8525 * y, RISE_LV = [42.6, 43.8, 47.8, 49.7, 55.4];
const RISE_TOP = [[-54.3, -41.1, -14.4, 0], [-37.2, -47.3, 14.4, 2], [-48.6, -37.2, -7.3, 2], [-38.6, -41.4, 7.3, 2], [-50.3, -23.7, 7.2, 0], [-44.2, -52.8, 7.2, 0], [-22.7, -52.8, 14.4, 0], [-36.2, -23.6, 7.2, 0], [-27.5, 45.1, -7.2, 1], [-8.3, 49.3, 14.4, 3], [-22.6, 55, 7.2, 1], [-14.7, 31.8, -14.4, 3], [-8.8, 19.1, -7.2, 3], [-5.3, 33.7, -7.2, 4], [-14.5, 15, 7.2, 1], [12, 29.5, 14.5, 4], [5.6, 36.8, 7.6, 4], [-1.1, 55, 14.4, 1], [13.3, 49.2, 7.2, 3], [23.3, 39.6, -7.2, 4], [6, 43.8, 14.4, 4], [8.7, 15.5, 14.4, 3], [20.5, 55, 7.2, 1], [28.5, -48.1, -7.2, 1], [24.8, 21.2, 7.2, 3], [34.3, -41, -14.4, 1], [19.6, 5.7, 14.4, 1], [19.6, 23.4, 14.4, 4], [37.6, 30.9, -7.2, 3], [37.6, 45.2, -7.2, 3], [27.7, 49.9, 7.2, 3], [30.2, 15.2, 7.2, 3], [44.4, -29.9, 7.2, 1], [44.4, -52.4, 7.2, 1], [44.2, -23.8, 7.4, 1], [44.3, -46.4, 7.4, 1], [34.8, 55, 7.2, 1], [43.7, 38.3, -14.4, 3], [30.9, 11.8, 14.4, 1], [42.4, 21.9, -7.2, 1], [39.1, 21, 7.2, 3], [48.3, 37.7, -14.4, 1], [48.3, 16.2, -7.2, 1], [49.2, 55, 7.2, 1], [54.2, 45, -7.2, 1], [54.5, -19.5, -7.2, 1], [54.4, -41, -14.5, 1]];
const RISE_SAND = [[18.5, 4.6, 33.9, 27.4, 25.7], [7.4, 44.2, -37.4, 17.4, 16.6], [5.8, -37.9, -40.1, 25.8, 23.3], [3.1, -11.1, -12.9, 30.3, 19.5], [9.7, 33.9, 31.5, 14.9, 23.7], [3.9, -17.5, 47.3, 6.5, 6.9], [4.2, 26.3, -18.1, 16.8, 16.8]]; // the sand's heaps over 43.2: height, x, z, their two spreads
const riseSand = (x, z) => mix(43.9, riseHeap(x, z), sstep(0, 9, max(abs(x - 1) - 11, z + 36))); // (level by the ramp's wheels)
const riseHeap = (x, z) => min(43.2 + max(0, 56.3 - max(abs(x), abs(z))) * 0.9, RISE_SAND.reduce((h, [a, cx, cz, rx, rz]) => h + a * exp(-(((x - cx) / rx) ** 2) - ((z - cz) / rz) ** 2), 43.2)); // (kept low toward the edge, behind the blocks)
function meshPyramidRise(lod) {
  const mb = new MB(1 << 15), { face } = kitTools(mb, lod), rng = RNG(2611), stone = () => { mb.mat = M.MARBLE; mb.eb = 0; mb.ea = MONO; };
  // a side of length 2h cut into lengths about those of `sizes`
  const cuts = (a, b, sizes) => { const o = [a]; for (;;) { const l = sizes[floor(rng() * sizes.length)], at = o[o.length - 1]; if (b - at < l + sizes[0] * 0.6) { o.push(b); return o; } o.push(at + l); } };
  stone(); { const a = RISE_HALF(-1) - 0.12, b = RISE_HALF(26) - 0.12; frustum(mb, 0, 0, a, a, b, b, -1, 26, false); } // behind the casing: its open joints
  const l = hypot(1, 0.8525), nh = 1 / l, ny = 0.8525 / l, R = 6, Y = (i) => [-0.5, 2.4, 7.7, 12.9, 18.1, 23.4, 26.7][i];
  for (const [ax, az] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const Q = (u, h, y) => (ax ? [ax * h, y, u] : [u, y, az * h]), P = (u, y, d) => Q(u, RISE_HALF(y) + d * nh, y + d * ny), out = Q(0, nh, ny);
    for (let i = 0; i < R; i++) {
      const y0 = Y(i) + 0.05, c = cuts(-1, 1, [7.5, 10.5, 13.5].map((s) => s / RISE_HALF(Y(i)))), last = i === R - 1;
      for (let k = 0; k + 1 < c.length; k++) {
        const end = !k || k + 2 === c.length, d = end ? 0.07 : 0.02 + 0.1 * rng(), y1 = Y(i + 1) + (last ? (end ? -0.1 : -0.45 * rng()) : -0.05), g = (t, y, e) => (abs(t) > 0.999 ? t * (RISE_HALF(y) + d * nh) : t * RISE_HALF(Y(i)) + e); /* (the corners meet on the arris) */
        const a0 = g(c[k], y0, 0.05), a1 = g(c[k], y1, 0.05), b0 = g(c[k + 1], y0, -0.05), b1 = g(c[k + 1], y1, -0.05); mb.mat = M.PLASTER; mb.eb = PAINT; mb.ea = WHITE * 51 + 15;
        const f = [P(a0, y0, d), P(b0, y0, d), P(b1, y1, d), P(a1, y1, d)]; face(f, out);
        if (last) { const q = RISE_HALF(26.7) - 1.2, t = (u) => max(-q, min(q, u)); face([f[3], f[2], Q(t(b1), q, f[2][1]), Q(t(a1), q, f[3][1])], [0, 1, 0]); }
        if (lod) continue; const e = [P(a0, y0, -0.13), P(b0, y0, -0.13), P(b1, y1, last ? -1 : -0.13), P(a1, y1, last ? -1 : -0.13)], side = Q(1, 0, 0);
        if (!last) face([f[3], f[2], e[2], e[3]], [0, 1, 0]); if (end) face([f[0], f[1], e[1], e[0]], [0, -1, 0]); if (abs(c[k]) < 0.999) face([f[0], f[3], e[3], e[0]], side.map((v) => -v)); if (abs(c[k + 1]) < 0.999) face([f[1], f[2], e[2], e[1]], side);
      }
    }
  }
  // the courses: a ring of blocks, half its outer width h, w deep
  stone(); const ring = (h, y0, y1, w, sizes, bv, jit) => { for (const s of [-1, 1]) for (const x of [0, 1]) { const e = x ? h - w : h, c = cuts(-e, e, sizes); for (let k = 0; k + 1 < c.length; k++) { const o = s * (h + (rng() - 0.5) * jit), i = s * (h - w), p = min(o, i), q = max(o, i), t = y1 + (rng() - 0.5) * jit * 0.5; if (x) mb.box(p, y0, c[k], q, t, c[k + 1], bv, false); else mb.box(c[k], y0, p, c[k + 1], t, q, bv, false); } } };
  const bv = lod ? 0 : 0.22, big = [7.2, 14.4, 28.8, 28.8];
  ring(102.1, -1.5, 1.4, 2.2, lod ? [7.2, 9.8] : [2.4, 4.9, 4.9], 0, 0.3);
  ring(77.9, 21.4, 27.2, 6, big, bv, 0.5); ring(75, 27, 30, 3, big, bv, 0.4); ring(72.2, 26.9, 32.7, 6, big, bv, 0.5); ring(67.3, 32.5, 38.3, 6, big, bv, 0.5); ring(62, 38.1, 44.1, 6, big, bv, 0.5);
  for (const [x, z, r, k] of RISE_TOP) { const u = r > 0 ? r : 3, v = r > 0 ? 3 : -r, y = RISE_LV[k]; mb.box(x - u, y - (k > 1 ? 0.1 : 1.5), z - v, x + u, y + 6, z + v, bv, k > 1); }
  // the fill's sand
  mb.mat = M.GROUND; mb.ea = mb.eb = 0; mb.ec = 128; const n = lod > 1 ? 10 : lod ? 16 : 30, g = 112.6 / n, V = [];
  for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) { const x = i * g - 56.3, z = j * g - 56.3; V.push(mb.v(x, riseSand(x, z), z, ...vnorm([riseSand(x - 1, z) - riseSand(x + 1, z), 2, riseSand(x, z - 1) - riseSand(x, z + 1)]))); }
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = j * (n + 1) + i; mb.quad(V[a], V[a + n + 1], V[a + n + 2], V[a + 1]); }
  mb.ec = 0; return mb.build();
}

// the works round it: four timber ramps, the decked one the blocks' way up (side 3), scaffolds on poles laid up the casing,
// and bamboo ladders. A side's frame is (u along it, d out from the middle, y); sides 0 +x, 1 -x, 2 +z, 3 -z
const WOOD = 50; // ea on PLASTER with eb SPHINX_STONE: bare timber, ec its tone
const RISE_AT = [(u, d, y) => [d, y, u], (u, d, y) => [-d, y, u], (u, d, y) => [u, y, d], (u, d, y) => [u, y, -d]];
const RISE_RAMPS = [[1, [-8.2, -0.6, 8], 61.1, 43.3, 150.3, -0.2], [2, [-9.5, -1.8, 6.8], 61.4, 43, 151.9, -0.5], [3, [-8.8, -0.3, 7.4], 60, 43.6, 150.9, 0.1], [0, [-6.7, 1.8, 9.5], 61.6, 43.1, 150.9, -0.4]]; // side, its three frames, the rail's two ends
const RISE_BRACE = [[80.9, 33.1, 75.3, 31.9], [90.5, 22.5, 80.6, 18.7], [90.7, 28.5, 80.4, 26.1], [101.2, 16.1, 90.9, 13.4], [101.2, 23, 90.8, 20.6], [101.3, 9.3, 90.7, 9.8], [111, 0.4, 101.7, 1.1], [111.1, 6, 101.7, 3.7], [111.2, 11.9, 101.7, 9.4], [112, 19, 101.7, 16.5], [120.8, 0.4, 111.5, 1.2], [120.8, 6.2, 111.3, 3.7], [121.6, 13.3, 111.3, 10.9], [131.5, 7.6, 121.2, 5.1], [141.5, 3.5, 131.2, 1], // the ties, then the braces
  [90.6, 15.4, 81, 26.4], [90.6, 22.1, 81, 33.1], [101.5, 9.1, 91, 19], [101.7, 4, 90.4, 13.9], [101.7, 16.2, 90.4, 26.2], [111.1, 6.1, 101.9, 15], [111.6, 0.2, 101.2, 9.3], [111.6, 13, 101.2, 22.1], [120.7, 0.5, 111.5, 9.3], [121.2, 7.3, 110.9, 16.5], [131, 0.1, 121.1, 3.8], [131.2, 1.5, 120.8, 10.7], [141.5, -0.5, 130.7, 8.1]];
// side, the poles [u, top], the decks [their joists' height, from, to, on the poles from..to]
const RISE_SCAF = [[2, [[-55.9, 38.8], [-37.4, 28.8], [-24, 30.4], [-18.2, 37.6]], [[23.1, -56.8, -16.4, 0, 3], [16.4, -57.3, -11.5, 0, 3]]], [2, [[41.4, 34], [53, 41.5], [63.2, 28.8], [71.8, 41.5]], [[26.7, 33.2, 73.6, 0, 3]]], [0, [[58.2, 28.8], [72.9, 24.8], [79.2, 24.1]], [[23.1, 51.9, 85.5, 0, 2]]],
  [3, [[12.1, 41.5], [20.7, 28.8], [30.9, 41.5], [42.5, 34]], [[26.7, 10.4, 50.8, 0, 3]]], [1, [[-72.7, 24.8], [-79, 24.1], [-58.1, 28.8]], [[23.1, -88.6, -51.7, 0, 2]]], [3, [[-80.1, 27.6], [-64.2, 28.8], [-48.3, 37.6], [-42.5, 30.4], [-29.1, 28.8], [-10.6, 38.8]], [[23.1, -88.6, -9.7, 0, 5], [16.4, -52, -9.2, 2, 5]]]];
const RISE_LADDERS = [[2, 45.35, 99.6, 85.3, 27.9], [2, -53.9, 99.5, 92, 27.6], [0, 68.25, 99.7, 86.9, 25.3], [3, 25.55, 99.5, 85.2, 27.9], [3, -55.65, 99.5, 87.7, 26], [1, -68.2, 99.6, 87.1, 25.5]]; // side, u, its foot's and its head's d, its height
function meshRiseWorks(lod) {
  const mb = new MB(1 << 15), { solid, face } = kitTools(mb, lod), rng = RNG(907); mb.mat = M.PLASTER; mb.eb = SPHINX_STONE; mb.ea = WOOD;
  const tone = (a, b) => { mb.ec = round(a + (b - a) * rng()); };
  // a timber from a to b ([d, y]) in the plane u of a side, w wide (along the side), h deep
  const beam = (S, u, a, b, w, h, skip = []) => { const l = hypot(b[0] - a[0], b[1] - a[1]), nd = -(b[1] - a[1]) / l * h / 2, ny = (b[0] - a[0]) / l * h / 2, end = (p) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([s, t]) => RISE_AT[S](u + s * w / 2, p[0] + nd * t, p[1] + ny * t)); solid(end(a), end(b), skip); };
  // planks side by side over a deck: rows across `d`, each in lengths along u
  const deck = (S, u0, u1, d0, d1, y0, y1, n, lens, th) => { const k = (y1 - y0) / (d1 - d0), g = (d1 - d0) / n; for (let i = 0; i < n; i++) { let u = u0 + (n > 40 ? 0 : 1.6 * (rng() - 0.5)); const e = u1 + (n > 40 ? 0 : 1.6 * (rng() - 0.5)), a = d0 + g * i + 0.02, b = a + g - 0.04; while (u < e - 0.1) { let v = min(e, u + lens[floor(rng() * lens.length)]); if (e - v < 3) v = e; const y = (rng() - 0.5) * 0.07, Y = (d) => y0 + k * (d - d0) + y, q = (h) => [[u, a], [v, a], [v, b], [u, b]].map(([s, d]) => RISE_AT[S](s, d, Y(d) - h)); tone(105, 255); solid(q(th), q(0), []); u = v; } } };
  const slab = (S, u0, u1, d0, d1, y0, y1, th) => { mb.ec = 175; const q = (h) => [[u0, d0, y0], [u1, d0, y0], [u1, d1, y1], [u0, d1, y1]].map(([u, d, y]) => RISE_AT[S](u, d, y - h)); solid(q(th), q(0), []); };
  for (const [S, us, d1, y1, d2, y2] of RISE_RAMPS) {
    const k = (y2 - y1) / (d2 - d1), Y = (d) => y1 + k * (d - d1), foot = (d) => (d < 101 ? (101 - d) / 0.8525 - 1.2 : -3);
    for (const u of us) {
      tone(90, 130); beam(S, u, [d1, y1], [d2, y2], 2.46, 1.36); tone(80, 120); beam(S, u, [102.1, -1.3], [68.2, Y(68.2) - 0.4], 2.44, 1.69, [0, 1]);
      for (const d of [75.2, 80.9, 90.6, 101.4, 111.3, 121.2, 131, 140.9, 145.8]) { tone(70, 130); beam(S, u, [d, foot(d)], [d, Y(d)], 1.68, 1.26, [0, 1]); }
      for (const d of [85.9, 95.6, 106.4, 115.9, 126.1, 136.2]) for (const s of lod > 1 ? [0] : [-0.4, 0.4]) { tone(70, 130); beam(S, u + s, [d, foot(d)], [d, Y(d)], lod > 1 ? 1.3 : 0.53, 1.01, [0, 1]); }
      if (lod < 2) for (const [a, b, c, e] of RISE_BRACE) { tone(100, 170); beam(S, u, [a, b], [c, e], 0.34, 0.35, [0, 1]); }
    }
    if (S === 3) { const a = 59.9, b = 151.4, h = (d) => 44.2 - 0.479 * (d - 60.2) + 0.25; if (lod) slab(S, -10.2, 9.8, a, b, h(a), h(b), 0.5); else deck(S, -10.2, 9.8, a, b, h(a), h(b), 153, [5, 10, 10], 0.48); }
  }
  for (const [S, poles, decks] of RISE_SCAF) {
    for (const [u, top] of poles) { const t = (y) => [RISE_HALF(y) + 1.05, y]; tone(80, 130); beam(S, u, [RISE_HALF(-1.2) + 0.9, -1.2], t(top), 1.3, 1.65, [0]); }
    for (const [j, u0, u1, p0, p1] of decks) {
      const H = RISE_HALF(j); for (let i = p0; i <= p1; i++) { const u = poles[i][0]; tone(80, 130); beam(S, u, [H + 1.5, j], [H + 8, j], 0.87, 0.8); beam(S, u, [H + 6.4, j - 6.3], [H + 6.4, j - 0.3], 1, 0.6, [1]); if (!lod) beam(S, u, [H + 6.65, j - 6.25], [H + 7.35, j - 6.25], 1.25, 0.6); /* (the chock at its foot) */ }
      const d0 = H + 0.8, y = j + 0.64; if (lod) slab(S, u0, u1, d0, d0 + 6.9, y, y, 0.22); else deck(S, u0, u1, d0, d0 + 6.9, y, y, 12, [10, 20, 20, 22], 0.22);
    }
  }
  for (const [S, u, d0, d1, y1] of RISE_LADDERS) { const n = 19; for (const s of [-0.8, 0.8]) { tone(170, 220); beam(S, u + s, [d0, 0.9], [d1, y1], 0.25, 0.25); } if (lod < 2) for (let i = 0; i < n; i++) { const t = (i + 0.5) / n, d = mix(d0, d1, t), y = mix(0.9, y1, t), q = (h) => [[u - 1.2, d - 0.09], [u + 1.2, d - 0.09], [u + 1.2, d + 0.09], [u - 1.2, d + 0.09]].map(([a, b]) => RISE_AT[S](a, b, y + h)); tone(170, 230); solid(q(-0.09), q(0.09), []); } }
  mb.ea = mb.eb = mb.ec = 0; return mb.build();
}

// the gear: two cranes worked by treadwheels, the two wheels that haul the sledges up the ramp, the sledges, and the blocks
// waiting in rows. A timber: its two ends, then its section across and up. RISE_CRANE: from the middle of the crane's foot
const RISE_CRANE = [[-5.4, 8.8, 0.5, 9.6, 17.6, 0.5, 0.6, 0.6], [3.6, -0.1, 0.5, 3.6, 14.1, 0.5, 0.59, 0.59], [-7.5, 9.3, 0.1, 5.2, 9.3, 0.1, 0.2, 0.47], [-2.6, 10.9, 0.1, 5.4, 10.9, 0.1, 0.2, 0.47], [-2.6, 10.9, -0.4, 5.4, 10.9, -0.4, 0.2, 0.47], [4.4, 7.5, 0.5, 5.5, 15.3, 0.5, 0.44, 0.36], [-0.6, 3.3, 0.5, -0.6, 11.2, 0.5, 0.6, 0.46], [-7.3, 2.2, 0.5, -7.3, 9.8, 0.5, 0.6, 0.6], [-2.9, 3.3, 0.5, -2.9, 9.8, 0.5, 0.6, 0.6], [2.9, 0.6, 0.5, 2.9, 7, 0.5, 0.6, 0.6], [4.3, 0.6, 0.5, 4.3, 7, 0.5, 0.6, 0.6], [2.9, 0.3, -2.3, 2.9, 0.3, 3.3, 0.6, 0.6], [4.3, 0.3, -2.2, 4.3, 0.3, 3.3, 0.6, 0.6], [5.6, 12.6, 0.1, 2.8, 15.8, 0.1, 0.2, 0.47], [5.6, 12.6, -0.2, 2.8, 15.8, -0.2, 0.2, 0.47], [-3.2, 7.9, -1.5, -3.2, 7.9, 2.4, 0.08, 0.49], [-2.5, 7.9, -1.5, -2.5, 7.9, 2.4, 0.08, 0.49], [-7.6, 7.9, -1.5, -7.6, 7.9, 2.5, 0.08, 0.49], [-7, 7.9, -1.5, -7, 7.9, 2.5, 0.08, 0.49], [3.9, 1.3, -1.5, 3.9, 1.3, 2.5, 0.08, 0.49], [4.6, 1.3, -1.5, 4.6, 1.3, 2.5, 0.08, 0.49], [2.6, 1.3, -1.5, 2.6, 1.3, 2.4, 0.08, 0.49], [3.2, 1.3, -1.5, 3.2, 1.3, 2.4, 0.08, 0.49], [-2.9, 6.6, 0.6, -2.9, 8.8, 2.8, 0.6, 0.61], [-7.3, 6.6, 0.6, -7.3, 8.8, 2.8, 0.6, 0.62], [2.9, 2.6, 0.6, 2.9, 0.4, 2.8, 0.6, 0.61], [4.3, 2.6, 0.6, 4.3, 0.4, 2.8, 0.6, 0.61], [4.3, 0.4, -1.9, 4.3, 2.5, 0.4, 0.6, 0.61], [-7.3, 8.8, -1.9, -7.3, 6.7, 0.4, 0.6, 0.61], [-2.9, 8.8, -1.9, -2.9, 6.7, 0.3, 0.6, 0.61], [2.9, 0.4, -1.9, 2.9, 2.5, 0.3, 0.6, 0.61], [-2.9, 8.9, -2.3, -2.9, 8.9, 0.1, 0.6, 0.6], [-7.3, 8.9, -2.2, -7.3, 8.9, 0.2, 0.6, 0.6], [-7.3, 8.9, 0.7, -7.3, 8.9, 3.1, 0.6, 0.6], [-2.9, 8.9, 0.7, -2.9, 8.9, 3.1, 0.6, 0.6], [2.5, 3.1, 0.2, 4.6, 3.1, 0.2, 0.08, 0.49], [2.5, 3.1, 0.8, 4.6, 3.1, 0.8, 0.08, 0.49], [2.5, 6.7, 0.2, 4.6, 6.7, 0.2, 0.08, 0.49], [2.5, 6.7, 0.8, 4.6, 6.7, 0.8, 0.08, 0.49], [-3.5, 4.7, -0.4, -3.5, 5.1, 0.4, 0.16, 0.27], [-6.7, 4, 1.6, -6.7, 4.7, 1.3, 0.16, 0.27], [-6.7, 3.1, -0.3, -6.7, 3.9, -0.7, 0.16, 0.27], [-3.5, 2.8, 0.6, -3.5, 3.1, 1.3, 0.16, 0.27], [-3.5, 3.1, -0.3, -3.5, 3.8, -0.7, 0.16, 0.27], [-6.7, 2.8, 0.6, -6.7, 3.1, 1.3, 0.16, 0.27], [-6.7, 4.7, -0.3, -6.7, 5.1, 0.4, 0.16, 0.27], [-3.5, 4, 1.6, -3.5, 4.8, 1.3, 0.16, 0.27]];
const RISE_ROPE = [[-1.6, 3.9, 0], [-1.55, 11.1, 0], [2.7, 16.2, 0], [9.2, 17.95, 0], [9.7, 17.4, 0], [9.75, 11.8, 0]]; // from the wheel's drum over the boom to the ring
// rows of blocks: their length's direction (1: along x), the row's place across, where each block's middle lies along it, section
const RISE_ROWS = [...[-115.6, -121.6, -127.5, -133, -137.9, -142.9].map((z, i) => [1, z, [-86.8, -77.6, -68.8, -59.2, -49.7, -40.8, -31.9].slice(i > 4 ? 1 : 0), i > 2 ? 2.5 : 4]), [1, -115.6, [32.4, 41.3, 50.2, 60.3, 69.2, 78.1], 4], [1, -121.6, [32.4, 41.1, 50.5, 60.3, 69.2, 78], 4], [1, -127.5, [51.2, 60, 68.9, 78.1], 4], [1, -132.3, [69.7, 78.6], 2.5], [1, -137.2, [78.6], 2.5], [1, -142.4, [78.7], 2.5],
  [0, 115.1, [-71.3, -62.5, -34.5, -25.6], 4], [0, 121, [-71.3, -62.6, -34.7, -25.6], 4], [0, 127, [-71.5, -62.6], 4], [0, 129.6, [-25.6], 4], [0, -111.9, [-76.3, -67.4, -58.5, -48.4, -39.5, -30.6, -21.4], 4], [0, -117.9, [-39.2, -30.5], 4]];
function meshRiseGear(lod) {
  const mb = new MB(1 << 15), { solid, face } = kitTools(mb, lod), rng = RNG(5150); let F = (p) => p; // (F: the piece's own frame, out to the pyramid's)
  const wood = (a, b) => { mb.mat = M.PLASTER; mb.eb = SPHINX_STONE; mb.ea = WOOD; mb.ec = round(a + (b - a) * rng()); }, rope = () => paint2(mb, REED), stone = () => { mb.mat = M.MARBLE; mb.eb = mb.ec = 0; mb.ea = MONO; };
  const beam = (a, b, w, h, skip = []) => { const x = vnorm([b[0] - a[0], b[1] - a[1], b[2] - a[2]]), s = vnorm(vcross(x, abs(x[1]) < 0.95 ? [0, 1, 0] : [1, 0, 0])), u = vcross(s, x), end = (p) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => F(p.map((v, k) => v + s[k] * i * w / 2 + u[k] * j * h / 2))); solid(end(a), end(b), skip); };
  const cord = (pts, w = 0.14) => { rope(); for (let i = 1; i < pts.length; i++) beam(pts[i - 1], pts[i], w, w, pts.length > 2 ? [0, 1] : []); };
  // a round block from a to b (along x or z), its radius q
  const disc = (a, b, q, keep) => { if (!keep) wood(60, 90); const k = lod ? 6 : 12, ax = abs(b[0] - a[0]) > 1e-3, pt = (p, t) => (ax ? [p[0], p[1] + q * sin(t), p[2] + q * cos(t)] : [p[0] + q * cos(t), p[1] + q * sin(t), p[2]]), dir = (v) => F(v).map((c, i) => c - F([0, 0, 0])[i]), ends = [a, b].map((p) => Array.from({ length: k }, (_, i) => F(pt(p, TAU * i / k)))), n = b.map((v, i) => v - a[i]);
    face(ends[0], dir(n.map((v) => -v))); face(ends[1], dir(n)); for (let i = 0; i < k; i++) { const j = (i + 1) % k, t = TAU * (i + 0.5) / k; face([ends[0][i], ends[0][j], ends[1][j], ends[1][i]], dir(ax ? [0, sin(t), cos(t)] : [cos(t), sin(t), 0])); } };
  // a treadwheel round (x, y, z), its axle along x: boards within two rims, spokes; its rope wound from r0 to r1 along the axle
  const wheel = (x, y, z, r0, r1) => {
    const n = lod > 1 ? 14 : lod ? 20 : 50, m = lod ? 12 : 25, at = (r, t, u) => [x + u, y + r * sin(t), z + r * cos(t)], quad = (P, t, s, u = 0) => face(P.map(F), F(at(s, t, u)).map((v, k) => v - F(at(0, t, 0))[k]));
    for (let i = 0; i < n; i++) { const a = TAU * i / n, b = TAU * (i + 1) / n, c = (a + b) / 2; wood(i % 2 ? 60 : 105, i % 2 ? 95 : 165); for (const [r, s] of [[3.84, 1], [3.7, -1]]) quad([at(r, a, -1.45), at(r, a, 1.45), at(r, b, 1.45), at(r, b, -1.45)], c, s); }
    for (const e of [-1, 1]) {
      for (let i = 0; i < m; i++) { const a = TAU * i / m, b = TAU * (i + 1) / m, c = (a + b) / 2; if (!lod || !(i % 3)) wood(70, 110); for (const [p, q, s, d] of [[[3.98, 1.2], [3.98, 1.5], 1, 0], [[3.52, 1.2], [3.52, 1.5], -1, 0], [[3.52, 1.5], [3.98, 1.5], 0, e], [[3.52, 1.2], [3.98, 1.2], 0, -e]]) quad([at(p[0], a, e * p[1]), at(q[0], a, e * q[1]), at(q[0], b, e * q[1]), at(p[0], b, e * p[1])], c, s, d); }
      for (let i = 0; i < 4; i++) { const t = i * PI / 2 + 0.35, o = 0.5, k = (r, w, u) => { const p = at(r, t, u); return [p[0], p[1] + w * cos(t), p[2] - w * sin(t)]; }; wood(80, 130); beam(k(-0.4, o, e * 1.56), k(3.85, o, e * 1.56), 0.24, 0.35); if (!lod) { const g = t + PI / 4, q = (r) => at(r, g, e * 1.53); beam(q(1.2), q(3.95), 0.13, 0.23); } }
    }
    if (r1 > r0) { rope(); const c = lod ? 1 : round((r1 - r0) / 0.24), w = (r1 - r0) / c, v = lod ? 14 : 24; for (let j = 0; j < c; j++) for (let i = 0; i < v; i++) { const a = TAU * i / v, b = TAU * (i + 1) / v, u = r0 + j * w; for (const [p, q, d] of [[u, u + w / 2, -0.4], [u + w / 2, u + w, 0.4]]) { const f = (s) => (abs(s - u - w / 2) < 1e-6 ? 4.02 : 3.9); quad([at(f(p), a, p), at(f(q), a, q), at(f(q), b, q), at(f(p), b, p)], (a + b) / 2, 1, d); } } }
    wood(70, 90); beam([x - 2.6, y, z], [x + 2.6, y, z], 0.4, 0.4);
  };
  // the cranes: the south-east one square to the pyramid, the other on the top blocks, turned and leaning a little
  for (const [o, X, Y, Z] of [[[40.3, 49.7, -43.6], [1, 0, 0], [0, 1, 0], [0, 0, 1]], [[4.4, 61.45, 33.56], [0.4902, -0.0438, -0.8705], [-0.0028, 0.9987, -0.0519], [0.8716, 0.0278, 0.4894]]]) {
    F = (p) => o.map((v, k) => v + X[k] * p[0] + Y[k] * p[1] + Z[k] * p[2]); const loaded = o[1] < 60;
    for (const [a, b, c, d, e, f, w, h] of RISE_CRANE) { const l = hypot(d - a, e - b, f - c); if (lod && (max(w, h) < 0.5 && l < 3 || min(w, h) < 0.1) || lod > 1 && l < 3) continue; wood(70, 125); beam([a, b, c], [d, e, f], w, h); }
    wheel(-5.1, 3.93, 0.49, 0, 0); wood(60, 80); beam([-7.6, 3.93, 0.49], [-1.9, 3.93, 0.49], 0.27, 0.27); rope(); disc([-2.5, 3.93, 0.49], [-0.9, 3.93, 0.49], 0.5, 1); // its axle and the rope's drum
    if (lod < 2) { // the rope over its pulleys, down to a ring and the tongs
      cord(RISE_ROPE); const ring = (y, r) => cord(Array.from({ length: lod ? 7 : 13 }, (_, i) => [9.75, y + r * cos(TAU * i / (lod ? 6 : 12)), r * sin(TAU * i / (lod ? 6 : 12))]), 0.1); ring(10.8, 0.9); if (!lod) ring(12, 0.32);
      for (const e of [-1, 1]) { cord([[9.75, 10.35, e * 2], [9.75, 7.5, -e * 3.8]], 0.18); cord([[9.75, 10.35, e * 2], [9.75, 10.75, e * 0.85]], 0.1); }
      for (const [x, y, z, q, w] of [[2.95, 15.67, -0.05, 0.72, 0.24], [9.35, 17.35, 0, 0.55, 0.3], [-1.3, 10.92, -0.1, 0.5, 0.36]]) disc([x, y, z - w / 2], [x, y, z + w / 2], q);
    }
    if (loaded) { stone(); const q = (y) => [[6.85, y, -3.75], [12.4, y, -3.75], [12.4, y, 3.5], [6.85, y, 3.5]].map(F); solid(q(2.05), q(7.55), []); } // a block on its way up
  }
  // the ramp's two wheels, each in its trestle, and their sledges on the way up
  F = (p) => p;
  for (const [x, z, r0, r1, sx, d, y] of [[-3.35, -41.25, -1.15, -0.2, -4.3, 127.75, 12.25], [5.8, -48.6, -1.2, 0.55, 6, 90.75, 29.85]]) {
    wheel(x, 48.56, z, r0, r1);
    for (const e of [-2.3, 2.35]) { const u = x + e; wood(70, 120); beam([u, 44.3, z - 5.4], [u, 44.3, z + 5.4], 0.6, 0.6); for (const s of [-1, 1]) beam([u, 44.4, z + s * 5.2], [u, 49, z + s * 0.2], 0.6, 0.6); beam([u, 44, z], [u, 51, z], 0.6, 0.6); if (!lod) for (const s of [-0.34, 0.34]) beam([u + s, 47.8, z - 1.95], [u + s, 47.8, z + 1.95], 0.08, 0.49); }
    const l = hypot(1, 0.474), cs = 1 / l, sn = 0.474 / l, S = (u, s, h) => [sx + u, y + s * sn + h * cs, -(d - s * cs + h * sn)]; // (on the slope: across, up it, off it)
    const p = [S(0, 6.6, 0.15), [sx, 45.1, -60], [x + (r0 + r1) / 2, 44.66, z]]; cord(p, 0.2); cord([S(0, 6.6, 0), S(2, 3.7, 0), S(2, -3.6, 0), S(-2, -3.6, 0), S(-2, 3.7, 0), S(0, 6.6, 0)], 0.18);
    stone(); { const q = (h) => [[-1.65, -3.05], [1.65, -3.05], [1.65, 3.05], [-1.65, 3.05]].map(([a, b]) => S(a, b, h)); solid(q(-0.3), q(2.85), []); }
    for (const h of [0, 2.45]) { wood(60, 110); for (const e of [-1.76, 1.76]) beam(S(e, -3.2, h), S(e, 3.2, h), 0.22, 0.64); for (const s of [-3.15, 3.15]) beam(S(-1.87, s, h), S(1.87, s, h), 0.42, 0.64); }
    if (!lod) for (const e of [-1.76, 1.76]) for (let i = 0; i < 4; i++) { const s = -3 + 1.7 * i; wood(80, 130); beam(S(e, s, 0), S(e, s, 2.4), 0.14, 0.27, [0, 1]); beam(S(e, s, 0), S(e, s + 1.6, 2.4), 0.14, 0.27, [0, 1]); if (i < 2) for (const t of [-3.1, 3.1]) beam(S((e > 0 ? 1 : -1) * (0.3 + 0.8 * i), t, 0), S((e > 0 ? 1 : -1) * (0.8 + 0.8 * i), t, 2.4), 0.29, 0.24, [0, 1]); }
  }
  stone(); for (const [k, c, L, s] of RISE_ROWS) for (const t of L) { const j = () => (rng() - 0.5) * 0.3, a = c + j(), b = t + j(), h = s / 2, top = (s < 3 ? 2.35 : 3.75) + j() * 0.4, u = k ? 3.6 : h, v = k ? h : 3.6, x = k ? b : a, z = k ? a : b; mb.box(x - u, -1, z - v, x + u, top, z + v, lod ? 0 : 0.16, false); }
  mb.ea = mb.eb = mb.ec = 0; return mb.build();
}

// the camp of the pyramid being built: two long mudbrick sheds under vaults, two red tents on their stays; then what lies
// about it (meshRiseGoods). Shed: its front left corner, the way its front runs; along it u, inward w
const MUD = 64, CLOTH = 36, // (ea on PLASTER with eb SPHINX_STONE, beside WOOD: sun-dried mud, its tone in ec; woven cloth, red or, with ec over 128, undyed)
  RISE_SHEDS = [[-81.67, 139.23, 0.013], [-140.69, 22.5, 1.518]], RISE_DOORS = [6.35, 16.45, 26.45, 36.45, 46.55, 57.15];
// a tent: its mast's foot and head, each stay from the cloth's tip down to its stake; the cloth's edge between two tips dips in to `r`, at height `y`
const RISE_TENTS = [[127.4, 131.3, 12.3, 9.2, 5.6, [[142.5, 3.3, 130, 153.5, 130.1], [135.8, 5.6, 138.4, 146.1, 146.3], [128.2, 3.5, 146.8, 128.5, 156.8], [120.3, 5.5, 139.8, 112.4, 150], [111.2, 2.9, 132.4, 99.5, 132.3], [119.1, 5.5, 124.4, 108.6, 116.2], [125.9, 3, 115.7, 125, 102.4], [134.5, 5.6, 122.9, 142.6, 112.4]]],
  [74.9, 130.7, 8.3, 6.4, 3.85, [[85.2, 2.1, 127.5, 94.3, 124.6], [81.6, 3.8, 134.3, 89.7, 138.2], [77.9, 2.2, 140.6, 79.7, 148], [71.4, 3.9, 137.3, 67.5, 145.3], [64.6, 2.4, 133.4, 58, 134.7], [68.2, 3.8, 127.1, 60.3, 123.2], [71.9, 2, 120, 69.9, 112.5], [78.4, 3.8, 124.1, 82.4, 115.9]]]];
const campTools = (mb, lod, rng) => {
  const T = { ...kitTools(mb, lod), F: (p) => p }, { solid } = T, tone = (a, b) => { mb.ec = round(a + (b - a) * rng()); };
  T.wood = (a, b) => { mb.mat = M.PLASTER; mb.eb = SPHINX_STONE; mb.ea = WOOD; tone(a, b); }; T.mud = (a, b = a) => { mb.mat = M.PLASTER; mb.eb = SPHINX_STONE; mb.ea = MUD; tone(a, b); }; T.cloth = (k) => { mb.mat = M.PLASTER; mb.eb = SPHINX_STONE; mb.ea = CLOTH; mb.ec = k === MADDER ? 60 : 200; };
  T.box = (x0, y0, z0, x1, y1, z1, skip = [0]) => { const q = (y) => [[x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1]].map((p) => T.F(p)); solid(q(y0), q(y1), skip); };
  T.beam = (a, b, w, h, skip = []) => { const x = vnorm([b[0] - a[0], b[1] - a[1], b[2] - a[2]]), s = vnorm(vcross(x, abs(x[1]) < 0.95 ? [0, 1, 0] : [1, 0, 0])), u = vcross(s, x), end = (p) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => T.F(p.map((v, k) => v + s[k] * i * w / 2 + u[k] * j * h / 2))); solid(end(a), end(b), skip); };
  T.at = (x, y, z, a) => { const c = cos(a), s = sin(a); T.F = (p) => [x + p[0] * c - p[2] * s, y + p[1], z + p[0] * s + p[2] * c]; }; // (its own x along the angle a)
  return T;
};
function meshRiseCamp(lod) {
  const mb = new MB(1 << 15), rng = RNG(6161), T = campTools(mb, lod, rng), { face, box, beam, wood, mud, cloth } = T, plain = () => { unpaint(mb, M.PLASTER); mb.ec = 0; };
  for (const [ox, oz, a] of RISE_SHEDS) {
    const c = cos(a), s = sin(a), L = 60.9, D = 25.8, bay = L / 6, n = lod > 1 ? 4 : lod ? 6 : 10, P = (u, y, w) => [ox + u * c + w * s, y, oz + u * s - w * c], dir = (u, y, w) => [u * c + w * s, y, u * s - w * c]; T.F = (p) => P(...p);
    const rect = (p, q, r, t, d) => face([P(...p), P(...q), P(...r), P(...t)], dir(...d)), H = 6.8, dw = 1.3, top = 5.38, foot = (u) => 1.75 + 0.16 * sin(u * 1.1) + 0.1 * sin(u * 2.7 + 1);
    // walls: the front in stretches between its doors, their reveals and the dark within
    let u0 = 0; for (const d of [...RISE_DOORS, L + dw]) {
      const e = d - dw; plain(); rect([u0, -0.6, 0], [e, -0.6, 0], [e, H, 0], [u0, H, 0], [0, 0, -1]);
      if (d < L) { rect([e, top, 0], [d + dw, top, 0], [d + dw, H, 0], [e, H, 0], [0, 0, -1]); for (const k of [-1, 1]) rect([d + k * dw, -0.6, 0], [d + k * dw, -0.6, 1.1], [d + k * dw, top, 1.1], [d + k * dw, top, 0], [-k, 0, 0]); rect([e, top, 0], [d + dw, top, 0], [d + dw, top, 1.1], [e, top, 1.1], [0, -1, 0]); paint(mb, BLACK); rect([e, -0.6, 1.1], [d + dw, -0.6, 1.1], [d + dw, top, 1.1], [e, top, 1.1], [0, 0, -1]);
        cloth(MADDER); const k = lod > 1 ? 2 : lod ? 8 : 20, f = (t) => 0.4 + 0.13 * sin(t * TAU * 3.5 + d) + 0.05 * sin(t * TAU * 6), hd = (t) => 5.3 - 0.55 * abs(sin(t * TAU)) ** 0.7; let p0, q0; // (the curtain hangs from three rings)
        for (let i = 0; i <= k; i++) { const t = i / k, x = e + 0.02 + (2 * dw - 0.04) * t, g = (f(t + 0.01) - f(t - 0.01)) / 0.02 / 2.6, N = dir(...vnorm([g, 0, -1])), p = mb.v(...P(x, 0.1, f(t)), ...N), q = mb.v(...P(x, lod > 1 ? 5 : hd(t), f(t)), ...N); if (i) mb.quad(p0, q0, q, p); p0 = p; q0 = q; }
        if (!lod) { wood(70, 110); beam([e - 0.3, top + 0.05, 0.05], [d + dw + 0.3, top + 0.05, 0.05], 0.18, 0.2); }
      }
      // the footing before it, its top uneven
      mud(150, 175); const b = min(e, L + 0.15), a0 = u0 ? u0 : -0.15, m = lod ? 1 : max(1, round((b - a0) / 1.6)); for (let i = 0; i < m; i++) { const x = mix(a0, b, i / m), y = mix(a0, b, (i + 1) / m), ya = foot(x), yb = foot(y); face([P(x, -0.6, -0.16), P(y, -0.6, -0.16), P(y, yb, -0.16), P(x, ya, -0.16)], dir(0, 0, -1)); face([P(x, ya, -0.16), P(y, yb, -0.16), P(y, yb + 0.1, 0), P(x, ya + 0.1, 0)], dir(0, 1, -0.3)); }
      if (d < L) face([P(b, -0.6, -0.16), P(b, foot(b), -0.16), P(b, foot(b) + 0.1, 0), P(b, -0.6, 0)], dir(1, 0, 0)); if (u0) face([P(a0, -0.6, -0.16), P(a0, foot(a0), -0.16), P(a0, foot(a0) + 0.1, 0), P(a0, -0.6, 0)], dir(-1, 0, 0));
      u0 = d + dw;
    }
    plain(); rect([0, -0.6, D], [L, -0.6, D], [L, H, D], [0, H, D], [0, 0, 1]);
    for (const [x, k] of [[0, -1], [L, 1]]) {
      plain(); rect([x, -0.6, 0], [x, -0.6, D], [x, H, D], [x, H, 0], [k, 0, 0]); mud(150, 175); const m = lod ? 1 : 12, X = x + k * 0.15;
      for (let i = 0; i < m; i++) { const w = mix(-0.15, D, i / m), v = mix(-0.15, D, (i + 1) / m), ya = foot(w + x), yb = foot(v + x); face([P(X, -0.6, w), P(X, -0.6, v), P(X, yb, v), P(X, ya, w)], dir(k, 0, 0)); face([P(X, ya, w), P(X, yb, v), P(x, yb + 0.1, v), P(x, ya + 0.1, w)], dir(k, 3, 0)); }
      mud(105, 125); for (const [p, q] of [[0, 1.4], [5.3, 7.3], [16.8, 18.7], [24.4, D]]) box(min(x, X) - (k < 0 ? 0 : 0.02), 1.6, p, max(x, X) + (k < 0 ? 0.02 : 0), H, q, [0, 1, k < 0 ? 3 : 5]);
    }
    mud(115); box(-0.17, 6.8, -0.17, L + 0.17, 7.41, D + 0.17, [1]); rect([-0.17, 7.41, -0.17], [L + 0.17, 7.41, -0.17], [L + 0.17, 7.41, D + 0.17], [-0.17, 7.41, D + 0.17], [0, 1, 0]);
    // the vaults, side by side, a raised band round each at the piers
    const arc = (t, h) => 8.45 + h + 1.55 * (1 - abs(t) ** 2.4);
    for (let i = 0; i < 6; i++) {
      const m = (i + 0.5) * bay, x = (t) => m + t * bay / 2, tilt = 0.05 * (rng() - 0.5), Y = (t, w, h) => arc(t, h) + tilt * (w / D - 0.5) * 6, nrm = (t) => dir(...vnorm([1.55 * 2.4 * abs(t) ** 1.4 * (t < 0 ? -1 : 1), bay / 2, 0]));
      const strip = (w0, w1, h) => { let p0, q0; for (let j = 0; j <= n; j++) { const t = -1 + 2 * j / n, N = nrm(t), p = mb.v(...P(x(t), Y(t, w0, h), w0), ...N), q = mb.v(...P(x(t), Y(t, w1, h), w1), ...N); if (j) mb.quad(p0, p, q, q0); p0 = p; q0 = q; } };
      mud(175, 200); strip(0, D, 0); for (const [w, k] of [[0, -1], [D, 1]]) { const fan = [P(x(-1), 7.41, w), P(x(1), 7.41, w)]; for (let j = n; j >= 0; j--) { const t = -1 + 2 * j / n; fan.push(P(x(t), Y(t, w, 0), w)); } mud(120, 140); face(fan, dir(0, 0, k)); }
      if (lod < 2) for (const [w0, w1] of [[-0.12, 1.3], [5.3, 7.3], [16.8, 18.7], [24.5, D + 0.12]]) { mud(140, 155); strip(w0, w1, 0.26); for (const [w, k] of [[w0, -1], [w1, 1]]) for (let j = 0; j < n; j++) { const t = -1 + 2 * j / n, v = t + 2 / n; face([P(x(t), Y(t, w, -0.4), w), P(x(v), Y(v, w, -0.4), w), P(x(v), Y(v, w, 0.26), w), P(x(t), Y(t, w, 0.26), w)], dir(0, 0, k)); } if (i % 5 === 0) { const t = i ? 1 : -1; face([P(x(t), 8.2, w0), P(x(t), 8.2, w1), P(x(t), Y(t, w1, 0.26), w1), P(x(t), Y(t, w0, 0.26), w0)], dir(t, 0, 0)); } }
      mud(150, 170); { const b = [5.3, 15.7, 25.7, 35.6, 45.5, 55.3][i], q = (y, o) => [[b - 1.43, y, D], [b + 1.43, y, D], [b + 1.43, y, D + o], [b - 1.43, y, D + o]].map((p) => P(...p)); T.solid(q(-0.6, 1.65), q(9.45, 0.85), [0, 2]); } // (a buttress behind)
    }
    for (const [x, w, k] of [[0, 0, -1], [L, 0, 1]]) { mud(175); rect([x, 7.41, 0], [x, 7.41, D], [x, 8.45, D], [x, 8.45, 0], [k, 0, 0]); }
    if (lod < 2) for (const x of [1.1, 5, 9.8, 14.7, 19, 23.8, 29.2, 34.3, 39.3, 44.2, 48.5, 54.3, 59.3]) { wood(70, 110); box(x - 0.32, 6.02, -0.6, x + 0.32, 6.65, 0, [4]); } // the beams' ends
  }
  T.F = (p) => p;
  for (const [x, z, top, r, y, stays] of RISE_TENTS) {
    const pr = [[0, 12.3], [0.6, 12.3], [1.9, 10.7], [3.1, 9.3], [4.4, 8.2], [5.6, 7.35], [6.9, 6.65], [8.1, 6.1], [10, 5.2], [13, 3.8], [16, 3.1], [99, 3]], k0 = top / 12.3, nr = lod > 1 ? 3 : lod ? 5 : 7, ns = lod > 1 ? 2 : lod ? 4 : 6, G = (d) => { d /= k0; let i = 0; while (d > pr[i + 1][0]) i++; return k0 * mix(pr[i][1], pr[i + 1][1], (d - pr[i][0]) / (pr[i + 1][0] - pr[i][0])); }, r0 = 0.055 * top, rim = [];
    for (let i = 0; i < 8; i++) { const A = stays[i], B = stays[(i + 1) % 8], a = atan2(A[2] - z, A[0] - x); let b = atan2(B[2] - z, B[0] - x); if (b < a) b += TAU; const m = (a + b) / 2, C = [x + r * cos(m), y, z + r * sin(m)].map((v, k) => 2 * v - (A[k] + B[k]) / 2); for (let j = 0; j < ns; j++) { const t = j / ns; rim.push([0, 1, 2].map((k) => (1 - t) ** 2 * A[k] + 2 * t * (1 - t) * C[k] + t * t * B[k])); } }
    const N = rim.length, V = (i, j) => { const e = rim[(i + N) % N], t = j / nr, l = hypot(e[0] - x, e[2] - z), d = r0 + (l - r0) * t, q = d / l; return [x + (e[0] - x) * q, G(d) + (e[1] - G(l)) * t * t, z + (e[2] - z) * q]; };
    cloth(MADDER); for (const sd of [1, -1]) { const id = []; for (let i = 0; i < N; i++) for (let j = 0; j <= nr; j++) { const d = (p, q) => p.map((v, k) => v - q[k]), n = vnorm(vcross(d(V(i + 1, j), V(i - 1, j)), d(V(i, min(nr, j + 1)), V(i, max(0, j - 1))))), k = (n[1] < 0 ? -1 : 1) * sd, p = V(i, j); id.push(mb.v(p[0], p[1], p[2], n[0] * k, n[1] * k, n[2] * k)); }
      for (let i = 0; i < N; i++) for (let j = 0; j < nr; j++) { const a = i * (nr + 1) + j, b = ((i + 1) % N) * (nr + 1) + j; if (sd > 0) mb.quad(a + id[0], b + id[0], b + 1 + id[0], a + 1 + id[0]); else mb.quad(a + id[0], a + 1 + id[0], b + 1 + id[0], b + id[0]); } }
    wood(70, 100); beam([x, -0.2, z], [x, top, z], 0.05 * top, 0.05 * top, [0]); cloth(MADDER); mb.lathe([[r0 * 1.04, top - 0.06], [r0 * 0.96, top + 0.08], [0, top + 0.1]], { seg: 12, cx: x, cz: z, crease: 30 }); wood(70, 100); if (lod < 2) beam([x + 0.1, -0.2, z + 0.5], [x + 0.1, 2.45, z + 0.5], 0.5, 0.42, [0]);
    for (const [a, b, c, d, e] of stays) { cloth(REED); beam([a, b, c], [d, 0.2, e], lod ? 0.12 : 0.09, lod ? 0.12 : 0.09, [1]); wood(60, 90); const k = hypot(d - x, e - z); if (lod < 2) beam([d, -0.3, e], [d + 0.3 * (d - x) / k, 0.85, e + 0.3 * (e - z) / k], 0.36, 0.36, [0]); }
  }
  mb.ea = mb.eb = mb.ec = 0; return mb.build();
}
// what lies about the camp and the works. Crates [kind, x, its foot, z, turn]: small, middling, large
const RISE_CRATES = [[2, -52.7, 48.53, -32, 1.57], [2, 58.9, 44.19, -48.6, 1.57], [1, 58.9, 46.06, -48.9, 2.97], [1, 59.1, 44.15, -53.5, 2.97], [0, 145.9, 0, 18.5, 2.48], [0, 147.7, 0, 18.7, 2.02], [0, 145.4, 0, 15.8, 0.28], [0, 145, 0, 17, 0.28], [0, 145.2, 1.13, 16.3, 1.33], [0, 144.9, 0, 13, 1.68], [0, 146.2, 0, 13.2, 1.68], [0, 147.4, 0, 16.4, 1.68], [0, 145.7, 1.13, 13.7, 3.07], [1, 149.2, 0, 16.5, 2.02], [0, 73.5, 0, 131.3, 0.98], [0, 73.8, 0, 129.5, 0.56], [0, 74.5, 0, 128.5, 0.56], [0, 73.4, 1.13, 129.1, 1.95], [0, 74.7, 1.13, 129.1, 1.95], [0, 71.8, 0, 132.1, 1.95], [0, 70.7, 0, 131.6, 1.95], [0, 71.5, 0, 129.7, 0.21], [0, 71.2, 1.13, 131.8, 3], [1, 71.7, 0, 127.8, 0.56], [0, 14, 0, 108, 0.63], [0, 13.2, 0, 109, 0.63], [0, 14.4, 0, 106.3, 1.08], [0, 14.3, 1.13, 108.5, 2.02], [0, 16.1, 0, 105.7, 2.02], [0, 17.2, 0, 106.3, 2.02], [0, 13, 1.13, 108.4, 2.02], [0, 20, 0, 106.3, 0.28], [0, 19.6, 0, 107.5, 0.28], [0, 16.2, 0, 108.1, 0.28], [0, 20.4, 1.13, 106.6, 1.68], [0, 19.2, 1.13, 107, 1.68], [0, 16.8, 1.13, 106, 3.07], [1, 15.9, 0, 110, 0.63], [0, -111, 0, 78.7, 1.78], [0, -109.8, 0, 79.1, 1.78], [0, -110.5, 1.13, 78.3, 0.03], [0, -110, 1.13, 79.5, 0.03], [1, -110.7, 0, 81.6, 1.78], [0, -140.5, 0, -15.8, 2.55], [2, -141, 0, -11.4, 0.28], [0, -21.4, 0.21, -149.2, 0.94], [1, -22.4, 0.19, -148.2, 2.44], [0, 24, 0, -137.6, 2.72], [2, 26.1, 0, -136.1, 1.92], [2, -17.7, 49.77, 53.3, 0], [1, -12.9, 49.74, 53.5, 1.4], [1, -17.4, 51.65, 53.4, 1.4], [2, -25.8, 48.53, -51.4, 0], [1, -29.1, 48.5, -51.3, 2.44], [0, -119.1, 0.25, 96.8, 2.09], [2, 23, 44.04, -46.1, 1.57]];
const RISE_CRATE = [[0.88, 1.12, 0.55], [0.78, 1.88, 0.9], [1.55, 1.88, 0.92]]; // half length, height, half width
// pots [kind, x, foot, z]: jug, wide jar, small jug, vase, urn, one tied with cloth, pan on its feet, painted barrel, round pot
const RISE_POTS = [[0, -141.5, 0, 22.1], [0, 72.3, 0, 141.5], [0, 75.8, 0, 130.1], [0, 132.7, 0, 133], [0, 119.7, 0, 133.9], [0, 124.3, 0, 125.7], [0, 136.7, 0, 119.3], [0, 81.8, 0, 127.3], [0, 75.4, 0, 135.1], [0, -134.5, 0, 83.8], [1, -78.7, 0, 140.5], [1, -117, 0, 20.2], [1, -19.9, 0, 137.3], [2, -81.3, 0, 140.4], [2, 124.4, 0, 132.7], [2, 133.7, 0, 133.4], [2, 120.5, 0, 134.5], [2, 129.7, 0, 137.2], [2, -124.1, 0, 90], [2, 134.5, 0, 119.9], [2, 131, 0, 112], [2, 79.6, 0, 127.9], [2, 75.9, 0, 136.1], [2, 76.7, 0, 138.2], [3, -139, 0, 77.3], [3, -140.7, 0, 41.1], [4, -140.9, 0, 42.2], [5, 68.2, 0, 135.4], [5, 69.3, 0, 136.4], [5, 127.6, 0, 129.8], [5, -132.9, 0, 83.9], [6, 113, -0.2, 134.2], [6, 112.4, 0, 137.5], [6, 82.8, 0, 137.2], [6, 70.8, 0, 140.1], [9, 121.6, 0, 129.7], [6, 88.7, -0.2, 129.4], [6, -119.1, 1.2, 96.2], [7, 123.3, 0, 135.1], [7, 129, 0, 133.4], [7, 130.5, 0, 113.3], [7, 75.6, 0, 121.3], [7, 77.6, 0, 132.1], [8, -82.3, 0, 116.1], [0, 76.4, 0, 132.7]];
const RISE_POT = [[[0, 0], [0.33, 0], [0.48, 0.3], [0.54, 0.65], [0.52, 0.9], [0.28, 1.19], [0.16, 1.32], [0.23, 1.49], [0, 1.4]], [[0, 0], [0.48, 0], [0.71, 0.41], [0.88, 1.02], [0.99, 1.55], [0.93, 1.85], [0.8, 1.92], [0.9, 2.04], [0.74, 1.98], [0.76, 1.6], [0, 1.5]], [[0, 0], [0.12, 0], [0.12, 0.08], [0.3, 0.33], [0.3, 0.5], [0.14, 0.78], [0.17, 0.95], [0, 0.9]], [[0, 0], [0.33, 0], [0.54, 0.3], [0.54, 0.56], [0.32, 0.9], [0.16, 1.26], [0.16, 1.45], [0.27, 1.8], [0, 1.6]],
  [[0, 0], [0.31, 0], [0.56, 0.3], [0.63, 0.6], [0.58, 1], [0.4, 1.25], [0.46, 1.51], [0, 1.4]], [[0, 0], [0.5, 0], [0.57, 0.35], [0.57, 0.6], [0.5, 0.78]], [[0, 0.2], [0.24, 0.2], [0.42, 0.29], [0.49, 0.46], [0.52, 0.58], [0.3, 0.66], [0, 0.68]], [[0.5, 0.2], [0.56, 0.54], [0.5, 0.87]], [[0, 0], [0.3, 0], [0.55, 0.3], [0.62, 0.65], [0.5, 0.95], [0.27, 1.17], [0, 1.1]], [[0, 0.02], [0.28, 0.02], [0.38, 0.14], [0.3, 0.07], [0, 0.07]]];
const RISE_SACKS = [[24.9, 45.3, -42.6], [22.9, 44.7, -43.9], [-82.1, 0, 117.7], [60.4, 27.2, 75.2], [59, 27.2, 75.4], [-52.2, 48.4, -42.2], [-52.4, 48.4, -43.6], [57.8, 44.2, 42.4], [58, 44.2, 43.8]]; // standing, tied at the neck
const RISE_BAGS = [[0, -136.5, 0.46, 20.9, 1.13, 0.36, 0.8, 2.88], [0, -135.8, 0.64, 21.3, 0.99, 0.34, 0.79, -1.6], [0, -134.4, 0.47, 85.8, 1.07, 0.33, 0.76, 2.48], [0, -134.2, 0.29, 86.4, 1.08, 0.25, 0.79, 1.76], [0, 123.9, 0.24, 128.3, 0.56, 0.26, 0.48, 1.99], [0, 123.2, 0.16, 128, 0.76, 0.16, 0.76, 1.45], [0, 120.7, 0.24, 133.6, 0.56, 0.26, 0.48, -0.02], [0, 120.7, 0.16, 132.8, 0.76, 0.16, 0.76, -0.56], [0, -83.2, 0.32, 119, 1.2, 0.28, 0.89, -2.45], [1, -112.9, 0.54, 82.5, 0.96, 0.3, 0.59, 2.82], [1, -19.6, 0.54, 139.4, 0.96, 0.3, 0.59, -2.15], [1, -19.8, 0.54, 135.6, 0.96, 0.3, 0.59, -1.89], [1, -136.3, 0.54, 84.9, 0.96, 0.3, 0.59, -2.15], [1, -47.6, 0.54, 140.7, 0.96, 0.3, 0.59, -3.02], [1, -113, 0.27, 82.6, 1.01, 0.27, 0.59, 2.86], [1, -19.7, 0.27, 139.3, 1.01, 0.27, 0.59, -2.12], [1, -19.7, 0.27, 135.7, 1.01, 0.27, 0.59, -1.86], [1, -136.4, 0.27, 84.8, 1.01, 0.27, 0.59, -2.12], [1, -47.5, 0.27, 140.8, 1.01, 0.27, 0.59, -2.99], [1, -19.4, 0.57, 138.8, 0.88, 0.3, 0.5, 2.68], [1, -136.1, 0.57, 84.2, 0.88, 0.3, 0.5, 2.68], [1, -20.3, 0.57, 139.9, 0.82, 0.34, 0.49, 2.64], [1, -136.9, 0.57, 85.4, 0.82, 0.34, 0.49, 2.64]]; // lying: red cloth or plain, its middle, half its length, height, width, its turn
const RISE_RUGS = [[0, 125.1, 126.5, 2.3, 1.3, -2.17], [0, 129.7, 135.2, 2.3, 1.3, 1.76], [0, 122.2, 130.2, 5.1, 2.9, 1.64], [1, 133.7, 135.8, 3.25, 3, -2.37], [1, 132.8, 114, 3.25, 3, -2.37], [1, 77.9, 122, 3.25, 3, -2.37], [1, -125.4, 91.2, 2.3, 1.3, 2.84], [1, -146.1, -28.7, 2.3, 1.3, 2.36], [1, -143.9, -26.8, 2.3, 1.3, 1.93], [1, 134.8, 118.1, 2.3, 1.3, 2.23], [1, 79.9, 126.1, 2.3, 1.3, 2.23], [1, 78.8, 133.4, 2.3, 1.3, 2.36], [1, 76.6, 136.6, 2.3, 1.3, 2.01]]; // red or plain, its middle, half its length and width, its turn
const RISE_STACKS = [[152.8, 16.6, 24, 0.35], [15.2, 113.4, 24, 2.09], [-145.2, -16, 60, 2.44], [-142.3, -18.5, 60, 2.44], [-107.2, -94.5, 60, 1.4], [-106.5, -90.8, 60, 1.4], [-108.2, -98.9, 44, 1.4], [-21.4, -109.4, 60, 1.83], [-22.3, -105.7, 60, 1.83], [-18, -107.3, 60, 2.27], [-15.6, -110.2, 60, 2.27], [-12.9, -113.9, 44, 2.27]]; // stacks of boards: the middle, how many, the way they lie
const RISE_FIRES = [[126.3, 136.4, -0.87], [-90.9, 136.9, -0.87], [89.6, 121.1, -0.87], [103.3, 121.5, -0.87], [108.1, 141.5, -2.42], [99.7, 141, 2.38], [88.4, 144.6, -0.87], [89.5, 131.7, -2.07], [-122.8, 93.8, -0.87]]; // tripods over a ring of stones: the first leg's way
const RISE_PALLETS = [[-76.34, 0.25, 108.94, -0.94, 0.02, 0.34, 0.67, 0.35, 1.84], [-75.81, 0.07, 109.96, -0.94, 0.02, 0.34, 0.68, 0.01, 1.87], [-140.09, 0.25, 20.37, -0.96, -0.02, -0.26, 0.51, 0.35, -1.89], [-139.94, 0.07, 19.24, -0.97, -0.02, -0.26, 0.51, 0.01, -1.92], [-16.72, 0.25, -117.55, -0.94, 0.02, 0.34, 0.67, 0.35, 1.84], [-16.2, 0.07, -116.53, -0.94, 0.02, 0.34, 0.68, 0.01, 1.87], [149.42, 0.78, 14.8, -0.89, 0.01, -0.46, -0.63, 1.41, 1.25], [70.04, 0.78, 127.47, -0.54, 0.01, 0.84, 1.19, 1.41, 0.74], [17.5, 0.78, 110.41, -0.61, -0.01, 0.79, -1.12, 1.41, -0.84], [-110.43, 0.78, 83.26, -0.98, -0.01, -0.22, 0.29, 1.41, -1.37], [-144.49, 0.07, -12.18, -0.62, -0.02, 0.78, -1.56, 0.01, -1.24], [-21.87, 0.07, -148.62, -0.78, -0.02, 0.63, -1.25, 0.01, -1.55], [27.13, 0.07, -139.5, -0.72, -0.02, -0.69, 1.37, 0.01, -1.44], [-147.03, 0.07, -28.78, -0.97, -0.02, -0.26, 0.51, 0.01, -1.92]]; // hand-barrows: the middle, the way of their poles, from one pole to the other
const RISE_LADDERS2 = [[20.4, 47.4, -28, 29.2, 49.28, -28.76], [53.7, 43.2, 33.2, 53.7, 50.6, 38.4], [-13.7, 54.9, 32.5, -7.9, 61.8, 32.5], [-48.5, 48.3, -25.4, -48.5, 55.2, -31.2], [-8.2, 48.9, 7.2, -8.2, 56.3, 12.4]];
function meshRiseGoods(lod) {
  const mb = new MB(1 << 15), rng = RNG(3377), T = campTools(mb, lod, rng), { face, box, beam, wood, mud, cloth, at } = T, sg = lod > 1 ? 5 : lod ? 7 : 12;
  for (const [k, x, y, z, a] of RISE_CRATES) { const [l, h, w] = RISE_CRATE[k], e = lod ? 0 : 0.05; at(x, y, z, a); wood(45, 95); box(-l + e, e * 2, -w + e, l - e, h - e, w - e); if (!lod) { wood(80, 120); const b = 0.09; for (const s of [-1, 1]) { for (const t of [-1, 1]) box(s * l - (s > 0 ? b * 1.6 : 0), 0, t * w - (t > 0 ? b * 1.6 : 0), s * l + (s < 0 ? b * 1.6 : 0), h, t * w + (t < 0 ? b * 1.6 : 0)); for (const y0 of [0.02, h - 0.2]) { box(-l + b, y0, s * w - (s > 0 ? b : 0), l - b, y0 + 0.18, s * w + (s < 0 ? b : 0), [0, 3, 5]); box(s * l - (s > 0 ? b : 0), y0, -w + b, s * l + (s < 0 ? b : 0), y0 + 0.18, w - b, [0, 2, 4]); } } } }
  if (lod < 2) for (const [k, x, y, z] of RISE_POTS) {
    const o = { seg: sg, cx: x, cy: y, cz: z, crease: 40 }, L = (p) => mb.lathe(p, o);
    if (k === 7) { paint(mb, WHITE); mb.ec = 0; L(RISE_POT[7]); cloth(MADDER); L([[0, 0], [0.45, 0], [0.51, 0.2]]); L([[0.51, 0.87], [0.46, 1.08], [0, 1.09]]); continue; }
    mud(k === 6 ? 90 : 190, k === 6 ? 110 : 235); L(RISE_POT[k]); if (k === 5) { cloth(MADDER); L([[0.57, 0.68], [0.48, 0.83], [0.42, 0.92], [0, 0.95]]); }
    T.F = (p) => [x + p[0], y + p[1], z + p[2]]; if (k === 6 && !lod && y === 0) for (let i = 0; i < 3; i++) { const c = cos(i * TAU / 3), s = sin(i * TAU / 3); wood(30, 50); beam([0.55 * c, 0, 0.55 * s], [0.4 * c, 0.45, 0.4 * s], 0.06, 0.06, [0]); }
    if ((k === 0 || k === 2) && !lod) { const a = rng() * TAU, m = k ? 0.6 : 1, H = (r, h) => [r * m * cos(a), h * m, r * m * sin(a)]; mud(200, 215); const pts = [H(0.17, 1.36), H(0.46, 1.36), H(0.56, 1.1), H(0.5, 0.86)]; for (let i = 1; i < 4; i++) beam(pts[i - 1], pts[i], 0.12 * m, 0.09 * m); }
  }
  if (lod < 2) for (const [x, y, z] of RISE_SACKS) { cloth(MADDER); mb.lathe([[0, 0], [0.62, 0.02], [0.75, 0.35], [0.66, 0.85], [0.4, 1.2], [0.2, 1.33], [0.32, 1.62], [0, 1.55]], { seg: sg, cx: x, cy: y, cz: z, crease: 55 }); }
  if (lod < 2) for (const [k, x, y, z, a, h, b, t] of RISE_BAGS) {
    cloth(k ? MADDER : REED); const n = lod ? 8 : 12, m = lod ? 3 : 5, c = cos(t), s = sin(t), pw = (v, e) => (v < 0 ? -1 : 1) * abs(v) ** e, id = [];
    for (let j = 0; j <= m; j++) for (let i = 0; i <= n; i++) { const f = -PI / 2 + PI * j / m, g = TAU * i / n, q = [pw(cos(f), 0.8) * pw(cos(g), 0.6), sin(f), pw(cos(f), 0.8) * pw(sin(g), 0.6)], nn = vnorm([q[0] ** 3 / a, q[1] / h, q[2] ** 3 / b]); id.push(mb.v(x + a * q[0] * c - b * q[2] * s, y + h * q[1], z + a * q[0] * s + b * q[2] * c, nn[0] * c - nn[2] * s, nn[1], nn[0] * s + nn[2] * c)); }
    for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) { const p = id[j * (n + 1) + i], q = p + n + 1; if (j) mb.tri(p, p + 1, q + 1); if (j < m - 1) mb.tri(p, q + 1, q); }
  }
  RISE_RUGS.forEach(([k, x, z, a, b, t], i) => { at(x, 0, z, t); cloth(k ? MADDER : REED); const y = 0.06 + 0.012 * i; box(-a, 0, -b, a, y, b); if (k && lod < 2) { cloth(REED); for (const s of [-1, 1]) face([[s * (a - 0.35), y + 0.01, -b], [s * (a - 0.2), y + 0.01, -b], [s * (a - 0.2), y + 0.01, b], [s * (a - 0.35), y + 0.01, b]].map((p) => T.F(p)), [0, 1, 0]); } });
  for (const [x, z, n, a] of RISE_STACKS) { at(x, 0, z, a); const w = n > 50 ? 2.5 : n > 40 ? 1.85 : 1.15, H = n > 40 ? 0.78 : 0.58; if (lod) { wood(80, 120); box(-1.7, 0, -w / 2, 1.7, H, w / 2); continue; } const ly = n > 40 ? 4 : 3, c = round(n / ly / 2), p = w / c; for (let j = 0; j < ly; j++) for (let i = 0; i < c; i++) { const o = 0.45 * (rng() - 0.5), u = -w / 2 + i * p; wood(60, 160); box(-1.7 + o, j * H / ly + 0.01, u + 0.02, 1.7 + o, (j + 1) * H / ly, u + p - 0.02); } }
  for (const [x, z, a] of RISE_FIRES) {
    at(x, 0, z, a); const tip = [0, 3.42, 0]; for (let i = 0; i < 3; i++) { const c = cos(i * TAU / 3), s = sin(i * TAU / 3); wood(45, 85); beam([2 * c, -0.05, 2 * s], [-0.16 * c, 3.68, -0.16 * s], 0.16, 0.16, [0]); }
    if (lod > 1) continue; cloth(REED); beam([0, 3.25, 0], [0, 3.48, 0], 0.34, 0.34); beam([0, 3.3, 0], [0, 1.3, 0], 0.04, 0.04, [0, 1]);
    const F = T.F, n = lod ? 7 : 12; for (let i = 0; i < n; i++) { const t = TAU * (i + 0.3 * rng()) / n, q = 1.05 + 0.12 * rng(), r = 0.2 + 0.1 * rng(), h = 0.2 + 0.14 * rng(); const c = F([q * cos(t), -0.05, q * sin(t)]); mb.mat = M.MARBLE; mb.eb = mb.ec = 0; mb.ea = MONO; mb.lathe([[r * 1.15, 0], [r * 1.1, h * 0.7], [r * 0.6, h + 0.05], [0, h + 0.06]], { seg: lod ? 4 : 6, cx: c[0], cy: c[1], cz: c[2], a0: t, a1: t + TAU, crease: 40 }); }
    for (let i = 0; i < 4; i++) { const t = i * 0.8 + 0.3, c = 0.72 * cos(t), s = 0.72 * sin(t); wood(25, 60); beam([-c, 0.1 + 0.05 * i, -s], [c, 0.16 + 0.05 * i, s], 0.18, 0.16); }
  }
  T.F = (p) => p; { const [x, y, z] = [126.3, 0.74, 136.3]; mud(75); mb.lathe([[0, 0], [0.23, 0], [0.38, 0.12], [0.4, 0.28], [0.36, 0.42], [0.4, 0.5], [0.2, 0.6], [0, 0.64]], { seg: sg, cx: x, cy: y, cz: z, crease: 40 }); } // the pot over the kitchen's fire
  for (const [x, y, z, a, b, c, p, q, r] of RISE_PALLETS) {
    if (lod > 1 && abs(q) < 1) continue; const o = [x, y, z], A = vnorm([a, b, c]), B = [p, q, r], W = hypot(p, q, r), U = B.map((v) => v / W), V = vcross(A, U), up = V[1] < 0 ? V.map((v) => -v) : V, P = (s, t, h) => o.map((v, k) => v + A[k] * s + U[k] * t + up[k] * h), bar = (s0, s1, t0, t1, h0, h1) => { const g = (h) => [P(s0, t0, h), P(s1, t0, h), P(s1, t1, h), P(s0, t1, h)]; T.solid(g(h0), g(h1), []); };
    for (const s of [-1, 1]) { wood(70, 110); bar(-2.55, 2.55, s * W / 2 - 0.08, s * W / 2 + 0.08, -0.08, 0.08); } if (lod) { wood(100, 130); bar(-1.5, 1.5, -W / 2, W / 2, 0.08, 0.14); } else { for (let i = 0; i < 4; i++) { wood(90, 170); const t = -W / 2 + W * i / 4; bar(-1.5, 1.5, t + 0.02, t + W / 4 - 0.02, 0.08, 0.14); } for (const s of [-1.3, 0, 1.3]) { wood(60, 90); bar(s - 0.08, s + 0.08, -W / 2, W / 2, -0.06, 0.07); } }
  }
  for (const [a, b, c, d, e, f] of RISE_LADDERS2) { const X = vnorm([d - a, e - b, f - c]), S = vnorm(vcross(X, [0, 1, 0])), P = (t, s) => [mix(a, d, t) + S[0] * s, mix(b, e, t) + S[1] * s, mix(c, f, t) + S[2] * s]; for (const s of [-0.68, 0.68]) { wood(110, 150); beam(P(0, s), P(1, s), 0.2, 0.2); } if (lod < 2) for (let i = 0; i < 9; i++) { wood(120, 170); beam(P((i + 0.6) / 9.3, -0.8), P((i + 0.6) / 9.3, 0.8), 0.14, 0.14); } }
  if (lod < 2) {
    for (const [x, z] of [[-139.6, 64], [-82.4, 136]]) { T.F = (p) => [x + p[0], p[1], z + p[2]]; wood(80, 120); box(-0.5, 0.74, -2.2, 0.5, 0.9, 2.2, []); for (const s of [-0.4, 0.4]) for (const t of [-2.05, 2.05]) { wood(60, 90); box(s - 0.09, 0, t - 0.09, s + 0.09, 0.74, t + 0.09, [0, 1]); } } // benches
    for (const [x, z] of [[-140.3, 47.2], [-33.2, 141.1], [-143.7, 52.2]]) { wood(80, 120); mb.lathe([[0, 0.72], [0.48, 0.74], [0.5, 0.86], [0, 0.88]], { seg: sg, cx: x, cz: z, crease: 30 }); T.F = (p) => [x + p[0], p[1], z + p[2]]; for (let i = 0; i < 3; i++) { const c = cos(i * TAU / 3), s = sin(i * TAU / 3); beam([0.45 * c, 0, 0.45 * s], [0.3 * c, 0.75, 0.3 * s], 0.1, 0.1, [0, 1]); } } // stools
    at(-127, 0, 20.5, 0.07); wood(90, 130); box(-3.02, 1.82, -1.1, 3.02, 1.95, 1.1, []); for (const s of [-2.6, 2.6]) { wood(60, 90); beam([s, 0, -0.95], [s, 1.82, 0.7], 0.16, 0.2); beam([s, 0, 0.95], [s, 1.82, -0.7], 0.16, 0.2); } // the masons' table
    for (const [x, z] of [[112, 133], [86.6, 145.5]]) { wood(60, 90); mb.lathe([[0, 0], [0.38, 0], [0.52, 0.95], [0.46, 0.95], [0.38, 0.7], [0, 0.7]], { seg: sg, cx: x, cz: z, crease: 30 }); } wood(70, 100); mb.lathe([[0, 0.05], [0.5, 0.05], [0.58, 0.7], [0.52, 0.7], [0.48, 0.5], [0, 0.5]], { seg: sg, cx: -142.4, cz: 52.8, crease: 30 }); // buckets, the wash tub
    for (const [x, z] of [[-143.1, -14.6], [-20, -149.7], [29.4, -137.9]]) { cloth(REED); mb.lathe([[0.42, 0], [0.8, 0], [0.86, 0.14], [0.78, 0.27], [0.5, 0.27], [0.42, 0]], { seg: sg, cx: x, cz: z, crease: 60 }); } // coils of rope
  }
  mb.ea = mb.eb = mb.ec = 0; return mb.build();
}

// ======== the quarter the sandstorm buried, east of the city: houses, a temple and the sand heaped on them ========
// everything in the world's x, z about a group's centre c; heights over the land there (land(x, z)); draws no rng of the scene
const BWIND = [-1, 0]; // the wind that brought it, from the east: heaps on the walls' east sides, long tails to the west
// houses: x, z, yaw, width, depth, kept (1: whole); walls: x, z to x, z; obelisks: x, z
const BURIED = [
  { c: [684, -94], temple: [684, -94, -PI / 3, 3.5], houses: [[717, -84, -0.56, 9.4, 7.4, 0.76], [725, -147, 0.61, 9, 7.5, 0.56], [631, -85, -0.36, 9.2, 7.1, 0.73], [773, -153, 0.54, 8.3, 7.3, 1], [688, -61, 0.26, 10.8, 6.7, 1], [706, -119, -0.21, 10.8, 7, 0.79]], walls: [[642, -63, 657, -48], [704, -65, 715, -53]], obelisks: [[702, -72]] },
  { c: [634, -268], houses: [[584, -267, -0.74, 9.6, 6.8, 0.52], [684, -273, -0.03, 10.3, 6.5, 0.86], [611, -222, 0.66, 10.6, 7.4, 0.83], [630, -320, 0.71, 10.5, 7.5, 1], [636, -276, 0.02, 9.1, 6.6, 0.46], [658, -247, 0, 8.8, 7.6, 0.47]], walls: [[574, -222, 585, -209]], obelisks: [] },
  { c: [547, -42], houses: [[535, -10, 0.7, 9.6, 7.7, 0.72], [569, -48, 0.57, 9.4, 6.6, 0.87], [518, -64, 0.45, 9.3, 7, 0.47], [570, -8, 0.38, 9.3, 7.9, 0.73], [545, -82, 0.67, 9.8, 7.5, 0.88]], walls: [[557, -71, 576, -83]], obelisks: [] },
  { c: [284, -387], houses: [[288, -354, -0.48, 8.7, 7.5, 0.68], [313, -420, 0.57, 10.8, 7.5, 1], [244, -395, -0.13, 10.6, 7.4, 0.54], [268, -437, 0.12, 10, 7.5, 1], [287, -396, -0.61, 10.7, 7.6, 1], [303, -322, -0.36, 9.5, 6.6, 0.84]], walls: [[280, -450, 291, -439], [302, -393, 322, -396]], obelisks: [] },
  { c: [396, -340], houses: [[403, -279, -0.73, 10.5, 6.9, 0.78], [344, -329, -0.33, 9.4, 7.9, 0.7], [446, -385, -0.68, 8.6, 7.9, 0.62], [423, -453, -0.15, 9.8, 6.7, 0.48], [390, -360, -0.67, 9.2, 6.5, 0.8], [357, -276, -0.28, 10.3, 6.6, 0.67], [431, -338, 0.53, 9.7, 6.7, 1], [379, -309, 0.26, 9.9, 6.7, 1], [324, -292, -0.31, 10.4, 7.2, 0.53], [424, -410, 0.5, 10, 6.8, 0.68], [431, -305, -0.1, 11, 7.4, 0.67]], walls: [[448, -406, 460, -395], [399, -311, 412, -303], [351, -313, 368, -322]], obelisks: [[395, -330]] },
  { c: [514, -134], houses: [[494, -105, 0.38, 10.7, 7.3, 1], [565, -110, -0.7, 9.2, 7.1, 0.46], [506, -170, -0.42, 10, 6.8, 0.6], [464, -146, 0.12, 8.1, 6.9, 0.68], [549, -155, -0.31, 9.9, 6.7, 1], [531, -198, -0.07, 10.1, 7.8, 0.61], [526, -122, 0.62, 8.4, 7.3, 0.63], [474, -70, 0.39, 8.6, 7.1, 0.54]], walls: [[479, -170, 484, -183]], obelisks: [[480, -150]] },
  { c: [658, -183], houses: [[662, -212, -0.64, 10.3, 7.2, 0.47], [725, -219, -0.56, 9.3, 7.6, 0.86], [595, -173, 0.52, 10.9, 7.2, 0.57], [640, -151, 0.23, 8.7, 7.7, 1], [707, -183, 0.5, 10.7, 7.1, 0.63], [611, -123, 0.26, 8.9, 6.9, 0.85], [626, -189, 0.44, 8, 7.4, 0.6], [691, -226, -0.48, 10.9, 6.8, 0.9], [663, -174, -0.06, 9.5, 7.1, 0.55]], walls: [[650, -195, 666, -191], [708, -235, 726, -242], [611, -149, 630, -139]], obelisks: [] },
  { c: [535, 144], houses: [[604, 98, -0.09, 9, 6.9, 0.53], [516, 183, 0.12, 10.9, 7.9, 0.67], [576, 175, -0.68, 9.4, 7.8, 0.56], [464, 137, -0.65, 9.6, 7.6, 1], [539, 130, -0.56, 9.6, 6.8, 1], [586, 137, -0.21, 10.3, 6.6, 0.5], [475, 183, -0.6, 9.1, 6.7, 0.56], [557, 98, 0.55, 9, 7, 0.6], [495, 156, 0.29, 10.1, 6.9, 0.49]], walls: [[507, 135, 521, 146], [456, 158, 476, 167], [470, 99, 481, 117]], obelisks: [] },
  { c: [502, 33], houses: [[493, 94, 0.3, 10.9, 7, 0.64], [478, -25, 0.33, 8.1, 7.9, 0.49], [552, 44, 0.04, 8.9, 7.5, 1], [480, 46, 0.01, 10.3, 6.7, 0.46], [492, 11, -0.34, 8.5, 6.8, 0.74], [520, 28, 0.33, 9.8, 7.1, 1]], walls: [[553, 24, 570, 20], [500, -5, 511, 4]], obelisks: [[537, 40]] },
  { c: [648, 0], houses: [[640, -39, 0.75, 8, 6.6, 0.84], [617, 6, -0.59, 8.7, 7.6, 1], [692, -27, 0.49, 9.3, 6.7, 1], [632, 56, -0.6, 9.9, 7.6, 0.52], [660, 2, -0.11, 10.4, 6.6, 0.82]], walls: [[609, 26, 616, 41]], obelisks: [] },
  { c: [476, -235], houses: [[445, -235, -0.25, 10, 6.5, 1], [525, -239, -0.49, 8.2, 8, 0.56], [463, -299, 0.32, 10.7, 7.9, 0.6], [486, -211, 0.63, 10.7, 7, 0.5], [459, -190, -0.22, 9.3, 7.6, 0.51]], walls: [[392, -255, 411, -264]], obelisks: [] },
  { c: [543, -421], houses: [[572, -362, 0.6, 10.7, 8, 0.59], [495, -370, -0.64, 8.1, 6.8, 0.63], [583, -421, 0.02, 9.8, 7.4, 0.58], [514, -437, 0.51, 8.8, 7.4, 1], [614, -466, 0.38, 8.6, 6.6, 0.51], [496, -500, -0.29, 9, 7.6, 0.53], [522, -329, -0.32, 10, 7.1, 1], [540, -536, 0.44, 10.3, 7.6, 0.64], [617, -386, -0.26, 9.7, 7.4, 1], [471, -466, -0, 10.7, 7.9, 0.71], [466, -422, 0, 10.7, 7.6, 0.75], [542, -401, 0.42, 8.3, 7.7, 0.67], [531, -367, 0.63, 10.4, 7.4, 0.83], [642, -436, -0.64, 10.4, 8, 0.84]], walls: [[564, -381, 574, -395], [506, -390, 524, -390], [520, -463, 536, -466], [521, -344, 537, -344], [603, -425, 615, -416]], obelisks: [] },
  { c: [360, -385], plaza: [360, -385, 12.3], houses: [], walls: [], obelisks: [] },
  { c: [560, -450], mansion: [560, -450, 28.4], houses: [], walls: [], obelisks: [] },
  { c: [522, 97], gate: [522, 97, 11, -0.4], houses: [], walls: [], obelisks: [] },
  { c: [664, -324], watch: [664, -324, 43.5], houses: [], walls: [], obelisks: [] }];
// how deep a house stands, and whether it still has its limewash
const ruinSunk = ([x, z, , , , k]) => (k >= 1 ? 2.9 : 1.7) + 1.1 * h2(x, z), ruinWash = ([x, z]) => h2(z, x) < 0.36;
// a mesh leaned over: turned by a about x, then by b about z, round its own origin
function leaned(m, a, b) {
  const f = new Float32Array(m.vb), s8 = new Int8Array(m.vb), ca = cos(a), sa = sin(a), cb = cos(b), sb = sin(b), T = (x, y, z) => { const Y = y * ca - z * sa, Z = y * sa + z * ca; return [x * cb - Y * sb, x * sb + Y * cb, Z]; };
  for (let i = 0; i < m.nv; i++) { const o = i * 5, q = i * 20 + 12, p = T(f[o], f[o + 1], f[o + 2]), n = vnorm(T(s8[q], s8[q + 1], s8[q + 2])); f[o] = p[0]; f[o + 1] = p[1]; f[o + 2] = p[2]; for (let k = 0; k < 3; k++) s8[q + k] = round(n[k] * 127); }
  return m;
}
// tools for one group: Q lays a face looking along n, whatever its corners' order
function ruinTools(mb, lod) {
  const T = {}; T.mud = (t) => { mb.mat = M.PLASTER; mb.eb = SPHINX_STONE; mb.ea = MUD; mb.ec = t; }; T.wash = () => T.mud(250); /* limewash worn to the colour of pale sand */ T.wood = (t) => { mb.mat = M.PLASTER; mb.eb = SPHINX_STONE; mb.ea = WOOD; mb.ec = t; }; T.stone = () => { mb.mat = M.MARBLE; mb.eb = mb.ec = 0; mb.ea = MONO; };
  T.Q = (P, n, ao) => { const u = P[1].map((v, k) => v - P[0][k]), w = P[2].map((v, k) => v - P[0][k]), c = vcross(u, w), q = c[0] * n[0] + c[1] * n[1] + c[2] * n[2] < 0 ? [...P].reverse() : P, A = ao && (q === P ? ao : [...ao].reverse()), id = q.map((p, i) => mb.v(...p, ...n, A ? A[i] : 1)); mb.quad(...id); };
  T.pole = (a, b, r) => { const d = vnorm(b.map((v, k) => v - a[k])), s = vnorm(vcross(abs(d[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], d)), t = vcross(d, s), n = lod ? 4 : 6, R = [a, b].map((p) => Array.from({ length: n + 1 }, (_, i) => { const c = cos(i / n * TAU), e = sin(i / n * TAU), N = s.map((v, k) => v * c + t[k] * e); return mb.v(...p.map((v, k) => v + N[k] * r), ...N); }));
    for (let i = 0; i < n; i++) mb.quad(R[0][i], R[0][i + 1], R[1][i + 1], R[1][i]); [[a, -1], [b, 1]].forEach(([p, k]) => { const c = Array.from({ length: n }, (_, i) => { const q = -k * i / n * TAU; return mb.v(...p.map((v, j) => v + (s[j] * cos(q) + t[j] * sin(q)) * r), ...d.map((v) => v * k)); }); for (let i = 1; i < n - 1; i++) mb.tri(c[0], c[i + 1], c[i]); }); };
  // a worn wall from a to b (x, z), th thick, from y0 up to top(x, z); holes: [u0, u1, y0, y1] along it, open at the top where the wall is broken lower
  T.wall = (a, b, y0, top, th, holes = [], ends = 3) => {
    const L = hypot(b[0] - a[0], b[1] - a[1]), dx = (b[0] - a[0]) / L, dz = (b[1] - a[1]) / L, h = th / 2, X = [0, L], P = (u, y, s) => [a[0] + dx * u - dz * s, y, a[1] + dz * u + dx * s], N = [-dz, 0, dx], NI = [dz, 0, -dx], st = [0.55, 1.1, 2.2][lod];
    for (const o of holes) X.push(o[0], o[1]); X.sort((p, q) => p - q); const U = [0]; for (let i = 1; i < X.length; i++) { const d = X[i] - X[i - 1]; if (d < 1e-4) continue; const n = max(1, round(d / st)); for (let k = 1; k <= n; k++) U.push(X[i - 1] + d * k / n); }
    const H = U.map((u) => max(y0 + 0.1, top(a[0] + dx * u, a[1] + dz * u))), r = lod > 1 ? 0 : min(0.14, th * 0.3), ao = (y) => 0.55 + 0.45 * sstep(y0 + 1, y0 + 4.5, y);
    // a hole keeps its lintel, stands open at the top, or is gone with the wall, all along its width
    holes = holes.map((o) => { const m = min(...H.filter((_, i) => U[i] > o[0] - 1e-6 && U[i] < o[1] + 1e-6)); return [...o, m > o[3] + 0.3 ? 2 : m > o[2] + r + 0.05 ? 1 : 0]; }).filter((o) => o[4]);
    const side = (i, lo0, lo1, hi0, hi1) => { for (const [s, n] of [[h, N], [-h, NI]]) T.Q([P(U[i], lo0, s), P(U[i + 1], lo1, s), P(U[i + 1], hi1, s), P(U[i], hi0, s)], n, [ao(lo0), ao(lo1), ao(hi1), ao(hi0)]); };
    for (let i = 0; i + 1 < U.length; i++) { const u = (U[i] + U[i + 1]) / 2, os = holes.filter((q) => u > q[0] && u < q[1]).sort((p, q) => p[2] - q[2]), t0 = H[i], t1 = H[i + 1];
      const crown = (p, q) => { const e = vnorm([-dx * (q - p), U[i + 1] - U[i], -dz * (q - p)]); if (r) for (const [s, n] of [[1, N], [-1, NI]]) T.Q([P(U[i], p - r, h * s), P(U[i + 1], q - r, h * s), P(U[i + 1], q, (h - r) * s), P(U[i], p, (h - r) * s)], vnorm(e.map((v, k) => v + n[k]))); T.Q([P(U[i], p, r - h), P(U[i + 1], q, r - h), P(U[i + 1], q, h - r), P(U[i], p, h - r)], e); };
      let lo = y0, shut = true; for (const o of os) { side(i, lo, lo, o[2], o[2]); T.Q([P(U[i], o[2], -h), P(U[i + 1], o[2], -h), P(U[i + 1], o[2], h), P(U[i], o[2], h)], [0, 1, 0]); if (o[4] < 2) { shut = false; break; } T.Q([P(U[i], o[3], -h), P(U[i + 1], o[3], -h), P(U[i + 1], o[3], h), P(U[i], o[3], h)], [0, -1, 0], [0.5, 0.5, 0.5, 0.5]); lo = o[3]; }
      if (shut) { side(i, lo, lo, t0 - r, t1 - r); crown(t0, t1); } }
    const cap = (u, t, n) => { if (r) T.Q([P(u, t - r, -h), P(u, t, r - h), P(u, t, h - r), P(u, t - r, h)], n); };
    const T1 = (u) => { let i = U.findIndex((v) => abs(v - u) < 1e-6); return H[max(i, 0)]; };
    for (const o of holes) for (const [u, k] of [[o[0], 1], [o[1], -1]]) { const t = o[4] > 1 ? o[3] : T1(u), e = o[4] > 1 ? t : t - r; if (e > o[2] + 0.05) T.Q([P(u, o[2], -h), P(u, e, -h), P(u, e, h), P(u, o[2], h)], [dx * k, 0, dz * k], [0.7, 0.7, 0.7, 0.7]); if (o[4] < 2) cap(u, t, [dx * k, 0, dz * k]); }
        if (ends & 1) cap(0, H[0], [-dx, 0, -dz]); if (ends & 2) cap(L, H[H.length - 1], [dx, 0, dz]);
    if (ends & 1) T.Q([P(0, y0, -h), P(0, H[0] - r, -h), P(0, H[0] - r, h), P(0, y0, h)], [-dx, 0, -dz]); if (ends & 2) { const t = H[H.length - 1] - r; T.Q([P(L, y0, -h), P(L, t, -h), P(L, t, h), P(L, y0, h)], [dx, 0, dz]); }
  };
  T.block = (x, y, z, hx, hy, hz, yaw, a, b) => { const q = new MB(64); q.mat = mb.mat; q.ea = mb.ea; q.eb = mb.eb; q.ec = mb.ec; q.box(-hx, -hy, -hz, hx, hy, hz, lod ? 0 : min(hx, hy, hz) * 0.16); mb.add(leaned(q.build(), a, b), x, y, z, yaw); };
  return T;
}
// a mud-brick house of two storeys, w x d, its floor at y = 0: kept < 1 breaks the walls down, unevenly
function ruinHouse(mb, lod, seed, w, d, ns, sunk, keep, wash, doors = false) { // doors: upstairs, tall ones along the +z side (onto a gallery)
  const T = ruinTools(mb, lod), rng = RNG(seed * 97 + 13), S = 3.1, H = ns * S + 0.75, th = 0.5, hx = w / 2, hz = d / 2, y0 = sunk - 2.6, tone = 120 + rng() * 60 | 0, big = [rng() * 40, rng() * 40];
  const top = (x, z) => { if (keep >= 1) return H - 0.5 * sstep(0.5, 0.68, fbm(x / 2.6 + big[0], z / 2.6 + big[1], 2)) - 0.06 * h2(floor(x * 1.8), floor(z * 1.8) + seed); const t = clamp(keep + (fbm(x / 4.2 + big[0], z / 4.2 + big[1], 3) - 0.5) * 1.9, 0.36, 1) * H, q = t / 0.62, k = floor(q); return t > H - 0.3 ? H : (k + sstep(0.62, 0.95, q - k)) * 0.62 + (h2(seed + floor(x * 1.7), floor(z * 1.7)) - 0.5) * 0.22; };
  const skin = () => (wash ? T.wash() : T.mud(tone)), wins = (L, sd) => { const o = [], n = max(2, round(L / 2.7)); for (let s = 0; s < ns; s++) for (let i = 0; i < n; i++) { const c = (i + 0.5) * L / n; if (doors && s === 1 && sd === 0) { o.push([c - 0.5, c + 0.5, S + 0.18, S + 2.25]); continue; } if (s === 0 || h2(seed * 5 + sd + s * 3, i) > 0.72) continue; o.push([c - 0.42, c + 0.42, s * S + 1.05, s * S + 2.2]); } return o; };
  const W = [[[-hx, hz - th / 2], [hx, hz - th / 2], 3], [[-hx, -hz + th / 2], [hx, -hz + th / 2], 3], [[-hx + th / 2, -hz + th], [-hx + th / 2, hz - th], 3], [[hx - th / 2, -hz + th], [hx - th / 2, hz - th], 3]];
  W.forEach(([a, b, e], k) => { const L = hypot(b[0] - a[0], b[1] - a[1]), o = wins(L, k); skin(); T.wall(a, b, y0, top, th, o, e);
    if (!lod) for (const q of o) { const m = (q[0] + q[1]) / 2 / L, x = mix(a[0], b[0], m), z = mix(a[1], b[1], m); if (top(x, z) < q[3] + 0.5) continue; T.wood(90 + 60 * rng() | 0); const lx = k < 2 ? 0.68 : th / 2 + 0.04, lz = k < 2 ? th / 2 + 0.04 : 0.68; mb.box(x - lx, q[3] - 0.02, z - lz, x + lx, q[3] + 0.14, z + lz); } });
  const px = (rng() - 0.5) * w * 0.3; skin(); if (lod < 2) T.wall([px, -hz + th], [px, hz - th], y0, (x, z) => min(top(x, z), H - 0.75) - (keep < 1 ? 0.5 * fbm(z, seed, 2) : 0), 0.36, [[d * 0.3, d * 0.3 + 1, S - 0.4, S + 2.1]], 3);
  // beams across at each floor, their ends through the walls; clay on them where they hold
  const nb = round((w - 1) / 1.15);
  for (let s = 1; s <= ns; s++) { const y = s * S - 0.16; let was = false, from = 0, open = false; const lay = (x1, last) => { T.mud(tone - 14); mb.box(from, y + 0.1, -hz + th - 0.02, x1 + (last ? 0.28 : 0), y + 0.32, hz - th + 0.02); }; for (let i = 0; i <= nb; i++) { const x = -hx + 0.75 + (w - 1.5) * i / nb, ok = top(x, hz) > y + 0.2 && top(x, -hz) > y + 0.2, r = 0.1 + 0.03 * rng(), q = rng(), sag = rng(); T.wood(70 + 90 * rng() | 0);
      const hold = ok && (keep >= 1 || q > 0.22); if (lod < 2 || !(i & 1)) { if (hold) T.pole([x, y, -hz - 0.3], [x, y, hz + 0.3], r); else if (s === ns || y > sunk) { const g = q < 0.11 ? 1 : -1; if (top(x, hz * g) > y + 0.2) T.pole([x, y, (hz + 0.25) * g], [x + (sag - 0.5) * 2, max(sunk - 0.2, y - 2.4 - sag), -hz * 0.55 * g], r); } }
      const on = hold && was && (s === ns || keep >= 1 || sag > 0.35), x0 = x - (w - 1.5) / nb; if (on && !open) { open = true; from = x0 - (i === 1 ? 0.28 : 0); } if (open && !on) { lay(x0, false); open = false; } if (open && i === nb) lay(x, true); was = hold; } }
  // on some whole roofs a small room at the stair's head
  if (keep >= 1 && h2(seed, 41) > 0.45) { const y = ns * S + 0.1, q = h2(seed, 42) < 0.5 ? -1 : 1, x0 = q * (hx - th - 1.45), z0 = (h2(seed, 43) - 0.5) * (d - 2 * th - 3), A = 1.4, B = 1.3, Y = () => y + 2.05; skin(); T.wall([x0 - A, z0 + B], [x0 + A, z0 + B], y, Y, 0.3); T.wall([x0 - A, z0 - B], [x0 + A, z0 - B], y, Y, 0.3); T.wall([x0 - q * (A - 0.15), z0 - B + 0.15], [x0 - q * (A - 0.15), z0 + B - 0.15], y, Y, 0.3, [[0.85, 1.65, y + 0.1, y + 1.7]], 3); T.wall([x0 + q * (A - 0.15), z0 - B + 0.15], [x0 + q * (A - 0.15), z0 + B - 0.15], y, Y, 0.3, [], 3); T.mud(tone - 14); mb.box(x0 - A + 0.1, y + 1.7, z0 - B + 0.1, x0 + A - 0.1, y + 1.92, z0 + B - 0.1); }
  // what fell, half in the sand
  if (lod < 2) for (let i = 0; i < (keep >= 1 ? 3 : 12); i++) { const a = rng() * TAU, r = 0.75 + 0.5 * rng(), k = 0.18 + 0.32 * rng(); T.mud(tone + 10 * rng() | 0); T.block(cos(a) * hx * r * 1.25, sunk + 0.05 + 0.7 * max(0, 1 - r), sin(a) * hz * r * 1.3, k * 1.5, k * 0.8, k, rng() * 3, rng() - 0.5, rng() - 0.5); }
}
// the temple: a pylon with one tower whole and one broken down, a court of columns, the sanctuary under the dune. Faces +x, its floor at y = 0
function ruinTemple(mb, lod, sunk) {
  const T = ruinTools(mb, lod), rng = RNG(4177), G = 6.1, weath = () => { mb.mat = M.MARBLE; mb.eb = GLYPH; mb.ea = 10; mb.ec = 0; };
  weath(); frustum(mb, 0, -G, 2.6, 4.9, 1.75, 4.2, sunk - 3, 12.6); cornice(mb, 0, -G, 1.75, 4.2, 12.6, 0.9); mb.mat = M.TRIM; mb.eb = mb.ea = 0; mb.box(-2.07, 13.37, -G - 4.52, 2.07, 13.42, -G + 4.52);
  // the broken one: courses of blocks, stepping down to its outer end
  const ch = lod ? 1.44 : 0.72; for (let c = 0, y = sunk - 1.4; y < 12.2; c++, y += ch) { const t = y / 12.6, dx = mix(2.6, 1.75, t), dz = mix(4.9, 4.2, t), n = lod ? 4 : 7, o = c & 1 ? 0.5 : 0; for (let i = 0; i <= n; i++) { const p = clamp((i - o) / n, 0, 1), q = clamp((i + 1 - o) / n, 0, 1); if (q - p < 0.01) continue; for (const s of [-1, 1]) { const u = (p + q) / 2, lim = mix(12.4, sunk + 0.4, sstep(-0.05, 1.05, u)) + 4.2 * (fbm(round(u * 7) * 0.8 + s * 3, 4.4, 2) - 0.5) + (s > 0 ? -0.9 : 0.5); if (y + ch * 0.5 > lim) continue; T.stone(); const j = (h2(c * 7 + i, s + 3) - 0.5) * 0.1; mb.box(s > 0 ? 0 : -dx + j, y, G - dz + 2 * dz * p + 0.012, s > 0 ? dx + j : 0, y + ch - 0.012, G - dz + 2 * dz * q - 0.012, lod ? 0 : 0.05); } } }
  T.stone(); T.block(3.4, sunk + 0.5, 1.2, 0.75, 0.6, 2.6, 0.5, 0.12, 0.24); // the gate's lintel, down
  mb.mat = M.TRIM; mb.ea = mb.eb = mb.ec = 0; mb.box(-1.1, sunk - 2, -1.75, 1.1, 8.2, -1.15, lod ? 0 : 0.05); mb.box(-1.1, sunk - 2, 1.15, 1.1, 6.9, 1.75, lod ? 0 : 0.05);
  const X = [-7, -12, -17, -22, -27], up = {}; for (const s of [-1, 1]) X.forEach((x, i) => { const k = h2(i * 5 + 2, s + 11), whole = k > 0.34; up[s + ',' + i] = whole;
    if (whole) column(mb, x, s * 6.2, 0, 0.8, 8.4, lod); else { const h = sunk + 0.7 + 3 * h2(i, s + 5), q = new MB(256); q.mat = M.MARBLE; q.eb = GLYPH; q.lathe([[0.5, -1.4], [0.76, 0], [0.7, 0.22], [0, 0.3]], { seg: lod ? 8 : 14 }); mb.mat = M.MARBLE; mb.eb = GLYPH; mb.ea = 0; mb.lathe([[0.86, 0], [0.8, h], [0, h + 0.02]], { seg: lod ? 8 : 16, cx: x, cz: s * 6.2 }); mb.eb = 0; mb.add(leaned(q.build(), 0.14 * s, 0.12), x, h + 0.2, s * 6.2); } });
  for (const s of [-1, 1]) for (let i = 0; i < 4; i++) if (up[s + ',' + i] && up[s + ',' + (i + 1)]) { T.stone(); mb.box(X[i + 1] - 0.7, 8.86, s * 6.2 - 0.72, X[i] + 0.7, 9.9, s * 6.2 + 0.72, lod ? 0 : 0.06); }
  // drums and beams down in the court
  for (const [x, z, a, b, w, l] of [[-9.5, 2.2, 0.4, 0.1, 0.78, 1.5], [-14.6, -1.8, 1.3, -0.08, 0.76, 1.2], [-19.4, 1.4, 0.9, 0.14, 0.76, 1.7]]) { const q = new MB(256); q.mat = M.MARBLE; q.eb = GLYPH; q.lathe([[0, -l], [w, -l], [w, l], [0, l]], { seg: lod ? 8 : 16 }); mb.add(leaned(q.build(), PI / 2 + b, 0), x, sunk + 0.25, z, a); }
  T.stone(); T.block(-24, sunk + 0.35, -1, 2.6, 0.55, 0.7, 0.35, 0.1, -0.16); for (let i = 0; i < (lod ? 8 : 18); i++) { const k = 0.25 + 0.45 * rng(); T.block(3.5 - 32 * rng(), sunk + 0.1, G - 2 + 9 * (rng() - 0.35), k * 1.3, k * 0.8, k, rng() * 3, rng() - 0.5, rng() - 0.5); }
  weath(); frustum(mb, -36, 0, 5, 7.6, 4.6, 7.2, sunk - 3, 9.4); cornice(mb, -36, 0, 4.6, 7.2, 9.4, 0.7); mb.mat = M.TRIM; mb.eb = mb.ea = 0; mb.box(-40.85, 9.99, -7.45, -31.15, 10.04, 7.45);
}
// the plaza: two rows of five columns either side of a stone basin full of sand, the dune come in over its north-east corner.
// Floor at y = 0; land(x, z) is the ground about it. Columns: x, z, height left (0: whole)
const PLAZA = { hx: 19, hz: 15, tank: 4.6, cols: [[-15, -12, 0], [-7.5, -12, 0], [0, -12, 0], [7.5, -12, 6.3], [15, -12, 0], [-15, 12, 1.7], [-7.5, 12, 0], [0, 12, 4.1], [7.5, 12, 0.9], [15, 12, 0]] };
function ruinPlaza(mb, lod, land) {
  const T = ruinTools(mb, lod), rng = RNG(5113), { hx, hz, tank: t, cols } = PLAZA, sg = lod > 1 ? 7 : lod ? 10 : 16, lie = (x, z) => max(0, land(x, z));
  // its floor of flagstones, some gone or sunk at a corner, on a course of larger blocks; steps down to the south
  T.stone(); mb.box(-hx, -3, -hz, hx, -0.32, hz, lod ? 0 : 0.06);
  if (lod) mb.box(-hx, -0.32, -hz, hx, 0, hz); else { const nx = 16, nz = 12, dx = 2 * hx / nx, dz = 2 * hz / nz; for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const x = -hx + (i + 0.5) * dx, z = -hz + (j + 0.5) * dz, a = h2(i, j + 60), b = h2(i + 60, j), edge = i === 0 || j === 0 || i === nx - 1 || j === nz - 1; if (land(x, z) > 0.9 || (max(abs(x), abs(z)) < t - 1) || (a > 0.93 && !edge)) continue; T.block(x, -0.17 - 0.05 * b, z, dx / 2 - 0.018, 0.16, dz / 2 - 0.018, 0, a > 0.8 ? 0.025 * (b - 0.5) : 0, a > 0.8 ? 0.03 : 0); } }
  for (let i = 1; i < 4; i++) mb.box(-12.5, -3, hz - 0.1, -3.5, -0.3 * i, hz + 0.55 * i, lod ? 0 : 0.04);
  // the basin's rim, broken at one place, a post on each corner
  const R = t + 0.42; for (const [x0, z0, x1, z1] of [[-R, -R, R, -t + 0.42], [-R, t - 0.42, 0.9, R], [2.7, t - 0.42, R, R], [-R, -t + 0.42, -t + 0.42, t - 0.42], [t - 0.42, -t + 0.42, R, t - 0.42]]) mb.box(x0, -0.3, z0, x1, 0.72, z1, lod ? 0 : 0.07);
  T.block(1.9, 0.12, R + 0.9, 0.85, 0.42, 0.4, 0.5, 0.2, 0.1); for (const x of [-t, t]) for (const z of [-t, t]) mb.box(x - 0.58, -0.3, z - 0.58, x + 0.58, 1.12, z + 0.58, lod ? 0 : 0.1);
  // the columns: whole ones as in the temples; the others broken off, their tops slanting
  cols.forEach(([x, z, h], i) => { if (!h) { column(mb, x, z, 0, 0.8, 8.4, lod); return; } mb.mat = M.TRIM; mb.ea = mb.eb = mb.ec = 0; mb.lathe([[0, 0.35], [1, 0.35], [1, 0]].reverse(), { seg: sg, cx: x, cz: z, crease: 40 }); const n = lod > 1 ? 7 : lod ? 10 : 20, r = (y) => (y < 0.9 ? mix(0.82, 0.92, (y - 0.35) / 0.55) : mix(0.92, 0.76, sstep(0.9, 3, y))), s = i * 1.7, top = Array.from({ length: n + 1 }, (_, k) => { const t = (k % n) / n * TAU; return h + 0.42 * cos(t + s) * min(1, h / 2) + 0.34 * (h2(k % n, i + 71) - 0.5) * min(1, h / 2); });
    mb.mat = M.MARBLE; mb.eb = GLYPH; const lv = [0.35, 0.9, 2, 1e9], ring = lv.map((y) => top.map((t, k) => { const e = k / n * TAU, Y = min(y, t), q = r(Y); return mb.v(x + q * cos(e), Y, z + q * sin(e), cos(e), 0.06, sin(e)); })); for (let j = 0; j < 3; j++) for (let k = 0; k < n; k++) if (min(lv[j], top[k]) < min(lv[j + 1], top[k]) - 1e-4 || min(lv[j], top[k + 1]) < min(lv[j + 1], top[k + 1]) - 1e-4) mb.quad(ring[j][k], ring[j + 1][k], ring[j + 1][k + 1], ring[j][k + 1]);
    /* the break: rough stone falling in to a hollow, in facets */ T.stone(); const m = [0.1 * cos(s), h - 0.12, 0.1 * sin(s)], P = (k, f) => { const e = k / n * TAU, q = r(top[k]) * f, y = f < 1 ? mix(m[1], top[k], 0.6) + 0.1 * (h2(k % n, i + 33) - 0.5) : top[k]; return [x + q * cos(e), y, z + q * sin(e)]; }, C = [x + m[0], m[1], z + m[2]]; for (let k = 0; k < n; k++) { const A = P(k, 1), B = P(k + 1, 1), D = P(k + 1, 0.55), E = P(k, 0.55), N = (p, q, o) => { const c = vnorm(vcross(q.map((v, w) => v - p[w]), o.map((v, w) => v - p[w]))); return c[1] < 0 ? c.map((v) => -v) : c; }; T.Q([A, B, D, E], N(A, B, E)); const w = N(E, D, C); mb.tri(mb.v(...E, ...w), mb.v(...C, ...w), mb.v(...D, ...w)); } mb.eb = 0; });
  // the beams still up over the north row, one end of the last come down
  T.stone(); mb.box(-15.7, 8.86, -12.72, -7.52, 9.9, -11.28, lod ? 0 : 0.06); mb.box(-7.48, 8.86, -12.72, 0.7, 9.9, -11.28, lod ? 0 : 0.06); T.block(4.7, lie(4.7, -9.6) + 0.55, -9.4, 3.4, 0.5, 0.68, 0.5, 0.06, -0.13);
  // one column of the south row lies in its drums, thrown to the west, its head farthest
  const drum = (x, z, l, r, a, k) => { const q = new MB(512); q.mat = M.MARBLE; q.eb = GLYPH; q.lathe(k ? [[0, -0.95], [r, -0.95], [r * 1.16, -0.4], [r * 1.28, 0.1], [r * 1.24, 0.5], [r * 0.9, 0.95], [0, 0.95]] : [[0, -l], [r, -l], [r * 0.98, l], [0, l]], { seg: sg, crease: 40 }); mb.add(leaned(q.build(), 0.05 * (k ? 1 : -1), PI / 2 + 0.05), x, lie(x, z) + 0.36, z, a); };
  drum(4.7, 10.6, 0.95, 0.8, 0.22); drum(2.5, 9.7, 0.85, 0.78, 0.5); drum(-0.1, 9.2, 1, 0.76, 0.12); drum(-3, 8.9, 0, 0.72, 0.3, true); drum(9.6, -6.6, 0.9, 0.76, 1.1);
  T.stone(); if (lod < 2) for (let i = 0; i < (lod ? 9 : 22); i++) { const c = cols[floor(rng() * 10)], k = 0.2 + 0.4 * rng(), x = clamp(c[0] + 6 * (rng() - 0.5), -18, 18), z = clamp(c[1] + 6 * (rng() - 0.5), -14, 14); T.block(x, lie(x, z) + k * 0.3, z, k * 1.4, k * 0.75, k, rng() * 3, 0.7 * (rng() - 0.5), 0.7 * (rng() - 0.5)); }
}
// the sand on its floor: drifts that leave some of the paving bare, and the basin full to a hand below its rim
const plazaSand = (p, x, z, land) => { const u = abs(x - p[0]), v = abs(z - p[1]), l = land(x, z), n = fbm(x / 8 + 2, z / 8, 3), w = min(PLAZA.hx - u, PLAZA.hz - v), f = p[2] - l; if (w < 0.4) return 0; return max(u, v) < PLAZA.tank - 0.1 ? max(0, f + 0.5 + 0.3 * (n - 0.45)) : max(0, f + 2.2 * (n - 0.47) - 0.5 * sstep(4, 0.4, w)); };
// the mansion, the quarter's largest house: a tower at the corner and three wings round a court, two of them behind a gallery of
// pillars, the east one fallen in; a wall with a gate closes the court to the south. Floor at y = 0; land as for the plaza
const MANSION = { // wings: x, z, yaw, width, depth, storeys, kept, seed, sunk
  wings: [[-8.75, -13.25, 0, 8.5, 7.5, 3, 1, 34, 1.1], [4.25, -13.25, 0, 17.5, 7.5, 2, 0.93, 58, 1.6], [-9.5, -0.75, PI / 2, 17.5, 7, 2, 1, 77, 1.4], [9.5, -0.75, PI / 2, 17.5, 7, 2, 0.5, 90, 3.2]],
  heaps: [[-8.5, -13, 5, 1], [2, -14, 5.5, 1], [10, -13, 6, 1.8], [-9.5, -3, 4.6, 0.9], [-9.5, 4, 4.6, 1], [10, -4, 6, 1.7], [10, 4, 6, 1.9], [3, 9, 4, 0.8], [-6, 9, 3, 0.6]] };
function ruinMansion(mb, lod, land) {
  const T = ruinTools(mb, lod), rng = RNG(6007), lie = (x, z) => max(0, land(x, z)), Y = 5.5;
  MANSION.wings.forEach(([x, z, a, w, d, ns, keep, seed, sunk], k) => { const q = new MB(1 << 13); ruinHouse(q, lod, seed, w, d, ns, sunk, keep, true, k === 1); mb.add(q.build(), x, 0, z, a); });
  // the gallery: pillars, a beam along their heads, poles from it to the wall, clay on some of them
  const pillar = (x, z, h = Y) => { T.wash(); mb.box(x - 0.3, -0.5, z - 0.3, x + 0.3, h - 0.34, z + 0.3, lod ? 0 : 0.05); if (h < Y) { T.block(x + 0.02, h - 0.34, z, 0.27, 0.16, 0.27, 0.1, 0.16, -0.2); return; } T.wood(96); mb.box(x - 0.46, h - 0.34, z - 0.36, x + 0.46, h - 0.12, z + 0.36, lod ? 0 : 0.03); };
  for (const [x, h] of [[-3.2, Y], [-0.3, Y], [2.6, Y], [5.3, 3.9]]) pillar(x, -6.6, h); for (const [z, h] of [[-3.5, Y], [-0.4, Y], [2.7, Y], [5.8, Y]]) pillar(-3.2, z, h);
  T.wood(84); T.pole([-3.7, Y, -6.6], [3.1, Y, -6.6], 0.16); T.pole([-3.2, Y + 0.02, -6.3], [-3.2, Y + 0.02, 6.4], 0.16); T.pole([3.3, Y - 0.1, -6.7], [6.2, max(3, lie(6.2, -5.4)) + 0.1, -5.4], 0.15);
  for (let i = 0; i < 7; i++) { if (lod > 1 && i & 1) continue; const x = -2.6 + i * 0.95; T.wood(70 + 80 * rng() | 0); if (i === 5) T.pole([x, Y + 0.2, -9.7], [x + 0.5, lie(x, -6) + 0.2, -5.6], 0.09); else T.pole([x, Y + 0.24, -9.7], [x, Y + 0.24, -6.15], 0.1); }
  for (let i = 0; i < 12; i++) { if (lod > 1 && i & 1) continue; const z = -5.4 + i; T.wood(70 + 80 * rng() | 0); if (i === 8) T.pole([-6.2, Y + 0.2, z], [-2.4, lie(-2.4, z) + 0.3, z + 0.7], 0.09); else T.pole([-6.2, Y + 0.24, z], [-2.75, Y + 0.24, z], 0.1); }
  T.mud(120); mb.box(-3.05, Y + 0.33, -9.5, 0.4, Y + 0.53, -6.2); mb.box(-6, Y + 0.33, -9.5, -3.05, Y + 0.53, 1.2);
  // the court's south wall, worn, and the gate: two piers with a beam across, a slab of clay on it
  const wt = (s) => (x, z) => lie(x, z) + 0.7 + 1.9 * fbm(x / 3.2 + s, z / 3, 3); T.wash(); T.wall([-13, 8.6], [-2.3, 8.6], -0.8, wt(3), 0.6); T.wall([2.3, 8.6], [13, 8.6], -0.8, wt(9), 0.6);
  for (const s of [-1, 1]) { T.wash(); frustum(mb, s * 2, 8.6, 0.85, 0.85, 0.72, 0.72, -0.8, 5.7); mb.box(s * 2 - 0.88, 5.7, 7.72, s * 2 + 0.88, 6.02, 9.48, lod ? 0 : 0.08); }
  T.wood(80); mb.box(-1.9, 5.05, 8.2, 1.9, 5.3, 8.45); mb.box(-1.9, 5.05, 8.7, 1.9, 5.3, 8.95); T.mud(126); mb.box(-1.3, 5.3, 7.95, 1.3, 5.62, 9.25, lod ? 0 : 0.05);
  // in the court: what fell from the east wing, and jars left standing
  if (lod > 1) return; for (let i = 0; i < (lod ? 8 : 20); i++) { const x = 1 + 6.5 * rng(), z = -5 + 12 * rng(), k = 0.16 + 0.3 * rng(); T.mud(130 + 60 * rng() | 0); T.block(x, lie(x, z) + 0.1, z, k * 1.5, k * 0.8, k, rng() * 3, rng() - 0.5, rng() - 0.5); }
  for (const [x, z, a] of [[5.6, 1, 0.5], [4.4, 3.8, -0.3]]) { T.wood(90); T.pole([x + 1.6, lie(x, z) + 1.5, z + a], [x - 2, lie(x - 2, z - a) + 0.05, z - a * 2], 0.12); }
  [[-2.4, 3.9, 1], [-1.7, 5, 0.8], [1.6, -5.4, 0.95]].forEach(([x, z, s], i) => { const q = new MB(256); q.mat = M.PLASTER; q.eb = SPHINX_STONE; q.ea = MUD; q.ec = 86 + i * 14; q.lathe([[0.05, -0.55], [0.3, -0.3], [0.44, 0.1], [0.4, 0.42], [0.2, 0.66], [0.17, 0.8], [0.24, 0.9], [0.19, 0.9], [0.12, 0.7], [0, 0.6]], { seg: lod ? 8 : 14, crease: 40 }); mb.add(leaned(q.build(), 0.2 * (i - 1), 0.25), x, lie(x, z) + 0.3, z, i, s * 1.25); });
}
// the quarter's gate in its mud-brick wall: one tower whole, the other broken open, the wall running down into the sand either
// way. Local x is the way through (east +), z along the wall; floor at y = 0
const GATE = { heaps: [[0.5, -6.5, 5, 1.3], [0.5, 6.8, 5, 1.2], [0, -14, 3.6, 1], [0, -20, 3.6, 1.3], [0, -26, 3.8, 1.3], [0, -32, 4, 1.2], [0, 14, 3.4, 0.9], [0, 19.5, 3.2, 0.8], [0, 26, 3.4, 0.8]] };
function ruinGate(mb, lod, land) {
  const T = ruinTools(mb, lod), rng = RNG(7331), lie = (x, z) => max(0, land(x, z)), tone = 146, e = lod ? 0 : 0.07;
  // battlements round-shouldered, w wide each
  const merlon = (x, y, z, hx, hz, k = 1) => mb.box(x - hx, y - 0.1, z - hz, x + hx, y + 0.88 * k, z + hz, lod > 1 ? 0 : 0.17);
  // the whole tower: a battered base, a guard room with slits over it, a roof on poles, battlements
  T.mud(tone); frustum(mb, 0, -6.7, 4.3, 3.7, 3.75, 3.2, -1.5, 5.9); mb.box(-3.9, 5.9, -10.05, 3.9, 6.2, -3.35, e);
  const top = (x, z) => 9.75 - 0.1 * h2(floor(x * 2), floor(z * 2)), slits = (L, n) => Array.from({ length: n }, (_, i) => { const c = (i + 0.5) * L / n; return [c - 0.24, c + 0.24, 7.15, 8.45]; });
  T.mud(tone + 6); T.wall([-3.4, -9.4], [3.4, -9.4], 6.15, top, 0.5, slits(6.8, 3)); T.wall([-3.4, -4], [3.4, -4], 6.15, top, 0.5, slits(6.8, 3)); T.wall([-3.15, -9.15], [-3.15, -4.25], 6.15, top, 0.5, [[2, 2.9, 6.2, 8.3]], 3); T.wall([3.15, -9.15], [3.15, -4.25], 6.15, top, 0.5, slits(4.9, 2), 3);
  for (let i = 0; i < 6; i++) { if (lod > 1 && i & 1) continue; const x = -2.6 + i * 1.04; T.wood(70 + 70 * rng() | 0); T.pole([x, 8.95, -10], [x, 8.95, -3.4], 0.11); } T.mud(tone - 14); mb.box(-2.95, 9.05, -9.2, 2.95, 9.3, -4.2); T.mud(tone + 6);
  for (const z of [-9.4, -4]) for (let i = 0; i < 5; i++) merlon(-2.95 + i * 1.475, 9.72, z, 0.45, 0.25, h2(i, floor(z)) > 0.24 ? 1 : 0.4); for (const x of [-3.15, 3.15]) for (let i = 0; i < 3; i++) merlon(x, 9.72, -8.05 + i * 1.35, 0.25, 0.4, h2(i + 7, floor(x)) > 0.2 ? 1 : 0.45);
  // the broken one: thick walls about a hollow, coming down to its far side; what they held lies inside
  const worn = (x, z) => { const t = mix(7.4, 2.4, sstep(3, 10.4, z + 0.45 * x)) + 3.4 * (fbm(x / 3 + 4, z / 3 + 1, 3) - 0.46), q = t / 0.55, k = floor(q); return max(0.4, (k + sstep(0.6, 0.95, q - k)) * 0.55); };
  T.mud(tone); T.wall([-4, 3.55], [4, 3.55], -1.5, worn, 1.1, [[5, 6, 1.2, 4.2]]); T.wall([-4, 9.85], [4, 9.85], -1.5, worn, 1.1); T.wall([-3.45, 4.1], [-3.45, 9.3], -1.5, worn, 1.1); T.wall([3.45, 4.1], [3.45, 9.3], -1.5, worn, 1.1);
  T.wood(84); T.pole([-2.4, lie(-2.4, 8) + 0.1, 8.4], [1.6, 4.4, 4.4], 0.13); T.pole([1.8, lie(1.8, 8) + 0.1, 8.7], [0.6, 3.6, 4.3], 0.11);
  // between them: stone jambs, beams across, the wall over the way broken toward the ruined side
  T.stone(); for (const s of [-1, 1]) mb.box(-1.1, -1, s * 2.55 - 0.45, 1.1, 5.4, s * 2.55 + 0.45, lod ? 0 : 0.08); mb.box(-1.0, 5.4, -3.05, 1.0, 6.05, 3.05, lod ? 0 : 0.08);
  T.mud(tone + 4); T.wall([0, -3.4], [0, 3.05], 6.05, (x, z) => 6.3 + 1.75 * sstep(2.4, -0.9, z + 1.6 * (fbm(z / 1.4, 3, 2) - 0.5)), 1.5);
  // its doors: one leaf on its pivot, the other thrown down to the west
  const leaf = (w, h, f) => { const q = new MB(1 << 10), P = ruinTools(q, lod); for (let i = 0; i < 4; i++) { P.wood(66 + 26 * h2(i, f)); q.box(-w / 2 + i * w / 4 + 0.012, 0, -0.06, -w / 2 + (i + 1) * w / 4 - 0.012, h - 0.9 * f * h2(i, 21), 0.06); } P.wood(60); for (const y of [0.18, 0.5, 0.8]) q.box(-w / 2, y * h - 0.12, 0.05, w / 2, y * h + 0.12, 0.15); return q; };
  mb.add(leaf(1.95, 5.2, 1).build(), -1.75, 0, -1.75, PI / 2 + 0.28); mb.add(leaned(leaf(1.95, 5.2, 0).build(), -PI / 2 + 0.2, 0.06), -3.2, lie(-5.4, 0.8) + 0.3, 0.7, PI / 2 + 0.24);
  // the wall: a rampart that sinks away; battlements where it still has its height
  const run = (z0, z1, k, h0) => { const d = z1 < z0 ? -1 : 1, L = abs(z1 - z0), tp = (x, z) => { const t = abs(z - z0) / L; const v = lie(0, z) + mix(h0, -0.7, sstep(0.25, 1, t)) + 3 * (fbm(z / 2.4 + k, 2.5, 3) - 0.45), q = v / 0.5, n = floor(q); return min(5.6, (n + sstep(0.55, 0.95, q - n)) * 0.5 + 0.12 * (h2(floor(z * 1.6), k) - 0.5)); }; T.mud(tone - 4); T.wall([0, z0], [0, z1], -1.5, tp, 2.2);
    for (let s = 0.9; s < L; s += 1.5) { const z = z0 + d * s; if (min(tp(0, z - 0.45), tp(0, z + 0.45)) > 5.55) { T.mud(tone + 2); merlon(0.8, 5.58, z, 0.28, 0.45, h2(floor(s * 2), k) > 0.3 ? 1 : 0.4); } } };
  run(-10.2, -36, 3, 4.6); run(10.4, 21, 8, 2.6); run(23.5, 31, 5, 1.7);
  // rubble at the broken side
  if (lod < 2) for (let i = 0; i < (lod ? 10 : 26); i++) { const a = rng(), x = (rng() - 0.55) * 13, z = 3 + 20 * a * a + rng() * 3, k = 0.18 + 0.42 * rng() * (1 - 0.5 * a); T.mud(tone - 10 + 30 * rng() | 0); T.block(x, lie(x, z) + 0.12, z, k * 1.5, k * 0.8, k, rng() * 3, rng() - 0.5, rng() - 0.5); }
}
// the watchtower on the dune's crest: courses of stone blocks drawing in as they rise, torn open to the south-east, so that its
// floors and stairs show. Floor at y = 0
const WATCH = { H: 19, t: 1.1, heaps: [[0.5, -1, 6.4, 1.5], [6, 4, 4, 0.9], [-1, 6, 4, 0.7]] };
function ruinWatch(mb, lod, land) {
  const T = ruinTools(mb, lod), rng = RNG(8117), { H, t } = WATCH, half = (y) => mix(4.7, 3.9, y / H), ch = lod ? 1.8 : 0.9, bl = lod ? 3.2 : 1.7;
  // how high it still stands at x, z; doors and slits: side (0 east, 1 west, 2 south, 3 north), from, to, heights
  const lim = (x, z) => mix(H + 0.4, 6.4, sstep(-1.6, 5.4, 0.85 * x + 0.62 * z)) + 5 * (fbm(x / 2.6 + 7, z / 2.6 + 2, 2) - 0.46) * sstep(-3.2, 0, 0.85 * x + 0.62 * z), holes = [[1, -1.1, 1.1, 4.4, 7.2], [3, -0.3, 0.3, 8.9, 10.7], [1, -0.3, 0.3, 11.6, 13.4], [3, 0.6, 1.2, 14.3, 16.1], [2, -2.3, -1.7, 8.9, 10.7]];
  T.stone(); for (let c = 0, y = -1; y < H - 0.3; c++, y += ch) { const ym = y + ch / 2, lip = ym > 16.9 && ym < 18 ? 0.24 : 0, h = half(ym) + lip; for (let s = 0; s < 4; s++) { const L = (s < 2) === !(c & 1) ? h : h - t - lip, n = max(2, round(2 * L / bl)), o = c & 2 ? 0.5 : 0; for (let i = 0; i <= n; i++) { const a = -L + 2 * L * clamp((i - o) / n, 0, 1), b = -L + 2 * L * clamp((i + 1 - o) / n, 0, 1); if (b - a < 0.05) continue;
    const sg = s & 1 ? -1 : 1, u = (a + b) / 2, m = sg * (h - t / 2), up = s < 2 ? lim(m, u) : lim(u, m); if (up < ym) continue; const q = holes.find((q) => q[0] === s && ym > q[3] && ym < q[4] && q[1] < b && q[2] > a), j = 0.05 * (h2(c * 9 + i, s) - 0.5), e = !lod && (up < ym + 1.4 || h2(c * 5 + i, s + 9) > 0.4) ? 0.06 : 0;
    for (const [p, r] of q ? [[a, q[1]], [q[2], b]] : [[a, b]]) { if (r - p < 0.06) continue; const f0 = sg > 0 ? h - t - lip : -h - j, f1 = sg > 0 ? h + j : -h + t + lip; const g = lod ? 0 : 0.012; if (s < 2) mb.box(f0, y, p + g, f1, y + ch - g, r - g, e); else mb.box(p + g, y, f0, r - g, y + ch - g, f1, e);
      if (!lod) { const c0 = f0 + 0.05, c1 = f1 - 0.05, k = q ? 0 : 0.02; if (s < 2) mb.box(c0, y + 0.02, p - k + 0.001, c1, y + ch + (up > ym + ch && !q ? 0.02 : -0.03), r + k - 0.001); else mb.box(p - k + 0.001, y + 0.02, c0, r + k - 0.001, y + ch + (up > ym + ch && !q ? 0.02 : -0.03), c1); } /* (a core, or the sun shines through the joints) */ } } } }
  // what is left of its battlements
  for (let s = 0; s < 4; s++) for (let i = 0; i < 4; i++) { const u = -3.2 + i * 2.13, sg = s & 1 ? -1 : 1, x = s < 2 ? sg * 3.55 : u, z = s < 2 ? u : sg * 3.55; if (lim(x, z) < H + 0.2 || h2(i, s + 30) < 0.2) continue; mb.box(x - (s < 2 ? 0.35 : 0.55), H - 0.25, z - (s < 2 ? 0.55 : 0.35), x + (s < 2 ? 0.35 : 0.55), H + 0.9, z + (s < 2 ? 0.55 : 0.35), lod ? 0 : 0.1); }
  // three floors on beams, boards left only by the west wall; the beams over the breach hang down or stop short
  for (const y of [4.3, 10.1, 14.6]) { const w = half(y) - t + 0.25; for (let i = 0; i < 7; i++) { const z = -2.7 + i * 0.9, r = rng(), k = rng(); if (lod > 1 && i & 1) continue; T.wood(66 + 70 * k | 0); if (lim(w, z) > y + 0.5) T.pole([-w, y, z], [w, y, z], 0.13); else if (r < 0.7) T.pole([-w, y, z], [-w + 1.8 + 2.6 * k, y - 0.1 - 0.5 * k, z + 0.2 * (r - 0.35)], 0.13); }
    for (let i = 0; i < 6; i++) { const z0 = -2.95 + i * 0.95; T.wood(92 + 40 * h2(i, floor(y))); if (y > 14 && i < 2) continue; mb.box(-w + 0.27, y + 0.12, z0 + 0.01, -w + 1.9 + 1.5 * h2(i + 5, floor(y)), y + 0.2, z0 + 0.93); } }
  // the stairs: treads let into the north wall, then the west one
  T.stone(); for (let i = 0; i < 10; i++) { const a = 2.5 - i * 0.52, y = 4.95 + i * 0.55, w = half(y) - t; if (lim(a, -w) > y + 0.6) mb.box(a - 0.27, y - 0.2, -w - 0.1, a + 0.27, y, -w + 0.95, lod ? 0 : 0.03); if (i < 9) { const b = 2.4 - i * 0.52, Y = 10.5 + i * 0.45, W = half(Y) - t; mb.box(-W - 0.1, Y - 0.2, b - 0.27, -W + 0.9, Y, b + 0.27, lod ? 0 : 0.03); } }
  // a piece of the wall come down whole, and the rest of the stones down the slope
  T.stone(); const y1 = land(7.6, 5.2); for (const [i, j] of [[0, 0], [1, 0], [0, 1], [1, 1], [0, 2]]) { const a = 0.62, u = -0.85 + i * 1.7, v = j * 0.9; T.block(7.6 + u * cos(a), y1 + 0.35 + v * 0.42 + 0.03 * i, 5.2 - u * sin(a) + v * 0.75, 0.82, 0.43, 0.55, a, 0.95, 0.04); }
  if (lod < 2) for (let i = 0; i < (lod ? 12 : 34); i++) { const a = -0.5 + 2.3 * rng(), r = 4.8 + 11 * rng() ** 1.6, x = r * cos(a), z = r * sin(a), k = 0.28 + 0.42 * rng(); T.block(x, land(x, z) + k * 0.25, z, k * 1.35, k * 0.8, k, rng() * 3, 0.9 * (rng() - 0.5), 0.9 * (rng() - 0.5)); }
}
// the large pieces of the quarter: [builder, x, z, floor's height, yaw]
const ruinOf = (g) => (g.plaza ? [ruinPlaza, ...g.plaza, 0] : g.mansion ? [ruinMansion, ...g.mansion, 0] : g.gate ? [ruinGate, ...g.gate] : g.watch ? [ruinWatch, ...g.watch, 0] : null);
// where a group's sand lies: over the land, heaped against what stands there
const buriedHeaps = (g) => [...g.houses.map(([x, z, , w, d]) => [x, z, (w + d) / 3.2, 1.3 + 0.9 * h2(x, 91)]), ...g.walls.flatMap(([a, b, c, d]) => [0.2, 0.5, 0.8].map((t) => [mix(a, c, t), mix(b, d, t), 3.6, 0.8])), ...(g.temple ? [[0, 0, 8.5, 1.5], [-15, 0, 9, 1.7], [-27, 0, 9, 2.6], [-36, 0, 10, 4.2]].map(([u, v, r, h]) => [g.temple[0] + u * cos(g.temple[2]) + v * sin(g.temple[2]), g.temple[1] - u * sin(g.temple[2]) + v * cos(g.temple[2]), r, h]) : []), ...g.obelisks.map(([x, z]) => [x, z, 3.2, 0.9]), ...(g.plaza ? PLAZA.cols.map(([x, z]) => [g.plaza[0] + x, g.plaza[1] + z, 1.7 + 1.1 * h2(x, z + 5), 0.25 + 0.6 * h2(z, x + 8)]) : []), ...(g.mansion ? MANSION.heaps.map(([x, z, r, h]) => [g.mansion[0] + x, g.mansion[1] + z, r, h]) : []), ...(g.gate ? GATE.heaps.map(([x, z, r, h]) => [g.gate[0] + x * cos(g.gate[3]) + z * sin(g.gate[3]), g.gate[1] - x * sin(g.gate[3]) + z * cos(g.gate[3]), r, h]) : []), ...(g.watch ? WATCH.heaps.map(([x, z, r, h]) => [g.watch[0] + x, g.watch[1] + z, r, h]) : [])];
const buriedSand = (hp, x, z) => { let s = 0; for (const [a, b, r, h] of hp) { const dx = x - a, dz = z - b, u = dx * BWIND[0] + dz * BWIND[1] + 1.05 * r, v = dx * BWIND[1] - dz * BWIND[0], q = (u < 0 ? u / (0.95 * r) : u / (1.75 * r)) ** 2 + (v / (0.95 * r)) ** 2; if (q < 7) s += (h * exp(-q)) ** 3; } return s ** (1 / 3) * (0.8 + 0.4 * fbm(x / 7, z / 7, 2)); };
function meshBuriedSand(g, land, look, mat) { const hp = buriedHeaps(g); return sandSheet(g.c, 12 + max(...hp.map((h) => max(abs(h[0] - g.c[0]), abs(h[1] - g.c[1])) + 2.2 * h[2])), (x, z) => (g.plaza ? max(buriedSand(hp, x, z), plazaSand(g.plaza, x, z, land)) : buriedSand(hp, x, z)), land, look, mat); }
// the ways of that quarter lie under it too, paving showing where it is thin (the whole of it by the outline: STORM)
const waySand = (x, z) => { const e = -polyDist(STORM, x, z); if (e <= 0) return 0; const w = wayAt(x, z), r = hypot(x, z), av = r > 446 && r < 712 ? spokeLat(x, z) * 0.68 : 99, l = min(w ? w[0] : 99, av); if (l > 11) return 0; /* (the avenue's wider and deeper, up its sphinxes) */ return sstep(0, 30, e + 14 * (fbm(x / 9, z / 9, 2) - 0.44)) * (1 - sstep(5.6, 10.8, l + 2.4 * (fbm(x / 6 + 9, z / 6, 2) - 0.44))) * clamp((fbm(x / 15 + 3, z / 15, 3) - 0.31) * 3.4, -0.2, 1.05) * (av < 10 ? mix(1.5, 1, sstep(7, 10, av)) : 1); };
// a sheet of sand over the land about c, thick(x, z) deep, tucked under it where there is none
function sandSheet(c, R, thick, land, look, mat = M.TERRAIN) {
  const mb = new MB(1 << 14), st = LV > 1 ? 2.4 : 1.6, n = ceil(2 * R / st), Y = [], E = [], id = new Map(); mb.mat = mat; mb.ea = mb.eb = 0; mb.ec = 128;
  for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) { const x = c[0] - R + i * st, z = c[1] - R + j * st, s = thick(x, z); E.push(s); Y.push(land(x, z) + (s > 0.12 ? s : s - 0.5 * (1 - s / 0.12))); }
  const at = (i, j) => clamp(j, 0, n) * (n + 1) + clamp(i, 0, n), V = (i, j) => { const k = at(i, j); if (!id.has(k)) { const N = vnorm([Y[at(i - 1, j)] - Y[at(i + 1, j)], 2 * st, Y[at(i, j - 1)] - Y[at(i, j + 1)]]), x = i * st - R, z = j * st - R, t = sstep(0.9, 0.15, E[k]), L = look ? look(x + c[0], z + c[1]) : null; if (L) { mb.ea = round(mix(clamp((1 - N[1]) * 400, 0, 255), L[1], t)); mb.eb = round(L[2] * t); mb.ec = round(mix(128, L[3], t)); } id.set(k, mb.v(x, Y[k], z, ...(L ? vnorm(N.map((v, q) => mix(v, L[0][q], t))) : N))); } return id.get(k); };
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) if (max(E[at(i, j)], E[at(i + 1, j)], E[at(i, j + 1)], E[at(i + 1, j + 1)]) > 0.12) mb.quad(V(i, j), V(i, j + 1), V(i + 1, j + 1), V(i + 1, j));
  return mb.build();
}
function meshBuried(g, lod, land) {
  const mb = new MB(1 << 15), put = (f, x, z, yaw, sunk) => { const q = new MB(1 << 13); f(q); mb.add(q.build(), x - g.c[0], land(x, z) - sunk, z - g.c[1], yaw); };
  g.houses.forEach((h) => { const [x, z, yaw, w, d, keep] = h, sunk = ruinSunk(h); put((q) => ruinHouse(q, lod, (x * 3 + z * 7) & 1023, w, d, 2, sunk, keep, ruinWash(h)), x, z, yaw, sunk); }); if (g.temple) put((q) => ruinTemple(q, lod, g.temple[3]), g.temple[0], g.temple[1], g.temple[2], g.temple[3]);
  const big = ruinOf(g); if (big) { const [f, x, z, y, a] = big, q = new MB(1 << 14), c = cos(a), s = sin(a); f(q, lod, (u, v) => land(x + u * c + v * s, z - u * s + v * c) - y); mb.add(q.build(), x - g.c[0], y, z - g.c[1], a); }
  const T = ruinTools(mb, lod); g.walls.forEach(([a, b, c, d], k) => { const h = 1.1 + 0.6 * h2(a, b); T.mud(128 + k * 9); const o = [g.c[0], g.c[1]], y0 = min(land(a, b), land(c, d), land((a + c) / 2, (b + d) / 2)) - 1.5; T.wall([a - o[0], b - o[1]], [c - o[0], d - o[1]], y0, (x, z) => land(x + o[0], z + o[1]) + 0.5 + h * 1.9 * fbm(x / 3.5 + k * 5, z / 3.5, 3) - 0.2, 0.55); });
  g.obelisks.forEach(([x, z]) => { const h = 11 + 2 * h2(x, z), a = 0.3 * (h2(z, 3) - 0.5), b = 0.12 + 0.12 * h2(x, 7); mb.add(leaned(meshObelisk(h, h * 0.062, true), a, b), x - g.c[0], land(x, z) - h * 0.18, z - g.c[1], 0.4); });
  if (lod < 2) g.houses.filter((h) => h2(h[0], h[1] + 9) > 0.45).map((h) => [h[0] - cos(h[2]) * (h[3] / 2 + 1.1) + 0.8 * sin(h[2]), h[1] + sin(h[2]) * (h[3] / 2 + 1.1) + 0.8 * cos(h[2])]).forEach(([x, z], i) => { const q = new MB(256), s = 0.8 + 0.3 * h2(i, 3); q.mat = M.PLASTER; q.eb = SPHINX_STONE; q.ea = MUD; q.ec = 80 + i * 9; q.lathe([[0.05, -0.55], [0.3, -0.3], [0.44, 0.1], [0.4, 0.42], [0.2, 0.66], [0.17, 0.8], [0.24, 0.9], [0.19, 0.9], [0.12, 0.7], [0, 0.6]], { seg: lod ? 8 : 14, crease: 40 }); mb.add(leaned(q.build(), 0.5 * (h2(i, 5) - 0.5), 0.4), x - g.c[0], land(x, z) + 0.35 + buriedSand(buriedHeaps(g), x, z), z - g.c[1], i, s); });
  return mb.build();
}

// ======== the works in the buried quarter: carts, hand tools, what holds the walls and the sand ========
// each piece stands about its own origin, y = 0 on the ground, facing +x: WORKS[name](T, lod, option)
function workTools(mb, lod, seed = 1) {
  const T = ruinTools(mb, lod), rng = RNG(seed * 131 + 7), n0 = lod > 1 ? 6 : lod ? 9 : 18; T.mb = mb; T.rng = rng; T.timber = (a = 70, b = 130) => T.wood(a + (b - a) * rng() | 0); T.rope = () => paint2(mb, REED); T.reed = () => { mb.mat = M.PLASTER; mb.eb = SPHINX_STONE; mb.ea = CLOTH; mb.ec = 190 + 50 * rng() | 0; }; T.red = () => { mb.mat = M.PLASTER; mb.eb = SPHINX_STONE; mb.ea = CLOTH; mb.ec = 60; }; T.sand = () => T.mud(236); T.metal = () => { mb.mat = M.GOLD; mb.eb = DARKMETAL; mb.ea = 0; };
  T.beam = (a, b, w, h = w) => { const d = vnorm(b.map((v, k) => v - a[k])), s = vnorm(vcross(d, abs(d[1]) < 0.95 ? [0, 1, 0] : [1, 0, 0])), u = vcross(s, d), P = (p, i, j) => p.map((v, k) => v + s[k] * i * w / 2 + u[k] * j * h / 2), m = (v) => v.map((c) => -c); T.Q([P(a, -1, -1), P(b, -1, -1), P(b, -1, 1), P(a, -1, 1)], m(s)); T.Q([P(a, 1, -1), P(b, 1, -1), P(b, 1, 1), P(a, 1, 1)], s); T.Q([P(a, -1, -1), P(b, -1, -1), P(b, 1, -1), P(a, 1, -1)], m(u)); T.Q([P(a, -1, 1), P(b, -1, 1), P(b, 1, 1), P(a, 1, 1)], u); T.Q([P(a, -1, -1), P(a, 1, -1), P(a, 1, 1), P(a, -1, 1)], m(d)); T.Q([P(b, -1, -1), P(b, 1, -1), P(b, 1, 1), P(b, -1, 1)], d); };
  T.disc = (x, y, z, r, h) => { for (const s of [-1, 1]) mb.poly(Array.from({ length: n0 }, (_, i) => { const t = -s * i / n0 * TAU; return [x + r * cos(t), y - r * sin(t), z + s * h]; }), [0, 0, s], 1); const id = Array.from({ length: n0 + 1 }, (_, i) => { const t = i / n0 * TAU, c = cos(t), e = sin(t); return [mb.v(x + r * c, y + r * e, z - h, c, e, 0), mb.v(x + r * c, y + r * e, z + h, c, e, 0)]; }); for (let i = 0; i < n0; i++) mb.quad(id[i][0], id[i + 1][0], id[i + 1][1], id[i][1]); };
  // a heap, hx by hz, h high; a coil and a line of rope; a lashing round p
  T.heap = (x, y, z, hx, hz, h, k = 2) => { const a = lod ? 5 : 9, id = [], Y = (u, v) => h * max(0, 1 - abs(u) ** k) * max(0, 1 - abs(v) ** k) * (0.85 + 0.3 * fbm(x + u * 2 + 4, z + v * 2, 2)); for (let j = 0; j <= a; j++) for (let i = 0; i <= a; i++) { const u = i / a * 2 - 1, v = j / a * 2 - 1, e = 0.05; id.push(mb.v(x + u * hx, y + Y(u, v), z + v * hz, ...vnorm([(Y(u - e, v) - Y(u + e, v)) / hx, 2 * e, (Y(u, v - e) - Y(u, v + e)) / hz]))); } for (let j = 0; j < a; j++) for (let i = 0; i < a; i++) { const q = j * (a + 1) + i; mb.quad(id[q], id[q + a + 1], id[q + a + 2], id[q + 1]); } };
  T.line = (P, r = 0.025) => { T.rope(); for (let i = 1; i < P.length; i++) T.pole(P[i - 1], P[i], r); };
  T.coil = (x, y, z, r) => { if (lod > 1) return; T.rope(); for (let k = 0; k < 4; k++) { const q = r * (1 - 0.09 * (k & 1)), n = lod ? 8 : 14; for (let i = 0; i < n; i++) { const a = i / n * TAU, b = (i + 1) / n * TAU; T.beam([x + q * cos(a), y + 0.03 + k * 0.045, z + q * sin(a)], [x + q * cos(b), y + 0.03 + k * 0.045, z + q * sin(b)], 0.055); } } };
  T.lash = (p, r = 0.1) => { if (lod) return; T.rope(); mb.lathe([[0, -0.075], [r * 0.8, -0.07], [r, -0.04], [r, 0.04], [r * 0.8, 0.07], [0, 0.075]], { seg: 8, cx: p[0], cy: p[1], cz: p[2], crease: 80 }); };
  T.jar = (x, y, z, k = 1, t = 96) => { T.mud(t); const q = [[0.05, 0], [0.26, 0.2], [0.38, 0.55], [0.34, 0.85], [0.17, 1.05], [0.15, 1.17], [0.21, 1.25], [0.16, 1.25], [0.1, 1.05], [0, 1]]; mb.lathe(q.map(([a, b]) => [a * k, b * k]), { seg: lod ? 7 : 14, cx: x, cy: y, cz: z, crease: 40 }); };
  T.basket = (x, y, z, k = 1, full = true) => { T.reed(); mb.lathe([[0, 0], [0.24, 0], [0.33, 0.18], [0.36, 0.4], [0.39, 0.41], [0.39, 0.46], [0.34, 0.46], [0.3, 0.3], [0, 0.28]].map(([a, b]) => [a * k, b * k]), { seg: lod ? 7 : 14, cx: x, cy: y, cz: z, crease: 35 }); if (full) { T.sand(); mb.lathe([[0.33, 0.4], [0.2, 0.52], [0, 0.6]].map(([a, b]) => [a * k, b * k]), { seg: lod ? 7 : 12, cx: x, cy: y, cz: z, crease: 80 }); } if (!lod) for (const s of [-1, 1]) T.line([[x + s * 0.36 * k, y + 0.42 * k, z - 0.12 * k], [x + s * 0.42 * k, y + 0.58 * k, z], [x + s * 0.36 * k, y + 0.42 * k, z + 0.12 * k]], 0.018); };
  T.bricks = (x, y, z, nx, ny, nz, loose = 0.02) => { const a = 0.34, b = 0.13, c = 0.17; if (lod > 1) { T.mud(128); mb.box(x - nx * a / 2, y, z - nz * c / 2, x + nx * a / 2, y + ny * b, z + nz * c / 2); return; } for (let j = 0; j < ny; j++) for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) { if (j === ny - 1 && rng() < 0.25) continue; if (j < ny - 1 && i && k && i < nx - 1 && k < nz - 1) continue; T.mud(112 + 46 * rng() | 0); const X = x + (i - (nx - 1) / 2) * a + loose * (rng() - 0.5), Z = z + (k - (nz - 1) / 2) * c + loose * (rng() - 0.5); mb.box(X - a / 2 + 0.008, y + j * b, Z - c / 2 + 0.008, X + a / 2 - 0.008, y + j * b + b - 0.008, Z + c / 2 - 0.008); } };
  // put another drawing in, leaned and turned
  T.put = (f, x, y, z, yaw = 0, a = 0, b = 0, k = 1) => { const q = new MB(1 << 11); f(workTools(q, lod, (seed * 7 + x * 13 + z * 29 | 0) & 1023)); mb.add(leaned(q.build(), a, b), x, y, z, yaw, k); };
  return T;
}
// hand tools lying along +x from the hand's end, about 0
const HAND = {
  hoe: (T) => { T.timber(80, 120); T.beam([-0.55, 0.05, 0], [0.5, 0.05, 0], 0.05, 0.06); T.timber(60, 90); T.beam([0.44, 0.03, 0], [0.12, 0.05, 0.42], 0.13, 0.035); T.line([[0.2, 0.06, 0], [0.22, 0.06, 0.28]], 0.016); T.lash([0.44, 0.05, 0], 0.07); },
  shovel: (T) => { T.timber(90, 130); T.pole([-0.8, 0.05, 0], [0.45, 0.05, 0], 0.024); T.timber(66, 100); T.beam([0.4, 0.045, 0], [0.62, 0.035, 0], 0.2, 0.03); T.beam([0.62, 0.035, 0], [0.9, 0.05, 0], 0.27, 0.025); },
  broom: (T) => { T.timber(80, 110); T.pole([-0.7, 0.06, 0], [0.4, 0.06, 0], 0.02); T.rope(); T.beam([0.32, 0.06, 0], [0.5, 0.06, 0], 0.09, 0.07); T.reed(); for (let i = -2; i < 3; i++) T.beam([0.46, 0.055 + 0.006 * abs(i), i * 0.02], [0.95 - 0.03 * abs(i), 0.035, i * 0.085], 0.075, 0.02); },
  adze: (T) => { T.timber(70, 100); T.pole([-0.4, 0.05, 0], [0.24, 0.05, 0], 0.022); T.beam([0.2, 0.05, 0], [0.3, 0.05, 0.16], 0.05, 0.05); T.metal(); T.beam([0.26, 0.05, 0.1], [0.36, 0.05, 0.3], 0.07, 0.014); T.lash([0.28, 0.05, 0.13], 0.045); },
  mallet: (T) => { T.timber(96, 130); T.pole([-0.2, 0.08, 0], [0.05, 0.08, 0], 0.024); T.pole([0.04, 0.08, 0], [0.28, 0.08, 0], 0.08); },
  chisel: (T) => { T.metal(); T.beam([-0.16, 0.02, 0], [0.12, 0.02, 0], 0.028, 0.028); T.beam([0.12, 0.02, 0], [0.2, 0.012, 0], 0.045, 0.012); },
};
const WORKS = {
  // an ox cart at rest on its pole: big (o.k 1) or a hand cart with two shafts (o.hand); its load: sand, bricks, boards, none
  cart(T, lod, o = {}) {
    const h = o.hand, L = h ? 0.72 : 1.3, W = h ? 0.42 : 0.62, R = h ? 0.42 : 0.62, y = h ? 0.1 : 0.16, reach = h ? 2.05 : 3.9, lean = (R + (h ? 0.05 : 0.1) - 0.05) / reach;
    T.put((U) => { const mb = U.mb, up = h ? 0.34 : 0.46;
      U.timber(56, 80); U.pole([0, 0, -W - 0.3], [0, 0, W + 0.3], 0.055); for (const s of [-1, 1]) { const z = s * (W + 0.16); U.timber(76, 104); U.disc(0, 0, z, R, 0.045); if (lod < 2) { U.timber(50, 70); for (const q of [-0.36, 0.36]) U.beam([q * R, -R * 0.78, z + s * 0.055], [q * R, R * 0.78, z + s * 0.055], 0.09, 0.035); U.pole([0, 0, z], [0, 0, z + s * 0.14], 0.11); U.timber(40, 54); U.beam([-0.02, -0.12, z + s * 0.16], [0.02, 0.12, z + s * 0.16], 0.035); } }
      for (const s of [-1, 1]) { U.timber(70, 100); U.beam([-L, y - 0.05, s * W * 0.72], [h ? reach : L, y - 0.05, s * W * 0.72], 0.08, 0.1); }
      const n = h ? 5 : 8; for (let i = 0; i < n; i++) { U.timber(84, 150); const a = -L + 2 * L * i / n; mb.box(a + 0.008, y, -W, a + 2 * L / n - 0.008, y + 0.045, W); }
      for (const s of [-1, 1]) { for (let i = 0; i < 4; i++) { U.timber(66, 90); const x = -L + 0.05 + (2 * L - 0.1) * i / 3; U.beam([x, y, s * (W - 0.03)], [x, y + up + 0.08, s * (W + 0.03)], 0.055); } for (let i = 0; i < (h ? 2 : 3); i++) { U.timber(80, 140); const v = y + 0.1 + i * (h ? 0.17 : 0.155), k = 0.06 * (v - y) / up; U.beam([-L, v, s * (W - 0.055 + k)], [L, v, s * (W - 0.055 + k)], 0.03, h ? 0.13 : 0.12); } }
      for (const s of o.open ? [1] : [-1, 1]) for (let i = 0; i < 2; i++) { U.timber(80, 130); U.beam([s * (L - 0.03), y + 0.12 + i * 0.17, -W], [s * (L - 0.03), y + 0.12 + i * 0.17, W], 0.03, 0.13); }
      if (h) { U.timber(70, 90); U.pole([reach - 0.06, y - 0.05, -W * 0.72 - 0.08], [reach - 0.06, y - 0.05, W * 0.72 + 0.08], 0.03); } else { U.timber(64, 84); U.pole([-0.2, y - 0.09, 0], [reach, y - 0.09, 0], 0.065); U.pole([reach - 0.25, y, -0.85], [reach - 0.25, y, 0.85], 0.055); U.lash([reach - 0.25, y - 0.04, 0], 0.13); if (!lod) for (const s of [-1, 1]) U.line([[reach - 0.25, y, s * 0.3], [reach - 0.27, y - 0.2, s * 0.36], [reach - 0.27, y - 0.2, s * 0.62], [reach - 0.25, y, s * 0.68]], 0.022); }
      if (o.load === 'sand') { U.sand(); mb.box(-L + 0.05, y + 0.04, -W + 0.06, L - 0.05, y + up * 0.62, W - 0.06); U.heap(0, y + up * 0.62, 0, L - 0.05, W - 0.06, up * 0.62); } if (o.load === 'bricks') U.bricks(-0.05, y + 0.05, 0, h ? 3 : 6, h ? 3 : 4, h ? 4 : 6, 0.015);
      if (o.load === 'boards') for (let i = 0; i < 9; i++) { U.timber(80, 165); const q = i % 4 - 1.5, e = floor(i / 4); U.beam([-L - 0.7 + 0.3 * U.rng(), y + 0.08 + e * 0.065, q * 0.27], [L + 0.4 + 0.4 * U.rng(), y + 0.08 + e * 0.065, q * 0.27 + 0.03 * U.rng()], 0.24, 0.055); }
    }, 0, R, 0, 0, 0, -lean);
  },
  // a sledge with a squared stone roped on, its towing line laid out before it
  sledge(T, lod, o = {}) {
    for (const s of [-1, 1]) { T.timber(64, 90); T.beam([-1.5, 0.09, s * 0.5], [1.25, 0.09, s * 0.5], 0.14, 0.18); T.beam([1.2, 0.09, s * 0.5], [1.7, 0.34, s * 0.5], 0.14, 0.16); } for (const x of [-1.25, -0.55, 0.2, 0.95]) { T.timber(76, 110); T.beam([x, 0.23, -0.66], [x, 0.23, 0.66], 0.13, 0.1); } T.timber(70, 90); T.pole([1.55, 0.3, -0.64], [1.55, 0.3, 0.64], 0.05);
    if (o.load === 'bricks') T.bricks(-0.2, 0.28, 0, 5, 5, 6); else if (o.load === 'jars') { for (let i = 0; i < 3; i++) for (const s of [-1, 1]) T.jar(-1 + i * 0.75, 0.22, s * 0.3, 0.72, 84 + 18 * i); T.line([[-1.35, 0.72, 0], [-1.2, 0.72, 0.6], [0.75, 0.72, 0.6], [0.9, 0.72, 0], [0.75, 0.72, -0.6], [-1.2, 0.72, -0.6], [-1.35, 0.72, 0]], 0.022); }
    else { T.stone(); T.mb.box(-1.15, 0.28, -0.48, 0.75, 1.12, 0.48, lod ? 0 : 0.05); if (lod < 2) for (const x of [-0.75, 0.35]) T.line([[x, 0.2, -0.6], [x, 1.14, -0.5], [x, 1.14, 0.5], [x, 0.2, 0.6]], 0.03); }
    if (lod < 2) T.line([[1.55, 0.32, 0], [2.2, 0.04, 0.1], [3, 0.03, -0.25], [3.8, 0.03, 0.15], [4.7, 0.03, -0.1]], 0.032); if (lod < 2) T.coil(5.05, 0, -0.1, 0.34);
  },
  // a hand-barrow for two, with its bricks
  barrow(T, lod, o = {}) { for (const s of [-1, 1]) { T.timber(74, 104); T.pole([-1.25, 0.15, s * 0.33], [1.25, 0.15, s * 0.33], 0.035); for (const x of [-0.5, 0.5]) T.beam([x, 0, s * 0.33], [x, 0.14, s * 0.33], 0.06); } for (let i = 0; i < 6; i++) { T.timber(84, 150); T.beam([-0.6 + i * 0.24, 0.2, -0.42], [-0.6 + i * 0.24, 0.2, 0.42], 0.2, 0.035); } if (o.load === 'baskets') { T.basket(-0.33, 0.22, 0, 0.8); T.basket(0.35, 0.22, 0.02, 0.8); } else T.bricks(0, 0.22, 0, 3, 3, 4); },
  // tools leaned on a rail between two posts, others on a mat before it
  tools(T, lod) {
    for (const z of [-1.3, 1.3]) { T.timber(66, 86); T.beam([0, -0.4, z], [0, 1.15, z], 0.09); T.beam([-0.5, 0, z], [0, 0.7, z], 0.07); } T.timber(80, 110); T.pole([0, 1.06, -1.5], [0, 1.06, 1.5], 0.045); for (const z of [-1.3, 1.3]) T.lash([0, 1.06, z], 0.1); if (lod > 1) return;
    [['shovel', -1, 0.82], ['shovel', -0.62, 0.8], ['hoe', -0.2, 0.6], ['hoe', 0.25, 0.58], ['broom', 0.65, 0.74], ['shovel', 1, 0.82]].forEach(([k, z, h], i) => T.put((U) => HAND[k](U), 0.27, h * (k === 'hoe' ? 0.92 : 1), z, 0, 0.05 * (i - 2.5), (k === 'hoe' ? 1 : -1) * 1.24 + (k === 'hoe' ? PI * 0 : 0)));
    T.red(); T.mb.box(0.75, 0, -1.2, 2.05, 0.03, 0.9); T.put(HAND.adze, 1.1, 0.03, -0.9, 0.3); T.put(HAND.adze, 1.55, 0.03, -0.8, 0.5); T.put(HAND.mallet, 1.2, 0.03, -0.3, 0.7); T.put(HAND.mallet, 1.65, 0.03, -0.25, -0.4); for (let i = 0; i < 4; i++) T.put(HAND.chisel, 1.1 + i * 0.16, 0.03, 0.25 + 0.03 * i, 1.4 + 0.08 * i); T.coil(1.4, 0, 1.45, 0.3); T.basket(0.5, 0, 1.85, 1); T.basket(1.05, 0, 2.15, 0.9, false);
    // the mason's level, a plumb line in an A of laths
    T.put((U) => { U.timber(110, 140); U.beam([-0.42, 0, 0], [0, 0.72, 0], 0.05, 0.04); U.beam([0.42, 0, 0], [0, 0.72, 0], 0.05, 0.04); U.beam([-0.25, 0.28, 0], [0.25, 0.28, 0], 0.045, 0.035); U.line([[0, 0.7, 0.04], [0, 0.24, 0.04]], 0.008); U.stone(); U.mb.box(-0.03, 0.14, 0.01, 0.03, 0.24, 0.07); }, 0.55, 0, -1.8, 0.5, -0.12, 0);
  },
  // mud bricks made on the spot: the pit, straw, moulds, bricks laid out to dry and those ready
  brickyard(T, lod) {
    const mb = T.mb; T.mud(88); mb.lathe([[1.75, 0], [1.5, 0.16], [1.25, 0.2], [1.08, 0.1], [1.05, 0.03]], { seg: lod ? 10 : 22, cx: -2.4, cz: 0, crease: 70 }); T.mud(52); mb.poly(Array.from({ length: 16 }, (_, i) => [-2.4 + 1.12 * cos(-i / 16 * TAU), 0.07, 1.12 * sin(-i / 16 * TAU)]), [0, 1, 0], 1);
    T.reed(); T.heap(-2.6, 0, -2.6, 0.95, 0.75, 0.75); T.jar(-0.95, 0, -1.5, 0.9, 88); T.jar(-0.45, 0, -1.95, 0.75, 110);
    if (lod > 1) { T.mud(130); mb.box(0.1, 0, -1.4, 3.3, 0.1, 1.5); } else for (let j = 0; j < 8; j++) for (let i = 0; i < 6; i++) { if (i === 5 && j > 5) continue; T.mud((j < 3 ? 82 : 128) + 26 * T.rng() | 0); const x = 0.25 + i * 0.52 + 0.03 * T.rng(), z = -1.35 + j * 0.36 + 0.03 * T.rng(); mb.box(x, -0.02, z, x + 0.34, 0.12, z + 0.17); }
    for (const [x, z, a] of [[2.95, 1.35, 0.2], [-0.35, 0.9, -0.5]]) T.put((U) => { U.timber(90, 120); for (const s of [-1, 1]) { U.beam([-0.24, 0.07, s * 0.11], [s < 0 ? 0.24 : 0.62, 0.07, s * 0.11], 0.03, 0.14); U.beam([s * 0.2, 0.07, -0.12], [s * 0.2, 0.07, 0.12], 0.03, 0.14); } }, x, 0, z, a);
    T.bricks(1.2, 0, 2.45, 5, 6, 4); T.bricks(3.1, 0, 2.5, 3, 4, 4); if (lod < 2) T.put(HAND.hoe, -1.5, 0.12, 0.9, 0.8, 0, -0.12);
  },
  // mats on stakes against the blown sand, o.n panels along z, the wind from +x; braced behind
  windbreak(T, lod, o = {}) { const n = o.n || 4; for (let i = 0; i < n; i++) { const z = (i - (n - 1) / 2) * 2.15, w = 1.02, h = 1.65 + 0.2 * T.rng(), t = 0.12 * (T.rng() - 0.5); T.put((U) => { U.reed(); U.beam([0, 0.02, 0], [0, h, 0], 2 * w, 0.02); if (lod < 2) { for (let k = 0; k < 5; k++) { U.reed(); U.beam([0.018, 0.2 + k * (h - 0.3) / 4, -w], [0.018, 0.2 + k * (h - 0.3) / 4, w], 0.03, 0.05); } for (const y of [0.35, h - 0.2]) { U.timber(80, 120); U.pole([-0.045, y, -w - 0.06], [-0.045, y, w + 0.06], 0.026); } } }, 0, 0, z, t, 0, 0.1 + 0.08 * T.rng()); }
    for (let i = 0; i <= n; i++) { const z = (i - n / 2) * 2.15; T.timber(64, 92); T.pole([-0.1, -0.5, z], [-0.3, 2.05 + 0.2 * T.rng(), z], 0.05); T.pole([-1.35, -0.2, z + 0.1], [-0.26, 1.45, z], 0.04); T.lash([-0.24, 1.45, z], 0.09); } },
  // a wall shored: raking beams from sleepers in the sand to a board on it, which stands along z at x = 0, the wall beyond (-x)
  shore(T, lod, o = {}) { const H = o.h || 3.4, n = o.n || 3; for (let i = 0; i < n; i++) { const z = (i - (n - 1) / 2) * 1.5; T.timber(84, 120); T.beam([0.05, 0.4, z], [0.05, H + 0.3, z], 0.34, 0.09); T.timber(62, 90); T.beam([H * 0.62, 0.05, z], [0.12, H - 0.15, z], 0.17, 0.17); if (H > 2.6) T.beam([H * 0.62 - 0.2, 0.05, z], [0.12, H * 0.5, z], 0.13, 0.13); T.timber(70, 100); T.beam([0.12, H - 0.02, z], [0.32, H - 0.02, z], 0.24, 0.1); T.pole([H * 0.62 + 0.22, -0.4, z], [H * 0.62 + 0.16, 0.42, z], 0.05); } T.timber(76, 110); T.beam([H * 0.62, 0.05, -(n - 1) * 0.75 - 0.6], [H * 0.62, 0.05, (n - 1) * 0.75 + 0.6], 0.34, 0.12); T.beam([H * 0.33, H * 0.5, -(n - 1) * 0.75 - 0.3], [H * 0.33, H * 0.5, (n - 1) * 0.75 + 0.3], 0.05, 0.15); },
  // a scaffold of lashed poles, o.f floors, a ladder and a basket on its line
  scaffold(T, lod, o = {}) { const f = o.f || 2, L = 1.9, W = 0.75, H = f * 2 + 1.1; for (const z of [-L, 0, L]) for (const x of [-W, W]) { T.timber(66, 100); T.pole([x, -0.5, z], [x + 0.06 * (T.rng() - 0.5), H + 0.3 * T.rng(), z + 0.08 * (T.rng() - 0.5)], 0.055); }
    for (let k = 1; k <= f; k++) { const y = k * 2; for (const x of [-W - 0.08, W + 0.08]) { T.timber(74, 110); T.pole([x, y, -L - 0.35], [x, y + 0.03, L + 0.35], 0.045); T.pole([x, y + 0.95, -L - 0.2], [x, y + 0.95, L + 0.25], 0.032); } for (const z of [-L, 0, L]) { T.timber(74, 110); T.pole([-W - 0.3, y + 0.08, z + 0.09], [W + 0.3, y + 0.08, z + 0.09], 0.04); for (const x of [-W, W]) T.lash([x, y + 0.03, z], 0.11); } for (let i = 0; i < 5; i++) { T.timber(92, 165); const x = -W + 0.14 + i * 0.3; T.beam([x, y + 0.15, -L - 0.25 + 0.2 * T.rng()], [x, y + 0.15, L + 0.1 + 0.2 * T.rng()], 0.27, 0.05); } }
    T.timber(70, 100); T.pole([W + 0.1, 0.1, -L], [W + 0.1, 2 * f, L], 0.035); T.pole([-W - 0.1, 0.1, L], [-W - 0.1, 2 * f, -L], 0.035);
    for (const s of [-1, 1]) { T.timber(80, 110); T.pole([W + 1.15, -0.1, 1.1 + s * 0.24], [W + 0.12, 2.95, 1.1 + s * 0.22], 0.035); } if (lod < 2) for (let i = 0; i < 8; i++) { const t = (i + 0.7) / 8.6; T.timber(90, 130); T.pole([mix(W + 1.15, W + 0.12, t), mix(-0.1, 2.95, t), 0.82], [mix(W + 1.15, W + 0.12, t), mix(-0.1, 2.95, t), 1.38], 0.022); }
    if (lod > 1) return; T.timber(66, 84); T.pole([-W, H - 0.25, -L + 0.35], [W + 0.95, H - 0.1, -L + 0.35], 0.05); T.line([[W + 0.8, H - 0.12, -L + 0.35], [W + 0.8, 1.5, -L + 0.35]], 0.018); T.basket(W + 0.8, 0.95, -L + 0.35, 0.85); for (const s of [-1, 1]) T.line([[W + 0.8, 1.7, -L + 0.35], [W + 0.8 + s * 0.31, 1.32, -L + 0.35]], 0.014); T.basket(0.1, 2.18, 0.5, 0.75); T.bricks(-0.15, 2.18, -0.9, 2, 3, 3); T.jar(-0.35, 2.18, 1.35, 0.5); },
  // sheer legs over a stone, levers under it
  sheers(T, lod, o = {}) { const P = [0, 5, 0]; for (let i = 0; i < 3; i++) { const a = i / 3 * TAU + 0.5; T.timber(62, 90); T.pole([2 * cos(a), -0.3, 2 * sin(a)], [-0.14 * cos(a), 5.3, -0.14 * sin(a)], 0.09); } if (lod < 2) { T.rope(); T.mb.lathe([[0, -0.21], [0.2, -0.2], [0.27, -0.1], [0.27, 0.12], [0.2, 0.2], [0, 0.21]], { seg: 9, cy: 5, crease: 80 }); }
    T.line([[0, 4.85, 0], [0, 2.3, 0]], 0.045); T.line([[0, 4.8, 0.08], [1.5, 1.1, 2.3], [2.2, 0.05, 3.1]], 0.03); if (o.drum) { T.mb.mat = M.MARBLE; T.mb.eb = GLYPH; T.mb.ea = 0; T.mb.lathe([[0, 0.7], [0.78, 0.7], [0.8, 0.76], [0.78, 1.75], [0, 1.75]], { seg: lod ? 9 : 18, crease: 40 }); T.mb.eb = 0; } else { T.stone(); T.mb.box(-0.65, 0.75, -0.5, 0.65, 1.7, 0.5, lod ? 0 : 0.06); } const r = o.drum ? 0.82 : 0.68, q = o.drum ? 0.82 : 0.53, lo = o.drum ? 0.67 : 0.72; for (const s of [-1, 1]) { T.line([[0, 2.35, 0], [s * r, 1.72, 0], [s * r, lo, 0], [0, lo, 0]], 0.032); T.line([[0, 2.35, 0], [0, 1.72, s * q], [0, lo, s * q], [0, lo, 0]], 0.032); }
    T.timber(70, 96); T.pole([-2.9, 0.75, -0.5], [-0.5, 0.06, -0.15], 0.06); T.pole([-2.5, 0.06, 1.3], [0.2, 0.06, 1.75], 0.06); T.beam([-0.9, 0.08, -0.6], [-0.9, 0.08, 0.3], 0.2, 0.16); T.coil(2.3, 0, 3.25, 0.32); },
  // an awning over the foreman's table, water jars in a stand
  awning(T, lod) { const h = [2.35, 2.2, 2.05, 2.25], X = 1.9, Z = 1.45, c = [[-X, -Z], [X, -Z], [X, Z], [-X, Z]]; c.forEach(([x, z], i) => { T.timber(70, 96); T.pole([x * 1.03, -0.5, z * 1.03], [x, h[i] + 0.15, z], 0.05); T.line([[x, h[i], z], [x * 1.65, 0, z * 1.55]], 0.016); T.timber(60, 80); T.beam([x * 1.68, -0.2, z * 1.58], [x * 1.63, 0.22, z * 1.52], 0.06); });
    const n = lod ? 5 : 10, Y = (u, v) => mix(mix(h[0], h[1], u), mix(h[3], h[2], u), v) - 0.32 * sin(PI * u) * sin(PI * v) - 0.1 * (4 * u * (1 - u) + 4 * v * (1 - v)) * 0.5, e = 0.02; for (const sd of [1, -1]) for (let i = 0; i < n; i++) { if (i % 4 === 1) T.red(); else { T.reed(); T.mb.ec = 215; } const row = [0, 1].map((k) => Array.from({ length: n + 1 }, (_, j) => { const u = (i + k) / n, v = j / n, g = vnorm([(Y(u - e, v) - Y(u + e, v)) / (4 * X * e) * 1, 1, (Y(u, v - e) - Y(u, v + e)) / (4 * Z * e)]); return T.mb.v(-X + 2 * X * u, Y(u, v) + (sd > 0 ? 0.003 : 0), -Z + 2 * Z * v, ...g.map((w) => w * sd)); })); for (let j = 0; j < n; j++) T.mb.quad(row[0][j], row[1][j], row[1][j + 1], row[0][j + 1]); }
    if (lod > 1) return; T.timber(90, 120); T.mb.box(-0.75, 0.68, -0.42, 0.75, 0.74, 0.42, 0.01); for (const x of [-0.65, 0.65]) for (const z of [-0.33, 0.33]) T.beam([x, 0, z], [x * 0.95, 0.68, z], 0.06); T.reed(); T.mb.ec = 235; T.mb.box(-0.35, 0.742, -0.25, 0.4, 0.75, 0.2); T.pole([0.41, 0.765, -0.25], [0.41, 0.765, 0.2], 0.025); T.jar(-0.55, 0.74, 0.2, 0.22, 110); T.timber(80, 100); for (const z of [-0.95, 0.95]) T.beam([-0.4, 0.4, z], [0.4, 0.4, z], 0.3, 0.05); for (const z of [-0.95, 0.95]) for (const x of [-0.32, 0.32]) T.beam([x, 0, z], [x, 0.38, z], 0.06);
    for (const [x, z, k] of [[-1.45, -0.9, 0.9], [-1.45, -0.1, 0.9], [-1.5, 0.65, 0.75]]) { T.timber(70, 90); for (const s of [-1, 1]) T.beam([x - 0.28, 0.3 * k, z + s * 0.26], [x + 0.28, 0.3 * k, z + s * 0.26], 0.05); for (const a of [-0.24, 0.24]) for (const s of [-1, 1]) T.beam([x + a, 0, z + s * 0.26], [x + a, 0.32 * k, z + s * 0.26], 0.05); T.jar(x, 0.06, z, k, 92 + 20 * z | 0); } },
  // a bank of matting sacks full of sand, along z, o.n long and o.h high
  sacks(T, lod, o = {}) { const n = o.n || 6, h = o.h || 3; for (let j = 0; j < h; j++) for (let i = 0; i < n - j; i++) { if (j === h - 1 && T.rng() < 0.2) continue; const z = (i - (n - j - 1) / 2) * 0.72 + 0.05 * T.rng(), y = j * 0.27; T.reed(); T.mb.ec = 170 + 60 * T.rng() | 0; const a = lod ? 6 : 10, m = lod ? 2 : 4, id = [], pw = (v, e) => (v < 0 ? -1 : 1) * abs(v) ** e, t = 0.2 * (T.rng() - 0.5), c = cos(t), s = sin(t); for (let p = 0; p <= m; p++) for (let q = 0; q <= a; q++) { const f = -PI / 2 + PI * p / m, g = TAU * q / a, u = pw(cos(f), 0.7) * pw(cos(g), 0.7), v = sin(f), w = pw(cos(f), 0.7) * pw(sin(g), 0.6), N = vnorm([u / 0.24, v / 0.13, w / 0.38]), sg = v > 0 ? 1 - 0.12 * u * u : 1; id.push(T.mb.v(0.25 * u * c - 0.38 * w * s, y + 0.15 + 0.16 * v * sg, z + 0.25 * u * s + 0.38 * w * c, N[0] * c - N[2] * s, N[1], N[0] * s + N[2] * c)); } for (let p = 0; p < m; p++) for (let q = 0; q < a; q++) { const k = p * (a + 1) + q; if (p) T.mb.tri(id[k], id[k + 1], id[k + a + 2]); if (p < m - 1) T.mb.tri(id[k], id[k + a + 2], id[k + a + 1]); } } },
  boards(T, lod) { for (let j = 0; j < 4; j++) { if (j < 3 || !lod) for (let i = 0; i < 5; i++) { if (j === 3 && i > 2) continue; T.timber(80, 165); const o = 0.4 * (T.rng() - 0.5); T.beam([-1.7 + o, 0.17 + j * 0.075, -0.56 + i * 0.28], [1.7 + o, 0.17 + j * 0.075, -0.56 + i * 0.28 + 0.03 * T.rng()], 0.255, 0.06); } } for (const x of [-1.1, 1.1]) { T.timber(60, 80); T.beam([x, 0.06, -0.8], [x, 0.06, 0.8], 0.12, 0.13); } },
  spoil(T, lod) { T.sand(); T.heap(0, -0.05, 0, 1.7, 1.4, 1.05, 1.7); if (lod > 1) return; T.put(HAND.shovel, 0.75, 0.95, 0.35, 0.4, 0, -1.2); T.put(HAND.shovel, -0.4, 1.05, 0.6, -1.9, 0, -1.05); T.basket(1.75, 0, 0.9, 1); T.basket(1.9, 0, 0.1, 0.9, false); T.basket(1.45, 0, 1.6, 0.95); T.put(HAND.hoe, -1.7, 0, 1, 1.1); },
};
function meshWork(k, lod, o, seed = 1) { const mb = new MB(1 << 13); WORKS[k](workTools(mb, lod, seed), lod, o); return mb.build(); }
// where the works are, a line a site (the gate, the plaza, the mansion, the temple, the watchtower; houses shored up; mats and
// sacks to windward): [piece, x, z, yaw, its load or how many, how high]
const WORKSITES = [
  [['cart', 508, 86, 2.6, 'sand'], ['cart', 513, 79, 0.4, 'bricks'], ['hand', 510.5, 105, -0.6, 'sand'], ['sledge', 504, 102.5, 0.3, 'stone'], ['tools', 506, 91.5, -1.2], ['spoil', 513.5, 99, 0], ['brickyard', 503, 115, 0.4], ['awning', 501, 80, 0.3], ['scaffold', 516.5, 108.5, 2.74, 2], ['shore', 514.7, 111.3, 2.74, 2, 1.8], ['boards', 505, 97.5, 0.9], ['barrow', 510, 94, 0.5, 'bricks'], ['sheers', 527, 113, 0, 'stone'], ['sacks', 533, 104, 0.2, 8], ['windbreak', 539, 96, -0.1, 5]],
  [['sheers', 349, -380, 0.4, 'drum'], ['sledge', 338, -377, 3, 'stone'], ['spoil', 352, -388, 0.6], ['hand', 341, -366, 2.4, 'sand'], ['cart', 331, -367, 2.9, 'sand'], ['tools', 335, -372.5, -0.4], ['awning', 329, -382, 0.2], ['boards', 346, -362, 0.3], ['barrow', 356, -376, 1.2, 'baskets'], ['windbreak', 383, -372, 0, 4], ['sacks', 377, -366, 0.1, 7]],
  [['shore', 546.9, -449, 3.14, 3, 3.4], ['brickyard', 546, -428, 0.1], ['cart', 557, -430, 1.9, 'bricks'], ['hand', 561, -437, -1.2, 'sand'], ['tools', 540, -437, 0.3], ['spoil', 568, -436, 0], ['awning', 535, -427, 0.2], ['boards', 551, -437, 0.1], ['barrow', 564, -433, 1.5, 'bricks'], ['windbreak', 590, -438, 0, 5], ['sacks', 583, -437, 0.1, 7]],
  [['scaffold', 680.8, -85.6, -1.05, 2], ['spoil', 681.5, -103.2, 0.5], ['hand', 690, -86.5, -1.1, 'sand'], ['cart', 693.5, -78, -1, 'sand'], ['sledge', 698, -90, -0.6, 'stone'], ['tools', 671, -84.5, -0.6], ['sheers', 673.3, -109.4, 0.6, 'drum'], ['awning', 667, -76, 0.3], ['boards', 677, -78, 0.5], ['barrow', 679, -107, 2.1, 'baskets'], ['windbreak', 733, -110, 0, 6], ['sacks', 726, -103, 0.1, 8]],
  [['shore', 662.5, -319.1, -1.57, 3], ['boards', 654, -330, 0.2], ['tools', 653, -319, 3.14], ['cart', 647, -326, 2.9, 'boards'], ['barrow', 657, -334.5, 0.8, 'bricks'], ['hand', 651, -335, 2.5, 'sand'], ['windbreak', 678, -329, 0, 4]],
  [['shore', 626.92, -82.69, -1.93, 2, 3.4], ['hand', 632.9, -76.9, -0.06, 'sand']],
  [['shore', 587.25, -268.7, 0.83, 2, 2.3], ['spoil', 586, -274.4, -0.44]],
  [['shore', 534.99, -4.89, -0.87, 2, 3.4], ['cart', 540.8, -5.4, 1, 'sand']],
  [['shore', 389.68, -356.05, -2.24, 2, 2.9], ['barrow', 389.5, -351.9, -0.37, 'bricks']],
  [['shore', 507.61, -165.5, -1.99, 2, 2.3], ['hand', 501.9, -164.4, -0.12, 'sand']],
  [['shore', 604.61, 94.54, 1.48, 2, 2], ['tools', 600.1, 90.8, 0.21]],
  [['shore', 721.6, -216.59, -2.13, 2, 2.3], ['cart', 725.1, -210.5, -0.26, 'sand']],
  [['shore', 571.07, -356.46, -0.97, 2, 3.4], ['spoil', 580, -358.5, 0.9]],
  [['windbreak', 720, -191, 0, 6], ['sacks', 714, -198, 0.1, 8]],
  [['windbreak', 705, -262, 0, 6], ['sacks', 699, -256, 0.1, 7]],
  [['windbreak', 708, -32, 0.1, 5]],
  [['windbreak', 664, 34, 0.3, 6], ['sacks', 657, 37, 0.3, 8]],
  [['windbreak', 645, 130, 0.2, 5]],
];
// how high the sand lies near c, the heaps on it and all (land: the ground under them)
function sandTop(c, land) { const G = BURIED.filter((g) => hypot(g.c[0] - c[0], g.c[1] - c[1]) < 170).map((g) => [g, buriedHeaps(g)]); return (x, z) => land(x, z) + max(0, waySand(x, z), ...G.map(([g, hp]) => (g.plaza ? max(buriedSand(hp, x, z), plazaSand(g.plaza, x, z, land)) : buriedSand(hp, x, z)))); }
// a site's works in one mesh about c, its heights the world's: carts and the like lie as the slope does, props and scaffolds
// stand plumb, all that is laid out on the ground follows it
function meshWorksite(site, c, top, lod) {
  const mb = new MB(1 << 14);
  site.forEach(([k, x, z, yaw, e, h], i) => {
    const hand = k === 'hand', kind = hand ? 'cart' : k, m = meshWork(kind, lod, { hand, load: e, drum: e === 'drum', n: e, f: e, h }, i * 17 + 3), f = new Float32Array(m.vb), co = cos(yaw), si = sin(yaw), at = (u, v) => top(x + u * co + v * si, z - u * si + v * co), y0 = at(0, 0);
    const lies = ['cart', 'sledge', 'barrow', 'boards'].includes(kind), plumb = ['shore', 'scaffold', 'sheers'].includes(kind), r = hand ? 1.2 : 1.7, a = lies ? atan2(at(0, 0.9) - at(0, -0.9), 1.8) : 0, b = lies ? atan2(at(r, 0) - at(-r, 0), 2 * r) : 0, y = kind === 'shore' ? (y0 + at(2.1, 0)) / 2 : lies ? (at(r, 0) + at(-r, 0) + at(0, 0.9) + at(0, -0.9)) / 4 : y0;
    if (lies || plumb) { const loose = []; for (let q = 0; q < m.nv; q++) { const o = q * 5; if (kind === 'sledge' && f[o] > 1.8 || kind === 'sheers' && f[o + 1] < 0.5 && hypot(f[o], f[o + 2]) > 2.6) loose.push([o, at(f[o], f[o + 2]) + f[o + 1], f[o], f[o + 2]]); } if (lies) leaned(m, a, b); for (let q = 0; q < m.nv; q++) f[q * 5 + 1] += y; for (const [o, h, u, v] of loose) { f[o] = u; f[o + 1] = h; f[o + 2] = v; } }
    else for (let q = 0; q < m.nv; q++) { const o = q * 5; f[o + 1] += at(f[o], f[o + 2]); }
    mb.add(m, x - c[0], 0, z - c[1], yaw);
  });
  return mb.build();
}

// ======== the oracle's house, by the west quay: drawn afresh after the kit's (x2.4), in its own frame, its front to -z ========
const ORC = [8.57, -2.09], LIME = 165, GRANITE = 120; // the tower's axis; ea on PLASTER with eb SPHINX_STONE: old limewash, stained and worn through to the mud
// what its parts are drawn with: walls with openings, smooth lofts, and the finishes
const orcTools = (mb, lod) => {
  const T = kitTools(mb, lod), { face } = T;
  T.lime = () => { mb.mat = M.PLASTER; mb.eb = SPHINX_STONE; mb.ea = LIME; mb.ec = 0; }; T.red = () => { paint(mb, RED); mb.ea = 15; mb.ec = 0; }; T.stone = () => { unpaint(mb, M.MARBLE); mb.ea = WEATHERED; mb.ec = 0; }; T.dark = () => { mb.mat = M.PLASTER; mb.eb = SPHINX_STONE; mb.ea = 140; mb.ec = 0; }; T.wood = (t) => { mb.mat = M.PLASTER; mb.eb = SPHINX_STONE; mb.ea = WOOD; mb.ec = t; };
  // the tower's four sides: u along, d out from its axis (side 0 the front)
  T.side = (k) => { const n = [[0, -1], [1, 0], [0, 1], [-1, 0]][k], t = [-n[1], n[0]]; return { P: (u, y, d) => [ORC[0] + t[0] * u + n[0] * d, y, ORC[1] + t[1] * u + n[1] * d], n: [n[0], 0, n[1]], t: [t[0], 0, t[1]] }; };
  // a wall of strips between the heights Y; spans(y): its stretches there; at(u, y): point and normal; du: the longest piece along it
  T.wall = (Y, spans, at, du = 1e9) => { for (let i = 0; i + 1 < Y.length; i++) { const a = Y[i], b = Y[i + 1], e = (b - a) * 1e-3, A = spans(a + e), B = spans(b - e); A.forEach(([a0, a1], j) => { if (!B[j]) return; const [b0, b1] = B[j], n = max(1, ceil((a1 - a0) / du - 1e-6)); let p, q; for (let k = 0; k <= n; k++) { const t = k / n, f = (u, y) => { const [P, N] = at(u, y); return mb.v(P[0], P[1], P[2], N[0], N[1], N[2]); }, c = f(mix(a0, a1, t), a), d = f(mix(b0, b1, t), b); if (k) mb.quad(p, c, d, q); p = c; q = d; } }); } };
  // the sides of an opening: its outline Q ([u, y] in order) run in from P(u, y, d0) to d1, facing its middle
  T.reveal = (Q, P, d0, d1, open) => { const m = [0, 1].map((k) => Q.reduce((s, q) => s + q[k], 0) / Q.length), M0 = P(...m, d0); for (let i = 0; i < Q.length - (open ? 1 : 0); i++) { const a = Q[i], b = Q[(i + 1) % Q.length], c = P((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, d0); face([P(...a, d0), P(...b, d0), P(...b, d1), P(...a, d1)], c.map((v, k) => M0[k] - v)); } };
  // a smooth skin over closed rings of points
  T.skin = (R) => { const n = R.length, m = R[0].length, mid = R.map((r) => [0, 1, 2].map((k) => r.reduce((s, p) => s + p[k], 0) / m)), I = R.map((r, i) => r.map((p, j) => { const a = R[max(0, i - 1)][j], b = R[min(n - 1, i + 1)][j], c = r[(j + m - 1) % m], d = r[(j + 1) % m]; let N = vcross(b.map((v, k) => v - a[k]), d.map((v, k) => v - c[k])); if (N[0] * (p[0] - mid[i][0]) + N[1] * (p[1] - mid[i][1]) + N[2] * (p[2] - mid[i][2]) < 0) N = N.map((v) => -v); return mb.v(p[0], p[1], p[2], ...N); }));
    for (let i = 0; i + 1 < n; i++) for (let j = 0; j < m; j++) mb.quad(I[i][j], I[i][(j + 1) % m], I[i + 1][(j + 1) % m], I[i + 1][j]);
    for (const i of [0, n - 1]) { const o = mid[i], q = mid[i ? n - 2 : 1], N = o.map((v, k) => v - q[k]), c = mb.v(...o, ...N), J = R[i].map((p) => mb.v(...p, ...N)); J.forEach((a, j) => mb.tri(c, a, J[(j + 1) % m])); } };
  // a square course round the tower, half sizes h0 at y0 to h1 at y1; the ledge on it runs in to `ledge`, the one under it to `soffit`
  T.course = (y0, y1, h0, h1 = h0, ledge = 0, soffit = 0) => { for (let k = 0; k < 4; k++) { const { P, n } = T.side(k); face([P(-h0, y0, h0), P(h0, y0, h0), P(h1, y1, h1), P(-h1, y1, h1)], [n[0], (h0 - h1) / (y1 - y0), n[2]]); if (ledge) face([P(-h1, y1, h1), P(h1, y1, h1), P(ledge, y1, ledge), P(-ledge, y1, ledge)], [0, 1, 0]); if (soffit) face([P(-h0, y0, h0), P(h0, y0, h0), P(soffit, y0, soffit), P(-soffit, y0, soffit)], [0, -1, 0]); } };
  // the painted band between the footing and the wall: red and ochre bars between two ochre lines
  T.bars = (P, n, u0, u1, y0, y1) => { const e = 0.16, N = max(2, round((u1 - u0) / (lod > 1 ? 1.7 : 0.56))); paint(mb, OCHRE); mb.ea += 15; if (!lod) for (const [a, b] of [[y0, y0 + e], [y1 - e, y1]]) face([P(u0, a), P(u1, a), P(u1, b), P(u0, b)], n); const a = lod ? y0 : y0 + e, b = lod ? y1 : y1 - e; for (let i = 0; i < N; i++) { paint(mb, i % 2 ? OCHRE : RED); mb.ea += 15; const x = mix(u0, u1, i / N), X = mix(u0, u1, (i + 1) / N); face([P(x, a), P(X, a), P(X, b), P(x, b)], n); } };
  // a stone doorway on a wall's face (d = 0), its sill at y, h to its lintel's springing; a blue curtain in it
  T.door = (P, n, t, y, h) => {
    const w = 1.57, W = 2.68, H = h + 2.01, D = 0.53, dir = (a, b, c) => [t[0] * a + n[0] * c, b, t[2] * a + n[2] * c], arch = [[-w, y], [-w, y + h], [-1.14, y + h + 0.07], [-0.55, y + h + 0.87], [0, y + h + 0.92], [0.55, y + h + 0.87], [1.14, y + h + 0.07], [w, y + h], [w, y]], r = 0.36, out = [[-W, y], [-W, y + H - r], [-W + r * 0.29, y + H - r * 0.29], [-W + r, y + H], [W - r, y + H], [W - r * 0.29, y + H - r * 0.29], [W, y + H - r], [W, y]];
    T.stone(); const top = (u) => { const a = abs(u); return y + (a > W - r ? H - r + sqrt(max(0, r * r - (a - W + r) ** 2)) : H); }, low = (u) => { for (let i = 1; i < 7; i++) if (u >= arch[i][0] && u <= arch[i + 1][0]) return mix(arch[i][1], arch[i + 1][1], (u - arch[i][0]) / (arch[i + 1][0] - arch[i][0])); return y; };
    const U = [-W, -W + r * 0.29, -W + r, -w, -1.14, -0.55, 0, 0.55, 1.14, w, W - r, W - r * 0.29, W]; for (let i = 0; i + 1 < U.length; i++) { const a = U[i], b = U[i + 1], pier = b <= -w + 1e-6 || a >= w - 1e-6; face([P(a, pier ? y : low(a + 1e-6), D), P(b, pier ? y : low(b - 1e-6), D), P(b, top(b), D), P(a, top(a), D)], n); }
    T.reveal(arch, P, D, 0, true); for (let i = 0; i + 1 < out.length; i++) { const a = out[i], b = out[i + 1]; face([P(...a, D), P(...b, D), P(...b, 0), P(...a, 0)], dir(a[1] - b[1] ? (a[0] + b[0] > 0 ? 1 : -1) : 0, abs(a[0] - b[0]) > 0.01 ? 1 : 0, 0)); }
    paint(mb, BLUE); mb.ea += 15; const N = lod > 1 ? 4 : lod ? 14 : 34, F = (u) => 0.12 + 0.075 * sin(u * 7.3 + 0.8) + 0.04 * sin(u * 13.1), hem = (u) => y + 0.3 + 0.07 * sin(u * 5.1) + 0.05 * sin(u * 11), hd = (u) => min(y + h + 0.9, low(clamp(u, -1.5, 1.5)) + 0.12); let p, q;
    for (let i = 0; i <= N; i++) { const u = mix(-w, w, i / N), g = (F(u + 0.02) - F(u - 0.02)) / 0.04, v = dir(-g, 0, 1), a = mb.v(...P(u, hem(u), F(u)), ...v), b = mb.v(...P(u, hd(u), F(u) * 0.8), ...v); if (i) mb.quad(p, a, b, q); p = a; q = b; }
    T.dark(); face([P(-w, y, 0.015), P(w, y, 0.015), P(w, y + h + 0.9, 0.015), P(-w, y + h + 0.9, 0.015)], n); };
  // an unlit bowl on a bracket by a doorway
  T.lamp = (p, n) => { const c = [p[0] + n[0] * 0.24, p[2] + n[2] * 0.24]; mb.mat = M.GOLD; mb.eb = 255; mb.ea = 0; if (lod > 1) return; mb.lathe([[0.03, p[1] - 0.42], [0.07, p[1] - 0.2], [0.12, p[1] - 0.1], [0.23, p[1] + 0.07], [0.2, p[1] + 0.08], [0.1, p[1] - 0.02], [0, p[1] - 0.03]], { seg: lod ? 6 : 12, cx: c[0], cz: c[1] }); mb.tube([[p[0], p[1] - 0.22, p[2], 0.035], [c[0], p[1] - 0.25, c[1], 0.035]], 5); };
  return T;
};
// the falcon in its crown on the dome's block, facing -x: rings by its breast's and its back's outlines ([x, y] each) and its half width
function orcFalcon(mb, T, lod) {
  const m = lod > 1 ? 8 : lod ? 12 : 24, z0 = ORC[1]; unpaint(mb, M.TRIM);
  const fine = (S) => { if (lod) return S; const o = []; S.forEach((s, i) => { o.push(s); if (i === S.length - 1) return; const a = S[max(0, i - 1)], b = S[i + 1], c = S[min(S.length - 1, i + 2)]; o.push(s.map((v, k) => (9 * (v + b[k]) - a[k] - c[k]) / 16)); }); return o; };
  const ring = ([fx, fy, bx, by, w, z = 0, e = 1]) => Array.from({ length: m }, (_, j) => { const a = (j + 0.5) / m * TAU, c = cos(a), s = sin(a), C = (abs(c) ** e) * (c < 0 ? -1 : 1), S = (abs(s) ** e) * (s < 0 ? -1 : 1); return [(fx + bx) / 2 + (fx - bx) / 2 * C, (fy + by) / 2 + (fy - by) / 2 * C, z0 + z + w * S]; });
  const loft = (S) => T.skin(fine(S).map(ring));
  loft([[7.25, 63.26, 8.85, 63.26, 0.72], [7, 62.95, 9.05, 62.85, 0.94], [6.88, 62.45, 9.09, 62.4, 1], [6.93, 62.05, 9.1, 61.95, 1.03], [7.02, 61.7, 9.14, 61.5, 1.1], [6.95, 61.25, 9.3, 61.1, 1.36], [6.8, 60.7, 9.5, 60.65, 1.55], [6.77, 60.1, 9.7, 59.95, 1.58], [6.88, 59.5, 9.9, 59.2, 1.5], [7.28, 58.97, 10.05, 58.7, 1.38], [8, 58.6, 10.25, 58.15, 1.25], [9.31, 57.6, 10.65, 57.45, 1.08], [10.4, 56.85, 11.15, 56.8, 0.88], [11.5, 56.1, 11.85, 56.08, 0.62], [12.2, 55.65, 12.32, 55.66, 0.34]]);
  for (const s of [1, -1]) {
    loft([[8.1, 61.42, 8.8, 61.4, 0.08], [7.35, 61, 9.3, 60.95, 0.22], [7.08, 60.3, 9.62, 60.2, 0.27], [7.2, 59.5, 9.9, 59.35, 0.27], [7.8, 58.75, 10.2, 58.55, 0.24], [8.8, 57.98, 10.55, 57.8, 0.2], [9.95, 57.25, 10.98, 57.2, 0.14], [10.95, 56.75, 11.15, 56.78, 0.05]].map((r, i) => [...r, s * [1.36, 1.47, 1.53, 1.47, 1.35, 1.18, 1, 0.86][i]])); // a wing
    loft([[7.2, 59.2, 8.9, 58.9, 0.52, s * 0.68], [7.35, 58.4, 8.45, 58.3, 0.45, s * 0.74], [7.48, 57.75, 8.2, 57.72, 0.35, s * 0.76]]); // its thigh and shank
    const q = lod > 1 ? 4 : lod ? 5 : 9; mb.tube([[7.85, 57.85, z0 + s * 0.76, 0.27], [7.82, 56.9, z0 + s * 0.76, 0.21], [7.8, 56.35, z0 + s * 0.76, 0.24]], q);
    if (lod < 2) for (const [dx, dz] of [[-1.02, -0.42], [-1.15, 0], [-1, 0.42], [0.72, 0.05]]) mb.tube([[7.85, 56.5, z0 + s * 0.76, 0.17], [7.82 + dx * 0.5, 56.38, z0 + s * 0.76 + dz * 0.55, 0.13], [7.82 + dx, 56.24, z0 + s * 0.76 + dz, 0.05]], q); else mb.box(6.8, 56.19, z0 + s * 0.76 - 0.3, 8.4, 56.4, z0 + s * 0.76 + 0.3);
    if (lod < 2) { mb.lathe([[0, -0.17], [0.12, -0.12], [0.17, 0], [0.12, 0.12], [0, 0.17]], { seg: lod ? 6 : 10, cx: 7.02, cy: 62.72, cz: z0 + s * 0.6 }); mb.tube([[7.1, 62.74, z0 + s * 0.1, 0.05], [6.84, 62.82, z0 + s * 0.28, 0.08], [6.88, 62.93, z0 + s * 0.55, 0.11], [7.12, 62.95, z0 + s * 0.82, 0.1], [7.75, 62.8, z0 + s * 0.92, 0.04]], q); } // its eye and brow
  }
  T.skin(fine([[7.05, 62.75, 7.05, 62.05, 0.34], [6.8, 62.7, 6.8, 62.12, 0.25], [6.58, 62.58, 6.6, 62.18, 0.15], [6.42, 62.36, 6.47, 62.16, 0.05]]).map(ring)); // the beak
  T.skin([[8, 1.0, 62.95], [8.02, 0.97, 63.3], [8.05, 1, 63.8], [8.08, 1.07, 64.3], [8.12, 1.17, 64.72], [8.12, 1.1, 64.74]].map(([x, r, y]) => ring([x - r * 1.03, y, x + r * 1.03, y + (y > 64.6 ? 0.1 : 0), r]))); // the crown: its band, the cap leaning back out of it, the tall plate behind
  loft([[7.15, 64.72, 9.1, 64.8, 0.92], [7.5, 65.05, 9.15, 65, 0.8], [8.1, 65.3, 9.2, 65.2, 0.58], [8.65, 65.5, 9.28, 65.42, 0.36], [9, 65.68, 9.32, 65.6, 0.15]]);
  loft([[9.02, 64.5, 9.2, 64.5, 0.4], [9.18, 65, 9.34, 65, 0.36], [9.36, 65.5, 9.48, 65.5, 0.27], [9.46, 65.79, 9.53, 65.79, 0.1]]);
  T.solid([[8.75, 56.1, z0 - 0.5], [10.3, 56.1, z0 - 0.5], [10.3, 56.1, z0 + 0.5], [8.75, 56.1, z0 + 0.5]], [[8.3, 58.6, z0 - 0.5], [9.3, 58.4, z0 - 0.5], [9.3, 58.4, z0 + 0.5], [8.3, 58.6, z0 + 0.5]]); // (the prop under its tail)
}
// the tower with its dome and falcon
function orcTower(mb, T, lod) {
  const { face, side, wall, reveal, course } = T, [cx, cz] = ORC, A = 12, ap = 10.55, V = Array.from({ length: A }, (_, i) => { const a = (i * 30 - 75) * DEG, r = ap / cos(15 * DEG); return [cx + r * cos(a), cz + r * sin(a)]; }), poly = (k, y) => V.map(([x, z]) => [cx + (x - cx) * k, y, cz + (z - cz) * k]);
  // footing, painted band, wall
  T.stone(); course(-0.68, 1.27, 12.4, 12.4); course(1.27, 1.34, 12.4, 12.33, 11.6); T.red(); course(1.34, 2.95, 11.74); T.lime(); course(2.95, 3.07, 11.74, 11.62, 11.3); for (let k = 0; k < 4; k++) { const { P, n } = side(k); T.bars((u, y) => P(u, y, 11.36), n, -11.36, 11.36, 3.07, 5.17); }
  T.lime(); course(5.17, 21.83, 11.72, 11.72, 0, 11.3);
  // the timbered gallery's rails and posts, a few of them out of true
  for (let k = 0; k < 4; k++) { const { P } = side(k), bar = (u0, u1, y0, y1, d, s = 0) => { const q = (y, e) => [P(u0 + e, y, 11.6), P(u1 + e, y, 11.6), P(u1 + e, y, d), P(u0 + e, y, d)]; T.solid(q(y0, 0), q(y1, s), []); }; T.wood(150); bar(-11.92, 11.92, 18.32, 18.72, 11.92); T.wood(130); bar(-11.92, 11.92, 21.42, 21.78, 11.92); if (lod < 2) for (let i = 0; i < 13; i++) { T.wood(120 + 50 * h2(i, k + 3)); const u = -10.95 + i * 1.83 + 0.16 * (h2(i + 9, k) - 0.5), s = h2(i, k + 40) > 0.76 ? (h2(i, k + 7) - 0.5) * 0.9 : 0; bar(u - 0.16, u + 0.16, 18.72, 21.42, 11.86, s); } }
  T.wood(205); course(21.83, 22.38, 12.0, 12.0, 0, 11.7); course(22.38, 22.43, 12, 11.95, 10.9);
  // the red storey with its slits
  const Y1 = 25.3; for (let k = 0; k < 4; k++) { const { P, n } = side(k), slit = (y) => (y > 23.18 && y < 24.86 && lod < 2 ? [-10.99, ...[-5.4, 0, 5.4].flatMap((u) => [u - 0.335, u + 0.335]), 10.99] : [-10.99, 10.99]), sp = (y) => { const s = slit(y), o = []; for (let i = 0; i < s.length; i += 2) o.push([s[i], s[i + 1]]); return o; };
    T.red(); wall(lod < 2 ? [22.43, 23.18, 24.86, Y1] : [22.43, Y1], sp, (u, y) => [P(u, y, 10.99), n]); if (lod < 2) for (const u of [-5.4, 0, 5.4]) { const Q = [[u - 0.335, 23.18], [u + 0.335, 23.18], [u + 0.335, 24.86], [u - 0.335, 24.86]]; T.red(); reveal(Q, P, 10.99, 10.63); T.dark(); face(Q.map((q) => P(...q, 10.63)), n); } }
  T.wood(200); course(Y1, 25.5, 11.34, 11.34, 0, 10.9); course(25.5, 25.92, 11.34, 10.95, 10.4);
  // the white storey: square below, twelve-sided above; two square windows and a round one a side
  const ys = 29.35, yt = 34.1, yT = 35.2, h = 2.83, R = 1.17, yc = 33.15, hw = 0.935, ncirc = lod > 1 ? 0 : lod ? 8 : 16, ed = (y) => (y <= ys ? 10.55 : y >= yt ? h : mix(10.55, h, (y - ys) / (yt - ys)));
  const circ = Array.from({ length: ncirc }, (_, i) => { const a = (i + 0.5) / ncirc * TAU; return [R * cos(a), yc + R * sin(a)]; }), cy = [...new Set(circ.map((q) => +q[1].toFixed(4)))].sort((a, b) => a - b), half = (y) => { for (let i = 0; i < ncirc; i++) { const a = circ[i], b = circ[(i + 1) % ncirc]; if (a[0] > 0 && b[0] > 0 && (a[1] - y) * (b[1] - y) <= 0 && abs(a[1] - b[1]) > 1e-6) return mix(a[0], b[0], (y - a[1]) / (b[1] - a[1])); } return 0; };
  for (let k = 0; k < 4; k++) {
    const { P, n, t } = side(k), sp = (y) => { const e = ed(y); if (y > 27.75 && y < 30.4 && lod < 2) return [[-e, -2.745 - hw], [-2.745 + hw, 2.745 - hw], [2.745 + hw, e]]; const c = lod < 2 && y > cy[0] && y < cy[cy.length - 1] ? half(y) : 0; return c ? [[-e, -c], [c, e]] : [[-e, e]]; };
    T.lime(); wall([...new Set([25.92, ys, yt, yT, ...(lod < 2 ? [27.75, 30.4, ...cy] : [])])].sort((a, b) => a - b), sp, (u, y) => [P(u, y, ap), n]);
    for (const Q of lod > 1 ? [] : [...[-2.745, 2.745].map((u) => [[u - hw, 27.75], [u + hw, 27.75], [u + hw, 30.4], [u - hw, 30.4]]), circ]) { T.lime(); reveal(Q, P, ap, ap - 0.7); T.dark(); face(Q.map((q) => P(...q, ap - 0.7)), n); }
    // the corner to its right: two facets leaning in to the twelve sides
    const c = P(10.55, ys, 10.55), a = P(h, yt, ap), b = P(ap, yt, h), m = P(ap / cos(15 * DEG) * cos(45 * DEG), yt, ap / cos(15 * DEG) * cos(45 * DEG)), o = [n[0] + t[0], 0.6, n[2] + t[2]], up = (p) => [p[0], yT, p[2]]; T.lime(); face([c, a, m], o); face([c, m, b], o); face([a, m, up(m), up(a)], [o[0], 0, o[2]]); face([m, b, up(b), up(m)], [o[0], 0, o[2]]);
  }
  // the terrace: its floor and its rim
  unpaint(mb, M.MARBLE); mb.ea = WEATHERED; face(poly(0.985, 35.56), [0, 1, 0]); T.wood(200); { const r = [[1, yT], [1.034, yT], [1.034, 35.84], [1.025, 35.89], [0.985, 35.89], [0.975, 35.56]].map(([q, y]) => poly(q, y)); for (let i = 0; i + 1 < r.length; i++) for (let j = 0; j < A; j++) { const J = (j + 1) % A, a = r[i][j], b = r[i][J], c = r[i + 1][J], d = r[i + 1][j], x = (a[0] + b[0]) / 2 - cx, z = (a[2] + b[2]) / 2 - cz, l = hypot(x, z); face([a, b, c, d], i === 0 ? [0, -1, 0] : i === 4 ? [-x, 0, -z] : i === 3 ? [0, 1, 0] : [x / l, i === 2 ? 1 : 0, z / l]); } }
  // the drum: eight arched openings, red below a ragged line
  const Ro = 8.35, Ri = 7, f0 = 35.5, spring = 39.6, w = 1.74, crown = spring + w, na = lod > 1 ? 3 : lod ? 5 : 10, yh = 42.95, au = (r, u) => [cx + r * sin(u), cz - r * cos(u)], line = (u) => 38.05 + 0.32 * (fbm(u * 5 + 3, 7.1, 3) - 0.5) + 0.1 * sin(u * 23);
  const AY = Array.from({ length: na + 1 }, (_, i) => spring + w * sin(i / na * PI / 2)), aw = (y) => (y < spring ? w : y >= crown ? 0 : sqrt(max(0, w * w - (y - spring) ** 2)));
  for (const [r, s] of [[Ro, 1], [Ri, -1]]) {
    const at = (u, y) => { const p = au(r, u); return [[p[0], y, p[1]], [s * sin(u), 0, -s * cos(u)]]; }, g = (y) => aw(y) / r, piers = (y) => Array.from({ length: 8 }, (_, i) => [i * PI / 4 + g(y), (i + 1) * PI / 4 - g(y)]), du = lod > 1 ? 0.4 : lod ? 0.2 : 0.09;
    T.red(); wall([0, 1], piers, (u, v) => at(u, v < 0.5 ? f0 : line(u)), du); T.lime(); wall([0, 1], piers, (u, v) => at(u, v < 0.5 ? line(u) : spring), du); wall([...AY, yh], (y) => (y < crown ? piers(y) : Array.from({ length: 8 }, (_, i) => [i * PI / 4, (i + 1) * PI / 4])), at, du);
  }
  for (let i = 0; i < 8; i++) { const u0 = i * PI / 4, Q = [[-w, f0], [-w, 38.05], [-w, spring], ...Array.from({ length: na * 2 - 1 }, (_, j) => { const a = PI - (j + 1) / (na * 2) * PI; return [w * cos(a), spring + w * sin(a)]; }), [w, spring], [w, 38.05], [w, f0]], P = (u, y, r) => { const p = au(r, u0 + u / r); return [p[0], y, p[1]]; }, foot = [0, Q.length - 2]; for (let j = 0; j + 1 < Q.length; j++) { (foot.includes(j) ? T.red : T.lime)(); const a = Q[j], b = Q[j + 1], c = P((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 7.7), o = P(0, spring - 1, 7.7); face([P(...a, Ro), P(...b, Ro), P(...b, Ri), P(...a, Ri)], c.map((v, k) => o[k] - v)); } }
  T.lime(); face(Array.from({ length: 24 }, (_, i) => { const p = au(Ri + 0.1, i / 24 * TAU); return [p[0], 42.93, p[1]]; }), [0, -1, 0]);
  // cloths slung across under the ceiling
  if (lod < 2) for (const [a, y, sag, W, c] of [[0.72, 41.6, 3.1, 1.5, MADDER], [-0.75, 42.3, 2.4, 1.1, TURQ]]) { paint2(mb, c); mb.ea += 15; const N = lod ? 8 : 20, K = lod ? 2 : 6, ca = cos(a), sa = sin(a), I = [[], []]; for (let i = 0; i <= N; i++) for (let j = 0; j <= K; j++) { const s = i / N * 2 - 1, q = j / K * 2 - 1, wd = W * (0.25 + 0.75 * cos(s * 1.35)), L = s * 6.7, D = q * wd, Yy = y - sag * (1 - s * s) + 0.35 * q * q * (1 - s * s), nx = 2 * sag * s / 6.7, nz = -0.7 * q * (1 - s * s) / W, N3 = [-nx * ca + nz * sa, 1, -nx * sa - nz * ca]; for (const k of [0, 1]) I[k].push(mb.v(cx + L * ca - D * sa, Yy - 0.02 * k, cz + L * sa + D * ca, ...N3.map((v) => (k ? -v : v)))); } for (const J of I) for (let i = 0; i < N; i++) for (let j = 0; j < K; j++) { const o = i * (K + 1) + j; mb.quad(J[o], J[o + 1], J[o + K + 2], J[o + K + 1]); } }
  // the eaves on their eight blocks, the dome, the falcon's block
  const seg = lod > 1 ? 24 : lod ? 40 : 72; T.wood(200); mb.lathe([[8.3, 42.8], [8.44, 42.82], [8.5, 42.87], [8.5, 43.38], [8.44, 43.43], [8.3, 43.43]], { seg, cx, cz, crease: 50 });
  for (let i = 0; i < 8; i++) { T.wood(120); const u = (i + 0.5) * PI / 4, q = (y) => [[-0.65, 8.2], [0.65, 8.2], [0.65, 8.92], [-0.65, 8.92]].map(([a, r]) => { const c = cos(u), s = sin(u); return [cx + r * s + a * c, y, cz - r * c + a * s]; }); T.solid(q(42.17), q(42.82), []); }
  T.lime(); { const D = [[8.34, 43.2], [8.31, 44.2], [8.24, 45], [8.1, 45.9], [7.93, 46.75], [7.5, 48.13], [6.84, 49.45], [6.25, 50.5], [5.6, 51.42], [4.95, 52.3], [4.35, 53], [3.7, 53.65], [2.95, 54.27], [2.2, 54.75], [1.5, 55.06], [0.7, 55.25], [0, 55.3]]; mb.lathe(lod > 1 ? D.filter((_, i) => i % 2 === 0) : D, { seg, cx, cz, crease: 60 }); }
  { const b = 1.87; mb.mat = M.MARBLE; mb.eb = GLYPH; mb.ea = 4; for (let k = 0; k < 4; k++) { const { P, n } = side(k); face([P(-b, 52.4, b), P(b, 52.4, b), P(b, 56.19, b), P(-b, 56.19, b)], n); } unpaint(mb, M.TRIM); face([[-b, -b], [b, -b], [b, b], [-b, b]].map(([x, z]) => [cx + x, 56.19, cz + z]), [0, 1, 0]); }
  orcFalcon(mb, T, lod);
  // the front door and its three broad steps
  { const { P, n, t } = side(0), p = (u, y, d) => P(u, y, 11.72 + d); T.door(p, n, t, 1.51, 5.19); for (const u of [-4.7, 4.65]) T.lamp(p(u, 6.05, 0), n); T.stone(); for (const [hw, y0, y1, d] of [[6.97, -0.68, 0.49, 16.13], [5.58, 0.25, 1, 14.94], [3.94, 0.84, 1.51, 13.43]]) mb.box(cx - hw, y0, cz - d, cx + hw, y1, cz - 11.6, 0.08, false); }
}
// the low wing on the tower's side, its roof falling away from it
function orcWing(mb, T, lod) {
  const { face } = T, x0 = -15.94, x1 = -2.8, z0 = -9.21, z1 = 8.03, rect = (e, y0, y1, e1 = e) => { const q = (y, k) => [[x1, y, z0 - k], [x0 - k, y, z0 - k], [x0 - k, y, z1 + k], [x1, y, z1 + k]], a = q(y0, e), b = q(y1, e1); [[0, -1], [-1, 0], [0, 1]].forEach(([nx, nz], i) => face([a[i], a[i + 1], b[i + 1], b[i]], [nx, e > e1 ? 0.6 : 0, nz])); }, ledge = (y, e, e1, up = 1) => { const q = (k) => [[x1, y, z0 - k], [x0 - k, y, z0 - k], [x0 - k, y, z1 + k], [x1, y, z1 + k]], a = q(e), b = q(e1); for (let i = 0; i < 3; i++) face([a[i], a[i + 1], b[i + 1], b[i]], [0, up, 0]); };
  T.stone(); rect(0.56, -0.7, 1.26); rect(0.56, 1.26, 1.32, 0.5); ledge(1.32, 0.5, -0.2); T.red(); rect(0, 1.32, 2.96); T.lime(); rect(0, 2.96, 3.07, -0.1); ledge(3.07, -0.1, -0.4);
  T.bars((u, y) => [u, y, z0 + 0.35], [0, 0, -1], x0 + 0.35, x1, 3.07, 5.12); T.bars((u, y) => [u, y, z1 - 0.35], [0, 0, 1], x0 + 0.35, x1, 3.07, 5.12); T.bars((u, y) => [x0 + 0.35, y, u], [-1, 0, 0], z0 + 0.35, z1 - 0.35, 3.07, 5.12);
  T.lime(); ledge(5.12, 0, -0.4, -1); const X = [[x0, 9.1], [-14.64, 10.32], [-10.74, 13.92], [-10.45, 14], [x1, 14]]; face([[x0, 5.12, z0], [x0, 5.12, z1], [x0, 9.1, z1], [x0, 9.1, z0]], [-1, 0, 0]);
  for (const [z, s] of [[z0, -1], [z1, 1]]) face([[x1, 5.12, z], [x0, 5.12, z], ...X.map(([x, y]) => [x, y, z])], [0, 0, s]); for (let i = 0; i + 1 < X.length; i++) { const [a, b] = [X[i], X[i + 1]]; face([[a[0], a[1], z0], [b[0], b[1], z0], [b[0], b[1], z1], [a[0], a[1], z1]], [a[1] - b[1], b[0] - a[0], 0]); }
  const P = (u, y, d) => [x0 - d, y, 4.37 + u]; T.door(P, [-1, 0, 0], [0, 0, 1], -0.53, 5.19); for (const u of [-3.5, 3.1]) T.lamp(P(u, 5.88, 0), [-1, 0, 0]);
}
// poles, ropes and cloths for its outworks
// a cord closed on itself through P (its turn faces N)
const orcLoop = (mb, P, N, r, q = 4) => { const n = P.length, I = P.map((p, i) => { const a = P[(i + n - 1) % n], b = P[(i + 1) % n], t = vnorm(b.map((v, k) => v - a[k])), s = vnorm(vcross(t, N)); return Array.from({ length: q + 1 }, (_, k) => { const u = (k + 0.5) / q * TAU, d = N.map((v, e) => v * cos(u) + s[e] * sin(u)); return mb.v(...p.map((v, e) => v + d[e] * r), ...d); }); }); I.forEach((a, i) => { const b = I[(i + 1) % n]; for (let k = 0; k < q; k++) mb.quad(a[k], a[k + 1], b[k + 1], b[k]); }); };
const orcRig = (mb, T, lod) => {
  const { face } = T, sides = lod > 1 ? 4 : lod ? 5 : 8;
  T.pole = (a, b, r, tone, r1 = r, q = sides) => { T.wood(tone); const d = vnorm(b.map((v, k) => v - a[k])), x = vnorm(vcross(d, abs(d[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0])), y = vcross(d, x), I = [], C = [[], []]; for (let i = 0; i <= q; i++) { const u = i / q * TAU, n = x.map((v, k) => v * cos(u) + y[k] * sin(u)); I.push([a, b].map((p, e) => { const c = p.map((v, k) => v + n[k] * (e ? r1 : r)); if (i < q) C[e].push(c); return mb.v(...c, ...n); })); } for (let i = 0; i < q; i++) mb.quad(I[i][0], I[i][1], I[i + 1][1], I[i + 1][0]); face(C[0], d.map((v) => -v)); face(C[1], d); };
  const poles = []; { const f = T.pole; T.pole = (a, b, r, tone, r1 = r, ...q) => { if (!lod) poles.push([a, b, r, r1]); f(a, b, r, tone, r1, ...q); }; }
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], along = ([a, b]) => { const d = b.map((v, e) => v - a[e]), l = hypot(...d); return [d.map((v) => v / l), l]; };
  // one turn of cord drawn tight about the poles of S, in the plane through o facing n: the hull of their sections there, each cut off where its pole ends; with `test`, nothing drawn: whether it keeps off such cuts and nowhere hangs free for longer than that
  T.turn = (o, n, S, rope, lift = 0, test = false, sides = 4) => { const x = vnorm(vcross(n, abs(n[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0])), y = vcross(n, x), Q = [];
    for (const s of S) { const [a, , r0, r1] = s, [g, l] = along(s), w = dot(g, n); if (abs(w) < 0.3) { if (test) return false; continue; } const t = dot(o.map((v, e) => v - a[e]), n) / w, u = vnorm(vcross(g, abs(g[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0])), v = vcross(g, u), r = mix(r0, r1, clamp(t / l, 0, 1)) + rope * 0.6 + lift;
      let P = Array.from({ length: 12 }, (_, i) => { const c = u.map((h, e) => r * (h * cos(i / 12 * TAU) + v[e] * sin(i / 12 * TAU))), q = t - dot(c, n) / w; return [q, ...a.map((h, e) => h + g[e] * q + c[e])]; });
      for (const [k, h] of [[1, rope * 0.5], [-1, -l + rope * 0.5]]) P = P.flatMap((p, i) => { const q = P[(i + 1) % P.length], A = p[0] * k - h, B = q[0] * k - h, m = []; if (A >= 0) m.push(p); if ((A >= 0) !== (B >= 0)) m.push(p.map((v, e) => mix(v, q[e], A / (A - B)))); return m; });
      for (const p of P) { const z = p.slice(1).map((v, e) => v - o[e]); Q.push([dot(z, x), dot(z, y), p[0] < rope * 0.51 || p[0] > l - rope * 0.51]); } }
    if (Q.length < 3) return false; Q.sort((a, b) => a[0] - b[0] || a[1] - b[1]); const half = (S) => { const H = []; for (const p of S) { while (H.length > 1 && (H[H.length - 1][0] - H[H.length - 2][0]) * (p[1] - H[H.length - 2][1]) - (H[H.length - 1][1] - H[H.length - 2][1]) * (p[0] - H[H.length - 2][0]) <= 1e-5) H.pop(); H.push(p); } return H; }, H = [...half(Q), ...half(Q.reverse()).slice(1, -1)].filter((p, i, L) => { const q = L[(i + 1) % L.length]; return hypot(p[0] - q[0], p[1] - q[1]) > 0.012; });
    if (test) return !H.some((p, i, L) => { const q = L[(i + 1) % L.length]; return (p[2] && q[2]) || hypot(p[0] - q[0], p[1] - q[1]) > test; });
    paint2(mb, REED); orcLoop(mb, H.map(([a, b]) => o.map((v, e) => v + x[e] * a + y[e] * b)), n, rope, sides); return true; };
  // k turns side by side about the poles that run through the plane by c facing n, no farther from c than `reach`
  T.bind = (c, n, reach, k = 1, rope = 0.035) => { if (lod) return; n = vnorm(n); const S = poles.filter((s) => { const [g, l] = along(s), w = dot(g, n), q = dot(c.map((v, e) => v - s[0][e]), n) / w; return abs(w) > 0.5 && q > 0 && q < l && hypot(...s[0].map((v, e) => v + g[e] * q - c[e])) < reach; }); for (let j = 0; j < k; j++) T.turn(c.map((v, e) => v + n[e] * (j - (k - 1) / 2) * rope * 2.05), n, S, rope); };
  // wherever two of the poles drawn since `from` cross and touch: turns laid side by side on both diagonals of the crossing. Poles already tied to that place are not tied again
  T.poles = poles; T.lash = (from, k = 3, rope = 0.035, near = 0.8, sides = 4) => { if (lod) return; const S = poles.slice(from), J = [], tied = S.map(() => []);
    S.forEach((s, i) => { const [g, l] = along(s); for (let j = 0; j < i; j++) { const z = S[j], [h, m] = along(z), c = dot(g, h); if (abs(c) > 0.93) continue; const w = s[0].map((v, e) => v - z[0][e]), A = dot(g, w), B = dot(h, w); let q = clamp((c * B - A) / (1 - c * c), 0, l), v = clamp(B + c * q, 0, m); q = clamp(c * v - A, 0, l); const P = s[0].map((v, e) => v + g[e] * q), O = z[0].map((p, e) => p + h[e] * v), d = hypot(...P.map((v, e) => v - O[e])), r = s[2] + z[2]; if (d < r + 0.08) J.push([d - r * 1.5, i, j, P.map((v, e) => (v * z[2] + O[e] * s[2]) / r), g, h.map((v) => v * (c < 0 ? -1 : 1)), abs(c)]); } });
    J.sort((a, b) => a[0] - b[0]); for (const [, i, j, c, g, h, f] of J) { const at = (q) => tied[q].some((p) => hypot(...p.map((v, e) => v - c[e])) < near); if (at(i) && at(j)) continue; let ok = 0; for (const s of f < 0.64 ? [1, -1] : [1]) { const at = (n, m) => c.map((v, e) => v + n[e] * (m - (k - 1) / 2) * rope * 2.05), P = [S[i], S[j]], up = s < 0 ? rope * 0.8 : 0; for (const [a, b] of [[1, 1], [1.6, 1], [1, 1.6], [2.4, 1], [1, 2.4]]) { const n = vnorm(g.map((v, e) => a * v + s * b * h[e])), K = Array.from({ length: k }, (_, m) => m).filter((m) => T.turn(at(n, m), n, P, rope, up, (S[i][2] + S[j][2]) * 1.2 + 0.03)); if (K.length < min(k, 2)) continue; for (const m of K) T.turn(at(n, m), n, P, rope, up, false, sides); ok = 1; break; } } if (ok) { tied[i].push(c); tied[j].push(c); } } };
  T.ring = (c, r, k, n = [0, 1, 0]) => { if (lod) return; const a = vnorm(vcross(n, abs(n[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0])), b = vcross(n, a), s = r > 0.05 ? 11 : 8; orcLoop(mb, Array.from({ length: s }, (_, i) => { const u = i / s * TAU; return c.map((v, j) => v + r * (a[j] * cos(u) + b[j] * sin(u))); }), n, k); };
  T.knot = (x, y, z, r = 0.095, k = 0.028) => { if (lod) return; paint2(mb, REED); T.ring([x, y - r * 0.25, z], r, k, vnorm([0.42, 1, 0.12])); T.ring([x, y - r * 0.35, z], r, k, vnorm([-0.42, 1, 0.2])); };
  // a stone threaded on a cord, flat on the side it hangs by
  T.nugget = (x, y, z, rx, ry, rz) => { const a = lod ? 4 : 8, b = lod ? 3 : 5, I = []; for (let j = 0; j <= b; j++) { const v = (j / b - 0.5) * PI; I.push(Array.from({ length: a + 1 }, (_, i) => { const u = i / a * TAU, p = [cos(v) * cos(u), sin(v), cos(v) * sin(u)]; return mb.v(x + rx * p[0], y + ry * p[1], z + rz * p[2], ...vnorm([p[0] / rx, p[1] / ry, p[2] / rz])); })); } for (let j = 0; j < b; j++) for (let i = 0; i < a; i++) mb.quad(I[j][i], I[j][i + 1], I[j + 1][i + 1], I[j + 1][i]); };
  T.pebble = () => { mb.mat = M.PLASTER; mb.eb = SPHINX_STONE; mb.ea = 0; mb.ec = 0; };
  T.iron = () => { mb.mat = M.GOLD; mb.eb = 255; mb.ea = mb.ec = 0; };
  T.rope = (P, r = 0.04) => { paint2(mb, REED); mb.tube(P.map((p) => [...p, r]), 4); };
  // a cloth over S(s, t), seen from both sides; bands: [t where it ends, finish]
  T.sheet = (S, n, m, bands, N) => { const nor = (s, t) => { const e = 0.01, a = S(s - e, t), b = S(s + e, t), c = S(s, t - e), d = S(s, t + e), v = vnorm(vcross(b.map((q, k) => q - a[k]), d.map((q, k) => q - c[k]))); return v[0] * N[0] + v[1] * N[1] + v[2] * N[2] < 0 ? v.map((q) => -q) : v; }; let t0 = 0; for (const [t1, dye] of bands) { dye(); const r = max(1, round(m * (t1 - t0))), I = [[], []]; for (let j = 0; j <= r; j++) for (let i = 0; i <= n; i++) { const s = i / n, t = mix(t0, t1, j / r), p = S(s, t), v = nor(s, t); I[0].push(mb.v(...p, ...v)); I[1].push(mb.v(...p, ...v.map((q) => -q))); } for (const J of I) for (let j = 0; j < r; j++) for (let i = 0; i < n; i++) { const o = j * (n + 1) + i; mb.quad(J[o], J[o + 1], J[o + n + 2], J[o + n + 1]); } t0 = t1; } return nor; };
  T.dye = (c) => () => { mb.mat = M.PLASTER; mb.eb = SPHINX_STONE; mb.ea = CLOTH; mb.ec = c; }; T.linen = T.dye(200);
};
// the gallery's outer rails, their struts, and the awnings slung from them to the wall
function orcAwnings(mb, T, lod) {
  const from = T.poles.length, { side } = T, zc = -2.165, q = (sx, sz) => ([x, y, z]) => [ORC[0] + sx * x, y, zc + sz * z];
  for (const s of [1, -1]) { T.pole([ORC[0] - 17.78, 19.39, zc + s * 15.5], [ORC[0] + 17.78, 19.39, zc + s * 15.5], 0.35, 120); T.pole([ORC[0] + s * 16.59, 19.98, zc - 16.5], [ORC[0] + s * 16.59, 19.98, zc + 16.5], 0.35, 105); }
  const B = [[11.52, 21.44, 8.9, 17.31, 20.31, 4.02], [11.45, 21.63, 8.77, 17.11, 20.31, 8.85], [9.13, 19.74, 4.36, 17.03, 19.25, 4.36], [9.12, 19.57, 8.94, 17.03, 19.35, 8.94], [10.67, 21.47, 10.82, 16.16, 20, 15.98], [10.48, 19.35, 10.38, 15.99, 18.86, 16.05], [8.94, 18.97, 8.05, 8.94, 18.76, 15.95], [8.8, 21.71, 11.2, 8.84, 19.6, 15.98], [8.57, 21.6, 11.07, 4.02, 19.56, 16.17], [4.35, 19.15, 8.05, 4.35, 18.66, 15.95]];
  for (const sx of [1, -1]) for (const sz of [1, -1]) { const f = q(sx, sz); B.forEach((b, i) => { let t = 0; while (t < 0.8 && max(mix(b[0], b[3], t), mix(b[2], b[5], t)) < 11.45) t += 0.02; T.pole(f([0, 1, 2].map((k) => mix(b[k], b[k + 3], t))), f(b.slice(3)), 0.32, 95 + 60 * h2(i + 3, sx + 2 * sz + 9)); });
    T.bind(f([12.05, 21.4, 8.75]), [sx, -0.2, 0], 0.4, 3); }
  T.lash(from);
  // [side, the upper corners, the lower ones under them (each u, y, d), the sags of the upper and lower hems, how far the sides hang, colour]
  const L = 200, O = 146, U = 168, X = -1, C = [
    [0, [4.23, 18.1, 15.6], [15.43, 18.1, 15.8], [4.23, 11, 11.95], [11.7, 11, 11.95], 2.9, 1.3, 1.2, L], [0, [-4.55, 18, 15.6], [2.73, 18.4, 15.6], [-4.55, 11, 11.95], [2.73, 11, 11.95], 1.6, 1.2, 1.2, X], [0, [-16, 18, 15.8], [-6.2, 18.5, 15.6], [-11.9, 11.2, 12], [-6, 10.9, 12], 2.75, 0.95, 1.2, L],
    [2, [-2.93, 18.6, 15.5], [4.47, 17.9, 15.6], [-2.93, 10.8, 12], [4.47, 10.8, 11.95], 1.85, 1.2, 1.2, L], [2, [-15.43, 18.3, 15.7], [-4.13, 18, 15.5], [-11.7, 11, 12.05], [-4.3, 11, 11.95], 2.9, 1.3, 1.2, O], [2, [5.97, 18.5, 15.4], [15.37, 18.3, 15.7], [5.97, 11, 12], [11.8, 11, 12], 2.9, 1, 1.2, U],
    [1, [-7.3, 19, 16.6], [2.05, 19, 16.6], [-7.4, 15.2, 12], [2, 15.2, 11.95], 2.1, 1.6, 0.6, L], [1, [4.2, 18.5, 15.5], [8.9, 18.5, 15.5], [4.2, 15.2, 11.95], [8.9, 15.2, 11.95], 0.6, 0.4, 0.6, L], [1, [-15.6, 18.3, 15.7], [-8.9, 18.6, 15.6], [-11.6, 10.9, 12], [-9, 10.9, 12.1], 1.7, 0.25, 1.7, O], [1, [8.9, 18.9, 15.3], [15.6, 18.2, 15.7], [10.4, 11, 12], [12.4, 11.1, 13.2], 1.5, 0.4, 1.2, X],
    [3, [6.4, 19.1, 16.6], [15.7, 18.7, 16.6], [7, 10.9, 12.05], [11.7, 11, 12], 1.9, 0.5, 1.3, O], [3, [-15.3, 18.3, 15.7], [-12.1, 19.2, 16.6], [-13, 10.7, 11.95], [-11.9, 10.7, 11.95], 0.9, 0.1, 1.5, X]];
  const n = lod > 1 ? 4 : lod ? 6 : 12, m = lod > 1 ? 3 : lod ? 5 : 10;
  C.forEach(([k, a, b, d, c, st, sb, hang, col], j) => {
    const { P, n: N } = side(k), S = (s, t) => { const o = 4 * s * (1 - s), e = 4 * t * (1 - t), f = (i) => mix(mix(a[i], b[i], s), mix(d[i], c[i], s), t); return P(f(0), f(1) - o * mix(st, sb, t) - e * hang * (1 - 0.7 * o), f(2) + e * 0.85 * hang * 0.8 + (lod ? 0 : 0.09 * sin(s * 31 + j * 2 + t * 3) * (1 - t) * (1 - o * 0.6))); };
    const li = T.linen, red = T.dye(146), tq = T.dye(90), bk = T.dye(118), nor = T.sheet(S, n, m, col !== X ? [[1, T.dye(col)]] : lod > 1 ? [[0.22, tq], [0.53, li], [0.73, tq], [1, li]] : [[0.17, tq], [0.23, red], [0.51, li], [0.54, bk], [0.72, tq], [0.84, li], [0.87, bk], [1, li]], [N[0], 0.35, N[2]]);
    if (col === X && !lod) { T.dye(118)(); const at = (x, y) => { const s = 0.5 + x, t = 0.37 + y, p = S(s, t), v = nor(s, t); return [p.map((q, i) => q + v[i] * 0.05), v]; }, fan = (Q) => { const v = Q.map(([x, y]) => { const [p, w] = at(x, y); return mb.v(...p, ...w); }); for (let i = 1; i + 1 < v.length; i++) mb.tri(v[0], v[i], v[i + 1]); }; /* the winged scarab */ for (const s of [1, -1]) for (let i = 0; i < 6; i++) { const u0 = 1.35 - i * 0.42, u1 = u0 - 0.36, r = 0.17 - 0.008 * i, e = (u, r) => [s * (0.025 + r * cos(u)), 0.01 + r * 0.72 * sin(u)]; fan([e(u0, 0.05), e(u0, r), e((u0 + u1) / 2, r * 1.06), e(u1, r), e(u1, 0.05)]); } const el = (y, a, b) => fan(Array.from({ length: 10 }, (_, i) => [a * cos(i / 10 * TAU), y + b * sin(i / 10 * TAU)])); el(0.015, 0.038, 0.055); el(-0.075, 0.027, 0.022); }
    if (lod < 2) { mb.mat = M.GOLD; mb.eb = 255; mb.ea = mb.ec = 0; for (const p of [a, b]) { const x = P(...p); mb.tube([[...x, 0.05], [x[0], p[2] > 16.2 ? 19.7 : 19.15, x[2], 0.05]], lod ? 3 : 5); } } });
  // two more, let down over the wing's roof
  const roof = (x) => (x > -10.6 ? 14 : 14 - (-10.6 - x) * 0.925) + (lod ? 0.38 : 0.18); for (const [z0, z1, z2, z3, sag, X1, top, col] of [[-1.35, 8.1, -0.95, 7.85, 2.1, -13.85, 0.42, U], [-6.1, -2.3, -5.7, -2.5, 0.5, -12.5, 0.5, L]]) T.sheet((s, t) => { const o = 4 * s * (1 - s), z = mix(mix(z0, z1, s), mix(z2, z3, s), t), g = min(1, t / top), x = t < top ? mix(-8.05, -9.1, g * g) : mix(-9.1, X1, (t - top) / (1 - top)), y = mix(19.1 - o * sag, 14, 1 - (1 - g) ** 1.25); return [x, (t < top ? max(roof(x), y) : roof(x)) + (lod ? 0 : 0.05 * (1 + sin(s * 27 + t * 6))), z]; }, n, m + 2, [[1, T.dye(col)]], [-0.6, 1, 0]);
}
// the thatched shelter: four corner posts of poles lashed together, its frame, the purlins and the ragged reed
const PEBBLE = [(T) => T.pebble(), (T) => T.dye(200)(), (T) => T.dye(118)()]; // the stones strung as charms
const ORC_TIES = [[2089, 911, 640, 57], [2091, 861, 639, 55], [2101, 638, 635, 46], [2110, 444, 633, 42], [2138, 870, -901, 57], [2145, 743, -899, 52], [2149, 617, -899, 53], [3404, 481, -946, 42], [3416, 635, -945, 46], [3433, 885, -941, 55], [3538, 515, 672, 53], [3543, 641, 673, 52], [3551, 767, 672, 57], [3560, 873, 667, 70]]; // bands round the shelter's posts: centre, half size (cm)
const ORC_HOOKS = [26.5, 29.71], ORC_HOOK = [9.8, -9.24]; // the hooks under its front beam: across; height and depth of what they hold
// what hangs there, each about the hook it swings from: the strings of flat stones of either hook, and the cord slung between the two with a string of its own ([where from, where to, [y, half width]...])
function meshOracleStrings(lod) {
  const [y, z] = ORC_HOOK, [X, W] = ORC_HOOKS; return [[X, 0xfaffffff, [[0, 0.02, 0, -2.04, [-0.28, 0.075], [-0.6, 0.075], [-0.81, 0.075], [-1.17, 0.105], [-1.41, 0.075], [-1.83, 0.1]], [0, -0.04, 0.18, -0.94, [-0.43, 0.07], [-0.82, 0.1]]]], [W, 0xfaffffff, [[0, 0.02, 0, -1.4, [-0.21, 0.075], [-0.41, 0.075], [-0.71, 0.105], [-0.96, 0.075], [-1.25, 0.1]]]], [X, 0xfafffffe, [[0.56, -0.29, 0.55, -1.39, [-0.55, 0.105], [-0.8, 0.075], [-1.21, 0.1]]]]].map(([x, tint, L], j) => {
    const mb = new MB(1 << 13), T = orcTools(mb, lod); orcRig(mb, T, lod); if (j < 2) T.knot(0, 0, 0, 0.065, 0.024); else { T.rope(Array.from({ length: lod ? 6 : 13 }, (_, i, u = i / (lod ? 5 : 12)) => [u * (W - X), -0.02 - 1.88 * u * (1 - u), 0]), 0.02); T.knot(0.56, -0.29, 0, 0.065, 0.024); }
    L.forEach(([x0, y0, x1, y1, ...S], n) => { T.rope([[x0, y0, 0], [x1, y1, 0]], 0.018); S.forEach(([h, r], i) => { PEBBLE[(i * 2 + j + n) % 3](T); T.nugget(mix(x0, x1, (y0 - h) / (y0 - y1)), h, 0, r, r * 1.12, r * 0.6); }); });
    mb.ea = mb.eb = mb.ec = 0; return { at: [x, y, z], tint, mesh: mb.build() }; });
}
function orcShelter(mb, T, lod) {
  const from = T.poles.length;
  const E = [[21.29, -1.12, 6.38, 20.56, 10.58, 6.7, 0.22], [21.22, -1.12, 6.23, 21.03, 10.6, 6.17, 0.21], [21.78, -0.99, -9.18, 21.06, 10.71, -8.8, 0.21], [21.93, -0.98, -9.15, 21.38, 10.73, -9.48, 0.26], [22.07, -0.98, -9.05, 21.46, 10.73, -8.84, 0.24], [33.56, -0.88, -9.4, 34.74, 10.79, -9.05, 0.22], [33.64, -0.88, -9.55, 34.27, 10.83, -9.58, 0.21], [34.89, -1.05, 6.7, 35.5, 10.66, 6.91, 0.24], [34.88, -1.04, 6.52, 35.53, 10.67, 6.28, 0.24], [35.18, -1.05, 6.58, 35.9, 10.64, 6.95, 0.21],
    [20.21, 10.22, 6.5, 36.28, 10.32, 6.5, 0.32], [20.68, 10.37, -9.25, 35.29, 10.45, -9.25, 0.31], [20.7, 10.44, 7.19, 21.56, 10.61, -10.2, 0.34], [22.6, 9.8, -10.12, 22.6, 9.62, 7.29, 0.3], [22.6, 12.94, -10.4, 22.6, 12.77, 7.01, 0.3], [35.68, 10.62, 7.24, 34.3, 10.8, -10.13, 0.32], [22.18, 13.1, 7.35, 35.17, 10.53, 6.51, 0.24], [22.21, 13, -9.88, 35.21, 10.54, -10.75, 0.26], [22.62, 12.47, -2.74, 35.23, 10.41, -3.62, 0.26],
    [22.59, 10.24, 6.48, 22.59, 12.88, 6.48, 0.21], [22.59, 10.4, -9.23, 22.59, 13.03, -9.22, 0.21], [22.52, 12.89, 5.99, 25.37, 9.88, 6.06, 0.25], [22.52, 13.05, -8.74, 25.37, 10.04, -8.8, 0.25], [20.39, 8.65, 7.05, 24, 10.42, 6.03, 0.23], [20.75, 8.98, -9.22, 24.55, 10.59, -8.86, 0.24], [31.1, 10.8, -9.84, 34.78, 9.01, -9.19, 0.24], [31.67, 10.29, 6.03, 35.5, 8.78, 6.55, 0.24]];
  E.forEach((e, i) => T.pole(e.slice(0, 3), e.slice(3, 6), e[6] * (i < 10 ? 1.15 : 1), 80 + 60 * h2(i, 71), e[6]));
  if (lod < 2) for (const [x, y] of [[22.75, 13.36], [25.3, 12.34], [27.6, 11.74], [31, 11.18], [34.9, 10.93]]) T.pole([x + 0.1, y, -11.18], [x - 0.15, y, 7.65], 0.13, 100, 0.13, lod ? 4 : 6);
  for (const [x, y, z, h] of ORC_TIES) T.bind([x / 100, y / 100, z / 100], [0, 1, 0], h / 100, 3); T.lash(from);
  // the reed: courses laid from the low side up, each of ragged bundles
  const pr = [[20.2, 14], [22, 13.72], [23.5, 13.28], [25, 12.78], [26.5, 12.5], [28, 12.05], [29.5, 11.74], [31, 11.45], [32.5, 11.33], [34, 11.24], [36.9, 11]], Y = (x) => { let i = 0; while (i < pr.length - 2 && x > pr[i + 1][0]) i++; return mix(pr[i][1], pr[i + 1][1], (x - pr[i][0]) / (pr[i + 1][0] - pr[i][0])); }, nc = lod > 1 ? 4 : lod ? 8 : 11, nb = lod > 1 ? 5 : lod ? 16 : 56, z0 = -10.9, z1 = 7.5, step = 16 / nc;
  for (let c = nc - 1; c >= 0; c--) for (let b = 0; b < nb; b++) { const r = h2(c * 3 + 1, b + 5), g = h2(b + 11, c + 2), u = h2(b * 5 + 2, c * 7 + 3), a = 20.2 + c * step - (c ? 0.45 : 0.25 * g), e = min(36.95 - 0.7 * r, 20.2 + (c + 1) * step + 0.3 + 1.1 * r * r), za = mix(z0, z1, b / nb) - 0.06, zb = mix(z0, z1, (b + 1) / nb) + 0.06, l0 = 0.02 + 0.05 * u, l1 = 0.13 + 0.12 * u, sk = 0.5 * (g - 0.5), dy = 0.07 * (fbm(c * 1.7, b * 0.6, 2) - 0.5);
    if (u > 0.8) { paint2(mb, REED); mb.ec = 0; } else T.wood(135 + 110 * g); const p = [[a, Y(a) + l0 + dy, za], [e, Y(e) + l1 + dy, za + sk], [e - 0.35 * g, Y(e) + l1 + dy, zb + sk], [a, Y(a) + l0 + dy, zb]], nn = vnorm([Y(a) - Y(e), e - a, 0.25 * (r - 0.5)]); T.face(p, nn); T.face(p.map(([x, y, z]) => [x, y - 0.07, z]), nn.map((v) => -v)); for (const [i, j, n] of [[1, 2, [1, 0, 0]], [0, 1, [0, 0, -1]], [3, 2, [0, 0, 1]], [0, 3, [-1, 0, 0]]]) if (!lod || (i === 0 && j === 1 && !b) || (i === 3 && b === nb - 1) || (i === 1 && c === nc - 1)) T.face([p[i], p[j], [p[j][0], p[j][1] - 0.07, p[j][2]], [p[i][0], p[i][1] - 0.07, p[i][2]]], n); }
  // two iron hooks in the front beam; what hangs from them moves: meshOracleStrings
  if (lod < 2) for (const x of ORC_HOOKS) { const z = ORC_HOOK[1]; T.iron(); mb.tube([[x, 10.16, z, 0.022], [x, 9.98, z, 0.022], ...Array.from({ length: lod ? 5 : 11 }, (_, i, u = PI / 2 - i / (lod ? 4 : 10) * 1.72 * PI) => [x, 9.885 + 0.085 * sin(u), z + 0.085 * cos(u), i === (lod ? 4 : 10) ? 0.012 : 0.022])], lod ? 3 : 6); if (!lod) mb.lathe([[0.022, 10.06], [0.05, 10.075], [0.055, 10.12], [0, 10.13]], { seg: 8, cx: x, cz: z }); }
}
// the five old pillars behind it: three whole, their heads inscribed, two broken short
function orcPillars(mb, T, lod) {
  const { face } = T, w = 2.615, d = 1.8, c = 0.87, ring = (cx, cz, y, e = 0) => { const a = w - e, b = d - e; return [[-a + c, -b], [a - c, -b], [a, -b + c], [a, b - c], [a - c, b], [-a + c, b], [-a, b - c], [-a, -b + c]].map(([x, z]) => [cx + x, y, cz + z]); }, band = (A, B, cx, cz, up = 0) => A.forEach((p, i) => { const j = (i + 1) % A.length, x = (p[0] + A[j][0]) / 2 - cx, z = (p[2] + A[j][2]) / 2 - cz, o = i % 2 ? [x / abs(x), up, z / abs(z)] : i % 4 ? [0, up, 1] : [0, up, -1], n = i === 2 ? [1, up, 0] : i === 6 ? [-1, up, 0] : i === 0 ? [0, up, -1] : i === 4 ? [0, up, 1] : o; face([p, A[j], B[j], B[i]], n); });
  for (const [cx, cz, top] of [[4.875, 28.25, 0], [-5.615, 28.25, 0], [-16.205, 28.12, 0], [-26.445, 28.12, 9.7], [-36.99, 28.12, 15.5]]) {
    T.stone(); const end = top ? top - 0.5 : 20.95, J = lod ? [] : [1.7, 4.12, 6.55, 8.97, 11.4, 13.82, 16.25, 18.67].filter((y) => y < end - 0.5); let y = -0.7; for (const j of J) { band(ring(cx, cz, y), ring(cx, cz, j - 0.06), cx, cz); band(ring(cx, cz, j - 0.06), ring(cx, cz, j, 0.07), cx, cz, -0.6); band(ring(cx, cz, j, 0.07), ring(cx, cz, j + 0.06), cx, cz, 0.6); y = j + 0.06; }
    if (top) { const j = (p, k) => (h2(round(p[0] * 9) + 500, round(p[2] * 9) + k) - 0.5), B = ring(cx, cz, end).map((p) => [p[0], top + 0.75 * j(p, 3), p[2]]), I = ring(cx, cz, 0, 0.28).map((p) => [p[0], top + 0.1 + 0.55 * j(p, 8), p[2]]), G = ring(cx, cz, 0, 0.75).map((p) => [cx + (p[0] - cx) * 0.72, top - 0.35 + 0.5 * j(p, 5), p[2]]); band(ring(cx, cz, y), B, cx, cz); B.forEach((p, i) => { const k = (i + 1) % 8; face([p, B[k], I[k]], [0, 1, 0]); face([p, I[k], I[i]], [0, 1, 0]); }); I.forEach((p, i) => { const k = (i + 1) % 8; face([p, I[k], G[k]], [0, 1, 0]); face([p, G[k], G[i]], [0, 1, 0]); face([G[i], G[k], [cx, top - 0.45, cz]], [0, 1, 0]); }); continue; }
    const R = ring(cx, cz, end), Q = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => [cx + a * w, cz + b * d]), v = (i, y) => [Q[i][0], y, Q[i][1]]; band(ring(cx, cz, y), R, cx, cz);
    [[0, -1], [1, 0], [0, 1], [-1, 0]].forEach(([nx, nz], i) => { const k = (i + 1) % 4; T.stone(); face([R[i * 2], R[i * 2 + 1], v(k, 21.85), v(k, 24.75), v(i, 24.75), v(i, 21.85)], [nx, 0, nz]); face([R[i * 2 + 1], R[(i * 2 + 2) % 8], v(k, 21.85)], [Q[k][0] - cx, -1.4, Q[k][1] - cz]); const e = 0.08, h = (i, y) => [cx + (Q[i][0] - cx) * (1 - e / w), y, cz + (Q[i][1] - cz) * (1 - e / d)]; face([v(i, 24.75), v(k, 24.75), h(k, 24.83), h(i, 24.83)], [nx, 1, nz]); face([h(i, 24.83), h(k, 24.83), v(k, 24.91), v(i, 24.91)], [nx, -1, nz]); mb.mat = M.MARBLE; mb.eb = GLYPH; mb.ea = 22; face([v(i, 24.91), v(k, 24.91), v(k, 32.85), v(i, 32.85)], [nx, 0, nz]); T.stone(); face([v(i, 32.85), v(k, 32.85), h(k, 32.95), h(i, 32.95)], [nx, 1, nz]); }); face(Q.map(([x, z]) => [cx + (x - cx) * (1 - 0.08 / w), 32.95, cz + (z - cz) * (1 - 0.08 / d)]), [0, 1, 0]);
  }
}
// the low pole fences: [along x (0) or z (1), the posts' line, the rail's, its stretches, its posts ([at, 1]: a tall one, 2: the tallest)]
const ORC_FENCES = [[0, 33.79, 34.05, [[-16.54, -1.39], [-1.19, 5.99]], [[-16.4, 1], -16.1, -15.38, -13.57, -12.43, -11.41, -10, -9.06, -7.33, [-6.34, 1], -6.04, -4.42, -3.5, -1.92, [-1.62, 2], [-1.06, 1], -0.76, -0.05, 1.85, 2.9, 3.93, 5.18, [5.47, 2]]], [0, 33.79, 34.05, [[8.2, 30.68]], [[8.38, 2], 8.67, 10.5, 11.95, 12.75, 14.84, 16.27, [16.57, 1], 17.7, 18.56, 20.19, [20.49, 1], 21.54, 23.23, 24.25, 25.6, 26.55, 27.71, 29.5, 30.25, [30.55, 1]]],
  [1, 42.97, 43.25, [[11.49, 26.63]], [[11.77, 1], 12.65, 14.45, 15.65, 16.55, 17.9, 18.97, 20.63, [21.68, 1], 21.99, 23.65, 24.47, 26.1, [26.4, 2]]], [0, -33.81, -34.07, [[30.93, 42.87]], [[31.06, 1], 31.36, 32.06, 34.16, 35.23, 36.87, [37.91, 1], 38.21, 39.88, 40.76, 42.34, [42.64, 2]]],
  [1, 42.93, 43.2, [[-33.77, -11.28]], [[-33.63, 1], -33.33, -32.62, -30.8, -29.63, -28.68, -27.3, -26.3, -24.67, [-23.57, 1], -23.28, -21.65, -20.73, [-19.65, 1], -19.35, -17.9, -15.86, -15.06, -13.54, -11.75, [-11.46, 2]]]];
function orcFences(mb, T, lod) {
  ORC_FENCES.forEach(([ax, c, r, R, posts], f) => { const from = T.poles.length; const P = (u, y, d) => (ax ? [d, y, u] : [u, y, d]), al = ax ? [0, 0, 1] : [1, 0, 0]; for (const [a, b] of R) T.pole(P(a, 1.8, r), P(b, 1.8, r), 0.15, 110); posts.forEach((p, i) => { const [u, k] = p.length ? p : [p, 0], s = k ? 0 : 0.28 * (h2(i, f + 60) - 0.5), z = k ? 0 : 0.35 * (h2(i + 7, f + 61) - 0.4) * (h2(i, f + 9) > 0.6 ? 1 : 0.15); T.pole(P(u + s, -0.65, c + z), P(u, [2.22, 3.55, 4.42][k], c), 0.16, 75 + 70 * h2(i, f + 30));  }); T.lash(from, 2, 0.026, 0.1, 3); });
}
// its dry tree's limbs and roots, each a run of [x, y, z, radius] in cm from the foot of its trunk; the stones of the circle: [x, z, half length, half width, turn in degrees, height] in cm and degrees
const ORC_LIMBS = [[2, -70, -34, 85, 32, 100, 13, 85, -36, 268, -22, 77, 60, 455, 52, 44, 136, 484, 72, 44, 122, 590, 81, 38, 141, 711, 183, 34, 314, 832, 205, 15, 519, 1028, 333, 15, 627, 1114, 453, 10, 698, 1205, 483, 4], [519, 1028, 333, 18, 562, 1196, 314, 6], [231, 798, 196, 33, 232, 927, 248, 31, 258, 919, 304, 31, 277, 1013, 278, 24, 298, 1100, 353, 13, 316, 1202, 381, 12, 351, 1292, 374, 10], [277, 1013, 278, 18, 291, 1040, 236, 11, 393, 1265, 106, 7], [232, 927, 248, 25, 203, 970, 244, 18, 232, 1136, 281, 15, 226, 1230, 330, 15, 262, 1331, 321, 12], [141, 711, 183, 28, 85, 817, 339, 16, 114, 969, 479, 13, 346, 1079, 769, 7], [114, 969, 479, 17, 63, 1101, 504, 11], [122, 590, 81, 35, 119, 624, 26, 22, 164, 839, -84, 16, 332, 1169, -188, 12, 394, 1243, -187, 7], [215, 966, -114, 17, 129, 1131, -119, 10, 84, 1290, -146, 6], [146, 516, 83, 41, 302, 634, 91, 16], [60, 455, 52, 28, 21, 491, 48, 20, -30, 770, 67, 14, 195, 1272, 72, 7], [-30, 770, 67, 16, -146, 1172, 92, 10, -149, 1271, 100, 6], [53, 353, 12, 34, 97, 374, -51, 22, 155, 421, -73, 19, 382, 634, -86, 19, 537, 932, -412, 8, 575, 1048, -483, 6, 597, 1166, -515, 5], [382, 634, -86, 22, 510, 847, -55, 15, 678, 1057, -140, 8, 715, 1178, -172, 6], [510, 847, -55, 16, 546, 939, 3, 10, 625, 1198, 75, 6], [35, 323, 0, 48, -33, 374, 177, 47, -1, 565, 250, 45, -89, 722, 304, 39, -77, 749, 468, 20, -95, 861, 684, 13, -168, 1164, 942, 10], [-110, 939, 753, 19, -13, 1103, 851, 7], [-68, 751, 409, 34, -60, 875, 416, 32, -105, 1136, 650, 11, -101, 1252, 699, 6], [-61, 901, 428, 26, -47, 1050, 446, 26, 50, 1277, 569, 11], [-89, 722, 304, 34, -140, 756, 273, 22, -303, 1023, 291, 17, -325, 1231, 244, 12, -378, 1317, 258, 10], [-303, 1023, 291, 20, -524, 1167, 394, 4], [-1, 565, 250, 39, 61, 584, 270, 28, 157, 702, 356, 22, 257, 854, 370, 18, 380, 993, 539, 15, 498, 1143, 586, 8], [380, 993, 539, 16, 416, 1081, 728, 7], [157, 702, 356, 23, 202, 716, 427, 16, 278, 834, 576, 12, 369, 996, 632, 9], [-33, 374, 177, 40, -77, 407, 341, 14, -147, 494, 473, 10, -206, 584, 534, 5], [35, 323, 0, 49, 57, 373, -103, 42, 150, 424, -157, 38, 173, 539, -259, 34, 275, 647, -289, 34, 346, 699, -368, 34, 510, 712, -482, 15, 626, 754, -549, 15, 692, 772, -626, 15, 763, 790, -647, 15, 882, 887, -716, 14, 921, 906, -766, 10], [692, 772, -626, 17, 715, 845, -899, 6], [425, 733, -435, 38, 439, 850, -471, 24, 525, 913, -507, 15, 643, 1025, -639, 12, 637, 1134, -718, 10], [439, 850, -471, 24, 488, 1175, -760, 7], [275, 647, -289, 34, 290, 690, -254, 22, 394, 868, -265, 17, 509, 999, -236, 16, 620, 1011, -202, 10, 855, 1101, -128, 4], [509, 999, -236, 21, 533, 1309, -272, 9], [173, 539, -259, 31, 137, 578, -339, 21, 188, 677, -521, 16, 183, 705, -661, 14, 21, 1053, -965, 9], [183, 705, -661, 16, 204, 724, -725, 14, 236, 851, -839, 13, 184, 976, -1005, 9], [236, 851, -839, 14, 342, 990, -953, 4], [150, 424, -157, 34, 509, 606, -182, 18, 538, 602, -227, 13, 899, 675, -496, 8, 982, 714, -548, 6, 1063, 819, -590, 5], [509, 606, -182, 20, 629, 780, -116, 13, 795, 947, -197, 10, 876, 1084, -243, 7], [629, 780, -116, 16, 624, 992, -15, 4], [93, 402, -132, 28, 64, 436, -117, 21, 85, 539, -141, 17, 184, 790, -223, 17, 280, 931, -272, 8, 391, 1236, -324, 4], [184, 790, -223, 19, 85, 945, -227, 12, -49, 1260, -284, 6], [57, 373, -103, 32, -1, 407, -55, 21, -176, 779, 17, 15, -126, 916, 139, 10, -123, 1140, 306, 6, -98, 1248, 362, 4], [-176, 779, 17, 16, -327, 978, 7, 14, -435, 1241, 133, 7], [-327, 978, 7, 18, -496, 1212, -129, 4], [-1, 298, -6, 62, -86, 342, -29, 31, -223, 630, -79, 14, -587, 824, -284, 10, -689, 903, -332, 6, -768, 1003, -366, 6], [-246, 654, -90, 18, -239, 900, -62, 12, -201, 1268, -91, 8], [-1, 298, -6, 66, -135, 326, 38, 43, -267, 533, 114, 36, -317, 628, 99, 36, -472, 721, 182, 36, -494, 821, 222, 28, -650, 931, 222, 17, -767, 1132, 261, 17, -768, 1174, 340, 12], [-494, 821, 222, 28, -475, 853, 261, 19, -606, 1076, 362, 14, -630, 1201, 469, 10], [-606, 1076, 362, 17, -627, 1162, 323, 6], [-472, 721, 182, 36, -526, 703, 215, 24, -824, 769, 378, 18, -939, 812, 362, 15, -1079, 906, 388, 10], [-824, 769, 378, 19, -824, 776, 431, 12, -909, 859, 634, 7], [-317, 628, 99, 30, -296, 670, 60, 22, -314, 767, 25, 18, -470, 1028, -44, 18, -441, 1247, -11, 13, -435, 1327, -68, 11], [-470, 1028, -44, 19, -510, 1036, -79, 12, -676, 1162, -186, 7], [-267, 533, 114, 31, -249, 557, 162, 20, -316, 728, 379, 14, -395, 819, 504, 14, -462, 944, 609, 13, -413, 1128, 696, 10], [-462, 944, 609, 15, -598, 1026, 685, 6], [-371, 808, 475, 17, -326, 1149, 635, 6], [-36, 268, -22, 71, -170, 280, -47, 34, -361, 373, -61, 18, -518, 427, -19, 18, -744, 625, 379, 8, -795, 706, 480, 6, -837, 805, 544, 4], [-518, 427, -19, 21, -712, 548, -140, 14, -751, 557, -137, 12, -1066, 875, -154, 7], [-712, 548, -140, 15, -830, 738, -375, 7, -881, 867, -474, 6]];
const ORC_ROOTS = [[50, 171, -2, 25, 185, 106, -50, 25, 473, 77, -187, 23, 567, 63, -268, 17, 705, -1, -455, 8], [64, 159, 3, 24, 237, 82, -55, 22, 616, 4, -153, 16, 799, 0, -208, 9], [-48, 162, 31, 26, -241, 77, 137, 24, -448, 51, 322, 18, -625, -22, 514, 10], [45, 190, -49, 26, 303, 62, -192, 21, 584, -3, -447, 10], [15, 172, -31, 25, 92, 66, -318, 24, 193, 40, -532, 17, 314, -20, -707, 8], [10, 168, 56, 25, 170, 67, 261, 24, 304, 31, 503, 17, 368, -3, 691, 10], [-8, 174, 47, 26, 124, 79, 172, 21, 581, 2, 484, 11], [-50, 187, -11, 26, -143, 115, -129, 25, -352, 67, -364, 22, -446, 44, -435, 15, -590, 3, -490, 9], [-13, 165, -32, 24, -78, 91, -157, 23, -305, 44, -528, 16, -373, -17, -655, 9], [-32, 171, -18, 24, -215, 72, -132, 21, -669, -12, -353, 12], [3, 179, 1, 28, -58, 103, 93, 25, -246, 52, 307, 20, -431, -48, 470, 5], [-58, 142, -35, 23, -132, 65, -153, 23, -414, -11, -562, 8], [-42, 150, -33, 24, -123, 55, -234, 24, -349, -16, -546, 16], [36, 174, -23, 24, 91, 114, -110, 23, 238, 31, -384, 16, 355, 1, -524, 8], [43, 136, -44, 24, -117, 37, -145, 24, -403, -34, -384, 10], [63, 158, 39, 24, 137, 91, 164, 24, 286, 47, 394, 22, 331, -16, 476, 19], [54, 157, -30, 24, 235, 82, -66, 24, 428, 61, -114, 23, 555, -12, -143, 20], [11, 139, -59, 24, -118, 62, -131, 24, -342, 32, -225, 22, -431, -25, -269, 19], [63, 190, 54, 24, 515, -29, 248, 17], [71, 189, -23, 25, 282, 73, -31, 24, 557, -28, -6, 12], [39, 156, 64, 24, 156, 79, 141, 23, 427, -26, 339, 19], [25, 188, 79, 24, 69, -22, 548, 19], [21, 137, 81, 24, 153, 55, 130, 24, 387, 14, 187, 22, 472, -38, 213, 19], [43, 172, 25, 25, 429, -40, 279, 22], [-60, 145, 11, 24, -81, 59, 154, 24, -93, -38, 451, 19], [-33, 173, 25, 24, -478, -28, 124, 12], [78, 143, -9, 24, 257, 55, 19, 24, 589, -28, 28, 17], [71, 143, 31, 23, 247, 47, 17, 23, 483, -46, -50, 17], [-33, 183, -42, 24, -343, -18, -375, 17], [-33, 177, 4, 24, -451, -63, -96, 10], [-9, 158, -48, 24, -149, -25, -446, 22], [-62, 189, -20, 25, -228, 99, -89, 21, -415, 19, -208, 12], [-22, 134, -55, 22, 88, 52, -141, 19, 257, 5, -271, 12], [-21, 117, -21, 23, 34, 16, 111, 23, 132, -39, 304, 12], [-32, 156, 54, 24, -371, -26, 130, 21], [34, 173, 46, 24, 114, 102, 167, 20, 246, 86, 342, 10], [24, 160, -47, 24, 57, -28, -386, 22], [7, 188, -59, 25, 71, 107, -184, 21, 183, 66, -354, 12], [-36, 134, 22, 22, 21, -82, 338, 13], [9, 161, 68, 24, 5, -30, 408, 21], [52, 129, 10, 22, 132, 32, -93, 22, 252, -38, -263, 13], [-2, 187, -20, 25, -84, -20, -321, 10], [21, 129, -31, 24, -268, -56, -105, 17], [-57, 142, 37, 22, -318, -50, -91, 17], [-20, 145, 72, 23, -89, -41, 356, 19], [52, 141, 69, 23, 54, -39, 362, 16], [1, 130, 55, 22, 81, -54, 285, 18], [-3, 130, -35, 21, -227, -58, -30, 12], [-23, 129, 39, 23, 142, -51, 180, 6], [29, 121, 48, 24, 159, -36, -124, 14], [53, 127, -11, 22, 262, -34, 35, 20], [-43, 127, -15, 22, -87, -21, -229, 18]];
const ORC_STONES = [-376, -123, 73, 31, 92, 14, -326, -17, 50, 29, 30, 13, -320, -244, 60, 32, 141, 14, -315, -121, 46, 32, 112, 13, -304, -62, 13, 9, 28, 13, -278, -193, 37, 22, 175, 15, -254, 124, 61, 42, 87, 16, -255, 236, 42, 27, 73, 14, -228, -228, 50, 29, 20, 13, -268, -43, 13, 9, 123, 13, -244, 38, 30, 25, 0, 15, -247, 294, 13, 9, 78, 13, -208, -25, 54, 37, 42, 16, -214, 312, 42, 22, 80, 15, -202, 243, 30, 25, 25, 15, -176, 52, 30, 25, 0, 15, -136, 311, 61, 42, 22, 16, -136, -172, 54, 37, 52, 16, -160, 354, 13, 9, 8, 13, -123, 2, 39, 26, 127, 16, -113, 59, 32, 23, 155, 15, -98, 268, 39, 25, 31, 13, -76, -77, 46, 32, 52, 13, -85, 372, 13, 9, 123, 13, -61, -207, 41, 25, 106, 12, -42, -128, 45, 29, 34, 15, -59, 36, 42, 22, 75, 15, -58, -17, 13, 9, 8, 13, -40, 354, 45, 29, 89, 15, -55, 300, 13, 9, 123, 13, -23, -280, 39, 26, 112, 16, 28, -2, 64, 42, 165, 15, -4, -57, 37, 22, 125, 15, 0, 75, 37, 22, 70, 15, 35, 340, 52, 40, 143, 16, 38, -339, 47, 31, 131, 19, 45, -98, 50, 29, 60, 13, 67, 79, 42, 22, 25, 15, 68, 122, 24, 23, 26, 15, 92, -141, 32, 23, 125, 15, 128, -339, 52, 40, 173, 16, 109, 48, 37, 22, 70, 15, 117, 257, 32, 23, 10, 15, 120, 313, 37, 22, 155, 15, 113, 138, 47, 20, 115, 14, 130, -48, 38, 36, 80, 16, 115, 4, 13, 9, 178, 13, 127, 211, 24, 23, 151, 15, 136, -109, 30, 25, 0, 15, 157, -154, 32, 23, 15, 15, 164, 147, 45, 29, 98, 16, 192, -312, 45, 29, 124, 15, 186, -85, 37, 22, 115, 15, 179, 204, 13, 9, 8, 13, 228, -273, 50, 33, 157, 15, 216, 181, 24, 23, 171, 15, 221, -141, 24, 23, 6, 15, 245, -192, 41, 25, 81, 12, 259, -94, 42, 27, 123, 14, 288, 174, 50, 29, 150, 13, 289, -52, 44, 32, 155, 12, 309, 36, 46, 32, 107, 13, 313, 108, 37, 22, 155, 15, 368, 150, 60, 32, 111, 14, 367, 15, 73, 31, 82, 14];
// a run of limb through P ([x, y, z, radius]), of one tone, closed at its end
const orcLimb = (mb, P, sides) => { let up = [0.13, 0.97, 0.2], prev = null; P.forEach((p, i) => { const a = P[max(i - 1, 0)], b = P[min(i + 1, P.length - 1)], t = vnorm([b[0] - a[0], b[1] - a[1], b[2] - a[2]]), x = vnorm(vcross(up, t)), y = vcross(t, x), I = []; up = y; for (let s = 0; s <= sides; s++) { const u = s / sides * TAU, n = x.map((v, k) => v * cos(u) + y[k] * sin(u)); I.push(mb.v(p[0] + n[0] * p[3], p[1] + n[1] * p[3], p[2] + n[2] * p[3], ...n)); } if (prev) for (let s = 0; s < sides; s++) mb.quad(prev[s], prev[s + 1], I[s + 1], I[s]); prev = I; if (!i) { const c = mb.v(p[0], p[1], p[2], ...t.map((v) => -v)); for (let s = 0; s < sides; s++) mb.tri(I[s], I[s + 1], c); } if (i === P.length - 1) { const c = mb.v(p[0] + t[0] * p[3], p[1] + t[1] * p[3], p[2] + t[2] * p[3], ...t); for (let s = 0; s < sides; s++) mb.tri(I[s], I[s + 1], c); } }); };
// the finishes of its pottery and stuffs, and the shapes they share
const orcWares = (mb, T, lod) => {
  const F = { rust: T.dye(146), clay: () => { mb.mat = M.PLASTER; mb.eb = SPHINX_STONE; mb.ea = MUD; mb.ec = 205; }, red: () => { paint(mb, RED); mb.ea += 15; mb.ec = 0; }, black: T.dark, white: T.lime, cream: T.dye(200), brown: T.dye(118), blue: T.dye(168), teal: T.dye(90), ash: () => { mb.mat = M.PLASTER; mb.eb = SPHINX_STONE; mb.ea = 0; mb.ec = 0; } }, seg = lod > 1 ? 7 : lod ? 12 : 22;
  // a turned pot by its profile [radius, height], glazed in bands [up to this height, finish]
  F.pot = (x, y, z, prof, bands, sg = seg) => { let i = 0, y0 = -1; const at = (h) => { for (let k = 0; k + 1 < prof.length; k++) if (prof[k + 1][1] >= h) return mix(prof[k][0], prof[k + 1][0], clamp((h - prof[k][1]) / max(1e-6, prof[k + 1][1] - prof[k][1]), 0, 1)); return prof[prof.length - 1][0]; }; for (const [y1, f] of bands) { const Q = []; if (y0 >= 0) Q.push([at(y0), y0]); for (const p of prof) if (p[1] > y0 + 1e-4 && p[1] < y1 - 1e-4) Q.push(p); Q.push([at(y1), y1]); f(); if (Q.length > 1) mb.lathe(Q, { seg: sg, cx: x, cy: y, cz: z }); y0 = y1; } return at; };
  // the inside of a mouth: from the lip (r, h) past the neck (rn, hn) down to a dark floor
  F.mouth = (x, y, z, r, h, rn, hn, r1, h1, f) => { f(); mb.lathe([[r, h], [rn, hn], [r1, h1]], { seg, cx: x, cy: y, cz: z }); F.black(); mb.lathe([[r1, h1], [0, h1 - 0.01]], { seg, cx: x, cy: y, cz: z }); };
  // a ring of n lozenges on a pot, between the heights a and b
  F.lozenges = (x, y, z, at, a, b, n, f, w = 0.4) => { if (lod) return; f(); const q = (h, u) => { const r = at(h) + 0.006; return [x + r * cos(u), y + h, z + r * sin(u)]; }; for (let i = 0; i < n; i++) { const u = i / n * TAU, e = w / n * TAU, m = (a + b) / 2, o = q(m, u); const no = [o[0] - x, 0, o[2] - z], K = b - a > 0.5 ? 4 : 1; for (let k = 0; k < K; k++) { const w0 = e * k / K, w1 = e * (k + 1) / K, h0 = (b - a) / 2 * k / K, h1 = (b - a) / 2 * (k + 1) / K; if (K === 1) T.face([q(a, u), q(m, u + e), q(b, u), q(m, u - e)], no); else for (const s of [1, -1]) { const y0 = s > 0 ? a : b; T.face([q(y0 + s * h0, u - w0), q(y0 + s * h0, u + w0 + 1e-4), q(y0 + s * h1, u + w1), q(y0 + s * h1, u - w1)], no); } } } };
  // a cushion or a wrapped seat: half sizes a, b, c, turned by `ang`, tipped back by `tip`; stripes [up to this share, finish] along its length
  F.cushion = (x, y, z, a, b, c, ang, tip, stripes, motif) => { const n = lod > 1 ? 2 : lod ? 4 : 8, ca = cos(ang), sa = sin(ang), ct = cos(tip), st = sin(tip), P = (u, v, s) => { const e = 1 - 0.09 * (1 - u * u) * v * v - 0.09 * (1 - v * v) * u * u, h = s * c * sqrt(max(0, (1 - u ** 4) * (1 - v ** 4))), X = u * a * e, Y = v * b * e; return [x + X * ca - (Y * ct - h * st) * sa, y + h * ct + Y * st, z + X * sa + (Y * ct - h * st) * ca]; }, no = (u, v, s) => { const p = 1 - u ** 4, q = 1 - v ** 4, X = 4 * u ** 3 * q / a, Y = s * 2 * sqrt(max(1e-4, p * q)) / c, Z = 4 * v ** 3 * p / b; return vnorm([X * ca - (Z * ct - Y * st) * sa, Y * ct + Z * st, X * sa + (Z * ct - Y * st) * ca]); };
    for (const s of [1, -1]) { let u0 = -1; for (const [w, f] of lod > 1 ? stripes.slice(-1) : stripes) { f(); const u1 = w * 2 - 1, r = max(1, round(n * (u1 - u0) / 2)), I = []; for (let i = 0; i <= r; i++) for (let j = 0; j <= n; j++) { const u = mix(u0, u1, i / r), v = j / n * 2 - 1; I.push(mb.v(...P(u, v, s), ...no(u, v, s))); } for (let i = 0; i < r; i++) for (let j = 0; j < n; j++) { const o = i * (n + 1) + j; mb.quad(I[o], I[o + 1], I[o + n + 2], I[o + n + 1]); } u0 = u1; }
      if (!lod && motif) for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) { ((i + j) % 2 ? F.brown : F.rust)(); const e = 0.16, u = i * 0.38, v = j * 0.38, q = [[u - e, v], [u, v - e], [u + e, v], [u, v + e]].map(([p, r]) => { const k = P(p, r, s), w = no(p, r, s); return k.map((h, d) => h + w[d] * 0.014); }); T.face(q, no(u, v, s)); } } };
  // a rug's patch between shares of its corners A, B, C, D (A to B along s, A to D along t), y above the ground
  F.on = (Q, s, t) => [0, 1].map((k) => mix(mix(Q[0][k], Q[1][k], s), mix(Q[3][k], Q[2][k], s), t));
  F.patch = (Q, y, L, f) => { f(); T.face(L.map(([s, t]) => { const p = F.on(Q, s, t); return [p[0], y, p[1]]; }), [0, 1, 0]); };
  F.strip = (Q, y, s0, s1, t0, t1, f) => F.patch(Q, y, [[s0, t0], [s1, t0], [s1, t1], [s0, t1]], f);
  // a boarded chest L x W x H, turned by `ang`
  F.chest = (x, z, L, W, H, ang, y = 0, tone = 110) => { const ca = cos(ang), sa = sin(ang), box = (x0, y0, z0, x1, y1, z1, t) => { T.wood(t); const q = (h) => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]].map(([u, v]) => [x + u * ca - v * sa, y + h, z + u * sa + v * ca]); T.solid(q(y0), q(y1), [0]); }, a = L / 2, b = W / 2, w = min(0.27, W * 0.17), i = 0.07; if (lod > 1) return box(-a, 0, -b, a, H, b, tone);
    box(-a + i, 0, -b + i, a - i, H - i, b - i, tone - 25); if (!lod) { const n = 5; for (let k = 0; k < n; k++) box(-a + w, H - i, mix(-b + w, b - w, k / n) + 0.01, a - w, H - i + 0.025, mix(-b + w, b - w, (k + 1) / n) - 0.01, tone - 20 + 40 * h2(k, round(x * 7))); }
    for (const s of [1, -1]) { const e = (p, q, k) => (k > 0 ? [p, q] : [-q, -p]), [z0, z1] = e(b - w, b, s), [x0, x1] = e(a - w, a, s), [y0, y1] = e(b - i, b, s), [u0, u1] = e(a - i, a, s); box(-a, H - w * 0.35, z0, a, H, z1, tone + 12); box(x0, H - w * 0.35, -b + w, x1, H, b - w, tone + 5); for (const h of [0, H - w * 1.35]) { box(-a + w, h, y0, a - w, h + w, y1, tone + 8); box(u0, h, -b + w, u1, h + w, b - w, tone); } for (const k of [1, -1]) { const [v0, v1] = e(a - w, a, k), [r0, r1] = e(b - w, b - i, k); box(v0, 0, y0, v1, H - w * 0.35, y1, tone + 16); if (!lod) box(u0, 0, r0, u1, H - w * 0.35, r1, tone - 4); }
      if (!lod) { const m = 0.09, q = (u, h, v) => [x + u * ca - v * sa, y + h, z + u * sa + v * ca], z2 = s * (b - i + 0.045); T.wood(tone + 20); T.face([q(-a + w, w + 0.2, z2), q(-a + w, w, z2), q(a - w, H - w * 1.35 - 0.2, z2), q(a - w, H - w * 1.35, z2)], [-sa * s, 0, ca * s]); } } };
  return F;
};
// the dry tree by the wing, its charms, and the basin under it
// its charms, by their place in the list there
const ORC_ANKH = { 1: [2.2, 0.1, (T) => T.dye(118)()], 3: [1.5, 0.12, (T) => T.dye(118)()], 4: [1.6, -0.1, (T) => T.dye(118)()], 5: [0.5, 0.25, (T) => T.pebble()] };
const ORC_GOURD = { 6: [-0.75, 1.32, [[0.28, 'teal'], [1, 'white']]], 9: [-0.53, 1, [[0.44, 'black'], [0.49, 'white'], [0.72, 'red'], [0.77, 'white'], [1, 'black']]], 10: [-0.59, 1, [[1, 'clay']]], 11: [-0.73, 1.27, [[0.82, 'red'], [1, 'cream']]] };
const ORC_BEADS = { // threads: [across, along, down to, stones [height, half width, half height, finish]...], all from the knot
  7: [[0.05, -0.01, -1.95, [-0.29, 0.06, 0.08], [-0.59, 0.06, 0.08], [-0.77, 0.065, 0.08], [-1.12, 0.08, 0.09], [-1.36, 0.06, 0.08], [-1.75, 0.085, 0.11]], [-0.1, 0.11, -0.92, [-0.44, 0.065, 0.085], [-0.8, 0.075, 0.08]]],
  13: [[-0.02, -0.02, -1.92, [-0.26, 0.06, 0.08], [-0.57, 0.06, 0.085], [-0.76, 0.06, 0.08], [-1.1, 0.078, 0.1], [-1.32, 0.06, 0.08], [-1.72, 0.08, 0.11]], [0.08, 0.13, -0.88, [-0.4, 0.06, 0.085], [-0.76, 0.075, 0.08]]],
  14: [[0.02, -0.01, -0.9, [-0.22, 0.07, 0.08], [-0.42, 0.055, 0.07, 'teal'], [-0.76, 0.07, 0.095]]],
  15: [[-0.02, 0.05, -1.16, [-0.2, 0.06, 0.07], [-0.36, 0.06, 0.065], [-0.6, 0.085, 0.085], [-0.8, 0.06, 0.07], [-1.03, 0.08, 0.09]]],
  16: [[-0.02, -0.01, -0.86, [-0.18, 0.08, 0.08, 'teal'], [-0.38, 0.06, 0.07, 'teal'], [-0.72, 0.08, 0.095, 'teal']]],
};
function orcTree(mb, T, F, lod) {
  const O = [-32.6, 0, -4], run = (a) => { const o = []; for (let i = 0; i < a.length; i += 4) o.push([O[0] + a[i] / 100, a[i + 1] / 100, O[2] + a[i + 2] / 100, a[i + 3] / 100]); return o; }, fine = (P) => { if (lod || P.length < 3) return P; const o = []; P.forEach((p, i) => { o.push(p); if (i === P.length - 1) return; const a = P[max(0, i - 1)], b = P[i + 1], c = P[min(P.length - 1, i + 2)]; o.push(p.map((v, k) => (k === 3 ? (v + b[k]) / 2 : (9 * (v + b[k]) - a[k] - c[k]) / 16))); }); return o; };
  const limbs = []; ORC_LIMBS.forEach((l, i) => { const P = run(l), r = P[0][3]; if (lod > 1 && r < 0.13) return; T.wood(26 + 16 * h2(i, 5)); limbs.push(fine(P)); orcLimb(mb, limbs[limbs.length - 1], lod > 1 ? (r > 0.5 ? 6 : 3) : lod ? (r > 0.5 ? 8 : 4) : r > 0.5 ? 14 : r > 0.25 ? 9 : 6); });
  ORC_ROOTS.forEach((l, i) => { if (lod > 1 && i % 3) return; T.wood(26 + 18 * h2(i, 6)); orcLimb(mb, fine(run(l)), lod > 1 ? 3 : lod ? 4 : 7); });
  const hung = []; if (lod > 1) return hung;
  // the wooden basin: 24 staves in two hoops
  const c = [-32.08, -9.56], P = (r, y, u) => [c[0] + r * cos(u), y, c[1] + r * sin(u)], n = lod ? 10 : 24; for (let i = 0; i < n; i++) { const u = i / n * TAU, v = (i + 1) / n * TAU, m = (u + v) / 2, h = 0.465, o = [cos(m), 0, sin(m)]; T.wood(95 + 60 * h2(i, 43)); T.face([P(0.66, 0, u), P(0.66, 0, v), P(0.73, h, v), P(0.73, h, u)], o); T.face([P(0.6, 0.08, u), P(0.6, 0.08, v), P(0.67, h, v), P(0.67, h, u)], o.map((q) => -q)); T.face([P(0.73, h, u), P(0.73, h, v), P(0.67, h, v), P(0.67, h, u)], [0, 1, 0]); }
  T.wood(115); T.face(Array.from({ length: n }, (_, i) => P(0.62, 0.085, i / n * TAU)), [0, 1, 0]); if (!lod) { T.wood(190); for (const [r, y] of [[0.664, 0.075], [0.7, 0.31]]) mb.lathe([[r, y - 0.025], [r + 0.02, y - 0.02], [r + 0.025, y + 0.02], [r, y + 0.025]], { seg: 24, cx: c[0], cz: c[1] }); }
  // black slime fills it, the bell's own: thick, in slow folds and swells, and over the rim it runs down the staves, once to the ground
  { const K = lod ? 4 : 14, N = lod ? 10 : 48, B = [[0.3, 0.12, 0.045, 0.13], [-0.2, 0.31, 0.035, 0.1], [-0.33, -0.17, 0.05, 0.15], [0.12, -0.36, 0.03, 0.09], [0.02, 0.05, 0.03, 0.17]], I = [], S = [];
    const Y = (x, z) => { const r = hypot(x, z), e = sstep(0.67, 0.56, r); return 0.44 + e * (0.022 + 0.007 * sin(2 * atan2(z, x) + r * 15) * sstep(0, 0.15, r) + B.reduce((s, [u, v, h, w]) => s + h * exp(-((x - u) ** 2 + (z - v) ** 2) / (w * w)), 0)); };
    mb.mat = SLIME; mb.ea = 3; mb.eb = mb.ec = 0; const vx = (x, z) => { const d = 0.012; return mb.v(c[0] + x, Y(x, z), c[1] + z, ...vnorm([Y(x - d, z) - Y(x + d, z), 2 * d, Y(x, z - d) - Y(x, z + d)])); };
    for (let k = 0; k <= K; k++) { I.push([]); for (let i = 0; i <= N; i++) I[k].push(vx(0.665 * k / K * cos(i / N * TAU), 0.665 * k / K * sin(i / N * TAU))); }
    for (let k = 0; k < K; k++) for (let i = 0; i < N; i++) { if (k) mb.tri(I[k][i], I[k + 1][i], I[k][i + 1]); mb.tri(I[k][i + 1], I[k + 1][i], I[k + 1][i + 1]); }
    // [towards, how low it runs, its thickness]
    for (const [u, y, w] of [[-1.25, 0.03, 0.05], [-0.95, 0.24, 0.034], [-2.2, 0.14, 0.042], [-2.36, 0.3, 0.028], [2.75, 0.12, 0.045], [0.75, 0.2, 0.038]]) S.push([[0.52, 0.415, 0, 0.3], [0.59, 0.42, 0, 1.3], [0.65, 0.437, 0, 1.6], [0.7, 0.442, 0.01, 1.5], [0.735, 0.415, 0.015, 1.25], ...(y > 0.18 ? [0.55] : [0.3, 0.6, 0.85]).map((f) => [0.742 - 0.05 * f * (0.42 - y) / 0.4, mix(0.42, y, f), 0.015 + (0.42 - y) * 0.09 * sin(f * 5 + u * 3), 1.1 - 0.35 * f]), [0.735 - 0.055 * (0.42 - y) / 0.4, y, 0.015, 0.9], [0.73 - 0.055 * (0.42 - y) / 0.4, y - 0.85 * w, 0.015, 0.05]].map(([r, h, s, k]) => [...P(r, h, u + s), w * k]));
    for (const s of S) mb.tube(s, lod ? 4 : 10);
    if (!lod) { const o = P(0.76, 0, -1.22); const m = 28, G = [[1, -0.012, 1], [0.93, 0.012, 1.2], [0.6, 0.026, 6], [0, 0.032, 60]].map(([k, y, up]) => Array.from({ length: m + 1 }, (_, i) => { const a = i / m * TAU, r = k * (0.2 + 0.035 * sin(a * 2 + 0.2) + 0.018 * sin(a * 3 + 2) + 0.02 * sin(a * 5)); return mb.v(o[0] + r * cos(a), y, o[2] + r * sin(a), ...vnorm([cos(a), up, sin(a)])); }));
      for (let k = 0; k < 3; k++) for (let i = 0; i < m; i++) { mb.tri(G[k][i], G[k + 1][i], G[k][i + 1]); mb.tri(G[k][i + 1], G[k + 1][i], G[k + 1][i + 1]); } }
    mb.ea = 0; }
  // what hangs in it: [x, z, tied at, its top, its foot, what]
  const C = [[-39.63, -0.97, 7.4, 6.9, 6.12, 0], [-33.74, -0.03, 4.35, 2.75, 1.95, 1], [-28.8, -2.64, 12.1, 8, 6.86, 2], [-27.25, -4.82, 8.75, 6.1, 5.27, 1], [-31.84, -12.45, 9, 4.4, 3.58, 1], [-42.2, -5.48, 7.4, 3.75, 2.93, 1], [-24.42, -8.45, 6.6, 3.95, 3.16, 3], [-38.33, -6.73, 8.15, 5.2, 3.25, 4], [-36.84, -0.5, 11.1, 5.7, 4.62, 5], [-32.37, -6.63, 11, 5.65, 5.12, 3], [-33.97, 3.98, 9.8, 5.85, 5.27, 3], [-38.22, -3.17, 4.6, 3.75, 3.02, 3], [-27.66, -11.1, 11, 7.65, 6.56, 5], [-25.72, -10.97, 7.85, 6.25, 4.33, 4], [-26.95, -8.62, 10.05, 5.5, 4.6, 4], [-30.45, -0.5, 12.3, 9.75, 8.59, 4], [-41.49, 1.86, 8.45, 5.55, 4.69, 4], [-29.27, 0.9, 9.5, 5.05, 4.31, 6]], turn = (x, z, P, f, s = 9) => { f(); mb.lathe(P, { seg: lod ? 5 : s, cx: x, cz: z }); }, ring = T.ring;
  // where the cord meets its branch, as drawn: the nearest point of one that runs above the charm's top, with the branch's run there and its thickness
  const bough = (x, y, z, top) => { let m = 1e9, B; for (const P of limbs) for (let i = 0; i + 1 < P.length; i++) { const p = P[i], q = P[i + 1], v = q.map((e, n) => e - p[n]), u = clamp(((x - p[0]) * v[0] + (y - p[1]) * v[1] + (z - p[2]) * v[2]) / (v[0] ** 2 + v[1] ** 2 + v[2] ** 2), 0, 1), c = p.map((e, n) => e + v[n] * u), l = hypot(c[0] - x, c[1] - y, c[2] - z); if (l < m && c[1] - c[3] > top + 0.15) { m = l; B = { c, d: vnorm(v.slice(0, 3)) }; } } return B; };
  C.forEach((h) => { let [x, z, a, t] = h;
    { const { c, d } = bough(x, a, z, t), dn = vnorm([d[0] * d[1], d[1] * d[1] - 1, d[2] * d[1]]), s = vcross(d, dn), r = c[3] * 0.93 + 0.018, at = (u, m) => [0, 1, 2].map((i) => c[i] + d[i] * m + r * (dn[i] * cos(u) + s[i] * sin(u))), low = at(0, 0); x = low[0]; z = low[2]; a = low[1]; // (it hangs from under the branch)
      if (!lod) { paint2(mb, REED); const n = 34; mb.tube(Array.from({ length: n + 1 }, (_, i) => [...at(i / n * 3 * TAU, (i / n - 0.5) * 0.17), i % n ? 0.03 : 0.002]), 5); turn(x, z, [[0, a - 0.115], [0.04, a - 0.108], [0.052, a - 0.086], [0.034, a - 0.062], [0.062, a - 0.034], [0.05, a - 0.004], [0, a + 0.004]], () => paint2(mb, REED), 7); } } // (three turns round it, and the knot)
    h[0] = x; h[1] = z; h[2] = a; });
  // the charms, a mesh each, since each swings from its own knot: [where in the finished mesh it begins (vertex, index), the knot]
  C.forEach(([x, z, a, t, b, k], j) => { hung.push([mb.nv, mb.ni, [x, a, z]]);
    T.rope([[x, t, z], [x, a, z]], lod ? 0.025 : 0.018); T.knot(x, t, z);
    if (k === 0) { // a clay lamp with four horns, slung in cords
      const n = [[0, b], [0.2, b + 0.005], [0.29, b + 0.05], [0.32, b + 0.1], [0.27, b + 0.135], [0.19, b + 0.15], [0, b + 0.16]]; turn(x, z, n, F.clay, 16); for (let i = 0; i < 4; i++) { const u = i * PI / 2 + 0.4, e = (r, y) => [x + r * cos(u), b + y, z + r * sin(u)]; F.clay(); mb.tube([[...e(0.24, 0.07), 0.07], [...e(0.35, 0.07), 0.05], [...e(0.4, 0.13), 0.03], [...e(0.405, 0.17), 0.012]], lod ? 3 : 6); if (!lod) T.rope([[x, t, z], e(0.25, 0.15)], 0.01); } }
    if (k === 1) { // an ankh: [turned by, tipped by, finish]
      const [yaw, tip, f] = ORC_ANKH[j], A = [cos(yaw), 0, sin(yaw)], N = [-sin(yaw), 0, cos(yaw)], ct = cos(tip), st = sin(tip), at = (u, y, d) => { const Y = y + 0.09, U = u * ct - Y * st, V = u * st + Y * ct; return [x + A[0] * U + N[0] * d, t - 0.09 + V, z + A[2] * U + N[2] * d]; }, D = 0.036; f(T, F);
      const plate = (P) => { for (const s of [1, -1]) T.face(P.map(([u, y]) => at(u, y, s * D)), N.map((v) => v * s)); const c = P.reduce((a, q) => [a[0] + q[0] / P.length, a[1] + q[1] / P.length], [0, 0]), C = at(...c, 0); P.forEach((q, i) => { const r = P[(i + 1) % P.length], m = at((q[0] + r[0]) / 2, (q[1] + r[1]) / 2, 0), e = vnorm(vcross(at(...q, 0).map((v, k) => at(...r, 0)[k] - v), N)), s = e[0] * (m[0] - C[0]) + e[1] * (m[1] - C[1]) + e[2] * (m[2] - C[2]) < 0 ? -1 : 1; T.face([at(...q, D), at(...r, D), at(...r, -D), at(...q, -D)], e.map((v) => v * s)); }); };
      plate([[-0.18, -0.455], [0.18, -0.455], [0.17, -0.39], [-0.17, -0.39]]); plate([[-0.08, -0.82], [0.08, -0.82], [0.062, -0.455], [-0.062, -0.455]]);
      const n = lod ? 7 : 16, O = (i, k) => { const u = i / n * TAU, c = cos(u); return [0.18 * k * sin(u) * (c < 0 ? 1 + 0.45 * c : 1), -0.235 + 0.15 * k * c - (c < 0 ? 0.01 : 0)]; }; for (let i = 0; i < n; i++) { const a = O(i, 1), b = O(i + 1, 1), c = O(i, 0.62), d = O(i + 1, 0.62), m = O(i + 0.5, 1), g = vnorm(at(m[0], m[1], 0).map((v, k) => v - at(0, -0.235, 0)[k])); for (const s of [1, -1]) T.face([at(...a, s * D), at(...b, s * D), at(...d, s * D), at(...c, s * D)], N.map((v) => v * s)); T.face([at(...a, D), at(...b, D), at(...b, -D), at(...a, -D)], g); T.face([at(...c, D), at(...d, D), at(...d, -D), at(...c, -D)], g.map((v) => -v)); } }
    if (k === 2) { // canes about a wooden disc, each on its cord over the rim
      turn(x, z, [[0, t - 0.155], [0.13, t - 0.15], [0.135, t - 0.13], [0, t - 0.115]], T.wood.bind(0, 90), 12);
      [[-0.14, 0.08, 0.56], [-0.14, -0.08, 0.46], [0, 0.17, 0.67], [0, -0.16, 0.37], [0.15, -0.08, 0.94], [0.15, 0.08, 0.79]].forEach(([u, v, l], i) => { const X = x + u, Z = z + v, y = t - 0.205, s = lod ? 4 : 9, I = [[], []], C = [[], []]; if (!lod) { const q = 0.8; T.rope([[x, t - 0.03, z], [x + u * q, t - 0.09, z + v * q], [X, t - 0.15, Z], [X, y, Z]], 0.014); } T.wood([200, 70, 170][i % 3]); if (i % 3 === 2) { paint2(mb, REED); mb.ec = 0; } for (let e = 0; e <= s; e++) { const w = e / s * TAU, n = [cos(w), 0, sin(w)]; [y, y - l + 0.05 + 0.05 * cos(w + i)].forEach((h, g) => { const c = [X + 0.05 * n[0], h, Z + 0.05 * n[2]]; if (e < s) C[g].push(c); I[g].push(mb.v(...c, ...n)); }); } for (let e = 0; e < s; e++) mb.quad(I[0][e], I[0][e + 1], I[1][e + 1], I[1][e]); T.face(C[0], [0, 1, 0]); T.face(C[1], [0, -1, 0]); }); }
    if (k === 3) { // a painted gourd: [its foot, its size, bands up to a share of its height]
      const [y, s, S] = ORC_GOURD[j], pr = [[0, 0], [0.05, 0.004], [0.08, 0.065], [0.115, 0.13], [0.137, 0.2], [0.13, 0.25], [0.108, 0.31], [0.078, 0.37], [0.045, 0.43], [0.045, 0.5], [0, 0.505]].map(([r, h]) => [r * s, h * s]); F.pot(x, t + y, z, pr, S.map(([h, f]) => [h * 0.505 * s, F[f]]), lod ? 6 : 14); }
    if (k === 4) for (const [ex, ez, y1, ...S] of ORC_BEADS[j]) { T.rope([[x, t, z], [x + ex, t + y1, z + ez]], 0.015); S.forEach(([y, r, h, f], i) => { if (f) F[f](); else PEBBLE[(i * 2 + j) % 3](T); const u = y / y1; T.nugget(x + ex * u, t + y, z + ez * u, r, h, r * 0.92); }); }
    if (k === 5) for (const [dx, dz, y] of [[0, 0, t - 0.64], j < 10 ? [-0.08, -0.15, t - 0.91] : [0.16, -0.07, t - 0.91]]) { // two bells, the second on a cord of its own
      const X = x + dx, Z = z + dz, B = (P, s) => mb.lathe(P.map(([r, h]) => [r, y + h]), { seg: lod ? 6 : s, cx: X, cz: Z }); T.rope([[X, y + 0.2, Z], [x, t, z]], 0.014); if (!lod) { T.knot(X, y + 0.23, Z, 0.045, 0.015); }
      T.iron(); if (!lod) ring([X, y + 0.15, Z], 0.045, 0.014, [dz ? 0.5 : 1, 0, 0.6]); B([[0, -0.08], [0.09, -0.08], [0.095, -0.115], [0.112, -0.115], [0.11, -0.06], [0.1, 0.05], [0.088, 0.09], [0.05, 0.115], [0, 0.118]], 14); B([[0, -0.19], [0.026, -0.185], [0.028, -0.13], [0.015, -0.08]], 7); }
    if (k === 6) { // a sphere of rings about a ball
      const y = t - 0.48; T.iron(); turn(x, z, Array.from({ length: 7 }, (_, i, u = (i / 6 - 0.5) * PI) => [0.105 * cos(u), y + 0.105 * sin(u)]), T.iron, 12); if (!lod) { for (const [r, n] of [[0.22, [0, 1, 0]], [0.16, [0, 0, 1]], [0.19, [1, 0, 0]]]) T.ring([x, y, z], r, 0.011, n); orcLoop(mb, Array.from({ length: 18 }, (_, i, u = i / 18 * TAU) => [x, y + (cos(u) > 0 ? 0.42 : 0.25) * cos(u), z + 0.25 * sin(u) * (cos(u) > 0 ? 1 - 0.75 * cos(u) ** 2 : 1)]), [1, 0, 0], 0.012); } }
  });
  return hung;
}
// the tree about its trunk's foot (ORC_TREE), and its charms, each about its knot: { mesh, hung: [{ at: the knot from the trunk's foot, mesh }] }
function meshOracleTree(lod) {
  const mb = new MB(1 << 16), T = orcTools(mb, lod); orcRig(mb, T, lod); const hung = orcTree(mb, T, orcWares(mb, T, lod), lod); mb.ea = mb.eb = mb.ec = 0; const m = mb.build(), foot = [ORC_TREE[0], 0, ORC_TREE[1]];
  const part = (k, o) => { const [v0, i0] = k < 0 ? [0, 0] : hung[k], [v1, i1] = hung[k + 1] || [m.nv, m.ib.length], vb = m.vb.slice(v0 * 20, v1 * 20), f = new Float32Array(vb); let rad = 0; for (let i = 0; i < f.length; i += 5) { for (let e = 0; e < 3; e++) f[i + e] -= o[e]; rad = max(rad, hypot(f[i], f[i + 1], f[i + 2])); } return { vb, ib: m.ib.slice(i0, i1).map((i) => i - v0), nv: v1 - v0, rad }; };
  return { mesh: part(-1, foot), hung: hung.map((h, k) => ({ at: h[2].map((v, e) => v - foot[e]), mesh: part(k, h[2]) })) };
}
// the ritual circle: two hoops laced with slats, the knot of coloured stones, and its four standing lamps; the six bowls and the boards before the door
function orcRites(mb, T, F, lod) {
  const [cx, cz] = [32.575, -24.255], seg = lod > 1 ? 20 : lod ? 36 : 72;
  for (const R of [7.125, 5.345]) { T.wood(120); mb.lathe([[R - 0.1, 0], [R - 0.1, 0.09], [R, 0.09], [R, 0]].reverse(), { seg, cx, cz, crease: 20 }); }
  if (lod < 2) for (let i = 0; i < 36; i++) for (const s of [1, -1]) { const a = (i * 10 + (s > 0 ? 0 : 1)) * DEG, e = s * 9.6 * DEG, h = s > 0 ? 0.07 : 0.05, p = [cx + 5.3 * cos(a - e), cz + 5.3 * sin(a - e)], q = [cx + 7.07 * cos(a + e * 0.75), cz + 7.07 * sin(a + e * 0.75)], d = [q[0] - p[0], q[1] - p[1]], l = hypot(...d), n = [-d[1] / l * 0.05, d[0] / l * 0.05], Q = (y) => [[p[0] - n[0], y, p[1] - n[1]], [q[0] - n[0], y, q[1] - n[1]], [q[0] + n[0], y, q[1] + n[1]], [p[0] + n[0], y, p[1] + n[1]]]; T.wood(100 + 40 * h2(i, 50 + s)); if (lod) T.face(Q(h), [0, 1, 0]); else T.solid(Q(0), Q(h), [0]); }
  for (let i = 0; i < ORC_STONES.length; i += 6) { const [x, z, a, b, t, h] = ORC_STONES.slice(i, i + 6).map((v, k) => (k === 4 ? v * DEG : v / 100)), r = h2(i, 77), small = a < 0.2; if (lod > 1 && a < 0.4) continue; const n = lod > 1 ? 5 : lod ? 6 : 12, ct = cos(t), st = sin(t), P = (k, u, y) => { const w = 1 + 0.12 * sin(u * 2 + r * 20) + 0.06 * sin(u * 3 + r * 40), X = a * k * w * cos(u), Z = b * k * w * sin(u); return [cx + x + X * ct - Z * st, y, cz + z + X * st + Z * ct]; };
    const f = small ? F.teal : r < 0.12 ? F.white : r < 0.42 ? F.rust : r < 0.62 ? F.clay : F.cream; f(); const rings = lod ? [[1, 0], [0.8, h]] : [[1, 0], [1, h * 0.45], [0.86, h * 0.85], [0.55, h]], I = rings.map(([k, y], j) => Array.from({ length: n + 1 }, (_, s) => { const u = s / n * TAU, p = P(k, u, y), up = [0.2, 0.5, 1.4, 5][lod ? j * 2 : j], o = P(1, u, 0); return mb.v(...p, ...vnorm([o[0] - cx - x, up * b, o[2] - cz - z])); })); for (let j = 0; j + 1 < I.length; j++) for (let s = 0; s < n; s++) mb.quad(I[j][s], I[j][s + 1], I[j + 1][s + 1], I[j + 1][s]); const c = mb.v(cx + x, h + 0.004, cz + z, 0, 1, 0), J = I[I.length - 1]; for (let s = 0; s < n; s++) mb.tri(J[s], J[s + 1], c);
    if (!lod && r >= 0.12 && r < 0.42 && !small) for (const [k, g] of [[-0.42, F.teal], [0, F.white], [0.4, F.teal]]) { g(); const m = 6, w = 0.09, q = (s, e) => { const v = -0.62 + 1.24 * s, X = a * (k + 0.16 * sin(s * 9 + r * 30) + e), Z = b * v * sqrt(max(0.1, 1 - k * k)), y = h * 1.02 - 0.05 * h * (X * X / a / a + Z * Z / b / b) * 3 + 0.006; return [cx + x + X * ct - Z * st, y, cz + z + X * st + Z * ct]; }; for (let s = 0; s < m; s++) T.face([q(s / m, -w), q((s + 1) / m, -w), q((s + 1) / m, w), q(s / m, w)], [0, 1, 0]); } }
  // unlit: ash and charred sticks in the bowls
  const embers = (x, y, z, r, j) => { F.ash(); mb.lathe([[r, y], [0, y + 0.03]], { seg: lod > 1 ? 7 : lod ? 10 : 20, cx: x, cz: z }); if (lod) return; for (let i = 0; i < 4; i++) { const u = i * 1.4 + j, k = r * (0.45 + 0.2 * h2(i, j)), o = r * 0.3 * (h2(i, j + 9) - 0.5); T.pole([x - k * cos(u) + o, y + 0.05 + 0.02 * i, z - k * sin(u)], [x + k * cos(u) + o, y + 0.07 + 0.03 * i, z + k * sin(u) + o], r * 0.09, 0, r * 0.07, 5); } };
  [[25.79, -17.19], [25.79, -30.51], [39.51, -17.19], [39.51, -30.51]].forEach(([x, z], j) => { const { red, black, white, cream } = F, P = [[0.28, 0], [0.28, 0.05], [0.16, 0.065], [0.11, 0.11], [0.1, 0.16], [0.1, 1.5], [0.11, 2.48], [0.15, 2.6], [0.18, 2.69], [0.16, 2.74], [0.2, 2.78], [0.26, 2.81], [0.32, 2.87], [0.4, 2.95]], at = F.pot(x, 0, z, P, lod > 1 ? [[2.95, red]] : [[0.06, red], [0.12, white], [0.17, black], [0.4, red], [0.44, white], [1.2, red], [1.72, cream], [2.42, red], [2.47, white], [2.52, black], [2.6, red], [2.64, white], [2.74, black], [2.92, red], [2.95, black]], lod > 1 ? 5 : lod ? 9 : 18); F.lozenges(x, 0, z, at, 1.28, 1.64, 5, black, 0.34); black(); mb.lathe([[0.4, 2.95], [0.33, 2.91]], { seg: lod > 1 ? 5 : lod ? 9 : 18, cx: x, cz: z }); embers(x, 2.915, z, 0.33, j); });
  [[14.77, -27.95], [2.09, -27.95], [2.09, -33.85], [14.77, -33.85], [2.09, -21.66], [14.77, -21.66]].forEach(([x, z], j) => { const { rust, brown, cream } = F; F.pot(x, 0, z, [[0.67, 0], [0.67, 0.07], [0.38, 0.09], [0.36, 0.2], [0.4, 0.22], [0.4, 0.3], [0.37, 0.32], [0.41, 0.42], [0.41, 0.5], [0.39, 0.52], [0.46, 1.2], [0.44, 1.27], [0.58, 1.4], [0.58, 1.64], [0.34, 1.68]], lod > 1 ? [[1.68, rust]] : [[0.08, rust], [0.21, brown], [0.31, rust], [0.33, cream], [1.24, rust], [1.42, brown], [1.45, cream], [1.68, rust]], lod > 1 ? 7 : lod ? 12 : 24); F.brown(); mb.lathe([[0.32, 1.68], [0.4, 1.73], [0.56, 1.82], [0.7, 1.97]], { seg: lod > 1 ? 7 : lod ? 12 : 24, cx: x, cz: z }); F.rust(); mb.lathe([[0.7, 1.97], [0.61, 1.9]], { seg: lod > 1 ? 7 : lod ? 12 : 24, cx: x, cz: z }); embers(x, 1.9, z, 0.62, j + 5); });
  // nine boards laid over the ground to the steps
  [[3.68, -26.17, 10.97, -26.09], [3.96, -29.95, 11.25, -30.17], [4.2, -22, 11.67, -21.94], [4.6, -28.04, 11.89, -27.97], [4.65, -28.88, 11.97, -28.62], [4.7, -19.53, 12.17, -19.83], [4.92, -23.15, 12.39, -23.37], [4.95, -24.92, 12.25, -24.41], [4.94, -20.36, 12.41, -20.33]].forEach(([x0, z0, x1, z1], i) => { T.wood(120 + 70 * h2(i, 31)); const w = 0.24, q = (y) => [[x0, y, z0 - w], [x1, y, z1 - w], [x1, y, z1 + w], [x0, y, z0 + w]]; if (lod) T.face(q(0.09), [0, 1, 0]); else T.solid(q(-0.15), q(0.09 + 0.02 * h2(i, 3)), [0]); });
}
// under the thatch and by the walls: rugs, cushions, chests, poles and pots
function orcGoods(mb, T, F, lod) {
  const { rust, red, cream, brown, white, black, blue, teal, clay, pot, mouth, lozenges, strip, patch, cushion, chest } = F, g = lod ? 0.03 : 0;
  // the long rug in three stripes, the banded one, and the plain sheet over their ends
  const A = [[33.82, -1.67], [30.8, 7.75], [25.39, 6.19], [28.49, -3.54]], B = [[24.98, -9.86], [29.37, -7.87], [27.87, -3.53], [23.48, -5.52]], C = [[30.92, -1.58], [25.22, -0.26], [23.72, -6.52], [29.37, -7.87]];
  strip(A, 0.04 + g, 0, 1, 0, 0.27, cream); strip(A, 0.04 + g, 0, 1, 0.27, 0.66, rust); strip(A, 0.04 + g, 0, 1, 0.66, 1, brown); strip(B, 0.04 + g, 0, 1, 0, 1, brown); strip(C, 0.075 + g * 3, 0, 1, 0, 1, clay);
  if (!lod) {
    for (let i = 0; i < 11; i++) { const s = 0.05 + i * 0.085; if (i % 3 === 2) strip(A, 0.05, s, s + 0.025, 0.02, 0.25, brown); else for (const t of [0.05, 0.16]) strip(A, 0.05, s, s + 0.04, t, t + 0.05, i % 5 === 3 ? rust : brown); }
    for (const [s, t, r, f] of [[0.2, 0.46, 1, brown], [0.42, 0.42, 0.55, cream], [0.55, 0.5, 0.55, cream], [0.78, 0.46, 1, brown]]) patch(A, 0.05, Array.from({ length: 6 }, (_, k) => [s + 0.045 * r * cos(k / 6 * TAU), t + 0.085 * r * sin(k / 6 * TAU)]), f); for (const s of [0.2, 0.78]) patch(A, 0.055, Array.from({ length: 6 }, (_, k) => [s + 0.022 * cos(k / 6 * TAU), 0.46 + 0.042 * sin(k / 6 * TAU)]), rust);
    for (const [e, o] of [[0, -1], [1, 1]]) for (let i = 0; i < 34; i++) { const t = (i + 0.5) / 34; patch(A, 0.03, [[e, t - 0.006], [e, t + 0.006], [e + o * (0.022 + 0.018 * h2(i, e)), t + 0.012 * (h2(i, e + 4) - 0.5)]], brown); }
    strip(B, 0.05, 0.92, 0.97, 0, 1, rust); strip(B, 0.05, 0.8, 0.83, 0, 1, cream); for (let i = 0; i < 6; i++) { const t = 0.06 + i * 0.155; strip(B, 0.05, 0.1, 0.75, t, t + 0.08, cream); strip(B, 0.056, 0.13, 0.54, t + 0.024, t + 0.056, rust); strip(B, 0.056, 0.58, 0.71, t + 0.024, t + 0.056, brown); }
  }
  const lump = (x, z, a, b, h) => { F.clay(); mb.ec = 45; mb.lathe([[a, 0], [a * 1.05, h * 0.3], [a * 0.8, h * 0.75], [a * 0.35, h], [0, h]], { seg: lod ? 5 : 9, cx: x, cz: z }); }; if (lod < 2) { lump(25.35, -0.62, 0.3, 0.3, 0.4); lump(29.1, -7.55, 0.3, 0.3, 0.4); }
  // the round seat, and five cushions
  { const [x, z] = [26.15, -1.85], at = pot(x, 0, z, [[0.5, 0], [0.64, 0.05], [0.69, 0.15], [0.69, 0.76], [0.66, 0.85], [0.5, 0.92], [0, 0.94]], [[0.12, brown], [0.7, cream], [0.78, brown], [0.94, rust]]); lozenges(x, 0, z, at, 0.18, 0.66, 11, brown, 0.36); if (!lod) for (let i = 0; i < 7; i++) { cream(); const u = i / 6 * TAU, r = i === 6 ? 0 : 0.4, e = 0.14; T.face([[0, e], [e, 0], [0, -e], [-e, 0]].map(([a, b]) => [x + r * cos(u) + a, 0.95, z + r * sin(u) + b]), [0, 1, 0]); } }
  if (lod < 2) { const S = [[0.16, cream], [0.26, brown], [0.42, cream], [0.58, brown], [0.74, cream], [0.84, brown], [1, cream]]; cushion(27.75, 0.26, -1.72, 0.52, 0.52, 0.17, 0.78, 0, [[1, rust]]); cushion(26.46, 0.45, -2.68, 0.5, 0.42, 0.15, 0.26, 1.15, S); cushion(28.37, 0.26, -5.53, 0.52, 0.46, 0.17, 0.6, 0, [[1, cream]], 1); cushion(26.62, 0.26, -4.85, 0.55, 0.45, 0.17, 0.35, 0.1, S); cushion(25.72, 0.36, -5.2, 0.48, 0.46, 0.15, 0.5, 0.5, [[1, cream]], 1); }
  chest(22, -1.1, 3, 2.05, 1.92, 95 * DEG); chest(24.01, -0.48, 1.99, 1.15, 1.15, 75 * DEG, 0, 125); chest(22.93, -4.05, 1.99, 1.15, 1.15, 110 * DEG, 0, 100); chest(32.8, 5.4, 3, 2.05, 1.92, -40 * DEG); chest(32.05, 3, 1.9, 1.55, 1.45, -42 * DEG, 0, 125); chest(-12.78, 10.46, 2.9, 1.85, 1.92, 20 * DEG);
  // poles in two heaps
  for (const [x, z, a] of [[22.2, 7.65, 110], [25.47, 2.99, 95]]) for (let i = 0; i < (lod > 1 ? 1 : lod ? 3 : 8); i++) { const u = a * DEG, s = [cos(u), sin(u)], o = lod > 1 ? 0 : (i % 4 - 1.5) * 0.14, y = lod > 1 ? 0.12 : 0.07 + 0.13 * (i > 3) + 0.01 * i, l = i > 3 ? 1.1 + 0.6 * h2(i, 8) : 1.72, d = 0.5 * (h2(i, a) - 0.5), k = 0.05 * (h2(i, 91) - 0.5), P = (e, w) => [x + s[0] * (d + e * l) - s[1] * (o + w + e * k), 0, z + s[1] * (d + e * l) + s[0] * (o + w + e * k)], q = (h) => [P(-1, -0.065), P(1, -0.065), P(1, 0.065), P(-1, 0.065)].map((p) => [p[0], h, p[2]]); T.wood(90 + 70 * h2(i, 90)); T.solid(q(y - 0.06), q(y + 0.06), []); }
  // the pots, by their measured outlines
  const jarBig = (x, z) => { const at = pot(x, 0, z, [[0.66, 0], [0.78, 0.08], [0.85, 0.19], [1, 0.45], [1.21, 1.01], [1.35, 1.43], [1.46, 1.85], [1.55, 2.23], [1.59, 2.54], [1.57, 2.82], [1.48, 2.95], [1.31, 3.04], [1.29, 3.13], [1.36, 3.22], [1.41, 3.29]], lod > 1 ? [[1.95, blue], [3.29, white]] : [[0.16, black], [0.3, blue], [1.5, white], [1.58, black], [1.86, blue], [1.94, black], [3.29, white]]); lozenges(x, 0, z, at, 0.32, 1.46, 16, blue, 0.44); lozenges(x, 0, z, at, 0.5, 1.2, 16, black, 0.22); lozenges(x, 0, z, at, 1.61, 1.83, 30, white, 0.3); mouth(x, 0, z, 1.41, 3.29, 1.25, 3.09, 1.25, 2.2, white); };
  const jarClay = (x, z) => { pot(x, 0, z, [[0.41, 0], [0.48, 0.05], [0.61, 0.29], [0.7, 0.5], [0.83, 0.88], [0.95, 1.37], [0.98, 1.57], [0.97, 1.74], [0.9, 1.84], [0.8, 1.93], [0.86, 2.03]], [[1.7, clay], [1.76, rust], [2.03, clay]]); mouth(x, 0, z, 0.86, 2.03, 0.76, 1.93, 0.76, 1.3, clay); };
  const low = (x, z) => { const at = pot(x, 0, z, [[0.23, 0], [0.34, 0.06], [0.43, 0.15], [0.55, 0.33], [0.61, 0.54], [0.61, 0.74], [0.51, 0.91], [0.4, 0.99], [0.25, 1.08], [0.23, 1.14], [0.25, 1.17]], [[0.5, black], [0.54, white], [0.74, red], [0.78, white], [1.13, black], [1.17, red]]); lozenges(x, 0, z, at, 0.57, 0.71, 12, black, 0.25); mouth(x, 0, z, 0.25, 1.17, 0.2, 1.12, 0.2, 1, black); };
  const jug = (x, z, a) => { const at = pot(x, 0, z, [[0.28, 0], [0.35, 0.05], [0.42, 0.19], [0.5, 0.42], [0.54, 0.66], [0.52, 0.83], [0.41, 1.01], [0.28, 1.15], [0.19, 1.28], [0.15, 1.38], [0.27, 1.47], [0.25, 1.49]], [[0.52, black], [0.56, white], [0.8, red], [0.84, white], [1.49, black]]); lozenges(x, 0, z, at, 0.6, 0.76, 11, black, 0.25); mouth(x, 0, z, 0.25, 1.49, 0.12, 1.4, 0.12, 1.3, black); if (lod < 2) { black(); const s = [cos(a), sin(a)]; mb.tube([[0.2, 1.4], [0.42, 1.42], [0.62, 1.22], [0.66, 0.92], [0.52, 0.66]].map(([r, y]) => [x + s[0] * r, y, z + s[1] * r, 0.04]), lod ? 3 : 6); } };
  jarBig(-6.99, 10.62); jarBig(24.53, 7.83); jarClay(-18.07, 7.5); jarClay(22.96, -8.12); low(-9.26, 9.98); low(22.86, 5.06); jug(-8.69, 11.5, -2.62); jug(24.36, 5.08, -1.57);
  { const [x, z] = [24.32, 3.18], at = pot(x, 0, z, [[0.28, 0], [0.34, 0.05], [0.5, 0.22], [0.6, 0.41], [0.63, 0.62], [0.6, 0.84], [0.5, 1.18], [0.41, 1.4], [0.46, 1.51]], [[0.14, red], [0.17, cream], [0.32, red], [0.35, cream], [0.52, red], [0.98, cream], [1.51, red]]); lozenges(x, 0, z, at, 0.56, 0.94, 10, teal, 0.4); lozenges(x, 0, z, at, 0.64, 0.86, 10, red, 0.22); mouth(x, 0, z, 0.46, 1.51, 0.37, 1.4, 0.37, 1.1, red); }
  { const [x, z] = [22.29, 1.71]; pot(x, 0, z, [[0.53, 0], [0.31, 0.15], [0.44, 0.38], [0.57, 0.5], [0.57, 0.6], [0.46, 0.69], [0.44, 0.8], [0.5, 0.86], [0.33, 0.94], [0, 0.95]], [[0.5, clay], [0.56, rust], [0.78, clay], [0.95, cream]]); }
  { const [x, z] = [24.4, -9], at = pot(x, 0, z, [[0.3, 0], [0.37, 0.08], [0.45, 0.19], [0.52, 0.33], [0.54, 0.45], [0.52, 0.6], [0.43, 0.7], [0.31, 0.82], [0.21, 1], [0.14, 1.27], [0.25, 1.76], [0.25, 1.8]], [[0.1, black], [0.56, blue], [0.62, black], [0.9, red], [0.94, black], [1.14, cream], [1.18, black], [1.74, red], [1.8, black]]); lozenges(x, 0, z, at, 0.14, 0.52, 14, white, 0.3); lozenges(x, 0, z, at, 0.22, 0.44, 14, black, 0.14); mouth(x, 0, z, 0.25, 1.8, 0.11, 1.3, 0.11, 1.2, black); }
}
// the graven slab before the tree, in line with its trunk and clear of its roots, on the wing's far side: grey granite, its frame and an emblem standing out of it in black (the slab of circles it was before: tools/kitlab/guardados/placa_circulos.js)
const ORC_EMBLEM = [[[-598,1067,-579,1076,-591,1038,-593,987,-572,923,-532,883,-497,869,-461,866,-405,888,-370,925,-351,968,-346,996,-356,1067,-344,1060,-308,1020,-290,958,-294,897,-325,833,-372,789,-433,763,-513,763,-577,791,-629,848,-652,911,-650,977,-640,1008,-619,1045], [906,629,937,499,942,388,923,275,883,177,824,89,749,12,603,-115,546,-188,523,-238,513,-273,511,-320,523,-363,537,-386,570,-414,600,-426,643,-429,612,-445,589,-450,530,-445,478,-419,443,-381,424,-346,410,-283,410,-245,419,-193,443,-134,487,-68,579,26,709,146,758,207,803,285,841,391,857,476,864,556,864,732], [16,1653,31,1441,141,1420,200,1399,266,1363,330,1316,391,1255,436,1196,424,1236,384,1316,318,1408,217,1505,106,1578,195,1554,266,1523,370,1455,457,1370,513,1288,546,1220,572,1147,591,1055,593,956,570,831,539,749,497,671,450,605,377,530,431,546,494,577,586,636,690,730,763,826,758,786,739,728,697,650,638,582,589,539,530,499,433,450,327,412,179,381,40,372,47,181,61,108,85,47,94,45,132,61,174,99,193,132,202,177,198,212,181,252,165,275,108,330,144,327,181,316,224,292,257,259,278,221,290,170,278,85,396,179,523,306,626,433,699,544,688,473,650,370,584,254,511,160,429,75,325,-9,217,-80,115,-129,111,-137,198,-275,318,-431,421,-537,534,-629,542,-626,598,-551,695,-443,728,-372,725,-313,699,-268,659,-235,612,-219,636,-212,690,-214,725,-226,756,-245,786,-273,808,-304,833,-381,829,-454,801,-518,739,-593,591,-742,530,-831,487,-918,454,-1027,445,-1092,445,-1194,454,-1267,429,-1215,403,-1114,398,-979,403,-939,419,-866,443,-798,494,-695,534,-636,440,-626,363,-600,290,-558,240,-516,172,-589,111,-673,47,-650,80,-565,165,-412,47,-243,47,-650,111,-673,78,-732,80,-737,155,-753,240,-789,311,-838,353,-885,198,-841,85,-826,45,-829,26,-1290,0,-1634,-19,-1429,-47,-833,-66,-831,-144,-848,-235,-888,-294,-930,-358,-1003,-388,-1074,-396,-1154,-381,-1229,-339,-1326,-275,-1420,-191,-1516,-64,-1639,85,-1759,7,-1738,-87,-1700,-202,-1639,-294,-1575,-358,-1521,-433,-1439,-480,-1370,-518,-1293,-542,-1206,-544,-1104,-518,-1012,-471,-935,-391,-852,-299,-791,-191,-749,-82,-732,-80,-728,-144,-622,-49,-636,-49,-245,-162,-412,-106,-504,-49,-636,-144,-622,-238,-513,-283,-551,-327,-579,-429,-622,-539,-643,-619,-640,-518,-593,-447,-549,-374,-490,-323,-438,-261,-365,-207,-287,-120,-134,-240,-66,-374,31,-527,174,-596,254,-598,247,-563,120,-546,26,-539,-68,-542,-139,-567,-280,-598,-365,-626,-419,-617,-308,-617,-226,-624,-132,-643,-24,-704,191,-817,490,-876,671,-906,803,-918,899,-918,991,-911,1038,-895,951,-857,841,-803,728,-749,636,-650,494,-539,358,-424,231,-292,104,-283,101,-290,139,-285,195,-250,261,-226,285,-186,311,-139,327,-104,330,-165,275,-184,247,-200,205,-202,158,-193,125,-172,92,-134,61,-92,45,-68,94,-52,167,-45,231,-42,379,-132,398,-177,414,-228,443,-264,476,-151,447,-45,445,-40,607,-132,624,-205,659,-235,690,-254,725,-259,789,-238,843,-207,878,-181,897,-113,923,-38,921,-38,890,-59,892,-113,871,-151,838,-167,805,-167,775,-153,744,-127,718,-80,695,-42,688,-38,890,-38,921,-35,1328,38,1326,35,1107,38,1097,38,692,52,690,122,718,184,775,214,836,221,904,207,961,165,1024,104,1071,38,1097,35,1107,137,1102,186,1085,226,1062,268,1022,294,982,311,939,320,883,316,826,299,777,275,737,238,695,198,664,144,636,40,610,40,461,49,459,108,478,188,518,268,579,323,638,365,702,405,798,417,855,419,935,410,996,391,1055,363,1111,318,1173,257,1231,191,1276,94,1316,38,1326,-35,1328,-104,1326,-207,1297,-266,1269,-341,1215,-398,1156,-445,1081,-469,1008,-473,947,-499,1005,-504,1085,-492,1142,-466,1203,-431,1255,-372,1311,-294,1363,-200,1406,-113,1429,-38,1436,-33,1441,-19,1639,0,1759]], [[937,499,923,275,824,89,546,-188,513,-273,523,-363,570,-414,643,-429,589,-450,530,-445,478,-419,424,-346,410,-283,419,-193,487,-68,709,146,803,285,857,476,864,732], [-579,1076,-593,987,-572,923,-532,883,-461,866,-405,888,-370,925,-346,996,-356,1067,-308,1020,-290,958,-294,897,-325,833,-433,763,-513,763,-577,791,-629,848,-652,911,-650,977,-619,1045], [31,1441,141,1420,266,1363,436,1196,384,1316,318,1408,217,1505,106,1578,266,1523,457,1370,513,1288,572,1147,593,956,570,831,497,671,377,530,586,636,690,730,763,826,739,728,697,650,530,499,327,412,40,372,47,181,85,47,174,99,202,177,181,252,108,330,181,316,257,259,290,170,278,85,523,306,699,544,650,370,511,160,325,-9,111,-137,318,-431,534,-629,695,-443,728,-372,725,-313,699,-268,612,-219,690,-214,756,-245,808,-304,833,-381,829,-454,801,-518,591,-742,487,-918,445,-1092,454,-1267,403,-1114,403,-939,443,-798,534,-636,363,-600,240,-516,111,-673,47,-650,165,-412,47,-243,47,-650,111,-673,80,-737,240,-789,353,-885,198,-841,45,-829,0,-1634,-47,-833,-144,-848,-235,-888,-358,-1003,-388,-1074,-396,-1154,-339,-1326,-191,-1516,85,-1759,-87,-1700,-294,-1575,-433,-1439,-518,-1293,-544,-1104,-518,-1012,-471,-935,-391,-852,-299,-791,-80,-728,-49,-636,-49,-245,-162,-412,-49,-636,-80,-728,-238,-513,-327,-579,-429,-622,-619,-640,-447,-549,-323,-438,-207,-287,-120,-134,-374,31,-596,254,-546,26,-542,-139,-567,-280,-626,-419,-617,-226,-643,-24,-876,671,-918,899,-911,1038,-857,841,-749,636,-539,358,-292,104,-285,195,-250,261,-186,311,-104,330,-184,247,-202,158,-172,92,-92,45,-52,167,-42,379,-177,414,-264,476,-151,447,-45,445,-40,607,-132,624,-205,659,-254,725,-259,789,-238,843,-181,897,-113,923,-38,921,-38,890,-59,892,-151,838,-167,775,-127,718,-42,688,-38,890,-38,921,-35,1328,38,1326,35,1107,38,1097,38,692,122,718,184,775,214,836,221,904,165,1024,38,1097,35,1107,137,1102,226,1062,294,982,320,883,299,777,238,695,144,636,40,610,49,459,188,518,323,638,405,798,419,935,391,1055,318,1173,191,1276,38,1326,-35,1328,-207,1297,-341,1215,-445,1081,-473,947,-499,1005,-504,1085,-466,1203,-372,1311,-200,1406,-33,1441,0,1759]]]; // the emblem on the slab under the tree, near and far: closed outlines, across and along it, in mm
function orcSlab(mb, T, lod) {
  const [X, Z, L, W] = ORC_SLAB, H = 0.2, gr = (t) => { mb.mat = M.PLASTER; mb.eb = SPHINX_STONE; mb.ea = GRANITE; mb.ec = t; }, dark = () => gr(40), grey = () => gr(210), pale = () => gr(150), P = (u, v, y) => [X + v, H + y, Z + u], F = T.face;
  // a raised shape: the outline Q ([u, v]) seen from its middle c, up to h, its edge falling away by e
  const rise = (Q, c, h, e = 0.018, y = 0) => { const m = Q.length, I = Q.map(([u, v]) => { const l = hypot(u - c[0], v - c[1]) || 1; return [u - (u - c[0]) / l * e, v - (v - c[1]) / l * e]; }); for (let i = 0; i < m; i++) { const j = (i + 1) % m, a = Q[i], b = Q[j], p = [(a[0] + b[0]) / 2 - c[0], (a[1] + b[1]) / 2 - c[1]]; let n = [b[1] - a[1], a[0] - b[0]]; if (n[0] * p[0] + n[1] * p[1] < 0) n = n.map((k) => -k); const l = hypot(...n) || 1; F([P(...a, y), P(...b, y), P(...I[j], h), P(...I[i], h)], [n[1] / l, 0.5, n[0] / l]); F([P(...c, h), P(...I[i], h), P(...I[j], h)], [0, 1, 0]); } };
  // a band between two curves, a(t) within and b(t) without, t from 0 to 1; closed when it comes round
  const band = (a, b, h, n, open, y = 0) => { const e = 0.016; for (let i = 0; i < n; i++) { const A = a(i / n), B = a((i + 1) / n), C = b((i + 1) / n), D = b(i / n), s = (p, q) => { const l = hypot(q[0] - p[0], q[1] - p[1]) || 1, k = min(e, l * 0.4) / l; return [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k]; }, a1 = s(A, D), b1 = s(B, C), c1 = s(C, B), d1 = s(D, A), o = [D[0] - A[0] + C[0] - B[0], D[1] - A[1] + C[1] - B[1]], l = hypot(...o) || 1, n3 = [o[1] / l, 0.5, o[0] / l]; F([P(...a1, h), P(...b1, h), P(...c1, h), P(...d1, h)], [0, 1, 0]); F([P(...D, y), P(...C, y), P(...c1, h), P(...d1, h)], n3); F([P(...A, y), P(...B, y), P(...b1, h), P(...a1, h)], [-n3[0], 0.5, -n3[2]]); if (open && (!i || i === n - 1)) { const [p, q, r, t, k] = i ? [B, C, c1, b1, 1] : [A, D, d1, a1, -1], w = [(B[0] - A[0]) * k, (B[1] - A[1]) * k]; F([P(...p, y), P(...q, y), P(...r, h), P(...t, h)], [w[1], 0.01, w[0]]); } } };
  // the slab, its edge chamfered, and its frame
  const box = (w, l) => [[-w, -l], [w, -l], [w, l], [-w, l]], at = (Q, y) => Q.map(([u, v]) => P(u, v, y)), sd = (A, B, up) => A.forEach((p, i) => { const j = (i + 1) % 4, n = [[-1, 0], [0, 1], [1, 0], [0, -1]][i]; F([p, A[j], B[j], B[i]], [n[0], up, n[1]]); });
  const fw = 0.22, fh = 0.055, out = box(W, L), rim = box(W - 0.03, L - 0.03), inn = box(W - fw, L - fw), inb = box(W - fw - 0.02, L - fw - 0.02);
  dark(); sd(at(out, -H - 0.35), at(out, fh - 0.03), 0); sd(at(out, fh - 0.03), at(rim, fh), 1); { const a = at(rim, fh), b = at(inn, fh), c = at(inb, 0); a.forEach((p, i) => { const j = (i + 1) % 4, n = [[1, 0], [0, -1], [-1, 0], [0, 1]][i]; F([p, a[j], b[j], b[i]], [0, 1, 0]); F([b[i], b[j], c[j], c[i]], [n[0], 0.6, n[1]]); }); grey(); F(c, [0, 1, 0]); }
  if (lod < 2) { // drawn on the frame: lozenges between pairs of bars; within it a fine raised line
    pale(); const m = fw / 2 + 0.01, y = fh + 0.004, q = (u, v, a, b) => (lod ? F([P(u - a, v, y), P(u, v - b, y), P(u + a, v, y), P(u, v + b, y)], [0, 1, 0]) : rise([[u - a, v], [u, v - b], [u + a, v], [u, v + b]], [u, v], fh + 0.018, 0.008, fh)), bar = (u, v, a, b) => (lod ? 0 : rise([[u - a, v - b], [u + a, v - b], [u + a, v + b], [u - a, v + b]], [u, v], fh + 0.014, 0.006, fh));
    for (const s of [1, -1]) { for (let i = 0; i < 11; i++) { const v = (i - 5) * 0.345; q(s * (W - m), v, 0.055, 0.1); if (i < 10) for (const d of [0.155, 0.19]) bar(s * (W - m), v + d, 0.055, 0.009); } for (let i = 0; i < 7; i++) { const u = (i - 3) * 0.36; q(u, s * (L - m), 0.1, 0.055); if (i < 6) for (const d of [0.163, 0.198]) bar(u + d, s * (L - m), 0.009, 0.055); } }
    for (const a of [1, -1]) for (const b of [1, -1]) if (!lod) rise(box(0.06, 0.06).map(([u, v]) => [a * (W - m) + u, b * (L - m) + v]), [a * (W - m), b * (L - m)], fh + 0.02, 0.012, fh);
    dark(); if (!lod) { const g = 0.05, a = box(W - fw - g, L - fw - g), b = box(W - fw - g - 0.025, L - fw - g - 0.025); for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; band((t) => [mix(b[i][0], b[j][0], t), mix(b[i][1], b[j][1], t)], (t) => [mix(a[i][0], a[j][0], t), mix(a[i][1], a[j][1], t)], 0.018, 1, false); } }
  }
  // the emblem, standing out of the field in dark stone for whoever faces the tree
  dark(); const HI = 0.06, side = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]), same = (a, b) => a[0] === b[0] && a[1] === b[1]; for (const E of ORC_EMBLEM[lod ? 1 : 0]) {
    const Q = []; for (let i = E.length - 2; i >= 0; i -= 2) Q.push([E[i] / 1000, E[i + 1] / 1000]); if (Q.reduce((s, p, i) => { const q = Q[(i + 1) % Q.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0) < 0) Q.reverse();
    const n = Q.length, no = Q.map((p, i) => { const q = Q[(i + 1) % n], l = hypot(q[0] - p[0], q[1] - p[1]) || 1; return [(q[1] - p[1]) / l, (p[0] - q[0]) / l]; }), foot = Q.map((p, i) => { const a = no[(i + n - 1) % n], b = no[i], l = hypot(a[0] + b[0], a[1] + b[1]) || 1; return [p[0] + (a[0] + b[0]) / l * 0.012, p[1] + (a[1] + b[1]) / l * 0.012]; });
    Q.forEach((p, i) => { const k = (i + 1) % n; if (!same(p, Q[k])) F([P(...foot[i], 0), P(...foot[k], 0), P(...Q[k], HI), P(...p, HI)], [no[i][1], 0.4, no[i][0]]); });
    for (const I = Q.map((_, i) => i); I.length > 2;) { const m = I.length, k = I.findIndex((_, k) => { const a = Q[I[(k + m - 1) % m]], b = Q[I[k]], c = Q[I[(k + 1) % m]], d = side(a, b, c); return abs(d) < 1e-9 || (d > 0 && !I.some((j) => { const p = Q[j]; return !same(p, a) && !same(p, b) && !same(p, c) && side(a, b, p) >= 0 && side(b, c, p) >= 0 && side(c, a, p) >= 0; })); }); if (k < 0) break; const [a, b, c] = [I[(k + m - 1) % m], I[k], I[(k + 1) % m]].map((i) => Q[i]); if (side(a, b, c) > 1e-9) F([P(...a, HI), P(...b, HI), P(...c, HI)], [0, 1, 0]); I.splice(k, 1); }
  }
}
// the stones strewn under the tree and round the slab: [x, z, half length, half width, turn, height, squareness, luck]; those by the slab laid along its edges, as a second frame
const ORC_SLAB = [-39.45, -4.1, 2.1, 1.6]; // (its middle and half sizes)
let orcRubble = () => {
  const S = [], r = RNG(4107), [X, Z, L, W] = ORC_SLAB, put = (x, z, a, b, t, h, q) => S.push([x, z, a, b, t, h, q, r()]), rows = [[0.03, 0.4, 0.3, 0.62, 0.17, 0.26], [0.45, 0.27, 0.2, 0.44, 0.1, 0.19]];
  rows.forEach(([gap, deep, l0, l1, h0, h1], k) => { // each row: a stone at the corners, the rest cut to fill the side between them
    const l = L + gap + deep / 2, w = W + gap + deep / 2; for (const a of [1, -1]) for (const b of [1, -1]) put(X + a * l, Z + b * w, deep * 0.56, deep * 0.52, r() * 0.5 - 0.25, mix(h0, h1, r()), 0.6);
    for (const [cx, cz, t, half] of [[X, Z + w, 0, l], [X, Z - w, 0, l], [X + l, Z, PI / 2, w], [X - l, Z, PI / 2, w]]) { const run = 2 * half - deep * 1.1, C = []; let s = 0; while (s < run) { const c = mix(l0, l1, r() ** 1.4); C.push(c); s += c; } const f = run / s; let u = -run / 2; for (const c of C) { const n = c * f, m = u + n / 2, o = (r() - 0.5) * (k ? 0.08 : 0.025); u += n; if (k && r() < 0.12) continue; put(cx + cos(t) * m - sin(t) * o, cz + sin(t) * m + cos(t) * o, n / 2 * 0.95, deep / 2 * mix(0.84, 1, r()), t + (r() - 0.5) * (k ? 0.22 : 0.06), mix(h0, h1, r()), k ? 0.75 : 0.6); } }
  });
  const T0 = [-32.6, -4.1], edge = (x, z) => { const n = (fbm(x * 0.55 + 9, z * 0.55, 3) - 0.5) * 2.6, bx = abs(x - X) - L, bz = abs(z - Z) - W; return max(4.5 + n - hypot(x - T0[0], z - T0[1]), 1.45 + n * 0.45 - hypot(max(bx, 0), max(bz, 0)), min(2.7 + n * 0.6 - abs(z + 4.1), x + 38, -32 - x)); }, clear = 0.45 + 0.27 + 0.02; // (how far within the strewn ground)
  for (const [R0, R1, tries] of [[0.36, 0.55, 90], [0.24, 0.36, 380], [0.14, 0.24, 1300], [0.075, 0.14, 2600]]) for (let i = 0; i < tries; i++) { const x = mix(-43.4, -27.2, r()), z = mix(-9.6, 1.4, r()), a = mix(R0, R1, r()), m = edge(x, z); if (m < a * 1.6 - 0.12 || hypot(x - T0[0], z - T0[1]) < 0.95 || hypot(x + 32.08, z + 9.56) < 0.85 + a || (abs(x - X) < L + clear + a && abs(z - Z) < W + clear + a) || (m < 0.7 && r() < 0.45)) continue; if (S.some((s) => hypot(s[0] - x, s[1] - z) < (s[2] + s[3]) * 0.5 + a * 0.93)) continue; put(x, z, a * mix(1, 1.22, r()), a * mix(0.72, 0.95, r()), r() * PI, a * mix(0.38, 0.72, r()), 0.88); }
  orcRubble = () => S; return S;
};
function orcRocks(mb, T, lod) {
  orcRubble().forEach(([x, z, a, b, t, h, sq, k], j) => {
    const big = max(a, b); if (lod && big < (lod > 1 ? 0.2 : 0.13)) return; const n = lod > 1 ? 5 : lod ? 6 : big > 0.2 ? 11 : 7, ct = cos(t), st = sin(t), top = 0.72 + 0.12 * h2(j, 3), lean = [(h2(j, 5) - 0.5) * 0.5, (h2(j, 6) - 0.5) * 0.5];
    if (k < 0.56) { mb.mat = M.PLASTER; mb.eb = SPHINX_STONE; mb.ea = GRANITE; mb.ec = round(120 + 200 * k); } else if (k < 0.84) T.stone(); else { mb.mat = M.PLASTER; mb.eb = SPHINX_STONE; mb.ea = MUD; mb.ec = round(60 + 420 * (k - 0.84)); }
    const P = (s, u, y) => { const c = cos(u), e = sin(u), w = sq < 0.7 ? 1 + 0.05 * sin(u * 3 + j) : 1 + 0.13 * sin(u * 2 + j * 1.7) + 0.08 * sin(u * 3 + j), U = a * s * w * (abs(c) ** sq) * (c < 0 ? -1 : 1), V = b * s * w * (abs(e) ** sq) * (e < 0 ? -1 : 1); return [x + U * ct - V * st, y + (y > 0 ? h * (lean[0] * U / a + lean[1] * V / b) * 0.45 : 0), z + U * st + V * ct]; };
    const rings = lod ? [[1, -0.06], [top, h * 0.92]] : [[0.96, -0.08], [1, h * 0.42], [top + 0.1, h * 0.84], [top - 0.2, h]], up = lod ? [0.25, 1.6] : [0.05, 0.35, 1.1, 4], I = rings.map(([s, y], i) => Array.from({ length: n + 1 }, (_, q) => { const u = (q % n + 0.35) / n * TAU, p = P(s, u, y); return mb.v(...p, ...vnorm([p[0] - x, up[i] * b, p[2] - z])); }));
    for (let i = 0; i + 1 < I.length; i++) for (let q = 0; q < n; q++) mb.quad(I[i][q], I[i][q + 1], I[i + 1][q + 1], I[i + 1][q]); const c = mb.v(x, h * 1.02, z, 0, 1, 0), J = I[I.length - 1]; for (let q = 0; q < n; q++) mb.tri(J[q], J[q + 1], c);
  });
}
// what the two broken pillars lost, lying about them: [x, z, yaw, pitch, roll, sunk, stretches, near end broken, far end broken]; a stretch: [from, to, 0 the eight-sided shaft | 1 the head's square | 2 its graven part]
const ORC_FALLEN = [
  [-38.3, 20.5, -93, 3, 5, 0.75, [[0, 4.85, 0]], 0, 0], [-32.6, 15.4, -57, -5, 0, 0.9, [[0, 2.95, 0]], 0, 1], [-40, 11, -101, 3.5, -4, 0.8, [[0, 0.9, 0], [1.8, 4.7, 1], [4.82, 6.6, 2]], 1, 1], [-32.8, 8.4, -24, -9, 0, 1.0, [[0, 3.6, 2]], 1, 0],
  [-27.2, 21.6, -79, -3, -3, 0.7, [[0, 4.85, 0]], 1, 0], [-21.2, 23.4, 34, 4, 90, 0.9, [[0, 2.42, 0]], 0, 0], [-20.9, 17.2, 38, -7, -6, 0.8, [[0, 2.7, 0]], 0, 1], [-31.7, 31.4, 72, 78, 0, 0.5, [[0, 1.75, 0]], 0, 0], [-26.2, 12.4, -112, 3, 4, 0.8, [[0, 0.7, 0], [1.6, 4.5, 1], [4.62, 5.7, 2]], 1, 1]];
// a face with its own true normal, turned to `out`
const orcFlat = (T, P, out) => { let n = [0, 0, 0]; P.forEach((p, i) => { const q = P[(i + 1) % P.length]; n = [n[0] + (p[1] - q[1]) * (p[2] + q[2]), n[1] + (p[2] - q[2]) * (p[0] + q[0]), n[2] + (p[0] - q[0]) * (p[1] + q[1])]; }); if (hypot(...n) < 1e-6) return; if (n[0] * out[0] + n[1] * out[1] + n[2] * out[2] < 0) n = n.map((v) => -v); T.face(P, vnorm(n)); };
// a broken lump of the stone about (x, z), its half size s
const orcLump = (mb, T, x, z, s, k, y = 0.45) => { const r = RNG(k * 977 + 13), a = r() * TAU, b = (r() - 0.5) * 0.9, ca = cos(a), sa = sin(a), cb = cos(b), sb = sin(b), S = [s * mix(0.85, 1.3, r()), s * mix(0.5, 0.8, r()), s * mix(0.6, 1, r())], V = []; for (let i = 0; i < 8; i++) { const c = r() < 0.22 ? 0.55 : 1, q = [i & 1 ? 1 : -1, i & 2 ? 1 : -1, i & 4 ? 1 : -1].map((v, j) => v * S[j] * c * mix(0.7, 1.05, r())), u = q[0] * cb - q[1] * sb, h = q[0] * sb + q[1] * cb; V.push([x + u * ca - q[2] * sa, h + S[1] * y, z + u * sa + q[2] * ca]); }
  T.stone(); const m = [x, S[1] * y, z]; for (const F of [[0, 1, 3, 2], [4, 5, 7, 6], [0, 1, 5, 4], [2, 3, 7, 6], [0, 2, 6, 4], [1, 3, 7, 5]]) for (const f of [[F[0], F[1], F[2]], [F[0], F[2], F[3]]]) { const P = f.map((i) => V[i]); if (P.every((p) => p[1] < 0)) continue; orcFlat(T, P, [0, 1, 2].map((j) => (P[0][j] + P[1][j] + P[2][j]) / 3 - m[j])); } };
function orcFallen(mb, T, lod) {
  const w = 2.615, d = 1.8, c = 0.87, sect = (sq, e) => { const a = w - e, b = d - e, k = sq ? 0 : c; return [[-a + k, -b], [a - k, -b], [a, -b + k], [a, b - k], [a - k, b], [-a + k, b], [-a, b - k], [-a, -b + k]]; };
  ORC_FALLEN.forEach(([x, z, yaw, pitch, roll, sunk, S, b0, b1], id) => {
    const r = RNG(id * 131 + 7), L = S[S.length - 1][1], A = yaw * DEG, B = pitch * DEG, R = roll * DEG, t = [cos(A) * cos(B), sin(B), sin(A) * cos(B)], s = [-sin(A), 0, cos(A)], n = vcross(s, t), u = s.map((v, i) => v * cos(R) + n[i] * sin(R)), v = s.map((q, i) => n[i] * cos(R) - q * sin(R));
    const at = (p, l) => [0, 1, 2].map((i) => [x, 0, z][i] + u[i] * p[0] + v[i] * p[1] + t[i] * (l - L / 2)); let low = 1e9; for (const [a, b, k] of S) for (const l of [a, b]) for (const p of sect(k, 0)) low = min(low, at(p, l)[1]); const P = (p, l) => { const q = at(p, l); q[1] -= low + sunk; return q; };
    // each end: how far back its rim is worn or broken at the eight corners
    const worn = (k) => { const m = floor(r() * 8); return Array.from({ length: 8 }, (_, i) => (k ? 0.1 + 0.75 * r() : i === m ? 0.55 : 0.03 + 0.08 * r())); }, one = (e, sq) => (sq ? e.map((q, i) => e[i % 2 ? i : (i + 7) % 8]) : e), /* (a square end's corners are pairs of points: each pair as one) */ e0 = one(worn(b0), S[0][2]).map((q) => min(q, S[0][1] * 0.75)), e1 = one(worn(b1), S[S.length - 1][2]), rows = [];
    S.forEach(([a, b, k], i) => { if (i) rows.push([a, k, 0, k]); else rows.push([0, k, 0, k, e0]); if (!lod && !k) for (let j = a + 2.42; j < b - 0.6; j += 2.42) rows.push([j - 0.06, k, 0, k], [j, k, 0.07, k], [j + 0.06, k, 0, k]); rows.push([b, k, 0, k, i === S.length - 1 ? e1.map((q) => -q) : 0]); if (!lod && k === 1 && S[i + 1]) rows.push([b + 0.06, 1, 0.08, 1]); });
    const Q = rows.map(([l, k, e, , o]) => sect(k, e).map((p, i) => P(p, l + (o ? o[i] : 0)))), stone = (k) => { if (k === 2) { mb.mat = M.MARBLE; mb.eb = GLYPH; mb.ea = 22; } else T.stone(); };
    for (let i = 0; i + 1 < rows.length; i++) { stone(rows[i][3] === 2 && rows[i + 1][3] === 2 ? 2 : 0); const m = P([0, 0], (rows[i][0] + rows[i + 1][0]) / 2); for (let j = 0; j < 8; j++) { const k = (j + 1) % 8, F = [Q[i][j], Q[i][k], Q[i + 1][k], Q[i + 1][j]]; orcFlat(T, F, [0, 1, 2].map((q) => (F[0][q] + F[1][q] + F[2][q] + F[3][q]) / 4 - m[q])); } }
    T.stone(); for (const [k, o, l, g, br] of [[0, Q[0], 0, -1, b0], [rows.length - 1, Q[rows.length - 1], L, 1, b1]]) { const E = t.map((q) => q * g), sq = rows[k][1], wi = one(Array.from({ length: 8 }, () => (br ? 0.25 + 0.7 * r() : 0)), sq), I = sect(sq, br ? 0.55 : 0.22).map((p, i) => P(p, l - g * wi[i])), G = sect(0, 0.75).map((p) => P([p[0] * 0.8, p[1] * 0.8], l - g * (br ? 0.05 + 0.6 * r() : 0))), M0 = P([0, 0], l - g * (br ? 0.3 : 0)); for (let j = 0; j < 8; j++) { const q = (j + 1) % 8; orcFlat(T, [o[j], o[q], I[q]], E); orcFlat(T, [o[j], I[q], I[j]], E); if (br && !lod) { orcFlat(T, [I[j], I[q], G[q]], E); orcFlat(T, [I[j], G[q], G[j]], E); orcFlat(T, [G[j], G[q], M0], E); } else orcFlat(T, [I[j], I[q], M0], E); } }
  });
  for (const [x, z, s] of ORC_LUMPS) orcLump(mb, T, x, z, s, round(x * 7 + z * 31) + 900);
}
// the larger lumps, and the chips strewn round the pieces and the stumps
const ORC_LUMPS = [[-34.2, 24.4, 1.05], [-42.6, 16.2, 0.8], [-36.3, 15.3, 0.75], [-29.7, 17.7, 0.9], [-23.4, 20.4, 0.85], [-23.7, 15.2, 0.7], [-17.9, 20.6, 0.6], [-30.6, 25.5, 0.8], [-36, 31.7, 0.9], [-24.6, 31.6, 0.75], [-29.4, 10, 0.7], [-42.2, 24, 0.7], [-36.4, 7.2, 0.6]];
let orcChipList = () => {
  const r = RNG(8123), C = [], from = [...ORC_FALLEN.map((p) => [p[0], p[1], 3.4]), ...ORC_LUMPS.map((p) => [p[0], p[1], 1.9]), [-26.445, 28.12, 3.8], [-36.99, 28.12, 3.8], [-26.445, 28.12, 3.8], [-36.99, 28.12, 3.8]], under = (x, z, s) => ORC_FALLEN.some((p) => { const a = p[2] * DEG, dx = x - p[0], dz = z - p[1], L = p[6][p[6].length - 1][1]; return abs(dx * cos(a) + dz * sin(a)) < L / 2 * cos(p[3] * DEG) + 0.1 && abs(dz * cos(a) - dx * sin(a)) < (abs(p[4]) > 45 ? 1.8 : 2.6) + s * 0.3; }) || [-26.445, -36.99].some((X) => abs(x - X) < 2.6 + s * 0.4 && abs(z - 28.12) < 1.8 + s * 0.4);
  for (let i = 0; i < 700 && C.length < 260; i++) { const [X, Z, R] = from[floor(r() * from.length)], a = r() * TAU, l = R * (0.45 + 0.85 * r()), x = X + cos(a) * l, z = Z + sin(a) * l, s = mix(0.1, 0.5, r() ** 2.4); if (z > 33 || z < 6.6 || x > -18.5 || x < -42.5 || under(x, z, s) || ORC_LUMPS.some((p) => hypot(p[0] - x, p[1] - z) < p[2] + s) || C.some((p) => hypot(p[0] - x, p[1] - z) < (p[2] + s) * 0.9)) continue; C.push([x, z, s]); }
  orcChipList = () => C; return C;
};
function orcChips(mb, T, lod) { orcChipList().forEach(([x, z, s], i) => { if (lod && s < (lod > 1 ? 0.3 : 0.17)) return; orcLump(mb, T, x, z, s, i, 0.6); }); }
function meshOracle(lod) { const mb = new MB(1 << 17), T = orcTools(mb, lod); orcRig(mb, T, lod); orcTower(mb, T, lod); orcWing(mb, T, lod); orcAwnings(mb, T, lod); orcShelter(mb, T, lod); orcPillars(mb, T, lod); orcFallen(mb, T, lod); orcFences(mb, T, lod); mb.ea = mb.eb = mb.ec = 0; return mb.build(); }
// its yard but for the tree, in the house's own frame: small things, let go of sooner
// the boards before the door carried on to the quay's walk, over the sand, each lying as the ground does (g: its height at x, z, all from the house's middle) and, nearer the walk, turned to its kerb
function meshOracleBoards(lod, g) {
  const mb = new MB(1 << 13), T = orcTools(mb, lod);
  [31.55, 32.4, 34.1, 35.25, 36.5, 38.25, 39.1, 40.2, 41.95, 42.8, 44.45, 45.6, 46.7, 48.3, 49.15, 50.35, 51.45].forEach((v, i) => {
    const x0 = 3.7 + 1.3 * h2(i, 41), x1 = x0 + 7.25 + 0.25 * h2(i, 42), k = 0.33 * sstep(36, 50, v) + 0.12 * (h2(i, 43) - 0.5) * sstep(51, 45, v), z0 = -v - k, z1 = -v + k, xm = (x0 + x1) / 2;
    let y0 = max(g(x0, z0 - 0.24), g(x0, z0 + 0.24)), y1 = max(g(x1, z1 - 0.24), g(x1, z1 + 0.24)); const up = max(0, max(g(xm, -v - 0.24), g(xm, -v + 0.24)) - (y0 + y1) / 2); y0 += up; y1 += up;
    const w = 0.24, q = (y) => [[x0, y0 + y, z0 - w], [x1, y1 + y, z1 - w], [x1, y1 + y, z1 + w], [x0, y0 + y, z0 + w]], h = 0.09 + 0.02 * h2(i, 44); T.wood(120 + 70 * h2(i, 45)); T.solid(q(-0.15), q(h), [0]);
  });
  mb.ea = mb.eb = mb.ec = 0; return mb.build();
}
function meshOracleYard(lod) { const mb = new MB(1 << 17), T = orcTools(mb, lod); orcRig(mb, T, lod); const F = orcWares(mb, T, lod); orcSlab(mb, T, lod); orcRocks(mb, T, lod); orcChips(mb, T, lod); orcRites(mb, T, F, lod); orcGoods(mb, T, F, lod); mb.ea = mb.eb = mb.ec = 0; return mb.build(); }
// ======== the drinking hall by the sphinxes' avenue (redrawn from measures; its own frame: front to -z, the portal at the left of it, floor of the land at 0) ========
// the battered body: outside planes by height; its four sides: u along, d inwards from the upright wall
const HALL = { x0: -29.35, x1: 17.2, z0: -1.31, z1: 21.42, knee: 12.8, eave: 19.65, top: 21.5, cx: -18.75 };
const FLAGS = 18; // ea on PLASTER with eb SPHINX_STONE: warm flagstone, ec from pale to rosy
const hallTools = (mb, lod) => {
  const T = orcTools(mb, lod), { face } = T, { x0, x1, z0, z1, knee, eave, top } = HALL;
  T.mud = (t) => { mb.mat = M.PLASTER; mb.eb = SPHINX_STONE; mb.ea = MUD; mb.ec = t; }; T.grey = (t = 60) => { mb.mat = M.PLASTER; mb.eb = SPHINX_STONE; mb.ea = FLAGS; mb.ec = t; }; T.plaster = (t = 255) => { T.lime(); mb.ec = t; }; T.tint = (c) => { mb.mat = M.PLASTER; mb.eb = SPHINX_STONE; mb.ea = CLOTH; mb.ec = c; };
  // sides 0 front, 1 right, 2 back, 3 left: how far in the wall stands at y, its ends there, the point, the outward normal of a zone (0 upright, 1 battered, 2 eaves)
  const run = [[2.29, 1.67], [1.87, 1.05], [2.29, 1.67], [-3.47, 0]]; T.inn = (k, y) => (y <= knee ? 0 : y <= eave ? (y - knee) / (eave - knee) * run[k][0] : run[k][0] + (y - eave) / (top - eave) * run[k][1]);
  T.at = (k, u, y, d) => (k === 0 ? [u, y, z0 + d] : k === 1 ? [x1 - d, y, u] : k === 2 ? [u, y, z1 - d] : [x0 + d, y, u]); T.ends = (k, y) => (k % 2 ? [z0 + T.inn(0, y), z1 - T.inn(2, y)] : [x0 + T.inn(3, y), x1 - T.inn(1, y)]);
  T.out = (k, zone = 0) => { const s = zone ? (zone === 1 ? run[k][0] / (eave - knee) : run[k][1] / (top - eave)) : 0, n = [[0, -1], [1, 0], [0, 1], [-1, 0]][k]; return vnorm([n[0], s, n[1]]); };
  // courses of bricks laid bare along a line on a side: about u, w wide, from y a to b
  T.bare = (k, u, w, a, b, seed) => { const n = lod ? 1 : round((b - a) / 0.46), zone = a < knee - 0.1 ? 0 : 1; for (let i = 0; i < n; i++) { const p = mix(a, b, i / n), q = mix(a, b, (i + 1) / n), e = lod ? 0 : 0.16 * h2(i, seed), f = lod ? 0 : 0.16 * h2(i, seed + 9), cl = (v, y) => { const E = T.ends(k, y); return clamp(v, E[0] - 0.03, E[1] + 0.03); }; T.mud(lod ? 235 : 185 + 70 * h2(i * 3, seed + 2)); const P = (v, y) => T.at(k, cl(v, y), y, T.inn(k, y) - 0.03); face([P(u - w / 2 - e, p), P(u + w / 2 + f, p), P(u + w / 2 + f, q), P(u - w / 2 - e, q)], T.out(k, zone)); } };
  // boards side by side on a face: P(u, v), from u0 to u1, v from lo(u) to hi(u)
  T.boards = (P, n, u0, u1, lo, hi, seed, t = 60) => { if (!lod) { T.dark(); const B = (u, v) => P(u, v).map((c, i) => c - n[i] * 0.015); face([B(u0, lo(u0)), B(u1, lo(u1)), B(u1, hi(u1)), B(u0, hi(u0))], n); } const N = lod ? 1 : max(1, round((u1 - u0) / 0.37)); for (let i = 0; i < N; i++) { const a = mix(u0, u1, i / N), b = mix(u0, u1, (i + 1) / N), g = lod ? 0 : 0.012; T.wood(lod ? t : t - 25 + 55 * h2(i, seed)); face([P(a + g, lo(a)), P(b - g, lo(b)), P(b - g, hi(b)), P(a + g, hi(a))], n); } };
  // reed laid on purlins from x a (low side first) to b between z0 and z1; Y: its height
  T.reed = (a, b, za0, zb0, Y, seed) => { const nc = lod > 1 ? 2 : lod ? 4 : 6, nb = lod > 1 ? 3 : lod ? 12 : round((zb0 - za0) / 0.3), s = b > a ? 1 : -1, st = abs(b - a) / nc, dn = (p) => [p[0], p[1] - 0.1, p[2]];
    for (let c = 0; c < nc; c++) for (let i = 0; i < nb; i++) { const r = h2(c * 3 + seed, i + 5), g = h2(i + 11, c + seed), u = h2(i * 5 + 2, c * 7 + seed), p0 = a + s * (c * st - (c ? 0.2 + 0.5 * r : 0.35 * g)), p1 = min(abs(b - a) + 0.25 * r, (c + 1) * st + 0.2), e = a + s * p1, zl = mix(za0, zb0, i / nb) - 0.04, zh = mix(za0, zb0, (i + 1) / nb) + 0.04, o = i % 2, l = 0.12 + 0.02 * u + 0.045 * o, l1 = 0.08 + 0.01 * u + 0.035 * o, /* (every other one higher: they overlap) */ sk = 0.18 * (g - 0.5);
      if (u > 0.93) { paint2(mb, REED); mb.ec = 0; } else T.wood(135 + 70 * g); const q = [[p0, Y(p0) + l, zl + sk], [e, Y(e) + l1, zl], [e, Y(e) + l1, zh], [p0, Y(p0) + l, zh + sk]], N = vnorm([(Y(a) - Y(b)) * s, abs(b - a), 0.25 * (r - 0.5)]); face(q, N); if (!lod) face(q.map(dn), N.map((v) => -v)); if (!lod || c === nc - 1) face([q[1], q[2], dn(q[2]), dn(q[1])], [s, 0.1, 0]); face([q[0], q[3], dn(q[3]), dn(q[0])], [-s, 0.2, 0]);
      for (const e of [0, 1]) if (!lod || i === e * (nb - 1)) { const [m, n] = e ? [q[3], q[2]] : [q[0], q[1]]; face([m, n, dn(n), dn(m)], [0, 0, e ? 1 : -1]); } }
    if (lod < 2) for (let i = 0; i < 6; i++) { const f = (z, o) => { const x = mix(a, b, 0.05 + 0.175 * i) + o; return [x, Y(x) + 0.2, z]; }; T.pole(f(za0 - 0.2 * h2(i, seed), 0.2 * (h2(i, 7) - 0.5)), f(zb0 + 0.2 * h2(seed, i), 0.2 * (h2(i, 8) - 0.5)), 0.055, 90, 0.055, lod ? 4 : 5); }
    T.dark(); face([[a, Y(a) + 0.05, za0], [b, Y(b) + 0.05, za0], [b, Y(b) + 0.05, zb0], [a, Y(a) + 0.05, zb0]], [0, -1, 0]); };
  // a floor of odd flat stones: a convex outline Q ([x, z]), its top at y, its edge down to yb; stones some s across, none where another floor (in) lies over them
  T.flags = (Q, y, yb, s, seed, cover) => { const n = Q.length, c = [0, 1].map((k) => Q.reduce((a, q) => a + q[k], 0) / n), inside = (p, O, e) => { const m = [0, 1].map((k) => O.reduce((a, q) => a + q[k], 0) / O.length); return O.every((a, i) => { const b = O[(i + 1) % O.length], l = hypot(b[0] - a[0], b[1] - a[1]) || 1, f = (p) => ((p[0] - a[0]) * (b[1] - a[1]) - (p[1] - a[1]) * (b[0] - a[0])) / l; return f(p) * (f(m) < 0 ? -1 : 1) > e; }); };
    if (lod) T.grey(); else T.mud(110); face(Q.map((q) => [q[0], y - (lod ? 0 : 0.03), q[1]]), [0, 1, 0]); T.grey(); Q.forEach((a, i) => { const b = Q[(i + 1) % n], o = [b[1] - a[1], -(b[0] - a[0])], g = o[0] * (a[0] - c[0]) + o[1] * (a[1] - c[1]) < 0 ? -1 : 1; face([[a[0], yb, a[1]], [b[0], yb, b[1]], [b[0], y, b[1]], [a[0], y, a[1]]], [o[0] * g, 0, o[1] * g]); }); if (lod) return;
    const X = Q.map((q) => q[0]), Z = Q.map((q) => q[1]), i0 = floor(min(...X) / s) - 1, i1 = ceil(max(...X) / s) + 1, j0 = floor(min(...Z) / s) - 1, j1 = ceil(max(...Z) / s) + 1, seat = (i, j) => [(i + 0.5 + 0.8 * (h2(i + 60, j + seed) - 0.5)) * s, (j + 0.5 + 0.8 * (h2(j + 70, i + seed + 31) - 0.5)) * s];
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { const p = seat(i, j); if (cover && inside(p, cover, s * 0.75)) continue; let R = Q; for (let a = -2; a <= 2 && R.length > 2; a++) for (let b = -2; b <= 2; b++) { if (!a && !b) continue; const q = seat(i + a, j + b), l = hypot(q[0] - p[0], q[1] - p[1]), N = [(q[0] - p[0]) / l, (q[1] - p[1]) / l], D = N[0] * p[0] + N[1] * p[1] + l / 2 - 0.045, f = (v) => N[0] * v[0] + N[1] * v[1] - D, o = []; R.forEach((v, k) => { const w = R[(k + 1) % R.length], fv = f(v), fw = f(w); if (fv <= 0) o.push(v); if (fv * fw < 0) o.push(v.map((e, m) => e + (w[m] - e) * fv / (fv - fw))); }); R = o; if (R.length < 3) break; }
      if (R.length < 3) continue; const t = h2(i + 5, j + seed + 3); T.grey(t < 0.8 ? 100 * h2(j, i + 8) : 120 + 135 * h2(j, i + 8)); face(R.map((v) => [v[0], y, v[1]]), [0, 1, 0]); } };
  return T;
};
// a window drawn back into the battered wall: [its sill's ends there, the opening's ends]
const HALL_WINS = [[[-11, -7.2, -9.97, -8.15], [-4.27, 3.17, -3.22, 2.13], [5.95, 13.35, 7.02, 12.4]], [[3.47, 8.45, 4.35, 7.55], [11.65, 16.65, 12.55, 15.75]], [[-27.75, -20.35, -26.73, -21.4], [-17.55, -10.1, -16.47, -11.1], [-4.27, 3.17, -3.22, 2.13], [5.95, 13.35, 7.02, 12.4]], []];
const HALL_ARCH = [[0, 7.2], [11, 7.2], [12, 6.5], [13.5, 5.95], [14.8, 5.3], [15.6, 4.6], [16.2, 3.77], [17, 2.38], [17.4, 0]]; // the portal's opening: half its width by height
const HALL_DEEP = [[0, 5.5, 2.1], [10.9, 5.5, 2.1], [11.8, 4.95, 1.95], [13.1, 4.2, 1.9], [14.2, 3.4, 1.85], [14.9, 2.9, 1.85], [15.4, 2.3, 1.85], [15.9, 1.4, 1.88], [16.1, 0, 1.9]]; // and of the end of its vault: height, half width, z
function hallBody(mb, T, lod) {
  const { face, at, inn, ends, out, wall } = T, { knee, eave, top, cx } = HALL, S0 = 16.6, H1 = 17.6, IN = 0.47, half = (y) => { for (let i = 0; i + 1 < HALL_ARCH.length; i++) if (y <= HALL_ARCH[i + 1][0]) return mix(HALL_ARCH[i][1], HALL_ARCH[i + 1][1], (y - HALL_ARCH[i][0]) / (HALL_ARCH[i + 1][0] - HALL_ARCH[i][0])); return 0; };
  // walls, side by side, upright then battered, round the windows, the portal and the doors
  const doors = [null, [12.8, 15.7, 2.2, 7.15], [-16.05, -11.65, 0.25, 5.95], null], grid = [-4.9, 2.55, 7.55, 8.95];
  for (let k = 0; k < 4; k++) {
    const cut = (y, L) => { let R = [ends(k, y)]; for (const [a, b] of L) R = R.flatMap(([p, q]) => (b <= p || a >= q ? [[p, q]] : [[p, a], [b, q]])); return R; }, D = doors[k], P = (u, y) => at(k, u, y, inn(k, y));
    const holes = (y) => { const L = []; if (k === 0 && y < 17.4) L.push([cx - half(y), cx + half(y)]); if (D && y > D[2] && y < D[3]) L.push([D[0], D[1]]); if (k === 2 && y > grid[2] && y < grid[3]) L.push([grid[0], grid[1]]); if (y > S0) for (const w of HALL_WINS[k]) { const i = IN * (y - S0) / (eave - S0); L.push([w[0] + i, w[1] - i]); } return L; };
    T.plaster(); const Y0 = [...new Set([0, knee, ...(k === 0 ? [11, 12] : []), ...(D ? [D[2], D[3]] : []), ...(k === 2 ? [grid[2], grid[3]] : [])])].sort((a, b) => a - b), Y1 = [knee, eave, ...(HALL_WINS[k].length ? [S0] : []), ...(k === 0 ? [13.5, 14.8, 15.6, 16.2, 17, 17.4] : [])].sort((a, b) => a - b);
    for (const [Y, z] of [[Y0, 0], [Y1, 1]]) wall(Y, (y) => cut(y, holes(y)), (u, y) => [P(u, y), out(k, z)]);
    // the windows' nooks
    const s0 = inn(k, S0), sB = inn(k, eave), n = out(k), t = k % 2 ? [0, 0, 1] : [1, 0, 0];
    for (const [a, b, p, q] of HALL_WINS[k]) { const A = a + IN, B = b - IN, W = (u, y, d) => at(k, u, y, d); T.plaster(200); face([W(a, S0, s0), W(b, S0, s0), W(B, S0, sB), W(A, S0, sB)], [0, 1, 0]); face([W(p, S0, sB), W(q, S0, sB), W(q, S0, sB + 0.72), W(p, S0, sB + 0.72)], [0, 1, 0]); T.plaster(); for (const [u, v, y] of [[A, p, S0], [q, B, S0], [p, q, H1]]) face([W(u, y, sB), W(v, y, sB), W(v, eave, sB), W(u, eave, sB)], n);
      face([W(a, S0, s0), W(A, S0, sB), W(A, eave, sB)], t); face([W(b, S0, s0), W(B, S0, sB), W(B, eave, sB)], t.map((v) => -v)); T.mud(150); face([W(p, S0, sB), W(p, H1, sB), W(p, H1, sB + 0.72), W(p, S0, sB + 0.72)], t); face([W(q, S0, sB), W(q, H1, sB), W(q, H1, sB + 0.72), W(q, S0, sB + 0.72)], t.map((v) => -v)); face([W(p, H1, sB), W(q, H1, sB), W(q, H1, sB + 0.72), W(p, H1, sB + 0.72)], [0, -1, 0]); T.dark(); face([W(p, S0, sB + 0.72), W(q, S0, sB + 0.72), W(q, H1, sB + 0.72), W(p, H1, sB + 0.72)], n); }
    // the eaves: a course of slabs with gaps between them
    const E0 = ends(k, eave), E1 = ends(k, top), n2 = out(k, 2), V = (u, v, d) => { const p = at(k, u, mix(eave, top, v), mix(inn(k, eave), inn(k, top), v)); return p.map((c, i) => c + n2[i] * d); }; T.plaster(215); face([V(E0[0], 0, 0), V(E0[1], 0, 0), V(E1[1], 1, 0), V(E1[0], 1, 0)], n2);
    if (lod < 2) { const st = k % 2 ? 1.093 : 1.8; T.mud(150); for (let u = k === 0 ? -31.65 : k === 2 ? -30.95 : 2.97; u < E0[1] - 0.2; u += st) { const c = clamp(u, E1[0] + 0.12, E1[1] - 0.12); if (u < E0[0] + 0.2) continue; const q = (d) => [V(u - 0.09, 0.03, d), V(u + 0.09, 0.03, d), V(c + 0.09, 1, d), V(c - 0.09, 1, d)]; T.solid(q(0), q(0.11), [0]); } }
    // bricks laid bare: at the corners, up the wall between the windows, along the knee
    const L = k === 0 ? [-5.9, 4.5, 14.9] : k === 2 ? [-19.2, -7.3, 4.6] : []; for (const u of L) { T.bare(k, u, 0.42, 2.65, knee, k * 40 + round(u) + 60); T.bare(k, u, 0.42, knee, eave, k * 40 + round(u) + 90); }
    if (lod < 2) { for (const s of [0, 1]) { const e = ends(k, 5)[s]; T.bare(k, e + (s ? -0.17 : 0.17), 0.5, k === 2 || k === 1 && s ? 5.7 : 2.65, knee, k * 7 + s); } const [a, b] = ends(k, knee), N = lod ? 1 : round((b - a) / 0.8); for (let i = 0; i < N; i++) { const p = mix(a, b, i / N), q = mix(a, b, (i + 1) / N); if (k === 0 && q > cx - 6.4 && p < cx + 6.4) continue; T.mud(160 + 90 * h2(i, k + 3)); const Z = (u, y) => at(k, u, y, inn(k, y) - 0.03); face([Z(p, knee - 0.13), Z(q, knee - 0.13), Z(q, knee), Z(p, knee)], n); face([Z(p, knee), Z(q, knee), Z(q, knee + 0.12), Z(p, knee + 0.12)], out(k, 1)); } }
    // the footing: a course of blocks a hand proud of the wall
    const F0 = ends(k, 0), f = [F0[0] - 0.25, F0[1] + 0.25], gaps = k === 0 ? [[cx - 7.2, cx + 7.2]] : D ? [[D[0] - (k === 1 ? 1.1 : 0), D[1] + (k === 1 ? 1.1 : 0)]] : [], hf = 2.65; for (const [p, q] of cut(0, gaps).map(([a, b], i, R) => [i ? a : f[0], i === R.length - 1 ? f[1] : b])) { const N = lod ? 1 : max(1, round((q - p) / 2.3)), W = (u, y, d) => at(k, u, y, d); for (let i = 0; i < N; i++) for (const r of lod ? [0] : [0, 1]) { const o = r ? 0.5 : 0, a = i ? mix(p, q, (i - o * 0.9) / N) : p, b = i === N - 1 ? q : mix(p, q, (i + 1 - o * 0.9) / N), y0 = lod ? 0 : r * hf / 2, y1 = lod ? hf : (r + 1) * hf / 2, h = h2(i + 3 * r, k + 50); if (h < 0.4) T.stone(); else T.mud(165 + 80 * h2(i, r + k + 33)); face([W(a, y0, -0.25), W(b, y0, -0.25), W(b, y1, -0.25), W(a, y1, -0.25)], n); } T.mud(235); face([W(p, hf, -0.25), W(q, hf, -0.25), W(q, hf, 0), W(p, hf, 0)], [0, 1, 0]); }
  }
  // the parapet: a rounded lip towards the balcony
  const R = [[-32.85, 14.28, 2.65, 17.46, 21.5], [-32.5, 14.28, 2.65, 17.46, 21.95], [-31.6, 14.22, 2.71, 17.4, 22.3], [-30.1, 13.35, 3.95, 16.15, 22.3], [-30.1, 13.35, 3.95, 16.15, 21.5]], C = ([a, b, c, d, y]) => [[a, y, c], [b, y, c], [b, y, d], [a, y, d]]; T.plaster(215); for (let i = 0; i + 1 < R.length; i++) { const A = C(R[i]), B = C(R[i + 1]); for (let j = 0; j < 4; j++) { const J = (j + 1) % 4, o = [[0, -1], [1, 0], [0, 1], [-1, 0]][j], s = i === 3 ? -1 : 1, u = i === 2 ? 9 : j === 3 && i < 2 ? 0.8 : i === 1 ? 0.2 : 0; face([A[j], A[J], B[J], B[j]], [o[0] * s, u, o[1] * s]); } }
  // the roof's floor of clay tiles
  const [rx0, rx1, rz0, rz1, ry] = R[4], tx = lod ? 1 : 36, tz = lod ? 1 : 10; for (let i = 0; i < tx; i++) for (let j = 0; j < tz; j++) { const h = h2(i, j + 60), g = h2(j + 9, i + 4); if (lod || h < 0.62) T.tint(146); else if (h < 0.68) T.red(); else if (h < 0.84) T.mud(90 + 60 * g); else T.mud(80 + 90 * g); const a = mix(rx0, rx1, i / tx), b = mix(rx0, rx1, (i + 1) / tx), c = mix(rz0, rz1, j / tz), d = mix(rz0, rz1, (j + 1) / tz); face([[a, ry, c], [b, ry, c], [b, ry, d], [a, ry, d]], [0, 1, 0]); }
  // the buttresses at the two back corners
  for (const s of [-1, 1]) { const X = s < 0 ? HALL.x0 : HALL.x1, z = HALL.z1; for (const [w, g] of [[5.75, 0], [0, 3]]) { const box = (y0, y1, e0, e1, t) => { const q = (y, e) => (w ? [[X + s * e, y, z + e], [X - s * w, y, z + e], [X - s * w, y, z - 0.1], [X + s * e, y, z - 0.1]] : [[X + s * e, y, z - 0.1], [X - s * 0.1, y, z - 0.1], [X - s * 0.1, y, z - g], [X + s * e, y, z - g]]); T.plaster(t); T.solid(q(y0, e0), q(y1, e1), [0]); }; box(0, 0.25, 0.65, 0.65, 225); box(0.25, 5, 0.52, 0.32, 190); box(5, 5.7, 0.34, 0.3, 215); } }
}
function hallPortal(mb, T, lod) {
  const { face } = T, { cx, z0 } = HALL, slope = (y) => z0 + T.inn(0, y), at2 = (L, y, k = 1) => { for (let i = 0; i + 1 < L.length; i++) if (y <= L[i + 1][0]) return mix(L[i][k], L[i + 1][k], (y - L[i][0]) / (L[i + 1][0] - L[i][0])); return L[L.length - 1][k]; };
  // the vault: rows of blocks from the wall's edge to the end wall; each row [height & half width at the wall, the same at the end, z there, its section]
  const A = [[0, 0], [0.03, 0.39], [0.2, 0.57], [0.38, 0.72], [0.6, 0.87], [1, 1]], B = [[0, 0], [0.2, 0.25], [0.42, 0.5], [0.6, 0.68], [0.8, 0.86], [1, 1]], N0 = [[0, 0], [0.03, 0.39], [0.18, 0.56], [0.25, 0.75], [0.8, 1.07], [1, 1]], NY = 8.35, rows = [], put = (y, w, Y, W, Z, F) => rows.push(F.map(([f, g], i) => [mix(w, W, f), mix(y, Y, f), mix(slope(y), Z, g)]));
  const n0 = lod > 1 ? 1 : lod ? 2 : 14, n1 = lod > 1 ? 1 : lod ? 1 : 5; for (let i = 0; i <= n0; i++) { const y = NY * i / n0; put(y, 7.2, y, 5.5, 2.1, N0); } for (let i = 0; i <= n1; i++) { const y = mix(NY, 11, i / n1); put(y, 7.2, y, 5.5, 2.1, A); }
  for (let i = 2; i < HALL_ARCH.length; i++) for (const h of lod ? [1] : [0.5, 1]) { const a = HALL_ARCH[i - 1], b = HALL_ARCH[i], c = HALL_DEEP[i - 1], d = HALL_DEEP[i], y = mix(a[0], b[0], h), t = sstep(11, 17.4, y); put(y, mix(a[1], b[1], h), mix(c[0], d[0], h), mix(c[1], d[1], h), mix(c[2], d[2], h), A.map((p, j) => [mix(p[0], B[j][0], t), mix(p[1], B[j][1], t)])); }
  for (const s of [-1, 1]) for (let i = 0; i + 1 < rows.length; i++) for (let j = 0; j < 5; j++) { const q = [rows[i][j], rows[i][j + 1], rows[i + 1][j + 1], rows[i + 1][j]].map(([w, y, z]) => [cx + s * w, y, z]), m = [0, 1, 2].map((k) => (q[0][k] + q[2][k]) / 2), o = [cx - m[0], m[1] > 11 ? 11 - m[1] : i === n0 ? -9 : 0, i < n0 && j === 4 ? -9 : -3.5], niche = i < n0 && j > 2; if (niche) T.plaster(); else T.mud(lod ? 200 : 150 + 100 * h2(i * 2 + (j > 1), j + 7 + s)); face([q[0], q[1], q[2]], o); face([q[0], q[2], q[3]], o); }
  // three round vents in each niche
  T.dark(); if (lod < 2) for (const s of [-1, 1]) { const a = rows[0][3], b = rows[0][4], L = hypot(b[0] - a[0], b[2] - a[2]), t = [(b[0] - a[0]) / L, (b[2] - a[2]) / L], n = lod ? 8 : 18; for (const y of [2.6, 4.8, 7]) face(Array.from({ length: n }, (_, i) => { const u = 0.62 + 0.5 * cos(i / n * TAU); return [cx + s * (a[0] + t[0] * u - 0.02), y + 0.7 * sin(i / n * TAU), a[2] + t[1] * u - 0.02]; }), [-s, 0, -1]); }
  // the niches' round heads: the brickwork comes down over their corners
  if (lod < 2) for (const s of [-1, 1]) { const a = rows[0][3], b = rows[0][4], n = lod ? 6 : 14, h = (u) => NY - 0.8 + 0.8 * sqrt(max(0, 1 - (2 * u - 1) ** 2)), P = (u, y, d) => [cx + s * (mix(a[0], b[0], u) - 0.76 * d), y, mix(a[2], b[2], u) - 0.65 * d], o = [-s, 0, -1]; for (let i = 0; i < n; i++) { const u = i / n, v = (i + 1) / n; T.mud(lod ? 200 : 170 + 80 * h2(i, 79 + s)); face([P(u, h(u), 0.12), P(v, h(v), 0.12), P(v, NY, 0.12), P(u, NY, 0.12)], o); face([P(u, h(u), 0.12), P(v, h(v), 0.12), P(v, h(v), 0), P(u, h(u), 0)], [0, -1, 0]); } face([P(0, NY, 0.12), P(1, NY, 0.12), P(1, NY, 0), P(0, NY, 0)], [0, 1, 0]); face([P(1, NY - 0.8, 0.12), P(1, NY, 0.12), P(1, NY, 0), P(1, NY - 0.8, 0)], [-s, 0, 1]); }
  // the bare edge round the opening, on the wall
  if (lod < 2) { const P = [[0, 7.2], [11, 7.2], ...HALL_ARCH.slice(2)], O = []; for (let i = 0; i + 1 < P.length; i++) { const l = hypot(P[i + 1][0] - P[i][0], P[i + 1][1] - P[i][1]), n = lod ? 1 : max(1, round(l / 0.5)); for (let j = 0; j < n; j++) O.push(P[i].map((v, k) => mix(v, P[i + 1][k], j / n))); } O.push(P[P.length - 1]); for (const s of [-1, 1]) for (let i = 0; i + 1 < O.length; i++) { const [y, w] = O[i], [Y, W] = O[i + 1], l = hypot(Y - y, W - w), n = [(Y - y) / l, -(W - w) / l], e = lod ? 0.42 : 0.32 + 0.2 * h2(i, 71 + s), p = [[w, y], [W, Y], [W + n[0] * e, Y + n[1] * e], [w + n[0] * e, y + n[1] * e]].map(([a, b]) => [cx + s * a, b, slope(b) - 0.035]); T.mud(lod ? 230 : 160 + 95 * h2(i, 77 + s)); face([p[0], p[1], p[2]], [0, 0, -1]); face([p[0], p[2], p[3]], [0, 0, -1]); } }
  // the end wall, the panel about the door with its stepped head, and the door's black frame
  const Q = (w, y, z) => [cx + w, y, z], F = [0, 0, -1]; T.plaster(); for (const s of [-1, 1]) face([Q(s * 4.5, 0, 2.1), Q(s * 5.7, 0, 2.1), Q(s * 5.7, 9.6, 2.1), Q(s * 4.1, 9.6, 2.1)], F); { const L = HALL_DEEP.slice(1).map(([y, w]) => [w + 0.25, y + 0.1]); face([Q(-5.7, 9.6, 2.1), Q(5.7, 9.6, 2.1), ...L.map(([w, y]) => Q(w, y, 2.1)), ...[...L].reverse().slice(1).map(([w, y]) => Q(-w, y, 2.1))], F); }
  const ox = [[3.65, 0.9], [3.15, 7.8], [2, 7.8], [2, 9.5]], ix = [[2.95, 0.9], [2.53, 7.1], [1.3, 7.1], [1.3, 8.77]], pw = (y) => mix(4.87, 4.2, y / 9.85), zp = 1.87;
  for (const s of [-1, 1]) { T.plaster(225); const W = (w, y, z = zp) => Q(s * w, y, z); face([W(pw(0), 0), W(pw(7.8), 7.8), W(3.15, 7.8), W(3.7, 0)], F); face([W(pw(7.8), 7.8), W(4.2, 9.85), W(2, 9.85), W(2, 7.8)], F); face([W(pw(0), 0), W(4.2, 9.85), W(4.2, 9.85, 2.1), W(pw(0), 0, 2.1)], [s, 0, 0]);
    T.wood(15); for (let i = 0; i < 3; i++) { face([W(...ox[i], 1.75), W(...ox[i + 1], 1.75), W(...ix[i + 1], 1.75), W(...ix[i], 1.75)], F); const d = i === 1 ? [0, 1, 0] : [s, 0, 0]; face([W(...ox[i], 1.75), W(...ox[i + 1], 1.75), W(...ox[i + 1], zp), W(...ox[i], zp)], d); face([W(...ix[i], 1.75), W(...ix[i + 1], 1.75), W(...ix[i + 1], 2.5), W(...ix[i], 2.5)], d.map((v) => -v)); } }
  T.plaster(225); face([Q(-2, 9.5, zp), Q(2, 9.5, zp), Q(2, 9.85, zp), Q(-2, 9.85, zp)], F); face([Q(-4.2, 9.85, zp), Q(4.2, 9.85, zp), Q(4.2, 9.85, 2.1), Q(-4.2, 9.85, 2.1)], [0, 1, 0]); T.wood(15); face([Q(-2, 9.5, 1.75), Q(2, 9.5, 1.75), Q(1.3, 8.77, 1.75), Q(-1.3, 8.77, 1.75)], F); face([Q(-2, 9.5, 1.75), Q(2, 9.5, 1.75), Q(2, 9.5, zp), Q(-2, 9.5, zp)], [0, 1, 0]); face([Q(-1.3, 8.77, 1.75), Q(1.3, 8.77, 1.75), Q(1.3, 8.77, 2.5), Q(-1.3, 8.77, 2.5)], [0, -1, 0]); T.dark(); for (const [w, y0, y1] of [[2.95, 0.9, 7.1], [1.3, 7.1, 8.77]]) face([Q(-w, y0, 2.5), Q(w, y0, 2.5), Q(w, y1, 2.5), Q(-w, y1, 2.5)], F);
  // strings of beads in the doorway
  if (!lod) for (let i = 0; i < 19; i++) { const w = -2.45 + i * 0.272, hi = abs(w) < 1.28 ? 8.74 : 7.08, lo = 1.95 + 0.45 * h2(i, 81), n = 18; T.wood(150 + 60 * h2(i, 82)); mb.tube(Array.from({ length: n + 1 }, (_, j) => [cx + w, mix(hi, lo, j / n), 1.93, j % 2 ? 0.05 : 0.014]), 4); }
  // the round window: a dished ring, its rim and its grating
  const wy = 13.47, ry = 12.9, n = lod > 1 ? 12 : lod ? 20 : 44, zo = (y) => at2([[9, 1.7], [12, 1.65], [13.5, 1.42], [14.8, 1.25], [16.2, 1.1], [16.95, 1]], y), ring = Array.from({ length: n + 1 }, (_, i) => { const a = i / n * TAU, c = cos(a), s = sin(a), y = max(9.86, ry + 4.02 * s); return [[4.02 * c, y, zo(y)], [2.5 * c, wy + 2.5 * s, 1.93], [2.13 * c, wy + 2.13 * s, 1.9], [4.02 * c, y, 2.1], [2.13 * c, wy + 2.13 * s, 2.06]]; });
  for (let i = 0; i < n; i++) { const a = ring[i], b = ring[i + 1], G = (p, q, r, s, o) => { face([p, q, r].map((v) => Q(...v)), o); face([p, r, s].map((v) => Q(...v)), o); }, m = (i + 0.5) / n * TAU, o = [cos(m), sin(m), 0]; T.plaster(lod ? 225 : 205 + 50 * h2(i >> 1, 85)); G(a[0], b[0], b[1], a[1], F); G(a[0], b[0], b[3], a[3], o); T.wood(15); G([a[1][0], a[1][1], 1.9], [b[1][0], b[1][1], 1.9], b[2], a[2], F); G(a[2], b[2], b[4], a[4], o.map((v) => -v)); }
  T.dark(); face(ring.slice(0, n).map((r) => Q(...r[4])), F); if (lod < 2) { T.wood(35); for (let i = -2; i <= 2; i++) { const e = i * 0.62, h = sqrt(max(0, 2.13 ** 2 - (abs(e) + 0.1) ** 2)); for (const v of [0, 1]) { const q = (d) => (v ? [Q(e - 0.1, wy - h, d), Q(e + 0.1, wy - h, d), Q(e + 0.1, wy + h, d), Q(e - 0.1, wy + h, d)] : [Q(-h, wy + e - 0.1, d), Q(h, wy + e - 0.1, d), Q(h, wy + e + 0.1, d), Q(-h, wy + e + 0.1, d)]); T.solid(q(2.05), q(v ? 1.95 : 1.99)); } } }
}
// round terraces of odd stones before the portal, the little ones to the yard and at the back door: outlines [x, z] from the wall round
const HALL_STEPS = [[[-14.05, 2.4], [-14.05, 1.2], [-14.2, -0.3], [-15.3, -2.2], [-17.3, -3.7], [-18.8, -3.9], [-20.2, -3.6], [-23, 0.3], [-23.35, 1.5], [-23.35, 2.4]], [[-10.95, 1.2], [-11, -1.2], [-12.9, -4.9], [-13.8, -5.8], [-15.6, -6.9], [-18.8, -7.5], [-20, -7.4], [-22.6, -6.6], [-25.3, -3.8], [-26.5, -0.6], [-26.6, 1.6], [-24, 2.4], [-13.5, 2.4]], [[-10.4, -1.2], [-10.4, -7.1], [-11.2, -7.6], [-12.6, -8.6], [-14.6, -9.8], [-18.8, -10.5], [-20.5, -10.3], [-24.2, -8.3], [-27.5, -4.5], [-28.7, -1.2], [-28.7, -1.1]], [[-10.4, -1.2], [-10.4, -15.6], [-12.7, -16.9], [-14.5, -17.5], [-17, -17.9], [-20, -17.2], [-23.4, -15.1], [-26.1, -12], [-28.3, -7], [-30.1, -1.8], [-30.2, 1], [-29.6, 2.2], [-29.4, 2.2]]];
function hallYard(mb, T, lod) {
  const { face } = T, box = (x0, x1, z0, z1, y0, y1, b = 0) => mb.box(x0, y0, z0, x1, y1, z1, lod ? 0 : b);
  [[1.77, 1.4], [1.44, 1.05], [1.12, 0.45], [0.5, -0.5]].forEach(([y, b], i) => T.flags(HALL_STEPS[i], y, b, 1.55, 11 + i * 13, i ? HALL_STEPS[i - 1] : null));
  T.flags([[-10.4, -1.3], [-11.6, -1.3], [-12.9, -2], [-13.2, -3.5], [-12.4, -5.6], [-11.2, -6.9], [-10.4, -7]], 1.68, 1.05, 1.2, 5); T.flags([[-9.4, -2], [-10.4, -2], [-11.2, -3], [-11.5, -4.4], [-11.2, -5.6], [-10.4, -6.6], [-9.4, -6.7]], 2.12, 1.6, 1.2, 8);
  { const e = (rx, za, zb) => Array.from({ length: lod ? 9 : 17 }, (_, i, a = i / (lod ? 8 : 16) * PI) => [-13.9 + rx * cos(a), za + (zb - za) * sin(a)]); T.flags(e(4.35, 21.3, 24.95), 0.13, -0.5, 1.2, 14, e(3.9, 21.3, 23.1)); T.flags(e(3.9, 21.3, 23.1), 0.3, 0.05, 1.2, 17); }
  // the raised yard: beaten earth, two ways of square flags, its low wall with a worn white coping
  const y = 2.2; T.mud(135); for (const [a, b, c, d] of [[-9.5, 33.5, -19.4, -1.3], [17.2, 33.5, -1.3, 20.3]]) face([[a, y, c], [b, y, c], [b, y, d], [a, y, d]], [0, 1, 0]);
  if (lod < 2) for (let i = -5; i < 8; i++) for (let j = 0; j < 6; j++) { if (j > 1 && (i < 0 || i > 2)) continue; const x = 5.2 + 2.87 * i, z = j < 2 ? -4.1 - 2.85 * j : -9.67 - 2.75 * (j - 2), g = h2(i + 9, j + 91); T.grey(90 + 160 * g); const q = (h) => [[x, h, z], [x + 2.05, h, z + 0.05 * g], [x + 2.02, h, z + 2], [x + 0.03, h, z + 2 - 0.05 * g]]; if (lod) face(q(y + 0.04), [0, 1, 0]); else T.solid(q(y - 0.05), q(y + 0.05), [0]); }
  for (const [a, b, c, d] of [[-10.4, 4.7, -20.4, -19.45], [13.8, 34.4, -20.4, -19.45], [-10.4, -9.45, -19.45, -6.6], [-10.4, -9.45, -2.4, -1.2], [33.45, 34.4, -19.45, 21.2], [17.1, 33.45, 20.25, 21.2]]) { T.mud(165); box(a, b, c, d, -0.5, 2.75); T.lime(); const L = max(b - a, d - c), n = lod ? 1 : max(1, round(L / 3.4)); for (let i = 0; i < n; i++) { const s = (v, w) => [mix(v, w, i / n), mix(v, w, (i + 1) / n)], [p, q] = b - a > d - c ? s(a, b) : [a, b], [r, t] = b - a > d - c ? [c, d] : s(c, d), h = lod ? 0 : 0.2 * h2(i, round(L)); T.plaster(60 + 90 * h2(i + 3, round(L))); box(p - 0.03, q + 0.03, r - 0.03, t + 0.03, 2.72 - h, 3.17, 0.1); } }
  // the three steps up to it
  [[0.68, -23.2, -23.78, -0.5], [1.42, -21.7, -22.28, 0.6], [2.2, -20.1, -20.67, 1.35]].forEach(([h, e, m, b], r) => { const X = [4.7, 7.7, 10.8, 13.8], Z = [e, m, m, e], zb = r === 2 ? -19.4 : [-21.6, -20][r]; for (let i = 0; i < 3; i++) for (let s = 0; s < (lod ? 1 : 2); s++) { const u = lod ? [0, 1] : [s / 2, (s + 1) / 2], a = mix(X[i], X[i + 1], u[0]), c = mix(X[i], X[i + 1], u[1]), za = mix(Z[i], Z[i + 1], u[0]), zc = mix(Z[i], Z[i + 1], u[1]); if (h2(i * 2 + s, r + 95) < 0.4) T.stone(); else T.mud(190 + 60 * h2(i + s * 5, r + 97)); T.solid([[a, b, za], [c, b, zc], [c, b, zb], [a, b, zb]], [[a, h, za], [c, h, zc], [c, h, zb], [a, h, zb]], [0]); } });
  // the side door in the yard, its stone frame and brown curtain; the back door; the grating beside it
  const X = 17.2; T.grey(); for (const [a, b, c, d] of [[11.7, 12.8, y, 7.15], [15.7, 16.85, y, 7.15], [11.7, 16.85, 7.15, 7.9]]) T.solid([[X, c, a], [X, c, b], [X, d, b], [X, d, a]], [[X + 0.28, c, a], [X + 0.28, c, b], [X + 0.28, d, b], [X + 0.28, d, a]]); T.reveal([[12.8, y], [12.8, 7.15], [15.7, 7.15], [15.7, y]], (u, v, d) => [X - d, v, u], 0, 0.6); T.dark(); face([[X - 0.6, y, 12.8], [X - 0.6, y, 15.7], [X - 0.6, 7.15, 15.7], [X - 0.6, 7.15, 12.8]], [1, 0, 0]);
  T.tint(118); { const n = lod ? 6 : 26; let p; for (let i = 0; i <= n; i++) { const u = 12.95 + 2.6 * i / n, f = (v) => 0.08 * sin(v * 9.3) + 0.03 * sin(v * 17), g = (f(u + 0.02) - f(u - 0.02)) / 0.04, N = vnorm([1, 0, -g]), a = mb.v(X - 0.3 + f(u), y + 0.35 + 0.06 * sin(u * 7), u, ...N), b = mb.v(X - 0.3 + f(u) * 0.6, 7, u, ...N); if (i) mb.quad(p[0], a, b, p[1]); p = [a, b]; } }
  const Zb = 21.42, B = (u, v, d) => [u, v, Zb - d]; T.mud(170); T.reveal([[-16.05, 0.25], [-16.05, 5.95], [-11.65, 5.95], [-11.65, 0.25]], B, 0, 1.1); T.dark(); face([[-16.05, 0.25], [-16.05, 5.95], [-11.65, 5.95], [-11.65, 0.25]].map(([u, v]) => B(u, v, 1.1)), [0, 0, 1]); T.wood(90); for (const [a, b, c, d] of [[-16.05, -15.9, 0.25, 5.95], [-11.8, -11.65, 0.25, 5.95], [-15.9, -11.8, 5.8, 5.95]]) T.solid([B(a, c, 0.25), B(b, c, 0.25), B(b, d, 0.25), B(a, d, 0.25)], [B(a, c, -0.04), B(b, c, -0.04), B(b, d, -0.04), B(a, d, -0.04)]);
  const [gx0, gx1, gy0, gy1] = [-4.9, 2.55, 7.55, 8.95]; T.mud(170); T.reveal([[gx0, gy0], [gx0, gy1], [gx1, gy1], [gx1, gy0]], B, 0, 0.35); T.dark(); face([[gx0, gy0], [gx0, gy1], [gx1, gy1], [gx1, gy0]].map(([u, v]) => B(u, v, 0.35)), [0, 0, 1]); T.wood(105); for (const [a, b, c, d] of [[gx0 - 0.12, gx1 + 0.12, gy1, gy1 + 0.16], [gx0 - 0.12, gx1 + 0.12, gy0 - 0.16, gy0], [gx0 - 0.12, gx0, gy0, gy1], [gx1, gx1 + 0.12, gy0, gy1]]) T.solid([B(a, c, 0), B(b, c, 0), B(b, d, 0), B(a, d, 0)], [B(a, c, -0.1), B(b, c, -0.1), B(b, d, -0.1), B(a, d, -0.1)]);
  if (!lod) for (const s of [1, -1]) for (let i = -2; i < 9; i++) { const h = gy1 - gy0, a = gx0 + i * 0.93 + (s < 0 ? h : 0), b = a + s * h, w = 0.13, c = (u, v) => (u < gx0 ? [gx0, v + (gx0 - u) * s * (v === gy0 ? 1 : -1) * (v === gy0 ? 1 : -1)] : [u, v]), p = [a, gy0], q = [b, gy1], cl = (e) => { const t = (e - a) / (b - a); return [e, mix(gy0, gy1, t)]; }; let P = p, Q = q; for (const e of [gx0, gx1]) { if ((P[0] - e) * (Q[0] - e) < 0) { const m = cl(e); if (e === gx0 ? P[0] < e : P[0] > e) P = m; else Q = m; } } if (P[0] < gx0 - 1e-6 || P[0] > gx1 + 1e-6 || Q[0] < gx0 - 1e-6 || Q[0] > gx1 + 1e-6) continue; const d = s > 0 ? 0.12 : 0.18; face([B(P[0] - w, P[1], d), B(P[0] + w, P[1], d), B(Q[0] + w, Q[1], d), B(Q[0] - w, Q[1], d)], [0, 0, 1]); }
  // stone pegs high on the back wall, two cords slung between the last two; a cloth over a window's sill
  if (lod < 2) { for (const x of [-23.9, -13.9, -0.4, 9.7]) { T.mud(120); const q = [[-0.3, 10.65], [0.3, 10.65], [0.3, 11.02], [0.17, 11.2], [-0.17, 11.2], [-0.3, 11.02]]; face(q.map(([u, v]) => B(x + u, v, -0.55)), [0, 0, 1]); q.forEach((a, i) => { const b = q[(i + 1) % 6]; face([B(x + a[0], a[1], 0), B(x + b[0], b[1], 0), B(x + b[0], b[1], -0.55), B(x + a[0], a[1], -0.55)], [b[1] - a[1], a[0] - b[0], 0]); }); } for (const g of [1.6, 2.75]) T.rope(Array.from({ length: lod ? 7 : 19 }, (_, i, u = i / (lod ? 6 : 18)) => [mix(-0.4, 9.7, u), 10.66 - g * 4 * u * (1 - u), Zb + 0.4]), 0.035);
    const S = (u, v) => { const y = v < 0 ? 16.66 : 16.66 - v, d = T.inn(2, min(y, 16.6)) - 0.05 - 0.05 * sin(u * 8 + v); return [u, y + 0.02, Zb - (v < 0 ? T.inn(2, 16.6) - v : d)]; }, nu = lod ? 3 : 12, nv = lod ? 3 : 8; for (let i = 0; i < nu; i++) { T.tint(i % 4 === 1 ? 200 : i % 4 === 3 ? 60 : 118); for (let j = -1; j < nv; j++) { const v = (j) => (j < 0 ? -0.5 : j * 3.55 / nv), a = 8.35 + 1.25 * i / nu, b = 8.35 + 1.25 * (i + 1) / nu; face([S(a, v(j)), S(b, v(j)), S(b, v(j + 1)), S(a, v(j + 1))], [0, 1, 1]); } } }
}
// the closed balcony on the leaning end wall
function hallBalcony(mb, T, lod) {
  const { face } = T, X = -32.2, za = 6.45, zb = 18.15, P = (x) => (u, y) => [x, y, u], L = [-1, 0, 0], bar = (x0, x1, y0, y1, z0, z1, skip = []) => T.solid([[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]], [[x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]], skip), xw = (y) => HALL.x0 + T.inn(3, y);
  T.wood(35); for (const [a, b] of [[8.25, 8.75], [11.05, 11.3], [15.45, 15.75], [18.08, 18.32]]) bar(X, X + 0.35, a, b, za + 0.02, zb - 0.02); for (const z of [za, zb - 0.28]) { bar(X - 0.03, X + 0.3, 8.25, 18.3, z, z + 0.28); } T.dark(); face([[X, 8.28, za], [HALL.x0, 8.28, za], [HALL.x0, 8.28, zb], [X, 8.28, zb]], [0, -1, 0]); T.wood(35);
  for (const [a, b] of [[8.75, 11.05], [15.75, 18.08]]) T.boards(P(X + 0.14), L, za + 0.28, zb - 0.28, () => a, () => b, round(a));
  for (const [z, n] of [[za + 0.02, -1], [zb - 0.02, 1]]) { T.boards((u, y) => [u, y, z], [0, 0, n], X + 0.25, HALL.x0, () => 8.3, (u) => (u < -32.1 ? 18.3 : HALL.knee + (u - HALL.x0) / -3.47 * 6.85), 31, 55); T.wood(35); for (const [a, b] of [[8.25, 8.7], [11.05, 11.32]]) bar(X, HALL.x0, a - 0.012, b - 0.012, z - 0.06, z + 0.06); }
  // the plaster between, its two arched windows and their bars
  const w = 1.42, y0 = 11.32, y1 = 15.45, sp = 14.1, C = [9.5, 15.15], n = lod > 1 ? 3 : lod ? 4 : 10, h = (y) => (y <= sp ? w : w * sqrt(max(0, 1 - ((y - sp) / 1.15) ** 2))), Y = [y0, sp, ...Array.from({ length: n }, (_, i) => sp + 1.15 * sin((i + 1) / n * PI / 2)), y1], xf = X + 0.12; T.plaster(); T.wall(Y, (y) => (y < sp + 1.15 ? [[za + 0.28, C[0] - h(y)], [C[0] + h(y), C[1] - h(y)], [C[1] + h(y), zb - 0.28]] : [[za + 0.28, C[0]], [C[0], C[1]], [C[1], zb - 0.28]]), (u, y) => [[xf, y, u], L]);
  for (const c of C) { const q = [[c - w, y0], ...Y.slice(1, -1).map((y) => [c - h(y), y]), ...Y.slice(1, -2).reverse().map((y) => [c + h(y), y]), [c + w, y0]]; T.wood(40); T.reveal(q, (u, y, d) => [xf + d, y, u], 0, 0.4); T.dark(); face(q.map(([u, y]) => [xf + 0.4, y, u]), L); if (lod < 2) { T.wood(50); for (let i = -2; i <= 2; i++) { const u = c + i * 0.62 + 0.1; bar(xf + 0.12, xf + 0.2, y0, sp + 1.15 * sqrt(max(0, 1 - ((abs(u - c) + 0.1) / w) ** 2)), max(c - w, u - 0.12), min(c + w, u + 0.12), [0, 1]); } for (let i = 0; i < 5; i++) { const y = 11.62 + i * 0.68, e = h(y + 0.1); bar(xf + 0.2, xf + 0.28, y - 0.12, y + 0.12, c - e, c + e, [4, 2]); } } }
  // the board over it and the four struts under it
  T.wood(30); T.solid([[-32.75, 18.35, 5.8], [-31.7, 18.75, 5.8], [-31.7, 18.75, 18.85], [-32.75, 18.35, 18.85]], [[-32.85, 18.6, 5.8], [-31.8, 19.05, 5.8], [-31.8, 19.05, 18.85], [-32.85, 18.6, 18.85]], []); for (const z of [7.55, 10.7, 13.85, 17]) T.solid([[-29.3, 6.4, z - 0.23], [-29.3, 7.05, z - 0.23], [-29.3, 7.05, z + 0.23], [-29.3, 6.4, z + 0.23]], [[-31.55, 8.3, z - 0.23], [-30.85, 8.3, z - 0.23], [-30.85, 8.3, z + 0.23], [-31.55, 8.3, z + 0.23]]);
  // a washing line before it, a striped cloth thrown over
  if (lod < 2) { const lx = -32.62, R = [[2.95, 15], [4.4, 13.75], [6, 12.55], [7.7, 11.8], [9.2, 11.55], [10.6, 11.52], [12.3, 11.82]]; T.rope(R.map(([z, y]) => [lx, y, z]), 0.03); T.pole([xw(15), 15, 2.95], [lx - 0.1, 15, 2.95], 0.09, 110, 0.09, 5); T.pole([X, 11.82, 12.3], [lx - 0.1, 11.82, 12.3], 0.07, 110, 0.07, 5); const N = lod ? 6 : 24, K = lod ? 2 : 6, S = (u, v, s) => { const z = 7.75 + 2.95 * u + 0.12 * (v - 0.5) * sin(u * 9), e = abs(u - 0.5) * 2, len = 0.55 + 1.25 * e ** 3 + 0.12 * sin(u * 13); return [lx + s * 0.16 * sqrt(v) * (1 - v) * min(1, 6 * u, 6 * (1 - u)) + 0.05 * sin(u * 30) * v, 11.66 - 0.06 * sin(u * PI) - len * v, z]; }; for (let i = 0; i < N; i++) for (let j = 0; j < K; j++) { T.tint([200, 118, 200, 60][(j + (i >> 3)) % 4]); for (const s of [-1, 1]) face([S(i / N, j / K, s), S((i + 1) / N, j / K, s), S((i + 1) / N, (j + 1) / K, s), S(i / N, (j + 1) / K, s)], [s, 0.05, 0]); } }
}
// a timber-framed box: posts, rails, boards to its waist, plaster above, a reed roof sloping along x; sides: [axis, at, from, to, outward, openings [u0, u1, y0, y1]]
function hallShed(mb, T, lod, o) {
  const { face } = T, { x0, x1, z0, z1, y0, y1, waist, Y } = o, bar = (a, b, c, d, e, f) => T.solid([[a, c, e], [b, c, e], [b, c, f], [a, c, f]], [[a, d, e], [b, d, e], [b, d, f], [a, d, f]], []);
  for (const [ax, p, a, b, s, W] of o.sides) {
    const P = (d) => (u, y) => (ax ? [u, y, p + s * d] : [p + s * d, y, u]), n = ax ? [0, 0, s] : [s, 0, 0], hi = (u) => Y(ax ? u : p) + 0.05, door = W.find((w) => w[2] < waist);
    const holes = (y) => { let R = [[a, b]]; for (const w of W) if (y > w[2] && y < w[3]) R = R.flatMap(([q, r]) => (w[1] <= q || w[0] >= r ? [[q, r]] : [[q, w[0]], [w[1], r]])); return R; }, low = min(hi(a), hi(b)), L = [...new Set([waist, ...W.flatMap((w) => [w[2], w[3]])])].filter((y) => y >= waist && y < low).sort((q, r) => q - r);
    for (const [d, m, g] of [[0, n, 255], ...(o.open ? [[-0.12, n.map((v) => -v), 254]] : [])]) { T.plaster(g); if (L.length > 1) T.wall(L, holes, (u, y) => [P(d)(u, y), m]); const t = L[L.length - 1]; face([P(d)(a, t), P(d)(b, t), P(d)(b, hi(b)), P(d)(a, hi(a))], m); const seg = door ? [[a, door[0]], [door[1], b]] : [[a, b]]; for (const [q, r] of seg) T.boards(P(d * 0.9 + (d ? 0 : 0.02)), m, q, r, () => y0, () => waist, round(q * 3) + 40); }
    T.wood(30); const rail = (q, r, c, d, e = 0.09, k = -0.05) => { const A = P(e), B = P(o.open ? -0.14 : k); T.solid([B(q, c), B(r, c), B(r, d), B(q, d)], [A(q, c), A(r, c), A(r, d), A(q, d)], o.open ? [] : [0]); }; for (const [q, r] of door ? [[a, door[0]], [door[1], b]] : [[a, b]]) { rail(q, r, y0 - 0.08, y0 + 0.27); rail(q, r, waist - 0.1, waist + 0.1); if (o.mid) rail(q, r, o.mid, o.mid + 0.25); }
    for (const w of W) { const k = w === door ? -0.082 : -0.05; /* (behind the faces of a door's leaves, which hang 5 cm in) */ T.wood(35); rail(w[0] - 0.18, w[0], w[2], w[3], 0.12, k); rail(w[1], w[1] + 0.18, w[2], w[3], 0.12, k); rail(w[0] - 0.33, w[1] + 0.33, w[3], w[3] + 0.23, 0.16, k); if (w !== door) rail(w[0] - 0.33, w[1] + 0.33, w[2] - 0.23, w[2], 0.16); if (!o.open) { T.dark(); face([P(k)(w[0], w[2]), P(k)(w[1], w[2]), P(k)(w[1], w[3]), P(k)(w[0], w[3])], n); } }
  }
  T.wood(25); for (const x of [x0, x1 - 0.24]) for (const z of [z0, z1 - 0.24]) bar(x - 0.06, x + 0.3, y1, Y(x) - 0.03, z - 0.06, z + 0.3);
}
// its frames, measured (cm): on the roof, in the yard, under the red awning, the two awnings behind; a timber: the axis it runs along, half its thickness across, then along, across, across at each station
const HALL_WOOD = [[[0,12,11,-950,3197,372,-141,3062,372],[0,12,11,-950,3196,1638,-748,3156,1638,-141,3062,1638],[2,18,16,291,-878,3216,1721,-878,3216],[0,12,11,-893,2363,283,-308,2356,283,277,2358,283,862,2354,283,1447,2363,283],[0,12,11,-893,2362,1739,271,2372,1739,1436,2363,1739],[1,40,40,2215,-821,1686,2480,-825,1686,2745,-829,1686,3010,-826,1686,3275,-823,1686],[1,40,40,2215,-821,326,3249,-820,326],[1,40,40,2215,-265,326,2448,-272,326,2681,-271,325,2915,-265,318,3148,-265,329],[1,40,40,2215,-265,1686,2733,-272,1686,3250,-265,1686],[2,18,15,291,-206,3098,1721,-206,3098],[1,40,40,2215,1362,326,3048,1362,332],[1,40,40,2215,1362,1686,2982,1362,1686],[2,11,12,244,1410,2415,622,1410,2408,999,1410,2407,1754,1410,2415],[2,12,16,248,1411,2836,1770,1411,2887],[2,12,16,248,1411,2941,1770,1411,2941]],[[0,18,19,-1023,931,-1738,-723,924,-1733,-422,917,-1728,180,924,-1728],[0,18,19,-1013,924,-1192,180,925,-1192],[0,29,25,-994,935,-1909,-410,935,-1907,174,935,-1905],[0,18,19,-993,924,-1466,207,924,-1466],[0,21,25,-987,1098,-1133,179,1094,-1129],[2,15,24,-1975,-941,880,-1286,-941,881,-1056,-941,881],[0,7,9,-948,994,-1853,151,994,-1853],[0,7,9,-948,1007,-1775,151,1007,-1775],[0,7,9,-948,1015,-1728,151,1015,-1728],[0,7,9,-948,1028,-1662,151,1028,-1662],[0,7,9,-948,1032,-1640,151,1032,-1640],[0,7,9,-948,1039,-1599,151,1039,-1599],[0,7,9,-948,1046,-1558,151,1046,-1558],[0,7,9,-948,1060,-1477,151,1060,-1477],[0,7,9,-948,1067,-1439,151,1067,-1439],[0,7,9,-948,1073,-1400,151,1073,-1400],[0,7,9,-948,1079,-1362,151,1079,-1362],[0,7,9,-948,1095,-1274,151,1095,-1274],[0,7,9,-948,1102,-1233,151,1102,-1233],[0,7,9,-948,1108,-1193,151,1108,-1193],[1,20,20,184,-909,-1903,364,-912,-1895,545,-911,-1894,905,-909,-1903],[1,20,20,184,-908,-1135,1071,-908,-1135],[2,11,10,-1939,-905,965,-1157,-905,1097],[2,11,10,-1973,-766,957,-1158,-766,1098],[2,11,11,-1973,-471,958,-1158,-471,1098],[2,11,10,-1973,-137,960,-1158,-137,1098],[1,20,20,184,102,-1133,1069,102,-1133],[1,20,20,184,106,-1904,905,105,-1904],[2,11,10,-1955,103,961,-1157,103,1097],[2,17,25,-1984,142,880,-1754,142,881,-1524,142,882,-1294,142,877,-1065,142,876],[2,4,25,-1955,217,788,-1730,216,795,-1505,215,802,-1281,209,798,-1056,203,794],[1,20,20,184,232,-1141,1049,232,-1141],[1,20,20,184,236,-1872,712,244,-1872,888,238,-1872],[0,24,14,2451,884,-958,2681,886,-958,2911,888,-958,3370,886,-958],[0,25,17,2460,881,125,2689,882,125,2919,887,125,3149,886,125,3379,885,125],[2,25,21,-1005,2528,1103,162,2524,1099],[1,20,20,189,2528,85,1075,2528,85],[1,20,20,189,2530,-925,1076,2530,-925],[1,20,20,184,2568,-1141,617,2563,-1141,1049,2568,-1140],[1,20,20,184,2572,-1872,537,2577,-1872,714,2580,-1872,890,2572,-1871],[0,10,11,2552,1102,-922,3334,970,-922],[0,10,11,2552,1102,86,3350,967,86],[0,11,11,2553,1103,-488,3369,963,-488],[0,10,11,2553,1103,-783,3368,962,-783],[0,10,11,2553,1103,-154,3368,965,-154],[2,19,18,-1030,2587,930,163,2587,930],[2,9,7,-965,2588,1113,134,2588,1113],[2,4,25,-1976,2598,801,-1747,2598,792,-1518,2596,792,-1289,2591,797,-1061,2586,802],[1,2,3,641,2597,-840,759,2593,-842],[0,25,25,2609,897,213,3363,897,213],[0,25,25,2609,897,1101,3363,897,1101],[0,25,25,2609,897,1990,3363,897,1990],[1,40,40,201,2665,-1189,455,2660,-1187,1218,2665,-1190],[2,9,7,-965,2628,1107,134,2628,1107],[1,40,40,201,2665,-1904,975,2665,-1904],[1,40,40,201,2665,215,1149,2665,215],[1,40,40,201,2665,1103,1149,2665,1103],[1,40,40,201,2665,1990,1149,2665,1990],[2,25,25,-1868,2665,897,-1227,2665,897],[2,16,15,244,2667,1090,1066,2667,1090],[2,16,15,1132,2667,1090,1954,2667,1090],[2,9,7,-965,2669,1101,134,2669,1101],[0,25,25,2702,897,-1190,3269,897,-1190],[0,11,11,2703,1126,213,3326,947,213],[0,11,11,2703,1126,1106,3326,947,1106],[0,11,11,2703,1126,1990,3326,947,1990],[2,9,7,-965,2757,1084,134,2757,1084],[2,9,7,-965,2795,1078,134,2795,1078],[2,9,7,-965,2834,1072,134,2834,1072],[2,19,18,-1011,2861,929,190,2861,930],[2,9,7,-965,2872,1065,134,2872,1065],[2,9,7,-965,2953,1051,134,2953,1051],[2,9,7,-965,2994,1044,134,2994,1044],[2,9,7,-965,3035,1037,134,3035,1037],[2,9,7,-965,3057,1033,134,3057,1033],[2,19,18,-1040,3133,938,-740,3128,930,-439,3123,922,163,3123,930],[2,9,7,-965,3123,1020,134,3123,1020],[2,9,7,-965,3170,1012,134,3170,1012],[2,9,7,-965,3248,999,134,3248,999],[1,40,40,201,3306,-1190,588,3300,-1192,975,3306,-1190],[1,20,20,189,3298,-926,370,3290,-929,550,3289,-929,911,3298,-926],[1,40,40,201,3306,-1904,1012,3306,-1904],[1,40,40,201,3306,215,588,3306,209,781,3306,209,975,3306,214],[1,40,40,201,3306,1103,588,3306,1109,975,3306,1103],[1,40,40,201,3306,1990,781,3306,1984,975,3306,1990],[2,25,29,-1011,3304,940,-427,3302,940,157,3300,940],[1,20,20,189,3299,88,911,3299,88],[2,25,25,-1868,3306,897,-1227,3306,897],[2,16,16,249,3306,909,1066,3306,909],[2,16,16,1137,3306,909,1954,3306,909]],[[2,16,17,-1282,-1403,1460,-274,-1403,1748,63,-1403,1844],[2,9,14,-334,-1408,1728,-82,-1408,1728,2,-1408,1728],[2,17,19,-1293,405,1190,-651,117,1377,-331,-31,1473,-10,-179,1569],[2,7,14,-396,-6,1460,-219,-79,1460,-130,-118,1460,-41,-157,1460],[2,16,17,-1301,514,1214,-669,514,1390,-353,514,1481,-38,514,1572],[2,9,14,-416,514,1460,-238,514,1460,-148,514,1460,-59,514,1460],[2,16,17,-1396,1888,949,-750,1763,1048,-427,1698,1098,-104,1633,1148],[2,9,14,-497,1711,1086,-210,1661,1054,-114,1644,1043]],[[0,16,7,-1720,778,2147,-1062,778,2147],[0,16,7,-1710,639,2147,-1072,639,2147],[2,6,15,2153,-1683,639,2365,-1683,646],[0,13,4,-1687,671,2349,-1099,671,2349],[2,6,15,2153,-1515,639,2355,-1515,646],[2,6,15,2153,-1305,639,2355,-1305,646],[2,6,15,2153,-1104,639,2365,-1104,646]],[[0,16,6,-481,698,2146,277,698,2146],[2,6,15,2139,-467,516,2358,-467,523],[1,10,10,-5,-456,2218,662,-456,2215],[0,13,4,-462,523,2349,253,523,2349],[1,10,10,-5,247,2218,662,248,2215],[2,6,15,2139,259,516,2358,259,523]]];
// each turn of rope: its middle, the normal of its plane, its size
const HALL_TIES = [[-878,3204,370,-53,4,85,81],[-878,3204,1641,53,-4,85,81],[-838,3192,332,40,86,-32,159],[-838,3192,1678,40,86,32,159],[-825,2371,1699,-26,93,27,139],[-821,2367,313,-28,-94,19,138],[-821,3184,330,-50,86,-4,127],[-821,3184,1680,50,-86,-4,127],[-818,2359,1695,42,91,-1,136],[-817,2359,318,41,-91,-11,138],[-822,2360,1686,0,-100,-2,90],[-822,2383,1688,0,100,2,90],[-822,3229,1687,0,-100,7,89],[-820,2347,325,0,-100,-2,90],[-820,2352,326,0,100,2,89],[-820,2373,327,0,100,2,90],[-820,2378,327,0,-100,-2,90],[-820,3150,326,0,-100,7,90],[-820,3171,1687,0,100,-7,89],[-820,3179,1687,0,-100,7,90],[-820,3184,326,0,-100,7,90],[-820,3194,326,0,100,-7,90],[-820,3194,1687,0,100,-7,90],[-271,2348,319,28,92,27,135],[-269,3076,1679,-50,-86,-4,127],[-269,2358,1698,51,86,0,140],[-252,3091,1677,31,-86,-40,158],[-267,3076,330,50,86,-4,127],[-263,2360,1698,-28,93,-25,142],[-266,2345,321,50,-86,-4,127],[-249,3091,332,31,-86,40,158],[-270,2336,327,0,-100,-4,92],[-270,2355,327,0,-99,13,91],[-270,2374,327,0,-100,-4,91],[-267,2355,1688,0,-99,13,92],[-267,2369,1687,0,100,4,92],[-267,2374,1688,0,-100,-4,92],[-265,3031,323,0,-99,13,92],[-265,3037,323,0,-99,13,92],[-265,3034,1686,0,-99,13,92],[-265,3075,1686,0,-99,13,92],[-265,3089,323,0,99,-13,92],[-265,3118,323,0,-99,13,92],[-265,3116,1686,0,-100,-3,118],[-265,3122,1686,0,-100,-3,118],[-208,3085,1640,-53,3,85,80],[-205,3085,369,53,-3,85,80],[1364,2365,317,-26,-95,15,137],[1364,2365,1701,-26,-95,-15,139],[1372,2412,328,-4,96,-28,133],[1372,2412,1682,4,-96,-28,126],[1374,2416,330,31,92,24,143],[1374,2416,1681,31,92,-24,143],[1374,2838,330,31,92,24,143],[1374,2886,1692,18,96,19,140],[1374,2936,330,21,96,21,142],[1374,2936,1693,21,96,21,142],[1373,2835,326,-6,94,-33,129],[1373,2884,1689,-6,94,-33,129],[1374,2936,1689,27,-92,30,133],[1374,2933,326,30,-90,32,133],[1367,2359,320,-40,91,9,141],[1367,2359,1698,-40,91,-9,136],[1362,2336,326,0,100,3,89],[1362,2353,1687,0,100,2,89],[1362,2363,1687,0,100,2,89],[1362,2389,326,0,100,3,90],[1362,2401,1687,0,99,11,90],[1362,2406,326,0,100,3,89],[1362,2424,326,0,-100,-3,89],[1362,2429,1687,0,100,-7,89],[1362,2816,326,0,100,-7,89],[1362,2821,326,0,100,-7,89],[1362,2857,326,0,-100,7,89],[1362,2857,1688,0,-100,7,89],[1362,2862,326,0,100,-7,89],[1362,2862,1688,0,100,-7,90],[1362,2921,326,0,-100,7,89],[1362,2925,1687,0,-100,7,89],[1362,2926,326,0,100,-7,89],[1362,2960,1687,0,100,-7,90],[1362,2960,326,0,-100,7,89],[1362,2966,326,0,-100,7,89],[1362,2880,1687,26,97,2,90],[2665,1177,-1190,0,100,2,89],[2665,940,-1904,0,100,-7,90],[2665,946,-1904,0,-100,7,91],[2665,952,-1904,0,-100,7,89],[2665,957,-1904,0,100,-7,90],[2665,1182,-1190,0,-100,-2,90],[2665,1188,-1189,0,100,2,89],[2665,1193,-1189,0,100,2,91],[3306,852,-1904,0,-100,7,92],[3306,858,-1904,0,100,-7,89],[3306,863,-1904,0,-100,7,91],[3306,944,-1190,0,-100,-2,90],[3306,950,-1190,0,-100,-2,89],[3306,956,-1189,0,100,2,89]];
const HALL_ROPES = [[-214,3024,306,-21,2918,306,171,2833,306,363,2771,306,555,2734,306,748,2722,306,940,2738,306,1132,2783,306,1325,2860,306],[-214,3024,1689,-21,2918,1689,171,2833,1689,363,2771,1689,555,2734,1689,748,2722,1689,940,2738,1689,1132,2783,1689,1325,2860,1689],[-211,2921,1501,-211,3044,1501],[-211,3047,1187,-211,3029,1226,-211,3015,1264,-211,3007,1303,-211,3005,1342,-211,3007,1381,-211,3015,1419,-211,3029,1458,-211,3047,1497],[1413,2924,815,1429,2860,917,1428,2806,1018,1421,2773,1120,1414,2757,1221,1410,2759,1323,1409,2780,1424,1410,2818,1526,1411,2872,1627],[1412,2828,384,1412,2706,488,1412,2640,593,1412,2615,697,1412,2618,801,1412,2650,906,1412,2715,1010,1412,2792,1115,1412,2868,1219],[2586,769,-823,2586,892,-822]];
// the red awning over the yard: at 23 stations across, its edges (z, cm) and its height at five places between them; and the two sails held by their corners
const HALL_RED = [[-1191, -63, 1505, 1585, 1668, 1751, 1830], [-1175, -63, 1421, 1508, 1584, 1668, 1751], [-1158, -66, 1338, 1429, 1510, 1592, 1673], [-1135, -75, 1267, 1368, 1455, 1532, 1607], [-1123, -84, 1209, 1323, 1410, 1487, 1556], [-1123, -94, 1168, 1286, 1377, 1457, 1524], [-1130, -102, 1144, 1260, 1357, 1437, 1512], [-1145, -111, 1132, 1241, 1347, 1432, 1517], [-1160, -123, 1132, 1237, 1346, 1441, 1530], [-1177, -132, 1141, 1244, 1357, 1455, 1535], [-1199, -137, 1160, 1266, 1372, 1460, 1527], [-1226, -144, 1187, 1290, 1378, 1458, 1525], [-1253, -154, 1223, 1308, 1387, 1463, 1536], [-1266, -164, 1242, 1318, 1397, 1476, 1552],
  [-1257, -158, 1158, 1233, 1311, 1388, 1461], [-1251, -153, 1086, 1157, 1236, 1310, 1379], [-1247, -150, 1030, 1097, 1175, 1244, 1310], [-1245, -147, 989, 1052, 1126, 1194, 1255], [-1245, -146, 962, 1023, 1094, 1157, 1213], [-1247, -148, 949, 1009, 1074, 1132, 1183], [-1250, -152, 950, 1009, 1068, 1119, 1165], [-1254, -155, 964, 1019, 1074, 1114, 1155], [-1258, -155, 991, 1037, 1085, 1120, 1150]];
const HALL_SAILS = [[[876, 849, 812, 781, 758, 750, 759, 781, 811, 847, 882], [866, 818, 769, 738, 720, 713, 717, 731, 758, 802, 870], [859, 810, 752, 716, 696, 688, 693, 711, 743, 800, 861], [871, 825, 763, 725, 704, 696, 701, 721, 757, 819, 876], [894, 858, 797, 762, 743, 736, 740, 757, 792, 859, 918], [976, 912, 865, 841, 827, 822, 824, 835, 861, 920, 984], [1052, 1019, 983, 953, 933, 928, 936, 956, 984, 1018, 1051]],
  [[952, 936, 910, 892, 880, 874, 875], [958, 936, 912, 894, 882, 874, 875], [999, 955, 922, 899, 884, 877, 878], [1030, 983, 944, 915, 896, 888, 887], [1067, 1018, 977, 944, 921, 907, 904], [1112, 1063, 1021, 986, 956, 934, 927], [1158, 1119, 1077, 1039, 1007, 979, 951]]];
function hallAwnings(mb, T, lod) {
  const { face } = T, cat = (P, x) => { const n = P.length - 1, i = clamp(floor(x), 0, n - 1), f = x - i, b = P[i], c = P[i + 1], a = i ? P[i - 1] : 2 * b - c, d = i < n - 1 ? P[i + 2] : 2 * c - b; return b + f * ((c - a) / 2 + f * (a - 2.5 * b + 2 * c - d / 2 + f * (1.5 * (b - c) + (d - a) / 2))); };
  // a cloth over S(s, t), seen from both sides; up: which way its first face looks
  const nor = (S, s, t, k) => { const e = 0.004, a = S(max(0, s - e), t), b = S(min(1, s + e), t), c = S(s, max(0, t - e)), d = S(s, min(1, t + e)); return vnorm(vcross(b.map((q, j) => q - a[j]), d.map((q, j) => q - c[j]))).map((v) => v * k); };
  const cloth = (S, n, m, k = 1, s0 = 0, s1 = 1, ts = null) => { const V = [[], []]; m = ts ? ts.length - 1 : m; for (let j = 0; j <= m; j++) for (let i = 0; i <= n; i++) { const s = mix(s0, s1, i / n), t = ts ? ts[j] : j / m, p = S(s, t), N = nor(S, s, t, k); V[0].push(mb.v(...p, ...N)); V[1].push(mb.v(...p, ...N.map((v) => -v))); } for (const I of V) for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) { const o = j * (n + 1) + i; mb.quad(I[o], I[o + 1], I[o + n + 2], I[o + n + 1]); } };
  const linen = () => T.tint(248), timber = (a, b, w, h) => { const x = vnorm(b.map((v, k) => v - a[k])), s = vnorm(vcross(x, [0, 1, 0])), u = vcross(s, x), q = (p) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => p.map((v, k) => v + s[k] * i * w / 2 + u[k] * j * h / 2)); T.solid(q(a), q(b), []); };
  // every timber where it was measured
  const beams = []; HALL_WOOD.forEach((W, g) => W.forEach((b, i) => { const [ax, h1, h2n, ...r] = b, a = h1 / 100, c = h2n / 100, n = r.length / 3, P = Array.from({ length: n }, (_, j) => r.slice(j * 3, j * 3 + 3).map((v, k) => v / 100 - (g === 2 && k === 2 && a > 0.12 ? 0.17 : 0))), at = ([p, u, v]) => (ax === 0 ? [p, u, v] : ax === 1 ? [u, p, v] : [u, v, p]), q = (p) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([s, t]) => at([p[0], p[1] + s * a, p[2] + t * c])), slat = max(a, c) < 0.12;
    T.wood(slat && g === 1 ? 25 + 40 * h2(i, g) : 18 + 34 * h2(i, g + 5)); const J = lod > 1 ? [0, n - 1] : P.map((_, j) => j); if (lod > 1 && g === 2 && (i === 2 || i === 3)) return; for (let k = 0; k + 1 < J.length; k++) { const A = q(P[J[k]]), B = q(P[J[k + 1]]); beams.push([A, B]); if (g === 0 && slat && lod < 2) T.pole(at(P[J[k]]), at(P[J[k + 1]]), a, 35, a, lod ? 4 : 7); else T.solid(A, B, [...(k ? [0] : []), ...(k + 2 < J.length ? [1] : [])]); }
    if (g === 2) { const [p, u, v] = P[n - 1], s = 0.29, z = (d) => [[-s, -s], [s, -s], [s, s], [-s, s]].map(([e, f]) => [u + e, v + f, p + d]); T.solid(z(-0.12), z(0.12), []); } }));
  T.wood(30); for (const [a, b, w, h] of [[[32.9, 6.88, -9.25], [32.9, 9.13, -6.56], 0.09, 0.42], [[-6.39, 9.08, -18.95], [-9.08, 6.82, -18.95], 0.09, 0.42], [[33.02, 9.13, -1.66], [33.02, 7.04, 0.86], 0.09, 0.42], [[1.03, 6.99, -19.07], [-1.49, 9.08, -19.07], 0.09, 0.42], [[-10.94, 6.61, 23.66], [-11.04, 8, 21.42], 0.12, 0.36], [[-16.93, 6.6, 23.65], [-16.83, 8, 21.41], 0.12, 0.36], [[-4.77, 5.16, 23.56], [-4.67, 7.22, 21.44], 0.12, 0.34], [[2.69, 5.26, 23.43], [2.59, 7.22, 21.44], 0.12, 0.34]]) timber(a, b, w, h);
  // every turn of rope drawn tight round the timbers that cross its plane there
  if (!lod) for (const l of HALL_TIES) { const c = l.slice(0, 3).map((v) => v / 100), n = vnorm(l.slice(3, 6)), d = l[6] / 100, x = vnorm(vcross(n, abs(n[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0])), y = vcross(n, x), K = []; for (const [A, B] of beams) { const C = [...A, ...B], g = C.map((p) => p.reduce((s, v, k) => s + (v - c[k]) * n[k], 0)); if (min(...g) > 0 || max(...g) < 0) continue; const Q = []; for (let i = 0; i < 8; i++) for (let j = 0; j < i; j++) { const e = i < 4 || j > 3 ? [1, 3].includes(i - j) : i - j === 4; if (e && g[i] * g[j] < 0) { const f = g[i] / (g[i] - g[j]), p = C[i].map((v, k) => v + (C[j][k] - v) * f - c[k]); Q.push([p.reduce((s, v, k) => s + v * x[k], 0), p.reduce((s, v, k) => s + v * y[k], 0)]); } } if (Q.length > 2 && Q.every((p) => hypot(...p) < d * 0.68)) K.push(...Q); }
    if (K.length < 3) continue; K.sort((a, b) => a[0] - b[0] || a[1] - b[1]); const half = (L) => { const H = []; for (const p of L) { while (H.length > 1 && (H[H.length - 1][0] - H[H.length - 2][0]) * (p[1] - H[H.length - 2][1]) - (H[H.length - 1][1] - H[H.length - 2][1]) * (p[0] - H[H.length - 2][0]) <= 1e-6) H.pop(); H.push(p); } H.pop(); return H; }, H = [...half(K), ...half([...K].reverse())].filter((p, i, L) => { const q = L[(i + 1) % L.length]; return hypot(p[0] - q[0], p[1] - q[1]) > 0.03; }), r = 0.034, P = []; H.forEach((p, i) => { const a = H[(i || H.length) - 1], b = H[(i + 1) % H.length]; for (const [s, t] of [[a, p], [p, b]]) { const l = hypot(t[0] - s[0], t[1] - s[1]); P.push([p[0] + (t[1] - s[1]) / l * r * 0.8, p[1] - (t[0] - s[0]) / l * r * 0.8]); } }); paint2(mb, REED); orcLoop(mb, P.map(([a, b]) => c.map((v, k) => v + x[k] * a + y[k] * b)), n, r, 3); }
  // slack ropes, the small ties of the sail, and two bunches of hollow canes
  if (lod < 2) { HALL_ROPES.forEach((r) => { const n = r.length / 3, P = Array.from({ length: n }, (_, i) => r.slice(i * 3, i * 3 + 3).map((v) => v / 100)), m = n < 3 ? 1 : lod ? 6 : 16; T.rope(Array.from({ length: m + 1 }, (_, i) => [0, 1, 2].map((k) => cat(P.map((p) => p[k]), i / m * (n - 1)))), n < 3 ? 0.02 : 0.042); });
    if (!lod) for (const [a, b] of [[[32.9, 8.6, -18.75], [32.28, 8.78, -18.2]], [[27.34, 11.6, -12.65], [27.02, 11.84, -12.28]], [[32.75, 9.5, -12.2], [32.28, 9.52, -12.7]], [[27.35, 9.53, -18.18], [27.02, 9.52, -18.66]]]) T.rope([a, b], 0.022);
    for (const [x, y, z, h, r, L] of [[25.84, 7.58, -8.22, 8.93, 0.06, [[11, 643, -19], [23, 661, -1], [13, 676, 17], [-8, 689, 18], [-20, 701, 1], [-10, 713, -18]]], [-6.08, 7.8, -18.93, 8.88, 0.05, [[8, 687, 16], [-8, 702, 13], [-14, 714, -3], [-3, 724, -15], [14, 734, -12]]]]) { T.rope([[x, y, z], [x, h, z]], 0.018); T.wood(70); mb.lathe([[0, y + 0.08], [0.19, y + 0.09], [0.19, y + 0.13], [0, y + 0.14]], { seg: lod ? 5 : 10, cx: x, cz: z }); for (const [a, b, c] of L) T.pole([x + a / 100, b / 100, z + c / 100], [x + a / 100, y + 0.1, z + c / 100], r, 150, r, lod ? 4 : 6); } }
  // cloths slung over rails and hanging at their ends: the curve they lie on (x, y), and across
  const slung = (P, z0, z1, n, wave) => { const L = [0]; for (let i = 1; i < P.length; i++) L.push(L[i - 1] + hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1])); const I = lod > 1 ? P.map((_, i) => i).filter((i) => !(i % 3) || i === P.length - 1 || i === 2) : lod ? P.map((_, i) => i) : null, S = (s, t) => { const g = t * (P.length - 1), z = mix(z0, z1, s), i = min(floor(g), P.length - 2), hang = (i < 1 || i > P.length - 3 ? 1 : 0), w = wave * (sin(z * 5.1 + 1) + 0.6 * sin(z * 11.3)) * (hang ? 1.6 : 0.5 + 0.5 * sin(g * 1.7 + z)); const p = [0, 1].map((k) => cat(P.map((q) => q[k]), g)); return hang ? [p[0] + w, p[1], z] : [p[0], p[1] + w, z]; }; linen(); cloth(S, lod > 1 ? 2 : lod ? 5 : n, 0, 1, 0, 1, (I || Array.from({ length: (P.length - 1) * 2 + 1 }, (_, i) => i / 2)).map((i) => i / (P.length - 1))); };
  const top = [[-9.03, 30.68], [-9.02, 32.1], [-8.86, 32.33], [-7.32, 31.94], [-5.66, 31.55], [-4, 31.31], [-2.2, 31.16], [-0.68, 30.62], [0.98, 29.98], [2.64, 29.46], [4.3, 29.08], [5.97, 28.83], [7.62, 28.74], [9.28, 28.78], [10.9, 28.95], [12.6, 29.23], [14.15, 29.58], [14.27, 29.45], [14.28, 29.08]], eave = [[26.47, 10.65], [26.49, 11], [26.62, 11.09], [27.33, 10.72], [28.17, 10.24], [29.02, 9.86], [29.86, 9.58], [30.7, 9.38], [31.55, 9.28], [32.39, 9.24], [33.2, 9.27], [33.26, 8.6], [33.29, 7.95]];
  slung(top, 8.9, 15.92, 18, 0.012); slung(top, 3.92, 7.6, 10, 0.012); slung(eave, 2.72, 10.4, 26, 0.022); slung(eave, 11.63, 19.32, 26, 0.022);
  // the sails held by their corners
  HALL_SAILS.forEach((Y, k) => { const [x0, x1, bx, z0, z1, bz0, bz1] = k ? [27.28, 32.3, 0.13, -18.24, -12.64, -0.1, -0.05] : [1.95, 25.96, 0.26, -18.97, -11.3, 0.4, -0.08], nv = Y.length - 1, nu = Y[0].length - 1; linen(); cloth((s, t) => { const p = 4 * s * (1 - s), q = 4 * t * (1 - t); return [mix(x0 + bx * (k ? q : 1 - q), x1 - (k ? bx * q : 0), s), cat(Y.map((R) => cat(R, s * nu)), t * nv) / 100, mix(z0 + bz0 * p, z1 + bz1 * p, t)]; }, lod > 1 ? 6 : lod ? 10 : k ? 14 : 32, lod > 1 ? 3 : lod ? 6 : 14, -1); });
  // behind the house: over the back door, and the torn one over the grated window
  const eA = [7.95, 8.09, 7.87, 7.66, 7.51, 7.35, 7.18, 7.01, 6.9], iA = [7.94, 7.78, 7.44, 7.2, 7.05, 6.96, 6.9, 6.87, 6.88], eB = [7.2, 7.29, 7.25, 7.16, 6.42, 5.89, 5.62, 5.49, 5.42], iB = [7.09, 6.83, 6.28, 5.86, 5.58, 5.42, 5.34, 5.37, 5.39];
  for (const [x0, x1, E, I, low, dye] of [[-16.9, -10.95, eA, iA, 5.82, 146], [-4.72, 2.66, eB, iB, 3.95, 248]]) { const A = (s, t) => { const f = (2 * s - 1) ** 6, g = t * 8, y = mix(cat(I, g), cat(E, g), f) - (E === eB ? 0 : 0) + (E === eB ? 0.16 * exp(-(((s - 0.49) / 0.05) ** 2)) * sin(t * PI) : 0), z = mix(21.34, 23.57, t); return [mix(x0, x1, s), y, z]; }; T.tint(dye); cloth(A, lod > 1 ? 4 : lod ? 8 : 24, lod > 1 ? 3 : lod ? 5 : 12, -1);
    const V = (s, t) => { const y = A(s, 1)[1], h = low + 0.06 * sin(s * 6.3) + (E === eB ? 0.1 * sin(s * 41) * sin(s * 17) : 0); return [mix(x0, x1, s), mix(y, h, t), 23.57 + 0.04 * t + 0.05 * t * sin(s * 47) + 0.03 * t * sin(s * 23)]; }; if (E === eA) cloth(V, lod > 1 ? 4 : lod ? 8 : 26, lod ? 1 : 3, -1); else for (const [a, b, c, d] of [[0, 0.237, 0.035, 0.215], [0.237, 0.487, 0.26, 0.465], [0.487, 0.76, 0.485, 0.735], [0.76, 1, 0.795, 0.965]]) cloth((s, t) => { const q = V(mix(mix(a, c, t), mix(b, d, t), s), t); return q; }, lod ? 2 : 9, lod ? 1 : 3, -1); }
  hallRed(mb, T, lod, cat, cloth);
}
// the red awning: two bays from pole to pole, woven with bands and rosettes; its ornament laid out in metres, x along it and w out from its middle band
function hallRed(mb, T, lod, cat, cloth) {
  const X0 = -14.05, ST = 1.484, C = 13, R = (t) => 18.8 - 2.2 * t, W = 11.3, col = [0, 1, 2, 3, 4, 5, 6].map((k) => [HALL_RED.slice(0, C + 1).map((r) => r[k] / 100), HALL_RED.slice(C).map((r) => r[k] / 100)]);
  const S = (x, t) => { const i = (x - X0) / ST, b = i < C ? 0 : 1, g = b ? min(i - C, 9.3) : max(i, 0), f = (k) => cat(col[k][b], g); return [x, cat([f(2), f(3), f(4), f(5), f(6)], t * 4), mix(f(0), f(1), t)]; }, ridge = X0 + ST * C;
  T.tint(146); cloth((s, t) => S(mix(-14.2, ridge, s), t), lod > 1 ? 6 : lod ? 18 : 36, lod > 1 ? 2 : lod ? 6 : 14, -1); cloth((s, t) => S(mix(ridge + 1e-4, R(t), s), t), lod > 1 ? 5 : lod ? 14 : 26, lod > 1 ? 2 : lod ? 6 : 14, -1); if (lod > 1) return;
  // the ornament: convex pieces, cut at the cloth's edges and laid on it
  const N = (x, t) => { const e = 0.05, a = S(x - e, t), b = S(x + e, t), c = S(x, max(0, t - 0.01)), d = S(x, min(1, t + 0.01)), n = vnorm(vcross(d.map((v, k) => v - c[k]), b.map((v, k) => v - a[k]))); return n[1] < 0 ? n.map((v) => -v) : n; };
  const cut = (P, f) => { const o = []; P.forEach((v, k) => { const w = P[(k + 1) % P.length], a = f(v), b = f(w); if (a <= 0) o.push(v); if (a * b < 0) o.push(v.map((e, m) => e + (w[m] - e) * a / (a - b))); }); return o; };
  const lay = (P, up = 0.022, two = false) => { if (lod) up *= 2; P = cut(cut(cut(cut(P, (p) => -14.18 - p[0]), (p) => p[0] - R(p[1]) + 0.03), (p) => 0.004 - p[1]), (p) => p[1] - 0.996); if (P.length < 3) return; for (const L of P.some((p) => p[0] < ridge) && P.some((p) => p[0] > ridge) ? [cut(P, (p) => p[0] - ridge), cut(P, (p) => ridge - p[0])] : [P]) { if (L.length < 3) continue; for (const k of two ? [1, -1] : [1]) { const I = L.map((p) => { const n = N(...p), q = S(...p), l = up * k * clamp(25 * min(p[1], 1 - p[1]), 0.12, 1); return mb.v(...q.map((v, j) => v + n[j] * l), ...n.map((v) => v * k)); }); for (let i = 1; i + 1 < I.length; i++) mb.tri(I[0], I[i], I[i + 1]); } } };
  const skew = (x, t) => [x + 0.7 * (t - 0.5), t], M = 0.512, ink = () => T.tint(184), tan = () => T.mud(135);
  // a stroke from a to b (x, metres from the top edge), w0 to w1 wide, in lengths that follow the cloth
  const stroke = (a, b, w0, w1 = w0, up, two) => { const l = hypot(b[0] - a[0], b[1] - a[1]), nx = -(b[1] - a[1]) / l / 2, ny = (b[0] - a[0]) / l / 2, n = max(1, ceil(l / (lod ? 2 : 1.1))), P = (f, s) => { const w = mix(w0, w1, f) * s; return skew(mix(a[0], b[0], f) + nx * w, (mix(a[1], b[1], f) + ny * w) / W); }; for (let i = 0; i < n; i++) lay([P(i / n, -1), P((i + 1) / n, -1), P((i + 1) / n, 1), P(i / n, 1)], up, two); }, m = M * W;
  const B = [-8.35, 1.5, 11.35]; for (const x of B) { tan(); for (const s of [-1, 1]) stroke([x + s * 0.53, 0], [x + s * 0.53, W], 0.56, 0.56, 0.018); ink(); for (const s of [-1, 1]) { stroke([x + s * 0.88, 0], [x + s * 0.88, W], 0.17, 0.17, 0.022, true); stroke([x + s * 0.13, 0], [x + s * 0.13, W], 0.17, 0.17, 0.022, true); if (!lod) for (let y = 0.25; y < W; y += 0.42) stroke([x + s * 0.53 - 0.17, y], [x + s * 0.53 + 0.17, y + 0.03], 0.15, 0.17, 0.03); } tan(); stroke([x - 0.8, m - 0.1], [x + 0.8, m - 0.1], 0.8, 0.8, 0.034); }
  // between them, the long band: lines, rows of teeth, and a row of tall ovals down its middle
  [[-14.6, -9.35], [-7.35, 0.5], [2.5, 10.35], [12.35, 19.2]].forEach(([a, b]) => { ink(); for (const d of [-1.12, -0.8, -0.44, 0.44, 0.8, 1.12]) stroke([a, m + d], [b, m + d], 0.055); tan(); if (lod) { for (const d of [-0.96, 0.96]) stroke([a, m + d], [b, m + d], 0.13); return; } for (let x = a + 0.1; x < b; x += 0.3) for (const d of [-0.96, -0.62, 0.62, 0.96]) stroke([x, m + d], [x + 0.16, m + d], 0.17); for (let x = a + 0.15; x < b; x += 0.28) for (const s of [-1, 1]) stroke([x, m + s * 0.4], [x, m + s * 0.02], 0.17, 0.05); });
  // the rosettes, two between each pair of bands, on either side of the long band and mirrored by it
  for (const b of [-18.2, ...B]) for (const [e, sx] of [[2.98, 1], [7.05, -1]]) for (const sy of [-1, 1]) { const cx = b + e, P = (u, v) => [cx + sx * u, m + sy * (3.0 + v)], st = (u, v, p, q, w0, w1) => stroke(P(u, v), P(p, q), w0, w1), ray = (g, r0, r1, w0, w1) => { const c = cos(g * DEG), s = sin(g * DEG); st(s * r0, c * r0, s * r1, c * r1, w0, w1); }; if (cx < -14.2 || cx > 18.6) continue; /* u: towards the cell's middle; v: away from the long band */
    if (lod) { tan(); const D = Array.from({ length: 8 }, (_, i) => { const a = i / 8 * TAU, p = P(0.72 * cos(a), 0.68 * sin(a)); return skew(p[0], p[1] / W); }); lay(D, 0.03); ink(); for (const g of [0, 45, 90, 135, 180, 225, 270, 315]) ray(g, 1.1, 1.85, 0.12, 0.3); continue; }
    const full = sy < 0 && sx < 0; tan(); const O = (r) => Array.from({ length: 14 }, (_, i) => { const a = (i + 0.4 * h2(i, 3)) / 14 * TAU, q = r * (1 + 0.1 * (h2(i, 8) - 0.5)), p = P(q * cos(a), 0.94 * q * sin(a)); return skew(p[0], p[1] / W); }); if (full) { lay(O(0.86), 0.022); T.tint(146); lay(O(0.24), 0.034); }
    for (let i = 0; i < 14; i++) { if (i % 2) ink(); else tan(); if (full && !(i % 2)) continue; const a = i / 14 * TAU, d = a + 0.33; st(0.7 * cos(a), 0.66 * sin(a), 0.7 * cos(d), 0.66 * sin(d), 0.09); } tan(); st(-1.22, -0.05, 0, -1.2, 0.045); st(1.22, -0.05, 0, -1.2, 0.045);
    ink(); for (const g of [-27, -16, -5.5, 5.5, 16, 27]) ray(g, 1 + 0.12 * h2(g + 40, 5), 2.35 + 0.25 * h2(g + 50, 6), 0.075, 0.14); for (const g of [70, 79, 88, 97, 106]) ray(g, 0.98, 1.92, 0.07, 0.14); for (const s of [1, -1]) for (const g of [122, 133, 144, 155]) ray(g * s, 1.12, 2 + 0.3 * h2(g, 7), 0.06, 0.13);
    for (let i = 0; i < 6; i++) { const o = -0.62 + i * 0.25; for (const s of [1, -1]) st(s * (0.86 + o * 0.7), 0.86 - o * 0.7, s * (1.5 + o * 0.7 + 0.12 * (i % 2)), 1.5 - o * 0.7, 0.085, 0.1); }
    for (let i = 0; i < 3; i++) { const o = 1.32 + i * 0.22, a = 0.62 - i * 0.06; for (const s of [1, -1]) { st(0, -o, s * a, -o + a, 0.095); st(-o, 0, -o + a * 0.85, s * a * 0.85, 0.095); } }
    // the paired hooks between one rosette and the next, by the cloth's edge
    for (const [u, k, r] of [[2.04, 1, 0.3], [1.35, -1, 0.42]]) if (sx > 0) for (const s of [1, -1]) for (const f of [1, -1]) { const q = 2.04 + f * (u === 2.04 ? 0.22 : 0.95), p = 2.04 + f * (u === 2.04 ? 0.5 : 0.62); st(q, 1.98 + s * r, p, 1.98 + s * 0.05, 0.1, 0.16); }
    if (sx > 0) for (const v of [1.2, 1.98]) st(1.98, v, 2.1, v, 0.16); lay([[-2.02, 2.2], [-1.45, 2.75], [-2.02, 2.75]].map(([u, v]) => { const p = P(u, v); return skew(p[0], p[1] / W); })); }
}
function meshHall(lod) {
  const mb = new MB(1 << 17), T = hallTools(mb, lod); orcRig(mb, T, lod); hallBody(mb, T, lod); hallPortal(mb, T, lod); hallYard(mb, T, lod); hallBalcony(mb, T, lod); hallAwnings(mb, T, lod);
  // the timber annex in the yard, open at its windows, a shelf before the front one; and the hut on the roof
  { const Y = (x) => mix(13.3, 12, (x - 16.75) / 9.5), o = { x0: 16.75, x1: 26.25, z0: 3.4, z1: 19.95, y0: 2.2, y1: 1.85, waist: 4.1, mid: 10.25, Y, open: true, sides: [[1, 3.4, 16.9, 26.25, -1, [[18, 25.3, 4.95, 8.1]]], [1, 19.95, 16.9, 26.25, 1, []], [0, 26.25, 3.4, 19.95, 1, [[4.4, 9.7, 4.95, 8.1], [11.95, 18.4, 4.95, 8.1]]]] }; hallShed(mb, T, lod, o); T.tint(146); T.face([[17.2, 2.24, 3.4], [26.2, 2.24, 3.4], [26.2, 2.24, 19.9], [17.2, 2.24, 19.9]], [0, 1, 0]); T.wood(140); T.solid([[17.2, 4.25, 2.55], [26, 4.25, 2.55], [26, 4.25, 4.85], [17.2, 4.25, 4.85]], [[17.2, 4.4, 2.55], [26, 4.4, 2.55], [26, 4.4, 4.85], [17.2, 4.4, 4.85]], []); T.reed(26.75, 16.6, 3, 20.35, Y, 3); }
  { const Y = (x) => mix(27.5, 28.5, (x + 30.1) / 10.6); hallShed(mb, T, lod, { x0: -30.1, x1: -19.5, z0: 7.9, z1: 16.1, y0: 21.55, y1: 21.4, waist: 25.1, Y, sides: [[1, 7.9, -30.1, -19.5, -1, []], [1, 16.1, -30.1, -19.5, 1, []], [0, -30.1, 7.9, 16.1, -1, []], [0, -19.5, 7.9, 16.1, 1, [[9.75, 14, 21.6, 27.25]]]] }); T.reed(-30.65, -19.25, 7.55, 16.4, Y, 23); }
  mb.ea = mb.eb = mb.ec = 0; return mb.build();
}
// ======== the hall's doors, sign, tables and wares: a mesh of its own, gone at a distance ========
// what stands on its floors, in cm: [kind, x, y, z, its turn in degrees, what is in it]; kinds: 0 long table, 1 short table, 2 bench, 3 stool, 4 round stool, 5 full cup, 6 empty cup, 7 cup lying (its mouth that way), 8 goblet, 9 black bowl, 10 plate, 11 wooden bowl, 12 loaf, 13 dish, 14 game board
const HALL_SET = [[0,2975,218,-1567,89],[0,-126,218,-1488,89],[0,34,2148,1208,180],[0,637,2148,1214,179],[0,2162,218,-1519,179],[0,2998,218,-463,90],[0,-662,218,-1481,90],[0,-42,2148,660,180],[1,-1200,2148,496,1],[1,661,2148,655,1],[1,-502,2148,1224,175],[1,1657,218,-1518,180],[2,2815,218,-1575,90],[2,638,2148,1068,180],[2,638,2148,1363,180],[2,2163,218,-1665,180],[2,2163,218,-1370,180],[2,-807,218,-1483,90],[2,-512,218,-1483,90],[2,-34,2148,500,180],[2,-2262,2148,727,180],[3,3046,218,-1468,90],[3,3162,218,-1759,130],[3,652,2148,505,180],[3,652,2148,803,180],[3,-291,218,-1610,91],[3,-291,218,-1348,91],[3,32,218,-1610,91],[3,32,218,-1348,91],[3,-505,2148,1374,175],[3,-479,2148,1078,175],[3,-106,2148,1042,1],[3,-106,2148,1365,1],[3,157,2148,1042,0],[3,157,2148,1365,0],[3,1667,218,-1666,180],[3,1667,218,-1368,180],[3,2841,218,-603,91],[3,2841,218,-340,91],[3,3164,218,-603,90],[3,3164,218,-340,91],[3,-142,2148,732,180],[3,149,2148,847,40],[4,2895,218,-1153,125],[4,-456,2148,580,120],[5,2949,408,-1427,0],[5,3035,408,-1543,0],[5,563,2341,624,0],[5,765,2341,693,0],[5,-601,2341,1178,0],[5,-407,2341,1264,0],[5,502,2341,1184,0],[5,833,2341,1240,0],[5,1554,412,-1556,0],[5,1755,411,-1487,0],[5,2027,412,-1548,0],[5,2358,411,-1493,0],[5,-691,412,-1346,0],[5,-635,411,-1677,0],[5,2429,440,322,0],[5,1900,440,322,0],[5,2591,492,657,0],[5,2591,492,613,0],[5,2591,492,1269,0],[6,437,2341,1236,0],[6,1961,412,-1496,0],[6,-639,412,-1281,0],[7,3015,407,-1795,-21],[7,-171,2339,731,-72],[7,-1051,2148,1130,51],[7,3010,218,277,131],[7,2330,218,-849,131],[8,-153,411,-1566,0],[8,-152,411,-1398,0],[8,-105,410,-1307,0],[8,-105,410,-1665,0],[8,-147,2340,1229,0],[8,-55,2340,1182,0],[8,112,2340,1180,0],[8,212,2339,1229,0],[8,2977,410,-285,0],[8,2978,410,-644,0],[8,3024,411,-552,0],[8,3026,411,-384,0],[8,1961,440,286,0],[8,2610,492,1337,0],[8,2610,492,1752,0],[9,-181,412,-1330,101,1],[9,-178,412,-1611,60],[9,-72,412,-1361,101,2],[9,-71,412,-1611,110,4],[9,-123,2341,1153,154,1],[9,-93,2341,1262,11,2],[9,158,2341,1262,20,4],[9,158,2341,1156,149],[9,793,2341,1271,20,1],[9,2318,412,-1462,163,1],[9,2944,412,-339,110,4],[9,2944,412,-590,101,2],[9,3050,412,-339,59],[9,3053,412,-620,101,1],[9,-605,412,-1637,73,1],[10,640,2340,600,7],[10,666,2340,714,7,1],[10,-502,2340,1165,80,1],[10,-486,2340,1282,92],[10,495,2340,1265,85,1],[10,552,2340,1155,7,3],[10,1652,411,-1578,85,1],[10,1678,411,-1463,97],[10,2019,411,-1467,97,1],[10,2077,411,-1577,84,3],[10,-719,411,-1396,97,3],[10,-610,411,-1339,96,1],[11,-125,410,-1472,26],[11,18,2339,1208,116],[11,2998,410,-478,26],[12,-1062,2336,511,116],[12,593,2339,661,48],[12,-434,2339,1224,45],[12,1726,409,-1524,45],[13,651,2340,1217,80,4],[13,2175,411,-1515,139,4],[13,-658,411,-1495,170,4],[14,2962,408,-1747,32],[14,2985,408,-1345,141],[14,-265,2340,670,51]];
// its sign's carving, by strokes on a board drawn 116 to the metre across and 86.4 up
const HALL_SIGN = [[366,205,380,186,400,174,420,175,433,188,431,200,434,212,470,210,510,222,552,236,490,239,445,235,425,226,412,214,414,199,424,184,410,181,392,185,368,205],[420,173,445,172,462,183,468,191],[440,178,452,186,457,196],[455,238,442,256,428,276],[394,277,440,277],[485,239,488,256,492,275],[460,274,508,275],[572,163,572,397],[677,163,677,397],[605,193,602,215,628,213,624,193,605,193],[625,193,638,204,650,203],[610,215,613,222,607,229,618,229],[625,215,632,224,646,229],[608,262,612,300,631,300,630,262,608,262],[630,268,640,277,652,272],[606,256,599,268,600,285,610,288],[610,304,637,304],[588,324,597,319,605,324,614,319,622,324,631,319,639,324,648,319,662,322],[588,334,597,329,605,334,614,329,622,334,631,329,639,334,648,329,662,332],[588,343,597,338,605,343,614,338,622,343,631,338,639,343,648,338,662,341],[590,354,658,354]];
const HALL_RINGS = [[523,189,31,17],[615,179,9,7],[617,250,9,8],[624,371,35,12]];
const hallWares = (mb, T, lod) => {
  const F = orcWares(mb, T, lod), { face, solid } = T, low = lod > 1, S = lod ? 7 : 14;
  // what f draws in its own frame, set down at p, turned by `yaw` degrees; or with its upright along `up`
  const put = (x, y, z, yaw, f, up) => { const own = Object.hasOwn(mb, 'v'), v = mb.v, a = yaw * DEG; let X = [cos(a), 0, -sin(a)], Y = [0, 1, 0], Z = [sin(a), 0, cos(a)]; if (up) { Y = vnorm(up); X = vnorm(vcross(Y, abs(Y[1]) > 0.95 ? [0, 0, 1] : [0, 1, 0])); Z = vcross(X, Y); } const r = (p, q, s) => [0, 1, 2].map((k) => X[k] * p + Y[k] * q + Z[k] * s);
    mb.v = (p, q, s, n, m, o, ao) => { const w = r(p, q, s); return v.call(mb, x + w[0], y + w[1], z + w[2], ...r(n, m, o), ao); }; f(); if (own) mb.v = v; else delete mb.v; };
  const box = (x, y, z, a, b, c, tone, skip = []) => { if (tone >= 0) T.wood(tone); const q = (h) => [[x - a, h, z - c], [x + a, h, z - c], [x + a, h, z + c], [x - a, h, z + c]]; solid(q(y - b), q(y + b), skip); }; // (tone under 0: the finish as it is)
  const bar = (a, b, w, t, tone, side) => { T.wood(tone); const d = vnorm(b.map((v, k) => v - a[k])), s = side.map((v) => v * w), n = vnorm(vcross(d, side)).map((v) => v * t), q = (p) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => p.map((v, k) => v + s[k] * i + n[k] * j)); solid(q(a), q(b), []); };
  const turn = (prof, f, sg = S, c = [0, 0, 0]) => { f(); mb.lathe(prof, { seg: sg, cx: c[0], cy: c[1], cz: c[2] }); }, iron = () => { T.iron(); };
  const finish = { earth: () => { F.clay(); mb.ec = 50; }, hide: () => { F.clay(); mb.ec = 130; }, wood: () => T.wood(95), madder: () => paint2(mb, 2), cream: F.cream, bread: () => { F.clay(); mb.ec = 90; }, yellow: () => paint(mb, OCHRE), green: () => paint(mb, 5), white: () => T.tint(248), grey: () => { T.pebble(); }, char: () => T.tint(184) };
  const mouth = (...a) => (low ? turn([[a[3], a[4]], [0, a[4] - 0.04]], F.black, 6, a.slice(0, 3)) : F.mouth(...a));
  const food = [null, finish.yellow, F.rust, finish.green, F.brown];

  // ---- furniture
  const table = (L, tone) => { const h = L / 2, a = L > 5 ? 2.68 : 1.66; box(0, 1.86, -0.52, h, 0.06, 0.5, tone); box(0.02, 1.86, 0.515, h, 0.06, 0.485, tone - 12); for (const x of [-a, a]) { for (const z of [-0.66, 0.66]) box(x, 0.9, z, 0.15, 0.9, 0.15, tone - 6, [1, ...(low ? [0] : [])]); if (!low) { box(x, 0.33, 0, 0.09, 0.09, 0.52, tone - 16); box(x, 1.7, 0, 0.07, 0.1, 0.52, tone - 16, [1]); } } if (!low) for (const z of [-0.66, 0.66]) box(0, 1.7, z, a - 0.15, 0.1, 0.05, tone - 20, [1]);
    if (!lod) { iron(); for (const x of [-1, 1]) for (const z of [-0.85, -0.2, 0.2, 0.85]) box(x * (h - 0.36), 1.925, z, 0.022, 0.006, 0.022, -1); } };
  const seat = (hx, hz, ax, tone) => { box(0, 0.83, 0, hx, 0.075, hz, tone); for (const x of [-ax, ax]) for (const z of [-0.41, 0.41]) box(x, 0.37, z, 0.085, 0.38, 0.085, tone - 8, [1, ...(low ? [0] : [])]); if (lod) return; for (const x of [-ax, ax]) { box(x, 0.22, 0, 0.05, 0.05, 0.33, tone - 14); box(x, 0.68, 0, 0.05, 0.075, 0.33, tone - 14, [1]); } for (const z of [-0.41, 0.41]) box(0, 0.68, z, ax - 0.08, 0.075, 0.05, tone - 12, [1]); iron(); for (const x of [-1, 1]) for (const z of [-0.4, 0.4]) box(x * (hx - 0.18), 0.908, z, 0.018, 0.005, 0.018, -1); };
  const round = () => { turn([[0, 0.76], [0.46, 0.76], [0.49, 0.8], [0.49, 0.88], [0.47, 0.9], [0, 0.9]], finish.wood); for (let i = 0; i < 4; i++) { const a = i * PI / 2 + 0.4, p = [cos(a) * 0.4, 0, sin(a) * 0.4], q = [cos(a) * 0.29, 0.78, sin(a) * 0.29]; T.wood(80); mb.tube([[...p, 0.035], [...q, 0.04]], low ? 3 : 5); if (!lod) { const b = a + PI / 2; mb.tube([[cos(a) * 0.36, 0.3, sin(a) * 0.36, 0.022], [cos(b) * 0.36, 0.3, sin(b) * 0.36, 0.022]], 4); } } };
  // ---- wares
  const cup = (full, f) => { turn([[0, 0], [0.115, 0], [0.125, 0.03], [0.12, 0.25], [0.155, 0.31], [0.135, 0.3], ...(full ? [[0.108, 0.26]] : lod ? [[0.09, 0.2], [0, 0.18]] : [[0.1, 0.24], [0.1, 0.05], [0, 0.04]])], f, lod ? 7 : 12); if (full) turn([[0.115, 0.265], [0, 0.275]], finish.white, lod ? 7 : 12); };
  const goblet = () => { const y = [0, 0.15, 0.22, 0.42, 0.5]; turn([[0, 0], [0.1, 0], [0.105, 0.02], [0.045, 0.08], [0.04, 0.13], [0.105, 0.17], [0.11, 0.22]], finish.madder, lod ? 7 : 12); turn([[0.11, y[2]], [0.125, 0.32], [0.15, y[3]]], F.cream, lod ? 7 : 12); turn([[0.15, y[3]], [0.168, y[4]], [0.15, 0.5], [0.13, 0.44]], finish.madder, lod ? 7 : 12); turn([[0.135, 0.44], [0, 0.445]], finish.white, lod ? 7 : 12); const at = (h) => mix(0.111, 0.15, (h - 0.22) / 0.2); F.lozenges(0, 0, 0, at, 0.25, 0.39, 6, finish.madder, 0.24); };
  const bowl = (r, h, f, c, lift = 0.7, sg = S) => { turn([[0, 0], [r * 0.45, 0], [r * 0.8, h * 0.35], [r * 0.98, h * 0.8], [r, h], [r * 0.93, h], [r * 0.86, h * 0.6]], f, sg); if (c) { turn([[r * 0.9, h * lift], [r * 0.55, h * (lift + 0.16)], [0, h * (lift + 0.2)]], c, sg); } else turn([[r * 0.86, h * 0.6], [0, h * 0.2]], f, sg); };
  const loaf = () => { finish.bread(); mb.lathe([[0, 0], [0.15, 0.01], [0.215, 0.1], [0.19, 0.21], [0.1, 0.27], [0, 0.28]], { seg: lod ? 7 : 12, a0: 0.5, a1: 0.5 + PI * 1.45 }); if (!lod) { const c = (a) => [[0, 0], [0.15, 0.01], [0.215, 0.1], [0.19, 0.21], [0.1, 0.27], [0, 0.28]].map(([r, y]) => [r * cos(a), y, r * sin(a)]); F.cream(); for (const [a, s] of [[0.5, 1], [0.5 + PI * 1.45, -1]]) face(c(a), [sin(a) * s, 0, -cos(a) * s]); } };
  const game = () => { box(0, 0.095, 0, 0.37, 0.095, 0.19, 0); if (lod) return; const tile = (x0, x1, z0, z1, t) => { t ? F.brown() : finish.white(); if (t === 2) finish.grey(); face([[x0, 0.194, z0], [x1, 0.194, z0], [x1, 0.194, z1], [x0, 0.194, z1]], [0, 1, 0]); }; tile(-0.02, 0.33, 0.06, 0.165, 0); tile(-0.02, 0.33, -0.165, -0.06, 2); for (let i = 0; i < 10; i++) tile(-0.33 + i * 0.067, -0.28 + i * 0.067, -0.045, 0.045, i % 2 ? 2 : 1); for (let i = 0; i < 4; i++) for (const s of [-1, 1]) tile(-0.33 + i * 0.076, -0.275 + i * 0.076, min(s * 0.06, s * 0.165), max(s * 0.06, s * 0.165), (i + (s > 0)) % 2 ? 2 : 0); };
  const lay = (SET) => { for (const [k, x, y, z, a, c = 0] of SET) { if (low && k > 4) continue; const at = (f, up) => put(x / 100, y / 100, z / 100, a, f, up);
    if (k === 0) at(() => table(6.03, 205)); else if (k === 1) at(() => table(4.04, 62)); else if (k === 2) at(() => seat(2.22, 0.49, 2.03, 66)); else if (k === 3) at(() => seat(0.755, 0.65, 0.56, 66)); else if (k === 4) at(round);
    else if (k < 7) at(() => cup(k === 5, x % 2 ? finish.earth : F.rust)); else if (k === 7) put(x / 100 - cos(a * DEG) * 0.15, y / 100 + 0.145, z / 100 + sin(a * DEG) * 0.15, 0, () => cup(false, F.rust), [cos(a * DEG), 0.06, -sin(a * DEG)]);
    else if (k === 8) at(goblet); else if (k === 9) at(() => bowl(0.27, 0.2, F.black, food[c])); else if (k === 10) at(() => { turn([[0, 0], [0.2, 0], [0.295, 0.05], [0.27, 0.05], [0.2, 0.02], [0, 0.02]], finish.madder); if (c) turn([[0.215, 0.028], [0.13, 0.07], [0, 0.085]], food[c]); });
    else if (k === 11) at(() => bowl(0.375, 0.25, finish.wood, F.brown)); else if (k === 12) at(loaf); else if (k === 13) at(() => bowl(0.37, 0.14, finish.earth, food[c || 4])); else at(game); } };
  return { F, S, low, put, box, bar, turn, finish, mouth, bowl, lay };
};
function hallGoods(mb, T, lod) {
  const { F, S, low, put, box, bar, turn, finish, mouth, bowl, lay } = hallWares(mb, T, lod), { face, solid } = T; lay(HALL_SET);
  // the cook's table on the roof: the great pot and its lid leant on it, a tagine, a dish, ladles, a knife
  if (!low) { const y = 23.4; put(-12.91, y, 4.77, 0, () => bowl(0.52, 0.36, finish.earth, F.rust, 0.8, lod ? 9 : 20)); put(-12.43, 23.63, 4.45, 0, () => { turn([[0, -0.02], [0.47, -0.03], [0.5, 0], [0.3, 0.05], [0.07, 0.09], [0.06, 0.14], [0, 0.15]], F.rust, lod ? 9 : 20); }, [0.49, 0.8, -0.34]);
    put(-11.51, y, 4.6, 0, () => { bowl(0.37, 0.14, finish.grey, null); turn([[0.33, 0.1], [0.3, 0.17], [0.12, 0.44], [0.08, 0.47], [0.1, 0.53], [0.07, 0.56], [0, 0.56]], F.black); }); put(-12.08, y, 5.36, 0, () => bowl(0.37, 0.14, finish.earth, finish.yellow));
    T.wood(20); mb.tube([[-13.33, 23.68, 4.74, 0.05], [-13.2, 23.66, 4.86, 0.06], [-13.1, 23.76, 5.0, 0.022], [-12.82, 23.9, 5.55, 0.022]], 5); mb.tube([[-10.98, 23.43, 5.69, 0.03], [-11.5, 23.43, 5.24, 0.022], [-11.62, 23.43, 5.14, 0.07], [-11.73, 23.43, 5.05, 0.05]], 5); T.nugget(-13.33, 23.68, 4.74, 0.055, 0.055, 0.055); T.nugget(-10.98, 23.43, 5.69, 0.035, 0.035, 0.035); T.iron(); put(-10.8, 23.42, 4.59, 46.4, () => { box(-0.02, 0, 0, 0.18, 0.008, 0.06, -1); }); }
  // the platter's basket on the annex's shelf
  if (!low) put(24.51, 4.95, 3.98, -65, () => { const v = mb.v, sq = (kx, kz) => { mb.v = (x, y, z, n, m, o, a) => v.call(mb, x * kx, y, z * kz, n / kx, m, o / kz, a); }; sq(1.55, 1); turn([[0, 0], [0.32, 0], [0.45, 0.14], [0.53, 0.38], [0.56, 0.42], [0.53, 0.45], [0.5, 0.42], [0.42, 0.14], [0.3, 0.04], [0, 0.04]], () => T.wood(120), lod ? 9 : 20); mb.v = v; finish.bread(); T.nugget(0.02, 0.33, 0.19, 0.5, 0.15, 0.22); T.nugget(-0.05, 0.32, -0.22, 0.5, 0.15, 0.2); T.nugget(0, 0.2, 0, 0.5, 0.15, 0.24); });
  // the dishes hung on the wall within
  if (!low) for (const [y, z, r] of [[5.4, 8.33, 0.49], [6.41, 8.85, 0.485], [5.43, 7.32, 0.34], [6.43, 7.33, 0.34]]) put(17.23, y, z, 0, () => { turn([[r, 0], [r, 0.04], [r * 0.93, 0.055], [r * 0.7, 0.02], [0, 0.015]], F.rust, lod ? 8 : 18); if (!lod) { F.rust(); orcLoop(mb, Array.from({ length: 8 }, (_, i) => [0.03, 0, 0].map((v, k) => (k === 1 ? 0.02 : k ? r + 0.03 + 0.06 * sin(i / 8 * TAU) : 0.06 * cos(i / 8 * TAU)))), [0, 1, 0], 0.014); } }, [1, 0, 0]);

  // ---- doors: boards on battens, a brace, iron straps on both faces, a pull; from their foot, m: the pull's side
  const door = (m) => { const W = 1.055; if (low) return box(0, 2.8, 0, W, 2.8, 0.03, 120); box(0, 0.33, 0, W, 0.33, 0.03, 26); const U = [-1.055, -0.64, -0.3, 0.05, 0.42, 0.7, 1.055]; for (let i = 0; i < 6; i++) box(m * (U[i] + U[i + 1]) / 2, 3.13, 0.004 * (i % 2), (U[i + 1] - U[i]) / 2 - 0.008, 2.47, 0.026, [150, 118, 135, 160, 112, 142][i], [0]);
    for (const [y, h] of [[1.19, 0.14], [3.49, 0.13], [4.88, 0.13]]) box(0, y, 0.055, W, h, 0.026, 175); bar([-m * 1.02, 1.36, 0.045], [m * 0.92, 3.33, 0.045], 0.02, 0.12, 165, [0, 0, 1]); T.iron(); for (const y of [0.71, 3.85, 4.41]) for (const s of [-1, 1]) box(0, y, s * 0.05 + (s > 0 ? 0.0 : 0.005), W - 0.04, 0.042, 0.025, -1); for (const s of [1, -1]) { const x = m * 0.92, z = (d) => s * d; mb.tube([[x, 1.9, z(0.03), 0.022], [x, 1.93, z(0.13), 0.026], [x, 2.55, z(0.13), 0.026], [x, 2.58, z(0.03), 0.022]], lod ? 4 : 6); } if (!lod) for (const y of [0.74, 3.88, 4.44]) { T.pole([-m * 1.05, y - 0.12, 0.045], [-m * 1.05, y + 0.12, 0.045], 0.035, 0, 0.035, 6); } };
  T.grey(120); box(-13.85, 0.19, 21.35, 2.2, 0.095, 0.2, -1); put(-14.815, 0.285, 21, 0, () => door(1)); put(-12.76, 0.28, 20.97, 0, () => door(-1)); put(-19.58, 21.66, 12.91, 90, () => door(1)); put(-19.58, 21.66, 10.8, 90, () => door(-1));

  // ---- the sign by the front corner: its bracket, the board, its carving on both faces, the rope it hangs by
  { const B = [[-33.12, 8.1], [-32.95, 7.73], [-32.78, 7.67], [-31.94, 7.67], [-31.81, 7.79], [-31.8, 9.09], [-31.4, 9.48], [-30.18, 9.48], [-30.15, 11.43], [-30.8, 11.79], [-32.71, 11.79], [-32.95, 11.66], [-33.07, 11.49], [-33.19, 10.56]], z0 = 0.02, z1 = 0.38, box3 = (x0, x1, y0, y1, a, b, t) => box((x0 + x1) / 2, (y0 + y1) / 2, (a + b) / 2, (x1 - x0) / 2, (y1 - y0) / 2, (b - a) / 2, t);
    box3(-32.19, -29.26, 12.27, 12.57, 0.02, 0.5, 14); box3(-29.68, -29.32, 9.03, 12.27, 0.02, 0.5, 6); box3(-29.93, -29.68, 11.45, 11.95, 0.1, 0.42, 6); box3(-30.2, -29.68, 9.69, 9.99, 0.14, 0.38, 20); box3(-30.2, -29.68, 10.75, 11.06, 0.14, 0.38, 20);
    T.wood(6); for (const [z, s] of [[z0, -1], [z1, 1]]) { const q = (L) => face(L.map((i) => [...B[i], z]), [0, 0, s]); q([0, 1, 2, 3, 4, 5]); q([0, 5, 6, 13]); q([13, 6, 9, 10, 11, 12]); q([6, 7, 8, 9]); } B.forEach((a, i) => { const b = B[(i + 1) % B.length], n = [a[1] - b[1], b[0] - a[0], 0].map((v) => -v), g = [-31.6, 10.2], c = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; face([[...a, z0], [...b, z0], [...b, z1], [...a, z1]], [b[1] - a[1], a[0] - b[0], 0]); });
    if (!low) { T.wood(230); const X = (p) => -30.15 - (p - 358) / 116, Y = (p) => 11.79 - (p - 115) / 86.4, w = 0.021, run = (P) => { for (let i = 0; i + 1 < P.length; i++) { const [a, b] = [P[i], P[i + 1]], d = vnorm([b[0] - a[0], b[1] - a[1], 0]), o = [-d[1] * w, d[0] * w], e = [d[0] * w * 0.6, d[1] * w * 0.6]; for (const [z, s] of [[z0 - 0.007, -1], [z1 + 0.007, 1]]) face([[a[0] - e[0] + o[0], a[1] - e[1] + o[1], z], [b[0] + e[0] + o[0], b[1] + e[1] + o[1], z], [b[0] + e[0] - o[0], b[1] + e[1] - o[1], z], [a[0] - e[0] - o[0], a[1] - e[1] - o[1], z]], [0, 0, s]); } };
      for (const L of HALL_SIGN) run(Array.from({ length: L.length / 2 }, (_, i) => [X(L[i * 2]), Y(L[i * 2 + 1])])); const n = lod ? 6 : 14; for (const [x, y, a, b] of HALL_RINGS) run(Array.from({ length: n + 1 }, (_, i) => [X(x + a * cos(i / n * TAU)), Y(y + b * sin(i / n * TAU))]));
      T.rope([[-31.7, 11.76, 0.2], [-31.62, 12, 0.24], [-31.74, 12.14, 0.2], [-31.68, 12.3, 0.2]], 0.05); T.rope([[-31.7, 11.76, 0.2], [-31.78, 12, 0.16], [-31.64, 12.14, 0.22], [-31.7, 12.3, 0.2]], 0.05); for (const y of [11.98, 12.12]) T.ring([-31.7, y, 0.2], 0.1, 0.035); } }

  // ---- the players' stage in the yard with its steps, the two drums
  { const X = [12.99, 16.42], Z = [-4.4, -1.71]; for (let i = 0; i < 8; i++) { const x = 13.04 + i * 3.3 / 7; box(x, 3.64, -3.06 + 0.03 * (i % 3 - 1), 0.228, 0.055, 1.52, 72 + 26 * h2(i, 5)); } for (const x of X) for (const z of Z) box(x, 2.88, z, 0.13, 0.7, 0.13, 78, [1]);
    if (!low) { for (const z of Z) box(14.7, 3.5, z, 1.6, 0.085, 0.075, 80); for (const x of X) box(x, 3.5, -3.05, 0.07, 0.085, 1.25, 80); if (!lod) for (const z of [-2.56, -3.6]) box(14.7, 3.5, z, 1.6, 0.07, 0.06, 70); for (const z of Z) { bar([13.1, 2.33, z], [14.7, 3.45, z], 0.055, 0.06, 74, [0, 0, 1]); bar([16.3, 2.33, z], [14.7, 3.45, z], 0.055, 0.06, 74, [0, 0, 1]); } for (const x of X) { bar([x, 2.4, -4.3], [x, 3.43, -3.08], 0.055, 0.06, 74, [1, 0, 0]); bar([x, 2.4, -1.81], [x, 3.43, -3.03], 0.055, 0.06, 74, [1, 0, 0]); } }
    for (const [y, z] of [[2.42, -2.96], [2.78, -2.57], [3.15, -2.19], [3.51, -1.8]]) box(12.27, y + 0.05, z, 0.62, 0.055, 0.2, 80 + 8 * (z > -2.3)); if (!low) for (const [y, z] of [[2.6, -2.72], [2.97, -2.34], [3.33, -1.96]]) box(12.27, y, z, 0.49, 0.13, 0.03, 66); for (const x of [11.73, 12.8]) { solid([[x - 0.05, 2.18, -3.1], [x + 0.05, 2.18, -3.1], [x + 0.05, 2.18, -1.64], [x - 0.05, 2.18, -1.64]], [[x - 0.05, 2.4, -3.1], [x + 0.05, 2.4, -3.1], [x + 0.05, 3.5, -1.64], [x - 0.05, 3.5, -1.64]], []); } box(12.27, 2.83, -1.66, 0.5, 0.65, 0.05, 74, [0]); }
  for (const [x, z, R, H, h0] of [[10.65, -1.97, 0.8, 1.53, 0.2], [9.26, -2.35, 0.55, 1.14, 0.17]]) { const n = lod ? 8 : 18, y = 2.2, p = (t) => R * (0.86 + 0.16 * sin(PI * t)); T.wood(108); mb.lathe([[p(h0 / H), h0], [p(0.32), H * 0.32], [p(0.5), H / 2], [p(0.68), H * 0.68], [p(1 - h0 / H), H - h0]], { seg: n, cx: x, cy: y, cz: z }); finish.hide(); const e = R * 0.025; mb.lathe([[R * 0.8, 0], [p(0.03) + e, 0.05], [p(h0 / H) + e, h0], [p(h0 / H), h0 + 0.01]], { seg: n, cx: x, cy: y, cz: z }); mb.lathe([[p(1 - h0 / H), H - h0 - 0.01], [p(1 - h0 / H) + e, H - h0], [p(0.97) + e, H - 0.05], [R * 0.82, H], [0, H]], { seg: n, cx: x, cy: y, cz: z }); if (!lod) for (const y1 of [h0 - 0.03, H - h0 + 0.03]) T.ring([x, y + y1, z], p(y1 / H) + 0.03, 0.02); }

  // the long slack cord of the red awning, by the portal: turns about its post's foot, up to the pole's end
  if (!low) { T.rope([[-9.53, 8.76, -12.74], [-9.94, 8.04, -12.7], [-10.38, 7.69, -12.65], [-10.85, 7.7, -12.61], [-11.35, 8.07, -12.56], [-11.87, 8.8, -12.52], [-12.43, 9.88, -12.47], [-13.01, 11.33, -12.43], [-13.62, 13.14, -12.38], [-14.05, 14.55, -12.35]], 0.05); for (const z of [-12.87, -12.76, -12.65, -12.55]) T.ring([-9.41, 8.81, z], 0.26, 0.05, [0, 0, 1]); T.ring([-14.03, 14.66, -12.38], 0.2, 0.05, [0, 0.58, 0.81]); }
  // ---- crates, buckets, sacks
  for (const [x, z, L, W, H, a, y, t] of [[32.475, 9.37, 1.97, 1.15, 1.17, -56.5, 2.17, 92], [32.88, 12.59, 1.97, 1.15, 1.17, 86, 2.17, 84], [20.84, 19.09, 1.97, 1.15, 1.17, -1.3, 2.17, 88], [21.44, 19, 1.97, 1.15, 1.17, -1.3, 3.34, 96], [23, 18.66, 1.97, 1.15, 1.17, 18.6, 2.17, 84], [0.5, 22.73, 3.19, 1.85, 1.95, 0, -0.06, 88], [0.08, 23.05, 1.97, 1.15, 1.15, -1.5, 1.88, 96], [3.32, 23.33, 1.97, 1.15, 1.17, 153.4, -0.03, 84]]) put(x, y, z, a, () => F.chest(0, 0, L, W, H, 0, 0, t));
  for (const [x, z, y, a, full] of [[17.85, -0.25, 2.17, -50, 1], [-18.08, 23.24, -0.03, 88, 0]]) if (!low) put(x, y, z, a, () => { const n = lod ? 6 : 10, r = (h) => 0.37 + 0.12 * h; for (let i = 0; i < n; i++) { const m = (i + 0.5) / n * TAU, tall = !lod && (i === 0 || i === n / 2), h = tall ? 1.22 : 1.04 - 0.03 * h2(i, 9), w = PI / n * 0.95, q = (e, y0, k) => [m - w, m + w].map((u) => [(r(y0) + k) * cos(u), y0, (r(y0) + k) * sin(u)]), g = (y0) => [...q(0, y0, 0), ...q(0, y0, -0.06).reverse()]; T.wood(74 + 26 * h2(i, 3)); solid(g(0), g(h), [0]); }
    turn([[0.33, 0.12], [0, 0.12]], F.black, n); if (full) turn([[0.42, 0.7], [0, 0.7]], finish.white, n); T.wood(80); const c = cos(TAU / 20), s = sin(TAU / 20); if (!lod) { T.pole([-0.62 * c, 1.1, -0.62 * s], [0.62 * c, 1.1, 0.62 * s], 0.045, 80); for (const h of [0.2, 0.85]) T.ring([0, h, 0], r(h) + 0.02, 0.022); T.rope([[0.5 * c, 1.08, 0.5 * s], [0.62, 0.7, 0.3], [0.52, 0.35, 0.36], [0.35, 0.25, 0.36]], 0.018); } });
  if (!low) { const st = [], N = 13; for (let i = 0; i < N; i++) st.push([(i + 1) / N, [F.brown, F.cream, F.rust, F.cream][i % 4]]); F.cushion(-2.2, 0.5, 22.86, 1.14, 0.8, 0.34, 0.25, 0.22, st); F.cushion(-3.05, 0.72, 22.4, 1.05, 0.72, 0.3, 1.45, -0.55, st.map(([t], i) => [t, st[(i + 2) % N][1]])); }

  // ---- pots: the red one with its painted band, the two mended jars, the two-handled jug and the blue vase on the roof, a broken one
  { const jar = () => { F.clay(); mb.ec = 215; }, sg = lod ? 8 : 22, seg = low ? 6 : sg; const B = [[0, 0], [0.3, 0], [0.4, 0.08], [0.56, 0.27], [0.64, 0.52], [0.63, 0.7], [0.58, 0.96], [0.5, 1.2], [0.43, 1.42], [0.47, 1.47], [0.46, 1.51]], at = F.pot(30.775, 2.19, 19.055, B, [[0.2, F.black], [0.24, F.cream], [0.62, finish.madder], [1.14, F.cream], [1.51, finish.madder]], seg); mouth(30.775, 2.19, 19.055, 0.46, 1.51, 0.41, 1.36, 0.5, 1.1, finish.madder); if (!lod) { F.lozenges(30.775, 2.19, 19.055, at, 0.72, 0.98, 14, finish.madder, 0.3); F.lozenges(30.775, 2.19, 19.055, at, 0.76, 0.94, 7, F.blue, 0.34); F.lozenges(30.775, 2.19, 19.055, at, 1.01, 1.12, 14, F.black, 0.3); }
    const C = [[0, 0], [0.42, 0], [0.55, 0.13], [0.72, 0.5], [0.88, 0.98], [0.98, 1.45], [0.98, 1.72], [0.86, 1.9], [0.82, 1.94], [0.9, 1.99], [0.88, 2.03]]; for (const [x, y, z, k] of [[32.36, 2.2, 18.4, 0], [12.25, 21.48, 15.17, 1]]) { const a = F.pot(x, y, z, C, [[2.03, jar]], seg); mouth(x, y, z, 0.88, 2.03, 0.77, 1.9, 0.86, 1.5, jar); if (!lod) { F.clay(); for (const [u0, u1, h0, h1] of [[0.3, 1.5, 0.35, 1.1], [2.3, 3.2, 0.9, 1.6], [4.1, 5.6, 0.2, 0.8], [5.2, 5.9, 0.95, 1.5]]) { mb.ec = 95; const n = 6, g = (i, h) => { const u = mix(u0, u1, i / n) + k, r = a(h) + 0.005; return mb.v(x + r * cos(u), y + h, z + r * sin(u), cos(u), -0.25, sin(u)); }, up = (i) => h1 - 0.16 * h2(i, 7 + k), dn = (i) => h0 + 0.16 * h2(i, 11 + k); for (let i = 0; i < n; i++) for (let j = 0; j < 3; j++) { const f = (e, t) => g(e, mix(dn(e), up(e), t / 3)); mb.quad(f(i, j), f(i + 1, j), f(i + 1, j + 1), f(i, j + 1)); } } } }
    const D = [[0, 0], [0.1, 0], [0.14, 0.05], [0.25, 0.2], [0.31, 0.36], [0.31, 0.46], [0.26, 0.6], [0.16, 0.7], [0.13, 0.78], [0.13, 0.86], [0.17, 0.92], [0.16, 0.95]], cr = () => T.tint(200); F.pot(-29.56, 21.48, 5.495, D, [[0.12, cr], [0.16, F.brown], [0.2, F.rust], [0.24, F.brown], [0.76, cr], [0.79, F.brown], [0.84, F.rust], [0.87, F.brown], [0.95, cr]], seg); mouth(-29.56, 21.48, 5.495, 0.16, 0.95, 0.1, 0.86, 0.11, 0.75, cr); if (!low) { cr(); for (const s of [1, -1]) [[0.13, 0.86], [0.25, 0.87], [0.28, 0.76], [0.26, 0.6], [0.24, 0.55]].map(([r, h]) => [-29.56 + s * r, 21.48 + h, 5.495]).forEach((p, i, P) => { if (i) { T.pole(P[i - 1], p, 0.028, 240, 0.028, lod ? 4 : 6); } }); }
    const E = [[0, 0], [0.3, 0], [0.42, 0.11], [0.52, 0.26], [0.55, 0.42], [0.53, 0.56], [0.47, 0.71], [0.33, 0.86], [0.22, 1.01], [0.17, 1.18], [0.16, 1.3], [0.2, 1.53], [0.21, 1.68], [0.26, 1.76], [0.26, 1.79]], teal = F.blue, e = F.pot(-29.105, 21.48, 4.575, E, [[0.05, F.brown], [0.62, teal], [0.72, F.black], [0.75, F.cream], [0.9, finish.madder], [1.03, F.cream], [1.32, finish.madder], [1.54, F.black], [1.57, F.cream], [1.67, finish.madder], [1.79, F.black]], low ? 6 : lod ? 8 : 26); mouth(-29.105, 21.48, 4.575, 0.26, 1.79, 0.195, 1.7, 0.165, 1.5, F.black); if (!lod) { const o = [-29.105, 21.48, 4.575]; F.lozenges(...o, e, 0.18, 0.6, 9, F.cream, 0.3); F.lozenges(...o, (h) => e(h) + 0.006, 0.3, 0.58, 9, T.dye(90), 0.2); F.lozenges(...o, e, 0.08, 0.3, 18, F.brown, 0.22); F.lozenges(...o, e, 0.64, 0.7, 18, F.blue, 0.34); F.lozenges(...o, e, 0.92, 1.01, 12, finish.madder, 0.26); F.lozenges(...o, e, 1.2, 1.26, 10, F.cream, 0.2); }
    // the broken pot on its side: its foot at the back, the belly's top knocked in
    if (!low) put(32.03, 2.72, 2.83, 0, () => { const P = [[0, 0], [0.22, 0], [0.4, 0.12], [0.51, 0.32], [0.53, 0.5], [0.48, 0.72], [0.36, 0.92], [0.24, 1.08], [0.19, 1.2], [0.165, 1.32], [0.16, 1.42], [0.18, 1.65], [0.24, 1.78], [0.2, 1.81]], n = lod ? 10 : 24, gone = (i, j) => { const w = abs((j + 0.5) / n - 0.25); return i > 1 && i < 7 && w < [0, 0, 0.07, 0.13, 0.16, 0.13, 0.07][i] + 0.045 * (h2(j, i) - 0.4); }, f = P.map((_, i) => (i === 7 || i === 9 ? F.brown : i === 8 ? F.rust : cr));
      const nor = (i) => { const a = P[max(0, i - 1)], b = P[min(P.length - 1, i + 1)]; return i ? [b[1] - a[1], a[0] - b[0]] : [0, -1]; };
      for (let i = 0; i + 1 < P.length; i++) for (const s of [1, -1]) { (s > 0 ? f[i] : F.brown)(); const V = (k, u) => { const [a, b] = nor(k), q = max(0, P[k][0] - (s > 0 ? 0 : 0.006)); return mb.v(q * cos(u), P[k][1], q * sin(u), s * a * cos(u), s * b, s * a * sin(u)); }; for (let j = 0; j < n; j++) { if (gone(i, j)) continue; const a = j / n * TAU, b = (j + 1) / n * TAU; mb.quad(V(i, a), V(i, b), V(i + 1, b), V(i + 1, a)); } } }, [0.53, -0.19, 0.83]);
    // the three planters' pots by the front
    const Q = [[0, 0], [0.92, 0], [1, 0.1], [1.22, 0.55], [1.49, 1.1], [1.56, 1.4], [1.54, 1.68], [1.42, 1.92], [1.3, 2.08], [1.27, 2.35], [1.37, 2.4], [1.38, 2.47], [1.3, 2.5]]; for (const [x, z] of HALL_PLANTS) { F.pot(x, 0, z, Q, [[1.02, F.brown], [1.22, finish.char], [1.32, F.cream], [1.56, F.rust], [1.6, F.cream], [1.78, F.brown], [2.5, F.cream]], low ? 8 : lod ? 12 : 26); if (!low) turn([[1.3, 2.5], [1.21, 2.43], [1.18, 2.28]], F.cream, lod ? 12 : 26, [x, 0, z]); mb.mat = M.CORE; mb.ea = mb.eb = mb.ec = 0; mb.lathe([low ? [1.3, 2.5] : [1.24, 2.3], [0, 2.36]], { seg: low ? 8 : lod ? 12 : 26, cx: x, cz: z }); } }
}
const HALL_PLANTS = [[-31.89, 2.43], [2.8, -22.2], [15.8, -22.35]];
// what grows in them: broad leaves on long stalks, bending outwards, the young upright in the middle
function meshHallPlant(lod) {
  const mb = new MB(1 << 13), N = lod > 1 ? 11 : lod ? 20 : 36, S = lod > 1 ? 2 : lod ? 3 : 6; mb.mat = M.LEAF + LT.BLADE;
  for (let i = 0; i < N; i++) { const g = i / (N - 1), r = (k) => h2(i, k), a = i * 2.39996 + (r(1) - 0.5) * 0.5, el = (24 + 58 * g + 8 * r(2)) * DEG, stalk = 0.75 + 0.75 * g + 0.4 * r(3), L = 1.25 + 0.75 * r(4), w = 0.24 + 0.12 * r(5), ca = cos(a), sa = sin(a), side = [-sa, 0, ca]; mb.ec = r(6) * 255 | 0;
    let p = [ca * 0.18 * (1 - g), 2.3, sa * 0.18 * (1 - g)], prev = null; const e1 = max(el, 45 * DEG), q = [p[0] + cos(e1) * ca * stalk, p[1] + sin(e1) * stalk, p[2] + cos(e1) * sa * stalk], V = (c, u, h, up, nu, nh, tu, tv) => { mb.ea = round(255 * tu); mb.eb = round(255 * tv); return mb.v(c[0] + side[0] * u + up[0] * h, c[1] + up[1] * h, c[2] + side[2] * u + up[2] * h, side[0] * nu + up[0] * nh, up[1] * nh, side[2] * nu + up[2] * nh, 0.65 + 0.35 * g); };
    { const up = [-sin(e1) * ca, cos(e1), -sin(e1) * sa], k = lod ? 0.045 : 0.026, A = [V(p, -k, 0, up, -0.3, 1, 0.24, 0.8), V(p, k, 0, up, 0.3, 1, 0.38, 0.8)], B = [V(q, -k * 0.7, 0, up, -0.3, 1, 0.24, 0.6), V(q, k * 0.7, 0, up, 0.3, 1, 0.38, 0.6)]; mb.quad(A[0], A[1], B[1], B[0]); } p = q;
    for (let k = 0; k <= S; k++) { const s = k / S, e = e1 - (0.5 + 0.75 * (1 - g)) * s - 0.5 * (1 - g) - 0.25 * r(7), up = [-sin(e) * ca, cos(e), -sin(e) * sa], W = w * (0.1 + 1.02 * pow(sin(PI * min(1, 0.06 + s * 0.94)), 0.55)) * (k === S ? 0.25 : 1); if (k) p = [p[0] + cos(e) * ca * L / S, p[1] + sin(e) * L / S, p[2] + cos(e) * sa * L / S]; const c = [V(p, -W, W * 0.32, up, -0.4, 1, 0.2, 0.82 - 0.64 * s), V(p, 0, 0, up, 0, 1, 0.31, 0.82 - 0.64 * s), V(p, W, W * 0.32, up, 0.4, 1, 0.42, 0.82 - 0.64 * s)]; if (prev) for (let j = 0; j < 2; j++) mb.quad(prev[j], prev[j + 1], c[j + 1], c[j]); prev = c; } }
  mb.ea = mb.eb = mb.ec = 0; return mb.build();
}
function meshHallGoods(lod) { const mb = new MB(1 << 16), T = hallTools(mb, lod); orcRig(mb, T, lod); hallGoods(mb, T, lod); mb.ea = mb.eb = mb.ec = 0; return mb.build(); }
// ---- the hall's grounds in the scene: tables under awnings, the vine arbour, the kitchen garden, the well and the goods behind
// one shaded table: a stone floor (its sides go down into the slope), four posts, a sagging cloth (v: its colour), a table with its benches and what is on it; seen from its middle, the table along z
const HALL_BEER = [[0, 0, 0, 0, 90], [2, -152, 0, 0, 90], [2, 152, 0, 0, 90], [5, -42, 192, -190, 0], [5, 38, 192, -120, 0], [8, -36, 192, 60, 0], [5, 45, 192, 175, 0], [9, 5, 192, -30, 0, 1], [10, -48, 192, -70, 0, 3], [12, 12, 192, 105, 40], [10, 50, 192, 20, 0, 1], [7, -20, 192, 215, 60]];
function meshHallBeer(lod, v, up = 0) { // (up: how high it stands over the walk; steps on that side, -x)
  const mb = new MB(1 << 13), T = hallTools(mb, lod); orcRig(mb, T, lod); const W = hallWares(mb, T, lod), { box } = W, h = 4.2, H = 3.6, low = lod > 1;
  const slab = (x0, x1, z0, z1, y0, y1, skip) => { const q = (y) => [[x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1]]; T.solid(q(y0), q(y1), skip); }; T.grey(70); slab(-h - 0.35, h + 0.35, -h - 0.35, h + 0.35, -1.7, low ? 0 : -0.06, low ? [0] : [0, 1]); if (!low) { T.mud(150); T.face([[-h - 0.35, -0.06, -h - 0.35], [h + 0.35, -0.06, -h - 0.35], [h + 0.35, -0.06, h + 0.35], [-h - 0.35, -0.06, h + 0.35]], [0, 1, 0]); const n = lod ? 3 : 5, s = (2 * h + 0.7) / n; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { T.grey(255 * h2(i * 7 + v, j * 3 + 1) | 0); const a = -h - 0.35 + i * s, b = -h - 0.35 + j * s, g = 0.035; slab(a + g, a + s - g, b + g, b + s - g, -0.06, 0.012 * h2(i, j + 9), [0]); } }
  if (up > 0.25) { const n = ceil(up / 0.2), s = up / n; for (let i = 1; i < n; i++) { T.grey(60 + 50 * (i % 2)); slab(-h - 0.35 - i * 0.36, -h - 0.35 - (i - 1) * 0.36, -1.3, 1.3, -1.7, -s * i, [0]); } }
  const tops = []; for (const [i, sx, sz] of [[0, -1, -1], [1, 1, -1], [2, 1, 1], [3, -1, 1]]) { const y = H + (i % 2 ? 0.55 : -0.1), x = sx * h * 0.95, z = sz * h * 0.95; T.pole([x, -0.05, z], [x * 1.02, y + 0.35, z * 1.02], 0.13, 80 + 30 * h2(i, v), 0.1, low ? 5 : lod ? 6 : 9); tops.push([x * 1.02, y, z * 1.02]); if (!lod) for (const k of [0, 0.075, 0.15]) T.ring([x * 1.02, y + k, z * 1.02], 0.14, 0.032); }
  const [A, B, C, D] = tops, S = (s, t) => { const e = 0.3, a = [0, 1, 2].map((k) => mix(mix(A[k], B[k], s), mix(D[k], C[k], s), t)), w = 1 - 0.13 * (1 - (2 * s - 1) ** 2), u = 1 - 0.13 * (1 - (2 * t - 1) ** 2); return [a[0] * u, a[1] - 0.62 * (4 * s * (1 - s)) * (4 * t * (1 - t)) - 0.05 * e, a[2] * w]; }, base = [T.dye(248), T.dye(146), T.dye(200), T.dye(90)][v % 4], edge = [T.dye(146), T.dye(200), T.dye(168), T.dye(200)][v % 4];
  T.sheet(S, low ? 4 : lod ? 6 : 14, low ? 4 : lod ? 8 : 18, low ? [[1, base]] : [[0.07, base], [0.12, edge], [0.17, base], [0.2, edge], [0.8, base], [0.83, edge], [0.88, base], [0.93, edge], [1, base]], [0, 1, 0]);
  W.lay(HALL_BEER.filter((_, i) => i < 3 || (i + v) % 4)); mb.ea = mb.eb = mb.ec = 0; return mb.build();
}
// the arbour: sixteen posts, beams across, rafters and a lattice on them, the vines' stems up the outer posts; and its leaves, a mesh of cards
const ARBOUR = { X: [-11, -3.7, 3.7, 11], Z: [-10, -3.4, 3.4, 10], y: 4.5 };
function meshHallArbour(lod) {
  const mb = new MB(1 << 13), T = hallTools(mb, lod), { X, Z, y } = ARBOUR; orcRig(mb, T, lod); const { box } = hallWares(mb, T, lod), low = lod > 1;
  X.forEach((x, i) => Z.forEach((z, j) => { const t = 60 + 50 * h2(i, j + 3); box(x, 1.5, z, 0.17, 3, 0.17, t, [0, 1]); if (!lod) { box(x, 0.18, z, 0.26, 0.18, 0.26, t - 20, [0]); for (const s of [-1, 1]) T.pole([x + s * 0.12, 3.5, z], [x + s * 0.85, 4.42, z], 0.06, t + 10, 0.06, 5); } }));
  for (const z of Z) for (const s of low ? [0] : [-1, 1]) box(0, y, z + s * 0.2, 11.7, 0.13, 0.07, 84 + s * 12); const n = low ? 6 : lod ? 10 : 19; for (let i = 0; i < n; i++) box(mix(-11.4, 11.4, i / (n - 1)), y + 0.22, 0, 0.055, 0.09, 10.8, 60 + 60 * h2(i, 4)); if (!lod) for (let i = 0; i < 12; i++) T.pole([-11.6, y + 0.35, mix(-10.4, 10.4, i / 11)], [11.6, y + 0.35, mix(-10.4, 10.4, i / 11)], 0.035, 100, 0.03, 4);
  if (!low) for (const [i, j] of [[0, 0], [1, 0], [2, 0], [3, 0], [0, 3], [1, 3], [2, 3], [3, 3], [0, 1], [3, 1], [0, 2], [3, 2]]) { const P = []; for (let k = 0; k <= (lod ? 4 : 9); k++) { const s = k / (lod ? 4 : 9), a = s * 7.5 + i * 2 + j, r = 0.24 + 0.12 * (1 - s); P.push([X[i] + r * cos(a), s * (y + 0.3) - 0.1, Z[j] + r * sin(a), 0.085 - 0.045 * s]); } T.wood(20); mb.tube(P, lod ? 4 : 6); }
  mb.ea = mb.eb = mb.ec = 0; return mb.build();
}
function meshHallVine(lod) {
  const mb = new MB(1 << 12), n = [820, 330, 120][lod], big = [0.52, 0.85, 1.4][lod], rng = RNG(733), LEAF = M.LEAF + LT.VLEAF; for (let i = 0; i < n; i++) {
    const R = Array.from({ length: 6 }, rng), x = ((i * 0.6180339 + R[0] * 0.1) % 1 - 0.5) * 22.6, z = ((i * 0.7548777 + R[1] * 0.1) % 1 - 0.5) * 21, thin = fbm(x / 5 + 3, z / 5 + 8, 2); if (thin < 0.36) continue; const a = R[2] * TAU, t = 0.1 + 0.3 * R[3], N = vnorm([sin(a) * t, 1, cos(a) * t]), h = big * (0.75 + 0.5 * R[4]), u = vnorm(vcross([cos(R[5] * 6), 0, sin(R[5] * 6)], N)), w = vcross(N, u); mb.mat = LEAF; mb.ec = R[5] * 255 | 0; mb.card([x, ARBOUR.y + 0.4 + 0.3 * R[1], z], u.map((q) => q * h), w.map((q) => q * h), [N[0] * 0.5, 1, N[2] * 0.5], 0.7 + 0.3 * R[3]); }
  const m = [150, 60, 24][lod], k = [0.8, 1.3, 2.1][lod]; for (let i = 0; i < m; i++) { const R = Array.from({ length: 5 }, rng), s = i / m * 4, e = floor(s), f = s - e, [x, z, nx, nz] = e === 0 ? [mix(-11.5, 11.5, f), -10.7, 0, -1] : e === 1 ? [11.6, mix(-10.6, 10.6, f), 1, 0] : e === 2 ? [mix(11.5, -11.5, f), 10.7, 0, 1] : [-11.6, mix(10.6, -10.6, f), -1, 0], hw = 0.5 * k * (0.8 + 0.4 * R[0]), hh = hw * (0.9 + 0.8 * R[1]); mb.mat = M.LEAF + (i % 3 ? LT.TRAIL : LT.VLEAF); mb.ec = R[2] * 255 | 0; mb.card([x + nx * 0.1 * R[3], ARBOUR.y + 0.35 - hh * 0.75, z + nz * 0.1 * R[3]], [-nz * hw, 0, nx * hw], [0, hh, 0], vnorm([nx, 0.4, nz]), 0.7 + 0.3 * R[4]); }
  mb.ea = mb.eb = mb.ec = 0; return mb.build();
}
// a bed's crop, 10.2 x 8.2 m in rows: 0 barley, 1 broad-leaved greens, 2 leeks and onions
function meshHallCrop(kind, lod) {
  const mb = new MB(1 << 13), J = [8, 7, 9][kind], K = [[26, 13, 7], [17, 10, 6], [26, 13, 7]][kind][lod], k0 = [1, 1.6, 2.6][lod]; mb.mat = M.LEAF + LT.BLADE;
  const blade = (p, a, el, bend, L, w, S) => { const ca = cos(a), sa = sin(a), side = [-sa, 0, ca]; let prev = null; for (let i = 0; i <= S; i++) { const s = i / S, e = el - bend * s * s, W = w * (kind === 1 ? sin(PI * min(1, 0.12 + s * 0.86)) : 1 - s * 0.9), up = [-sin(e) * ca, cos(e), -sin(e) * sa]; if (i) p = [p[0] + cos(e) * ca * L / S, p[1] + sin(e) * L / S, p[2] + cos(e) * sa * L / S]; const V = (u) => { mb.ea = u < 0 ? 51 : 107; mb.eb = round(255 * (0.82 - 0.64 * s)); return mb.v(p[0] + side[0] * u, p[1], p[2] + side[2] * u, up[0] * 0.6, 1, up[2] * 0.6, 0.55 + 0.45 * s); }, c = [V(-W), V(W)]; if (prev) mb.quad(prev[0], prev[1], c[1], c[0]); prev = c; } };
  for (let j = 0; j < J; j++) for (let i = 0; i < K; i++) { const r = (n) => h2(i * 31 + j * 7 + kind * 101, n), x = mix(-5, 5, (i + 0.5 + 0.4 * (r(1) - 0.5)) / K), z = mix(-3.9, 3.9, (j + 0.5) / J) + 0.16 * (r(2) - 0.5), n = lod > 1 ? 3 : [5, 5, 4][kind]; mb.ec = r(3) * 255 | 0; for (let q = 0; q < n; q++) { const a = (q + r(4)) / n * TAU; if (kind === 0) blade([x, 0.1, z], a, (64 + 20 * r(q + 5)) * DEG, 0.5, 0.85 + 0.3 * r(q + 9), 0.035 * k0 * (lod ? 1.6 : 1.3), lod ? 1 : 2); else if (kind === 1) blade([x, 0.1, z], a, (30 + 26 * r(q + 5)) * DEG, 0.6, 0.48 + 0.16 * r(q + 9), 0.14 * k0 ** 0.6 * (lod ? 1.15 : 1), lod ? 2 : 3); else blade([x, 0.1, z], a, (62 + 24 * r(q + 5)) * DEG, 0.35, 0.62 + 0.25 * r(q + 9), 0.045 * k0, lod ? 1 : 2); } }
  mb.ea = mb.eb = mb.ec = 0; return mb.build();
}
const HALL_BEDS = [0, 1, 2, 3].flatMap((i) => [0, 1].map((j) => [-8.9 + i * 13, 39.5 + j * 11, (i + j) % 2 ? 0 : i > 1 ? 2 : 1])); // (from the house's middle: x, z, crop)
// behind the house: the beds' mudbrick edges and soil, the well, jars, chests and sacks along the wall, two carts
function meshHallWorks(lod) {
  const mb = new MB(1 << 15), T = hallTools(mb, lod); orcRig(mb, T, lod); const W = hallWares(mb, T, lod), { F, box, put, turn, finish, mouth } = W, low = lod > 1, sg = low ? 6 : lod ? 9 : 18;
  HALL_BEDS.forEach(([x, z], k) => { for (const [a, b, c, d] of [[0, -4.35, 5.6, 0.2], [0, 4.35, 5.6, 0.2], [-5.4, 0, 0.2, 4.15], [5.4, 0, 0.2, 4.15]]) { T.mud(150 + 60 * h2(k, round(a + b + 20))); box(x + a, 0, z + b, c, 0.24, d, -1, [0]); } T.tint(118); T.face([[x - 5.3, 0.13, z - 4.2], [x + 5.3, 0.13, z - 4.2], [x + 5.3, 0.13, z + 4.2], [x - 5.3, 0.13, z + 4.2]], [0, 1, 0]); });
  // the well: a ring of stones, its water, two posts with a beam, the rope and a bucket
  { const [x, z] = [-28.4, 34], n = lod ? 9 : 16; T.grey(60); mb.lathe([[1.75, -0.4], [1.72, 0.85], [1.8, 0.88], [1.8, 1.05], [1.2, 1.05], [1.2, 0.88], [1.24, 0.85], [1.24, 0.2]], { seg: low ? 8 : 20, cx: x, cz: z }); if (!low) for (let i = 0; i < n; i++) for (let j = 0; j < 3; j++) { const a = (i + (j % 2) / 2) / n * TAU, w = PI / n * 0.93, g = (u, y) => { const r = 1.775 - 0.012 * j; return [x + r * cos(u), y, z + r * sin(u)]; }; T.grey(255 * h2(i, j + 5) | 0); T.face([g(a - w, 0.02 + j * 0.28), g(a + w, 0.02 + j * 0.28), g(a + w, 0.27 + j * 0.28), g(a - w, 0.27 + j * 0.28)], [cos(a), 0, sin(a)]); } F.black(); mb.lathe([[1.24, 0.3], [0, 0.3]], { seg: low ? 8 : 20, cx: x, cz: z });
    for (const s of [-1, 1]) T.pole([x + s * 1.5, -0.1, z], [x + s * 1.42, 3.5, z], 0.12, 80, 0.1); T.pole([x - 1.9, 3.35, z], [x + 1.9, 3.35, z], 0.09, 95); if (!low) { T.pole([x - 0.3, 3.35, z], [x + 0.3, 3.35, z], 0.17, 60); T.rope([[x + 0.16, 3.35, z], [x + 0.16, 2, z]], 0.022); turn([[0, 0], [0.17, 0], [0.24, 0.4], [0.21, 0.4], [0.15, 0.06], [0, 0.06]], finish.wood, sg, [x + 0.16, 1.55, z]); T.ring([x + 0.16, 1.98, z], 0.1, 0.02, [1, 0, 0]); } }
  const C = [[0, 0], [0.42, 0], [0.55, 0.13], [0.72, 0.5], [0.88, 0.98], [0.98, 1.45], [0.98, 1.72], [0.86, 1.9], [0.82, 1.94], [0.9, 1.99], [0.88, 2.03]], A = [[0, 0], [0.12, 0], [0.3, 0.25], [0.44, 0.7], [0.46, 1.05], [0.36, 1.35], [0.17, 1.55], [0.15, 1.75], [0.2, 1.82]], jar = (P, x, z, k, f, g) => { const Q = P.map(([r, y]) => [r * k, y * k]), e = Q[Q.length - 1]; F.pot(x, 0, z, Q, [[e[1] * 0.62, f], [e[1] * 0.72, g], [e[1], f]], sg); mouth(x, 0, z, e[0], e[1], e[0] * 0.86, e[1] - 0.08, e[0] * 0.9, e[1] - 0.3, f); }, tone = (t) => () => { F.clay(); mb.ec = t; };
  const row = [[-9.3, 26.2, 0, 0.62], [-7.6, 25.9, 1, 0.95], [-6.6, 26.3, 1, 0.8], [6.4, 25.8, 0, 0.75], [8.1, 26.2, 1, 1], [9.2, 25.7, 1, 0.88], [10.4, 26.1, 0, 0.55], [15.6, 25.9, 1, 1], [16.7, 26.2, 0, 0.7], [18.4, 25.7, 1, 0.92], [24.6, 25.8, 0, 0.8], [26.5, 26.1, 1, 0.95], [27.6, 25.7, 1, 0.82], [29.2, 26, 0, 0.6]]; row.forEach(([x, z, k, s], i) => { const f = [tone(215), F.rust, tone(150), F.cream][i % 4]; jar(k ? A : C, x, z, s, f, i % 2 ? F.brown : f); });
  for (const [x, z, L, a, y, t] of [[12.9, 25.8, 1.9, 4, 0, 90], [13, 25.75, 1.5, -9, 1.12, 104], [21.4, 25.9, 2.1, -3, 0, 82]]) put(x, y, z, a, () => F.chest(0, 0, L, 1.15, 1.12, 0, 0, t)); if (!low) { const st = Array.from({ length: 9 }, (_, i) => [(i + 1) / 9, [F.cream, F.brown, F.cream, F.rust][i % 4]]); F.cushion(23.1, 0.36, 25.9, 0.85, 0.6, 0.36, 0.3, 0.1, st); F.cushion(-11.2, 0.36, 26.3, 0.85, 0.62, 0.36, 1.2, 0.1, [[1, F.cream]]); }
  mb.ea = mb.eb = mb.ec = 0; mb.add(meshWork('cart', lod, { hand: false, load: 'bricks' }, 5), -35.9, 0, 39.2, 1.2); mb.add(meshWork('cart', lod, { hand: true, load: 'sand' }, 9), -31.6, 0, 40.4, 2.5);
  mb.ea = mb.eb = mb.ec = 0; return mb.build();
}
// ======== the fruit dealer's house, over the lane from the drinking hall (redrawn from measures; its own frame: the market side to -z, the great door to +x, the terrace to -x, floor of the land at 0) ========
// the leaning ends of the body at y, its upright sides, the walls' thickness; the parapet's outline along the sides [x, y]
const FRUIT = { z0: -5.83, z1: 6.86, t: 0.74, roof: 20.1, brow: 20.17, xw: (y) => (y < 20.17 ? -4.21 + 0.1602 * y : mix(-0.98, -0.6, (y - 20.17) / 1.58)), xe: (y) => (y < 20.17 ? 11.61 - 0.0449 * y : mix(10.704, 10.1, (y - 20.17) / 1.23)) };
const FRUIT_TOP = [[-0.98, 20.17], [-0.6, 21.75], [2.5, 21.75], [2.95, 21.64], [3.4, 21.33], [4.55, 20.4], [4.95, 20.22], [5.3, 20.17], [7.5, 20.17], [7.85, 20.27], [8.2, 20.56], [8.6, 21.08], [8.9, 21.31], [9.3, 21.4], [10.1, 21.4], [10.704, 20.17]];
const FADED = 175; // ea on PLASTER with eb SPHINX_STONE: blue limewash, worn away to the mud; the more the higher its ec
// flat stones before the doors: their top, outline
const FRUIT_STEPS = [[0.17, [[-10.54, 0.27], [-10.58, 0.42], [-11.84, 1.29], [-12.02, 1.26], [-12.41, 0.54], [-12.32, -0.06], [-12.02, -0.43], [-11.46, -0.46], [-10.78, -0.19]]], [0.07, [[-7.36, 1.6], [-7.51, 1.92], [-8.2, 2.49], [-8.42, 2.3], [-8.43, 2.15], [-7.82, 1.08], [-7.51, 1.17]]], [0.14, [[-3.5, 0.78], [-4.62, 1.53], [-5.06, 1.45], [-6.12, 0.4], [-6.13, 0.31], [-5.24, -0.58], [-4.97, -0.62], [-3.64, 0.43]]], [0.06, [[-4.78, 2.94], [-4.85, 3.15], [-5.41, 3.44], [-5.72, 3.42], [-5.84, 2.73], [-5.03, 2.39]]],
  [0.14, [[13.64, -1.23], [13.52, -0.79], [13.44, -0.76], [12.13, -0.83], [12.04, -0.95], [11.88, -2.86], [11.99, -2.98], [12.74, -2.96], [13.49, -2.56]]], [0.17, [[15.86, -2.21], [15.51, -1.29], [14.88, -1], [14.64, -1.02], [14.06, -1.7], [13.98, -2.32], [14.16, -2.6], [15.1, -2.59]]], [0.07, [[16.13, -1.01], [16, -0.66], [15.62, -0.46], [14.8, -0.42], [14.75, -0.73], [15.92, -1.34]]], [0.14, [[17.6, -3.07], [17.02, -2.19], [16.76, -1.95], [15.13, -2.75], [14.93, -3.08], [15.64, -3.86], [16.13, -4.07], [17.52, -3.23]]], [0.06, [[18.79, -2.02], [18.5, -1.46], [18.23, -1.3], [17.74, -1.8], [18.21, -2.53], [18.73, -2.22]]]];
// where the plaster has come away, down to the bricks [side, middle u, y, half sizes, its low and high ends: 0 ragged, 1 the wall's corner, or an opening's edge]
const FRUIT_TORN = [[0, -1.6, 15.2, 0.75, 1, 1, 0], [3, -5.8, 15.2, 0.5, 1, 1, 0], [2, -1.6, 15.25, 0.7, 1.1, 1, 0], [3, 6.8, 15.25, 0.55, 1.1, 0, 1], [1, -5.8, 11.67, 0.42, 0.87, 1, 0], [0, 11.09, 11.67, 0.4, 0.87, 0, 1], [0, 0.1, 21.32, 0.6, 0.34, 0, 0], [0, 1.4, 16.34, 0.45, 0.13, 0, 0], [0, 7.5, 10.25, 0.9, 0.17, 0, 0], [2, 5.1, 14.3, 0.5, 0.65, 0, 5.1], [2, 6.9, 10.97, 1.4, 0.15, 0, 0], [1, -2.2, 16.43, 1.2, 0.21, 0, 0], [1, 3.6, 16.39, 0.8, 0.17, 0, 0], [1, -0.2, 14.43, 0.8, 0.13, 0, 0], [1, -0.4, 6.29, 0.7, 0.12, 0, 0], [3, -3.55, 13.7, 0.55, 0.95, 0, -3.55], [3, -1.1, 14.72, 0.5, 0.54, -1.1, 0]];
const fruitTools = (mb, lod) => {
  const T = hallTools(mb, lod), { face } = T, { z0, z1, xw, xe } = FRUIT, out0 = (k) => T.out(k);
  T.blue = (t) => { mb.mat = M.PLASTER; mb.eb = SPHINX_STONE; mb.ea = FADED; mb.ec = t; };
  T.bar = (a, b, c, d, e, f, skip = []) => T.solid([[a, c, e], [b, c, e], [b, c, f], [a, c, f]], [[a, d, e], [b, d, e], [b, d, f], [a, d, f]], skip);
  // the body's sides, 0 front, 1 the great door's, 2 back, 3 the terrace's: the point at u along, y, d in from the face; its ends at y; its normal
  T.at = (k, u, y, d = 0) => (k === 0 ? [u, y, z0 + d] : k === 2 ? [u, y, z1 - d] : k === 1 ? [xe(y) - d, y, u] : [xw(y) + d, y, u]); T.ends = (k, y) => (k % 2 ? [z0, z1] : [xw(y), xe(y)]); T.out = (k) => [[0, 0, -1], [0.999, 0.045, 0], [0, 0, 1], [-0.987, 0.158, 0]][k];
  // a timber on a side: from u0 to u1, y0 to y1, standing e out and running a little in
  T.beam = (k, u0, u1, y0, y1, e, tone, i = 0.05) => { T.wood(tone); const q = (d) => [T.at(k, u0, y0, d), T.at(k, u1, y0, d), T.at(k, u1, y1, d), T.at(k, u0, y1, d)]; T.solid(q(i), q(-e), [0]); };
  // an opening's sides, w deep, and the dark at its end
  T.hole = (k, u0, u1, y0, y1, w = FRUIT.t) => { T.plaster(235); T.reveal([[u0, y0], [u0, y1], [u1, y1], [u1, y0]], (u, y, d) => T.at(k, u, y, d), 0, w); T.dark(); face([T.at(k, u0, y0, w), T.at(k, u1, y0, w), T.at(k, u1, y1, w), T.at(k, u0, y1, w)], T.out(k)); };
  // a grating of crossed laths in a frame, P(u, y, d) its plane
  T.grate = (P, n, u0, u1, y0, y1, s = 0.92, w = 0.12) => { const h = y1 - y0; for (const g of [1, -1]) for (let c = u0 - (g > 0 ? h : 0) + 0.3; c < u1 + (g > 0 ? 0 : h); c += s) { const f = (y) => c + g * (y - y0), Y = [u0, u1].map((u) => y0 + (u - c) * g).sort((a, b) => a - b), a = max(y0, Y[0]), b = min(y1, Y[1]); if (b - a < 0.12) continue; T.wood(80 + 40 * h2(round(c * 9), g + 4)); const d = g > 0 ? 0.03 : -0.01; face([P(f(a) - w, a, d), P(f(a) + w, a, d), P(f(b) + w, b, d), P(f(b) - w, b, d)], n); } };
  // plaster fallen from the bricks: holes with ragged edges, cut out of the walls; each the ends of the hole at y
  const D = 0.14; T.torn = lod > 1 ? [] : FRUIT_TORN.map(([k, u, y, a, b, l, h], s) => { const n = max(lod ? 2 : 3, round(b * (lod ? 3 : 7))), R = [0, 1].map((e) => Array.from({ length: n + 1 }, (_, j) => { const v = j / n * 2 - 1; return a * max(0.16, sqrt(1 - v * v)) * (0.7 + 0.6 * h2(j + 3 + e * 40, s * 7 + 3)); })), at = (e, y1) => { const q = clamp((y1 - y + b) / (2 * b), 0, 1) * n, i = min(n - 1, floor(q)), m = l === 1 || h === 1 ? T.ends(k, y1)[l === 1 ? 0 : 1] : u; return m + (e ? 1 : -1) * mix(R[e][i], R[e][i + 1], q - i); }; return { k, y0: y - b, y1: y + b, n, l, h, s, lo: (v) => (l === 1 ? -1e9 : l || at(0, v)), hi: (v) => (h === 1 ? 1e9 : h || at(1, v)) }; });
  T.levels = (k, a, b) => T.torn.filter((p) => p.k === k && p.y0 > a && p.y1 < b).flatMap((p) => Array.from({ length: p.n + 1 }, (_, i) => mix(p.y0, p.y1, i / p.n)));
  T.cut = (k, y, R) => { for (const p of T.torn) if (p.k === k && y > p.y0 && y < p.y1) R = R.flatMap(([a, b]) => { const c = p.lo(y), d = p.hi(y); return min(b, d) - max(a, c) < 1e-4 ? [[a, b]] : [[a, c], [d, b]].filter((q) => q[1] - q[0] > 1e-4); }); return R; };
  // what shows in them: the broken edge of the plaster, the mortar, the bricks a little proud of it
  T.bricks = () => { for (const p of T.torn) { const { k, n } = p, N = out0(k), E = (y) => T.ends(k, y), lo = (y, d = 0) => (p.l === 1 ? E(y)[0] + d : p.lo(y)), hi = (y, d = 0) => (p.h === 1 ? E(y)[1] - d : p.hi(y)), P = (u, y, d) => T.at(k, u, y, d), U = k % 2 ? [0, 0, 1] : [1, 0, 0], in0 = p.l ? 0 : 0.035, in1 = p.h ? 0 : 0.035;
    for (let i = 0; i < n; i++) { const a = mix(p.y0, p.y1, i / n), b = mix(p.y0, p.y1, (i + 1) / n); T.wood(20); face([P(lo(a, D) + in0, a, D), P(hi(a, D) - in1, a, D), P(hi(b, D) - in1, b, D), P(lo(b, D) + in0, b, D)], N); T.plaster(225); if (!p.l) face([P(lo(a), a, 0), P(lo(b), b, 0), P(lo(b) + in0, b, D), P(lo(a) + in0, a, D)], U); if (!p.h) face([P(hi(a), a, 0), P(hi(b), b, 0), P(hi(b) - in1, b, D), P(hi(a) - in1, a, D)], U.map((v) => -v)); }
    for (const [y, s] of [[p.y0, 1], [p.y1, -1]]) face([P(lo(y), y, 0), P(hi(y), y, 0), P(hi(y, D) - in1, y, D), P(lo(y, D) + in0, y, D)], [0, s, 0]);
    const rh = lod ? 0.5 : 0.25, bw = lod ? 1.1 : 0.55, m = max(1, round((p.y1 - p.y0) / rh)), h = (p.y1 - p.y0) / m, g = 0.03, d = D - 0.035; for (let j = 0; j < m; j++) { const a = p.y0 + j * h + g / 2, b = a + h - g, a0 = max(lo(a, d) + in0, lo(b, d) + in0), a1 = min(hi(a, d) - in1, hi(b, d) - in1); for (let i = floor(a0 / bw) - 1; i * bw < a1; i++) { const o = (i + (j % 2) / 2) * bw, u = max(a0, o + g / 2), v = min(a1, o + bw - g / 2); if (v - u < 0.05) continue; T.mud(5 + 100 * h2(i * 3 + j + 60, p.s + 7)); if (lod) face([P(u, a, d), P(v, a, d), P(v, b, d), P(u, b, d)], N); else T.solid([P(u, a, D), P(v, a, D), P(v, b, D), P(u, b, D)], [P(u, a, d), P(v, a, d), P(v, b, d), P(u, b, d)], [0]); } } } };
  return T;
};
function fruitBody(mb, T, lod) {
  const { face, at, out, wall, bar, beam } = T, { z0, z1, t, roof, brow, xw, xe } = FRUIT, low = lod > 1, NZ = [-2.63, 3.92, 9.13], NX = -2;
  // the walls: side by side, round their openings [u0, u1, y0, y1]
  const H = [[[0.44, 2.0, 14.08, 16.14], [6.52, 9.12, 12.58, 16.12]], [[-4.2, 0.35, 0, 5.95], [2.75, 4.35, 3.95, 5.87], [-3.33, 4.45, 14.58, 16.2]], [[5.1, 8.55, 12.36, 16.2]], [[NZ[0], NZ[1], 0, NZ[2]], [-3.55, -1.1, 10.14, 15.3, 1.2]]];
  H.forEach((L, k) => { T.plaster(); const Y = [...new Set([0, ...L.flatMap((h) => [h[2], h[3]]), ...T.levels(k, 0, brow), brow])].sort((a, b) => a - b); wall(Y, (y) => { let R = [T.ends(k, y)]; for (const h of L) if (y > h[2] && y < h[3]) R = R.flatMap(([p, q]) => (h[0] > p && h[1] < q ? [[p, h[0]], [h[1], q]] : [[p, q]])); return T.cut(k, y, R); }, (u, y) => [at(k, u, y), out(k)]); L.forEach((h, i) => { if (k !== 3 || i) T.hole(k, ...h); }); });
  // the recess under the terrace, with its own door and grating
  { T.plaster(); const P = (u, y, d = 0) => [NX + d, y, u], D = [-0.36, 2.08, 0, 4.87], G = [-0.6, 2.33, 5.79, 7.25]; for (const [z, n] of [[NZ[0], 1], [NZ[1], -1]]) face([[xw(0), 0, z], [NX, 0, z], [NX, NZ[2], z], [xw(NZ[2]), NZ[2], z]], [0, 0, n]); face([[xw(NZ[2]), NZ[2], NZ[0]], [NX, NZ[2], NZ[0]], [NX, NZ[2], NZ[1]], [xw(NZ[2]), NZ[2], NZ[1]]], [0, -1, 0]);
    wall([0, D[3], G[2], G[3], NZ[2]], (y) => { const h = y < D[3] ? D : y > G[2] && y < G[3] ? G : null; return h ? [[NZ[0], h[0]], [h[1], NZ[1]]] : [[NZ[0], NZ[1]]]; }, (u, y) => [P(u, y), [-1, 0, 0]]);
    for (const h of [D, G]) { T.plaster(235); T.reveal([[h[0], h[2]], [h[0], h[3]], [h[1], h[3]], [h[1], h[2]]], P, 0, t); T.dark(); face([P(h[0], h[2], t), P(h[1], h[2], t), P(h[1], h[3], t), P(h[0], h[3], t)], [-1, 0, 0]); }
    // its frame of heavy posts, the lintel over them, the lighter frame within
    T.wood(95); bar(-3.15, NX, 0, 4.87, -0.73, -0.36, [3]); T.wood(80); bar(-3.13, NX, 0, 4.87, 2.08, 2.44, [3]); T.wood(105); bar(-3.15, NX, 4.87, 5.25, -0.81, 2.55); T.wood(70); bar(-2.95, -2.77, 0.18, 4.87, -0.36, -0.2); bar(-2.95, -2.77, 0.18, 4.87, 1.92, 2.08); bar(-2.95, -2.77, 4.68, 4.87, -0.2, 1.92); bar(-2.95, -2.77, 0, 0.18, -0.36, 2.08);
    T.grate((u, y, d) => [NX + 0.18 - d, y, u], [-1, 0, 0], -0.54, 2.27, 5.85, 7.19); for (const [a, b, c, d] of [[-0.7, 2.43, 7.2, 7.35], [-0.7, 2.43, 5.69, 5.85], [-0.7, -0.54, 5.85, 7.2], [2.27, 2.43, 5.85, 7.2]]) { T.wood(90); bar(NX - 0.05, NX + 0.3, c, d, a, b, []); } }
  T.plaster(); wall([brow, ...T.levels(0, brow, 21.75), 21.75], (y) => T.cut(0, y, [[xw(y), 2.5]]), (u, y) => [at(0, u, y), out(0)]); T.bricks();
  // the parapet: outside, inside, and over its thickness; its lower ends
  { const F = FRUIT_TOP, n = F.length, r0 = [xw(roof) + t, xe(roof) - t], In = F.map(([x, y], i) => [i < 2 ? (i ? 0.12 : r0[0]) : i > n - 3 ? (i === n - 1 ? r0[1] : 9.38) : clamp(x, 0.12, 9.38), i && i < n - 1 ? y : roof]);
    for (const [z, zi, s] of [[z0, z0 + t, -1], [z1, z1 - t, 1]]) { for (let i = 0; i + 1 < n; i++) { const [a, b] = [F[i], F[i + 1]], [c, d] = [In[i], In[i + 1]], q = (p, h) => [p[0], h, z]; T.plaster(); if (b[0] - a[0] > 0.01 && (s > 0 || i > 1)) face([q(a, brow), q(b, brow), q(b, b[1]), q(a, a[1])], [0, 0, s]); T.plaster(230); if (d[0] - c[0] > 0.01) face([[c[0], roof, zi], [d[0], roof, zi], [d[0], max(d[1], roof), zi], [c[0], max(c[1], roof), zi]], [0, 0, -s]); if (i && i < n - 2) face([[a[0], a[1], z], [b[0], b[1], z], [b[0], b[1], zi], [a[0], a[1], zi]], [a[1] - b[1], b[0] - a[0], 0]); } }
    for (const [a, b, c, d, y, s] of [[-0.98, -0.6, r0[0], 0.12, 21.75, -1], [10.704, 10.1, r0[1], 9.38, 21.4, 1]]) { const za = z0 + t, zb = z1 - t; T.plaster(); face([[a, brow, z0], [a, brow, z1], [b, y, z1], [b, y, z0]], [s, s < 0 ? 0.24 : 0.49, 0]); T.plaster(230); face([[c, roof, za], [c, roof, zb], [d, y, zb], [d, y, za]], [-s, s < 0 ? -0.2 : -0.4, 0]); face([[b, y, za], [b, y, zb], [d, y, zb], [d, y, za]], [0, 1, 0]); }
    // the roof's floor round its hatch, the hatch, and its cover laid beside it
    const [hx0, hx1, hz0, hz1] = [5.88, 8.83, 2.87, 5.77], za = z0 + t, zb = z1 - t; T.mud(238); for (const [a, b, c, d] of [[r0[0], r0[1], za, hz0], [r0[0], r0[1], hz1, zb], [r0[0], hx0, hz0, hz1], [hx1, r0[1], hz0, hz1]]) face([[a, roof, c], [b, roof, c], [b, roof, d], [a, roof, d]], [0, 1, 0]); T.mud(180); T.reveal([[hx0, hz0], [hx1, hz0], [hx1, hz1], [hx0, hz1]], (u, v, d) => [u, roof - d, v], 0, 0.73); T.dark(); face([[hx0, roof - 0.73, hz0], [hx1, roof - 0.73, hz0], [hx1, roof - 0.73, hz1], [hx0, roof - 0.73, hz1]], [0, 1, 0]);
    const co = cos(0.35), si = sin(0.35), L = (u0, u1, y0, y1, v0, v1) => { const q = (y) => [[u0, v0], [u1, v0], [u1, v1], [u0, v1]].map(([u, v]) => [3.68 + u * co - v * si, y, 3.72 + u * si + v * co]); T.solid(q(y0), q(y1), [0]); }; if (low) { T.wood(90); L(-1.4, 1.4, roof, roof + 0.14, -1.4, 1.4); } else { for (let i = 0; i < 6; i++) { T.wood(70 + 60 * h2(i, 8)); const a = -1.38 + i * 0.465; L(a, a + 0.42, roof, roof + 0.09, -1.4 + 0.12 * h2(i, 3), 1.4 - 0.12 * h2(i, 4)); } for (const v of [-0.98, 0.98]) { T.wood(105); L(-1.55, 1.55, roof + 0.09, roof + 0.18, v - 0.2, v + 0.2); } }
    // a rail of crossed sticks inside the two end parapets
    if (!low) for (const [x, y1] of [[0.2, 21.3], [9.28, 21.28]]) { for (const y of [20.4, y1]) T.pole([x, y, za], [x, y, zb], 0.06, 85, 0.06, 5); const Z = [-4.75, -3.8, -2.77, -1.83, -0.87, 0.07, 0.95, 1.92, 2.88, 3.83, 4.8, 5.75]; Z.forEach((z, i) => { T.pole([x, roof, z], [x, y1 + 0.12, z], 0.055, 70 + 30 * h2(i, 5), 0.05, 4); if (Z[i + 1] && !lod) for (const [p, q] of i % 2 ? [[20.42, y1 - 0.02]] : [[y1 - 0.02, 20.42]]) T.pole([x + 0.03, p, z], [x + 0.03, q, Z[i + 1]], 0.035, 95, 0.035, 4); }); } }
  // bundles of reeds up the four corners
  if (!low) for (const [k, z] of [[0, z0], [1, z1]]) for (const x of [xw, xe]) { const s = x === xw ? 1 : -1; const Y = x === xw ? [2.7, k ? 14.15 : 14.2, k ? 16.35 : 16.2, 20.1] : k ? [2.7, 20.1] : [2.7, 10.8, 12.54, 20.1]; for (let i = 0; i < Y.length; i += 2) T.pole([x(Y[i]) + s * 0.05, Y[i], z + (k ? -0.05 : 0.05)], [x(Y[i + 1]) + s * 0.05, Y[i + 1], z + (k ? -0.05 : 0.05)], 0.1, 150, 0.095, lod ? 5 : 7); }
  // timbers let into the walls, and the beams' ends under the parapet
  for (const [y0, y1, a, b] of [[10.45, 10.8, -2.12, 11.33], [18.4, 18.75, -1, 10.91]]) { beam(0, a, b, y0, y1, 0.18, 100); beam(2, a + 0.1, b, y0, y1, 0.17, 92); T.wood(84); { const q = (d) => [[z0 - 0.15, y0 + 0.02], [z1 + 0.15, y0 + 0.02], [z1 + 0.15, y1 - 0.02], [z0 - 0.15, y1 - 0.02]].map(([u, y]) => [xe((y0 + y1) / 2) + d, y, u]); T.solid(q(-0.05), q(0.17), [0]); } }
  beam(0, 5.08, 10.94, 16.15, 16.46, 0.17, 110); beam(0, 5.85, 9.77, 11.83, 12.605, 0.21, 120);
  for (const [k, U, e] of [[0, [0.35, 1.41, 2.74, 3.97, 5.21, 6.42, 7.65, 8.96, 10.08], 0.33], [2, [0.35, 1.41, 2.74, 3.97, 5.21, 6.42, 7.65, 8.96, 10.08], 0.51], [1, [-4.34, -3.22, -1.9, -0.67, 0.53, 1.77, 3, 4.34, 5.38], 0.51]]) U.forEach((u, i) => { const Q = (low ? [[-0.29, 18.87], [0.29, 18.87], [0.29, 19.4], [-0.29, 19.4]] : [[-0.29, 18.87], [0.29, 18.87], [0.29, 19.22], [0.2, 19.35], [0, 19.42], [-0.2, 19.35], [-0.29, 19.22]]), x = xe(19.1), P = ([v, y], d) => (k === 1 ? [x + d, y, u + v] : at(k, u + v, y, -d)), n = out(k); T.wood(90 + 50 * h2(i, k + 20)); face(Q.map((q) => P(q, e)), [n[0], 0, n[2]]); Q.forEach((a, j) => { const b = Q[(j + 1) % Q.length], v = [b[1] - a[1], a[0] - b[0]]; face([P(a, -0.08), P(b, -0.08), P(b, e), P(a, e)], k === 1 ? [0, v[1], v[0]] : [v[0], v[1], 0]); }); });
  // the back window's frame; the great door's; the long grating's
  for (const [a, b, c, d, e] of [[5.1, 5.34, 12.36, 16.2, 0.1], [8.31, 8.55, 12.36, 16.2, 0.1], [4.94, 8.68, 16.12, 16.37, 0.13], [4.94, 8.68, 12.17, 12.42, 0.13]]) beam(2, a, b, c, d, e, 95, 0.3);
  for (const [a, b, c, d, e] of [[-4.2, -4.02, 0, 5.8, -0.04], [0.18, 0.35, 0, 5.8, -0.04], [-4.3, 0.45, 5.78, 5.96, 0.04], [-4.45, 0.62, 5.98, 6.16, 0.12], [-4.2, 0.35, 0, 0.18, -0.03]]) beam(1, a, b, c, d, e, 78, 0.24);
  T.grate((u, y, d) => at(1, u, y, 0.3 - d), out(1), -3.2, 4.3, 14.7, 16.08); for (const [a, b, c, d] of [[-3.33, 4.45, 16.06, 16.2], [-3.33, 4.45, 14.58, 14.72], [-3.33, -3.17, 14.7, 16.08], [4.29, 4.45, 14.7, 16.08]]) beam(1, a, b, c, d, 0.03, 88, 0.36);
  // the two small windows: a frame, crossed bars before the dark, two louvred leaves thrown open [side, u0, u1, y0, y1, each leaf's hinge and how it swings]
  for (const [k, u0, u1, y0, y1, L] of [[0, 0.44, 2, 14.08, 16.14, [[0.52, -0.02], [1.96, 0.35]]], [1, 2.75, 4.35, 3.95, 5.87, [[2.84, 0.02], [4.26, 0.5]]]]) {
    for (const [a, b, c, d] of [[u0 - 0.06, u1 + 0.06, y1 - 0.06, y1 + 0.06], [u0 - 0.06, u1 + 0.06, y0 - 0.06, y0 + 0.06], [u0 - 0.02, u0 + 0.12, y0, y1], [u1 - 0.12, u1 + 0.02, y0, y1]]) beam(k, a, b, c, d, 0.06, 118, 0.2); if (!low) { const m = (u0 + u1) / 2; beam(k, m - 0.03, m + 0.03, y0, y1, -0.1, 125, 0.16); for (const i of [1, 2]) { const y = mix(y0, y1, i / 3); beam(k, u0, u1, y - 0.03, y + 0.03, -0.09, 125, 0.15); } }
    const n = [out(k)[0], 0, out(k)[2]], ym = (y0 + y1) / 2; for (const [h, sw] of L) { const o = at(k, h, ym, -0.06), d = vnorm([n[0] + (k ? 0 : sw), 0, n[2] + (k ? sw : 0)]), c = [d[2], 0, -d[0]], B = (s0, s1, a, b, w) => { const q = (e) => [[s0, a], [s1, a], [s1, b], [s0, b]].map(([s, y]) => [o[0] + d[0] * s + c[0] * e, y, o[2] + d[2] * s + c[2] * e]); T.solid(q(-w), q(w), []); }, y2 = y0 + 0.02, y3 = y1 - 0.02; T.wood(112); if (lod) B(0, 0.62, y2, y3, 0.025); else { B(0, 0.08, y2, y3, 0.03); B(0.54, 0.62, y2, y3, 0.03); B(0.08, 0.54, y2, y2 + 0.09, 0.03); B(0.08, 0.54, y3 - 0.09, y3, 0.03); const N = 15; for (let i = 0; i < N; i++) { const y = mix(y2 + 0.09, y3 - 0.09, (i + 0.5) / N); T.wood(90 + 40 * h2(i, 6)); const q = (e, v) => [[0.08, e, v], [0.54, e, v]].map(([s, E, V]) => [o[0] + d[0] * s + c[0] * E, V, o[2] + d[2] * s + c[2] * E]), [a, b] = q(-0.024, y + 0.045), [f, g] = q(0.024, y - 0.045); face([a, b, g, f], [c[0], 0.6, c[2]]); face([a, b, g, f], [-c[0], -0.6, -c[2]]); } } } }
  // pegs high on the walls, two slack cords slung between three of them
  for (const [z, y] of [[4.35, 18.04], [0.43, 12.35], [-3.26, 12.35], [4.35, 12.35]]) { T.wood(100); const x = xe(y); bar(x - 0.05, x + 0.76, y - 0.15, y + 0.15, z - 0.15, z + 0.15, [5]); if (!lod) for (const d of [0.32, 0.4, 0.48]) if (z < 4 || y > 13) T.rope([[x + d, y - 0.18, z - 0.18], [x + d, y + 0.18, z - 0.18], [x + d, y + 0.18, z + 0.18], [x + d, y - 0.18, z + 0.18], [x + d, y - 0.18, z - 0.18]], 0.03); }
  for (const x of [-0.29, 3.56]) { T.wood(100); bar(x - 0.16, x + 0.16, 12.2, 12.5, z1 - 0.05, z1 + 0.98, [2]); }
  if (!low) for (const [a, b, s] of [[[-3.26, 12.18], [0.43, 12.18], 0.82], [[0.43, 12.18], [4.35, 17.86], 3.5]]) T.rope(Array.from({ length: lod ? 7 : 19 }, (_, i, u = i / (lod ? 6 : 18)) => { const y = mix(a[1], b[1], u) - s * 4 * u * (1 - u); return [mix(xe(a[1]), xe(b[1]), u) + 0.4, y, mix(a[0], b[0], u)]; }), 0.035);
  // the footing: blue, a hand proud, its corners rounded, a pale lip along it. Points: x at the ground, x and z at its top, the wall behind it
  { const E = [11.86, 11.74], W = [-4.43, -4], A = (X, z, sx, sz) => (low ? [[X, z, 0, 0]] : [[X, z, 0, -sz * 0.34], [X, z, -sx * 0.1, -sz * 0.1], [X, z, -sx * 0.34, 0]]), G = (L) => L.map(([X, z, a = 0, b = 0]) => [X[0] + a, X[1] + a, z + b]), N = [-2.2, -2.2];
    const back = G([[E, 0.35], ...A(E, 7.09, 1, 1), ...A(W, 7.09, -1, 1).reverse(), [W, 3.73], [N, 3.73], [N, 2.44]]), front = G([[N, -0.73], [N, -2.46], [W, -2.46], ...A(W, -6.06, -1, -1), ...A(E, -6.06, 1, -1).reverse(), [E, -4.2]]);
    for (const [L0, C] of [[back, 1], [front, 1]]) { const L = [L0[0]]; for (let i = 1; i < L0.length; i++) { const a = L0[i - 1], b = L0[i], n = lod ? 1 : max(1, round(hypot(b[0] - a[0], b[2] - a[2]) / 1.9)); for (let j = 1; j <= n; j++) L.push([0, 1, 2].map((k) => mix(a[k], b[k], j / n))); }
      const top = (i) => 2.73 + (low ? 0 : 0.07 * (h2(i, 17 + L.length) - 0.5)); for (let i = 0; i + 1 < L.length; i++) { const a = L[i], b = L[i + 1], ha = top(i), hb = top(i + 1), l = hypot(b[1] - a[1], b[2] - a[2]), s = C, n = [s * (b[2] - a[2]) / l, 0, -s * (b[1] - a[1]) / l], q = (p, h, d = 0) => [mix(p[0], p[1], h / 2.73) - n[0] * d, h, p[2] - n[2] * d]; {
        const F = low ? [[0, 1]] : [[0, 0.5], [0.5, 1]]; for (const [u, v] of F) { T.blue(low ? 120 : u ? 200 : 70); face([q(a, u ? u * (ha - 0.09) : -0.15), q(b, u ? u * (hb - 0.09) : -0.15), q(b, v * (hb - 0.09)), q(a, v * (ha - 0.09))], n); } T.plaster(40); face([q(a, ha - 0.09), q(b, hb - 0.09), q(b, hb, 0.05), q(a, ha, 0.05)], [n[0], 0.5, n[2]]); face([q(a, ha, 0.05), q(b, hb, 0.05), q(b, hb, 0.34), q(a, ha, 0.34)], [0, 1, 0]); } } }
    T.blue(140); for (const [z, n] of [[0.35, -1], [-4.2, 1]]) face([[xe(0), -0.15, z], [E[0], -0.15, z], [E[1], 2.7, z], [xe(2.7), 2.7, z]], [0, 0, n]); }
  // the flat stones before the doors
  for (const [y, Q] of FRUIT_STEPS) { const n = Q.length, c = [0, 1].map((k) => Q.reduce((s, q) => s + q[k], 0) / n), I = Q.map((q) => q.map((v, k) => mix(v, c[k], 0.12))); T.grey(150 + 80 * h2(n, round(y * 100))); face((low ? Q : I).map((q) => [q[0], y, q[1]]), [0, 1, 0]); Q.forEach((a, i) => { const b = Q[(i + 1) % n], o = [(a[0] + b[0]) / 2 - c[0], 0, (a[1] + b[1]) / 2 - c[1]]; if (low) orcFlat(T, [[a[0], -0.2, a[1]], [b[0], -0.2, b[1]], [b[0], y, b[1]], [a[0], y, a[1]]], o); else { const e = I[i], f = I[(i + 1) % n]; orcFlat(T, [[a[0], -0.2, a[1]], [b[0], -0.2, b[1]], [b[0], y - 0.05, b[1]], [a[0], y - 0.05, a[1]]], o); orcFlat(T, [[a[0], y - 0.05, a[1]], [b[0], y - 0.05, b[1]], [f[0], y, f[1]], [e[0], y, e[1]]], [o[0], 2, o[2]]); } }); }
}
function fruitTerrace(mb, T, lod) {
  const { face, bar, wall } = T, { xw } = FRUIT, low = lod > 1;
  // round it, from its underside up over the low wall and down inside: height, x of its end, z of its sides, how far it runs into the house, the finish
  const R = [[8.75, -13.68, -5.86, 6.9, -2.39], [8.91, -13.68, -5.86, 6.9, -2.39], [8.91, -13.79, -5.99, 7.01, -2.24], [9.26, -14.02, -6.23, 7.25, -2.22], [9.28, -13.68, -5.86, 6.9, -2.24], [9.5, -13.68, -5.86, 6.9, -2.39], [9.5, -13.47, -5.64, 6.65, -2.6], [11.33, -13.79, -5.64, 6.65, -2.3], [11.48, -13.7, -5.5, 6.51, -2.28], [11.53, -13.52, -5.39, 6.41, -2.27], [11.48, -13.38, -5.24, 6.26, -2.28], [11.33, -13.3, -5.15, 6.17, -2.3], [10.17, -12.95, -5.15, 6.17, -2.5]];
  for (let i = 0; i + 1 < R.length; i++) { const [a, b] = [R[i], R[i + 1]], dy = b[0] - a[0]; T.plaster(i < 5 ? 200 : i > 9 ? 235 : 255); for (const s of [0, 1, 2]) { const p = (r, e) => (s === 0 ? [r[1], r[0], r[2 + e]] : [e ? r[4] : r[1], r[0], r[1 + s]]), o = s === 0 ? a[1] - b[1] : s === 1 ? a[2] - b[2] : b[3] - a[3], n = s === 0 ? [-dy, -o, 0] : s === 1 ? [0, -o, -dy] : [0, -o, dy]; if (abs(dy) + abs(o) < 1e-6) continue; face([p(a, 0), p(a, 1), p(b, 1), p(b, 0)], n); } }
  T.plaster(200); face([[-13.68, 8.75, -5.86], [-2, 8.75, -5.86], [-2, 8.75, 6.9], [-13.68, 8.75, 6.9]], [0, -1, 0]);
  for (const e of [2, 3]) face([1, 2, 3, 4].map((i) => [R[i][4], R[i][0], R[i][e]]), [1, 0, 0]); // the moulding's ends, by the house's corners
  // its floor of clay tiles
  { const nx = lod ? 1 : 10, nz = lod ? 1 : 11, X = [-12.95, -2.45], Z = [-5.15, 6.17]; for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) { const h = h2(i + 3, j + 41), g = h2(j + 2, i + 13); if (lod || h < 0.84) T.tint(146); else T.mud(50 * g); const [a, b, c, d] = [mix(...X, i / nx), mix(...X, (i + 1) / nx), mix(...Z, j / nz), mix(...Z, (j + 1) / nz)]; face([[a, 10.17, c], [b, 10.17, c], [b, 10.17, d], [a, 10.17, d]], [0, 1, 0]); } }
  // the steps up to the door in the wall, and its frame
  T.wood(130); bar(-3.18, -2.7, 10.17, 10.45, -3.67, -0.98, [0]); T.wood(112); bar(-2.7, -1.7, 10.17, 10.72, -3.6, -1.05, [0]); { const q = (y0, y1, a, b, e, i) => { const f = (d) => [[a, y0], [b, y0], [b, y1], [a, y1]].map(([u, y]) => [xw(y) + d, y, u]); T.solid(f(i), f(-e), [0]); }; T.wood(95); q(10.5, 15.3, -3.55, -3.35, 0.08, 0.3); q(10.5, 15.3, -1.3, -1.1, 0.08, 0.3); T.wood(108); q(15.28, 15.66, -3.68, -0.92, 0.2, 0.3); }
  // the rail: its posts stand on the low wall; at the far end they lean out
  for (const [z, s] of [[-5.35, 0], [6.37, 1]]) { [-2.83, -4.23, -5.7, -7.13, -8.57, -9.97, -11.4, -12.82].forEach((x, i) => { if (low && i % 2) return; T.wood(80 + 45 * h2(i, s + 31)); bar(x - 0.09, x + 0.09, 11.45, 12.76 - 0.05 * h2(i, 9), z - 0.08, z + 0.08, [0]); }); T.wood(100); bar(-14.22, -2.2, 12.15, 12.46, z + (s ? -0.17 : 0.08), z + (s ? -0.08 : 0.17)); }
  [-4.53, -3.1, -1.68, -0.23, 1.2, 2.6, 4.03, 5.45].forEach((z, i) => { if (low && i % 2) return; T.wood(80 + 45 * h2(i, 33)); const q = (y) => { const x = -13.56 - (y - 11.45) * 0.27; return [[x - 0.09, y, z - 0.1], [x + 0.09, y, z - 0.1], [x + 0.09, y, z + 0.1], [x - 0.09, y, z + 0.1]]; }; T.solid(q(11.45), q(13.05), [0]); }); T.wood(104); { const q = (y) => { const x = -13.56 - (y - 11.45) * 0.27 + 0.09; return [[x, y, -5.62], [x + 0.09, y, -5.62], [x + 0.09, y, 6.72], [x, y, 6.72]]; }; T.solid(q(12.47), q(12.82), []); }
  // under it: planks on five joists, two beams across the pillars, their ends out beyond them
  if (!lod) for (const [a, b, k] of [[-11.68, -10.83, 0], [-10.69, -9.84, 1], [-9.63, -8.79, 2], [-8.68, -7.75, 3], [-7.62, -6.93, 4], [-6.57, -5.72, 5], [-5.52, -4.67, 6], [-4.55, -3.6, 7], [-3.5, -2.81, 8]]) { T.wood(60 + 55 * h2(k, 71)); bar(a, b, 8.6, 8.74, -4.95 - 0.2 * h2(k, 4), 6.45, [1]); }
  for (const z of [-5.3, -2.38, 0.54, 3.46, 6.37]) { T.wood(75 + 30 * h2(round(z * 3) + 30, 6)); bar(-11.78, -1.9, 8.2, 8.7, z - 0.245, z + 0.245, [1]); } for (const x of [-12.71, -11.93]) { T.wood(98); bar(x - 0.16, x + 0.16, 8.26, 8.58, -7, 8.22); }
  // the two pillars, a round-headed niche on the outer face of each, their blue feet
  for (const [za, zb, s] of [[-5.1, -3.65, -1], [4.73, 6.19, 1]]) {
    const [x0, x1] = [-13, -11.56], xm = -12.28, zf = s < 0 ? za : zb, hw = (y) => (y <= 5.4 ? 0.35 : 0.35 * sqrt(max(0, 1 - ((y - 5.4) / 0.35) ** 2))), n = low ? 2 : lod ? 3 : 7, A = Array.from({ length: n }, (_, i) => 5.4 + 0.35 * sin((i + 1) / n * PI / 2)), P = (u, y, d = 0) => [u, y, zf - s * d]; T.plaster();
    face([[x0, 2.8, za], [x0, 2.8, zb], [x0, 8.75, zb], [x0, 8.75, za]], [-1, 0, 0]); face([[x1, 2.8, za], [x1, 2.8, zb], [x1, 8.75, zb], [x1, 8.75, za]], [1, 0, 0]); { const z = s < 0 ? zb : za; face([[x0, 2.8, z], [x1, 2.8, z], [x1, 8.75, z], [x0, 8.75, z]], [0, 0, -s]); }
    wall([2.8, 4.35, 5.4, ...A, 8.75], (y) => (y > 4.35 && y < 5.75 ? [[x0, xm - hw(y)], [xm + hw(y), x1]] : [[x0, x1]]), (u, y) => [P(u, y), [0, 0, s]]);
    const Q = [[xm - 0.35, 4.35], [xm - 0.35, 5.4], ...A.map((y) => [xm - hw(y), y]), ...A.slice(0, -1).reverse().map((y) => [xm + hw(y), y]), [xm + 0.35, 5.4], [xm + 0.35, 4.35]]; T.plaster(230); T.reveal(Q, P, 0, 0.55); T.mud(170); face(Q.map((q) => P(...q, 0.55)), [0, 0, s]);
    const f = (d, c, y) => { const [a, b, e, g] = [x0 - d, x1 + d, za - d, zb + d]; return low ? [[a, y, e], [b, y, e], [b, y, g], [a, y, g]] : [[a + c, y, e], [b - c, y, e], [b, y, e + c], [b, y, g - c], [b - c, y, g], [a + c, y, g], [a, y, g - c], [a, y, e + c]]; }, F = [f(0.13, 0.13, -0.15), f(0.13, 0.13, low ? 2.83 : 1.45), f(0.13, 0.13, 2.83), f(0.07, 0.1, 2.92), f(-0.05, 0.05, 2.92)]; const cz = (za + zb) / 2; for (let i = low ? 1 : 0; i < 4; i++) { const [a, b] = [low && i === 1 ? F[0] : F[i], F[i + 1]]; if (i < 2) T.blue(low ? 120 : i ? 200 : 70); else T.plaster(40); a.forEach((p, j) => { const k = (j + 1) % a.length, m = [(p[0] + a[k][0]) / 2 - xm, 0, (p[2] + a[k][2]) / 2 - cz]; orcFlat(T, [p, a[k], b[k], b[j]], i === 3 ? [0, 1, 0] : [m[0], i === 2 ? 0.3 : 0, m[2]]); }); }
  }
}
// what shades it: the market's tent and the painted awning before it, the awning over the great door, the cloth on poles over the terrace, the shed of planks behind, the small awning at the back window
const fruitLine = (K, v) => { const n = K.length - 1, f = clamp(v, 0, 1) * n, i = min(floor(f), n - 1), t = f - i, a = K[max(i - 1, 0)], b = K[i], c = K[i + 1], d = K[min(i + 2, n)]; return b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a))); };
const fruitRags = (mb, T, lod) => {
  // a squared timber from a to b, w wide and h high
  T.stick = (a, b, w, h, tone, skip = []) => { const d = vnorm(b.map((v, k) => v - a[k])), s = vnorm(vcross(d, abs(d[1]) < 0.9 ? [0, 1, 0] : [0, 0, 1])), u = vcross(s, d), R = (p) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => p.map((v, k) => v + s[k] * i * w / 2 + u[k] * j * h / 2)); T.wood(tone); T.solid(R(a), R(b), skip); };
  // a cord hanging from a to b, `sag` deep
  T.slack = (a, b, sag, r = 0.03) => { if (lod > 1) return; const n = lod ? 5 : 12; T.rope(Array.from({ length: n + 1 }, (_, i) => { const u = i / n; return [mix(a[0], b[0], u), mix(a[1], b[1], u) - sag * 4 * u * (1 - u), mix(a[2], b[2], u)]; }), r); };
  // colour laid on a cloth S between two lines of its own (s, t), n by m pieces, just off its upper side
  T.dyed = (S, nor, f, g, n, m, e = 0.022) => { const I = Array.from({ length: n + 1 }, (_, i) => Array.from({ length: m + 1 }, (_, j) => { const a = f(i / n), b = g(i / n), s = mix(a[0], b[0], j / m), t = mix(a[1], b[1], j / m), v = nor(s, t); return mb.v(...S(s, t).map((q, k) => q + v[k] * e), ...v); })); for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) mb.quad(I[i][j], I[i + 1][j], I[i + 1][j + 1], I[i][j + 1]); };
};
// the painted awning: over s across (6.1 m) and t along (10.5 m), from the house down to its front beam and over it
function fruitAwning(mb, T, lod) {
  const E = [9.82, 9.6, 9.24, 9, 8.86, 8.72, 8.46, 8.22, 8.1, 8.02, 8], C = [9.3, 8.95, 8.56, 8.32, 8.15, 7.97, 7.76, 7.66, 7.68, 7.76, 7.98], tt = 0.895;
  const S = (s, t) => { const u = 2 * s - 1, k = u * u * (2 - u * u), x = 1.55 + 3.07 * u; if (t < tt) { const v = t / tt, c = fruitLine(C, v), f = 0.025 * sin(v * 21 + u * 2) * (1 - k); return [x, c + (fruitLine(E, v) - c) * k + f, mix(-5.86, -15.1, v)]; } const w = (t - tt) / (1 - tt), hem = 1.14 + 0.13 * sin(s * 17) + 0.1 * sin(s * 41 + 1) - 0.4 * exp(-(((s - 0.36) / 0.012) ** 2)) - 0.45 * exp(-(((s - 0.6) / 0.012) ** 2)); const a = min(PI / 2, w * hem / 0.06); return [x + 0.05 * w * u, mix(7.98, 8, k) - 0.06 * (1 - cos(a)) - max(0, w * hem - 0.03 * PI), -15.1 - 0.06 * sin(a) - (0.05 * sin(s * 27) + 0.04 * cos(s * 12)) * w]; };
  const nor = T.sheet(S, lod > 1 ? 6 : lod ? 12 : 36, lod > 1 ? 7 : lod ? 14 : 34, lod > 1 ? [[0.12, T.dye(118)], [0.26, T.dye(8)], [0.52, T.dye(118)], [0.76, T.dye(8)], [1, T.dye(118)]] : [0.89, 0.898, 0.905, 1].map((t) => [t, T.dye(118)]), [0, 1, -0.8]);
  if (lod < 2) {
    const q = lod ? 2 : 1, D = (dye, f, g, n, m = 1, up = 1) => { dye(); T.dyed(S, nor, f, g, max(2, ceil(n / q)), m, (lod ? 0.05 : 0.01) + 0.012 * up); }, tq = T.dye(8), pale = T.dye(245), teal = T.dye(90), W = 6.14, L = 10.5;
    const line = (dye, s0, t0, s1, t1, w) => { const l = hypot((s1 - s0) * W, (t1 - t0) * L), a = -(t1 - t0) * L / l * w / 2 / W, b = (s1 - s0) * W / l * w / 2 / L; D(dye, (i) => [mix(s0, s1, i) - a, mix(t0, t1, i) - b], (i) => [mix(s0, s1, i) + a, mix(t0, t1, i) + b], ceil(l / 0.3)); }, rect = (dye, s0, s1, t0, t1, n = 14, m = 4) => D(dye, (i) => [mix(s0, s1, i), t0], (i) => [mix(s0, s1, i), t1], n, m, 0);
    const arc = (dye, s, t, r0, r1, a0 = 0, a1 = 1, n = 22, m = 1, up = 2) => D(dye, (i) => { const a = mix(a0, a1, i) * TAU; return [s + r0 * cos(a) / W, t + r0 * sin(a) / L]; }, (i) => { const a = mix(a0, a1, i) * TAU; return [s + r1 * cos(a) / W, t + r1 * sin(a) / L]; }, n, m, up);
    const e0 = 0.21, e1 = 0.79; for (const s of [e0, e1]) { line(tq, s, 0.004, s, 0.893, 0.11); line(tq, s, 0.906, s, 0.985, 0.11); }
    // down each side, squares: a pale eye in rings, or a cross of dots
    for (const s of [e0 / 2, 1 - e0 / 2]) for (let i = 0; i < 8; i++) { const t = 0.065 + i * 0.125, a = s < 0.5 ? 0.008 : e1 + 0.01, b = s < 0.5 ? e0 - 0.01 : 0.992; if (i) line(tq, a, t - 0.0625, b, t - 0.0625, 0.07); if (i % 2 === 0) { arc(pale, s, t, 0, 0.17, 0, 1, 10); arc(tq, s, t, 0.27, 0.34, 0, 1, 16); if (!lod) arc(teal, s, t, 0.4, 0.46, 0, 1, 18); } else if (!lod) { rect(teal, a + 0.004, b - 0.004, i > 6 ? 0.909 : t - 0.057, min(t + 0.057, 0.985), 5, 4); for (const [u, v] of [[0, 0], [1, 1], [1, -1], [-1, 1], [-1, -1]]) arc(u ? tq : pale, s + u * 0.36 / W, (i > 6 ? 0.948 : t) + v * (i > 6 ? 0.27 : 0.34) / L, 0, i > 6 ? 0.12 : 0.15, 0, 1, 8); arc(tq, s, i > 6 ? 0.948 : t, 0.22, 0.27, 0, 1, 12); } }
    // down the middle: two rows of pale lozenges with teal shells, and between them the great wheels
    for (const t of [0.13, 0.62]) { rect(teal, e0 + 0.01, e1 - 0.01, t - 0.062, t + 0.062); for (const v of [-0.065, 0.065]) line(tq, e0, t + v, e1, t + v, 0.07); for (const s of [0.355, 0.645]) { const h = 0.142, k = 0.056; D(pale, (i) => [s - h + 2 * h * i, t - k * (1 - abs(2 * i - 1))], (i) => [s - h + 2 * h * i, t + k * (1 - abs(2 * i - 1))], 8, 2); if (!lod) { arc(tq, s, t - 0.012, 0.24, 0.36, 0.02, 0.48, 10, 1, 3); arc(tq, s, t - 0.012, 0, 0.15, 0.02, 0.48, 6, 1, 3); } } }
    for (const [t, half] of [[0.375, 0], [0.955, 1]]) { const a0 = half ? 0.5 : 0, y = half ? 0.985 : t; if (!lod) arc(teal, 0.5, y, 0, 0.66, a0, 1, 20, 3, 0); arc(tq, 0.5, y, 0.66, 0.8, a0, 1, 26); if (lod) { arc(pale, 0.5, y, 0, 0.42, a0, 1, 14); } else { arc(pale, 0.5, y, 0.12, 0.2, a0, 1, 12); for (let i = 0; i < (half ? 6 : 12); i++) { const a = (i + 0.5) / 12 * TAU + a0 * TAU; arc(pale, 0.5 + 0.42 * cos(a) / W, y + 0.42 * sin(a) / L, 0, 0.085, 0, 1, 6); } }
      for (const g of half ? [-1] : [-1, 1]) for (const s of half ? [0.293, 0.707] : [0.31, 0.69]) { const v = half ? 0.965 : t + g * 0.105, o = g < 0 ? 0.5 : 0; arc(tq, s, v + 0.02 * -g, 0.2, 0.33, o, o + 0.5, 10); if (!lod) for (let i = 0; i < 7; i++) { const a0 = o + (i + 0.2) / 14, a1 = o + (i + 0.75) / 14; arc(tq, s, v + 0.02 * -g, 0.42, half ? 0.52 : 0.6, a0, a1, 2); } } if (!half) for (const g of [-1, 1]) arc(tq, 0.5, t + g * 0.115, 0.1, 0.2, 0, 1, 12); }
    if (!lod) for (const t of [0.012, 0.034, 0.21, 0.232, 0.52, 0.542, 0.71, 0.735, 0.76, 0.785, 0.81]) line(round(t * 1000) % 2 ? tq : teal, e0 + 0.02, t, e1 - 0.02, t, 0.1);
  }
  const K = T.stick, tn = (i) => 95 + 35 * h2(i, 61); for (const [x, X] of [[-1.42, -1.38], [4.47, 4.44]]) { T.pole([X, -0.15, -15.0], [x, 7.86, -14.96], 0.13, tn(round(x) + 5), 0.115, lod > 1 ? 4 : 6); K([x, 9.72, -5.95], [x, 7.72, -14.95], 0.13, 0.13, tn(1)); K([x, 7.5, -5.86], [x, 7.5, -14.9], 0.13, 0.17, tn(2)); if (lod < 2) for (const [y, z, Y, Z] of [[7.46, -11.81, 8.42, -11.85], [7.48, -9.42, 8.72, -10.44], [7.46, -6.39, 9.6, -6.47], [7.48, -8.46, 9.3, -7.4]]) K([x, y, z], [x, Y, Z], 0.06, 0.13, tn(round(z * 3) + 60), [0, 1]); }
  K([-1.59, 7.49, -5.98], [4.67, 7.49, -5.98], 0.21, 0.21, tn(3)); K([-1.59, 9.56, -5.98], [4.67, 9.56, -5.98], 0.21, 0.21, tn(4)); K([-1.36, 7.74, -14.92], [4.42, 7.74, -14.92], 0.1, 0.24, tn(5)); if (lod < 2) for (const z of [-7.27, -10.43, -13.48]) K([-1.36, 7.5, z], [4.4, 7.5, z], 0.07, 0.15, tn(round(z) + 40), [0, 1]);
  if (!lod) for (const x of [-1.44, 4.5]) for (const [y, z] of [[9.74, -5.97], [9.28, -7.46], [8.78, -10.42], [8.4, -11.87]]) T.stick([x, y, z], [x, y + 0.36, z], 0.045, 0.045, 70);
}
// the market's tent: ridges across it at x 1.17, 7.43, 11.9 and 16.24, the cloth slack between them; its near end brought down to the ground in two flaps
function fruitTent(mb, T, lod) {
  const low = lod > 1, li = T.dye(30), R = [1.17, 7.43, 11.9, 16.26], ridge = (i, z) => [5.62 + 0.115 * (z + 7), 6.44, 5.73 + 0.042 * (z + 6.6), 2.38][i], sag = [0.8, 0.44, 0.5];
  const top = (x, z) => { x = max(x, R[0]); const i = x < R[1] ? 0 : x < R[2] ? 1 : 2, q = (x - R[i]) / (R[i + 1] - R[i]), o = 4 * q * (1 - q); return mix(ridge(i, z), ridge(i + 1, z), q) - sag[i] * o + 0.03 * sin(x * 2.1 + z * 0.8) * o; }, bay = (x) => { x = max(x, R[0]); const i = x < R[1] ? 0 : x < R[2] ? 1 : 2, q = (x - R[i]) / (R[i + 1] - R[i]); return 4 * q * (1 - q); };
  const xs = (s) => { const k = s * 3, i = min(2, floor(k)); return mix(i ? R[i] : 1.02, R[i + 1], k - i); };
  // the roof; along the front it falls in swags, and hangs a little along the wall
  const lu = (n) => (low ? 9 : lod ? 18 : n); T.sheet((s, t) => { const x = xs(s), z = mix(-12.93, -6.85, t); return [x, top(x, z), z]; }, lu(45), low ? 3 : lod ? 8 : 20, [[1, li]], [0, 1, 0]);
  for (const f of [1, 0]) T.sheet((s, w) => { const x = xs(s), o = bay(x), z0 = f ? -12.93 : -6.85, D = f ? 0.95 + 0.3 * o : 0.32 + 0.12 * o, c = sin(min(w * 3, 1) * PI / 2); return [x, top(x, z0) - 0.014 - D * w ** 1.2, z0 + (f ? -1 : 1) * (0.2 * c - 0.05 + (f ? (0.05 + 0.13 * o) * (0.5 - 0.5 * cos(w * TAU * 2.7 + 0.5 * sin(x * 1.3))) : 0.04 * sin(x * 3)) * min(1, w * 2))]; }, lu(45), low ? 2 : lod ? 6 : f ? 20 : 5, [[1, li]], [0, 0.5, f ? -1 : 1]);
  // its far end falls from the last ridge, to the ground at the front corner, torn off short elsewhere
  T.sheet((s, t) => { const z = mix(-13.05, -6.75, s), low = 0.05 + 1.35 * sstep(0.05, 0.2, s) + 0.16 * sin(s * 23) * sstep(0.1, 0.3, s) + 0.1 * h2(floor(s * 24 + 0.5), 5) - 0.35 * sstep(0.86, 1, s); return [16.3 + 0.12 * sin(min(1, t * 2.5) * PI / 2) + 0.06 * sin(s * 31) * t, mix(2.38, low, t), z]; }, low ? 5 : lod ? 10 : 26, low ? 2 : lod ? 3 : 7, [[1, li]], [1, 0, 0]);
  // the near end's two flaps, a slit between them, spread out on the ground
  const B = [[[-3.45, -6.45], [-2.95, -7.6], [-2.2, -8.9], [-1.7, -10.15]], [[-1.62, -10.7], [-1.85, -12.4], [-1.95, -14.1], [1.3, -14.7]]], Z = [[-6.7, -9.85], [-9.87, -13.05]];
  [0, 1].forEach((k) => T.sheet((s, t) => { const x1 = fruitLine(B[k].map((p) => p[0]), s), z1 = fruitLine(B[k].map((p) => p[1]), s), z0 = mix(...Z[k], s), g = k ? 1.4 * sstep(0.85, 0.2, s) : mix(0.65, 1.4, sstep(0, 0.6, s)), o = 4 * t * (1 - t), f = (k ? 0.03 + 0.05 * sstep(0.5, 0.9, s) : 0.03) * (1 + sin(s * (k ? 26 : 15) + 1)) * o; return [mix(1.1, x1, t) - f, max(0.05 + 0.02 * sin(s * 9 + t * 20), -0.014 + mix(ridge(0, clamp(z0, -12.93, -6.85)), 0.03, t) - g * o - (k ? 0.25 * sstep(0.9, 1, s) * sstep(0, 0.1, t) * (1 - t) : 0)), mix(z0, z1, t ** (k ? 1.3 : 1)) + (k ? f : 0)]; }, low ? 3 : lod ? 7 : 20, low ? 4 : lod ? 8 : 20, [[1, li]], [-1, 0.6, 0]));
  // its poles, by pairs under each ridge
  const from = T.poles.length, P = (a, b, r = 0.095, i = 0) => T.pole(a, b, r, 78 + 45 * h2(i, 67), r * 0.92, low ? 4 : 5); [[[-1.4, -0.15, -7], [1.22, 5.3, -7.05]], [[-1.15, -0.12, -12.7], [1.22, 4.62, -12.72]], [[6.27, -0.15, -6.75], [7.5, 6.16, -7.04]], [[8.08, -0.15, -12.8], [7.45, 6.14, -12.74]], [[10.55, -0.15, -12.8], [11.86, 5.3, -12.78]], [[12.65, -0.15, -6.75], [11.78, 5.52, -7.02]], [[16.2, -0.15, -6.8], [16.3, 2.12, -6.8]], [[16.24, -0.15, -12.85], [16.3, 2.12, -12.85]]].forEach(([a, b], i) => P(a, b, 0.105, i));
  for (const [i, x, y0, y1] of [[0, 1.2, 4.68, 5.4], [1, 7.42, 6.2, 6.2], [2, 11.9, 5.24, 5.5], [3, 16.23, 2.15, 2.15]]) P([x, y0, -12.95], [x, y1, -6.75], 0.09, i + 20);
  if (!low) for (const [a, b] of [[[1.05, 4.56, -7.14], [7.5, 5.12, -7.19]], [[7.05, 5.8, -7.18], [12, 5.18, -7.19]], [[7.38, 5.88, -12.62], [11.86, 4.9, -12.64]], [[11.6, 4.86, -7.2], [16.2, 1.72, -6.95]]]) P(a, b, 0.08, round(a[0]) + 30);
  if (!lod) { const near = T.poles.filter((p, i) => i >= from && max(p[0][0], p[1][0]) < 1.4); T.poles.splice(from, 1e9, ...T.poles.slice(from).filter((p) => !near.includes(p))); T.lash(from, 3, 0.03); } T.slack([1.2, 4.6, -12.66], [7.4, 6.05, -12.6], 2.05, 0.03); T.slack([7.6, 6, -12.6], [11.8, 5.15, -12.6], 1.05, 0.03);
  // pegs driven in at its skirts, and stones laid on them
  if (!low) { for (const [a, b] of [[[-2.42, -0.1, -6.49], [-2.54, 1.8, -6.49]], [[-2.1, -0.1, -13.55], [-2.38, 0.74, -13.6]], [[0.25, -0.1, -14.88], [0.25, 0.62, -15.22]], [[1.46, -0.1, -14.43], [1.92, 1.08, -14.87]]]) T.stick(a, b, 0.14, 0.14, 85); [[-3.04, 0.12, -6.83, 0.38, 0.4, 0.44], [-2.6, 0.12, -9.08, 0.46, 0.33, 0.52], [-0.3, 0.12, -14.68, 0.5, 0.33, 0.56]].forEach(([x, y, z, a, b, c], i) => { T.grey(40 + 50 * i); T.nugget(x, y, z, a, b, c); }); }
}
// over the great door: a blue cloth on brackets
function fruitDoorAwning(mb, T, lod) {
  const S = (s, t) => { const u = 2 * s - 1, k = abs(u) ** 4, z = mix(-4.86, 1.16, s), q = min(1, t / 0.74); if (t > 0.74) { const w = (t - 0.74) / 0.26, y = mix(7.09, 7.02, k); return [13.64 + 0.05 * sin(s * 17) * w, y - w * (0.62 + 0.1 * sin(s * 11 + 1) + 0.06 * sin(s * 29) + 0.2 * k), z]; } return [mix(11.42, 13.62, q), mix(fruitLine([8.26, 7.92, 7.52, 7.26, 7.14, 7.09], q), mix(8.36, 7.02, q), k) + 0.04 * sin(s * 13 + q * 4) * sin(q * PI), z]; };
  T.sheet(S, lod > 1 ? 4 : lod ? 9 : 22, lod > 1 ? 4 : lod ? 7 : 16, [[1, T.dye(168)]], [0.4, 1, 0]);
  const K = T.stick, wx = (y) => FRUIT.xe(y); T.wood(98); { const q = (d) => [[-5.41, 6.38], [1.46, 6.38], [1.46, 8.36], [-5.41, 8.36]].map(([z, y]) => [wx(y) + d, y, z]); T.solid(q(-0.05), q(0.09), [0]); } for (const y of [8.03, 6.62]) K([wx(y) + 0.15, y, -5.17], [wx(y) + 0.15, y, 1.4], 0.13, 0.3, 112 + y); for (const z of [-4.78, 1.08]) { K([wx(8.2) + 0.12, 8.2, z], [13.62, 6.86, z], 0.12, 0.15, 90); } for (const z of [-4.78, -2.74, -0.65, 1.08]) K([wx(6.6) + 0.18, 6.62, z], [13.58, 6.7, z], 0.1, 0.27, 100 + 9 * z, [0]); K([13.5, 6.87, -4.9], [13.5, 6.87, 1.18], 0.09, 0.22, 105);
  if (!lod) for (const [x, y, z] of [[11.47, 8.24, -4.77], [11.47, 8.24, 1.03], [12.33, 7.78, -4.79], [12.35, 7.78, 1.05]]) K([x, y, z], [x + 0.05, y + 0.32, z], 0.04, 0.04, 70);
}
// over the terrace: a wide cloth hung across three beams on two long poles and two leaning posts, its outer end in rags
function fruitCanopy(mb, T, lod) {
  const low = lod > 1, li = T.dye(30), X = [-14.56, -5.94, -1.2], d = [1.5, 0.74], Y = [19.4, 19.38, 19.36], Z = (s) => mix(-4.55, 5.8, s), roof = (s, x) => { const i = x < X[1] ? 0 : 1, q = (x - X[i]) / (X[i + 1] - X[i]), o = 4 * q * (1 - q); return mix(Y[i], Y[i + 1], q) - d[i] * o * (0.94 + 0.12 * abs(2 * s - 1)) + 0.05 * sin(s * 19 + x * 0.35) * o + 0.03 * sin(s * 41) * o; };
  T.sheet((s, t) => { const x = t < 0.62 ? mix(X[0] - 0.12, X[1], t / 0.62) : mix(X[1], X[2] + 0.2, (t - 0.62) / 0.38); return [x, roof(s, max(x, X[0])) - (x < X[0] ? 0.05 : 0), Z(s) + 0.18 * sin(t * 13) * (s - 0.5)]; }, low ? 6 : lod ? 12 : 34, low ? 8 : lod ? 14 : 36, [[1, li]], [0, 1, 0]);
  const N = low ? 8 : lod ? 20 : 56, hem = (s) => 1.35 + 0.55 * s + 0.35 * fbm(s * 5 + 3, 1.5, 2) + 0.28 * h2(round(s * N), 77) - 1.5 * exp(-(((s - 0.2) / 0.018) ** 2)) - 0.9 * exp(-(((s - 0.63) / 0.014) ** 2)); T.sheet((s, t) => [X[0] - 0.12 - 0.1 * sin(min(1, 4 * t) * PI / 2) - (0.07 * sin(s * 47) + 0.05 * sin(s * 23 + 2)) * t, Y[0] - 0.05 - max(0.25, hem(s)) * t, Z(s)], N, low ? 2 : lod ? 3 : 8, [[1, li]], [-1, 0, 0]);
  const from = T.poles.length, P = (a, b, r, i, r1 = r * 0.9) => T.pole(a, b, r, 62 + 50 * h2(i, 81), r1, low ? 4 : 6);
  P([-12.42, 10.1, -4.9], [-14.42, 20.55, -5.42], 0.22, 1, 0.17); P([-12.4, 10.1, 5.92], [-14.3, 19.9, 6.62], 0.22, 2, 0.17); if (lod < 2) { P([-14.42, 20.55, -5.42], [-14.6, 21.25, -5.46], 0.17, 1, 0.03); P([-14.3, 19.9, 6.62], [-14.42, 20.6, 6.68], 0.17, 2, 0.03); }
  P([-16.6, 18.66, -5.1], [-1, 19.62, -5.05], 0.13, 3, 0.19); P([-16.3, 18.69, 6.2], [-1.05, 19.62, 6.26], 0.13, 4, 0.19); P([X[0], 19.2, -6.45], [X[0], 19.2, 7.35], 0.17, 5); P([X[1], 19.18, -6.35], [X[1], 19.18, 7.25], 0.17, 6); P([X[2], 19.16, -6.3], [X[2], 19.16, 7.45], 0.17, 7);
  if (!low) { for (const z of [-5.09, 6.23]) P([-3.15, 19.35, z], [-1.42, 17.7, z], 0.11, round(z) + 9); T.lash(from, 3, 0.036); { const B = [[-12.46, 10.12, -4.62], [-12.67, 11.11, -4.7], [-12.93, 12.08, -4.74], [-12.79, 15.02, -4.8]]; for (let i = 0; i < 3; i++) T.stick(B[i], B[i + 1], 0.09, 0.38, 84); } { const n = vnorm([-2, 10.45, -0.52]); paint2(mb, REED); if (!lod) for (const e of [-0.09, 0, 0.09]) { const y = 14.95 + e, u = (y - 10.1) / 10.45; T.ring([-12.42 - 2 * u, y, -4.9 - 0.52 * u], 0.235, 0.034, n); } } }
  for (const [a, b, z, q] of [[0, 1, 6.62, 1.6], [1, 2, -5.42, 1.55], [1, 2, 6.62, 0.8]]) { T.slack([X[a] + 0.05, 19.0, z], [X[b] - 0.05, 18.98, z], q); for (const i of [a, b]) for (const e of [-0.035, 0.035]) T.ring([X[i], 19.2 - i * 0.02, z + e], 0.205, 0.032, [0, 0, 1]); } if (!lod) { T.rope([[-14.55, 18.95, -5.2], [-14.7, 17, -5.24], [-14.55, 15.2, -5.26], [-14.1, 14.1, -5.24], [-13.65, 14.08, -5.2], [-13.4, 14.65, -5.12]], 0.03); T.rope([[-14.28, 19, 6.24], [-14.28, 16.3, 6.21]], 0.03); T.rope([[-6.17, 19.2, -5.32], [-6.17, 17.9, -5.32]], 0.03); }
  // the line from its middle beam to the peg on the back wall, its end hanging
  T.slack([-5.94, 19, 6.42], [-0.3, 12.35, 7.42], 1.3); if (!lod) { T.rope([[-0.3, 12.35, 7.44], [-0.33, 11, 7.46], [-0.24, 9.6, 7.42], [-0.1, 8.5, 7.34]], 0.04); for (const z of [7.3, 7.37, 7.44]) T.ring([-0.29, 12.35, z], 0.25, 0.03, [0, 0, 1]); }
}
// the shed behind: planks on three beams and three posts, struts to the wall, a cloth thrown over it
function fruitShed(mb, T, lod) {
  const low = lod > 1, K = T.stick, U = [[-2.11, 7.35, 14.6, 0], [-1.28, 7.25, 14.5, -0.3], [-0.37, 7.25, 14.55, 0], [0.5, 7.3, 14.3, 0], [1.41, 6.95, 14.2, 0], [2.32, 7.25, 14.45, 0], [3.2, 7.4, 13.85, 0.1], [4.07, 7.35, 14.65, 0.28], [5, 7.62, 14.88, 0], [5.9, 7.3, 14.5, -0.4], [6.79, 7.3, 14.45, 0], [7.63, 7.35, 14.4, 0], [8.54, 7.1, 14.5, 0], [9.36, 6.95, 14.15, 0.4], [10.32, 7.38, 14.6, 0]];
  if (low) { T.wood(95); T.bar(-2.5, 10.7, 7.68, 7.79, 7.3, 14.45); } else U.forEach(([x, z0, z1, q], i) => { const w = 0.43, y = 7.69 + 0.016 * (i % 3), a = 0.12 * (h2(i, 5) - 0.5), b = 0.2 * (h2(i, 6) - 0.5), Q = (h) => [[x - q / 2 - w, h, z0 + a], [x - q / 2 + w, h, z0 - a], [x + q / 2 + w, h, z1 + b], [x + q / 2 - w, h, z1 - b]]; T.wood(66 + 60 * h2(i, 91)); T.solid(Q(y), Q(y + 0.1), []); });
  if (!low) { T.wood(120); const Q = (h) => [[4.2, h, 12.85], [4.62, h, 13.6], [10.85, h, 10.2], [10.45, h, 9.42]]; T.solid(Q(7.825), Q(7.92), []); }
  for (const z of [13.62, 10.62, 8.08]) K([-2.46, 7.55, z], [10.55, 7.55, z], 0.24, 0.26, 84 + z); for (const x of [-2.2, 3.23, 10.18]) { const q = (h, y, z = 12.98) => [[x - h, y, z - h], [x + h, y, z - h], [x + h, y, z + h], [x - h, y, z + h]]; T.wood(92); T.solid(q(0.15, 0.1), q(0.19, 7.6), [0, 1]); T.wood(80); T.solid(q(0.33, -0.2), q(0.33, 0.13), [0]); }
  if (!low) for (const x of [-2.08, 4.33, 10.45]) { K([x, 6.2, FRUIT.z1], [x, 7.52, 8.36], 0.16, 0.24, 88); K([x, 6.45, FRUIT.z1 - 0.05], [x, 6.45, FRUIT.z1 + 0.12], 0.36, 0.6, 104, [0]); }
  for (const [a, b] of [[[-2.4, 7.28, 13.2], [10.45, 7.4, 13.2]]]) K(a, b, 0.07, 0.24, 100); // on either side, iron staples under the planks and a cord over them: tied at both ends, and a slacker length back from knot to knot
  if (!low) for (const [x, H] of [[-2.39, [8.36, 9.57, 10.56, 12.73]], [10.44, [8.47, 10.64, 11.63, 12.89]]]) { const e = 0.045, Y = H.map((z) => (abs(z - 10.62) < 0.12 ? 7.42 : 7.69)); H.forEach((z, i) => { T.iron(); const y = Y[i]; mb.tube([[-0.065, 0.03], [-0.065, -0.07], [-0.035, -0.105], [0.035, -0.105], [0.065, -0.07], [0.065, 0.0]].map(([a, b]) => [x + a, y + b, z, 0.016]), lod ? 3 : 4); paint2(mb, REED); if (!lod && i % 3 === 0) for (const [n, a, b] of [[[1, 0.25, 0], 0, 0.085], [[0.35, 1, 0.3], -0.075, 0.08], [[-0.3, 1, -0.35], -0.13, 0.075], [[0.2, 0.5, 1], -0.05, 0.085]]) T.ring([x, y - 0.075 + a, z], b, 0.034, vnorm(n)); });
    const D = x < 0 ? [0.75, 0.32, 1.42] : [1.42, 0.32, 0.9], y = (i) => Y[i] - 0.055; for (let i = 0; i < 3; i++) T.slack([x, y(i), H[i]], [x, y(i + 1), H[i + 1]], D[i], e); T.slack([x + (x < 0 ? -0.07 : 0.07), y(0) - 0.09, H[0]], [x + (x < 0 ? -0.07 : 0.07), y(3) - 0.09, H[3]], 1.1, e); }
  T.sheet((s, t) => { const P = [[7.1, 11.1], [4.4, 7.75], [-2.45, 11.4], [0.3, 15.35]], x = mix(mix(P[0][0], P[1][0], s), mix(P[3][0], P[2][0], s), t), z = mix(mix(P[0][1], P[1][1], s), mix(P[3][1], P[2][1], s), t), o = max(0, z - 14.62), w = 0.035 * sin(s * 17 + t * 5) + 0.03 * sin(t * 15 - s * 7), e = z - o + min(o, 0.08); return [x, 7.95 + max(-0.03, w) * (o ? 0.2 : 1) - o * 1.1 - 0.1 * sstep(14.3, 14.62, z), e]; }, low ? 3 : lod ? 7 : 18, low ? 4 : lod ? 9 : 24, [[1, T.dye(30)]], [0, 1, 0]);
}
// the back window's small awning
function fruitWindowAwning(mb, T, lod) {
  const y0 = 15.62; T.sheet((s, t) => { const u = 2 * s - 1, k = u * u, x = 6.78 + 1.84 * u, q = min(1, t / 0.68), w = max(0, (t - 0.68) / 0.32); return [x, mix(16.42, y0 + 0.08, q) - 0.3 * (1 - k) * sin(q * PI * 0.62) - w * (0.68 + 0.25 * k + 0.09 * sin(s * 21)), mix(6.9, 8.92, q) + (0.1 + 0.05 * sin(s * 25)) * min(1, w * 3)]; }, lod > 1 ? 4 : lod ? 8 : 18, lod > 1 ? 3 : lod ? 6 : 14, [[1, T.dye(146)]], [0, 1, 0.4]);
  for (const x of [5.21, 8.44]) T.stick([x, 14.3, 6.9], [x, 15.58, 8.86], 0.1, 0.13, 90, [0]); T.stick([5.1, 15.58, 8.83], [8.55, 15.58, 8.83], 0.06, 0.06, 105);
}
function fruitShades(mb, T, lod) { fruitRags(mb, T, lod); fruitAwning(mb, T, lod); fruitTent(mb, T, lod); fruitDoorAwning(mb, T, lod); fruitCanopy(mb, T, lod); fruitShed(mb, T, lod); fruitWindowAwning(mb, T, lod); }
function meshFruit(lod) { const mb = new MB(1 << 16), T = fruitTools(mb, lod); orcRig(mb, T, lod); fruitBody(mb, T, lod); fruitTerrace(mb, T, lod); fruitShades(mb, T, lod); mb.ea = mb.eb = mb.ec = 0; return mb.build(); }
const FRUIT_SKIN = 195; // ea on PLASTER with eb SPHINX_STONE: fresh fruit, by ec: yellow under 50, orange under 110, dark green under 180, red above
// where the fruit lies (cm): star fruit [x, y, z, yaw, rise], oranges and green ones [x, y, z], little red ones [x, z]; the firewood's ends [x, y, z]
const FRUIT_STAR = [910, 87, -675, -176, 8, 938, 79, -701, 164, 4, 949, 90, -715, -55, 36, 956, 95, -674, 14, 50, 975, 87, -717, 128, 12, -1336, 238, -669, 45, 53, -1328, 237, -693, -72, 68, -1304, 113, -706, 154, 89, -1310, 239, -674, 148, 53, -1289, 244, -720, 152, 89, -1283, 97, -726, 154, 89, -1502, 17, 531, 108, 9, -1497, 17, 499, -69, 7, -1493, 19, 468, -76, 30, -1467, 19, 541, 36, 22, -1465, 18, 513, 39, 13, -1474, 30, 489, 75, 9, -1452, 36, 511, 66, 9, -1456, 17, 478, -49, 4, -1408, 108, 585, 88, 12, -1405, 103, 629, 89, 28, -1379, 98, 613, 38, 26, -1388, 100, 576, -82, 13, -1349, 100, 611, 26, 27, -1361, 109, 569, -73, 5, 228, 12, -1163, -19, 0, 283, 12, -1134, 41, 0, 268, 12, -1221, 91, 0, 294, 12, -1178, 41, 0, 333, 12, -1203, -19, 0, 321, 12, -1156, 71, 0, 353, 12, -1134, -19, 0, 359, 12, -1169, -19, 0, 407, 12, -1104, 41, 0, 392, 12, -1191, 91, 0, 419, 12, -1148, 41, 0, 457, 12, -1173, -19, 0, 445, 12, -1126, 71, 0, 483, 12, -1139, -19, 0, -583, 12, -1072, 26, 0, -596, 12, -1142, 136, 0, -537, 12, -1175, 26, 0, -547, 12, -1130, 86, 0, -524, 12, -1091, 86, 0, -512, 12, -1133, 116, 0, -477, 12, -1076, -34, 0, -462, 12, -1108, -34, 0, -432, 12, -1033, 26, 0, -410, 12, -1073, 26, 0, -424, 12, -1122, 76, 0, -390, 12, -1045, 56, 0, -366, 12, -1088, -34, 0, -350, 12, -1047, -34, 0];
const FRUIT_ORANGE = [763, 90, -677, 773, 81, -701, 793, 89, -678, 801, 78, -715, 815, 86, -694, 834, 89, -676, 832, 79, -713, 979, 87, -685, -1412, 118, 534, -1414, 113, 508, -1409, 100, 554, -1384, 111, 546, -1398, 124, 641, -1388, 119, 607, -1375, 111, 638, -1356, 121, 623, -1342, 121, 591, -1334, 110, 635, 247, 17, -1335, 264, 17, -1357, 274, 14, -1329, 292, 15, -1354, 285, 25, -1308, 301, 16, -1328, 310, 39, -1304, 318, 17, -1348, 327, 22, -1320, 345, 26, -1347, 394, 12, -1388, 440, 17, -1316, 459, 25, -1274, 461, 14, -1298, 465, 17, -1327, 483, 16, -1282, 478, 39, -1258, 487, 15, -1310, 501, 22, -1262, 508, 17, -1292, 530, 26, -1277, 976, 17, -1052, 972, 17, -1079, 998, 14, -1067, 994, 15, -1096, 1017, 17, -1112, 1020, 16, -1085, 1022, 25, -1060, 1043, 39, -1074, 1037, 26, -1129, 1044, 22, -1098];
const FRUIT_GREEN = [878, 206, -699, 896, 213, -677, 902, 200, -716, 936, 202, -708, 922, 227, -682, 921, 224, -721, 948, 211, -680, 954, 227, -703, -1387, 254, -614, -1392, 252, -638, -1392, 132, -640, -1368, 135, -666, -1367, 255, -634, -1347, 132, -637, -1367, 133, -614, -1373, 110, 518, -1344, 111, 530, -1351, 106, 482, -189, 256, 815, -165, 238, 822, -148, 238, 846, -148, 270, 783, -168, 244, 795, -152, 263, 814, -140, 241, 784, -139, 265, 858, -126, 258, 831, -126, 238, 810, -125, 266, 798, -111, 246, 776, -92, 258, 837, -90, 242, 797, -110, 236, 840, -85, 234, 768, -72, 238, 823, -55, 239, 762, -69, 263, 808, -56, 237, 797, -27, 232, 813, -760, 15, -1238, -747, 15, -1208, -744, 34, -1236, -731, 15, -1238, -714, 37, -1234, -702, 15, -1236, -595, 15, -1298, -567, 15, -1354, -553, 34, -1363, -543, 15, -1371, -539, 15, -1337, -527, 37, -1377, -518, 15, -1386, -515, 15, -1353, -487, 15, -1446, -482, 15, -1404, 1201, 15, -1203, 1229, 15, -1259, 1244, 34, -1267, 1253, 15, -1276, 1257, 15, -1241, 1269, 37, -1282, 1278, 15, -1291, 1281, 15, -1258, 1309, 15, -1351, 1314, 15, -1309];
const FRUIT_RED = [-706, -1041, -698, -1122, -682, -1039, -693, -1061, -696, -1146, -681, -1082, -697, -1099, -671, -1062, -674, -1111, -676, -1133, -659, -1040, -653, -1071, -655, -1121, -630, -1084, 1357, -1364, 1367, -1385, 1383, -1406, 1392, -1383, 1384, -1365, 1382, -1319, 1404, -1363];
const FRUIT_LOGS = [81, 14, 812, 113, 12, 788, 144, 15, 779, 169, 13, 789, 151, 38, 789, 177, 56, 789, 192, 29, 773, 205, 61, 788, 205, 13, 815, 225, 71, 786, 222, 41, 780, 251, 68, 821, 230, 15, 789, 260, 12, 789, 253, 39, 788, 281, 52, 789, 292, 14, 784, 300, 38, 805, 327, 35, 789, 323, 12, 796, 353, 15, 788, 388, 13, 779];
// fruit and what it is kept in, each about its own middle or the middle of its foot
const fruitWares = (mb, T, lod, W) => {
  const { box, turn } = W, low = lod > 1, skin = (c) => { mb.mat = M.PLASTER; mb.eb = SPHINX_STONE; mb.ea = FRUIT_SKIN; mb.ec = c; }, canvas = T.dye(30);
  const star = () => { const H = [-0.23, -0.12, 0.02, 0.14, 0.23], R = [0.012, 0.1, 0.128, 0.095, 0.012], n = lod ? 5 : 10, L = lod ? [0, 2, 4] : [0, 1, 2, 3, 4], q = (j, i) => { const r = R[j] * (lod || i % 2 === 0 ? 1 : 0.55), a = (i % n) / n * TAU; return [r * cos(a), H[j], r * sin(a)]; }; for (let i = 0; i < n; i++) { skin(!lod && i % 2 ? 14 : 34); for (let k = 0; k + 1 < L.length; k++) { const Q = [q(L[k], i), q(L[k], i + 1), q(L[k + 1], i + 1), q(L[k + 1], i)]; orcFlat(T, Q, [0, 1, 2].map((e) => Q[0][e] + Q[1][e] + Q[2][e] + Q[3][e])); } } }, ball = (x, y, z, r, h, c) => { skin(c); const a = lod ? 5 : 9, b = lod ? 3 : 5; T.nugget(x, y, z, r, h, r, a, b); };
  const crate = (L, W, H, rows, seed) => { const a = L / 2, b = W / 2, t = 0.028, h = H / rows; if (low) return box(0, H / 2, 0, a, H / 2, b, 116); const n = W > 0.9 ? 3 : 2; for (let i = 0; i < n; i++) box(0, 0.03, mix(-b, b, (i + 0.5) / n), a - 0.06, t, W / n / 2 - 0.012, 96 + 24 * h2(i, seed)); for (let j = 0; j < rows; j++) { const y = (j + 0.5) * h + 0.01, e = h / 2 - 0.013; for (const s of [-1, 1]) { box(0, y, s * (b - t), a, e, t, 108 + 40 * h2(j * 2 + s, seed + 1)); box(s * (a - t), y, 0, t, e, b - 2 * t, 104 + 40 * h2(j * 2 + s, seed + 2)); } } if (!lod) for (const x of [-1, 1]) for (const z of [-1, 1]) box(x * (a - 0.11), H / 2 + 0.06, z * (b - 0.11), 0.05, H / 2 + 0.05, 0.05, 90, [0]); };
  const sack = (seed) => { const n = low ? 5 : lod ? 8 : 16, P = low ? [[0.55, 0], [0.7, 0.7], [0.12, 1.75]] : [[0.4, 0], [0.62, 0.1], [0.7, 0.45], [0.68, 0.85], [0.55, 1.25], [0.32, 1.55], [0.15, 1.68], [0.13, 1.74], [0.26, 1.92], [0.2, 1.95]], I = []; canvas(); const f = (j, i) => { const u = i / n * TAU, [r, y] = P[j], w = 1 + (low ? 0 : (0.05 * sin(u * 3 + seed + y * 2) + 0.07 * sin(u * 8 + seed + y) * sstep(0.7, 1.6, y) + 0.04 * sin(u * 5 + y * 4))); return [r * w * cos(u), y, r * w * sin(u)]; }; P.forEach((_, j) => { for (let i = 0; i <= n; i++) { const p = f(j, i % n), a = f(j, (i + n - 1) % n), b = f(j, (i + 1) % n), c = f(max(0, j - 1), i % n), d = f(min(P.length - 1, j + 1), i % n); let N = vcross(b.map((v, k) => v - a[k]), d.map((v, k) => v - c[k])); if (N[0] * p[0] + N[2] * p[2] < 0) N = N.map((v) => -v); I.push(mb.v(...p, ...vnorm(N))); } }); for (let j = 0; j + 1 < P.length; j++) for (let i = 0; i < n; i++) { const o = j * (n + 1) + i; mb.quad(I[o], I[o + 1], I[o + n + 2], I[o + n + 1]); } if (!lod) { T.ring([0, 1.71, 0], 0.17, 0.03); turn([[0.2, 1.95], [0, 1.8]], canvas, n); } };
  const basket = (seed) => { const Q = [[0, 0], [0.42, 0], [0.56, 0.09], [0.63, 0.22], [0.62, 0.35], [0.56, 0.46], [0.53, 0.5], [0.49, 0.5], [0.49, 0.38]], n = lod ? 9 : 20; turn(Q, () => T.wood(150), n); if (!lod) for (const [r, h] of [[0.565, 0.09], [0.61, 0.16], [0.632, 0.235], [0.63, 0.31], [0.6, 0.39]]) { T.wood(112); orcLoop(mb, Array.from({ length: 18 }, (_, i) => [r * cos(i / 18 * TAU), h, r * sin(i / 18 * TAU)]), [0, 1, 0], 0.016, 3); }
        const m = lod ? 8 : 14, c = (k, i) => { const r = [0, 0.2, 0.37, 0.5][k], u = (i % m + (k % 2) / 2) / m * TAU; return [r * cos(u), 0.46 + (k === 3 ? -0.03 : 0.06 * (1 - k / 4) + 0.05 * (h2(i % m + k * 20, round(seed * 9)) - 0.5)), r * sin(u)]; }; for (let k = 0; k < 3; k++) for (let i = 0; i < m; i++) { skin(200 + 50 * h2(i + k * 31, 4)); if (k) orcFlat(T, [c(k, i), c(k, i + 1), c(k + 1, i)], [0, 1, 0]); orcFlat(T, [c(k, i + 1), c(k + 1, i + 1), c(k + 1, i)], [0, 1, 0]); } };
  return { skin, star, ball, crate, sack, basket };
};
// the fruit dealer's doors, stands, fruit and household things, in the house's own frame
function meshFruitGoods(lod) {
  const mb = new MB(1 << 17), T = hallTools(mb, lod); orcRig(mb, T, lod); fruitRags(mb, T, lod); const W = hallWares(mb, T, lod), { F, S, low, put, box, bar, turn, finish, mouth, bowl, lay } = W, { face } = T, K = T.stick, { skin, star, ball, crate, sack, basket } = fruitWares(mb, T, lod, W), linen = T.dye(246), canvas = T.dye(30), oat = T.dye(200);
  if (!low) { for (let i = 0; i < FRUIT_STAR.length; i += 5) { const [x, y, z, a, e] = FRUIT_STAR.slice(i, i + 5), c = cos(e * DEG); put(x / 100, y / 100, z / 100, 0, star, [c * cos(a * DEG), sin(e * DEG) + 1e-3, -c * sin(a * DEG)]); }
    for (let i = 0; i < FRUIT_ORANGE.length; i += 3) { const [x, y, z] = FRUIT_ORANGE.slice(i, i + 3).map((v) => v / 100); ball(x, y, z, 0.14, 0.125, 72 + 26 * h2(i, 3)); } for (let i = 0; i < FRUIT_GREEN.length; i += 3) { const [x, y, z] = FRUIT_GREEN.slice(i, i + 3).map((v) => v / 100); ball(x, y, z, 0.142, 0.155, 126 + 40 * h2(i, 5)); if (!lod) { T.wood(30); const a = h2(i, 7) * TAU, d = [cos(a) * 0.5, 0.86, sin(a) * 0.5]; T.stick([0, 1, 2].map((k) => [x, y, z][k] + d[k] * 0.135), [0, 1, 2].map((k) => [x, y, z][k] + d[k] * 0.185), 0.025, 0.025, 30, [0]); } }
    for (let i = 0; i < FRUIT_RED.length; i += 2) { const a = h2(i, 9) * TAU; skin(205 + 40 * h2(i, 11)); put(FRUIT_RED[i] / 100, 0.15, FRUIT_RED[i + 1] / 100, a / DEG, () => T.nugget(0, 0, 0, 0.115, 0.068, 0.068)); } }
  else { skin(150); T.nugget(-1.1, 2.4, 8.09, 0.8, 0.22, 0.42); T.nugget(9.16, 2.05, -6.95, 0.5, 0.2, 0.3); skin(90); T.nugget(8.05, 0.8, -6.95, 0.5, 0.18, 0.3); T.nugget(-13.7, 1.08, 5.6, 0.4, 0.2, 0.75); skin(25); T.nugget(9.39, 0.8, -6.95, 0.5, 0.18, 0.3); T.nugget(-14.76, 0.25, 5, 0.3, 0.15, 0.5); }
  // ---- doors, from the middle of their foot; m: which side the pull is on; w, h; its cross boards [from, to]; its iron straps
  const door = (m, w, h, n, B, I, brace) => { const W = w / 2; if (low) return box(0, h / 2, 0, W, h / 2, 0.03, 112); for (let i = 0; i < n; i++) { const a = mix(-W, W, i / n), b = mix(-W, W, (i + 1) / n), o = lod ? 0 : 0.05 * h2(i, n + 4); box((a + b) / 2, h / 2 + o / 2, 0.004 * (i % 2), (b - a) / 2 - 0.008, h / 2 - o / 2, 0.026, [104, 74, 92, 116, 70, 98][i]); }
    for (const [y0, y1] of B) box(0, (y0 + y1) / 2, 0.055, W, (y1 - y0) / 2, 0.026, 126); if (brace) bar([-m * W * 0.97, brace[0], 0.045], [m * W * 0.87, brace[1], 0.045], 0.02, 0.12, 118, [0, 0, 1]); T.iron(); for (const y of I) for (const s of B.length ? [-1, 1] : [1, -1]) box(0, y, s * (B.length && s > 0 ? 0.085 : 0.04), W - 0.03, 0.042, 0.014, -1);
    const x = m * W * 0.88; for (const s of [1, -1]) { if (h < 4) { if (s > 0) T.ring([x, h * 0.45, 0.06], 0.13, 0.022, [0, 0, 1]); continue; } mb.tube([[x, 1.9, s * 0.03, 0.022], [x, 1.93, s * 0.13, 0.026], [x, 2.55, s * 0.13, 0.026], [x, 2.58, s * 0.03, 0.022]], lod ? 4 : 6); } };
  for (const [z, m] of [[-2.985, -1], [-0.865, 1]]) put(11.305, 0.18, z, 90, () => door(m, 2.09, 5.58, 6, [[0, 0.66], [1.07, 1.34], [3.36, 3.62], [4.72, 5]], [0.8, 3.94, 4.5], [1.36, 3.34]));
  put(-1.76, 10.76, -2.31, -90, () => door(-1, 2.12, 4.52, 6, [], [0.82, 3.53])); put(-3.33, 0.18, 0.93, 113, () => door(1, 2.08, 4.5, 6, [], [0.8, 3.5])); put(7.81, 12.6, -5.62, 180, () => door(-1, 2.58, 3.52, 4, [], [0.75, 2.76]));
  // ---- rugs: middle, length and width, the way its length points, how high it lies, its weave, its ends
  const rug = (x, z, L, W, dx, dz, y, kind, rods) => { const l = hypot(dx, dz), ux = dx / l, uz = dz / l, at = (s, t, h) => [x + ux * L * (s - 0.5) - uz * W * (t - 0.5), h, z + uz * L * (s - 0.5) + ux * W * (t - 0.5)], H = (s, t) => { const e = min(1, 12 * min(s, 1 - s, t, 1 - t)); return y + 0.012 + (lod ? 0 : 0.045 * e * max(0, fbm(s * L * 0.55 + x, t * W * 1.3 + z, 3) - 0.42)); }, bands = kind === 2 ? [[0.05, T.dye(146)], [0.09, oat], [0.12, T.dye(118)], [0.17, linen], [0.2, T.dye(8)], [0.3, linen], [0.33, T.dye(118)], [0.36, oat], [0.4, T.dye(146)], [0.6, linen], [0.64, T.dye(146)], [0.67, oat], [0.7, T.dye(118)], [0.8, linen], [0.83, T.dye(8)], [0.88, linen], [0.91, T.dye(118)], [0.95, oat], [1, T.dye(146)]] : kind ? [[0.03, linen], [0.045, T.dye(118)], [0.955, linen], [0.97, T.dye(118)], [1, linen]] : [[1, canvas]];
    let t0 = 0; const nx = low ? 1 : lod ? 5 : 16, m = low ? 1 : lod ? 4 : 14; for (const [t1, f] of low ? [[1, kind ? linen : canvas]] : bands) { f(); const r = max(1, round((t1 - t0) * nx)), I = []; for (let i = 0; i <= r; i++) for (let j = 0; j <= m; j++) { const s = mix(t0, t1, i / r), t = j / m, p = at(s, t, H(s, t)), a = H(s + 0.01, t) - H(s - 0.01, t), b = H(s, t + 0.01) - H(s, t - 0.01), gx = -a / (0.02 * L), gz = -b / (0.02 * W); I.push(mb.v(...p, ...vnorm([ux * gx - uz * gz, 1, uz * gx + ux * gz]))); } for (let i = 0; i < r; i++) for (let j = 0; j < m; j++) { const o = i * (m + 1) + j; mb.quad(I[o], I[o + 1], I[o + m + 2], I[o + m + 1]); } t0 = t1; }
    (kind ? linen : canvas)(); const C = [[0, 0], [1, 0], [1, 1], [0, 1]]; if (!low && y < 1) C.forEach((c, i) => { const d = C[(i + 1) % 4], p = at(...c, 0), q = at(...d, 0), o = [(p[0] + q[0]) / 2 - x, 0, (p[2] + q[2]) / 2 - z]; face([[p[0], -0.1, p[2]], [q[0], -0.1, q[2]], [q[0], y + 0.012, q[2]], [p[0], y + 0.012, p[2]]], o); });
    if (rods && !low) for (const s of [0, 1]) K(at(s, -0.01, y + 0.04), at(s, 1.01, y + 0.04), 0.1, 0.07, 60); else if (!lod) for (const c of C) { const p = at(...c, y + 0.02), q = at(c[0] * 1.05 - 0.025, c[1] * 1.08 - 0.04, y + 0.02); F.rust(); put(...p, 0, () => turn([[0, 0], [0.045, 0.01], [0.03, 0.05], [0.07, 0.2], [0, 0.2]], F.rust, 6), q.map((v, k) => v - p[k])); } };
  rug(3.82, -10.73, 8.07, 7.63, 0, 1, 0.03, 0, 0); rug(-6.15, -12.84, 4.74, 2.83, -0.8, 0.6, 0.03, 1, 0); rug(-5.05, -11.24, 4.56, 2.61, 1, 0.02, 0.095, 0, 1); rug(11.08, -9.5, 4.58, 2.65, 0.36, 0.93, 0.095, 0, 1); rug(14.61, -10.58, 4.59, 2.66, 0.02, 1, 0.095, 0, 1); rug(12.96, -12.27, 4.82, 2.99, 0.71, -0.71, 0.03, 1, 0); rug(-8.21, -0.29, 4.82, 2.99, 0.5, 0.87, 10.175, 2, 0); rug(3.01, -2.2, 4.56, 2.59, 0.51, -0.86, 20.105, 0, 1);
  // ---- crates of slats, from the middle of the bottom, standing or tipped along `up`; the strong boxes
  const tilt = [0, 0.968, -0.25]; for (const [x, y, z, i] of [[8.05, 0.63, -6.93, 1], [9.39, 0.63, -6.93, 2], [9.16, 1.85, -6.93, 3]]) put(x, y, z, 0, () => crate(1.25, 0.82, 0.33, 2, i), tilt);
  put(-14.76, 0, 5.01, -100, () => crate(1.25, 0.82, 0.36, 2, 4)); put(-13.66, 0, 5.61, 90, () => crate(1.99, 0.98, 0.63, 2, 5)); put(-13.75, 0.7, 5.61, -85, () => crate(1.99, 0.98, 0.63, 2, 6)); put(-1.1, 1.96, 8.09, 20, () => crate(1.99, 0.98, 0.63, 2, 7)); put(-12.04, 0.46, 6.5, 0, () => crate(1.99, 0.98, 0.5, 2, 8), [0, 0.3, 0.954]); put(13.36, 0.47, 1.65, 0, () => crate(1.99, 0.98, 0.5, 2, 9), [-0.954, 0.3, 0]);
  for (const [x, z, L, W, H, a, t] of [[6.33, 8.2, 3.19, 1.95, 1.94, 0, 76], [-1.15, 8.07, 1.9, 1.66, 1.95, 90, 88], [-2.63, 8.9, 1.97, 1.15, 1.13, 90, 72], [12.5, 1.77, 1.97, 1.15, 1.13, 90, 84]]) put(x, -0.03, z, a, () => F.chest(0, 0, L, W, H, 0, 0, t));
  // ---- sacks tied at the neck, leaning on what is by them
  put(7.5, 0, 9.4, 0, () => sack(1), [-0.05, 0.95, -0.3]); put(12.8, 0, 4.95, 0, () => sack(2), [-0.22, 0.95, -0.25]); put(12.95, 0, 3.6, 0, () => sack(3), [-0.33, 0.94, -0.08]);
  // ---- baskets heaped with red fruit, wooden bowls, cushions
  if (!low) { for (const [x, y, z] of [[2.32, 0.05, -9.09], [6.18, 0.05, -10.94], [6.63, 0.05, -12.36], [14.9, 0.11, -10.76], [11.82, 0.11, -8.55], [14.98, 0.11, -12.28]]) put(x, y - 0.01, z, 0, () => basket(x));
    const v0 = mb.v, wide = (kx, kz, f) => { const v = mb.v; mb.v = (x, y, z, n, m, o, a) => v.call(mb, x * kx, y, z * kz, n / kx, m, o / kz, a); f(); mb.v = v; }; for (const [x, y, z, a] of [[4.76, 0.05, -13.03, -29], [2.85, 0.05, -13.41, 0], [9.98, 0.11, -10.83, 45]]) put(x, y - 0.02, z, a, () => wide(1.5, 1, () => turn([[0, 0], [0.26, 0], [0.42, 0.12], [0.53, 0.35], [0.555, 0.42], [0.51, 0.42], [0.4, 0.16], [0.24, 0.05], [0, 0.04]], () => T.wood(88), lod ? 9 : 22)));
    F.cushion(0.86, 0.3, -10.18, 0.52, 0.46, 0.19, 1.31, 0.35, [[1, oat]]); F.cushion(1.7, 0.2, -10.36, 0.55, 0.5, 0.16, 0.1, 0, [[1, linen]]); F.cushion(5.36, 0.3, -8.22, 0.52, 0.46, 0.19, 1.75, 0.35, [[1, linen]]); F.cushion(4.52, 0.2, -8.26, 0.55, 0.5, 0.16, 0.2, 0, [[1, oat]]); F.cushion(14.13, 0.22, -9.05, 0.56, 0.56, 0.12, 0.1, 0, [[1, F.rust]]); F.cushion(10.51, 0.22, -9.15, 0.56, 0.56, 0.12, 0.35, 0, [[1, F.rust]]); F.cushion(-7.42, 10.36, 0.21, 0.55, 0.55, 0.17, 0.55, 0, [[0.18, F.rust], [0.26, F.brown], [0.74, linen], [0.82, F.brown], [1, F.rust]]); }
  T.grey(90); T.nugget(-4.74, 0.06, -12.43, 0.52, 0.32, 0.44); T.grey(150); T.nugget(-8.64, 0.08, -11.99, 0.5, 0.33, 0.46);
  // ---- the sloping stand and the hanging rack
  { const Y = (y, z) => y + 0.258 * (z + 6.94); [[7.15, -6.46, 2.16], [7.15, -7.44, 2.13], [10.14, -7.44, 2.13], [10.13, -6.46, 2.03]].forEach(([x, z, h], i) => T.pole([x, -0.12, z], [x + 0.01, h, z], 0.075, 80 + 9 * i, 0.065, low ? 4 : 6)); for (const y of [0.58, 1.79]) { const q = (a, b, h) => [[a, Y(y, -7.56) + h, -7.56], [b, Y(y, -7.56) + h, -7.56], [b, Y(y, -6.31) + h, -6.31], [a, Y(y, -6.31) + h, -6.31]]; if (low) { T.wood(90); T.solid(q(7.25, 10.05, -0.03), q(7.25, 10.05, 0.03), []); } else for (let i = 0; i < 5; i++) { const a = 7.26 + i * 0.56; T.wood(76 + 44 * h2(i, round(y * 7))); T.solid(q(a, a + 0.545, -0.028 + 0.006 * (i % 2)), q(a, a + 0.545, 0.028 + 0.006 * (i % 2)), []); } if (low) continue; for (const [z, e] of [[-6.54, -0.09], [-7.36, -0.08], [-7.39, 0.09]]) K([7.02, Y(y, z) + e, z], [10.28, Y(y, z) + e, z], 0.07, 0.08, 84); for (const x of [7.24, 10.04]) K([x, Y(y, -7.5) - 0.15, -7.5], [x, Y(y, -6.35) - 0.15, -6.35], 0.09, 0.09, 78); paint2(mb, REED); if (!lod) for (const x of [7.15, 10.14]) for (const z of [-6.46, -7.44]) for (const e of [-0.02, 0.03]) T.ring([x, Y(y, z) - 0.12 + e, z], 0.1, 0.024); } }
  { const u = [0.707, 0, -0.707], o = [-13.44, 0, -6.63], P = (s, y, e = 0) => [o[0] + u[0] * s + 0.707 * e, y, o[2] + u[2] * s + 0.707 * e]; for (const s of [-1.13, 1.13]) { for (const e of [-0.1, 0.1]) { K(P(s, -0.05, e), P(s, 2.97, e), 0.16, 0.12, 76 + 30 * h2(round(s + 3), round(e * 10 + 3))); if (!low) K(P(s, 0.05, e * 1.15 - 0.45), P(s, 0.17, e * 1.15 + 0.5), 0.24, 0.12, 70); } } for (const y of [1.49, 2.88]) K(P(-1.35, y), P(1.35, y), 0.1, 0.1, 96); if (!lod) for (const G of [FRUIT_STAR, FRUIT_GREEN]) for (let i = 0; i < G.length; i += G === FRUIT_STAR ? 5 : 3) { const [x, y, z] = G.slice(i, i + 3).map((v) => v / 100); if (x > -12.5 || x < -14.3 || z > -5) continue; const s = (x - o[0]) * u[0] + (z - o[2]) * u[2], top = P(s, y > 1.6 ? 2.88 : 1.49); T.rope([[x, y + 0.13, z], [mix(x, top[0], 0.6), mix(y, top[1], 0.6), mix(z, top[2], 0.6)], [top[0], top[1] + 0.02, top[2]]], 0.014); T.ring(top, 0.075, 0.018, u); } }
  // ---- firewood under the shed
  for (let i = 0; i < FRUIT_LOGS.length; i += 3) { if (low && i % 2) continue; const [x, y, z] = FRUIT_LOGS.slice(i, i + 3).map((v) => v / 100); T.pole([x, y + 0.02, z - 0.7], [x + 0.03 * (h2(i, 2) - 0.5), y + 0.02, z + 0.7], 0.155, 62 + 56 * h2(i, 13), 0.15, low ? 4 : lod ? 5 : 7); if (!lod) { T.wood(200); for (const s of [-1, 1]) face(Array.from({ length: 7 }, (_, k) => [x + 0.11 * cos(k / 7 * TAU), y + 0.02 + 0.11 * sin(k / 7 * TAU), z + s * 0.708]), [0, 0, s]); } }
  // ---- buckets: two with lids, one with its bar and water
  if (!low) for (const [x, y, z, lid] of [[8.4, 20.1, 1.41, 1], [-3.32, 10.17, -0.28, 1], [-10.78, 10.17, 3.81, 0]]) put(x, y, z, 40, () => { const n = lod ? 7 : 12, r = (h) => 0.36 + 0.12 * h; for (let i = 0; i < n; i++) { const m = (i + 0.5) / n * TAU, h = !lid && !lod && i % 6 === 0 ? 1.22 : 1.04 - 0.03 * h2(i, 9), w = PI / n * 0.96, q = (y0, k) => [m - w, m + w].map((u) => [(r(y0) + k) * cos(u), y0, (r(y0) + k) * sin(u)]), g = (y0) => [...q(y0, 0), ...q(y0, -0.05).reverse()]; T.wood(70 + 34 * h2(i, 3)); T.solid(g(0), g(h), [0]); } if (lid) { turn([[0.44, 0.93], [0, 0.94]], () => T.wood(96), n); T.iron(); mb.tube([[-0.13, 0.93, 0, 0.02], [-0.09, 1.05, 0, 0.022], [0.09, 1.05, 0, 0.022], [0.13, 0.93, 0, 0.02]], 5); } else { turn([[0.42, 0.72], [0, 0.72]], finish.white, n); if (!lod) T.pole([-0.6, 1.1, 0.16], [0.6, 1.1, -0.16], 0.045, 90); } if (!lod) for (const h of [0.18, 0.86]) T.ring([0, h, 0], r(h) + 0.015, 0.022); });
  // ---- pots: two of red clay by the pillars, jars with cloth tied over them, the black jug, the little one under the roof's table
  const A = [[0, 0], [0.28, 0], [0.45, 0.13], [0.57, 0.3], [0.63, 0.52], [0.625, 0.7], [0.56, 1.05], [0.49, 1.36], [0.5, 1.4], [0.55, 1.44], [0.55, 1.5]], sg = low ? 6 : lod ? 10 : 22; for (const [x, z] of [[-5.1, -4.5], [-5.1, 5.27]]) { F.pot(x, -0.02, z, A, low ? [[1.5, F.rust]] : [[0.31, F.brown], [0.335, F.cream], [1.5, F.rust]], sg); mouth(x, -0.02, z, 0.55, 1.5, 0.46, 1.38, 0.52, 1, F.rust); }
  const B = [[0, 0], [0.36, 0], [0.46, 0.08], [0.56, 0.32], [0.58, 0.52], [0.54, 0.74], [0.47, 0.86]]; for (const [x, y, z, f] of [[-12.55, 10.17, -2.32, F.rust], [-12.55, 10.17, -3.76, F.brown], [6.99, 1.9, 8.15, F.rust]]) if (!low || y < 5) { F.pot(x, y, z, B, [[0.86, f]], sg); put(x, y, z, 0, () => { turn([[0.6, 0.66], [0.565, 0.76], [0.49, 0.88], [0.36, 0.95], [0.33, 1], [0, 1.01]], y > 5 && f === F.rust ? T.dye(146) : linen, sg); if (!lod) T.ring([0, 0.88, 0], 0.51, 0.022); }); }
  { const J = [[0, 0], [0.2, 0], [0.32, 0.1], [0.46, 0.34], [0.54, 0.62], [0.52, 0.84], [0.4, 1.08], [0.23, 1.24], [0.2, 1.34], [0.26, 1.47], [0.25, 1.49]], j = finish.char; if (!low) { F.pot(-5.24, 10.17, 5.08, J, [[0.6, j], [0.64, F.cream], [0.76, j], [0.8, F.cream], [0.9, j], [0.94, F.rust], [1.49, j]], sg); mouth(-5.24, 10.17, 5.08, 0.25, 1.49, 0.19, 1.34, 0.21, 1.1, j); [[0, 1.36, -0.22], [0, 1.42, -0.42], [0.02, 1.2, -0.62], [0.03, 0.85, -0.68], [0.02, 0.6, -0.55]].forEach(([x, y, z], i, P) => { if (i) T.pole([-5.24 + P[i - 1][0], 10.17 + P[i - 1][1], 5.08 + P[i - 1][2]], [-5.24 + x, 10.17 + y, 5.08 + z], 0.04, 6, 0.04, lod ? 4 : 6); });
      F.pot(3.54, 20.13, -1.21, [[0, 0], [0.12, 0], [0.24, 0.14], [0.31, 0.38], [0.27, 0.6], [0.14, 0.76], [0.13, 0.86], [0.18, 0.94]], [[0.3, F.rust], [0.33, F.cream], [0.44, F.rust], [0.47, F.cream], [0.94, F.rust]], lod ? 8 : 16); mouth(3.54, 20.13, -1.21, 0.18, 0.94, 0.12, 0.86, 0.13, 0.7, F.rust); } }
  // ---- furniture: the terrace's bench and chair, a stool below, the round table and its stools on the roof; what is on them
  lay([[2, -812, 1015, 538, 0], [4, -1043, 0, 522, 20], [4, 145, 2012, -99, 20], [4, 436, 2012, -307, 50], [8, 220, 2201, -196, 0], [5, 338, 2201, -211, 0], [6, -832, 1021, -157, 0], [9, -894, 1020, -61, 0, 3]]); if (!low) put(-6.57, 11.06, 5.53, 0, () => bowl(0.12, 0.12, F.rust, F.cream, 0.8, lod ? 6 : 12));
  put(2.88, 20.11, -1.97, 10, () => { turn([[0, 1.72], [0.94, 1.72], [1, 1.77], [1, 1.86], [0.98, 1.9], [0, 1.9]], () => T.wood(92), low ? 7 : lod ? 12 : 26); if (!lod) { T.wood(40); for (let i = -4; i < 5; i++) { const x = i * 0.2 + 0.1, h = sqrt(max(0, 0.95 - x * x)); if (h > 0.2) face([[x - 0.008, 1.905, -h], [x + 0.008, 1.905, -h], [x + 0.008, 1.905, h], [x - 0.008, 1.905, h]], [0, 1, 0]); } } for (let i = 0; i < 4; i++) { const a = i * PI / 2 + 0.4, b = a + PI / 2; K([cos(a) * 0.86, 0, sin(a) * 0.86], [cos(a) * 0.55, 1.74, sin(a) * 0.55], 0.12, 0.12, 84, [0, 1]); if (!low) K([cos(a) * 0.76, 0.6, sin(a) * 0.76], [cos(b) * 0.76, 0.6, sin(b) * 0.76], 0.08, 0.08, 78, [0, 1]); } });
  if (!low) put(-3.82, 10.17, 3.36, -20, () => { box(0, 0.9, 0, 0.55, 0.045, 0.73, 86); for (const x of [-0.45, 0.45]) for (const z of [-0.62, 0.62]) { K([x, 0.87, z], [x * 1.04, 0.45, z * 0.99], 0.125, 0.125, 74, [0, 1]); K([x * 1.04, 0.47, z * 0.99], [x * 0.98, 0.08, z], 0.118, 0.118, 74, [0, 1]); T.wood(66); T.nugget(x * 0.98 - 0.06, 0.07, z, 0.16, 0.08, 0.1); } const P = (y, z) => [0.5 + (y - 0.94) * 0.42, y, z], Q = (y0, y1, z0, z1, t) => { T.wood(t); const n = [0.93, -0.38, 0], g = (e) => [P(y0, z0), P(y0, z1), P(y1, z1), P(y1, z0)].map((p) => p.map((v, k) => v + n[k] * e)); T.solid(g(-0.025), g(0.025), []); }; Q(0.96, 1.38, -0.7, 0.7, 76); Q(1.56, 1.72, -0.72, 0.72, 90); for (let i = 0; i < 7; i++) { const z = -0.6 + i * 0.2; Q(1.38, 1.56, z - 0.045, z + 0.045, 82); } T.dye(146)(); for (const z of [-0.72, 0.72]) { const g = (e) => [P(0.95, z - 0.035), P(0.95, z + 0.035), P(1.73, z + 0.035), P(1.73, z - 0.035)].map(([x, y, w]) => [x - e, y + e * 0.4, w]); T.solid(g(0.025), g(0.05), []); } });
  // ---- oil lamps: little ones in the niches and by the rugs, the two hung by the doors
  if (!low) for (const [x, y, z, a] of [[-12.26, 4.36, 5.95, 135], [-12.25, 4.36, -4.91, 230], [5.62, 0.05, -9.66, -65], [4.91, 1.92, 8.78, 70], [11.46, 0.05, -11.43, 0]]) put(x, y, z, a, () => { turn([[0, 0], [0.1, 0], [0.09, 0.05], [0.05, 0.08]], F.brown, lod ? 6 : 10); F.rust(); T.nugget(0, 0.15, 0, 0.19, 0.09, 0.135); turn([[0.07, 0.22], [0.02, 0.27], [0, 0.32]], F.rust, lod ? 5 : 8); T.pole([0.1, 0.15, 0], [0.34, 0.21, 0], 0.06, 0, 0.03, 5); F.rust(); if (!lod) orcLoop(mb, Array.from({ length: 8 }, (_, i) => [-0.24 + 0.09 * cos(i / 8 * TAU), 0.2 + 0.07 * sin(i / 8 * TAU), 0]), [0, 0, 1], 0.02); });
  for (const [x, y, z, wall, s] of [[11.99, 4.52, 1.46, 11.37, 1], [-2.61, 3.72, -1.62, -2, -1]]) { K([wall - s * 0.04, y + 1.03, z], [x + s * 0.1, y + 1.03, z], 0.1, 0.09, 40, [0]); K([wall + s * 0.025, y + 0.62, z], [wall + s * 0.025, y + 1.08, z], 0.2, 0.06, 40); if (!low) put(x, y, z, 45, () => { turn([[0, 0], [0.2, 0.01], [0.3, 0.09], [0.24, 0.15], [0.12, 0.18], [0.1, 0.19], [0.08, 0.18]], F.rust, lod ? 8 : 16); turn([[0.09, 0.175], [0, 0.17]], F.cream, 8); for (let i = 0; i < 4; i++) { const a = i * PI / 2, c = cos(a), e = sin(a); F.rust(); T.nugget(c * 0.34, 0.11, e * 0.34, 0.075, 0.06, 0.075); if (!lod) T.rope([[c * 0.2, 0.17, e * 0.2], [c * 0.01, 0.8, e * 0.01]], 0.008); } T.iron(); mb.tube([[0, 0.79, 0, 0.012], [0.03, 0.86, 0, 0.014], [0, 0.93, 0, 0.014], [0, 1, 0, 0.012]], 4); }); }
  // the head of the ladder in the roof's hatch
  if (!low) { for (const z of [3.3, 4.61]) K([8.62, 19.4, z], [8.66, 19.72, z], 0.12, 0.12, 80, [0]); K([8.63, 19.52, 3.24], [8.63, 19.52, 4.67], 0.1, 0.08, 88); }
  mb.ea = mb.eb = mb.ec = 0; return mb.build();
}
// ---- its grounds in the scene: the stands by the lane, the melon and greens beds, the drying mats, the well, the carts behind, the orchard's trees
// a smooth little body for heaped fruit, cheaper than T.nugget
const fruitGem = (mb, x, y, z, rx, ry, rz, a, b) => { const I = []; for (let j = 0; j <= b; j++) { const v = (j / b - 0.5) * PI; I.push(Array.from({ length: a + 1 }, (_, i) => { const u = i / a * TAU, p = [cos(v) * cos(u), sin(v), cos(v) * sin(u)]; return mb.v(x + rx * p[0], y + ry * p[1], z + rz * p[2], ...vnorm([p[0] / rx, p[1] / ry, p[2] / rz])); })); } for (let j = 0; j < b; j++) for (let i = 0; i < a; i++) mb.quad(I[j][i], I[j][i + 1], I[j + 1][i + 1], I[j + 1][i]); };
// a heap in a crate a x b (half sizes), over its bottom; k: 0 oranges, 1 green ones, 2 red apples, 3 star fruit, 4 yellow melons
const fruitHeap = (mb, X, lod, a, b, k, seed) => {
  const C = [84, 146, 216, 30, 40][k], [rx, ry, rz] = [[0.128, 0.12, 0.128], [0.14, 0.15, 0.14], [0.12, 0.11, 0.12], [0.21, 0.095, 0.1], [0.24, 0.19, 0.19]][k]; if (lod > 1) { X.skin(C); fruitGem(mb, 0, 0.24, 0, a * 0.95, 0.2, b * 0.95, 6, 4); return; }
  for (const [y, f] of lod ? [[0.3, 1]] : [[0.21, 1], [0.21 + ry * 1.45, 0.68]]) { const A = a * f - rx * 1.05, B = b * f - rz * 1.05, n = max(1, round(A / rx) + 1), m = max(1, round(B / rz) + 1); for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const h = (e) => h2(i * 7 + j * 3 + round(y * 90), seed * 5 + e); X.skin(C + (k === 1 || k === 0 ? 26 : 18) * (h(1) - 0.5)); fruitGem(mb, (n > 1 ? mix(-A, A, i / (n - 1)) : 0) + 0.04 * (h(2) - 0.5), y + 0.05 * h(3), (m > 1 ? mix(-B, B, j / (m - 1)) : 0) + 0.04 * (h(4) - 0.5), rx, ry, rz, lod ? 5 : 7, lod ? 3 : 4); } }
};
// a stand, 6 m along x, its counter towards -z: four posts, a striped cloth (v: its colour), crates tipped to the buyer, goods behind
function meshFruitStall(lod, v) {
  const mb = new MB(1 << 14), T = hallTools(mb, lod); orcRig(mb, T, lod); fruitRags(mb, T, lod); const W = hallWares(mb, T, lod), X = fruitWares(mb, T, lod, W), { F, box, put, lay } = W, low = lod > 1, K = T.stick, main = T.dye([146, 168, 60, 90][v % 4]), pale = T.dye(248), px = 2.8, zf = -1.95, zb = 2.3, yf = 3.15, yb = 2.55, from = T.poles.length;
  for (const x of [-px, px]) { T.pole([x, -0.35, zf], [x * 1.01, yf + 0.2, zf - 0.06], 0.085, 70 + 40 * h2(v, round(x + 5)), 0.075, low ? 4 : 7); T.pole([x, -0.35, zb], [x, yb + 0.2, zb], 0.08, 76 + 40 * h2(v + 3, round(x + 5)), 0.07, low ? 4 : 7); } for (const [z, y] of [[zf - 0.06, yf], [zb, yb]]) T.pole([-3.2, y, z], [3.2, y, z], 0.055, 96, 0.05, low ? 4 : 6); if (!low) { for (const x of [-px, 0, px]) T.pole([x, yf + 0.07, zf - 0.85], [x, yb + 0.07, zb + 0.35], 0.045, 88, 0.04, 5); T.lash(from, 3, 0.03); }
  const Y = (z) => mix(yf, yb, (z - zf) / (zb - zf)) + 0.13, B = []; for (let i = 0; i < 10; i++) B.push([(i + 1) / 10, i % 2 ? pale : main]); // (striped along its length)
  T.sheet((s, t) => { const x = mix(-3.15, 3.15, t), z = mix(zf - 0.95, zb + 0.4, s), d = 4 * (t * 2 % 1) * (1 - t * 2 % 1); return [x, Y(z) - 0.13 * d * (0.6 + 0.4 * sin(s * PI)) + 0.02 * sin(s * 9 + t * 21), z]; }, low ? 3 : lod ? 5 : 12, low ? 10 : lod ? 20 : 40, low ? [[1, main]] : B, [0, 1, 0]);
  T.sheet((s, t) => { const z = zf - 0.95, h = lod ? 0.34 : 0.27 + 0.12 * abs(cos(s * 10 * PI)); return [mix(-3.15, 3.15, s), Y(z) - 0.13 * 4 * (s * 2 % 1) * (1 - s * 2 % 1) * 0.6 - 0.02 - h * t, z - 0.03 - 0.05 * t * (1 + sin(s * 31))]; }, low ? 4 : lod ? 10 : 40, low ? 1 : 2, [[1, v % 2 ? pale : main]], [0, 0, -1]);
  // the counter and its crates
  const zc = -1.62; if (low) box(0, 0.85, zc, 2.6, 0.05, 0.62, 108); else for (let i = 0; i < 4; i++) box(0.03 * (i % 2), 0.88 + 0.004 * i, zc - 0.465 + i * 0.31, 2.62, 0.035, 0.15, 84 + 46 * h2(i, v + 2)); for (const x of [-2.3, 0, 2.3]) for (const z of [-0.45, 0.45]) if (!low || x) box(x, 0.3, zc + z, 0.06, 0.55, 0.06, 74, [0, 1]); if (!low) { for (const z of [-0.45, 0.45]) box(0, 0.42, zc + z, 2.3, 0.05, 0.03, 80); }
  for (let i = 0; i < 4; i++) { const k = [[0, 3, 1, 2], [4, 1, 0, 3], [2, 0, 4, 1], [3, 2, 1, 0]][v % 4][i]; put(-1.95 + i * 1.3, 1.03, zc, 0, () => { X.crate(1.24, 0.98, 0.33, 2, i + v * 4); fruitHeap(mb, X, lod, 0.56, 0.43, k, i + v * 9); }, [0, 0.975, -0.22]); }
  // behind it: crates and a sack in store, a basket, a stool; fruit hanging by the posts
  put(-2.1, 0, 1.55, 6, () => X.crate(1.99, 0.98, 0.63, 2, v + 20)); put(-2.05, 0.65, 1.55, -5, () => { X.crate(1.24, 0.82, 0.36, 2, v + 24); fruitHeap(mb, X, max(lod, 1), 0.54, 0.34, (v + 2) % 4, v + 60); }); put(1.85, 0, 1.45, 0, () => X.sack(v + 6), [0.06, 0.98, -0.12]); if (!low) { put(0.45, 0, 1.75, 0, () => X.basket(v + 3.3)); lay([[4, -40 + v * 12, 0, 40, 20 * v]]); for (const [x, n] of [[-px + 0.35, 3], [px - 0.35, 2]]) for (let i = 0; i < n; i++) { const X0 = x + (i - 1) * 0.16, y = yf - 0.42 - 0.24 * (i % 2); T.rope([[X0, y + 0.15, zf - 0.06], [x, yf + 0.03, zf - 0.06]], 0.012); put(X0, y, zf - 0.06, 40 * i, () => X.star()); } }
  mb.ea = mb.eb = mb.ec = 0; return mb.build();
}
// the beds, 11.2 m along z and 8.9 along x: from the house's middle x, z, what grows [0 yellow melons, 1 water melons, 2 greens, 3 leeks]
const FRUIT_BEDS = [[-32.25, -14, 2], [-32.25, -2, 0], [-32.25, 10, 3], [-42.75, -14, 1], [-42.75, -2, 2], [-42.75, 10, 0]];
// the melons' vines over a bed: big leaves close to the ground, along the rows
function meshMelonVines(lod) {
  const mb = new MB(1 << 12), n = [330, 130, 46][lod], big = [0.3, 0.48, 0.82][lod], rng = RNG(977); for (let i = 0; i < n; i++) { const R = Array.from({ length: 7 }, rng), row = floor(R[0] * 4), z = mix(-5, 5, (i * 0.6180339) % 1), x = -3 + row * 2 + (R[1] + R[2] - 1) * 0.95, a = R[3] * TAU, t = 0.15 + 0.45 * R[4], N = vnorm([sin(a) * t, 1, cos(a) * t]), h = big * (0.7 + 0.6 * R[5]), u = vnorm(vcross([cos(R[6] * 6), 0, sin(R[6] * 6)], N)), w = vcross(N, u); mb.mat = M.LEAF + LT.VLEAF; mb.ec = R[6] * 255 | 0; mb.card([x, 0.27 + 0.2 * R[2], z], u.map((q) => q * h), w.map((q) => q * h), [N[0] * 0.5, 1, N[2] * 0.5], 0.65 + 0.35 * R[3]); }
  mb.ea = mb.eb = mb.ec = 0; return mb.build();
}
function meshFruitWorks(lod) {
  const mb = new MB(1 << 15), T = hallTools(mb, lod); orcRig(mb, T, lod); fruitRags(mb, T, lod); const W = hallWares(mb, T, lod), X = fruitWares(mb, T, lod, W), { F, box, put, turn, finish, mouth } = W, low = lod > 1, sg = low ? 6 : lod ? 9 : 18;
  FRUIT_BEDS.forEach(([x, z, k], n) => { for (const [a, b, c, d] of [[-4.35, 0, 0.2, 5.6], [4.35, 0, 0.2, 5.6], [0, -5.4, 4.15, 0.2], [0, 5.4, 4.15, 0.2]]) { T.mud(150 + 60 * h2(n, round(a + b + 20))); box(x + a, -0.05, z + b, c, 0.29, d, -1, [0]); } T.tint(118); T.face([[x - 4.2, 0.13, z - 5.3], [x + 4.2, 0.13, z - 5.3], [x + 4.2, 0.13, z + 5.3], [x - 4.2, 0.13, z + 5.3]], [0, 1, 0]);
    if (k < 2) for (let i = 0; i < 4; i++) for (let j = 0; j < (low ? 3 : 6); j++) { const h = (e) => h2(i * 9 + j, n * 7 + e), r = (k ? 0.36 : 0.25) * (0.8 + 0.4 * h(1)); X.skin(k ? 128 + 30 * h(2) : 18 + 28 * h(2)); fruitGem(mb, x - 3 + i * 2 + 0.7 * (h(3) - 0.5), 0.13 + r * 0.75, z + mix(-4.6, 4.6, (j + 0.5) / (low ? 3 : 6)) + 0.8 * (h(4) - 0.5), r * (h(5) > 0.5 ? 1.25 : 1), r * 0.92, r * (h(5) > 0.5 ? 1 : 1.25), low ? 5 : lod ? 6 : 10, low ? 3 : lod ? 4 : 6); } });
  // reed mats with dates drying
  [[23.9, 2.8], [24.1, 6.5], [23.95, 10.2]].forEach(([x, z], k) => { const a = 2.45, b = 1.55; T.dye(200 + 14 * k)(); T.solid([[x - a, -0.05, z - b], [x + a, -0.05, z - b], [x + a, -0.05, z + b], [x - a, -0.05, z + b]], [[x - a, 0.05, z - b], [x + a, 0.05, z - b], [x + a, 0.05, z + b], [x - a, 0.05, z + b]], [0]); if (low) { T.wood(16); box(x, 0.075, z, a - 0.3, 0.02, b - 0.25, 16, [0]); return; } for (const s of [-1, 1]) K0(T, [x - a - 0.05, 0.07, z + s * b], [x + a + 0.05, 0.07, z + s * b]); if (!lod) for (let i = -2; i < 3; i++) { T.dye(118)(); T.face([[x + i * 0.98 - 0.03, 0.056, z - b], [x + i * 0.98 + 0.03, 0.056, z - b], [x + i * 0.98 + 0.03, 0.056, z + b], [x + i * 0.98 - 0.03, 0.056, z + b]], [0, 1, 0]); }
    const n = lod ? 9 : 17, m = lod ? 5 : 10; for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const h = (e) => h2(i * 13 + j, k * 11 + e); if (h(1) < 0.12) continue; T.tint(h(5) > 0.5 ? 118 : 60); T.wood(8 + 34 * h(2)); const q = h(3) > 0.5, r = lod ? 0.12 : 0.085; fruitGem(mb, x + mix(-a + 0.28, a - 0.28, i / (n - 1)) + 0.1 * (h(4) - 0.5), 0.09, z + mix(-b + 0.24, b - 0.24, j / (m - 1)) + 0.1 * (h(6) - 0.5), q ? r : r * 0.55, 0.045, q ? r * 0.55 : r, 5, 2); } });
  // the well
  { const [x, z] = [24.6, 14.1], n = lod ? 9 : 16; T.grey(60); mb.lathe([[1.75, -0.4], [1.72, 0.85], [1.8, 0.88], [1.8, 1.05], [1.2, 1.05], [1.2, 0.88], [1.24, 0.85], [1.24, 0.2]], { seg: low ? 8 : 20, cx: x, cz: z }); if (!low) for (let i = 0; i < n; i++) for (let j = 0; j < 3; j++) { const a = (i + (j % 2) / 2) / n * TAU, w = PI / n * 0.93, g = (u, y) => { const r = 1.775 - 0.012 * j; return [x + r * cos(u), y, z + r * sin(u)]; }; T.grey(255 * h2(i, j + 25) | 0); T.face([g(a - w, 0.02 + j * 0.28), g(a + w, 0.02 + j * 0.28), g(a + w, 0.27 + j * 0.28), g(a - w, 0.27 + j * 0.28)], [cos(a), 0, sin(a)]); } F.black(); mb.lathe([[1.24, 0.3], [0, 0.3]], { seg: low ? 8 : 20, cx: x, cz: z });
    for (const s of [-1, 1]) T.pole([x + s * 1.5, -0.1, z], [x + s * 1.42, 3.5, z], 0.12, 80, 0.1); T.pole([x - 1.9, 3.35, z], [x + 1.9, 3.35, z], 0.09, 95); if (!low) { T.pole([x - 0.3, 3.35, z], [x + 0.3, 3.35, z], 0.17, 60); T.rope([[x + 0.16, 3.35, z], [x + 0.16, 2, z]], 0.022); turn([[0, 0], [0.17, 0], [0.24, 0.4], [0.21, 0.4], [0.15, 0.06], [0, 0.06]], finish.wood, sg, [x + 0.16, 1.55, z]); T.ring([x + 0.16, 1.98, z], 0.1, 0.02, [1, 0, 0]); } }
  // the goods by the two carts: crates full and empty, sacks, jars
  const full = (x, y, z, a, L, B, H, k, s, up) => put(x, y, z, a, () => { X.crate(L, B, H, 2, s); if (k >= 0) fruitHeap(mb, X, max(lod, H > 0.5 ? 1 : 0), L / 2 - 0.07, B / 2 - 0.07, k, s); }, up);
  full(19.4, 0, 15.4, 8, 1.99, 0.98, 0.36, 0, 31); full(19.5, 0, 14.1, -4, 1.99, 0.98, 0.63, -1, 32); full(19.45, 0.66, 14.15, 3, 1.24, 0.82, 0.36, 2, 33); full(-9.6, 0, 15.9, -12, 1.99, 0.98, 0.36, 1, 34); full(-9.4, 0, 14.7, 4, 1.99, 0.98, 0.36, 4, 35); full(-7.2, 0, 15.6, 85, 1.24, 0.82, 0.36, 3, 36);
  for (const [x, z, s, u] of [[21.3, 15.6, 11, [0.05, 0.98, 0.1]], [21.6, 14.5, 12, [-0.12, 0.97, 0.05]], [-18.9, 14.4, 13, [0.05, 0.99, -0.05]], [-19.6, 15.4, 14, [0.16, 0.97, -0.1]]]) put(x, 0, z, 0, () => X.sack(s), u);
  const C = [[0, 0], [0.42, 0], [0.55, 0.13], [0.72, 0.5], [0.88, 0.98], [0.98, 1.45], [0.98, 1.72], [0.86, 1.9], [0.82, 1.94], [0.9, 1.99], [0.88, 2.03]]; for (const [x, z, k, f] of [[21.7, 12, 0.8, F.rust], [21.2, 16.2, 0.62, F.cream], [-5.6, 15.8, 0.72, F.rust]]) { const Q = C.map(([r, y]) => [r * k, y * k]), e = Q[Q.length - 1]; F.pot(x, -0.02, z, Q, [[e[1] * 0.62, f], [e[1] * 0.72, F.brown], [e[1], f]], sg); mouth(x, -0.02, z, e[0], e[1], e[0] * 0.86, e[1] - 0.08, e[0] * 0.9, e[1] - 0.3, f); }
  mb.ea = mb.eb = mb.ec = 0; for (const [x, s] of [[16, 5], [-14, 8]]) mb.add(meshWork('cart', lod, { hand: false }, s), x, 0, 15.6, PI); for (const [x, k] of [[16, 1], [-14, 4]]) full(x + 0.05, 0.86, 15.6, 0, 1.99, 0.98, 0.42, k, 40 + k, [-0.171, 0.985, 0]);
  mb.ea = mb.eb = mb.ec = 0; return mb.build();
}
const K0 = (T, a, b) => T.stick(a, b, 0.06, 0.07, 90);
// the orchard's trees: low round crowns; their fruit, hung where the leaves of tree v are (k: oranges or red ones)
const FRUIT_TREE = { trunk: 1.5, r0: 0.2, lean: 0.3, boughs: 5, spread: 56, len: 2, twigs: 4, gnarl: 0.55, lift: 0.1, tile: LT.BROAD, cards: 24, size: 0.42, clump: 0.9 };
const meshFruitTree = (v, lod) => meshTree(611 + v * 37, FRUIT_TREE, lod);
function meshTreeFruit(v, k, lod) {
  const mb = new MB(1 << 12), X = { skin: (c) => { mb.mat = M.PLASTER; mb.eb = SPHINX_STONE; mb.ea = FRUIT_SKIN; mb.ec = c; } }, t = meshFruitTree(v, 1), p = new Float32Array(t.vb), n = lod ? 26 : 60, got = []; for (let i = 0; i < 4000 && got.length < n; i++) { const o = floor(h2(i, v * 7 + 3) * t.nv) * 5, q = [p[o], p[o + 1], p[o + 2]], r = hypot(q[0], q[2]); if (q[1] < 1.7 || r < 1.3 || got.some((g) => hypot(g[0] - q[0], g[1] - q[1], g[2] - q[2]) < 0.4)) continue; got.push(q); X.skin((k ? 216 : 84) + 26 * (h2(i, 9) - 0.5)); fruitGem(mb, q[0] * 0.93, q[1] - 0.08, q[2] * 0.93, 0.088, 0.085, 0.088, lod ? 4 : 6, lod ? 2 : 4); }
  mb.ea = mb.eb = mb.ec = 0; return mb.build();
}
