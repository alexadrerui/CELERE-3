// the world: which meshes exist and where every instance stands
const K = { SOLID: 0, LEAF: 1, CRYSTAL: 2, GLASS: 3, WATER: 4, CASCADE: 5, SIGIL: 6 };
// flags: not in the camera cascade / mirror / any shadow map / baked shadows (moving things); never culled; drawn
// last (ground); thin crystal, drawn after the solid crystals so they show through
const NO_NEAR = 1, NO_MIRROR = 2, NO_SHADOW = 4, NO_BAKE = 8, ALWAYS = 16, DRAW_LAST = 32, THIN = 64;
const Q0 = [0, 0, 0, 1];
const rgb = (r, g, b, a = 1) => (round(clamp(a, 0, 1) * 255) << 24 | round(clamp(b, 0, 1) * 255) << 16 | round(clamp(g, 0, 1) * 255) << 8 | round(clamp(r, 0, 1) * 255)) >>> 0;

function buildWorld() {
  const meshes = [], types = [];
  let IB = new ArrayBuffer(48 << 14), IF = new Float32Array(IB), IU = new Uint32Array(IB), nI = 0;
  // up to four LODs switched at d01, d12, d23, gone beyond dmax; thin > 0: distance where instances start thinning out
  const type = (lods, kind, d01 = 1e9, d12 = 1e9, dmax = 1e9, thin = 0, flags = 0, d23 = 1e9) => { types.push({ lods: lods.map((m) => meshes.push(m) - 1), kind, d: [d01, d12, dmax, thin], d23, flags, n: 0 }); return types.length - 1; };
  const put = (ty, x, y, z, s = 1, q = Q0, tint = 0xffffffff, sy = 1) => {
    if ((nI + 1) * 48 > IB.byteLength) { const n = new ArrayBuffer(IB.byteLength * 2); new Uint8Array(n).set(new Uint8Array(IB)); IB = n; IF = new Float32Array(n); IU = new Uint32Array(n); }
    const o = nI++ * 12; IF[o] = x; IF[o + 1] = y; IF[o + 2] = z; IF[o + 3] = s; IF[o + 4] = q[0]; IF[o + 5] = q[1]; IF[o + 6] = q[2]; IF[o + 7] = q[3];
    IU[o + 8] = tint; IU[o + 9] = ty; IF[o + 10] = types[ty].flags & ALWAYS ? 1e6 : meshes[types[ty].lods[0]].rad * s * max(1, sy); IF[o + 11] = sy; types[ty].n++;
  };
  // ground masks, 1 m/texel over +-1024 m. City: r paved, g planting bed, b worn path. Farmed shelf: r track, g wide-row
  // crop, b parcel verge, a tilled field; LANDMAP there: crop colour (sqrt) and in alpha the earth between rows.
  // CROP per parcel kind: colour, earth between rows, wide rows.
  const MAP = new Uint8Array(2048 * 2048 * 4), LANDMAP = new Uint8Array(2048 * 2048 * 4);
  const GREEN = new Uint8Array(2048 * 2048), FARM = new Uint8Array(2048 * 2048); // how green the land is, under the fields too; where they are, and how much of each texel's earth is theirs
  const CROP = [null, [0.4, 0.31, 0.12, 0.3, 0], [0.3, 0.33, 0.12, 0.85, 1], [0.1, 0.19, 0.055, 0.9, 1], null, [0.2, 0.145, 0.095, 0.5, 0], [0.085, 0.2, 0.06, 0.22, 0]];
  const paint = (x, z, rad, ch, val, soft = 1.5) => {
    const x0 = max(0, floor(x + 1024 - rad - soft)), x1 = min(2047, ceil(x + 1024 + rad + soft)), z0 = max(0, floor(z + 1024 - rad - soft)), z1 = min(2047, ceil(z + 1024 + rad + soft));
    for (let j = z0; j <= z1; j++) for (let i = x0; i <= x1; i++) { const d = hypot(i + 0.5 - 1024 - x, j + 0.5 - 1024 - z), k = clamp((rad + soft - d) / soft, 0, 1), o = (j * 2048 + i) * 4 + ch; MAP[o] = MAP[o] + (val - MAP[o]) * k; }
  };
  for (let j = 0; j < 2048; j++) for (let i = 0; i < 2048; i++) {
    const x = i + 0.5 - 1024, z = j + 0.5 - 1024, r = hypot(x, z), o = (j * 2048 + i) * 4;
    const t = atan2(z, x), eo = r - RB.out(t); // (eo: how far outside the city)
    if (eo < -3) { const zn = zoneOf(x, z), lat = spokeLat(x, z); MAP[o] = zn === 2 ? 255 : 255 * clamp(0.5 + 0.5 * max(KERB.city - lat, zn === 4 || zn === 6 ? KERB.bank - edgeDist(x, z) : -9), 0, 1); }
    else {
      LANDMAP[o] = 140; LANDMAP[o + 1] = 162; LANDMAP[o + 2] = 115; // grass, for a crop's edge to blend into
      // alpha off the fields: how green the land is (the Nile's flood plain and the river banks); the rest is sand
      const dc = coastT(t) - r, rdist = riverDist(x, z);
      LANDMAP[o + 3] = 255 * max(sstep(380, 230, dc) * sstep(-30, 10, dc), sstep(150, 40, rdist), sstep(70, 20, eo) * 0.7, sstep(46, 24, eo)); GREEN[j * 2048 + i] = max(1, LANDMAP[o + 3]); /* (0: in the city) */ // (all grass by the city's outer quay)
      // no fields at the canal, coast, river or under the woods
      const zone = r < 1250 ? sstep(20, 50, eo) * sstep(25, 60, coastT(t) - r) * sstep(RIV_SHELF + 2, RIV_SHELF + 10, riverDist(x, z)) * (1 - sstep(0.57, 0.62, woodAt(x, z))) : 0;
      if (zone <= 0.5 && LANDMAP[o + 3] < 205 && r < 1250 && eo > 35 && dc > 45 && rdist > RIV_SHELF + 6 && woodAt(x, z) > 0.57) { const pa = parcelAt(x, z); if (parcelUse(pa.b, pa.s).farm) FARM[j * 2048 + i] = 1; } // (a wood's edge across a field: grass)
      if (zone > 0) {
        const pa = parcelAt(x, z), use = parcelUse(pa.b, pa.s), C = CROP[use.kind], tone = 0.8 + 0.4 * use.id;
        if (use.farm) { MAP[o + 2] = 255 * zone * (1 - sstep(1, 3.2, pa.edge)); if (zone > 0.5) FARM[j * 2048 + i] = 1 + (C ? 254 * sstep(2.2, 3.4, pa.edge) * zone : 0); }
        if (C) { MAP[o + 3] = 255 * zone * sstep(1.4, 3.4, pa.edge); MAP[o + 1] = 255 * C[4]; for (let k = 0; k < 3; k++) LANDMAP[o + k] = 255 * sqrt(min(1, C[k] * tone)); LANDMAP[o + 3] = 255 * C[3]; }
      }
    }
  }

  // ground, podium, terrain
  put(type([meshCityGround()], K.SOLID, 1e9, 1e9, 1e9, 0, DRAW_LAST), 0, 0, 0);
  put(type([meshQuayWalk()], K.SOLID, 1e9, 1e9, 1e9), 0, 0, 0);
  put(type([meshPodium()], K.SOLID), 0, 0, 0);
  const tStair = type([meshPodiumStair(0), meshPodiumStair(1)], K.SOLID, 125, 1e9, 1e9);
  for (const a of SPOKES) put(tStair, STAIR_C[0] * cos(a), STAIR_C[1], STAIR_C[0] * sin(a), 1, qYaw(-a));
  const land = meshTerrain();
  // Medium/Low: three LODs per chunk, distances in LODK units. LOD distance is measured from the sphere's edge less half
  // its radius, so chunks count as twice their size: the one under the camera must be finest (collision follows it).
  for (const ch of land.chunks) { put(type(ch.lods, K.SOLID, QL(1e9, 650, 500), QL(1e9, 1950, 1500), 1e9, 0, NO_NEAR | DRAW_LAST), ch.c[0], ch.c[1], ch.c[2]); if (LV) IF[(nI - 1) * 12 + 10] *= 2; }

  // bridges and their balustrades
  const tPost = type([meshBalPost(0), meshBalPost(1)], K.SOLID, 130, 1e9, 700), tPanel = type([meshBalPanel(0), meshBalPanel(1)], K.SOLID, 130, 1e9, 700);
  // balustrade from a to b, posts at both ends
  const balRun = (a, b, last = false) => { // (panels lean with the run; `last`: a post at b too)
    const L = hypot(b[0] - a[0], b[2] - a[2]), n = max(1, round(L / BAL)), k = L / n / BAL, q = qYaw(-atan2(b[2] - a[2], b[0] - a[0])), dy = atan2(b[1] - a[1], L), qp = abs(dy) < 1e-4 ? q : qMul(q, qAxis(0, 0, 1, dy));
    for (let i = 0; i < n; i++) { const t = i / n, x = mix(a[0], b[0], t), y = mix(a[1], b[1], t), z = mix(a[2], b[2], t); put(tPost, x, y, z, k, q, 0xffffffff, 1 / k); put(tPanel, x, y, z, k, qp, 0xffffffff, 1 / k); }
    if (last) put(tPost, b[0], b[1], b[2], k, q, 0xffffffff, 1 / k);
  };
  const balArc = (r, y, a0, a1) => { const n = max(1, round(abs(a1 - a0) * r / BAL)); for (let i = 0; i < n; i++) { const t0 = mix(a0, a1, i / n), t1 = mix(a0, a1, (i + 1) / n); balRun([r * cos(t0), y, r * sin(t0)], [r * cos(t1), y, r * sin(t1)], i === n - 1); } };
  const brm = new MB(1 << 15);
  for (let k = 0; k < 6; k++) {
    const t = SPOKES[k], c = cos(t), s = sin(t);
    // B0, B1: the banks' curves (RB) at its ends, or a radius; the deck runs over their copings (0.66 m wide) and follows
    // each across its whole width, then slopes to the paving
    const span = (B0, B1, ya, yb, hump, arches, floor) => {
      const reach = (B, out) => { if (typeof B === 'number') return () => 0; const r = B(t) + out, m = new Map(); return (v) => { if (!m.has(v)) { let u = r; for (let i = 0; i < 12; i++) { const x = u * c - v * s, z = u * s + v * c; u += B(atan2(z, x)) + out - hypot(x, z); } m.set(v, u - r); } return m.get(v); }; };
      const r0 = typeof B0 === 'number' ? B0 : B0(t) - 0.68, r1 = B1(t) + 0.68;
      const b = bridge(brm, r0 * c, r0 * s, r1 * c, r1 * s, SPOKE_W, ya, yb, hump, arches, floor, 0, reach(B0, -0.68), reach(B1, 0.68)), S = max(2, round(b.L / 7.8)), I = POST_IN;
      bridgeEnd(brm, b, SPOKE_W, 0, LAND + 0.012, typeof B0 === 'number' ? 0 : 3.2); bridgeEnd(brm, b, SPOKE_W, 1, LAND + 0.012, 3.2, B1 === RB.out ? 5.3 : undefined);
      for (const sd of [-1, 1]) for (let i = 0; i < S; i++) {
        const u0 = mix(I, b.L - I, i / S), u1 = mix(I, b.L - I, (i + 1) / S), P = (u) => { const p = b.at(u, sd * (SPOKE_W - 0.19)); return [p[0], b.top(u) + 0.34, p[1]]; };
        balRun(P(u0), P(u1), i === S - 1);
      }
    };
    // decks 1 cm above the quays' copings, against z-fighting
    span(STAIR.r0, RB.moat, STAIR.y0, 10.31, 0.5, 3, FLOOR_Y.moat);
    span(RB.civ, RB.mid, 10.31, 10.31, 1.15, 3, FLOOR_Y.mid);
    span(RB.chi, RB.cho, 10.31, 10.31, k ? 0.5 : 1.0, k ? 1 : 3, FLOOR_Y.ch);
    span(RB.gar, RB.out, 10.31, 10.31, 1.15, 3, FLOOR_Y.out);
  }
  put(type([brm.build()], K.SOLID), 0, 0, 0);
  // podium balustrades: plaza edge and the two ledges, between the stairways
  for (let k = 0; k < 6; k++) for (const [R, y] of [[57.2, 40.46], [69.3, 30.46], [83.8, 20.46]]) { const c = asin((STAIR.hw + 1) / R); balArc(R, y, SPOKES[k] + c, SPOKES[k] + PI / 3 - c); }

  // the great obelisk in a sandstone lotus, sphinxes round the plaza, obelisks on the tower islands
  put(type([meshObelisk(OBELISK.h, OBELISK.b, true)], K.SOLID), 0, 44.4, 0);
  const tPetal = type([meshPetal()], K.SOLID), tRim = type([meshPetalRim()], K.SOLID);
  for (let i = 0; i < 16; i++) {
    const inner = i % 2 === 0, a = i / 16 * TAU + 0.11, tilt = (inner ? 25 : 47) * DEG, len = inner ? 33 : 28, br = inner ? 10.4 : 13.2;
    const y = [sin(tilt) * cos(a), cos(tilt), sin(tilt) * sin(a)], x = [-sin(a), 0, cos(a)], z = vcross(x, y), q = qBasis(x, y, z);
    put(tPetal, br * cos(a), 44.5, br * sin(a), len, q); put(tRim, br * cos(a), 44.5, br * sin(a), len, q);
  }
  const tSphinx = type([meshSphinx(0), meshSphinx(1)], K.SOLID, 90, 1e9, 2500);
  for (let i = 0; i < 12; i++) { const a = (i + 0.5) / 12 * TAU; put(tSphinx, 49.2 * cos(a), 40, 49.2 * sin(a), 0.95, qYaw(-a)); }
  const tw = [72, 80, 88].map((h) => { TOWER.h = h; return [type([meshObelisk(h * 0.62, 2.6, true)], K.SOLID), type([meshTowerTrim()], K.SOLID)]; });
  for (let k = 0; k < 6; k++) { const a = TOWERS[k], v = tw[[72, 80, 88].indexOf(TOWER_HS[k])], x = TOWER_R * cos(a), z = TOWER_R * sin(a); put(v[0], x, 12.8, z, 1, qYaw(-a)); put(v[1], x, 0, z, 1, qYaw(k * 1.3)); }

  // water
  const wm = new MB(1 << 14);
  waterRing(wm, RB.civ, RB.mid, WATER, 0); waterRing(wm, RB.chi, RB.cho, WATER, 0); waterRing(wm, RB.gar, RB.out, WATER, 0);
  waterRing(wm, 85, RB.moat, WATER, 1); waterRing(wm, POOL[0], POOL[1], 39.95, 1, 96); waterRing(wm, 58, 60.4, 29.9, 1, 192); waterRing(wm, 70.5, 72.9, 19.9, 1, 192);
  waterRing(wm, 15.5, 20.1, 42.0, 1, 64); waterRing(wm, 57, 57.8, 39.84, 1, 192); waterRing(wm, 69.5, 70.3, 29.84, 1, 192); waterRing(wm, 84, 84.8, 19.84, 1, 192);
  put(type([wm.build()], K.WATER), 0, 0, 0);
  put(type([meshSea()], K.WATER), 0, 0, 0);
  put(type([meshCascades()], K.CASCADE), 0, 0, 0);

  const hard = { domes: [], halls: [], villas: [], shapes: [], solids: [], groups: { bell: [], complex: [] } };
  const onSheet = (f) => Object.assign((x, z, n) => (!n && onWalkSheet(x, z) ? max(f(x, z), walkBehind(x, z)) : f(x, z, n)), { raw: f }); // (behind the walks' walls)
  populate({ tPost, type, put, paint, MAP, LANDMAP, balRun, gH: onSheet(land.heightAt), gD: onSheet(land.drawnAt), look: land.lookAt, hard });
  // once all is planted (what grows wild looks at the map as it was): the borders of the fields and the ground of the groves
  // are grass, never a strip of bare sand, and where fields lie in the desert the grass thins out round them, raggedly
  // (so too where the plain's green would stop short, within 16 m, the shore turning away from it: in long lobes there)
  // (scraps of field torn off by the dunes in the north are left to the sand first: LOST_FIELDS)
  for (const [X, Z] of LOST_FIELDS) { const L = parcelAt(X, Z); for (let j = max(0, floor(Z + 1024 - 90)); j < Z + 1024 + 90; j++) for (let i = floor(X + 1024 - 90); i < X + 1024 + 90; i++) { const pa = parcelAt(i - 1023.5, j - 1023.5), k = j * 2048 + i; if (pa.b === L.b && pa.s === L.s) { FARM[k] = 0; MAP[k * 4 + 3] = 0; MAP[k * 4 + 2] = 0; LANDMAP[k * 4 + 3] = GREEN[k]; } } }
  { const N = 2048, D = new Uint8Array(N * N), J = new Uint8Array(N * N), far = 120, spread = (D, a1) => { // (D: metres to the nearest field, in fifths; J: to such an edge, in thirds)
    const step = (k, a, b, c, d) => { if (D[k]) D[k] = min(D[k], D[k + a] + a1, D[k + b] + a1, D[k + c] + a1 * 1.42, D[k + d] + a1 * 1.42); };
    for (let j = 1; j < N - 1; j++) for (let i = 1; i < N - 1; i++) step(j * N + i, -1, -N, -N - 1, -N + 1);
    for (let j = N - 2; j > 0; j--) for (let i = N - 2; i > 0; i--) step(j * N + i, 1, N, N + 1, N - 1); };
    for (let k = 0; k < N * N; k++) { D[k] = FARM[k] ? 0 : far; J[k] = 240; }
    for (let j = 16; j < N - 16; j++) for (let i = 16; i < N - 16; i++) { const k = j * N + i; if (GREEN[k] > 180) for (const q of [16, -16, 16 * N, -16 * N]) if (GREEN[k + q] && GREEN[k + q] < 60) { J[k] = 0; break; } }
    spread(D, 5); spread(J, 3);
    for (let j = 1; j < N - 1; j++) for (let i = 1; i < N - 1; i++) {
      const k = j * N + i, o = k * 4 + 3; if (D[k] >= far && J[k] >= 240) continue; const x = i + 0.5 - 1024, z = j + 0.5 - 1024; if (inStorm(x, z, 14)) continue;
      if (J[k] < 240 && !FARM[k] && GREEN[k] && hypot(x - WQ[0] - 14, z - WQ[1] - 14) > 85 /* (the headland stays sand) */) LANDMAP[o] = max(LANDMAP[o], 230 * sstep(max(6, 210 * (fbm(x / 34 + 1, z / 34 + 4, 3) - 0.2)), 0, J[k] / 3)); if (D[k] >= far) continue;
      if (FARM[k]) LANDMAP[o] = mix(max(GREEN[k], 205), LANDMAP[o], (FARM[k] - 1) / 254); else if (LANDMAP[o] < 215) LANDMAP[o] = max(LANDMAP[o], GREEN[k], 215 * sstep(5 + 24 * (fbm(x / 13 + 2, z / 13 + 7, 3) - 0.22), 0, D[k] / 5));
    } }
  // where the buried quarter's sand lies along the fields by the outer canal, tongues of it run on over them down the wind (from the east)
  for (let j = 545; j < 740; j++) for (let i = 1170; i < 1410; i++) {
    const x = i - 1023.5, z = j - 1023.5, d = polyDist(STORM, x, z); if (d < 0 || d > 60) continue;
    const o = (j * 2048 + i) * 4, w = sstep(-479, -455, z) * sstep(-284, -310, z); if (!w) continue;
    const k = mix(1, sstep(-1.5, 2.5, d + 3 * (fbm(x / 7, z / 7, 2) - 0.5) - 9 - 85 * max(0, fbm(x / 50 + 2, z / 17 + 9, 3) - 0.33)), w); LANDMAP[o + 3] *= k; MAP[o + 3] *= k; if (MAP[o] !== MAP[o + 2]) { MAP[o] *= k; MAP[o + 2] *= k; }
  }
  // and at the painted map's northern end, where the plain and two fields were cut off along a ruler: worn away in lobes
  for (let j = 0; j < 90; j++) for (let i = 480; i < 2048; i++) { const o = (j * 2048 + i) * 4 + 3; /* (not the inlet's bank) */ if (!LANDMAP[o] && !MAP[o]) continue; const x = i - 1023.5, k = sstep(0, 7, j - 4 - 150 * max(0, fbm(x / 38 + 3, j / 38 + 8, 3) - 0.28)); LANDMAP[o] *= k; if (MAP[o - 3] !== MAP[o - 1] || !MAP[o - 3]) { MAP[o] *= k; MAP[o - 1] *= k; } }
  // no crop in the oracle's yard: the field beside it stops short of its fence, the ground within is grass
  for (let j = floor(ORACLE.z - 48 + 1024); j < ORACLE.z + 48 + 1024; j++) for (let i = floor(ORACLE.x - 56 + 1024); i < ORACLE.x + 56 + 1024; i++) {
    const o = (j * 2048 + i) * 4, k = sstep(1, 4, hypot(max(0, abs(i - 1023.5 - ORACLE.x) - 45), max(0, abs(j - 1023.5 - ORACLE.z) - 36)) + 3 * (fbm(i / 6, j / 6, 2) - 0.5)); if (k >= 1 || !FARM[j * 2048 + i]) continue;
    LANDMAP[o + 3] = max(LANDMAP[o + 3], 215 * (1 - k)); MAP[o + 3] *= k; if (MAP[o] !== MAP[o + 2]) { MAP[o] *= k; MAP[o + 2] *= k; }
  }
  // and a way of sand up to its door, from the quay's walk to the steps between the bowls, fading into the grass on either side
  for (let j = 1176; j < 1220; j++) for (let i = 218; i < 266; i++) {
    const o = (j * 2048 + i) * 4 + 3, z = j - 1023.5, d = abs(i - 1023.5 - ORACLE.x - 8.43 - 1.6 * (fbm(z / 11 + 3, 5, 2) - 0.5)), w = 2 + 2.5 * sstep(167, 157, z), k = d + 5 * (fbm(i / 4, j / 4, 2) - 0.5) - w; /* (the grass shows from .35 of full to .65: some 6 m of it) */
    LANDMAP[o] = mix(min(LANDMAP[o], clamp(80 + 14 * k, 40, 255)), LANDMAP[o], sstep(193, 197, z));
  }
  // its ritual circle lies in sand too, fading out past the four lamps
  for (let j = 1188; j < 1231; j++) for (let i = 245; i < 288; i++) {
    const o = (j * 2048 + i) * 4 + 3, k = hypot(i - 1023.5 - ORACLE.x - 32.58, j - 1023.5 - ORACLE.z + 24.26) + 5 * (fbm(i / 4, j / 4, 2) - 0.5) - 7.6;
    LANDMAP[o] = min(LANDMAP[o], clamp(80 + 14 * k, 40, 255));
  }
  // green about the drinking hall's garden, the arbour and the tables, worn away at its edges
  for (let j = 1130; j < 1350; j++) for (let i = 460; i < 690; i++) {
    const [r, p] = hallRP(i - 1023.5, j - 1023.5), k = min(...[[431, 494, 79, 106], [493, 527, 11, 95]].map(([a, b, c, d]) => hypot(max(0, a - r, r - b), max(0, c - p, p - d)))); if (k > 14) continue;
    const o = (j * 2048 + i) * 4 + 3; LANDMAP[o] = max(LANDMAP[o], 200 * sstep(9, 0, k + 9 * (fbm(i / 7 + 5, j / 7, 3) - 0.35)));
  }
  // sand about the fruit dealer's house, green under its orchard and round its beds
  for (let j = 1200; j < 1370; j++) for (let i = 430; i < 560; i++) {
    const [r, p] = hallRP(i - 1023.5, j - 1023.5), off = (a, b, c, d) => hypot(max(0, a - r, r - b), max(0, c - p, p - d)), n = 9 * (fbm(i / 7 + 5, j / 7, 3) - 0.35), o = (j * 2048 + i) * 4 + 3, s = off(553, 600, 12, 73), k = min(off(560, 594, 79, 97), off(603, 623, 14, 47), off(604, 608, 57, 97));
    if (s < 12) LANDMAP[o] = min(LANDMAP[o], mix(LANDMAP[o], 36, sstep(9, 1, s + n))); if (k < 14) LANDMAP[o] = max(LANDMAP[o], 195 * sstep(7, 0, k + n));
  }
  // sand about the metal worker's house and yard
  for (let j = 1115; j < 1225; j++) for (let i = 460; i < 565; i++) {
    const [r, p] = hallRP(i - 1023.5, j - 1023.5), s = hypot(max(0, 501 - r, r - 533), max(0, 104 - p, p - 158)), o = (j * 2048 + i) * 4 + 3; if (s < 12) LANDMAP[o] = min(LANDMAP[o], mix(LANDMAP[o], 36, sstep(9, 1, s + 9 * (fbm(i / 7 + 5, j / 7, 3) - 0.35))));
  }
  // sand about the tool maker's workshop and yard, worn into the grass towards the canal
  for (let j = 780; j < 925; j++) for (let i = 465; i < 620; i++) {
    const [u, w] = toolUW(i - 1023.5, j - 1023.5), s = hypot(max(0, -50 - u, u - 34), max(0, 1 - w, w - 61, w - 61 + (-u - 25) * 0.35)), o = (j * 2048 + i) * 4 + 3; if (s < 12) LANDMAP[o] = min(LANDMAP[o], mix(LANDMAP[o], 36, sstep(9, 1, s + 9 * (fbm(i / 7 + 5, j / 7, 3) - 0.35))));
  }
  // sand about the textile artisan's house, its lines, vats and looms
  for (let j = 326; j < 470; j++) for (let i = 1140; i < 1275; i++) {
    const [u, w] = loomUW(i - 1023.5, j - 1023.5), s = min(hypot(max(0, -32 - u, u - 34), max(0, 15 - w, w - 62)), hypot(max(0, -15 - u, u - 22), max(0, 15 - w, w - 74))), o = (j * 2048 + i) * 4 + 3; if (s < 12) LANDMAP[o] = min(LANDMAP[o], mix(LANDMAP[o], 36, sstep(9, 1, s + 9 * (fbm(i / 7 + 5, j / 7, 3) - 0.35))));
  }
  // sand about the musician's house, his seats and his stage
  for (let j = 330; j < 472; j++) for (let i = 905; i < 1018; i++) {
    const x = i - 1023.5, z = j - 1023.5, s = min(hypot(max(0, -101 - x, x + 19), max(0, -676 - z, z + 622)), hypot(x - MUSES.x, z - MUSES.z) - 26), o = (j * 2048 + i) * 4 + 3; if (s < 12) LANDMAP[o] = min(LANDMAP[o], mix(LANDMAP[o], 36, sstep(9, 1, s + 9 * (fbm(i / 7 + 5, j / 7, 3) - 0.35))));
  }
  // the fishing village: trodden sand among its houses, green behind them for the palms, dark wet soil in its plots
  for (let j = 60; j < 440; j++) for (let i = 0; i < 380; i++) {
    const x = i - 1023.5, z = j - 1023.5; if (!nearVila(x, z)) continue; const [s, n] = vilaSN(x, z), r = 9 * (fbm(i / 7 + 5, j / 7, 3) - 0.35), o = (j * 2048 + i) * 4 + 3;
    const g = max(0, hypot(max(0, -150 - s, s - 185), max(0, 40 - n, n - (96 + 26 * (fbm(s / 40 + 3, 7, 2) - 0.5)))) + r); LANDMAP[o] = max(LANDMAP[o], 205 * sstep(12, 0, g));
    const e = min(offRect(s, n, -100, 118, -6, n < 30 ? 30 : 50), hypot((s - 72) / 1.15, n - 52) - 36, hypot(s + 88, n - 44) - 24); if (e < 14) LANDMAP[o] = min(LANDMAP[o], mix(LANDMAP[o], 30, sstep(12, 4, e + r)));
  }
  // the oasis: green round the pond and the plots, thinning out raggedly; trodden sand about the fire, the inn and the loads
  for (let j = 208; j < 358; j++) for (let i = 580; i < 822; i++) {
    const x = i - 1023.5, z = j - 1023.5, r = 9 * (fbm(i / 7 + 5, j / 7, 3) - 0.35), o = (j * 2048 + i) * 4 + 3; if (!nearOasis(x, z)) continue; const w = wayNear(eastWays()[7], x, z); if (w && w[0] < 8) continue;
    const g = max(0, min(offPond(x, z) - 11, offRect(x, z, -343, -285, -786, -760) - 1) + 1.3 * r); LANDMAP[o] = max(LANDMAP[o], 215 * sstep(11, 0, g)) * sstep(0.2, 2.2, offPond(x, z) + 0.12 * r); // (its bed is sand)
    const e = min(hypot(x - OCAMP.x, z - OCAMP.z) - 24, offRect(x, z, -404, -378, -702, -686), offRect(x, z, -284, -242, -754, -716)); if (e < 12) LANDMAP[o] = min(LANDMAP[o], mix(LANDMAP[o], 26, sstep(9, 1, e + r)));
  }
  // the irrigated fields by the outer canal: green between them, worn away at its edges; each field's own earth; trodden sand in the yard
  { const C = { ...CROP, 4: [0.2, 0.22, 0.1, 0.45, 0], 7: [0.2, 0.25, 0.17, 0.4, 0], 8: [0.17, 0.16, 0.085, 0.75, 0] };
    for (let j = 464; j < 790; j++) for (let i = 538; i < 915; i++) { const x = i - 1023.5, z = j - 1023.5; if (!nearCampo(x, z)) continue; const [a, d] = campoAD(x, z), m = (442 + d) * DEG, r = 9 * (fbm(i / 7 + 5, j / 7, 3) - 0.35), o = (j * 2048 + i) * 4;
      LANDMAP[o + 3] = max(LANDMAP[o + 3], 212 * sstep(8, 0, hypot(max(0, 217.8 - a, a - 250.2) * m, max(0, d - 97)) + r));
      { const [u, v] = campoYard(a, d), e = offRect(u, v, -17.5, 17.5, -14.6, 15); if (e < 5) LANDMAP[o + 3] = mix(LANDMAP[o + 3], 26, sstep(4, 0.5, e + 0.4 * r)); }
      for (const [a0, a1, d0, d1, k] of CFIELDS) { const e = min((a - a0) * m, (a1 - a) * m, d - d0, d1 - d) + 0.7 * (fbm(i / 3, j / 3, 2) - 0.5); if (e < 0) continue; const q = sstep(0, 1.1, e), c = C[k]; MAP[o + 3] = 255 * q; MAP[o + 1] = 255 * c[4]; for (let n = 0; n < 3; n++) LANDMAP[o + n] = 255 * sqrt(c[n]); LANDMAP[o + 3] = mix(LANDMAP[o + 3], 255 * c[3], q); } } }
  // the fishing quay: trodden sand in the yard, on the beach and about the house; grass by the ditch and the walk where the field gives way; the house's walk ends square
  for (let j = 1359; j < 1524; j++) for (let i = 1584; i < 1749; i++) { const x = i - 1023.5, z = j - 1023.5, o = (j * 2048 + i) * 4; if (!nearCais(x, z)) continue; const [u, v] = caisUV(x, z), C = CAISP, r = 5 * (fbm(i / 7 + 5, j / 7, 3) - 0.35);
    if (v > -74 && MAP[o + 3] > 0 && inCais(x, z) && (offCaisDitch(u, v) < 1.7 || !inCaisField(u, v))) { MAP[o + 3] = 0; LANDMAP[o + 3] = 205; } if (u < -8.6 && u > -14 && v > -44 && v < -33) MAP[o] = MAP[o + 2] = 0;
    const e = min(offRect(u, v, -33, 49, u < 9 ? -25 : -22.5, 8), offRect(u, v, -46, -30, -17, 8), offRect(u, v, C.house[0] - 10.4, C.house[0] + 10.6, C.house[1] - 6.4, C.house[1] + 11), offRect(u, v, 50.5, 59.5, -12, 14)) + r; if (e < 8) LANDMAP[o + 3] = min(LANDMAP[o + 3], mix(LANDMAP[o + 3], 28, sstep(7, 0.5, e))); }
  // the House of the Bee: green in its garden and by the ditch that feeds it, trodden sand in the work yard and round the gate
  for (let j = 680; j < 813; j++) for (let i = 534; i < 675; i++) { const x = i - 1023.5, z = j - 1023.5, o = (j * 2048 + i) * 4; if (!nearBees(x, z)) continue; const [u, v] = beesUV(x, z), r = 5 * (fbm(i / 7 + 5, j / 7, 3) - 0.35);
    { const e = min(offRect(u, v, -50, -15, 14, 60), offRect(u, v, -46, -33, 58, 67)) + 0.6 * r; if (e < 5) LANDMAP[o + 3] = max(LANDMAP[o + 3], 212 * sstep(5, 0, e)); } { const e = min(offRect(u, v, -4, 27, 13.5, 60), offRect(u, v, -14, -4, 46, 60) + 2, offRect(u, v, -13, -7, 8, 34)) + 0.5 * r; if (e < 4) LANDMAP[o + 3] = mix(LANDMAP[o + 3], 30, sstep(4, 0.5, e)); } if (inBees(x, z)) MAP[o + 3] = 0; if (u > 22.35 && u < 27 && v > 38 && v < 47) MAP[o] = MAP[o + 2] = 0; }
  // the vineyard: no crops in its ditches nor where it stands; trodden sand about the yard's works and before the chapel
  for (let j = 498; j < 612; j++) for (let i = 838; i < 1021; i++) { const x = i - 1023.5, z = j - 1023.5, o = (j * 2048 + i) * 4; if (!nearVinha(x, z)) continue; const wet = offVinhaWater(x, z) < 0.6; if ((wet || inVinha(x, z)) && MAP[o + 3] > 0) { if (wet) LANDMAP[o + 3] = max(LANDMAP[o + 3], 205); MAP[o + 3] = MAP[o + 1] = 0; }
    if (x < -124 && z < -443) { const e = min(...vinhaYard().map((p) => vinhaIn(p.toSpliced(3, 1), x, z))) - 2.5 + 5 * (fbm(i / 7 + 5, j / 7, 3) - 0.35); if (e < 5 && !wet) LANDMAP[o + 3] = min(LANDMAP[o + 3], mix(LANDMAP[o + 3], 28, sstep(5, 0, e))); } }
  // the east coast: the green thins out into the beach along a wandering line, crops and tracks stop short of it; the foot path's trodden earth
  for (let j = 846; j < 1202; j++) for (let i = 1778; i < 2048; i++) { const x = i - 1023.5, z = j - 1023.5, o = (j * 2048 + i) * 4;
    if (costaBox(x, z)) { const g = costaD('G', x, z); if (g < 16) { const w = sstep(-177, -164, z) * sstep(177, 162, z), k = mix(1, sstep(-3, 6, g + 13 * (fbm(x / 13 + 2, z / 13 + 5, 3) - 0.5)), w), c = mix(1, sstep(4.2, 5.2, g), w); LANDMAP[o + 3] *= MAP[o + 3] > 120 && c === 1 ? 1 : k; for (const n of [0, 2, 3]) MAP[o + n] *= c; } }
    if (offCostaWater(x, z) < 0.6) { if (MAP[o + 3] > 0) LANDMAP[o + 3] = max(LANDMAP[o + 3], 205); MAP[o + 3] = MAP[o + 1] = 0; } // (no crops in its ditches)
    const d = offCostaPath(x, z); if (d < 8) { /* (trodden bare in the middle; the grass thins out to it over some five metres, along the part of the map's range where the land's shader passes from sand to green) */ const e = max(0, d + 1.8 * (fbm(x / 3.1 + 7, z / 3.1 + 2, 3) - 0.5) * sstep(0.3, 2, d)), c = clamp(0.62 - 0.2 * e, 0, 1), k = x > 975 ? sstep(-6, 4, costaD('G', x, z)) : 1; MAP[o] = max(MAP[o] * sstep(1, 3, d), 255 * c * k); MAP[o + 2] *= sstep(1, 3, d); MAP[o + 3] *= sstep(2.4, 3.6, d); LANDMAP[o + 3] = min(LANDMAP[o + 3], 255 * (0.27 + 0.085 * e + 0.6 * sstep(5, 8, e))); } }
  // the fields' crops, on the ground as it is painted by now: tiles laid along each parcel, tilted with the land; where one would
  // run over the field's edge, a farm, a way or a bend of the land, whichever of its quarters fit
  { const tCrop = {}, S = CROP_TILE, g = land.drawnAt, at = (x, z) => ((clamp(floor(z + 1024), 0, 2047) * 2048 + clamp(floor(x + 1024), 0, 2047)) * 4), onField = (x, z) => { const o = at(x, z); return MAP[o + 3] > 120 && MAP[o] < 60; }, offWays = (x, z) => { const w = wayAt(x, z); return !(w && w[0] < 5) && !onPyrWay(x, z, 2.5) && onHallWay(x, z) > HALLW_HW + 1.4 && (hypot(x, z) > 700 || spokeLat(x, z) > 9); };
    for (const k of [1, 2, 3, 5, 6]) tCrop[k] = type(QL([0, 1, 2, 3], [0, 1, 2, 3], [1, 2, 2, 3]).map((l) => meshCrop(k, l)), K.LEAF, 30, 95, 1500, 0, NO_MIRROR | NO_BAKE, 280);
    const lay = (k, x, z, ux, uz, s, e) => { const d = s * S / 2, c = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => [x + (ux * a - uz * b) * d, z + (uz * a + ux * b) * d]); if (!onField(x, z) || c.some(([X, Z]) => !onField(mix(x, X, 0.85), mix(z, Z, 0.85)) || !offWays(X, Z))) return false;
      const y = c.map((p) => g(p[0], p[1])), m = (y[0] + y[1] + y[2] + y[3]) / 4, X = vnorm([ux * 2 * d, (y[1] + y[2] - y[0] - y[3]) / 2, uz * 2 * d]), Z = vnorm([-uz * 2 * d, (y[2] + y[3] - y[0] - y[1]) / 2, ux * 2 * d]), n = vnorm(vcross(Z, X)), h = g(x, z); if (n[1] < 0.88 || abs(m - h) > (k === 5 ? 0.2 : 0.22 * s + 0.05) || abs(y[0] + y[2] - y[1] - y[3]) > 0.7 * s) return false;
      const f = h2(e, 5) < 0.5 ? 1 : -1, C = CROP_TINT[k], t = 0.92 + 0.16 * h2(e, 7), xa = X.map((q) => q * f); put(tCrop[k], x, k === 5 ? max(m, h) : (m + h) / 2, z, s, qBasis(xa, n, vcross(xa, n)), rgb(C[0] * t, C[1] * t, C[2] * t, C[3]), 1 / s); return true; };
    for (let b = 0; b < 11; b++) for (let s = 0, n = parcelN(b); s < n; s++) { const use = parcelUse(b, s); if (!use.farm || !tCrop[use.kind]) continue;
      const len = TAU * (440 + (b + 0.5) * PB) / n, nu = round((PB - 5) / S), nv = round((len - 5) / S), P = (i, j) => parcelPt(b + mix(2.5 / PB, 1 - 2.5 / PB, i / nu), s + mix(2.5 / len, 1 - 2.5 / len, j / nv), b);
      for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const c = P(i + 0.5, j + 0.5), p = P(i + 0.5, j), q = P(i + 0.5, j + 1), r = P(i, j + 0.5), t = P(i + 1, j + 0.5), dx = q[0] - p[0], dz = q[1] - p[1], L = hypot(dx, dz), ux = dx / L, uz = dz / L, k = clamp(max(L, hypot(t[0] - r[0], t[1] - r[1])) / S, 0.9, 1.3), e = i * 97 + j * 13 + s * 7 + b * 1009;
        if (use.kind !== 5 && lay(use.kind, c[0], c[1], ux, uz, k, e)) continue; for (let m = 0; m < 4; m++) { const w = P(i + 0.25 + 0.5 * (m & 1), j + 0.25 + 0.5 * (m >> 1)); lay(use.kind, w[0], w[1], ux, uz, k / 2, e + m); } } }
    if (AUTO) console.log('crops ' + Object.entries(tCrop).map(([k, t]) => k + ':' + types[t].n + ' (' + types[t].lods.map((m) => meshes[m].ib.length / 3) + ')').join(' '));
  }
  return { meshes, types, inst: IB.slice(0, nI * 48), nI, MAP, LANDMAP, ground: land.drawnAt, hard };
}
