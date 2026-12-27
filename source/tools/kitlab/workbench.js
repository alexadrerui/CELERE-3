// Kit Lab workbench: the models to view, and any model functions being adjusted.
//
// To adjust a model without touching the scene, copy its function from src/meshes.js into this file and edit it here:
// a function declared here replaces the project's one in the Kit Lab only. When it looks right, copy it back into
// src/meshes.js (replacing the old one) and remove it from here.
//
// The scene is the reference: only what is in the scene lives here. The models measured from the kit (textile artisan,
// musician, pyramid and obelisk construction, dock, fruit dealer, metal worker, jackal) are in the local archive,
// reference/kb3d/acervo/workbench_acervo.js (git-ignored; http://localhost:8130/acervo shows them). A model chosen for the
// scene goes from there to src/, placed in src/city.js, as the pyramid complex was.
//
// Each entry: id, name, kit (the part's name in the KitBash3D BldgLgPyramid_A renders, for the reference photos),
// build(lod) returning a built mesh. Coordinates: metres, y up, the model's front facing -z.

const F = FARPYR;
// the complex assembled as in the scene (city.js), around the pyramid's centre
function kitComplex(lod, terrace = KP.terraceOn) {
  // laid out on the kit's own plan (KP, below); the entrance faces -z, the terrace building's side is -x
  const mb = new MB(1 << 17), north = PI / 2, [tx, tz] = KP.terrace;
  mb.add(meshPyramidCased());
  mb.add(meshEnclosure(lod, terrace));
  mb.add(meshKitEntrance(lod), 0, 0, KP.entranceZ);
  if (terrace) mb.add(meshKitTerrace(lod), tx, 0, tz); // its front faces -x
  const ob = meshKitObelisk(lod); for (const [x, z] of KP.obelisks) mb.add(ob, x, 0, z);
  const ban = meshKitBanner(); if (terrace) for (const [x, z] of KP.banners) mb.add(ban, x, 0, z);
  const tor = meshKitTorch(); if (terrace) { for (const [x, z] of KP.torches) mb.add(tor, x, 0, z); for (const [x, z] of KP.torchesDoors) mb.add(tor, x, 0, z); for (const [x, z] of KP.torchesHigh) mb.add(tor, x, 17.3, z); for (const [x, z] of KP.torchesHall) mb.add(tor, x, 0.08, z); const pot = meshKitPots(false); for (const [x, z] of KP.potsHall) mb.add(pot, x, 0.08, z); } // (the last ones in its hall)
  for (const o of [-4.7, 4.7]) mb.add(meshKitUrn(), o, 0.32, -131.6); // flanking the doorway
  const pots = meshKitPots(); if (terrace) for (const [x, z, a] of KP.pots) mb.add(pots, x, 17.3, z, a);
  mb.add(meshKitCauseway(-133.6));
  mb.add(meshKitPost(), 0, 0, -199.36);
  const beam = meshKitBeam(); for (const [x, z, a] of [[0, -210.95, 0], [-8.55, -207.2, PI + 0.818], [8.55, -207.2, PI - 0.818]]) mb.add(beam, x, 0, z, a); // lying in a fan beyond it
  return mb.build();
}
function kitFireBowl(lod) { const mb = new MB(512); fireBowl(mb, 0, 0, 0, 3.0, lod ? 8 : 14); return mb.build(); }

const MODELS = [ // group 'complex': the pyramid complex, in the scene
  { id: 'scene', name: 'Cena principal · Celere', kit: '', scene: true, group: 'scene' }, // (the real page, dev.html, shaders and all)
  { id: 'complex', name: 'Complexo da pirâmide', kit: 'complex', build: kitComplex },
  { id: 'noterrace', name: 'Complexo sem o terraço', kit: 'complex', build: (l) => kitComplex(l, false) },
  { id: 'pyramid', name: 'Pirâmide', kit: 'BuildingB', build: () => meshPyramidCased() },
  { id: 'entrance', name: 'Entrada (portão)', kit: 'BuildingA', kitXform: { c: [-194.62, 260.5], o: [0, 0.45, -7.75] }, build: (l) => meshKitEntrance(l) }, // (kitXform: the kit's point at our origin, for its photos' cameras)
  { id: 'terrace', name: 'Terraço', kit: 'BuildingC', build: (l) => meshKitTerrace(l) },
  { id: 'wall', name: 'Muralha', kit: 'Wall', build: (l) => meshEnclosure(l, true) },
  { id: 'obelisk', name: 'Obelisco de canto', kit: 'ObeliskA', build: (l) => meshKitObelisk(l) },
  { id: 'post', name: 'Obelisco da calçada', kit: '', build: () => meshKitPost() },
  { id: 'banner', name: 'Estandarte', kit: 'BannerA', build: () => meshKitBanner() },
  { id: 'torch', name: 'Tocha', kit: 'StandingTochA', frame: { az: 1.35, ortho: 1.2 }, build: () => meshKitTorch() }, // (the kit photo frames a larger box: its flame)
  { id: 'bowl', name: 'Braseiro', kit: 'FireBowlA', build: kitFireBowl },
  { id: 'pots', name: 'Potes de barro', kit: 'ClayPots', build: () => meshKitPots() },
  { id: 'beam', name: 'Viga caída', kit: '', build: () => meshKitBeam() },
];
for (const m of MODELS) if (!m.scene) { m.group = 'complex'; if (m.id !== 'complex') m.parent = 'complex'; } // (its parts fold under the complex)

// ---- the horned bell and its support (src/meshes.js), over the pyramid's head
// loose pieces to draw, not from the kit: a .glb brought in by tools/kitlab/glb_ref.py (its mesh and photos stay local, in
// reference/kb3d/). The Lab enlarges references x2.4, so their sizes here are the file's / 2.4
MODELS.splice(1, 0, { id: 'ankhbell', name: 'Sino dos chifres e ankhs', kit: 'AnkhHornedBell', kitAsset: 'AnkhHornedBell', group: 'complex', parent: 'complex', loose: true, refs: 'renders', kitXform: { c: [0, 0], o: [0, 0.952, 0] },
  kitInfo: { dims: [1.343, 1.337, 1.903].map((v) => v / 2.4), parts: 1, names: ['Model'], tris: 1313346, rel: '' }, build: (l) => meshHornedBell(l) });

const LAB_UP = -58; // (the Lab hides what is under y = 0: only the pyramid's head is shown)
function kitBellSupport(lod) { const mb = new MB(1 << 17), b = meshHornedBell(lod); mb.add(meshPyramidCased(), 0, LAB_UP, 0); mb.add(meshSlimeArms(lod), 0, LAB_UP, 0); mb.add(b, 0, BELL_Y + LAB_UP, 0, 0, BELL_K); return mb.build(); }
MODELS.splice(2, 0, { id: 'bellsupport', name: 'Suporte do sino · mãos de lodo', kit: '', group: 'complex', parent: 'complex', loose: true, live: true, sigils: [{ at: [0, 134 + LAB_UP, 0], r: 27, h: 25 }, ...SLIME_ARMS.map((a) => ({ at: [a.side * (61.5 + a.out + 6 * sin(a.tilt * DEG)), a.wrist + 6 + LAB_UP, 0], r: 17, h: 11, hand: true }))], build: kitBellSupport },
  { id: 'slime', name: 'Só o lodo', kit: '', group: 'complex', parent: 'complex', loose: true, live: true, build: (l) => { const mb = new MB(1 << 16); mb.add(meshSlimeArms(l), 0, LAB_UP, 0); return mb.build(); } });

// the kit's other buildings: what is still to be made, by size and relevance (its photos, size and parts, until it has a
// model), then those already measured, whose models are in the local archive (/acervo) and not in the scene yet
// the great sphinx near the pyramids (meshWingedSphinx, src/meshes.js), beside the kit's
MODELS.splice(1, 0, { id: 'wingedsphinx', name: 'Esfinge alada das pirâmides', kit: 'Sphinx', kitAsset: 'BldgLgRoyalPalace_A', group: 'complex', parent: 'complex', loose: true, refs: 'renders', refDir: '../../../reference/kb3d/revisao_esfinge/', kitXform: { c: [270.09012, 117.90344], o: [-0.1619, -19.8476, 22.7234] },
  build: (l) => { const mb = new MB(1 << 15); mb.add(meshWingedSphinx(l), 0, 0, 0, PI / 2); return mb.build(); } }); // (turned as it lies in the palace, to set beside the kit's)

const KIT_PT = { BldgLgTempleOfAnubis_A: 'Templo de Anúbis', BldgLgPyramidConstruction_A: 'Pirâmide em construção', BldgLgObelisk_A: 'Grande obelisco',
  BldgLgSacrificialAltar_A: 'Altar de sacrifícios', BldgLgEmbalmingTemple_A: 'Templo de embalsamamento', BldgLgRoyalGarden_A: 'Jardim real',
  BldgLgRoyalPalace_A: 'Palácio real', BldgLgObservatory_A: 'Observatório' };
const ARCHIVED = ['BldgLgPyramidConstruction_A', 'BldgLgObelisk_A', 'BldgMdTextileArtisian_A', 'BldgMdMusician_A', 'BldgSmDock_A', 'BldgSmFruitDealer_A', 'BldgSmMetalWorker_A', 'BldgSmToolMaker_A', 'BldgSmDrinkingHall_A', 'BldgMdTheOracle_A', 'BldgLgRoyalPalace_A'];
{ const rank = { high: 0, medium: 1, low: 2, '': 3 }, sizes = { Lg: 'large', Md: 'medium', Sm: 'small' }, size = (a) => sizes[a.id.slice(4, 6)], order = ['large', 'medium', 'small'];
  const L = KIT_LARGE.filter((a) => a.id !== 'BldgLgPyramid_A').map((a) => ({ a, done: ARCHIVED.includes(a.id) }));
  L.sort((p, q) => p.done - q.done || order.indexOf(size(p.a)) - order.indexOf(size(q.a)) || rank[p.a.rel] - rank[q.a.rel] || q.a.dims[0] * q.a.dims[1] - p.a.dims[0] * p.a.dims[1]);
  for (const { a, done } of L) MODELS.push({ id: a.id, name: KIT_PT[a.id] || a.id.replace(/^Bldg(Lg|Md|Sm)/, '').replace(/_([A-Z])$/, ' $1').replace(/([a-z])([A-Z])/g, '$1 $2'), kit: a.id, kitAsset: a.id, group: done ? 'archived' : size(a), archived: done, refs: 'renders', kitInfo: a, build: null }); }

// the kit's measured colours (material PLASTER, eb = KITC, ea = index): none until a model that uses them is in the scene
const KITC = 240, KIT_PAL = [];

// the stone dam of the pyramids' lake (meshDam, src/meshes.js)
// in its valley: the land as in the scene, and the two waters
function kitDamValley(lod) {
  const mb = new MB(1 << 16); mb.add(meshDam(lod)); mb.mat = M.GROUND; mb.ea = mb.eb = 0;
  const at = (x, z) => { const a = -10 - x, n = z; return [DAM.x + DAM.tx * a - 0.51 * n, DAM.z + DAM.tz * a - 0.86 * n]; }, g = 5, nx = 60, nz = 42, X = (i) => (i - nx / 2) * g, Z = (j) => -100 + j * g, H = [];
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) H.push(terrainH(...at(X(i), Z(j))));
  const h = (i, j) => H[clamp(j, 0, nz) * (nx + 1) + clamp(i, 0, nx)], V = [];
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) { const n = vnorm([h(i - 1, j) - h(i + 1, j), 2 * g, h(i, j - 1) - h(i, j + 1)]); V.push(mb.v(X(i), h(i, j), Z(j), ...n)); }
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i; mb.quad(V[a], V[a + 1], V[a + nx + 2], V[a + nx + 1]); }
  mb.mat = M.SEA; mb.poly([[-150, 0.05, -100], [150, 0.05, -100], [150, 0.05, -5], [-150, 0.05, -5]], [0, 1, 0], 1); mb.poly([[-150, DAM.y, 2], [150, DAM.y, 2], [150, DAM.y, 110], [-150, DAM.y, 110]], [0, 1, 0], 1);
  return mb.build();
}
MODELS.splice(1, 0, { id: 'dam', name: 'Represa de pedra', kit: '', group: 'complex', parent: 'complex', loose: true, build: meshDam }, { id: 'damvalley', name: 'Represa no vale (com a água)', kit: '', group: 'complex', parent: 'complex', loose: true, build: kitDamValley });

// ======== the harbours of the pyramids' waterworks, in their land (src/meshes.js) ========
// a patch of the scene's land round a place, with the waters over it: at(u, v) gives the world's x, z
function kitLand(mb, at, u0, u1, v0, v1, g) { const nu = round((u1 - u0) / g), nv = round((v1 - v0) / g), H = []; mb.mat = M.GROUND; mb.ea = mb.eb = 0; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) H.push(terrainH(...at(u0 + i * g, v0 + j * g))); const h = (i, j) => H[clamp(j, 0, nv) * (nu + 1) + clamp(i, 0, nu)], V = [];
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) V.push(mb.v(u0 + i * g, h(i, j), v0 + j * g, ...vnorm([h(i - 1, j) - h(i + 1, j), 2 * g, h(i, j - 1) - h(i, j + 1)]))); for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i; mb.quad(V[a], V[a + 1], V[a + nu + 2], V[a + nu + 1]); } }
function kitRiverPort(lod) {
  const mb = new MB(1 << 17), at = (x, z) => { const a = -10 - x; return [DAM.x + DAM.tx * a - 0.51 * z, DAM.z + DAM.tz * a - 0.86 * z]; }; mb.add(meshDam(lod)); mb.add(meshRiverQuay(lod)); kitLand(mb, at, -150, 130, -200, 90, 9);
  for (const [k, x, z, a] of RIVER_BOATS) mb.add(boatMesh(k, lod), x, 0, z, a); const bl = meshBlocks(lod), bo = meshBollard(lod); for (const [x, z, a] of [[-47.5, -44, 0.1], [-48, -107, PI / 2], [-47, -140, -0.2]]) mb.add(bl, x, HARB.ry, z, a); for (let z = -160; z < -34; z += 9) if (abs(z - RQ.mid) > 12 && RQ.piers.every((p) => abs(p - z) > 4)) mb.add(bo, RQ.x - 0.6, HARB.ry + 0.1, z);
  mb.mat = M.SEA; mb.ea = mb.eb = 0; mb.poly([[-150, 0.05, -200], [130, 0.05, -200], [130, 0.05, -5], [-150, 0.05, -5]], [0, 1, 0], 1); mb.poly([[-72, DAM.y, 3], [60, DAM.y, 3], [60, DAM.y, 90], [-72, DAM.y, 90]], [0, 1, 0], 1); return mb.build();
}
function kitLakePort(lod) {
  const mb = new MB(1 << 17), Y = 6; const q = new MB(1 << 16); q.add(meshLakeQuay(lod)); kitLand(q, (x, z) => [x + LQ[0], z + LQ[1]], -230, 120, -130, 150, 9);
  for (const [k, x, z, a] of LAKE_BOATS) q.add(boatMesh(k, lod), x - LQ[0], DAM.y, z - LQ[1], a); q.mat = M.SEA; q.ea = q.eb = 0; q.poly([[-230, 12.03, -130], [44, 12.03, -130], [44, 12.03, 150], [-230, 12.03, 150]], [0, 1, 0], 1); mb.add(q.build(), 0, -Y, 0); return mb.build();
}
MODELS.splice(3, 0, { id: 'riverport', name: 'Porto do rio', build: kitRiverPort }, { id: 'lakeport', name: 'Porto das pirâmides', build: kitLakePort }, { id: 'barque', name: 'Barca solar', build: (l) => { const mb = new MB(1 << 14); mb.add(meshBarque(l), 0, 1, 0); return mb.build(); } }, { id: 'skiff', name: 'Bote de pesca', build: (l) => { const mb = new MB(1 << 13); mb.add(meshSkiff(l), 0, 0.5, 0); return mb.build(); } }, { id: 'barge', name: 'Barcaça de blocos', build: (l) => { const mb = new MB(1 << 14); mb.add(meshBarge(l), 0, 1, 0); return mb.build(); } });
for (const m of MODELS) if (['riverport', 'lakeport', 'barque', 'barge', 'skiff'].includes(m.id)) Object.assign(m, { kit: '', group: 'complex', parent: 'complex', loose: true });

// ======== the oracle's house (meshOracle, src/meshes.js), beside the kit's ========
MODELS.splice(1, 0, { id: 'oracle', name: 'Casa do Oráculo (leve)', kit: 'BuildingA', kitAsset: 'BldgMdTheOracle_A', group: 'complex', parent: 'complex', loose: true, refs: 'renders', kitXform: { c: [157.34697, 19.17435], o: [0, 0, 0] }, kitKeys: ['BuildingA', 'BuildingB'], build: (lod) => { const mb = new MB(1 << 18); mb.add(meshOracle(lod)); mb.add(meshOracleYard(lod)); const t = meshOracleTree(lod), [x, z] = ORC_TREE; mb.add(t.mesh, x, 0, z); for (const h of t.hung) mb.add(h.mesh, x + h.at[0], h.at[1], z + h.at[2]); if (lod < 2) for (const h of meshOracleStrings(lod)) mb.add(h.mesh, ...h.at); return mb.build(); } });
MODELS.splice(1, 0, { id: 'quarry', name: 'Pedreira: rocha, obelisco inacabado e molde', kit: '', group: 'complex', parent: 'complex', loose: true, build: (lod) => { const mb = new MB(1 << 19), T = fisherTools(mb, lod).T, up = 0, g = (x, z) => { const h = quarryDune(x, z); return x > -46 && x < 47 && z < 17 ? (z > -12 ? 0 : -3) : max(0.02, mix(0, h, sstep(17, 30, z) + sstep(8, 22, max(-46 - x, x - 47)))); }; mb.add(meshQuarryRock(lod)); T.mud(236); for (let x = -90; x < 90; x += 6) for (let z = -75; z < 48; z += 6) { if (x > -52 && x < 46 && z < -12) continue; const q = [[x, z], [x + 6, z], [x + 6, z + 6], [x, z + 6]].map(([a, b]) => [a, g(a, b), b]); T.face(q, [0, 1, 0]); } mb.ea = mb.eb = mb.ec = 0; return mb.build(); } });
MODELS.splice(1, 0, { id: 'quarrygear', name: 'Pedreira: obelisco pronto, guindaste, escadas e blocos', kit: '', group: 'complex', parent: 'complex', loose: true, build: (lod) => { const mb = new MB(1 << 19); mb.add(MODELS.find((m) => m.id === 'quarry').build(lod)); mb.add(meshQuarryGear(lod)); return mb.build(); } });
MODELS.splice(1, 0, { id: 'quarrycamp', name: 'Pedreira: capela, oficina, casas, lascas e marco', kit: '', group: 'complex', parent: 'complex', loose: true, build: (lod) => { const mb = new MB(1 << 20), T = fisherTools(mb, lod).T, land = (x, z) => max(0.02, quarryDune(x, z) * max(sstep(17, 30, z), sstep(8, 22, max(-46 - x, x - 47)))); mb.add(MODELS.find((m) => m.id === 'quarrygear').build(lod)); T.mud(236); for (let x = -90; x < 90; x += 6) for (let z = 48; z < 66; z += 6) T.face([[x, 0.02, z], [x + 6, 0.02, z], [x + 6, 0.02, z + 6], [x, 0.02, z + 6]], [0, 1, 0]); mb.ea = mb.eb = mb.ec = 0; mb.add(meshQuarryChapel(lod)); mb.add(meshQuarryShop(lod), 3, 0, 19.5); [[10, 45, 0.12], [27, 47.5, 0], [44, 45, -0.14]].forEach(([x, z, a], v) => mb.add(meshQuarryHut(v, lod), x, 0, z, a)); mb.add(meshQuarrySpoil(lod, land)); mb.add(meshQuarryMark(lod), -40, 0, 34, -0.4); return mb.build(); } });
MODELS.splice(1, 0, { id: 'ditches', name: 'Valas, comporta, ponte, linho e romãs (campos)', kit: '', group: 'complex', parent: 'complex', loose: true, build: (lod) => { const mb = new MB(1 << 19), G = fisherTools(mb, lod), T = G.T, land = () => 0, main = [[-24, 0, 0.44], [18, 0, 0.44]], br = [[0, -0.78, 0.22], [0, -30, 0.2]], cut = [[0, -9, 0.2], [2.6, -9, 0.18]];
  ditchBanks(G, lod, main, { w: 0.65, h: 0.2, land, gaps: [[1, 23.38, 24.62]], seed: 1 }); ditchBanks(G, lod, br, { land, gaps: [[-1, 7.79, 8.65], [1, 7.79, 8.65]], ends: [false, true], seed: 2 }); for (const s of [-1, 1]) ditchBanks(G, lod, [[s * 0.72, -9, 0.2], [s * 2.7, -9, 0.18]], { w: 0.36, h: 0.12, land, ends: [true, true], seed: 4 + s });
  const wat = (f) => { const m = new MB(1 << 12); f(m); const b = m.build(), F = new Float32Array(b.vb), st = b.vb.byteLength / b.nv / 4, I = b.ib, q = (k) => [F[k * st], F[k * st + 1], F[k * st + 2]]; T.dye(90)(); for (let i = 0; i < I.length; i += 3) T.face([q(I[i]), q(I[i + 1]), q(I[i + 2])], [0, 1, 0]); }; wat((m) => { ditchWater(m, main, 0.65); ditchWater(m, br, 0.5, 0.42); ditchJoin(m, [0, 0], [0, -1], 0.44, 0.22); for (const s of [-1, 1]) ditchWater(m, [[s * 0.5, -9, 0.2], [s * 2.6, -9, 0.17]], 0.36); }); mb.ea = mb.eb = mb.ec = 0;
  mb.add(meshSluice(lod), 0, 0.24, -1.06, 0); mb.add(meshDitchBridge(lod), 0, 0, -20, 0); T.mud(20); for (const x of [4, -21]) T.face([[x, 0.03, -17], [x + 17, 0.03, -17], [x + 17, 0.03, -3], [x, 0.03, -3]], [0, 1, 0]); mb.ea = mb.eb = mb.ec = 0; for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) mb.add(meshCrop(7, lod), 7 + i * 5.6, 0.05, -7 - j * 5.6, 0); [[-7.5, -6.5], [-14, -6.8], [-10.8, -13]].forEach(([x, z], i) => { mb.add(meshPom(i & 1, lod), x, 0, z, i); mb.add(meshPomFruit(i & 1, lod ? 1 : 0), x, 0, z, i); });
  mb.add(meshDitchOutlet(lod), 32, 3.6, 0, PI); T.grey(150); T.face([[26, 3.6, -14], [38, 3.6, -14], [38, 3.6, 0], [26, 3.6, 0]], [0, 1, 0]); for (const [a, b, n] of [[[26, 0], [38, 0], [0, 0, 1]], [[26, -14], [38, -14], [0, 0, -1]], [[26, 0], [26, -14], [-1, 0, 0]], [[38, 0], [38, -14], [1, 0, 0]]]) { T.limed(200); T.face([[a[0], 0, a[1]], [b[0], 0, b[1]], [b[0], 3.6, b[1]], [a[0], 3.6, a[1]]], n); } ditchBanks(G, lod, [[32, -14, 3.8], [32, -8.2, 3.8]], { land: () => 3.6, seed: 9 }); wat((m) => { ditchWater(m, [[32, -14, 3.8], [32, -8.2, 3.8]]); m.add(meshOutletWater(), 32, 3.6, 0, PI); }); mb.ea = mb.eb = mb.ec = 0; return mb.build(); } });
MODELS.splice(1, 0, { id: 'yard', name: 'Terreiro da colheita (campos)', kit: '', group: 'complex', parent: 'complex', loose: true, build: meshYard });
MODELS.splice(1, 0, { id: 'canallift', name: 'Picotas e aqueduto (campos, canal externo)', kit: '', group: 'complex', parent: 'complex', loose: true, build: (lod) => { const mb = new MB(1 << 18), T = dockTools(mb, lod), g = cliftLand, F4 = (x0, x1, z0, z1, y0, y1 = y0) => T.face([[x0, y0, z0], [x1, y1, z0], [x1, y1, z1], [x0, y0, z1]], [0, 1, 0]); mb.add(meshCanalLift(lod)); T.limed(200); T.face([[0, -4, -34], [0, -4, 16], [0, 3.58, 16], [0, 3.58, -34]], [-1, 0, 0]); F4(0, 5.1, -34, 16, 3.58); T.face([[5.1, 3, -34], [5.1, 3, 16], [5.1, 3.58, 16], [5.1, 3.58, -34]], [1, 0, 0]); T.face([[60.3, 4, -34], [60.3, 4, 16], [60.3, g(58) + 0.05, 16], [60.3, g(58) + 0.05, -34]], [1, 0, 0]); T.grey(150); for (let x = 5.1; x < 100; x += 2) F4(x, x + 2, -34, 16, g(x), g(x + 2)); T.limed(255); F4(55.7, 60.3, -34, 16, g(58) + 0.05); T.mud(8); F4(-14, 0, -34, 16, 0); T.dye(90)(); const m = meshCanalLiftWater(), F = new Float32Array(m.vb), st = m.vb.byteLength / m.nv / 4; for (let i = 0; i < m.nv; i += 4) T.face([0, 1, 2, 3].map((j) => [F[(i + j) * st], F[(i + j) * st + 1], F[(i + j) * st + 2]]), [0, 1, 0]); mb.ea = mb.eb = mb.ec = 0; return mb.build(); } });
MODELS.splice(1, 0, ...[0, 1].map((v) => ({ id: v ? 'lift2' : 'lift', name: v ? 'Picotas e aqueduto (vila, hortas do oeste)' : 'Picotas e aqueduto (vila, hortas do leste)', kit: '', group: 'complex', parent: 'complex', loose: true, build: (lod) => { const mb = new MB(1 << 18), T = dockTools(mb, lod), g = liftLand(v); mb.add(meshWaterLift(v, lod)); T.grey(150); for (let z = -14; z < 80; z += 2) T.face([[-14, g(0, z), z], [14, g(0, z), z], [14, g(0, z + 2), z + 2], [-14, g(0, z + 2), z + 2]], [0, 1, 0]); T.mud(8); T.face([[-14, 0, -14], [14, 0, -14], [14, 0, 2], [-14, 0, 2]], [0, 1, 0]); T.limed(255); for (let z = LIFTS[v].way[0] + 1.6; z < LIFTS[v].way[1] - 1.7; z += 1) T.face([[-14, g(0, z) + 0.05, z], [14, g(0, z) + 0.05, z], [14, g(0, z + 1) + 0.05, z + 1], [-14, g(0, z + 1) + 0.05, z + 1]], [0, 1, 0]); T.dye(90)(); const m = meshLiftWater(v), F = new Float32Array(m.vb), st = m.vb.byteLength / m.nv / 4; for (let i = 0; i < m.nv; i += 4) T.face([0, 1, 2, 3].map((j) => [F[(i + j) * st], F[(i + j) * st + 1], F[(i + j) * st + 2]]), [0, 1, 0]); mb.ea = mb.eb = mb.ec = 0; return mb.build(); } })));
MODELS.splice(1, 0, { id: 'inn', name: 'Pousada das caravanas (oásis)', kit: '', group: 'complex', parent: 'complex', loose: true, build: (lod) => { const mb = new MB(1 << 18); for (const f of [meshInn, meshInnCloths, meshInnGoods]) mb.add(f(lod)); for (const [x, y, z] of INN_PLANTS) mb.add(meshHallPlant(lod), x, y - 0.1, z, x + z, 0.5); return mb.build(); } });
MODELS.splice(2, 0, { id: 'camp', name: 'Acampamento das caravanas (oásis)', kit: '', group: 'complex', parent: 'complex', loose: true, build: (lod) => { const mb = new MB(1 << 18); CAMP.forEach((c, i) => mb.add(meshTent(i, lod), c[0], 0, c[1], campYaw(c))); mb.add(meshCampFire(lod)); mb.add(meshCampLoads(lod), -9, 0, 22.5, 0.12); mb.add(meshCampTrough(0, lod), -21.5, 0, 28.5, 0.45); mb.add(meshCampTrough(1, lod), -13, 0, 32, 0.45); return mb.build(); } });
MODELS.splice(3, 0, { id: 'oasis', name: 'Poço, picota, cercas e marco (oásis)', kit: '', group: 'complex', parent: 'complex', loose: true, build: (lod) => { const mb = new MB(1 << 18); mb.add(meshOasisWell(lod)); mb.add(meshShaduf(lod), 15, 0, 0); for (const i of [0, 1]) mb.add(meshSandScreen(i, lod), -15, 0, i * 8.4 - 4.2); mb.add(meshWaystone(lod), 7, 0, -12); return mb.build(); } });
MODELS.splice(1, 0, { id: 'fishers', name: 'Casas dos pescadores (seis)', kit: '', group: 'complex', parent: 'complex', loose: true, build: (lod) => { const mb = new MB(1 << 19); for (let i = 0; i < 6; i++) mb.add(meshFisher(i, lod), (i % 3 - 1) * 31, 0, i < 3 ? -13 : 13); return mb.build(); } });
MODELS.splice(1, 0, { id: 'dock', name: 'Dock A (leve)', kit: 'dk_BuildingC', kitAsset: 'BldgSmDock_A', group: 'complex', parent: 'complex', loose: true, refs: 'renders', kitXform: { c: [-189.35949, -71.90284], o: [0, 0, 0] }, kitKeys: ['BuildingA', 'BuildingB', 'BuildingC', 'RoofStructure', 'DockA', 'DockB', 'DockC', 'DockD', 'DockE'], build: (lod) => { const mb = new MB(1 << 18); for (const f of [meshDock, meshDockGoods, meshDockShip, meshDockCanoe]) mb.add(f(lod)); return mb.build(); } });
MODELS.splice(1, 0, { id: 'music', name: 'Musician (leve)', kit: 'ms_BuildingC', kitAsset: 'BldgMdMusician_A', group: 'complex', parent: 'complex', loose: true, refs: 'renders', kitXform: { c: [69.26377, -72.48966], o: [0, 0, 0] }, kitKeys: ['ms_BuildingC', 'ms_BuildingB', 'ms_BuildingA', 'ms_RoofStructureA', 'ms_RoofStructureB'], build: (lod) => { const mb = new MB(1 << 18); mb.add(meshMusic(lod)); mb.add(meshMusicGoods(lod)); return mb.build(); } });
MODELS.splice(1, 0, { id: 'loom', name: 'Textile Artisan (leve)', kit: 'ta_BuildingA', kitAsset: 'BldgMdTextileArtisian_A', group: 'complex', parent: 'complex', loose: true, refs: 'renders', kitXform: { c: [-73.925, -73.663], o: [0, 0, 0] }, kitKeys: ['ta_BuildingA'], build: (lod) => { const mb = new MB(1 << 18); mb.add(meshLoom(lod)); mb.add(meshLoomGoods(lod)); mb.add(meshLoomPlants(lod)); return mb.build(); } });
MODELS.splice(1, 0, { id: 'tool', name: 'Tool Maker (leve)', kit: 'tm_BuildingD', kitAsset: 'BldgSmToolMaker_A', group: 'complex', parent: 'complex', loose: true, refs: 'renders', kitXform: { c: [180.517448, -72.024914], o: [0, 0, 0] }, kitKeys: ['tm_BuildingD'], build: (lod) => { const mb = new MB(1 << 18); mb.add(meshTool(lod)); mb.add(meshToolGoods(lod)); return mb.build(); } });
MODELS.splice(1, 0, { id: 'smith', name: 'Metal Worker (leve)', kit: 'mw_Building', kitAsset: 'BldgSmMetalWorker_A', group: 'complex', parent: 'complex', loose: true, refs: 'renders', kitXform: { c: [20.641246, -72.397804], o: [0, 0, 0] }, kitKeys: ['mw_Building'], build: (lod) => { const mb = new MB(1 << 18); mb.add(meshSmith(lod)); mb.add(meshSmithGoods(lod)); return mb.build(); } });
MODELS.splice(1, 0, { id: 'fruit', name: 'Fruit Dealer (leve)', kit: 'fd_Building', kitAsset: 'BldgSmFruitDealer_A', group: 'complex', parent: 'complex', loose: true, refs: 'renders', kitXform: { c: [-26.98068, -72.28186], o: [0, 0, 0] }, kitKeys: ['fd_Building'], build: (lod) => { const mb = new MB(1 << 18); mb.add(meshFruit(lod)); mb.add(meshFruitGoods(lod)); return mb.build(); } });
MODELS.splice(1, 0, { id: 'hall', name: 'Drinking Hall (leve)', kit: 'BuildingC', kitAsset: 'BldgSmDrinkingHall_A', group: 'complex', parent: 'complex', loose: true, refs: 'renders', kitXform: { c: [30.812447, 19.1952], o: [0, 0, 0] }, kitKeys: ['BuildingA', 'BuildingB', 'BuildingC'], build: (lod) => { const mb = new MB(1 << 18); mb.add(meshHall(lod)); mb.add(meshHallGoods(lod)); for (const [x, z] of HALL_PLANTS) mb.add(meshHallPlant(lod), x, 0, z); return mb.build(); } });

// ======== the pyramid still being built (meshPyramidRise, src/meshes.js), beside the kit's body ========
MODELS.splice(1, 0, { id: 'rise', name: 'Pirâmide em construção (leve)', kit: 'BuildingC', kitAsset: 'BldgLgPyramidConstruction_A', group: 'complex', parent: 'complex', loose: true, refs: 'renders', kitXform: { c: [209.36101, 315.90913], o: [2.3, 0, 2.9] }, kitKeys: ['BuildingC', ...['A', 'B', 'C', 'D'].map((k) => 'WoodenRamp' + k), ...['A', 'B', 'C', 'D', 'E'].map((k) => 'Scaffolding' + k), ...['F', 'G', 'H', 'I', 'J', 'K'].map((k) => 'Ladder' + k), 'CraneA', 'CraneB', 'HamsterWheelA', 'HamsterWheelB', 'StoneBlockA', 'StoneBlockB', ...['A', 'B', 'C', 'D'].map((k) => 'StoneBlocks' + k), 'BenchA', 'BenchB', 'Bricks', 'Bucket', 'BuildingA', 'BuildingB', 'CarrierA', 'CarrierB', 'CarrierC', 'ClayPotA', 'ClayPotB', 'ClayPotC', 'ClayPotD', 'ClayPotE', 'ClayPots', 'CookingPotA', 'CookingPotB', 'CookingPotC', 'CookingPotD', 'CrateA', 'CrateB', 'CratesA', 'CratesB', 'CratesC', 'CratesD', 'CratesE', 'CratesF', 'CratesG', 'CratesH', 'CratesI', 'CratesJ', 'FirePitA', 'FirePitB', 'FirePitC', 'FirePitD', 'FirePitE', 'FirePitF', 'FirePitG', 'FirePitH', 'FirePitI', 'Hammer', 'LadderA', 'LadderB', 'LadderC', 'LadderD', 'LadderE', 'Level', 'RugsA', 'RugsB', 'RugsC', 'RugsD', 'SackPileA', 'SackPileB', 'SackPileC', 'SacksA', 'SacksB', 'SacksC', 'SacksD', 'StoolA', 'StoolB', 'Table', 'TentA', 'TentB', 'WashBasin', 'WoodPileA', 'WoodPileB', 'WoodPileC', 'WoodPileD', 'WoodPlanks'],
  build: (l) => { const mb = new MB(1 << 16); mb.add(meshPyramidRise(l)); mb.add(meshRiseWorks(l)); mb.add(meshRiseGear(l)); mb.add(meshRiseCamp(l)); mb.add(meshRiseGoods(l)); return mb.build(); } });

// ======== the quarter the sandstorm buried (src/meshes.js), in its land ========
const kitBuried = (g, l, R = 90, st = 4) => { const mb = new MB(1 << 17), q = new MB(1 << 16), Y = terrainH(...g.c) - 4; kitLand(q, (x, z) => [x + g.c[0], z + g.c[1]], -R, R, -R, R, st); q.add(meshBuriedSand(g, terrainH, null, M.GROUND)); q.add(meshBuried(g, l, terrainH)); mb.add(q.build(), 0, -Y, 0); return mb.build(); };
MODELS.splice(1, 0, ...[[BURIED[0], 'Soterrado · templo e bairro do vale', 88], [BURIED[6], 'Soterrado · um grupo de casas', 90], [{ ...BURIED[0], c: [676, -108], houses: [], walls: [], obelisks: [] }, 'Soterrado · só o templo', 44, 3],
  [BURIED.find((g) => g.plaza), 'Soterrado · praça das colunas', 40, 2], [BURIED.find((g) => g.mansion), 'Soterrado · casarão com pátio', 40, 2], [BURIED.find((g) => g.gate), 'Soterrado · portão e muralha', 48, 2], [BURIED.find((g) => g.watch), 'Soterrado · torre de vigia', 36, 2],
  [{ id: 'one', c: [474, -210], houses: BURIED[6].houses.slice(0, 1), walls: [], obelisks: [] }, 'Soterrado · uma casa', 18, 2]].map(([g, name, R, st], i) => ({ id: 'buried' + i, name, kit: '', group: 'complex', parent: 'complex', loose: true, build: (l) => kitBuried(g.id === 'one' ? { ...g, c: g.houses[0].slice(0, 2) } : g, l, R, st) })));

// ======== the works in the buried quarter: carts, tools, what holds walls and sand (WORKS, src/meshes.js), side by side on sand ========
const workShow = (list) => (l) => { const mb = new MB(1 << 15); let X0 = 0, X1 = 0, Z0 = 0, Z1 = 0; for (const [k, x, z, a, o] of list) { mb.add(meshWork(k, l, o, (x * 7 + z * 3 + 50) & 255), x, 0, z, a); X0 = min(X0, x); X1 = max(X1, x); Z0 = min(Z0, z); Z1 = max(Z1, z); }
  mb.mat = M.GROUND; mb.ea = mb.eb = mb.ec = 0; mb.poly([[X0 - 6, 0, Z0 - 6], [X0 - 6, 0, Z1 + 6], [X1 + 6, 0, Z1 + 6], [X1 + 6, 0, Z0 - 6]], [0, 1, 0], 1); return mb.build(); };
MODELS.splice(1, 0, ...[
  ['Canteiro · carrinhos e trenós', [['cart', -6, -3, 0, { load: 'sand' }], ['cart', -6, 2.2, 0, { load: 'bricks' }], ['cart', 2, -3, 0, { load: 'boards', open: true }], ['cart', 1.5, 2, 0, { hand: true, load: 'sand' }], ['cart', 6, 2, 0, { hand: true }], ['sledge', -6, 6.4, 0, {}], ['sledge', 3, 6.4, 0, { load: 'jars' }], ['barrow', 8.5, -3.6, 0, {}], ['barrow', 8.5, -1.6, 0, { load: 'baskets' }]]],
  ['Canteiro · ferramentas e tijolos', [['tools', -6, 0, 0], ['spoil', -1.5, -2, 0], ['brickyard', 4.5, 0, 0], ['boards', -1, 3, 0], ['awning', -7, 7, 0]]],
  ['Canteiro · escoras e contenção', [['windbreak', -8, 0, 0, { n: 4 }], ['sacks', -3.5, 0, 0, { n: 7, h: 3 }], ['shore', 0, 0, 0, { h: 3.6, n: 3 }], ['scaffold', 6, 0, 0, { f: 2 }], ['sheers', 11.5, 0, 0, { drum: true }], ['sheers', 11.5, 7, 0.6, {}]]],
].map(([name, list], i) => ({ id: 'works' + i, name, kit: '', group: 'complex', parent: 'complex', loose: true, build: workShow(list) })));
