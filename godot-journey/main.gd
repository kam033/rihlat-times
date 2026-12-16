extends Node3D
## مشاهد «رحلة تايمز للرياضيات»: ساحة القلعة وأبوابها الثلاثة ← بوابة القلعة ← الميناء والسفينة ← قاعة الخنجر.
## تُبنى المشاهد برمجيًا من أشكال بسيطة بطابع عُماني، وتتواصل مع صفحة الموقع عبر postMessage.
## الخادم هو صاحب القرار في التأهل والتوقيت؛ هذا المشهد يعرض الحالة التي تصله فقط.

const FONT: Font = preload("res://fonts/Vazirmatn_Bold.woff2")

const C_SAND := Color("b8925a")
const C_WALL := Color("c9a46b")
const C_WALL_DARK := Color("a57d48")
const C_WOOD := Color("7a4a26")
const C_WOOD_LIGHT := Color("a8774a")
const C_SEA := Color("2f7fa3")
const C_CLOTH := Color("f7efe0")
const C_GOLD := Color("d6a43a")
const C_RED := Color("b5121b")
const C_GREEN := Color("0b6e3a")
const C_MAROON := Color("7a1712")


const SHIP_DOCK := Vector3(32, 0, -1)
const SHIP_ISLAND := Vector3(50, 0, -31)
const HALL := Vector3(64, 0, -34)

var VIEWS := {
	"courtyard": {"pos": Vector3(0, 4.6, 7.5), "look": Vector3(0, 2.6, -9)},
	"gate": {"pos": Vector3(3, 4.2, 1.5), "look": Vector3(12, 2.4, 0)},
	"harbor": {"pos": Vector3(22, 5.5, 12), "look": Vector3(32, 1.8, -1)},
	"sea": {"pos": Vector3(42, 8, -6), "look": Vector3(50, 1.5, -30)},
	"hall": {"pos": Vector3(64, 5.2, -15.5), "look": Vector3(64, 2.8, -35)},
}

var cam: Camera3D
var look_target := Vector3(0, 2.6, -9)
var sway_t := 0.0
var ship: Node3D
var ship_label: Label3D
var gate_left: Node3D
var gate_right: Node3D
var door_nodes := {}      # track -> {"root": Node3D, "label": Label3D, "name": String}
var castle_node: Node3D
var door_sig := ""
var khanjar: Node3D
var khanjar_light: OmniLight3D
var badge_label: Label3D
var final_label: Label3D
var hovered := ""

var state := {}           # الحالة القادمة من الموقع
var skip := false
var anim_id := 0
var tweens: Array[Tween] = []
var _js_cb                 # يجب الاحتفاظ بمرجع للدالة المستدعاة من JavaScript

# ======================= البناء =======================
func _ready() -> void:
	process_mode = Node.PROCESS_MODE_PAUSABLE
	build_environment()
	build_castle()
	build_harbor()
	build_ship()
	build_hall()
	cam = Camera3D.new()
	cam.fov = 58
	cam.position = VIEWS.courtyard.pos
	add_child(cam)
	cam.make_current()
	if OS.has_feature("web"):
		_js_cb = JavaScriptBridge.create_callback(_on_js_message)
		JavaScriptBridge.get_interface("window").addEventListener("message", _js_cb)
		_post({"type": "rihla:ready"})
	else:
		# تشغيل من المحرر: حالة تجريبية لمعاينة المشاهد
		apply_state({"name": "طالب تجريبي", "track": "geometry", "license": true, "badge": false,
			"stages": {"castle": {"state": "completed"}, "ship": {"state": "current", "canStart": true}, "khanjar": {"state": "locked"}},
			"prev": {}, "skip": false})

# الأداء: مواد وأشكال مشتركة بدل نسخة لكل قطعة (المشهد فيه مئات القطع المتطابقة)
var _mats := {}
var _meshes := {}
func mat(c: Color, rough := 0.9, metal := 0.0) -> StandardMaterial3D:
	var k := "%s|%s|%s" % [c.to_html(), rough, metal]
	if _mats.has(k):
		return _mats[k]
	var m := StandardMaterial3D.new()
	m.albedo_color = c
	m.roughness = rough
	m.metallic = metal
	_mats[k] = m
	return m

# القطع الصغيرة (أحجار الشرفات، مسامير الأبواب...) لا تُلقي ظلًا: توفر رسم المشهد مرة إضافية للظلال
func _small(mi: MeshInstance3D, size: Vector3) -> void:
	if max(size.x, max(size.y, size.z)) < 1.0:
		mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF

func box(parent: Node3D, size: Vector3, pos: Vector3, c: Color, rot := Vector3.ZERO) -> MeshInstance3D:
	var mi := MeshInstance3D.new()
	var bk := "b%s" % size
	if not _meshes.has(bk):
		var bm := BoxMesh.new()
		bm.size = size
		_meshes[bk] = bm
	mi.mesh = _meshes[bk]
	mi.material_override = mat(c)
	_small(mi, size)
	mi.position = pos
	mi.rotation_degrees = rot
	parent.add_child(mi)
	return mi

func cyl(parent: Node3D, r: float, h: float, pos: Vector3, c: Color, top_r := -1.0, segs := 24) -> MeshInstance3D:
	var mi := MeshInstance3D.new()
	var ck := "c%s|%s|%s|%s" % [r, top_r, h, segs]
	if not _meshes.has(ck):
		var cm := CylinderMesh.new()
		cm.bottom_radius = r
		cm.top_radius = r if top_r < 0.0 else top_r
		cm.height = h
		cm.radial_segments = segs
		_meshes[ck] = cm
	mi.mesh = _meshes[ck]
	mi.material_override = mat(c)
	_small(mi, Vector3(r * 2.0, h, r * 2.0))
	mi.position = pos
	parent.add_child(mi)
	return mi

func label(parent: Node3D, text: String, pos: Vector3, size := 56, color := Color.WHITE) -> Label3D:
	var l := Label3D.new()
	l.text = text
	l.font = FONT
	l.font_size = size
	l.pixel_size = 0.01
	l.outline_size = 14
	l.modulate = color
	l.outline_modulate = Color(0.18, 0.09, 0.04)
	l.billboard = BaseMaterial3D.BILLBOARD_ENABLED
	l.position = pos
	parent.add_child(l)
	return l

func clickable(parent: Node3D, size: Vector3, pos: Vector3, action: String) -> StaticBody3D:
	var sb := StaticBody3D.new()
	var cs := CollisionShape3D.new()
	var sh := BoxShape3D.new()
	sh.size = size
	cs.shape = sh
	sb.add_child(cs)
	sb.position = pos
	sb.set_meta("action", action)
	parent.add_child(sb)
	return sb

func build_environment() -> void:
	var env := Environment.new()
	var sky := Sky.new()
	var sm := ProceduralSkyMaterial.new()
	sm.sky_top_color = Color("5d9ccc")
	sm.sky_horizon_color = Color("f1dcb5")
	sm.ground_horizon_color = Color("e7cfa2")
	sm.ground_bottom_color = Color("b89a6c")
	sm.sun_angle_max = 20.0
	sky.sky_material = sm
	env.background_mode = Environment.BG_SKY
	env.sky = sky
	env.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	env.ambient_light_color = Color("7d6b57")
	env.ambient_light_energy = 0.55
	env.tonemap_mode = Environment.TONE_MAPPER_ACES
	env.tonemap_exposure = 0.85
	# العمق: ضباب خفيف يعطي إحساس المسافة بين القلعة والميناء والجزيرة
	env.fog_enabled = true
	env.fog_light_color = Color("f1dcb5")
	env.fog_density = 0.004
	env.fog_sky_affect = 0.25
	var we := WorldEnvironment.new()
	we.environment = env
	add_child(we)
	var sun := DirectionalLight3D.new()
	sun.rotation_degrees = Vector3(-48, -35, 0)
	sun.light_color = Color("fff1d6")
	sun.light_energy = 0.75
	sun.shadow_enabled = true
	# ظل واحد مسطّح لمسافة معقولة بدل أربع طبقات حتى ١٢٠ مترًا (أخف كثيرًا على المتصفح)
	sun.directional_shadow_mode = DirectionalLight3D.SHADOW_ORTHOGONAL
	sun.directional_shadow_max_distance = 60.0
	add_child(sun)
	# الأرض والبحر
	box(self, Vector3(80, 1, 140), Vector3(-20, -0.5, 0), C_SAND)
	var sea := MeshInstance3D.new()
	var pm := PlaneMesh.new()
	pm.size = Vector2(500, 500)
	sea.mesh = pm
	sea.material_override = mat(Color("1f6f93"), 0.2, 0.05)
	sea.position = Vector3(60, -0.3, 0)
	add_child(sea)
	# كثبان وجبال بعيدة للعمق
	for i in 7:
		var m := cyl(self, 10.0 + i * 2.0, 8.0 + (i % 3) * 4.0, Vector3(-40 + i * 6, 2, -60 - i * 4), Color("c9a876").darkened(i * 0.04), 0.5, 7)
		m.rotation_degrees.y = i * 23.0

func crenellate(parent: Node3D, from: Vector3, to: Vector3, y: float) -> void:
	var n := int(from.distance_to(to) / 1.6)
	for i in n + 1:
		var p := from.lerp(to, float(i) / max(1, n))
		box(parent, Vector3(0.7, 0.8, 0.7), Vector3(p.x, y, p.z), C_WALL_DARK)

func build_castle() -> void:
	var c := Node3D.new()
	c.name = "Castle"
	add_child(c)
	box(c, Vector3(24, 0.1, 20), Vector3(0, 0.05, 0), Color("a9864f"))
	box(c, Vector3(24, 6, 1.2), Vector3(0, 3, -10), C_WALL)
	box(c, Vector3(24, 6, 1.2), Vector3(0, 3, 10), C_WALL)
	box(c, Vector3(1.2, 6, 20), Vector3(-12, 3, 0), C_WALL)
	box(c, Vector3(1.2, 6, 8), Vector3(12, 3, -6), C_WALL)
	box(c, Vector3(1.2, 6, 8), Vector3(12, 3, 6), C_WALL)
	box(c, Vector3(1.2, 1.6, 4), Vector3(12, 5.2, 0), C_WALL)
	crenellate(c, Vector3(-11, 0, -10), Vector3(11, 0, -10), 6.4)
	crenellate(c, Vector3(-11, 0, 10), Vector3(11, 0, 10), 6.4)
	crenellate(c, Vector3(-12, 0, -9), Vector3(-12, 0, 9), 6.4)
	crenellate(c, Vector3(12, 0, -9), Vector3(12, 0, 9), 6.4)
	for p in [Vector3(-12, 0, -10), Vector3(12, 0, -10), Vector3(-12, 0, 10), Vector3(12, 0, 10)]:
		cyl(c, 2.3, 8.5, p + Vector3(0, 4.25, 0), C_WALL, 2.1)
		for k in 10:
			var a := TAU * k / 10.0
			box(c, Vector3(0.6, 0.8, 0.6), p + Vector3(cos(a) * 2.0, 8.9, sin(a) * 2.0), C_WALL_DARK)
	# علم عُمان على البرج
	var pole := Vector3(12, 8.5, -10)
	cyl(c, 0.06, 3.0, pole + Vector3(0, 1.5, 0), Color("5b4636"))
	# الأشرطة الأفقية: أبيض فوق، أحمر في الوسط، أخضر تحت
	box(c, Vector3(1.6, 0.3, 0.05), pole + Vector3(0.8, 2.75, 0), Color.WHITE)
	box(c, Vector3(1.6, 0.3, 0.05), pole + Vector3(0.8, 2.45, 0), C_RED)
	box(c, Vector3(1.6, 0.3, 0.05), pole + Vector3(0.8, 2.15, 0), C_GREEN)
	# الشريط الأحمر العمودي عند السارية
	box(c, Vector3(0.44, 0.9, 0.06), pole + Vector3(0.22, 2.45, 0.01), C_RED)
	# الشعار الوطني بالأبيض أعلى الشريط الأحمر: سيفان متقاطعان يتوسطهما الخنجر (على الوجهين)
	for zf in [0.05, -0.05]:
		var em := pole + Vector3(0.22, 2.7, zf)
		for ang in [40.0, -40.0]:
			var sword := box(c, Vector3(0.035, 0.34, 0.01), em, Color.WHITE)
			sword.rotation_degrees.z = ang
		box(c, Vector3(0.06, 0.24, 0.012), em + Vector3(0, 0.02, 0.002), Color.WHITE)
		box(c, Vector3(0.14, 0.035, 0.012), em + Vector3(0, 0.12, 0.002), Color.WHITE)
	# بوابة القلعة (شرقًا نحو الميناء) بمصراعين
	gate_left = Node3D.new()
	gate_left.position = Vector3(12, 0, -2)
	c.add_child(gate_left)
	box(gate_left, Vector3(0.3, 4.4, 2), Vector3(0, 2.2, 1), C_WOOD)
	gate_right = Node3D.new()
	gate_right.position = Vector3(12, 0, 2)
	c.add_child(gate_right)
	box(gate_right, Vector3(0.3, 4.4, 2), Vector3(0, 2.2, -1), C_WOOD)
	for g in [gate_left, gate_right]:
		for y in [1.2, 2.4, 3.6]:
			box(g, Vector3(0.36, 0.12, 1.9), Vector3(0, y, 1 if g == gate_left else -1), C_GOLD)
	castle_node = c
	# الأبواب تُبنى حسب مسارات الرحلة (٣ أو ٤) عند وصول الحالة من الموقع
	build_doors([{"key": "numbers", "name": "الأعداد"}, {"key": "algebra", "name": "الجبر"}, {"key": "geometry", "name": "الهندسة"}])
	# نخيل
	for p in [Vector3(15, 0, 15), Vector3(18, 0, -13), Vector3(-15, 0, 14), Vector3(17, 0, -18)]:
		palm(p)

## يبني أبواب المسارات في الجدار الخلفي، من اليمين إلى اليسار بترتيب القراءة العربية
func build_doors(tracks: Array) -> void:
	for k in door_nodes:
		door_nodes[k].root.queue_free()
	door_nodes.clear()
	var n := tracks.size()
	var gap := 6.0 if n <= 3 else 5.0
	for i in n:
		var t: Dictionary = tracks[i]
		var key := str(t.get("key", ""))
		var d := Node3D.new()
		d.position = Vector3((float(n - 1) / 2.0 - i) * gap, 0, -9.25)
		castle_node.add_child(d)
		box(d, Vector3(3.2, 4.8, 0.4), Vector3(0, 2.4, 0), C_WALL_DARK)
		var arch := cyl(d, 1.6, 0.4, Vector3(0, 4.8, 0), C_WALL_DARK)
		arch.rotation_degrees.x = 90
		box(d, Vector3(2.4, 3.8, 0.3), Vector3(0, 1.9, 0.2), C_WOOD)
		var top := cyl(d, 1.2, 0.3, Vector3(0, 3.8, 0.2), C_WOOD)
		top.rotation_degrees.x = 90
		for y in [1.0, 2.0, 3.0]:
			for x in [-0.7, 0.0, 0.7]:
				var stud := cyl(d, 0.07, 0.1, Vector3(x, y, 0.38), C_GOLD, -1.0, 8)
				stud.rotation_degrees.x = 90
		var name_txt := str(t.get("name", key))
		var medal := cyl(d, 0.45, 0.08, Vector3(0, 2.7, 0.4), C_GOLD, -1.0, 8)
		medal.rotation_degrees = Vector3(90, 22.5, 0)
		var l := label(d, "باب " + name_txt, Vector3(0, 6.1, 0.4), 72 if n <= 3 else 60, Color("fff4dc"))
		l.width = gap * 90.0
		l.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
		clickable(d, Vector3(3.0, 5, 1.2), Vector3(0, 2.5, 0.4), "door:" + key)
		door_nodes[key] = {"root": d, "label": l, "name": name_txt}
	door_sig = JSON.stringify(tracks)

func palm(p: Vector3) -> void:
	var t := cyl(self, 0.25, 6.0, p + Vector3(0, 3, 0), Color("8a6a45"), 0.18, 8)
	t.rotation_degrees.z = 6
	for k in 7:
		var leaf := box(self, Vector3(3.2, 0.08, 0.7), p + Vector3(0, 6.1, 0), Color("4f7d3a"))
		leaf.rotation_degrees = Vector3(0, k * 51.4, -25)
		leaf.position += Vector3(cos(deg_to_rad(k * 51.4)) * 1.3, 0, -sin(deg_to_rad(k * 51.4)) * 1.3)

func build_harbor() -> void:
	box(self, Vector3(6, 1, 22), Vector3(23, -0.45, 0), Color("cdb187"))
	box(self, Vector3(9, 0.3, 2), Vector3(30.5, 0.15, 3.2), C_WOOD_LIGHT)
	for x in [27.0, 30.0, 33.0]:
		cyl(self, 0.18, 1.6, Vector3(x, -0.3, 4.1), C_WOOD, -1.0, 8)
		cyl(self, 0.18, 1.6, Vector3(x, -0.3, 2.3), C_WOOD, -1.0, 8)
	# بيوت الميناء
	for i in 4:
		box(self, Vector3(3, 3 + (i % 2), 3), Vector3(16 + i * 0.5, 1.6, -16 - i * 4), Color("efe2c8").darkened(i * 0.05))

func build_ship() -> void:
	ship = Node3D.new()
	ship.position = SHIP_DOCK
	add_child(ship)
	box(ship, Vector3(7, 1.4, 2.4), Vector3(0, 0.4, 0), C_WOOD)
	box(ship, Vector3(1.7, 1.4, 1.7), Vector3(3.5, 0.55, 0), C_WOOD, Vector3(0, 45, 0))
	box(ship, Vector3(1.8, 1.0, 2.4), Vector3(-3.3, 1.3, 0), C_WOOD)
	box(ship, Vector3(6.6, 0.15, 2.1), Vector3(0, 1.15, 0), C_WOOD_LIGHT)
	box(ship, Vector3(7.2, 0.12, 0.1), Vector3(0, 0.9, 1.22), C_GOLD)
	box(ship, Vector3(7.2, 0.12, 0.1), Vector3(0, 0.9, -1.22), C_GOLD)
	var mast := cyl(ship, 0.13, 7.5, Vector3(0.6, 4.8, 0), Color("5b3a21"), 0.09, 8)
	mast.rotation_degrees.z = -6
	var sail := MeshInstance3D.new()
	var pr := PrismMesh.new()
	pr.size = Vector3(5.6, 6.0, 0.05)
	pr.left_to_right = 0.0
	sail.mesh = pr
	sail.material_override = mat(C_CLOTH)
	sail.position = Vector3(1.4, 4.4, 0)
	sail.rotation_degrees.z = -10
	ship.add_child(sail)
	var sail2 := MeshInstance3D.new()
	var pr2 := PrismMesh.new()
	pr2.size = Vector3(2.4, 3.0, 0.05)
	pr2.left_to_right = 0.0
	sail2.mesh = pr2
	sail2.material_override = mat(C_CLOTH.darkened(0.05))
	sail2.position = Vector3(-2.4, 3.2, 0)
	ship.add_child(sail2)
	cyl(ship, 0.08, 3.5, Vector3(-2.9, 2.9, 0), Color("5b3a21"), -1.0, 8)
	box(ship, Vector3(1.0, 0.18, 0.04), Vector3(1.1, 8.4, 0), C_RED)
	box(ship, Vector3(1.0, 0.18, 0.04), Vector3(1.1, 8.22, 0), Color.WHITE)
	box(ship, Vector3(1.0, 0.18, 0.04), Vector3(1.1, 8.04, 0), C_GREEN)
	clickable(ship, Vector3(8, 6, 3), Vector3(0, 3, 0), "enter:ship")
	ship_label = label(ship, "", Vector3(0, 9.6, 0), 80, Color("fff4dc"))

func build_hall() -> void:
	var h := Node3D.new()
	h.position = HALL
	add_child(h)
	cyl(h, 16, 1.0, Vector3(0, -0.45, 0), C_SAND, 15, 32)
	box(h, Vector3(13, 0.5, 11), Vector3(0, 0.25, 0), Color("cdb38a"))
	for x in [-5.5, -3.2, 3.2, 5.5]:
		cyl(h, 0.45, 5.5, Vector3(x, 3.25, 4.5), Color("dcc7a1"), -1.0, 12)
		cyl(h, 0.45, 5.5, Vector3(x, 3.25, -4.5), Color("dcc7a1"), -1.0, 12)
	box(h, Vector3(13, 0.8, 11), Vector3(0, 6.4, 0), C_WALL)
	var dome := MeshInstance3D.new()
	var sp := SphereMesh.new()
	sp.radius = 3.6
	sp.height = 3.6
	sp.is_hemisphere = true
	dome.mesh = sp
	dome.material_override = mat(Color("e9d6a7"), 0.6)
	dome.position = Vector3(0, 6.8, 0)
	h.add_child(dome)
	box(h, Vector3(13, 4.5, 0.6), Vector3(0, 2.7, -5.2), C_WALL)
	# باب الاختبار النهائي
	box(h, Vector3(3, 4, 0.3), Vector3(4, 2.5, -4.8), C_MAROON)
	clickable(h, Vector3(3, 4, 1), Vector3(4, 2.5, -4.4), "enter:khanjar")
	final_label = label(h, "باب الاختبار النهائي", Vector3(4, 5.2, -4.4), 56, Color("fff4dc"))
	# منصة الخنجر
	cyl(h, 0.8, 1.6, Vector3(0, 1.3, -1), C_MAROON, 0.6, 16)
	khanjar = Node3D.new()
	khanjar.position = Vector3(0, 3.2, -1)
	h.add_child(khanjar)
	var gold := mat(C_GOLD, 0.35, 0.7)
	var silver := mat(Color("c7ced3"), 0.25, 0.85)
	var hilt := box(khanjar, Vector3(0.35, 0.7, 0.2), Vector3(0, 0.75, 0), C_WOOD)
	hilt.material_override = mat(Color("8a5a33"), 0.5)
	var guard := box(khanjar, Vector3(0.7, 0.18, 0.24), Vector3(0, 0.35, 0), C_GOLD)
	guard.material_override = gold
	var b1 := box(khanjar, Vector3(0.3, 0.6, 0.08), Vector3(0.05, -0.05, 0), C_GOLD, Vector3(0, 0, -8))
	b1.material_override = silver
	var b2 := box(khanjar, Vector3(0.26, 0.55, 0.08), Vector3(0.2, -0.55, 0), C_GOLD, Vector3(0, 0, -30))
	b2.material_override = silver
	var b3 := box(khanjar, Vector3(0.2, 0.45, 0.08), Vector3(0.5, -0.92, 0), C_GOLD, Vector3(0, 0, -62))
	b3.material_override = silver
	khanjar_light = OmniLight3D.new()
	khanjar_light.position = Vector3(0, 4.8, 1.5)
	khanjar_light.light_color = Color("ffd98a")
	khanjar_light.light_energy = 0.6
	khanjar_light.omni_range = 7.0
	h.add_child(khanjar_light)
	badge_label = label(h, "", Vector3(0, 5.3, 1.5), 64, Color("fff1c7"))

# ======================= الحالة والانتقالات =======================
func st(k: String) -> String:
	return str(state.get("stages", {}).get(k, {}).get("state", "locked"))

func prev_st(k: String) -> String:
	var p = state.get("prev", {})
	if typeof(p) != TYPE_DICTIONARY:
		return ""
	return str(p.get(k, ""))

func apply_state(s: Dictionary) -> void:
	state = s
	skip = bool(s.get("skip", false))
	var tr = s.get("tracks", [])
	if typeof(tr) == TYPE_ARRAY and tr.size() > 0 and JSON.stringify(tr) != door_sig:
		build_doors(tr)
	anim_id += 1
	for t in tweens:
		if t.is_valid():
			t.kill()
	tweens.clear()
	update_labels()
	var my := anim_id
	var castle_done := st("castle") == "completed"
	var ship_done := st("ship") == "completed"
	if ship_done:
		set_gate(true, 0.0)
		if prev_st("ship") != "completed" and not skip:
			ship.position = SHIP_DOCK
			move_cam(VIEWS.harbor, 0.0)
			await get_tree().create_timer(0.8).timeout
			if my != anim_id: return
			await sail(my)
			if my != anim_id: return
		else:
			ship.position = SHIP_ISLAND
			ship.rotation_degrees.y = 60
		await move_cam(VIEWS.hall, 0.0 if skip or prev_st("ship") == "completed" else 2.5)
	elif castle_done:
		ship.position = SHIP_DOCK
		ship.rotation_degrees.y = 0
		if prev_st("castle") != "completed" and not skip:
			set_gate(false, 0.0)
			move_cam(VIEWS.courtyard, 0.0)
			await move_cam(VIEWS.gate, 2.2)
			if my != anim_id: return
			await set_gate(true, 1.6)
			if my != anim_id: return
			await move_cam(VIEWS.harbor, 3.2)
		else:
			set_gate(true, 0.0)
			move_cam(VIEWS.harbor, 0.0)
	else:
		set_gate(false, 0.0)
		ship.position = SHIP_DOCK
		move_cam(VIEWS.courtyard, 0.0)
	if my == anim_id:
		_post({"type": "rihla:seen", "stages": {"castle": st("castle"), "ship": st("ship"), "khanjar": st("khanjar")}})

func skip_now() -> void:
	skip = true
	var s := state.duplicate(true)
	s["skip"] = true
	apply_state(s)

func update_labels() -> void:
	var track := str(state.get("track", ""))
	for k in door_nodes:
		var d: Dictionary = door_nodes[k]
		var chosen: bool = track == str(k)
		d.label.text = "باب " + str(d.name) + (" (مسارك)" if chosen else "")
		d.label.modulate = Color("ffe28a") if chosen else (Color(1, 1, 1, 0.55) if track != "" else Color("fff4dc"))
	var s_ship := st("ship")
	var ship_info: Dictionary = state.get("stages", {}).get("ship", {})
	if s_ship == "completed":
		ship_label.text = "أبحرت السفينة"
	elif bool(ship_info.get("canStart", false)) or bool(ship_info.get("inProgress", false)):
		ship_label.text = "اصعد إلى السفينة"
	elif st("castle") == "completed":
		ship_label.text = "السفينة: " + str(ship_info.get("reason", "مقفلة"))
	else:
		ship_label.text = ""
	var k_info: Dictionary = state.get("stages", {}).get("khanjar", {})
	if st("khanjar") == "completed":
		final_label.text = "اكتمل الاختبار النهائي"
	elif bool(k_info.get("canStart", false)) or bool(k_info.get("inProgress", false)):
		final_label.text = "ادخل الاختبار النهائي"
	else:
		final_label.text = "باب الاختبار النهائي"
	if bool(state.get("badge", false)):
		badge_label.text = "وسام الخنجر العُماني\n" + str(state.get("name", ""))
		khanjar_light.light_energy = 2.2
	else:
		badge_label.text = ""
		khanjar_light.light_energy = 0.6

func track_tween() -> Tween:
	var tw := create_tween()
	tweens.append(tw)
	return tw

func move_cam(view: Dictionary, dur: float) -> void:
	if dur <= 0.0 or skip:
		cam.position = view.pos
		look_target = view.look
		return
	var tw := track_tween().set_parallel(true).set_trans(Tween.TRANS_SINE).set_ease(Tween.EASE_IN_OUT)
	tw.tween_property(cam, "position", view.pos, dur)
	tw.tween_property(self, "look_target", view.look, dur)
	await tw.finished

func set_gate(open: bool, dur: float) -> void:
	var a := 100.0 if open else 0.0
	if dur <= 0.0 or skip:
		gate_left.rotation_degrees.y = a
		gate_right.rotation_degrees.y = -a
		return
	var tw := track_tween().set_parallel(true).set_trans(Tween.TRANS_QUAD).set_ease(Tween.EASE_OUT)
	tw.tween_property(gate_left, "rotation_degrees:y", a, dur)
	tw.tween_property(gate_right, "rotation_degrees:y", -a, dur)
	await tw.finished

func sail(my: int) -> void:
	var tw := track_tween().set_parallel(true).set_trans(Tween.TRANS_SINE).set_ease(Tween.EASE_IN_OUT)
	tw.tween_property(ship, "rotation_degrees:y", 60.0, 1.2)
	tw.tween_property(ship, "position", SHIP_ISLAND, 6.0)
	tw.tween_property(cam, "position", VIEWS.sea.pos, 6.0)
	tw.tween_property(self, "look_target", SHIP_ISLAND + Vector3(0, 1.5, 0), 6.0)
	await tw.finished

# ======================= الحركة والإدخال =======================
func _process(delta: float) -> void:
	sway_t += delta
	if is_instance_valid(ship):
		ship.position.y = sin(sway_t * 1.4) * 0.12
		ship.rotation_degrees.x = sin(sway_t * 1.1) * 1.5
	if is_instance_valid(khanjar):
		khanjar.rotation_degrees.y += delta * 30.0
	var sway := Vector3(sin(sway_t * 0.3) * 0.15, sin(sway_t * 0.23) * 0.08, 0)
	cam.look_at(look_target + sway, Vector3.UP)

func _unhandled_input(event: InputEvent) -> void:
	if event is InputEventMouseMotion:
		var a := pick(event.position)
		if a != hovered:
			hovered = a
			Input.set_default_cursor_shape(Input.CURSOR_POINTING_HAND if a != "" else Input.CURSOR_ARROW)
	elif event is InputEventMouseButton and event.pressed and event.button_index == MOUSE_BUTTON_LEFT:
		activate(pick(event.position))
	elif event is InputEventScreenTouch and event.pressed:
		activate(pick(event.position))
	elif event is InputEventKey and event.pressed and event.keycode == KEY_ESCAPE:
		skip_now()

func pick(screen_pos: Vector2) -> String:
	var from := cam.project_ray_origin(screen_pos)
	var to := from + cam.project_ray_normal(screen_pos) * 200.0
	var q := PhysicsRayQueryParameters3D.create(from, to)
	var hit := get_world_3d().direct_space_state.intersect_ray(q)
	if hit.is_empty() or not hit.collider.has_meta("action"):
		return ""
	return str(hit.collider.get_meta("action"))

func activate(action: String) -> void:
	if action == "":
		return
	var parts := action.split(":")
	if parts[0] == "door":
		_post({"type": "rihla:door", "track": parts[1]})
	elif parts[0] == "enter":
		_post({"type": "rihla:enter", "stage": parts[1]})

# ======================= الجسر مع الموقع =======================
func _post(msg: Dictionary) -> void:
	if not OS.has_feature("web"):
		print("rihla → ", msg)
		return
	JavaScriptBridge.eval("window.parent.postMessage(%s, window.location.origin);" % JSON.stringify(msg))

func _on_js_message(args: Array) -> void:
	var ev = args[0]
	if str(ev.origin) != str(JavaScriptBridge.eval("window.location.origin")):
		return
	var raw = JavaScriptBridge.get_interface("JSON").stringify(ev.data)
	var data = JSON.parse_string(str(raw))
	if typeof(data) != TYPE_DICTIONARY:
		return
	match str(data.get("type", "")):
		"rihla:state":
			apply_state(data)
		"rihla:skip":
			skip_now()
		"rihla:pause":
			get_tree().paused = true
		"rihla:resume":
			get_tree().paused = false
