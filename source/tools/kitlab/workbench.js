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
  const ob = meshKitObelisk(2.4); for (const [x, z] of KP.obelisks) mb.add(ob, x, 0, z);
  const ban = meshKitBanner(); for (const [x, z] of KP.banners) mb.add(ban, x, 0, z);
  const tor = meshKitTorch(); for (const [x, z] of KP.torches) mb.add(tor, x, 0, z); if (terrace) { for (const [x, z] of KP.torchesDoors) mb.add(tor, x, 0, z); for (const [x, z] of KP.torchesHigh) mb.add(tor, x, 17.3, z); for (const [x, z] of KP.torchesHall) mb.add(tor, x, 0.08, z); const pot = meshKitPots(false); for (const [x, z] of KP.potsHall) mb.add(pot, x, 0.08, z); } // (the last ones in its hall)
  for (const o of [-4.7, 4.7]) mb.add(meshKitUrn(), o, 0.32, -131.6); // flanking the doorway
  const pots = meshKitPots(); if (terrace) for (const [x, z, a] of KP.pots) mb.add(pots, x, 17.3, z, a);
  mb.add(meshKitCauseway(-133.6));
  const zp = -199.4; mb.add(meshObelisk(22, 1.1, true), 0, 0.55, zp);
  const beam = meshKitBeam(); for (const f of [-0.62, 0, 0.62]) mb.add(beam, sin(f) * 9.5, 0.05, zp - cos(f) * 9.5, PI - f);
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
  { id: 'obelisk', name: 'Obelisco de canto', kit: 'ObeliskA', build: () => meshKitObelisk(2.4) },
  { id: 'banner', name: 'Estandarte', kit: 'BannerA', build: () => meshKitBanner() },
  { id: 'torch', name: 'Tocha', kit: 'StandingTochA', frame: { az: 1.35, ortho: 1.2 }, build: () => meshKitTorch() }, // (the kit photo frames a larger box: its flame)
  { id: 'bowl', name: 'Braseiro', kit: 'FireBowlA', build: kitFireBowl },
  { id: 'pots', name: 'Potes de barro', kit: 'ClayPots', build: () => meshKitPots() },
  { id: 'beam', name: 'Viga caída', kit: '', build: () => meshKitBeam() },
];
for (const m of MODELS) if (!m.scene) { m.group = 'complex'; if (m.id !== 'complex') m.parent = 'complex'; } // (its parts fold under the complex)

// the kit's measured colours (material PLASTER, eb = KITC, ea = index): none until a model that uses them is in the scene
const KITC = 240, KIT_PAL = [];
