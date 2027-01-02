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
REPO_ROOT = os.path.dirname(SCRIPT_DIR)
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


def reshape_anatomical_hands(obj, lm, neutral):
    """Restore the anatomical MPFB hands before the old thickening and finger
    displacements, then pose flat, strong hands at attention."""
    mesh = obj.data
    groups = {g.name: g.index for g in obj.vertex_groups}

    def ss(a, b, x):
        t = max(0.0, min(1.0, (x-a)/(b-a)))
        return t*t*(3.0-2.0*t)

    def weights(names):
        ids = {groups[n] for n in names if n in groups}
        return [min(1.0, sum(g.weight for g in v.groups if g.group in ids)) for v in mesh.vertices]

    def centroid(pts, ws, threshold=0.35):
        ids = [i for i,w in enumerate(ws) if w > threshold]
        total = sum(ws[i] for i in ids)
        return sum((pts[i]*ws[i] for i in ids), Vector()) / total

    def section_center(pts, arm, origin, axis, length, t):
        hits = []
        for e in mesh.edges:
            i,j = e.vertices
            if arm[i] < .5 or arm[j] < .5:
                continue
            a,b = pts[i],pts[j]
            da=(a-origin).dot(axis)/length-t
            db=(b-origin).dot(axis)/length-t
            if da*db <= 0 and abs(da-db)>1e-9:
                hits.append(a.lerp(b,da/(da-db)))
        # Bounding-box center is less sensitive to uneven edge density.
        return Vector([(min(p[k] for p in hits)+max(p[k] for p in hits))*.5 for k in range(3)])

    def frame(along, across):
        y=along.normalized()
        x=(across-y*across.dot(y)).normalized()
        z=x.cross(y).normalized()
        return Matrix((x,y,z)).transposed()

    current=[v.co.copy() for v in mesh.vertices]
    result=[p.copy() for p in current]
    masks=[0.0]*len(current)

    for side, outward_sign in (("l",-1.0),("r",1.0)):
        fingers=("index","middle","ring","pinky")
        fw={f:[weights([f"{f}_0{j}_{side}"]) for j in (1,2,3)] for f in fingers+("thumb",)}
        whole={f:[min(1.0,sum(fw[f][j][i] for j in range(3))) for i in range(len(current))] for f in fw}
        hand=weights([f"hand_{side}"]+[f"{f}_0{j}_{side}" for f in fw for j in (1,2,3)])
        arm=weights([f"upperarm_{side}",f"lowerarm_{side}",f"hand_{side}"]+[f"{f}_0{j}_{side}" for f in fw for j in (1,2,3)])
        sh,el=lm[f"upperarm_{side}"],lm[f"lowerarm_{side}"]
        axis=(el-sh).normalized()
        length=(el-sh).length
        pts=[p.copy() for p in neutral]

        src_wrist=section_center(pts,arm,sh,axis,length,1.95)
        dst_wrist=section_center(current,arm,sh,axis,length,1.95)
        dst_upper=section_center(current,arm,sh,axis,length,1.65)

        base={f:centroid(pts,fw[f][0]) for f in fw}
        mid={f:centroid(pts,fw[f][1]) for f in fw}
        tip={f:centroid(pts,fw[f][2]) for f in fw}

        along=(base["middle"]-src_wrist).normalized()
        across=(base["index"]-base["pinky"]).normalized()
        across=(across-along*across.dot(along)).normalized()
        outward=Vector((outward_sign,0,0))
        normal=along.cross(across).normalized()
        if normal.dot(outward)<0:
            normal=-normal

        # Locate each knuckle just behind the first phalanx.
        pivots={}
        for f in fingers:
            direction=(mid[f]-base[f]).normalized()
            pivots[f]=base[f]-direction*(mid[f]-base[f]).length*.48

        # Remap each finger along a smooth centerline. The displacement starts
        # gradually in the palm, so knuckles and fingers remain connected.
        def local(p):
            r=p-src_wrist
            return Vector((r.dot(across),r.dot(along),r.dot(normal)))

        def world(v):
            return src_wrist+across*v.x+along*v.y+normal*v.z

        palm_len=local(base["middle"]).y
        knuckle_center=sum((pivots[f] for f in fingers),Vector())/4.0
        center_lat=local(knuckle_center).x
        center_n=local(knuckle_center).z

        lines={}
        for f in fingers:
            lines[f]=[local(pivots[f]),local(base[f]),local(mid[f]),local(tip[f])]

        def center_at(line,y):
            k=0
            while k<len(line)-2 and y>line[k+1].y:
                k+=1
            p0,p1=line[k],line[k+1]
            u=(y-p0.y)/(p1.y-p0.y)
            return p0.lerp(p1,u)

        spacing={"index":.0190,"middle":.0062,"ring":-.0064,"pinky":-.0182}
        shaped=[]
        for i,p in enumerate(pts):
            v=local(p)
            # Smoothly gather the palm toward the knuckles.
            gather=.29*ss(.05,.85,v.y/palm_len)
            palm_v=v.copy()
            palm_v.x=v.x+(center_lat-v.x)*gather

            fw_sum=0.0
            finger_delta=Vector()
            for f in fingers:
                w=whole[f][i]
                if w<=0:
                    continue
                cc=center_at(lines[f],v.y)
                root=lines[f][0]
                # Finger centers run parallel, with a very slight inward curve.
                dist=max(0.0,v.y-root.y)
                target=Vector((
                    center_lat+spacing[f]*(1.0-.8*dist),
                    v.y,
                    center_n+(root.z-center_n)*.35-.045*dist
                ))
                delta=v-cc
                thick=1.25
                fv=Vector((target.x+delta.x*thick, target.y,
                           target.z+delta.z*(1+(thick-1)*.55)))
                finger_delta+=(fv-palm_v)*w
                fw_sum+=w

            tw=whole["thumb"][i]
            denom=max(1.0,fw_sum+tw)
            out=palm_v+finger_delta/denom

            if tw>0:
                # Keep the thumb's natural proportions and rotate it toward the
                # index finger, ending beside the index knuckle.
                pivot=base["thumb"]-(mid["thumb"]-base["thumb"])*1.1
                src_dir=(tip["thumb"]-pivot).normalized()
                target=world(Vector((
                    center_lat+spacing["index"]+.012,
                    lines["index"][1].y+.024,
                    center_n-.006
                )))
                desired=(target-pivot).normalized()
                q=src_dir.rotation_difference(desired)
                rel=p-pivot
                d=rel.dot(src_dir)
                radial=rel-src_dir*d
                moved=pivot+q@(src_dir*d+radial*1.13)
                out+=(local(moved)-palm_v)*(tw/denom)
            shaped.append(world(out))

        # Orient the whole hand along the visible forearm, palm facing the thigh.
        fore=(dst_wrist-dst_upper).normalized()
        target_along=fore.copy()
        src_frame=frame(along,across)
        dst_frame=frame(target_along,Vector((0,1,0)))
        rotation=dst_frame@src_frame.transposed()

        placed=[]
        for i,p in enumerate(shaped):
            rel=p-src_wrist
            x=rel.dot(across)
            y=rel.dot(along)
            z=rel.dot(normal)
            scale=1.08
            grow=ss(-.025,.035,y)
            sx=1.18+((scale*1.02)-1.18)*grow
            sz=1.30+((scale*1.15)-1.30)*grow
            q=across*(x*sx)+along*(y*(scale if y>0 else 1.0))+normal*(z*sz)

            # Subtle raised knuckles on the back of the hand.
            if z>0:
                for f in fingers:
                    kp=pivots[f]-src_wrist
                    dx=x-kp.dot(across)
                    dy=y-kp.dot(along)
                    k=math.exp(-.5*((dx/.0065)**2+(dy/.0075)**2))
                    q+=normal*(.0010*k*ss(0,.008,z))
            placed.append(dst_wrist+rotation@q)

        # Blend only across the lower forearm and wrist.
        for i in range(len(pts)):
            if arm[i]<=.001:
                continue
            t=(pts[i]-sh).dot(axis)/length
            blend=ss(1.65,2.02,t)
            blend*=ss(.15,.8,arm[i])
            if blend>0:
                result[i]=current[i].lerp(placed[i],blend)
                masks[i]=max(masks[i],blend)

        print(f"[003i] {side}: anatomical hand restored; flat fingers together, thumb forward")

    return result,masks

def create_mpfb_guardian():
    """Create broad-shouldered, stern, ageless adult guardian via MPFB2 + game_engine armature."""
    macro = TargetService.get_default_macro_info_dict()
    macro["gender"] = 1.0          # Masculine-leaning
    macro["age"] = 0.52            # Ageless mature adult (~30-32 yrs, NOT elderly)
    macro["muscle"] = 0.85         # Broad, powerful build
    macro["weight"] = 0.50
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
        # Strong, grave guardian brow
        ("eyebrows/eyebrows-angle-down.target.gz", 0.88),
        ("eyebrows/eyebrows-trans-down.target.gz", 0.78),
        ("eyebrows/eyebrows-trans-forward.target.gz", 0.82),
        # Downcast, deeply-set solemn eyes
        ("eyes/l-eye-eyefold-down.target.gz", 0.72),
        ("eyes/r-eye-eyefold-down.target.gz", 0.72),
        ("eyes/l-eye-height1-decr.target.gz", 0.32),
        ("eyes/r-eye-height1-decr.target.gz", 0.32),
        ("eyes/l-eye-height2-decr.target.gz", 0.32),
        ("eyes/r-eye-height2-decr.target.gz", 0.32),
        ("eyes/l-eye-push1-in.target.gz", 0.28),
        ("eyes/r-eye-push1-in.target.gz", 0.28),
        # Strong, noble straight nose bridge & relief
        ("nose/nose-greek-incr.target.gz", 0.68),
        ("nose/nose-scale-depth-incr.target.gz", 0.48),
        ("nose/nose-volume-incr.target.gz", 0.36),
        ("nose/nose-width2-incr.target.gz", 0.24),
        # Firm, closed sculpted mouth
        ("mouth/mouth-angles-down.target.gz", 0.42),
        ("mouth/mouth-upperlip-volume-incr.target.gz", 0.48),
        ("mouth/mouth-lowerlip-volume-incr.target.gz", 0.48),
        ("mouth/mouth-scale-horiz-incr.target.gz", 0.22),
        # Strong cheekbones & square jawline (sculptural bronze/gold planes)
        ("cheek/l-cheek-bones-incr.target.gz", 0.58),
        ("cheek/r-cheek-bones-incr.target.gz", 0.58),
        ("chin/chin-width-incr.target.gz", 0.62),
        ("chin/chin-prominent-incr.target.gz", 0.58),
        ("chin/chin-bones-incr.target.gz", 0.62),
        ("head/head-square.target.gz", 0.46),
        # Broad guardian torso
        ("torso/measure-shoulder-dist-incr.target.gz", 0.30),
        ("torso/torso-muscle-pectoral-incr.target.gz", 0.45),
        ("torso/torso-muscle-dorsi-incr.target.gz", 0.45),
        # Muscular guardian arms (003e): deltoids, biceps/triceps and forearms only;
        # torso, shoulders-width macro and overall proportions unchanged
        ("arms/l-upperarm-shoulder-muscle-incr.target.gz", 0.85),
        ("arms/r-upperarm-shoulder-muscle-incr.target.gz", 0.85),
        ("arms/l-upperarm-muscle-incr.target.gz", 0.90),
        ("arms/r-upperarm-muscle-incr.target.gz", 0.90),
        ("arms/l-lowerarm-muscle-incr.target.gz", 0.80),
        ("arms/r-lowerarm-muscle-incr.target.gz", 0.80),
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

    # Military attention (003e): upper arms close to the torso, elbows nearly straight,
    # forearms continuing straight down, hands hanging at the outer thighs with palms
    # facing the body. Upper-arm angles are unchanged from 003d.
    rot_bone_world("clavicle_l", ry_deg=5.0)
    rot_bone_world("clavicle_r", ry_deg=-5.0)
    rot_bone_world("upperarm_l", rx_deg=-4.0,  ry_deg=30.0, rz_deg=-4.0)
    rot_bone_world("upperarm_r", rx_deg=-4.0,  ry_deg=-30.0, rz_deg=4.0)

    def aim_bone(name, direction, palm_normal=None):
        """Point a pose bone along `direction`; optionally roll it so its local +Z
        (the palm side of the hand) faces `palm_normal`."""
        pb = rig.pose.bones[name]
        bpy.context.view_layer.update()
        head = pb.head.copy()
        y_ax = Vector(direction).normalized()
        cur = pb.matrix.to_3x3()
        if palm_normal is None:
            swing = (cur @ Vector((0.0, 1.0, 0.0))).normalized().rotation_difference(y_ax)
            rot = swing.to_matrix() @ cur
        else:
            z_ax = Vector(palm_normal)
            z_ax = (z_ax - y_ax * z_ax.dot(y_ax)).normalized()
            x_ax = y_ax.cross(z_ax)
            if x_ax.cross(y_ax).dot(z_ax) < 0.0:
                x_ax = -x_ax
            rot = Matrix((x_ax, y_ax, z_ax)).transposed()
        m = rot.to_4x4()
        m.translation = head
        pb.matrix = m
        bpy.context.view_layer.update()

    for side, side_sign in (("l", 1.0), ("r", -1.0)):
        bpy.context.view_layer.update()
        upper = rig.pose.bones[f"upperarm_{side}"]
        arm_dir = (upper.tail - upper.head).normalized()
        aim_bone(f"lowerarm_{side}", arm_dir)
        # Swing the hand with the forearm so its roll stays natural; forcing the palm
        # inward twisted the fingers into blades.
        aim_bone(f"hand_{side}", arm_dir)
    # Composed, solid, relaxed guardian hands: curl around each hand's true anatomical
    # palm-across axis and gently adduct fingers together (no twisted/splayed claws)
    def rot_bone_axis(name, axis_rest, deg):
        pb = rig.pose.bones.get(name)
        if pb is None:
            return
        rest_m = pb.bone.matrix_local.to_3x3()
        local_axis = (rest_m.inverted() @ axis_rest).normalized()
        q = Matrix.Rotation(math.radians(deg), 3, local_axis).to_quaternion()
        pb.rotation_mode = "QUATERNION"
        pb.rotation_quaternion = pb.rotation_quaternion @ q

    for side in ("l", "r"):
        idx_b = rig.data.bones.get(f"index_01_{side}")
        mid_b = rig.data.bones.get(f"middle_01_{side}")
        pnk_b = rig.data.bones.get(f"pinky_01_{side}")
        if idx_b and mid_b and pnk_b:
            # across points index->pinky on left, pinky->index on right so +curl always bends toward palm
            across = (pnk_b.head_local - idx_b.head_local).normalized() if side == "l" else (idx_b.head_local - pnk_b.head_local).normalized()
            along = (mid_b.tail_local - mid_b.head_local).normalized()
            back_n = along.cross(across).normalized()
            # Gentle, dignified curl + close finger adduction (fingers held neatly together)
            # Close the fingers together for attention; the 003d splay fanned them open
            splay_map = {"index": -5.0, "middle": -1.0, "ring": 3.0, "pinky": 7.0}
            curl_scale = {"index": 0.90, "middle": 1.00, "ring": 1.08, "pinky": 1.15}
            for fn in ("index", "middle", "ring", "pinky"):
                sc = curl_scale[fn]
                sp = splay_map[fn] if side == "l" else -splay_map[fn]
                rot_bone_axis(f"{fn}_01_{side}", back_n, sp)
                # Fingers stay nearly straight, together, pointing down the thigh
                # (the 003d curl swept them inward across the front once the arm hung down)
            # Thumb resting forward of the fingers, pointing down along the thigh
            # (rest-pose forward is -Y; the mesh is rotated 180 deg later)
            side_sign = 1.0 if side == "l" else -1.0
            rot_bone_axis(f"thumb_01_{side}", back_n, 6.0 if side == "l" else -6.0)
            rot_bone_axis(f"thumb_01_{side}", across, 14.0)
            rot_bone_axis(f"thumb_02_{side}", across, 14.0)
            rot_bone_axis(f"thumb_03_{side}", across, 10.0)

    # Proud, grave downward gaze: 36 deg relative to torso + 10 deg ankle lean = ~46 deg total pitch!
    rot_bone_world("neck_01", rx_deg=12.0)
    rot_bone_world("head",    rx_deg=24.0)

    bpy.ops.object.mode_set(mode="OBJECT")

    # Capture landmark Z heights from rig bones before deleting rig (transformed after scaling!)
    bone_landmarks = {}
    for bname in ("pelvis", "spine_02", "spine_03", "neck_01", "head", "upperarm_l", "upperarm_r", "lowerarm_l", "lowerarm_r", "hand_l", "hand_r", "foot_l"):
        pb = rig.pose.bones.get(bname)
        if pb:
            bone_landmarks[bname] = (rig.matrix_world @ pb.head).copy()

    # 003i: keep the undistorted anatomical hands with the fingers in their
    # original MPFB pose. The previous thumb rotations bent the thumbs inward.
    saved_finger_rotations = []
    for pb in rig.pose.bones:
        if pb.name.startswith(("index_", "middle_", "ring_", "pinky_", "thumb_")):
            saved_finger_rotations.append((pb, pb.rotation_quaternion.copy(), pb.rotation_euler.copy()))
            pb.rotation_quaternion = (1.0, 0.0, 0.0, 0.0)
            pb.rotation_euler = (0.0, 0.0, 0.0)
    bpy.context.view_layer.update()
    deps = bpy.context.evaluated_depsgraph_get()
    neutral_mesh = bpy.data.meshes.new_from_object(human.evaluated_get(deps))
    neutral_hands = [human.matrix_world @ v.co for v in neutral_mesh.vertices]
    bpy.data.meshes.remove(neutral_mesh)
    for pb, quat, eul in saved_finger_rotations:
        pb.rotation_quaternion = quat
        pb.rotation_euler = eul
    bpy.context.view_layer.update()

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
    neutral_hands = [Vector((-p.x, -p.y, p.z)) for p in neutral_hands]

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
    for p in neutral_hands:
        p.z -= min_z
        p *= s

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
    for p in neutral_hands:
        apply_lean(p)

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
    for p in neutral_hands:
        p.x -= cx
        p.z -= mz

    # Fine-tune X scale slightly if needed so bare shoulder width is ~19.0 cm (draped ~20.2 cm, target 19-21 cm!)
    sh_z = bone_landmarks["upperarm_l"].z
    sh_xs = [v.co.x for v in posed_obj.data.vertices if abs(v.co.z - sh_z) <= 0.045]
    bare_sh_cm = (max(sh_xs) - min(sh_xs)) * CUBIT_CM if sh_xs else 20.0
    if bare_sh_cm > 19.6:
        # Gently trim only torso/arm X excess while preserving head proportions
        x_scale = 19.2 / bare_sh_cm
        neck_z = bone_landmarks["neck_01"].z
        for v in posed_obj.data.vertices:
            if v.co.z < neck_z:
                v.co.x *= x_scale
            elif v.co.z < neck_z + 0.06:
                t = (v.co.z - neck_z) / 0.06
                v.co.x *= (x_scale * (1.0 - t) + 1.0 * t)
        for p in neutral_hands:
            if p.z < neck_z:
                p.x *= x_scale
            elif p.z < neck_z + 0.06:
                t = (p.z - neck_z) / 0.06
                p.x *= x_scale * (1.0 - t) + t
        sh_xs = [v.co.x for v in posed_obj.data.vertices if abs(v.co.z - sh_z) <= 0.045]
        bare_sh_cm = (max(sh_xs) - min(sh_xs)) * CUBIT_CM

    # Localized arm muscle (003e): radial thickening about each arm's own axis,
    # limited to upper-arm and forearm vertex groups so the torso stays as in 003d.
    vg_idx = {g.name: g.index for g in posed_obj.vertex_groups}
    def group_weight(v, names):
        idx = {vg_idx[n] for n in names if n in vg_idx}
        return sum(g.weight for g in v.groups if g.group in idx)
    for side in ("l", "r"):
        sh = bone_landmarks.get(f"upperarm_{side}")
        el = bone_landmarks.get(f"lowerarm_{side}")
        wr = bone_landmarks.get(f"hand_{side}")
        if sh is None or el is None or wr is None:
            continue
        for v in posed_obj.data.vertices:
            wu = group_weight(v, [f"upperarm_{side}"])
            wl = group_weight(v, [f"lowerarm_{side}"])
            if wu < 0.20 and wl < 0.20:
                continue
            if wu >= wl:
                a, b, amt, w = sh, el, 0.14, wu
            else:
                a, b, amt, w = el, wr, 0.16, wl
            seg = b - a
            if seg.length < 1e-6:
                continue
            axis = seg.normalized()
            rel = v.co - a
            t = max(0.0, min(1.0, rel.dot(axis) / seg.length))
            belly = 0.55 + 0.45 * math.sin(t * math.pi)
            radial = rel - axis * rel.dot(axis)
            v.co += radial * (amt * min(1.0, w) * belly)

    # 003f: anatomical arm definition, displaced along vertex normals and weighted by
    # the normal's direction, so the shapes follow the arm surface (the arm bones sit
    # medial to the flesh, so bone-axis radial offsets are not reliable here).
    #   upper arm: biceps bulge on the front, triceps mass on the back (horseshoe),
    #              slight outer fullness; deltoid left as in 003e
    #   forearm:   fuller brachioradialis / flexor / extensor mass near the elbow,
    #              tapering to a firm wrist
    # Region-limited by the arm vertex groups; both sides use the same amounts.
    posed_obj.data.update()
    def smoothstep(e0, e1, x):
        t = max(0.0, min(1.0, (x - e0) / (e1 - e0)))
        return t * t * (3.0 - 2.0 * t)
    def bump(x, mu, sig):
        return math.exp(-0.5 * ((x - mu) / sig) ** 2)
    ARM_BICEPS = 0.0130
    ARM_TRICEPS = 0.0110
    ARM_OUTER = 0.0030
    FORE_ELBOW = 0.0125
    FORE_WRIST = 0.0060
    for side, out_sign in (("l", -1.0), ("r", 1.0)):
        sh = bone_landmarks[f"upperarm_{side}"]
        el = bone_landmarks[f"lowerarm_{side}"]
        wr = bone_landmarks[f"hand_{side}"]
        hand_names = [f"hand_{side}"] + [
            f"{f}_0{i}_{side}" for f in ("index", "middle", "ring", "pinky", "thumb") for i in (1, 2, 3)
        ]
        for seg_kind, a, b in (("upper", sh, el), ("fore", el, wr)):
            seg = b - a
            axis = seg.normalized()
            for v in posed_obj.data.vertices:
                wu = group_weight(v, [f"upperarm_{side}"])
                wl = group_weight(v, [f"lowerarm_{side}"])
                wh = group_weight(v, hand_names)
                t = (v.co - a).dot(axis) / seg.length
                n = v.normal
                nf = n.y
                no = n.x * out_sign
                if seg_kind == "upper":
                    # upper-arm flesh, not the shoulder/deltoid cap and not the elbow/forearm
                    if wu < 0.30 or wl > wu or t < -0.05:
                        continue
                    w = min(1.0, wu / 0.6)
                    env = smoothstep(-0.05, 0.12, t) * (1.0 - smoothstep(0.62, 0.80, t))
                    biceps = ARM_BICEPS * bump(t, 0.36, 0.20) * max(0.0, nf) ** 1.1
                    triceps = ARM_TRICEPS * bump(t, 0.40, 0.24) * max(0.0, -nf) ** 1.1
                    outer = ARM_OUTER * bump(t, 0.30, 0.22) * max(0.0, no)
                    amt = env * (biceps + triceps + outer)
                else:
                    if wl < 0.30 or wu > wl or wh > 0.45:
                        continue
                    w = min(1.0, wl / 0.6)
                    env = smoothstep(-0.05, 0.08, t) * (1.0 - smoothstep(0.80, 0.98, t))
                    base = FORE_WRIST + (FORE_ELBOW - FORE_WRIST) * (1.0 - smoothstep(0.10, 0.90, t))
                    amt = env * base
                v.co += n * (amt * w)
    posed_obj.data.update()


    # Gently thicken hand & finger vertices so cast/hammered gold hands read solid, not spindly
    bm_h = bmesh.new()
    bm_h.from_mesh(posed_obj.data)
    bm_h.normal_update()
    for hk in ("hand_l", "hand_r"):
        hp = bone_landmarks.get(hk)
        if hp is None:
            continue
        for v in bm_h.verts:
            d = (v.co - hp).length
            # Fingers extend ~0.09-0.13 cubits forward/down from wrist joint
            if d < 0.145 and v.co.z < hp.z + 0.02:
                w = max(0.0, min(1.0, (hp.z + 0.02 - v.co.z) / 0.03))
                w *= max(0.0, min(1.0, (0.145 - d) / 0.035))
                v.co += v.normal * (0.0032 * w)
    bm_h.to_mesh(posed_obj.data)
    bm_h.free()

    # Close the hanging fingers into a relaxed, solid hand at the side (003e).
    # Bone splay did not bring the fingertips together, so each finger is eased
    # toward the middle finger and shifted laterally, fading in from the knuckle.
    def vg_weight(v, names):
        idx = {vg_idx[n] for n in names if n in vg_idx}
        return sum(g.weight for g in v.groups if g.group in idx)
    def vg_centroid(names, thr=0.45):
        pts = [v.co.copy() for v in posed_obj.data.vertices if vg_weight(v, names) > thr]
        return sum(pts, Vector()) / len(pts)
    for side in ("l", "r"):
        mid_base = vg_centroid([f"middle_01_{side}"])
        mid_tip = vg_centroid([f"middle_03_{side}"])
        mid_dir = (mid_tip - mid_base).normalized()
        for fn, frac in (("index", 0.62), ("ring", 0.45), ("pinky", 0.70), ("thumb", 0.35)):
            names = [f"{fn}_0{i}_{side}" for i in (1, 2, 3)]
            base = vg_centroid([f"{fn}_01_{side}"])
            tip = vg_centroid([f"{fn}_03_{side}"])
            cur = (tip - base).normalized()
            desired = (cur * 0.15 + mid_dir * 0.85).normalized()
            rot = cur.rotation_difference(desired)
            rel_tip = tip - mid_base
            lateral = rel_tip - mid_dir * rel_tip.dot(mid_dir)
            shift = -lateral * frac
            for v in posed_obj.data.vertices:
                ww = vg_weight(v, names)
                if ww < 0.12:
                    continue
                rel = v.co - base
                along = max(0.0, rel.dot(cur))
                fade = min(1.0, along / 0.025)
                ww = min(1.0, ww)
                moved = base + rot @ rel + shift * fade
                v.co = v.co.lerp(moved, ww)

    # Preserve the previous skirt fit and cloth simulation despite the arm correction.
    original_y = [v.co.y for v in posed_obj.data.vertices]

    # 003g: the bones are collinear, but the skin swings forward toward the elbow
    # and the forearm returns backward, which reads as hyperextension. Correct the
    # visible centerline after sculpting, preserving muscle volume and palm direction.
    # Translate cross-sections in the sagittal plane only, as a smooth function of
    # distance along the arm; the shoulder and the rest of the body stay fixed.
    for side in ("l", "r"):
        sh = bone_landmarks[f"upperarm_{side}"]
        el = bone_landmarks[f"lowerarm_{side}"]
        axis = (el - sh).normalized()
        length = (el - sh).length
        arm_names = [n for n in vg_idx if n.endswith(f"_{side}") and n.startswith(
            ("upperarm_", "lowerarm_", "hand_", "index_", "middle_", "ring_", "pinky_", "thumb_"))]
        weights = {v.index: min(1.0, group_weight(v, arm_names)) for v in posed_obj.data.vertices}
        mesh = posed_obj.data

        def section(t):
            origin = sh + axis * (t * length)
            ys = []
            for e in mesh.edges:
                ia, ib = e.vertices
                if weights[ia] < 0.5 or weights[ib] < 0.5:
                    continue
                pa, pb = mesh.vertices[ia].co, mesh.vertices[ib].co
                da, db = (pa - origin).dot(axis), (pb - origin).dot(axis)
                if da * db <= 0.0 and abs(da - db) > 1e-9:
                    ys.append((pa + (pb - pa) * (da / (da - db))).y)
            return (0.5 * (min(ys) + max(ys))) if ys else origin.y

        samples = [i / 10.0 for i in range(0, 21)]
        centers = [section(t) for t in samples]
        smoothed = [centers[0]] + [
            0.25 * centers[i - 1] + 0.5 * centers[i] + 0.25 * centers[i + 1]
            for i in range(1, len(centers) - 1)
        ] + [centers[-1]]

        # Linear fit of the upper arm's visible direction, independent of bone offsets.
        def fit(indices):
            mt = sum(samples[i] for i in indices) / len(indices)
            my = sum(smoothed[i] for i in indices) / len(indices)
            slope = sum((samples[i] - mt) * (smoothed[i] - my) for i in indices) / sum(
                (samples[i] - mt) ** 2 for i in indices)
            return mt, my, slope

        ut, uy, us = fit([2, 3, 4, 5, 6, 7, 8, 9])
        # Bring the upper arm back toward the line of the torso, about halfway.
        upper_slope = us * 0.40
        anchor_t = 0.15
        anchor_y = uy + us * (anchor_t - ut)
        elbow_y = anchor_y + upper_slope * (1.0 - anchor_t)
        flexion = math.radians(6.0)
        upper_angle = math.atan(upper_slope / length)
        fore_slope = length * math.tan(upper_angle + flexion)

        def interp(t, values):
            if t <= 0.0:
                return values[0]
            if t >= 2.0:
                return values[-1]
            q = t * 10.0
            i = min(len(values) - 2, int(q))
            f = q - i
            return values[i] * (1.0 - f) + values[i + 1] * f

        corrections = []
        fore_fit = fit([11, 12, 13, 14, 15, 16, 17, 18, 19])
        ft, fy, fs = fore_fit
        for i, t in enumerate(samples):
            if t <= 1.0:
                current = uy + us * (t - ut)
            else:
                current = fy + fs * (t - ft)
            # Smoothly blend the fitted segments through the elbow.
            blend = smoothstep(0.80, 1.20, t)
            current = (uy + us * (t - ut)) * (1.0 - blend) + (fy + fs * (t - ft)) * blend
            if t <= 1.0:
                target = anchor_y + upper_slope * (t - anchor_t)
            else:
                target = elbow_y + fore_slope * (t - 1.0)
            fade = smoothstep(0.0, 0.55, t)
            corrections.append((target - current) * fade)

        for v in mesh.vertices:
            w = weights[v.index]
            if w <= 0.0:
                continue
            w = smoothstep(0.10, 0.75, w)
            t = (v.co - sh).dot(axis) / length
            dy = interp(t, corrections)
            if t > 2.0:
                # Continue the same straight line through the hand, preserving its shape.
                dy += (fore_slope - fs) * (t - 2.0)
            c = interp(min(t, 2.0), smoothed)
            # Restore some thickness across the pinched elbow transition.
            fill = 0.28 * math.exp(-0.5 * ((t - 0.76) / 0.16) ** 2)
            v.co.y += w * (dy + (v.co.y - c) * fill)
        print(f"[003g] {side} upper slope {math.degrees(math.atan(us/length)):.1f} -> "
              f"{math.degrees(upper_angle):.1f} deg, forearm -> "
              f"{math.degrees(upper_angle + flexion):.1f} deg; "
              f"elbow shift {corrections[10]*CUBIT_CM:.2f} cm, wrist shift {corrections[20]*CUBIT_CM:.2f} cm")
    posed_obj.data.update()
    attr = posed_obj.data.attributes.new("skirt_original_y", "FLOAT", "POINT")
    for i, a in enumerate(attr.data):
        a.value = original_y[i]

    print(f"[body] height={(max(zs)-mz)*CUBIT_CM:.1f} cm, bare shoulder width={bare_sh_cm:.1f} cm, sh_z={sh_z:.3f}, neck_z={bone_landmarks['neck_01'].z:.3f}")
    # Defer applying the new hands until the approved garment and hidden-body
    # cuts have been built from the previous geometry.
    new_hands, hand_masks = reshape_anatomical_hands(posed_obj, bone_landmarks, neutral_hands)
    # Write each attribute before creating the next, which invalidates earlier references.
    hand_pos = posed_obj.data.attributes.new("corrected_hand_position", "FLOAT_VECTOR", "POINT")
    hand_pos.data.foreach_set("vector", [c for p in new_hands for c in p])
    hand_mask = posed_obj.data.attributes.new("corrected_hand_mask", "FLOAT", "POINT")
    hand_mask.data.foreach_set("value", hand_masks)

    set_smooth(posed_obj)
    return posed_obj, bone_landmarks


def apply_corrected_hands(body_obj, other_parts=()):
    mesh = body_obj.data
    pos = mesh.attributes.get("corrected_hand_position")
    mask = mesh.attributes.get("corrected_hand_mask")
    if pos is None or mask is None:
        return
    for v in mesh.vertices:
        if mask.data[v.index].value > 0.0:
            v.co = pos.data[v.index].vector
    mesh.attributes.remove(mesh.attributes["corrected_hand_position"])
    # The tunic and other parts were copied from the body; they must not be
    # treated as hands during decimation.
    for obj in other_parts:
        if obj.type == "MESH":
            for name in ("corrected_hand_position", "corrected_hand_mask"):
                attr = obj.data.attributes.get(name)
                if attr is not None:
                    obj.data.attributes.remove(attr)
    mesh.update()
    set_smooth(body_obj)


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

    # 1. Sculpted eyeball spheres seated accurately inside the posed eye sockets
    # Derive socket position from the actual posed nose tip (max local forward ly on centerline)
    pitch_rad = math.radians(46.0)
    cp, sp = math.cos(pitch_rad), math.sin(pitch_rad)
    nose_pt = max(
        [v.co for v in head_verts if abs(v.co.x) < 0.012],
        key=lambda p: (p.y - head_center_y) * cp - (p.z - head_center_z) * sp,
    )
    eye_objs = []
    eye_y = nose_pt.y - 0.0185
    eye_z = nose_pt.z + 0.0525
    for sx in (-1.0, 1.0):
        bpy.ops.mesh.primitive_uv_sphere_add(
            segments=16, ring_count=12, radius=0.0105,
            location=(sx * 0.0252, eye_y, eye_z)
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

    # Head forward pitch is ~46 deg total; local (ly=forward, lz=up along skull axis)
    # Measured landmarks in this frame: nose tip lz=0.034, eyes lz=0.065, brow lz=0.078, crown lz=0.146
    def hairline_cutoff(ly, ax):
        # Natural classical/ANE short hairline: full forehead, sweeping cleanly behind ears down to the nape
        if ly >= 0.052:
            return 0.096 - 0.016 * (min(1.0, ax / 0.065) ** 2)
        elif ly >= 0.012:
            t = (ly - 0.012) / 0.040
            front_h = 0.096 - 0.016 * (min(1.0, ax / 0.065) ** 2)
            ear_h = 0.052
            return ear_h * (1.0 - t) + front_h * t
        else:
            # Sweep smoothly down the back of the skull to the nape of the neck
            t = max(0.0, min(1.0, (ly - (-0.032)) / 0.044))
            return -0.022 * (1.0 - t) + 0.052 * t

    faces_to_del = []
    for f in bm.faces:
        c = f.calc_center_median()
        if c.z < lm["neck_01"].z + 0.015:
            faces_to_del.append(f)
            continue
        dy = c.y - head_center_y
        dz = c.z - head_center_z
        ly = dy * cp - dz * sp
        lz = dy * sp + dz * cp
        if lz < hairline_cutoff(ly, abs(c.x)):
            faces_to_del.append(f)

    bmesh.ops.delete(bm, geom=faces_to_del, context="FACES")
    loose = [v for v in bm.verts if len(v.link_faces) == 0]
    if loose:
        bmesh.ops.delete(bm, geom=loose, context="VERTS")

    bm.to_mesh(hair_mesh)
    bm.free()

    # Subdivide scalp cap FIRST so carved Ancient Near Eastern hair locks have crisp, clean relief
    sub = hair_obj.modifiers.new("Subsurf", "SUBSURF")
    sub.levels = 2
    sub.render_levels = 2
    apply_all_modifiers(hair_obj)

    bm = bmesh.new()
    bm.from_mesh(hair_obj.data)
    bm.verts.ensure_lookup_table()
    bm.normal_update()

    boundary_pts = [v.co.copy() for v in bm.verts if v.is_boundary]
    for v in bm.verts:
        dy = v.co.y - head_center_y
        dz = v.co.z - head_center_z
        ly = dy * cp - dz * sp
        lz = dy * sp + dz * cp
        # Long, graceful taper from hairline boundary so hair hugs the head naturally (no beret/mushroom overhang!)
        min_bd = min(((v.co - bp).length for bp in boundary_pts), default=0.05) if boundary_pts else 0.05
        edge_t = max(0.0, min(1.0, min_bd / 0.032))
        edge_t = edge_t * edge_t * (3.0 - 2.0 * edge_t)

        # Spherical azimuth around crown vortex for radiating carved locks
        ang = math.atan2(v.co.x, ly - 0.015)
        dist_crown = math.hypot(v.co.x, ly - 0.015)
        # Sculpted ANE/classical short locks: ~26 distinct fluted strands sweeping back with subtle terraced waves
        strand_phase = ang * 13.0 + 16.0 * dist_crown * math.sin(ang) * 0.30
        lock_ridge = abs(math.sin(strand_phase)) ** 0.70
        wave_band = 0.5 + 0.5 * math.cos(dist_crown * 125.0 - math.sin(strand_phase * 2.0) * 0.5)
        # Dignified close-cropped sculpted volume: fuller at crown, close-hugging at temples & nape
        crown_full = 0.0085 + 0.0045 * max(0.0, min(1.0, (lz - 0.05) / 0.09))
        relief = (0.0038 * lock_ridge + 0.0014 * wave_band) * (0.25 + 0.75 * edge_t)
        thickness = 0.0012 + (crown_full - 0.0012) * edge_t + relief
        v.co += v.normal * thickness

    bm.to_mesh(hair_obj.data)
    bm.free()

    sol = hair_obj.modifiers.new("Solidify", "SOLIDIFY")
    sol.thickness = 0.009
    sol.offset = -1.0
    apply_all_modifiers(hair_obj)
    set_smooth(hair_obj)

    return [hair_obj] + eye_objs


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

    def near_hanging_arm(c, radius=0.062):
        for side in ("l", "r"):
            elbow = lm.get(f"lowerarm_{side}")
            wrist = lm.get(f"hand_{side}")
            if elbow is None or wrist is None:
                continue
            axis = wrist - elbow
            if axis.length < 1e-6:
                continue
            tip = wrist + axis.normalized() * 0.16
            seg = tip - elbow
            t = max(0.0, min(1.0, (c - elbow).dot(seg) / seg.length_squared))
            if (c - (elbow + seg * t)).length < radius:
                return True
        return False

    waist_z = lm["spine_02"].z - 0.015      # ~0.78 cubits
    neck_z = lm["neck_01"].z                # ~1.07 cubits
    # 003g: hem at about 18% of the way from shoulder to elbow, exposing biceps and triceps.
    SLEEVE_RAISE = (lm["upperarm_l"].z - lm["lowerarm_l"].z) * (1.0 - 0.18)
    PREVIOUS_SLEEVE_RAISE = 0.125
    elbow_z = lm["lowerarm_l"].z            # ~0.83 cubits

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
    dl_u = bm_u.verts.layers.deform.verify()
    sleeve_arm_groups = {
        g.index for g in body_obj.vertex_groups
        if g.name.startswith(("upperarm_", "lowerarm_", "hand_", "index_", "middle_", "ring_", "pinky_", "thumb_"))
    }
    head_vg = body_obj.vertex_groups.get("head")
    head_group = head_vg.index if head_vg is not None else None
    for f in bm_u.faces:
        c = f.calc_center_median()
        # 003h: the bowed head brings the underside of the chin below the tunic's
        # upper height limit and forward of the collar cut. Build the tunic only
        # from the torso and sleeves, never from the head, so no detached tab of
        # cloth remains under the chin.
        if head_group is not None and all(v[dl_u].get(head_group, 0.0) >= 0.5 for v in f.verts):
            del_u.append(f)
            continue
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
        if c.z < waist_z - 0.085:
            del_u.append(f)
            continue
        # Sleeves: remove the arm below a plane across the upper arm. The cutting
        # plane bisects whole faces below, giving a clean hem.
        sleeve_side = "l" if c.x < 0.0 else "r"
        sh_s = lm[f"upperarm_{sleeve_side}"]
        axis_s = (lm[f"lowerarm_{sleeve_side}"] - sh_s).normalized()
        arm_fraction = (c - sh_s).dot(axis_s) / (lm[f"lowerarm_{sleeve_side}"] - sh_s).length
        face_arm = sum(
            w for v in f.verts for gi, w in v[dl_u].items() if gi in sleeve_arm_groups
        ) / max(1, len(f.verts))
        if face_arm > 0.45 and arm_fraction > 0.18:
            # Faces crossing the plane are trimmed after this loop.
            if all((v.co - sh_s).dot(axis_s) / (lm[f"lowerarm_{sleeve_side}"] - sh_s).length > 0.18 for v in f.verts):
                del_u.append(f)
                continue
            continue
        if abs(c.x) > 0.132 and c.z < elbow_z + PREVIOUS_SLEEVE_RAISE:
            del_u.append(f)
            continue
        # Remove only lateral forearms/hands protruding in front (NEVER the central belly!)
        if abs(c.x) > 0.095 and c.y > lm["spine_02"].y + 0.095 and c.z < elbow_z + PREVIOUS_SLEEVE_RAISE + 0.010:
            del_u.append(f)
            continue

    bmesh.ops.delete(bm_u, geom=del_u, context="FACES")
    for side, sign in (("l", -1.0), ("r", 1.0)):
        sh_s = lm[f"upperarm_{side}"]
        el_s = lm[f"lowerarm_{side}"]
        axis_s = (el_s - sh_s).normalized()
        cut = sh_s + (el_s - sh_s) * 0.18
        length_s = (el_s - sh_s).length
        # Select only the outer arm region around the sleeve, leaving the torso intact.
        local_faces = []
        for f in bm_u.faces:
            if f.calc_center_median().x * sign <= 0.0:
                continue
            ws = [
                sum(w for gi, w in v[dl_u].items() if gi in sleeve_arm_groups)
                for v in f.verts
            ]
            ts = [(v.co - sh_s).dot(axis_s) / length_s for v in f.verts]
            if sum(ws) / len(ws) > 0.30 and min(ts) < 0.30 and max(ts) > 0.06:
                local_faces.append(f)
        local_edges = list({e for f in local_faces for e in f.edges})
        local_verts = list({v for f in local_faces for v in f.verts})
        bmesh.ops.bisect_plane(
            bm_u, geom=local_verts + local_edges + local_faces,
            dist=1e-6, plane_co=cut, plane_no=axis_s,
            clear_inner=False, clear_outer=False,
        )
        remove_s = []
        for f in bm_u.faces:
            c = f.calc_center_median()
            if c.x * sign <= 0.0:
                continue
            fw = sum(
                sum(w for gi, w in v[dl_u].items() if gi in sleeve_arm_groups)
                for v in f.verts
            ) / len(f.verts)
            if (c - sh_s).dot(axis_s) / length_s > 0.18 and (
                fw > 0.45 or (abs(c.x) > 0.132 and c.z < elbow_z + PREVIOUS_SLEEVE_RAISE)
            ):
                remove_s.append(f)
        bmesh.ops.delete(bm_u, geom=remove_s, context="FACES")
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
    original_attr = body_obj.data.attributes.get("skirt_original_y")
    verts = [
        Vector((v.co.x, original_attr.data[v.index].value, v.co.z)) if original_attr else v.co.copy()
        for v in body_obj.data.vertices
    ]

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

    # Run Blender Cloth physics simulation over the posed legs.
    # 003e: the arms hang straight down beside the skirt, so collide against a
    # copy of the body with the forearms and hands removed. Otherwise the cloth
    # catches on the arms and tears into spikes behind the hips.
    collider = body_obj.copy()
    collider.data = body_obj.data.copy()
    collider.name = "Cherub_SkirtCollider"
    if original_attr:
        for v in collider.data.vertices:
            v.co = verts[v.index]
        collider.data.update()
    bpy.context.collection.objects.link(collider)
    bm_c = bmesh.new()
    bm_c.from_mesh(collider.data)
    dl = bm_c.verts.layers.deform.verify()
    arm_groups = {
        g.index for g in collider.vertex_groups
        if g.name.startswith(("lowerarm_", "hand_", "index_", "middle_", "ring_", "pinky_", "thumb_"))
    }
    def arm_weight(v):
        weights = v[dl]
        return sum(weights.get(i, 0.0) for i in arm_groups)
    arm_faces = [f for f in bm_c.faces if all(arm_weight(v) > 0.35 for v in f.verts)]
    bmesh.ops.delete(bm_c, geom=arm_faces, context="FACES")
    bm_c.to_mesh(collider.data)
    bm_c.free()
    print(f"[skirt] collider dropped {len(arm_faces)} arm faces")
    bpy.context.view_layer.objects.active = collider
    col_mod = collider.modifiers.new("BodyCollision", "COLLISION")
    collider.collision.thickness_outer = 0.008
    collider.collision.thickness_inner = 0.015
    collider.collision.damping = 0.55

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
    bpy.data.objects.remove(collider, do_unlink=True)
    for mesh_tmp in (body_obj.data, upper_obj.data):
        a_tmp = mesh_tmp.attributes.get("skirt_original_y")
        if a_tmp is not None:
            mesh_tmp.attributes.remove(a_tmp)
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
            # Narrow the sides of the sash slightly so the hanging forearms clear it.
            px -= math.copysign(0.018 * (abs(px) / (b_rx + 0.0155)) ** 4, px)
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
    hand_groups = {
        g.index for g in body_obj.vertex_groups
        if g.name.startswith(("hand_", "index_", "middle_", "ring_", "pinky_", "thumb_", "lowerarm_"))
    }
    skin_arm_groups = {
        g.index for g in body_obj.vertex_groups
        if g.name.startswith(("upperarm_", "lowerarm_", "hand_"))
    }
    bm_b = bmesh.new()
    bm_b.from_mesh(body_obj.data)
    dl_b = bm_b.verts.layers.deform.verify()
    bm_b.faces.ensure_lookup_table()
    del_b = []
    for f in bm_b.faces:
        c = f.calc_center_median()
        if 0.055 < c.z < neck_z - 0.025:
            # Keep the upper arm well underneath the shortened sleeve so no gap opens.
            skin_side = "l" if c.x < 0.0 else "r"
            skin_sh = lm[f"upperarm_{skin_side}"]
            skin_axis = lm[f"lowerarm_{skin_side}"] - skin_sh
            skin_t = (c - skin_sh).dot(skin_axis) / skin_axis.length_squared
            if skin_t > 0.02:
                skin_w = sum(
                    w for v in f.verts for gi, w in v[dl_b].items() if gi in skin_arm_groups
                ) / len(f.verts)
                if skin_w > 0.45:
                    continue
            # Keep forearms & hands cleanly emerging from the short sleeves!
            if abs(c.x) > 0.135 and c.z < elbow_z + SLEEVE_RAISE + 0.020:
                continue
            # 003e: arms hang straight down at the sides, so keep anything close to
            # the elbow-to-fingertip line even where it sits inside |x| = 0.135.
            if near_hanging_arm(c):
                continue
            # Keep the whole hand and fingers, which angle in toward the thigh
            # and can fall outside the elbow-to-fingertip capsule.
            if any(w > 0.25 for v in f.verts for gi, w in v[dl_b].items() if gi in hand_groups):
                continue
            if c.y > lm["spine_03"].y + 0.115 and c.z < elbow_z + 0.065:
                continue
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


def create_sculpted_feather(name, length, width, thickness, camber=0.07, arch=0.05, asym=0.12, tip_start=0.52):
    """Sculpted eagle-like hammered-gold feather with crisp rachis ridge, bevelled vanes & tapered tip."""
    bm = bmesh.new()
    n_len = 12
    rings = []
    for i in range(n_len + 1):
        t = i / n_len
        y = t * length
        if t < 0.12:
            wf = 0.30 + 0.70 * math.sin((t / 0.12) * math.pi * 0.5)
        elif t < tip_start:
            wf = 1.0 - 0.10 * ((t - 0.12) / max(0.01, tip_start - 0.12))
        else:
            # Graceful rounded-lanceolate eagle plume tip: distinct separation without spiky needles
            u = (t - tip_start) / max(0.01, 1.0 - tip_start)
            wf = 0.90 * (1.0 - 0.36 * u) * math.sqrt(max(0.0, 1.0 - u * u))
        w = max(0.0032, width * wf)
        thk = thickness * (1.0 - 0.72 * (t ** 0.9))

        z_arch = math.sin(t * math.pi) * arch * length
        x_sweep = (t ** 1.7) * asym * length * 0.34

        # Asymmetric eagle vane: firmer leading edge, broader trailing vane
        wl = w * 0.40
        wr = w * 0.60
        cam = camber * w
        # Crisp central rachis (quill shaft) ridge that catches golden light cleanly
        rachis = thk * (1.35 - 0.35 * t)

        pts = [
            (-wl, -cam * 0.38),
            (-wl * 0.52, thk * 0.42 + cam * 0.32),
            (0.0, rachis + cam * 0.48),
            (wr * 0.52, thk * 0.42 + cam * 0.32),
            (wr, -cam * 0.38),
            (wr * 0.52, -thk * 0.24 - cam * 0.08),
            (0.0, -thk * 0.42),
            (-wl * 0.52, -thk * 0.24 - cam * 0.08),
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
    p1 = Vector((s * 0.220, back_y - 0.110, sh_z + 0.210))  # Sweeps back-and-up off shoulder blade
    p2 = Vector((s * 0.455, back_y + 0.075, sh_z + 0.440))  # Broad powerful wing shoulder
    p3 = Vector((s * 0.485, 0.300,          sh_z + 0.495))  # Wrist bend

    # Outer wing arm (manus): sweeps FORWARD & INWARD while RISING at +15 deg above horizontal!
    # dz/dy = (0.600 - 0.495) / (0.650 - 0.300) = 0.105 / 0.350 = 0.30 -> +16.7 deg!
    q0 = p3
    q1 = Vector((s * 0.470, 0.420, sh_z + 0.545))
    q2 = Vector((s * 0.400, 0.540, sh_z + 0.602))
    q3 = Vector((s * 0.275, 0.645, sh_z + 0.662))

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

    def place_feather(fname, root_pos, dir_vec, normal_hint, length, width, thickness, camber=0.07, arch=0.04, tip_start=0.52):
        f_obj = create_sculpted_feather(fname, length, width, thickness, camber=camber, arch=arch, asym=s * 0.12, tip_start=tip_start)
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
        dir_y = 0.78 + 0.20 * f
        dir_x = s * (0.30 * (1.0 - f) - 0.32 * f)
        dir_z = 0.360 + 0.060 * f  # +19..22 deg sweep so outer wing chord measures +14..16 deg!
        f_dir = Vector((dir_x, dir_y, dir_z)).normalized()

        max_len = 0.34 - 0.14 * (f ** 1.3)
        if f_dir.y > 0.01:
            max_len = min(max_len, max(0.11, (0.794 - root.y) / f_dir.y))
        if abs(f_dir.x) > 0.01 and (root.x * f_dir.x) > 0:
            max_len = min(max_len, max(0.11, (0.560 - abs(root.x)) / abs(f_dir.x)))

        width = 0.122 - 0.024 * f
        thick = 0.0155 - 0.004 * f
        n_hint = Vector((s * 0.25, -0.08, 0.96)).normalized()
        root_shingled = root + n_hint * (-0.0045 * i)
        place_feather(f"Prim_{'R' if s>0 else 'L'}_{i}", root_shingled, f_dir, n_hint, max_len, width, thick, camber=0.075, arch=0.032, tip_start=0.56)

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
        root_shingled = root + n_hint * (-0.0040 * i)
        place_feather(f"Sec_{'R' if s>0 else 'L'}_{i}", root_shingled, f_dir, n_hint, length, 0.124, 0.0165, camber=0.085, arch=0.048, tip_start=0.60)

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
        place_feather(f"GCov_{'R' if s>0 else 'L'}_{i}", root_out, f_dir, n_hint, length, 0.106, 0.014, camber=0.09, arch=0.035, tip_start=0.56)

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


def decimate_to_tris(obj, target_tris, protect_z_min=None, hand_tris=None):
    hand_mask = obj.data.attributes.get("corrected_hand_mask") if protect_z_min is not None else None
    use_hand_budget = hand_mask is not None and hand_tris is not None
    if use_hand_budget:
        # First reduce only the hands and wrists to their dedicated budget.
        # Then lock those details while the rest of the body is decimated.
        current_hands = sum(
            len(p.vertices) - 2 for p in obj.data.polygons
            if sum(hand_mask.data[i].value for i in p.vertices) / len(p.vertices) > 0.5
        )
        initial = sum(max(1, len(p.vertices) - 2) for p in obj.data.polygons)
        if current_hands > hand_tris:
            vg = obj.vertex_groups.new(name="DecimateHandsOnly")
            for v in obj.data.vertices:
                vg.add([v.index], 1.0 if hand_mask.data[v.index].value > 0.1 else 0.0, "REPLACE")
            mod = obj.modifiers.new("DecimateHands", "DECIMATE")
            mod.decimate_type = "COLLAPSE"
            mod.ratio = (initial - (current_hands - hand_tris)) / initial
            mod.vertex_group = vg.name
            mod.vertex_group_factor = 1.0
            bpy.context.view_layer.objects.active = obj
            bpy.ops.object.modifier_apply(modifier=mod.name)
            obj.vertex_groups.remove(obj.vertex_groups["DecimateHandsOnly"])
        hand_mask = obj.data.attributes["corrected_hand_mask"]

    cur_tris = sum(max(1, len(p.vertices) - 2) for p in obj.data.polygons)
    if cur_tris <= target_tris:
        return
    ratio = max(0.08, min(1.0, target_tris / cur_tris))
    vg_name = None
    if protect_z_min is not None:
        # Weight non-head/non-hand regions higher for decimation so face, hair & hands keep crisp detail
        vg = obj.vertex_groups.new(name="DecimateAllow")
        vg_name = vg.name
        for v in obj.data.vertices:
            # Protect head (z >= protect_z_min) and hands (front waist area)
            is_head = v.co.z >= protect_z_min
            # Hands: 003d open palms in front of the waist, or 003e hands hanging at the outer thighs
            is_hand = (0.58 <= v.co.z <= 0.80 and v.co.y >= 0.20) or (
                0.42 <= v.co.z <= 0.86 and abs(v.co.x) >= 0.10
            )
            if use_hand_budget and hand_mask.data[v.index].value > 0.1:
                vg.add([v.index], 0.0, "REPLACE")
            elif is_head:
                vg.add([v.index], 0.12, "REPLACE")
            elif is_hand:
                vg.add([v.index], 0.25, "REPLACE")
            else:
                vg.add([v.index], 1.0, "REPLACE")
    mod = obj.modifiers.new("Decimate", "DECIMATE")
    mod.decimate_type = "COLLAPSE"
    mod.ratio = ratio
    if vg_name:
        mod.vertex_group = vg_name
        mod.vertex_group_factor = 1.0
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.modifier_apply(modifier=mod.name)
    if vg_name and vg_name in obj.vertex_groups:
        obj.vertex_groups.remove(obj.vertex_groups[vg_name])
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
    print(f"Draped shoulder W:   {sh_w_cm:.2f} cm  (target 19-22 cm)")
    print(f"Wing span:           {w_span_cm:.2f} cm  (target 50-58 cm)")
    print(f"Wing peak height:    {w_max_z_cm:.2f} cm")
    print(f"Forward tip local Y: {w_max_y:.4f} cubits")
    print(f"Opposing tip gap:    {tip_gap_cm:.2f} cm  (target 5-8 cm, cherubZ={CHERUB_Z_PLACEMENT})")
    print(f"Outer wing angle:    {outer_deg:+.1f} deg (target +10..+20 deg above horizontal)")
    print(f"Inside 114x69 lid:   {inside_footprint} (max|X|={max_abs_x*CUBIT_CM:.1f} cm, backEdge={back_world_z*CUBIT_CM:.1f} cm / 57.15 cm)")
    print(f"Tris (Body + Wings): {b_tris} + {w_tris} = {b_tris + w_tris}")
    print("========================================")


def export_lod(body_src, wings_src, body_tris, wings_tris, out_path, hand_tris=None):
    bpy.ops.object.select_all(action="DESELECT")

    def dup(src, new_name):
        m = src.data.copy()
        o = bpy.data.objects.new(new_name, m)
        bpy.context.collection.objects.link(o)
        o.matrix_world = src.matrix_world.copy()
        return o

    b = dup(body_src, "Cherub_Body")
    w = dup(wings_src, "Cherub_Wings")

    decimate_to_tris(b, body_tris, protect_z_min=1.03, hand_tris=hand_tris)
    mask = b.data.attributes.get("corrected_hand_mask")
    if mask is not None:
        kept = sum(len(p.vertices) - 2 for p in b.data.polygons
                   if sum(mask.data[i].value for i in p.vertices) / len(p.vertices) > 0.5)
        print(f"[003i] {os.path.basename(out_path)}: hands and wrists={kept} tris")
        b.data.attributes.remove(mask)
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
        ("cycles-05-face-front.png",    (0.32, -0.12, 0.96), (0.0, -0.52, 1.15)),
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
    garment_parts = build_garment_and_fillet(body, lm)
    apply_corrected_hands(body, head_parts + garment_parts)
    full_body = join_objects([body] + head_parts + garment_parts, "Cherub_Body_Master")
    set_smooth(full_body)

    wings = build_cherub_wings(full_body, lm)

    measure_cherub(full_body, wings, lm)

    export_lod(full_body, wings, body_tris=17000, wings_tris=13000, out_path=os.path.join(OUT_DIR, "cherub-high.glb"), hand_tris=3600)
    export_lod(full_body, wings, body_tris=8600,  wings_tris=5000,  out_path=os.path.join(OUT_DIR, "cherub-low.glb"), hand_tris=1600)

    if render_dir:
        render_cycles_tests(full_body, wings, render_dir)


if __name__ == "__main__":
    main()
