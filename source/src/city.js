// populating the world: domes, halls, villas, trees, flowers, vines, rocks, craft
// gH: land mesh height. hard (for collide.js): domes [x, z, R], halls [radius, mid angle, half angle, depth],
// villas [x, y, z, cos, sin, scale, variant], and each variant's shape
function populate({ tPost, type: typeAny, put: putAny, paint, MAP, LANDMAP, balRun, gH: gH0, gD, look, hard }) {
  const gH = (x, z, nat) => gH0(x, z, nat || (inGorge(x, z, -1) ? 2 : offOracle(x, z) < 40 || offHall(x, z) < 2.5 || offFruit(x, z) < 2.5 || offSmith(x, z) < 2.5 || offTool(x, z) < 2.5 || offLoom(x, z) < 2.5 || nearMuse(x, z) || nearVila(x, z) || nearOasis(x, z) || nearCampo(x, z) || nearQuarry(x, z) || nearCais(x, z) || nearBees(x, z) || nearCosta(x, z) || nearVinha(x, z) ? 3 : false)); // (about the stream's gorge the land is the gorge's own rim)
  // farmland and wild land draw from their own stream, so changes there move nothing in the city
  const rngA = RNG(20261), rngB = RNG(90210); let rng = rngA; const rr = (a, b) => a + (b - a) * rng();
  // what decides whether something is placed at all looks at the land as it was before the way to the north avenue: a
  // different answer would shift every random number after it, and with them the whole countryside
  const gN = (x, z) => gH(x, z, inEase(x, z) || inShore(x, z) || inDam(x, z) || inPyrWays(x, z) || inRing(x, z) && eastWays().some((W, i) => i && wayNear(W, x, z)));
  // bushes and rocks (`loose`) are not put down on the way to the west quay
  const inWalk = (x, z, m) => { const zn = zoneOf(x, z); return (zn === 4 || zn === 6) && (edgeDist(x, z) < KERB.bank + m || spokeLat(x, z) < KERB.city + m); }; // the garden quarters' paved ways
  const onWalk = (x, z, m) => { if (inWalk(x, z, m)) return true; const e = hypot(x, z) - RB.out(atan2(z, x)); return e > -1 && e < QWALK.b + m; }; // the outer quay's walk (and coping)
  let mute = false; // nothing is planted while set
  let onMoved = () => false;
  const leafy = new Set(), type = (lods, kind, ...a) => { const t = typeAny(lods, kind, ...a); if (kind === K.LEAF) leafy.add(t); return t; };
  const loose = new Set(), put = (ty, x, y, z, ...a) => { if (mute || (leafy.has(ty) && inStorm(x, z, 10)) || offCostaWater(x, z) < 1.1 || offVinhaWater(x, z) < 1.1) return; if (offOracle(x, z) < 40) { y += gH0(x, z) - gH0(x, z, 3); if (y > 5 && inOracle(x, z)) return; } /* (planted by the land before the oracle's plot, then set on it; nothing in its yard) */ if (offHall(x, z) < 2.5 || offFruit(x, z) < 2.5 || offSmith(x, z) < 2.5 || offTool(x, z) < 2.5 || offLoom(x, z) < 2.5 || inLoom(x, z) || nearMuse(x, z) || nearVila(x, z) || inVila(x, z) || nearOasis(x, z) || nearCampo(x, z) || nearQuarry(x, z) || nearCais(x, z) || nearBees(x, z) || nearCosta(x, z) || nearVinha(x, z)) { y += gH0(x, z) - gH0(x, z, 3); if (inHall(x, z) || inFruit(x, z) || inSmith(x, z) || inTool(x, z) || inLoom(x, z) || inMuse(x, z) || inVila(x, z) || inOasis(x, z) || inCampo(x, z) || inQuarry(x, z) || inCais(x, z) || inBees(x, z) || inCosta(x, z) || inVinha(x, z)) return; } /* (the drinking hall's, the fruit dealer's, the metal worker's, the tool maker's, the textile artisan's, the musician's, the fishing village's and the oasis' too) */ if (loose.has(ty) && (onPyrWay(x, z, 0.8) || riseOut(x, z) < 2 || inGorge(x, z, 1) || inCave(riverCave(), x, z))) return; if (loose.has(ty) && inDam(x, z)) { const w = damAt(x, z); const c = damWorks().cave, s = (x - c.x) * c.tx + (z - c.z) * c.tz; if (min(w.d, w.p) < 18 || onDam(x, z) || w.f < RIV_SHELF || (s > -5 && s < 50 && abs((z - c.z) * c.tx - (x - c.x) * c.tz) < 25)) return; } if (loose.has(ty) && (y < 16 || (z < 420 && (x > -46 || z < -290) && y - gH(x, z) < 2))) { const w = wayAt(x, z); if ((w && w[0] < 6) || onWalk(x, z, 0.7) || (y < 10.1 && onMoved(x, z))) return; } putAny(ty, x, y, z, ...a); };
  // plant types
  // leaf tints are square roots (the shader squares them); alpha seeds the flower colour
  // olive: tamarisk, plane: sycamore fig, pine: umbrella acacia, bloom: flowering acacia, cypress: date palm
  const TINT = { olive: [0.54, 0.57, 0.45], plane: [0.38, 0.48, 0.27], pine: [0.42, 0.46, 0.28], bloom: [0.4, 0.49, 0.3], cypress: [0.45, 0.5, 0.29], shrub: [0.38, 0.47, 0.29] };
  // no two crowns the same green
  const tintOf = (k, seed) => { const c = TINT[k], v = 0.78 + 0.34 * rng(), w = rng(); return rgb(c[0] * v * (0.92 + 0.22 * w), c[1] * v * (0.94 + 0.1 * rng()), c[2] * v * (1.12 - 0.25 * w), (seed & 255) / 255); };
  // trees: two variants per kind, four LODs. CROWN: each variant's crown reach at scale 1, the planting spacing. Fixed,
  // not measured: re-measuring would move every tree; a new kind needs its own entry.
  const CROWN = { olive: [5.091632558262888, 6.610734612997041], plane: [6.196414964566972, 7.050782126253885], pine: [6.66909194238408, 6.577589764967548], bloom: [4.719842778853082, 5.045086544746204], cypress: [4.3, 4.3] };
  const trees = {}, crowns = {};
  // Low: one level coarser, a fifth level from 250 m, forest thinning to a fifth beyond 750 m. Medium: the fifth level
  // replaces the fourth beyond 330 m. Distances in LODK units.
  const low = LV > 1, TL = QL([0, 1, 2, 3], [0, 1, 2, 4], [1, 2, 3, 4]);
  const treeType = (k, v, gen, ...d) => { const t = type(TL.map(gen), K.LEAF, ...d); crowns[t] = CROWN[k][v]; return t; };
  // Luxor's shade trees are acacias in several habits (the broadleaf crowns read as stippled cards): 'olive' and
  // 'plane' keep their own seeds and spacing but grow as acacias
  for (const k of ['olive', 'plane', 'pine', 'bloom']) trees[k] = [0, 1].map((v) => treeType(k, v, (l) => meshTree(k.length * 97 + v * 31 + 5, SPECIES[k === 'bloom' ? k : 'pine'], l), ...QL([85, 215, 3400, 0, 0, 330], [110, 280, 3400, 0, 0, 430], [90, 220, 3400, 1500, 0, 500])));
  trees.cypress = [0, 1].map((v) => treeType('cypress', v, (l) => meshPalm(41 + v, l), ...QL([90, 225, 3400, 0, 0, 340], [117, 292, 3400, 0, 0, 442], [95, 230, 3400, 1500, 0, 520])));
  // crowns may overlap by `lap` of their radii at most, so leaves don't cross leaves (a third cheaper to draw); rows
  // planted first (spoke cypresses) have right of way
  const CELL = 12, planted = new Map(); let nTree = 0, nCut = 0;
  const roomFor = (x, z, r, lap) => {
    const cx = floor(x / CELL), cz = floor(z / CELL), n = ceil((r + 14) * lap / CELL);
    for (let i = cx - n; i <= cx + n; i++) for (let j = cz - n; j <= cz + n; j++) { const c = planted.get(i * 8192 + j); if (c) for (let q = 0; q < c.length; q += 3) if ((x - c[q]) ** 2 + (z - c[q + 1]) ** 2 < ((r + c[q + 2]) * lap) ** 2) return false; }
    const key = cx * 8192 + cz, c = planted.get(key); if (c) c.push(x, z, r); else planted.set(key, [x, z, r]);
    return true;
  };
  // no trunk through a villa (its volumes, as in collide.js) or on the avenues' sphinxes; trunkBy: a trunk within d of a place
  const inVilla = (x, z, m = 0.9) => { const V = hard.villas, H = hard.shapes; for (let i = 0; i < V.length; i += 7) { const dx = x - V[i], dz = z - V[i + 2]; if (dx * dx + dz * dz > 300) continue;
    const s = V[i + 5], X = (dx * V[i + 3] - dz * V[i + 4]) / s, Z = (dx * V[i + 4] + dz * V[i + 3]) / s, o = V[i + 6] * 9; if (H[o] > 0 ? hypot(X, Z) < H[o] + m : abs(X) < H[o + 1] + m && abs(Z) < H[o + 2] + m) return true;
    if (H[o + 6] > 0 && abs(X - H[o + 4]) < H[o + 6] + m && abs(Z - H[o + 5]) < H[o + 7] + m) return true; } return false; };
  const trunkBy = (x, z, d) => { for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const c = planted.get((floor(x / CELL) + i) * 8192 + floor(z / CELL) + j); if (c) for (let q = 0; q < c.length; q += 3) if (hypot(x - c[q], z - c[q + 1]) < d) return true; } return false; };
  const inCanal = (x, z) => { const r = hypot(x, z), t = atan2(z, x); if (inWalk(x, z, 0.8)) return true; return r > RB.gar(t) - 0.8 && r < RB.out(t) + QWALK.b + 1.2; }; // the outer one, and the walk along it
  // all random numbers are drawn before deciding, so a skipped tree moves nothing else. `walls`: keep the crown off buildings
  const tree = (k, x, y, z, s = 1, seed = (rng() * 256) | 0, lap = 0.69, walls = false) => {
    const ty = trees[k][seed & 1], sc = s * rr(0.85, 1.2), q = qYaw(rng() * TAU), tint = tintOf(k, seed), sy = rr(0.9, 1.15);
    // (one in the way to the west quay moves to its side)
    const w = (y < 16 || y - gH(x, z) < 2) && wayAt(x, z); if (w && w[0] < 7.4) { const m = 7.4 + (seed & 3) * 0.4 - w[0]; x += w[2] * m; z += w[3] * m; y = gH(x, z);
      // (where ways meet, that may be on the next one: once more, or not at all)
      let v = wayAt(x, z); if (v && v[0] < 5.8) { x += v[2] * (7.6 - v[0]); z += v[3] * (7.6 - v[0]); y = gH(x, z); v = wayAt(x, z); if (v && v[0] < 5.8) { nCut++; return false; } } }
    if ((walls && !free(x, z, crowns[ty] * sc * 0.45 - 1.2)) || !roomFor(x, z, crowns[ty] * sc, lap) || inVilla(x, z) || onMoved(x, z) || onPyrWay(x, z, 1.6) || riseOut(x, z) < 5 || inGorge(x, z, 3) || inCave(riverCave(), x, z) || inCanal(x, z) || (spokeLat(x, z) < 9.3 && !(abs(x) > 100 && (z > 0 || x < 0) && hypot(x, z) > WAY_END + 24))) { nCut++; return false; }
    put(ty, x, y, z, sc, q, tint, sy); nTree++; return true;
  };
  const shrubDef = [[0.9, 0.8, LT.HYDRANGEA, 40, 0.34, { tile2: LT.BROAD, frac2: 0.5 }], [0.6, 0.55, LT.LAVENDER, 30, 0.34, { up: 1 }], [1.1, 0.9, LT.BLOSSOM, 44, 0.36, { tile2: LT.BROAD, frac2: 0.5 }], [1.0, 1.1, LT.BROAD, 30, 0.46, {}], [0.8, 0.5, LT.BLOSSOM, 30, 0.32, { tile2: LT.LAVENDER, frac2: 0.5 }]];
  const shrubs = shrubDef.map((d, i) => type([meshShrub(11 + i, d[0], d[1], d[2], d[3], d[4] * LEAFK, d[5]), meshShrub(11 + i, d[0], d[1], d[2], ceil(d[3] / 3), d[4] * 1.7 * LEAFK, d[5]), meshShrub(11 + i, d[0], d[1], d[2], 4, d[4] * 3.1 * LEAFK, d[5])], K.LEAF, 120, 290, 1400, 420));
  for (const t of shrubs) loose.add(t);
  // flower seeds per kind: hydrangea blue / white / rose, lavender lilac, bougainvillea magenta, mixed
  const SEEDS = [[1, 7, 4, 4], [2, 6], [0, 5, 4, 4], [4], [1, 4, 4, 0]];
  const shrubAt = (k, x, y, z, s = 1) => [shrubs[k], x, y, z, s * rr(0.8, 1.3), qYaw(rng() * TAU), tintOf('shrub', SEEDS[k][(rng() * SEEDS[k].length) | 0]), rr(0.85, 1.2)], shrub = (...a) => put(...shrubAt(...a)); // (shrubAt draws the random numbers, for one that may not be planted)
  // width, drop, cards, blossom share
  const vines = [[2.8, 2.3, 36, 0.0], [2.8, 2.6, 40, 0.55], [2.6, 1.6, 30, 0.3]].map((d, i) => type([meshVine(71 + i, d[0], d[1], d[2], d[3]), meshVine(71 + i, d[0], d[1], ceil(d[2] / 3), d[3], 1.7), meshVine(71 + i, d[0], d[1], 7, d[3], 3.4)], K.LEAF, 140, 300, 1200, 400));
  const vine = (x, y, z, yaw, k = (rng() * 3) | 0) => put(vines[k], x, y, z, rr(0.9, 1.25), qYaw(yaw), tintOf('shrub', [0, 5, 1, 0, 2][(rng() * 5) | 0]), rr(0.8, 1.3));
  const tPlanter = type([meshPlanter(0), meshPlanter(1)], K.SOLID, 100, 1e9, 420), tUrn = type([meshUrn()], K.SOLID, 1e9, 1e9, 200), tDry = [0, 1, 2].map((k) => type((LV > 1 ? [1] : [0, 1]).map((l) => meshDryPlant(k, l)), K.LEAF, 40, 1e9, 200));
  // an urn and the dry-land plant in it, k (its turn and tone from its place: no random number is drawn)
  const urn = (x, y, z, s, k) => { put(tUrn, x, y, z, s); const h = (n) => { const v = sin(x * 12.99 + z * 78.23 + n * 37.7) * 43758.5453; return v - floor(v); }, c = [[0.44, 0.52, 0.36], [0.5, 0.55, 0.45], [0.72, 0.63, 0.42]][k ??= floor(h(1) * 3)], v = 0.9 + 0.2 * h(2); put(tDry[k], x, y, z, s * (0.94 + 0.12 * h(3)), qYaw(h(4) * TAU), rgb(c[0] * v, c[1] * v, c[2] * v, [7, 7, 4][k] / 255)); };
  const planter = (x, y, z, yaw) => { put(tPlanter, x, y, z, 1, qYaw(yaw)); const c = cos(yaw), s = sin(yaw), k = [1, 4, 0, 2, 1][(rng() * 5) | 0]; for (const o of [-0.65, 0.65]) shrub(k, x + c * o, y + 0.7, z - s * o, 0.62); };
  // trees on paving stand in a kerbed bed of grass; nearBed: within d of one
  const soil = []; // bushes round the temples: each in its own patch of soil
  const tBed = type([meshTreeBed(0), meshTreeBed(1)], K.SOLID, 45, 1e9, 420), beds = [];
  const bedAt = (x, y, z, yaw) => { put(tBed, x, y, z, 1, qYaw(yaw)); beds.push([x, z]); }, nearBed = (x, z, d) => beds.some((b) => abs(b[0] - x) < d && abs(b[1] - z) < d);
  // [x, z, radius] claimed by buildings
  const occ = [], free = (x, z, r) => { for (const o of occ) if ((x - o[0]) ** 2 + (z - o[1]) ** 2 < (r + o[2]) ** 2) return false; return true; };

  // civic ring: temples, halls, plazas
  const domes = [15, 18.5, 22].map((R) => ({ R, solid: type([meshTemple(R, 0).mesh, meshTemple(R, 1).mesh], K.SOLID, 260, 1e9, 1e9) }));
  const hm = new MB(1 << 16), hallAnchors = [];
  for (let k = 0; k < 6; k++) {
    const A = TOWERS[k];
    for (const sd of [-1, 1]) {
      let a = A + sd * rr(15.5, 18.5) * DEG, r = rr(170, 178), d = domes[(k * 2 + (sd > 0 ? 1 : 0)) % 3], tries = 0;
      // keep clear of bays and canal edges: step inwards, then try a smaller dome
      while (edgeDist(r * cos(a), r * sin(a)) < d.R + 9.5 && tries++ < 40) { if (tries % 4 === 0 && d.R > 15) d = domes[domes.indexOf(d) - 1]; else { r -= 2.5; a += sd * 0.6 * DEG; } }
      if (AUTO && edgeDist(r * cos(a), r * sin(a)) < d.R + 5) console.log(`dome ${k}/${sd} overhangs its quay`);
      const x = r * cos(a), z = r * sin(a);
      // the temple faces the sanctuary across the moat
      rng(); put(d.solid, x, LAND, z, 1, qYaw(atan2(z, -x))); occ.push([x, z, d.R + 5.5]); hard.domes.push(x, z, d.R); paint(x, z, d.R + 9, 0, 255, 2);
      for (let i = 0; i < 35; i++) rng();
      // beds and cypress around the steps, only on dry ground
      const dry = (X, Z, m) => zoneOf(X, Z) === 2 && edgeDist(X, Z) > m;
      for (let i = 0; i < 20; i++) {
        const b = i / 20 * TAU + rng() * 0.1, q = d.R + 6.6, X = x + q * cos(b), Z = z + q * sin(b), X2 = x + (q + 1.5) * cos(b), Z2 = z + (q + 1.5) * sin(b); if (i % 5 === 0) continue;
        const f = dry(X, Z, 1.6) && shrubAt((k + i * 3) % 5, X, LAND, Z);
        if (i % 5 === 2 && dry(X2, Z2, 2) && tree('cypress', X2, LAND, Z2, 0.8)) { bedAt(X2, LAND, Z2, PI / 2 - b); if (f) { f[1] = X2 - 0.7 * cos(b); f[3] = Z2 - 0.7 * sin(b); f[2] += BED.y - 0.04; f[4] *= 0.55; } } else if (f) soil.push([X, Z]);
        if (f) put(...f);
      }
    }
    // arcaded hall along the moat, facing the sanctuary
    const a0 = A - 20.5 * DEG, a1 = A + 20.5 * DEG; let rm = 0; for (let t = a0; t <= a1; t += 0.02) rm = max(rm, RB.moat(t));
    const rc = rm + 10.5; hall(hm, rc, a0, a1, 11, -1, k, hallAnchors); hard.halls.push(rc, (a0 + a1) / 2, (a1 - a0) / 2, 11);
    for (let t = a0; t <= a1; t += 0.03) occ.push([rc * cos(t), rc * sin(t), 7]);
  }
  put(type([hm.build()], K.SOLID), 0, 0, 0);
  for (const a of hallAnchors) { if (a[4] === 0) { if (rng() < 0.5) vine(a[0], a[1], a[2], a[3]); } else shrub((rng() * 5) | 0, a[0], a[1], a[2], 1.1); }
  // towers stand clear
  for (let k = 0; k < 6; k++) occ.push([TOWER_R * cos(TOWERS[k]), TOWER_R * sin(TOWERS[k]), 12]);

  // garden quarter: villas
  const NV = 14, villas = [];
  // Low: one level coarser (far level: windows laid on plain walls, see `bay`)
  for (let v = 0; v < NV; v++) { const a = meshVilla(v + 1, low ? 1 : 0), b = meshVilla(v + 1, low ? 2 : 1); villas.push({ ty: type([a.mesh, b.mesh], K.SOLID, 330, 1e9, 3000), anchors: a.anchors, slab: a.slab, wr: a.wr }); hard.shapes.push(...a.shape); }
  const PLASTER = [[0.92, 0.85, 0.72], [0.9, 0.86, 0.78], [0.84, 0.84, 0.82], [0.72, 0.86, 0.84], [0.93, 0.74, 0.7], [0.93, 0.9, 0.84], [0.9, 0.8, 0.62]];
  let nVilla = 0, plan = null, nPlan = 0;
  const villa = (x, y, z, yaw) => {
    const x0 = x, z0 = z;
    const vi = (rng() * NV) | 0, v = villas[vi], s = rr(0.92, 1.1), c = PLASTER[(rng() * PLASTER.length) | 0], co = cos(yaw), si = sin(yaw);
    if (plan && mute) plan.push({ x, z, s, co, si, v, x0: x, z0: z }); else if (plan) { x = plan[nPlan].x; z = plan[nPlan++].z; }
    put(v.ty, x, y + (vi % 5) * 0.012, z, s, qYaw(yaw), rgb(c[0], c[1], c[2])); /* (no two slabs level, where they touch) */ occ.push([x0, z0, 8.2 * s]); nVilla++; hard.villas.push(x, y, z, co, si, s, vi);
    if (!mute && hypot(x, z) < 420) { paint(x, z, 9.5, 2, 200, 2.5); paint(x, z, 7, 1, 230, 2); }
    for (const a of v.anchors) {
      const X = x + (a[0] * co + a[2] * si) * s, Z = z + (-a[0] * si + a[2] * co) * s, Y = y + a[1] * s;
      if (a[4] === 0) { if (rng() < 0.7) vine(X, Y, Z, a[3] + yaw, rng() < 0.6 ? 1 : (rng() * 3) | 0); } else if (a[4] === 1) { shrub((rng() * 5) | 0, X, Y, Z, 1.1); if (rng() < 0.5) urn(X + 1, Y, Z + 0.6, 1.2); } else if (rng() < 0.8) planter(X, Y, Z, a[3] + yaw);
    }
  };
  const quarter = () => { for (const [fi, fo] of [[RB.mid, RB.chi], [RB.cho, RB.gar]]) for (let r = 262; r < 372; r += 21.5) {
    const n = floor(TAU * r / 25);
    for (let i = 0; i < n; i++) {
      const t = (i + rr(0.15, 0.85)) / n * TAU, q = r + rr(-6, 6), x = q * cos(t), z = q * sin(t);
      if (q < fi(t) + 12 || q > fo(t) - 12 || spokeLat(x, z) < 18 || !free(x, z, 9)) continue;
      villa(x, LAND, z, t + (rng() < 0.5 ? 0 : PI) + rr(-0.5, 0.5));
    }
  } };
  // The quarter is laid out twice with the same random numbers: first on paper, where any house whose terrace or wing
  // reaches a paved way moves off it, the shortest way clear of its neighbours; then in place. (What is planted later
  // still follows the first layout, so nothing else moves.)
  { const draw = rng, tape = [], n = occ.length, m = hard.villas.length; plan = []; mute = true; rng = () => { const v = draw(); tape.push(v); return v; };
    quarter(); occ.length = n; hard.villas.length = m; nVilla = 0; mute = false;
    const wing = (h, x, z, a, b) => { const w = h.v.wr, X = w[0] + a * w[2], Z = w[1] + b * w[3]; return [x + (X * h.co + Z * h.si) * h.s, z + (-X * h.si + Z * h.co) * h.s]; };
    const round = (h, x, z) => { const R = [[x, z, h.v.slab * h.s]]; if (h.v.wr) R.push([...wing(h, x, z, 0, 0), max(h.v.wr[2], h.v.wr[3]) * 1.08 * h.s]); return R; };
    // how far it reaches into the ways (kerb and a margin; behind the avenues' palms)
    const over = (h, x, z) => { let d = 0; const P = []; for (let i = 0; i < 16; i++) P.push([x + h.v.slab * h.s * cos(i * PI / 8), z + h.v.slab * h.s * sin(i * PI / 8)]); if (h.v.wr) for (const a of [-1, 0, 1]) for (const b of [-1, 0, 1]) P.push(wing(h, x, z, a, b));
      for (const p of P) { const zn = zoneOf(p[0], p[1]); d = max(d, zn === 4 || zn === 6 ? max(KERB.bank + 1 - edgeDist(p[0], p[1]), KERB.city + 2.9 - spokeLat(p[0], p[1])) : 9); } return d; };
    const near = (h, x, z) => { let d = 0; const A = round(h, x, z); for (const q of plan) if (q !== h && hypot(q.x - x, q.z - z) < 40) for (const a of A) for (const b of round(q, q.x, q.z)) d = max(d, a[2] + b[2] - hypot(a[0] - b[0], a[1] - b[1])); return d; };
    for (const h of plan) { if (over(h, h.x, h.z) <= 0) continue; const own = near(h, h.x, h.z); let best = [1e9];
      for (let q = 0; q < 16; q += 0.5) for (let i = 0; i < 24; i++) { const x = h.x0 + q * cos(i * PI / 12), z = h.z0 + q * sin(i * PI / 12), e = q + 60 * over(h, x, z) + 20 * max(0, near(h, x, z) - own); if (e < best[0]) best = [e, x, z]; }
      h.x = best[1]; h.z = best[2]; }
    let k = 0; rng = () => tape[k++]; quarter(); rng = draw; }
  if (AUTO) console.log("houses moved off the walks: " + plan.filter((h) => h.x !== h.x0 || h.z !== h.z0).map((h) => hypot(h.x - h.x0, h.z - h.z0).toFixed(1)).join(" "));
  const moved = plan.filter((h) => h.x !== h.x0 || h.z !== h.z0); plan = null;
  // on the terrace of a house that has moved
  onMoved = (x, z) => { for (const h of moved) if (hypot(x - h.x, z - h.z) < h.v.slab * h.s + 0.3) return true; return false; };

  // trees and flowers in the city
  // spoke cypress rows: the city's vertical rhythm
  // the spokes are avenues of sphinxes facing across the way, with date palms behind them
  const tSph = type([meshSphinx(0), meshSphinx(1)], K.SOLID, 90, 1e9, 1600);
  for (const s of SPOKES) for (let r = 128; r < 640; r += 8.5) for (const sd of [-1, 1]) {
    const x = r * cos(s) - sd * 10.6 * sin(s), z = r * sin(s) + sd * 10.6 * cos(s), zn = zoneOf(x, z);
    if (r < 420 ? (zn === 4 || zn === 6 || zn === 2) && edgeDist(x, z) > 9 && free(x, z, 1.5) : abs(angd(s, PI / 2)) > 0.1 && coastR(s) - r > 30 && rng() < 0.8) { if (tree('cypress', x, r < 420 ? LAND : gH(x, z), z) && zn === 2) bedAt(x, LAND, z, -s); }
  }
  // the sphinxes, in pairs: at both ends of each stretch between bridges and some 25-35 m apart along it (in the gaps
  // between the palms); outside the city every 34 m
  for (const s of SPOKES) {
    const at = (r, sd) => { const L = r < 424 ? 7.3 : 7; return [r * cos(s) - sd * L * sin(s), r * sin(s) + sd * L * cos(s)]; }, runs = {};
    for (let r = 132.2; r < 644; r += 8.5) {
      const zn = zoneOf(...at(r, 1)), ok = (sd) => { const [x, z] = at(r, sd); return zoneOf(x, z) === zn && (r < 424 ? (zn === 2 || zn === 4 || zn === 6) && edgeDist(x, z) > 5 : abs(angd(s, PI / 2)) > 0.1 && coastR(s) - r > 26 && riverDist(x, z) > 20 && hypot(x, z) - RB.out(atan2(z, x)) > 7.5); };
      if (ok(1) && ok(-1)) (runs[zn] ||= []).push(r);
    }
    for (const zn in runs) {
      const R = runs[zn], n = R.length - 1, m = max(1, round(n * 8.5 / (zn === '8' ? 34 : 30)));
      for (let i = 0; i <= m; i++) { let r = R[i * 2 > m ? n - round(n * (m - i) / m) : round(n * i / m)]; while (r > 460 && [-1, 1].some((sd) => { const w = wayAt(...at(r, sd)); return w && w[0] < 10; })) r -= 2; /* (clear of the mouths of other ways) */ if (s === SPOKES[1]) r += r > 455 && r < 470 ? 4 : r > 424 && r < 435 ? -0.9 : r > 570 && r < 580 ? -3.4 : 0; /* (and of the drinking hall's walks and the fruit dealer's) */ for (const sd of [-1, 1]) { const [x, z] = at(r, sd); put(tSph, x, r < 424 ? LAND : gH(x, z) - 0.3, z, 0.75, qYaw(atan2(sd * cos(s), sd * sin(s)))); } }
    }
  }
  // a place too near the water, moved in from the bank to distance d
  const inland = (x, z, ed, d) => { if (ed >= d) return [x, z]; const r = hypot(x, z), t = atan2(z, x), out = min(abs(r - RB.mid(t)), abs(r - RB.cho(t))) < ed + 0.01 ? 1 : -1, k = 1 + out * (d - ed) / r; return [x * k, z * k]; };
  // date palms above all, then tamarisk, sycamore fig, acacia, a few in flower
  const pick = (x, z) => { const h = rng(), n = fbm(x / 60 + 5, z / 60 + 2, 2); return h < 0.72 ? 'cypress' : h < 0.72 + 0.06 * (1.3 - n) ? 'olive' : h < 0.83 ? 'plane' : h < 0.98 ? 'pine' : 'bloom'; };
  const bare = []; // plaza spots whose tree found no room: a patch of flowers
  for (let gx = -420; gx < 420; gx += 6.3) for (let gz = -420; gz < 420; gz += 6.3) {
    const x = gx + rr(0, 5.8), z = gz + rr(0, 5.8), zn = zoneOf(x, z);
    if (zn !== 2 && zn !== 4 && zn !== 6) continue;
    const ed = edgeDist(x, z); if (ed < 2.6 || spokeLat(x, z) < 12.5 || !free(x, z, zn === 2 ? 2 : -1.2)) continue;
    if (rng() > (zn === 2 ? 0.2 : 0.22) + 0.55 * sstep(30, 8, ed)) continue; // an oasis: thick by the water, sparse on the sand
    const [X, Z] = zn === 2 ? [x, z] : inland(x, z, ed, KERB.bank + 1.2 + ed * 0.2);
    const k = pick(x, z), ok = tree(k, X, LAND, Z, zn === 2 ? 0.9 : 1, undefined, undefined, zn !== 2); if (zn !== 2) { if (ok) paint(X, Z, 1.4, 1, 180, 1.5); continue; }
    paint(x, z, 1.2, 0, 0, 0.8); paint(x, z, 1.2, 1, 255, 0.8);
    const fl = [shrubAt(3, x + 0.5, LAND, z + 0.3, 0.6), shrubAt((rng() * 5) | 0, x - 0.4, LAND, z - 0.5, 0.6)];
    if (ok) { bedAt(x, LAND, z, PI / 2 - atan2(z, x)); for (const f of fl) { f[2] += BED.y - 0.04; f[4] *= 0.6; put(...f); } } else bare.push([x, z, fl]);
  }
  // flower beds: drifts of one kind, thickest by villas and paths
  for (let gx = -420; gx < 420; gx += 2.5) for (let gz = -420; gz < 420; gz += 2.5) {
    const x = gx + rr(0, 2.3), z = gz + rr(0, 2.3), zn = zoneOf(x, z);
    if (zn !== 4 && zn !== 6 && zn !== 2) continue;
    const n = fbm(x / 23 + 9, z / 23 + 1, 3), ed = edgeDist(x, z);
    if (ed < 1.4 || spokeLat(x, z) < 8.3 || !free(x, z, 0.3)) continue;
    const bed = zn === 2 ? (n > 0.68 && MAP[((floor(z + 1024) * 2048 + floor(x + 1024)) * 4)] < 128) : n > 0.62 - 0.25 * sstep(25, 6, ed) || ed < 5 && n > 0.3;
    if (!bed || rng() < 0.55) continue;
    const [X, Z] = zn === 2 ? [x, z] : inland(x, z, ed, ed < KERB.bank + 1 ? ed + 3.8 : 0);
    const f = shrubAt(floor(fbm(x / 41 + 3, z / 41 + 7, 2) * 9) % 5, X, LAND, Z); if (zn !== 2 || !nearBed(x, z, 2.4)) put(...f); if (zn === 2 || !inWalk(X, Z, 0.7)) paint(X, Z, 1.3, 1, 255, 1);
  }
  // the plazas' paving closes round the kerbs
  for (const [x, z] of beds) paint(x, z, 1.9, 0, 255, 0.8);
  for (const [x, z] of soil) if (!nearBed(x, z, 2.4)) { paint(x, z, 0.9, 0, 0, 0.8); paint(x, z, 0.9, 1, 255, 0.8); }
  for (const [x, z, fl] of bare) if (!nearBed(x, z, 2.6)) { paint(x, z, 1.2, 0, 0, 0.8); for (const f of fl) put(...f); }
  // civic plazas: beds cut into the paving
  for (let i = 0; i < 2600; i++) {
    const t = rng() * TAU, r = rr(130, 214), x = r * cos(t), z = r * sin(t);
    if (zoneOf(x, z) !== 2 || edgeDist(x, z) < 3.2 || spokeLat(x, z) < 9 || !free(x, z, 1.2) || fbm(x / 19 + 2, z / 19 + 6, 2) < 0.52) continue;
    const f = shrubAt(floor(fbm(x / 37 + 13, z / 37 + 1, 2) * 9) % 5, x, LAND, z); if (nearBed(x, z, 2.2)) continue;
    put(...f); paint(x, z, 1.5, 0, 0, 1.2); paint(x, z, 1.5, 1, 255, 1.2);
  }
  // vines over the quay walls; here and there steps down to the water
  const tLanding = type([meshLanding(0), meshLanding(1)], K.SOLID, 75, 1e9, 1500), landings = [];
  for (const [f, land] of [[RB.moat, 1], [RB.civ, -1], [RB.mid, 1], [RB.chi, -1], [RB.cho, 1], [RB.gar, -1], [RB.out, 1]]) {
    let next = rr(10, 50);
    for (let t = 0; t < TAU;) {
      const R = f(t), x = R * cos(t), z = R * sin(t), dR = (f(t + 1e-3) - f(t - 1e-3)) / 2e-3, tx = dR * cos(t) - R * sin(t), tz = dR * sin(t) + R * cos(t), l = hypot(tx, tz);
      // outward boundary normal; the vine faces the water
      const nx = tz / l * -land, nz = -tx / l * -land;
      next -= 2.7;
      if (f === RB.out && abs(angd(t, RIV_MOUTH.t)) * R < 16) { t += 2.7 / l; continue; } // river mouth: see below
      if (next < 0 && f !== RB.moat && f !== RB.chi && f !== RB.cho && spokeLat(x, z) > 18) { put(tLanding, x + nx * 0.25, 10.3, z + nz * 0.25, 1, qYaw(atan2(nx, nz))); landings.push([x + nx * 0.25, z + nz * 0.25, atan2(nx, nz)]); next = rr(45, 85); t += 6 / l; continue; }
      // (Luxor's quay walls are bare stone: no vines hang over them)
      t += 2.7 / l;
    }
  }

  // outer shelf: villas, woods, shore rocks
  // green land: the Nile's flood plain and the river banks (as painted in world.js); palm groves only there
  const lushAt = (x, z) => { const r = hypot(x, z), d = coastR(atan2(z, x)) - r; return max(sstep(380, 230, d), sstep(150, 40, riverDist(x, z))); };
  const inWood = (x, z) => woodAt(x, z) > 0.62 && lushAt(x, z) > 0.5;
  const onMap = (x, z, ch) => (abs(x) < 1023 && abs(z) < 1023 ? MAP[(floor(z + 1024) * 2048 + floor(x + 1024)) * 4 + ch] : 0);
  const cleared = [];
  for (let i = 0, n = 0; i < 900 && n < 46; i++) {
    const t = rng() * TAU, r = rr(455, 800); let x = r * cos(t), z = r * sin(t);
    if (coastR(t) - r < 45 || lushAt(x, z) < 0.4 || spokeLat(x, z) < 20 || !free(x, z, 22) || abs(angd(t, PI / 2)) < 0.85 || riverDist(x, z) < 45) continue;
    let h = gN(x, z), out = false; if (abs(gN(x + 6, z) - h) + abs(gN(x, z + 6) - h) > 1.3 || h < 6) continue;
    h = gH(x, z);
    let X0 = x, Z0 = z; if (x < 0 && z > 0) { const w = wayNear(way(), x, z); if (w && w[0] < 18) { X0 += w[2] * (18 - w[0]); Z0 += w[3] * (18 - w[0]); } }
    { const w = wayAt(x, z); if (w && w[0] < 18) { out = w[6] >= 0; x += w[2] * (18 - w[0]); z += w[3] * (18 - w[0]); h = gH(x, z); } } // back from the ways outside the city
    villa(x, h - 0.1, z, rng() * TAU); n++; { const o = occ[occ.length - 1]; if (out) { o[0] = X0; o[1] = Z0; } }
    // (what is planted looks at the cleared ground round it: for one moved back, that moves only once all is planted)
    if (out) { const i0 = floor(X0 + 1024) - 24, j0 = floor(Z0 + 1024) - 24, keep = []; for (let j = 0; j < 49; j++) for (let i = 0; i < 49; i++) keep.push(MAP[((j0 + j) * 2048 + i0 + i) * 4 + 3]); paint(X0, Z0, 15, 3, 0, 6);
      cleared.push(() => { keep.forEach((v, k) => { MAP[((j0 + floor(k / 49)) * 2048 + i0 + k % 49) * 4 + 3] = v; }); paint(x, z, 15, 3, 0, 6); }); } else paint(x, z, 15, 3, 0, 6);
    for (let k = 0; k < 9; k++) { const b = rng() * TAU, q = rr(10, 20), X = x + q * cos(b), Z = z + q * sin(b); tree(k < 3 ? 'cypress' : pick(X, Z), X, gH(X, Z), Z); }
    for (let k = 0; k < 14; k++) { const b = rng() * TAU, q = rr(8.5, 13), X = x + q * cos(b), Z = z + q * sin(b); shrub((rng() * 5) | 0, X, gH(X, Z), Z); }
  }
  for (let gx = -1000; gx < 1000; gx += 8) for (let gz = -1000; gz < 1000; gz += 8) {
    const x0 = gx + 4, z0 = gz + 4, r = hypot(x0, z0), t = atan2(z0, x0); if (r < RB.out(t) + 14 || coastR(t) - r < 12 || r > 1050) continue;
    if (spokeLat(x0, z0) < 9 || !free(x0, z0, 6) || riverDist(x0, z0) < 19) continue;
    if (inWood(x0, z0)) { const x = gx + rr(0, 8), z = gz + rr(0, 8); tree(rng() < 0.75 ? 'cypress' : pick(x, z), x, gH(x, z), z, 1.1, undefined, 0.6); } // palm groves: a closed canopy, crowns may meet
    else if (rng() < 0.05 + 0.1 * lushAt(x0, z0) && onMap(x0, z0, 3) < 80 && (lushAt(x0, z0) > 0.3 || rng() < 0.15)) { const x = gx + rr(0, 8), z = gz + rr(0, 8); tree(rng() < 0.6 ? 'cypress' : rng() < 0.5 ? 'pine' : 'olive', x, gH(x, z), z); } // a lone tree, not in a tilled field
  }
  // Medium: coarse level from 150 m; Low: only a coarse one
  const rocks = [1, 2, 3].map((s) => type(QL([meshRock(s)], [meshRock(s), meshRock(s, 4)], [meshRock(s, 3)]), K.SOLID, LV === 1 ? 150 : 1e9, 1e9, 1500));
  for (const t of rocks) loose.add(t);
  for (let t = 0; t < TAU; t += 0.004) {
    if (abs(angd(t, PI / 2)) < 0.8 || rng() < 0.35) continue;
    const r = coastR(t) + rr(-16, 26), x = r * cos(t), z = r * sin(t), g = gN(x, z), h = gH(x, z); if (g > 3.5 || g < -3) continue;
    put(rocks[(rng() * 3) | 0], x, h - 0.2, z, rr(0.8, 4.2), qMul(qYaw(rng() * 6), qAxis(1, 0, 0.3, rr(-0.5, 0.5))), 0xffffffff, rr(0.6, 1.1));
  }
  // forest on the lower mountain slopes, thinning with height
  for (let gx = -2900; gx < 3100; gx += 15) for (let gz = -3300; gz < -430; gz += 15) {
    const x = gx + rr(0, 15), z = gz + rr(0, 15), r = hypot(x, z); if (r < 700 || northOf(x, z) < 0.25 || riverDist(x, z) > 60) continue; // desert hills: trees only along the river
    const h = gN(x, z); if (h < 12 || h > 330 + 130 * fbm(x / 300, z / 300, 2)) continue;
    if (abs(gN(x + 8, z) - h) + abs(gN(x, z + 8) - h) > 9 || fbm(x / 210 + 1, z / 210 + 5, 3) < 0.36 + h / 1400 || riverDist(x, z) < 15) continue;
    tree(rng() < 0.45 ? 'pine' : rng() < 0.15 ? 'plane' : 'cypress', x, gH(x, z), z, rr(1.0, 1.4), undefined, 0.55);
  }

  // farmland: lanes, farms, orchards, hedges and walls
  // what stands on the parcels (painted in world.js); the wild land below uses the second random stream
  rng = rngB;
  // clear of canal, coast, river, spoke roads, harbour and buildings
  const open = (x, z, m = 3) => { const r = hypot(x, z), t = atan2(z, x); return r - RB.out(t) > 26 && coastT(t) - r > 28 && riverDist(x, z) > RIV_SHELF + 6 && spokeLat(x, z) > 8.5 && abs(angd(t, PI / 2)) > 48 * DEG && free(x, z, m); };
  // is a circle clear of the trees planted so far?
  const noTree = (x, z, r) => { const cx = floor(x / CELL), cz = floor(z / CELL), n = ceil((r + 8) / CELL); for (let i = cx - n; i <= cx + n; i++) for (let j = cz - n; j <= cz + n; j++) { const c = planted.get(i * 8192 + j); if (c) for (let q = 0; q < c.length; q += 3) if ((x - c[q]) ** 2 + (z - c[q + 1]) ** 2 < (r + c[q + 2] * 0.5) ** 2) return false; } return true; };
  const tHedge = [0, 1].map((v) => type([0, 1, 2].map((l) => meshHedge(v, l)), K.LEAF, 110, 260, 1500, 500)), tWall = type([meshFieldWall()], K.SOLID, 1e9, 1e9, 1300);
  const tFarm = [0, 1, 2].map((v) => type([meshFarm(v, 0), meshFarm(v, 1)], K.SOLID, 300, 1e9, 3000));
  const FIELDSTONE = rgb(0.74, 0.69, 0.62); // darker than the shore rocks
  const NBAND = 11, LANES = [2, 5], secLen = (b) => TAU * (440 + (b + 0.5) * PB) / parcelN(b);
  // lanes: a track along two rings of boundaries, all the way round; none over bare sand, where they led nowhere (rubbed
  // out once all is planted: what stands by them looks at the map)
  for (const b of LANES) { const n = parcelN(b); for (let v = 0; v < n; v += 1.5 / secLen(b)) { const [x, z] = parcelPt(b, v, b); if (open(x, z, 4)) { paint(x, z, 1.5, 0, 255, 1.3); paint(x, z, 2.4, 3, 0, 1.5); paint(x, z, 1.4, 2, 0, 1.5);
    if (lushAt(x, z) < 0.6) cleared.push(() => { const i0 = floor(x + 1024), j0 = floor(z + 1024), k = sstep(0.3, 0.6, lushAt(x, z)); for (let j = j0 - 4; j <= j0 + 4; j++) for (let i = i0 - 4; i <= i0 + 4; i++) { const o = (j * 2048 + i) * 4; if (MAP[o + 2] < 40) MAP[o] = min(MAP[o], 255 * k); } }); } } }
  let nFarm = 0, nEdge = 0;
  for (let b = 0; b < NBAND; b++) for (let s = 0, n = parcelN(b); s < n; s++) {
    const use = parcelUse(b, s); if (!use.farm) continue;
    // a farmstead with trees in the corner of every other parcel with level ground
    if (h2(b * 3 + 1, s * 11 + 5) < 0.5) {
      let [x, z] = parcelPt(b + 0.24, s + 0.26, b), h = gH(x, z); const g = gN(x, z);
      if (open(x, z, 15) && noTree(x, z, 11) && g > 6 && abs(gN(x + 8, z) - g) + abs(gN(x, z + 8) - g) < 1.1) {
        const c = PLASTER[(rng() * PLASTER.length) | 0], yaw = -atan2(z, x) + (rng() < 0.5 ? 0 : PI) + rr(-0.3, 0.3);
        // (back from the avenue to the pyramids; the choices after it still see it in its old place)
        const fs = rr(0.95, 1.1), X0 = x, Z0 = z; if (onPyrWay(x, z, 16)) for (const W of pyrWays()) { const w = wayNear(W.near, x, z), d = W.hw + 17; if (w && w[0] < d) { x += w[2] * (d - w[0]); z += w[3] * (d - w[0]); h = gH(x, z); } }
        { const w = wayAt(x, z); if (w && w[6] >= 17 && w[0] < 20) { x += w[2] * (20 - w[0]); z += w[3] * (20 - w[0]); h = gH(x, z); } } // (and from the inner ring of ways)
        put(tFarm[nFarm++ % 3], x, h - 0.12, z, fs, qYaw(yaw), rgb(c[0], c[1], c[2])); occ.push([X0, Z0, 11.5]); for (const f of [(X, Z) => { paint(X, Z, 13, 3, 0, 4); paint(X, Z, 12, 2, 0, 3); paint(X, Z, 9.5, 0, 255, 3); }]) { f(X0, Z0); if (x !== X0) cleared.push(() => { paint(X0, Z0, 13, 0, 0, 4); f(x, z); }); }
        for (let k = 0; k < 5; k++) { const a = rng() * TAU, q = rr(12.5, 17), X = x + q * cos(a), Z = z + q * sin(a); tree(k < 3 ? 'cypress' : k < 4 ? 'pine' : 'olive', X, gH(X, Z), Z); }
        for (let k = 0; k < 6; k++) { const a = rng() * TAU, q = rr(11.5, 14), X = x + q * cos(a), Z = z + q * sin(a); shrub((rng() * 5) | 0, X, gH(X, Z), Z); }
      }
    }
    // orchard rows following the parcel
    if (use.kind === 4) for (let fu = 0.1; fu < 0.92; fu += 7.6 / PB) for (let fv = 0.08; fv < 0.94; fv += 7.6 / secLen(b)) {
      const [x, z] = parcelPt(b + fu, s + fv, b); if (open(x, z, 5)) tree(use.id < 0.65 ? 'cypress' : 'olive', x, gH(x, z), z, use.id < 0.65 ? 0.85 : 0.62, undefined, 0.6); // date-palm groves
    }
  }
  // dry-stone walls that would enclose nothing (bare sand or wild growth on both sides) are left out: along these lines, x0, z0, x1, z1
  const IDLE_WALLS = [[750,-118,760,-4],[-738,104,-747,-19],[-280,-1045,-174,-1050],[-129,-553,-59,-557],[-547,-190,-535,-234],[166,-692,218,-679],[830,82,810,138],[-64,-930,-62,-978],[-283,-1050,-303,-1093],[165,-680,216,-667],[227,-357,261,-400],[836,-74,849,-29],[844,262,829,289],[206,-882,220,-876],[847,5,840,35],[-118,-1052,-103,-1052],[-53,-556,-52,-556],[806,146,807,146],[904,32,905,32]];
  const idleWall = (x, z) => IDLE_WALLS.some(([a, b, c, d]) => { const ex = c - a, ez = d - b, t = clamp(((x - a) * ex + (z - b) * ez) / (ex * ex + ez * ez), 0, 1); return hypot(x - a - ex * t, z - b - ez * t) < 3.2; });
  // a boundary from one parcel corner to the next: nothing, hedge, dry-stone wall or tree row; pts ~6 m apart
  const edgeRun = (pts, pick01) => {
    const kind = pick01 < 0.26 ? 0 : pick01 < 0.62 ? 1 : pick01 < 0.8 ? 2 : 3, sort = ['cypress', 'pine', 'cypress'][floor(pick01 * 97) % 3]; if (!kind) return;
    for (let i = 0; i + 1 < pts.length; i++) {
      const a = pts[i], c = pts[i + 1], x = (a[0] + c[0]) / 2, z = (a[1] + c[1]) / 2, L = hypot(c[0] - a[0], c[1] - a[1]), y = gH(x, z); if (L < 2 || y < 3 || !open(x, z) || onMap(x, z, 0) > 60) continue;
      const dy = clamp((gH(c[0], c[1]) - gH(a[0], a[1])) / L, -0.6, 0.6), q = qMul(qYaw(-atan2(c[1] - a[1], c[0] - a[0])), qAxis(0, 0, 1, atan2(dy, 1))) /* (leaning with the land) */, k = L / 6.2 * hypot(1, dy); nEdge++;
      // along the way to the west quay hedges and walls stand back to its sides; what crosses it is left out
      const w = wayAt(x, z), tt = kind === 1 ? tintOf('shrub', 0) : FIELDSTONE, hk = kind === 1 ? rr(0.85, 1.25) : 1;
      if (kind < 3 && [-0.5, 0, 0.5].some((u) => onPyrWay(x + (c[0] - a[0]) * u, z + (c[1] - a[1]) * u, 0.4))) continue; // (nor across the avenue to the pyramids)
      if (w && w[0] < 6.3 && kind < 3) {
        if (abs((c[0] - a[0]) * w[4] + (c[1] - a[1]) * w[5]) / L < 0.8) continue;
        const X = x + w[2] * (6.3 - w[0]), Z = z + w[3] * (6.3 - w[0]); if (wayAt(X, Z)[0] < 6) continue;
        if (kind === 1 || !idleWall(X, Z)) put(kind === 1 ? tHedge[i & 1] : tWall, X, gH(X, Z) - (kind === 1 ? 0.1 : 0), Z, k, q, tt, hk / k); continue;
      }
      if (kind < 3 && lostEdge(x, z)) continue;
      if (kind === 1) put(tHedge[i & 1], x, y - 0.1, z, k, q, tt, hk / k);
      else if (kind === 2) { if (![-2, 0, 2].some((u) => trunkBy(x + (c[0] - a[0]) / L * u, z + (c[1] - a[1]) / L * u, 1.5)) && !idleWall(x, z)) put(tWall, x, y, z, k, q, FIELDSTONE, 1 / k); } // (open where a tree stands)
      else if (i % 2 === 0) tree(sort, x, y, z, 0.85, undefined, 0.6);
    }
  };
  const line = (n, f) => { const p = []; for (let i = 0; i <= n; i++) p.push(f(i / n)); return p; };
  for (let b = 0; b < NBAND; b++) for (let s = 0, n = parcelN(b), sl = secLen(b); s < n; s++) {
    const use = parcelUse(b, s), m = parcelPt(b - 0.1, s + 0.5, b), pin = parcelAt(m[0], m[1]), lane = LANES.includes(b);
    // inner edge (a lane has one each side), then the edge towards the next sector
    if (use.farm || parcelUse(pin.b, pin.s).farm) for (const off of lane ? [-3.3, 3.3] : [0]) edgeRun(line(max(1, round(sl / 6.2)), (f) => parcelPt(b + off / PB, s + f, b)), h2(b * 13 + 7 + (off > 0 ? 50 : 0), s * 5 + 2) * (lane ? 0.74 : 1) + (lane ? 0.26 : 0));
    if (use.farm || parcelUse(b, (s + 1) % n).farm) edgeRun(line(10, (f) => parcelPt(b + f, s + 1, b)), h2(b * 13 + 1, s * 5 + 2));
  }
  if (AUTO) console.log(`farms ${nFarm} · boundary segments ${nEdge}`);

  // wild land: bushes, flower drifts, boulders
  // wherever nothing else stands, on the shelf and the open foothills
  const wild = (x, z, hill) => {
    const dn = fbm(x / 75 + 2.2, z / 75 + 9.1, 2), q = rng(), lush = lushAt(x, z);
    if (lush < 0.4) { // desert: now and then a few stones, half buried
      if (q > 0.965) for (let i = 0, n = 1 + ((rng() * 3) | 0); i < n; i++) { const X = x + rr(-5, 5), Z = z + rr(-5, 5), s = rr(0.3, hill ? 2.6 : 1.2) * (rng() < 0.3 ? 2 : 1); put(rocks[(rng() * 3) | 0], X, gH(X, Z) - 0.45 * s, Z, s, qMul(qYaw(rng() * 6), qAxis(1, 0, 0.3, rr(-0.4, 0.4))), rgb(0.95, 0.84, 0.7), rr(0.5, 0.9)); }
      return;
    }
    if (q < 0.12 + 0.5 * sstep(0.4, 0.7, dn)) { // bushes, alone or a few
      for (let i = 0, n = 1 + ((rng() * 3) | 0); i < n; i++) { const X = x + rr(-3.5, 3.5), Z = z + rr(-3.5, 3.5); put(shrubs[3], X, gH(X, Z) - 0.1, Z, rr(1.3, 2.7), qYaw(rng() * TAU), tintOf(rng() < 0.4 ? 'olive' : 'shrub', 4), rr(0.7, 1.1)); }
    } else if (q < 0.75 && fbm(x / 38 + 6.1, z / 38 + 1.7, 2) > 0.58) { // a drift of one flower
      const k = [1, 4, 0, 2][floor(fbm(x / 160 + 3, z / 160 + 8, 2) * 8) & 3]; for (let i = 0; i < 4; i++) { const X = x + rr(-5, 5), Z = z + rr(-5, 5); shrub(k, X, gH(X, Z), Z, 0.8); }
    } else if (q > (hill ? 0.8 : 0.9)) { // boulders, half sunk
      for (let i = 0, n = 1 + ((rng() * 3) | 0); i < n; i++) { const X = x + rr(-4, 4), Z = z + rr(-4, 4), s = rr(0.5, hill ? 3.2 : 1.9); put(rocks[(rng() * 3) | 0], X, gH(X, Z) - 0.3 * s, Z, s, qMul(qYaw(rng() * 6), qAxis(1, 0, 0.3, rr(-0.4, 0.4))), FIELDSTONE, rr(0.6, 1.1)); }
    }
  };
  for (let gx = -1160; gx < 1160; gx += 13) for (let gz = -1160; gz < 1160; gz += 13) {
    const x = gx + rr(0, 13), z = gz + rr(0, 13), r = hypot(x, z), t = atan2(z, x);
    if (r < RB.out(t) + 16 || r > 1160 || coastT(t) - r < 8 || abs(angd(t, PI / 2)) < 45 * DEG || onMap(x, z, 3) > 80 || onMap(x, z, 0) > 80 || spokeLat(x, z) < 7 || riverDist(x, z) < RIV_SHELF || !free(x, z, 2) || gN(x, z) < 2.5) continue;
    wild(x, z, false);
  }
  for (let gx = -2900; gx < 3100; gx += 16) for (let gz = -3400; gz < -500; gz += 16) {
    const x = gx + rr(0, 16), z = gz + rr(0, 16), r = hypot(x, z); if (r <= 1160 || northOf(x, z) < 0.15 || riverDist(x, z) < RIV_SHELF) continue;
    const h = gN(x, z); if (h < 2.5 || h > 520 || abs(gN(x + 8, z) - h) + abs(gN(x, z + 8) - h) > 11) continue;
    wild(x, z, true);
  }
  // the pyramids' causeways and the avenue that leads to them
  hard.ways = pyrWays().map((W) => { const c = W.P[W.P.length >> 1], L = [meshCauseway(W, c, 0), meshCauseway(W, c, 1)]; put(type(L, K.SOLID, 260), c[0], 0, c[1]); return [L[1], c[0], 0, c[1], 0]; });
  // green along the pyramids' lake (the desert's side) and the stream that feeds it: palms in clumps, bushes, stones
  { const keep = rng; rng = RNG(4711);
    for (let gx = -1740; gx < -580; gx += 11) for (let gz = -2040; gz < -1040; gz += 11) {
      const x = gx + rr(0, 11), z = gz + rr(0, 11), q = rng(), w = damAt(x, z), near = max(sstep(58, 22, w.d) * (1 - w.e), sstep(46, 18, w.f)); if (min(w.d, w.p) < 18 || onDam(x, z) || w.f < RIV_SHELF + 2 || q > near * 0.75) continue;
      const h = gH(x, z), grove = fbm(x / 52 + 2, z / 52 + 6, 2) + near * 0.1; if (abs(gH(x + 4, z) - h) + abs(gH(x, z + 4) - h) > 4.5) continue;
      if (grove > 0.52 && q < near * 0.42) tree('cypress', x, h, z, rr(0.8, 1.25), undefined, 0.6);
      else if (q < near * 0.6) shrub((rng() * 5) | 0, x, h, z, rr(0.8, 1.4));
      else { const s = rr(0.4, 1.6); put(rocks[(rng() * 3) | 0], x, h - 0.35 * s, z, s, qYaw(rng() * 6), FIELDSTONE, rr(0.7, 1.1)); }
    }
    // the north avenue: sphinxes in pairs where it leaves the green land and where it reaches the forecourt, and between
    // them palms in clumps, now on one side, now on the other
    { const W = pyrWays()[10], at = (s, o) => { let i = 0; while (i < W.P.length - 2 && W.P[i + 1][2] < s) i++; const a = W.P[i], b = W.P[i + 1], l = b[2] - a[2], c = (b[0] - a[0]) / l, d = (b[1] - a[1]) / l; return [a[0] + c * (s - a[2]) - d * o, a[1] + d * (s - a[2]) + c * o, c, d]; }, m = meshSphinx(1);
      for (const s of [150, 166, W.len - 78, W.len - 62, W.len - 46]) for (const sd of [-1, 1]) { const [x, z, c, d] = at(s, sd * 8.6), y = min(...[-3, 0, 3].flatMap((u) => [-3, 0, 3].map((v) => gD(x + u, z + v)))) - 0.12, a = atan2(sd * c, sd * d); put(tSph, x, y, z, 0.75, qYaw(a)); hard.ways.push([m, x, y, z, a, 0.75]); }
      let sd = 1; for (let s = 196; s < W.len - 96; s += rr(38, 50), sd = -sd) for (let k = 0; k < 6; k++) { const [x, z] = at(s + rr(-9, 9), sd * rr(9.5, 19)); if (k < 4) tree('cypress', x, gH(x, z), z, rr(0.85, 1.2), undefined, 0.45); else shrub((rng() * 5) | 0, x, gH(x, z), z, rr(0.8, 1.2)); } }
    rng = keep; }
  for (const f of cleared) f();
  // the way to the west quay: paved like the avenue (track and verge at once, see `terrain`); palms along its last
  // stretch, and a grove where the avenue used to run on to the shore
  { const { P, lane } = way();
    for (const [x0, x1, z0, z1] of [[-875, -560, 95, 420], [-14, 830, -835, 420], [-760, -14, -835, -290], [-875, -560, -290, 95], [-560, -430, -290, 420]]) for (let j = 1024 + z0; j < 1024 + z1; j++) for (let i = 1024 + x0; i < 1024 + x1; i++) {
      const w = wayAt(i + 0.5 - 1024, j + 0.5 - 1024), o = (j * 2048 + i) * 4; if (!w || w[0] > 8) continue;
      if (w[6] >= 0 && eastWays()[w[6]].br && riverDist(i + 0.5 - 1024, j + 0.5 - 1024) < 22) { MAP[o] = MAP[o + 2] = MAP[o + 3] = 0; continue; } // (under the bridge)
      const k = clamp(0.775 + (WAY_HW + 0.15 - w[0]) * 0.4, 0, 1), v = w[0] < 7 ? 255 * k : 0; if (v > 0) { MAP[o] = max(MAP[o] * (1 - k), v); MAP[o + 2] = max(MAP[o + 2] * (1 - k), v); } else MAP[o] *= sstep(6, 8, w[0]);
      MAP[o + 3] *= sstep(5.5, 8, w[0]); }
    // the village's ways and the oasis': only beside them
    for (const W of hallWays().slice(-19)) for (const p of W.P) for (let j = floor(p[1] + 1019); j < p[1] + 1029; j++) for (let i = max(0, floor(p[0] + 1019)); i < p[0] + 1029; i++) { const w = wayNear(W, i + 0.5 - 1024, j + 0.5 - 1024), o = (j * 2048 + i) * 4, hw = W.hw || HALLW_HW; if (!w || w[0] > hw + 2) continue; const v = 255 * clamp(0.775 + (hw + 0.15 - w[0]) * 0.4, 0, 1); MAP[o] = max(MAP[o], v); MAP[o + 2] = max(MAP[o + 2], v); }
    // the drinking hall's walks, the fruit dealer's, the metal worker's, the tool maker's, the textile artisan's and the musician's
    for (const [i0, i1, j0, j1] of [[455, 690, 1140, 1335], [460, 622, 774, 896], [1174, 1260, 326, 466], [932, 1021, 364, 472]]) for (let j = j0; j < j1; j++) for (let i = i0; i < i1; i++) { const x = i + 0.5 - 1024, z = j + 0.5 - 1024, d = onHallWay(x, z), o = (j * 2048 + i) * 4; if (d > 5) continue; const k = clamp(0.775 + (HALLW_HW + 0.15 - d) * 0.4, 0, 1), v = d < HALLW_HW + 2 ? 255 * k : 0; if (v > 0) { MAP[o] = max(MAP[o], v); MAP[o + 2] = max(MAP[o + 2], v); } }
    for (let j = 1024 - 1023; j < 1024 - 884; j++) for (let i = 1024 - 9; i < 1024 + 9; i++) { const o = (j * 2048 + i) * 4; MAP[o] = MAP[o + 2] = 0; } // (the north avenue's old end; it turns off there, on its own paving)
    rng = RNG(4711);
    for (let i = lane + 6; i < P.length - 16; i += 5) for (const sd of [-1, 1]) { const a = P[i], b = P[i + 1], l = b[2] - a[2], x = a[0] - (b[1] - a[1]) / l * 7.6 * sd, z = a[1] + (b[0] - a[0]) / l * 7.6 * sd; if (free(x, z, 1)) tree('cypress', x, gH(x, z), z, 0.9, undefined, 0.55); }
    const s = SPOKES[1]; for (let i = 0; i < 60; i++) { const r = rr(WAY_END + 30, 866), l = rr(-8, 8), x = r * cos(s) - l * sin(s), z = r * sin(s) + l * cos(s), w = wayAt(x, z); if (w && w[0] < 9) continue; if (i % 3) shrub((rng() * 5) | 0, x, gH(x, z), z, 1.1); else tree(i % 2 ? 'cypress' : 'pine', x, gH(x, z), z, 1, undefined, 0.6); }
    // the eastern way: palms along it through the green land, and the same grove at the south-east avenue's old end
    const palms = (E) => { for (let i = 16; i < E.length - 30; i += 5) for (const sd of [-1, 1]) { const a = E[i], b = E[i + 1], l = b[2] - a[2], x = a[0] - (b[1] - a[1]) / l * 7.8 * sd, z = a[1] + (b[0] - a[0]) / l * 7.8 * sd, k = lushAt(x, z); const T = [undefined, 0.55]; if (k > 0.35 && riverDist(x, z) > 24 && free(x, z, 1)) tree('cypress', x, gH(x, z), z, 0.9, ...T); } };
    palms(eastWays()[0].P);
    const e = SPOKES[5]; for (let i = 0; i < 60; i++) { const r = rr(WAY_END + 34, 850), l = rr(-8, 8), x = r * cos(e) - l * sin(e), z = r * sin(e) + l * cos(e), w = wayAt(x, z), h = gH(x, z); if ((w && w[0] < 9) || h < 3.5) continue; if (i % 3) shrub((rng() * 5) | 0, x, h, z, 1.1); else tree(i % 2 ? 'cypress' : 'pine', x, h, z, 1, undefined, 0.6); }
    palms(eastWays()[1].P); palms(eastWays()[7].P);
    const g = SPOKES[2]; for (let i = 0; i < 60; i++) { const r = rr(WAY_END + 58, 860), l = rr(-8, 8), x = r * cos(g) - l * sin(g), z = r * sin(g) + l * cos(g), w = wayAt(x, z), h = gH(x, z); if ((w && w[0] < 9) || h < 3.5) continue; if (i % 3) shrub((rng() * 5) | 0, x, h, z, 1.1); else tree(i % 2 ? 'cypress' : 'pine', x, h, z, 1, undefined, 0.6); }
    palms(eastWays()[10].P); palms(eastWays()[17].P); for (const k of [18, 19, 20]) palms(eastWays()[k].P); }
  rng = rngA;

  // the boats (boatMesh): all rock at their moorings (tint's alpha 253); hit: solid
  const BT = {}, boat = (k, x, y, z, yaw, s = 1, hit = true) => { const L = BT[k] ||= [boatMesh(k, 0), boatMesh(k, 1)]; put(L.ty ??= type(L, K.SOLID, 150, 1e9, 3000), x, y, z, s, qYaw(yaw), 0xfdffffff); if (hit) (hard.banks ||= []).push([L[1], x, y, z, yaw, s]); };
  // solar barques: either side of the south pier, at the foot of the west quay's steps and of the pyramids' stair, and one crossing between
  for (const s of [-1, 1]) boat('barque', s * 12.4, 0.02, 556, -PI / 2);
  { const a = 236 * DEG, F = FARPYR, y = F.y + 0.12; boat('barque', WQ[0] + 57.9 * cos(a), 0.02, WQ[1] + 57.9 * sin(a), atan2(-cos(a), -sin(a))); boat('barque', 0, 0.02, F.quay - y * 1.6 - 5, 0); boat('barque', 90, 0.02, 860, -PI / 2 - 0.25); }
  // harbour: stepped quays, south pier, breakwaters
  const xm = new MB(1 << 15), S90 = PI / 2;
  // steps rising 0.18 m up and in from (r, y)
  const steps = (r, y, n) => { const p = []; for (let i = 0; i < n; i++) { p.push([r, y + 0.18, M.STEP]); r -= 0.3; y += 0.18; p.push([r, y, M.STEP]); } return p; };
  // occlusion for flights [r, y, n]: the back of each tread is darker, so a stair reads as steps from any side
  const stepAO = (...fl) => (r, y) => { for (const [r0, y0, n] of fl) if (r <= r0 + 0.01 && r >= r0 - n * 0.3 - 0.01 && y >= y0 - 0.01) return (r0 - r) / 0.3 - (y - y0) / 0.18 > -0.5 ? 0.5 : 1; return y < 1 ? 0.6 + 0.4 * sstep(-6, 1, y) : 1; };
  // quays: ten sectors of one mesh, each with its own LOD (a ramp beyond ~130 m, see meshPodiumStair)
  const QC = 466, QS = 8.6 * DEG;
  const quay = (far) => { const m = new MB(1 << 13), st = (r, y, n) => (far ? [] : steps(r, y, n)), fl = (r) => (r < 479.3 && r > 471.9) || (r < 461.3 && r > 453.9); m.ea = 255;
    m.lathe([[487, -7, M.QUAY], [487, 1.26, M.TRIM], [486.9, 1.36, M.TERRACE], [479.2, 1.36, M.STEP], ...st(479.2, 1.36, 24), [472, 5.68, M.TERRACE], [461.2, 5.68, M.STEP], ...st(461.2, 5.68, 24), [454, 10, M.TERRACE], [444, 10, M.TRIM], [444, 9.6]],
      { seg: 11, cx: -QC, a0: -QS / 2 - 1e-5, a1: QS / 2 + 1e-5, up: far ? M.STEP : undefined, ao: far ? (r, y) => (y < 1 ? 0.6 + 0.4 * sstep(-6, 1, y) : fl(r) ? 0.8 : 1) : stepAO([479.2, 1.36, 24], [461.2, 5.68, 24]) }); return m.build(); };
  const tQuay = type([quay(0), quay(1)], K.SOLID, 105, 1e9, 1e9);
  for (let k = 0; k < 10; k++) { const a = S90 + (k - 4.5) * QS; put(tQuay, QC * cos(a), 0, QC * sin(a), 1, qYaw(-a)); }
  // quay ends: a closing wall and a kerb; the terrain beside takes the same section (quayY)
  for (const sd of [-1, 1]) {
    const a = S90 + sd * QUAY_END, c = cos(a), s = sin(a), tx = -s * sd, tz = c * sd; // t: away from the quays
    const Wp = (r, y, w) => [r * c + tx * w, y, r * s + tz * w], sec = [[444, 10], [454, 10], [461.2, 5.68], [472, 5.68], [479.2, 1.36], [487, 1.36]];
    const Qd = (p, n, ao = 1) => xm.quad(...p.map((q) => xm.v(q[0], q[1], q[2], n[0], n[1], n[2], ao)));
    xm.mat = M.QUAY; xm.ea = 255; xm.poly([[444, -7], ...sec, [487, -7]].map((p) => Wp(p[0], p[1], 0)), [tx, 0, tz], 0.85); xm.ea = 0;
    xm.mat = M.TRIM;
    for (let i = 0; i < sec.length - 1; i++) {
      const [r0, y0] = sec[i], [r1, y1] = sec[i + 1], sl = (y1 - y0) / (r1 - r0), T = 0.4, B = 0.6;
      Qd([Wp(r0, y0 + T, 0), Wp(r1, y1 + T, 0), Wp(r1, y1 + T, B), Wp(r0, y0 + T, B)], [-sl * c, 1, -sl * s]);
      Qd([Wp(r0, y0 + T, B), Wp(r1, y1 + T, B), Wp(r1, y1 - 1.4, B), Wp(r0, y0 - 1.4, B)], [tx, 0, tz]);
      Qd([Wp(r0, y0 + T, 0), Wp(r1, y1 + T, 0), Wp(r1, y1 - 0.25, 0), Wp(r0, y0 - 0.25, 0)], [-tx, 0, -tz]);
    }
    Qd([Wp(487, 1.76, 0), Wp(487, 1.76, 0.6), Wp(487, -7, 0.6), Wp(487, -7, 0)], [c, 0, s], 0.9);
    Qd([Wp(444, 10.4, 0), Wp(444, 10.4, 0.6), Wp(444, 8.6, 0.6), Wp(444, 8.6, 0)], [-c, 0, -s]);
    // the ground up against it
    const b = [466 * c, 466 * s], bank = meshQuayBank(sd, b, gD, look); put(type([bank], K.SOLID), b[0], 0, b[1]); (hard.banks ||= []).push([bank, b[0], 0, b[1], 0]);
  }
  xm.ea = 255;
  for (const sd of [-1, 1]) {
    const a0 = S90 + sd * 8 * DEG, a1 = S90 + sd * 37 * DEG;
    xm.lathe([[646, -7, M.QUAY], [646, 2.6, M.TRIM], [645.9, 2.7, M.PAVE], [634.1, 2.7, M.TRIM], [634, 2.6, M.QUAY], [634, -7]], { seg: 50, a0: min(a0, a1), a1: max(a0, a1) });
    // round heads a step above the arm, against z-fighting
    xm.lathe([[9, -7, M.QUAY], [9, 2.72, M.TRIM], [8.9, 2.82, M.PAVE], [5, 2.82, M.TRIM], [5, 3.6], [4.9, 3.7, M.PAVE], [0, 3.7]], { seg: 20, cx: 640 * cos(a0), cz: 640 * sin(a0) });
    cupola(xm, 640 * cos(a0), 3.7, 640 * sin(a0), 2.6, 0);
    xm.lathe([[7.6, -7, M.QUAY], [7.6, 2.72, M.TRIM], [7.5, 2.82, M.PAVE], [0, 2.82]], { seg: 16, cx: 640 * cos(a1), cz: 640 * sin(a1) });
  }
  xm.ea = 0;
  const pier = bridge(xm, 0, PIER[0], 0, PIER[1], SPOKE_W, pierY(PIER[0]), pierY(PIER[1]), 0, 9, -7, 1);
  for (const sd of [-1, 1]) {
    for (let i = 0; i < 18; i++) { const z = PIER[0] + i * 8, x = sd * (SPOKE_W - 0.19); balRun([x, pierY(z) + 0.34, z], [x, pierY(z + 8) + 0.34, z + 8], i === 17); }
    xm.mat = M.TRIM; xm.box(min(sd * 6.4, sd * 7.2), 9.6, PIER[0] - 0.42, max(sd * 6.4, sd * 7.2), pierY(PIER[0]) + 0.36, PIER[0] + 0.42, 0.04); // a block closes the kerb's end, under the first post
  }
  // pier deck lies on the round head (a little lower, same reason)
  xm.ea = 255; xm.lathe([[16, -7, M.QUAY], [16, 9.96, M.TRIM], [15.9, 10.26, M.PAVE], [0, 10.26]], { seg: 32, cz: 608, ao: (r, y) => 0.6 + 0.4 * sstep(0, 4, y) }); xm.ea = 0;
  cupola(xm, 0, 10.26, 608, 4.2, 0);
  for (let i = 3; i < 21; i++) { const a = i / 24 * TAU - S90 + PI / 24, b = (i + 1) / 24 * TAU - S90 + PI / 24; balRun([15.4 * cos(a), 10.26, 608 + 15.4 * sin(a)], [15.4 * cos(b), 10.26, 608 + 15.4 * sin(b)], i === 20); }

  // finger piers with moored craft, pavilions on the middle terrace
  xm.ea = 255;
  for (let k = -5; k <= 5; k++) {
    if (!k) continue; const a = S90 + k * 6.6 * DEG, c = cos(a), s = sin(a);
    xm.fr = [487 * c, 0, 487 * s, cos(-a), sin(-a), 1]; xm.mat = M.QUAY; xm.box(-0.5, -7, -1.6, 26, 1.1, 1.6, 0.06); xm.mat = M.TERRACE; xm.box(-0.1, 1.1, -1.7, 26.1, 1.36, 1.7, 0.05); xm.fr = null; // (its deck meets the quay's edge, level with it: any lap would flicker)
    boat('skiff', 505 * c - 3.7 * s, 0.02, 505 * s + 3.7 * c, -a);
    if (k % 2) cupola(xm, 466.5 * c, 5.68, 466.5 * s, 2.4, 0);
  }
  xm.ea = 0;
  // harbour terraces: planters and trees, two halls above, moored craft below
  for (let a = S90 - 40 * DEG; a < S90 + 40 * DEG; a += 8.6 / 460) {
    if (abs(a - S90) < 0.03) continue; const c = cos(a), s = sin(a), i = round(a * 460 / 8.6);
    planter(450.5 * c, 10, 450.5 * s, -a + S90); planter(470.6 * c, 5.68, 470.6 * s, -a + S90);
    if (i % 3 === 0) {
      if (tree('cypress', 447 * c, 10, 447 * s, 0.9)) bedAt(447 * c, 10, 447 * s, -a + S90);
      // (10 m clear of the pavilions, which stand at every other finger pier)
      const pv = S90 + clamp(2 * round(((a - S90) / (6.6 * DEG) - 1) / 2) + 1, -5, 5) * 6.6 * DEG, b = abs(a - pv) < 10 / 465 ? pv + (a < pv ? -10 : 10) / 465 : a, X = 465 * cos(b), Z = 465 * sin(b);
      if (tree(i % 2 ? 'bloom' : 'olive', X, 5.68, Z, 0.9)) bedAt(X, 5.68, Z, -b + S90);
      urn(484.5 * c, 1.36, 484.5 * s, 1.5, ((i / 3) % 3 + 3) % 3); }
    if (i % 5 === 2) { const p = S90 + round((a - S90) / (6.6 * DEG)) * 6.6 * DEG, b = p !== S90 && abs(a - p) < 9 / 494 ? p - 10 / 494 : a; boat('skiff', 494.5 * cos(b), 0.02, 494.5 * sin(b), -b + (i % 2 ? 0.3 : 2.8)); } // (clear of the finger piers and of the boats on their west side)
  }
  // (one hall, east of the pier: the one west of it stood on the quay's walk. Its random numbers are still drawn)
  { const hm2 = new MB(1 << 15), an = []; let west = 0; for (const sd of [-1, 1]) { if (sd > 0) west = an.length; hall(sd < 0 ? hm2 : new MB(1 << 15), 433, S90 + min(sd * 4.5, sd * 23) * DEG, S90 + max(sd * 4.5, sd * 23) * DEG, 9, 1, 9 + sd, an); if (sd < 0) hard.halls.push(433, S90 + sd * 13.75 * DEG, 9.25 * DEG, 9); }
    put(type([hm2.build()], K.SOLID), 0, 0, 0); an.forEach((a, i) => { mute = i >= west; if (a[4] === 0) { if (rng() < 0.5) vine(a[0], a[1], a[2], a[3]); } else shrub((rng() * 5) | 0, a[0], a[1], a[2], 1.1); }); mute = false; }

  // kerbs along the paved ways, by sectors and near / far from the city
  { const sets = new Map(), addAll = (pts) => { // (cut into lengths, each in its sector's mesh)
      for (let i = 0; i + 1 < pts.length; i += 24) { const l = pts.slice(i, i + 25), m = l[l.length >> 1], k = floor(atan2(m[2], m[0]) / TAU * 12) + ',' + floor(hypot(m[0], m[2]) / 210); if (!sets.has(k)) sets.set(k, []); sets.get(k).push(l); } }, add = addAll;
    const step = LV > 1 ? 7 : 3, G = (x, z) => [x, gD(x, z), z]; // (gD: the ground as drawn, coarser in Low)
    // a line [x, z] without what lies on other ways (or, for a way, on the avenues)
    const nearWalks = (x, z) => hypot(x + 470, z - 215) < 192 || hypot(x + 485, z + 190) < 95 || hypot(x - 192, z + 626) < 78 || hypot(x + 47, z + 606) < 71 || (x < -540 && z < -500) || nearOasis(x, z) || nearCampo(x, z) || nearCais(x, z) || nearBees(x, z) || nearCosta(x, z) || nearVinha(x, z), ways = [way(), ...eastWays()], over = (x, z, W) => (W && spokeLat(x, z) < KERB.road + 0.1 && hypot(x, z) < (z > 0 || abs(x) > 100 ? 706 : 770)) || ways.some((V, i) => { if (V === W) return false; const w = wayNear(V, x, z); return w && w[0] < wayHw(V, w[1]) + (W && i < ways.indexOf(W) ? 0.1 : -0.1); }) || (nearWalks(x, z) && onHallWay(x, z, W) < HALLW_HW + 0.05) || (W !== haulWay() && offHaul(x, z) < HAUL_HW + 0.05); // (kerbs run a little into each other; where two run along together the first way's is kept)
    const clip = (p, W) => { if (p.some((c) => vinhaBox(c[0], c[1]))) p = p.flatMap((c, i) => { const b = p[i + 1], n = b ? ceil(hypot(b[0] - c[0], b[1] - c[1]) / 0.6) : 1; return Array.from({ length: n }, (_, k) => (k ? [mix(c[0], b[0], k / n), mix(c[1], b[1], k / n), true] : [c[0], c[1]])); }); /* (looked at every half metre, or a narrow walk's mouth would be missed between two points) */ let q = []; const add = (l) => { const a = l[0], b = l[l.length - 1]; if (l.length > 2 || hypot(a[0] - b[0], a[2] - b[2]) > 1) addAll(l); }; // (no crumbs)
      for (let i = 0; i < p.length; i++) {
      const c = p[i], o = over(c[0], c[1], W), b = p[i - 1];
      if (b && o !== over(b[0], b[1], W)) { let u = 0, v = 1; for (let n = 0; n < 12; n++) { const m = (u + v) / 2; if (over(mix(b[0], c[0], m), mix(b[1], c[1], m), W) === o) v = m; else u = m; } q.push(G(mix(b[0], c[0], v), mix(b[1], c[1], v))); if (o) { if (q.length > 1) add(q); q = []; } }
      if (!o && !c[2]) q.push(G(c[0], c[1])); } if (q.length > 1) add(q); };
    const line = (p) => (p.some((q) => inRing(q[0], q[2]) || nearWalks(q[0], q[2])) ? clip(p.map((q) => [q[0], q[2]]), null) : add(p));
    for (let k = 0; k < 6; k++) {
      const s = SPOKES[k], s1 = s + PI / 3, at = (r, l) => [r * cos(s) - l * sin(s), LAND, r * sin(s) + l * cos(s)];
      // round each garden: along both banks, and up the avenues either side
      for (const [fi, fo] of [[RB.mid, RB.chi], [RB.cho, RB.gar]]) {
        const bank = (f, d) => { const p = [], e = (t, sg) => { let u = t; for (let i = 0; i < 5; i++) u = t + sg * asin(KERB.city / (f(u) + d)); return u; }, a = e(s, 1), b = e(s1, -1), n = ceil((b - a) * f(s) / step); for (let i = 0; i <= n; i++) { const t = mix(a, b, i / n), r = f(t) + d; p.push([r * cos(t), LAND, r * sin(t)]); } return p; };
        const I = bank(fi, KERB.bank), O = bank(fo, -KERB.bank), side = (a, b) => { const n = ceil(hypot(b[0] - a[0], b[2] - a[2]) / 8), p = []; for (let i = 0; i <= n; i++) p.push([mix(a[0], b[0], i / n), LAND, mix(a[2], b[2], i / n)]); return p; };
        add(I); add(O); add(side(I[0], O[0])); add(side(I[I.length - 1], O[O.length - 1]));
      }
      // the avenue outside the city, as far as its paving is whole
      for (const sd of [-1, 1]) {
        let p = []; const end = k === 0 ? 444 : k === 3 ? 770 : 706, r0 = RB.out(s + sd * KERB.road / 420) + QWALK.b - 0.2;
        for (let r = r0; r < end + step; r += step) { const q = at(min(r, end), sd * KERB.road), h = gD(q[0], q[2]); if (h < 2 || riverDist(q[0], q[2]) < RIV_SHELF + 4) { if (p.length > 1) line(p); p = []; } else p.push([q[0], h, q[2]]); }
        if (p.length > 1) line(p);
      }
    }
    // the way to the west terrace, from the avenue's width to its own
    // (and the eastern ones; none across another's paving, or over the bridge)
    for (const W of [way(), ...eastWays()]) { const { P } = W, last = P.length - 1; for (const sd of [-1, 1]) { const p = []; for (let i = 0; i <= last; i++) { const a = P[max(i - 1, 0)], b = P[min(i + 1, last)], l = hypot(b[0] - a[0], b[1] - a[1]) || 1, w = wayHw(W, P[i][2]) * sd, x = P[i][0] - (b[1] - a[1]) / l * w, z = P[i][1] + (b[0] - a[0]) / l * w; if (hypot(x - WQ[0], z - WQ[1]) < 24.5) break; p.push([x, z]); if (W.br && P[i][2] === W.br.s0) { clip(p, W); p.length = 0; } } clip(p, W); } }
    for (const W of [...hallWays(), haulWay()]) for (const sd of [-1, 1]) clip(W.P.map(([x, z], i) => { const a = W.P[max(i - 1, 0)], b = W.P[min(i + 1, W.P.length - 1)], l = hypot(b[0] - a[0], b[1] - a[1]), w = ((W === haulWay() ? HAUL_HW : W.hw || HALLW_HW) + 0.15) * sd; return [x - (b[1] - a[1]) / l * w, z + (b[0] - a[0]) / l * w]; }), W);
    // the harbour's top terrace against the grass
    for (const sd of [-1, 1]) { const p = [], a = asin(KERB.road / 443.9), b = QUAY_END, n = ceil((b - a) * 444 / step); for (let i = 0; i <= n; i++) { const t = S90 + sd * mix(a, b, i / n); p.push([443.9 * cos(t), LAND, 443.9 * sin(t)]); } add(p); }
    for (const l of sets.values()) { const m = l[l.length >> 1], c = m[m.length >> 1]; putAny(type([meshKerb(l, c)], K.SOLID, 1e9, 1e9, 1100), c[0], c[1], c[2]); } }

  // west quay: a bastion on a headland, steps down to the sea
  {
    const [cx, cz] = WQ, a0 = 205 * DEG, a1 = 290 * DEG, top = 16.3, n = 82, re = 24 + n * 0.3 + 3.4;
    // the steps: own mesh around the sector's middle, a ramp from afar
    { const am = (a0 + a1) / 2, ox = 38 * cos(am), oz = 38 * sin(am);
      const fl = (far) => { const m = new MB(1 << 14); m.ea = 255;
        m.lathe([[re, -6, M.QUAY], [re, 1.44, M.TRIM], [re - 0.1, 1.54, M.PAVE], [24 + n * 0.3, 1.54, M.STEP], ...(far ? [] : steps(24 + n * 0.3, 1.54, n)), [24, top, M.PAVE], [22, top, M.PAVE]],
          { seg: 44, cx: -ox, cz: -oz, a0, a1, up: far ? M.STEP : undefined, ao: far ? (r, y) => (y < 1 ? 0.6 + 0.4 * sstep(-6, 1, y) : r > 24.1 && r < 24 + n * 0.3 ? 0.8 : 1) : stepAO([24 + n * 0.3, 1.54, n]) }); return m.build(); };
      put(type([fl(0), fl(1)], K.SOLID, 105, 1e9, 1e9), cx + ox, 0, cz + oz); }
    xm.ea = 255;
    xm.lathe([[24.4, 2, M.QUAY], [24.4, top - 0.3, M.TRIM], [24.3, top, M.PAVE], [0, top]], { seg: 64, cx, cz, a0: a1, a1: a0 + TAU }); xm.lathe([[22, top, M.PAVE], [0, top]], { seg: 24, cx, cz, a0, a1 });
    // side walls of the stepped sector
    for (const [a, sg] of [[a0, -1], [a1, 1]]) { const c = cos(a), s = sin(a); xm.mat = M.QUAY; xm.quad(xm.v(cx + 24 * c, top, cz + 24 * s, -s * sg, 0, c * sg), xm.v(cx + re * c, 1.5, cz + re * s, -s * sg, 0, c * sg), xm.v(cx + re * c, -6, cz + re * s, -s * sg, 0, c * sg), xm.v(cx + 24 * c, -6, cz + 24 * s, -s * sg, 0, c * sg)); }
    xm.ea = 0;
    // balustrades around the terrace
    const m = 42; for (let i = 0; i < m; i++) { if (i === 10) put(tPost, cx + 23.7 * cos(mix(a1, a0 + TAU, i / m)), top, cz + 23.7 * sin(mix(a1, a0 + TAU, i / m)), 1, qYaw(-WGATE)); if (i > 9 && i < 13) continue; /* the gate of the way */ const a = mix(a1, a0 + TAU, i / m), b = mix(a1, a0 + TAU, (i + 1) / m); balRun([cx + 23.7 * cos(a), top, cz + 23.7 * sin(a)], [cx + 23.7 * cos(b), top, cz + 23.7 * sin(b)], i === m - 1); }
    // the steps run between sloping cheek walls (a level balustrade can't follow a flight)
    for (const [a, sg] of [[a0, 1], [a1, -1]]) {
      const c = cos(a), s = sin(a), nx = -s * sg, nz = c * sg, r0 = 24, r1 = 24 + n * 0.3, W = 0.55, yy = (r) => top - (r - 24) * 0.6 + 0.95;
      const P = (r, y, w, n0, n1, n2, ao = 1) => xm.v(cx + r * c + nx * w, y, cz + r * s + nz * w, n0, n1, n2, ao);
      xm.mat = M.TRIM;
      xm.quad(P(r0, yy(r0), W, nx, 0, nz), P(r1, yy(r1), W, nx, 0, nz), P(r1, yy(r1) - 1.3, W, nx, 0, nz, 0.6), P(r0, yy(r0) - 1.3, W, nx, 0, nz, 0.6));
      xm.quad(P(r0, yy(r0), 0, -nx, 0, -nz), P(r1, yy(r1), 0, -nx, 0, -nz), P(r1, yy(r1) - 1, 0, -nx, 0, -nz), P(r0, yy(r0) - 1, 0, -nx, 0, -nz));
      xm.quad(P(r0, yy(r0), 0, 0.6 * c, 1, 0.6 * s), P(r1, yy(r1), 0, 0.6 * c, 1, 0.6 * s), P(r1, yy(r1), W, 0.6 * c, 1, 0.6 * s), P(r0, yy(r0), W, 0.6 * c, 1, 0.6 * s));
      xm.quad(P(r1, yy(r1), 0, c, 0, s), P(r1, yy(r1), W, c, 0, s), P(r1, yy(r1) - 1.3, W, c, 0, s), P(r1, yy(r1) - 1.3, 0, c, 0, s));
      xm.quad(P(r0, yy(r0), 0, -c, 0, -s), P(r0, yy(r0), W, -c, 0, -s), P(r0, top, W, -c, 0, -s), P(r0, top, 0, -c, 0, -s));
    }
    // terrace planting, a villa behind
    const treeB = (k, r, a, s) => { const x = cx + r * cos(a), z = cz + r * sin(a); if (tree(k, x, top, z, s)) bedAt(x, top, z, -a + PI / 2); };
    for (let i = 0; i < 12; i++) { const a = a1 + 0.2 + i * 0.2, r = 20.5; if (i === 5 || i === 6) { const v = i === 5 ? -5.2 : 5.2, c = cos(WGATE), s = sin(WGATE); planter(cx + 14 * c - v * s, top, cz + 14 * s + v * c, -WGATE); } else planter(cx + r * cos(a), top, cz + r * sin(a), -a + PI / 2); if (i % 3 === 1) treeB('cypress', r - 2.5, a); }
    // by the head of the steps (shot P6)
    for (let i = 0; i < 5; i++) { const a = a0 + 0.12 + i * 0.13, r = 20.8; planter(cx + r * cos(a), top, cz + r * sin(a), -a + PI / 2); }
    treeB('cypress', 17, a0 + 0.3, 1.1); treeB('bloom', 15, a0 + 0.75);
    for (let i = 0; i < 40; i++) { const a = a1 + 0.3 + rng() * 2.2, r = rr(13, 19.5); const f = shrubAt((rng() * 5) | 0, cx + r * cos(a), top, cz + r * sin(a)); if (!nearBed(f[1], f[3], 2.1) && !(abs((f[3] - cz) * cos(WGATE) - (f[1] - cx) * sin(WGATE)) < 6.6 && f[1] > cx)) put(...f); }
    treeB('olive', 15, atan2(-12, 9)); treeB('pine', hypot(15, 3), atan2(3, 15)); villa(cx + 38, gH(cx + 38, cz + 28) - 0.2, cz + 28, 2.9); hard.villas.length -= 7; // (that villa and its garden gave way to the oracle's house, inOracle; its random numbers are still drawn)
    for (let i = 0; i < 110; i++) { const a = rng() * TAU, r = rr(30, 95), x = cx + 14 + r * cos(a), z = cz + 14 + r * sin(a), h = gH(x, z); if (h < 5 && h > -3.5 && hypot(x - cx, z - cz) > re + 2) put(rocks[(rng() * 3) | 0], x, h - 0.3, z, rr(1, 4.5), qMul(qYaw(rng() * 6), qAxis(1, 0, 0.3, rr(-0.5, 0.5))), 0xffffffff, rr(0.6, 1.1)); }
  }
  // the walk at the foot of the west quay, on to the beach either side; the planted bank behind it (no random number drawn)
  { const w = meshWestWalk(); put(type([w], K.SOLID), WQ[0], 0, WQ[1]); hard.banks.push([w, WQ[0], 0, WQ[1], 0]);
    WQW.a.forEach(([a, b, e], k) => { const m = meshWestBank(a, e, gD, look); put(type([m], K.SOLID), WQ[0], 0, WQ[1]); hard.banks.push([m, WQ[0], 0, WQ[1], 0]);
      const h = (n) => { const v = sin(n * 12.9898 + k * 78.233) * 43758.5453; return v - floor(v); }, at = (t, r) => { const q = mix(a, b, t) * DEG; return [WQ[0] + r * cos(q), WQ[1] + r * sin(q)]; }, N = k ? 1 : 0.22;
      const tone = (c, i) => { const v = 0.88 + 0.24 * h(i); return rgb(c[0] * v, c[1] * v, c[2] * v, [1, 6, 7, 4][i & 3] / 255); };
      for (let i = 0; i < 9 * N; i++) { const [x, z] = at((i + 0.3 + 0.4 * h(i)) / (9 * N), 31 + 11 * h(i + 20)); put(trees.cypress[i & 1], x, wqY(x, z, gD) - 0.1, z, 0.62 + 0.25 * h(i + 40), qYaw(h(i + 60) * TAU), tone(TINT.cypress, i)); }
      for (let i = 0; i < 46 * N; i++) { const [x, z] = at((i + h(i + 100)) / (46 * N), 27 + 19 * h(i + 200)), y = wqY(x, z, gD), s = 1.3 + 0.9 * h(i + 300); if (i % 3 === 2) put(shrubs[[3, 1, 4, 2][i >> 2 & 3]], x, y - 0.05, z, 0.8 + 0.5 * h(i + 400), qYaw(h(i + 500) * TAU), tone(TINT.shrub, i)); else { const q = (i * 7 >> 1) % 3; put(tDry[q], x, y - 1.02 * s, z, s, qYaw(h(i + 500) * TAU), rgb(...[[0.44, 0.52, 0.36], [0.5, 0.55, 0.45], [0.72, 0.63, 0.42]][q].map((v) => v * (0.9 + 0.2 * h(i + 600))), [7, 7, 4][q] / 255)); } }
      for (let i = 0; i < 6 * N; i++) { const [x, z] = at((i + 0.5) / (6 * N), 49.85); urn(x, WQW.y, z, 1.25, i % 3); } }); }
  // the north avenue's end
  { const W = pyrWays()[10], p = W.P[0], m = meshSill(W, (x, z) => gD(p[0] + x, p[1] + z)); put(type([m], K.SOLID, 1e9, 1e9, 1100), p[0], 0, p[1]); hard.banks.push([m, p[0], 0, p[1], 0]); }
  put(type([xm.build()], K.SOLID), 0, 0, 0);

  // the river and the mountain waterfalls
  // river: a ribbon at the level layout.js found. At the mouth it runs a few metres into the canal, just under its
  // surface (against z-fighting). FALL params: a across, b bed steepness.
  const rv = new MB(4096), fm = new MB(1 << 14), RV = river(), tops = []; fm.mat = M.FALL;
  // P: x, z, level, upstream. Where the bed drops the water breaks into foam (fsWater): b how much, c across; the
  // normal leans downstream, which is only read for the way the foam runs (c stops at 250: 255 is a hovering crystal)
  const ribbon = (m, P) => {
    const n = P.length, w = RIV_SHELF - 2, S = P.map((p, i) => { const a = P[max(i - 1, 0)], b = P[min(i + 1, n - 1)]; return [b[0] - a[0], b[1] - a[1], b[2] - a[2]]; }); let pa = -1, pb = -1; m.mat = 0; m.ea = 0;
    P.forEach((p, i) => {
      let sl = 0, k = 0; for (let j = max(i - 3, 0); j <= min(i + 3, n - 1); j++) { sl += S[j][2] / hypot(S[j][0], S[j][1]); k++; }
      const [dx, dz] = S[i], l = hypot(dx, dz), V = (o) => m.v(p[0] + dz / l * o, p[2], p[1] - dx / l * o, -dx / l, 1, -dz / l); m.eb = round(sstep(0.03, 0.42, sl / k) * 255);
      m.ec = 0; const A = V(-w); m.ec = 250; const B = V(w); if (pa >= 0) m.quad(pa, A, B, pb); pa = A; pb = B;
    });
    m.eb = m.ec = 0;
  };
  { const P = []; for (let z = RIV_MOUTH.z + 4; z > RV.zh + 14; z -= 3) P.push([riverX(z), z, riverLevel(z) - (z > RIV_MOUTH.z - 2 ? 0.012 : 0)]); ribbon(rv, P); }
  put(type([rv.build()], K.WATER), 0, 0, 0);
  // the pyramids' lake, its harbour, and the stream that feeds it, the same way; each runs in under its banks (q: under the quays)
  { const W = damWorks(), m = new MB(2048), g = LV > 1 ? 22 : 9, y = DAM.y, q = 4, a = W.bank(1, q), b = W.bank(-1, g); m.mat = 0; m.ea = 0; for (const p of [a[0], b[0]]) { p[0] += 1.4; p[1] += 2.3; } // (on into the dam's wall)
    const V = (p, Y = y) => m.v(p[0], Y, p[1], 0, 1, 0); let pa = V(a[0]), pb = V(b[0]);
    for (let i = 1; i < a.length; i++) { const A = V(a[i]), B = V(b[i]); m.quad(pa, A, B, pb); pa = A; pb = B; }
    for (const [x0, z0, x1, z1] of [W.chan, W.basin]) m.quad(V([x0 - q, z0 - q]), V([x0 - q, z1 + q]), V([x1 + q, z1 + q]), V([x1 + q, z0 - q]));
    // (every metre down the gorge's falls)
    ribbon(m, W.feed.slice(0, -1).flatMap((p, i) => { const q = W.feed[i + 1], e = W.len - p[2], n = e > 47 && e < 78 ? 3 : 1; return Array.from({ length: n }, (_, k) => { const t = k / n, a = mix(p[4], q[4], t); return [mix(p[0], q[0], t), mix(p[1], q[1], t), n > 1 ? min(a, gorgeY(W.len - mix(p[2], q[2], t))) : p[3] - (i < 20 ? 0.012 : 0)]; }); }));
    put(type([m.build()], K.WATER), 0, 0, 0);
    // the dam
    { const L = [meshDam(0), meshDam(1)], x = DAM.x - 10 * DAM.tx, z = DAM.z - 10 * DAM.tz, a = atan2(-0.51, -0.86); put(type(L, K.SOLID, 420, 1e9, 1e9), x, 0, z, 1, qYaw(a)); hard.dam = [[L[1], x, 0, z, a]];
      // the quays either side of it, with blocks, mooring posts and boats; the river harbour is laid out in the dam's frame
      const at = (u, v) => [x + u * cos(a) + v * sin(a), z - u * sin(a) + v * cos(a)], solid = (l, X, Y, Z, yaw, tint, d = 300, dmax = 1e9) => { if (!l.ty) l.ty = type(l, K.SOLID, d, 1e9, dmax); put(l.ty, X, Y, Z, 1, qYaw(yaw), tint); hard.dam.push([l[1], X, Y, Z, yaw]); }, two = (f) => [f(0), f(1)];
      solid(two(meshRiverQuay), x, 0, z, a); solid(two(meshLakeQuay), LQ[0], 0, LQ[1], 0);
      const bl = two(meshBlocks), tp = type(two(meshBollard), K.SOLID, 70, 1e9, 900), post = (X, Z, Y) => put(tp, X, Y + 0.1, Z);
      for (const [u, v, b] of [[-47.5, -44, 0.1], [-48, -107, PI / 2], [-47, -140, -0.2]]) solid(bl, at(u, v)[0], HARB.ry, at(u, v)[1], a + b, undefined, 120);
      solid(bl, -1104, HARB.y, -1370.5, 0, undefined, 120);
      for (let v = -160; v < -34; v += 9) if (abs(v - RQ.mid) > 12 && RQ.piers.every((p) => abs(p - v) > 4)) post(...at(RQ.x - 0.6, v), HARB.ry);
      { const P = lakeQuayPath(); for (let i = 0; i + 1 < P.length; i++) { const [p, q] = [P[i], P[i + 1]], l = hypot(q[0] - p[0], q[1] - p[1]), n = floor(l / 13), dx = (q[0] - p[0]) / l, dz = (q[1] - p[1]) / l; for (let j = 0; j < n; j++) { const s = (j + 0.5) * l / n, X = p[0] + dx * s - dz * 0.45, Z = p[1] + dz * s + dx * 0.45; if (LAKE_STAIRS.every((t) => hypot(X - t[0], Z - t[1]) > t[4] / 2 + 2)) post(X, Z, HARB.y); } } }
      for (const [k, u, v, b] of RIVER_BOATS) boat(k, at(u, v)[0], 0.02, at(u, v)[1], a + b); for (const [k, X, Z, b] of LAKE_BOATS) boat(k, X, DAM.y + 0.02, Z, b); }
    // the cave it comes out of, and stones fallen before its mouth
    const caveAt = (c) => { const cv = meshCave(c), L = [[cv, c.x, c.y, c.z, 0]]; put(type([cv], K.SOLID), c.x, c.y, c.z);
    for (const [s, v, k] of [[-3, -12.5, 2.6], [-6.5, -14, 1.5], [-2, 13, 3.1], [-7, 12.2, 1.7], [-10, 14.5, 2.2], [-12, -11.8, 1.1], [-4.5, 9.4, 1.2]]) { const x = c.x + c.tx * s - c.tz * v, z = c.z + c.tz * s + c.tx * v; if (gH(x, z) < c.y + 5) putAny(rocks[abs(round(v)) % 3], x, gD(x, z) - 0.25 * k, z, k, qYaw(v * 2.3 + s), FIELDSTONE, 0.95); } return L; };
    const c = W.cave, go = meshGorge(c, gH); hard.cave = [...caveAt(c), [go, c.x, c.y, c.z, 0]]; put(type([go], K.SOLID), c.x, c.y, c.z); hard.cave2 = caveAt(riverCave()); // (the river's source, the same)
    // boulders in the pool under its falls
    for (const [e, v, k] of [[73, -5.4, 2.3], [75.5, -4, 1.2], [72.5, 5.6, 1.9], [78, 5.8, 1.4], [63, -5.2, 1.5], [62, 5.3, 1.1], [95, -5.8, 1.5], [104, 5.6, 1.8], [118, -5.9, 1.2]]) { const i = W.feed.findIndex((p) => p[2] > W.len - e), p = W.feed[i], q = W.feed[i - 1], l = hypot(p[0] - q[0], p[1] - q[1]); putAny(rocks[round(e) % 3], p[0] + (p[1] - q[1]) / l * v, p[3] - 0.3 * k, p[1] - (p[0] - q[0]) / l * v, k, qYaw(e), FIELDSTONE, 0.9); } }
  // a one-arched bridge carries the quay over the mouth, between abutments closing the quay wall
  // (an arch between two causeways that reach level ground, where slopes lead down to it)
  { const cm = new MB(4096), t = RIV_MOUTH.t, { hw, arch, end, hump } = MOUTH, R = RIV_MOUTH.r + MOUTH.out, at = (l, o = 0) => [(R + o) * cos(t) - l * sin(t), (R + o) * sin(t) + l * cos(t)];
    for (const [a, b, h, n] of [[-end, -arch, 0, 0], [-arch, arch, hump, 1], [arch, end, 0, 0]]) {
      const p = at(a), q = at(b), B = bridge(cm, p[0], p[1], q[0], q[1], hw, 10.31, 10.31, h, n, FLOOR_Y.out);
      if (!n) bridgeEnd(cm, B, hw, a < 0 ? 0 : 1, LAND + 0.012, 3.2, 1.5);
      const u0 = a === -end ? POST_IN : 0, u1 = b === end ? B.L - POST_IN : B.L, S = n ? 3 : 1;
      for (const sd of [-1, 1]) for (let i = 0; i < S; i++) { const P = (u) => { const e = B.at(u, sd * (hw - 0.19)); return [e[0], B.top(u) + 0.34, e[1]]; }; balRun(P(mix(u0, u1, i / S)), P(mix(u0, u1, (i + 1) / S)), b === end); }
    }
    // the quay's copings end in a stone pier either side of the arch
    for (const sd of [-1, 1]) { const p = at(sd * (arch - 0.9), -hw - 0.1); cm.fr = [p[0], 0, p[1], -sin(t), -cos(t), 1]; cm.mat = M.QUAY; cm.box(-0.9, FLOOR_Y.out - 0.2, -0.45, 0.9, 10.3, 0.45, 0.05, false); cm.mat = M.TRIM; cm.box(-1, 10.3, -0.52, 1, 10.5, 0.52, 0.05); cm.fr = null; }
    put(type([cm.build()], K.SOLID), 0, 0, 0); for (const l of [-20, 0, 20]) { const p = at(l); occ.push([p[0], p[1], l ? 7 : 14]); } }
  // the eastern ways' bridges over the river: three arches between causeways that reach level ground (WBR)
  for (const k of [1, 18]) { const cm = new MB(4096), b = wbrY(k), { hw, hump, up } = WBR, { arch } = b, y = (u) => mix(b.y0, b.y1, u / b.L), P = (u) => [b.x + b.ux * u, b.z + b.uz * u];
    for (const [u0, u1, h, n] of [[0, b.mid - arch, 0, 0], [b.mid - arch, b.mid + arch, hump, 3], [b.mid + arch, b.L, 0, 0]]) {
      const p = P(u0), q = P(u1), B = bridge(cm, p[0], p[1], q[0], q[1], hw, y(u0), y(u1), h, n, b.water - 4, 0, undefined, undefined, b.water);
      if (!n) bridgeEnd(cm, B, hw, u0 ? 1 : 0, y(u0 ? b.L : 0) - up + 0.012, LV > 1 ? 0 : 3.2, WAY_HW);
      const a = u0 ? 0 : POST_IN, e = u1 === b.L ? B.L - POST_IN : B.L, S = max(1, round((e - a) / 7.8));
      for (const sd of [-1, 1]) for (let i = 0; i < S; i++) { const V = (u) => { const g = B.at(u, sd * (hw - 0.19)); return [g[0], B.top(u) + 0.34, g[1]]; }; balRun(V(mix(a, e, i / S)), V(mix(a, e, (i + 1) / S)), i === S - 1 && u1 === b.L); }
    }
    // Low: ramps from the deck's ends down to the land as drawn, never under it
    if (LV > 1) for (const sg of [-1, 1]) {
      const top = (o, v) => { const u = sg < 0 ? -o : b.L + o, p = P(u), x = p[0] - b.uz * v, z = p[1] + b.ux * v, g = gD(x, z) + 0.07; return [x, max(g, mix(y(clamp(u, 0, b.L)) + 0.01, g, clamp(o / WBR.run, 0, 1))), z]; };
      const at = (o, k, dy = 0) => { const v = (k / 4 - 1) * (o > 0 ? WAY_HW + 0.3 : WAY_HW), q = top(o, v), a = top(o + 0.5, v), c = top(o - 0.5, v), d = (c[1] - a[1]) * sg; return dy ? cm.v(q[0], q[1] - dy, q[2], -b.uz * (k - 4), 0, b.ux * (k - 4), 0.7) : cm.v(q[0], q[1], q[2], b.ux * d, 1, b.uz * d); };
      for (let o = -5; o < WBR.run; o++) { cm.mat = M.PAVE; for (let k = 0; k < 8; k++) cm.quad(at(o, k), at(o, k + 1), at(o + 1, k + 1), at(o + 1, k)); cm.mat = M.TRIM; if (o >= 0) for (const k of [0, 8]) cm.quad(at(o, k, 0.001), at(o + 1, k, 0.001), at(o + 1, k, 2.5), at(o, k, 2.5)); }
    }
    put(type([cm.build()], K.SOLID), 0, 0, 0); for (let u = 4; u < b.L; u += 9) { const p = P(u); occ.push([p[0], p[1], 7]); } }
  const grad = (x, z) => [(gH(x + 4, z) - gH(x - 4, z)) / 8, (gH(x, z + 4) - gH(x, z - 4)) / 8];
  // walk the fall line a step at a time; keeps its heading across the mountains' level benches. Returns the points
  const fallLine = (x, z, sg, step, n, stop) => {
    const pts = []; let dx = 0, dz = -sg, flat = 0;
    for (let i = 0; i < n; i++) {
      const [gx, gz] = grad(x, z), g = hypot(gx, gz), k = min(1, g / 0.12); flat = g < 0.05 ? flat + 1 : 0;
      if (g > 1e-3) { dx = dx * (1 - k) + sg * gx / g * k; dz = dz * (1 - k) + sg * gz / g * k; const l = hypot(dx, dz) || 1; dx /= l; dz /= l; }
      pts.push([x, z, g, dx, dz]); if (flat * step > 60 || stop(x, z)) break;
      x += dx * step; z += dz * step;
    }
    return pts;
  };
  // the river's fall: the way up the face from the source, reversed
  // (the river rises from a desert spring: no fall above its source)
  for (const fx of FALL_X) {
    // the others start above the steepest place on their line and find their own way down
    let z = -1300, best = 0;
    for (let q = -1250; q > -2700; q -= 12) { const h = gH(fx, q), g = abs(gH(fx, q - 6) - gH(fx, q + 6)) / 12; if (h > 110 && h < 420 && g > best) { best = g; z = q; } }
    const up = fallLine(fx, z, 1, 4, 16, () => false), p = up[up.length - 1]; tops.push(fallLine(p[0], p[1], -1, 1.6, 420, (x, z) => riverDist(x, z) < 4));
  }
  // each lies on the rock: five points across on the mesh (gH), a hand above it, 1.6 m steps; narrow where steep
  for (const path of tops) {
    let prev = null, d = 0; const x0 = path[0][0];
    for (const [x, z, g, dx, dz] of path) {
      const wd = mix(7, 3.6, sstep(0.3, 0.9, g)) * (0.75 + 0.5 * fbm((d += 1.6) * 0.07 + x0, 3.3, 2)), row = [], [gx, gz] = grad(x, z);
      fm.eb = round(sstep(0.15, 0.7, g) * 255);
      for (let k = -2; k <= 2; k++) { const px = x - dz * wd * k / 2, pz = z + dx * wd * k / 2; fm.ea = round((k + 2) / 4 * 255); row.push(fm.v(px, gH(px, pz) + 0.12 + 0.2 * (1 - abs(k) / 2), pz, -gx, 1, -gz)); }
      if (prev) for (let k = 0; k < 4; k++) fm.quad(prev[k], row[k], row[k + 1], prev[k + 1]);
      prev = row;
    }
  }
  if (AUTO) console.log('falls from ' + tops.map((p) => `${p[0][0].toFixed(0)},${gH(p[0][0], p[0][1]).toFixed(0)},${p[0][1].toFixed(0)} (${p.length} steps)`).join(' · '));
  fm.ea = fm.eb = 0;
  if (tops.length) put(type([fm.build()], K.SOLID, 1e9, 1e9, 1e9, 0, NO_NEAR), 0, 0, 0);

  // the pyramids, and a great sphinx below them watching the city
  // the quarter the sandstorm buried, east of the city, and the sand heaped on it
  for (const g of BURIED) { const L = [0, 1, 2].map((l) => meshBuried(g, l, gD)), S = meshBuriedSand(g, gD, look); put(type(L, K.SOLID, 190, 480, 3000), g.c[0], 0, g.c[1]); put(type([S], K.SOLID, 1e9, 1e9, 3000), g.c[0], 0, g.c[1]); (hard.banks ||= []).push([L[1], g.c[0], 0, g.c[1], 0], [S, g.c[0], 0, g.c[1], 0]); }
  for (let j = 450; j < 1260; j++) for (let i = 1240; i < 1825; i++) { const o = (j * 2048 + i) * 4, X = i + 0.5 - 1024, Z = j + 0.5 - 1024, r = hypot(X, Z); if (Z < -100 && r > 448 && r < WAY_END - 14 && spokeLat(X, Z) < 7) { const l = spokeLat(X, Z), v = 255 * clamp(0.775 + (KERB.road - l) * 0.4, 0, 1); MAP[o] = MAP[o + 2] = max(v, l < 5 ? 255 : 0); MAP[o + 3] *= sstep(5.2, 7, l); } if ((MAP[o] | MAP[o + 2] | MAP[o + 3]) && waySand(i + 0.5 - 1024, j + 0.5 - 1024) > 0.12) MAP[o] = MAP[o + 1] = MAP[o + 2] = MAP[o + 3] = 0;
    if (inStorm(X, Z, 14)) { const k = 1 - sstep(-9, -2, 9 * (fbm(X / 11 + 5, Z / 11, 3) - 0.44) - polyDist(STORM, X, Z)); LANDMAP[o + 3] *= k; MAP[o + 3] *= k; if (MAP[o] !== MAP[o + 2]) { MAP[o] *= k; MAP[o + 2] *= k; } } } // (no paving painted on the sand; nothing green or tilled under it, with a ragged edge)
  for (let x = 305; x < 860; x += 160) for (let z = -485; z < 260; z += 160) { const S = sandSheet([x, z], 80, waySand, gD, look); if (!S.nv) continue; put(type([S], K.SOLID, 1e9, 1e9, 3000), x, 0, z); (hard.banks ||= []).push([S, x, 0, z, 0]); } // (their ways, under sand)
  // the works there: what is shored up, dug out and built again; solid too
  for (const s of WORKSITES) { const c = [0, 1].map((k) => s.reduce((t, p) => t + p[k + 1], 0) / s.length), top = sandTop(c, gD), L = [0, 1, 2].map((l) => meshWorksite(s, c, top, l)); put(type(L, K.SOLID, 75, 210, 1100), c[0], 0, c[1]); (hard.banks ||= []).push([L[1], c[0], 0, c[1], 0]); }
  // the pyramid still going up, its ramp to the west; solid with the ways (their squares overlap)
  for (const [f, d0, d1, dm] of [[meshPyramidRise, 420, 900, 1e9], [meshRiseWorks, 420, 900, 1e9], [meshRiseGear, 380, 800, 1e9], [meshRiseCamp, 420, 900, 1e9], [meshRiseGoods, 300, 520, 1400]]) { const L = [f(0), f(1), f(2)]; put(type(L, K.SOLID, d0, d1, dm), RISE.x, RISE.y, RISE.z, 1, qYaw(PI / 2)); hard.ways.push([L[1], RISE.x, RISE.y, RISE.z, PI / 2]); }
  occ.push([RISE.x, RISE.z, RISE.hx * 1.3]);
  for (const P of PYRAMIDS) { put(type([meshPyramid(P[2], P[3])], K.SOLID), P[0], pyrBase(P) - 0.5, P[1]); occ.push([P[0], P[1], P[2] * 1.5]); }
  // the pyramid complex across the Nile, facing the city (layout: FARPYR)
  {
    const F = FARPYR, north = qYaw(PI / 2); // meshTemple faces local +x; turned to face -z, the city
    put(type([meshFarQuay(F)], K.SOLID), 0, 0, 0);
    const bay = 9, tBay = type([meshColonnadeBay(bay, 0), meshColonnadeBay(bay, 1), meshColonnadeBay(bay, 2)], K.SOLID, 260, 900, 1e9);
    for (let z = F.aveA + 8; z + bay / 2 <= F.aveB; z += bay) for (const sd of [-1, 1]) put(tBay, sd * 16, F.y + 0.1, z);
    put(type([meshGate(16, 6, 26, 0), meshGate(16, 6, 26, 1)], K.SOLID, 400, 1e9, 1e9), 0, F.y + 0.1, F.gate);
    // the kit's complex (BldgLgPyramid_A, ~2.4x), laid out on the kit's own plan (KP, meshes.js; checked in the Kit
    // Lab), around the pyramid's centre: the entrance in the front wall's gap with its causeway, the terrace building
    // on the -x side where the wall bays out round it, with its banners, torches and pots
    const P0 = F.pyr, [tx, tz] = KP.terrace, { bell, complex } = hard.groups; // (types that keys Alt+S and Alt+P hide)
    // put, and make it solid as it is drawn near by (collide.js)
    const putHard = (lods, d01, at) => { const ty = type(lods, K.SOLID, d01, 1e9, 1e9); for (const [x, y, z, a = 0] of at) { put(ty, x, F.y + y, P0 + z, 1, qYaw(a)); hard.solids.push([lods[0], x, F.y + y, P0 + z, a]); } return ty; };
    const t0 = putHard([meshPyramidCased()], 1e9, [[0, 0, 0]]), tb = t0 + 1; // (types are numbered in order)
    // over its head the horned bell, hung by its ring from two hands of black slime, with three words circling it
    put(type([meshHornedBell(0), meshHornedBell(1)], K.SOLID, 420, 1e9, 1e9), 0, F.y + BELL_Y, P0, BELL_K, Q0, 0xfeffffff); // (tint's alpha 254: it swings)
    put(type([meshSlimeArms(0), meshSlimeArms(1)], K.SOLID, 420, 1e9, 1e9), 0, F.y, P0);
    put(type([meshSigils()], K.SIGIL, 1e9, 1e9, 1e9, 0, NO_MIRROR | NO_SHADOW | ALWAYS), 0, F.y + 134, P0); hard.bell = { ...bellSolid(), y: F.y, z: P0 };
    const handSigils = type([meshSigils(true)], K.SIGIL, 1e9, 1e9, 1e9, 0, NO_MIRROR | NO_SHADOW | ALWAYS); // and round each hand, turning the other way
    for (const a of SLIME_ARMS) put(handSigils, a.side * (61.5 + a.out + 6 * sin(a.tilt * DEG)), F.y + a.wrist + 6, P0);
    for (let t = tb; t <= handSigils; t++) bell.push(t);
    putHard([meshEnclosure(0), meshEnclosure(1)], 600, [[0, 0, 0]]);
    putHard([meshKitEntrance(0), meshKitEntrance(1)], 500, [[0, 0, KP.entranceZ]]);
    putHard([meshKitCauseway(-133.6)], 600, [[0, 0, 0]]);
    putHard([meshKitObelisk(0), meshKitObelisk(1)], 300, KP.obelisks.map(([x, z]) => [x, 0, z]));
    putHard([meshKitUrn()], 300, [[-4.7, 0.32, -131.6], [4.7, 0.32, -131.6]]); // flanking the doorway, an aloe in each
    { const tAloe = type((LV > 1 ? [1] : [0, 1]).map((l) => meshDryPlant(0, l)), K.LEAF, 60, 1e9, 500); for (const sd of [-1, 1]) put(tAloe, sd * 4.7, F.y + 0.32 + 0.68, P0 - 131.6, 1.62, qYaw(sd + 0.4), rgb(0.42, 0.5, 0.35, 7 / 255)); }
    if (KP.terraceOn) { // the terrace building and all that is its own (the wall's bay round it: meshEnclosure)
      const tBan = type([meshKitBanner()], K.SOLID, 600, 1e9, 1e9); for (const [x, z] of KP.banners) put(tBan, x, F.y, P0 + z);
      const tTorch = type([meshKitTorch()], K.SOLID, 300, 1e9, 1e9);
      for (const [x, z] of KP.torches) put(tTorch, x, F.y, P0 + z);
      putHard([meshKitTerrace(0), meshKitTerrace(1)], 500, [[tx, 0, tz]]);
      for (const [x, z] of KP.torchesDoors) put(tTorch, x, F.y, P0 + z);
      for (const [x, z] of KP.torchesHigh) put(tTorch, x, F.y + 17.3, P0 + z);
      for (const [x, z] of KP.torchesHall) put(tTorch, x, F.y + 0.08, P0 + z);
      const tPot = type([meshKitPots(false)], K.SOLID, 250, 1e9, 1e9); for (const [x, z] of KP.potsHall) put(tPot, x, F.y + 0.08, P0 + z);
      const tPots = type([meshKitPots()], K.SOLID, 250, 1e9, 1e9); for (const [x, z, a] of KP.pots) put(tPots, x, F.y + 17.3, P0 + z, 1, qYaw(a));
    }
    // the post at the end of the causeway (a slim obelisk), stone beams lying in a fan beyond it
    putHard([meshKitPost()], 600, [[0, 0, -199.36]]);
    const t1 = putHard([meshKitBeam()], 400, [[0, 0, -210.95, 0], [-8.55, 0, -207.2, PI + 0.818], [8.55, 0, -207.2, PI - 0.818]]);
    for (let t = t0; t <= t1; t++) if (!bell.includes(t)) complex.push(t);
    for (let i = 0; i < 548; i++) rng(); // (its harbour and palms: below, with a stream of their own; this one goes on as if they still drew on it)
  }
  // the oracle's house behind the west quay, and its yard; solid (the yard's pebbles and chips are not)
  { const { x, y, z } = ORACLE, L = low ? [1, 2] : [0, 1, 2], c = [meshOracle(1), meshOracleYard(2)]; putAny(type(L.map((l) => meshOracle(l)), K.SOLID, 260, 700, 1e9), x, y, z); putAny(type(L.map((l) => meshOracleYard(l)), K.SOLID, 110, 320, 1400), x, y, z); putAny(type([meshOracleBoards(0, (a, b) => gD(x + a, z + b) - y)], K.SOLID, 1e9, 1e9, 700), x, y, z); hard.banks.push([c[0], x, y, z, 0], [c[1], x, y, z, 0]);
    // its dead tree and what hangs there move in the wind (by their tints' alphas: sh_scene.js)
    const W = [0, 1, 2].map((l) => meshOracleTree(l)), X = x + ORC_TREE[0], Z = z + ORC_TREE[1]; putAny(type(L.map((l) => W[l].mesh), K.SOLID, 130, 340, 1400), X, y, Z, 1, Q0, 0xfcffffff); hard.banks.push([W[2].mesh, X, y, Z, 0]);
    W[low ? 1 : 0].hung.forEach((h, i) => { const [a, b, c] = h.at; putAny(type(low ? [h.mesh] : [h.mesh, W[1].hung[i].mesh], K.SOLID, low ? 1e9 : 130, 1e9, 340), X + a, y + b, Z + c, 1, Q0, 0xfbffffff); });
    const G = [0, 1].map((l) => meshOracleStrings(l)); G[low ? 1 : 0].forEach((h, i) => { const [a, b, c] = h.at; putAny(type(low ? [h.mesh] : [h.mesh, G[1][i].mesh], K.SOLID, low ? 1e9 : 110, 1e9, 320), x + a, y + b, z + c, 1, Q0, h.tint); }); }
  // the drinking hall by the south-west avenue, and its grounds; its plants and crops from a stream of their own
  { const keep = rng, { r: R0, p: P0, y, yaw } = HALLP, q = qYaw(yaw), L = low ? [1, 2] : [0, 1, 2], at = (u, v) => hallXZ(R0 + u, P0 + v), [x, z] = at(0, 0), solid = (m, x, y, z) => hard.banks.push([m, x, y, z, yaw]); rng = RNG(5321);
    putAny(type(L.map((l) => meshHall(l)), K.SOLID, 260, 700, 1e9), x, y, z, 1, q); solid(meshHall(1), x, y, z); putAny(type(L.map((l) => meshHallGoods(l)), K.SOLID, 110, 320, 1500), x, y, z, 1, q); solid(meshHallGoods(2), x, y, z);
    putAny(type(L.map((l) => meshHallWorks(l)), K.SOLID, 110, 320, 1500), x, y, z, 1, q); solid(meshHallWorks(2), x, y, z);
    const plant = type(L.map((l) => meshHallPlant(l)), K.LEAF, 90, 240, 1200); for (const [u, v] of HALL_PLANTS) { const [X, Z] = at(u, v); putAny(plant, X, y, Z, 1, qYaw(yaw + u), rgb(0.4, 0.53, 0.27, 0.5)); }
    const crops = [0, 1, 2].map((k) => type(L.map((l) => meshHallCrop(k, l)), K.LEAF, 80, 220, 900)); for (const [u, v, k] of HALL_BEDS) { const [X, Z] = at(u, v); putAny(crops[k], X, y, Z, 1, q, [rgb(0.76, 0.7, 0.4, 0.5), rgb(0.44, 0.6, 0.29, 0.5), rgb(0.42, 0.55, 0.38, 0.5)][k]); }
    [[518.6, 28], [518.6, 41], [500.8, 28], [500.8, 41]].forEach(([r, p], i) => { const [X, Z] = hallXZ(r, p); let h = -99; for (let u = -4.5; u < 5; u += 1.5) for (let v = -4.5; v < 5; v += 1.5) h = max(h, gD(...hallXZ(r + u, p + v))); const up = i < 2 ? h + 0.12 - gD(...hallXZ(r - 5.6, p)) : 0; putAny(type(L.map((l) => meshHallBeer(l, i, up)), K.SOLID, 100, 300, 1500), X, h + 0.12, Z, 1, q); solid(meshHallBeer(2, i, up), X, h + 0.12, Z); });
    { const [X, Z] = hallXZ(509, 74.3), h = gD(X, Z); putAny(type(L.map((l) => meshHallArbour(l)), K.SOLID, 110, 320, 1500), X, h, Z, 1, q); solid(meshHallArbour(2), X, h, Z); putAny(type(L.map((l) => meshHallVine(l)), K.LEAF, 110, 280, 1600), X, h, Z, 1, q, rgb(0.42, 0.54, 0.29, 0.5)); }
    for (const [r, p, k = 'cypress', s = 0.95] of [[494, 24], [524, 20], [526, 49], [493.5, 52], [525.5, 70], [525, 88], [493.5, 88], [496, 108], [480, 109], [462, 110], [446, 109], [430, 104], [411, 92], [412, 72], [410, 56], [409, 38], [503.5, 107.5], [516, 102, 'pine', 0.8], [430, 93, 'pine', 0.72]]) { const [X, Z] = hallXZ(r, p), n = (rng() * 2) | 0; putAny(trees[k][n], X, gH0(X, Z), Z, s * rr(0.85, 1.15), qYaw(rng() * TAU), tintOf(k, n), rr(0.9, 1.12)); }
    rng = keep; }
  // the fruit dealer's house over the lane, and its grounds: four stands by the lane, melons and greens, an orchard behind
  { const keep = rng, { r: R0, p: P0, y, yaw } = FRUITP, q = qYaw(yaw), L = low ? [1, 2] : [0, 1, 2], at = (u, v) => hallXZ(R0 + v, P0 - u), [x, z] = at(0, 0), solid = (m, x, y, z, a = yaw) => hard.banks.push([m, x, y, z, a]); rng = RNG(5347);
    putAny(type(L.map((l) => meshFruit(l)), K.SOLID, 260, 700, 1e9), x, y, z, 1, q); solid(meshFruit(1), x, y, z); putAny(type(L.map((l) => meshFruitGoods(l)), K.SOLID, 100, 300, 1500), x, y, z, 1, q); solid(meshFruitGoods(2), x, y, z);
    putAny(type(L.map((l) => meshFruitWorks(l)), K.SOLID, 100, 300, 1500), x, y, z, 1, q); solid(meshFruitWorks(2), x, y, z);
    [24, 32.5, 41, 49.5].forEach((p, i) => { const [X, Z] = hallXZ(557, p), h = gD(X, Z); putAny(type(L.map((l) => meshFruitStall(l, i)), K.SOLID, 90, 280, 1500), X, h, Z, 1, q); solid(meshFruitStall(2, i), X, h, Z); });
    const vines = type(L.map((l) => meshMelonVines(l)), K.LEAF, 70, 200, 900), crops = [1, 2].map((k) => type(L.map((l) => meshHallCrop(k, l)), K.LEAF, 80, 220, 900)); for (const [u, v, k] of FRUIT_BEDS) { const [X, Z] = at(u, v); if (k < 2) putAny(vines, X, y, Z, 1, qYaw(yaw + (k ? PI : 0)), k ? rgb(0.4, 0.54, 0.3, 0.5) : rgb(0.5, 0.6, 0.3, 0.5)); else putAny(crops[k - 2], X, y, Z, 1, qYaw(yaw + PI / 2), [rgb(0.44, 0.6, 0.29, 0.5), rgb(0.42, 0.55, 0.38, 0.5)][k - 2]); }
    const wood = [0, 1].map((v) => type(TL.map((l) => meshFruitTree(v, l)), K.LEAF, ...QL([60, 150, 3400, 0, 0, 260], [80, 190, 3400, 0, 0, 330], [60, 160, 3400, 1500, 0, 400]))), hung = [0, 1, 2, 3].map((i) => type([meshTreeFruit(i & 1, i >> 1, low ? 1 : 0), meshTreeFruit(i & 1, i >> 1, 1)], K.SOLID, low ? 1 : 45, 1e9, 170));
    [...[606, 613, 620].flatMap((r) => [18, 26, 34, 42].map((p) => [r, p])), ...[62, 70, 78, 86, 94].map((p) => [605.8, p])].forEach(([r, p], i) => { const [X, Z] = hallXZ(r + rr(-0.5, 0.5), p + rr(-0.5, 0.5)), v = i & 1, k = (i * 7 >> 2) & 1, s = rr(0.92, 1.12), t = qYaw(rng() * TAU), h = gH0(X, Z), g = rr(0.92, 1.1); putAny(wood[v], X, h, Z, s, t, rgb(0.27 * g, 0.35 * g, 0.2 * g, rng())); putAny(hung[v + k * 2], X, h, Z, s, t); });
    for (const [r, p, s = 0.95] of [[569, 29.5], [589.5, 63.5, 0.85], [557, 65], [557, 12.5, 0.9], [603.5, 11.5], [556, 104], [572, 103], [589, 103.5], [600, 102], [627, 24], [612, 50]]) { const [X, Z] = hallXZ(r, p), n = (rng() * 2) | 0; putAny(trees.cypress[n], X, gH0(X, Z), Z, s * rr(0.85, 1.15), qYaw(rng() * TAU), tintOf('cypress', n), rr(0.9, 1.12)); }
    rng = keep; }
  // the metal worker's house and its yard: furnaces, ore, stock, stall; palms round it
  { const keep = rng, { r: R0, p: P0, y, yaw } = SMITHP, q = qYaw(yaw), L = low ? [1, 2] : [0, 1, 2], [x, z] = hallXZ(R0, P0), solid = (m) => hard.banks.push([m, x, y, z, yaw]); rng = RNG(5381);
    putAny(type(L.map((l) => meshSmith(l)), K.SOLID, 260, 700, 1e9), x, y, z, 1, q); solid(meshSmith(1)); putAny(type(L.map((l) => meshSmithGoods(l)), K.SOLID, 100, 300, 1500), x, y, z, 1, q); solid(meshSmithGoods(2, true)); putAny(type(L.map((l) => meshSmithWorks(l)), K.SOLID, 100, 300, 1500), x, y, z, 1, q); solid(meshSmithWorks(2));
    for (const [r, p] of [[501, 155], [500.5, 136], [523, 160], [534, 104]]) { const [X, Z] = hallXZ(r, p), n = (rng() * 2) | 0; putAny(trees.cypress[n], X, gH0(X, Z), Z, 0.95 * rr(0.85, 1.15), qYaw(rng() * TAU), tintOf('cypress', n), rr(0.9, 1.12)); }
    rng = keep; }
  for (const { m, bare, c } of meshWalkWalls(gD.raw, look)) { putAny(type([m], K.SOLID, 1e9, 1e9, 1e9), ...c, 1, qYaw(0)); hard.banks.push([bare, ...c, 0]); } // the walls beside the walks
  // the tool maker's workshop and its yard: the stand by the walk, flint, grindstones, timber, ploughs; palms round it
  { const keep = rng, { u: U0, w: W0, y, yaw } = TOOLP, q = qYaw(yaw), L = low ? [1, 2] : [0, 1, 2], [x, z] = toolXZ(U0, W0), G = (a, b) => gD(...toolXZ(U0 - a, W0 - b)) - y, solid = (m) => hard.banks.push([m, x, y, z, yaw]); rng = RNG(5413);
    putAny(type(L.map((l) => meshTool(l)), K.SOLID, 260, 700, 1e9), x, y, z, 1, q); solid(meshTool(1)); putAny(type(L.map((l) => meshToolGoods(l)), K.SOLID, 100, 300, 1500), x, y, z, 1, q); solid(meshToolGoods(2, true)); putAny(type(L.map((l) => meshToolWorks(l, G)), K.SOLID, 100, 300, 1500), x, y, z, 1, q); solid(meshToolWorks(2, G));
    for (const [u, w] of [[26, 8], [30.5, 12.5], [33, 58], [-1.5, 59.5], [-40, 57], [-49, 14]]) { const [X, Z] = toolXZ(u, w), n = (rng() * 2) | 0; putAny(trees.cypress[n], X, gH0(X, Z), Z, 0.95 * rr(0.85, 1.15), qYaw(rng() * TAU), tintOf('cypress', n), rr(0.9, 1.12)); }
    rng = keep; }
  // the textile artisan's house by the eastern lane, above the river: its stall, washing lines, dyers' vats, looms, flax, linen on the grass; the washing place; palms round it
  { const keep = rng, { u: U0, w: W0, y, yaw } = LOOMP, q = qYaw(yaw), L = low ? [1, 2] : [0, 1, 2], [x, z] = loomXZ(U0, W0), G = (a, b) => gD(...loomXZ(U0 - b, W0 + a)) - y, solid = (m) => hard.banks.push([m, x, y, z, yaw]), { x: X, y: Y, z: Z, yaw: A } = WASHP; rng = RNG(5437);
    putAny(type(L.map((l) => meshLoom(l)), K.SOLID, 150, 480, 1e9), x, y, z, 1, q); solid(meshLoom(1)); putAny(type(L.map((l) => meshLoomGoods(l)), K.SOLID, 70, 220, 1200), x, y, z, 1, q); solid(meshLoomGoods(2, true)); putAny(type(L.map((l) => meshLoomWorks(l, G)), K.SOLID, 90, 260, 1500), x, y, z, 1, q); solid(meshLoomWorks(2, G));
    putAny(type(L.map((l) => meshLoomFlax(l, G)), K.LEAF, 100, 240, 1000), x, y, z, 1, q, rgb(0.42, 0.56, 0.33, 0.5)); putAny(type(L.map((l) => meshLoomPlants(l)), K.LEAF, 70, 220, 1200), x, y, z, 1, q, rgb(0.4, 0.53, 0.27, 0.5)); putAny(type(L.map((l) => meshLoomWash(l)), K.SOLID, 90, 280, 1500), X, Y, Z, 1, qYaw(A)); hard.banks.push([meshLoomWash(1), X, Y, Z, A]);
    for (const [u, w] of [[-31, 60], [-12, 50], [37.5, 38], [27, 82], [-27, 22], [21, 101]]) { const [X, Z] = loomXZ(u, w), n = (rng() * 2) | 0; putAny(trees.cypress[n], X, gH0(X, Z), Z, 0.95 * rr(0.85, 1.15), qYaw(rng() * TAU), tintOf('cypress', n), rr(0.9, 1.12)); }
    rng = keep; }
  // the musician's house west of the royal avenue: its yard with the awning, the gong and the makers' place; the seats, the stairs and the stage in the slope below; the pool of reeds; palms round them
  { const keep = rng, { x, y, z } = MUSEP, S = MUSES, B = MUSEW, a = -PI / 2, L = low ? [1, 2] : [0, 1, 2], one = [0, 0, 0, 1], solid = (m, p, yaw = 0) => hard.banks.push([m, p.x, p.y, p.z, yaw]), g = (o) => (u, w) => gD(o.x + u, o.z + w) - o.y, G = g(MUSEP), H = g(S); rng = RNG(6143);
    putAny(type(L.map((l) => meshMusic(l)), K.SOLID, 150, 480, 1e9), x, y, z, 1, qYaw(a)); solid(meshMusic(1), MUSEP, a); putAny(type(L.map((l) => meshMusicGoods(l)), K.SOLID, 70, 220, 1200), x, y, z, 1, qYaw(a)); solid(meshMusicGoods(2, true), MUSEP, a);
    putAny(type(L.map((l) => meshMusicWorks(l, G)), K.SOLID, 90, 260, 1500), x, y, z, 1, one); solid(meshMusicWorks(2, G), MUSEP); putAny(type(L.map((l) => meshMusicStage(l, H)), K.SOLID, 90, 280, 1e9), S.x, S.y, S.z, 1, one); solid(meshMusicStage(1, H, true), S);
    putAny(type(L.map((l) => meshMusicPool(l)), K.SOLID, 90, 280, 1500), B.x, B.y, B.z, 1, one); solid(meshMusicPool(2), B); putAny(type([meshMusicWater()], K.WATER), B.x, B.y, B.z); putAny(type(L.map((l) => meshMusicReeds(l)), K.LEAF, 90, 240, 1000), B.x, B.y, B.z, 1, one, rgb(0.46, 0.57, 0.3, 0.5));
    for (const [X, Z] of [[-13, -660], [-35, -664], [-97, -634], [-24, -611], [-80, -608], [-71, -565], [-36, -578]]) { const n = (rng() * 2) | 0; putAny(trees.cypress[n], X, gH0(X, Z), Z, 0.95 * rr(0.85, 1.15), qYaw(rng() * TAU), tintOf('cypress', n), rr(0.9, 1.12)); }
    rng = keep; }
  // the oasis of the caravans: the spring's pond in its bank, reeds and lilies' green round it, the inn, the well, the tents about their fire with the loads, plots watered by a shaduf, screens against the sand, palms
  { const keep = rng, L = low ? [1, 2] : [0, 1, 2], one = [0, 0, 0, 1], solid = (m, x, y, z, yaw = 0) => hard.banks.push([m, x, y, z, yaw]), S = (f, a, b, far, x, y, z, yaw, hit = 1, q = qYaw(yaw)) => { putAny(type(L.map(f), K.SOLID, a, b, far), x, y, z, 1, q); if (hit >= 0) solid(f(hit), x, y, z, yaw); }; rng = RNG(8317);
    { const { x, y, z } = OASIS, bank = meshOasisBank(gD, look); putAny(type([bank], K.SOLID, 1e9, 1e9, 3000), x, 0, z, 1, one); solid(bank, x, 0, z); putAny(type([meshOasisWater()], K.WATER), x, y, z, 1, one);
      // its fish (tint: 248, see the pool of the House of the Bee): the old ones deep in the middle, the grown ones about them, the young in the shallows by the beach
      const fish = [1.75, 1.15, 0.6].map((s) => type(low ? [meshPoolFish(1, s)] : [meshPoolFish(0, s), meshPoolFish(1, s)], K.SOLID, low ? 1e9 : 26, 1e9, 130, 0, NO_MIRROR | NO_SHADOW | NO_BAKE | NO_NEAR)); for (const [s, u, v, a, b, d, w] of OASIS_FISH) putAny(fish[s], x + u, y, z + v, 1, qYaw(w), rgb(a * 16 / 255, b * 16 / 255, d * 100 / 255, 248 / 255)); }
    { const { x, y, z } = OINN; S((l) => meshInn(l), 95, 320, 1e9, x, y, z, 0); S((l) => meshInnCloths(l), 95, 300, 1e9, x, y, z, 0, 2); S((l) => meshInnGoods(l), 60, 190, 1200, x, y, z, 0, 2); const p = type(L.map((l) => meshHallPlant(l)), K.LEAF, 45, 130, 700); for (const [u, v, w] of INN_PLANTS) putAny(p, x + u, y + v - 0.1, z + w, 0.5, qYaw(u + w), rgb(0.4, 0.53, 0.27, 0.5)); }
    S((l) => meshOasisWell(l), 70, 230, 1e9, OWELL.x, OWELL.y, OWELL.z, 0);
    { const { x, z } = OCAMP, at = (f, u, w, yaw, a, b, far, hit) => S(f, a, b, far, x + u, gD(x + u, z + w), z + w, yaw, hit); CAMP.forEach((c, i) => at((l) => meshTent(i, l), c[0], c[1], campYaw(c), 60, 190, 1e9, 2)); at((l) => meshCampFire(l), 0, 0, 0, 50, 160, 1100, 2); at((l) => meshCampLoads(l), -13, 22.5, 0.12, 50, 170, 1300, 2); at((l) => meshCampTrough(0, l), -21.5, 28.5, 0.45, 45, 150, 1100, 2); at((l) => meshCampTrough(1, l), -13, 32, 0.45, 45, 150, 1100, 2); }
    // the plots, their ditch in one line, the shaduf turned to the pond, the runnel from its basin up to the ditch
    { const { y, z } = OPLOT, D = [[2, 0.3], [3, 0.3, OSHAD.x - 2.9 - OPLOT.x[1]], [1, 0.3]], plot = D.map((d) => type(L.map((l) => meshVilaPlot(l, ...d)), K.SOLID, 90, 260, 1e9)), ditch = D.map(([e, g]) => type([meshVilaDitch(e, g)], K.WATER)), crop = {}; for (const k of [1, 6]) crop[k] = type(QL([0, 1, 2, 3], [0, 1, 2, 3], [1, 2, 2, 3]).map((l) => meshCrop(k, l)), K.LEAF, 30, 95, 1500, 0, NO_MIRROR | NO_BAKE, 280);
      OPLOT.x.forEach((x, i) => { const k = [6, 1, 6][i]; putAny(plot[i], x, y, z, 1, one); putAny(ditch[i], x, y, z, 1, one); solid(meshVilaPlot(2, ...D[i]), x, y, z); const C = CROP_TINT[k], t = 0.92 + 0.12 * h2(i, 9); for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) putAny(crop[k], x + a * 5.6, y + 0.1, z + b * 5.6, 1, one, rgb(C[0] * t, C[1] * t, C[2] * t, C[3])); });
      const s = OSHAD; S((l) => meshShaduf(l), 60, 190, 1300, s.x, y + 0.05, s.z, PI); S((l) => meshOasisRunnel(l), 60, 190, 900, s.x - 2.9, y, s.z, 0, -1); putAny(type([meshOasisRunnelWater()], K.WATER), s.x - 2.9, y, s.z, 1, one); }
    // the screens of reeds to the east, leant with the land; the stones that mark the ways, their faces to the lane
    for (let i = 0; i < 4; i++) { const x = -228 + 1.4 * sin(i * 1.7), z = -759 + 10.4 * i, a = gD(x, z - 3.8), b = gD(x, z + 3.8), v = i & 1; S((l) => meshSandScreen(v, l), 55, 180, 1300, x, (a + b) / 2, z, 0, 2, qAxis(1, 0, 0, atan2(a - b, 7.6))); }
    for (const [X, Z] of [[-326.5, -695], [-389.5, -676]]) { const w = wayNear(eastWays()[7], X, Z), k = 7 - w[0], x = X + w[2] * k, z = Z + w[3] * k; S((l) => meshWaystone(l), 50, 160, 900, x, gD(x, z) - 0.04, z, atan2(w[2], w[3])); }
    // reeds at the water's edge, not where the pail is let down nor along the southern beach
    { const beds = [0, 1].map((v) => type(L.map((l) => meshVilaReeds(v, l)), K.LEAF, 60, 190, 1200)); for (let i = 0; i < 46; i++) { const a = i / 46 * TAU + 0.05 * rng(), e = -0.7 + 1.5 * (rng() - 0.5), f = rr(0.9, 1.1), k = rr(0.62, 0.9), t = rng(), u = rng(), x = OASIS.x + cos(a) * (pondR(a) + e), z = OASIS.z + sin(a) * (pondR(a) + e); if ((abs(x - OSHAD.x) < 4.5 && z < OASIS.z) || (a > 0.95 && a < 2.05) || (a > 3.0 && a < 3.45)) continue; putAny(beds[(u * 2) | 0], x, OASIS.y - 0.12, z, k, qYaw(t * TAU), rgb(0.44 * f, 0.56 * f, 0.28 * f, 0.5)); } }
    // the palms: a ring about the water, some by the inn, the camp and the plots; low shrubs between
    { const P = [], ok = (x, z, m) => !(P.some((p) => hypot(p[0] - x, p[1] - z) < m) || offPond(x, z) < 2.4 || offRect(x, z, -281, -243, -753.5, -718) < 2.8 || hypot(x - OWELL.x, z - OWELL.z) < 11.5 || onHallWay(x, z) < HALLW_HW + 2 || hypot(x - OCAMP.x, z - OCAMP.z) < 30 || (x < -372 && z > -712) || offRect(x, z, -343, -285, -787, -765) < 1.6 || offRect(x, z, OSHAD.x - 9, OSHAD.x + 7, -768, -742) < 0.5 || hypot(x + 284, z + 738) < 9.5 || abs(x + 228) < 4 || (wayNear(eastWays()[7], x, z) || [99])[0] < 8.5), G = (x, z) => max(gD(x, z), offPond(x, z) < 10 ? oasisY(x, z) : -99) - 0.1;
      for (let i = 0; i < 5000 && P.length < 66; i++) { const a = rng() * TAU, c = rng(), k = rng(), t = rng(), g = rng(), r = pondR(a) + 2.5 + 19 * c * c, far = rng() < 0.16, x = far ? mix(-352, -234, k) : OASIS.x + r * cos(a), z = far ? mix(-797, -712, t) : OASIS.z + r * sin(a); if (!ok(x, z, 5.4)) continue; P.push([x, z]); const v = g < 0.5 ? 0 : 1; putAny(trees.cypress[v], x, G(x, z), z, mix(0.8, 1.16, t), qYaw(k * 40), tintOf('cypress', v), rr(0.88, 1.16)); }
      for (let i = 0; i < 400 && P.length < 92; i++) { const a = rng() * TAU, r = pondR(a) + 2.6 + 15 * rng(), x = OASIS.x + r * cos(a), z = OASIS.z + r * sin(a); if (!ok(x, z, 2.6)) continue; P.push([x, z]); putAny(shrubs[3], x, G(x, z), z, rr(0.8, 1.4), qYaw(rng() * TAU), tintOf('shrub', 4), rr(0.8, 1.1)); } }
    rng = keep; }
  // the obelisk quarry in the eastern dunes, half under the sand the storm brought: the rock, its gear, the chapel, the masons' shed and huts, the chips, the road and its mark; the sand; those who dig it out; six palms
  { const keep = rng, L = low ? [1, 2] : [0, 1, 2], { x: X, y: Y, z: Z, yaw } = QUARRYP, land = (u, v) => gD(...quarryXZ(u, v)) - Y, S = (f, a, b, far, u = 0, v = 0, y = 0, turn = 0, hit = 1) => { const [x, z] = quarryXZ(u, v), w = yaw + turn; putAny(type(L.map(f), K.SOLID, a, b, far), x, Y + y, z, 1, qYaw(w)); if (hit >= 0) hard.banks.push([f(hit), x, Y + y, z, w]); }; rng = RNG(9467);
    S((l) => meshQuarryRock(l, land), 130, 420, 1e9); S((l) => meshQuarryGear(l), 90, 300, 1e9); S((l) => meshQuarryChapel(l), 80, 260, 1e9); S((l) => meshQuarryShop(l), 70, 230, 1e9, 3, 19.5); QHUTS.forEach(([u, v, a], i) => S((l) => meshQuarryHut(i, l), 75, 240, 1e9, u, v, -3.5, a)); S((l) => meshQuarrySpoil(l, land), 110, 340, 1e9);
    { const w = wayNear(haulWay(), 769, -131), k = HAUL_HW + 3.4 - w[0], x = 769 + w[2] * k, z = -131 + w[3] * k, a = atan2(-w[4], -w[5]), y = gD(x, z) - 0.05; putAny(type(L.map((l) => meshQuarryMark(l)), K.SOLID, 55, 180, 1200), x, y, z, 1, qYaw(a)); hard.banks.push([meshQuarryMark(1), x, y, z, a]); }
    // the road's paving, painted; bare where the sand lies on it; trodden sand in the pit and the yard
    for (let j = 584; j < 930; j++) for (let i = 1764; i < 2047; i++) { const x = i + 0.5 - 1024, z = j + 0.5 - 1024, o = (j * 2048 + i) * 4; if (!nearQuarry(x, z)) continue; const h = wayNear(haulWay(), x, z), d = h ? h[0] : 99, l = wayAt(x, z), [u, v] = quarryUV(x, z);
      if (inQuarry(x, z) && !(l && l[0] < 8)) { MAP[o + 3] = LANDMAP[o + 3] = 0; const e = min(offRect(u, v, -44, 46, -12, 26), offRect(u, v, 0, 53, 36, 55)) + 7 * (fbm(i / 7 + 5, j / 7, 3) - 0.35); LANDMAP[o + 3] = 26 * sstep(4, 0, e); }
      if (d < HAUL_HW + 2 && (h[1] < haulWay().len - 0.01 || d < 0.6)) { /* (its end square) */ const c = 255 * clamp(0.775 + (HAUL_HW + 0.15 - d) * 0.4, 0, 1), bare = max(haulSand(x, z), waySand(x, z), quarrySandTop(x, z, gD) - gD(x, z)) > 0.12; MAP[o] = bare ? 0 : max(MAP[o], c); MAP[o + 2] = bare ? 0 : max(MAP[o + 2], c); } }
    // the sand
    { const c = quarryXZ(12, 0), s = meshQuarrySand(c, 98, gD, look); putAny(type([s], K.SOLID, 1e9, 1e9, 1e9), c[0], 0, c[1], 1, [0, 0, 0, 1]); hard.banks.push([s, c[0], 0, c[1], 0]); }
    for (const c of [[800, -150], [850, -235]]) { const s = sandSheet(c, 48, (x, z) => (c[1] === -150 ? z > -192.5 : z <= -192.5) || abs(z + 192.5) < 1.7 ? haulSand(x, z) : 0, gD, look); if (s.nv) { putAny(type([s], K.SOLID, 1e9, 1e9, 3000), c[0], 0, c[1], 1, [0, 0, 0, 1]); hard.banks.push([s, c[0], 0, c[1], 0]); } }
    // the digging out: what stands on the sand as it lies now
    { const W = [['cart', 19, 7.5, 2.7, 'sand'], ['hand', 24.5, 9.5, 0.6, 'sand'], ['spoil', 20.5, 13.5, 0], ['tools', 15, 12.5, -0.5], ['barrow', -33, -1.5, 0.4, 'baskets'], ['boards', -22, 11, 0.2], ['sacks', 60, 39, 0.1, 7], ['windbreak', 60, 47, 0, 5]].map(([k, u, v, a, ...r]) => [k, ...quarryXZ(u, v), a + yaw, ...r]), c = quarryXZ(12, 15), top = (x, z) => quarrySandTop(x, z, gD), M3 = [0, 1, 2].map((l) => meshWorksite(W, c, top, l)); putAny(type(low ? M3.slice(1) : M3, K.SOLID, 75, 210, 1100), c[0], 0, c[1], 1, [0, 0, 0, 1]); hard.banks.push([M3[1], c[0], 0, c[1], 0]); }
    for (const [x, z] of [[877.5, -293], [852, -285], [840, -245], [869, -243], [950, -260], [991, -287]]) { const v = (rng() * 2) | 0; putAny(trees.cypress[v], x, gD(x, z) - 0.25, z, rr(0.85, 1.1), qYaw(rng() * TAU), tintOf('cypress', v), rr(0.9, 1.1)); }
    rng = keep; }
  // the irrigated fields on the outer canal: the shadufs and their aqueduct, the ditches with their sluices, bridges and outlets, the crops, the kitchen garden, the harvest yard, tamarisks against the dune's sand, palms
  { const keep = rng, L = low ? [1, 2] : [0, 1, 2], C = CAMPO, one = [0, 0, 0, 1], solid = (m, x, y, z, yaw = 0) => hard.banks.push([m, x, y, z, yaw]), away = (a) => PI / 2 - a * DEG /* (z out from the canal) */, along = (a) => -a * DEG /* (x out) */, far = (fs, a, b, end) => type(L.map(fs), K.SOLID, a, b, end); rng = RNG(9241);
    { const [x, z] = campoXZ(C.lift, 0), a = along(C.lift), q = qYaw(a); putAny(far((l) => meshCanalLift(l), 80, 260, 1e9), x, 6.5, z, 1, q); solid(meshCanalLift(1), x, 6.5, z, a); putAny(type([meshCanalLiftWater()], K.WATER), x, 6.5, z, 1, q); }
    for (const D of campoDitches()) { const [x, z] = D.O, land = (u, v) => gD(x + u, z + v); putAny(far((l) => meshCampoDitch(D, l, land), 60, 200, 1e9), x, 0, z, 1, one); solid(meshCampoDitch(D, 1, land), x, 0, z); putAny(type([meshCampoWater(D)], K.WATER), x, 0, z, 1, one); }
    { const gate = far((l) => meshSluice(l), 45, 150, 900), out = far((l) => meshDitchOutlet(l), 60, 190, 1200), fall = type([meshOutletWater({ water: C.oy - QWALK.y })], K.WATER), small = far((l) => meshDitchBridge(l), 50, 170, 1200), big = { rise: 1.06, l: 4.4, o: 0.84 }, wide = far((l) => meshDitchBridge(l, big), 50, 170, 1200);
      for (const a of C.F) { const [x, z] = campoXZ(a, C.m - 1.06); putAny(gate, x, C.my - 0.2, z, 1, qYaw(away(a))); solid(meshSluice(2), x, C.my - 0.2, z, away(a)); }
      for (const a of C.out) { const [x, z] = campoXZ(a, 0); putAny(out, x, QWALK.y, z, 1, qYaw(away(a))); putAny(fall, x, QWALK.y, z, 1, qYaw(away(a))); solid(meshDitchOutlet(1), x, QWALK.y, z, away(a)); }
      const br = (ty, o, a, d, yaw) => { const [x, z] = campoXZ(a, d), y = gD(x, z); putAny(ty, x, y, z, 1, qYaw(yaw)); solid(meshDitchBridge(1, o), x, y, z, yaw); }; for (const a of C.F.slice(3)) br(small, {}, a, C.mid, away(a)); br(small, {}, C.walk, C.o, along(C.walk)); br(wide, big, C.walk, C.m, along(C.walk)); }
    { const { a, d, y } = C.yard, [x, z] = campoXZ(a, d); putAny(far((l) => meshYard(l), 75, 240, 1e9), x, y, z, 1, qYaw(away(a))); solid(meshYard(1), x, y, z, away(a)); }
    // the crops: tiles in rows along the canal, tilted with the land
    { const crop = {}, laid = (ty, a, d, w, h, k, tint, turn = 0) => { const u = w / (442 + d) / DEG / 2, g = [[a - u, d - h / 2], [a + u, d - h / 2], [a + u, d + h / 2], [a - u, d + h / 2]].map((p) => campoXZ(...p)), Y = g.map((p) => gD(...p)), X = vnorm([g[1][0] - g[0][0], (Y[1] + Y[2] - Y[0] - Y[3]) / 2, g[1][1] - g[0][1]]), Z = vnorm([g[0][0] - g[3][0], (Y[0] + Y[1] - Y[2] - Y[3]) / 2, g[0][1] - g[3][1]]), n0 = vcross(Z, X), s = n0[1] < 0 ? -1 : 1, n = vnorm(n0.map((v) => v * s)), x0 = turn ? Z : X, [x, z] = campoXZ(a, d); putAny(ty, x, (Y[0] + Y[1] + Y[2] + Y[3]) / 4, z, k, qBasis(x0, n, vcross(x0, n)), tint); };
      for (const k of [1, 3, 5, 6, 7]) crop[k] = type(QL([0, 1, 2, 3], [0, 1, 2, 3], [1, 2, 2, 3]).map((l) => meshCrop(k, l)), K.LEAF, 30, 95, 1500, 0, NO_MIRROR | NO_BAKE, 280);
      const pom = [0, 1].map((v) => type(TL.map((l) => meshPom(v, l)), K.LEAF, ...QL([60, 150, 3400, 0, 0, 260], [80, 190, 3400, 0, 0, 330], [60, 160, 3400, 1500, 0, 400]))), red = [0, 1].map((v) => type([meshPomFruit(v, low ? 1 : 0), meshPomFruit(v, 1)], K.SOLID, low ? 1 : 45, 1e9, 220)), beds = [...[0, 1, 2].map((k) => type(L.map((l) => meshHallCrop(k, l)), K.LEAF, 80, 220, 900)), type(L.map((l) => meshMelonVines(l)), K.LEAF, 70, 200, 900)];
      CFIELDS.forEach(([a0, a1, d0, d1, k], f) => { const W = (a1 - a0) * DEG * (442 + (d0 + d1) / 2) - 1, H = d1 - d0 - 1, am = (a0 + a1) / 2, at = (i, n) => mix(a0, a1, (0.5 + (i + 0.5) * W / n) / (W + 1));
        if (k === 4) { for (let i = 0; i < 5; i++) for (let j = 0; j < 4; j++) { const [x, z] = campoXZ(at(i, 5) + rr(-0.05, 0.05), d0 + 0.5 + (j + 0.5) * H / 4 + rr(-0.4, 0.4)), v = (i + j) & 1, s = rr(0.8, 0.98), q = qYaw(rng() * TAU), g = rr(0.92, 1.1), y = gD(x, z); putAny(pom[v], x, y, z, s, q, rgb(0.4 * g, 0.52 * g, 0.26 * g, rng())); putAny(red[v], x, y, z, s, q); } return; }
        if (k === 8) { for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) { const b = [0, 3, 1, 2, 1, 0, 3, 2, 1][i * 3 + j], t = [[0.44, 0.6, 0.29], [0.42, 0.6, 0.32], [0.42, 0.55, 0.38], [0.5, 0.6, 0.3]][b]; laid(beds[b], at(i, 3), d0 + 0.5 + (j + 0.5) * H / 3, 8.4, 6.6, 0.84, rgb(...t, 0.5), b === 3); } return; }
        const nx = round(W / CROP_TILE), nz = round(H / CROP_TILE), s = max(W / nx, H / nz) / CROP_TILE, c = CROP_TINT[k]; for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) { const t = 0.92 + 0.16 * h2(i * 7 + j, f + 40); laid(crop[k], at(i, nx), d0 + 0.5 + (j + 0.5) * H / nz, W / nx, H / nz, s, rgb(c[0] * t, c[1] * t, c[2] * t, c[3])); } }); }
    // the tamarisks at the dune's foot; date palms by the ditches and before the quay
    for (let i = 0; i < 26; i++) { const a = 224.6 + i + rr(-0.2, 0.2), d = 102 + rr(-1.5, 1.5), v = (rng() * 2) | 0, s = rr(0.56, 0.74), t = rng(), [x, z] = campoXZ(a, d); if (campoWays().some((W) => { const w = wayNear(W, x, z); return w && w[0] < 6.5; })) continue; putAny(trees.olive[v], x, gD(x, z) - 0.1, z, s, qYaw(t * TAU), tintOf('olive', v), rr(0.92, 1.12)); }
    for (const [a, d] of [...C.F.flatMap((a, i) => [31, 41, 68, 78].map((d, j) => [a + (i === 6 || (i !== 3 && (i + j) & 1) ? -0.36 : 0.36), d + rr(-1.5, 1.5)])), ...[218.6, 220.7, 223.4, 226, 227.3, 230, 232.3, 234.5, 236.2, 239, 241.3, 244, 247.5, 249.4].map((a) => [a, 13 + rr(-1.5, 1.5)]), ...[[229.7, 72], [230, 36], [227.4, 70], [227.3, 44], [229.8, 84]]]) { const v = (rng() * 2) | 0, [x, z] = campoXZ(a, d); putAny(trees.cypress[v], x, gD(x, z) - 0.1, z, rr(0.82, 1.1), qYaw(rng() * TAU), tintOf('cypress', v), rr(0.9, 1.12)); }
    rng = keep; }
  // the fishing quay on the south-east beach: the stone root with its jetty of timber, the mole with its light, the yard with its shed, nets and fish racks, the boats afloat and hauled up, the keeper's house, the shadufs that water the wheat, palms
  { const keep = rng, L = low ? [1, 2] : [0, 1, 2], C = CAISP, Y = PIERQ.y, one = [0, 0, 0, 1], land = (u, v) => gD(...caisXZ(u, v)), S = (f, a, b, far, u = 0, v = 0, y = 0, turn = 0, { hit = 1, tint, kind = K.SOLID } = {}) => { const [x, z] = caisXZ(u, v), w = C.yaw + turn; putAny(type(kind === K.WATER ? [f(0)] : L.map(f), kind, a, b, far), x, y, z, 1, qYaw(w), tint); if (hit >= 0) hard.banks.push([f(hit), x, y, z, w]); }; rng = RNG(5531);
    S((l) => meshPierRoot(l, land), 110, 340, 1e9); S((l) => meshPierJetty(l, land), 110, 340, 1e9); S((l) => meshPierMole(l, land), 130, 420, 1e9);
    for (const [u, v, a, k] of PIERB.afloat) S((l) => meshPierBoat(k, l), 90, 280, 1e9, u, v, 0.02, a, { tint: 0xfdffffff });
    for (const [u, v, a, k] of PIERB.hauled) S((l) => meshPierHauled(k, l, 0.15), 90, 280, 1e9, u, v, land(u, v) + 0.03, a);
    { const [u, v, a] = PIERB.mend, y = land(u, v), c = cos(a), s = sin(a), g = (p, q) => land(u + p * c + q * s, v - p * s + q * c) - y; S((l) => meshPierMend(l, g), 80, 250, 1200, u, v, y, a); }
    for (const [u, v, k] of PIERB.nets) S((l) => meshPierNets(k, l), 70, 220, 1200, u, v, Y); S((l) => meshPierRacks(l), 80, 250, 1200, ...PIERB.racks, Y); S((l) => meshPierLines(l), 80, 250, 700, 0, 0, 0, 0, { hit: -1 });
    S((l) => meshPierShed(l), 90, 300, 1e9, ...C.shed, Y); S((l) => meshPierHouse(l), 100, 320, 1e9, ...C.house, C.hy, PI); if (low) { const W = caisWays()[1], g = (p) => gD(p[0], p[1]), y0 = g(W.P[0]) - 0.05, P = W.P.filter((p) => p[2] > 2.6).map((p) => { const [u, v] = caisUV(p[0], p[1]), t = p[2] / W.len; return [C.house[0] - u, C.house[1] - v, max(mix(y0, C.hy - 0.02, t), g(p) + 0.02) - C.hy]; }); S(() => meshPierHouseBed(P), 1e9, 1e9, 1e9, ...C.house, C.hy, PI); }
    // the shadufs, their water, and the ditch in the wheat
    { const g = (a, b) => land(C.lift - a, -b); S((l) => meshWaterLift(3, l, g), 80, 260, 1e9, C.lift, 0, 0, PI); S(() => meshLiftWater(3), 1e9, 1e9, 1e9, C.lift, 0, 0, PI, { hit: -1, kind: K.WATER });
      const O = [30, C.dv], q = (u, v, y) => [u - O[0], v - O[1], y], [u0, u1] = C.du, yb = (v) => C.dy - 0.03 - 0.004 * (C.dv - v), sp = (u, v, y, du, dv) => ({ P: [[0.72, y], [2, y - 0.03], [3.9, 6.07]].map(([e, h]) => q(u + du * e, v + dv * e, h)), w: 0.36, h: 0.12, from: -0.24 }), south = [47, 34, 16], vs = [-52, -57];
      const D = { O: caisXZ(...O), joins: [], lines: [{ P: [q(u0, C.dv, C.dy), q(u0 - 0.6, C.dv, C.dy), q((u0 + u1) / 2, C.dv, C.dy - 0.03), q(u1, C.dv, C.dy - 0.06)], plug: 2, gaps: [...C.br.map((b) => [-1, u0 - b - 0.47, u0 - b + 0.47]), ...south.map((b) => [1, u0 - b - 0.43, u0 - b + 0.43])] },
        ...C.br.map((b) => ({ P: [q(b, C.dv - 0.72, C.dy - 0.03), q(b, C.be, yb(C.be))], from: -0.24, plug: 2, gaps: vs.flatMap((v) => [-1, 1].map((s) => [s, C.dv - 0.72 - v - 0.43, C.dv - 0.72 - v + 0.43])) })), ...south.map((b) => sp(b, C.dv, C.dy - 0.04, 0, 1)), ...C.br.flatMap((b) => vs.flatMap((v) => [-1, 1].map((s) => sp(b, v, yb(v) - 0.01, s, 0))))] };
      S((l) => meshCampoDitch(D, l, (u, v) => land(u + O[0], v + O[1])), 60, 200, 1e9, ...O, 0); S(() => meshCampoWater(D), 1e9, 1e9, 1e9, ...O, 0, 0, { hit: -1, kind: K.WATER }); }
    for (const [u, v] of [[-34.5, -31], [-33.5, -45], [-5.6, -51], [-5.2, -31], [-38, -22], [62.5, -24], [7.5, -29], [61, -8], [-36.5, -56]]) { const k = (rng() * 2) | 0; putAny(trees.cypress[k], ...((p) => [p[0], gD(...p) - 0.1, p[1]])(caisXZ(u, v)), rr(0.85, 1.12), qYaw(rng() * TAU), tintOf('cypress', k), rr(0.9, 1.12)); }
    rng = keep; }
  // the east coast: worn rocks on its two points and in the bay's corner, reeds in the northern cove, tamarisks and a few palms where the green gives way to sand
  { const keep = rng, L = low ? [1, 2] : [0, 1, 2]; rng = RNG(8803); const dry = (x, z, m) => (offCostaWater(x, z) < m || offRect(x, z, 992, 1002, 60, 72) < 0.6 ? () => {} : putAny); // (none in the water's works, nor under the shade)
    for (const [cx, cz, n, s] of [[1045, 27, 26, 6], [1039, 102, 22, 5.6], [1034, -45, 8, 4.4], [1010, 142, 5, 5]]) for (let i = 0; i < n; i++) { const a = rng() * TAU, q = s * 1.5 * sqrt(rng()), x = cx + q * cos(a), z = cz + q * sin(a) * 0.9, k = 0.55 + 2.3 * rng() ** 2.4, y = gD(x, z); if (y < -2.2) continue; dry(x, z, 1)(rocks[(rng() * 3) | 0], x, y - 0.12 * k, z, k, qMul(qYaw(rng() * 6), qAxis(1, 0, 0.3, rr(-0.4, 0.4))), 0xffffffff, rr(0.6, 0.95)); }
    { const beds = [0, 1].map((v) => type(L.map((l) => meshVilaReeds(v, l)), K.LEAF, 60, 190, 1200)), S = costaL('S'); for (let i = 0; i + 1 < S.length; i++) { const [ax, az] = S[i], [bx, bz] = S[i + 1]; if (az < -29 || az > 4.5) continue; const l = hypot(bx - ax, bz - az), n = max(1, round(l / 1.7)); for (let j = 0; j < n; j++) { const t = (j + rng()) / n, e = 2.6 * (rng() - 0.4), x = mix(ax, bx, t) + e, z = mix(az, bz, t), f = rr(0.9, 1.1); putAny(beds[(rng() * 2) | 0], x, max(gD(x, z), -0.8) + 0.05, z, rr(0.72, 1.12) * sstep(-32, -24, z) * sstep(8, 1, z) + 0.2, qYaw(rng() * TAU), rgb(0.44 * f, 0.56 * f, 0.28 * f, 0.5)); } } }
    // the wheat's kerb; tufts of dry grass, fewer and smaller out into the sand
    { const O = [1002, -108]; putAny(type(L.map((l) => meshCostaKerb(l, gD, O)), K.SOLID, 60, 190, 1300), O[0], 0, O[1]); hard.banks.push([meshCostaKerb(1, gD, O), O[0], 0, O[1], 0]); }
    { const tuft = [0, 1].map((v) => type([meshVilaReeds(v, 1), meshVilaReeds(v, 2)], K.LEAF, 22, 1e9, 230, 0, NO_MIRROR | NO_BAKE)); for (let i = 0, n = 0; i < 1600 && n < 210; i++) { const x = rr(976, 1026), z = rr(-150, 150), g = costaD('G', x, z), e = -g; if (e < -2 || e > 13 || rng() > (1 - e / 13) ** 1.5 || offCostaPath(x, z) < 2.4 || costaD('S', x, z) < 7 || (z < -62 && g > -1)) continue; const f = rr(0.85, 1.15), k = rr(0.16, 0.3) * (1 - 0.4 * max(0, e) / 13); dry(x, z, 0.4)(tuft[(rng() * 2) | 0], x, gD(x, z) - 0.03, z, k, qYaw(rng() * TAU), rgb(0.5 * f, 0.5 * f, 0.27 * f, 0.4)); n++; } { const r0 = rng, P = costaPath().P; rng = RNG(8811); for (let i = 0; i < 230; i++) { const p = P[1 + floor(rng() * (P.length - 3))], q = P[P.indexOf(p) + 1], l = hypot(q[0] - p[0], q[1] - p[1]) || 1, t = rng(), d = (rng() < 0.5 ? -1 : 1) * (1.7 + 3.6 * rng() ** 0.8), x = mix(p[0], q[0], t) - (q[1] - p[1]) / l * d, z = mix(p[1], q[1], t) + (q[0] - p[0]) / l * d, f = rr(0.85, 1.15), k = rr(0.09, 0.17), u = rng(), v = rng(), g = sstep(1.5, 5, abs(d)); if (x < 779 || costaD('G', x, z) < 1 || offCostaPath(x, z) < 1.6 || hypot(x - costaCross().p[0], z - costaCross().p[1]) < 5.5) continue; dry(x, z, 0.3)(tuft[(u * 2) | 0], x, gD(x, z) - 0.03, z, k, qYaw(v * TAU), rgb(mix(0.5, 0.36, g) * f, mix(0.5, 0.48, g) * f, 0.25 * f, 0.4)); } rng = r0; } /* (and small ones where the path's grass thins out) */ }
    for (const [x, z] of [[1011, -146], [1013, -134], [1006, -122], [1010, -106], [1013, -94], [1008, -84], [1006, -72], [1011, -61], [1019, -84], [1026, -96], [1004, -41], [1004, -16], [1012, 29], [1000, 91], [1010, 106], [990, 48]]) { const n = (rng() * 2) | 0; (offCostaPath(x, z) < 3 ? () => {} : putAny)(trees.olive[n], x, gD(x, z) - 0.1, z, rr(0.5, 0.68), qYaw(rng() * TAU), tintOf('olive', n), rr(0.9, 1.1)); }
    for (const [x, z] of [[997, -35], [995, 1], [1002, 33], [1003, 40], [991, 45], [981, 84], [996, 92], [1009, 100], [1000, 118], [979, 62], [984, 5]]) { const k = (rng() * 2) | 0; (offCostaPath(x, z) < 3 ? () => {} : putAny)(trees.cypress[k], x, gD(x, z) - 0.1, z, rr(0.85, 1.12), qYaw(rng() * TAU), tintOf('cypress', k), rr(0.9, 1.12)); } // (none on the foot path)
    rng = keep; }
  // a net of ditches (N: its levels, R: its shadufs): each shaduf, the ditches in groups that make one mesh, their spouts where the place is clear
  const wetWorks = () => { const L = low ? [1, 2] : [0, 1, 2], put3 = (f, x, y, z, w, a, b, far) => { putAny(type(L.map(f), K.SOLID, a, b, far), x, y, z, 1, qYaw(w)); hard.banks.push([f(1), x, y, z, w]); }, wet = (m, x, y, z, w) => putAny(type([m], K.WATER), x, y, z, 1, qYaw(w)), turned = (x, z, w, y = 0) => (u, v) => gD(x + u * cos(w) + v * sin(w), z - u * sin(w) + v * cos(w)) - y; return { L, put3, wet, turned }; };
  const ditchWorks = (N, R, groups, clear, ends = {}) => { const { L, put3, wet, turned } = wetWorks();
    Object.keys(R).forEach((k, i) => { const { o, yaw } = boostAt(R[k]), y = N.F[k], g = turned(...o, yaw, y); put3((l) => meshBooster(l, N.H[k], i % 3 === 1, g), o[0], y, o[1], yaw, 70, 230, 1e9); wet(meshBoosterWater(N.H[k]), o[0], y, o[1], yaw); });
    // the ditches: a stretch and what branches off it together; each branch let out through a gap in the bank
    const lines = Object.values(N.W).map((D) => { const O = D.k, gaps = Object.values(N.W).filter((B) => B.base?.k === O).map((B) => [B.base.sd, B.base.s - 0.47, B.base.s + 0.47]).concat(Object.values(N.W).filter((B) => B.into?.k === O).map((B) => [B.into.sd, B.into.s - 0.47, B.into.s + 0.47])), l = { k: O, P: D.P.map((p, i) => [p[0], p[1], N.Y[O][i]]), w: D.w || 0.5, gaps, plug: D.to || D.into ? 0 : 2, ...(D.off ? { from: -0.24 } : {}), ...(D.into ? { to: 0.24 } : {}), ...ends[O] }, sp = [];
      if (D.sp) { const A = ditchLine(l.P); for (let s = 9, i = 0; s < D.L - (D.into ? 6 : 2); s += 8.5, i++) { const sd = i & 1 ? 1 : -1, { p, t } = A.at(s), e = (d) => [p[0] + sd * t[1] * d, p[1] - sd * t[0] * d], g = gD(...e(2.9)), a = A.at(s - 1.5).t, b = A.at(min(D.L, s + 1.5)).t; if (gaps.some((q) => abs((q[1] + q[2]) / 2 - s) < 2.4) || a[0] * b[0] + a[1] * b[1] < 0.98 || p[2] - g > 0.95 || p[2] - g < 0.1 || !clear(...e(3))) continue; gaps.push([sd, s - 0.43, s + 0.43]); sp.push({ P: [[0.72, p[2] - 0.01], [1.8, p[2] - 0.03], [2.9, min(p[2] - 0.05, g + 0.08)]].map(([d, y]) => [...e(d), y]), w: 0.36, h: 0.12, from: -0.24 }); } } return [l, ...sp]; });
    for (const G of groups) { const ls = lines.filter((l) => G.includes(l[0].k)).flat(), O = [0, 1].map((c) => { const q = ls.flatMap((l) => l.P.map((p) => p[c])); return round((min(...q) + max(...q)) / 2); }), D = { O, joins: [], lines: ls.map((l) => ({ ...l, P: l.P.map(([x, z, y]) => [x - O[0], z - O[1], y]) })) }, g = (u, v) => gD(u + O[0], v + O[1]); put3((l) => meshCampoDitch(D, l, g), O[0], 0, O[1], 0, 60, 200, 1e9); wet(meshCampoWater(D), O[0], 0, O[1], 0); } };
  // its water: the two stairs of shadufs on the shore, the seven that lift it on at each step of the land, the ditches to every crop with their spouts, the foot path's bridge; the reed shade and the skiffs on the beach
  { const N = costaLevels(gD), { L, put3, wet, turned } = wetWorks();
    for (const i of [0, 1]) { const { v, o, yaw } = costaLift(i), g = turned(...o, yaw); put3((l) => meshWaterLift(v, l, g), o[0], 0, o[1], yaw, 80, 260, 1e9); wet(meshLiftWater(v), o[0], 0, o[1], yaw); }
    ditchWorks(N, COSTA_R, [['A', 'B', 'Bn'], ['Bw', 'Bm', 'Bs'], ['C', 'Cf', 'Ch'], ['D', 'Dt', 'Da', 'Db'], ['E', 'Ea', 'Eb'], ['G'], ['H', 'Ha', 'Hb', 'Hc', 'Hd'], ['I', 'Ia', 'Ib', 'J'], ['K', 'Ka']], (x, z) => offCostaPath(x, z) >= 3);
    { const { p, t } = costaCross(), o = { rise: 1.06, l: 4.4, o: 0.84 }; put3((l) => meshDitchBridge(l, o), p[0], gD(p[0], p[1]), p[1], atan2(-t[1], t[0]), 50, 170, 1200); }
    { const { x, z, y } = COSTA_SHADE; put3((l) => meshReedShade(l), x, y, z, PI / 2, 80, 260, 1e9); COSTA_SKIFFS.forEach(([x, z, a], v) => { const c = cos(a), s = sin(a), h = (u, w) => gD(x + u * c - w * s, z + u * s + w * c), X = vnorm([c * 4, h(2, 0) - h(-2, 0), s * 4]), Z = vnorm([-s * 1.2, h(0, 0.6) - h(0, -0.6), c * 1.2]), n = vnorm(vcross(Z, X)); putAny(type(L.map((l) => meshPapyrusSkiff(v, l)), K.SOLID, 45, 150, 900), x, gD(x, z) + 0.02, z, 1, qBasis(X, n, vcross(X, n))); hard.banks.push([meshPapyrusSkiff(v, 2), x, gD(x, z) + 0.02, z, -a]); }); } }
  // the harbour of the far bank (layout: PORT): the quay, the barque's kiosk with its obelisks and braziers, the two moles and their lights, the wharf with the storehouses, the slip and the shipwrights' shed, the boatmen's houses, the walks between them, the palm groves with their shadufs and ditches, the ferry from the city
  { const keep = rng, { L, put3 } = wetWorks(), P = PORT, Z = P.z, g = P.gy, N = PORTN.levels(gD), dk = PORTQ.y, all = (f, a, b, far, at) => { const ty = type(L.map(f), K.SOLID, a, b, far); for (const [x, y, z, w = 0, hit = 1] of at) { putAny(ty, x, y, z + Z, 1, qYaw(w)); if (hit) hard.banks.push([f(1), x, y, z + Z, w]); } }, afloat = (f, x, z, w, a, b) => { putAny(type(L.map(f), K.SOLID, a, b, 1e9), x, 0.02, z + Z, 1, qYaw(w), 0xfdffffff); hard.banks.push([f(1), x, 0.02, z + Z, w]); }; rng = RNG(9407);
    all(meshPortQuay, 110, 330, 1e9, [[0, 0, 0]]); all(meshPortKiosk, 75, 240, 1e9, [[0, dk, 21.5]]); all(meshPortObelisk, 70, 240, 1e9, [[-14, dk, 7], [14, dk, 7]]); all(meshPortBrazier, 55, 180, 1e9, [[-14, dk, 29], [14, dk, 29]]);
    for (const s of [-1, 1]) for (let i = 0; i < PORTM.n; i++) { const [x, z] = portMoleAt(s, i), land = (u, v) => gD(u, v + Z); all((l) => meshPortMole(s, i, l, land), 90, 280, 1e9, [[x, 0, z]]); }
    { const [x, z] = P.wharf, [u, v] = PORTW.crane; all(meshPortWharf, 80, 260, 1e9, [[x, 0, z]]); all(meshPortGoods, 60, 190, 900, [[x, 0, z]]); all(meshPortCrane, 70, 240, 1e9, [[x + u, PORTW.y, z + v]]); afloat(meshPortGrain, x + 13, z - 5.4, 0, 75, 240); }
    all(meshPortStore, 80, 260, 1e9, [[P.store[0], g, P.store[1]]]); all(meshPortSlip, 80, 260, 1e9, [[P.slip[0], 0, P.slip[1]]]); all(meshPortShop, 65, 220, 1e9, [[P.shop[0], g, P.shop[1]]]); all(meshPortTimber, 55, 190, 1200, [[P.timber[0], g, P.timber[1]]]);
    P.houses.forEach(([x, z], v) => all((l) => meshPortHouse(v, l), 70, 230, 1e9, [[x, g, z]])); portWays().forEach((W, i) => all((l) => meshPortWalk(i, l), 60, 200, 1e9, [[W.P[0][0], 0, W.P[0][1]]])); all(meshPortMoor, 60, 200, 700, [[0, 0, 0, 0, 0]]);
    afloat(meshPortFerry, 8, -80, -PI / 2 - 0.1, 70, 230); for (const x of [-37, -27, 27, 37]) boat('skiff', x, 0.02, Z - 12.3, PI / 2);
    [[-104, 1.3], [-110.5, 1.5], [-117, 1.75]].forEach(([x, a], v) => { const z = Z + 64.6, c = cos(a), s = sin(a), h = (u, w) => gD(x + u * c - w * s, z + u * s + w * c), X = vnorm([c * 4, h(2, 0) - h(-2, 0), s * 4]), Y = vnorm([-s * 1.2, h(0, 0.6) - h(0, -0.6), c * 1.2]), n = vnorm(vcross(Y, X)); putAny(type(L.map((l) => meshPapyrusSkiff(v % 2, l)), K.SOLID, 45, 150, 900), x, gD(x, z) + 0.02, z, 1, qBasis(X, n, vcross(X, n))); hard.banks.push([meshPapyrusSkiff(v % 2, 2), x, gD(x, z) + 0.02, z, -a]); });
    ditchWorks(N, PORT_R, [['I'], ['J'], ['U', 'Ua', 'Ub', 'Uc'], ['V', 'Va', 'Vb']], (x, z) => offPortWalk(x, z) > 1.2);
    // palms: in the quay's beds, in rows along the avenue behind the colonnades, by the ditches of the groves, a few about the houses; reeds in the still water by the moles' roots
    const palm = (x, y, z, s) => { const k = (rng() * 2) | 0; putAny(trees.cypress[k], x, y, z, s * rr(0.92, 1.08), qYaw(rng() * TAU), tintOf('cypress', k), rr(0.92, 1.1)); }, on = (x, z, s = 1) => palm(x, gD(x, z + Z) - 0.1, z + Z, s);
    for (const s of [-1, 1]) { for (const [x, z] of PORTQ.beds) palm(s * x, dk + 0.22, z + Z, z < 40 ? 0.86 : 1); for (let z = Z + PORTQ.back + 7; z < FARPYR.aveB; z += 11) palm(s * rr(27, 31), gD(s * 29, z) - 0.12, z + rr(-2, 2), 1.04); }
    for (const x of [160, 145.5, 131, -173.5, -185, -196.5]) for (const s of [-1, 1]) for (let z = 95.5; z < 114; z += 8.6) on(x + s * 3.7 + rr(-0.5, 0.5), z + (s > 0 ? 3.4 : 0) + rr(-0.8, 0.8), rr(0.86, 1.1));
    for (const [x, z] of [[110, 90], [111.5, 99], [57.5, 104], [-102, 104], [-104.5, 89], [-130, 110.5], [-147.5, 111], [-55.5, 104]]) on(x, z);
    { const tuft = [0, 1].map((v) => type([meshVilaReeds(v, 1), meshVilaReeds(v, 2)], K.LEAF, 22, 1e9, 260, 0, NO_MIRROR | NO_BAKE)); for (const [a, b, m] of [[120, 141, 95], [-141, -123, 80], [160, 166, 14], [174, 183, 22], [-181, -176, 14], [-200, -190, 24]]) for (let i = 0; i < m; i++) { const x = rr(a, b), z = Z + 61.5 + 2.6 * (rng() + rng() + rng() - 1.5), f = rr(0.85, 1.15), y = gD(x, z); if (y < -0.75 || y > 0.55 || PORTN.off(x, z) < 0.5) continue; putAny(tuft[(rng() * 2) | 0], x, y - 0.03, z, rr(0.28, 0.46), qYaw(rng() * TAU), rgb(0.44 * f, 0.52 * f, 0.26 * f, 0.4)); } }
    rng = keep; }
  // the vineyard by the outer canal: the pergolas and their vines along the walk, Renenutet's chapel and her basin, the yard's vat, press, cellar and jars, the ditches out of the fields' high one, the wine's boat at the canal's stair, palms, pomegranates
  { const keep = rng, { L, put3, wet } = wetWorks(), N = VINHAN.levels(gD), V = VINHA; rng = RNG(9203);
    ditchWorks(N, VINHA_R, [['M'], ['V'], ['B1', 'B2'], ['B3'], ['B4', 'B5'], ['S'], ['U', 'Ua']], (x, z) => !inVinha(x, z) && hypot(x + 101, z + 454) > 13, { M: { ends: [false, true] } });
    { const [x, z] = vinhaCross(); put3((l) => meshDitchBridge(l, { b: 1.55, rise: 0.74, l: 3.1 }), x, gD(x, z + 3.1), z, PI / 2, 50, 170, 1200); }
    const vine = [0, 1, 2].map((v) => type(L.map((l) => meshVinePergola(v, l)), K.SOLID, 45, 140, 1e9)), leaves = [0, 1].map((v) => type(L.map((l) => meshVineLeaves(v, l)), K.LEAF, 45, 140, 1e9, 0, NO_BAKE)); let n = 0;
    for (const [x, z, w, , , what] of vinhaPieces()) { const y = gD(x, z); if (what === 1) put3((l) => meshVineChapel(l), x, y, z, w, 80, 260, 1e9); else if (what) { put3((l) => meshVineBasin(l), x, y, z, w, 60, 190, 1e9); wet(meshVineBasinWater(), x, y, z, w); }
      else { const v = [0, 1, 0, 2, 0, 0, 1, 0, 2, 0, 1, 0, 0, 2, 0][n], turn = n & 1 ? PI : 0, g = rr(0.94, 1.08); putAny(vine[v], x, y, z, 1, qYaw(w + turn)); hard.banks.push([meshVinePergola(v, 2), x, y, z, w + turn]); putAny(leaves[n % 2], x, y, z, 1, qYaw(w + turn), rgb(0.42 * g, 0.54 * g, 0.29 * g, 0.5)); n++; } }
    for (const [f, k, a, b] of [[meshVineVat, 'vat', 75, 240], [meshVinePress, 'press', 60, 200], [meshVineCellar, 'cellar', 80, 260], [meshVineJars, 'jars', 55, 180]]) { const [x, z, w, y] = V[k]; put3((l) => f(l), x, y, z, w, a, b, 1e9); }
    { const [lx, lz, a] = landings.reduce((m, q) => (hypot(q[0] + 54, q[1] + 413) < hypot(m[0] + 54, m[1] + 413) ? q : m)), at = (x, z) => [lx + x * cos(a) + z * sin(a), lz - x * sin(a) + z * cos(a)], [X, Z] = at(...WINE_BOAT.moor), w = a + PI, y = WATER + 0.02; putAny(type(L.map((l) => meshWineBoat(l)), K.SOLID, 60, 190, 1500), X, y, Z, 1, qYaw(w), 0xfdffffff); hard.banks.push([meshWineBoat(1), X, y, Z, w]); putAny(type(L.map((l) => meshHiveMoor(l)), K.SOLID, 50, 160, 600), lx, 10.3, lz, 1, qYaw(a)); hard.banks.push([meshHiveMoor(2), lx, 10.3, lz, a]); }
    for (const [x, z] of [[-128, -420.6], [-112, -417.6], [-88.5, -418.8], [-64, -419], [-19, -415.8], [-128.4, -441], [-160.6, -474.5], [-132.6, -465]]) { const k = (rng() * 2) | 0; putAny(trees.cypress[k], x, gD(x, z) - 0.1, z, rr(0.85, 1.08), qYaw(rng() * TAU), tintOf('cypress', k), rr(0.92, 1.1)); }
    { const pom = [0, 1].map((v) => type(TL.map((l) => meshPom(v, l)), K.LEAF, ...QL([60, 150, 3400, 0, 0, 260], [80, 190, 3400, 0, 0, 330], [60, 160, 3400, 1500, 0, 400]))), red = [0, 1].map((v) => type([meshPomFruit(v, low ? 1 : 0), meshPomFruit(v, 1)], K.SOLID, low ? 1 : 45, 1e9, 220)); [[-153.6, -474], [-158, -470.6], [-129.4, -447.6]].forEach(([x, z], i) => { const n = i & 1, s = rr(0.74, 0.88), q = qYaw(rng() * TAU), g = rr(0.92, 1.1), y = gD(x, z); putAny(pom[n], x, y, z, s, q, rgb(0.4 * g, 0.52 * g, 0.26 * g, 0.5)); putAny(red[n], x, y, z, s, q); }); }
    rng = keep; }
  // the House of the Bee by the north-west avenue: the gate and the chapel, the hive walls, the flowers between their ditches and the pool, the keeper's house, the store, the press, the wax, the potter, pomegranates and tamarisks; a few bees
  { const keep = rng, L = low ? [1, 2] : [0, 1, 2], P = BEESP, land = (u, v) => gD(...beesXZ(u, v)), S = (f, a, b, far, u = 0, v = 0, y = 0, turn = 0, { hit = 1, tint, kind = K.SOLID, k = 1, flags = 0 } = {}) => { const [x, z] = beesXZ(u, v), w = P.yaw + turn; putAny(typeof f === 'number' ? f : type(kind === K.WATER ? [f(0)] : L.map(f), kind, a, b, far, 0, flags), x, y, z, k, qYaw(w), tint); if (hit >= 0) hard.banks.push([f(hit), x, y, z, w]); }, soft = { hit: -1 }, water = { hit: -1, kind: K.WATER }; rng = RNG(6607);
    S((l) => meshBeeGate(l), 90, 300, 1e9, -10, 14, P.m); S((l) => meshBeeChapel(l), 90, 300, 1e9, -10, 40.4, P.m); [48.6, 55.3].forEach((v, i) => S((l) => meshHiveWall(i, l), 60, 190, 1e9, -28.4, v, P.g));
    S((l) => meshHoneyHouse(l), 85, 280, 1e9, 15.6, 23, P.y, PI); S((l) => meshBeeStore(l), 75, 240, 1e9, 1.6, 22.8, P.y, PI / 2); S((l) => meshBeePress(l), 75, 240, 1e9, 15, 35.4, P.y); S((l) => meshBeeWax(l), 60, 190, 1300, 0.5, 47.4, P.y); S((l) => meshBeePotter(l), 60, 190, 1300, 15, 51.6, P.y, PI);
    { const O = [-10, 37], g = (u, v) => land(u, v); S((l) => meshBeeFence(l, g, O), 80, 260, 1e9, ...O); } { const O = [-5, 22]; S((l) => meshBeeTerrace(l, O), 70, 220, 1e9, ...O); } { const O = [-31, 27.5]; S((l) => meshBeeBeds(l, land, O), 70, 220, 1e9, ...O); }
    // the water: the ditches, the pool, out under the quay; the walk's little bridge
    { const O = [-34, 40]; S((l) => meshBeeDitch(l, land, O), 60, 200, 1e9, ...O); S(() => meshBeeDitchWater(O), 1e9, 1e9, 1e9, ...O, 0, 0, water); S((l) => meshBeePool(l, (x, z) => land(BEE_POOL.u + x, BEE_POOL.v + z) - P.g), 60, 200, 1e9, BEE_POOL.u, BEE_POOL.v, P.g); S(() => meshBeePoolWater(), 1e9, 1e9, 1e9, BEE_POOL.u, BEE_POOL.v, P.g, 0, water); for (const [i, c] of [[0, 134], [1, 132]]) S((l) => meshBeeLotus(i, l), 30, 90, 700, BEE_POOL.u, BEE_POOL.v, P.g, 0, { hit: -1, kind: K.LEAF, tint: rgb(0.4, 0.55, 0.3, c / 255), flags: NO_MIRROR | NO_BAKE }); S((l) => meshBeeLotus(2, l), 30, 90, 300, BEE_POOL.u, BEE_POOL.v, P.g, 0, { hit: -1, flags: NO_MIRROR | NO_BAKE });
      // (its fish; tint: 248, and how far out they swim along u and v, in sixteenths of a metre; the last their depth in hundredths)
      putAny(type(low ? [meshPoolFish(1)] : [meshPoolFish(0), meshPoolFish(1)], K.SOLID, low ? 1e9 : 16, 1e9, 90, 0, NO_MIRROR | NO_SHADOW | NO_BAKE | NO_NEAR), ...((q) => [q[0], P.g, q[1]])(beesXZ(BEE_POOL.u, BEE_POOL.v)), 1, qYaw(P.yaw), rgb(BEE_POOL.a * 16 / 255, BEE_POOL.b * 16 / 255, 12 / 255, 248 / 255));
      const [x, z] = campoXZ(P.out, 0), w = PI / 2 - P.out * DEG; putAny(type(L.map((l) => meshDitchOutlet(l)), K.SOLID, 60, 190, 1200), x, QWALK.y, z, 1, qYaw(w)); hard.banks.push([meshDitchOutlet(1), x, QWALK.y, z, w]); putAny(type([meshOutletWater({ water: BEE_DITCH.y - QWALK.y })], K.WATER), x, QWALK.y, z, 1, qYaw(w)); S((l) => meshDitchBridge(l), 50, 170, 1200, -43.4, 42.6, P.g); }
    // what grows: the beds, a tile each; pomegranates by the walk; tamarisks round the yard
    { const bloom = {}; for (const [a, b, c, d, k] of BEE_BEDS) { bloom[k] ??= type(QL([0, 1, 2, 3], [0, 1, 2, 3], [1, 2, 2, 3]).map((l) => meshBeeBloom(k, l)), K.LEAF, 28, 85, 1500, 0, NO_MIRROR | NO_BAKE, 240); const t = BEE_TINT[k], s = min(b - a, d - c) - 0.35, n = b - a > 5 ? 2 : 1; for (let i = 0; i < n; i++) S(bloom[k], 0, 0, 0, mix(a, b, 0.5) + (n > 1 ? (i ? 1 : -1) * ((b - a) / 2 - s / 2 - 0.2) : 0), (c + d) / 2, land((a + b) / 2, (c + d) / 2) + BEE_BED_Y, i * PI, { hit: -1, k: s / CROP_TILE, tint: rgb(t[0], t[1], t[2], t[3] / 255) }); } }
    { const pom = [0, 1].map((v) => type(TL.map((l) => meshPom(v, l)), K.LEAF, ...QL([60, 150, 3400, 0, 0, 260], [80, 190, 3400, 0, 0, 330], [60, 160, 3400, 1500, 0, 400]))), red = [0, 1].map((v) => type([meshPomFruit(v, low ? 1 : 0), meshPomFruit(v, 1)], K.SOLID, low ? 1 : 45, 1e9, 220)); [[-16.3, 17.2], [-16.4, 21.8], [-16.3, 26.2]].forEach(([u, v], i) => { const [x, z] = beesXZ(u, v), n = i & 1, s = rr(0.72, 0.84), q = qYaw(rng() * TAU), g = rr(0.92, 1.1), y = land(u, v); putAny(pom[n], x, y, z, s, q, rgb(0.4 * g, 0.52 * g, 0.26 * g, 0.5)); putAny(red[n], x, y, z, s, q); }); }
    for (const [u, v] of [[25.2, 31.5], [25, 41.6], [24.6, 58], [15, 58.4], [5.5, 58.2], [-3, 57.4], [-10.5, 56.2], [-9.8, 49.6]]) { const n = (rng() * 2) | 0, [x, z] = beesXZ(u, v); putAny(trees.olive[n], x, land(u, v) - 0.1, z, rr(0.5, 0.62), qYaw(rng() * TAU), tintOf('olive', n), rr(0.95, 1.12)); }
    // the bees (tint: 249, and how far they stray along u, up and along v, in sixteenths of a metre): before the hives' mouths, over the flowers, by the pool
    { const swarm = [9, 6].map((n, i) => type(low ? [meshBees(n, i * 5, 1)] : [meshBees(n, i * 5, 0), meshBees(n, i * 5, 1)], K.SOLID, low ? 1e9 : 14, 1e9, 75, 0, NO_MIRROR | NO_SHADOW | NO_BAKE | NO_NEAR)), stray = (a, b, c) => rgb(a * 16 / 255, b * 16 / 255, c * 16 / 255, 249 / 255); for (const v of [44.4, 51.1]) for (const u of [-37, -28.4, -19.8]) S(swarm[0], 0, 0, 0, u, v + (v > 50 ? 0.35 : 0), P.g + 2.2, 0, { hit: -1, tint: stray(4.6, 1, v > 50 ? 0.55 : 1.1) }); for (const [a, b, c, d] of BEE_BEDS) S(swarm[1], 0, 0, 0, (a + b) / 2, (c + d) / 2, P.g + 1.25, 0, { hit: -1, tint: stray((b - a) * 0.52, 0.38, (d - c) * 0.52) }); S(swarm[1], 0, 0, 0, BEE_POOL.u, BEE_POOL.v, P.g + 0.8, 0, { hit: -1, tint: stray(3.4, 0.4, 1.6) });
      // the boat of the hives, at the canal's stair next to the garden's west way, some of its bees about it
      const [gx, gz] = beesXZ(-50.5, 42.6), [lx, lz, a] = landings.reduce((m, q) => (hypot(q[0] - gx, q[1] - gz) < hypot(m[0] - gx, m[1] - gz) ? q : m)), at = (x, z) => [lx + x * cos(a) + z * sin(a), lz - x * sin(a) + z * cos(a)], [bx, bz] = HIVE_BOAT.moor, [X, Z] = at(bx, bz), w = a + PI, y = WATER + 0.02; putAny(type(L.map((l) => meshHiveBoat(l)), K.SOLID, 60, 190, 1500), X, y, Z, 1, qYaw(w), 0xfdffffff); hard.banks.push([meshHiveBoat(1), X, y, Z, w]); putAny(type(L.map((l) => meshHiveMoor(l)), K.SOLID, 50, 160, 600), lx, 10.3, lz, 1, qYaw(a)); hard.banks.push([meshHiveMoor(2), lx, 10.3, lz, a]);
      { const [X, Z] = at(bx, bz + 1.7); putAny(swarm[0], X, y + 1.7, Z, 1, qYaw(a), stray(2.8, 0.9, 0.55)); } }
    rng = keep; }
  // the fishing village on the Nile's north bank: the dock with its ship and canoe afloat, six houses, the round square, nets, fish and boats along the beach, reeds, watered plots, palms behind
  { const keep = rng, L = low ? [1, 2] : [0, 1, 2], V = VILA, one = [0, 0, 0, 1], q0 = qYaw(V.yaw), solid = (m, x, y, z, yaw) => hard.banks.push([m, x, y, z, yaw]), set = (ty, s, n, dy, a, tint, k = 1) => { const [x, z] = vilaXZ(s, n), y = gD(x, z) + dy; putAny(ty, x, y, z, k, qYaw(V.yaw + a), tint); return [x, y, z, V.yaw + a]; }; rng = RNG(7121);
    { const { x, z } = VDOCK, a = PI, q = qYaw(a), sink = 0.35; putAny(type(L.map((l) => meshDock(l)), K.SOLID, 150, 480, 1e9), x, 0, z, 1, q); solid(meshDock(1), x, 0, z, a); putAny(type(L.map((l) => meshDockGoods(l)), K.SOLID, 70, 220, 1200), x, 0, z, 1, q); solid(meshDockGoods(2), x, 0, z, a);
      // (afloat: each from its own middle, so it rocks about that)
      for (const [f, X, Z, d, d1, d2] of [[meshDockShip, 33, 2.5, 0.02, 140, 420], [meshDockCanoe, 21.4, -19.4, 0.02 - sink, 80, 240]]) { const own = (l) => { const m = new MB(1 << 16); m.add(f(l), -X, 0, -Z); return m.build(); }; putAny(type(L.map(own), K.SOLID, d1, d2, 1e9), x - X, d, z - Z, 1, q, 0xfdffffff); solid(own(1), x - X, d, z - Z, a); } }
    VHOUSES.forEach((H, i) => { const [x, z] = vilaXZ(H[0], H[1]), y = vilaYard(H), a = V.yaw + H[2]; putAny(type(L.map((l) => meshFisher(i, l)), K.SOLID, 75, 260, 1e9), x, y, z, 1, qYaw(a)); solid(meshFisher(i, 1), x, y, z, a); });
    { const [x, z] = vilaXZ(...V.well), y = vilaYard(V.well); putAny(type(L.map((l) => meshVilaSquare(l)), K.SOLID, 70, 220, 1e9), x, y, z, 1, q0); solid(meshVilaSquare(1), x, y, z, V.yaw); }
    const pair = (f, d1, d2, far) => [0, 1].map((v) => type(L.map((l) => f(v, l)), K.SOLID, d1, d2, far)), nets = pair(meshVilaNet, 55, 180, 1100), racks = pair(meshVilaRack, 55, 180, 1100), hulls = [0, 1, 2].map((v) => type(L.map((l) => meshVilaBoat(v, l)), K.SOLID, 60, 200, 1400));
    for (let i = 0; i < 5; i++) set(nets[i & 1], 66 + i * 7, 7.6, 0, 0); for (let i = 0; i < 4; i++) solid(meshVilaRack(i & 1, 2), ...set(racks[i & 1], -52 - i * 6.5, 9.4, 0, 0));
    [[106, 0], [113, 1], [120, 2], [-84, 1], [-91, 0]].forEach(([s, v], i) => { const n = 4.2, u = 3, [x, z] = vilaXZ(s, n), g = (e) => gD(...vilaXZ(s, n + e)), y = (g(u) + g(-u)) / 2 + 0.02, a = V.yaw + PI / 2 + 0.24 * (h2(i, 3) - 0.5), t = atan2(g(-u) - g(u), 2 * u) /* (its bow, +x, to the water) */; putAny(hulls[v], x, y, z, 1, qMul(qYaw(a), qAxis(0, 0, 1, t))); solid(meshVilaBoat(v, 1), x, y, z, a); });
    // plots of greens and of wheat, their ditches
    { const plot = [0, 1, 2, 3].map((e) => e && type(L.map((l) => meshVilaPlot(l, e)), K.SOLID, 90, 260, 1e9)), ditch = [0, 1, 2, 3].map((e) => e && type([meshVilaDitch(e)], K.WATER)), crop = {}; for (const k of [1, 6]) crop[k] = type(QL([0, 1, 2, 3], [0, 1, 2, 3], [1, 2, 2, 3]).map((l) => meshCrop(k, l)), K.LEAF, 30, 95, 1500, 0, NO_MIRROR | NO_BAKE, 280);
      VPLOTS.forEach(([s, n, k], i) => { const [x, z] = vilaXZ(s, n), y = VPLOT_Y[s > 0 ? 0 : 1], e = [3, 2, 3, 1][i]; /* (each pair's ditches run into one, open to its aqueduct; their +x is -s) */ putAny(plot[e], x, y, z, 1, q0); putAny(ditch[e], x, y, z, 1, q0); solid(meshVilaPlot(2, e), x, y, z, V.yaw); const C = CROP_TINT[k], t = 0.92 + 0.12 * h2(i, 7); for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) { const [X, Z] = vilaXZ(s + a * 5.6, n + b * 5.6); putAny(crop[k], X, y + 0.1, Z, 1, q0, rgb(C[0] * t, C[1] * t, C[2] * t, C[3])); } }); }
    if (low) { const E = vilaWays()[1].P.at(-1), m = meshVilaLanding(gD); putAny(type([m], K.SOLID, 1e9, 1e9, 1e9), E[0], 0, E[1], 1, one); solid(m, E[0], 0, E[1], 0); }
    // their water: from the Nile up three shadufs, over the way by an aqueduct
    VLIFTS.forEach((c, v) => { const [x, z] = vilaXZ(c, 0), land = (a, b) => gD(...vilaXZ(c - a, b)); putAny(type(L.map((l) => meshWaterLift(v, l, land)), K.SOLID, 80, 260, 1e9), x, 0, z, 1, q0); putAny(type([meshLiftWater(v)], K.WATER), x, 0, z, 1, q0); solid(meshWaterLift(v, 1, land), x, 0, z, V.yaw); });
    // reeds
    { const beds = [0, 1].map((v) => type(L.map((l) => meshVilaReeds(v, l)), K.LEAF, 60, 190, 1200)); for (const [a, b] of [[131, 191], [-172, -100]]) for (let s = a; s < b; s += 2.9) { const n = -1.6 + 3.4 * (rng() - 0.5), [x, z] = vilaXZ(s, n), y = max(gD(x, z), -0.9), f = rr(0.9, 1.1), k = rr(0.8, 1.15), b = beds[(rng() * 2) | 0], q = qYaw(rng() * TAU); if (nearLift(s, n, 1.2)) continue; putAny(b, x, y + 0.1, z, k, q, rgb(0.44 * f, 0.56 * f, 0.28 * f, 0.5)); } }
    // the palms: a grove between the houses and the desert, a few among them
    { const P = []; for (let i = 0; i < 4000 && P.length < 86; i++) { const s = mix(-165, 200, rng()), n = 104 - 88 * (1 - sqrt(rng())) - (rng() < 0.2 ? 14 : 0), k = rng(), t = rng(), c = rng(); if (n < 14 || hypot(s - V.well[0], n - V.well[1]) < 14.5 || (s > -48 && s < 62 && n < 52)) continue; if (n < 52 && k > 0.35) continue; const [x, z] = vilaXZ(s, n); if (P.some((p) => hypot(p[0] - s, p[1] - n) < 7) || VHOUSES.some((H) => vilaIn(H, s, n) < 2.6) || VPLOTS.some((p) => offRect(s, n, p[0] - 9, p[0] + 9, 50, 72) < 3) || onHallWay(x, z) < HALLW_HW + 2.2) continue; P.push([s, n]);
      const v = c < 0.5 ? 0 : 1, m = tintOf('cypress', v), w = rr(0.88, 1.16); if (nearLift(s, n, 3)) continue; putAny(trees.cypress[v], x, gH0(x, z) - 0.1, z, mix(0.82, 1.18, t), qYaw(k * 40), m, w); }
      const st = [[30, 64], [88, 28], [92, 53], [-50, 51.5], [-107, 36], [128, 46]]; for (const [s, n] of st) { const [x, z] = vilaXZ(s, n); putAny(shrubs[3], x, gH0(x, z) - 0.1, z, rr(1.1, 1.7), qYaw(rng() * TAU), tintOf('shrub', 4), rr(0.8, 1.1)); } }
    rng = keep; }
  // the great sphinx: winged, 75 m long and 29 m high, lying on a granite slab on the level floor of its hollow; solid (its far mesh is close enough)
  { const [x, z] = SPHINX, y = gH(x, z), a = atan2(z, -x), L = [meshWingedSphinx(0), meshWingedSphinx(1)], S = meshSphinxSlab(); put(type(L, K.SOLID, 420, 1e9, 1e9), x, y + SLAB_H, z, 3.4, qYaw(a)); put(type([S], K.SOLID), x, y, z, 1, qYaw(a)); hard.sphinx = [[L[1], x, y + SLAB_H, z, a, 3.4], [S, x, y, z, a]]; occ.push([x, z, SPHINX[2] + 5]); }
  // fishing boats under sail on the Nile (open water, clear of the shore) and a few in the canals, all on the same tack
  for (let i = 0, n = 0; i < 400 && n < 34; i++) {
    const x = rr(-2600, 2600), z = rr(-400, 2600); if (gH(x, z) > -3 || gH(x + 12, z) > -3 || gH(x - 12, z) > -3 || hypot(x, z) < 500) continue;
    const s = rr(0.9, 1.1); boat('sail', x, 0.02, z, 0.35 + rr(-0.25, 0.25), s, false); rng(); n++;
  }
  const CB = []; for (const [R0, R1] of [[RB.civ, RB.mid], [RB.gar, RB.out]]) for (let k = 0; k < 4; k++) { const t = rr(0, TAU); if (spokeLat(cos(t) * 300, sin(t) * 300) < 30) continue; const r = (R0(t) + R1(t)) / 2; rng(); const x = r * cos(t), z = r * sin(t); if (CB.some((q) => hypot(q[0] - x, q[1] - z) < 16)) continue; CB.push([x, z]); boat('skiff', x, WATER + 0.02, z, -t - PI / 2, 0.85); }
  if (AUTO) console.log(`villas ${nVilla} · trees ${nTree} (${nCut} left out for room)`);
}
