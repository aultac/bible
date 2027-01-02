#!/usr/bin/env python3
"""
Milestone 003 — Sculpt-quality Cherubim GLB generator (Exodus 25:18-20).

Pipeline:
  1. MPFB2 / MakeHuman anatomical adult male guardian base mesh + stern facial targets
  2. Sculpted eyeballs & full, short, close-cropped carved hair (ageless adult, not balding)
  3. Clean game_engine MPFB2 armature posed upright: feet slightly apart, squared shoulders,
     10 deg forward lean from ankles, solemn guarding arms, ~46 deg total downward head bow
  4. Tailored Ancient Near Eastern full-length belted garment covering BOTH shoulders:
     - Fitted draped upper tunic & short sleeves over broad shoulders/chest (derived cleanly
       from the posed torso with sculpted drapery folds & modest round collar)
     - Full-length skirt simulated with Blender's Cloth physics over the posed legs
     - Sculpted wrapped waist sash & seamless concave same-gold mercy-seat fillet (Exod 25:19)
  5. Sculpted 4-tier overlapping eagle-like wings growing from the UPPER BACK (scapulae),
     sweeping high, wide (~54 cm span), forward & inward over the mercy seat with outer
     section rising +13..16 deg above horizontal and ~6.5 cm opposing tip gap (Exod 25:20)
  6. Ray-traced vertex AO baking, clean UV projection, and High + Low LOD GLB export
  7. Optional Cycles studio test renders (--render-cycles <dir>)

Units: 1 Blender unit = 1 common cubit (45.72 cm).
Orientation: +Z up, +Y forward (exports to glTF -Z with export_yup=True).
"""

import bpy
import bmesh
import math
import os
import sys
from mathutils import Vector, Matrix, Euler
from mathutils.bvhtree import BVHTree

from bl_ext.user_default.mpfb.services.humanservice import HumanService
from bl_ext.user_default.mpfb.services.targetservice import TargetService
from bl_ext.user_default.mpfb.services.locationservice import LocationService

CUBIT_CM = 45.72
CHERUB_Z_PLACEMENT = 0.87  # Placed at +/-0.87 cubits on the 2.5-cubit mercy seat (half-length 1.25)

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
REPO_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
OUT_DIR = os.path.join(REPO_ROOT, "public", "assets", "models")


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def set_smooth(obj):
    if obj.type != "MESH":
        return
    for p in obj.data.polygons:
        p.use_smooth = True


def apply_all_modifiers(obj):
    bpy.context.view_layer.objects.active = obj
    for mod in list(obj.modifiers):
        try:
            bpy.ops.object.modifier_apply(modifier=mod.name)
        except Exception as e:
            print(f"[warn] could not apply modifier {mod.name} on {obj.name}: {e}")


def join_objects(objs, name):
    objs = [o for o in objs if o is not None and o.name in bpy.data.objects]
    if not objs:
        raise RuntimeError(f"No objects to join for {name}")
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    if len(objs) > 1:
        bpy.ops.object.join()
    res = bpy.context.active_object
    res.name = name
    return res


def create_mpfb_guardian():
    """Create broad-shouldered, stern, ageless adult guardian via MPFB2 + game_engine armature."""
    macro = TargetService.get_default_macro_info_dict()
    macro["gender"] = 1.0          # Masculine-leaning
    macro["age"] = 0.52            # Ageless mature adult (~30-32 yrs, NOT elderly)
    macro["muscle"] = 1.0          # Broad, powerful build
    macro["weight"] = 0.62
    macro["proportions"] = 0.64
    macro["height"] = 0.60
    macro["race"] = {"caucasian": 0.72, "african": 0.16, "asian": 0.12}

    human = HumanService.create_human(
        mask_helpers=True,
        detailed_helpers=False,
        extra_vertex_groups=True,
        feet_on_ground=False,
        scale=0.1,
        macro_detail_dict=macro,
    )

    tdir = LocationService.get_mpfb_data("targets")
    targets = [
        ("eyebrows/eyebrows-angle-down.target.gz", 0.82),
        ("eyebrows/eyebrows-trans-down.target.gz", 0.70),
        ("eyebrows/eyebrows-trans-forward.target.gz", 0.60),
        ("chin/chin-width-incr.target.gz", 0.55),
        ("chin/chin-prominent-incr.target.gz", 0.48),
        ("chin/chin-bones-incr.target.gz", 0.50),
        ("mouth/mouth-angles-down.target.gz", 0.35),
        ("head/head-square.target.gz", 0.40),
        ("torso/measure-shoulder-dist-incr.target.gz", 0.85),
        ("torso/torso-vshape-incr.target.gz", 0.75),
        ("torso/torso-scale-depth-incr.target.gz", 0.55),
        ("torso/torso-scale-horiz-incr.target.gz", 0.35),
        ("torso/measure-bust-circ-incr.target.gz", 0.45),
        ("neck/measure-neck-circ-incr.target.gz", 0.85),
        ("neck/neck-scale-depth-incr.target.gz", 0.45),
        ("arms/l-upperarm-muscle-incr.target.gz", 0.9),
        ("arms/r-upperarm-muscle-incr.target.gz", 0.9),
        ("arms/l-upperarm-shoulder-muscle-incr.target.gz", 0.9),
        ("arms/r-upperarm-shoulder-muscle-incr.target.gz", 0.9),
        ("arms/l-lowerarm-muscle-incr.target.gz", 0.8),
        ("arms/r-lowerarm-muscle-incr.target.gz", 0.8),
        ("arms/measure-upperarm-circ-incr.target.gz", 0.6),
        ("torso/torso-muscle-pectoral-incr.target.gz", 1.0),
        ("torso/torso-muscle-dorsi-incr.target.gz", 1.0),
    ]
    for rel, weight in targets:
        full = os.path.join(tdir, rel)
        if os.path.exists(full):
            TargetService.load_target(human, full, weight=weight)

    rig = HumanService.add_builtin_rig(human, "game_engine", import_weights=True)
    HumanService.refit(rig)

    bpy.ops.object.select_all(action="DESELECT")
    bpy.context.view_layer.objects.active = rig
    rig.select_set(True)
    bpy.ops.object.mode_set(mode="POSE")

    def rot_bone_world(name, rx_deg=0.0, ry_deg=0.0, rz_deg=0.0):
        pb = rig.pose.bones.get(name)
        if pb is None:
            return
        rest_m = pb.bone.matrix_local.to_3x3()
        w_rot = Euler((math.radians(rx_deg), math.radians(ry_deg), math.radians(rz_deg)), "XYZ").to_matrix()
        local_rot = rest_m.inverted() @ w_rot @ rest_m
        pb.rotation_mode = "QUATERNION"
        pb.rotation_quaternion = local_rot.to_quaternion()

    # Planted guardian stance: feet slightly apart, straight knees, squared shoulders (zero yaw!)
    rot_bone_world("thigh_l", ry_deg=-2.8)
    rot_bone_world("thigh_r", ry_deg=2.8)
    rot_bone_world("calf_l",  ry_deg=2.8)
    rot_bone_world("calf_r",  ry_deg=-2.8)

    # Solemn guarding arm pose: upper arms lowered cleanly along the sides,
    # forearms angled calmly down-and-forward with hands resting near front of belted tunic
    rot_bone_world("clavicle_l", ry_deg=5.0)
    rot_bone_world("clavicle_r", ry_deg=-5.0)
    rot_bone_world("upperarm_l", rx_deg=-4.0,  ry_deg=44.0, rz_deg=-4.0)
    rot_bone_world("upperarm_r", rx_deg=-4.0,  ry_deg=-44.0, rz_deg=4.0)
    rot_bone_world("lowerarm_l", rx_deg=40.0, ry_deg=-30.0,  rz_deg=-10.0)
    rot_bone_world("lowerarm_r", rx_deg=40.0, ry_deg=30.0, rz_deg=10.0)
    rot_bone_world("hand_l",     rx_deg=-4.0,  rz_deg=-6.0)
    rot_bone_world("hand_r",     rx_deg=-4.0,  rz_deg=6.0)
    # Composed, gently curled fingers (no splayed T-pose fingers)
    for side, sgn in (("l", 1.0), ("r", -1.0)):
        for fn in ("index", "middle", "ring", "pinky"):
            rot_bone_world(f"{fn}_01_{side}", rx_deg=-62.0)
            rot_bone_world(f"{fn}_02_{side}", rx_deg=-72.0)
            rot_bone_world(f"{fn}_03_{side}", rx_deg=-45.0)
        rot_bone_world(f"thumb_01_{side}", rx_deg=-10.0, rz_deg=sgn * 12.0)
        rot_bone_world(f"thumb_02_{side}", rx_deg=-14.0)

    # Proud, grave downward gaze: 36 deg relative to torso + 10 deg ankle lean = ~46 deg total pitch!
    rot_bone_world("spine_02", rx_deg=-8.0)
    rot_bone_world("spine_03", rx_deg=-8.0)
    rot_bone_world("neck_01", rx_deg=12.0)
    rot_bone_world("head",    rx_deg=24.0)

    bpy.ops.object.mode_set(mode="OBJECT")

    # Capture landmark Z heights from rig bones before deleting rig (transformed after scaling!)
    bone_landmarks = {}
    for bname in [b.name for b in rig.pose.bones] + [b.name + "#tail" for b in rig.pose.bones]:
        pb = rig.pose.bones.get(bname[:-5] if bname.endswith("#tail") else bname)
        if pb:
            if bname.endswith("#tail"):
                bone_landmarks[bname] = (rig.matrix_world @ rig.pose.bones[bname[:-5]].tail).copy()
            else:
                bone_landmarks[bname] = (rig.matrix_world @ pb.head).copy()

    deps = bpy.context.evaluated_depsgraph_get()
    ev = human.evaluated_get(deps)
    posed_mesh = bpy.data.meshes.new_from_object(ev)
    posed_obj = bpy.data.objects.new("Cherub_Posed_Body", posed_mesh)
    bpy.context.collection.objects.link(posed_obj)
    posed_obj.matrix_world = human.matrix_world.copy()

    bpy.data.objects.remove(human, do_unlink=True)
    bpy.data.objects.remove(rig, do_unlink=True)

    # Rotate 180 deg around Z so figure faces +Y in Blender (glTF -Z)
    bpy.ops.object.select_all(action="DESELECT")
    posed_obj.select_set(True)
    bpy.context.view_layer.objects.active = posed_obj
    posed_obj.rotation_euler = Euler((0.0, 0.0, math.pi), "XYZ")
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    for k, pt in bone_landmarks.items():
        bone_landmarks[k] = Vector((-pt.x, -pt.y, pt.z))

    # Scale to exact ~60.5 cm height (so after 10 deg ankle lean it stands ~60.0 cm)
    zs = [v.co.z for v in posed_obj.data.vertices]
    cur_h = max(zs) - min(zs)
    target_h = 60.8 / CUBIT_CM
    s = target_h / cur_h
    min_z = min(zs)
    for v in posed_obj.data.vertices:
        v.co.z -= min_z
        v.co *= s
    for k, pt in bone_landmarks.items():
        pt.z -= min_z
        bone_landmarks[k] = pt * s

    # Apply 10 deg forward lean from the ankles (feet stay flat on Z=0, no waist slump!)
    lean_rad = math.radians(10.0)
    ankle_z = 0.065

    def apply_lean(p):
        if p.z > ankle_z:
            t = min(1.0, (p.z - ankle_z) / 0.08)
            ang = lean_rad * t
            c, sn = math.cos(ang), math.sin(ang)
            dz = p.z - ankle_z
            dy = p.y
            p.y = dy * c + dz * sn
            p.z = ankle_z - dy * sn + dz * c

    for v in posed_obj.data.vertices:
        apply_lean(v.co)
    for k, pt in bone_landmarks.items():
        apply_lean(pt)

    # Re-center X=0, ground min Z=0
    xs = [v.co.x for v in posed_obj.data.vertices]
    zs = [v.co.z for v in posed_obj.data.vertices]
    cx = 0.5 * (min(xs) + max(xs))
    mz = min(zs)
    for v in posed_obj.data.vertices:
        v.co.x -= cx
        v.co.z -= mz
    for k, pt in bone_landmarks.items():
        pt.x -= cx
        pt.z -= mz

    # Fine-tune X scale slightly if needed so bare shoulder width is ~19.0 cm (draped ~20.2 cm, target 19-21 cm!)
    sh_z = bone_landmarks["upperarm_l"].z
    sh_xs = [v.co.x for v in posed_obj.data.vertices if abs(v.co.z - sh_z) <= 0.045]
    bare_sh_cm = (max(sh_xs) - min(sh_xs)) * CUBIT_CM if sh_xs else 20.0
    if bare_sh_cm > 22.4:
        # Gently trim only torso/arm X excess while preserving head proportions
        x_scale = 22.0 / bare_sh_cm
        neck_z = bone_landmarks["neck_01"].z
        for v in posed_obj.data.vertices:
            if v.co.z < neck_z:
                v.co.x *= x_scale
            elif v.co.z < neck_z + 0.06:
                t = (v.co.z - neck_z) / 0.06
                v.co.x *= (x_scale * (1.0 - t) + 1.0 * t)
        sh_xs = [v.co.x for v in posed_obj.data.vertices if abs(v.co.z - sh_z) <= 0.045]
        bare_sh_cm = (max(sh_xs) - min(sh_xs)) * CUBIT_CM

    for k in sorted(bone_landmarks):
        pt = bone_landmarks[k]
        if True:
            print(f"[lm] {k:16s} x={pt.x:+.3f} y={pt.y:+.3f} z={pt.z:.3f}")
    print(f"[body] height={(max(zs)-mz)*CUBIT_CM:.1f} cm, bare shoulder width={bare_sh_cm:.1f} cm, sh_z={sh_z:.3f}, neck_z={bone_landmarks['neck_01'].z:.3f}")
    set_smooth(posed_obj)
    hv = [v.co for v in posed_obj.data.vertices if (v.co - bone_landmarks["hand_l"]).length < 0.16 and v.co.x < -0.06]
    if hv:
        print(f"[hand] n={len(hv)} x {min(v.x for v in hv):.3f}..{max(v.x for v in hv):.3f} y {min(v.y for v in hv):.3f}..{max(v.y for v in hv):.3f} z {min(v.z for v in hv):.3f}..{max(v.z for v in hv):.3f}")
        import json
        json.dump([[v.x, v.y, v.z] for v in hv], open("/workspace/tabernacle-003b/hand.json", "w"))
    return posed_obj, bone_landmarks


def add_sculpted_eyes_and_hair(body_obj, lm):
    """Add solid sculpted eyeballs in sockets and full, short, close-cropped carved hair."""
    verts = body_obj.data.vertices
    zs = [v.co.z for v in verts]
    head_top = max(zs)
    head_pt = lm["head"]
    head_verts = [v for v in verts if v.co.z >= lm["neck_01"].z + 0.03]
    head_ys = [v.co.y for v in head_verts]
    head_center_y = 0.5 * (min(head_ys) + max(head_ys))
    head_front_y = max(head_ys)
    head_center_z = head_top - 0.095

    # 1. Sculpted eyeball spheres seated inside the eye sockets
    eye_objs = []
    eye_z = head_top - 0.112
    eye_y = head_front_y - 0.024
    for sx in (-1.0, 1.0):
        bpy.ops.mesh.primitive_uv_sphere_add(
            segments=16, ring_count=12, radius=0.0115,
            location=(sx * 0.0245, eye_y, eye_z)
        )
        eo = bpy.context.active_object
        eo.name = f"Cherub_Eye_{'L' if sx < 0 else 'R'}"
        set_smooth(eo)
        eye_objs.append(eo)

    # 2. Full, short, close-cropped sculpted hair cap (youthful hairline, NOT balding!)
    hair_mesh = body_obj.data.copy()
    hair_obj = bpy.data.objects.new("Cherub_Hair", hair_mesh)
    bpy.context.collection.objects.link(hair_obj)

    bm = bmesh.new()
    bm.from_mesh(hair_mesh)
    bm.verts.ensure_lookup_table()
    bm.faces.ensure_lookup_table()

    # Head forward pitch is ~46 deg total
    pitch_rad = math.radians(46.0)
    cp, sp = math.cos(pitch_rad), math.sin(pitch_rad)

    faces_to_del = []
    for f in bm.faces:
        c = f.calc_center_median()
        if c.z < lm["neck_01"].z + 0.02:
            faces_to_del.append(f)
            continue
        dy = c.y - (head_center_y + 0.005)
        dz = c.z - (head_center_z - 0.004)
        ly = dy * cp - dz * sp
        lz = dy * sp + dz * cp
        ax = abs(c.x)

        if ly > 0.024:
            # Full, youthful adult hairline across forehead (never receding!)
            hairline_z = 0.010 - 0.006 * math.cos(min(1.0, ax / 0.065) * math.pi * 0.5)
            keep = lz >= hairline_z
        elif ly > -0.022:
            # Temples & sideburns framing ears
            keep = lz >= -0.032
        else:
            # Full coverage down the back of the skull to the nape
            keep = lz >= -0.065

        if not keep:
            faces_to_del.append(f)

    bmesh.ops.delete(bm, geom=faces_to_del, context="FACES")
    loose = [v for v in bm.verts if len(v.link_faces) == 0]
    if loose:
        bmesh.ops.delete(bm, geom=loose, context="VERTS")

    bm.normal_update()
    boundary_verts = {v for v in bm.verts if v.is_boundary}
    for v in bm.verts:
        if v in boundary_verts:
            v.co += v.normal * 0.0025
        else:
            ang = math.atan2(v.co.x, v.co.y - head_center_y)
            wave = (
                0.55 * math.sin(ang * 16.0 + v.co.z * 85.0)
                + 0.30 * math.cos(v.co.x * 120.0 - v.co.y * 95.0)
                + 0.15 * math.sin(v.co.z * 150.0)
            )
            thickness = 0.0155 + 0.0038 * wave
            v.co += v.normal * thickness

    bm.to_mesh(hair_mesh)
    bm.free()

    sol = hair_obj.modifiers.new("Solidify", "SOLIDIFY")
    sol.thickness = 0.010
    sol.offset = -1.0
    sub = hair_obj.modifiers.new("Subsurf", "SUBSURF")
    sub.levels = 1
    sub.render_levels = 1
    apply_all_modifiers(hair_obj)
    set_smooth(hair_obj)

    return [hair_obj] + eye_objs


def segment_distance(p, a, b):
    ab = b - a
    t = max(0.0, min(1.0, (p - a).dot(ab) / max(1e-9, ab.length_squared)))
    return (p - (a + ab * t)).length


def arm_distance(p, lm, side):
    """Distance from point p to the posed arm chain (shoulder -> elbow -> wrist -> fingertips)."""
    chain = [lm[f"upperarm_{side}"], lm[f"lowerarm_{side}"], lm[f"hand_{side}"], lm[f"middle_03_{side}#tail"]]
    return min(segment_distance(p, chain[i], chain[i + 1]) for i in range(3))


def near_arms(p, lm, radius):
    return arm_distance(p, lm, "l") < radius or arm_distance(p, lm, "r") < radius


def beyond_wrist(p, lm):
    """True when p lies past the wrist, toward the fingertips, on either arm."""
    for side in ("l", "r"):
        wrist = lm[f"hand_{side}"]
        tip = lm[f"middle_03_{side}#tail"]
        axis = tip - wrist
        if (p - wrist).dot(axis) > 0.004 * axis.length and (p - wrist).length < 0.20:
            return True
    return False


def build_sleeve_mitts(lm):
    """Close each long sleeve over the relaxed hand with a smooth rounded mitt."""
    mitts = []
    for side in ("l", "r"):
        wrist = lm[f"hand_{side}"]
        elbow = lm[f"lowerarm_{side}"]
        axis = (wrist - elbow).normalized()
        centre = wrist + axis * 0.005
        bpy.ops.mesh.primitive_uv_sphere_add(segments=28, ring_count=18, radius=1.0, location=centre)
        m = bpy.context.active_object
        m.name = f"Cherub_Mitt_{side}"
        rot = axis.to_track_quat("Z", "Y").to_matrix().to_4x4()
        m.matrix_world = Matrix.Translation(centre) @ rot
        m.scale = (0.050, 0.042, 0.070)
        bpy.ops.object.select_all(action="DESELECT")
        m.select_set(True)
        bpy.context.view_layer.objects.active = m
        bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
        set_smooth(m)
        mitts.append(m)
        print(f"[mitt] {side} centre={tuple(round(c,3) for c in centre)} axis={tuple(round(c,2) for c in axis)}")
    return mitts



def build_sculpted_curls(hair_obj, lm):
    """Rows of tight Ancient Near Eastern curls standing proud of the scalp."""
    verts = [v.co.copy() for v in hair_obj.data.vertices]
    if not verts:
        return []
    cx = 0.0
    cy = sum(v.y for v in verts) / len(verts)
    cz = sum(v.z for v in verts) / len(verts)
    centre = Vector((cx, cy, cz))
    # Farthest vertex in each angular cell becomes a curl site.
    cells = {}
    for v in verts:
        d = v - centre
        if d.length < 1e-5:
            continue
        az = math.atan2(d.x, d.y)
        el = math.asin(max(-1.0, min(1.0, d.z / d.length)))
        key = (int((az + math.pi) / 0.34), int((el + math.pi / 2) / 0.30))
        prev = cells.get(key)
        if prev is None or d.length > (prev - centre).length:
            cells[key] = v
    curls = []
    for i, (key, v) in enumerate(sorted(cells.items())):
        n = (v - centre).normalized()
        # Skip the underside of the hair mass near the neck.
        if n.z < -0.55:
            continue
        radius = 0.0165 + 0.0035 * math.sin(i * 2.3)
        loc = v + n * (radius * 0.35)
        bpy.ops.mesh.primitive_uv_sphere_add(segments=10, ring_count=7, radius=radius, location=loc)
        c = bpy.context.active_object
        c.name = f"Cherub_Curl_{i}"
        c.scale = (1.0, 1.0, 0.82)
        bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
        set_smooth(c)
        curls.append(c)
    print(f"[hair] curls={len(curls)}")
    return curls


def build_garment_and_fillet(body_obj, lm):
    """
    Build a museum-grade Ancient Near Eastern full-length belted tunic covering BOTH shoulders:
      1. Upper tunic + short sleeves: extracted directly from the posed torso, shoulders & upper
         arms so BOTH shoulders are cleanly draped while preserving the broad muscular build!
      2. Lower skirt: high-res pleated garment draped with Blender's real Cloth physics simulation
         over the posed legs from the belted waist down to the mercy seat.
      3. Sculpted wrapped waist sash/belt + modest collar trim.
      4. Seamless concave same-gold fillet blending hem & feet into the mercy seat (Exod 25:19).
    """
    waist_z = lm["spine_02"].z - 0.015      # ~0.78 cubits
    neck_z = lm["neck_01"].z                # ~1.07 cubits
    elbow_z = lm["lowerarm_l"].z            # ~0.83 cubits
    sh_top_z = lm["upperarm_l"].z + 0.07

    # --- 1. UPPER TUNIC & SHORT SLEEVES (covering BOTH shoulders cleanly!) ---
    upper_mesh = body_obj.data.copy()
    upper_obj = bpy.data.objects.new("Cherub_UpperTunic", upper_mesh)
    bpy.context.collection.objects.link(upper_obj)

    bm_u = bmesh.new()
    bm_u.from_mesh(upper_mesh)
    bm_u.faces.ensure_lookup_table()

    # Keep torso, BOTH shoulders, and upper arms down to just above the elbow (short sleeves!)
    # and down to slightly below the waist sash (waist_z - 0.04)
    del_u = []
    for f in bm_u.faces:
        c = f.calc_center_median()
        # Modest round collar right at the base of the neck (covers BOTH shoulders & trapezius completely!)
        dist_from_neck = math.hypot(c.x, c.y - lm["neck_01"].y)
        collar_cut = neck_z + 0.055 - (0.022 if (c.y > lm["neck_01"].y + 0.015 and abs(c.x) < 0.06) else 0.0)
        if c.z > collar_cut and dist_from_neck < 0.095:
            del_u.append(f)
            continue
        if c.z > neck_z + 0.062:
            del_u.append(f)
            continue
        # Below waist sash overlap -> remove (tuck generously into waist sash!)
        if c.z < waist_z - 0.085 and not (near_arms(c, lm, 0.062) and abs(c.x) > 0.07):
            del_u.append(f)
            continue
        # Hands and fingers are removed entirely; the long sleeve ends at the wrist
        # and a smooth mitt closes it.
        if abs(c.x) > 0.07 and c.z < sh_top_z and beyond_wrist(c, lm):
            del_u.append(f)
            continue
        # Long sleeves: keep the whole arm down to the wrist.
        if near_arms(c, lm, 0.062) and c.z < sh_top_z:
            continue
    bmesh.ops.delete(bm_u, geom=del_u, context="FACES")
    # Close the sleeve ends (and any other openings) so the cuffs are smooth caps.
    boundary = [e for e in bm_u.edges if e.is_boundary]
    if boundary:
        bmesh.ops.holes_fill(bm_u, edges=boundary, sides=0)
    loose_u = [v for v in bm_u.verts if len(v.link_faces) == 0]
    if loose_u:
        bmesh.ops.delete(bm_u, geom=loose_u, context="VERTS")

    # Offset outward along normals with subtle woven cloth drapery folds across chest & back
    bm_u.normal_update()
    for v in bm_u.verts:
        # Gentle vertical tunic folds radiating from shoulders to waist belt
        fold = 0.0045 * math.sin(v.co.x * 58.0 + (v.co.z - waist_z) * 6.0)
        # Slightly fuller blousing just above the waist belt (Ancient Near Eastern tunic blousing!)
        blouse = 0.010 * math.exp(-((v.co.z - (waist_z + 0.05)) / 0.055) ** 2)
        v.co += v.normal * (0.012 + blouse + fold)

    bm_u.to_mesh(upper_mesh)
    bm_u.free()

    sm_u = upper_obj.modifiers.new("Smooth", "SMOOTH")
    sm_u.factor = 0.45
    sm_u.iterations = 3
    sol_u = upper_obj.modifiers.new("Solidify", "SOLIDIFY")
    sol_u.thickness = 0.012
    sol_u.offset = -0.3
    apply_all_modifiers(upper_obj)
    set_smooth(upper_obj)

    # --- 2. FULL-LENGTH SKIRT VIA BLENDER CLOTH SIMULATION ---
    verts = [v.co for v in body_obj.data.vertices]

    def slice_bounds(z_val, band=0.045):
        # Strictly exclude forearms/hands near waist by filtering Y near the spine/leg axis
        t_axis = max(0.0, min(1.0, z_val / max(0.01, waist_z)))
        axis_y = lm["foot_l"].y * (1.0 - t_axis) + lm["spine_02"].y * t_axis
        pts = [p for p in verts if abs(p.z - z_val) <= band and abs(p.x) < 0.175 and abs(p.y - axis_y) < 0.115]
        if not pts:
            return (-0.11, 0.11, axis_y - 0.08, axis_y + 0.08)
        xs = [p.x for p in pts]
        ys = [p.y for p in pts]
        return (min(xs), max(xs), min(ys), max(ys))

    n_u = 64
    z_levels = [0.008 + (waist_z + 0.020 - 0.008) * (i / 18.0) for i in range(19)]

    bm_s = bmesh.new()
    s_rings = []
    for iz, z in enumerate(z_levels):
        t = iz / (len(z_levels) - 1)  # 0 at hem, 1 at waist
        x0, x1, y0, y1 = slice_bounds(z, band=0.05)
        cy = 0.5 * (y0 + y1)
        rx_body = min(0.145, max(abs(x0), abs(x1)))
        ry_body = min(0.115, 0.5 * (y1 - y0))

        # Sleek, regal Ancient Near Eastern full-length robe: fitted at belted waist, graceful pleated flare to hem
        rx = max(rx_body + 0.014, 0.114 + 0.042 * (1.0 - t))
        ry = max(ry_body + 0.014, 0.088 + 0.036 * (1.0 - t))

        ring = []
        for iu in range(n_u):
            th = (iu / n_u) * math.tau
            # Sculpted vertical drapery pleat seed (stronger toward hem, gathered at waist)
            pleat = (0.009 * (1.0 - 0.45 * t)) * (
                0.65 * math.sin(th * 10.0 + 0.3) + 0.35 * math.cos(th * 16.0 - 0.6)
            )
            px = math.cos(th) * (rx + pleat)
            py = cy + math.sin(th) * (ry + pleat * 0.85)
            ring.append(bm_s.verts.new((px, py, z)))
        s_rings.append(ring)

    for iz in range(len(s_rings) - 1):
        for iu in range(n_u):
            inext = (iu + 1) % n_u
            bm_s.faces.new((s_rings[iz][iu], s_rings[iz][inext], s_rings[iz + 1][inext], s_rings[iz + 1][iu]))

    skirt_mesh = bpy.data.meshes.new("Cherub_Skirt_Mesh")
    bm_s.to_mesh(skirt_mesh)
    bm_s.free()
    skirt_obj = bpy.data.objects.new("Cherub_Skirt", skirt_mesh)
    bpy.context.collection.objects.link(skirt_obj)

    # Pin top of skirt cleanly at the waist sash
    pin_vg = skirt_obj.vertex_groups.new(name="Pin")
    for v in skirt_obj.data.vertices:
        if v.co.z >= waist_z - 0.035:
            w = min(1.0, (v.co.z - (waist_z - 0.035)) / 0.045)
            pin_vg.add([v.index], w, "REPLACE")

    # Run Blender Cloth physics simulation over the posed legs
    bpy.context.view_layer.objects.active = body_obj
    col_mod = body_obj.modifiers.new("BodyCollision", "COLLISION")
    body_obj.collision.thickness_outer = 0.008
    body_obj.collision.thickness_inner = 0.015
    body_obj.collision.damping = 0.55

    bpy.context.view_layer.objects.active = skirt_obj
    cloth_mod = skirt_obj.modifiers.new("SkirtCloth", "CLOTH")
    cs = cloth_mod.settings
    cs.quality = 6
    cs.mass = 0.42
    cs.tension_stiffness = 24.0
    cs.compression_stiffness = 24.0
    cs.bending_stiffness = 2.0
    cs.tension_damping = 9.0
    cs.bending_damping = 2.5
    cs.vertex_group_mass = "Pin"
    cs.pin_stiffness = 1.5
    cloth_mod.collision_settings.use_collision = True
    cloth_mod.collision_settings.distance_min = 0.008
    cloth_mod.collision_settings.use_self_collision = False

    scene = bpy.context.scene
    scene.frame_start = 1
    scene.frame_end = 26
    for f in range(1, 27):
        scene.frame_set(f)

    deps = bpy.context.evaluated_depsgraph_get()
    ev_s = skirt_obj.evaluated_get(deps)
    baked_mesh = bpy.data.meshes.new_from_object(ev_s)
    baked_skirt = bpy.data.objects.new("Cherub_Skirt_Baked", baked_mesh)
    bpy.context.collection.objects.link(baked_skirt)

    bpy.data.objects.remove(skirt_obj, do_unlink=True)
    body_obj.modifiers.remove(col_mod)
    scene.frame_set(1)

    sm_s = baked_skirt.modifiers.new("Smooth", "SMOOTH")
    sm_s.factor = 0.35
    sm_s.iterations = 2
    sol_s = baked_skirt.modifiers.new("Solidify", "SOLIDIFY")
    sol_s.thickness = 0.013
    sol_s.offset = 1.0
    apply_all_modifiers(baked_skirt)
    set_smooth(baked_skirt)

    # --- 3. SCULPTED WRAPPED WAIST SASH / BELT ---
    belt_pts = [v.co for v in baked_skirt.data.vertices if abs(v.co.z - waist_z) <= 0.04]
    b_xs = [p.x for p in belt_pts]
    b_ys = [p.y for p in belt_pts]
    b_cy = 0.5 * (min(b_ys) + max(b_ys))
    b_rx = max(abs(min(b_xs)), abs(max(b_xs))) + 0.006
    b_ry = 0.5 * (max(b_ys) - min(b_ys)) + 0.006

    bm_belt = bmesh.new()
    n_bu = 52
    n_bz = 11
    belt_h = 0.072
    belt_z0 = waist_z - belt_h * 0.5
    b_rings = []
    for iz in range(n_bz):
        t = iz / (n_bz - 1)
        z = belt_z0 + t * belt_h
        bulge = math.sin(t * math.pi) * (0.012 + 0.0035 * math.sin(t * math.pi * 6.0))
        ring = []
        for iu in range(n_bu):
            th = (iu / n_bu) * math.tau
            px = math.cos(th) * (b_rx + bulge)
            py = b_cy + math.sin(th) * (b_ry + bulge)
            ring.append(bm_belt.verts.new((px, py, z)))
        b_rings.append(ring)
    for iz in range(n_bz - 1):
        for iu in range(n_bu):
            inext = (iu + 1) % n_bu
            bm_belt.faces.new((b_rings[iz][iu], b_rings[iz][inext], b_rings[iz + 1][inext], b_rings[iz + 1][iu]))
    belt_mesh = bpy.data.meshes.new("Cherub_Belt_Mesh")
    bm_belt.to_mesh(belt_mesh)
    bm_belt.free()
    belt_obj = bpy.data.objects.new("Cherub_Belt", belt_mesh)
    bpy.context.collection.objects.link(belt_obj)
    set_smooth(belt_obj)

    # --- 4. SEAMLESS ONE-PIECE CONCAVE SAME-GOLD FILLET INTO MERCY SEAT (Exod 25:19) ---
    hem_pts = [v.co for v in baked_skirt.data.vertices if v.co.z <= 0.09]
    foot_pts = [v.co for v in body_obj.data.vertices if v.co.z <= 0.07]
    all_base = hem_pts + foot_pts
    h_xs = [p.x for p in all_base]
    h_ys = [p.y for p in all_base]
    h_cy = 0.5 * (min(h_ys) + max(h_ys))
    h_rx = max(abs(min(h_xs)), abs(max(h_xs))) + 0.004
    h_ry = 0.5 * (max(h_ys) - min(h_ys)) + 0.004

    bm_fil = bmesh.new()
    n_fu = 56
    fil_profile = [
        (-0.014, 0.048),
        (0.000,  0.044),
        (0.008,  0.028),
        (0.018,  0.015),
        (0.032,  0.006),
        (0.052,  0.001),
        (0.072, -0.004),
    ]
    f_rings = []
    for z, flare in fil_profile:
        ring = []
        for iu in range(n_fu):
            th = (iu / n_fu) * math.tau
            px = math.cos(th) * (h_rx + flare)
            py = h_cy + math.sin(th) * (h_ry + flare)
            ring.append(bm_fil.verts.new((px, py, z)))
        f_rings.append(ring)
    for iz in range(len(f_rings) - 1):
        for iu in range(n_fu):
            inext = (iu + 1) % n_fu
            bm_fil.faces.new((f_rings[iz][iu], f_rings[iz][inext], f_rings[iz + 1][inext], f_rings[iz + 1][iu]))
    bm_fil.faces.new(list(reversed(f_rings[0])))
    fil_mesh = bpy.data.meshes.new("Cherub_Fillet_Mesh")
    bm_fil.to_mesh(fil_mesh)
    bm_fil.free()
    fil_obj = bpy.data.objects.new("Cherub_Fillet", fil_mesh)
    bpy.context.collection.objects.link(fil_obj)
    set_smooth(fil_obj)

    # Prune interior hidden body faces (legs & covered torso) while keeping head, neck, forearms, hands, and toes!
    bm_b = bmesh.new()
    bm_b.from_mesh(body_obj.data)
    bm_b.faces.ensure_lookup_table()
    del_b = []
    for f in bm_b.faces:
        c = f.calc_center_median()
        if 0.055 < c.z < neck_z - 0.025:
            # Forearms & hands stay inside the long sleeves (nothing bare below the collar).
            del_b.append(f)
    bmesh.ops.delete(bm_b, geom=del_b, context="FACES")
    loose_b = [v for v in bm_b.verts if len(v.link_faces) == 0]
    if loose_b:
        bmesh.ops.delete(bm_b, geom=loose_b, context="VERTS")
    bm_b.to_mesh(body_obj.data)
    bm_b.free()

    # Clean sculpted rolled collar trim around neck base (hides jagged polygon edge)
    bpy.ops.mesh.primitive_torus_add(
        major_segments=36, minor_segments=12,
        major_radius=0.072, minor_radius=0.014,
        location=(0.0, lm["neck_01"].y + 0.008, neck_z + 0.030)
    )
    collar_obj = bpy.context.active_object
    collar_obj.name = "Cherub_Collar"
    collar_obj.rotation_euler = Euler((math.radians(24.0), 0.0, 0.0), "XYZ")
    collar_obj.scale = (1.12, 1.05, 0.85)
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    set_smooth(collar_obj)

    return [upper_obj, collar_obj, baked_skirt, belt_obj, fil_obj]


# ---------------------------------------------------------------------------
# Sculpted 4-Tier Overlapping Eagle-Like Wings (growing from the UPPER BACK!)
# ---------------------------------------------------------------------------

def cubic_bezier(p0, p1, p2, p3, t):
    u = 1.0 - t
    return (u ** 3) * p0 + 3.0 * (u ** 2) * t * p1 + 3.0 * u * (t ** 2) * p2 + (t ** 3) * p3


def cubic_bezier_tangent(p0, p1, p2, p3, t):
    u = 1.0 - t
    return 3.0 * (u ** 2) * (p1 - p0) + 6.0 * u * t * (p2 - p1) + 3.0 * (t ** 2) * (p3 - p2)


def create_sculpted_feather(name, length, width, thickness, camber=0.07, arch=0.05, asym=0.12):
    """Broad, sculpted, overlapping eagle-like hammered-gold feather with rachis ridge & smooth tip."""
    bm = bmesh.new()
    n_len = 10
    rings = []
    for i in range(n_len + 1):
        t = i / n_len
        y = t * length
        if t < 0.12:
            wf = 0.34 + 0.66 * math.sin((t / 0.12) * math.pi * 0.5)
        elif t < 0.78:
            wf = 1.0 - 0.08 * ((t - 0.12) / 0.66)
        else:
            u = (t - 0.78) / 0.22
            wf = 0.92 * math.sqrt(max(0.0, 1.0 - u * u))
        w = max(0.002, width * wf)
        thk = thickness * (1.0 - 0.65 * t)

        z_arch = math.sin(t * math.pi) * arch * length
        x_sweep = (t ** 1.6) * asym * length * 0.30

        wl = w * 0.45
        wr = w * 0.55
        cam = camber * w

        pts = [
            (-wl, -cam * 0.35),
            (-wl * 0.48, thk * 0.55 + cam * 0.35),
            (0.0, thk * 1.12 + cam * 0.50),
            (wr * 0.48, thk * 0.55 + cam * 0.35),
            (wr, -cam * 0.35),
            (wr * 0.48, -thk * 0.30 - cam * 0.10),
            (0.0, -thk * 0.45),
            (-wl * 0.48, -thk * 0.30 - cam * 0.10),
        ]
        ring = [bm.verts.new((lx + x_sweep, y, lz + z_arch)) for lx, lz in pts]
        rings.append(ring)

    n_c = len(rings[0])
    for i in range(n_len):
        for j in range(n_c):
            jn = (j + 1) % n_c
            bm.faces.new((rings[i][j], rings[i][jn], rings[i + 1][jn], rings[i + 1][j]))
    bm.faces.new(list(reversed(rings[0])))
    bm.faces.new(rings[-1])

    mesh = bpy.data.meshes.new(name + "_Mesh")
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    set_smooth(obj)
    return obj


def build_single_wing(side_sign, back_y, sh_z):
    """
    Build one sculpted guardian wing growing cleanly from the UPPER BACK (shoulder blade).
    Targets:
      - Scapular root anchored into upper back (Z ≈ sh_z - 0.03, Y ≈ back_y)
      - Total wingspan: ~54 cm (50-58 cm target)
      - Outer wing chord rises +13..16 deg ABOVE horizontal (+10..+20 deg target, QA N2)
      - Forward tip local Y ≈ 0.798 -> at cherubZ = +/-0.87, opposing tip gap ≈ 6.5 cm (5-8 cm target, QA N3)
      - Strictly inside 114.3 x 68.6 cm mercy seat footprint!
    """
    s = side_sign
    wing_objs = []

    # Inner wing arm: rises strongly (~50 deg) upward & outward from the upper-back shoulder blade
    p0 = Vector((s * 0.075, back_y + 0.025, sh_z - 0.035))  # Embedded cleanly into upper back
    p1 = Vector((s * 0.230, back_y - 0.040, sh_z + 0.120))  # Rises modestly off the shoulder blade
    p2 = Vector((s * 0.470, back_y + 0.160, sh_z + 0.250))  # Sweeps outward and forward
    p3 = Vector((s * 0.500, 0.360,          sh_z + 0.300))  # Wrist bend, already forward

    # Outer wing arm (manus): sweeps FORWARD & INWARD while RISING at +15 deg above horizontal!
    # dz/dy = (0.600 - 0.495) / (0.650 - 0.300) = 0.105 / 0.350 = 0.30 -> +16.7 deg!
    q0 = p3
    q1 = Vector((s * 0.455, 0.500, sh_z + 0.330))
    q2 = Vector((s * 0.360, 0.600, sh_z + 0.390))
    q3 = Vector((s * 0.250, 0.700, sh_z + 0.500))

    def sample_arm(u):
        if u <= 0.55:
            t = u / 0.55
            pos = cubic_bezier(p0, p1, p2, p3, t)
            tan = cubic_bezier_tangent(p0, p1, p2, p3, t).normalized()
        else:
            t = (u - 0.55) / 0.45
            pos = cubic_bezier(q0, q1, q2, q3, t)
            tan = cubic_bezier_tangent(q0, q1, q2, q3, t).normalized()
        return pos, tan

    # Slim sculpted leading-edge wing bone (tucked cleanly inside the shingled coverts!)
    bm_arm = bmesh.new()
    n_arm = 28
    n_seg = 14
    arm_rings = []
    for i in range(n_arm + 1):
        u = i / n_arm
        pos, tan = sample_arm(u)
        up_ref = Vector((0.0, 0.0, 1.0))
        side_v = tan.cross(up_ref)
        if side_v.length < 1e-4:
            side_v = Vector((s, 0.0, 0.0))
        side_v.normalize()
        up_v = side_v.cross(tan).normalized()

        if u < 0.14:
            rx = 0.044 - 0.012 * (u / 0.14)
            rz = 0.056 - 0.014 * (u / 0.14)
        else:
            t_taper = (u - 0.14) / 0.86
            rx = 0.032 * (1.0 - 0.72 * t_taper)
            rz = 0.042 * (1.0 - 0.72 * t_taper)

        ring = [
            bm_arm.verts.new(pos + side_v * (math.cos(j / n_seg * math.tau) * rx) + up_v * (math.sin(j / n_seg * math.tau) * rz))
            for j in range(n_seg)
        ]
        arm_rings.append(ring)

    for i in range(n_arm):
        for j in range(n_seg):
            jn = (j + 1) % n_seg
            bm_arm.faces.new((arm_rings[i][j], arm_rings[i][jn], arm_rings[i + 1][jn], arm_rings[i + 1][j]))
    bm_arm.faces.new(list(reversed(arm_rings[0])))
    bm_arm.faces.new(arm_rings[-1])

    arm_mesh = bpy.data.meshes.new(f"WingArm_{'R' if s > 0 else 'L'}_Mesh")
    bm_arm.to_mesh(arm_mesh)
    bm_arm.free()
    arm_obj = bpy.data.objects.new(f"WingArm_{'R' if s > 0 else 'L'}", arm_mesh)
    bpy.context.collection.objects.link(arm_obj)
    set_smooth(arm_obj)
    wing_objs.append(arm_obj)

    def place_feather(fname, root_pos, dir_vec, normal_hint, length, width, thickness, camber=0.07, arch=0.04):
        f_obj = create_sculpted_feather(fname, length, width, thickness, camber=camber, arch=arch, asym=s * 0.12)
        y_ax = dir_vec.normalized()
        z_ax = normal_hint - y_ax * normal_hint.dot(y_ax)
        if z_ax.length < 1e-4:
            z_ax = Vector((0.0, 0.0, 1.0))
        z_ax.normalize()
        x_ax = y_ax.cross(z_ax).normalized()
        z_ax = x_ax.cross(y_ax).normalized()

        mat = Matrix((
            (x_ax.x, y_ax.x, z_ax.x, root_pos.x),
            (x_ax.y, y_ax.y, z_ax.y, root_pos.y),
            (x_ax.z, y_ax.z, z_ax.z, root_pos.z),
            (0.0,    0.0,    0.0,    1.0),
        ))
        f_obj.matrix_world = mat
        bpy.ops.object.select_all(action="DESELECT")
        f_obj.select_set(True)
        bpy.context.view_layer.objects.active = f_obj
        bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
        wing_objs.append(f_obj)

    # --- TIER 1: 12 Lush Primary Flight Feathers (broad, overlapping, rising +15..18 deg!) ---
    n_prim = 12
    for i in range(n_prim):
        f = i / (n_prim - 1)
        u = 0.54 + 0.46 * f
        root, _tan = sample_arm(u)
        dir_y = 0.92 + 0.10 * f
        dir_x = s * (0.30 * (1.0 - f) - 0.32 * f)
        dir_z = 0.32 + 0.05 * f  # modest rise so the outer chord stays within +10..20 deg
        f_dir = Vector((dir_x, dir_y, dir_z)).normalized()

        max_len = 0.34 - 0.14 * (f ** 1.3)
        if f_dir.y > 0.01:
            max_len = min(max_len, max(0.11, (0.730 - root.y) / f_dir.y))
        if abs(f_dir.x) > 0.01 and (root.x * f_dir.x) > 0:
            max_len = min(max_len, max(0.11, (0.560 - abs(root.x)) / abs(f_dir.x)))

        width = 0.130 - 0.026 * f
        thick = 0.016 - 0.004 * f
        n_hint = Vector((s * 0.25, -0.08, 0.96)).normalized()
        root_shingled = root + n_hint * (-0.004 * i)
        place_feather(f"Prim_{'R' if s>0 else 'L'}_{i}", root_shingled, f_dir, n_hint, max_len, width, thick, camber=0.07, arch=0.03)

    # --- TIER 2: 14 Broad Secondary Flight Feathers (rich golden plumage down-and-back) ---
    n_sec = 14
    for i in range(n_sec):
        f = i / (n_sec - 1)
        u = 0.08 + 0.48 * f
        root, _tan = sample_arm(u)
        dir_x = s * (0.18 + 0.22 * f)
        dir_y = -0.58 + 0.72 * (f ** 1.2)
        dir_z = -0.74 + 0.92 * (f ** 1.15)
        f_dir = Vector((dir_x, dir_y, dir_z)).normalized()

        length = 0.32 + 0.13 * math.sin(f * math.pi * 0.85)
        if abs(f_dir.x) > 0.01 and (root.x * f_dir.x) > 0:
            length = min(length, max(0.15, (0.560 - abs(root.x)) / abs(f_dir.x)))
        if f_dir.y < -0.01:
            length = min(length, max(0.14, (root.y - (-0.32)) / (-f_dir.y)))

        n_hint = Vector((s * 0.75, -0.30, 0.58)).normalized()
        root_shingled = root + n_hint * (-0.0035 * i)
        place_feather(f"Sec_{'R' if s>0 else 'L'}_{i}", root_shingled, f_dir, n_hint, length, 0.132, 0.017, camber=0.08, arch=0.045)

    # --- TIER 3: 16 Greater Coverts (shingled tightly over wing arm & feather bases) ---
    n_gc = 16
    for i in range(n_gc):
        f = i / (n_gc - 1)
        u = 0.06 + 0.86 * f
        root, _tan = sample_arm(u)
        if f < 0.55:
            tf = f / 0.55
            f_dir = Vector((s * (0.22 + 0.20 * tf), -0.52 + 0.76 * tf, -0.60 + 0.85 * tf)).normalized()
            length = 0.22 + 0.05 * math.sin(tf * math.pi)
        else:
            tf = (f - 0.55) / 0.45
            f_dir = Vector((s * (0.28 * (1.0 - tf) - 0.24 * tf), 0.78 + 0.18 * tf, 0.30 + 0.04 * tf)).normalized()
            length = 0.21 - 0.08 * tf
            if f_dir.y > 0.01:
                length = min(length, max(0.08, (0.76 - root.y) / f_dir.y))
        if abs(f_dir.x) > 0.01 and (root.x * f_dir.x) > 0:
            length = min(length, max(0.08, (0.555 - abs(root.x)) / abs(f_dir.x)))
        if f_dir.y < -0.01:
            length = min(length, max(0.09, (root.y - (-0.31)) / (-f_dir.y)))

        n_hint = Vector((s * 0.62, -0.18, 0.76)).normalized()
        root_out = root + n_hint * (0.016 - 0.0015 * i)
        place_feather(f"GCov_{'R' if s>0 else 'L'}_{i}", root_out, f_dir, n_hint, length, 0.118, 0.015, camber=0.09, arch=0.035)

    # --- TIER 4: 18 Median & Lesser Coverts (dense plumage wrapping leading edge & scapular root) ---
    n_mc = 18
    for i in range(n_mc):
        f = i / (n_mc - 1)
        u = 0.02 + 0.76 * f
        root, _tan = sample_arm(u)
        if f < 0.60:
            tf = f / 0.60
            f_dir = Vector((s * (0.24 + 0.18 * tf), -0.46 + 0.68 * tf, -0.44 + 0.72 * tf)).normalized()
            length = 0.155 + 0.035 * math.sin(tf * math.pi)
        else:
            tf = (f - 0.60) / 0.40
            f_dir = Vector((s * (0.25 * (1.0 - tf) - 0.16 * tf), 0.76 + 0.18 * tf, 0.28)).normalized()
            length = 0.145 - 0.04 * tf
        if f_dir.y < -0.01:
            length = min(length, max(0.08, (root.y - (-0.30)) / (-f_dir.y)))

        n_hint = Vector((s * 0.65, -0.16, 0.74)).normalized()
        root_out = root + n_hint * (0.028 - 0.0012 * i)
        place_feather(f"MCov_{'R' if s>0 else 'L'}_{i}", root_out, f_dir, n_hint, length, 0.102, 0.014, camber=0.10, arch=0.03)

    return wing_objs


def build_cherub_wings(body_obj, lm):
    sh_z = lm["upperarm_l"].z
    back_pts = [v.co.y for v in body_obj.data.vertices if abs(v.co.z - (sh_z - 0.03)) <= 0.05 and abs(v.co.x) <= 0.12]
    back_y = min(back_pts) if back_pts else -0.04
    print(f"[wings] upper-back scapular root Y={back_y:.4f}, Z={sh_z - 0.035:.4f}")

    objs = build_single_wing(1.0, back_y, sh_z) + build_single_wing(-1.0, back_y, sh_z)
    wings = join_objects(objs, "Cherub_Wings")
    set_smooth(wings)
    return wings


def compute_vertex_ao(obj, occluders, samples=16, max_dist=0.35):
    """Bake sculptural ray-traced ambient occlusion into vertex color attribute 'Col'."""
    deps = bpy.context.evaluated_depsgraph_get()
    bvhs = [BVHTree.FromObject(occ, deps) for occ in occluders]

    golden = math.pi * (3.0 - math.sqrt(5.0))
    hemi_dirs = []
    for i in range(samples):
        z = (i + 0.5) / samples
        r = math.sqrt(max(0.0, 1.0 - z * z))
        th = golden * i
        hemi_dirs.append((r * math.cos(th), r * math.sin(th), z))

    mesh = obj.data
    if "Col" in mesh.color_attributes:
        mesh.color_attributes.remove(mesh.color_attributes["Col"])
    ca = mesh.color_attributes.new(name="Col", type="BYTE_COLOR", domain="CORNER")

    vert_ao = [1.0] * len(mesh.vertices)
    for idx, v in enumerate(mesh.vertices):
        n = v.normal.normalized()
        up = Vector((0.0, 0.0, 1.0)) if abs(n.z) < 0.9 else Vector((1.0, 0.0, 0.0))
        t1 = n.cross(up).normalized()
        t2 = n.cross(t1).normalized()
        origin = v.co + n * 0.0025

        hits = 0.0
        for dx, dy, dz in hemi_dirs:
            ray_dir = (t1 * dx + t2 * dy + n * dz).normalized()
            best_d = max_dist
            hit_any = False
            for bvh in bvhs:
                loc, _hn, _fi, dist = bvh.ray_cast(origin, ray_dir, best_d)
                if loc is not None and dist < best_d:
                    best_d = dist
                    hit_any = True
            if hit_any:
                hits += 1.0 - (best_d / max_dist) * 0.55

        occ_ratio = hits / samples
        ao = max(0.46, min(1.0, 1.0 - 0.58 * occ_ratio))
        vert_ao[idx] = ao

    for poly in mesh.polygons:
        for li in poly.loop_indices:
            vi = mesh.loops[li].vertex_index
            ao = vert_ao[vi]
            ca.data[li].color = (ao, ao * (0.94 + 0.06 * ao), ao * (0.84 + 0.16 * ao), 1.0)


def generate_uvs(obj):
    mesh = obj.data
    if not mesh.uv_layers:
        mesh.uv_layers.new(name="UVMap")
    uv_layer = mesh.uv_layers.active.data
    scale = 2.4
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
    cur_tris = sum(max(1, len(p.vertices) - 2) for p in obj.data.polygons)
    if cur_tris <= target_tris:
        return
    ratio = max(0.08, min(1.0, target_tris / cur_tris))
    mod = obj.modifiers.new("Decimate", "DECIMATE")
    mod.decimate_type = "COLLAPSE"
    mod.ratio = ratio
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.modifier_apply(modifier=mod.name)
    set_smooth(obj)


def measure_cherub(body_obj, wings_obj, lm):
    b_vs = [v.co for v in body_obj.data.vertices]
    w_vs = [v.co for v in wings_obj.data.vertices]
    all_vs = b_vs + w_vs

    body_h_cm = (max(p.z for p in b_vs) - max(0.0, min(p.z for p in b_vs))) * CUBIT_CM
    sh_z = lm["upperarm_l"].z
    sh_xs = [p.x for p in b_vs if abs(p.z - sh_z) <= 0.045]
    sh_w_cm = (max(sh_xs) - min(sh_xs)) * CUBIT_CM if sh_xs else 0.0

    w_span_cm = (max(p.x for p in w_vs) - min(p.x for p in w_vs)) * CUBIT_CM
    w_max_y = max(p.y for p in w_vs)
    w_min_y = min(p.y for p in w_vs)
    w_max_z_cm = max(p.z for p in w_vs) * CUBIT_CM
    tip_gap_cm = 2.0 * (CHERUB_Z_PLACEMENT - w_max_y) * CUBIT_CM

    crest_pts = [p for p in w_vs if 0.28 <= p.y <= 0.36 and abs(p.x) > 0.35]
    tip_pts = [p for p in w_vs if p.y >= w_max_y - 0.04]
    if crest_pts and tip_pts:
        cz = max(p.z for p in crest_pts)
        cy = sum(p.y for p in crest_pts) / len(crest_pts)
        tz = max(p.z for p in tip_pts)
        ty = max(p.y for p in tip_pts)
        outer_deg = math.degrees(math.atan2(tz - cz, max(1e-4, ty - cy)))
    else:
        outer_deg = 0.0

    max_abs_x = max(abs(p.x) for p in all_vs)
    back_world_z = CHERUB_Z_PLACEMENT - w_min_y
    inside_footprint = (max_abs_x <= 0.75) and (back_world_z <= 1.25) and (w_max_y < CHERUB_Z_PLACEMENT)

    b_tris = sum(max(1, len(p.vertices) - 2) for p in body_obj.data.polygons)
    w_tris = sum(max(1, len(p.vertices) - 2) for p in wings_obj.data.polygons)

    print("========================================")
    print(f"Figure height:       {body_h_cm:.2f} cm  (target ~60 cm)")
    print(f"Draped shoulder W:   {sh_w_cm:.2f} cm  (target 19-21 cm)")
    print(f"Wing span:           {w_span_cm:.2f} cm  (target 50-58 cm)")
    print(f"Wing peak height:    {w_max_z_cm:.2f} cm")
    print(f"Forward tip local Y: {w_max_y:.4f} cubits")
    print(f"Opposing tip gap:    {tip_gap_cm:.2f} cm  (target 5-8 cm, cherubZ={CHERUB_Z_PLACEMENT})")
    print(f"Outer wing angle:    {outer_deg:+.1f} deg (target +10..+20 deg above horizontal)")
    print(f"Inside 114x69 lid:   {inside_footprint} (max|X|={max_abs_x*CUBIT_CM:.1f} cm, backEdge={back_world_z*CUBIT_CM:.1f} cm / 57.15 cm)")
    print(f"Tris (Body + Wings): {b_tris} + {w_tris} = {b_tris + w_tris}")
    print("========================================")


def export_lod(body_src, wings_src, body_tris, wings_tris, out_path):
    bpy.ops.object.select_all(action="DESELECT")

    def dup(src, new_name):
        m = src.data.copy()
        o = bpy.data.objects.new(new_name, m)
        bpy.context.collection.objects.link(o)
        o.matrix_world = src.matrix_world.copy()
        return o

    b = dup(body_src, "Cherub_Body")
    w = dup(wings_src, "Cherub_Wings")

    decimate_to_tris(b, body_tris)
    decimate_to_tris(w, wings_tris)

    generate_uvs(b)
    generate_uvs(w)
    compute_vertex_ao(b, [b, w], samples=16, max_dist=0.32)
    compute_vertex_ao(w, [b, w], samples=16, max_dist=0.35)

    bt = sum(max(1, len(p.vertices) - 2) for p in b.data.polygons)
    wt = sum(max(1, len(p.vertices) - 2) for p in w.data.polygons)
    print(f"[export] {os.path.basename(out_path)}: Body={bt} tris, Wings={wt} tris, Total={bt+wt} tris")

    bpy.ops.object.select_all(action="DESELECT")
    b.select_set(True)
    w.select_set(True)
    bpy.context.view_layer.objects.active = b

    os.makedirs(os.path.dirname(out_path), exist_ok=True)
    bpy.ops.export_scene.gltf(
        filepath=out_path,
        export_format="GLB",
        use_selection=True,
        export_yup=True,
        export_normals=True,
        export_texcoords=True,
        export_vertex_color="ACTIVE",
        export_materials="NONE",
        export_apply=True,
    )
    sz_kb = os.path.getsize(out_path) / 1024.0
    print(f"[export] wrote {out_path} ({sz_kb:.1f} KB)")

    bpy.data.objects.remove(b, do_unlink=True)
    bpy.data.objects.remove(w, do_unlink=True)


def render_cycles_tests(body_src, wings_src, out_dir):
    os.makedirs(out_dir, exist_ok=True)

    mat = bpy.data.materials.new("HammeredGoldCycles")
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out_n = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Metallic"].default_value = 1.0
    bsdf.inputs["Roughness"].default_value = 0.24

    attr = nt.nodes.new("ShaderNodeAttribute")
    attr.attribute_name = "Col"
    mix_c = nt.nodes.new("ShaderNodeMix")
    mix_c.data_type = "RGBA"
    mix_c.blend_type = "MULTIPLY"
    mix_c.inputs["Factor"].default_value = 0.9
    mix_c.inputs[6].default_value = (0.95, 0.74, 0.28, 1.0)
    nt.links.new(attr.outputs["Color"], mix_c.inputs[7])
    nt.links.new(mix_c.outputs[2], bsdf.inputs["Base Color"])

    vor = nt.nodes.new("ShaderNodeTexVoronoi")
    vor.inputs["Scale"].default_value = 65.0
    bump = nt.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.14
    bump.inputs["Distance"].default_value = 0.004
    nt.links.new(vor.outputs["Distance"], bump.inputs["Height"])
    nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
    nt.links.new(bsdf.outputs["BSDF"], out_n.inputs["Surface"])

    ms_mat = bpy.data.materials.new("SmoothGoldCycles")
    ms_mat.use_nodes = True
    ms_bsdf = ms_mat.node_tree.nodes["Principled BSDF"]
    ms_bsdf.inputs["Base Color"].default_value = (0.94, 0.73, 0.27, 1.0)
    ms_bsdf.inputs["Metallic"].default_value = 1.0
    ms_bsdf.inputs["Roughness"].default_value = 0.19

    compute_vertex_ao(body_src, [body_src, wings_src], samples=12, max_dist=0.32)
    compute_vertex_ao(wings_src, [body_src, wings_src], samples=12, max_dist=0.35)

    render_objs = []
    for sy in (-1.0, 1.0):
        for src in (body_src, wings_src):
            o = bpy.data.objects.new(src.name + f"_r_{sy}", src.data.copy())
            bpy.context.collection.objects.link(o)
            o.location = (0.0, sy * CHERUB_Z_PLACEMENT, 0.0)
            o.rotation_euler = (0.0, 0.0, 0.0 if sy < 0 else math.pi)
            o.data.materials.append(mat)
            render_objs.append(o)

    body_src.hide_render = True
    wings_src.hide_render = True

    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(0.0, 0.0, -0.045))
    ms = bpy.context.active_object
    ms.scale = (1.5, 2.5, 0.09)
    ms.data.materials.append(ms_mat)
    render_objs.append(ms)

    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = 24
    scene.cycles.use_denoising = False
    scene.render.resolution_x = 960
    scene.render.resolution_y = 640
    scene.view_settings.view_transform = "AgX"

    world = bpy.data.worlds.new("StudioWorld")
    scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes["Background"]
    bg.inputs["Color"].default_value = (0.025, 0.022, 0.028, 1.0)
    bg.inputs["Strength"].default_value = 0.6

    def add_light(name, loc, energy, size, color=(1.0, 0.92, 0.78)):
        ld = bpy.data.lights.new(name, type="AREA")
        ld.energy = energy
        ld.size = size
        ld.color = color
        lo = bpy.data.objects.new(name, ld)
        bpy.context.collection.objects.link(lo)
        lo.location = loc
        direction = Vector((0.0, 0.0, 0.95)) - Vector(loc)
        lo.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
        render_objs.append(lo)

    add_light("Key", (2.8, -1.6, 2.4), 160.0, 1.6, (1.0, 0.90, 0.74))
    add_light("Rim", (-2.6, 1.8, 2.6), 140.0, 1.4, (1.0, 0.85, 0.62))
    add_light("CenterGlow", (0.0, 0.0, 1.15), 45.0, 0.6, (1.0, 0.86, 0.56))
    add_light("Fill", (2.2, 2.0, 0.9), 40.0, 2.2, (0.72, 0.78, 0.92))

    cam_d = bpy.data.cameras.new("Cam")
    cam_d.lens = 50.0
    cam = bpy.data.objects.new("Cam", cam_d)
    bpy.context.collection.objects.link(cam)
    scene.camera = cam
    render_objs.append(cam)

    views = [
        ("cycles-01-three-quarter.png", (2.95, -2.15, 1.50), (0.0, 0.0, 0.82)),
        ("cycles-02-side-profile.png",  (3.60, 0.0,   0.98), (0.0, 0.0, 0.88)),
        ("cycles-03-top-canopy.png",    (0.01, -0.05, 4.20), (0.0, 0.0, 0.85)),
        ("cycles-04-closeup-face.png",  (0.68, -0.15, 1.24), (0.0, -0.78, 1.08)),
    ]
    for fname, loc, target in views:
        cam.location = loc
        direction = Vector(target) - Vector(loc)
        cam.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
        scene.render.filepath = os.path.join(out_dir, fname)
        bpy.ops.render.render(write_still=True)
        print(f"[cycles] rendered {scene.render.filepath}")

    for o in render_objs:
        bpy.data.objects.remove(o, do_unlink=True)
    body_src.hide_render = False
    wings_src.hide_render = False


def main():
    render_dir = None
    if "--render-cycles" in sys.argv:
        idx = sys.argv.index("--render-cycles")
        if idx + 1 < len(sys.argv):
            render_dir = sys.argv[idx + 1]

    clear_scene()

    body, lm = create_mpfb_guardian()
    head_parts = add_sculpted_eyes_and_hair(body, lm)
    head_parts = head_parts + build_sculpted_curls(head_parts[0], lm)
    garment_parts = build_garment_and_fillet(body, lm)
    full_body = join_objects([body] + head_parts + garment_parts, "Cherub_Body_Master")
    set_smooth(full_body)

    wings = build_cherub_wings(full_body, lm)

    measure_cherub(full_body, wings, lm)

    export_lod(full_body, wings, body_tris=15000, wings_tris=13000, out_path=os.path.join(OUT_DIR, "cherub-high.glb"))
    export_lod(full_body, wings, body_tris=5600,  wings_tris=4600,  out_path=os.path.join(OUT_DIR, "cherub-low.glb"))

    if render_dir:
        render_cycles_tests(full_body, wings, render_dir)


if __name__ == "__main__":
    main()
