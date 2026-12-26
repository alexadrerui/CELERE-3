// collision: what the camera cannot fly into
// solid: land, water, city ground and quays, podium, bridge decks and pier (passable under arches), harbour quays,
// west quay, crystal, towers, domes, halls, villas; the far pyramid's complex, and the bell over it with its arms. Trees, bushes, rocks, lotus, farmsteads and piers are not.
// surfaceAt(x, z, y): the floor and ceiling (under a bridge) the camera must keep between. The heights mirror the
// numbers the meshes are built from (layout.js, meshes.js, city.js): change both together. Runs every frame; no allocation.
const CLEAR = 0.9, CLEAR_W = 0.55; // clearance above solid ground, and above water
const COL = new Float64Array(3); // last query: floor, ceiling, 1 where the floor is natural ground or water
let landY = null; // set by main.js once the world is built
const TWX = new Float64Array(6), TWZ = new Float64Array(6); for (let k = 0; k < 6; k++) { TWX[k] = TOWER_R * cos(TOWERS[k]); TWZ[k] = TOWER_R * sin(TOWERS[k]); }
const WQA0 = 205 * DEG, WQA1 = 290 * DEG; // sector of the west quay's steps, seen from its centre
// great obelisk: height over distance from its axis, taken as round (meshObelisk, 0.7 m margin), else the drum
const crystalY = (d) => { const q = max(d - 0.7, 0) / 1.2; return q < OBELISK.b * 0.66 ? 44.4 + OBELISK.h * (1 - q / OBELISK.b * 0.1) : q < OBELISK.b ? 44.4 + OBELISK.h * 0.93 : 45.4; };
// tower of height h on its stepped island (meshTowerTrim)
const towerY = (d, h) => { const q = max(d - 0.6, 0); return q < 2.75 ? 12.6 + h - 9 * q / 2.75 : q < 3.3 ? 12.6 + (3.3 - q) / 0.55 * (h - 9) : d < 4.3 ? 12.8 : d < 5.2 ? 12.2 : d < 7.6 ? 11.3 : d < 9.3 ? 9.3 : 7.7; };
// solid buildings, from `hard` in city.js (main.js passes them as flat arrays)
let HD = null, HH = null, HV = null, HS = null;
function setHard(h) { HD = new Float64Array(h.domes); HH = new Float64Array(h.halls); HV = new Float64Array(h.villas); HS = new Float64Array(h.shapes); }
const HALL_TOP = LAND + 7.4 + 3.3 + 0.95; // two storeys and parapet (`hall` in plants.js)
// dome of drum radius R: height over distance from its axis (meshDome)
// temple of size R (meshTemple), taken as round: pylon and walls inside, its platform at the rim
const domeY = (d, R) => (d < R * 0.75 ? LAND + 0.45 + R * 15 / 18 + 1.2 : d < R + 1 ? LAND + 0.5 * R * 15 / 18 : LAND + 0.5);
// top of the building covering a place, or -1e9; r, t: polar coordinates
function builtY(x, z, r, t) {
  let y = -1e9;
  for (let i = 0; i < HD.length; i += 3) { const d = hypot(x - HD[i], z - HD[i + 1]); if (d < HD[i + 2] + 4.2) return domeY(d, HD[i + 2]); }
  for (let i = 0; i < HH.length; i += 4) if (abs(r - HH[i]) < HH[i + 3] / 2 + 0.7 && abs(angd(t, HH[i + 1])) < HH[i + 2] + 0.7 / HH[i]) return HALL_TOP;
  // villa: main volume (round or rectangular) and lower wing, in its own frame
  for (let i = 0; i < HV.length; i += 7) {
    const dx = x - HV[i], dz = z - HV[i + 2]; if (dx * dx + dz * dz > 250) continue;
    const s = HV[i + 5], lx = (dx * HV[i + 3] - dz * HV[i + 4]) / s, lz = (dx * HV[i + 4] + dz * HV[i + 3]) / s, o = HV[i + 6] * 9, m = 0.6 / s;
    if (HS[o] > 0 ? lx * lx + lz * lz < (HS[o] + m) * (HS[o] + m) : abs(lx) < HS[o + 1] + m && abs(lz) < HS[o + 2] + m) y = max(y, HV[i + 1] + HS[o + 3] * s);
    else if (abs(lx - HS[o + 4]) < HS[o + 6] + m && abs(lz - HS[o + 5]) < HS[o + 7] + m) y = max(y, HV[i + 1] + HS[o + 8] * s);
  }
  return y;
}
// deck over open arches: on it or under it, decided by last frame's height so a long step can't pass through.
// `under`: the surface below.
function deck(top, under, y0) { if (y0 >= top - 0.1) { COL[0] = top + CLEAR; COL[1] = 1e9; } else { COL[0] = under + CLEAR_W; COL[1] = top - 1.2; } COL[2] = 0; }
// a spoke's bridge (world.js: span) from radius a to b, and the slopes from its ends down to the paving; -1e9: beyond them
function spanY(r, a, b, ya, yb, hump) {
  const o = max(a - r, r - b); if (o > 3.2) return -1e9;
  if (o > 0) return mix(r < a ? ya : yb, LAND + 0.012, o / 3.2);
  const u = (r - a) / (b - a); return mix(ya, yb, u) + hump * sin(PI * u);
}
// the bridges' height at angle t, along spoke k
function spokeY(r, t, k) {
  const m = RB.moat(t) + 0.68; if (r < m + 3.2) return r < STAIR.r0 ? -1e9 : spanY(r, STAIR.r0, m, STAIR.y0, 10.31, 0.5);
  const s = (a, b, h) => spanY(r, a(t) - 0.68, b(t) + 0.68, 10.31, 10.31, h);
  return max(s(RB.civ, RB.mid, 1.15), s(RB.chi, RB.cho, k ? 0.5 : 1), s(RB.gar, RB.out, 1.15));
}
// canal: its water, or the spoke's bridge
function canal(lat, top, y0) {
  if (lat < SPOKE_W) deck(top, WATER, y0);
  else { COL[0] = WATER + CLEAR_W; COL[1] = 1e9; COL[2] = 1; }
}
function surfaceAt(x, z, y0) {
  const r = hypot(x, z), t = atan2(z, x);
  COL[1] = 1e9; COL[2] = 0;
  let lat = 1e9, sk = 0; for (let k = 0; k < 6; k++) { const a = angd(t, SPOKES[k]); if (abs(a) < PI / 2) { const l = abs(r * sin(a)); if (l < lat) { lat = l; sk = k; } } }
  // the quay's bridge over the river mouth
  if (abs(r - RIV_MOUTH.r) < 8) {
    const a = t - RIV_MOUTH.t, l = r * sin(a), o = r * cos(a) - RIV_MOUTH.r - MOUTH.out;
    if (cos(a) > 0 && abs(o) < MOUTH.hw && abs(l) < MOUTH.end + 3.2) {
      const y = spanY(l, -MOUTH.end, MOUTH.end, 10.31, 10.31, 0) + (abs(l) < MOUTH.arch ? MOUTH.hump * cos(PI / 2 * l / MOUTH.arch) : 0);
      if (abs(l) < MOUTH.arch) deck(y, WATER, y0); else COL[0] = max(y, LAND) + CLEAR; return;
    }
  }
  // the eastern ways' bridges over the river
  const kb = x > 280 && x < 430 && z < -560 ? 1 : x > 80 && x < 185 && z < -460 && z > -545 ? 18 : 0;
  if (kb) {
    const b = wbrY(kb), dx = x - b.x, dz = z - b.z, u = dx * b.ux + dz * b.uz;
    const o = max(-u, u - b.L); // (o: beyond its ends, down the slopes to the paving)
    if (o < WBR.run && abs(dx * b.uz - dz * b.ux) < WBR.hw) {
      const c = (u - b.mid) / b.arch, g = landY(x, z), y = mix(mix(b.y0, b.y1, clamp(u / b.L, 0, 1)), g, clamp(o / WBR.run, 0, 1)) + (abs(c) < 1 ? WBR.hump * cos(PI / 2 * c) : 0);
      if (abs(c) < 1) deck(y, max(g, b.water), y0); else COL[0] = max(y, g) + CLEAR; return;
    }
  }
  const ro = RB.out(t), sy = lat < SPOKE_W ? spokeY(r, t, sk) : -1e9;
  if (r < ro + 0.66) {
    let f = LAND;
    if (r < 92 && r > 56.5 && lat < STAIR.hw + 0.6) f = stairY(r) + (lat > STAIR.hw ? 0.95 : 0); // stairway and its cheek walls
    else if (r < 9.2) f = crystalY(r);
    else if (r < 15.5) f = r < 9.6 ? 45.4 : 44.6; // drum under the lotus
    else if (r < 21) f = 42.2;
    else if (r < 43.5) { f = 39.95 - CLEAR + CLEAR_W; COL[2] = 1; } // ring pool
    else if (r < 58) f = 40; // plaza and ledges (kerbs below the clearance)
    else if (r < 70.5) f = 30;
    else if (r < 85) f = 20;
    else {
      const m = RB.moat(t);
      if (r < m) {
        // moat: the spoke's bridge climbs from the quay to the stairway's foot
        if (lat < SPOKE_W) { deck(sy, WATER, y0); return; }
        COL[0] = WATER + CLEAR_W; COL[2] = 1; return;
      }
      const civ = RB.civ(t);
      if (r >= civ) {
        const mid = RB.mid(t);
        if (r < mid) {
          // middle canal, and the towers in its bays
          for (let k = 0; k < 6; k++) { const d = hypot(x - TWX[k], z - TWZ[k]); if (d < 10.5) { COL[0] = towerY(d, TOWER_HS[k]) + (d < 4 ? 0 : CLEAR); return; } }
          canal(lat, sy, y0); return;
        }
        const chi = RB.chi(t);
        if (r >= chi) {
          const cho = RB.cho(t);
          if (r < cho) { canal(lat, sy, y0); return; }
          const gar = RB.gar(t);
          if (r >= gar && r < ro) { canal(lat, sy, y0); return; }
          if (r >= ro) f = 10.3; // outer quay's coping
        }
      }
    }
    if (sy > f) f = sy;
    if (r > 100) { const b = builtY(x, z, r, t); if (b > f) f = b; }
    COL[0] = f + CLEAR; return;
  }
  // outside the city: land mesh, what is built on it, and the water over it
  let h = landY(x, z), nat = 1; if (r < ro + QWALK.b && h < QWALK.y && h > LAND - 0.3) { h = QWALK.y; nat = 0; } if (sy > h) { h = sy; nat = 0; }
  const sa = abs(angd(t, PI / 2));
  if (sa < 0.9 && r < 660) {
    // harbour: stepped quays, south pier and its round head, breakwaters
    let q = -1e9;
    if (sa < QUAY_END && r > 444 && r < 487) q = quayY(r);
    else if (hypot(x, z - 608) < 16) q = 10.26;
    else if (r > 634 && r < 646 && sa > 8 * DEG && sa < 37 * DEG) q = 2.7;
    if (q > h) { h = q; nat = 0; }
    // the pier starts on the quays' top terrace: no way under it there
    if (abs(x) < SPOKE_W && z > PIER[0] && z < PIER[1]) { const py = pierY(z); if (h > 7.5) COL[0] = py + CLEAR; else deck(py, max(h, 0), y0); return; }
  } else if (x < -790 && x > -915) {
    // west quay: round terrace and the steps down to the sea
    const dx = x - WQ[0], dz = z - WQ[1], d = hypot(dx, dz);
    if (d < 52) {
      let q = -1e9;
      if (d < 24.4) q = 16.3;
      else { let a = atan2(dz, dx); if (a < 0) a += TAU; if (a > WQA0 && a < WQA1) q = max(16.3 - (d - 24) * 0.6, 1.54); }
      if (q > h) { h = q; nat = 0; }
    }
  }
  if (r < 900) { const b = builtY(x, z, r, t); if (b > h) { h = b; nat = 0; } }
  // sea, and the river in its valley
  let w = 0; if (z < RIV_Z0 && riverDist(x, z) < RIV_SHELF - 2) w = riverLevel(z); else if (x < -560) w = max(w, damWater(x, z));
  if (h < w) COL[0] = w + CLEAR_W; else COL[0] = h + CLEAR;
  COL[2] = nat;
}
// the bell over the far pyramid and the slime arms holding it (bellSolid, meshes.js): volumes, not heights. The camera, a
// ball, is pushed out of them the shortest way and keeps the speed it has along them.
let BE = null, bellOn = true, complexOn = true; const BELL_GAP = 1.1; // the ball's radius; the bell gets a little more, for its swing
function setBell(b) { BE = b; }
const byBell = (x, y, z) => BE !== null && bellOn && abs(x) < 112 && abs(z - BE.z) < 112 && y < BE.y + 200;
function pushBy(nx, ny, nz, d) { // out along a unit direction
  F[CX] += nx * d; F[CY] += ny * d; F[CZ] += nz * d;
  const v = F[VX] * nx + F[VY] * ny + F[VZ] * nz; if (v < 0) { F[VX] -= nx * v; F[VY] -= ny * v; F[VZ] -= nz * v; }
}
function bellPush() {
  const C = BE.caps, W = BE.rows;
  for (let it = 0; it < 4; it++) { // the deepest first; again, where two meet
    const x = F[CX], y = F[CY] - BE.y, z = F[CZ] - BE.z; let deep = 0.001, nx = 0, ny = 0, nz = 0;
    for (let i = 0; i < C.length; i += 8) {
      const bx = C[i + 3] - C[i], by = C[i + 4] - C[i + 1], bz = C[i + 5] - C[i + 2], px = x - C[i], py = y - C[i + 1], pz = z - C[i + 2];
      let t = (px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz + 1e-9); t = t < 0 ? 0 : t > 1 ? 1 : t;
      const qx = px - bx * t, qy = py - by * t, qz = pz - bz * t, r = C[i + 6] + (C[i + 7] - C[i + 6]) * t + BELL_GAP, d2 = qx * qx + qy * qy + qz * qz;
      if (d2 < r * r) { const d = sqrt(d2) + 1e-6; if (r - d > deep) { deep = r - d; nx = qx / d; ny = qy / d; nz = qz / d; } }
    }
    const g = BELL_GAP + 0.6, h = y - BELL_Y, H = BELL_TOP * BELL_K;
    if (h > -g && h < H + g) {
      const f = max(0, min(BELL_ROWS - 0.001, h / H * BELL_ROWS)), i = floor(f) * 2, k = f - floor(f), rx = (W[i] + (W[i + 2] - W[i]) * k) * BELL_K + g, rz = (W[i + 1] + (W[i + 3] - W[i + 1]) * k) * BELL_K + g, e = sqrt(x * x / (rx * rx) + z * z / (rz * rz)), d = sqrt(x * x + z * z) + 1e-6;
      if (e < 1) { const out = e > 0.01 ? d / e - d : min(rx, rz), foot = h + g, top = H + g - h, m = min(out, foot, top); if (m > deep) { deep = m; nx = ny = nz = 0; if (m === foot) ny = -1; else if (m === top) ny = 1; else { nx = x / d; nz = z / d; } } }
    }
    if (nx === 0 && ny === 0 && nz === 0) return;
    pushBy(nx, ny, nz, deep);
  }
}
// the far pyramid's complex and the great sphinx, a set each: the very triangles drawn, [mesh, x, y, z, yaw, scale] a piece (city.js). The camera, a ball, is
// pushed off any whose front it is on; from inside a wall (collision just turned on) it flies out freely. TR: 12 numbers
// a triangle, corners and unit normal; TC, TI: which triangles each TG-metre square of the plan holds
const TG = 6, BALL = 0.9, SETS = [];
function addSolids(list, on = () => true) { // on: whether it is solid now
  const TB = [1e9, 1e9, -1e9, -1e9, 0]; let n = 0; for (const [m] of list) n += m.ib.length / 3; const TR = new Float32Array(n * 12); n = 0;
  for (const [m, x, y, z, a, s = 1] of list) {
    const f = new Float32Array(m.vb), co = cos(a) * s, si = sin(a) * s;
    for (let i = 0; i < m.ib.length; i += 3) {
      const o = n * 12; for (let k = 0; k < 3; k++) { const v = m.ib[i + k] * 5, u = f[v], w = f[v + 2]; TR[o + k * 3] = x + u * co + w * si; TR[o + k * 3 + 1] = y + f[v + 1] * s; TR[o + k * 3 + 2] = z - u * si + w * co; }
      const ux = TR[o + 3] - TR[o], uy = TR[o + 4] - TR[o + 1], uz = TR[o + 5] - TR[o + 2], vx = TR[o + 6] - TR[o], vy = TR[o + 7] - TR[o + 1], vz = TR[o + 8] - TR[o + 2];
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, l = hypot(nx, ny, nz); if (l < 1e-6) continue;
      TR[o + 9] = nx / l; TR[o + 10] = ny / l; TR[o + 11] = nz / l; n++;
      for (let k = 0; k < 9; k += 3) { TB[0] = min(TB[0], TR[o + k]); TB[1] = min(TB[1], TR[o + k + 2]); TB[2] = max(TB[2], TR[o + k]); TB[3] = max(TB[3], TR[o + k + 2]); TB[4] = max(TB[4], TR[o + k + 1] + BALL); }
    }
  }
  TB[0] -= BALL; TB[1] -= BALL; TB[2] += BALL; TB[3] += BALL; const TW = ceil((TB[2] - TB[0]) / TG), H = ceil((TB[3] - TB[1]) / TG), TC = new Uint32Array(TW * H + 1);
  // the squares a triangle comes within BALL of; counted, then filled in
  const each = (fn) => { for (let t = 0; t < n; t++) {
    const o = t * 12, ax = TR[o], az = TR[o + 2], bx = TR[o + 3], bz = TR[o + 5], cx = TR[o + 6], cz = TR[o + 8], E = [ax, az, bx, bz, bx, bz, cx, cz, cx, cz, ax, az], s = (bx - ax) * (cz - az) - (bz - az) * (cx - ax) < 0 ? -1 : 1, far = TG * 0.7072 + BALL;
    const i0 = floor((min(ax, bx, cx) - BALL - TB[0]) / TG), i1 = min(TW - 1, floor((max(ax, bx, cx) + BALL - TB[0]) / TG)), j0 = floor((min(az, bz, cz) - BALL - TB[1]) / TG), j1 = min(H - 1, floor((max(az, bz, cz) + BALL - TB[1]) / TG));
    for (let j = max(0, j0); j <= j1; j++) for (let i = max(0, i0); i <= i1; i++) {
      const x = TB[0] + (i + 0.5) * TG, z = TB[1] + (j + 0.5) * TG; let out = false;
      for (let k = 0; k < 12; k += 4) { const dx = E[k + 2] - E[k], dz = E[k + 3] - E[k + 1]; if (s * (dx * (z - E[k + 1]) - dz * (x - E[k])) < -far * hypot(dx, dz) - 1e-6) out = true; }
      if (!out) fn(j * TW + i, t);
    }
  } };
  each((c) => { TC[c + 1]++; }); for (let c = 0; c < TW * H; c++) TC[c + 1] += TC[c];
  const TI = new Uint32Array(TC[TW * H]), at = TC.slice(); each((c, t) => { TI[at[c]++] = t; }); SETS.push({ TR, TC, TI, TW, TB, on });
}
const bySolids = (x, y, z) => { for (const S of SETS) { const B = S.TB; if (x > B[0] && x < B[2] && z > B[1] && z < B[3] && y < B[4] && S.on()) return S; } return null; }; // (whether it is among any)
function solidPush() {
  for (let it = 0; it < 6; it++) {
    const x = F[CX], y = F[CY], z = F[CZ]; let deep = 0.001, nx = 0, ny = 0, nz = 0;
    for (const S of SETS) { const { TR, TC, TI, TW, TB } = S; if (x <= TB[0] || x >= TB[2] || z <= TB[1] || z >= TB[3] || y >= TB[4] || !S.on()) continue; // (sets may overlap: the deepest of all of them counts)
    const c = floor((z - TB[1]) / TG) * TW + floor((x - TB[0]) / TG);
    for (let q = TC[c]; q < TC[c + 1]; q++) {
      const o = TI[q] * 12, px = x - TR[o], py = y - TR[o + 1], pz = z - TR[o + 2], h = px * TR[o + 9] + py * TR[o + 10] + pz * TR[o + 11]; if (h < 0 || h >= BALL) continue;
      // nearest point of the triangle: inside it, or on the nearest of its edges
      let d2 = 1e9, vx = 0, vy = 0, vz = 0, inside = true;
      for (let k = 0; k < 3; k++) {
        const a = o + k * 3, b = o + (k === 2 ? 0 : k * 3 + 3), ex = TR[b] - TR[a], ey = TR[b + 1] - TR[a + 1], ez = TR[b + 2] - TR[a + 2], wx = x - TR[a], wy = y - TR[a + 1], wz = z - TR[a + 2];
        if ((ey * wz - ez * wy) * TR[o + 9] + (ez * wx - ex * wz) * TR[o + 10] + (ex * wy - ey * wx) * TR[o + 11] >= 0) continue;
        inside = false; let t = (wx * ex + wy * ey + wz * ez) / (ex * ex + ey * ey + ez * ez + 1e-12); t = t < 0 ? 0 : t > 1 ? 1 : t;
        const rx = wx - ex * t, ry = wy - ey * t, rz = wz - ez * t, r2 = rx * rx + ry * ry + rz * rz; if (r2 < d2) { d2 = r2; vx = rx; vy = ry; vz = rz; }
      }
      if (inside) { if (BALL - h > deep) { deep = BALL - h; nx = TR[o + 9]; ny = TR[o + 10]; nz = TR[o + 11]; } }
      else if (d2 < BALL * BALL) { const d = sqrt(d2) + 1e-6; if (BALL - d > deep) { deep = BALL - d; nx = vx / d; ny = vy / d; nz = vz / d; } }
    } }
    if (nx === 0 && ny === 0 && nz === 0) return;
    pushBy(nx, ny, nz, deep);
  }
}
// move the camera from (px, py, pz) towards F[CX..CZ] (velocity F[VX..VZ]), correcting both in place. Natural ground
// lifts it; anything built higher than a stair step is a wall it slides along per axis. Long steps go in <= 2 m pieces,
// by the far pyramid <= 0.7 m: less than the ball, so that it never jumps through a face.
function collide(px, py, pz) {
  if (!landY) return;
  const tx = F[CX], ty = F[CY], tz = F[CZ], fine = byBell(tx, ty, tz) || bySolids(tx, ty, tz) || bySolids(px, py, pz), n = fine ? min(64, ceil(hypot(tx - px, ty - py, tz - pz) / 0.7)) : min(16, ceil(hypot(tx - px, tz - pz) / 2));
  if (n < 2) { collide1(px, py, pz); return; }
  let cx = px, cy = py, cz = pz, dx = (tx - px) / n, dz = (tz - pz) / n; const dy = (ty - py) / n;
  for (let i = 0; i < n; i++) {
    F[CX] = cx + dx; F[CY] = cy + dy; F[CZ] = cz + dz; collide1(cx, cy, cz);
    if (F[CX] === cx) dx = 0; if (F[CZ] === cz) dz = 0; // an axis that hit a wall stays there
    cx = F[CX]; cy = F[CY]; cz = F[CZ];
  }
}
function collide1(px, py, pz) {
  let x = F[CX], y = F[CY], z = F[CZ];
  const lift = 0.5 + 1.5 * hypot(x - px, z - pz);
  surfaceAt(x, z, py);
  if (COL[2] < 0.5 && COL[0] - y > lift) {
    surfaceAt(x, pz, py);
    if (COL[2] > 0.5 || COL[0] - y <= lift) { z = pz; F[VZ] = 0; }
    else {
      surfaceAt(px, z, py);
      if (COL[2] > 0.5 || COL[0] - y <= lift) { x = px; F[VX] = 0; }
      else { x = px; z = pz; F[VX] = 0; F[VZ] = 0; surfaceAt(x, z, py); }
    }
  }
  if (y < COL[0]) { y = COL[0]; if (F[VY] < 0) F[VY] = 0; } else if (y > COL[1]) { y = COL[1]; if (F[VY] > 0) F[VY] = 0; }
  F[CX] = x; F[CY] = y; F[CZ] = z;
  if (byBell(x, y, z)) bellPush();
  if (bySolids(F[CX], F[CY], F[CZ])) { solidPush(); if (F[CY] < COL[0]) F[CY] = COL[0]; }
}
