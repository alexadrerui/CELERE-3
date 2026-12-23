# Bring a loose .glb into the Kit Lab as a reference to draw from (LOCAL ONLY, as with kit_mesh.py: everything it writes
# goes under reference/kb3d/, which git ignores; the model itself must never be copied into src/, the build or a commit):
#   blender -b --factory-startup --python tools/kitlab/glb_ref.py -- <file.glb> <Name> mesh|shots [i n]
# mesh: reference/kb3d/mesh/<Name>_Model.bin and its index.json entry, thinned to about 400,000 triangles, each triangle in
#       its colour sampled from the texture (64 colours, "cols" in the index). shots: the photos (part i of n), with their
#       cameras in <name>/<Name>_closeups.json, and the three the Lab opens on, in renders/.
# The Lab enlarges every reference x2.4 (the kit's scale); a loose piece is written / 2.4, so it shows at its file's size.
import bpy, sys, os, json, math
import numpy as np
from mathutils import Vector, Matrix
a = sys.argv[sys.argv.index("--") + 1:]; GLB, NAME, MODE = a[:3]; I, N = (int(a[3]), int(a[4])) if len(a) > 4 else (0, 1); K = 2.4
KB = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "../../../reference/kb3d")); DIR = os.path.join(KB, NAME)
bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=os.path.abspath(GLB))
O = [o for o in bpy.data.objects if o.type == 'MESH']
for o in O: M = o.matrix_world.copy(); o.parent = None; o.data.transform(Matrix.Scale(1 / K, 4) @ M); o.matrix_world = Matrix()
def verts(me): P = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', P); return P.reshape(-1, 3)
A = np.vstack([verts(o.data) for o in O]); lo, hi = A.min(0), A.max(0); box = [lo.tolist(), hi.tolist()]
if MODE == 'mesh':
    total = sum(len(o.data.polygons) for o in O); pos, col = [], []
    for o in O:
        if total > 400000: m = o.modifiers.new('d', 'DECIMATE'); m.ratio = 400000 / total
        me = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); me.calc_loop_triangles(); n = len(me.loop_triangles)
        T = np.empty(n * 3, np.int32); me.loop_triangles.foreach_get('vertices', T); pos.append(verts(me)[T].reshape(-1, 9))
        L = np.empty(n * 3, np.int32); me.loop_triangles.foreach_get('loops', L); uv = np.empty(len(me.loops) * 2, np.float32); me.uv_layers.active.data.foreach_get('uv', uv); uv = uv.reshape(-1, 2)[L].reshape(-1, 3, 2).mean(1)
        nt = o.data.materials[0].node_tree; s = [l for l in nt.links if l.to_socket.name == 'Base Color'][0].from_node
        while s.type != 'TEX_IMAGE': s = [i for i in s.inputs if i.is_linked][0].links[0].from_node
        mp = s.inputs['Vector'].links[0].from_node if s.inputs['Vector'].is_linked else None
        if mp and mp.type == 'MAPPING': # (the file's texture transform)
            uv = uv * np.array(mp.inputs['Scale'].default_value)[:2] + np.array(mp.inputs['Location'].default_value)[:2]
        im = s.image; w, h = im.size; px = np.empty(w * h * 4, np.float32); im.pixels.foreach_get(px); px = px.reshape(h, w, 4)
        q = np.floor((uv % 1) * [w, h]).astype(int); col.append(px[np.clip(q[:, 1], 0, h - 1), np.clip(q[:, 0], 0, w - 1), :3])
    pos, col = np.vstack(pos), np.vstack(col); rng = np.random.default_rng(1); C = col[rng.choice(len(col), 64, replace=False)]
    near = lambda X, C: np.concatenate([((x[:, None] - C) ** 2).sum(2).argmin(1) for x in np.array_split(X, 1 + len(X) // 50000)])
    S = col[rng.choice(len(col), 40000)]
    for _ in range(12): k = near(S, C); C = np.array([S[k == i].mean(0) if (k == i).any() else C[i] for i in range(64)])
    k = near(col, C); f = f"{NAME}_Model.bin"
    with open(os.path.join(KB, 'mesh', f), 'wb') as F: F.write(pos.astype('<f4').tobytes()); F.write(k.astype(np.uint8).tobytes())
    p = os.path.join(KB, 'mesh', 'index.json'); X = json.load(open(p))
    X[NAME + '/Model'] = dict(file=f, tris=len(pos), mats=[f'c{i}' for i in range(64)], cols=C.round(3).tolist(), box=box, base=False, ratio=round(len(pos) / total, 4)); X[NAME + '/'] = dict(asset=True, box=box, tris=len(pos), ratio=round(len(pos) / total, 4))
    json.dump(X, open(p + '.new', 'w'), indent=1); os.replace(p + '.new', p); print('MESH', len(pos), 'of', total, 'box x2.4', (lo * K).round(3), (hi * K).round(3)); sys.exit()
os.makedirs(DIR, exist_ok=True); s = bpy.context.scene; w = bpy.data.worlds.new('w'); s.world = w; w.use_nodes = True; b = w.node_tree.nodes['Background']; b.inputs[0].default_value = (1, 1, 1, 1); b.inputs[1].default_value = .7
s.render.engine = [e.identifier for e in bpy.types.RenderSettings.bl_rna.properties['engine'].enum_items if 'EEVEE' in e.identifier][0]; s.render.resolution_x, s.render.resolution_y = 1600, 1200; s.view_settings.view_transform = 'Standard'
sun = bpy.data.objects.new('l', bpy.data.lights.new('l', 'SUN')); sun.data.energy = 2.5; s.collection.objects.link(sun); cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); s.collection.objects.link(cam); s.camera = cam; cam.data.clip_start = .001
c, d = (lo + hi) / 2, hi - lo; R = float(np.linalg.norm(d)) / 2; fit = R / math.tan(math.atan(18 / 35) * .92); shots = []
def orb(az, el): t, e = math.radians(az), math.radians(el); return np.array([math.sin(t) * math.cos(e), -math.cos(t) * math.cos(e), math.sin(e)])
P = lambda f, loc, tgt, **k: shots.append(dict(file=f, view='', cam=dict(loc=[float(v) for v in loc], tgt=[float(v) for v in tgt], **k)))
for el in (0, 22, 50):
    for az in range(0, 360, 45): P(f'{NAME}_orbit_az{az:03d}_el{el:02d}.png', c + orb(az, el) * fit, c, lens=35)
for n, v, W, H in (('front', (0, -1, 0), d[0], d[2]), ('back', (0, 1, 0), d[0], d[2]), ('left', (-1, 0, 0), d[1], d[2]), ('right', (1, 0, 0), d[1], d[2]), ('top', (0, 0, 1), d[0], d[1]), ('bottom', (0, 0, -1), d[0], d[1])):
    P(f'{NAME}_ortho_{n}.png', c + np.array(v) * R * 4, c, ortho=float(max(W, H * 4 / 3) * 1.08))
for az in (0, 45, 90): # close, square on, a third of the height at a time
    for i, n in enumerate(('foot', 'mid', 'neck', 'crown')): t = np.array([c[0], c[1], lo[2] + d[2] * (.125 + .25 * i)]); P(f'{NAME}_close_az{az:03d}_{i}{n}.png', t + orb(az, 0) * R * 4, t, ortho=float(d[2] * .3 * 4 / 3))
def shoot(q, path):
    m = q['cam']; loc, tgt = Vector(m['loc']), Vector(m['tgt']); v = (loc - tgt).normalized(); cam.location = loc; cam.rotation_euler = (-v).to_track_quat('-Z', 'Y').to_euler(); cam.data.type = 'ORTHO' if 'ortho' in m else 'PERSP'
    if 'ortho' in m: cam.data.ortho_scale = m['ortho']
    else: cam.data.lens = m['lens']
    side = Vector((0, 0, 1)).cross(v); side = side.normalized() if side.length > .01 else Vector((1, 0, 0)); sun.rotation_euler = (-(v - side * .6 + Vector((0, 0, .7)))).to_track_quat('-Z', 'Y').to_euler(); s.render.filepath = path; bpy.ops.render.render(write_still=True)
for q in shots[I::N]: shoot(q, os.path.join(DIR, q['file']))
if I == 0:
    import shutil; json.dump(dict(part=NAME, box=box, shots=shots), open(os.path.join(DIR, NAME + '_closeups.json'), 'w'), indent=1)
    g = {q['file']: q for q in shots}
    for x, y in (('orbit_az045_el22', ''), ('ortho_front', '_front'), ('ortho_top', '_top')): shoot(g[f'{NAME}_{x}.png'], os.path.join(KB, 'renders', NAME + y + '.png'))
print('SHOTS', len(shots[I::N]))
