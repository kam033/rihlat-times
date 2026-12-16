# يبني ملف البطل للعبة من ملف Meshy المتحرك (هيكل Mixamo) ويضيف حركات مصنوعة يدويًا:
# Idle, LookAround, Walk, Pull, Heave, Stumble, Victory, Defeat, Fall, Hit, OpenDoor  + Run من Meshy
# الاستعمال: blender -b --factory-startup --python build2.py -- <in.glb> <out.glb> [previewDir]
import bpy, sys, math
from mathutils import Vector, Quaternion
argv = sys.argv[sys.argv.index('--') + 1:]
src, out = argv[0], argv[1]
prev = argv[2] if len(argv) > 2 else None
TARGET_H = 1.8

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)
for o in list(bpy.data.objects):
    if o.type == 'MESH' and o.name.startswith('Icosphere'): bpy.data.objects.remove(o)
arm = [o for o in bpy.data.objects if o.type == 'ARMATURE'][0]
mesh = [o for o in bpy.data.objects if o.type == 'MESH'][0]
fps = bpy.context.scene.render.fps
src_actions = list(bpy.data.actions)

# ---------- إصلاح ربط الساقين: Meshy ربط الحذاءين وجزءًا من الساق اليسرى بعظام إضافية لا تتحرك ----------
# (Bone_000/002/003/004/005) فكانت القدم تبقى ثابتة وتتمدد الساق. ننقل أوزانها إلى عظام الساقين حسب الموضع.
BAD = ['Bone_000', 'Bone_002', 'Bone_003', 'Bone_004', 'Bone_005']
def _bone_z(n): return (arm.matrix_world @ arm.data.bones[n].head_local)
hipL, hipR = _bone_z('mixamorig:LeftUpLeg'), _bone_z('mixamorig:RightUpLeg')
kneeL, kneeR = _bone_z('mixamorig:LeftFoot'), _bone_z('mixamorig:RightFoot')
midX = (hipL.x + hipR.x) / 2
def grp(n): return mesh.vertex_groups.get(n) or mesh.vertex_groups.new(name=n)
bad_idx = {mesh.vertex_groups[n].index: n for n in BAD if mesh.vertex_groups.get(n)}
moved = 0
def smooth(a, b, x):
    t = min(1, max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t)
for v in mesh.data.vertices:
    w = sum(g.weight for g in v.groups if g.group in bad_idx)
    if w <= 0: continue
    p = mesh.matrix_world @ v.co
    side = 'Left' if p.x > midX else 'Right'
    hip, knee = (hipL, kneeL) if side == 'Left' else (hipR, kneeR)
    for gi in list(bad_idx): mesh.vertex_groups[bad_idx[gi]].remove([v.index])
    # تحت الركبة: الساق السفلية (مع الحذاء) — حول الركبة: مزج — فوق الفخذ قرب الورك: مزج مع Hips
    tUp = smooth(knee.z - 0.06, knee.z + 0.06, p.z)          # 0 ساق سفلية، 1 فخذ
    tHip = smooth(hip.z - 0.12, hip.z + 0.02, p.z)            # 1 = منطقة الورك
    wFoot = w * (1 - tUp); wUp = w * tUp * (1 - tHip); wHips = w * tUp * tHip
    if wFoot > 1e-4: grp('mixamorig:' + side + 'Foot').add([v.index], wFoot, 'ADD')
    if wUp > 1e-4: grp('mixamorig:' + side + 'UpLeg').add([v.index], wUp, 'ADD')
    if wHips > 1e-4: grp('mixamorig:Hips').add([v.index], wHips, 'ADD')
    moved += 1
print('REWEIGHT moved', moved, 'verts; midX', round(midX, 3), 'kneeZ', round(kneeL.z, 2), round(kneeR.z, 2))

# ---------- أدوات: الدوران بمحاور العالم (الأمام = -Y، الأعلى = +Z، يسار الشخصية = +X) ----------
P = 'mixamorig:'
pose = {}
def reset():
    pose.clear()
def rw(bone, axis, ang):
    """دوران حول محور في فضاء العالم عند مفصل العظمة (يتراكم)"""
    pose.setdefault(bone, Quaternion())
    pose[bone] = Quaternion(Vector(axis), ang) @ pose[bone]
hipsLoc = Vector()
def apply_pose():
    for pb in arm.pose.bones:
        pb.rotation_mode = 'QUATERNION'
        R = pb.bone.matrix_local.to_quaternion()
        q = pose.get(pb.name.replace(P, ''), Quaternion())
        pb.rotation_quaternion = R.inverted() @ q @ R
        pb.location = (0, 0, 0)
    hp = arm.pose.bones[P + 'Hips']
    hp.location = hp.bone.matrix_local.to_quaternion().inverted() @ hipsLoc
X, Y, Z = (1, 0, 0), (0, 1, 0), (0, 0, 1)
# اتجاهات مفيدة: ثني الجذع للأمام = +X ، رفع الساق/الذراع للأمام = -X ، ثني الركبة = +X
def lean(a): rw('Spine', X, a * 0.5); rw('Spine2', X, a * 0.5)
def thigh(side, a): rw(side + 'UpLeg', X, -a)          # a>0 الساق للأمام
def knee(side, a): rw(side + 'Foot', X, a)             # a>0 ثني الركبة (الساق السفلية للخلف)
def armfwd(side, a): rw(side + 'Arm', X, -a)           # a>0 الذراع للأمام
def armup(side, a): rw(side + 'Arm', Y, (-a if side == 'Left' else a))  # a>0 رفع الذراع جانبيًا
def elbow(side, a): rw(side + 'ForeArm', X, -a)

def make(name, seconds, fn, step=2):
    frames = max(2, int(round(fps * seconds)))
    act = bpy.data.actions.new(name)
    arm.animation_data_create(); arm.animation_data.action = act
    for f in range(0, frames + 1, step) if frames % step == 0 else list(range(0, frames, step)) + [frames]:
        global hipsLoc
        reset(); hipsLoc = Vector(); fn(f / frames)
        apply_pose()
        for pb in arm.pose.bones:
            pb.keyframe_insert('rotation_quaternion', frame=f)
            if pb.name == P + 'Hips': pb.keyframe_insert('location', frame=f)
    arm.animation_data.action = None
    return act

S = lambda t, k=1, ph=0: math.sin(2 * math.pi * (t * k) + ph)
def ease(t): return t * t * (3 - 2 * t)

def idle(t):
    w = S(t)
    lean(0.03 * w); rw('Neck', X, -0.02 * w); rw('Head', Z, 0.06 * S(t, 1, 1))
    armfwd('Left', 0.03 * w); armfwd('Right', -0.03 * w)
    hipsLoc.z = 0.006 * w
def look(t):
    w = S(t)
    rw('Head', Z, 0.55 * w); rw('Neck', Z, 0.2 * w); rw('Spine2', Z, 0.15 * w); lean(0.03)
def walk(t):
    # دورة مشي كاملة (خطوتان): الساقان بالتناوب، ثني الركبة عند رفع القدم، الذراعان عكس الساقين، اهتزاز الورك
    s = S(t)  # +1: الساق اليسرى للأمام
    thigh('Left', 0.42 * s); thigh('Right', -0.42 * s)
    knee('Left', 0.15 + 0.55 * max(0, S(t, 1, -1.2))); knee('Right', 0.15 + 0.55 * max(0, -S(t, 1, -1.2)))
    armfwd('Left', -0.28 * s); armfwd('Right', 0.18 * s); elbow('Left', 0.15)
    rw('Spine', Z, 0.07 * s); rw('Hips', Z, -0.06 * s); lean(0.06)
    hipsLoc.z = -0.025 + 0.025 * abs(math.cos(math.pi * 2 * t))
def pull(t):
    # يمسك الحبل بقوة: ركبتان مثنيتان، ذراعان للأمام، جذع للخلف قليلًا، شدّ متكرر
    w = S(t)
    thigh('Left', 0.35); thigh('Right', -0.05); knee('Left', 0.45); knee('Right', 0.55)
    armfwd('Left', 0.3 + 0.06 * w); armfwd('Right', 0.3 + 0.06 * w); elbow('Left', -0.1 - 0.08 * w); elbow('Right', -0.1 - 0.08 * w)
    lean(-0.12 - 0.05 * w); rw('Head', X, 0.1)
    hipsLoc.z = -0.1 - 0.01 * w; hipsLoc.y = 0.05
def heave(t):
    w = S(t)
    thigh('Left', 0.5); thigh('Right', -0.1 + 0.08 * w); knee('Left', 0.6); knee('Right', 0.7)
    armfwd('Left', 0.25 + 0.15 * w); armfwd('Right', 0.25 + 0.15 * w); elbow('Left', -0.15 + 0.2 * w); elbow('Right', -0.15 + 0.2 * w)
    lean(-0.25 - 0.1 * w); rw('Head', X, 0.15); rw('Spine2', Z, 0.08 * w)
    hipsLoc.z = -0.14 + 0.02 * w; hipsLoc.y = 0.08
def stumble(t):
    k = math.sin(math.pi * min(1, t * 1.2))
    lean(0.55 * k); thigh('Left', 0.5 * k); knee('Left', 0.4 * k); thigh('Right', -0.2 * k)
    armfwd('Left', 0.5 * k); armfwd('Right', 0.45 * k); armup('Left', 0.4 * k); armup('Right', 0.3 * k)
    rw('Head', X, -0.3 * k); hipsLoc.y = -0.12 * k; hipsLoc.z = -0.05 * k
def victory(t):
    j = max(0, math.sin(math.pi * min(1, t / 0.45)))  # قفزة فرح ثم ثبات
    up = ease(min(1, t / 0.3))
    armup('Left', 2.3 * up); armup('Right', 2.1 * up); elbow('Left', 0.2); elbow('Right', 0.2)
    rw('Head', X, -0.25 * up); lean(-0.12 * up + 0.05 * S(t, 3))
    thigh('Left', 0.25 * j); knee('Left', 0.5 * j); knee('Right', 0.3 * j)
    hipsLoc.z = 0.22 * j + 0.015 * S(t, 3)
def defeat(t):
    k = ease(min(1, t / 0.6))
    lean(0.7 * k); rw('Neck', X, 0.25 * k); rw('Head', X, 0.35 * k)
    armfwd('Left', 0.25 * k); armfwd('Right', 0.3 * k); armup('Left', -0.2 * k); armup('Right', -0.15 * k)
    knee('Left', 0.45 * k); knee('Right', 0.45 * k); thigh('Left', 0.2 * k); thigh('Right', 0.2 * k)
    hipsLoc.z = -0.12 * k
def fall(t):
    k = ease(min(1, t / 0.7))
    lean(-0.6 * k); rw('Head', X, -0.3 * k)
    armup('Left', 1.4 * k); armup('Right', 1.2 * k); armfwd('Left', 0.6 * k); armfwd('Right', 0.5 * k)
    thigh('Left', 0.7 * k); thigh('Right', 0.4 * k); knee('Left', 0.6 * k); knee('Right', 0.8 * k)
    hipsLoc.z = -0.3 * k; hipsLoc.y = 0.15 * k
def hit(t):
    k = math.sin(math.pi * t)
    lean(-0.3 * k); rw('Head', X, -0.25 * k); armup('Left', 0.3 * k); armup('Right', 0.3 * k); hipsLoc.y = 0.06 * k
def opendoor(t):
    # يرفع السيف (اليد اليمنى) نحو البوابة ثم يعيده
    k = math.sin(math.pi * min(1, t / 0.85))
    armfwd('Right', 1.3 * k); elbow('Right', -0.3 * k); lean(0.1 * k); thigh('Right', 0.25 * k); knee('Right', 0.2 * k)
    rw('Spine2', Z, -0.15 * k); hipsLoc.y = -0.05 * k

made = {
    'Idle': make('Idle', 2.5, idle, 4), 'LookAround': make('LookAround', 3, look, 4),
    'Walk': make('Walk', 1.0, walk), 'Pull': make('Pull', 0.8, pull), 'Heave': make('Heave', 0.5, heave),
    'Stumble': make('Stumble', 0.8, stumble), 'Victory': make('Victory', 1.6, victory), 'Defeat': make('Defeat', 1.6, defeat),
    'Fall': make('Fall', 0.9, fall), 'Hit': make('Hit', 0.45, hit), 'OpenDoor': make('OpenDoor', 1.0, opendoor),
}
for a in src_actions:
    k = a.name.lower()
    if 'run' in k: a.name = 'Run'; made['Run'] = a
for n, a in made.items(): a.name = n

# ---------- قياس طول الخطوة (لمطابقة سرعة التقدّم) ----------
def stride_of(act):
    arm.animation_data.action = act
    lf = arm.pose.bones[P + 'LeftFoot']
    f0, f1 = int(act.frame_range[0]), int(act.frame_range[1])
    ys = []
    for f in range(f0, f1 + 1):
        bpy.context.scene.frame_set(f); ys.append((arm.matrix_world @ lf.tail).y)
    arm.animation_data.action = None
    st = (max(ys) - min(ys)) * 2
    return st, (f1 - f0) / fps
info = {}
for n in ('Run', 'Walk'):
    if n in made:
        st, dur = stride_of(made[n]); info[n] = (st, dur); print('STRIDE', n, round(st, 3), 'cycle', round(dur, 3), 'rate', round(st / dur, 3))

# ---------- معاينة (اختيارية) ----------
if prev:
    sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = 8
    sc.render.resolution_x = 260; sc.render.resolution_y = 340
    w = bpy.data.worlds.new('W'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[1].default_value = 1.3; w.node_tree.nodes['Background'].inputs[0].default_value = (0.75, 0.8, 0.85, 1)
    sun = bpy.data.objects.new('S', bpy.data.lights.new('S', 'SUN')); sun.data.energy = 3; sun.rotation_euler = (0.8, 0.2, 0.6); sc.collection.objects.link(sun)
    cam = bpy.data.objects.new('C', bpy.data.cameras.new('C')); sc.collection.objects.link(cam); sc.camera = cam
    cam.location = Vector((3.2, -3.2, 1.2)); cam.rotation_euler = (Vector((0.1, 0.1, 0.85)) - cam.location).to_track_quat('-Z', 'Y').to_euler()
    for n in ['Walk', 'Pull', 'Heave', 'Stumble', 'Victory', 'Defeat', 'Fall', 'OpenDoor']:
        a = made[n]; arm.animation_data.action = a
        f0, f1 = int(a.frame_range[0]), int(a.frame_range[1])
        for i, f in enumerate([f0, (f0 + f1) // 4, (f0 + f1) // 2, (3 * (f0 + f1)) // 4]):
            sc.frame_set(f); sc.render.filepath = '%s/%s-%d.png' % (prev, n, i); bpy.ops.render.render(write_still=True)
    arm.animation_data.action = None

# ---------- التصدير ----------
bpy.context.view_layer.update()
zs = [(mesh.matrix_world @ v.co).z for v in mesh.data.vertices]
s = TARGET_H / (max(zs) - min(zs)); arm.scale = (s, s, s)
for tr in list(arm.animation_data.nla_tracks): arm.animation_data.nla_tracks.remove(tr)
for n, a in made.items():
    tr = arm.animation_data.nla_tracks.new(); tr.name = n
    st = tr.strips.new(n, int(a.frame_range[0]), a); st.name = n
if 'Run' in info: bpy.context.scene['runRate'] = round(info['Run'][0] / info['Run'][1] * s, 3); bpy.context.scene['stepLen'] = round(info['Run'][0] / 2 * s, 3)
if 'Walk' in info: bpy.context.scene['walkRate'] = round(info['Walk'][0] / info['Walk'][1] * s, 3); bpy.context.scene['walkStep'] = round(info['Walk'][0] / 2 * s, 3)
print('EXTRAS', {k: bpy.context.scene[k] for k in ('runRate', 'stepLen', 'walkRate', 'walkStep') if k in bpy.context.scene})
for im in bpy.data.images:
    if im.size[0] > 1024: im.scale(1024, 1024)
bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', export_extras=True, export_animation_mode='NLA_TRACKS', export_image_format='WEBP', export_yup=True)
print('DONE', out, sorted(made))
