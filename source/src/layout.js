// world layout: shared by the meshes, the planting and the shaders
// metres, +Y up, city centre at the origin, +Z south (harbour), -Z north (mountains); x = r cos t, z = r sin t
const WATER = 6.5, LAND = 10, POD_Y = 40, TIP_Y = 145;
const PULSE = 12; // seconds between beats of the city's energy pulse
const SEA_GROW = 1.034; // each sea ring this much wider than the last (meshSea, and the swell's fade in the shader)
const SUN = vnorm([-0.91, 0.171, -0.33]); // towards the sun: 10 degrees up, west-north-west (golden hour)
const SPOKES = [0, 1, 2, 3, 4, 5].map((k) => PI / 2 + k * PI / 3); // south first
const TOWERS = [0, 1, 2, 3, 4, 5].map((k) => k * PI / 3); // east first
const TOWER_R = 190, SPOKE_W = 7; // tower distance from centre; half width of a spoke
const PT = [[58, 40], [70.5, 30], [85, 20]]; // podium tiers: outer radius, top height
const angd = (a, b) => { let d = (a - b) % TAU; if (d > PI) d -= TAU; if (d < -PI) d += TAU; return d; };
const bump = (x) => (abs(x) < 1 ? cos(x * PI / 2) ** 2 : 0);
// mountains: an arc from north-north-west to east-north-east; the west stays open sea so no ridge hides the low sun
const northOf = (x, z) => { const az = atan2(x, -z) / DEG; return sstep(-52, -30, az) * (1 - sstep(62, 88, az)); };
// every ring radius wobbles by a few percent
const wob = (t) => 0.036 * sin(2 * t + 0.7) + 0.024 * sin(3 * t + 2.1) + 0.013 * sin(5 * t + 4.0) + 0.006 * sin(11 * t + 1.3);
// each tower on an island in a round bay of the middle canal; the east bay is a wide lagoon
const bays = (t) => { let b = 0; for (let k = 0; k < 6; k++) b = max(b, (k ? 46 + 5 * sin(k * 2.4) : 66) * bump(angd(t, TOWERS[k]) / ((k ? 10.5 : 17) * DEG)) ** (k ? 0.8 : 0.6)); return b; };
// garden channel through the garden quarter, opening into a basin on the south spoke
const chw = (t) => 9 + 3 * sin(7 * t + 1) + 2 * sin(13 * t + 2) + 25 * bump(angd(t, PI / 2) / (10 * DEG));
// ring boundaries, centre outwards
const RB = {
  moat: (t) => 125 * (1 + 0.5 * wob(t)), // moat | civic ring
  civ: (t) => 215 * (1 + wob(t)) - bays(t), // civic ring | middle canal
  mid: (t) => 250 * (1 + wob(t)) + 40 * bump(angd(t, 12 * DEG) / (21 * DEG)), // middle canal | garden quarter
  chi: (t) => 311 * (1 + 1.2 * wob(t)) - chw(t) / 2, // garden quarter | channel
  cho: (t) => 311 * (1 + 1.2 * wob(t)) + chw(t) / 2,
  gar: (t) => 380 * (1 + wob(t)) - 5 * sin(4 * t + 1), // garden quarter | outer canal
  out: (t) => 415 * (1 + wob(t)) + 7 * sin(3 * t + 2.5) + 5, // outer canal | outer shelf
};
// 0 podium, 1 moat, 2 civic ring, 3 middle canal, 4 garden (inner), 5 channel, 6 garden (outer), 7 outer canal, 8 beyond
const zoneOf = (x, z) => { const r = hypot(x, z), t = atan2(z, x); return r < 85 ? 0 : r < RB.moat(t) ? 1 : r < RB.civ(t) ? 2 : r < RB.mid(t) ? 3 : r < RB.chi(t) ? 4 : r < RB.cho(t) ? 5 : r < RB.gar(t) ? 6 : r < RB.out(t) ? 7 : 8; };
// distance to the nearest spoke's centre line
// the quarter east of the city that a sandstorm buried: its outline (nothing grows there; its ways lie under sand)
const STORM = [[559, -530], [634, -469], [692, -340], [730, -304], [783, -155], [650, 53], [620, 146], [587, 187], [526, 218], [477, 209], [447, 147], [449, 106], [467, 32], [468, -57], [442, -187], [390, -249], [256, -327], [235, -364], [232, -421], [247, -451], [281, -467], [370, -453], [402, -489], [490, -510], [534, -557]], inStorm = (x, z, m = 0) => x > 215 && x < 800 && z > -575 && z < 235 && polyDist(STORM, x, z) < m;
const spokeLat = (x, z) => { const r = hypot(x, z), t = atan2(z, x); let d = 1e9; for (const s of SPOKES) { const a = angd(t, s); if (abs(a) < PI / 2) d = min(d, abs(r * sin(a))); } return d; };
// distance to the nearest water edge in the city (negative on water)
const edgeDist = (x, z) => {
  const r = hypot(x, z), t = atan2(z, x);
  return min(RB.civ(t) - r, r - RB.moat(t)) > 0 ? min(RB.civ(t) - r, r - RB.moat(t))
    : min(RB.chi(t) - r, r - RB.mid(t)) > 0 ? min(RB.chi(t) - r, r - RB.mid(t))
      : min(RB.gar(t) - r, r - RB.cho(t)) > 0 ? min(RB.gar(t) - r, r - RB.cho(t)) : r > RB.out(t) ? r - RB.out(t) : -1;
};

// sand dunes: transverse ridges across the north-north-west wind with steep slip faces downwind (south-south-east),
// wandering and breaking into crescents, with smaller dunes riding on them. Metres above the plain.
const dunes = (x, z) => {
  const u = x * 0.36 + z * 0.93, v = -x * 0.93 + z * 0.36;
  const w = (fbm(x / 420 + 11, z / 420 + 4, 3) - 0.5) * 300 + (fbm(x / 140 + 2, z / 140 + 9, 2) - 0.5) * 50;
  const s = (u + w) / 190, f = s - floor(s), k = floor(s);
  const ridge = f < 0.8 ? sstep(0, 0.8, f) : 1 - sstep(0.8, 1, f);
  const seg = sstep(0.3, 0.62, fbm(v / 260 + k * 3.1, k * 1.7 + 0.5, 2)), amp = 7 + 24 * fbm(x / 900 + 1, z / 900 + 7, 2);
  const s2 = (u * 1.1 + v * 0.25 + w * 0.4) / 47, f2 = s2 - floor(s2), small = f2 < 0.75 ? sstep(0, 0.75, f2) : 1 - sstep(0.75, 1, f2);
  return ridge * amp * (0.35 + 0.65 * seg) + small * 2.2 * fbm(x / 120 + 4, z / 120 + 2, 2);
};
// pyramids on the desert plateau north-west of the city, below the cliffs: x, z, half base, height
const PYRAMIDS = [[-430, -1520, 115, 146], [-780, -1420, 103, 136], [-1010, -1250, 54, 66]];
const SPHINX = [-250, -1320, 52, 53]; // the great sphinx: x, z, radius of its hollow, height of the hollow's level floor
const pyrBase = (P) => P[4] ?? (P[4] = landRaw(P[0], P[1]) + 1);
// the Nile's far (southern) bank: z of its waterline at x
const FAR_BANK = (x) => 1850 + 220 * sin(x / 950 + 1) + 100 * sin(x / 380 + 2.2);
// and its near (northern) bank beyond the city's shore, east and west: z of the waterline at x
const NEAR_BANK = (x) => 380 + 160 * sin(x / 820 + 2) + 70 * sin(x / 310 + 0.6);
// the pyramid complex across the Nile (after KitBash3D BldgLgPyramid_A, scaled ~2.4x), on the city's axis x = 0 and
// facing it: a quay at the waterline, a colonnaded avenue, a freestanding gate (after the Euergetes gate at Karnak), a
// pylon temple, an enclosure wall with corner obelisks and the pyramid. z of each part (+z is away from the city).
const FARPYR = (() => {
  const zb = FAR_BANK(0), y = 5;
  return { zb, y, quay: zb - 14, aveA: zb + 24, aveB: zb + 260, gate: zb + 268, temple: zb + 352, wallN: zb + 400, pyr: zb + 525, wallS: zb + 650, wallX: 125, B: 108, H: 100 };
})();
// terrain beyond the outer canal
// coast about 900 m out, with capes and coves; the harbour is a bay cut into the south side
const ORACLE = { x: -790, y: 14, z: 210, hx: 45, hz: 36 }; // the oracle's house, behind the west quay: its middle, its floor, half its level plot; its front looks north, to the quay's way
const ORC_TREE = [-32.6, -4]; // the foot of its dead tree, from the house's middle
const offOracle = (x, z) => hypot(max(0, abs(x - ORACLE.x) - ORACLE.hx), max(0, abs(z - ORACLE.z) - ORACLE.hz)); // metres out from that plot
let plotted = true; // (false: the land before it)
// (whether something planted would stand in its yard, the bastion's own garden and the way's border apart)
const inOracle = (x, z) => z > 151 && (x - WQ[0]) ** 2 + (z - WQ[1]) ** 2 > 900 && ((abs(x - ORACLE.x) < 45 && abs(z - ORACLE.z + 7.25) < 44.25 /* (and the strip before it, the way's palms there too) */) || hypot(x + 814, z - 174) < 14);
// the drinking hall north of the south-west avenue, west of the canal: placed by r, out along the avenue's middle line, and p, off it to the north
// (its mesh's x and z from HALL.r, HALL.p; its front to the avenue); its level plot, eased into the land by so much on each side
const HALLP = { r: 452.4, p: 46, y: 11, yaw: -PI * 5 / 6, plot: [414, 491, 13, 102], ease: [10, 43, 7, 14] };
const hallXZ = (r, p) => [r * cos(PI * 5 / 6) - p * 0.5, r * 0.5 + p * cos(PI * 5 / 6)], hallRP = (x, z) => [x * cos(PI * 5 / 6) + z * 0.5, -x * 0.5 + z * cos(PI * 5 / 6)];
const offPlot = (P, x, z) => { const [r, p] = hallRP(x, z), [a, b, c, d] = P.plot, e = P.ease; return hypot(max(0, (a - r) / e[0], (r - b) / e[1]), max(0, (c - p) / e[2], (p - d) / e[3])); }, offHall = (x, z) => offPlot(HALLP, x, z); // (0 on it, 1 where the land is as it was)
// the fruit dealer's house over the lane from it (its mesh's x = p0 - p, z = r - r0)
const FRUITP = { r: 579, p: 50, y: 13.6, yaw: -PI / 3, plot: [556, 606, 9, 99], ease: [4, 14, 3.5, 10] }, offFruit = (x, z) => offPlot(FRUITP, x, z);
// the metal worker's house north of the hall, its street side to the lane (its mesh's x = p - p0, z = r0 - r)
const SMITHP = { r: 517, p: 128, y: 13.1, yaw: PI * 2 / 3, plot: [501, 533.5, 104, 157.5], ease: [8, 5, 8, 8] }, offSmith = (x, z) => offPlot(SMITHP, x, z);
// the tool maker's workshop by the north-west canal, across the avenue from the drinking hall: placed by u, metres towards the avenue, and w, towards the canal, which its porch faces
// (its mesh's x = -5 - u, z = 22 - w); its level floor, eased into the land; the walk to its tower climbs evenly from the lane
const TOOLP = { u: -5, w: 22, y: 10.9, yaw: -PI / 2 - 17 * DEG }, toolXZ = (u, w) => [-492 + u * sin(17 * DEG) + w * cos(17 * DEG), -179 - u * cos(17 * DEG) + w * sin(17 * DEG)], toolUW = (x, z) => [(x + 492) * sin(17 * DEG) - (z + 179) * cos(17 * DEG), (x + 492) * cos(17 * DEG) + (z + 179) * sin(17 * DEG)];
const offToolPlot = (x, z) => { const [u, w] = toolUW(x, z); return hypot(max(0, (-41 - u) / 12, (u - 28) / 15), max(0, (2 - w) / 9, (w - 46) / 16)); }, toolClimb = (x, z) => { const [u, w] = toolUW(x, z); if (u < -9 || u > 26 || w > 4 || w < -72) return null; const n = wayNear(hallWays()[12], x, z); return n && [n[0], mix(11.2, 13.5, sstep(0, 1, (-w - 6) / 52) * 0.4 + clamp((-w - 6) / 52, 0, 1) * 0.6)]; };
const offTool = (x, z) => { const e = offToolPlot(x, z), c = toolClimb(x, z); return c ? min(e, c[0] / 11) : e; };
// the textile artisan's house between the eastern lane and the river: placed by u, metres along the lane (east, to its bridge), and w, from the lane's middle towards the river
// (its mesh's x = w - 38, z = 7 - u); its level floor cut into the slope, the walk down to it from the lane and on to the washing place, whose landing is WASHP (a along the bank, b out over the water)
const LOOMP = { u: 7, w: 38, y: 19.65, yaw: -PI / 2 - 14 * DEG }, loomXZ = (u, w) => [193 + u * cos(14 * DEG) - w * sin(14 * DEG), -678.8 + u * sin(14 * DEG) + w * cos(14 * DEG)], loomUW = (x, z) => [(x - 193) * cos(14 * DEG) + (z + 678.8) * sin(14 * DEG), (z + 678.8) * cos(14 * DEG) - (x - 193) * sin(14 * DEG)];
const WASHP = { x: 197.8, z: -558, y: 14.9, yaw: 24.9 * DEG }, washAB = (x, z) => [(x - WASHP.x) * cos(WASHP.yaw) - (z - WASHP.z) * sin(WASHP.yaw), (x - WASHP.x) * sin(WASHP.yaw) + (z - WASHP.z) * cos(WASHP.yaw)], offWash = (x, z) => { const [a, b] = washAB(x, z); return hypot(max(0, abs(a) - 8.2), max(0, -9.2 - b, b - 4)); };
const offLoomPlot = (x, z) => { const [u, w] = loomUW(x, z); return hypot(max(0, (-14 - u) / 9, (u - 29) / 12), max(0, (19 - w) / 9, (w - 61) / 20)); };
let loomS = 0; const loomClimb = (x, z) => { const [u, w] = loomUW(x, z); if (u < -46 || u > 48 || w < 6 || w > 120) return null; const W = hallWays()[13], n = wayNear(W, x, z); loomS ||= wayNear(W, ...loomXZ(32, 56))[1]; return n && [n[0], n[1] < loomS ? mix(23.35, LOOMP.y, clamp((n[1] - 8) / 28, 0, 1)) : mix(LOOMP.y, WASHP.y, clamp((n[1] - loomS) / (W.len - loomS), 0, 1))]; };
const offLoom = (x, z) => { if (x < 120 || x > 270 || z < -700 || z > -530) return 99; const c = loomClimb(x, z); return min(offLoomPlot(x, z), c ? c[0] / 9 : 99, offWash(x, z) / 5); };
const loomLand = (x, z, h) => { if (x < 120 || x > 270 || z < -700 || z > -530) return h; const [, w] = loomUW(x, z), h0 = h, e = offLoomPlot(x, z), c = loomClimb(x, z), o = offWash(x, z); if (e < 1) h = mix(LOOMP.y, h, sstep(0, 1, e)); if (c) h = mix(c[1], h, sstep(2.9, 4 + max(4, 3 * abs(c[1] - h)), c[0])); h = mix(h0, h, sstep(7.2, 11, w)); if (o < 6) { const b = washAB(x, z)[1]; h = mix(WASHP.y - (LV > 1 ? 0.15 : 0.4) - max(0, b + 2.2) * 0.47, h, sstep(LV > 1 ? 2 : 0, 6, o)); } return h; };
// the musician's house west of the royal avenue (its mesh's x to the south, z to the west); its level floor, cut into the slope on the north and banked to the south; below it the stage (MUSES: the middle of its floor), the ground before the seats, the slope under them; the level bed of the reed pool (MUSEW)
const MUSEP = { x: -62, z: -655, y: 24 }, MUSES = { x: -50, z: -591, y: 16.2 }, MUSEW = { x: -79.7, z: -581.5, y: 14.6 }, nearMuse = (x, z) => x > -125 && x < 0 && z > -705 && z < -535;
const museLand = (x, z, h) => { if (!nearMuse(x, z)) return h;
  const e = hypot(max(0, (-103 - x) / 10, (x + 17) / 7), max(0, (-682 - z) / 8, (z + 624.4) / 8)), r = hypot(x - MUSES.x, z - MUSES.z), w = hypot(x - MUSEW.x, z - MUSEW.z);
  if (r < 40) h = min(h, mix(MUSES.y - 0.42 - 0.9 * sstep(0, 3, MUSES.z - z - abs(x - MUSES.x) * 0.268) * sstep(26, 23, r) + max(0, r - 9.8) * 0.65 / 2.4, h, sstep(30, 38, r)) + 99 * sstep(4, 10, z - MUSES.z)); // (under the seats)
  if (r < 21) h = mix(MUSES.y, h, max(sstep(11.5, 21, r), z < MUSES.z - 4 ? sstep(10.2, 13, r) : 0));
  if (w < 21) h = mix(MUSEW.y, h, sstep(12, 21, w));
  if (e < 1) h = mix(MUSEP.y, h, sstep(0, 1, e)); const k = abs(x - MUSES.x); if (k < 9 && z > -623.1 && z < -600) h = min(h, mix(MUSEP.y - 0.05 - (z + 623.1) * 0.602, h, sstep(4.5, 9, k)) + 9 * sstep(-616, -608, z)); if (LV > 1 && z > -616 && z < -606) h -= 2.4 * sstep(17, 11, k); return h; }; // (last: under the stairs; Low, its cells twice as long, dips under the rows)
// the fishing village on the Nile's north bank, between the city and the pyramids: placed by s, along the shore (to the south-east), and n, inland. Its dock's yard (VDOCK: that
// mesh's origin, turned half round), the six houses' (meshFisher; s, n of the middle, turn; the level of its yard), the round square, the plots; its ways: to the city, to the pyramids' river harbour, to the dock's yard
const VILA = { x: -895, z: -790, yaw: atan2(0.8, -0.6), well: [78, 42], R: 9.6 }, VDOCK = { x: -897, z: -788.5 }, vilaXZ = (s, n) => [VILA.x + 0.6 * s + 0.8 * n, VILA.z + 0.8 * s - 0.6 * n], vilaSN = (x, z) => [0.6 * (x - VILA.x) + 0.8 * (z - VILA.z), 0.8 * (x - VILA.x) - 0.6 * (z - VILA.z)];
const VHOUSES = [[45, 74.5, 0.12, 4.95], [75, 75.5, -0.04, 5.55], [104, 65.5, -0.2], [107, 21.5, 0.15], [-69, 23.5, -0.1], [-93, 51.5, 0.1]], VPLOTS = [[148, 60, 6], [166, 60, 1], [-126, 60, 6], [-144, 60, 6]], VPLOT_Y = [9.2, 7.6], VLIFTS = [136, -114], nearLift = (s, n, m) => n > -18 && n < 74 && VLIFTS.some((c) => abs(s - c) < (n < 24 ? 5 : 1) + m); // (plots: s, n, the crop; lifts: the s of the shadufs and the aqueduct that water each pair)
const nearVila = (x, z) => { if (x < -1060 || x > -650 || z < -1000 || z > -590) return false; const [s, n] = vilaSN(x, z); return s > -185 && s < 215 && n > -45 && n < 128; };
// the rising ground of the village: level by the dock, then a gentle slope
const vilaRise = (s, n) => 3.02 + 0.075 * max(0, n - mix(22, 54, sstep(105, 35, abs(s - 8)))), vilaYard = ([s, n, , y]) => y || vilaRise(s, n), offRect = (u, v, a, b, c, d) => hypot(max(0, a - u, u - b), max(0, c - v, v - d));
const vilaIn = ([S, N, a], s, n) => { const u = s - S, v = n - N, c = cos(a), d = sin(a); return offRect(-(u * c + v * d), v * c - u * d, -16.2, 10.8, -11, 8); }; // metres out of a house's yard
const vilaLand = (x, z, h) => { if (!nearVila(x, z)) return h; const [s, n] = vilaSN(x, z), low = LV > 1 ? 3 : 0;
  const B = vilaRise(s, n), e = hypot(max(0, -106 - s, s - 126) / 28, max(0, n - 86) / 34), d = abs(h - B), m = min(h, B) - max(0, 0.6 - d) ** 2 / 2.4; if (e < 1) h = mix(m, h, sstep(0, 1, e));
  const w = sstep(18, 0, max(-32 - s, s - 44)); if (w && n < 60) h = mix(h, max(h, 3.02 - 0.5 * max(0, 0.5 - n)), w); // (the dock's yard, down to the river's edge)
  { let a = 0, sy = 0, sw = 0; for (const H of VHOUSES) { const e = vilaIn(H, s, n), q = sstep(14, 5.5, e), g = q * q / (e * e + 0.05); if (!q) continue; a = max(a, q); sy += g * vilaYard(H); sw += g; } if (a) h = mix(h, sy / sw, a); }
  { const e = hypot(s - VILA.well[0], n - VILA.well[1]) - VILA.R - 2 - 2 * low; if (e < 9) h = mix(vilaYard(VILA.well), h, sstep(0, 9, e)); }
  for (const [i, c] of [157, -135].entries()) { const o = 7 + 2 * low, e = offRect(s, n, c - 18.6 - (i ? o : 0), c + 18.6 + (i ? 0 : o), 50, 77 + low); if (e < 10 + low) h = mix(VPLOT_Y[i], h, sstep(low, 10 + low, e)); }
  return h; };
// its way's last stretch up to the end of the river harbour's quay: square to its edge (VQUAY: the point on it, s and n, and the way out from it) and flush with the deck; the land's coarse squares
// keep that height on beneath the deck, so none dips before it
const VQUAY = [-193.01, 20.75, 0.9942, -0.1075];
const vilaRamp = (x, z, h) => { if (x < -1010 || x > -925 || z < -970 || z > -880) return h; const [s, n] = vilaSN(x, z), low = LV > 1, a = s - VQUAY[0], b = n - VQUAY[1], u = a * VQUAY[2] + b * VQUAY[3], c = b * VQUAY[2] - a * VQUAY[3] - 0.0017 * max(0, u) ** 2, l = abs(c) /* (c under 0: the river's side) */, y = HARB.ry - 0.015; if (u > 36 || u < -22) return h; return mix(h, y, sstep(36, 8, u) * sstep(-22, -14, u) * (u < 0 ? (c < 0 ? sstep(low ? 7.6 : 7.2, low ? 6.6 : 5, l) : sstep(9, 6, l)) : sstep((low ? 7.5 : 3.6) + max(5, 2.6 * abs(h - y)), low ? 8.5 : mix(6.2, 3.6, sstep(6, 22, u)), l))); };
const vilaWays = () => [[[87.9, 42], [106, 42], [140, 37], [180, 36], [215, 42], [250, 54], [290, 67], [330, 80], [370, 95], [413, 113]], [[70.5, 48.4], [50, 56], [14, 60], [-30, 52], [-70, 38], [-112, 27], [-145, 22.4], [-166, 19.2], [-179, 19.24], [-186, 19.99], [-193.01, 20.75]], [[68.1, 41.2], [56, 40.6], [46, 40.4], [36, 39.4], [26.5, 36.4]]].map((L) => wayOf(curveOf(L.map((q) => vilaXZ(...q)), 12), [0, 0], [0, 0]));
// (nothing planted by the land among the houses, in the plots, on the quays and the ways)
const inVila = (x, z) => { if (x > -1100 && x < -540 && z > -1010 && z < -500 && onHallWay(x, z) < HALLW_HW + 1.6) return true; if (!nearVila(x, z)) return false; const [s, n] = vilaSN(x, z); return (s > -112 && s < 130 && n > -2 && n < 86) || (s > -60 && s < 60 && n > -45 && n < 60) || offRect(s, n, 137, 177, 49, 73) < 1 || offRect(s, n, -156, -114, 49, 73) < 1 || nearLift(s, n, 3); };
// the oasis of the caravans, on the desert plateau north of the lane to the pyramids: the spring's pond (its middle, the water's level), the lodging house (meshInn's origin), the well's square,
// the camp round its fire, the terrace of plots with the shaduf at its foot; its ways: the lane to the well, the well to the camp and to the inn's gate, the camp to the lane
const OASIS = { x: -322, z: -740, y: 34.35 }, OINN = { x: -262, z: -738, y: 35.6 }, OWELL = { x: -318, z: -709, y: 34.9, R: 8.4 }, OCAMP = { x: -380, z: -718, y: 35.05 }, OPLOT = { x: [-332.6, -314, -295.4], z: -776.5, y: 35.5 }, OSHAD = { x: -308, z: -753.3 };
const nearOasis = (x, z) => x > -442 && x < -205 && z > -815 && z < -668;
// metres out of the pond's edge (under 0: in it)
const pondR = (a) => 1 / hypot(cos(a) / 27, sin(a) / 13.6) * (1 + 0.05 * sin(3 * a + 0.6) + 0.045 * sin(5 * a + 2.1)), offPond = (x, z) => hypot(x - OASIS.x, z - OASIS.z) - pondR(atan2(z - OASIS.z, x - OASIS.x));
let oasisFine = false; const oasisLand = (x, z, h) => { if (!nearOasis(x, z)) return h; const w = wayNear(eastWays()[7], x, z), free = w ? sstep(9, 21, w[0]) : 1; if (!free) return h; const was = h, low = LV > 1 ? 5 : 0, d = offPond(x, z);
  const flat = (y, e, m, k) => { if (e < k) h = mix(y, h, sstep(m + low, k + low, e)); };
  flat(35, d, 7, 27); flat(OCAMP.y, hypot((x - OCAMP.x) / 1.04, z - OCAMP.z), 28, 46); flat(OPLOT.y, offRect(x, z, -342.5, -285.5, -786, -765), 5, 24); flat(OINN.y, offRect(x, z, -281, -244, -753, -719), 5, 21); flat(OWELL.y, hypot(x - OWELL.x, z - OWELL.z), OWELL.R + 4, OWELL.R + 14);
  { const e = offRect(x, z, OSHAD.x - 7, OSHAD.x + 6, OSHAD.z - 14, OSHAD.z + 0.4); if (e < 7) h = mix(OPLOT.y, h, sstep(0.6, 7, e)); }
  h = mix(was, h, free);
  // (the pond's own fine bank, meshOasisBank, lies over the land's coarse squares: these only drop to the bed)
  if (d < 6) { const y = OASIS.y; h = oasisFine ? (d > 0 ? mix(y, h, sstep(0, 1, d / 4.2)) : y - 0.16 * min(-d, 3) - 1.5 * sstep(1.5, 9, -d)) : d < 1.4 ? y - 3.6 : mix(y - 0.1, h, sstep(0, 1, d / 4.2)); }
  return h; };
// the pond's fish, in sevens: how big (0 the biggest), where from its middle, how far they swim each way, how deep, their turn
const OASIS_FISH = [[0, -6, -1, 8, 5, 0.9, 0], [0, 9, 1, 8, 5, 1.2, PI], [1, 2, 3.6, 7, 4.5, 0.5, 0], [1, -14, 1, 6, 6, 0.45, PI], [1, 15.5, -1, 5.5, 5, 0.42, 0], [1, 0, -4.4, 7, 4, 0.6, PI], [2, 5, 8.6, 5, 1.8, 0.24, 0], [2, -9, 8, 5, 1.8, 0.24, PI], [2, -18.5, -1, 3, 4, 0.26, 0]];
const oasisY = (x, z) => { oasisFine = true; const h = terrainH(x, z); oasisFine = false; return h; };
const oasisWays = () => [[[-318, -692.6], [-318, -696], [-318, -700.4]], [[-326.8, -709.2], [-338, -709.6], [-351, -712], [-363, -715.6]], [[-309.6, -711], [-301, -714], [-293, -722.5], [-287.5, -733], [-281, -738]], [[-380.6, -704], [-381.4, -694], [-383.2, -676.4]]].map((L) => wayOf(curveOf(L, 10), [0, 0], [0, 0]));
// (nothing planted by the land in the pond, the plots, the houses' and the tents' yards, on its ways)
const inOasis = (x, z) => nearOasis(x, z) && (offPond(x, z) < 3 || offRect(x, z, -282, -242, -755, -717) < 2 || hypot(x - OWELL.x, z - OWELL.z) < 11 || hypot(x - OCAMP.x, z - OCAMP.z) < 27 || offRect(x, z, -406, -384, -700, -684) < 1 || offRect(x, z, -343, -285, -787, -755) < 2 || onHallWay(x, z) < HALLW_HW + 1.6);
// the irrigated fields on the city's outer canal, north-west, placed by a, the angle in degrees, and d, metres out from the canal's edge: seven ditches run down between them (CAMPO.F, their a) from the main one (d m) to the one that takes
// what is left over (d o; its water's level oy) and gives it back to the canal under the quay (CAMPO.out); the shadufs with their aqueduct at a `lift`, the harvest yard's middle; the fields [a, a, d, d, what grows: as meshCrop's, 4 pomegranates, 8 the kitchen garden]
const CAMPO = { F: [218.4, 222.4, 226.4, 237.2, 241.4, 245.6, 249.8], m: 94.1, my: 11.7, o: 20, oy: 10.3, out: [219.6, 242.5], lift: 231, walk: 228.4, mid: 58, side: 232.6, yard: { a: 234.6, d: 76.4, y: 10.97 }, top: 18.25 /* (the lane's height where the walk leaves it) */ };
const CFIELDS = [[0, 1, 1, 6], [0, 1, 0, 1], [1, 2, 1, 3], [1, 2, 0, 7], [3, 4, 1, 6], [3, 4, 0, 5], [4, 5, 1, 1], [4, 5, 0, 3], [5, 6, 1, 4], [5, 6, 0, 7]].map(([i, j, up, k]) => [CAMPO.F[i] + 0.36, CAMPO.F[j] - 0.36, up ? 62.6 : 28, up ? 90.2 : 53.6, k]).concat([[232.98, 236.84, 28, 50.4, 8]]);
const campoXZ = (a, d) => { const t = a * DEG - TAU, r = RB.out(t) + d; return [r * cos(t), r * sin(t)]; }, campoAD = (x, z) => { const t = atan2(z, x); return [t / DEG + 360, hypot(x, z) - RB.out(t)]; };
const campoBox = (x, z) => x > -485 && x < -110 && z > -560 && z < -235, nearCampo = (x, z) => { if (!campoBox(x, z)) return false; const [a, d] = campoAD(x, z); return a > 216 && a < 252.6 && d > 5.1 && d < 131; };
// the ground's gentle fall to the canal; level under the yard; the walk's ramp up the dune's foot to the lane
const campoRise = (d) => (d < 20 ? 10 + d * 0.005 : d < 65 ? 10.1 + (d - 20) * 0.0155 : 10.8 + (d - 65) * 0.016);
const campoYard = (a, d) => { const { yard: Y } = CAMPO, t = (a - Y.a) * DEG, r = 442 + d; return [-r * sin(t), r * cos(t) - 442 - Y.d]; }; // (in the yard's own frame, meshYard's x and z)
const campoLand = (x, z, h) => { if (!nearCampo(x, z)) return h; const [a, d] = campoAD(x, z), low = LV > 1 ? 3 : 0;
  h = mix(h, campoRise(d), sstep(216.6, 217.9, a) * sstep(252, 250.6, a) * sstep(6, 12, d) * sstep(114, 98, d));
  { const [u, v] = campoYard(a, d), e = offRect(u, v, -18, 18, -15.2, 15.2); if (e < 9) h = mix(CAMPO.yard.y - 0.02, h, sstep(1 + low, 8 + low, e)); }
  if (d > 94 && a < 231) { const w = wayNear(campoWays()[0], x, z), l = wayNear(eastWays()[19], x, z); if (w && w[0] < 12) h = mix(h, mix(CAMPO.top, campoRise(97), clamp((w[1] - 2) / 50, 0, 1)), sstep(9 + low, 3.6 + low, w[0]) * sstep(98, 104, d) * (l ? sstep(5, 7.5, l[0]) : 1)); }
  return h; };
// its walks: from the lane down to the quay; through the middle of the fields and back to the quay; to the yard's gate
let CWAYS = null; const campoWays = () => (CWAYS ||= [[[222, 124.6], [222.6, 118.5], [224.4, 109.5], [226.6, 104.6], [228, 101], [228.4, 97], [228.4, 88], [228.4, 74], [228.4, 58], [228.4, 40], [228.4, 20], [228.4, 5.1]], [[228.4, 58], ...[229.4, 231, 233, 235, 237.2, 239.4, 241.4, 243.5, 245.6, 247.8, 249.8, 250.3].map((a) => [a, 58]), [250.85, 56.4], [251.05, 52.5], [251.05, 46], [251.05, 30], [251.05, 5.1]], [[234.25, 58], [234.25, 60], [234.25, 62.4]]].map((L) => wayOf(curveOf(L.map((q) => campoXZ(...q)), 8), [0, 0], [0, 0])));
// the obelisk quarry in the eastern dunes: its frame (x along the rock's face, z out from it, downhill; y the floor's height), the road the stones are hauled down to the eastern lane
const QUARRYP = { x: 925, z: -335, y: 33.5, yaw: 0.4667 }, QCOS = cos(QUARRYP.yaw), QSIN = sin(QUARRYP.yaw), quarryUV = (x, z) => { const a = x - QUARRYP.x, b = z - QUARRYP.z; return [a * QCOS - b * QSIN, a * QSIN + b * QCOS]; }, quarryXZ = (u, v) => [QUARRYP.x + u * QCOS + v * QSIN, QUARRYP.z - u * QSIN + v * QCOS];
const HAUL_HW = 3.4; let HAULW = null; const haulWay = () => (HAULW ||= wayOf(curveOf([[760.6, -118.6], [768, -120.4], [779, -126.5], [806, -156], [832, -198], [856, -243], [875, -274], quarryXZ(-47.5, 25.4), quarryXZ(-40, 15.8)], 8), [0, 0], [0, 0]));
const quarryBox = (x, z) => x > 740 && x < 1024 && z > -440 && z < -95, offHaul = (x, z) => { const w = quarryBox(x, z) && wayNear(haulWay(), x, z); return w ? w[0] : 99; }, nearQuarry = (x, z) => { if (!quarryBox(x, z)) return false; const [u, v] = quarryUV(x, z); return (u > -80 && u < 96 && v > -80 && v < 84) || offHaul(x, z) < 30; };
const inQuarry = (x, z) => { if (!quarryBox(x, z)) return false; const [u, v] = quarryUV(x, z); return (u > -78 && u < 90 && v > -80 && v < 62) || offHaul(x, z) < HAUL_HW + 3; }; // (nothing planted there by the land)
// the road's heights: the dunes' own, evened out over 50 m; the pit's floor carried under the rock on three sides, the huts' yard below it
let haulY = null, quarryOn = true; const haulTop = (s) => { if (!haulY) { quarryOn = false; const W = haulWay(), n = 40, at = (l) => { let i = 0; while (i + 2 < W.P.length && W.P[i + 1][2] < l) i++; const a = W.P[i], b = W.P[i + 1], t = clamp((l - a[2]) / (b[2] - a[2] || 1), 0, 1); return terrainH(mix(a[0], b[0], t), mix(a[1], b[1], t)); }, Y = Array.from({ length: n + 1 }, (_, i) => at(W.len * i / n)); Y[n] = QUARRYP.y; quarryOn = true; haulY = Y.map((y, i) => { let s = 0, w = 0; const r = min(i, n - i, 4); for (let k = -r; k <= r; k++) { s += Y[i + k] * (5 - abs(k)); w += 5 - abs(k); } return s / w; }); } const u = clamp(s / haulWay().len * 40, 0, 39.999), i = floor(u); return mix(haulY[i], haulY[i + 1], u - i); };
const quarryLand = (x, z, h) => { if (!quarryOn || !nearQuarry(x, z)) return h; const [u, v] = quarryUV(x, z), low = LV > 1 ? 5 : 0, y = QUARRYP.y;
  { const w = wayNear(haulWay(), x, z); if (w && w[0] < 40) { const t = haulTop(w[1]), l = wayAt(x, z); h = mix(h, t, sstep(HAUL_HW + 6 + low + max(5, 3 * abs(t - h)), HAUL_HW + 1.8 + low, w[0]) * (l ? sstep(WAY_HW + 0.4, WAY_HW + 5, l[0]) : 1)); } }
  { const e = offRect(u, v, -2, 55, 35, 56); h = mix(y - 3.52, h, sstep(1 + low, 14 + low, e)); }
  const f = mix(sstep(50, 27 + low, v), sstep(37, 27 + low * 0.7, v), sstep(-16, -4, u)), k = sstep(-61, -37, v) * sstep(-68 - low, -55 - low, u) * sstep(61 + low, 50 + low, u) * f; return mix(h, y - 0.02, k); };
// the fishing quay on the south-east beach: its frame (u along the shore, v out to sea; the meshes' x and z), the yard behind its wall, its keeper's house, the walk down from the eastern lane between the fields and the
// branch to the house's yard; the shadufs' place (their frame turned by half) and the ditch they fill in the wheat: its line along v, its branches' u
const CAISP = { x: 628, z: 436, yaw: -0.178, yard: 2.075, house: [-19, -46], hy: 5.4, shed: [19.5, -18.4], lift: 55, dv: -46, dy: 6.37, du: [51.98, 9.5], br: [42, 24.5], be: -61 }, CCOS = cos(CAISP.yaw), CSIN = sin(CAISP.yaw), caisUV = (x, z) => { const a = x - CAISP.x, b = z - CAISP.z; return [a * CCOS - b * CSIN, a * CSIN + b * CCOS]; }, caisXZ = (u, v) => [CAISP.x + u * CCOS + v * CSIN, CAISP.z - u * CSIN + v * CCOS];
const caisBox = (x, z) => x > 560 && x < 725 && z > 335 && z < 500, nearCais = (x, z) => { if (!caisBox(x, z)) return false; const [u, v] = caisUV(x, z); return u > -56 && u < 70 && v > -88 && v < 52; };
let CSWAYS = null; const caisWays = () => (CSWAYS ||= [[[651.2, 350.5], [649.4, 360], [647, 369.7], [643.3, 380.2], [639.3, 391.4], caisXZ(2.3, -39.8), caisXZ(1.1, -33), caisXZ(0.3, -26), caisXZ(0, -20), caisXZ(0, -13.4)], [caisXZ(2.7, -42.6), caisXZ(-3, -40.2), caisXZ(-8.6, -38.4)]].map((L) => wayOf(curveOf(L, 8), [0, 0], [0, 0])));
const caisTop = (v) => mix(6.02, CAISP.yard, clamp((v + 50) / 24.5, 0, 1)), offCaisDitch = (u, v) => { const C = CAISP; return min(offRect(u, v, C.du[1], C.du[0], C.dv, C.dv), ...C.br.map((b) => offRect(u, v, b, b, C.be, C.dv))); };
const caisLand = (x, z, h) => { if (!nearCais(x, z)) return h; const [u, v] = caisUV(x, z), low = LV > 1 ? 5 : 0, C = CAISP;
  { const e = offRect(u, v, 6, 53, -64, -44); if (e < 6 && v < -40) h = mix(6.1, h, sstep(0, 6, e)); }
  { const e = offRect(u, v, -32.5, 48.5, u < 9 ? (LV > 1 && u < -4 ? -25 : -26.5) : -23.5, abs(u) < 7 ? -9.5 : -13); const w = mix(9 + low, 17, sstep(7, 13, u) * sstep(56, 49, u)); if (e < w) h = mix(C.yard, h, sstep(1 + low * 0.5, w, e)); }
  { const e = offRect(u, v, -37, -6.5, -12.4, 4); if (e < 7 + low && v > -13.4) h = mix(0.95 - 0.16 * (v + 6), h, sstep(low, 7 + low, e)); } // (an even slope of sand under the boats hauled up)
  { const e = offRect(u, v, C.house[0] - 11.4, C.house[0] + 12.4, C.house[1] - 7.6, C.house[1] + 11.6); if (e < 8) h = mix(C.hy, h, sstep(0.5 + low * 0.3, 7.5, e)); }
  if (v < -12.5) { const [A, B] = caisWays(), a = wayNear(A, x, z), b = wayNear(B, x, z); if (b && b[0] < 12) h = mix(h, mix(caisTop(-42.6), C.hy, clamp((b[1] - 2.5) / (B.len - 3), 0, 1)), sstep(8 + low, 3.4 + low, b[0])); if (a && a[0] < 14) h = mix(h, caisTop(v), sstep(9 + (u < 0 && v < -30 ? 0 : low), 3.4 + (u < 0 && v < -30 ? 0 : low), a[0]) * sstep(-57, -49, v)); }
  return h; };
// (nothing planted there by the land; in the ditch's part of the field, its wheat only)
const inCaisField = (u, v) => offRect(u, v, 7, 53, -65, -42) <= 0;
const inCais = (x, z) => { if (!nearCais(x, z)) return false; const [u, v] = caisUV(x, z), C = CAISP; return offRect(u, v, -34, 50, -26.5, 6) <= 0 || offRect(u, v, -47, -30, -18, 0) <= 0 || offRect(u, v, -14, 47, 0, 50) <= 0 || offRect(u, v, C.house[0] - 11.8, C.house[0] + 11.8, C.house[1] - 8, C.house[1] + 11.8) <= 0 || offRect(u, v, 49.6, 60.4, -49, 16) <= 0 || inCaisField(u, v) || offRect(u, v, -32, -6, -36, -26) <= 0 || caisWays().some((W) => { const w = wayNear(W, x, z); return w && w[0] < HALLW_HW + 1.4; }); };
// the east coast: the line of the water (two coves, two points) and where the green ends, both from north to south (z always growing); the land's height behind the beach along z; the foot path from the eastern lane to the shade on the
// southern cove. costaD: metres inland of such a line
const COSTA = { S: [[1078, -76], [1060, -63], [1046, -52], [1035, -40], [1023, -26], [1014, -9], [1019, 8], [1038, 17], [1050, 26], [1046, 37], [1026, 43], [1012, 55], [1009, 70], [1017, 84], [1036, 91], [1044, 101], [1036, 113], [1022, 126], [1014, 140], [1012, 156], [1014, 178]],
  G: [[1012, -178], [1004, -160], [1010, -142], [1003, -126], [1006, -112], [1010, -94], [1003, -76], [1008, -60], [998, -44], [1000, -28], [990, -10], [993, 8], [1006, 20], [1009, 32], [998, 44], [986, 58], [984, 74], [992, 88], [1006, 98], [1004, 112], [994, 128], [992, 150], [1006, 178]],
  Y: [[-80, 6], [-56, 5.9], [-42, 5.5], [-28, 5.1], [-8, 5.6], [14, 6.1], [28, 6.7], [42, 7.4], [70, 7.6], [112, 7.7], [140, 7.5], [180, 7]], hw: 1.35, P: [[771.5, 26.8], [784, 25.6], [800, 24.6], [820, 22.4], [836, 17.4], [850, 11.6], [870, 9], [890, 9], [925, 11], [960, 12.5], [977, 21], [986.5, 36], [993, 51], [995.5, 58]] };
let COSTL = null, CPATH = null, CPY = null, costaPathOn = true; const costaL = (k) => (COSTL ||= { S: curveOf(COSTA.S, 7), G: curveOf(COSTA.G, 7) })[k], costaPath = () => (CPATH ||= wayOf(curveOf(COSTA.P, 8), [0, 0], [0, 0]));
const costaD = (k, x, z) => { const L = costaL(k); let b = 1e9, X = null; for (let i = 0; i + 1 < L.length; i++) { const [ax, az] = L[i], [bx, bz] = L[i + 1], dx = bx - ax, dz = bz - az, t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz), 0, 1), d = (x - ax - dx * t) ** 2 + (z - az - dz * t) ** 2; if (d < b) b = d; if (X === null && z <= bz) X = mix(ax, bx, max(0, (z - az) / (bz - az || 1))); } return sqrt(b) * (x < (X ?? L.at(-1)[0]) ? 1 : -1); };
const costaBox = (x, z) => x > 930 && x < 1130 && z > -178 && z < 178, offCostaPath = (x, z) => { const w = x > 755 && x < 1015 && z > -10 && z < 80 && wayNear(costaPath(), x, z); return w ? w[0] : 99; }, nearCosta = (x, z) => (costaBox(x, z) && costaD('G', x, z) < 24) || offCostaPath(x, z) < 12;
// (nothing planted there by the land: past the green's edge, on the path)
const inCosta = (x, z) => offCostaPath(x, z) < COSTA.hw + 2.1 || (costaBox(x, z) && z > -166 && z < 166 && costaD('G', x, z) < 1.5);
// (metres off the water's line and the path, where the land's squares are cut finer)
const offCosta = (x, z) => min(x > 985 && x < 1090 && z > -82 && z < 172 ? abs(costaD('S', x, z)) + 6 : 99, offCostaPath(x, z) + 6);
const costaTop = (s) => { const n = 60, L = costaPath(); if (!CPY) { costaPathOn = false; const Y = Array.from({ length: n + 1 }, (_, i) => { const l = L.len * i / n; let k = 0; while (k + 2 < L.P.length && L.P[k + 1][2] < l) k++; const a = L.P[k], b = L.P[k + 1], t = clamp((l - a[2]) / (b[2] - a[2] || 1), 0, 1); return terrainH(mix(a[0], b[0], t), mix(a[1], b[1], t)); }); costaPathOn = true; CPY = Y.map((_, i) => { const r = min(i, n - i, 3); let q = 0, w = 0; for (let k = -r; k <= r; k++) { q += Y[i + k] * (4 - abs(k)); w += 4 - abs(k); } return q / w; }); } const u = clamp(s / L.len * n, 0, n - 0.001), i = floor(u); return mix(CPY[i], CPY[i + 1], u - i); };
// the east coast's water: two stairs of shadufs on the shore (lifts: v in LIFTS, from the water's edge o towards to), seven more, one at each step of the land (m: the ditch's end at its tank, d: its heading), and the
// ditches (after: what they begin at; off: the ditch they leave, near the point at; to: the shaduf they feed; sp: spouts let into the crops)
const COSTA_LIFT = [{ v: 4, o: [1025.5, 12.5], to: [911, 27.5] }, { v: 5, o: [1037, -43], to: [975.5, -55] }], BOOST_L = 10.8;
const COSTA_R = { R1: [911, 27.5, -0.9916, 0.1299], R2: [874, 28, -1, 0], R3: [837, 2, -1, 0], R4: [779.5, -40.6, -0.06, -1], R5: [969.3, -60.6, -0.05, -1], R6: [960.3, -108.2, -0.2, -1], R7: [945.6, -134.9, -1, 0.1] };
const COSTA_D = { A: { after: 0, P: [[911, 27.5]], to: 'R1' }, B: { after: 'R1', P: [[894, 28.6], [886, 28], [874, 28]], to: 'R2' }, Bw: { off: 'B', at: [896.2, 28.6], P: [[896.6, 36], [904.2, 44], [899.6, 95.5], [902.5, 98.8], [955, 101]], sp: 1 }, Bn: { off: 'Bw', at: [896.6, 34.8], P: [[907, 35.2], [924, 32], [960, 30]], sp: 1 }, Bm: { off: 'Bw', at: [903, 58], P: [[957, 57]], sp: 1 }, Bs: { off: 'Bw', at: [901, 79], P: [[956, 80]], sp: 1 },
  C: { after: 'R2', P: [[851, 28], [846.5, 24], 'bridge', [846, 5.5], [842, 2], [837, 2]], to: 'R3' }, Cf: { off: 'C', at: [855.5, 28], P: [[854.5, 34], [838, 40], [824, 43], [809.5, 43.4], [806, 47], [806, 60]] }, Ch: { off: 'Cf', at: [820, 43.1], P: [[819.4, 57]] },
  D: { after: 'R3', P: [[800, 1], [783, 0.8], [779.5, -3], [779.5, -40.6]], to: 'R4' }, Dt: { off: 'D', at: [788, 0.9], P: [[784, 11]], sp: 1 }, Da: { off: 'D', at: [779.5, -14], P: [[812, -15.5]], sp: 1 }, Db: { off: 'D', at: [779.5, -29], P: [[818, -30.5]], sp: 1 },
  E: { after: 'R4', P: [[778.2, -62], [777.6, -78]] }, Ea: { off: 'E', at: [778.2, -61], P: [[809, -61]], sp: 1 }, Eb: { off: 'E', at: [777.8, -73.5], P: [[811, -73.5]], sp: 1 },
  G: { after: 1, P: [[971, -56.2], [969.3, -60.6]], to: 'R5' }, H: { after: 'R5', P: [[967.6, -78], [960.3, -108.2]], to: 'R6' }, Ha: { off: 'H', at: [968, -76], P: [[994, -76]], sp: 1 }, Hb: { off: 'H', at: [964.3, -92], P: [[995, -92.5]], sp: 1 }, Hc: { off: 'H', at: [968, -74.2], P: [[930, -71.5]], sp: 1 }, Hd: { off: 'H', at: [964.8, -89.7], P: [[934, -87.5]], sp: 1 },
  I: { after: 'R6', P: [[953.3, -133], [950.6, -141], [948.8, -151]] }, Ia: { off: 'I', at: [956.7, -122], P: [[995, -121]], sp: 1 }, Ib: { off: 'I', at: [951.6, -138], P: [[996, -138.5]], sp: 1 }, J: { off: 'I', at: [953.3, -132.8], P: [[945.6, -134.9]], to: 'R7' },
  K: { after: 'R7', P: [[888.5, -127], [887.6, -124.5], [900.8, -94], [909, -71]], sp: 1 }, Ka: { off: 'K', at: [921, -131.7], P: [[927, -103]], sp: 1 } };
const costaR = (k) => boostAt(COSTA_R[k]);
const costaLift = (i) => { const { v, o, to } = COSTA_LIFT[i], l = hypot(to[0] - o[0], to[1] - o[1]), d = [(to[0] - o[0]) / l, (to[1] - o[1]) / l]; return { v, o, d, end: o.map((q, k) => q + d[k] * LIFTS[v].end), yaw: atan2(d[0], d[1]) }; };
// where the foot path goes over the ditch: the point, and its way there
const costaCross = () => { const W = costaPath(); let k = 1; W.P.forEach((p, i) => { if (abs(p[0] - 846) < abs(W.P[k][0] - 846)) k = i; }); const a = W.P[k - 1], b = W.P[k + 1], l = hypot(b[0] - a[0], b[1] - a[1]); return { p: W.P[k], t: [(b[0] - a[0]) / l, (b[1] - a[1]) / l] }; };
// a net of ditches T (after: what one begins at, a source or a shaduf; off: the ditch it leaves, near the point at; to: the shaduf it feeds; into: the ditch it runs into, near a point; w: half its width). R: the shadufs; start(i), source(i): where
// a source lets its water out, and at what level; bridge: where a walk goes over; box: x, z it lies in; marks: more works to keep clear of
const boostAt = ([x, z, a, b]) => { const l = hypot(a, b), d = [a / l, b / l]; return { m: [x, z], d, o: [x + d[0] * 3.78, z + d[1] * 3.78], out: [x + d[0] * BOOST_L, z + d[1] * BOOST_L], yaw: atan2(a, b) }; };
const ditchNet = ({ T, R, start, source, bridge, box, marks = () => {} }) => {
// the ditches' lines, their corners rounded: [x, z, metres along]
const onLine = (L, q) => { let b = [1e9]; for (let i = 0; i + 1 < L.length; i++) { const [ax, az, as] = L[i], [bx, bz, bs] = L[i + 1], dx = bx - ax, dz = bz - az, t = clamp(((q[0] - ax) * dx + (q[1] - az) * dz) / (dx * dx + dz * dz), 0, 1), x = ax + dx * t, z = az + dz * t, d = hypot(q[0] - x, q[1] - z); if (d < b[0]) b = [d, x, z, mix(as, bs, t), dx, dz]; } return b; };
let WL = null; const lines = () => { if (WL) return WL; const O = {}; for (const [k, D] of Object.entries(T)) { let P = D.P.flatMap((p) => { if (p !== 'bridge') return [p]; const { p: c, t } = bridge(), n = t[0] > 0 ? [-t[1], t[0]] : [t[1], -t[0]]; return [4.8, -4.8].map((u) => [c[0] + n[0] * u, c[1] + n[1] * u]); }), base = null, into = null;
    const side = (o, at, q) => { const b = onLine(O[o].P, at), l = hypot(b[4], b[5]), n = [b[5] / l, -b[4] / l], sd = n[0] * (q[0] - b[1]) + n[1] * (q[1] - b[2]) > 0 ? 1 : -1, e = (O[o].w || 0.5) - 0.5; return [{ k: o, s: b[3], sd }, [0.72 + e, 2.4 + e].map((d) => [b[1] + n[0] * sd * d, b[2] + n[1] * sd * d])]; };
    if (D.off) { const [b, Q] = side(D.off, D.at, P[0]); base = b; P = [...Q, ...P]; }
    else P = [start(D.after), ...P];
    if (D.into) { const [b, Q] = side(D.into, D.end, P.at(-1)); into = b; P = [...P, Q[1], Q[0]]; }
    const Q = [P[0]]; for (let i = 1; i + 1 < P.length; i++) { const a = P[i - 1], b = P[i], c = P[i + 1], u = hypot(a[0] - b[0], a[1] - b[1]), v = hypot(c[0] - b[0], c[1] - b[1]), r = min(2.6, u * 0.46, v * 0.46), p = b.map((q, j) => q + (a[j] - q) * r / u), q = b.map((w, j) => w + (c[j] - w) * r / v); for (let j = 0; j <= 4; j++) { const t = j / 4; Q.push(b.map((w, m) => (1 - t) ** 2 * p[m] + 2 * t * (1 - t) * w + t * t * q[m])); } } Q.push(P.at(-1));
    let s = 0; const A = [[...Q[0], 0]]; for (let i = 1; i < Q.length; i++) { const l = hypot(Q[i][0] - Q[i - 1][0], Q[i][1] - Q[i - 1][1]); if (l < 0.05) continue; const n = max(1, round(l / 2.4)); for (let j = 1; j <= n; j++) A.push([mix(Q[i - 1][0], Q[i][0], j / n), mix(Q[i - 1][1], Q[i][1], j / n), s + l * j / n]); s += l; } O[k] = { ...D, k, P: A, L: s, base, into }; }
  return (WL = O); };
// metres from the water's works: their edges' (ditches' banks 1.5 m out, the shadufs' blocks and stairs, the aqueducts)
let GR = null; const off = (x, z) => { if (x < box[0] || x > box[1] || z < box[2] || z > box[3]) return 99;
  if (!GR) { GR = new Map(); const put = (a, b, w) => { const x0 = floor((min(a[0], b[0]) - 14) / 8), x1 = floor((max(a[0], b[0]) + 14) / 8), z0 = floor((min(a[1], b[1]) - 14) / 8), z1 = floor((max(a[1], b[1]) + 14) / 8); for (let i = x0; i <= x1; i++) for (let j = z0; j <= z1; j++) { const k = i * 1000 + j; GR.has(k) || GR.set(k, []); GR.get(k).push([a[0], a[1], b[0], b[1], w]); } };
    for (const D of Object.values(lines())) for (let i = 0; i + 1 < D.P.length; i++) put(D.P[i], D.P[i + 1], 1 + (D.w || 0.5)); for (const k in R) { const q = boostAt(R[k]); put(q.m, q.out, 3.9); } marks(put); }
  let b = 99; for (const [ax, az, bx, bz, w] of GR.get(floor(x / 8) * 1000 + floor(z / 8)) || []) { const dx = bx - ax, dz = bz - az, t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz), 0, 1); b = min(b, hypot(x - ax - dx * t, z - az - dz * t) - w); } return b; };
// the water's level all along: from the end back, never under the land, never rising; each ditch high enough for those it feeds
const levels = (land) => { const W = lines(), N = {}, Y = {}, F = {}, kids = (k) => Object.values(W).filter((D) => D.base?.k === k), at = (L, y, s) => { let i = 0; while (i < L.length - 2 && s > L[i + 1][2]) i++; const t = clamp((s - L[i][2]) / (L[i + 1][2] - L[i][2]), 0, 1); return mix(y[i], y[i + 1], t); };
  const need = (k) => { if (N[k]) return N[k]; const D = W[k], n = D.P.length, K = kids(k).map((c) => [c.base.s, need(c.k)[0] + 0.05]), y = D.P.map((p, i) => { const a = D.P[max(0, i - 1)], b = D.P[min(n - 1, i + 1)], l = hypot(b[0] - a[0], b[1] - a[1]), h = max(...[-0.75, 0, 0.75].map((d) => land(p[0] - (b[1] - a[1]) / l * d, p[1] + (b[0] - a[0]) / l * d))) + 0.17; return max(h, ...K.filter(([s]) => s > p[2] - 2.5).map((q) => q[1])); });
    if (D.to) { const { m, d } = boostAt(R[D.to]); for (const s of [1, 2.4, 3.6]) for (const u of [-1, 0, 1]) y[n - 1] = max(y[n - 1], land(m[0] + d[0] * s - d[1] * u, m[1] + d[1] * s + d[0] * u) + 0.12); } for (let i = n - 2; i >= 0; i--) y[i] = max(y[i], y[i + 1] + 0.0008 * (D.P[i + 1][2] - D.P[i][2])); return (N[k] = y); };
  for (const [k, D] of Object.entries(W)) { const y = need(k), y0 = typeof D.after === 'number' ? source(D.after) : D.base ? at(W[D.base.k].P, Y[D.base.k], D.base.s) - 0.03 : max(y[0] + 0.03, F[D.after] + 1.35), e = D.into ? at(W[D.into.k].P, Y[D.into.k], D.into.s) + 0.03 : -99; Y[k] = y.map((v, i) => max(v, e, y0 - (D.base ? 0.12 : 0.09) * D.P[i][2])); if (D.to) F[D.to] = Y[k].at(-1); }
  return { W, Y, F, H: Object.fromEntries(Object.entries(W).filter(([, D]) => typeof D.after === 'string').map(([k, D]) => [D.after, Y[k][0] - F[D.after]])), at: (k, s) => at(W[k].P, Y[k], s) }; };
return { lines, off, levels }; };
const COSTAN = ditchNet({ T: COSTA_D, R: COSTA_R, start: (i) => (typeof i === 'number' ? costaLift(i).end : costaR(i).out), source: (i) => LIFTS[COSTA_LIFT[i].v].ditch + 0.12, bridge: () => costaCross(), box: [760, 1052, -160, 108],
  marks: (put) => { for (const i of [0, 1]) { const { o, d, end, v } = costaLift(i), at = (s) => [o[0] + d[0] * s, o[1] + d[1] * s], n = LIFTS[v].t.length * 7.8 - 8.2; put(at(-8), at(n), 4.2); for (let s = n, e = LIFTS[v].end; s < e; s += 8) put(at(s), at(min(e, s + 8)), 1); } } }), offCostaWater = COSTAN.off, costaLevels = COSTAN.levels;
// the reed shade's floor on the southern cove's beach, level; and the skiffs drawn up by it: x, z, the way of the bow
const COSTA_SHADE = { x: 997, z: 66, y: 1.42 }, COSTA_SKIFFS = [[1004.6, 55.6, 0.5], [1004.4, 76.4, 1.25]];
const costaLand = (x, z, h) => {
  if (costaBox(x, z) && z > -80) { const g = costaD('G', x, z); if (g < 22) { const s = costaD('S', x, z) + 2.4 * (fbm(x / 11 + 3, z / 11 + 8, 2) - 0.5); if (s > -50) {
    const Y = COSTA.Y; let i = 0; while (i < Y.length - 2 && z > Y[i + 1][0]) i++; const top = mix(Y[i][1], Y[i + 1][1], clamp((z - Y[i][0]) / (Y[i + 1][0] - Y[i][0]), 0, 1)), n = s < 0 ? max(-6, s * 0.17) : top * (s / (s + max(0, 15 - g))) ** 1.35 + 0.5 * (fbm(x / 17, z / 17, 2) - 0.5) * sstep(2, 12, s);
    h = mix(h, n, sstep(-79, -52, z) * sstep(176, 140, z) * sstep(21, 11, g) * sstep(-50, -24, s)); } } }
  if (x > 985 && x < 1010 && z > 52 && z < 80) h = mix(h, COSTA_SHADE.y, sstep(4.5, 0, offRect(x, z, 994 - (LV > 1 ? 1 : 0), 1000 + (LV > 1 ? 1 : 0), 61, 71)));
  const w = costaPathOn && x > 755 && x < 1015 && z > -10 && z < 80 && wayNear(costaPath(), x, z); if (w && w[0] < 14) { const low = LV > 1 ? 1.4 : 0, C = costaCross(), e = abs(w[1] - C.p[2]), t = mix(costaTop(C.p[2]), costaTop(w[1]), sstep(5, 11, e)); h = mix(h, t, sstep(COSTA.hw + 0.5 + low + max(2.5, 2.8 * abs(t - h)), COSTA.hw + 0.5 + low, w[0])); }
  return h; };
// the House of the Bee by the north-west avenue: its frame (u out along the avenue, v away from it; the meshes' x and z), the levels of its garden, of the walk through its gate and of the work yard, where its ditch goes out under the quay (its angle)
const BEESP = { x: -428.682, z: -247.5, yaw: 150 * DEG, g: 10.14, m: 10.52, y: 11.45, out: 212.955 }, BCOS = cos(BEESP.yaw), BSIN = sin(BEESP.yaw), beesUV = (x, z) => { const a = x - BEESP.x, b = z - BEESP.z; return [a * BCOS - b * BSIN, a * BSIN + b * BCOS]; }, beesXZ = (u, v) => [BEESP.x + u * BCOS + v * BSIN, BEESP.z - u * BSIN + v * BCOS];
const beesBox = (x, z) => x > -490 && x < -350 && z > -345 && z < -212, nearBees = (x, z) => { if (!beesBox(x, z)) return false; const [u, v] = beesUV(x, z); return u > -53 && u < 35 && v > 4 && v < 67; };
// (metres off its ground, whose land is cut finer)
const offBees = (x, z) => { if (!beesBox(x, z)) return 99; const [u, v] = beesUV(x, z); return offRect(u, v, -47, 27, 13, 60); };
// its walks: from the avenue through the gate to the chapel's step; west past the flowers and the hives to the quay; east up to the work yard
let BWAYS = null; const beesWays = () => (BWAYS ||= [[[-10, 5.1], [-10, 34.85]], [[-10, 31.6], [-17.4, 31.6], [-17.4, 42.6], [-50.5, 42.6]], [[-10, 31.6], [-0.6, 31.6], [-0.6, 42.6], [22, 42.6]]].map((L) => { const P = [L[0]]; for (let i = 1; i + 1 < L.length; i++) { const b = L[i], t = [L[i - 1], L[i + 1]].map((q) => { const l = hypot(q[0] - b[0], q[1] - b[1]), k = min(5, l / 2.2) / l; return [mix(b[0], q[0], k), mix(b[1], q[1], k)]; }); for (let j = 0; j <= 6; j++) { const s = j / 6, r = 1 - s; P.push([0, 1].map((k) => r * r * t[0][k] + 2 * s * r * b[k] + s * s * t[1][k])); } } P.push(L[L.length - 1]); return wayOf(P.flatMap((a, i) => { const b = P[i + 1], n = b ? max(1, ceil(hypot(b[0] - a[0], b[1] - a[1]) / 2)) : 1; return Array.from({ length: n }, (_, j) => (b ? beesXZ(mix(a[0], b[0], j / n), mix(a[1], b[1], j / n)) : beesXZ(...a))); }), [0, 0], [0, 0]); }));
const beesLand = (x, z, h) => { if (!nearBees(x, z)) return h; const [u, v] = beesUV(x, z), low = LV > 1 ? 1 : 0, { g, m, y } = BEESP, k = max((u - 26.4) / 7, (14.2 - v) / 5.6, (v - 60.6) / 4, (-46.8 - u) / 2.2);
  // the garden, the strip of the walk and the chapel, the yard; the pool's bed
  if (k < 1) { let t = mix(mix(g, m, sstep(-20.2, -14.6, u)), y, v < 30 ? sstep(-5.7, -4.1, u) : sstep(mix(-6.3, -11, sstep(44, 48, v)), -3.4, u)); const e = hypot((u + 31) / 4.2, (v - 27.5) / 1.8); if (e < 1.15) t -= 0.42 * sstep(1.1, 0.8, e); h = mix(h, t, 1 - sstep(0, 1, k)); }
  const [A, B, C] = beesWays(), a = wayNear(A, x, z), b = wayNear(B, x, z), c = wayNear(C, x, z), w = (q, e) => sstep(HALLW_HW + 2.1 + low, HALLW_HW + 0.55 + low * 0.5, q[0]) * e;
  if (c && c[0] < 6) h = mix(h, mix(m, y, clamp((c[1] - 2.9) / 6.9, 0, 1)), w(c, 1));
  if (b && b[0] < 6) h = mix(h, mix(m, g, clamp((b[1] - 5) / 19, 0, 1)), w(b, sstep(-49.6, -46.5, u)));
  if (a && a[0] < 6) h = mix(h, m, w(a, sstep(5.2, 9, v)));
  return h; };
// (nothing planted there by the land)
const inBees = (x, z) => { if (!nearBees(x, z)) return false; const [u, v] = beesUV(x, z); return offRect(u, v, -47.5, 27.6, 13, 61.5) <= 0 || offRect(u, v, -46, -35, 60, 65.6) <= 0 || beesWays().some((W) => { const w = wayNear(W, x, z); return w && w[0] < HALLW_HW + 1.4; }); };
const inCampo = (x, z) => { if (!nearCampo(x, z)) return false; const [a, d] = campoAD(x, z); return (a > 217.6 && a < 251.7 && d < 107) || campoWays().some((W) => { const w = wayNear(W, x, z); return w && w[0] < HALLW_HW + 1.6; }); }; // (nothing planted there by the land)
// ---- the vineyard by the outer canal, between the irrigated fields and the north avenue: its walks (P, hw: half width), from the fields' side walk to the avenue; to the farmer's house over the ditch; from her chapel to the canal's stair; in the yard to the vat
const VINHA = { walks: [{ hw: 1.6, P: [[-152.6, -445.8], [-147, -444], [-140, -439], [-133, -431.7], [-126, -428.4], [-116, -428.6], [-95, -430.8], [-80, -431.9], [-66, -432], [-50, -431.2], [-38, -429.5], [-20, -425.4], [-5.2, -421.2]] }, { hw: 1.1, P: [[-101.5, -444], [-101.5, -439], [-101.5, -430.4]] }, { hw: 1.1, P: [[-77.2, -432], [-77.2, -425], [-77.05, -421], [-76.7, -417.8]] }, { hw: 1.1, P: [[-155.6, -457.3], [-149, -458.9], [-145, -461.4], [-144.3, -465.7]] }],
  // along the first walk from x0, metres: the pergolas either side (none where the first gives way to the yard's wall), the chapel on the fields' side and its basin on the canal's
  x0: -132.5, s: [0, 12.7, 24.6, 40.35, 64.6, 76.5, 88.4, 100.3], off: 6.2, chapel: 50.2,
  // the yard's: x, z, yaw, its floor's level, half its sides
  vat: [-143.8, -470, 0.16 + PI, 10.86, 5.6, 3.8], press: [-158.6, -464.6, PI - 0.32, 10.72, 3.4, 1.5], cellar: [-135.2, -454.2, 1.15, 10.3, 6.5, 4], jars: [-147.6, -453.4, 0, 10.42, 4.9, 1] };
let VWAYS = null; const vinhaWays = () => (VWAYS ||= VINHA.walks.map(({ hw, P }) => Object.assign(wayOf(curveOf(P, 6), [0, 0], [0, 0]), { hw })));
const vinhaBox = (x, z) => x > -186 && x < -3 && z > -526 && z < -412, nearVinha = vinhaBox;
// what stands by the walk: [x, z, yaw, half its sides, what (0 a pergola, 1 the chapel, 2 the basin)]; x along the walk, z across
let VPIECES = null; const vinhaPieces = () => { if (VPIECES) return VPIECES; const W = vinhaWays()[0].P; let k = 0; while (W[k + 1][0] < VINHA.x0) k++; const s0 = mix(W[k][2], W[k + 1][2], (VINHA.x0 - W[k][0]) / (W[k + 1][0] - W[k][0])), O = [];
  const at = (s, d) => { let i = 0; while (i < W.length - 2 && s0 + s > W[i + 1][2]) i++; const a = W[i], b = W[i + 1], t = (s0 + s - a[2]) / (b[2] - a[2]), p = W[max(0, i - 2)], q = W[min(W.length - 1, i + 3)], l = hypot(q[0] - p[0], q[1] - p[1]), ux = (q[0] - p[0]) / l, uz = (q[1] - p[1]) / l; return [mix(a[0], b[0], t) - uz * d, mix(a[1], b[1], t) + ux * d, -atan2(uz, ux)]; };
  VINHA.s.forEach((s, i) => { for (const sd of i ? [-1, 1] : [1]) O.push([...at(s, sd * VINHA.off), 5.5, 3.4, 0]); });
  { const c = at(VINHA.chapel, -6.9); O.push([c[0], c[1], c[2] + PI, 3.3, 2.8, 1]); O.push([...at(VINHA.chapel + 0.1, 5.2), 3.7, 2.2, 2]); } return (VPIECES = O); };
const vinhaIn = ([X, Z, w, ...h], x, z) => { const a = x - X, b = z - Z, c = cos(w), s = sin(w); return offRect(a * c - b * s, a * s + b * c, -h.at(-2), h.at(-2), -h.at(-1), h.at(-1)); }, vinhaYard = () => [VINHA.vat, VINHA.press, VINHA.cellar, VINHA.jars];
// its water, out of the fields' high ditch: along the wheat's head, down it in four, round the farmer's house to the vines (V), and up by one shaduf to the higher wheat
const VINHA_R = { S1: [-143.2, -485.6, -0.1, -1] };
const VINHA_D = { M: { after: 0, w: 0.65, P: [[-178.3, -489.9], [-170, -483.4], [-161, -477.6], [-147.6, -479.6], [-131.9, -482.9], [-115.5, -486.6], [-98, -490.3], [-80.8, -492.8], [-66, -493.4], [-52, -493], [-35, -491], [-20, -488.1], [-14.8, -486.9]] },
  V: { off: 'M', at: [-136.6, -481.9], P: [[-134.8, -475], [-126.3, -460.8], [-121.4, -451.9], [-117.8, -444.4], [-113.5, -442.1], [-100, -442.3], [-92, -442.9], [-84.5, -443.9], [-77, -444.3], [-66, -444.7], [-58, -444.4], [-50, -443.7], [-41.6, -442.7], [-36, -441.8], [-30.5, -440.6], [-25, -438.9], [-19.3, -436.3], [-15.4, -434.3]] },
  B1: { off: 'M', at: [-124, -484.7], P: [[-115.6, -459]], sp: 1 }, B2: { off: 'M', at: [-86, -492], P: [[-85, -458]], sp: 1 }, B3: { off: 'M', at: [-64, -493.4], P: [[-62.2, -455], [-61.3, -450]], into: 'V', end: [-61.2, -444.6], sp: 1 }, B4: { off: 'M', at: [-43.5, -492], P: [[-42, -450]], sp: 1 }, B5: { off: 'M', at: [-23, -488.7], P: [[-22, -444]], sp: 1 },
  S: { off: 'M', at: [-142.7, -480.6], P: [[-143.2, -485.6]], to: 'S1' }, U: { after: 'S1', P: [[-145, -500], [-145, -504], [-141, -519]], sp: 1 }, Ua: { off: 'U', at: [-144.6, -505.5], P: [[-113, -507.5], [-77, -511]], sp: 1 } };
const VINHAN = ditchNet({ T: VINHA_D, R: VINHA_R, start: (i) => (typeof i === 'number' ? campoXZ(CAMPO.F[6] + 0.08, CAMPO.m) : boostAt(VINHA_R[i]).out), source: () => CAMPO.my, box: [-184, -11, -523, -429] }), offVinhaWater = VINHAN.off;
// where the way to the house goes over it
const vinhaCross = () => [-101.5, VINHAN.lines().V.P.reduce((b, p) => (abs(p[0] + 101.5) < abs(b[0] + 101.5) ? p : b))[1]];
let VLAND = true, VTOP = null; const vinhaTop = (i, s) => { if (!VTOP) { VLAND = false; VTOP = vinhaWays().map((W) => { const n = max(4, ceil(W.len / 2.5)); let Y = Array.from({ length: n + 1 }, (_, k) => { const l = W.len * k / n; let j = 0; while (j + 2 < W.P.length && W.P[j + 1][2] < l) j++; const a = W.P[j], b = W.P[j + 1], t = clamp((l - a[2]) / (b[2] - a[2] || 1), 0, 1); return terrainH(mix(a[0], b[0], t), mix(a[1], b[1], t)); }); for (let q = 0; q < 8; q++) Y = Y.map((y, k) => (k && k < n ? mix(y, (Y[k - 1] + Y[k + 1]) / 2, 0.8) : y)); return Y; }); VLAND = true; } const Y = VTOP[i], n = Y.length - 1, u = clamp(s / vinhaWays()[i].len * n, 0, n - 0.001), k = floor(u); return mix(Y[k], Y[k + 1], u - k); };
const vinhaLand = (x, z, h) => { if (!VLAND || !vinhaBox(x, z)) return h; const low = LV > 1 ? 1.2 : 0;
  // the land's ridge taken down where the high ditch goes through, or its water could not pass
  if (x < -125 && z < -470 && z > -498) { const d = max(0, offVinhaWater(x, z)); if (d < 8) h = min(h, max(h - 1, 11.34 + 0.3 * max(0, d - low))); }
  if (x < -124 && z < -442) for (const p of vinhaYard()) { const d = vinhaIn(p.toSpliced(3, 1), x, z); if (d < 4.5) h = mix(p[3], h, sstep(0.7 + low, 4.2, d)); }
  vinhaWays().forEach((W, i) => { const w = wayNear(W, x, z); if (!w || w[0] > W.hw + 5) return; const y = vinhaTop(i, w[1]), e = w[1] < 0.01 || w[1] > W.len - 0.01 ? sstep(1.4, 0, w[0] * abs(w[2] * w[4] + w[3] * w[5])) : 1; h = mix(h, y, sstep(W.hw + 0.45 + low + max(1.6, 3 * abs(y - h)), W.hw + 0.45 + low, w[0]) * e * (i ? sstep(-0.3, 1.5, vinhaWays()[0] === W ? 9 : (wayNear(vinhaWays()[0], x, z)?.[0] ?? 9) - 1.6) : 1)); });
  return h; };
const inVinha = (x, z) => vinhaBox(x, z) && (vinhaWays().some((W) => { const w = wayNear(W, x, z); return w && w[0] < W.hw + 1.3; }) || vinhaPieces().some((p) => vinhaIn(p.slice(0, 5), x, z) < 1) || (x < -124 && vinhaYard().some((p) => vinhaIn(p.toSpliced(3, 1), x, z) < 1.4)));
const offVinha = (x, z) => (!vinhaBox(x, z) ? 99 : vinhaWays().reduce((d, W) => { const w = wayNear(W, x, z); return w ? min(d, w[0] - W.hw) : d; }, x < -124 && z < -442 ? min(...vinhaYard().map((p) => vinhaIn(p.toSpliced(3, 1), x, z))) + 4 : 99));
// ---- the harbour of the far bank: everything in the quay's frame (x as the world's, z from FARPYR.quay; the river toward -z). gy: the level shore it stands on
const PORT = { z: FARPYR.quay, gy: 1.4, wharf: [84, 40], store: [84, 93], slip: [-81, 40], shop: [-70, 93.5], timber: [-93, 91.5], houses: [[-121, 103], [-137.5, 103], [-156, 103]], doors: [[-119.8, 95], [-136.5, 98.7], [-156.8, 96]], groves: [[147, 102, 32, 14], [-185, 102, 19, 14]] };
const inPort = (x, z) => x > -236 && x < 236 && z > PORT.z + 24 && z < PORT.z + 132;
// its paved walks (P, hw, y: level at each end): from the quay's side stairs to the moles' roots; to the wharf's ramp; to each storehouse's door; to the shipwrights' shed; before the boatmen's houses, and to each door
let PORTWY = null; const portWays = () => { if (PORTWY) return PORTWY; const t = PORT.gy + 0.1, way = (P, hw, y = [t, t], cap = false) => Object.assign(wayOf(curveOf(P, P.length > 2 ? 6 : 4), [0, 0], [0, 0]), { hw, y, cap }), M = [[55.7, 79], [64, 79], [84, 79], [110, 79.3], [128, 81], [139, 82.8], [146, 82.4], [150, 80], [151, 75.9]];
  const main = [1, -1].map((s) => way(M.map(([x, z]) => [s * x, z]), 1.9)), edge = (W, x, d) => { let i = 0; while (i < W.P.length - 2 && abs(W.P[i + 1][0]) < abs(x)) i++; const a = W.P[i], b = W.P[i + 1]; return mix(a[1], b[1], (x - a[0]) / (b[0] - a[0])) + d; }, H = way([[-110, edge(main[1], -110, 1.9)], [-110.4, 85], [-113, 89.6], [-119, 91.5], [-137, 91.5], [-150, 91.5], [-158.6, 91.5]], 1.6, undefined, true);
  return (PORTWY = [...main, way([[84, 71.02], [84, 74], [84, edge(main[0], 84, -1.9)]], 1.9, [0.91, t]), ...[-15.6, -5.2, 5.2, 15.6].map((d) => way([[84 + d, edge(main[0], 84 + d, 1.9)], [84 + d, 84.7]], 1.3)), way([[-70, edge(main[1], -70, 1.9)], [-70, 88.6]], 1.5), H, ...PORT.doors.map(([x, z]) => way([[x, 91.5 + 1.6], [x, z]], 1)), ...[1, -1].map((s) => Object.assign(way([[s * 52.35, 79], [s * 55.7, 79]], 5.4, undefined, true), { door: 1.9 }))]); }; // (and the last two: a landing as wide as the stairs at their foot)
const offPortWalk = (x, z) => portWays().reduce((d, W) => { const w = wayNear(W, x, z - PORT.z); return w ? min(d, w[0] - W.hw) : d; }, 99);
// its water: on each side an inlet from the river, a shaduf, and the ditches between the palms
const PORT_R = { E: [170, PORT.z + 64, 0, 1], W: [-185, PORT.z + 64, 0, 1] };
const PORT_D = Object.fromEntries(Object.entries({ I: { after: 0, P: [[170, 64]], to: 'E' }, J: { after: 1, P: [[-185, 64]], to: 'W' }, U: { after: 'E', P: [[170, 83], [165, 90.5], [123, 90.5]] }, Ua: { off: 'U', at: [160, 90.5], P: [[160, 114]], sp: 1 }, Ub: { off: 'U', at: [145.5, 90.5], P: [[145.5, 114]], sp: 1 }, Uc: { off: 'U', at: [131, 90.5], P: [[131, 114]], sp: 1 },
  V: { after: 'W', P: [[-185, 114]], sp: 1 }, Va: { off: 'V', at: [-185, 88], P: [[-173.5, 88], [-173.5, 114]], sp: 1 }, Vb: { off: 'V', at: [-185, 88], P: [[-196.5, 88], [-196.5, 114]], sp: 1 } }).map(([k, D]) => { const w = ([x, z]) => [x, z + PORT.z]; return [k, { ...D, P: D.P.map(w), ...(D.at ? { at: w(D.at) } : {}) }]; }));
const PORTN = ditchNet({ T: PORT_D, R: PORT_R, start: (i) => (typeof i === 'number' ? [i ? -185 : 170, PORT.z + 56] : boostAt(PORT_R[i]).out), source: () => 0.05, box: [-216, 216, PORT.z + 24, PORT.z + 132] });
// the shore made over: a beach shelving up to one level from the quay's sides to the palms, the bed deeper before the wharf and the slip, the inlets; a bank against the quay's back, and inland the land as it was
const PORT_SHORE = [[24, -3.6], [40, -2.5], [52, -1.15], [60, -0.25], [64, 0.35], [70, 1.08], [75.5, 1.4], [400, 1.4]];
const portShore = (x, z, h) => { if (!inPort(x, z)) return h; const w = z - PORT.z, ax = abs(x), low = LV > 1 ? 1 : 0, off = (a, b, c, d) => offRect(x, w, a, b, c, d); let v = w + (2.2 * sin(x / 19 + 1) + 1.4 * sin(x / 8.3)) * sstep(50, 60, w) * sstep(74, 66, w), i = 0; while (i < PORT_SHORE.length - 2 && v > PORT_SHORE[i + 1][0]) i++;
  const a = PORT_SHORE[i], b = PORT_SHORE[i + 1]; let g = mix(a[1], b[1], clamp((v - a[0]) / (b[0] - a[0]), 0, 1)) + 0.5 * (fbm(x / 21 + 3, z / 21 + 8, 3) - 0.35) * sstep(116, 126, w);
  { const e = off(81, 87, 60, 78), y = mix(0.62, 1.4, clamp((w - 71.6) / 5.6, 0, 1)); g = mix(min(g, y), g, sstep(0.5 + low, 3.5 + low, e)); } // (under the wharf's ramp)
  g = mix(min(g, -3.6), g, sstep(1, 9, off(54, 114, 0, 39))); g = mix(min(g, -2.7), g, sstep(1, 8, off(-93, -69, 0, 40))); g = mix(min(g, -2.6 + 3.4 * clamp((w - 40) / 32, 0, 1)), g, sstep(-0.3, 0.9 + low, off(-92.4, -69.6, 40, 71.5))); // (before the wharf; before the slip and under it)
  { const k = min(abs(x - 170), abs(x + 185)); if (w < 71 && w > 48) g = mix(mix(g, 0.27, sstep(54.6, 56.2, w)), g, max(mix(sstep(1.5 + low, 2.6 + low, k), sstep(1.7 + low, 4.6 + low, k), sstep(60, 64, w)), sstep(67.4, 69.5, w))); }
  if (ax < 62) { const t = sstep(86.8, 101, w), u = ax < 46 ? 1 : mix(sstep(46 + 1.5 + 11 * t, 46, ax), 0, 0); g = mix(g, mix(1.4, FARPYR.y - 0.08, ax < 46 ? sstep(84, 86, w) : t), u); }
  return mix(h, g, sstep(234, 206, ax) * sstep(24, 34, w) * sstep(132, 114, w)); };
// its paved walks: from the avenue to the yard's steps and to the portal's landing; from the lane in the west past the tables to the first; through the arbour and behind the house to the well
let HALLW = null;
const HALLW_HW = 2.3, hallWays = () => (HALLW ||= [[[461.7, 3], [461.7, 27]], [[433.65, 3], [433.65, 37]], [[HALL_LANE(), 58], [509, 58], [509, 16.5], [461.7, 16.5]], [[509, 58], [509, 74.3], [438, 75.6], [427.6, 79]],
  // the fruit dealer's: from the avenue to the great door; from the lane, across from the hall's, to the market; the loop round the house
  [[577.1, 3], [577.1, 30.5]], [[545.5, 57], [559.5, 57]], [[545.5, 71], [594, 71], [599, 66], [599, 22], [594, 17], [547, 17]],
  // the metal worker's: from the lane to the curtained door, and on to the furnaces; from the lane to the forge
  [[HALL_LANE(139), 139], [525.5, 139]], [[529.5, 139], [529.5, 151], [523.5, 154.5]], [[HALL_LANE(117.5), 117.5], [529.6, 117.5]],
  // the tool maker's: from the avenue past the front; from the porch to the canal's quay; from the lane in the west to the tower's door
  ...[[[78, 52], [-7, 52]], [[-7, 43], [-7, 75.6]], [[5, 3.4], [5, -32], [7, -42], [11, -52], [11, -61.3]]].map((L) => L.map((q) => hallRP(...toolXZ(...q)))),
  // the textile artisan's: from the lane down past the front and the tower to the washing place; to the front door; round to the river side's door
  ...[[[-33, 1], [-25, 11], [-10, 16.5], [25, 16.5], [32, 24], [32, 60], [33, 90], [31.3, 106.2]], [[15.4, 16.5], [15.2, 24.5], [12.9, 28.5], [12.9, 33]], [[32, 60.5], [18, 60], [2.4, 57.6], [1.3, 52], [-1.2, 47.4]]].map((L) => L.map((q) => hallRP(...loomXZ(...q)))),
  // the musician's: from the avenue to the front; round the house, past the stairs, to the back doors; from the stage to the avenue and to the lane
  ...[[[-4.5, -652], [-22, -652], [-32, -647], [-51, -647]], [[-32, -647], [-32, -634], [-37, -628], [-50, -628], [-78, -628], [-86.5, -630], [-86.5, -656.3], [-80, -656.3]], [[-86.5, -645.5], [-80, -645.5]], [[-39.8, -590.6], [-27, -592.6], [-14, -595.5], [-4.5, -595.5]], [[-53.7, -581.5], [-60, -573], [-66, -556]]].map((L) => L.map((q) => hallRP(...q)))].map((L) => { const P = [L[0]]; for (let i = 1; i + 1 < L.length; i++) { const b = L[i], t = [L[i - 1], L[i + 1]].map((q) => { const l = hypot(q[0] - b[0], q[1] - b[1]), k = min(6, l / 2.2) / l; return [mix(b[0], q[0], k), mix(b[1], q[1], k)]; }); for (let j = 0; j <= 6; j++) { const u = j / 6, v = 1 - u; P.push([0, 1].map((k) => v * v * t[0][k] + 2 * u * v * b[k] + u * u * t[1][k])); } } P.push(L[L.length - 1]); return wayOf(P.flatMap((a, i) => { const b = P[i + 1], n = b ? max(1, ceil(hypot(b[0] - a[0], b[1] - a[1]) / 2)) : 1; return Array.from({ length: n }, (_, j) => (b ? hallXZ(mix(a[0], b[0], j / n), mix(a[1], b[1], j / n)) : hallXZ(...a))); }), [0, 0], [0, 0]); }).concat(vilaWays(), oasisWays(), campoWays(), caisWays(), beesWays(), vinhaWays()));
const HALL_LANE = (p = 58) => { let R = 540, D = 99; for (let q = 526; q < 560; q += 0.25) { const [x, z] = hallXZ(q, p), w = wayNear(eastWays()[20], x, z); if (w && w[0] < D) { D = w[0]; R = q; } } return R; }; // (where the lane's middle passes)
const inSmith = (x, z) => { const [r, p] = hallRP(x, z); return r > 497 && r < 546 && p > 102.5 && p < 160 && ((r > 500 && r < 532.5 && p > 103.5 && p < 158) || onHallWay(x, z) < HALLW_HW + 1.4); };
const inTool = (x, z) => { const [u, w] = toolUW(x, z); return u > -58 && u < 72 && w > -57 && w < 74 && ((u > -54 && u < 36 && w > 0 && w < 66) || onHallWay(x, z) < HALLW_HW + 1.4); };
const inLoom = (x, z) => { if (offLoom(x, z) > 2.5 && (x < 200 || x > 262 || z < -600 || z > -555)) return false; const [u, w] = loomUW(x, z); return (u > -33.5 && u < 35.5 && w > 13 && w < 76) || (u > -9 && u < 16.5 && w > 74 && w < 96.5) || (u > 34 && u < 54 && w > 84 && w < 99) || offWash(x, z) < 0.8 || (w > 6 && w < 112 && onHallWay(x, z) < HALLW_HW + 1.4); };
// (nothing planted by the land in the yard, on the seats and the stage, by the pool, on the walks)
const inMuse = (x, z) => nearMuse(x, z) && ((x > -103 && x < -14 && z > -679 && z < -622) || hypot(x - MUSES.x, z - MUSES.z) < (z < MUSES.z ? 29 : 12.5) || hypot(x - MUSEW.x, z - MUSEW.z) < 13.5 || (abs(x - MUSES.x) < 4 && z < -610 && z > -630) || onHallWay(x, z) < HALLW_HW + 1.4);
const onHallWay = (x, z, not) => hallWays().reduce((d, W) => { if (W === not) return d; const w = wayNear(W, x, z); return w ? min(d, w[0] + (W.hw ? HALLW_HW - W.hw : 0)) : d; }, 99); // (the narrower ones as if as wide as the others)
const inFruit = (x, z) => { const [r, p] = hallRP(x, z); return r > 551.5 && r < 627 && p > 4 && p < 101 && ((p > 12.2 && r < (p < 47 ? 624 : p < 98 ? 609 : 604)) || onHallWay(x, z) < HALLW_HW + 1.4); };
// whether something planted by the land would stand in its grounds, or on a walk of its
const inHall = (x, z) => { const [r, p] = hallRP(x, z); return r > 405 && r < 556 && p > 4 && p < 108 && ((r > 409 && r < 527 && p > 12.2) || onHallWay(x, z) < HALLW_HW + 1.4); };
const HARB_R = 452, WQ = [-852, 146]; // land's end at the harbour; centre of the west quay's bastion
const coastR = (t) => {
  const c = 900 + 90 * sin(3 * t + 1.9) + 60 * sin(5 * t + 0.4) + 40 * sin(9 * t + 2.2) + 22 * sin(17 * t + 5.1);
  const hb = sstep(64 * DEG, 42 * DEG, abs(angd(t, PI / 2)));
  return mix(c, HARB_R, hb) + 2600 * northOf(cos(t), sin(t));
};
// tabulated coastR, for the many lookups in coastD
const CTN = 4096, CTAB = new Float32Array(CTN + 1); for (let i = 0; i <= CTN; i++) CTAB[i] = coastR(i / CTN * TAU);
const coastT = (t) => { let u = t / TAU; u = (u - floor(u)) * CTN; const i = min(u | 0, CTN - 1); return CTAB[i] + (CTAB[i + 1] - CTAB[i]) * (u - i); };
const CD = [0.25, 0.5, 1, 1.75, 2.75, 4, 6, 9, 13, 18, 24].flatMap((d) => [d * DEG, -d * DEG]), CDC = CD.map((d) => cos(d));
// signed distance to the coast (positive on land) in any direction, so the land slopes down where the coast
// runs towards the centre instead of ending in a wall
const coastD = (r, t, rc) => {
  let d2 = (rc - r) ** 2;
  for (let i = 0; i < CD.length; i++) { const R = coastT(t + CD[i]), q = r * r + R * R - 2 * r * R * CDC[i]; if (q < d2) d2 = q; }
  return (rc > r ? 1 : -1) * sqrt(d2);
};
// the river: from the foothills to the outer canal, meeting it north-north-east
const riverX = (z) => 112 + sstep(-430, -620, z) * (150 * sin(z / 140) + 60 * sin(z / 53 + 1)) + (z + 400) * -0.12;
// land before the river and the sea shape it: shelf, terraced fields, mountains
const landH = (x, z, r, ro, rc, north, dC) => {
  const und = (fbm(x / 260 + 3, z / 260 + 7, 4) - 0.5) * 2;
  // the shelf: rolls gently, tilts down to the coast, rises towards the northern mountains
  const k = sstep(0, 1, (r - ro) / 240);
  let h = LAND + k * (und * 7 + 3.5 - 5.5 * sstep(0, 1, (r - ro) / (rc - ro)) * (1 - north)) + north * sstep(520, 1000, r) * 34 * sstep(20, 420, dC);
  // terraced fields along the contours of gentle slopes
  // (only on the Nile's flood plain: under the desert's sand they showed as a grid of hollows)
  const terr = sstep(40, 120, r - ro) * (1 - sstep(700, 1000, r) * north) * sstep(400, 250, dC);
  const st = h / 1.5, sf = st - floor(st); h = mix(h, (floor(st) + sstep(0.72, 0.96, sf)) * 1.5, terr * 0.85);
  // mountains: ridged limestone falling to the sea over a kilometre or more; crags only where a patchy noise allows
  const ms = sstep(40, 1300, dC), mk = north * sstep(1250, 2700, r) * (0.75 + 0.5 * fbm(x / 900 + 9, z / 900 + 2, 2)) * ms * (0.3 + 0.7 * ms);
  if (mk > 0) {
    let m = ridge(x / 720 + 5.2, z / 720 + 1.7, 7) * 620 + (ridge(x / 150 + 2, z / 150 + 9, 4) - 0.3) * 60 + fbm(x / 60, z / 60, 3) * 18;
    // limestone beds ~90 m apart weathered into face-bench-face steps; they dip across the range and show only in parts
    const cb = fbm(x / 340 + 3.3, z / 340 + 8.1, 2), dip = 150 * (fbm(x / 520 + 1.9, z / 520 + 6.4, 2) - 0.5) + 30 * (fbm(x / 95 + 4.4, z / 95 + 0.7, 2) - 0.5);
    const k = (m + dip) / 92, bench = (floor(k) + sstep(0.22, 0.6, k - floor(k))) * 92 - dip;
    m = mix(m, bench, 0.88 * sstep(0.26, 0.48, cb) * sstep(50, 150, m)) * 0.86;
    h += mk * m;
  }
  return h;
};
const landRaw = (x, z) => { const r = hypot(x, z), t = atan2(z, x), rc = coastR(t); return landH(x, z, r, RB.out(t), rc, northOf(x, z), coastD(r, t, rc)); };
// river water level every 3 m north from z = -350 (inside the outer canal): traced up from the mouth to where the
// mountain steepens (the source), then back down, never rising, so the water always lies below its valley
const RIV_Z0 = -350, RIV_DZ = 3, RIV_N = 650;
let RIV = null;
const river = () => {
  if (RIV) return RIV;
  const y = new Float32Array(RIV_N + 1), b = new Float32Array(RIV_N + 1);
  for (let i = 0; i <= RIV_N; i++) { const z = RIV_Z0 - i * RIV_DZ, x = riverX(z); b[i] = min(landRaw(x - 9, z), landRaw(x, z), landRaw(x + 9, z)); }
  let head = 12, hi = -1e9;
  for (let i = 12; i <= RIV_N; i++) { if (b[i] > hi) { hi = b[i]; head = i; } if (b[i] < hi - 40 || b[i] > 150) break; }
  y[head] = b[head] - 0.8;
  for (let i = head - 1; i >= 0; i--) y[i] = max(WATER, min(y[i + 1], b[i] - 0.8, WATER + max(0, i * RIV_DZ - 100) * 0.06));
  for (let k = 0; k < 2; k++) { let p = y[0]; for (let i = 1; i < head; i++) { const c = y[i]; y[i] = (p + 2 * c + y[i + 1]) / 4; p = c; } }
  for (let i = head + 1; i <= RIV_N; i++) y[i] = y[head];
  return (RIV = { y, head, zh: RIV_Z0 - head * RIV_DZ });
};
const riverLevel = (z) => { const R = river(), u = clamp((RIV_Z0 - z) / RIV_DZ, 0, RIV_N - 1e-3), i = u | 0; return R.y[i] + (R.y[i + 1] - R.y[i]) * (u - i); };
// harbour quay section (city.js): top terrace, flight, landing, flight, lower landing
// the south pier's deck: from the quays' top terrace (its outer edge, level with it) to the round head; its height at z
const PIER = [454, 598], pierY = (z) => mix(10.01, 10.3, (z - PIER[0]) / (PIER[1] - PIER[0]));
const QUAY_END = 43 * DEG + 3e-4; // half the angle the quays span around due south
const quayY = (r) => (r < 454 ? 10 : r < 461.2 ? mix(10, 5.68, (r - 454) / 7.2) : r < 472 ? 5.68 : r < 479.2 ? mix(5.68, 1.36, (r - 472) / 7.2) : 1.36);
// distance to the river's centre line (1e9 where there is none)
const riverDist = (x, z) => { if (z > RIV_Z0 || z < river().zh) return 1e9; const xr = riverX(z); return abs(x - xr) / hypot(riverX(z - 1) - xr, 1); };
// river mouth: its centre line on the outer canal's outer edge. The quay is open RIV_GAP m either side (meshCityGround),
// under a one-arched bridge (city.js). RIV_SHELF: how far the river's low banks reach from its centre line.
const RIV_GAP = 8.4, RIV_SHELF = 12;
// the quay's bridge over it: half width, half length of the arch and of the whole, its centre line's distance from the bank
// the walk along the outer quay, behind its coping: from and to (distance out from the bank), height
const QWALK = { a: 0.64, b: 5.1, y: 10.08 };
// kerbs of the paved ways, centre lines: along the inner banks (distance from the water) and the avenues (from their
// middle) in the garden quarters, and along the avenues outside the city
const KERB = { bank: 4.2, city: 8.5, road: 5.15, w: 0.17 };
const MOUTH = { hw: 2.4, arch: 10.6, end: 19.6, hump: 0.3, out: 2.3 };
const RIV_MOUTH = (() => { let a = -440, b = RIV_Z0; for (let i = 0; i < 40; i++) { const z = (a + b) / 2, x = riverX(z); if (hypot(x, z) > RB.out(atan2(z, x))) a = z; else b = z; } const x = riverX(a); return { x, z: a, t: atan2(a, x), r: hypot(x, a) }; })();
// the way to the west quay: the south-west avenue bends right at r = 722 into the lane (parcel band 5), follows it north,
// then turns west and climbs to a gate in the terrace's balustrade (at angle WGATE). Points every ~2 m, arc length in
// w[2]; wayAt: the nearest place on it [distance, arc length, side x, z, direction x, z], or null beyond 45 m
const WGATE = 5.3 * DEG, WAY_END = 722, WAY_HW = 4.6;
let WAY = null;
const way = () => {
  if (WAY) return WAY;
  const s = SPOKES[1], P = [], q = (a, b, c, n) => { for (let i = 0; i <= n; i++) { const t = i / n, u = 1 - t; P.push([u * u * a[0] + 2 * u * t * b[0] + t * t * c[0], u * u * a[1] + 2 * u * t * b[1] + t * t * c[1]]); } };
  const C = (r) => [r * cos(s), r * sin(s)], G = (r) => [WQ[0] + r * cos(WGATE), WQ[1] + r * sin(WGATE)], v0 = 18.94, v1 = 20.2;
  q(C(706), C(737), parcelPt(5, v0, 5), 18);
  for (let v = v0 + 0.03; v < v1; v += 0.03) P.push(parcelPt(5, v, 5));
  { const a = parcelPt(5, v1, 5), b = parcelPt(5, v1 + 0.02, 5), e = G(72), k = (e[1] - a[1]) / (b[1] - a[1]); q(a, [a[0] + (b[0] - a[0]) * k * 0.9, a[1] + (b[1] - a[1]) * k * 0.9], e, 16); }
  for (let r = 70; r >= 22; r -= 2) P.push(G(r));
  let l = 0; P.forEach((p, i) => { if (i) l += hypot(p[0] - P[i - 1][0], p[1] - P[i - 1][1]); p[2] = l; });
  return (WAY = { P, len: l, flare: [1, 0], box: [-875, -560, 95, 420], lane: P.findIndex((p) => hypot(p[0] - parcelPt(5, v1, 5)[0], p[1] - parcelPt(5, v1, 5)[1]) < 0.01) });
};
// the eastern ways, in the same lane: [0] the south-east avenue bends left into it, follows it north and over the dunes,
// and bends into the north-east one; [1] the lane runs on from there, over the river by a bridge, to the north avenue;
// [2], [3]: the other bend out of the north-east avenue and the avenue itself up to the lane; [4], [5]: the same two
// bends at the north avenue; [6]: the paving between the bends of [0] and [2];
// [7]: the lane west of the north avenue, over the dunes and down to the north-west one, which it bends into; [8], [9]:
// its bends at the north avenue; [10]: on along the shore to the way to the west quay; [11]-[13], [14]-[16]: bend, middle
// and filling of the junctions at its ends; [17]: nearer the city, over the eastern sand, straight across from the
// south-east avenue to the north-east one, and [18] on from there to the north avenue, over the river's low reach by a
// second bridge (lift: how high the way climbs to it, for its arches to clear the water), [19] to the
// north-west avenue, [20] to the south-west one. fade, flare: whether, at its start and end, its levelling fades out and it
// widens to an avenue. y: graded height every ~4 m (wayY); box: where it can matter
// (copies the points: ways share some)
const wayOf = (pts, fade, flare) => {
  let l = 0; const P = pts.map((p) => [p[0], p[1], 0]); P.forEach((p, i) => { if (i) l += hypot(p[0] - P[i - 1][0], p[1] - P[i - 1][1]); p[2] = l; });
  const X = P.map((p) => p[0]), Z = P.map((p) => p[1]); return { P, len: l, y: null, fade, flare, box: [min(...X) - 46, max(...X) + 46, min(...Z) - 46, max(...Z) + 46] };
};
let EAST = null;
const eastWays = () => {
  if (EAST) return EAST;
  const at = (a, b, c, t) => { const u = 1 - t; return [u * u * a[0] + 2 * u * t * b[0] + t * t * c[0], u * u * a[1] + 2 * u * t * b[1] + t * t * c[1]]; };
  const bend = (P, a, b, c, n) => { for (let i = 0; i <= n; i++) P.push(at(a, b, c, i / n)); return P; };
  const lane = (P, a, b) => { const n = ceil(abs(b - a) / 0.035); for (let i = 1; i < n; i++) P.push(parcelPt(5, mix(a, b, i / n), 5)); return P; };
  const C = (k, r) => [r * cos(SPOKES[k]), r * sin(SPOKES[k])], L = (v) => parcelPt(5, v, 5), v0 = 4.1, v1 = -2.23, v2 = -2.97;
  const A = bend([], C(5, 706), C(5, 743), L(v0), 18); for (let v = v0 - 0.035; v > v1; v -= 0.035) A.push(L(v)); bend(A, L(v1), C(4, 757), C(4, 706), 24);
  // where the lane meets the north avenue's middle line
  let a = -9.4, b = -10; for (let i = 0; i < 30; i++) { const m = (a + b) / 2; if (L(m)[0] > 0) a = m; else b = m; }
  const X = L(a), B = lane([L(v1)], v1, a); B.push(X);
  // the bridge: straight between two places on level ground either side of the valley
  const span = (B, arch, lift) => { let m = 0; B.forEach((p, i) => { if (riverDist(p[0], p[1]) < riverDist(B[m][0], B[m][1])) m = i; });
  let i0 = m, i1 = m; while (riverDist(B[i0][0], B[i0][1]) < WBR.reach) i0--; while (riverDist(B[i1][0], B[i1][1]) < WBR.reach) i1++;
  B.splice(i0 + 1, i1 - i0 - 1);
  const W = wayOf(B), p = W.P[i0], q = W.P[i0 + 1], l = q[2] - p[2]; W.br = { x: p[0], z: p[1], ux: (q[0] - p[0]) / l, uz: (q[1] - p[1]) / l, L: l, s0: p[2], mid: 0, arch };
  { let d = 1e9; for (let u = 0; u < l; u += 0.25) { const e = riverDist(p[0] + W.br.ux * u, p[1] + W.br.uz * u); if (e < d) { d = e; W.br.mid = u; } } W.br.water = riverLevel(p[1] + W.br.uz * W.br.mid); } if (lift) W.br.lift = W.br.water + lift; return W; }, W = span(B, WBR.arch);
  const e = L(a + 0.17), f = L(a - 0.17), v3 = -16.2;
  // the north-west avenue's junction, like the north-east one's, and the one at the west quay: the lane [10] runs on into
  // the way there (`way`), T: where it meets the line of that way's last stretch, from E on
  const v4 = -17.04, vN = (v3 + v4) / 2, S = way(), a0 = S.P[S.lane], E = [WQ[0] + 72 * cos(WGATE), WQ[1] + 72 * sin(WGATE)];
  let g = -20.8, h = -21.8; for (let i = 0; i < 30; i++) { const m = (g + h) / 2, p = L(m); if (p[1] < E[1] + (p[0] - E[0]) * tan(WGATE)) g = m; else h = m; }
  const T = L(g), Q = L(g + 0.45), M = (k) => [mix(E[0], T[0], k), mix(E[1], T[1], k)], U = at(C(2, 706), C(2, 765), L(v3), 0.63), F = S.P.reduce((b, p) => (abs(p[2] - a0[2] - 32) < abs(b[2] - a0[2] - 32) ? p : b));
  const both = [1, 1], from = [1, 0], none = [0, 0];
  const LN = (v) => parcelPt(2, v, 2), on = (k, a, b) => { for (let i = 0; i < 30; i++) { const m = (a + b) / 2, p = LN(m); if (p[0] * -sin(SPOKES[k]) + p[1] * cos(SPOKES[k]) > 0) a = m; else b = m; } return a; }, j0 = on(5, 5.4, 3.5), j1 = on(4, -1.4, -3.3), N = [LN(j0)]; { const n = ceil((j0 - j1) / 0.035); for (let i = 1; i <= n; i++) N.push(LN(mix(j0, j1, i / n))); }
  const j2 = on(3, -8, -10), N2 = []; { const n = ceil((j1 - j2) / 0.035); for (let i = 0; i <= n; i++) N2.push(LN(mix(j1, j2, i / n))); }
  const j3 = on(2, -15.6, -16.8), j4 = on(1, -22.8, -24), run = (a, b) => { const n = ceil((a - b) / 0.035); return Array.from({ length: n + 1 }, (_, i) => LN(mix(a, b, i / n))); };
  return (EAST = [wayOf(A, both, both), Object.assign(W, { fade: [0, 1], flare: none }),
    wayOf(bend([], C(4, 706), C(4, 757), L(v2), 24), from, from), wayOf([C(4, 706), C(4, 720), C(4, 735), C(4, 746), L((v1 + v2) / 2)], from, from),
    wayOf(bend([], [0, X[1] + 22], X, e, 12), from, from), wayOf(bend([], [0, X[1] - 22], X, e, 12), from, from),
    wayOf([A[A.length - 16], C(4, 749.5), at(C(4, 706), C(4, 757), L(v2), 0.63)], none, none),
    wayOf(bend(lane([X], a, v3), L(v3), C(2, 765), C(2, 706), 24), both, both), wayOf(bend([], [0, X[1] + 22], X, f, 12), from, from), wayOf(bend([], [0, X[1] - 22], X, f, 12), from, from),
    wayOf([...lane([L(v3)], v3, -21.8), a0], [0, 1], none), wayOf(bend([], C(2, 706), C(2, 765), L(v4), 24), from, from), wayOf([C(2, 706), C(2, 722), C(2, 738), C(2, 752), L(vN)], from, from),
    wayOf([U, C(2, 757), at(C(2, 706), C(2, 765), L(v4), 0.63), C(2, 751.5), U], none, none),
    wayOf(bend([], Q, T, E, 24), [0, 1], none), wayOf([T, M(0.8), [mix(E[0], T[0], 0.4), mix(E[1], T[1], 0.4)], E], [0, 1], none), wayOf([F, M(0.86), at(Q, T, E, 0.37), M(0.72), F], none, none),
    Object.assign(wayOf(N, both, none), { soft: 600 }), Object.assign(span(N2, 14, 3), { fade: both, flare: none, soft: 600 }), Object.assign(wayOf(run(j2, j3), both, none), { soft: 600 }), Object.assign(wayOf(run(j3, j4), both, none), { soft: 600 })]); // (soft: its climb to the avenue's dune spread over a longer run)
};
// that bridge: half width, distance of its ends from the river's middle, half length of the arched part (the low bridge has its own), its hump, and
// how far its deck lies above the way's level, the length of the slopes at its ends (Low's coarse land lies up to 2 m off)
const WBR = { hw: WAY_HW + 0.5, reach: 27, arch: 19, hump: 0.45, up: 0.3, run: LV > 1 ? 12 : 3.2 };
const wbrY = (n = 1) => { const W = eastWays()[n], Y = wayY(n), at = (s) => { const k = s / W.len * (Y.length - 1), i = floor(k); return mix(Y[i], Y[min(i + 1, Y.length - 1)], k - i) + WBR.up; }, B = W.br; return B.y0 ? B : Object.assign(B, { y0: at(B.s0), y1: at(B.s0 + B.L) }); };
// half width of a way at arc length s: an avenue's where it leaves one
const wayHw = (W, s) => mix(KERB.road, WAY_HW + 0.15, sstep(0, 4, min(W.flare[0] ? s : 9, W.flare[1] ? W.len - s : 9)));
// the nearest place on one way (see above), or null beyond 45 m
const wayNear = ({ P, box }, x, z) => {
  if (x < box[0] || x > box[1] || z < box[2] || z > box[3]) return null;
  let D = 45, R = null;
  for (let i = 0; i + 1 < P.length; i++) {
    const a = P[i], b = P[i + 1], dx = b[0] - a[0], dz = b[1] - a[1], L = b[2] - a[2]; if (L < 1e-6 || abs(x - a[0]) > 55 || abs(z - a[1]) > 55) continue;
    const t = clamp(((x - a[0]) * dx + (z - a[1]) * dz) / (L * L), 0, 1), ex = x - a[0] - dx * t, ez = z - a[1] - dz * t, d = hypot(ex, ez);
    if (d < D) { D = d; const k = d > 1e-3 ? 1 / d : 0; R = [d, a[2] + L * t, k ? ex * k : -dz / L, k ? ez * k : dx / L, dx / L, dz / L]; }
  }
  return R;
};
const inRing = (x, z) => ((x > 380 || x < -46 || z < -250) && z < 380 && abs(hypot(x, z) - 585) < 78) || (x > -46 || z < -290 || (x < -560 && z < 260)) && z < 420 && abs(hypot(x, z) - 740) < 95;
// on any of them; [6]: which of the eastern ones, -1: the west quay's
const wayAt = (x, z) => {
  let R = null; if (x < -560 && z > 0) { R = wayNear(way(), x, z); if (R) R.push(-1); }
  if (inRing(x, z)) eastWays().forEach((W, i) => { const w = wayNear(W, x, z); if (w && (!R || w[0] < R[0])) { R = w; w.push(i); } });
  return R;
};
// the pyramids' waterworks, after Giza's: a dam (x, z, unit vector along it; n: upstream) across the head of the western
// inlet, a lake at level y behind the pyramids, their harbour (channel and basin) on its east side, the river harbour
// below the dam at the Nile's level, and a stream from the mountains that feeds the lake
const DAM = { x: -1112, z: -1080, tx: 0.86, tz: -0.51, y: 12 };
// the stone quays: decks y (the lake's, the river harbour's: ry) high and w (rw) wide
const HARB = { y: 13.9, w: 8.1, ry: 2.6, rw: 12 };
const onDam = (x, z) => { const s = -10 - ((x - DAM.x) * DAM.tx + (z - DAM.z) * DAM.tz), n = (x - DAM.x) * -0.51 + (z - DAM.z) * -0.86; return s > -108 && s < 90 && n > -32 && n < 10 || s > -99 && s < -30 && n > -108 && n < -72; }; // where it stands, and the river harbour's great stair
const inDam = (x, z) => x > -1800 && x < -560 && z > -2100 && z < -870;
// a curve through points (any number of values each), n steps a span
const curveOf = (P, n) => { const o = []; for (let i = 0; i + 1 < P.length; i++) for (let k = 0; k < n; k++) { const t = k / n, a = P[max(i - 1, 0)], b = P[i], c = P[i + 1], d = P[min(i + 2, P.length - 1)]; o.push(b.map((_, j) => 0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t ** 3))); } o.push(P[P.length - 1]); return o; };
// signed distance to a polygon's outline (negative inside)
const polyDist = (P, x, z) => {
  let d = 1e18, s = 1;
  for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
    const a = P[i], b = P[j], ex = b[0] - a[0], ez = b[1] - a[1], wx = x - a[0], wz = z - a[1], t = clamp((wx * ex + wz * ez) / (ex * ex + ez * ez), 0, 1); d = min(d, (wx - ex * t) ** 2 + (wz - ez * t) ** 2);
    if ((a[1] > z) !== (b[1] > z) && x < ex * (z - a[1]) / ez + a[0]) s = -s;
  }
  return s * sqrt(d);
};
let damPlan = null;
// the stream's gorge: the water's level [distance from the source, y]; GORGE: where it is cut, where its rock begins and ends
const GORGE_Y = [[50, 97.4], [54, 95.6], [58.5, 83.6], [64.5, 82.6], [70, 67], [90, 66.2], [110, 63.3], [130, 60.2], [152, 57]], GORGE = { a: 53, b: 148, a1: 36, b1: 162 };
const gorgeY = (e) => { const G = GORGE_Y; if (e < G[0][0] || e > G[G.length - 1][0]) return 1e9; let i = 1; while (G[i][0] < e) i++; return mix(G[i - 1][1], G[i][1], (e - G[i - 1][0]) / (G[i][0] - G[i - 1][0])); };
let gorgeOn = true; // (false: the land before it was cut)
const damWorks = () => {
  if (damPlan) return damPlan;
  // the lake's axis from the dam up: x, z, half width; its two banks g metres out (west, the desert's, wanders)
  const A = curveOf([[-1112, -1085, 60], [-1200, -1230, 75], [-1300, -1395, 95], [-1395, -1555, 100], [-1480, -1700, 90], [-1550, -1830, 46]], 5);
  const bank = (sd, g = 0) => A.map((p, i) => { const a = A[max(i - 1, 0)], b = A[min(i + 1, A.length - 1)], l = hypot(b[0] - a[0], b[1] - a[1]), w = p[2] + g + (sd < 0 ? (fbm(i * 0.6 + 3, 7.7, 2) - 0.5) * 44 * sstep(0, 5, i) : 0); return [p[0] - (b[1] - a[1]) / l * w * sd, p[1] + (b[0] - a[0]) / l * w * sd]; });
  damPlan = { A, bank, lake: [...bank(1), ...bank(-1).reverse()], port: [[-1138, -1057.5], [-1097, -1082], [-1084.5, -1061.5], [-1066, -1063.1], [-1001.2, -953.9], [-1000, -905], [-1062, -985], [-1110, -985], [-1135.5, -1022], [-1126, -1037]],
    chan: [-1260, -1440, -1140, -1410], basin: [-1150, -1475, -1075, -1375], feed: [] }; // (rectangles: x0, z0, x1, z1)
  // the stream, from the lake up: x, z, length so far, water level (as `river`: down from its source, never rising)
  const F = curveOf([[-1535, -1800], [-1530, -1860], [-1440, -1905], [-1300, -1930], [-1150, -1962], [-1000, -1915], [-800, -1890], [-690, -1935], [-602.5, -1975]], 34); let s = 0;
  F.forEach((p, i) => { if (i) s += hypot(p[0] - F[i - 1][0], p[1] - F[i - 1][1]); p[2] = s; });
  const n = F.length, b = F.map((p, i) => { const a = F[max(i - 1, 0)], c = F[min(i + 1, n - 1)], l = hypot(c[0] - a[0], c[1] - a[1]), ox = (c[1] - a[1]) / l * 9, oz = (a[0] - c[0]) / l * 9; return min(landWas(p[0], p[1]), landWas(p[0] + ox, p[1] + oz), landWas(p[0] - ox, p[1] - oz)); });
  const inside = F.findIndex((p) => p[2] > s - 36); for (let i = inside; i < n; i++) b[i] = min(b[i], b[inside] + (F[i][2] - F[inside][2]) * 0.015); // (all but level in its cave)
  let y = b[n - 1] - 0.8; for (let i = n - 1; i >= 0; i--) { y = max(DAM.y, min(y, b[i] - 0.8, DAM.y + max(0, F[i][2] - 70) * 0.3)); F[i][3] = y; }
  for (let k = 0; k < 6; k++) for (let i = 1; i < n - 1; i++) F[i][3] = (F[i - 1][3] + 2 * F[i][3] + F[i + 1][3]) / 4;
  // below its cave it has cut a gorge (meshGorge): it falls twice, into a pool; [4]: the level it had before
  for (const p of F) { p[4] = p[3]; p[3] = min(p[3], gorgeY(s - p[2])); }
  damPlan.feed = F; damPlan.len = s;
  // it comes out of a cave at the cliff's foot: its mouth, the way in (unit vector), the water's level
  { const e = F[n - 1], m = F.find((p) => p[2] > e[2] - 32), l = hypot(e[0] - m[0], e[1] - m[1]); damPlan.cave = { x: m[0], z: m[1], tx: (e[0] - m[0]) / l, tz: (e[1] - m[1]) / l, y: m[3] }; }
  return damPlan;
};
const rectDist = (R, x, z) => { const dx = max(R[0] - x, x - R[2]), dz = max(R[1] - z, z - R[3]); return min(max(dx, dz), 0) + hypot(max(dx, 0), max(dz, 0)); };
// at a point near them: d, signed distance to the lake or the pyramids' harbour; p, to the river harbour; f, u: distance
// to the stream and place along it (index); e: 0 on the desert's side of the lake, 1 on the pyramids' (stone quays)
let damMemo = [NaN, NaN, null];
const damAt = (x, z) => {
  if (damMemo[0] === x && damMemo[1] === z) return damMemo[2];
  const W = damWorks(), dl = polyDist(W.lake, x, z), d = min(dl, rectDist(W.chan, x, z), rectDist(W.basin, x, z)); let b = 1e18, c = 0, f = 1e18, u = 0;
  for (let i = 0; i + 1 < W.A.length; i++) { const a = W.A[i], q = W.A[i + 1], D = (x - (a[0] + q[0]) / 2) ** 2 + (z - (a[1] + q[1]) / 2) ** 2; if (D < b) { b = D; c = ((q[0] - a[0]) * (z - a[1]) - (q[1] - a[1]) * (x - a[0])) / hypot(q[0] - a[0], q[1] - a[1]); } }
  if (z < -1740) W.feed.forEach((q, i) => { const D = (x - q[0]) ** 2 + (z - q[1]) ** 2; if (D < f) { f = D; u = i; } });
  return (damMemo = [x, z, { d, p: polyDist(W.port, x, z), f: sqrt(f), u, e: sstep(-20, 20, c) }])[2];
};
// how far the works reach over what the land was: water's level there, or -1e9
const damWater = (x, z) => { if (!inDam(x, z)) return -1e9; const w = damAt(x, z); return w.d < 9 && (x - DAM.x) * -0.51 + (z - DAM.z) * -0.86 > 2 ? DAM.y : w.f < RIV_SHELF - 2 ? damWorks().feed[w.u][3] : -1e9; };
// the pyramids' causeways: P, middle line; hw, half width of the paving; Y: the deck's height [arc length, y] with even
// slopes between (steeper than 1 in 5: a flight of steps); posts: arc lengths of pairs of gilt-capped posts; dirt: a
// builders' road of beaten earth over sleepers. [0] the harbour's, to the middle pyramid; [1] to the small one; [2] the
// river stair to the small one, [3] the dam to it; [4] past the pyramids to the sphinx, [5], [6] its branches to the
// great and the middle one; [7] the forecourt, [8] from there to the sphinx; [9] the blocks' road to the building site;
// [10] the north avenue: straight on from the city's, then round to face the sphinx
let PWAYS = null;
const pyrWays = () => {
  if (PWAYS) return PWAYS;
  const D = (s, n) => [DAM.x + DAM.tx * (-10 - s) - 0.51 * n, DAM.z + DAM.tz * (-10 - s) - 0.86 * n], [bx0, bz0, bx1, bz1] = damWorks().basin, e = HARB.w - 0.6, y0 = HARB.y + 0.16;
  const l = hypot(SPHINX[0], SPHINX[1]), u = [-SPHINX[0] / l, -SPHINX[1] / l], S = (d, v) => [SPHINX[0] + u[0] * d - u[1] * v, SPHINX[1] + u[1] * d + u[0] * v], q = SPHINX[3] + 0.42;
  const W = (P, hw, Y, o) => { const w = Object.assign(wayOf(P), { hw, Y }, o); Y[Y.length - 1][0] = w.len; w.near = wayOf(w.P.flatMap((p, i) => { const q = w.P[i + 1], n = q ? ceil((q[2] - p[2]) / 20) : 1; return Array.from({ length: n }, (_, j) => (q ? [mix(p[0], q[0], j / n), mix(p[1], q[1], j / n)] : p)); })); return w; }; // (near: in short lengths, for wayNear)
  const via = [[-956.5, -1250], [-944, -1250], [-852, -1297], [-806, -1303], S(86, 23)], vy = 53.4;
  const V = (x) => { const a = via[3], b = via[4], t = (x - a[0]) / (b[0] - a[0]); return [x, mix(a[1], b[1], t)]; };
  // the avenue's height: the land's own, smoothed over some 60 m, from the paving it goes on to the forecourt
  const north = () => { const P = [[0, AVE_N], [0, -885]], a = P[1], b = [0, -985], c = S(250, 0), d = S(170, 0); for (let i = 1; i <= 16; i++) { const t = i / 16, u = 1 - t; P.push([0, 1].map((k) => u ** 3 * a[k] + 3 * u * u * t * b[k] + 3 * u * t * t * c[k] + t ** 3 * d[k])); } P.push(S(105, 0));
    const w = wayOf(P), n = ceil(w.len / 8), was = grading; grading = 98; let Y = [], j = 1; for (let i = 0; i <= n; i++) { const s = i / n * w.len; while (j < P.length - 1 && w.P[j][2] < s) j++; const p = w.P[j - 1], q = w.P[j], t = (s - p[2]) / (q[2] - p[2]); Y.push(terrainH(mix(p[0], q[0], t), mix(p[1], q[1], t)) + 0.42); } grading = was;
    Y[0] -= 0.36; Y[n] = Y[n - 1] = vy - 0.03; for (let q = 0; q < 60; q++) Y = Y.map((y, i) => (i && i < n - 1 ? mix(y, (Y[i - 1] + Y[i + 1]) / 2, 0.9 * sstep(0, 3, i)) : y)); return W(P, 5, Y.map((y, i) => [i / n * w.len, y]), { fade: true }); };
  return (PWAYS = [
    W([[bx1 + e, (bz0 + bz1) / 2], [-882.5, (bz0 + bz1) / 2]], 7, [[0, y0], [10, y0], [34, 23.3], [42, 23.3], [66, 32.5], [74, 32.5], [98, 41.7], [106, 41.7], [130, 50.9], [0, 50.9]], { posts: [9, 131] }),
    W([[bx1 + e, bz1 - 7], [bx1 + e + 12, bz1 - 7], [-1010, -1326], [-1010, -1303.5]], 4.5, [[0, y0], [20, y0], [43, 22.3], [0, 22.3]], { posts: [19, 44] }),
    W([D(-89.6, RQ_MID), D(-104, RQ_MID), [-1001, -1145], [-1010, -1180], [-1010, -1196.5]], 4.5, [[0, HARB.y + 0.06], [110, HARB.y + 0.06], [133, 22.3], [0, 22.3]], { posts: [109, 134] }),
    W([D(-101.9, 0), [-1003.4, -1143.6]], 2.9, [[0, HARB.y + 0.06], [0, HARB.y + 0.03]]),
    W(via, 7, [[0, 22.3], [15, 22.3], [34, 31.8], [40, 31.8], [59, 41.3], [65, 41.3], [84, 50.8], [260, 51.2], [355, 57], [385, 57], [440, 52.6], [0, vy - 0.03]], { posts: [14, 85] }),
    W([[V(-430)[0], V(-430)[1] - 6], [-430, -1404.5]], 5, [[0, 52.1], [17, 52.1], [39, 61.1], [45, 61.1], [67, 70.1], [100, 73.1], [0, 73.1]], { posts: [16, 68] }),
    W([[V(-780)[0], V(-780)[1] - 6], [-780, -1316.5]], 7, [[0, 50.82], [0, 50.82]]),
    W([S(66, 0), S(106, 0)], 26, [[0, vy], [0, vy]], { ends: true, posts: [1.2, 38.8] }),
    W([S(67, 0), S(40.5, 0)], 7, [[0, vy - 0.03], [0, vy - 0.03]]),
    W([[(bx0 + bx1) / 2, bz0 - e], [-1118, -1510], [-1135, -1600], [-1124, -1672], [-1092, -1703], [-1033, -1703]], 4.5, [[0, y0], [14, y0], [104, 31], [190, 40], [240, 45.5], [0, 48.6]], { dirt: true }),
    north(),
  ]);
};
const RQ_MID = -90, AVE_N = -769;
const pyrY = (W, s) => { const Y = W.Y; let i = 1; while (i < Y.length - 1 && Y[i][0] < s) i++; const a = Y[i - 1], b = Y[i]; return mix(a[1], b[1], clamp((s - a[0]) / max(b[0] - a[0], 1e-6), 0, 1)); };
// the ground under them, every 2 m: lower than the deck where its slope changes, as the coarse land cuts those corners
const pyrG = (W) => {
  if (W.G) return W.G; const C = LV > 1 ? 24 : 12, n = ceil(W.len / 2), G = []; let X = [];
  for (let i = 0; i <= n; i++) { const s = i / n * W.len, y = pyrY(W, s); let e = 0; for (let a = 1; a < C; a += 1) e = max(e, mix(pyrY(W, max(0, s - a)), pyrY(W, min(W.len, s - a + C)), a / C) - y); X.push(e); }
  const k = C >> 1; for (let i = 0; i <= n; i++) { let e = 0; for (let j = max(0, i - k); j <= min(n, i + k); j++) e = max(e, X[j]); G.push(pyrY(W, i / n * W.len) - 0.4 - e); }
  return (W.G = G);
};
const inPyrWays = (x, z) => x > -1190 && x < 60 && z > -1760 && z < AVE_N + 2;
// whether one of them lies within m of a place
const onPyrWay = (x, z, m) => inPyrWays(x, z) && pyrWays().some((W) => { const w = wayNear(W.near, x, z); return w && w[0] < W.hw + 0.7 + m; });
const pyrLand = (x, z, h) => {
  let a = 0, sy = 0, sw = 0; const wet = inDam(x, z) ? damAt(x, z) : null, dry = wet ? sstep(6, 12, min(wet.d, wet.p)) : 1; if (!dry) return h;
  for (const W of pyrWays()) { const w = wayNear(W.near, x, z); if (!w) continue;
    const G = pyrG(W), u = clamp(w[1] / W.len * (G.length - 1), 0, G.length - 1.001), i = floor(u), y = mix(G[i], G[i + 1], u - i), f = W.hw + (LV > 1 ? 19 : 10);
    const q = sstep(min(45, f + max(6, 2.4 * abs(y - h))), f, w[0]) * (W.fade ? sstep(0, 12, w[1]) : 1), g = q * q / (max(0, w[0] - W.hw) ** 2 + 4); a = max(a, q); sy += g * y; sw += g; }
  return a > 0 ? mix(h, sy / sw, a * dry) : h;
};
// the land they are dug into
const damLand = (x, z, h) => {
  const W = damWorks(), w = damAt(x, z), { d, p, f, e } = w;
  const cut = (h, d, L, dp, up) => (d < 0 ? L - dp * sstep(0, -14, d) : d < 16 ? L + min(d * 0.2, up) : clamp(h, L + up - max(0, d - 28) * 0.35, L + up + (d - 16) * (0.3 + 0.25 * fbm(x / 60, z / 60, 2))));
  // by the stone quays (HARB) the bed drops under their decks, w wide and `up` over the water, not in front of them
  const quay = (d, L, w, up) => L + mix(1.2, up - 0.15, sstep(w - 4, w, d)) - 7.2 * sstep(5, -5, d);
  if (d < 220) { const g = cut(h, d, DAM.y, 6, 1.8); h = d < 13 ? mix(g, quay(d, DAM.y, HARB.w, HARB.y - DAM.y), e) : g; }
  if (f < 260) { const q = f + (fbm(x / 23 + 7.7, z / 23 + 3.1, 2) - 0.5) * 3.2, L = W.feed[w.u][4], g = q < 4.5 ? L - 1.6 : q < 8 ? L - 1.6 + (q - 4.5) * 0.457 : q < RIV_SHELF ? L + (q - 8) * 0.14 : clamp(h, L + 0.56 - (q - RIV_SHELF) * 0.5, L + 0.56 + (q - RIV_SHELF) * mix(0.5, 3, sstep(33, 27, W.feed[W.feed.length - 1][2] - W.feed[w.u][2]))); h = mix(h, d < 6 ? min(h, g) : g, sstep(0, 6, W.feed[W.feed.length - 1][2] - W.feed[w.u][2])); }
  // (under the gorge's rock, which reaches well over this pit's edge)
  if (gorgeOn && f < 40) { const e = W.len - W.feed[w.u][2]; if (e > GORGE.a && e < GORGE.b) h = min(h, min(W.feed[w.u][3], gorgeY(e + 13)) - 3 + max(0, f - (LV > 1 ? 20 : 13)) * 3); }
  if (p < 120) { const s = -10 - ((x - DAM.x) * DAM.tx + (z - DAM.z) * DAM.tz), n = (x - DAM.x) * -0.51 + (z - DAM.z) * -0.86, on = sstep(0, -14, s) * sstep(-14, -20, n) * sstep(-176, -166, n), g = p < 15 ? mix(cut(h, p, 0, 6, 2.5), quay(p, 0, HARB.rw, HARB.ry), on) : cut(h, p, 0, 6, 2.5); h = mix(min(h, g), g, sstep(-2, 1, h)); }
  // the dam's place (meshDam: s along it, its gates at 0, n upstream): the river's bed runs up to its gates; the ground lies
  // under its crest's way, and at its western end is cut back to it
  const s = -10 - ((x - DAM.x) * DAM.tx + (z - DAM.z) * DAM.tz), n = (x - DAM.x) * -0.51 + (z - DAM.z) * -0.86, q = abs(n);
  h = max(h, HARB.y - 0.25 - 0.5 * rectDist([-97, -102, -83, -78], s, n)); // the head of the river harbour's great stair
  h = min(h, HARB.ry - 0.8 + max(0, rectDist([-41 - HARB.rw, -166, -41, -22], s, n) - (LV > 1 ? 9 : 1)) * 0.9); // under its quay's deck
  if (n < 8 && n > -60) h = mix(h, min(h, n > -5 ? mix(-1.8, h, sstep(-3, 8, n)) : max(-6, -1.8 + (n + 5) * 0.2)), sstep(34, 26, abs(s)));
  if (q < 60 && s > -100 && s < 130) h = min(h, (s < 78 ? 14.8 : 16.1 + max(0, s - 88) * 0.5) + max(0, q - 9) * 0.9);
  return h;
};
// river proximity there for the terrain's material: green on the desert's shore and by the stream, bare by the quays and the dyke
// (which Low's rule for wet ground, `hk` in meshTerrain, would sink)
const onQuayR = (x, z) => { const s = -10 - ((x - DAM.x) * DAM.tx + (z - DAM.z) * DAM.tz), n = (x - DAM.x) * -0.51 + (z - DAM.z) * -0.86; return s < -20 && n > -176; }; // by the river harbour's quay
const damWet = (x, z) => { const { d, p, f, e } = damAt(x, z); const n = (x - DAM.x) * -0.51 + (z - DAM.z) * -0.86; if (n < 36 && (n > -36 || p > 16) || e > 0.5 && d < 30 || p < 30 && onQuayR(x, z)) return 0; return max(0.55 * sstep(62, 12, d) * (1 - e), 1 - sstep(RIV_SHELF - 5, RIV_SHELF + 6, f), 0.5 * sstep(48, 18, f), min(d, p) < 16 ? 0.052 : 0); };
// height of the land (and sea bed) outside the outer canal
// heights along eastern way k, every ~4 m: the land's own as the ways before it left it, smoothed over some 50 m (less
// toward its ends); straight across the river
let grading = 99;
const wayY = (k) => {
  const W = eastWays()[k]; if (W.y) return W.y;
  const n = max(4, ceil(W.len / 4)), at = (d) => { let i = 1; while (i < W.P.length - 1 && W.P[i][2] < d) i++; const a = W.P[i - 1], b = W.P[i], t = clamp((d - a[2]) / max(b[2] - a[2], 1e-6), 0, 1); return [mix(a[0], b[0], t), mix(a[1], b[1], t)]; };
  const was = grading, e0 = eased; grading = k; eased = true; let Y = []; for (let i = 0; i <= n; i++) Y.push(terrainH(...at(i / n * W.len))); grading = was; eased = e0;
  const B = W.br, line = B && ((e) => { const i0 = floor((B.s0 - e) / W.len * n), i1 = ceil((B.s0 + B.L + e) / W.len * n), a = Y[i0], b = Y[i1]; for (let i = i0 + 1; i < i1; i++) Y[i] = mix(a, b, (i - i0) / (i1 - i0)); });
  if (B) line(6);
  const lift = B && B.lift, l0 = lift && floor(B.s0 / W.len * n), l1 = lift && ceil((B.s0 + B.L) / W.len * n), hold = (y, i) => (lift && i >= l0 && i <= l1 ? lift : y); if (lift) Y = Y.map(hold);
  for (let q = 0; q < (W.soft || 160); q++) Y = Y.map((y, i) => (i && i < n ? mix(y, (Y[i - 1] + Y[i + 1]) / 2, 0.9 * (W.len < 200 || W.soft ? 1 : sstep(0, 10, min(i, n - i)))) : y)).map(hold);
  if (B) line(0);
  return (W.y = Y);
};
// the building site of the pyramid still going up (meshPyramidRise and its works, src/meshes.js): its middle, the level of
// its ground, half its size (x, z); its decked ramp faces west, onto the end of the blocks' road
const RISE = { x: -880, z: -1703, y: 48, hx: 158, hz: 156 };
const riseOut = (x, z) => hypot(max(0, abs(x - RISE.x) - RISE.hx), max(0, abs(z - RISE.z) - RISE.hz)); // how far outside it
const riseLand = (x, z, h) => { const e = riseOut(x, z); if (e > 140) return h; let w = sstep(min(140, max(50, 7 * abs(RISE.y - h)) * (0.8 + 0.4 * fbm(x / 60 + 2, z / 60 + 8, 2))), 3, e); for (const P of PYRAMIDS) w *= sstep(P[2] * 1.04, P[2] * 1.26, max(abs(x - P[0]), abs(z - P[1]))); return mix(h, RISE.y, w); };
// the land where the north avenue leaves the city, once a bank of 20 m with a hollow behind it: smoothed over some 70 m to
// one easy slope, for the avenue, the lane, the farm and its fields. eased: false, the land before this and the river's cave
let eased = true, easeG = null;
const EASE = { x0: -170, x1: 215, z0: -765, z1: -545 }, inEase = (x, z) => (x > EASE.x0 - 16 && x < EASE.x1 + 16 && z > EASE.z0 - 16 && z < EASE.z1 + 16) || (x > 80 && x < 340 && z < -1900 && z > -2030);
const easeLand = (x, z, h) => {
  const E = EASE, w = sstep(0, 50, min(x - E.x0, E.x1 - x, z - E.z0, E.z1 - z)); if (w <= 0) return h;
  const st = 12, m = 6, nx = ceil((E.x1 - E.x0) / st) + 1, nz = ceil((E.z1 - E.z0) / st) + 1;
  if (!easeG) {
    const X = nx + 2 * m, Z = nz + 2 * m, A = new Float32Array(X * Z), B = new Float32Array(X * nz), was = grading; grading = 0; eased = false; easeG = new Float32Array(nx * nz);
    for (let j = 0; j < Z; j++) for (let i = 0; i < X; i++) A[j * X + i] = terrainH(E.x0 + (i - m) * st, E.z0 + (j - m) * st);
    grading = was; eased = true; const K = []; let s = 0; for (let k = -m; k <= m; k++) { const g = exp(-((k * st / 36) ** 2) / 2); K.push(g); s += g; }
    for (let j = 0; j < nz; j++) for (let i = 0; i < X; i++) { let v = 0; for (let k = 0; k <= 2 * m; k++) v += K[k] * A[(j + k) * X + i]; B[j * X + i] = v / s; }
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { let v = 0; for (let k = 0; k <= 2 * m; k++) v += K[k] * B[j * X + i + k]; easeG[j * nx + i] = v / s; }
  }
  const u = clamp((x - E.x0) / st, 0, nx - 1.001), v = clamp((z - E.z0) / st, 0, nz - 1.001), i = floor(u), j = floor(v), a = u - i, b = v - j, G = (p, q) => easeG[(j + q) * nx + i + p];
  return mix(h, mix(mix(G(0, 0), G(1, 0), a), mix(G(0, 1), G(1, 1), a), b), w);
};
// where the coast runs almost straight at the city (east and west of the northern land) `coastD`'s few directions scallop
// it: there, the true distance to its line. [how much of it, how much of a shelving beach (the inlet's city side)]
const inShore = (x, z) => { const r = hypot(x, z); if (r < 680 || r > 2250) return false; const a = atan2(x, -z) / DEG; return a > -64 && a < -20 || a > 54 && a < 99; };
const shoreW = (x, z, r) => {
  const a = atan2(x, -z) / DEG, w = sstep(690, 760, r) * sstep(2200, 1900, r), port = inDam(x, z) ? sstep(0, 14, damAt(x, z).p) : 1;
  return [w * (a < 0 ? sstep(-63, -57, a) * sstep(-21, -26, a) : sstep(55, 60, a) * sstep(98, 92, a)) * port, w * sstep(-63, -55, a) * sstep(-34, -40, a) * sstep(1400, 1280, r) * port];
};
const shoreD = (x, z, r, t, d) => {
  const m = abs(d) + 1, n = min(CTN >> 2, ceil(asin(min(1, m / r)) / TAU * CTN) + 1), i0 = floor(t / TAU * CTN); let b = d * d, px = 0, pz = 0;
  for (let i = -n; i <= n + 1; i++) { const k = i0 + i, a = k / CTN * TAU, R = CTAB[((k % CTN) + CTN) % CTN], X = R * cos(a), Z = R * sin(a); if (i > -n) { const ex = X - px, ez = Z - pz, u = clamp(((x - px) * ex + (z - pz) * ez) / (ex * ex + ez * ez), 0, 1); b = min(b, (x - px - ex * u) ** 2 + (z - pz - ez * u) ** 2); } px = X; pz = Z; }
  return sqrt(b) * (d < 0 ? -1 : 1);
};
// the river's cave, as the stream's: its mouth, the way in, the water's level
let rcave = null;
const riverCave = () => { if (rcave) return rcave; const z = river().zh + 31, dx = riverX(z - 12) - riverX(z), l = hypot(dx, 12); return (rcave = { x: riverX(z), z, tx: dx / l, tz: -12 / l, y: riverLevel(z) }); };
const inCave = (c, x, z) => { const s = (x - c.x) * c.tx + (z - c.z) * c.tz; return s > -5 && s < 50 && abs((z - c.z) * c.tx - (x - c.x) * c.tz) < 25; };
const terrainH = (x, z) => {
  const r = hypot(x, z), t = atan2(z, x), ro = RB.out(t), rc = coastR(t), north = northOf(x, z), d0 = coastD(r, t, rc), sw = eased && abs(d0) < 140 && inShore(x, z) ? shoreW(x, z, r) : null, d = sw && sw[0] ? mix(d0, shoreD(x, z, r, t, d0), sw[0] * sstep(140, 80, abs(d0))) : d0;
  let h = landH(x, z, r, ro, rc, north, d);
  // river valley: a 9 m bed, a slope, a low shelf of gravel and grass, then a V cut into higher ground; a levee where
  // the land falls away. Banks wander a metre or two (not at the mouth, under the quay).
  const rd = riverDist(x, z);
  if (rd < 420) {
    const L = riverLevel(z), q = rd + (fbm(x / 23 + 7.7, z / 23 + 3.1, 2) - 0.5) * 3.2 * sstep(RIV_MOUTH.z - 4, RIV_MOUTH.z - 40, z);
    // over its last 30 m the bed sinks to the canal's floor, so the waters meet at one depth and colour
    const dp = mix(1.6, WATER - FLOOR_Y.out, sstep(RIV_MOUTH.z - 30, RIV_MOUTH.z - 2, z));
    const g = q < 4.5 ? L - dp : q < 8 ? L - dp + (q - 4.5) * (dp / 3.5) : q < RIV_SHELF ? L + (q - 8) * 0.14 : clamp(h, L + 0.56 - (q - RIV_SHELF) * 0.5, L + 0.56 + (q - RIV_SHELF) * (eased ? mix(0.5, 3, sstep(RIV.zh + 46, RIV.zh + 36, z)) : 0.5));
    h = mix(h, g, eased ? sstep(RIV.zh + 8, RIV.zh + 14, z) : sstep(RIV.zh, RIV.zh + 30, z)); // (all of it up to the end of its cave)
  }
  // level ground under the harbour's quays and halls
  h = mix(h, LAND - 0.06 * sstep(439, 443, r), sstep(47 * DEG, 43 * DEG, abs(angd(t, PI / 2))) * (1 - sstep(452, 470, r)));
  // coast: cliffs or shelving beaches, then the sea bed
  const cw = 24 + 70 * sstep(0.35, 0.7, fbm(t * 6 + 4, 1.5, 2)), ha = abs(angd(t, PI / 2)), land = sw && sw[1] ? mix(sstep(-cw * 0.5, cw * 0.5, d), sstep(-28, 64, d), sw[1]) : sstep(-cw * 0.5, cw * 0.5, d);
  const sea = -1.2 - min(60, max(0, -d) * 0.035) - 4 * sstep(0, 60, -d) + (fbm(x / 23, z / 23, 3) - 0.5) * 2.2 * sstep(0, 30, -d);
  // (behind the quays the land holds its level to 5 m under their top terrace, then drops out of sight beneath it: no gap)
  const held = sstep(-cw * 0.05, 3, d); h = mix(sea, h, ha < 41 * DEG ? held : ha < QUAY_END ? max(held, land) : land);
  // beside the quays' ends the ground takes their section and eases into the shore over ~60 m (outside only: this
  // coarse grid would poke through their landings)
  if (r > 440 && r < 487) { const a = abs(angd(t, PI / 2)), w = sstep(52 * DEG, 45 * DEG, a) * sstep(43.03 * DEG, 43.35 * DEG, a) * (1 - sstep(480, 487, r)); if (w > 0) h = mix(h, max(h, quayY(r) - 0.45), w); }
  // rocky headland under the west quay
  { const q = hypot(x - WQ[0] - 14, z - WQ[1] - 14); if (q < 95) h = max(h, mix(14, -8, sstep(30, 66, q)) + (fbm(x / 9, z / 9, 3) - 0.5) * 3 * sstep(24, 44, q)); }
  // the way's last stretch: an even climb from the lane to the terrace, its banks as wide as it stands above the ground
  { const w = x < -560 && z > 0 && wayNear(way(), x, z); if (w) { const W = way(), s0 = W.P[W.lane][2], u = sstep(0, 1, (w[1] - s0) / (W.len - 12 - s0)); if (w[1] > s0) { const y = mix(10.5, 16.2, u); h = mix(h, y, sstep(7 + max(8, 2.8 * abs(y - h)), 7, w[0]) * sstep(0, 12, w[1] - s0)); } } }
  // low sandy islands in the Nile
  for (const [ix, iz, ir, ih] of ISLES) { const q = hypot(x - ix, z - iz) / ir; if (q < 1) h = max(h, -6 + (ih + 6) * (1 - q * q) ** 2 * (0.6 + 0.8 * fbm(x / 300, z / 300, 3))); }
  // the desert: dunes wherever the land is out of reach of the Nile, the river and the fields along them
  if (d > 0) h += dunes(x, z) * sstep(150, 480, d) * sstep(90, 260, rd) * sstep(40, 200, r - ro) * (1 - north * sstep(1300, 1900, r));
  // the headland's shoulder carried out under the villa behind the west quay, then down to the plain in a long slope
  if (eased && h < 14) { const u = x - WQ[0] - 38, v = z - WQ[1] - 28, q = hypot(u * (u > 0 ? 0.85 : 1), v * (v > 0 ? 1.3 : 1)); if (q < 46) h = mix(14, h, sstep(10.5, 46, q)); }
  // and the level plot of the oracle's house on it, eased into the land round it
  { const e = offOracle(x, z); if (eased && plotted && e < 22) h = mix(ORACLE.y, h, sstep(1, 22, e)); }
  { const e = eased && plotted ? offHall(x, z) : 1; if (e < 1) h = mix(HALLP.y, h, sstep(0, 1, e)); }
  { const e = eased && plotted ? offFruit(x, z) : 1; if (e < 1) h = mix(FRUITP.y, h, sstep(0, 1, e)); }
  { const e = eased && plotted ? offSmith(x, z) : 1; if (e < 1) h = mix(SMITHP.y, h, sstep(0, 1, e)); }
  { const e = eased && plotted ? offToolPlot(x, z) : 1; if (e < 1) h = mix(TOOLP.y, h, sstep(0, 1, e)); const c = eased && plotted && toolClimb(x, z); if (c) h = mix(c[1], h, max(sstep(2.6, 4 + max(6, 3.2 * abs(c[1] - h)), c[0]), sstep(1, 0.4, e))); }
  if (eased) h = easeLand(x, z, h);
  // the eastern ways: the ground along them, evened out, with banks as wide as they are high; where ways meet, their
  // heights are weighed by nearness; they fade out only where they end on an avenue. (not in the river's valley: a bridge crosses it)
  if (grading && inRing(x, z)) {
    let a = 0, sy = 0, sw = 0;
    eastWays().forEach((W, k) => {
      if (k >= grading) return; const w = wayNear(W, x, z); if (!w) return;
      const Y = wayY(k), u = clamp(w[1] / W.len * (Y.length - 1), 0, Y.length - 1.001), i = floor(u), y = mix(Y[i], Y[i + 1], u - i);
      const q = sstep(7.5 + max(6, 3.2 * abs(y - h)), 7.5, w[0]) * sstep(0, min(14, W.len / 3), min(W.fade[0] ? w[1] : 99, W.fade[1] ? W.len - w[1] : 99)) * (W.br ? sstep(15, 21, rd) : 1), g = q * q / (w[0] * w[0] + 25);
      a = max(a, q); sy += g * y; sw += g;
    });
    if (a > 0) h = mix(h, sy / sw, a);
  }
  if (eased && plotted) h = museLand(x, z, loomLand(x, z, h));
  if (eased && plotted) h = caisLand(x, z, quarryLand(x, z, beesLand(x, z, campoLand(x, z, oasisLand(x, z, vilaLand(x, z, h))))));
  // the far bank, across the Nile to the south: a low sandy shore rising into dunes
  const fb = z - FAR_BANK(x);
  if (fb > -430 && fb <= -120) h = max(h, mix(-60, -9, sstep(-430, -120, fb))); // (its bed goes down to the river's by one long slope)
  if (fb > -120) h = max(h, mix(-9, 3 + 0.004 * max(fb, 0), sstep(-120, 140, fb)) + dunes(x + 517, z - 233) * sstep(160, 700, fb));
  // the far-bank pyramid complex stands on a levelled terrace
  { // the far complex's terrace: down to the water only under the quay and the promenade; the precinct's wide level
    // starts well inland, so the bank keeps its natural curve either side
    const F = FARPYR, near = sstep(F.zb + 48, F.zb + 70, z) * sstep(110, 50, abs(x)), far = sstep(F.zb + 140, F.zb + 230, z) * sstep(F.wallX + 140, F.wallX + 100, abs(x));
    const w = max(near, far) * sstep(F.wallS + 60, F.wallS + 20, z); if (w > 0) h = mix(h, F.y - 0.3, w); }
  h = portShore(x, z, h);
  // the near (northern) bank, running on east and west of the city's shore, so the water reads as a river
  const nb = NEAR_BANK(x) - z, nw = sstep(700, 1250, abs(x)) * sstep(70, 0, d);
  if (nw > 0 && nb > -120) h = max(h, mix(-60, mix(-9, 3 + 0.004 * max(nb, 0), sstep(-120, 140, nb)) + dunes(x - 311, z + 97) * sstep(180, 700, nb), nw));
  // a ring of high dunes and desert hills on the horizon, so the land never simply ends
  // the pyramids' plateau, levelled and swept clear of dunes
  for (const P of PYRAMIDS) {
    const dx = abs(x - P[0]), dz = abs(z - P[1]), q = max(dx, dz), R = P[2] * (1.75 + 0.75 * fbm(x / 110 + 6, z / 110 + 2, 2)); if (q > P[2] * 2.5) continue;
    h = mix(h, pyrBase(P), sstep(R, P[2] * 1.2, (dx ** 4 + dz ** 4) ** 0.25)); // (sloping away over 60 m and more, no two sides alike)
    if (q > P[2] * 0.85 && q < P[2] * 1.16) h = max(h, pyrBase(P) + (P[2] * 1.16 - q) * (0.28 + 0.25 * fbm(x / 40 + 3, z / 40 + 1, 2))); // and sand drifted against its foot
  }
  if (grading > 98 && inDam(x, z)) h = damLand(x, z, riseLand(x, z, h));
  // (falling away again before the land's edge at ~7 km, so no hard rim shows against the sky)
  // the great sphinx's hollow, its sides drifted over with sand
  { const e = hypot(x - SPHINX[0], z - SPHINX[1]) / (SPHINX[2] * (0.9 + 0.2 * fbm(x / 12 + 5, z / 12 + 3, 2))); if (e < 1.7) h = mix(h, SPHINX[3], sstep(1.7, 0.96, e)); }
  if (grading > 98 && inPyrWays(x, z)) h = pyrLand(x, z, h);
  // (the way's banks and the land's coarse squares keep under the river harbour's great stair, meshRiverQuay: s along it, n across)
  if (grading > 98 && inDam(x, z)) { const s = -10 - ((x - DAM.x) * DAM.tx + (z - DAM.z) * DAM.tz), n = (x - DAM.x) * -0.51 + (z - DAM.z) * -0.86; if (s < -30 && s > -90 && abs(n - RQ_MID) < 60) h = min(h, max(1.2, HARB.ry - 2.2 - (s + 53) * 0.49) + max(0, abs(n - RQ_MID) - (LV > 1 ? 22 : 15)) * 0.9); }
  // the shore from the river harbour's quay on, where its cut met the old coast in two corners: one easy curve, shelving
  if (grading > 98 && z > -960 && z < -858 && x > -1045 && x < -905) {
    const t = clamp((z + 951) / 85, 0, 1), t2 = t * t, t3 = t2 * t, X = (2 * t3 - 3 * t2 + 1) * -999 + (t3 - 2 * t2 + t) * 85 * 0.3 + (3 * t2 - 2 * t3) * -956 + (t3 - t2) * 85 * 0.8, d = (x - X) * 0.88;
    h = mix(h, d < 0 ? max(-6, d * 0.17) : d * 0.128, sstep(-952, -936, z) * sstep(-860, -882, z) * sstep(-40, -20, d) * sstep(38, 12, d));
  }
  if (eased && plotted) h = vilaRamp(x, z, h);
  if (eased && plotted && grading > 98 && walksOn) h = walkLand(x, z, h);
  if (eased && plotted) h = vinhaLand(x, z, costaLand(x, z, h));
  if (r > 4800) h = max(h, sstep(4800, 6000, r) * (1 - sstep(6300, 7100, r)) * (82 + 90 * fbm(x / 1400 + 3, z / 1400 + 6, 3) + dunes(x, z) * 0.6) - 12);
  return h;
};
// ---- the stone walks lie level from kerb to kerb and only climb along their length: the land under each is cut to its own line, a little below the hill's; it runs
// out into the land by a bank, or, where the ground rises too steeply beside it, behind a wall (meshWalkWall, src/meshes.js) as high as the cut
// walkOut: the ground behind those walls as it is seen (its fine sheet), not the trench the coarse land keeps clear of them
let walksOn = true, walkOut = false, WLK = null;
const WLK_G = LV > 1 ? 2.3 : 1.35, WLK_T = 0.55; // that trench beyond the wall, the wall's thickness
const walkEdge = (K) => K.hw + 0.34; // (the kerb's outer side: the wall's face)
const walkLines = () => {
  if (WLK) return WLK; const was = walksOn; walksOn = false;
  const H = hallWays(), all = [...H, way(), ...eastWays()];
  WLK = [...[2, 3, 10, 13, 15, 16, 19, 20, 21, 22, 26, 27, 28, 31, 32].map((i) => [H[i], HALLW_HW]), [way(), WAY_HW]].map(([W, hw]) => {
    const n = ceil(W.len / 3), e = hw + 3, A = [], sm = (Y, q, pin) => { for (; q--;) Y = Y.map((y, i) => (i && i < n ? mix(y, (Y[i - 1] + Y[i + 1]) / 2, 0.9) : pin ? y : mix(y, Y[i ? n - 1 : 1], 0.5))); return Y; };
    for (let i = 0; i <= n; i++) { const s = i / n * W.len; let j = 1; while (j < W.P.length - 1 && W.P[j][2] < s) j++; const a = W.P[j - 1], b = W.P[j], l = b[2] - a[2] || 1, t = (s - a[2]) / l; A.push([mix(a[0], b[0], t), mix(a[1], b[1], t), -(b[1] - a[1]) / l, (b[0] - a[0]) / l]); }
    const C = A.map((p) => terrainH(p[0], p[1])), off = (d) => A.map((p) => terrainH(p[0] + p[2] * d, p[1] + p[3] * d)), S = [off(e), off(-e)];
    const Y = sm(C.map((c, i) => c - (i && i < n ? clamp(c - min(S[0][i], S[1][i]) - 0.45, 0, 0.9) : 0)), 12, true);
    // how far each side is walled: not by its ends, nor where another way comes near
    const V = S.map((T, q) => sm(A.map((p, i) => { const s = i / n * W.len, x = p[0] + p[2] * e * (q ? -1 : 1), z = p[1] + p[3] * e * (q ? -1 : 1); return sstep(0.7, 1.15, T[i] - Y[i]) * sstep(5, 9, min(s, W.len - s)) * sstep(2, 6, spokeLat(x, z) - KERB.road) * (all.some((O) => { if (O === W) return false; const w = wayNear(O, x, z); return w && w[0] < 7; }) ? 0 : 1); }), 2));
    return { W, hw, n, Y, V, A };
  });
  walksOn = was; return WLK;
};
const walkAt = (F, u) => { const i = min(floor(u), F.length - 2); return mix(F[i], F[i + 1], u - i); };
const walkLand = (x, z, h) => {
  if (x > 720 || z > 460 || z < -1010 || x < -1050) return h;
  let a = 0, sy = 0, sw = 0; const L = walkLines(), low = LV > 1;
  for (const K of L) {
    const w = wayNear(K.W, x, z); if (!w || w[0] > K.hw + 13) continue;
    const u = clamp(w[1] / K.W.len * K.n, 0, K.n), y = walkAt(K.Y, u), v = walkAt(K.V[w[2] * -w[5] + w[3] * w[4] > 0 ? 0 : 1], u), f = w[0] - walkEdge(K);
    let q = 1 - sstep(low ? 1.3 : 0.5, (low ? 2 : 1) + clamp(3 * abs(h - y), 3.5, 9), f);
    if (v > 0.01) q = f < (walkOut ? WLK_T * 0.7 : WLK_T + WLK_G) ? 1 : q * (1 - v);
    if (w[1] < 0.01 || w[1] > K.W.len - 0.01) q *= sstep(1.6, 0, w[0] * abs(w[2] * w[4] + w[3] * w[5])); // (nothing past its ends)
    const g = q * q / (w[0] * w[0] + 4); a = max(a, q); sy += g * y; sw += g;
  }
  if (!a) return h;
  // (they twist to an avenue's or another way's slope in the last steps before it)
  a *= sstep(0, 3.5, hypot(x, z) < 775 ? spokeLat(x, z) - KERB.road : 9); if (a) for (const O of eastWays()) { const w = wayNear(O, x, z); if (w) a *= sstep(0, 3.5, w[0] - WAY_HW - 0.2); }
  if (a && nearOasis(x, z)) a *= sstep(1.6, 0.8, sy / sw - h); // (the pond's bed stays under its own fine bank)
  return a ? mix(h, sy / sw, a) : h;
};
// (whether a place is on that sheet)
const onWalkSheet = (x, z) => x < 740 && z < 480 && z > -1030 && x > -1070 && walkLines().some((K) => { const w = wayNear(K.W, x, z); if (!w) return false; const f = w[0] - walkEdge(K); return f > WLK_T && f < WLK_G * 2.3 + WLK_T && walkAt(K.V[w[2] * -w[5] + w[3] * w[4] > 0 ? 0 : 1], clamp(w[1] / K.W.len * K.n, 0, K.n)) > 0.01; });
const walkBehind = (x, z) => { walkOut = true; const h = terrainH(x, z); walkOut = false; return h; };
// metres off the walks laid so (the land's squares are cut finer along them)
const offWalkLines = (x, z) => (inPort(x, z) ? 0 : vinhaBox(x, z) ? min(offVinha(x, z), offBees(x, z)) : offBees(x, z) <= 0 ? 0 : x > 755 && z > -90 && z < 180 ? offCosta(x, z) : x > 740 || z > 480 || z < -1030 || x < -1070 ? 99 : walkLines().reduce((d, K) => { const w = wayNear(K.W, x, z); return w ? min(d, w[0] - K.hw) : d; }, offBees(x, z)));
// the same without the eastern ways after the first
const landUnplotted = (x, z) => { plotted = false; const h = terrainH(x, z); plotted = true; return h; };
const landWas = (x, z) => { const g = grading, e = eased; grading = 1; eased = false; const h = terrainH(x, z); grading = g; eased = e; return h; };
// and before the stream's gorge
const landUncut = (x, z) => { gorgeOn = false; const h = terrainH(x, z); gorgeOn = true; return h; };
const inGorge = (x, z, m) => { if (z > -1850 || !inDam(x, z)) return false; const w = damAt(x, z), W = damWorks(), p = W.feed[w.u], e = W.len - p[2]; return e > GORGE.a1 && e < GORGE.b1 && w.f < (m < 0 ? 45 : 8.5 + 0.3 * (p[4] - p[3]) + m); };
// farmland on the shelf
// parcels: bands PB deep around the city, cut into sectors, slightly warped. parcelAt: band, sector, distance to the
// nearest boundary and coordinates u, v (whole numbers on boundaries); parcelPt is the inverse. Used by world.js and city.js.
const PB = 62, woodAt = (x, z) => fbm(x / 95 + 7, z / 95 + 3, 3); // woodAt > 0.62: wooded
const parcelW = (x, z) => [(fbm(x / 190 + 1.3, z / 190 + 5.1, 2) - 0.5) * 0.9, (fbm(x / 140 + 9.7, z / 140 + 2.2, 2) - 0.5) * 0.7];
const parcelN = (b) => { const rb = 440 + (b + 0.5) * PB; return max(6, round(TAU * rb / (70 + 50 * h2(b, 7)))); };
const parcelAt = (x, z) => {
  const r = hypot(x, z), t = atan2(z, x), w = parcelW(x, z), u = (r - RB.out(t) - 24) / PB + w[0], b = floor(u), n = parcelN(b);
  const v = (t / TAU + 1) * n + h2(b, 3) + w[1], s = floor(v);
  return { b, s: ((s % n) + n) % n, u, v, edge: min(min(u - b, 1 - u + b) * PB, min(v - s, 1 - v + s) * TAU * (440 + (b + 0.5) * PB) / n) };
};
const parcelPt = (u, v, b) => {
  const n = parcelN(b); let t = ((v - h2(b, 3)) / n - 1) * TAU, r = 440 + u * PB, x = r * cos(t), z = r * sin(t);
  for (let i = 0; i < 4; i++) { const w = parcelW(x, z); t = ((v - h2(b, 3) - w[1]) / n - 1) * TAU; r = RB.out(t) + 24 + (u - w[0]) * PB; x = r * cos(t); z = r * sin(t); }
  return [x, z];
};
// parcel use: 0 pasture, 1 wheat, 2 lavender, 3 vines, 4 orchard, 5 ploughed, 6 green crop, plus an id (0-1) for
// per-parcel variety. Land near the coast, river, canal or in the woods is pasture.
const PKIND = [1, 1, 2, 3, 3, 5, 6, 4, 4, 0], parcels = new Map();
const parcelUse = (b, s) => {
  const key = b * 4096 + s; let p = parcels.get(key);
  if (!p) {
    const [x, z] = parcelPt(b + 0.5, s + 0.5, b), r = hypot(x, z), t = atan2(z, x), id = h2(b * 31 + 5, s), d = coastT(t) - r;
    // fields only on the Nile's flood plain and along the river; the rest is desert
    const farm = b >= 0 && d > 60 && (d < 330 || riverDist(x, z) < 230) &&abs(angd(t, PI / 2)) > 50 * DEG && riverDist(x, z) > 45 && woodAt(x, z) < 0.6 && fbm(x / 170 + 4, z / 170 + 8, 3) + 0.25 * (1 - sstep(500, 900, r)) > 0.4;
    parcels.set(key, p = { kind: farm ? PKIND[floor(h2(s * 17 + 3, b * 7 + 1) * 10)] : 0, id, x, z, farm });
  }
  return p;
};
// fields the northern dunes have torn apart (a point in each): given up to the sand, their hedges and walls too
const LOST_FIELDS = [[425, -985], [-244, -1003], [350, -1000]];
const lostEdge = (x, z) => LOST_FIELDS.some(([X, Z]) => { if (hypot(x - X, z - Z) > 95) return false; const L = parcelAt(X, Z); let by = 0; for (const [a, c] of [[5, 0], [-5, 0], [0, 5], [0, -5]]) { const p = parcelAt(x + a, z + c); if (p.b === L.b && p.s === L.s) by |= 1; else if (parcelUse(p.b, p.s).farm && !LOST_FIELDS.some(([u, v]) => { const q = parcelAt(u, v); return q.b === p.b && q.s === p.s; })) by |= 2; } return by === 1; });
const ISLES = [[-3900, 1150, 620, 95], [-4700, -900, 480, 70], [-3000, 2700, 380, 50], [3600, 2500, 700, 110], [900, 4700, 560, 80], [4800, -200, 520, 85]];
// mountain waterfalls beside the river's: the x of the north-south line each is searched along (city.js)
const FALL_X = []; // the desert cliffs are dry: only the river's own fall

// camera: review shots and the scripted fly-through
// position + look-at; keys 1-6
const POSES = [
  [90, 262, 770, 0, 20, 0],
  [0, 15, 258, 0, 48, 0],
  [241, 8.5, 42, 164, 14, 76],
  [0, 41.8, 56.5, 0, 62.5, 0],
  [215, 34, 285, 0, 22, 0],
  [-869.4, 18.3, 139.7, -1092.4, -22, -61],
];
// 60 s path: position + look-at every 2.5 s on one Catmull-Rom spline (<= 150 m and ~80 degrees between points)
const FLY = new Float32Array([
  0, 6, 1300, 0, 40, 0, //      0 s  low over the sea
  0, 12, 1150, 0, 44, 0,
  0, 26, 1000, 0, 50, 0,
  0, 44, 850, 0, 58, 0,
  0, 60, 700, 0, 64, 0, //     10 s  harbour, rings and crystal revealed
  0, 50, 545, 0, 68, 0,
  0, 34, 405, 0, 72, 0,
  0, 22, 285, 0, 76, 0,
  0, 20, 185, 0, 80, 0, //     20 s  up the south spoke
  8, 30, 110, 0, 88, 0,
  29, 66, 34, 0, 92, 0, //     25 s  around the crystal, 45 m out
  44, 84, -8, 0, 96, 0,
  15, 100, -42, 0, 98, 0,
  -29, 112, -34, 0, 96, 0, //  32.5 s  half way round
  -30, 84, -110, 60, 50, -80,
  10, 50, -190, 120, 14, -290,
  116, 32, -288, 200, 9, -330, // 40 s  low over the gardens (the heaviest views)
  205, 26, -335, 230, 14, -400,
  215, 26, -400, 190, 60, -700,
  215, 45, -540, 150, 150, -1100,
  195, 100, -690, 112, 230, -1330, // 50 s  climbing towards the waterfalls
  160, 165, -830, -60, 230, -1250,
  105, 230, -950, -200, 150, -900,
  45, 285, -1040, -40, 60, -500,
  0, 330, -1090, 0, 30, 0, //  60 s  the whole city, seen from over the foothills
]);
