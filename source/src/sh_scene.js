// shaders 2/4: instancing, GPU culling, materials (G-buffer) and shadow casters
// material ids, shared by mesh generators and shaders
const M = { MARBLE: 0, PAVE: 1, PLASTER: 2, GOLD: 3, QUAY: 4, FLOOR: 5, WINDOW: 6, BARK: 7, ALLOY: 8, TRIM: 9, TERRAIN: 10, CORE: 11, TERRACE: 12, GROUND: 13, STEP: 14, ROCK: 15, FALL: 16, SEA: 17, SLIME: 18, SIGIL: 19, LEAF: 32 };
// leaf atlas tiles (material = M.LEAF + tile): crowns, then vines (TRAIL fringe, VLEAF / VBLOSSOM carpets)
const LT = { OLIVE: 0, BROAD: 1, PINE: 2, CYPRESS: 3, BLOSSOM: 4, HYDRANGEA: 5, TRAIL: 6, LAVENDER: 7, VLEAF: 8, VBLOSSOM: 9, FROND: 10, BLADE: 11 }; // (BLADE: all solid, for modelled leaves: left half leaf, right half flower)

// per view, a compute pass frustum-tests each instance, picks its LOD and appends it to that mesh's list, drawn with one
// indirect draw per mesh
const W_INST = /*wgsl*/`
struct Inst { p: vec4f, q: vec4f, tint: u32, ty: u32, rad: f32, sy: f32 }
`;
const W_CULL = W_COMMON + W_INST + /*wgsl*/`
struct MType { slot: vec4u, d: vec4f, e: vec4f } // slots of up to four LODs; d: two switch distances, far limit, thinning start; e.x: third switch distance
struct Args { ic: u32, n: atomic<u32>, fi: u32, bv: u32, first: u32 }
@group(0) @binding(0) var<uniform> view: View;
@group(0) @binding(1) var<storage, read> inst: array<Inst>;
@group(0) @binding(2) var<storage, read> types: array<MType>;
@group(0) @binding(3) var<storage, read_write> args: array<Args>;
@group(0) @binding(4) var<storage, read_write> vis: array<u32>;
const NONE = 0xffffffffu;
fn emit(slot: u32, i: u32, f: f32, inv: u32) {
  if (slot == NONE || f <= 0.) { return; }
  let k = atomicAdd(&args[slot].n, 1u);
  vis[args[slot].first + k] = i | (u32(sat(f) * 127.) << 24u) | (inv << 31u);
}
@compute @workgroup_size(64) fn reset(@builtin(global_invocation_id) id: vec3u) { if (id.x < arrayLength(&args)) { atomicStore(&args[id.x].n, 0u); } }
@compute @workgroup_size(64) fn cull(@builtin(global_invocation_id) id: vec3u) {
  let i = id.x; if (i >= arrayLength(&inst)) { return; }
  let it = inst[i]; let mt = types[it.ty]; let c = it.p.xyz;
  for (var k = 0; k < 6; k++) { if (dot(view.planes[k].xyz, c) + view.planes[k].w < -it.rad) { return; } }
  let d = max(max(distance(view.lodc.xyz, c) - it.rad * .5, 0.) * view.misc.z, view.lodb.x);
  // gone beyond the far limit; lodc.w removes the level's LOD scale here, so far forests stay on Medium/Low
  var f = sat((mt.d.z - d * view.lodc.w) / (mt.d.z * .08));
  // small things thin out with distance, each by its own threshold (+1: whole until the density drops below it)
  if (mt.d.w > 0.) { let keep = 1. - .8 * sat((d - mt.d.w) / (mt.d.w * 2.5)); let h = fract(f32(i) * .6180339 + .37); f *= sat((keep - h) * 40. + 1.); }
  if (f <= 0.) { return; }
  // LOD and the next switch distance; each instance switches +-13% off, so changes never sweep a grove as one ring
  let dl = d * (.87 + .26 * fract(f32(i) * .7548777));
  var lv = 0; var edge = mt.d.x;
  if (dl >= mt.d.x && mt.slot.y != NONE) { lv = 1; edge = mt.d.y; if (dl >= mt.d.y && mt.slot.z != NONE) { lv = 2; edge = mt.e.x; if (dl >= mt.e.x && mt.slot.w != NONE) { lv = 3; } } }
  let cur = mt.slot[lv]; var nxt = NONE; if (lv < 3) { nxt = mt.slot[lv + 1]; }
  // cross-fade over the last 22% before each switch with complementary dithers (fixed dither in shadow views)
  if (nxt != NONE && dl > edge * .78) { let t = (dl - edge * .78) / (edge * .22); emit(cur, i, min(f, 1. - t), 0u); emit(nxt, i, min(f, t), 1u); }
  else { emit(cur, i, f, 0u); }
}
`;

// vertex stage shared by all instanced geometry
const W_SCENE_VS = W_COMMON + W_INST + /*wgsl*/`
@group(0) @binding(0) var<uniform> view: View;
@group(0) @binding(1) var sRep: sampler;
@group(0) @binding(2) var sLin: sampler;
@group(0) @binding(3) var<storage, read> inst: array<Inst>;
@group(0) @binding(4) var<storage, read> vis: array<u32>;
@group(0) @binding(5) var tNoiseA: texture_2d<f32>;
@group(0) @binding(6) var tNoiseN: texture_2d<f32>;
@group(0) @binding(7) var tLeaf: texture_2d<f32>;
@group(0) @binding(8) var tMap: texture_2d<f32>;
@group(0) @binding(9) var tLand: texture_2d<f32>;
struct VI { @location(0) pos: vec3f, @location(1) nrm: vec4f, @location(2) ext: vec4f, @builtin(instance_index) ii: u32 }
struct VO {
  ${INV}@builtin(position) clip: vec4f, @location(0) wp: vec3f, @location(1) n: vec3f, @location(2) uv: vec3f, @location(3) ao: f32,
  @location(4) tint: vec4f, @location(5) @interpolate(flat) mi: vec2u, @location(6) lp: vec3f, @location(7) @interpolate(flat) q: vec4f, @location(8) @interpolate(flat) sc: vec4f,
}
// gentle west breeze: plants lean in slow waves that travel across the city
fn sway(wp: vec3f, h: f32, ph: f32, leaf: bool) -> vec3f {
  let t = view.cam.w; let g = dot(wp.xz, vec2f(.05, .021)) - t * .55;
  let b = sq(min(abs(h), 22.) / 13.) * (.16 + .13 * sin(g) + .06 * sin(g * 2.3 + 1.7));
  var o = vec3f(b * .94, -b * b * .04, b * .34);
  if (leaf) { let f = sin(t * 2.6 + ph * 43. + wp.x * .9 + wp.z * .7) * .022 * sat(abs(h) * .4); o += vec3f(f, f * .6, -f * .7); }
  return o * view.misc.w;
}
// sea swell: four trains from the south-west (xy wave vector, z height, w angular speed), each faded where the mesh
// (vertex) or pixel (fragment) can't resolve it. Returns height and slope.
const SEAW = array<vec4f, 4>(vec4f(.159, -.092, .2, 1.34), vec4f(.15, -.26, .12, 1.72), vec4f(.473, .082, .065, 2.17), vec4f(.157, -.77, .035, 2.77));
fn seaWave(p: vec2f, fade: vec4f) -> vec3f {
  var o = vec3f(0.); let t = view.cam.w; let calm = mix(.4, 1., ss(480., 950., length(p))); // sheltered near the city
  for (var k = 0; k < 4; k++) { let w = SEAW[k]; let ph = dot(w.xy, p) - w.w * t; let a = w.z * fade[k] * calm; o += vec3f(a * sin(ph), w.xy * (a * cos(ph))); }
  return o;
}
// the oracle's dead tree: its boughs give in the wind, the more the farther out; l: from its trunk's foot
const DEADTREE = vec3f(${(ORACLE.x + ORC_TREE[0]).toFixed(2)}, ${ORACLE.y.toFixed(2)}, ${(ORACLE.z + ORC_TREE[1]).toFixed(2)});
fn gust() -> f32 { let t = view.cam.w; return .65 + .25 * sin(t * .23) + .1 * sin(t * .61 + 2.); }
fn deadSway(l: vec3f) -> vec3f {
  let t = view.cam.w; let w = ss(1.6, 5., l.y) * sq(min(length(l - vec3f(0., 2., 0.)) / 11., 1.2)); let g = t * .95 - dot(l.xz, vec2f(.09, .04)); let b = gust() * (.1 + .24 * sin(g) + .06 * sin(g * 2.3 + 1.7));
  return (vec3f(b * .94, -.12 * b, b * .34) + .05 * vec3f(sin(t * 2.1 + l.y * .6 + l.z * .5), sin(t * 1.7 + l.x * .55), sin(t * 1.9 + l.x * .5 - l.y * .4))) * w * view.misc.w;
}
// the bell over the far pyramid hangs by its ring and swings a little (still while baking shadows); the ring gives with it
fn bellShift() -> vec3f { let t = view.cam.w; return vec3f(.15 * sin(t * .43 + 1.), .1 * sin(t * 1.02), .45 * sin(t * .51 - .5)) * view.misc.w; }
// the words circling the bell (meshSigils): each on a ring of its own, tipped a little, its letters strung along the curve,
// turning with it, coming and going one by one; sparks rise among them. xyz: the card's corner, w: how much it shows
fn sgH(x: f32) -> f32 { return fract(sin(x * 127.1 + 11.7) * 43758.5453); }
fn sigilAt(at: vec3f, c2: vec2f, i: f32, k0: f32, n: f32, spark: bool) -> vec4f {
  // the ring: radius, half height, share of the bell's size, letters' size, turn (rad/s; the hands' against the bell's)
  let hand = k0 >= 16.; let R = select(27., 17., hand); let H = select(25., 11., hand); let m = R / 27.; let z = select(1., 1.04, hand); let turn = select(.15, -.24, hand);
  let k = k0 + select(0., 40., hand && at.x > 0.); // the two hands differ
  let tm = view.cam.w; let right = view.right.xyz; let up = view.up.xyz;
  if (spark) {
    let P = 5. + 4. * sgH(k); let t = tm / P + sgH(k + .3); let u = fract(t); let s = k + 31. * floor(t); let w = sgH(s) * 6.2832; let r = R * (.5 + .7 * sgH(s + .1));
    let c = at + vec3f(cos(w + u * sign(turn)) * r, (sgH(s + .2) * 2. - 1.2) * H + u * H * .88, sin(w + u * sign(turn)) * r); return vec4f(c + (right * c2.x + up * c2.y) * .28 * sqrt(z), .9 * ss(0., .15, u) * (1. - ss(.5, 1., u)));
  }
  let t = tm / 14. + k0 / select(8., 6., hand); let u = fract(t) * 14.; let s = k + 17. * floor(t); let j = s * 3.1 + i * 7.7;
  let lv = fract(k * .618 + sgH(s + .7) * .1); let r = R + (7. * lv + 3. * sgH(s + .4)) * m; let sz = 2.7 * z * (.75 + .55 * sgH(j));
  let w = k * 2.4 + floor(t) * .9 + tm * turn - (i - (n - 1.) * .5 + (sgH(j + .2) - .5) * .5) * 7.4 * z / r;
  let c = at + vec3f(cos(w) * r, (lv * 2. - 1.) * H + ((sgH(j + .4) - .5) * 7. + sin(w + sgH(s + .5) * 6.2832) * 5. + sin(tm * .5 + j) * .6) * m, sin(w) * r);
  let tg = vec3f(sin(w), 0., -cos(w)); let rt = normalize(tg * select(1., -1., dot(tg, right) < 0.) + right * .45); // along the ring, never quite edge-on
  let i0 = i * .22 + sgH(j + .6) * .5; let q = (sgH(j + .8) - .5) * .6 + .12 * sin(tm * .7 + j);
  let e = vec2f(c2.x * cos(q) - c2.y * sin(q), c2.x * sin(q) + c2.y * cos(q)) * sz;
  return vec4f(c + rt * e.x + up * e.y, ss(i0, i0 + 1.3, u) * (1. - ss(9.4 + i0 * .8, 11. + i0 * .8, u)));
}
fn transform(v: VI) -> VO {
  let e = vis[v.ii]; let it = inst[e & 0xffffffu];
  let mat = u32(v.ext.x * 255. + .5);
  let s = vec3f(it.p.w, it.p.w * it.sy, it.p.w);
  var lp = v.pos * s; var vn = v.nrm.xyz;
  var q = it.q; var org = it.p.xyz;
  if (mat == 0u && v.ext.w > .99) {
    // podium crystals hover and turn on their own slow clocks (misc.w = 0 while baking shadows: middle height)
    let ph = org.x * .37 + org.z * .61; let t = view.cam.w * view.misc.w; let h = (t * .11 + ph) * .5;
    org.y += .85 + .5 * sin(t * .8 + ph) * view.misc.w; q = qmul(q, vec4f(0., sin(h), 0., cos(h)));
  }
  if (mat == 3u && (it.tint >> 24u) == 254u) {
    let t = view.cam.w; let a = vec2f(.013 * sin(t * .51), .006 * sin(t * .43 + 1.)) * view.misc.w; let w = normalize(vec4f(a.x, 0., a.y, 1.)); // half angles: 1.5 and .7 degrees
    let ring = vec3f(0., 1.5665 * it.p.w, 0.); q = qmul(w, q); org += ring + bellShift() - qrot(w, ring);
  }
  if (it.tint == 0xfdffffffu) { let t = view.cam.w; let ph = org.x + org.z; q = qmul(normalize(vec4f(.011 * sin(t * .8 + ph) * view.misc.w, 0., .005 * sin(t * .55 + ph * 1.7) * view.misc.w, 1.)), q); org.y += .06 * sin(t * .9 + ph) * view.misc.w;
    if (org.y < 1.) { let sw = seaWave(org.xz, vec4f(1., 1., .5, 0.)) * view.misc.w; org.y += sw.x; q = qmul(normalize(vec4f(-.4 * sw.z, 0., .4 * sw.y, 1.)), q); } } // (a boat, rocking; on the sea it rides the swell, or its low deck would be awash)
  if (it.tint == 0xfbffffffu) { // a charm in that tree: its knot goes with the bough, it swings from there as slowly as its cord is long
    let t = view.cam.w; let ph = org.x * 1.7 + org.z * 2.3; let k = sqrt(9.8 / max(it.rad, .6)); let a = gust() * vec2f(.05 * sin(t * k * .97 + ph * 1.3), .02 + .1 * sin(t * k + ph)); org += deadSway(org - DEADTREE);
    q = normalize(vec4f(vec3f(a.x, .5 * sin(t * .43 + ph) + .2 * sin(t * 1.1 + ph * 2.), a.y) * .5 * view.misc.w, 1.));
  }
  if ((it.tint >> 24u) == 250u) { // the strings under its shelter swing from their hooks; the cord slung between the two only to and fro about them
    let t = view.cam.w; let ph = org.x * 2.1 + it.rad * 3.; let k = sqrt(9.8 / max(it.rad, .6)); let a = gust() * (vec2f(.11, .08) * vec2f(sin(t * k * .96 + ph), sin(t * k + ph * 1.7)) + vec2f(.04, .03) * sin(t * .5 + ph));
    q = normalize(vec4f(select(vec3f(a.x * 1.3, 0., 0.), vec3f(a.x, .35 * sin(t * .47 + ph) + .15 * sin(t * 1.2 + ph * 2.), a.y), (it.tint & 1u) == 1u) * .5 * view.misc.w, 1.));
  }
  if (mat == 2u && (it.tint >> 24u) == 249u) { // bees (meshBees): each about its own point, flown round the middle of them all, its head the way it goes
    let c = round(lp / 4.); let l = lp - c * 4.; let ph = vec3f(fract(sin(dot(c, vec3f(12.9, 78.2, 37.7)) + org.x) * 437.585), fract(sin(dot(c, vec3f(39.3, 11.1, 83.1)) + org.z) * 268.31), fract(sin(dot(c, vec3f(73.1, 52.2, 9.7)) + org.x * .7) * 193.17)) * 6.2832;
    let t = view.cam.w * view.misc.w * (.8 + .06 * ph.x); let far = vec3f(vec3u(it.tint, it.tint >> 8u, it.tint >> 16u) & vec3u(255u)) / 16.; let a0 = t * vec3f(.31, .83, .37) + ph; let a1 = t * vec3f(.87, 1.9, 1.03) + ph.yzx; let a2 = t * vec3f(4.1, 5.3, 4.7) + ph.zxy;
    let go = far * (cos(a0) * vec3f(.31, .83, .37) * .7 + cos(a1) * vec3f(.87, 1.9, 1.03) * .3) + .05 * cos(a2) * vec3f(4.1, 5.3, 4.7); let d = normalize(vec2f(go.x, go.z) + vec2f(1e-4, 0.)); let wing = max(abs(l.z) - .03, 0.) * sin(view.cam.w * 61. + ph.x * 9.);
    lp = far * (sin(a0) * .7 + sin(a1) * .3) + .05 * sin(a2) + vec3f(l.x * d.x - l.z * d.y, l.y + wing, l.x * d.y + l.z * d.x); vn = vec3f(vn.x * d.x - vn.z * d.y, vn.y, vn.x * d.y + vn.z * d.x);
  }
  if (mat == 2u && (it.tint >> 24u) == 248u) { // the pool's fish (meshPoolFish): each round it in an oval of its own, now slower, now quicker, its tail beating
    let c = round(lp / 4.); let l = lp - c * 4.; let k = (c.x + 1.) + (c.z + 1.) * 3.; let t = view.cam.w * view.misc.w; let far = vec2f(vec2u(it.tint, it.tint >> 8u) & vec2u(255u)) / 16. * (.46 + .035 * ((k * 3.) % 7.) + .02 * sin(t * .19 + k * 2.));
    let a = k * .9 + t * .1 + .32 * sin(t * .27 + k * 1.9); let d = normalize(vec2f(-far.x * sin(a), far.y * cos(a))); let z = l.z + sin(view.cam.w * 6.5 + k * 5. + l.x * 14.) * .16 * max(.06 - l.x, 0.) * view.misc.w;
    lp = vec3f(far.x * cos(a) + l.x * d.x - z * d.y, l.y - f32((it.tint >> 16u) & 255u) * .01 + .035 * sin(t * .4 + k * 2.3), far.y * sin(a) + l.x * d.y + z * d.x); vn = vec3f(vn.x * d.x - vn.z * d.y, vn.y, vn.x * d.y + vn.z * d.x);
  }
  var wp = org + qrot(q, lp); if (it.tint == 0xfcffffffu) { wp += deadSway(lp); }
  if (mat == 17u) {
    // the sea's rings follow the camera; each train fades where the rings get too coarse
    wp = vec3f(lp.x + view.lodc.x, 0., lp.z + view.lodc.z);
    wp.y = seaWave(wp.xz, clamp(vec4f(2.) - length(lp.xz) * ${((SEA_GROW - 1) * SEAK).toFixed(4)} * vec4f(.1765, .2857, .4615, .75), vec4f(0.), vec4f(1.))).x;
  }
  var sgA = 0.;
  if (mat == 18u) {
    // slime: swellings creep down it (ea: how far it swells)
    let t = view.cam.w * view.misc.w; let p = wp; let a = v.ext.y * 4.25; let nn = qrot(q, v.nrm.xyz);
    wp += nn * min(.34 * a, .5) * (pow(.5 + .5 * sin(p.y * .75 + t * 1.5 + 2.2 * sin(p.x * .21 + p.z * .33)), 3.) + .5 * pow(.5 + .5 * sin(p.y * 1.7 + t * 2.6 + p.z * .6 - p.x * .4), 2.) - .45);
    wp += bellShift() * v.ext.z; // the rope goes with the bell's ring
  }
  if (mat == 19u) { let g = sigilAt(org, v.pos.xy, v.pos.z, floor(v.ext.y * 255. + .5), floor(v.ext.z * 255. + .5), v.ext.w > .99); wp = g.xyz; sgA = g.w; }
  if (mat == 7u || mat == 11u || mat >= 32u) { wp += sway(wp, lp.y, v.ext.w, mat >= 32u); }
  var n = qrot(q, vn / s);
  if (mat == 8u) {
    // hovering craft loop around the rings; moored ones only bob
    let sd = f32(it.tint >> 24u) / 255.; let r = length(it.p.xz); let t = view.cam.w;
    if (r < 450.) { let a = t * (5. + 5. * sd) / r * (1. + .3 * sin(t * .05 + sd * 20.)) * view.misc.w; let c = cos(a); let sn = sin(a); wp = vec3f(wp.x * c - wp.z * sn, wp.y, wp.x * sn + wp.z * c); n = vec3f(n.x * c - n.z * sn, n.y, n.x * sn + n.z * c); }
    wp.y += sin(t * .7 + sd * 40.) * .22 * view.misc.w;
  }
  var o: VO;
  o.clip = view.vp * vec4f(wp, 1.); o.wp = wp; o.n = n; o.uv = v.ext.yzw; o.ao = v.nrm.w;
  if (mat == 19u) { o.uv = vec3f(v.pos.xy, v.ext.w * 255.); o.ao = sgA; }
  o.tint = unpack4x8unorm(it.tint); o.mi = vec2u(mat, e >> 24u); o.lp = v.pos; o.q = q; o.sc = vec4f(s, it.rad);
  // Low: LODs swap at mid-fade instead of dissolving; the hidden one collapses to a point here, so no fragment shader
  // needs a discard (phone GPUs only reject hidden fragments early for shaders that never discard)
  if (LV > 1) { if (((e >> 24u) & 127u) < 64u) { o.clip = vec4f(2., 2., 2., 1.); } o.mi.y = 127u; }
  return o;
}
@vertex fn vs(v: VI) -> VO { return transform(v); }
// is this a vine tile (foliage lying on a surface)?
fn onWall(tile: u32) -> bool { return tile == 6u || tile == 8u || tile == 9u; }
// how much of a leaf card counts at uv: crowns fade over the outer quarter, vines all but a thin margin
fn cardRim(uv: vec2f, tile: u32) -> f32 { let q = abs(uv - .5) * 2.; return 1. - ss(select(.72, .95, onWall(tile) || tile == 10u), 1., max(q.x, q.y)); }
// card uv in the atlas (4 x 3 tiles with a thin margin)
fn atlasUV(tile: u32, uv: vec2f) -> vec2f { return (vec2f(f32(tile % 4u), f32(tile / 4u)) + uv * .98 + .01) / vec2f(4., 3.); }
`;

// shadow casters (depth only)
const W_SHADOW = W_SCENE_VS + /*wgsl*/`
// foliage casts by coverage: the atlas is read near the mip matching the shadow texel, so the cutout becomes the
// sprig's soft shape and doesn't crawl in the wind
@fragment fn fsLeaf(i: VO) {
  let tile = max(i.mi.x, 32u) - 32u;
  // mip chosen by hand for one trilinear tap (the shared sampler is anisotropic, wasted here)
  let lv = max(log2(max(length(dpdx(i.uv.xy)), length(dpdy(i.uv.xy))) * ${502 * LEAFPX / 512}.) - .7, 0.);
  let a = textureSampleLevel(tLeaf, sLin, atlasUV(tile, i.uv.xy), lv).a * cardRim(i.uv.xy, tile);
  if (i.mi.x >= 32u && a < select(.27, .36, onWall(tile))) { discard; }
  // LOD cross-fade with the G-buffer's dither, fixed to map texels so the filter blends it
  let fb = i.mi.y;
  if ((fb & 127u) != 127u) { let f = f32(fb & 127u) / 127.; let d = fract(dot(floor(i.clip.xy), vec2f(.7548777, .5698403))); if ((fb & 128u) != 0u) { if (d < 1. - f) { discard; } } else if (d >= f) { discard; } }
}
// crystal and glass cast a checkerboard the soft filter turns into a pale shadow
@fragment fn fsCrystal(i: VO) { let p = vec2u(i.clip.xy); if (((p.x + p.y) & 1u) == 0u) { discard; } }
@fragment fn fsGlass(i: VO) { let p = vec2u(i.clip.xy); if ((p.x & 1u) + (p.y & 1u) != 0u) { discard; } }
`;

// materials: fills the G-buffer
const W_GBUF =W_SCENE_VS + /*wgsl*/`
override REFL = false; // the mirror view drops everything below the water
struct GO { @location(0) a: vec4f, @location(1) n: vec4f, @location(2) m: vec4f }
struct Mt { alb: vec3f, rough: f32, metal: f32, inlay: f32, nb: vec3f, trans: f32 }
// triplanar noise: seamless on any wall, detail fades with the mips
fn triW(n: vec3f) -> vec3f { var w = pow(abs(n), vec3f(6.)); return w / (w.x + w.y + w.z); }
fn tri(t: texture_2d<f32>, p: vec3f, dx: vec3f, dy: vec3f, w: vec3f, s: f32) -> vec4f {
  var c = vec4f(0.);
  if (w.x > .02) { c += w.x * textureSampleGrad(t, sRep, p.zy * s, dx.zy * s, dy.zy * s); }
  if (w.y > .02) { c += w.y * textureSampleGrad(t, sRep, p.xz * s, dx.xz * s, dy.xz * s); }
  if (w.z > .02) { c += w.z * textureSampleGrad(t, sRep, p.xy * s, dx.xy * s, dy.xy * s); }
  return c;
}
// bump from the slope texture (rg or ba) as a world-space tilt
fn triN(p: vec3f, dx: vec3f, dy: vec3f, w: vec3f, s: f32, rock: bool) -> vec3f {
  var o = vec3f(0.);
  if (w.x > .02) { let c = textureSampleGrad(tNoiseN, sRep, p.zy * s, dx.zy * s, dy.zy * s); let g = select(c.rg, c.ba, rock) - .5; o += w.x * vec3f(0., g.y, g.x); }
  if (w.y > .02) { let c = textureSampleGrad(tNoiseN, sRep, p.xz * s, dx.xz * s, dy.xz * s); let g = select(c.rg, c.ba, rock) - .5; o += w.y * vec3f(g.x, 0., g.y); }
  if (w.z > .02) { let c = textureSampleGrad(tNoiseN, sRep, p.xy * s, dx.xy * s, dy.xy * s); let g = select(c.rg, c.ba, rock) - .5; o += w.z * vec3f(g.x, g.y, 0.); }
  return o;
}
// coverage of a line (half width hw, distance d) for a pixel fw wide: thin lines fade instead of aliasing
fn line(d: f32, hw: f32, fw: f32) -> f32 { return sat((min(d + fw * .5, hw) - max(d - fw * .5, -hw)) / fw); }
const MARB = vec3f(.8, .65, .46); // golden sandstone
// hieroglyphs: signs 0.36 m high in columns 0.5 m apart, ruled between; u runs along the wall, v up. Returns coverage
fn glyphs(p: vec3f, N: vec3f, fw: f32) -> f32 {
  let T = normalize(vec2f(-N.z, N.x) + vec2f(1e-5, 0.)); let u = dot(p.xz, T); let v = p.y;
  let fade = sat(1. - fw / .05); if (fade <= 0.) { return 0.; }
  let cw = .5; let ch = .4; let col = floor(u / cw); let fu = fract(u / cw) * cw;
  let rule = 1. - ss(0., fw + .012, abs(fu - .02)); // ruled line between columns
  // registers: a deep cut band every 5 rows and a frame every 4 columns, so the signs read as framed panels
  let rb = fract(v / (ch * 5.)) * ch * 5.; let pb = fract(u / (cw * 4.)) * cw * 4.;
  let frame = max(1. - ss(0., fw + .03, abs(rb - .04)), (1. - ss(0., fw + .025, abs(pb - .035))) * .85) * fade;
  if (rb < .1 || pb < .08) { return frame; }
  let row = floor(v / ch); let f = vec2f((fu - .26) / .36, (fract(v / ch) - .5) * ch / .36);
  let h = h22(vec2f(col, row) + 11.); let k = u32(h.x * 13.);
  if (h.y < .12) { return max(rule * .5 * fade, frame); } // a gap between words
  var d = 1.;
  if (k == 0u) { d = abs(length(f) - .3) - .07; } // sun disc
  else if (k == 1u) { d = max(abs(f.x) - .42, abs(f.y) - .08); } // flat bar
  else if (k == 2u) { d = min(max(abs(f.x) - .07, abs(f.y) - .42), length(f - vec2f(.05, .32)) - .12); } // reed leaf
  else if (k == 3u) { d = max(length(f + vec2f(0., .15)) - .36, -(f.y + .15)); } // loaf
  else if (k == 4u) { let z = f.y - .1 * sin(f.x * 22.); d = max(abs(z) - .05, abs(f.x) - .42); } // water
  else if (k == 5u) { d = max(max(abs(f.x) - .3, abs(f.y) - .38), -max(abs(f.x) - .17, abs(f.y + .08) - .3)); } // house plan
  else if (k == 6u) { d = min(length((f - vec2f(-.05, -.08)) * vec2f(1., 1.9)) - .28, min(length(f - vec2f(.22, .2)) - .1, max(abs(f.x + .05) - .05, abs(f.y + .36) - .08))); } // bird
  else if (k == 7u) { d = min(abs(length(f - vec2f(0., .18)) - .15) - .05, max(abs(f.x) - .05, abs(f.y + .18) - .26)); d = min(d, max(abs(f.x) - .26, abs(f.y - .0) - .05)); } // ankh
  else if (k == 8u) { d = min(length(f - vec2f(0., .2)) - .14, max(abs(f.x) - .05, abs(f.y + .1) - .3)); } // standing figure
  else if (k == 9u) { d = min(abs(length((f - vec2f(0., .05)) * vec2f(1., 2.4)) - .32) - .05, length(f - vec2f(0., .05)) - .08); d = min(d, max(abs(f.x + .05) - .04, abs(f.y + .2) - .14)); } // eye
  else if (k == 10u) { let z = f.x - .12 * sin(f.y * 9.); d = max(abs(z) - .05, abs(f.y) - .4); d = min(d, length(f - vec2f(.1, .38)) - .08); } // cobra
  else if (k == 11u) { d = abs(length(f * vec2f(2.2, 1.)) - .38) - .05; } // feather
  else { d = min(max(abs(f.x) - .4, abs(f.y + .3) - .06), min(max(abs(f.x + .2) - .05, abs(f.y) - .3), max(abs(f.x - .2) - .05, abs(f.y) - .3))); } // shrine
  return max(max(1. - ss(-fw * 1.5 - .003, fw * 1.5 + .003, d * .36), rule * .5) * fade, frame);
}
var<private> gVein: f32; // how veined the last marble() sample was
fn marble(p: vec3f, dx: vec3f, dy: vec3f, w: vec3f, off: vec3f) -> vec4f { // rgb colour factor, a grain
  let A = tri(tNoiseA, p + off, dx, dy, w, .21); let B = tri(tNoiseA, p, dx, dy, w, 1.9); let C = tri(tNoiseA, p + off.zxy, dx, dy, w, .047);
  let v = A.b * .85 + .15 * ss(.5, .75, B.b); gVein = v;
  var c = vec3f(1. - .07 * (C.r - .5) - .05 * (A.r - .5) - .03 * (B.a - .5));
  c = mix(c, vec3f(.88, .77, .66), v * .22); // faint iron-stained bedding in the sandstone
  c *= mix(vec3f(1.), vec3f(1.05, .97, .88), ss(.4, .65, C.r)); // ochre and pale drifts
  return vec4f(c, B.a);
}
// polished paving, 2 m modules: rings and radials near the centre, a grid further out; gold inlay lines
fn pave(p: vec3f, dx: vec3f, dy: vec3f, fw: f32, n: vec3f) -> Mt {
  let r = length(p.xz); let th = atan2(p.z, p.x);
  var jd: f32; var cell: vec2f;
  if (r < 432.) {
    let ri = floor(r / 2.); let nt = max(6., round(PI * (2. * ri + 1.))); let a = th / (2. * PI) * nt + .5 * (ri % 2.);
    jd = min(min(fract(r / 2.), 1. - fract(r / 2.)) * 2., min(fract(a), 1. - fract(a)) * 2. * PI * r / nt); cell = vec2f(ri, floor(a));
  } else { let g = p.xz / 2.; let f = min(fract(g), 1. - fract(g)) * 2.; jd = min(f.x, f.y); cell = floor(g); }
  let hs = h22(cell + 3.);
  let w = triW(n); let m = marble(p, dx, dy, w, vec3f(hs.x, 0., hs.y) * 40.);
  var o: Mt; o.alb = vec3f(.78, .65, .48) * m.rgb * (.9 + .2 * hs.x); o.rough = .42 + .14 * m.a + .1 * hs.y; o.metal = 0.; o.trans = 0.;
  o.nb = triN(p, dx, dy, w, 2.3, false) * .08;
  o.alb = mix(o.alb, o.alb * vec3f(.88, .78, .68), gVein * .45); // worn slabs show their bedding
  let j = line(jd, .005, fw); o.alb *= 1. - .5 * j; o.rough = mix(o.rough, .7, j);
  // inlay: 12 radials and rings on the podium, lines along the six spokes
  let a12 = (fract(th / (PI / 6.) + .5) - .5) * (PI / 6.); let a6 = (fract((th - PI * .5) / (PI / 3.) + .5) - .5) * (PI / 3.);
  let lat = abs(r * sin(a6)); var il = 0.;
  if (r < 58.5 && r > 40.5) { il = max(il, line(abs(r * sin(a12)), .07, fw)); il = max(il, line(min(min(abs(r - 43.), abs(r - 50.5)), abs(r - 56.5)), .09, fw)); }
  if (r > 58.5 && r < 86.) { il = max(il, line(min(abs(r - 64.2), abs(r - 77.7)), .08, fw)); }
  if (r > 60. && r < 740. && lat < 6.9 && cos(a6) > 0.) { il = max(il, line(min(abs(lat - 2.4), abs(lat - 5.6)), .055, fw)); if (abs(th - PI * .5) < .5) { il = max(il, line(lat, .09, fw)); } }
  o.inlay = il; o.alb = mix(o.alb, vec3f(.95, .68, .25), il); o.metal = il * .45; o.rough = mix(o.rough, .34, il);
  return o;
}
// city ground: paving where the map says, else lawn, beds and flagstone paths
fn ground(p: vec3f, dx: vec3f, dy: vec3f, fw: f32, n: vec3f) -> Mt {
  let muv = p.xz / 2048. + .5; let mp = textureSampleGrad(tMap, sLin, muv, dx.xz / 2048., dy.xz / 2048.);
  let w = vec3f(0., 1., 0.);
  let A = tri(tNoiseA, p, dx, dy, w, .45); let B = tri(tNoiseA, p, dx, dy, w, 2.7);
  let edge = (A.r - .5) * .5 + (B.a - .5) * .25;
  if (mp.r + edge * .18 > .5) { return pave(p, dx, dy, fw, n); }
  var o: Mt; o.metal = 0.; o.inlay = 0.; o.trans = 0.;
  let C = tri(tNoiseA, p, dx, dy, w, .06);
  o.alb = mix(vec3f(.07, .115, .035), vec3f(.15, .18, .06), ss(.3, .7, C.r + (A.g - .3) * .4)) * (.7 + .6 * B.a) * (.85 + .3 * A.a); o.rough = .85;
  o.nb = triN(p, dx, dy, w, 1.4, true) * .5;
  // sand has blown in over the old lawns; they stay green only around the watered beds and trees
  let dsand = mix(vec3f(.65, .5, .33), vec3f(.73, .59, .41), ss(.3, .7, A.r)) * (.9 + .2 * B.a) * (.94 + .12 * C.g);
  let keep = ss(.3, .6, mp.g * .75 + (C.r - .5) * .7 + (A.g - .3) * .3);
  o.alb = mix(dsand, o.alb, keep); o.rough = mix(.93, .85, keep);
  o.nb = mix(vec3f(.36, 0., .93) * cos((p.x * .36 + p.z * .93) * 15. + A.r * 7.) * .3 * sat(1. - fw / .15), o.nb, keep);
  // planting beds: dark soil
  let bed = ss(.42, .58, mp.g + edge); o.alb = mix(o.alb, mix(vec3f(.15, .11, .075), vec3f(.07, .11, .04), ss(.4, .6, A.r)) * (.6 + .8 * B.a), bed);
  // paths: pale flagstones, grass in the gaps
  let path = ss(.3, .7, mp.b + edge * 1.1);
  if (path > 0.) {
    let cl = tri(tNoiseA, p, dx, dy, w, .9).g; let st = ss(.035, .09, cl) ; let m = marble(p, dx, dy, w, vec3f(0.));
    let stone = vec3f(.7, .66, .58) * m.rgb * (.85 + .3 * A.r);
    o.alb = mix(o.alb, mix(o.alb * .8, stone, st), path); o.rough = mix(o.rough, mix(.9, .5, st), path); o.nb = mix(o.nb, o.nb * .3, path * st);
  }
  return o;
}
// land beyond the canals: pasture, fields, tracks, limestone, forest floor, river banks, beaches, sea bed.
// tv (meshTerrain): steepness, river proximity, hollow or crest.
fn terrain(p: vec3f, dx: vec3f, dy: vec3f, fw: f32, n: vec3f, tv: vec3f) -> Mt {
  var o: Mt; o.metal = 0.; o.inlay = 0.; o.trans = 0.;
  let w = triW(n); let r = length(p.xz); let th = atan2(p.z, p.x); let h = p.y; let up = vec3f(0., 1., 0.);
  // noise at five scales: R 80 m, L 20 m, M 5 m, A 1 m, B grain
  let R = tri(tNoiseA, p, dx, dy, up, .0031); let L = tri(tNoiseA, p, dx, dy, up, .011); let M = tri(tNoiseA, p, dx, dy, up, .047);
  let A = tri(tNoiseA, p, dx, dy, w, .19); let B = tri(tNoiseA, p, dx, dy, w, 1.6);
  let az = atan2(p.x, -p.z) * 57.2958; let north = ss(-52., -30., az) * (1. - ss(62., 88., az));
  let steep = tv.x * .64; let wet = tv.y; let hollow = tv.z * 2. - 1.;
  // limestone: pale, bedded (broad layers far, finer close), cracked, water-stained, ochre in places
  let st = mix(.5, sin(h * .23 + A.r * 5. + L.r * 14.) * .5 + .5, sat(1. - fw / 2.5) * .7);
  let beds = sin(h * .085 + L.r * 7. + L.g * 3.) * .5 + .5; let bed2 = ss(.35, .65, sin(h * .31 + L.r * 11. + A.r * 2.) * .5 + .5);
  let sq3 = vec3f(1., .13, 1.); let stain = tri(tNoiseA, p * sq3, dx * sq3, dy * sq3, w, .21).r;
  var rock = vec3f(.74, .62, .48) * (.66 + .08 * st + .3 * beds + .1 * bed2 + .2 * (A.b - .3)) * (.85 + .3 * B.a);
  rock = mix(rock, vec3f(.33, .24, .16), .32 * ss(.5, .72, stain + (M.r - .5) * .3) * ss(.25, .45, 1. - n.y) * ss(.35, .6, L.r + R.g * .4));
  rock = mix(rock, vec3f(.5, .4, .29), .14 * ss(.5, .8, L.g + R.r * .5));
  rock *= 1. - .35 * ss(.5, .8, A.b) * sat(1. - fw / 1.5);
  // finer bedding: ledges ~1 m apart with shade lines (and their tilt, below)
  let ledge = h * .9 + L.r * 9. + A.r * 1.2; let lk = sat(1. - fw / 2.5); rock *= 1. - .12 * ss(.55, .95, sin(ledge) * .5 + .5) * lk;
  // thick strata a few metres apart, legible from kilometres: shaded under each bed's lip
  let strat = h * .17 + L.r * 3. + R.r * 6.; rock *= 1. - .28 * ss(.6, .95, sin(strat) * .5 + .5) * sat(1. - fw / 9.);
  // relief from three sizes of fractured rock (up to 14 m) and the ledges: a face's crags
  let rn = triN(p, dx, dy, w, .07, true) * 1.7 + triN(p, dx, dy, w, .33, true) * 1.6 + triN(p, dx, dy, w, 2.1, true) * .5 + vec3f(0., cos(ledge) * .4 * lk, 0.);
  // grass: lush in hollows and by the river, dry gold on crests, tussock patches, worn earth, flowers up close
  let dry = sat(.5 + (R.r - .5) * 1.8 + (L.r - .5) * .9 + (M.r - .5) * .35 - hollow * .5 - wet * .7);
  var grass = mix(vec3f(.055, .115, .03), vec3f(.21, .2, .075), dry);
  grass = mix(grass, vec3f(.04, .085, .028), ss(.38, .8, M.r + (L.g - .35) * .6 + (A.r - .5) * .4) * .4);
  grass *= (.7 + .6 * A.a) * (.72 + .56 * B.a);
  grass = mix(grass, vec3f(.21, .16, .105) * (.7 + .6 * B.a), ss(.66, .82, M.b + (A.r - .5) * .35) * (.2 + .5 * dry));
  grass = mix(grass, mix(vec3f(.72, .7, .62), vec3f(.75, .58, .12), step(.5, B.r)), ss(.15, .08, A.g) * ss(.5, .68, M.r + (L.g - .3) * .5) * sat(1. - fw / .05));
  grass = mix(grass, vec3f(.26, .25, .13), ss(240., 520., h + L.r * 200.) * .7);
  // farmland from the load-time maps (world.js): tMap r track, g wide rows, b verge, a tilled; tLand rgb crop colour,
  // a earth between rows. 
  let muv = p.xz / 2048. + .5; var mp = vec4f(0.); var crop = vec4f(.3, .4, .2, 0.);
  if (max(abs(muv.x - .5), abs(muv.y - .5)) < .5) { mp = textureSampleGrad(tMap, sLin, muv, dx.xz / 2048., dy.xz / 2048.); crop = textureSampleGrad(tLand, sLin, muv, dx.xz / 2048., dy.xz / 2048.); }
  let field = ss(.35, .6, mp.a + (A.r - .5) * .25) * (1. - ss(.1, .2, steep));
  // the desert: everywhere the Nile's flood plain and the river don't reach (tLand alpha off the fields, world.js).
  // Pale wind-rippled sand, paler on the crests, warmer and redder in the hollows, with grey-brown gravel flats
  // the Nile's far bank keeps a strip of flood plain (green) between the water and the dunes, the complex's terrace apart
  let fbz = p.z - (1850. +220. * sin(p.x / 950. + 1.) + 100. * sin(p.x / 380. + 2.2));
  // (its inland edge wanders 50-210 m from the water in broad soft lobes; it thins out irregularly toward the quay and
  // the promenade, never in a straight line; patchy fields and fallow inside it)
  let fEdge = 70. + 150. * ss(.2, .8, R.r) + (L.r - .5) * 60.;
  let fGap = ss(55., 150., abs(p.x) + (R.g - .5) * 140. + (L.g - .5) * 40.);
  // (none of it about the harbour, but for its watered palm groves, whose green thins out into the sand)
  let ap = abs(p.x); let gv = min(max(abs(p.x - 147.) - 30., abs(p.z - ${(PORT.z + 102).toFixed(1)}) - 15.), max(abs(p.x + 185.) - 18., abs(p.z - ${(PORT.z + 101).toFixed(1)}) - 16.));
  let grove = .92 * ss(9., -3., gv + (L.r - .5) * 9. + (M.r - .5) * 9. + (A.r - .5) * 3.) * step(1500., p.z);
  let farLush0 = ss(-6., 6., fbz) * ss(fEdge + 40., fEdge - 40., fbz) * fGap * (.95 + .35 * ss(.3, .62, L.b + (M.r - .5) * .3)); let farLush = max(grove, farLush0 * ss(214., 300., ap + (R.g - .5) * 60. + (L.r - .5) * 40.));
  let lush = ss(.35, .65, max(max(max(crop.a, ss(.02, .2, mp.a)), ss(.05, .5, wet)), farLush) + (L.r - .5) * .45 + (A.r - .5) * .2);
  var sand = mix(vec3f(.64, .49, .32), vec3f(.74, .6, .42), sat(.5 - hollow * .7 + (L.g - .5) * .6)); // (per-vertex hollows only lightly: strongly they draw the mesh grid)
  sand = mix(sand, vec3f(.56, .37, .22), ss(.45, .8, R.r + (L.r - .5) * .5) * .45);
  sand = mix(sand, vec3f(.46, .37, .27) * (.8 + .4 * B.r), ss(.62, .8, L.r * .55 + M.r * .3 + R.g * .3) * ss(.3, -.3, hollow) * .35); // gravel flats
  sand *= (.92 + .16 * A.a) * (.9 + .2 * B.a);
  // ripples a hand apart across the wind, fading before they alias; slip faces keep none
  let rph = (p.x * .36 + p.z * .93) * 15. + A.r * 7. + M.r * 11.; let rpk = sat(1. - fw / .15) * (1. - ss(.25, .45, steep));
  let snb = vec3f(.36, 0., .93) * cos(rph) * .35 * rpk + triN(p, dx, dy, w, 1.4, false) * .25;
  grass = mix(sand, grass, lush);
  let row = .24 + (B.r - .5) * .4; // (the rows themselves are planted: world.js, meshCrop)
  let earth = vec3f(.24, .175, .115) * (.72 + .56 * B.a) * (.85 + .3 * A.a);
  let plant = crop.rgb * crop.rgb * (.74 + .52 * A.a) * (.8 + .4 * B.a) * (.9 + .2 * M.r);
  o.alb = mix(grass, mix(plant, earth, crop.a * (1. - row)), field); o.rough = mix(.94, .88, lush); o.nb = mix(snb, triN(p, dx, dy, w, 1.4, true) * .5, lush);
  let notWay = 1. - ss(.1, .3, min(mp.r, mp.b)); // (track and verge at once: a paved way, below)
  // verge: rank darker grass; track: pale trodden earth
  o.alb = mix(o.alb, grass * vec3f(.66, .78, .62), mp.b * .8 * notWay);
  let track = ss(.35, .6, mp.r + (A.r - .5) * .4 + (M.r - .5) * .2) * notWay;
  o.alb = mix(o.alb, mix(vec3f(.43, .37, .28), vec3f(.52, .49, .43), ss(.2, .1, B.g)) * (.72 + .5 * B.a) * (.85 + .3 * A.a), track * .9);
  // forest floor under the mountain woods
  let wood = lush * north * ss(25., 60., h) * (1. - ss(260., 430., h + L.r * 160.)) * ss(.3, .5, L.r + A.r * .3);
  o.alb = mix(o.alb, vec3f(.035, .07, .028) * (.6 + .8 * B.a), wood * .9);
  // gravel and pebbles by and in the river
  o.alb = mix(o.alb, mix(vec3f(.5, .47, .4), vec3f(.3, .28, .25), ss(.34, .14, A.g)) * (.7 + .5 * B.a), ss(.6, .82, wet + (A.r - .5) * .35 + (M.r - .5) * .25));
  // rock where steep or above the grass line, with an edge ragged at every scale (a soft gradient reads as haze)
  let mtn = ss(60., 200., h); let edge = mix(.2, .13, mtn); // bare rock comes through readily on the desert cliffs
  let rq = steep + (A.r - .5) * .15 + (M.r - .5) * .2 + (L.r - .5) * .22 * mtn + (B.a - .5) * .05 - hollow * .04;
  let rk = max(ss(edge - .02, edge + .02, rq) * mix(1., ss(25., 90., h), 1. - lush), ss(360., 600., h + L.r * 220.) * .8);
  // scree on nearly-steep slopes
  let scree = ss(edge - .09, edge - .03, rq) * (1. - rk) * ss(.4, .2, A.g) * mtn;
  o.alb = mix(o.alb, vec3f(.5, .47, .41) * (.7 + .5 * B.a), scree * .8);
  o.alb = mix(o.alb, rock, rk); o.rough = mix(o.rough, .8, rk); o.nb = mix(o.nb, rn, rk);
  // roads: the spokes continue as pale stone ways
  let a6 = (fract((th - PI * .5) / (PI / 3.) + .5) - .5) * (PI / 3.); let lat = abs(r * sin(a6));
  var road = (1. - ss(5.05, 5.25, lat)) * ss(-3., 1., h) * (1. - ss(760., 900., r)) * step(0., cos(a6));
  // (the south-west one bends into the way to the west quay, the eastern ones into the way between them, which the map marks as track and verge at once)
  if (p.z > 0. || abs(p.x) > 100.) { road *= 1. - ss(${WAY_END - 15}., ${WAY_END - 14}., r); }
  if (p.x > 100. && p.z < -100. && r > 450.) { road = 0.; } // (the north-east one, from the map too: a sandstorm buried it)
  road = max(road, ss(.5, .7, mp.r * mp.b) * ss(-3., 1., h));
  if (road > 0.) { let m = marble(p, dx, dy, w, vec3f(0.)); let g = p.xz / 1.6; let f = min(fract(g), 1. - fract(g)) * 1.6; o.alb = mix(o.alb, vec3f(.72, .69, .62) * m.rgb * (1. - .4 * line(min(f.x, f.y), .012, fw)), road); o.rough = mix(o.rough, .5, road); o.nb *= 1. - road; }
  // shore: wet rock and sand, then the sea bed with weed
  let bsand = vec3f(.62, .5, .36) * (.8 + .4 * B.a);
  let shore = 1. - ss(.3, 2.2, h + (A.r - .5) * 1.5);
  o.alb = mix(o.alb, mix(bsand, rock * .8, ss(.4, .62, A.g + L.r * .6 + rk)), shore * (1. - wet));
  if (h < .3) { let dk = ss(.3, -.4, h); o.alb *= mix(1., .62, dk); o.rough = mix(o.rough, .3, dk * ss(-.5, .3, h)); o.alb = mix(o.alb, vec3f(.05, .09, .05), ss(.5, .75, L.g * .5 + A.r) * ss(-.5, -3., h) * .8); }
  return o;
}
// (240 and 241, with a blue of 77: the yellow and the red of the bees' garden)
fn petalOf(t: vec4f) -> vec3f { let k = u32(t.a * 255. + .5); if (k > 239u && k < 242u && abs(t.b - .302) < .001) { return select(vec3f(.86, .52, .05), vec3f(.74, .075, .03), k == 241u); } return FLOWERS[k & 7u]; }
const FLOWERS = array<vec3f, 8>(vec3f(.52, .08, .24), vec3f(.8, .36, .5), vec3f(.42, .3, .66), vec3f(.26, .32, .66), vec3f(.7, .68, .62), vec3f(.6, .12, .34), vec3f(.52, .4, .72), vec3f(.84, .5, .58));
@fragment fn fs(i: VO) -> GO {
  // all derivatives first, while control flow is uniform
  var p = i.wp; if (i.tint.a > .982 && i.tint.a < .99 && all(i.tint.rgb > vec3f(.999))) { p = i.lp + DEADTREE; } /* (the oracle's tree: its grain goes with it) */ let dx = dpdx(p); let dy = dpdy(p); let fw = max(length(dx), length(dy));
  var N = normalize(i.n); let mat = i.mi.x; let w = triW(N);
  let dnx = dpdx(N); let dny = dpdy(N);
  let tile = max(mat, 32u) - 32u; let luv = atlasUV(tile, i.uv.xy);
  // lux, luy: card uv per pixel in quarter tiles; lg converts to the atlas (three tiles high); lq keeps the cutout
  // distance rule tuned for a 2:1 atlas
  let uvx = dpdx(i.uv.xy); let uvy = dpdy(i.uv.xy);
  let lux = uvx * .245; let luy = uvy * .245; let lq = vec2f(1., 2.); let lg = vec2f(1., 4. / 3.);
  let px = i.clip.xy; let fb = i.mi.y; let nz = ign(px + view.jit.z * 5.588);
  if ((fb & 127u) != 127u) { let f = f32(fb & 127u) / 127.; if ((fb & 128u) != 0u) { if (nz < 1. - f) { discard; } } else if (nz >= f) { discard; } }
  if (REFL && i.wp.y < view.jit.w) { discard; }
  var o: Mt; o.metal = 0.; o.inlay = 0.; o.trans = 0.; o.nb = vec3f(0.); o.rough = .5; o.alb = vec3f(.8);
  var ao = i.ao; var glass = 0.;
  if (mat >= 32u) {
    // leaves: crisp atlas cutout (TAA smooths the edges), threshold dropping with distance so far crowns keep density.
    // Nothing may depend on view angle: edge-on fades made whole sprays vanish.
    let c = textureSampleGrad(tLeaf, sLin, luv, lux * lg, luy * lg);
    let v = i.uv.z; let tn = i.tint.rgb * i.tint.rgb; var petal: vec3f;
    if (onWall(tile)) {
      // vine; the distance rule takes the finer screen direction (a slanted card is not a far one)
      let lod = max(0., .5 * log2(min(dot(lux * lq, lux * lq), dot(luy * lq, luy * lq)) * 4194304.));
      if (c.a * cardRim(i.uv.xy, tile) < .5 - .05 * min(lod, 4.)) { discard; }
      // tone and tilt per leaf (atlas b), not per card, or dense cards show as flat plates
      o.alb = tn * (.4 + .9 * c.r) * mix(vec3f(1.16, 1.05, .78), vec3f(.8, .94, 1.03), c.b) * (.92 + .16 * fract(v * 7.31));
      petal = petalOf(i.tint) * (.75 + .6 * c.r) * (.82 + .36 * c.b); o.rough = .42;
      // the plant's normal gives volume; each leaf tips out of the card plane its own way, so sun and sheen pick out leaves
      let gl = cross(dx, dy); var gn = gl * inverseSqrt(max(dot(gl, gl), 1e-24)); if (dot(gn, N) < 0.) { gn = -gn; }
      let t1 = normalize(cross(gn, vec3f(.31, .9, .29)) + vec3f(1e-4, 0., 0.)); let t2 = cross(gn, t1); let la = c.b * 25.;
      o.nb = -(.2 * gn + .34 * (t1 * cos(la) + t2 * sin(la)));
    } else {
      // crown: one tone per card, shaded with the crown's normal
      let lod = max(0., .5 * log2(max(dot(lux * lq, lux * lq), dot(luy * lq, luy * lq)) * 4194304.));
      if (c.a * cardRim(i.uv.xy, tile) < .5 - .05 * min(lod, 4.) - ${LEAFT}) { discard; }
      o.alb = tn * (.55 + .75 * c.r) * mix(vec3f(1.12, 1.03, .85), vec3f(.85, .97, 1.02), v);
      petal = petalOf(i.tint) * (.75 + .6 * c.r) * (.85 + .3 * v); o.rough = .5;
    }
    if (c.g > .5) { o.alb = petal; o.trans = .4; } else { o.trans = .75; }
  } else if (mat == 0u || mat == 4u || mat == 9u) {
    // marble: honed walls in courses, smooth trim, quay walls with a waterline
    let m = marble(p, dx, dy, w, vec3f(0.));
    o.alb = MARB * m.rgb; o.rough = select(.66, .5, mat == 9u) + .12 * (m.a - .5); o.nb = triN(p, dx, dy, w, 2.3, false) * .12;
    if (mat == 0u && i.uv.y > .5) {
      // incised hieroglyphs (eb = GLYPH): columns of signs between ruled lines, fading before they alias
      // sunk relief: the cut's upper wall in shade, its lower lip catching light
      let gs = 1. + i.uv.x * 20.; let q = p / gs; let qf = fw / gs; // glyph size (meshObelisk scales them up)
      // inside a cut, the wall under its top edge is in shade (the stone above is not cut) and its floor by the bottom
      // edge catches the light
      let wk = 1. - ss(.55, .8, abs(N.y)); let gl = glyphs(q, N, qf) * wk;
      let ga = glyphs(q + vec3f(0., .022, 0.), N, qf) * wk; let gb = glyphs(q - vec3f(0., .022, 0.), N, qf) * wk;
      o.alb *= (1. - .1 * gl - .55 * max(gl - ga, 0.)) * (1. + .3 * max(gl - gb, 0.)); o.rough = mix(o.rough, .85, gl);
    }
    if (mat == 0u && i.uv.y < .3 && i.uv.x > .15) {
      // wind-scoured sandstone: coarse grain and pits, tone drifting in patches, darker in the scoured hollows
      let W1 = tri(tNoiseA, p, dx, dy, w, .35); let W2 = tri(tNoiseA, p, dx, dy, w, 2.2);
      let bd = sin(p.y * 2.6 + W1.r * 5. + i.q.x * 40.) * .5 + .5; // bedding lines, each petal (instance) its own
      o.alb *= (.86 + .26 * W1.r) * (.92 + .16 * W2.a) * (1. - .12 * ss(.6, .95, bd) * sat(1. - fw / .4)) * (.94 + .12 * fract(i.q.y * 97.)); o.rough = .78;
      o.nb += triN(p, dx, dy, w, 3.5, false) * .3;
    }
    if (mat == 0u && i.uv.y > .3 && i.uv.y < .5) {
      // pyramid casing: 1.1 m courses of blocks, each its own tone, the course's foot in shade, worn edges
      // (ea > .5: white Tura limestone in great 4.4 x 8.8 m blocks, ~22 courses, as on the kit's BldgLgPyramid_A)
      let lime = i.uv.x > .5; let chh = select(1.1, 4.4, lime); let clw = select(1.7, 8.8, lime);
      if (lime) { o.alb = vec3f(.84, .8, .71) * m.rgb; }
      let cy = p.y / chh; let u = dot(p.xz, normalize(vec2f(-N.z, N.x) + vec2f(1e-5, 0.))) / clw + h11(floor(cy)) * 5.;
      let bl = h21(vec2f(floor(cy), floor(u))); let ed = min(min(fract(cy), 1. - fract(cy)) * chh, min(fract(u), 1. - fract(u)) * clw);
      o.alb *= (select(.86, .92, lime) + select(.24, .12, lime) * bl) * (1. - .45 * line(fract(cy) * chh, .07, fw) - select(.2, .35, lime) * line(ed, select(.025, .06, lime), fw));
      if (lime) { o.alb = mix(o.alb, o.alb * vec3f(.92, .8, .72), line(ed, .06, fw)); } // fine reddish joints
      o.rough = .8; o.nb += vec3f(0., -.35 * sat(1. - fract(cy) * 4.) * sat(1. - fw / .5), 0.);
      if (lime) {
        // ea > .5 (the far complex's pyramid): polished black granite in the same great blocks. Near-black, a fine
        // speckle of pale feldspar and grey quartz, each block a shade apart, hairline joints, a mirror polish
        // dulled a little by blown sand toward the foot
        let G = tri(tNoiseA, p, dx, dy, w, 4.5); let G2 = tri(tNoiseA, p, dx, dy, w, 1.3);
        let speck = ss(.72, .9, G.r) * sat(1. - fw / .08); let grey = ss(.6, .85, G2.a) * .5;
        o.alb = vec3f(.022, .022, .026) * (.85 + .3 * bl) + vec3f(.07, .066, .06) * grey + vec3f(.26, .24, .22) * speck;
        o.alb *= 1. - .6 * line(ed, .02, fw); // hairline joints
        // a thin film of blown dust at its foot, fading softly over the first metres, its edge only faintly ragged
        let dust = ss(${(FARPYR.y + 3.5).toFixed(1)}, ${(FARPYR.y).toFixed(1)}, p.y + (G.a - .5) * .5) * .8;
        o.alb = mix(o.alb, vec3f(.4, .32, .22), dust * .45); o.rough = mix(.17, .55, dust) + .03 * G2.r; // (polished, yet not a perfect mirror: reflections soft, no ragged edges)
        o.nb = triN(p, dx, dy, w, 2.3, false) * .015;
      }
    }
    // (no courses on monoliths: glyph-carved stone with a glyph scale (ea), i.e. obelisks and the gate's piers; nor on MONO blocks)
    if (mat != 9u && !(i.uv.y < .3 && i.uv.x > .3) && !(i.uv.y > .3 && i.uv.y < .5) && !(i.uv.y > .5 && i.uv.x > .02)) {
      let wall = 1. - abs(N.y); let cy = p.y / .62; let j = line(min(fract(cy), 1. - fract(cy)) * .62, .004, fw) * wall;
      let ax = select(p.x, p.z, w.x > w.z) / 1.3 + h11(floor(cy)) * 7.; let vj = line(min(fract(ax), 1. - fract(ax)) * 1.3, .004, fw) * wall * ss(.6, .9, max(w.x, w.z));
      // each block its own tone (quarried from different beds), and streaks of iron and water stain running down
      // from the top of walls, broken by the courses; both broad enough to read from afar
      let bt = h21(vec2f(floor(cy), floor(ax)));
      let sq = vec3f(1., .07, 1.); let st = tri(tNoiseA, p * sq, dx * sq, dy * sq, w, .35);
      let streak = ss(.55, .8, st.r + (st.a - .5) * .3) * wall * (.6 + .4 * ss(.3, .7, h11(floor(ax) + 3.)));
      o.alb *= (1. - select(.32, .2, i.uv.y > .5) * max(j, vj)) * (.9 + .2 * bt) * (1. - .16 * streak);
      o.alb = mix(o.alb, o.alb * vec3f(1.05, .9, .76), .35 * ss(.62, .9, h21(vec2f(floor(cy * .5), floor(ax * .4)) + 7.))); // iron-rich blocks
      o.rough = mix(o.rough, .85, streak * .5);
      // the far complex: dust and drift-sand stain rising from the foot of its walls
      if (p.z > ${(FARPYR.zb - 60).toFixed(1)}) { let ft = ss(${(FARPYR.y + 3).toFixed(1)}, ${(FARPYR.y).toFixed(1)}, p.y + (st.a - .5) * 1.2) * wall; o.alb = mix(o.alb, vec3f(.58, .45, .31), ft * .55); o.rough = mix(o.rough, .9, ft); }
    }
    if (mat == 4u) {
      let d = p.y - select(select(${WATER}, ${DAM.y}., i.uv.x > .3), 0., i.uv.x > .5); let B = tri(tNoiseA, p, dx, dy, w, .8);
      let wet = 1. - ss(.02, .3 + .25 * B.r, d);
      let moss = ss(.5, .0, d - B.r * .5) * ss(.35, .6, B.r * .7 + B.a * .4 + .12 * ss(.3, -.3, d));
      o.alb = mix(o.alb, o.alb * vec3f(.5, .56, .5), wet); o.rough = mix(o.rough, .2, wet);
      o.alb = mix(o.alb, vec3f(.07, .1, .03) * (.6 + .8 * B.a), moss * .85); o.rough = mix(o.rough, .7, moss);
      o.alb = mix(o.alb, vec3f(.2, .25, .19), ss(-.2, -2.5, d) * .6);
    }
  } else if (mat == 1u || mat == 14u) {
    o = pave(p, dx, dy, fw, N);
    if (p.z > ${(FARPYR.zb - 60).toFixed(1)}) {
      // the far bank's flags: dressed blocks 3.2 x 1.6 m in running bond, each its own tone, the joints worn open
      // (read as blocks, not as a few broad bands, from afar)
      let row = floor(p.z / 1.6); let u = p.x / 3.2 + .5 * (row - 2. * floor(row * .5));
      let jb = min(min(fract(u), 1. - fract(u)) * 3.2, min(fract(p.z / 1.6), 1. - fract(p.z / 1.6)) * 1.6);
      let tb = h21(vec2f(floor(u), row) + 11.); let jl = line(jb, .05, fw);
      o.alb *= (.8 + .36 * tb) * (1. - .5 * jl); o.rough = mix(o.rough, .8, jl); o.nb += vec3f(0., -.3 * jl, 0.);
    }
    if (p.z > ${(FARPYR.gate + 4).toFixed(1)}) {
      // the far complex's causeway flags (past the gate): dusty, no sheen to sparkle
      o.rough = max(o.rough, .7); o.inlay = 0.;
      o.alb = mix(o.alb, vec3f(.8, .75, .66) * (.85 + .3 * h21(floor(p.xz / vec2f(3.2, 1.6)) + 5.)), .4); // paler, greyer flags than the sand round them
    }
    if (mat == 14u) {
      o.inlay = 0.;
      // a flight drawn as a ramp (uv.y): a faint line per step, fading below a pixel
      if (i.uv.y > .5) { let sy = p.y / .18; o.alb *= 1. - .3 * line(min(fract(sy), 1. - fract(sy)) * .18, .014, fw * .6); o.rough = max(o.rough, .34); }
    }
  }
  else if (mat == 13u) { o = ground(p, dx, dy, fw, N); }
  else if (mat == 10u) { o = terrain(p, dx, dy, fw, N, i.uv); let lit = ss(.02, .55, i.ao); o.alb *= lit; o.nb *= lit; } // (the land is never under .6: only the cave goes dark)
  else if (mat == 2u) {
    let A = tri(tNoiseA, p, dx, dy, w, .33); let B = tri(tNoiseA, p, dx, dy, w, 3.1);
    o.alb = mix(vec3f(.8, .68, .52), i.tint.rgb, .55) * (1. - .08 * (A.r - .5) - .05 * (B.a - .5)); o.rough = .78; o.nb = triN(p, dx, dy, w, 3.3, false) * .2;
    // painted stone (eb = PAINT): a pigment picked by ea (red ochre, Egyptian blue, yellow ochre, white, black, green),
    // sun-faded and flaking where the noise wears through to the stone
    // the great sphinx (eb = SPHINX_STONE): grey stone; its dark polished gems (ea 255)
    if (i.uv.y > .93) { o.alb = select(vec3f(.525, .49, .45) * (.8 + .4 * A.r) * (.9 + .2 * B.a), select(vec3f(.036, .03, .027), vec3f(.05, .055, .08), i.uv.x > .7), i.uv.x > .5); o.rough = select(.8, .15, i.uv.x > .7); } // (ea 140: the dark within an opening)
    if (i.uv.y > .93 && i.uv.x > .05 && i.uv.x < .1) { o.alb *= mix(vec3f(1.24, 1.13, 1.), vec3f(.98, .8, .7), i.uv.z); } // (ea = FLAGS: warm flagstone, ec from pale to rosy)
    if (i.uv.y > .93 && i.uv.x > .1 && i.uv.x < .3) {
      // bare timber bleached by the sun (ea = WOOD), each piece its own tone (ec)
      o.alb = vec3f(.235, .172, .118) * (.45 + 1.1 * i.uv.z) * (.88 + .24 * A.r) * (.82 + .36 * B.a); o.rough = .85; o.nb = triN(p, dx, dy, w, 3.3, false) * .3;
      if (i.uv.x > .22) { o.alb = vec3f(.6, .43, .285) * (.55 + .6 * i.uv.z) * (.9 + .2 * A.r) * (.88 + .24 * B.a); } // (ea = MUD: sun-dried mud and clay)
      if (i.uv.x < .17) { var dye = select(vec3f(.43, .085, .05), vec3f(.6, .5, .35), i.uv.z > .5); if (i.uv.z > .3 && i.uv.z < .7) { dye = select(select(vec3f(.09, .235, .21), vec3f(.12, .085, .06), i.uv.z > .41), select(vec3f(.52, .19, .085), vec3f(.05, .135, .2), i.uv.z > .62), i.uv.z > .5); } if (i.uv.z > .7 && i.uv.z < .74) { dye = vec3f(.05, .066, .07); } if (i.uv.z > .93) { dye = vec3f(.57, .5, .42); } if (i.uv.z < .08) { dye = vec3f(.13, .4, .42); } if (i.uv.z > .08 && i.uv.z < .16) { dye = vec3f(.56, .44, .34); } if (i.uv.z > .17 && i.uv.z < .22) { dye = vec3f(.34, .125, .08); } if (i.uv.z > .3157 && i.uv.z < .3275) { dye = select(vec3f(.085, .008, .022), select(vec3f(.062, .022, .085), vec3f(.3, .1, .11), i.uv.z > .3235), i.uv.z > .3196); } if (i.uv.z > .3035 && i.uv.z < .3155) { dye = select(vec3f(.62, .34, .045), select(vec3f(.4, .16, .022), vec3f(.72, .47, .17), i.uv.z > .3117), i.uv.z > .3078); } /* (78, 79, 80: honey, darker honey, wax; 81, 82, 83: wine, grapes, cloth stained with it) */ o.alb = dye * (.86 + .2 * A.r) * (.9 + .2 * B.a); o.rough = .92; o.nb *= .4; } // (ea = CLOTH: woven, sun-faded; ec 8 turquoise, 30 old canvas, 50 red gone dull, 60 red, 90 teal, 118 brown, 146 rust, 168 blue, 184 charcoal, from 190 undyed, from 240 greyer linen)
    }
    // fresh fruit (ea = FRUIT_SKIN), by ec: yellow, orange, dark green, red
    if (i.uv.y > .93 && i.uv.x > .74 && i.uv.x < .79) { let k = i.uv.z * 255.; o.alb = select(select(select(vec3f(.62, .075, .06), vec3f(.15, .175, .035), k < 180.), vec3f(.72, .27, .05), k < 110.), vec3f(.8, .53, .06), k < 50.) * (.72 + .5 * fract(k * .037)) * (.9 + .2 * B.a); o.rough = .5; o.nb *= .4; }
    if (i.uv.y > .93 && i.uv.x > .6 && i.uv.x < .7) {
      // old limewash (ea = LIME; ec: from white to the cream of plaster): cloudy, streaked by the rain, worn through to the mud plaster here and there
      let L1 = tri(tNoiseA, p, dx, dy, w, .07); let sq = vec3f(1., .09, 1.); let st = tri(tNoiseA, p * sq, dx * sq, dy * sq, w, .3); let wl = 1. - abs(N.y);
      let cl = (L1.r - .5) * .7 + (A.a - .5) * .5; var c = mix(vec3f(.74, .69, .6), vec3f(.6, .515, .4), i.uv.z) * (.93 + .3 * cl) * (.94 + .12 * B.a);
      c *= 1. - .2 * ss(.56, .82, st.r + (st.a - .5) * .3) * wl;
      let bl = i.uv.x > .67; let e = select(0., .11 + .07 * i.uv.z, bl); if (bl) { c = mix(vec3f(.15, .2, .235), vec3f(.33, .385, .405), sat(.5 + 1.2 * cl)) * (.86 + .28 * B.a); } // (ea = FADED: blue, more worn the higher its ec)
      if (i.uv.x < .63) { c = mix(vec3f(.43, .21, .14), vec3f(.55, .3, .215), sat(.5 + 1.2 * cl)) * (.86 + .28 * B.a); } // (ea = ROSY: a wash of red earth)
      let wn = ss(.66 - e * 1.1, .74 - e * .75, L1.a * .55 + A.r * .35 + B.r * .16); o.alb = mix(c, vec3f(.55, .4, .27) * (.85 + .3 * B.a), wn * .6); o.rough = .92; o.nb = triN(p, dx, dy, w, 3.3, false) * .22 + triN(p, dx, dy, w, .5, false) * .1;
    }
    if (i.uv.y > .93 && i.uv.x > .44 && i.uv.x < .5) {
      // carved granite (ea = GRANITE): ec its tone, from black to grey; grained, stained, flaked and cracked with age
      let G = tri(tNoiseA, p, dx, dy, w, 3.1); let G2 = tri(tNoiseA, p, dx, dy, w, .8); let k = i.uv.z; let near = sat(1. - fw / .03);
      var c = mix(vec3f(.008, .0085, .011), vec3f(.25, .26, .285), k * k * .9 + k * .1) * (.62 + .5 * G2.r + .34 * (G2.a - .5)) * (1. + (G.r - .5) * .9 * near);
      let ck = 1. - ss(.0, .035, abs(G2.a - .52 + (G.a - .5) * .12)); c *= 1. - .55 * ck * k * near; c = mix(c, vec3f(.5, .48, .44), ss(.66, .8, G2.r + (G.a - .5) * .35) * .4 * k);
      if (i.uv.x < .46) {
        // (ea = ROSE: rose granite: feldspar in the pink of the ground mass, black mica between; the dark skin of old rock where its ec is low)
        let S1 = tri(tNoiseA, p.zxy, dx.zxy, dy.zxy, w.zxy, .173); let S2 = tri(tNoiseA, p, dx, dy, w, .047); let mid = sat(1.05 - fw / .05); let fr = ss(.3, .62, k); c = mix(mix(vec3f(.235, .125, .088), vec3f(.36, .2, .148), k * 2.), mix(vec3f(.43, .245, .19), vec3f(.6, .4, .325), k), fr) * (.93 + .3 * (G2.r - .5) * mid + .42 * (S1.r - .5) + .5 * (S2.a - .5)) * mix(.74, 1.16, k); /* (clouded at sizes that do not fall in step, or the grain shows as a grid from afar) */
        c = mix(c, vec3f(.68, .46, .38), ss(.62, .78, G.r) * .45 * near * fr); c *= 1. - .72 * ss(.66, .8, G.a) * near * (.4 + .6 * fr); c *= 1. - .45 * ck * near; c = mix(c, vec3f(.16, .09, .066), ss(.55, .8, S1.a + (S2.r - .5) * .4) * .5 * (1. - fr)); c *= mix(.2, 1., ss(.1, .22, k)); /* (under that the dark within a crack) */
      }
      o.alb = c; o.rough = .62 + .2 * k; o.nb = triN(p, dx, dy, w, 3.3, false) * .22 * k + triN(p, dx, dy, w, .9, false) * .1;
    }
    if (i.uv.y > .93 && i.uv.x > .3 && i.uv.x < .44) {
      // its slab (ea 100): black granite as on the far pyramid, in blocks 5 x 4.8 m laid in running bond along the sphinx
      let ax = vec2f(${(-SPHINX[0] / hypot(SPHINX[0], SPHINX[1])).toFixed(5)}, ${(-SPHINX[1] / hypot(SPHINX[0], SPHINX[1])).toFixed(5)}); let e = p.xz - vec2f(${SPHINX[0]}., ${SPHINX[1]}.); let az = vec2f(-ax.y, ax.x);
      let v = dot(e, az) / 4.8 + .001; let u = dot(e, ax) / 5. + .5 * fract(floor(v) * .5) * 2. + .001; let bl = h21(vec2f(floor(u), floor(v)) + 3.);
      let jd = min(select(min(fract(u), 1. - fract(u)) * 5., 9., abs(dot(N.xz, ax)) > .5), select(min(fract(v), 1. - fract(v)) * 4.8, 9., abs(dot(N.xz, az)) > .5));
      let G = tri(tNoiseA, p, dx, dy, w, 4.5); let G2 = tri(tNoiseA, p, dx, dy, w, 1.3);
      o.alb = vec3f(.03, .03, .034) * (.75 + .5 * bl) + vec3f(.07, .066, .06) * ss(.6, .85, G2.a) * .5 + vec3f(.26, .24, .22) * ss(.72, .9, G.r) * sat(1. - fw / .08);
      o.alb *= 1. - .6 * line(jd, .02, fw); o.rough = .22 + .05 * G2.r; o.nb = triN(p, dx, dy, w, 2.3, false) * .015;
    }
    if (i.uv.y > .7 && i.uv.y < .9) {
      let k = u32(i.uv.x * 5. + .5); let mono = i.uv.x * 5. - f32(k) > .25; let pg = array<vec3f, 6>(vec3f(.42, .12, .07), vec3f(.1, .24, .34), vec3f(.62, .45, .17), vec3f(.78, .74, .64), vec3f(.07, .06, .05), vec3f(.16, .28, .17));
      // pigments sun-faded toward the stone, flaking where the noise wears through
      let pg2 = array<vec3f, 6>(vec3f(.12, .36, .32), vec3f(.13, .2, .16), vec3f(.36, .12, .09), vec3f(.235, .13, .06), vec3f(.15, .09, .05), vec3f(.55, .43, .22)); /* (eb = PAINT2: turquoise, teal cloth, madder cloth; cedar, dark timber, reed) */
      let pgm = select(mix(pg[min(k, 5u)], vec3f(.7, .6, .46), select(.22, 0., k == 3u || k == 4u)), mix(pg2[min(k, 5u)], vec3f(.7, .6, .46), .15), i.uv.y > .82);
      o.alb = mix(pgm * (.85 + .3 * A.r), vec3f(.72, .6, .44), ss(.62, .8, B.r + (A.a - .5) * .4) * select(.7, .35, k == 3u)); o.rough = .85;
      // the white is limestone ashlar under limewash: 0.9 m courses of 1.8 m blocks, each its own tone, the joints
      // showing, iron / water streaks down from the top, dust and drift-sand stain rising from the foot of walls
      let wl = 1. - abs(N.y); let cy = p.y / .9; let ax = select(p.x, p.z, w.x > w.z) / 1.8 + h11(floor(cy)) * 7.;
      let jn = max(line(min(fract(cy), 1. - fract(cy)) * .9, .01, fw), line(min(fract(ax), 1. - fract(ax)) * 1.8, .01, fw) * ss(.6, .9, max(w.x, w.z))) * wl;
      let bt = select(h21(vec2f(floor(cy), floor(ax))), .5, mono); // (mono: a monolith, no courses)
      let sq = vec3f(1., .07, 1.); let st = tri(tNoiseA, p * sq, dx * sq, dy * sq, w, .35);
      let streak = ss(.55, .8, st.r + (st.a - .5) * .3) * wl;
      o.alb *= (.88 + .2 * bt) * (1. - select(select(.12, .3, k == 3u), 0., mono) * jn) * (1. - .14 * streak);
      let foot = ss(${FARPYR.y + 3.5}, ${FARPYR.y}, p.y + (A.r - .5) * 1.2) * wl * step(${FARPYR.quay.toFixed(1)}, p.z); // (only at the far complex, or boats on the river turn to sand)
      o.alb = mix(o.alb, vec3f(.6, .47, .32) * (.85 + .3 * B.a), foot * .6); o.rough = mix(o.rough, .9, max(foot, streak * .5));
    }
  } else if (mat == 3u) {
    // electrum: veined and unevenly burnished, so it reads as metal (tone and sheen vary) without hard glints
    let G = tri(tNoiseA, p, dx, dy, w, .6); let G2 = tri(tNoiseA, p, dx, dy, w, 3.);
    o.alb = vec3f(.9, .62, .17) * (.9 + .25 * G.r) * mix(vec3f(1.), vec3f(.8, .6, .42), ss(.6, .85, G2.a) * .4); o.metal = .3; o.rough = .24 + .3 * G2.r; // gilding: a saturated warm base (~#C9962E), little sky in it (sky x gold reads olive) // warmer, more diffuse: gold from afar, no glints // electrum, part burnished, part matte: it also takes the sun diffusely, never reads dark
 o.inlay = .14; // electrum: pale gold; // gold answers the pulse a little
    // (eb = DARKMETAL: burnished dark metal, near-black, a cool base against the warm sun, its sheen clouded by handling)
    if (i.uv.y > .14 && i.uv.y < .175) { o.alb = vec3f(.66, .27, .125) * (.8 + .4 * G.r) * mix(vec3f(1.), vec3f(.5, .5, .5), ss(.6, .85, G2.a) * .6); o.metal = .35; o.rough = .3 + .3 * G2.r; o.inlay = 0.; } // (eb = COPPER: copper, darker where the hand has not rubbed it)
    if (i.uv.y > .5) { o.alb = vec3f(.05, .055, .065) * (.8 + .4 * G.r) * (1. - .25 * ss(.6, .85, G2.a)); o.metal = .8; o.rough = .24 + .22 * G2.r; o.inlay = 0.; }
  }
  else if (mat == 5u) {
    let g = p.xz / 1.5; let f = min(fract(g), 1. - fract(g)) * 1.5; let A = tri(tNoiseA, p, dx, dy, w, .31); let B = tri(tNoiseA, p, dx, dy, w, 1.7);
    // canal floor slabs barely differ, or their grid shows through the water
    o.alb = mix(vec3f(.44, .4, .3), vec3f(.52, .46, .33), A.r) * (.82 + .3 * B.a) * (1. - .16 * line(min(f.x, f.y), .015, fw)) * (.98 + .04 * h21(floor(g))); o.rough = .6; o.nb = triN(p, dx, dy, w, 1.1, true) * .35;
  } else if (mat == 6u) {
    // an opening with no glass (glass was a luxury in Egypt): the dim room seen through it, a reed mat let down over
    // some; doors (even uv.z) are planked wood, a few left ajar. Matte: nothing here reflects the sky
    glass = 0.; o.rough = .9; o.alb = vec3f(.05, .046, .042);
    if (i.uv.z > .002) {
      // a wall window's pane has its own uv (0-1) and random (uv.z); the room is a box behind it, ray-traced in the
      // pane's frame, so it shifts with the camera
      let u = i.uv.xy; let T = normalize(cross(vec3f(0., 1., 0.), N) + vec3f(1e-5, 0., 0.));
      let sg = sign(dot(dx, T) * uvx.x + dot(dy, T) * uvy.x + 1e-12); // which way u runs along the wall
      let E = normalize(p - view.cam.xyz); let ez = max(-dot(E, N), .2);
      let sl = vec2f(dot(E, T) * sg * 1.4, E.y * 1.1) / ez; // ray drift across the room, in pane sizes (the room is deeper than wide)
      var t = 1.; var side = 0; // 0 back wall, 1 side wall, 2 floor or ceiling
      if (abs(sl.x) > 1e-4) { let ts = (select(-.6, 1.6, sl.x > 0.) - u.x) / sl.x; if (ts < t) { t = ts; side = 1; } }
      if (abs(sl.y) > 1e-4) { let tf = (select(-.45, 1.25, sl.y > 0.) - u.y) / sl.y; if (tf < t) { t = tf; side = 2; } }
      let q = u + sl * t; let r = h21(vec2f(floor(i.uv.z * 255. + .5), dot(i.q, vec4f(13.1, 71.7, 31.3, 47.9)))); // rounded: interpolation leaves the number slightly off
      // warm grey walls, darker up and in the corners; a paler floor
      var room = vec3f(.17, .15, .125) * (.55 + .45 * sat(1. - q.y)) * mix(.8, 1.15, r);
      if (side == 1) { room *= .7; } else if (side == 2) { room = select(vec3f(.065, .06, .054), vec3f(.27, .22, .16) * (1.3 - t), sl.y < 0.); }
      else {
        // back wall: a doorway or a picture, by the window's number
        let dq = abs(q - vec2f(.2 + .6 * fract(r * 5.3), .1)); if (r < .45 && dq.x < .16 && dq.y < .62) { room *= .35; }
        let pq = abs(q - vec2f(.25 + .5 * fract(r * 9.1), .62)); if (r > .6 && pq.x < .17 && pq.y < .13) { room = vec3f(.2, .16, .1) * (.6 + .8 * fract(r * 31.)); }
      }
      o.alb = room * (1. - .45 * t);
      // reed mats hung inside some openings, let down to different depths: upright stems, cords across, a rolled lower
      // edge (stems and cords fade before they alias)
      let fu = max(abs(uvx.x), abs(uvy.x)); let fv = max(abs(uvx.y), abs(uvy.y));
      let ec = u32(i.uv.z * 255. + .5); let door = (ec & 1u) == 0u;
      if (!door && r > .38) {
        let mh = .3 + .65 * fract(r * 13.3); let top = 1. - mh; // the mat covers the opening above top
        let st = .5 + .5 * cos(u.x * 2. * PI * 26.); let cord = 1. - ss(.0, .025 + fv, abs(fract((u.y - top) * 3.) - .5) - .45);
        var reed = vec3f(.5, .4, .24) * (.82 + .3 * fract(r * 23.)) * mix(1., .78 + .3 * st, sat(1. - fu * 30.)) * (1. - .3 * cord * sat(1. - fv * 20.));
        reed *= 1. - .35 * ss(.05, 0., u.y - top); // shade under the rolled edge
        o.alb = mix(o.alb, reed, ss(top - fv, top + fv, u.y)); o.trans = .15;
      }
      if (door && r > .3) {
        // planked door, cedar-brown and sun-bleached, with two battens; the rest stand open on the dark room
        let pk = floor(u.x * 6.); let pf = fract(u.x * 6.); let ph = h21(vec2f(pk, r * 31.));
        var wd = mix(vec3f(.26, .16, .085), vec3f(.44, .31, .17), ph * .7 + .3 * fract(r * 7.)) * (.9 + .2 * sin(u.y * 40. + ph * 9.) * sat(1. - fv * 25.));
        wd *= 1. - .5 * (1. - ss(0., .04 + fu * 6., min(pf, 1. - pf))); // seams between planks
        let bat = max(1. - ss(.04, .05 + fv, abs(u.y - .2)), 1. - ss(.04, .05 + fv, abs(u.y - .72)));
        wd = mix(wd, wd * .8, bat);
        o.alb = wd; o.rough = .8; o.nb = vec3f(0., -.15 * bat, 0.);
      }
    }
  } else if (mat == 7u) {
    let s = vec3f(1., .22, 1.); let A = tri(tNoiseA, i.lp * s, dx * s, dy * s, w, 1.3); let B = tri(tNoiseA, p, dx, dy, w, 4.);
    o.alb = mix(vec3f(.13, .1, .075), vec3f(.3, .27, .22), A.r * A.r * 1.6) * (.6 + .7 * B.a) * (.5 + .5 * i.tint.g); o.rough = .9; o.nb = triN(i.lp * s, dx * s, dy * s, w, 2.2, true) * 1.4;
  } else if (mat == 18u) {
    // black slime: wet, a near mirror, ripples running down it (they flatten out before they alias)
    let q = p * vec3f(1.1, .55, 1.1); let t = view.cam.w;
    let g = vec3f(cos(q.x * 1.7 + 2. * sin(q.y * 1.1 + t * 1.3)), .5 * cos(q.y * 2.3 + t * 1.9 + q.x), cos(q.z * 1.9 + 2. * sin(q.y * 1.3 + t * 1.1 + q.x)));
    o.alb = vec3f(.007, .0085, .012); o.metal = .75; o.rough = .12; o.nb = -(g - N * dot(g, N)) * .16 * sat(1. - fw / 1.2);
  } else if (mat == 8u) { o.alb = vec3f(.84, .86, .88); o.metal = 1.; o.rough = .2; }
  else if (mat == 11u && i.uv.y > .5) {
    // grass of the tree beds: the lawn's greens, watered
    let C = tri(tNoiseA, p, dx, dy, w, .23); let B = tri(tNoiseA, p, dx, dy, w, 2.7);
    o.alb = mix(vec3f(.06, .115, .03), vec3f(.15, .19, .06), ss(.3, .7, C.r + (B.g - .4) * .5)) * (.75 + .6 * B.a); o.rough = .85; o.trans = .2;
  }
  else if (mat == 11u) { o.alb = i.tint.rgb * i.tint.rgb * .22; o.rough = .9; o.trans = .2; } // cypress core, planter soil
  else if (mat == 12u) {
    let g = p.xz / .9; let f = min(fract(g), 1. - fract(g)) * .9; let m = marble(p, dx, dy, w, vec3f(0.));
    o.alb = vec3f(.76, .63, .46) * m.rgb * (.95 + .1 * h21(floor(g))) * (1. - .4 * line(min(f.x, f.y), .006, fw)); o.rough = .6; o.nb = triN(p, dx, dy, w, 2.3, false) * .05;
  } else if (mat == 15u) {
    let A = tri(tNoiseA, p, dx, dy, w, .5); let B = tri(tNoiseA, p, dx, dy, w, 2.4);
    o.alb = vec3f(.6, .57, .51) * i.tint.rgb * (.7 + .5 * A.r) * (.8 + .4 * B.a); o.rough = .8; o.nb = triN(p, dx, dy, w, .6, true) * 1.5 + triN(p, dx, dy, w, 3., true) * .5;
    let d = p.y; let wet = 1. - ss(.0, .5, d); o.alb = mix(o.alb, o.alb * .5, wet); o.rough = mix(o.rough, .25, wet); o.alb = mix(o.alb, vec3f(.06, .09, .04), ss(.5, .7, A.g + B.a * .4) * ss(.9, -.2, d));
  } else {
    // mountain stream and fall (uv.x across, uv.y bed steepness): white and streaked when falling, glassy with threads
    // when running; ragged edges move with the flow
    let ac = abs(i.uv.x * 2. - 1.); let stp = i.uv.y; let tm = view.cam.w;
    let A = tri(tNoiseA, vec3f(p.x, p.y * .2 + tm * (.35 + .9 * stp), p.z), dx, dy, w, .4); let B = tri(tNoiseA, vec3f(p.x, p.y * .45 + tm * (.8 + 1.6 * stp), p.z), dx, dy, w, 1.5);
    if (ac + (A.r - .5) * .55 + (B.a - .5) * .3 > .84) { discard; }
    let foam = ss(.3, .62, stp * 1.2 + (A.r - .5) * .9 + (B.r - .5) * .4 + ss(.45, .9, ac) * .35);
    o.alb = mix(vec3f(.1, .2, .19), mix(vec3f(.4, .5, .53), vec3f(.88, .9, .92), ss(.3, .72, A.r * .7 + B.a * .6)), foam); o.rough = mix(.1, .6, foam);
  }
  // the lost city: wind-blown sand lying on ledges, treads and paving, and banked against the feet of walls
  if (mat == 0u || mat == 1u || mat == 2u || mat == 9u || mat == 12u || mat == 14u) {
    let S = tri(tNoiseA, p, dx, dy, w, .085); let S2 = tri(tNoiseA, p, dx, dy, w, .6);
    let lie = ss(.6, .92, N.y) * ss(select(.36, .24, p.z > ${FARPYR.zb - 60}), .56, S.r + (S2.a - .5) * .35 + (S2.r - .5) * .2);
    // (ground level: the city's land, or the far-bank complex's terrace)
    let gy = select(select(${LAND}., ${FARPYR.y}., p.z > ${FARPYR.zb - 60}), -99., p.x < -690. && p.z < -560. && p.z > -960.); /* (none in the fishing village: its ground lies lower, the sand would float across its walls) */ // (the far bank: the complex's terrace level, 5 m)
    let bank = ss(1.4 + .8 * S.g, 0., p.y - gy + (S2.r - .5) * .6) * ss(gy - .4, gy - .1, p.y) * (1. - ss(.6, .9, N.y));
    // (the polished granite of the far pyramid sheds the sand: its own dust is laid at its foot, above)
    let polished = mat == 0u && i.uv.y > .3 && i.uv.y < .5 && i.uv.x > .5;
    let dr = select(1., 0., mat == 2u && i.uv.y > .93 && i.uv.x > .44) * sat(max(lie * select(select(1., .05, polished), .14, mat == 2u && i.uv.y > .93 && i.uv.x > .1), bank * ss(.3, .55, S.r + .15))) * (1. - o.inlay); // the swept inlay stays clear
    o.alb = mix(o.alb, mix(vec3f(.67, .52, .35), vec3f(.74, .6, .42), S2.r) * (.9 + .2 * S2.a), dr);
    o.rough = mix(o.rough, .93, dr); o.inlay *= 1. - dr; o.metal *= 1. - dr; o.nb = mix(o.nb, o.nb * .2, dr);
  }
  N = normalize(N - o.nb);
  // specular AA: in-pixel curvature widens the highlight instead of sparkling
  let kr = min(2. * (dot(dnx, dnx) + dot(dny, dny)) * .25, .18);
  let rough = sqrt(sat(sq(o.rough) + kr));
  var g: GO; g.a = vec4f(sqrt(sat3(o.alb)), o.inlay); g.n = vec4f(N, max(rough, .045)); g.m = vec4f(ao, o.metal, o.trans, glass);
  return g;
}
// depth-only pass for plants (High/Medium), then fs runs with depth "equal", so the material is shaded once per
// pixel, not per card layer. EVERY discard in fs reachable by a plant must be mirrored here exactly (LOD dither, mirror
// clip, leaf cutout), or there are holes.
@fragment fn fsDepth(i: VO) {
  let mat = i.mi.x; let tile = max(mat, 32u) - 32u; let luv = atlasUV(tile, i.uv.xy);
  let uvx = dpdx(i.uv.xy); let uvy = dpdy(i.uv.xy);
  let lux = uvx * .245; let luy = uvy * .245; let lq = vec2f(1., 2.); let lg = vec2f(1., 4. / 3.);
  let px = i.clip.xy; let fb = i.mi.y; let nz = ign(px + view.jit.z * 5.588);
  if ((fb & 127u) != 127u) { let f = f32(fb & 127u) / 127.; if ((fb & 128u) != 0u) { if (nz < 1. - f) { discard; } } else if (nz >= f) { discard; } }
  if (REFL && i.wp.y < view.jit.w) { discard; }
  if (mat >= 32u) {
    let c = textureSampleGrad(tLeaf, sLin, luv, lux * lg, luy * lg);
    if (onWall(tile)) {
      let lod = max(0., .5 * log2(min(dot(lux * lq, lux * lq), dot(luy * lq, luy * lq)) * 4194304.));
      if (c.a * cardRim(i.uv.xy, tile) < .5 - .05 * min(lod, 4.)) { discard; }
    } else {
      let lod = max(0., .5 * log2(max(dot(lux * lq, lux * lq), dot(luy * lq, luy * lq)) * 4194304.));
      if (c.a * cardRim(i.uv.xy, tile) < .5 - .05 * min(lod, 4.) - ${LEAFT}) { discard; }
    }
  }
}
`;
// Low (phones): tile GPUs only skip hidden fragments for shaders without discard. So all discards are stripped (LODs
// hard-switch in the vertex stage, streams lose ragged edges, no mirror), and leaves are drawn twice: depth cut out by
// fsPre, then colour where the depth is theirs by fsLeafLow (plainer, never discards). Both must agree on depth exactly:
// the invariant position (INV in quality.js).
const W_GBUF_LOW = W_GBUF.replace(/discard;/g, '') + /*wgsl*/`
@fragment fn fsPre(i: VO) {
  let tile = max(i.mi.x, 32u) - 32u; let uvx = dpdx(i.uv.xy) * .245; let uvy = dpdy(i.uv.xy) * .245; let lq = vec2f(1., 2.);
  let c = textureSample(tLeaf, sLin, atlasUV(tile, i.uv.xy));
  if (i.mi.x >= 32u) {
    let wall = onWall(tile); let ex = dot(uvx * lq, uvx * lq); let ey = dot(uvy * lq, uvy * lq);
    let lod = max(0., .5 * log2(select(max(ex, ey), min(ex, ey), wall) * 4194304.));
    if (c.a * cardRim(i.uv.xy, tile) < .5 - .05 * min(lod, 4.) - select(${LEAFT}, 0., wall)) { discard; }
  }
}
@fragment fn fsLeafLow(i: VO) -> GO {
  let mat = i.mi.x; let tile = max(mat, 32u) - 32u; let c = textureSample(tLeaf, sLin, atlasUV(tile, i.uv.xy));
  let tn = i.tint.rgb * i.tint.rgb; let v = i.uv.z; var alb = tn * .22; var rough = .9; var trans = .2;
  if (mat == 7u) { alb = vec3f(.19, .16, .125) * (.5 + .5 * i.tint.g); trans = 0.; }
  else if (mat >= 32u) {
    var petal: vec3f; trans = .75;
    if (onWall(tile)) { alb = tn * (.4 + .9 * c.r) * mix(vec3f(1.16, 1.05, .78), vec3f(.8, .94, 1.03), c.b) * (.92 + .16 * fract(v * 7.31)); petal = petalOf(i.tint) * (.75 + .6 * c.r) * (.82 + .36 * c.b); rough = .42; }
    else { alb = tn * (.55 + .75 * c.r) * mix(vec3f(1.12, 1.03, .85), vec3f(.85, .97, 1.02), v); petal = petalOf(i.tint) * (.75 + .6 * c.r) * (.85 + .3 * v); rough = .5; }
    if (c.g > .5) { alb = petal; trans = .4; }
  }
  var g: GO; g.a = vec4f(sqrt(sat3(alb)), 0.); g.n = vec4f(normalize(i.n), rough); g.m = vec4f(i.ao, 0., trans, 0.);
  return g;
}
`;
