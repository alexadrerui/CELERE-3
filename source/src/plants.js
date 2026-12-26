// generators: trees, shrubs, vines; walls with arched bays, villas, halls, glass domes
const rUnit = (rng) => { const z = rng() * 2 - 1, a = rng() * TAU, s = sqrt(1 - z * z); return [s * cos(a), z, s * sin(a)]; };
// leaf cards around c, facing out of the crown, shaded with the canopy normal (from `ctr`) and darker inside, so the
// crown reads as a volume. o: tile2 / frac2 (second tile for a share of cards), flat (pine)
function blob(mb, rng, c, rc, n, size, tile, ctr, R, o = {}) {
  for (let i = 0; i < n; i++) {
    const d = rUnit(rng), k = rc * pow(rng(), 0.4), p = [c[0] + d[0] * k, c[1] + d[1] * k * (o.flat || 1), c[2] + d[2] * k];
    const N = vnorm([p[0] - ctr[0], p[1] - ctr[1] + 0.35 * R, p[2] - ctr[2]]), j = rUnit(rng);
    const cn = vnorm([N[0] + j[0] * 0.8, N[1] + j[1] * 0.8, N[2] + j[2] * 0.8]);
    const rt = vnorm(vcross([0.01, 1, 0.02], cn)), up = vcross(cn, rt), s = size * (0.75 + 0.5 * rng()), dist = hypot(p[0] - ctr[0], p[1] - ctr[1], p[2] - ctr[2]) / R;
    mb.mat = M.LEAF + (o.tile2 !== undefined && rng() < o.frac2 ? o.tile2 : tile); mb.ec = rng() * 255 | 0;
    mb.card(p, [rt[0] * s, rt[1] * s, rt[2] * s], [up[0] * s, up[1] * s, up[2] * s], N, clamp(0.28 + 0.78 * sstep(0.15, 1, dist), 0, 1));
  }
}
// tree: leaning trunk, forking boughs, leaf clusters at twig ends; all LODs share one skeleton (same seed)
const SPECIES = {
  olive: { trunk: 2.2, r0: 0.36, lean: 0.5, boughs: 5, spread: 52, len: 3.9, twigs: 5, gnarl: 0.75, lift: 0.12, tile: LT.OLIVE, cards: 34, size: 0.5, clump: 1.35 },
  plane: { trunk: 4.0, r0: 0.42, lean: 0.2, boughs: 6, spread: 44, len: 5.6, twigs: 5, gnarl: 0.45, lift: 0.2, tile: LT.BROAD, cards: 34, size: 0.66, clump: 1.9 },
  pine: { trunk: 9, r0: 0.42, lean: 0.25, boughs: 7, spread: 66, len: 4.8, twigs: 4, gnarl: 0.35, lift: 0.3, tile: LT.PINE, cards: 32, size: 0.72, clump: 1.7, flat: 0.5 },
  bloom: { trunk: 1.7, r0: 0.3, lean: 0.6, boughs: 6, spread: 58, len: 3.6, twigs: 5, gnarl: 0.5, lift: 0.18, tile: LT.BLOSSOM, tile2: LT.BROAD, frac2: 0.25, cards: 30, size: 0.5, clump: 1.35 },
};
// LOD 4 (Low only, for forests on phones): every third cluster, one-segment trunk, ~20 triangles
function meshTree(seed, P, lod) {
  const mb = new MB(4096), rs = RNG(seed), tips = [], sides = [[8, 6, 4], [6, 4, 0], [5, 0, 0], [3, 0, 0], [3, 0, 0]][lod];
  const limb = (p, d, len, rad, lvl) => {
    const n = lvl ? 3 : 4, pts = [[p[0], p[1], p[2], rad]]; let q = p, dir = d;
    for (let i = 1; i <= n; i++) {
      dir = vnorm([dir[0] + (rs() - 0.5) * P.gnarl, dir[1] + (rs() - 0.5) * P.gnarl * 0.5 + (lvl ? P.lift : 0), dir[2] + (rs() - 0.5) * P.gnarl]);
      q = [q[0] + dir[0] * len / n, q[1] + dir[1] * len / n, q[2] + dir[2] * len / n]; pts.push([q[0], q[1], q[2], rad * (1 - 0.5 * i / n)]);
    }
    if (sides[lvl]) { mb.mat = M.BARK; mb.tube(lod > 3 ? [pts[0], pts[n]] : pts, sides[lvl], lod < 4); }
    return { q, dir, pts };
  };
  const tr = limb([0, -0.4, 0], vnorm([(rs() - 0.5) * P.lean, 1, (rs() - 0.5) * P.lean]), P.trunk + 0.4, P.r0, 0), a0 = rs() * TAU;
  for (let b = 0; b < P.boughs; b++) {
    const a = a0 + (b + rs() * 0.5) / P.boughs * TAU, sp = P.spread * (0.75 + 0.5 * rs()) * DEG;
    const d = vnorm([sin(sp) * cos(a) + tr.dir[0] * 0.3, cos(sp), sin(sp) * sin(a) + tr.dir[2] * 0.3]);
    const bo = limb(tr.pts[tr.pts.length - 1 - (b % 2)], d, P.len * (0.8 + 0.4 * rs()), P.r0 * 0.5, 1);
    for (let k = 0; k < P.twigs; k++) {
      const f = bo.pts[1 + (k % 3)], ta = rs() * TAU, td = vnorm([d[0] * 0.5 + cos(ta) * 0.8, 0.3 + rs() * 0.5, d[2] * 0.5 + sin(ta) * 0.8]);
      const tw = limb(f, td, P.len * 0.5 * (0.7 + 0.6 * rs()), P.r0 * 0.2, 2); tips.push(tw.q, tw.pts[2]);
    }
    tips.push(bo.q);
  }
  const ctr = [0, 0, 0]; for (const t of tips) { ctr[0] += t[0] / tips.length; ctr[1] += t[1] / tips.length; ctr[2] += t[2] / tips.length; }
  let R = 0; for (const t of tips) R = max(R, hypot(t[0] - ctr[0], t[1] - ctr[1], t[2] - ctr[2])); R += P.clump;
  // each cluster has its own seed, so coarser LODs keep the finer one's first cards, only larger: a level change thins
  // the crown instead of reshuffling it. Low: cards smaller (LEAFK); the material cuts leaves fatter to compensate.
  const nC = [P.cards, ceil(P.cards / 3), max(1, round(P.cards / 10)), 1, 1][lod], sz = P.size * [1, 1.6, 2.7, 4.6, 7.6][lod] * LEAFK;
  tips.forEach((t, ti) => { if (lod > 2 && ti % (lod > 3 ? 9 : 3)) return; blob(mb, RNG(seed * 7919 + ti * 131 + 17), t, P.clump, nC, sz, P.tile, ctr, R, P); });
  return mb.build();
}
// date palm: a slender trunk curving out of its lean, a dark boss of old frond bases, a crown of arching pinnate fronds
// in a phyllotactic spiral, young ones raised, old ones drooping. Each frond is two strips in a shallow V along its
// arc, carrying the frond tile (LT.FROND) from base to tip. Card i is the same at every LOD (coarser: fewer, coarser arcs).
function meshPalm(seed, lod) {
  const mb = new MB(2048), rng = RNG(seed), H = 10.5 + 3 * rng(), lean = 0.12 + 0.2 * rng(), la = rng() * TAU, n = lod > 2 ? 2 : 7, tp = [];
  for (let i = 0; i <= n; i++) { const t = i / n, b = lean * H * (t * 0.7 + 0.3 * t * t); tp.push([cos(la) * b, -0.4 + t * (H + 0.4), sin(la) * b, (i ? 0.27 - 0.07 * t : 0.42)]); }
  mb.mat = M.BARK; mb.tube(tp, [9, 7, 5, 3, 3][lod], false);
  const top = tp[n];
  mb.mat = M.CORE; mb.tube([[top[0], top[1] - 0.9, top[2], 0.3], [top[0], top[1] - 0.2, top[2], 0.48], [top[0], top[1] + 0.35, top[2], 0.32], [top[0], top[1] + 0.7, top[2], 0.08]], lod > 1 ? 4 : 7, false);
  const nf = [26, 18, 12, 7, 5][lod], S = [6, 4, 2, 1, 1][lod], hw = 0.95 * [1, 1.08, 1.2, 1.4, 1.5][lod];
  mb.mat = M.LEAF + LT.FROND;
  for (let f = 0; f < nf; f++) {
    const R = [rng(), rng(), rng(), rng(), rng()], a = f * 2.39996 + R[0] * 0.4, age = f / nf, el = (62 - 105 * pow(age, 0.85) + (R[1] - 0.5) * 20) * DEG;
    const L = (3.9 + 1.4 * R[2]) * (age > 0.85 ? 0.85 : 1), droop = (0.35 + 0.5 * R[3]) * (0.5 + age), ca = cos(a), sa = sin(a), side = [-sa, 0, ca];
    const ao = 0.55 + 0.45 * (1 - age);
    let p = [top[0] + ca * 0.3, top[1] + 0.25 - age * 0.5, top[2] + sa * 0.3], prev = null;
    mb.ec = R[4] * 255 | 0;
    for (let k = 0; k <= S; k++) {
      const s = k / S, e = el - droop * s * s, d = [cos(e) * ca, sin(e), cos(e) * sa], w = hw * pow(sin(PI * min(0.97, 0.08 + s * 0.92)), 0.5);
      if (k) p = [p[0] + d[0] * L / S, p[1] + d[1] * L / S, p[2] + d[2] * L / S];
      // the V: each half rises 22 degrees out of the frond's plane
      const up = vnorm(vcross(side, d)), Nn = vnorm([ca * 0.5 + up[0], up[1] + 0.4, sa * 0.5 + up[2]]), wv = (sd) => [p[0] + (side[0] * 0.93 * sd + up[0] * 0.37) * w, p[1] + (side[1] * 0.93 * sd + up[1] * 0.37) * w, p[2] + (side[2] * 0.93 * sd + up[2] * 0.37) * w];
      mb.eb = round(255 * (1 - s));
      const l = wv(-1), r = wv(1);
      mb.ea = 0; const A = mb.v(l[0], l[1], l[2], Nn[0], Nn[1], Nn[2], ao); mb.ea = 128; const B = mb.v(p[0], p[1], p[2], Nn[0], Nn[1], Nn[2], ao); mb.ea = 255; const C = mb.v(r[0], r[1], r[2], Nn[0], Nn[1], Nn[2], ao);
      if (prev) { mb.quad(prev[0], prev[1], B, A); mb.quad(prev[1], prev[2], C, B); }
      prev = [A, B, C];
    }
  }
  mb.ea = mb.eb = mb.ec = 0;
  return mb.build();
}
// shrub or flower mound: hollow low dome of cards (o.up: upright cards, the lavender's spikes)
function meshShrub(seed, R, H, tile, n, size, o = {}) {
  const mb = new MB(512), rng = RNG(seed);
  for (let i = 0; i < n; i++) {
    const d = rUnit(rng); d[1] = abs(d[1]); const k = 0.55 + 0.45 * rng(), p = [d[0] * R * k, 0.12 + d[1] * H * k, d[2] * R * k], N = vnorm([d[0], d[1] + 0.5, d[2]]), j = rUnit(rng);
    const cn = o.up ? vnorm([d[0] + j[0] * 0.4, 0.05, d[2] + j[2] * 0.4]) : vnorm([N[0] + j[0] * 0.7, N[1] + j[1] * 0.5, N[2] + j[2] * 0.7]);
    const rt = vnorm(vcross([0.01, 1, 0.02], cn)), up = vcross(cn, rt), s = size * (0.8 + 0.4 * rng());
    mb.mat = M.LEAF + (o.tile2 !== undefined && rng() < o.frac2 ? o.tile2 : tile); mb.ec = rng() * 255 | 0;
    mb.card(p, [rt[0] * s, rt[1] * s, rt[2] * s], [up[0] * s, up[1] * s, up[2] * s], N, 0.4 + 0.6 * k * (0.4 + 0.6 * d[1]));
  }
  return mb.build();
}
// vine: a mass lying on a wall (+z away from it), origin at the wall's top outer edge. Half the cards are a two-layer
// carpet on the face; a sixth each: flat on top, propped on top, trailing fringe below. The face is 4-10 cm behind
// z = 0 down to a cornice ~1 m below. Card i is the same at every LOD (coarser keeps the first n, `big` x larger).
// Cards are rolled and stretched (`roll`): same-way-up squares read as blocks.
const roll = (r, u, a, sr, su) => { const c = cos(a), s = sin(a); return [[(r[0] * c + u[0] * s) * sr, (r[1] * c + u[1] * s) * sr, (r[2] * c + u[2] * s) * sr], [(u[0] * c - r[0] * s) * su, (u[1] * c - r[1] * s) * su, (u[2] * c - r[2] * s) * su]]; };
function meshVine(seed, W, drop, n, flower, big = 1) {
  const mb = new MB(512), rng = RNG(seed), LEAF = M.LEAF + LT.VLEAF, BLOSSOM = M.LEAF + LT.VBLOSSOM;
  for (let i = 0; i < n; i++) {
    // evenly spread, not random: a carpet must have no holes
    const R = [rng(), rng(), rng(), rng(), rng(), rng(), rng()], u = i * 0.6180339 + R[0] * 0.12, x = (u - floor(u) - 0.5) * W, kind = i % 6;
    // how far down the mass reaches, varying along the wall
    const D = drop * (0.35 + 0.65 * (0.5 + 0.5 * sin(x * 2.3 + seed) * sin(x * 5.1 + seed * 2))), hs = 0.37 * big * (0.85 + 0.3 * R[2]);
    const zf = (y) => (y > -1.45 ? 0.1 : -0.04) + 0.05 * R[4];
    // card with plane normal nn, rolled by `a`
    const flat = (p, nn, a, hw, hh, N, ao) => { const rt = vnorm(vcross(abs(nn[1]) > 0.9 ? [0, 0, 1] : [0, 1, 0], nn)), up = vcross(nn, rt), ax = roll(rt, up, a, hw, hh); mb.card(p, ax[0], ax[1], N, ao); };
    mb.ec = R[6] * 255 | 0;
    if (kind === 1) { // lying on the top, a little over its outer edge
      const a = R[3] * TAU, t = 0.12 + 0.22 * R[5];
      mb.mat = R[6] < flower ? BLOSSOM : LEAF;
      flat([x, 0.05 + 0.05 * R[1], -0.2 + 0.2 * (R[4] - 0.5)], vnorm([sin(a) * t, 1, cos(a) * t]), R[5] * TAU, hs, hs, [0, 1, 0.35], 1);
    } else if (kind === 5) { // propped on the top at a low angle (upright cards are paper-thin from above)
      const yaw = (R[3] - 0.5) * 2.4, th = 0.95 + 0.35 * R[5], c = cos(th);
      mb.mat = R[6] < min(1, flower * 2) ? BLOSSOM : LEAF;
      flat([x, 0.02 + hs * c * 0.75, -0.2 + 0.16 * (R[4] - 0.5)], [sin(yaw) * c, sin(th), cos(yaw) * c], R[1] * TAU, hs, hs, vnorm([sin(yaw) * 0.4, 1, 0.5]), 0.9);
    } else if (kind === 3) { // fringe: trailing stems below the carpet
      const hw = hs * 1.1, hh = hw * (1 + 0.5 * R[1]), yc = -(0.5 + 0.2 * R[5]) * D - hh * 0.35, yaw = (R[3] - 0.5) * 0.5;
      mb.mat = M.LEAF + LT.TRAIL;
      mb.card([x, yc, zf(yc) + 0.02], [hw * cos(yaw), 0, -hw * sin(yaw)], [0, hh, 0], vnorm([sin(yaw) * 0.5, 0.35, 1]), 0.6 + 0.4 * R[5]);
    } else { // carpet: shingled, top edge at the wall, lower edge out, for thickness
      const yc = 0.08 - hs * 0.7 - R[1] * max(0.7 * D - hs * 1.2, 0), yaw = (R[3] - 0.5) * 0.6, lean = 0.16 + 0.26 * R[6], cl = cos(lean);
      mb.mat = R[6] < flower * 1.3 ? BLOSSOM : LEAF;
      flat([x, yc, zf(yc) + hs * sin(lean) * 0.8], [sin(yaw) * cl, sin(lean), cos(yaw) * cl], R[5] * TAU, hs, hs, vnorm([sin(yaw) * 0.5, 0.35, 1]), (0.55 + 0.45 * R[5]) * (i % 4 ? 1 : 0.75));
    }
  }
  return mb.build();
}
// field hedge: bushes 6.2 m along x, cards over a dark body (card i the same at every LOD)
function meshHedge(seed, lod) {
  const mb = new MB(512), rng = RNG(seed * 13 + 5), L = 6.2, n = [84, 28, 8][lod], size = 0.44 * [1, 1.7, 3.3][lod];
  if (lod < 2) { mb.mat = M.CORE; mb.box(-L / 2 + 0.25, -0.3, -0.34, L / 2 - 0.25, 1.0, 0.34, 0.3, false); }
  for (let i = 0; i < n; i++) {
    const R = [rng(), rng(), rng(), rng(), rng(), rng()], u = i * 0.6180339 + R[0] * 0.1, x = (u - floor(u) - 0.5) * L, a = R[1] * PI, k = 0.62 + 0.38 * R[2];
    const hgt = 1.25 + 0.3 * sin(x * 1.7 + seed * 3) + 0.25 * R[3], d = [0, sin(a), cos(a)], p = [x, 0.1 + d[1] * hgt * k, d[2] * 0.66 * k], j = rUnit(rng);
    const N = vnorm([(R[4] - 0.5) * 0.7, d[1] + 0.45, d[2]]), cn = vnorm([N[0] + j[0] * 0.7, N[1] + j[1] * 0.5, N[2] + j[2] * 0.7]), rt = vnorm(vcross([0.01, 1, 0.02], cn)), up = vcross(cn, rt), s = size * (0.8 + 0.4 * R[5]);
    mb.mat = M.LEAF + LT.BROAD; mb.ec = rng() * 255 | 0;
    mb.card(p, [rt[0] * s, rt[1] * s, rt[2] * s], [up[0] * s, up[1] * s, up[2] * s], N, 0.4 + 0.6 * k * (0.4 + 0.6 * d[1]));
  }
  return mb.build();
}
// dry-stone field wall, 6.2 m along x, sunk 0.5 m to follow slopes
function meshFieldWall() { const mb = new MB(128); mb.mat = M.ROCK; if (LV > 1) { mb.box(-3.1, -0.5, -0.33, 3.1, 1.05, 0.33, 0, false); return mb.build(); } mb.box(-3.1, -0.5, -0.3, 3.1, 0.9, 0.3, 0.08, false); mb.box(-3.1, 0.9, -0.36, 3.1, 1.05, 0.36, 0.06); return mb.build(); }
// farmstead on a paved yard: house, barn with a wide door, often a round store with a cupola; plaster, flat roofs
function meshFarm(seed, lod) {
  const mb = new MB(4096), rng = RNG(seed * 77 + 3), blank = { t: 0 };
  mb.mat = M.TERRACE; mb.lathe([[11, -2], [11, 0.1], [10.9, 0.16], [0, 0.16]], { seg: lod ? 10 : 18 });
  const house = rrect(-2.6, -1.2, 3.6 + rng() * 1.4, 2.6 + rng() * 0.8, 0.5);
  volume(mb, house, 0.16, [3.3], 2.8, (fi, i, n) => (fi === 2 && i === (n >> 1) ? DOOR : h2(seed + fi, i) < 0.3 ? blank : WIN), { lod });
  const barn = rrect(5.2, 1.4, 2.5 + rng() * 0.8, 3.3 + rng() * 1.1, 0.4);
  volume(mb, barn, 0.16, [4.4], 3.2, (fi, i, n) => (fi === 4 && i === (n >> 1) ? { t: 3, m: 0.5, s: 0.02, hs: 2.6, d: 0.4 } : blank), { lod });
  if (rng() < 0.7) { const gx = -5 + rng() * 2, gz = 5.6, top = volume(mb, [fRound(gx, gz, 2.1, 0, TAU)], 0.16, [4.6], 1.1, () => blank, { lod }); cupola(mb, gx, top, gz, 1.1, lod); }
  return mb.build();
}
function meshPlanter(lod) {
  const mb = new MB(256); mb.mat = M.TRIM; mb.box(-1.2, 0, -0.42, 1.2, 0.62, 0.42, lod ? 0 : 0.05, false); mb.box(-1.26, 0.62, -0.48, 1.26, 0.74, 0.48, lod ? 0 : 0.04);
  mb.mat = M.CORE; mb.box(-1.1, 0.7, -0.34, 1.1, 0.78, 0.34, 0);
  return mb.build();
}
// tree bed: a square of grass in a moulded stone kerb, for the trees that stand on paving (origin at the paving; the trunk
// goes through it). Grass is CORE with eb 255; close by, blades stand on it (each drawn from both sides)
const BED = { half: 1.3, y: 0.27 };
function meshTreeBed(lod) {
  const mb = new MB(1024), r = Math.SQRT2 * BED.half, y = BED.y, P = [[r, -0.1, M.TRIM], [r, 0.09], [r - 0.07, 0.13], [r - 0.07, 0.29], [r - 0.12, 0.34], [r - 0.32, 0.34], [r - 0.36, 0.3], [r - 0.36, y - 0.05]];
  mb.lathe(lod ? [P[0], [r, 0.34, M.TRIM], [r - 0.36, 0.34], [r - 0.36, y - 0.05]] : P, { seg: 4, a0: PI / 4, a1: PI / 4 + TAU, flat: true });
  mb.mat = M.CORE; mb.eb = 255; const h = BED.half - 0.24; mb.poly([[-h, y, -h], [-h, y, h], [h, y, h], [h, y, -h]], [0, 1, 0], 0.8);
  if (!lod) {
    const rng = RNG(77);
    for (let i = 0; i < 230; i++) {
      const x = (rng() * 2 - 1) * (h - 0.03), z = (rng() * 2 - 1) * (h - 0.03), a = rng() * TAU, c = cos(a) * 0.02, s = sin(a) * 0.02, H = 0.08 + 0.14 * rng(), lx = (rng() - 0.5) * H, lz = (rng() - 0.5) * H;
      for (const k of [-1, 1]) { const nx = -s * 30 * k, nz = c * 30 * k; mb.tri(mb.v(x - c, y - 0.01, z - s, nx, 1, nz, 0.55), mb.v(x + c, y - 0.01, z + s, nx, 1, nz, 0.55), mb.v(x + lx, y + H, z + lz, nx, 1, nz, 1)); }
    }
  }
  return mb.build();
}
// water landing: steps from the coping down to the water between cheek walls (+z = water)
function meshLanding(lod) {
  const mb = new MB(1024), w = 2.6, n = 21, ze = 0.3 + n * 0.3, top = (z) => -max(z - 0.3, 0) * 0.6 + 0.3;
  mb.mat = M.TRIM; mb.box(-w - 0.4, -0.3, -0.9, w + 0.4, 0.04, 0.3, 0.03);
  mb.box(-w - 0.4, -0.45, -1.36, w + 0.4, -0.1, -0.88, 0.03); // and a step up to it from the land
  mb.mat = M.STEP;
  // ramp from afar, as meshPodiumStair
  if (lod) { mb.eb = 255; mb.quad(mb.v(-w, 0, 0.3, 0, 1, 0, 0.85), mb.v(w, 0, 0.3, 0, 1, 0, 0.85), mb.v(w, -n * 0.18, ze, 0, 1, 0, 0.85), mb.v(-w, -n * 0.18, ze, 0, 1, 0, 0.85)); mb.eb = 0; }
  else for (let i = 0; i < n; i++) {
    const z = 0.3 + i * 0.3, y = -i * 0.18;
    mb.quad(mb.v(-w, y, z, 0, 1, 0, 0.8), mb.v(w, y, z, 0, 1, 0, 0.8), mb.v(w, y, z + 0.3, 0, 1, 0), mb.v(-w, y, z + 0.3, 0, 1, 0));
    mb.quad(mb.v(-w, y, z + 0.3, 0, 0, 1), mb.v(w, y, z + 0.3, 0, 0, 1), mb.v(w, y - 0.18, z + 0.3, 0, 0, 1, 0.7), mb.v(-w, y - 0.18, z + 0.3, 0, 0, 1, 0.7));
  }
  mb.mat = M.QUAY; mb.quad(mb.v(-w - 0.4, -n * 0.18, ze, 0, 0, 1), mb.v(w + 0.4, -n * 0.18, ze, 0, 0, 1), mb.v(w + 0.4, -7.4, ze, 0, 0, 1, 0.6), mb.v(-w - 0.4, -7.4, ze, 0, 0, 1, 0.6));
  for (const sd of [-1, 1]) {
    const xi = sd * w, xo = sd * (w + 0.4);
    for (let k = 0; k < 7; k++) {
      const za = mix(0.3, ze, k / 7), zb = mix(0.3, ze, (k + 1) / 7), ya = top(za), yb = top(zb);
      mb.mat = M.QUAY; mb.quad(mb.v(xo, ya, za, sd, 0, 0), mb.v(xo, yb, zb, sd, 0, 0), mb.v(xo, -7.4, zb, sd, 0, 0, 0.6), mb.v(xo, -7.4, za, sd, 0, 0, 0.6));
      mb.mat = M.TRIM; mb.quad(mb.v(xi, ya, za, -sd, 0, 0), mb.v(xi, yb, zb, -sd, 0, 0), mb.v(xi, yb - 0.5, zb, -sd, 0, 0, 0.7), mb.v(xi, ya - 0.5, za, -sd, 0, 0, 0.7));
      mb.quad(mb.v(xi, ya, za, -sd * 0.3, 1, 0.3), mb.v(xi, yb, zb, -sd * 0.3, 1, 0.3), mb.v(xo, yb, zb, sd * 0.3, 1, 0.3), mb.v(xo, ya, za, sd * 0.3, 1, 0.3));
    }
  }
  return mb.build();
}
function meshUrn() { const mb = new MB(256); mb.mat = M.TRIM; mb.lathe([[0.26, 0], [0.3, 0.05], [0.3, 0.1], [0.16, 0.2], [0.2, 0.34], [0.42, 0.62], [0.47, 0.84], [0.4, 0.98], [0.44, 1.04], [0.4, 1.08], [0.3, 1.02]], { seg: 12 }); return mb.build(); }
// what grows in the urns (its foot is the urn's), plants of dry land, leaf by leaf: 0 aloe with its flower spikes, 1 a
// broad blue-grey aloe, 2 a tuft of dry grass with plumes
function meshDryPlant(kind, lod) {
  const mb = new MB(4096), rng = RNG(401 + kind), y0 = 1.0; mb.mat = M.CORE; mb.lathe([[0.345, y0 - 0.02], [0.22, y0 + 0.03], [0, y0 + 0.05]], { seg: lod ? 6 : 12 }); mb.mat = M.LEAF + LT.BLADE;
  // a leaf from p: heading a, rising at el, bending by `bend` to its tip; L long, w half wide, t half thick, hollowed above
  const leaf = (p, a, el, bend, L, w, t, S, ao, taper) => {
    const ca = cos(a), sa = sin(a), side = [-sa, 0, ca]; mb.ec = rng() * 255 | 0; let prev = null;
    for (let k = 0; k <= S; k++) {
      const s = k / S, e = el - bend * s * s, d = [cos(e) * ca, sin(e), cos(e) * sa], up = [-sin(e) * ca, cos(e), -sin(e) * sa], W = w * (taper ? min(1, 0.6 + s * 2) * pow(1 - s, 0.62) : (1 - s * 0.92)) + 0.002, T = t * (1 - s) + 0.001;
      if (k) p = [p[0] + d[0] * L / S, p[1] + d[1] * L / S, p[2] + d[2] * L / S];
      const P = (u, h, nu, nh, tu) => { mb.ea = round(255 * tu); mb.eb = round(255 * (0.82 - 0.64 * s)); return mb.v(p[0] + side[0] * u + up[0] * h, p[1] + up[1] * h, p[2] + side[2] * u + up[2] * h, side[0] * nu + up[0] * nh, up[1] * nh, side[2] * nu + up[2] * nh, ao * (0.55 + 0.45 * min(1, s * 2.5))); };
      const c = t ? [P(-W, T, -0.7, 0.6, 0.2), P(0, 0, 0, 1, 0.31), P(W, T, 0.7, 0.6, 0.42), P(0, -T * 1.6, 0, -1, 0.31)] : [P(-W, 0, -0.3, 1, 0.2), P(W, 0, 0.3, 1, 0.42)];
      if (prev) for (let i = 0; i < (t ? 4 : 1); i++) { const j = (i + 1) % c.length; mb.quad(prev[i], prev[j], c[j], c[i]); }
      prev = c;
    }
    return p;
  };
  // a flower: a small spindle hanging or standing at p along d
  const bud = (p, d, L, r) => { mb.ec = rng() * 255 | 0; const x = vnorm(vcross(d, [0.3, 0.2, 0.93])), z = vcross(d, x), n = lod ? 3 : 4, V = (q, N, v) => { mb.ea = round(255 * (0.6 + 0.2 * v)); mb.eb = 128; return mb.v(...q, ...N, 1); }, a = V(p, d.map((v) => -v), 0), b = V(p.map((v, i) => v + d[i] * L), d, 1), R = [];
    for (let i = 0; i < n; i++) { const t = i / n * TAU, N = x.map((v, k) => v * cos(t) + z[k] * sin(t)); R.push(V(p.map((v, k) => v + d[k] * L * 0.55 + N[k] * r), N, 0.5)); }
    for (let i = 0; i < n; i++) { const j = (i + 1) % n; mb.tri(a, R[i], R[j]); mb.tri(b, R[j], R[i]); } };
  if (kind < 2) {
    const n = [19, 24][kind], S = lod ? 2 : 6;
    for (let i = 0; i < n; i++) { // oldest and lowest first, the young upright in the middle
      const g = i / (n - 1), a = i * 2.39996 + (rng() - 0.5) * 0.3, r = 0.13 * (1 - g), p = [cos(a) * r, y0 + 0.02 + 0.05 * g, sin(a) * r];
      if (kind) leaf(p, a, (24 + 58 * g + 8 * rng()) * DEG, (0.05 + 0.2 * (1 - g)) - 0.25 * (1 - g), 0.68 - 0.18 * g + 0.07 * rng(), 0.1 - 0.034 * g, 0.024, S, 0.6 + 0.4 * g, true);
      else leaf(p, a, (46 + 38 * g + 8 * rng()) * DEG, 0.75 * (1 - g) + 0.15 * rng(), 0.62 + 0.14 * g + 0.1 * rng(), 0.043, 0.022, S, 0.6 + 0.4 * g, false);
    }
    if (!kind) for (let q = 0; q < 2; q++) { const a = 1.1 + q * 2.6, H = 1.12 - q * 0.2, p = [cos(a) * 0.05, y0, sin(a) * 0.05], e = leaf(p, a, 80 * DEG, -0.12, H, 0.013, 0.012, lod ? 2 : 4, 1, false), m = lod ? 9 : 26;
      for (let i = 0; i < m; i++) { const s = 0.66 + 0.33 * i / m, t = i * 2.4, c = [mix(p[0], e[0], s), mix(p[1], e[1], s), mix(p[2], e[2], s)], k = 1.25 - (s - 0.66) * 2.2; bud(c, vnorm([cos(t), -0.9 + (s - 0.66) * 4.4, sin(t)]), 0.075 * k, (lod ? 0.026 : 0.014) * k); } }
  } else {
    const n = lod ? 34 : 110; for (let i = 0; i < n; i++) { const a = i * 2.39996 + rng(), g = rng(), r = 0.2 * sqrt(rng()); leaf([cos(a) * r, y0, sin(a) * r], a + (rng() - 0.5) * 0.8, (58 + 30 * g) * DEG, 0.7 + 1.3 * (1 - g) * rng(), 0.55 + 0.42 * rng(), lod ? 0.017 : 0.0085, 0, lod ? 3 : 5, 0.6 + 0.4 * rng(), false); }
    for (let i = 0; i < 9; i++) { const a = i * 2.39996 + 0.4, p = [cos(a) * 0.08, y0, sin(a) * 0.08], L = 0.95 + 0.25 * rng(), el = (68 + 16 * rng()) * DEG, e = leaf(p, a, el, 0.35, L, 0.006, 0, 4, 1, false), d = vnorm([cos(a) * 0.55, 1, sin(a) * 0.55]), m = lod ? 1 : 7;
      if (lod) bud(e, d, 0.26, 0.03); else for (let k = 0; k < m; k++) { const q = d.map((v, j) => e[j] + v * (k * 0.03 - 0.05)), t = k * 2.2; bud(q, vnorm([d[0] + cos(t) * 0.4, d[1], d[2] + sin(t) * 0.4]), 0.085, 0.013); } }
  }
  mb.ea = mb.eb = mb.ec = 0; return mb.build();
}
// shore boulder: a noise-pushed sphere (n rings; Low: 4)
// the cave the lake's stream comes out of (damWorks): an outcrop against the cliff with a tunnel into it, one sheet of
// rock from the tunnel's dark end out over the brow and back into the mountain. Rows [distance in, half width, crown,
// foot, roughness, occlusion]; x, z from the mouth, y from the water. In the mountain's own rock (TERRAIN, steep)
// the ground against a quay end's wall (sd: which), which the coarse land falls short of: from the wall, along its flights,
// to a small beach at its foot; it eases into the land (its height as drawn, `land`) some 14 m out and dips under it.
// x, z from c
function meshQuayBank(sd, c, land, look) {
  const a = PI / 2 + sd * QUAY_END, co = cos(a), si = sin(a), tx = -si * sd, tz = co * sd, mb = new MB(4096), G = [], W = [0.3, 0.9, 1.7, 2.6, 3.6, 4.8, 6.2, 8, 10, 12, 14, 16]; mb.mat = M.TERRAIN;
  const S = (r) => { let y = 0; for (let k = -4; k <= 4; k++) y += quayY(r + k * 1.3) / 9; y = min(y - 0.25, quayY(r) + 0.1); return mix(y, 0.9 - (r - 479.5) * 0.27, sstep(473, 481, r)); };
  for (let r = 442; r <= 491; r += LV > 1 ? 2 : 1) G.push(W.map((w, j) => {
    const x = r * co + tx * w, z = r * si + tz * w, g = 0.7 * (1 - sstep(8, 12, w)), h = max(land(x, z), land(x + g, z), land(x - g, z), land(x, z + g), land(x, z - g)), s = S(r) + (fbm(x / 5, z / 5, 2) - 0.5) * 0.5 * sstep(0.5, 3, w) * sstep(444, 450, r), e = sstep(442, 446, r);
    return [x - c[0], h + 0.05 + max(0, s - h - 0.05) * (1 - sstep(2, 14, w)) * e - (j === W.length - 1 ? 1.2 : 0) - (1 - e) * 0.5 - 4 * sstep(488, 491, r), z - c[1]]; }));
  const n = W.length, id = G.map((q, i) => q.map((p, j) => { const A = G[min(i + 1, G.length - 1)][j], B = G[max(i - 1, 0)][j], C = q[min(j + 1, n - 1)], D = q[max(j - 1, 0)]; let N = vnorm(vcross([C[0] - D[0], C[1] - D[1], C[2] - D[2]], [A[0] - B[0], A[1] - B[1], A[2] - B[2]])); if (N[1] < 0) N = N.map((v) => -v); // (towards its edge it takes the land's own look, so no line shows where it ends)
    const k = sstep(5, 12, W[j]), L = look(p[0] + c[0], p[2] + c[1]), h = mix(128, L[3], k); mb.ea = round(mix(clamp((1 - N[1]) * 400, 0, 255), L[1], k)); mb.eb = round(L[2] * k); mb.ec = round(h); return mb.v(...p, ...vnorm(N.map((v, q) => mix(v, L[0][q], k))), 1 - 0.3 * clamp((h - 128) / 90, 0, 1)); }));
  for (let i = 0; i + 1 < G.length; i++) for (let j = 0; j + 1 < n; j++) { const q = [id[i][j], id[i][j + 1], id[i + 1][j + 1], id[i + 1][j]]; mb.quad(...(sd > 0 ? q : q.reverse())); }
  return mb.build();
}
// the bank round the west quay between its terrace's wall and the walk at its foot (WQW), over the land where that lies
// lower: angles a0..a1 from the quay's centre, eased into the land (`land`, with its `look`) near its end e (the other is
// the steps' side). x, z from the centre
const WQW = { r0: 48.6, r1: 52, y: 1.54, a: [[290, 308, 318], [205, 117, 107]] }; // the walk: from the steps' sides (degrees) to where it runs into the beach; the bank's end
const wqBank = (r) => 1.3 + 7.4 * (1 - sstep(25, 46, r));
const wqY = (x, z, land) => { const r = hypot(x - WQ[0], z - WQ[1]), g = land(x, z); return max(g, wqBank(r) + (fbm(x / 6, z / 6, 2) - 0.5) * 0.9 * sstep(25, 30, r) * sstep(48, 42, r)); };
function meshWestBank(a0, e, land, look) {
  const n = ceil(abs(e - a0) * 24.3 * DEG / (LV > 1 ? 2.5 : 1.4)), R = []; for (let r = 24.1; r < 48.9; r += LV > 1 ? 2.05 : 1.23) R.push(r); R.push(48.95);
  const mb = new MB(4096), G = []; mb.mat = M.TERRAIN;
  for (let i = 0; i <= n; i++) { const a = mix(a0, e, i / n) * DEG, end = sstep(0.3, 0.9, i / n); G.push(R.map((r) => {
    const x = WQ[0] + r * cos(a), z = WQ[1] + r * sin(a), g = 0.8 * (1 - end), h = max(land(x + g, z), land(x - g, z), land(x, z + g), land(x, z - g)); const y = wqY(x, z, land); return [x, max(y, h) + 0.06 - 0.9 * sstep(0.9, 1, i / n), z, max(end, sstep(0.9, 0.1, y - land(x, z)))]; })); }
  const m = R.length, id = G.map((q, i) => q.map((p, j) => { const A = G[min(i + 1, n)][j], B = G[max(i - 1, 0)][j], C = q[min(j + 1, m - 1)], D = q[max(j - 1, 0)]; let N = vnorm(vcross([C[0] - D[0], C[1] - D[1], C[2] - D[2]], [A[0] - B[0], A[1] - B[1], A[2] - B[2]])); if (N[1] < 0) N = N.map((v) => -v);
    const L = look(p[0], p[2]), k = p[3], h = mix(128, L[3], k); mb.ea = round(mix(clamp((1 - N[1]) * 260, 0, 255), L[1], k)); mb.eb = round(L[2] * k); mb.ec = round(h); return mb.v(p[0] - WQ[0], p[1], p[2] - WQ[1], ...vnorm(N.map((v, q) => mix(v, L[0][q], k))), 1 - 0.3 * clamp((h - 128) / 90, 0, 1)); }));
  for (let i = 0; i < n; i++) for (let j = 0; j + 1 < m; j++) { const q = [id[i][j], id[i][j + 1], id[i + 1][j + 1], id[i + 1][j]]; mb.quad(...(e < a0 ? q : q.reverse())); }
  return mb.build();
}
// the walk itself, on from the lowest step's landing both ways
function meshWestWalk() {
  const mb = new MB(4096), { r0, r1, y } = WQW; mb.ea = 255;
  for (const [a, b] of WQW.a) { const lo = min(a, b) * DEG, hi = max(a, b) * DEG;
    mb.lathe([[r1, -7, M.QUAY], [r1, y - 0.1, M.TRIM], [r1 - 0.1, y, M.PAVE], [r0 + 0.35, y, M.TRIM], [r0 + 0.35, y + 0.3], [r0 - 0.1, y + 0.3], [r0 - 0.1, y - 1]], { seg: ceil((hi - lo) * r1 / 1.9), a0: lo, a1: hi });
    const c = cos(b * DEG), s = sin(b * DEG), k = b > a ? 1 : -1; mb.mat = M.QUAY; mb.poly([[r0, y - 7], [r0, y], [r1, y], [r1, y - 7]].map(([r, v]) => [r * c, v, r * s]), [-s * k, 0, c * k]); }
  mb.ea = 0; return mb.build();
}
// the gorge below the stream's cave, x, z from the cave's mouth c: a sheet of the mountain's rock along the stream, over a pit
// in the coarse land. Across it: the bed, ledgy walls, and the land as it was about them, dipping out of sight at its edges
function meshGorge(c, land) {
  const W = damWorks(), F = W.feed, lo = LV > 1, mb = new MB(8192), G = [], T = lo ? [0, 0.4, 0.75, 1] : [0, 0.12, 0.27, 0.42, 0.57, 0.72, 0.86, 1], O = lo ? [2, 8, 15, 24] : [1.2, 3.5, 7, 12, 18, 24]; mb.mat = M.TERRAIN;
  for (let e = GORGE.a1; e <= GORGE.b1; e += lo ? 4 : e > 50 && e < 74 ? 1 : 2) {
    const d = W.len - e; let i = 1; while (F[i][2] < d) i++; const a = F[i - 1], b = F[i], t = (d - a[2]) / (b[2] - a[2]), A = F[max(0, i - 5)], B = F[min(F.length - 1, i + 4)], l = hypot(B[0] - A[0], B[1] - A[1]), nx = (B[1] - A[1]) / l, nz = -(B[0] - A[0]) / l;
    const x = mix(a[0], b[0], t), z = mix(a[1], b[1], t), was = mix(a[4], b[4], t), L = min(was, gorgeY(e)), D = was - L, bed = min(L, gorgeY(e + 1.6)), k = sstep(0, 2.5, D), end = sstep(0, 5, min(e - GORGE.a1, GORGE.b1 - e)), row = [];
    const at = (sd, o, y, s, ao) => { const X = x + nx * o * sd, Z = z + nz * o * sd; const H = land(X, Z) + 0.3 - 1.9 * (1 - end); row.push([X - c.x, (s ? H - (s - 1) * (lo ? 5 : 2.2) : mix(H, y, k)) - c.y, Z - c.z, s ? 255 * damWet(X, Z) : 0, ao]); };
    for (const sd of [-1, 1]) {
      const w0 = 6.4 + (fbm(e / 9 + sd * 7, 2.7, 2) - 0.5) * 2.6, w1 = w0 + 1.6 + D * 0.27, half = [];
      const wall = T.map((t) => { const o = mix(w0, w1, t), X = x + nx * o * sd, Z = z + nz * o * sd, y0 = mix(L - 0.4, max(land(X, Z), was + 0.3), t), q = (y0 + 2 * fbm(X / 13, Z / 13, 2)) / 3.1, led = sstep(0, 0.7, q - floor(q)) - 0.5, r = sin(PI * t) * min(1, D / 6) * ((fbm(X / 9 + y0 / 7, Z / 9 - y0 / 9, 3) - 0.5) * 4.6 - led * 1.1); return [o + r, y0, 0, mix(0.72, 1, t)]; }); wall.forEach((p, i) => { p[0] = max(p[0], (i ? wall[i - 1][0] : 4.6) + 0.12); }); // (no overhangs)
      const lip = O.map((v, i) => [max(w1, wall[wall.length - 1][0]) + v, 0, 1 + (i === O.length - 1 ? 1 : 0), 1]); half.push([2.2, bed - 1.9, 0, 0.8], [4.6, bed - 1.5, 0, 0.75], ...wall, ...lip);
      if (sd < 0) half.reverse(); else at(1, 0, bed - 2, 0, 0.8); for (const h of half) at(sd, ...h);
    }
    // (the lip's own heights: the land's)
    G.push(row);
  }
  const n = G[0].length, id = G.map((r, i) => r.map((p, j) => { const A = G[min(i + 1, G.length - 1)][j], B = G[max(i - 1, 0)][j], C = r[min(j + 1, n - 1)], D = r[max(j - 1, 0)]; let N = vcross([C[0] - D[0], C[1] - D[1], C[2] - D[2]], [A[0] - B[0], A[1] - B[1], A[2] - B[2]]); if (N[1] < 0) N = N.map((v) => -v); const l = hypot(...N) || 1; mb.ea = round(clamp((1 - N[1] / l) * 400, 0, 255)); mb.eb = round(p[3]); mb.ec = 128; return mb.v(p[0], p[1], p[2], N[0], N[1], N[2], p[4]); }));
  for (let i = 0; i + 1 < G.length; i++) for (let j = 0; j + 1 < n; j++) mb.quad(id[i][j], id[i][j + 1], id[i + 1][j + 1], id[i + 1][j]);
  return mb.build();
}
function meshCave(c) {
  const n = LV > 1 ? 18 : 48, R = [], G = [], mb = new MB(4096); mb.mat = M.TERRAIN; mb.ea = 255; mb.eb = 0; mb.ec = 128;
  for (const s of [13, 12, 11, 9.5, 8, 6, 4.5, 3, 1]) R.push([s * (LV > 1 ? 0.55 : 1), mix(8.8, 6, s / 13) * (s > 12 ? 0.02 : 1), mix(8.2, 5, s / 13) * (s > 12 ? 0.1 : 1), -3, 1.3, mix(0.55, 0, sstep(0, 11, s))]);
  for (const [s, w, h, a] of [[-0.6, 9.3, 8.9, 0.6], [-1.8, 10.8, 10.4, 0.85], [-1.7, 12.8, 12.4, 1], [0.6, 15.4, 14, 1], [3.4, 18, 15.6, 1]]) R.push([s, w, h, -13, 2.4, a]);
  for (let s = 6; s <= 48; s += LV > 1 ? 6 : 2.4) R.push([s, 20 + 5 * sstep(4, 22, s), 17 + 6 * sstep(4, 20, s) + 0.12 * s, -20, 4, 1]);
  for (const [s, w, h, f, k] of R) G.push(Array.from({ length: n + 1 }, (_, j) => {
    const a = j / n * PI, u = -cos(a), q = sin(a) ** 0.62, y0 = f + (h - f) * q * (f < -5 ? 1 + 0.2 * (fbm(j * 0.21 + 3, s * 0.05, 2) - 0.5) : 1), foot = f < -5 ? (1 - q) ** 2 : 0, v0 = sign3(u) * abs(u) ** 0.8 * w * (1 + 0.35 * foot), X = c.x + c.tx * s - c.tz * v0, Z = c.z + c.tz * s + c.tx * v0;
    // rough at three sizes, in ledges a few metres thick that stand out one over another
    const e = (y0 + 3 * fbm(X / 17, Z / 17, 2)) / 3.6, ledge = sstep(0, 0.75, e - floor(e)) - 0.5, d = k * ((fbm(X / 21 + 9, Z / 21 + y0 / 16, 2) - 0.5) * 1.1 + (fbm(X / 12 + y0 / 10 + 4, Z / 12 - y0 / 14 + 8, 3) - 0.5) * 2.3 + (fbm(X / 3.7 + y0 / 3, Z / 3.7 - y0 / 4, 2) - 0.5) * 0.8 - ledge * 0.55), v = v0 + u * d, S = s - (k === 2.4 ? d * 0.6 : 0) - foot * 9;
    return [c.tx * S - c.tz * v, y0 + q * d * 0.8, c.tz * S + c.tx * v];
  }));
  // (the end wall's normals look down, out of the low sun)
  const id = G.map((r, i) => r.map((p, j) => { if (i < 2) return mb.v(p[0], p[1], p[2], -c.tx * 0.3, -1, -c.tz * 0.3, 0); const A = G[min(i + 1, G.length - 1)][j], B = G[max(i - 1, 0)][j], C = r[min(j + 1, n)], D = r[max(j - 1, 0)], N = vcross([C[0] - D[0], C[1] - D[1], C[2] - D[2]], [A[0] - B[0], A[1] - B[1], A[2] - B[2]]); return mb.v(p[0], p[1], p[2], N[0], N[1], N[2], R[i][5]); }));
  for (let i = 0; i + 1 < id.length; i++) for (let j = 0; j < n; j++) mb.quad(id[i][j], id[i][j + 1], id[i + 1][j + 1], id[i + 1][j]);
  return mb.build();
}
const sign3 = (u) => (u < 0 ? -1 : 1);
function meshRock(seed, n = 9) {
  const mb = new MB(512), o = seed * 7.3; mb.mat = M.ROCK;
  for (let i = 0; i <= n; i++) for (let j = 0; j <= n * 2; j++) {
    const th = i / n * PI, ph = j / (n * 2) * TAU, d = [sin(th) * cos(ph), cos(th), sin(th) * sin(ph)];
    const r = 0.62 + 0.5 * fbm(d[0] * 1.3 + o, d[1] * 1.3 + d[2] * 1.7 + o, 3) + 0.12 * vnoise(d[0] * 5 + o, d[2] * 5 + d[1] * 4);
    mb.v(d[0] * r, d[1] * r * 0.7, d[2] * r, d[0], d[1] * 1.3, d[2], 0.55 + 0.45 * sstep(-0.6, 0.3, d[1]));
  }
  for (let i = 0; i < n; i++) for (let j = 0; j < n * 2; j++) { const a = i * (n * 2 + 1) + j; mb.quad(a, a + 1, a + n * 2 + 2, a + n * 2 + 1); }
  return mb.build();
}
// felucca: a painted wooden hull ~7 m long (bow +x) riding at y = 0, a raked mast and a long yard with a lateen sail
function meshCraft() {
  const mb = new MB(1024), prof = [];
  for (let i = 0; i <= 14; i++) { const t = i / 14, r = 1.05 * pow(sin(PI * pow(t, 0.6)), 0.8) * (1 - 0.25 * t); prof.push([r, -3.3 + 7 * t]); }
  const lm = new MB(512); lm.lathe(prof, { seg: 16 }); const m = lm.build(), f = new Float32Array(m.vb), sb = new Int8Array(m.vb), map = new Int32Array(m.nv);
  // lay it on its side, flatten it and keep the part above y = -0.45 (the waterline), sheer rising to the ends
  mb.mat = M.PLASTER;
  for (let i = 0; i < m.nv; i++) { const o = i * 5, q = i * 20, x = f[o + 1], y = min(f[o] * 0.55, 0.35 + 0.05 * x * x), z = f[o + 2]; map[i] = mb.v(x, y, z, sb[q + 13], sb[q + 12] * 1.6, sb[q + 14], 0.85); }
  for (let i = 0; i < m.ib.length; i += 3) mb.tri(map[m.ib[i]], map[m.ib[i + 1]], map[m.ib[i + 2]]);
  mb.mat = M.TERRACE; mb.quad(mb.v(-2.9, 0.3, -0.6, 0, 1, 0, 0.6), mb.v(2.9, 0.3, -0.6, 0, 1, 0, 0.6), mb.v(2.9, 0.3, 0.6, 0, 1, 0, 0.6), mb.v(-2.9, 0.3, 0.6, 0, 1, 0, 0.6));
  mb.mat = M.BARK; mb.tube([[0.9, 0.2, 0, 0.09], [1.2, 6.2, 0, 0.06]], 5, false);
  const A = [-3.2, 0.9, 0.05], B = [3.6, 8.6, 0.05], C = [1.0, 1.0, 0.05];
  mb.tube([[A[0], A[1], 0, 0.05], [B[0], B[1], 0, 0.04]], 4, false);
  // sail: both faces, a little bellied
  mb.mat = M.PLASTER;
  for (const sd of [-1, 1]) { const D = [0.4, 4.6, 0.35 * sd + 0.05]; const P = (p) => [p[0], p[1], p[2] * sd]; mb.poly([P(A), P(D), P(B)], [0, 0, sd], 0.95); mb.poly([P(A), P(C), P(D)], [0, 0, sd], 0.95); }
  return mb.build();
}

// walls
// a frame maps (u along, v up, w out) to the world, so one bay builder makes straight walls and round drums.
// Perimeters run with rising angle; outward normal on the right.
const fStraight = (x0, z0, x1, z1) => {
  const L = hypot(x1 - x0, z1 - z0), tx = (x1 - x0) / L, tz = (z1 - z0) / L, nx = tz, nz = -tx;
  return { L, P: (u, v, w) => [x0 + tx * u + nx * w, v, z0 + tz * u + nz * w], N: (u, a, b, c) => [tx * a + nx * c, b, tz * a + nz * c] };
};
// arc around (cx, cz) from a0 to a1; inward faces the centre
const fRound = (cx, cz, R, a0, a1, inward = false) => {
  const sg = inward ? -1 : 1, A = (u) => (inward ? a1 - u / R : a0 + u / R);
  return { L: abs(a1 - a0) * R, curved: true, P: (u, v, w) => { const a = A(u), r = R + sg * w; return [cx + r * cos(a), v, cz + r * sin(a)]; },
    N: (u, a, b, c) => { const an = A(u), co = cos(an), si = sin(an); return [-si * sg * a + co * sg * c, b, co * sg * a + si * sg * c]; } };
};
const rrect = (cx, cz, hx, hz, r) => [
  fStraight(cx + hx, cz - hz + r, cx + hx, cz + hz - r), fRound(cx + hx - r, cz + hz - r, r, 0, PI / 2), fStraight(cx + hx - r, cz + hz, cx - hx + r, cz + hz), fRound(cx - hx + r, cz + hz - r, r, PI / 2, PI),
  fStraight(cx - hx, cz + hz - r, cx - hx, cz - hz + r), fRound(cx - hx + r, cz - hz + r, r, PI, PI * 1.5), fStraight(cx - hx + r, cz - hz, cx + hx - r, cz - hz), fRound(cx + hx - r, cz - hz + r, r, PI * 1.5, TAU)];
// openings are near-flat lintels in Luxor (ARCH: the rise of the old round arch kept, as a share of its half width)
const ARCH = 0.1;
// one bay from u0, w wide, y0 to y1. o.t: 0 blank, 1 arched window, 2 open arch, 3 door; m pier width, s sill,
// hs springing height, d reveal depth (wall thickness for an arcade)
function bay(mb, F, u0, w, y0, y1, o) {
  const V = (u, v, ww, a, b, c, ao) => { const p = F.P(u, v, ww), n = F.N(u, a, b, c); return mb.v(p[0], p[1], p[2], n[0], n[1], n[2], ao); };
  const Q = (p, n, ao) => mb.quad(V(p[0][0], p[0][1], p[0][2], n[0], n[1], n[2], ao), V(p[1][0], p[1][1], p[1][2], n[0], n[1], n[2], ao), V(p[2][0], p[2][1], p[2][2], n[0], n[1], n[2], ao), V(p[3][0], p[3][1], p[3][2], n[0], n[1], n[2], ao));
  const wall = mb.mat, lod = o.lod || 0, foot = (y) => (o.foot ? 0.55 + 0.45 * sstep(0, 1.4, y - y0) : 1); // walls darken at the ground
  const rect = (ua, ub, va, vb, ww, n, ao) => { const i = [V(ua, va, ww, n[0], n[1], n[2], ao * foot(va)), V(ub, va, ww, n[0], n[1], n[2], ao * foot(va)), V(ub, vb, ww, n[0], n[1], n[2], ao), V(ua, vb, ww, n[0], n[1], n[2], ao)]; mb.quad(i[0], i[1], i[2], i[3]); };
  // LOD 2 (Low, far villas): the wall one quad, a window a pointed pane just in front of it (5 triangles, not 40)
  if (lod > 1) {
    rect(u0, u0 + w, y0, y1, 0, [0, 0, 1], 1); if (!o.t) return;
    const a = u0 + o.m, b = u0 + w - o.m, ys = y0 + o.s, ra = (b - a) / 2, rv = ra * ARCH, yh = y0 + o.hs + ra - rv;
    if (o.t === 2) { mb.mat = M.CORE; rect(a, b, ys, yh + rv * 0.7, 0.04, [0, 0, 1], 0.5); mb.mat = wall; return; } // arcade opening: a dark panel
    const rnd = floor(h2(round(u0 * 9 + F.L * 31), round(y0 * 9 + w * 57)) * 127);
    mb.mat = M.WINDOW; mb.ec = o.t === 3 ? 2 + rnd * 2 : 1 + rnd * 2;
    const G = (u, v) => { mb.ea = round((u - a) / (b - a) * 255); mb.eb = round((v - ys) / (yh + rv - ys) * 255); return V(u, v, 0.04, 0, 0, 1, 0.8); };
    const p0 = G(a, yh), p1 = G(b, yh); mb.quad(G(a, ys), G(b, ys), p1, p0); mb.tri(p0, p1, G((a + b) / 2, yh + rv));
    mb.ea = mb.eb = mb.ec = 0; mb.mat = wall; return;
  }
  if (!o.t) { if (o.foot) { rect(u0, u0 + w, y0, y0 + 1.4, 0, [0, 0, 1], 1); const i = [V(u0, y0 + 1.4, 0, 0, 0, 1, 1), V(u0 + w, y0 + 1.4, 0, 0, 0, 1, 1), V(u0 + w, y1, 0, 0, 0, 1, 1), V(u0, y1, 0, 0, 0, 1, 1)]; mb.quad(i[0], i[1], i[2], i[3]); } else rect(u0, u0 + w, y0, y1, 0, [0, 0, 1], 1); return; }
  const a = u0 + o.m, b = u0 + w - o.m, uc = (a + b) / 2, ra = (b - a) / 2, rv = ra * ARCH, ys = y0 + o.s, yh = y0 + o.hs + ra - rv, n = lod ? 5 : 10, d = o.d, arc = [];
  for (let i = 0; i <= n; i++) { const th = PI * (1 - i / n); arc.push([uc + ra * cos(th), yh + rv * sin(th), cos(th), sin(th)]); }
  const faces = o.t === 2 ? [[0, 1], [-d, -1]] : [[0, 1]];
  for (const [ww, sg] of faces) {
    rect(u0, a, y0, y1, ww, [0, 0, sg], 1); rect(b, u0 + w, y0, y1, ww, [0, 0, sg], 1); if (o.s > 0) rect(a, b, y0, ys, ww, [0, 0, sg], 1);
    for (let i = 0; i < n; i++) Q([[arc[i][0], arc[i][1], ww], [arc[i + 1][0], arc[i + 1][1], ww], [arc[i + 1][0], y1, ww], [arc[i][0], y1, ww]], [0, 0, sg], 1);
  }
  // reveal: jambs, sill and soffit, darker inside
  const ai = o.t === 2 ? 0.6 : 0.5;
  Q([[a, ys, 0], [a, yh, 0], [a, yh, -d], [a, ys, -d]], [1, 0, 0], ai); Q([[b, ys, 0], [b, yh, 0], [b, yh, -d], [b, ys, -d]], [-1, 0, 0], ai);
  if (o.s > 0) Q([[a, ys, 0], [b, ys, 0], [b, ys, -d], [a, ys, -d]], [0, 1, 0], ai);
  for (let i = 0; i < n; i++) { const p = arc[i], q = arc[i + 1]; mb.quad(V(p[0], p[1], 0, -p[2], -p[3], 0, ai + 0.2), V(q[0], q[1], 0, -q[2], -q[3], 0, ai + 0.2), V(q[0], q[1], -d, -q[2], -q[3], 0, ai), V(p[0], p[1], -d, -p[2], -p[3], 0, ai)); }
  if (o.t !== 2) {
    // the opening's back plane, set deep in the wall. Each vertex carries its 0-1 place in it and a per-opening random
    // (the same at every LOD), odd for windows and even for doors, from which the material builds the room, mat or door
    const rnd = floor(h2(round(u0 * 9 + F.L * 31), round(y0 * 9 + w * 57)) * 127);
    mb.mat = M.WINDOW; mb.ec = o.t === 3 ? 2 + rnd * 2 : 1 + rnd * 2;
    const G = (u, v, ao) => { mb.ea = round((u - a) / (b - a) * 255); mb.eb = round((v - ys) / (yh + rv - ys) * 255); return V(u, v, -d, 0, 0, 1, ao); };
    mb.quad(G(a, ys, 0.8 * foot(ys)), G(b, ys, 0.8 * foot(ys)), G(b, yh, 0.8), G(a, yh, 0.8));
    const c = G(uc, yh, 0.8); for (let i = 0; i < n; i++) mb.tri(c, G(arc[i][0], arc[i][1], 0.75), G(arc[i + 1][0], arc[i + 1][1], 0.75));
    mb.ea = mb.eb = mb.ec = 0;
    // some windows keep a stone grille of upright slats, set halfway into the reveal
    if (!lod && o.t === 1 && rnd % 3 === 0) {
      mb.mat = M.TRIM; const z = -d * 0.5, sw = 0.05, k = 3;
      for (let i = 1; i < k; i++) { const u = mix(a, b, i / k); for (const [zz, sg] of [[z + 0.04, 1], [z - 0.04, -1]]) rect(u - sw, u + sw, ys, yh + rv, zz, [0, 0, sg], 0.85); }
    }
  }
  if (!lod && o.t === 1) {
    // stone sill proud of the wall
    mb.mat = M.TRIM; const s0 = a - 0.14, s1 = b + 0.14, yt = ys + 0.03, yb = ys - 0.11, pw = 0.1;
    Q([[s0, yt, pw], [s1, yt, pw], [s1, yt, -d + 0.02], [s0, yt, -d + 0.02]], [0, 1, 0], 1); Q([[s0, yb, pw], [s1, yb, pw], [s1, yt, pw], [s0, yt, pw]], [0, 0, 1], 1);
    Q([[s0, yb, 0], [s1, yb, 0], [s1, yb, pw], [s0, yb, pw]], [0, -1, 0], 0.6);
    Q([[s0, yb, 0], [s0, yb, pw], [s0, yt, pw], [s0, yt, 0]], [-1, 0, 0], 0.9); Q([[s1, yb, 0], [s1, yb, pw], [s1, yt, pw], [s1, yt, 0]], [1, 0, 0], 0.9);
  }
  if (!lod) {
    // archivolt: a raised band around the arch
    mb.mat = M.TRIM; const k0 = 1 + 0.03 / ra, k1 = 1 + 0.24 / ra;
    for (let i = 0; i < n; i++) { const p = arc[i], q = arc[i + 1]; mb.quad(V(uc + (p[0] - uc) * k0, yh + (p[1] - yh) * k0, 0.045, -p[2] * 0.6, -p[3] * 0.6, 0.8, 1), V(uc + (q[0] - uc) * k0, yh + (q[1] - yh) * k0, 0.045, -q[2] * 0.6, -q[3] * 0.6, 0.8, 1), V(uc + (q[0] - uc) * k1, yh + (q[1] - yh) * k1, 0.045, q[2] * 0.6, q[3] * 0.6, 0.8, 1), V(uc + (p[0] - uc) * k1, yh + (p[1] - yh) * k1, 0.045, p[2] * 0.6, p[3] * 0.6, 0.8, 1)); }
  }
  mb.mat = wall;
}
// profile [[w, v, mat?], ...] swept along a frame from u0 to u1 (up the inside, over, down the outside)
function mould(mb, F, u0, u1, prof, steps = 1) {
  const pn = profNormals(prof), V = (u, p, n) => { const q = F.P(u, p[1], p[0]), m = F.N(u, 0, n[1], n[0]); return mb.v(q[0], q[1], q[2], m[0], m[1], m[2]); };
  for (let s = 0; s < steps; s++) { const ua = mix(u0, u1, s / steps), ub = mix(u0, u1, (s + 1) / steps);
    for (let i = 0; i < prof.length - 1; i++) { if (prof[i][2] !== undefined) mb.mat = prof[i][2]; mb.quad(V(ua, prof[i], pn[i][0]), V(ub, prof[i], pn[i][0]), V(ub, prof[i + 1], pn[i][1]), V(ua, prof[i + 1], pn[i][1])); } }
}
const fSteps = (F, lod) => (F.curved ? max(2, ceil(F.L / (lod > 1 ? 3.2 : 1.3))) : 1);
// storeyed volume on frames: bays from style(frame, bay, count, storey), string courses, cornice, parapet, terrace
// roof; returns the roof height
function volume(mb, frames, y0, heights, bayW, style, o = {}) {
  let y = y0; const lod = o.lod || 0, wallMat = o.mat === undefined ? M.PLASTER : o.mat;
  heights.forEach((h, s) => {
    frames.forEach((F, fi) => {
      mb.mat = wallMat;
      const n = F.curved && F.L < 4 ? fSteps(F, lod) : max(1, round(F.L / bayW)), w = F.L / n;
      for (let i = 0; i < n; i++) {
        const st = F.curved && F.L < 4 ? { t: 0, foot: !s, lod } : { ...style(fi, i, n, s), lod, foot: !s }; bay(mb, F, i * w, w, y, y + h, st);
        // plinth course (on the piers only where a door or arch opens to the ground)
        if (!s && !lod) for (const [ua, ub] of st.t > 1 ? [[i * w, i * w + st.m], [(i + 1) * w - st.m, (i + 1) * w]] : [[i * w, (i + 1) * w]]) mould(mb, F, ua, ub, [[0, y + 0.52, M.TRIM], [0.07, y + 0.45], [0.07, y - 0.3]], F.curved ? max(1, ceil((ub - ua) / 1.3)) : 1);
        mb.mat = wallMat;
      }
      if (!lod && s < heights.length - 1) mould(mb, F, 0, F.L, [[0, y + h + 0.1, M.TRIM], [0.06, y + h + 0.07], [0.06, y + h - 0.07], [0, y + h - 0.1]], fSteps(F));
    });
    y += h;
  });
  // parapet with coping, cornice under it
  const P = lod > 1 ? [[-0.3, y, M.TRIM], [-0.3, y + 0.95], [0.14, y + 0.95], [0.14, y - 0.12], [0, y - 0.3]]
    : lod ? [[-0.3, y, M.TRIM], [-0.3, y + 0.95], [0.12, y + 0.95], [0.12, y + 0.8], [0.02, y + 0.74, wallMat], [0.02, y + 0.1, M.TRIM], [0.24, y], [0.24, y - 0.12], [0, y - 0.3]]
    : [[-0.3, y, M.TRIM], [-0.3, y + 0.9], [-0.26, y + 0.95], [0.08, y + 0.95], [0.12, y + 0.9], [0.12, y + 0.8], [0.02, y + 0.74, wallMat], [0.02, y + 0.12, M.TRIM], [0.2, y + 0.06], [0.24, y], [0.24, y - 0.12], [0.1, y - 0.22], [0, y - 0.3]];
  const rim = [];
  for (const F of frames) { const st = fSteps(F, lod); mould(mb, F, 0, F.L, P, st); for (let i = 0; i < st; i++) rim.push(F.P(F.L * i / st, y, -0.3)); }
  if (o.arc) return y; // (a long curved one lays its own roof: a fan from its middle would fold over itself)
  mb.mat = M.TERRACE; let cx = 0, cz = 0; for (const p of rim) { cx += p[0] / rim.length; cz += p[2] / rim.length; }
  const c = mb.v(cx, y, cz, 0, 1, 0), ids = rim.map((p) => mb.v(p[0], y, p[2], 0, 1, 0, 0.8)); for (let i = 0; i < ids.length; i++) mb.tri(c, ids[i], ids[(i + 1) % ids.length]);
  return y;
}
// roof kiosk (the name stays from the city's first life): four papyrus columns under an architrave and a cornice,
// a shaded floor; R is about its half width
function cupola(mb, cx, y, cz, R, lod) {
  const m = mb.mat, h = R * 1.5 + 0.6, c = R * 0.78, r = 0.14 + R * 0.06;
  mb.mat = M.TRIM; mb.box(cx - R - 0.2, y, cz - R - 0.2, cx + R + 0.2, y + 0.3, cz + R + 0.2, lod ? 0 : 0.04, false);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) column(mb, cx + sx * c, cz + sz * c, y + 0.3, r, h, lod + 1);
  mb.mat = M.MARBLE; mb.box(cx - R, y + 0.3 + h + 0.45, cz - R, cx + R, y + 0.3 + h + 0.45 + R * 0.35, cz + R, 0, true);
  cornice(mb, cx, cz, R, R, y + 0.75 + h + R * 0.35, R * 0.35);
  mb.mat = m;
}
// small, high openings set deep in thick walls (no glass); doorways a little narrower than before
const WIN = { t: 1, m: 0.95, s: 1.55, hs: 2.3, d: 0.42 }, DOOR = { t: 3, m: 0.75, s: 0.02, hs: 2.1, d: 0.4 };
// garden villa: one or two rounded volumes of 2-3 storeys, arched windows, roof terraces, maybe a cupola. Returns
// the mesh and anchors [x, y, z, yaw, kind] (0 vine over a parapet, 1 roof shrub, 2 planter). Built twice: the first pass
// finds the wing (`wr` = [cx, cz, hx, hz]) so the second leaves the walls blank where the volumes meet.
function meshVilla(seed, lod, wr) {
  if (wr === undefined) wr = meshVilla(seed, lod, null).wr;
  const mb = new MB(8192), rng = RNG(seed * 131 + 7), anchors = [], circ = rng() < 0.28; let wOut = null, wTop = 0;
  const mid = (F, i, n) => F.P((i + 0.5) * F.L / n, 0, 0);
  const st = rng() < 0.45 ? 3 : 2, hs = [3.9, 3.2, 3.1].slice(0, st);
  const hx = circ ? 0 : 4.6 + rng() * 2.6, hz = circ ? 0 : 3.6 + rng() * 1.6, R = 4.5 + rng() * 1.6;
  const main = circ ? [fRound(0, 0, R, 0, TAU)] : rrect(0, 0, hx, hz, 0.9), ex = circ ? R : hx, ez = circ ? R : hz;
  // terrace slab with a step
  mb.mat = M.TERRACE; mb.lathe([[ex + ez + 0.4, -0.5], [ex + ez + 0.4, 0.14], [ex + ez + 0.34, 0.2], [0, 0.2]].map((p) => [p[0] * 0.62 + 2.2, p[1]]), { seg: lod > 1 ? 8 : lod ? 12 : 20 });
  // half a window opening plus a hand
  const GAP = 1.15, atWing = (fi, i, n) => { if (!wr) return false; const p = mid(main[fi], i, n); return abs(p[0] - wr[0]) < wr[2] + GAP && abs(p[2] - wr[1]) < wr[3] + GAP; };
  const inMain = (F, i, n) => { const p = mid(F, i, n); return circ ? hypot(p[0], p[2]) < R + GAP : abs(p[0]) < hx + GAP && abs(p[2]) < hz + GAP; };
  const style = (fi, i, n, s) => (s === 0 && fi === 0 && i === (n >> 1) ? DOOR : (atWing(fi, i, n) || h2(seed * 7 + fi * 13 + s, i) < 0.16 ? { t: 0 } : s === 0 ? { ...WIN, hs: 2.45, s: 1.7 } : WIN));
  const top = volume(mb, main, 0.2, hs, circ ? 2.6 : 3.0, style, { lod });
  const perim = (frames, y) => { for (const F of frames) { const n = max(1, round(F.L / 2.7)); for (let i = 0; i < n; i++) { const u = (i + 0.5) * F.L / n, p = F.P(u, y, 0.16), nn = F.N(u, 0, 0, 1); anchors.push([p[0], y, p[2], atan2(nn[0], nn[2]), 0]); } } };
  perim(main, top + 0.95);
  anchors.push([ex * 0.4 * (rng() - 0.5), top, ez * 0.4 * (rng() - 0.5), rng() * 6, 1], [ex + 1.2, 0.2, 1.9, PI / 2, 2], [ex + 1.2, 0.2, -1.9, PI / 2, 2]);
  if (rng() < 0.62) { // lower wing
    const wx = 3.2 + rng() * 1.6, wz = 2.8 + rng() * 1.4, sd = rng() < 0.5 ? 1 : -1, cx = (rng() - 0.5) * ex * 0.6, cz = sd * (ez + wz - 0.8);
    wOut = [cx, cz, wx, wz];
    const wing = rrect(cx, cz, wx, wz, 0.8), wt = volume(mb, wing, 0.2, hs.slice(0, st - 1), 3.0, (fi, i, n, s) => (inMain(wing[fi], i, n) || h2(seed * 3 + fi, i + s * 5) < 0.2 ? { t: 0 } : WIN), { lod });
    wTop = wt + 0.95;
    perim(wing, wt + 0.95); anchors.push([cx, wt, cz, rng() * 6, 1], [cx + 1.2, wt, cz - 0.5, rng() * 6, 1]);
    if (rng() < 0.4) rng(); // (no roof kiosk on a house; the draw keeps the plan unchanged)
  }
  if (rng() < 0.5) rng();
  // collision shape: main radius if round, half sizes, parapet top; wing centre, half sizes (-1 if none), top
  return { mesh: mb.build(), anchors, wr: wOut, slab: (ex + ez + 0.4) * 0.62 + 2.2, shape: [circ ? R : 0, hx, hz, top + 0.95, wOut ? wOut[0] : 0, wOut ? wOut[1] : 0, wOut ? wOut[2] : -1, wOut ? wOut[3] : -1, wTop] };
}

// arcaded hall along a ring
// built in place, a0 to a1 at radius rc, `dep` deep: arcade and loggia on the `front` side (+1 outer, -1 inner),
// windows on the other, attic storey, terrace roof with cupolas. No LODs; Low builds it at level 1.
function hall(mb, rc, a0, a1, dep, front, seed, anchors) {
  const lod = LV > 1 ? 1 : 0;
  const Ro = rc + dep / 2, Ri = rc - dep / 2, H1 = 7.4, H2 = 3.3, arc = { t: 2, m: 0.75, s: 0, hs: 4.5, d: 0.9 }, win = { t: 1, m: 0.9, s: 1.3, hs: 3.6, d: 0.3 }, att = { t: 1, m: 0.95, s: 0.7, hs: 1.5, d: 0.26 };
  const end = (a, flip) => { const p = [Ro * cos(a), Ro * sin(a)], q = [Ri * cos(a), Ri * sin(a)]; return flip ? fStraight(q[0], q[1], p[0], p[1]) : fStraight(p[0], p[1], q[0], q[1]); };
  const Fo = fRound(0, 0, Ro, a0, a1), Fi = fRound(0, 0, Ri, a0, a1, true), frames = [Fo, end(a1, false), Fi, end(a0, true)];
  const fa = front > 0 ? 0 : 2;
  const top = volume(mb, frames, LAND, [H1, H2], 4.4, (fi, i, n, s) => (s ? (fi % 2 ? { t: 0 } : att) : fi === fa ? arc : fi % 2 ? (i === (n >> 1) ? { ...DOOR, hs: 3.4, m: 1.2 } : { t: 0 }) : win), { mat: M.MARBLE, lod, arc: true });
  { const n = max(2, ceil((a1 - a0) * rc / 2)), I = Ri + 0.3, O = Ro - 0.3, e = 0.3 / rc; mb.mat = M.TERRACE; let p = null; for (let i = 0; i <= n; i++) { const a = mix(a0 + e, a1 - e, i / n), q = [I, (I + O) / 2, O].map((r, k) => mb.v(r * cos(a), top, r * sin(a), 0, 1, 0, k === 1 ? 1 : 0.8)); if (p) for (const k of [0, 1]) mb.quad(p[k], p[k + 1], q[k + 1], q[k]); p = q; } }
  // loggia: back wall 3.4 m behind the arcade, and a ceiling over the walk
  const Rb = front > 0 ? Ro - 3.4 : Ri + 3.4, Fb = fRound(0, 0, Rb, a0, a1, front < 0), n = max(1, round(Fb.L / 4.4));
  mb.mat = M.MARBLE; for (let i = 0; i < n; i++) bay(mb, Fb, i * Fb.L / n, Fb.L / n, LAND, LAND + H1 - 0.5, i % 3 === 1 ? { ...DOOR, hs: 3.1, m: 1.1, lod } : { ...win, s: 1.1, hs: 3.1, lod });
  const S = max(2, ceil((a1 - a0) * rc / 2)), Rf = front > 0 ? Ro - 0.9 : Ri + 0.9;
  for (let i = 0; i < S; i++) {
    const A = mix(a0, a1, i / S), B = mix(a0, a1, (i + 1) / S), y = LAND + H1 - 0.5;
    mb.mat = M.TRIM; mb.quad(mb.v(Rf * cos(A), y, Rf * sin(A), 0, -1, 0, 0.45), mb.v(Rf * cos(B), y, Rf * sin(B), 0, -1, 0, 0.45), mb.v(Rb * cos(B), y, Rb * sin(B), 0, -1, 0, 0.35), mb.v(Rb * cos(A), y, Rb * sin(A), 0, -1, 0, 0.35));
    mb.mat = M.PAVE; mb.quad(mb.v(Rf * cos(A), LAND + 0.04, Rf * sin(A), 0, 1, 0, 0.7), mb.v(Rf * cos(B), LAND + 0.04, Rf * sin(B), 0, 1, 0, 0.7), mb.v(Rb * cos(B), LAND + 0.04, Rb * sin(B), 0, 1, 0, 0.55), mb.v(Rb * cos(A), LAND + 0.04, Rb * sin(A), 0, 1, 0, 0.55));
  }
  // roof: cupolas along the middle, vines over the parapets
  const nc = max(1, round((a1 - a0) * rc / 19));
  for (let i = 0; i < nc; i++) { const a = mix(a0, a1, (i + 0.5) / nc); cupola(mb, rc * cos(a), top, rc * sin(a), 2.3 + 0.8 * h2(seed, i), lod); }
  for (const [F, sg] of [[Fo, 1], [Fi, -1]]) { const m = max(1, round(F.L / 2.7)); for (let i = 0; i < m; i++) { const u = (i + 0.5) * F.L / m, p = F.P(u, top + 0.95, 0.16), nn = F.N(u, 0, 0, 1); anchors.push([p[0], top + 0.95, p[2], atan2(nn[0], nn[2]), 0]); if (i % 3 === 0) { const q = F.P(u, top, -1.6); anchors.push([q[0], top, q[2], 0, 1]); } } }
}

