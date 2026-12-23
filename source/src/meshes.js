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

// balustrade: marble posts and rails, crystal panels
const BAL = 2.6; // module length
function meshBalPost(lod) {
  const mb = new MB(512); mb.mat = M.TRIM; const b = lod ? 0 : 0.035;
  mb.box(-0.24, 0, -0.24, 0.24, 1.12, 0.24, b, false); mb.box(-0.3, 1.12, -0.3, 0.3, 1.24, 0.3, b * 0.8);
  if (!lod) { mb.box(-0.2, 1.24, -0.2, 0.2, 1.36, 0.2, 0.05); mb.box(-0.28, 0, -0.28, 0.28, 0.16, 0.28, 0.03, false); }
  mb.box(0.24, 0.95, -0.09, BAL - 0.24, 1.06, 0.09, b * 0.7); mb.box(0.24, 0.06, -0.08, BAL - 0.24, 0.17, 0.08, b * 0.7);
  if (!lod) { mb.mat = M.GOLD; mb.box(0.24, 0.9, -0.03, BAL - 0.24, 0.95, 0.03, 0.01); mb.box(0.24, 0.17, -0.03, BAL - 0.24, 0.215, 0.03, 0.01); }
  return mb.build();
}
// lozenge facets across a thin crystal slab
function meshBalPanel(lod) {
  const mb = new MB(512), x0 = 0.26, x1 = BAL - 0.26, y0 = 0.22, y1 = 0.9, n = lod ? 1 : 4, w = (x1 - x0) / n;
  mb.eb = 28; mb.ea = 1; // slab, 0.11 m thick
  for (const f of [1, -1]) for (let k = 0; k < n; k++) {
    const a = x0 + k * w, c = [a + w / 2, (y0 + y1) / 2, f * 0.055], cs = [[a, y0, f * 0.012], [a + w, y0, f * 0.012], [a + w, y1, f * 0.012], [a, y1, f * 0.012]];
    for (let e = 0; e < 4; e++) { const p = cs[e], q = cs[(e + 1) % 4]; let nn = vnorm(vcross([q[0] - p[0], q[1] - p[1], q[2] - p[2]], [c[0] - p[0], c[1] - p[1], c[2] - p[2]])); if (nn[2] * f < 0) nn = nn.map((v) => -v); mb.tri(mb.v(p[0], p[1], p[2], nn[0], nn[1], nn[2]), mb.v(q[0], q[1], q[2], nn[0], nn[1], nn[2]), mb.v(c[0], c[1], c[2], nn[0], nn[1], nn[2])); }
  }
  return mb.build();
}

// bridges
// marble deck (x0, z0) -> (x1, z1) over `arches`, heights ya -> yb with a hump, half width hw, piers to `floor`
function bridge(mb, x0, z0, x1, z1, hw, ya, yb, hump, arches, floor, sea = 0) {
  const L = hypot(x1 - x0, z1 - z0), ux = (x1 - x0) / L, uz = (z1 - z0) / L, vx = -uz, vz = ux;
  const top = (u) => mix(ya, yb, u / L) + hump * sin(PI * u / L), pier = min(1.5, L * 0.06), span = (L - pier * (arches + 1)) / arches, wl = sea ? 0 : WATER;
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
  const P = (u, v, y, nx, ny, nz, ao) => mb.v(x0 + ux * u + vx * v, y, z0 + uz * u + vz * v, ux * nx + vx * nz, ny, uz * nx + vz * nz, ao);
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
    mb.mat = M.PAVE; mb.quad(P(a, -hw + 0.5, ta, 0, 1, 0), P(a, hw - 0.5, ta, 0, 1, 0), P(b, hw - 0.5, tb, 0, 1, 0), P(b, -hw + 0.5, tb, 0, 1, 0));
    mb.mat = M.TRIM;
    for (const sd of [-1, 1]) for (let k = 0; k < EDGE.length - 1; k++) {
      const p = EDGE[k], q = EDGE[k + 1], n0 = EN[k][0], n1 = EN[k][1];
      mb.quad(P(a, sd * (hw + p[0]), ta + p[1], 0, n0[1], sd * n0[0]), P(b, sd * (hw + p[0]), tb + p[1], 0, n0[1], sd * n0[0]), P(b, sd * (hw + q[0]), tb + q[1], 0, n1[1], sd * n1[0]), P(a, sd * (hw + q[0]), ta + q[1], 0, n1[1], sd * n1[0]));
    }
  }
  return { L, ux, uz, vx, vz, top };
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
      P[o + 1] = i === 0 && rd > RIV_GAP - 0.4 ? LAND : terrainH(x, z); E[o + 1] = 255 * (1 - sstep(RIV_SHELF - 5, RIV_SHELF + 6, rd));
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
  const heightAt = (x, z) => {
    let t = atan2(z, x); if (t < 0) t += TAU;
    const fj = t / TAU * NA, j = min(floor(fj), NA - 1), a = fj - j, rel = hypot(x, z) - RB.out(t) - 0.66; if (rel <= 0) return LAND;
    let lo = 0, hi = NR - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (radii[m] <= rel) lo = m; else hi = m; }
    const b = clamp((rel - radii[lo]) / (radii[hi] - radii[lo]), 0, 1), o0 = (lo * W1 + j) * 3 + 1, o1 = (hi * W1 + j) * 3 + 1, h00 = P[o0], h01 = P[o0 + 3], h10 = P[o1], h11 = P[o1 + 3];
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
  return { chunks: out, heightAt, drawnAt: LV > 1 ? (x, z) => drawnK(x, z, 2) : heightAt };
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
// a second set of pigments (eb = PAINT2): 0 turquoise, 1 teal-green dyed cloth, 2 madder red cloth
const PAINT2 = 216, TURQ = 0, TEAL = 1, MADDER = 2;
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
  mb.mat = M.STEP; for (let i = 0; i < 3; i++) mb.box(R * 1.2, -0.6, -R * 0.2, R * 1.2 + 0.4 * (3 - i), 0.15 * i, R * 0.2, 0.02, false);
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
