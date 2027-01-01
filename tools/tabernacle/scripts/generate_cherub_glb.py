import bpy
import bmesh
import math
import os
from mathutils import Vector, Matrix, Euler

# ==============================================================================
# Cherubim 3D Sculpt Generator (Blender 4.3 Headless)
# Follows /workspace/tabernacle-research/cherubim-brief.md §7
# Units: Cubits (1 cubit = 45.72 cm). Origin (0,0,0) = center of cherub base
# resting seamlessly on top of the mercy seat (Y=0 in Three.js, Z=0 in Blender).
# In Blender Z-up: cherub stands along +Z, faces +Y (which maps to -Z in glTF Y-up
# when we orient facing -Y? Wait: glTF Y-up maps Blender (X, Y, Z) -> glTF (X, Z, -Y)!
# So in Blender:
#   +X = Right (+X in glTF)
#   +Y = Forward (-Z in glTF, toward the center of the mercy seat!)
#   +Z = Up (+Y in glTF, height above mercy seat)
# Let's verify: (0, 1, 0) in Blender -> (0, 0, -1) in glTF!
# So a cherub placed at z = +0.89 in Three.js faces -Z (toward center z=0)!
# ==============================================================================

def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)

def set_smooth(obj):
    if obj.type != 'MESH':
        return
    mesh = obj.data
    mesh.polygons.foreach_set('use_smooth', [True] * len(mesh.polygons))
    mesh.update()

def create_ellipsoid(name, center, radii, rot_euler=(0, 0, 0), segs=24, rings=16):
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=segs, v_segments=rings, radius=1.0)
    for v in bm.verts:
        v.co.x *= radii[0]
        v.co.y *= radii[1]
        v.co.z *= radii[2]
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    obj.location = Vector(center)
    obj.rotation_euler = Euler(rot_euler, 'XYZ')
    return obj

def create_lofted_tube(name, rings_data, cap_ends=True, crease_folds=0.0):
    """
    rings_data: list of (center_vec, rx, ry, tilt_x_rad)
    Creates a smooth lofted mesh along Z/Y with optional vertical drapery folds.
    """
    bm = bmesh.new()
    n_seg = 48
    rings = []
    n_rings = len(rings_data)
    for ri, (center, rx, ry, tilt_x) in enumerate(rings_data):
        ring_verts = []
        t = ri / max(1, n_rings - 1)
        rot = Matrix.Rotation(tilt_x, 3, 'X')
        for si in range(n_seg):
            ang = (si / n_seg) * math.tau
            # Subtle organic drapery folds on robe (fade out at very bottom flare and waist)
            fold = 1.0
            if crease_folds > 0.0:
                fold_env = math.sin(min(1.0, max(0.0, t)) * math.pi)
                f1 = math.sin(ang * 7.0 + t * 1.4) * 0.55
                f2 = math.cos(ang * 11.0 - t * 0.8) * 0.30
                f3 = math.sin(ang * 4.0) * 0.15
                fold = 1.0 + crease_folds * fold_env * (f1 + f2 + f3)
            lx = math.cos(ang) * rx * fold
            ly = math.sin(ang) * ry * fold
            p = Vector(center) + rot @ Vector((lx, ly, 0.0))
            ring_verts.append(bm.verts.new(p))
        rings.append(ring_verts)

    for ri in range(n_rings - 1):
        r0 = rings[ri]
        r1 = rings[ri + 1]
        for si in range(n_seg):
            sn = (si + 1) % n_seg
            bm.faces.new((r0[si], r0[sn], r1[sn], r1[si]))

    if cap_ends:
        bm.faces.new(list(reversed(rings[0])))
        bm.faces.new(rings[-1])

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    return obj

def create_limb_tube(name, points_radii, n_seg=20):
    """Lofts a smooth tube along a 3D polyline [(Vector, r), ...]."""
    bm = bmesh.new()
    rings = []
    n = len(points_radii)
    for i, (pt, rad) in enumerate(points_radii):
        if i == 0:
            tangent = (points_radii[1][0] - pt).normalized()
        elif i == n - 1:
            tangent = (pt - points_radii[i - 1][0]).normalized()
        else:
            tangent = (points_radii[i + 1][0] - points_radii[i - 1][0]).normalized()

        ref = Vector((0, 0, 1)) if abs(tangent.z) < 0.9 else Vector((1, 0, 0))
        binorm = tangent.cross(ref).normalized()
        norm = binorm.cross(tangent).normalized()

        ring = []
        for si in range(n_seg):
            ang = (si / n_seg) * math.tau
            offset = (binorm * math.cos(ang) + norm * math.sin(ang)) * rad
            ring.append(bm.verts.new(pt + offset))
        rings.append(ring)

    for i in range(n - 1):
        r0, r1 = rings[i], rings[i + 1]
        for si in range(n_seg):
            sn = (si + 1) % n_seg
            bm.faces.new((r0[si], r0[sn], r1[sn], r1[si]))

    bm.faces.new(list(reversed(rings[0])))
    bm.faces.new(rings[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    return obj

def join_objects(objs, name):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.join()
    obj = bpy.context.active_object
    obj.name = name
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    return obj

def build_cherub_body():
    """
    Upright, dignified human-like adult figure (~60 cm = 1.31 cubits tall).
    Torso leans ~10 deg forward (+Y in Blender).
    Head tilts an additional ~28 deg downward (total ~38 deg gaze onto mercy seat).
    Lower robe flares smoothly into a concave 1.8 cm (0.04 cubit) blend at Z=0
    so it reads as one continuous hammered piece with the mercy seat.
    """
    parts = []
    lean = math.radians(10.0)

    def torso_pt(z_val, y_extra=0.0):
        # Forward lean starts softly above the knees (~0.35 cubit)
        lean_h = max(0.0, z_val - 0.30)
        return Vector((0.0, lean_h * math.sin(lean) + y_extra, z_val))

    # 1. Draped robe & seamless concave mercy-seat base flare (Z = -0.015 to 0.72)
    # Extending 0.015 below Z=0 embeds cleanly into the mercy seat with zero gap.
    robe_rings = [
        (Vector((0.0, -0.01, -0.015)), 0.255, 0.225, 0.0),   # Embedded root
        (Vector((0.0, -0.01,  0.000)), 0.245, 0.215, 0.0),   # Flush concave fillet outer lip
        (Vector((0.0, -0.01,  0.018)), 0.210, 0.185, 0.0),   # Concave transition curve
        (Vector((0.0, -0.01,  0.045)), 0.190, 0.165, 0.0),   # Lower robe hem
        (Vector((0.0, -0.005, 0.16)),  0.176, 0.148, 0.0),
        (Vector((0.0,  0.005, 0.32)),  0.160, 0.132, 0.02),
        (torso_pt(0.48),               0.145, 0.118, lean * 0.5),
        (torso_pt(0.64),               0.132, 0.106, lean * 0.8),  # Waist / sash
        (torso_pt(0.74),               0.138, 0.112, lean),
        (torso_pt(0.86),               0.162, 0.120, lean),        # Ribcage / chest
        (torso_pt(0.98),               0.185, 0.115, lean),        # Broad dignified shoulders
        (torso_pt(1.04),               0.140, 0.095, lean),        # Trapezius / collar
        (torso_pt(1.08),               0.068, 0.066, lean * 1.3),  # Base of neck
    ]
    parts.append(create_lofted_tube("RobeTorso", robe_rings, cap_ends=True, crease_folds=0.055))

    # Subtle draped waist sash (simple, dignified LBA belt)
    sash_rings = [
        (torso_pt(0.61), 0.138, 0.113, lean * 0.75),
        (torso_pt(0.64), 0.143, 0.118, lean * 0.80),
        (torso_pt(0.67), 0.140, 0.115, lean * 0.85),
    ]
    parts.append(create_lofted_tube("WaistSash", sash_rings, cap_ends=True, crease_folds=0.015))

    # Subtle hint of feet emerging cleanly from the front hem into the concave blend
    for sx in (-1.0, 1.0):
        parts.append(create_ellipsoid(
            f"Foot_{sx}", (sx * 0.065, 0.125, 0.024), (0.042, 0.075, 0.026)
        ))

    # 2. Sculpted upper chest / shoulder mantle & draped sleeves
    for sx in (-1.0, 1.0):
        # Shoulder deltoid cap
        sh_pos = torso_pt(0.985, 0.005) + Vector((sx * 0.175, 0.0, 0.0))
        parts.append(create_ellipsoid(f"Shoulder_{sx}", sh_pos, (0.062, 0.062, 0.060)))

        # Upper arm (5-10 deg away from torso) -> elbow bent ~70 deg -> forearm -> calm resting hand in front
        el_pos = torso_pt(0.76, 0.02) + Vector((sx * 0.215, 0.0, 0.0))
        wr_pos = torso_pt(0.71, 0.135) + Vector((sx * 0.095, 0.0, 0.0))
        hd_pos = torso_pt(0.705, 0.155) + Vector((sx * 0.036, 0.0, 0.0))

        arm_pts = [
            (sh_pos, 0.056),
            (sh_pos.lerp(el_pos, 0.5), 0.050),
            (el_pos, 0.046),
            (el_pos.lerp(wr_pos, 0.5), 0.041),
            (wr_pos, 0.033),
            (hd_pos, 0.028),
        ]
        parts.append(create_limb_tube(f"Arm_{sx}", arm_pts, n_seg=20))

        # Sculpted empty hand (calm, palms inward/downward resting gently in front of torso)
        parts.append(create_ellipsoid(
            f"Hand_{sx}", hd_pos + Vector((0, 0.015, -0.004)),
            (0.032, 0.042, 0.022),
            rot_euler=(math.radians(-15), sx * math.radians(12), sx * math.radians(-22))
        ))

    # 3. Neck & Head (tilted ~38 deg total downward gaze toward mercy seat, ZERO yaw)
    neck_base = torso_pt(1.065, 0.008)
    head_pivot = torso_pt(1.165, 0.035)
    parts.append(create_limb_tube("Neck", [
        (neck_base, 0.064),
        (neck_base.lerp(head_pivot, 0.55), 0.054),
        (head_pivot, 0.056),
    ], n_seg=22))

    # Head local frame: +Y is straight out the face, +Z is crown, +X is right.
    # Pitch forward (around X) by -38 deg so +Y (face normal) aims 38 deg below horizontal!
    gaze_pitch = -math.radians(38.0)
    head_rot = Matrix.Rotation(gaze_pitch, 4, 'X')
    head_center = head_pivot + Vector((0.0, 0.020, 0.048))

    def add_head_part(name, local_pos, radii, local_rot=(0, 0, 0)):
        world_pos = head_center + (head_rot @ Vector(local_pos))
        obj = create_ellipsoid(name, (0, 0, 0), radii, rot_euler=local_rot, segs=24, rings=16)
        # Apply local rotation then head pitch rotation
        m_local = Euler(local_rot, 'XYZ').to_matrix().to_4x4()
        m_world = Matrix.Translation(world_pos) @ head_rot @ m_local
        obj.matrix_world = m_world
        parts.append(obj)
        return obj

    # Cranium (refined oval adult head proportions, ~16.5 cm tall = 0.36 cubit -> radii ~0.088)
    add_head_part("Cranium", (0.0, -0.010, 0.022), (0.076, 0.088, 0.096))
    # Face mask / maxilla & jaw tapering to a dignified chin
    add_head_part("JawUpper", (0.0, 0.026, -0.018), (0.064, 0.066, 0.068))
    add_head_part("Chin", (0.0, 0.046, -0.068), (0.032, 0.034, 0.028))

    # Brow ridge & forehead plane (gives clear sculptural shadow over eyes!)
    add_head_part("Forehead", (0.0, 0.040, 0.042), (0.058, 0.045, 0.042))
    add_head_part("BrowRidge", (0.0, 0.076, 0.022), (0.054, 0.022, 0.016))

    # Cheekbones (zygomatic arches)
    for sx in (-1.0, 1.0):
        add_head_part(f"Cheek_{sx}", (sx * 0.042, 0.058, -0.012), (0.026, 0.026, 0.024))
        # Subtle recessed eye socket framed by upper & lower eyelid ridges
        add_head_part(f"UpperLid_{sx}", (sx * 0.028, 0.079, 0.010), (0.018, 0.011, 0.008), (0, sx * 0.15, -sx * 0.18))
        add_head_part(f"Eyeball_{sx}",  (sx * 0.028, 0.074, 0.005), (0.014, 0.011, 0.010))
        add_head_part(f"LowerLid_{sx}", (sx * 0.028, 0.076, -0.002), (0.016, 0.009, 0.006))
        # Ears
        add_head_part(f"Ear_{sx}", (sx * 0.074, -0.002, 0.002), (0.012, 0.020, 0.030), (0, sx * 0.18, 0))

    # Straight, dignified sculpted nose (bridge + tip + alae)
    add_head_part("NoseBridge", (0.0, 0.086, 0.002), (0.012, 0.022, 0.026), (math.radians(-14), 0, 0))
    add_head_part("NoseTip",    (0.0, 0.098, -0.016), (0.014, 0.016, 0.013))
    for sx in (-1.0, 1.0):
        add_head_part(f"Nostril_{sx}", (sx * 0.013, 0.088, -0.020), (0.009, 0.010, 0.008))

    # Serene closed mouth (upper & lower lips)
    add_head_part("UpperLip", (0.0, 0.082, -0.038), (0.024, 0.013, 0.008))
    add_head_part("LowerLip", (0.0, 0.080, -0.049), (0.021, 0.013, 0.009))

    # Simple, dignified swept-back LBA hair framing crown, temples, and nape (NO halo, NO diadem!)
    add_head_part("HairCrown", (0.0, -0.022, 0.032), (0.084, 0.094, 0.094))
    add_head_part("HairBack",  (0.0, -0.068, -0.030), (0.074, 0.056, 0.076), (math.radians(15), 0, 0))
    for sx in (-1.0, 1.0):
        add_head_part(f"HairSide_{sx}", (sx * 0.068, -0.018, -0.022), (0.028, 0.052, 0.078), (0, sx * 0.10, -sx * 0.12))

    # Join all body parts and voxel-remesh into one seamless hammered-gold sculpture!
    body = join_objects(parts, "CherubBody")

    remesh = body.modifiers.new(name="VoxelRemesh", type='REMESH')
    remesh.mode = 'VOXEL'
    remesh.voxel_size = 0.0065  # ~3 mm resolution -> crisp facial features & smooth robe transition
    remesh.adaptivity = 0.0
    remesh.use_smooth_shade = True

    smooth = body.modifiers.new(name="Smooth", type='SMOOTH')
    smooth.factor = 0.45
    smooth.iterations = 3

    bpy.context.view_layer.objects.active = body
    bpy.ops.object.modifier_apply(modifier="VoxelRemesh")
    bpy.ops.object.modifier_apply(modifier="Smooth")

    # Trim any tiny vertices below Z = -0.012 so it embeds cleanly into mercy seat top
    bm = bmesh.new()
    bm.from_mesh(body.data)
    for v in bm.verts:
        if v.co.z < -0.010:
            v.co.z = -0.010
    bm.to_mesh(body.data)
    bm.free()

    set_smooth(body)
    return body


def cubic_bezier(p0, p1, p2, p3, t):
    u = 1.0 - t
    return (u*u*u)*p0 + 3*(u*u)*t*p1 + 3*u*(t*t)*p2 + (t*t*t)*p3

def cubic_bezier_tangent(p0, p1, p2, p3, t):
    u = 1.0 - t
    return (3*(u*u)*(p1 - p0) + 6*u*t*(p2 - p1) + 3*(t*t)*(p3 - p2)).normalized()

def create_sculpted_feather(name, length, width, thickness, camber=0.08, sweep=0.05):
    """
    Creates a 3D sculpted hammered-gold feather with:
    - Rounded vane silhouette tapering toward tip
    - Subtle concave cupping (camber)
    - Raised central rachis spine ridge on both sides
    - Real physical thickness (0.5-1 cm) so it reads richly from every angle
    Local frame: +Y along feather length (0..length), X across width, Z thickness.
    """
    bm = bmesh.new()
    n_len = 8
    n_wid = 6  # across half-width? Let's do full cross-section loop of 10 verts

    # Cross-section angles around perimeter (10 verts per slice)
    # 0: left edge, 1..4: top surface (with raised rachis at 2.5), 5: right edge, 6..9: bottom surface
    xs = [-1.0, -0.65, -0.18, 0.0, 0.18, 0.65, 1.0, 0.60, 0.0, -0.60]
    zs = [ 0.0,  0.48,  0.65, 1.0, 0.65, 0.48, 0.0,-0.38,-0.55, -0.38]

    rings = []
    for i in range(n_len):
        t = i / (n_len - 1)
        # Taper profile: narrow quill root -> broad vane -> gracefully rounded tip
        if t < 0.15:
            w_scale = 0.35 + 0.65 * (t / 0.15)
        elif t > 0.78:
            u = (t - 0.78) / 0.22
            w_scale = math.cos(u * math.pi * 0.46)
        else:
            w_scale = 1.0 - 0.12 * ((t - 0.15) / 0.63)

        t_scale = (1.0 - 0.55 * t) * (0.65 if i == 0 else (0.35 if i == n_len - 1 else 1.0))
        y = t * length
        # Natural lengthwise curve (camber) and gentle lateral sweep
        z_curve = -camber * length * (t * t)
        x_curve = sweep * length * (t * t)

        ring = []
        for xv, zv in zip(xs, zs):
            px = x_curve + xv * (width * 0.5) * w_scale
            # Subtle cupped cross-section
            cup = -0.08 * width * (xv * xv) * w_scale
            pz = z_curve + cup + zv * (thickness * 0.5) * t_scale
            ring.append(bm.verts.new(Vector((px, y, pz))))
        rings.append(ring)

    n_ring = len(xs)
    for i in range(n_len - 1):
        r0, r1 = rings[i], rings[i + 1]
        for j in range(n_ring):
            jn = (j + 1) % n_ring
            bm.faces.new((r0[j], r0[jn], r1[jn], r1[j]))

    # Cap root and tip cleanly
    bm.faces.new(list(reversed(rings[0])))
    bm.faces.new(rings[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)

    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    return obj

def build_single_wing(side_sign):
    """
    side_sign = +1 (right wing, +X) or -1 (left wing, -X).
    Sleek, soaring anatomical wings rising UP and BACK from the shoulder blades (~55 deg),
    arching high above the head (~1.74 cubits = 79 cm) with clear open negative space
    between each head/face and its wings, then curving gracefully forward and flattening
    over the mercy seat center (leaving a clean 5-8 cm gap between the two cherubim's tips).
    """
    s = float(side_sign)
    wing_parts = []

    # Leading-edge Bezier curve (Blender Z-up, +Y forward toward center)
    p0 = Vector((s * 0.08, -0.05, 0.96))   # Shoulder blade root (behind torso)
    p1 = Vector((s * 0.28, -0.18, 1.50))   # Rising UP and BACK cleanly clear of the head!
    p2 = Vector((s * 0.44,  0.14, 1.76))   # High graceful wrist arch above head (~80 cm)
    p3 = Vector((s * 0.28,  0.56, 1.66))   # Forward tip flattening at ~12 deg; primary feathers reach Y ~ 0.80

    # 1. Sculpted leading-edge wing arm (humerus -> forearm -> hand)
    arm_pts = []
    n_arm = 16
    for i in range(n_arm):
        t = i / (n_arm - 1)
        pt = cubic_bezier(p0, p1, p2, p3, t)
        rad = 0.038 * (1.0 - 0.65 * t) + 0.009
        arm_pts.append((pt, rad))
    wing_parts.append(create_limb_tube(f"WingArm_{s}", arm_pts, n_seg=16))

    # 2. Sleek cupped wing-blade core (tight aerodynamic chord — NEVER hangs down over the face!)
    bm = bmesh.new()
    n_u = 16
    n_v = 6
    grid_top = []
    grid_bot = []
    for iu in range(n_u):
        u = iu / (n_u - 1)
        lead = cubic_bezier(p0, p1, p2, p3, u)
        # Trailing edge sweeps BACKWARD on the rising limb and stays HIGH under the arch
        # leaving >= 15 cm of open negative space above the 1.34-cubit head!
        trail_y = lead.y - (0.14 * (1.0 - u) + 0.04)
        trail_z = lead.z - (0.11 + 0.06 * math.sin(u * math.pi))
        trail_x = lead.x * (0.78 + 0.14 * u)
        trail = Vector((trail_x, trail_y, trail_z))
        row_t = []
        row_b = []
        for iv in range(n_v):
            v = iv / (n_v - 1)
            base_pt = lead.lerp(trail, v)
            cup = math.sin(v * math.pi) * 0.030
            thick = 0.012 * (1.0 - 0.55 * v) * (1.0 - 0.35 * u) + 0.005
            out_dir = Vector((s * 0.42, -0.10, 0.90)).normalized()
            row_t.append(bm.verts.new(base_pt + out_dir * (cup + thick)))
            row_b.append(bm.verts.new(base_pt + out_dir * (cup - thick)))
        grid_top.append(row_t)
        grid_bot.append(row_b)

    for iu in range(n_u - 1):
        for iv in range(n_v - 1):
            bm.faces.new((grid_top[iu][iv], grid_top[iu+1][iv], grid_top[iu+1][iv+1], grid_top[iu][iv+1]))
            bm.faces.new((grid_bot[iu][iv], grid_bot[iu][iv+1], grid_bot[iu+1][iv+1], grid_bot[iu+1][iv]))
    for iu in range(n_u - 1):
        bm.faces.new((grid_top[iu][0], grid_bot[iu][0], grid_bot[iu+1][0], grid_top[iu+1][0]))
        bm.faces.new((grid_top[iu][-1], grid_top[iu+1][-1], grid_bot[iu+1][-1], grid_bot[iu][-1]))
    for iv in range(n_v - 1):
        bm.faces.new((grid_top[0][iv], grid_top[0][iv+1], grid_bot[0][iv+1], grid_bot[0][iv]))
        bm.faces.new((grid_top[-1][iv], grid_bot[-1][iv], grid_bot[-1][iv+1], grid_top[-1][iv+1]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    core_mesh = bpy.data.meshes.new(f"WingCore_{s}")
    bm.to_mesh(core_mesh)
    bm.free()
    core_obj = bpy.data.objects.new(f"WingCore_{s}", core_mesh)
    bpy.context.collection.objects.link(core_obj)
    wing_parts.append(core_obj)

    def place_feather(tier_name, idx, u, f_len, f_wid, f_thick, v_offset, out_offset):
        lead = cubic_bezier(p0, p1, p2, p3, u)
        tang = cubic_bezier_tangent(p0, p1, p2, p3, u)

        # Anatomical feather sweep:
        # - Lower/inner wing (u < 0.45): feathers sweep BACKWARD & slightly down (behind shoulders, clear of face!)
        # - Upper/outer wing (u >= 0.45): primary feathers sweep FORWARD & horizontally along the arch!
        back_sweep = Vector((-s * 0.14, -0.82, -0.55)).normalized()
        fwd_sweep = (tang + Vector((-s * 0.12, 0.25, -0.22))).normalized()
        blend = max(0.0, min(1.0, (u - 0.22) / 0.52))
        blend = blend * blend * (3.0 - 2.0 * blend)
        f_dir = back_sweep.lerp(fwd_sweep, blend).normalized()

        out_n = Vector((s * 0.48, -0.08, 0.87)).normalized()
        x_axis = f_dir.cross(out_n).normalized()
        z_axis = x_axis.cross(f_dir).normalized()
        if z_axis.dot(out_n) < 0:
            z_axis = -z_axis
            x_axis = -x_axis

        shingle_rot = Matrix.Rotation(s * math.radians(6.5), 3, f_dir)
        x_axis = shingle_rot @ x_axis
        z_axis = shingle_rot @ z_axis

        rot_mat = Matrix((
            (x_axis.x, f_dir.x, z_axis.x, 0.0),
            (x_axis.y, f_dir.y, z_axis.y, 0.0),
            (x_axis.z, f_dir.z, z_axis.z, 0.0),
            (0.0,      0.0,     0.0,      1.0),
        ))

        root_pos = lead + f_dir * v_offset + z_axis * out_offset
        f_obj = create_sculpted_feather(
            f"{tier_name}_{s}_{idx}", f_len, f_wid, f_thick,
            camber=0.055 + 0.025 * u, sweep=s * 0.03
        )
        f_obj.matrix_world = Matrix.Translation(root_pos) @ rot_mat
        wing_parts.append(f_obj)

    # Tier 3: Primary & Secondary Flight Feathers (12 sleek overlapping feathers sweeping along the arch)
    n_flight = 12
    for i in range(n_flight):
        u = 0.08 + 0.88 * (i / (n_flight - 1))
        f_len = 0.22 + 0.12 * math.sin(u * math.pi * 0.85) + 0.04 * u
        f_wid = 0.082 + 0.015 * math.sin(u * math.pi)
        place_feather("Flight", i, u, f_len, f_wid, 0.018, v_offset=0.01, out_offset=-0.006)

    # Tier 2: Secondary / Median Coverts (10 medium overlapping feathers)
    n_med = 10
    for i in range(n_med):
        u = 0.06 + 0.82 * (i / (n_med - 1))
        f_len = 0.15 + 0.07 * math.sin(u * math.pi)
        f_wid = 0.076
        place_feather("Median", i, u, f_len, f_wid, 0.016, v_offset=0.005, out_offset=0.012)

    # Tier 1: Leading-Edge Minor Coverts (12 short rounded scalloped feathers along leading edge)
    n_min = 12
    for i in range(n_min):
        u = 0.04 + 0.78 * (i / (n_min - 1))
        f_len = 0.095 + 0.03 * math.sin(u * math.pi)
        f_wid = 0.068
        place_feather("Minor", i, u, f_len, f_wid, 0.014, v_offset=-0.005, out_offset=0.025)

    return join_objects(wing_parts, f"Wing_{s}")

def build_cherub_wings():
    left_w = build_single_wing(-1)
    right_w = build_single_wing(+1)
    wings = join_objects([left_w, right_w], "CherubWings")
    set_smooth(wings)
    return wings

def compute_vertex_ao(obj, samples=20, max_dist=0.35):
    """Bakes soft sculptural ambient occlusion into vertex color attribute 'Color'."""
    mesh = obj.data
    depsgraph = bpy.context.evaluated_depsgraph_get()
    scene = bpy.context.scene

    # Fibonacci hemisphere directions
    dirs = []
    golden = math.pi * (3.0 - math.sqrt(5.0))
    for i in range(samples):
        z = (i + 0.5) / samples
        r = math.sqrt(max(0.0, 1.0 - z * z))
        theta = golden * i
        dirs.append(Vector((math.cos(theta) * r, math.sin(theta) * r, z)))

    # Ensure vertex normals are up to date
    mesh.update()
    vert_ao = [1.0] * len(mesh.vertices)

    for vi, v in enumerate(mesh.vertices):
        n = v.normal.normalized()
        ref = Vector((0, 0, 1)) if abs(n.z) < 0.9 else Vector((1, 0, 0))
        t1 = n.cross(ref).normalized()
        t2 = n.cross(t1).normalized()
        origin = v.co + n * 0.004

        hits = 0
        for d in dirs:
            ray_dir = (t1 * d.x + t2 * d.y + n * d.z).normalized()
            hit, loc, norm, idx, hobj, mat = scene.ray_cast(depsgraph, origin, ray_dir, distance=max_dist)
            if hit:
                dist = (loc - origin).length
                # Weight closer occluders more strongly
                hits += (1.0 - dist / max_dist)
        ao = 1.0 - min(1.0, (hits / samples) * 1.15)
        # Keep gold luminous: map AO to [0.58, 1.0]
        vert_ao[vi] = 0.58 + 0.42 * ao

    if "Color" in mesh.color_attributes:
        mesh.color_attributes.remove(mesh.color_attributes["Color"])
    col_attr = mesh.color_attributes.new(name="Color", type='BYTE_COLOR', domain='CORNER')
    for poly in mesh.polygons:
        for li in poly.loop_indices:
            vi = mesh.loops[li].vertex_index
            c = vert_ao[vi]
            col_attr.data[li].color = (c, c, c, 1.0)

def generate_uvs(obj):
    """Creates clean box/triplanar-like UVs so hammered-gold normal & roughness maps tile evenly."""
    mesh = obj.data
    if not mesh.uv_layers:
        mesh.uv_layers.new(name="UVMap")
    uv_layer = mesh.uv_layers.active.data
    scale = 1.4
    for poly in mesh.polygons:
        n = poly.normal
        ax, ay, az = abs(n.x), abs(n.y), abs(n.z)
        for li in poly.loop_indices:
            co = mesh.vertices[mesh.loops[li].vertex_index].co
            if ax >= ay and ax >= az:
                uv_layer[li].uv = (co.y * scale, co.z * scale)
            elif ay >= ax and ay >= az:
                uv_layer[li].uv = (co.x * scale, co.z * scale)
            else:
                uv_layer[li].uv = (co.x * scale, co.y * scale)

def decimate_to_tris(obj, target_tris):
    # Triangulate first to know exact tri count
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    bmesh.ops.triangulate(bm, faces=bm.faces)
    cur_tris = len(bm.faces)
    bm.to_mesh(obj.data)
    bm.free()

    if cur_tris > target_tris:
        ratio = max(0.005, min(1.0, target_tris / cur_tris))
        mod = obj.modifiers.new(name="Decimate", type='DECIMATE')
        mod.decimate_type = 'COLLAPSE'
        mod.ratio = ratio
        bpy.context.view_layer.objects.active = obj
        bpy.ops.object.modifier_apply(modifier="Decimate")

    set_smooth(obj)
    return len(obj.data.polygons)

def export_lod(body_src, wings_src, body_tris, wings_tris, out_path):
    # Duplicate both objects for this LOD
    body = body_src.copy()
    body.data = body_src.data.copy()
    body.name = "CherubBody"
    bpy.context.collection.objects.link(body)

    wings = wings_src.copy()
    wings.data = wings_src.data.copy()
    wings.name = "CherubWings"
    bpy.context.collection.objects.link(wings)

    b_tris = decimate_to_tris(body, body_tris)
    w_tris = decimate_to_tris(wings, wings_tris)

    body.data.validate(verbose=False)
    wings.data.validate(verbose=False)
    generate_uvs(body)
    generate_uvs(wings)

    # Hide originals during AO raycast so only this LOD occludes itself
    body_src.hide_viewport = True
    wings_src.hide_viewport = True
    bpy.context.view_layer.update()

    compute_vertex_ao(body, samples=20, max_dist=0.32)
    compute_vertex_ao(wings, samples=20, max_dist=0.32)

    bpy.ops.object.select_all(action='DESELECT')
    body.select_set(True)
    wings.select_set(True)
    bpy.context.view_layer.objects.active = body

    os.makedirs(os.path.dirname(out_path), exist_ok=True)
    bpy.ops.export_scene.gltf(
        filepath=out_path,
        export_format='GLB',
        use_selection=True,
        export_yup=True,
        export_apply=True,
        export_normals=True,
        export_texcoords=True,
        export_vertex_color='ACTIVE',
        export_materials='NONE',
    )
    size_kb = os.path.getsize(out_path) / 1024.0
    print(f"EXPORTED {out_path}: body={b_tris} tris, wings={w_tris} tris, total={b_tris + w_tris} tris, size={size_kb:.1f} KB")

    # Clean up LOD duplicates
    bpy.data.objects.remove(body, do_unlink=True)
    bpy.data.objects.remove(wings, do_unlink=True)
    body_src.hide_viewport = False
    wings_src.hide_viewport = False

def main():
    clear_scene()
    body_src = build_cherub_body()
    wings_src = build_cherub_wings()

    # Check bounding boxes in Blender Z-up
    for obj in (body_src, wings_src):
        xs = [v.co.x for v in obj.data.vertices]
        ys = [v.co.y for v in obj.data.vertices]
        zs = [v.co.z for v in obj.data.vertices]
        print(f"BBOX {obj.name}: X=[{min(xs):.3f}, {max(xs):.3f}], Y(fwd)=[{min(ys):.3f}, {max(ys):.3f}], Z(up)=[{min(zs):.3f}, {max(zs):.3f}]")

    out_dir = "/workspace/bible/tools/tabernacle/public/assets/models"
    export_lod(body_src, wings_src, body_tris=6800, wings_tris=6600, out_path=os.path.join(out_dir, "cherub-high.glb"))
    export_lod(body_src, wings_src, body_tris=2100, wings_tris=2100, out_path=os.path.join(out_dir, "cherub-low.glb"))

if __name__ == "__main__":
    main()
