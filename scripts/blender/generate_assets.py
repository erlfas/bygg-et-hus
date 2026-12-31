r"""
Headless Blender 5.x Python asset generator for TEK17 Husguide 3D.
Generates realistic, lightweight glTF/GLB assets directly into public/models/:
  1. nordic_spruce.glb  — Botanical Norwegian spruce (Picea abies) with root flare, whorls & layered needle boughs
  2. nordic_birch.glb   — Graceful Norwegian silver birch (Betula pendula) with forked white trunk & airy leaf canopy
  3. worker_rigged.glb  — Sculpted, subdivision-smoothed, armature-rigged Norwegian construction worker
                          with 4 looping skeletal animations (Walk, Work, Kneel, Carry) & tintable trade materials.

Run headless:
  "C:\Program Files\Blender Foundation\Blender 5.3\blender.exe" --background --python scripts/blender/generate_assets.py -- --out public/models
"""

import math
import os
import random
import sys

import bmesh
import bpy
from mathutils import Euler, Matrix, Vector


def parse_out_dir() -> str:
    argv = sys.argv
    if "--" in argv:
        extra = argv[argv.index("--") + 1 :]
        if "--out" in extra:
            idx = extra.index("--out")
            if idx + 1 < len(extra):
                return os.path.abspath(extra[idx + 1])
    return os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", "public", "models"))


def reset_scene() -> None:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    # Remove any orphan datablocks
    for coll in (bpy.data.objects, bpy.data.meshes, bpy.data.materials, bpy.data.armatures, bpy.data.actions):
        for item in list(coll):
            coll.remove(item, do_unlink=True)


def make_pbr_mat(
    name: str,
    color_rgba,
    roughness: float = 0.75,
    metallic: float = 0.0,
    emission_rgba=None,
    emission_strength: float = 0.0,
    alpha: float = 1.0,
) -> bpy.types.Material:
    mat = bpy.data.materials.new(name=name)
    if not mat.node_tree:
        mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    if bsdf is None:
        bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Base Color"].default_value = color_rgba
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    if alpha < 0.999 and "Alpha" in bsdf.inputs:
        bsdf.inputs["Alpha"].default_value = alpha
        mat.blend_method = "BLEND" if hasattr(mat, "blend_method") else mat.blend_method
    if emission_rgba is not None and "Emission Color" in bsdf.inputs:
        bsdf.inputs["Emission Color"].default_value = emission_rgba
        if "Emission Strength" in bsdf.inputs:
            bsdf.inputs["Emission Strength"].default_value = emission_strength
    return mat


def set_smooth(obj: bpy.types.Object) -> None:
    mesh = obj.data
    if isinstance(mesh, bpy.types.Mesh):
        mesh.polygons.foreach_set("use_smooth", [True] * len(mesh.polygons))
        mesh.update()


def add_mesh_object(name: str, bm: bmesh.types.BMesh, mat: bpy.types.Material, smooth: bool = True) -> bpy.types.Object:
    mesh = bpy.data.meshes.new(name)
    bm.normal_update()
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    obj.data.materials.append(mat)
    if smooth:
        set_smooth(obj)
    return obj


def add_tapered_tube(
    bm: bmesh.types.BMesh,
    points: list,
    radii: list,
    sides: int = 8,
    cap_ends: bool = True,
    root_flare: float = 0.0,
) -> None:
    """Builds a smooth organic tapered tube along a 3D polyline inside an existing BMesh."""
    rings = []
    n_pts = len(points)
    for i, (pt, rad) in enumerate(zip(points, radii)):
        p = Vector(pt)
        if i == 0:
            tangent = (Vector(points[1]) - p).normalized()
        elif i == n_pts - 1:
            tangent = (p - Vector(points[i - 1])).normalized()
        else:
            tangent = (Vector(points[i + 1]) - Vector(points[i - 1])).normalized()
        if tangent.length < 1e-6:
            tangent = Vector((0, 0, 1))
        up_ref = Vector((1, 0, 0)) if abs(tangent.z) > 0.92 else Vector((0, 0, 1))
        side_a = tangent.cross(up_ref).normalized()
        side_b = tangent.cross(side_a).normalized()

        ring = []
        for s in range(sides):
            ang = (2.0 * math.pi * s) / sides
            r_local = rad
            if root_flare > 0.0 and i == 0:
                # 5 natural root buttress flutes around the base
                r_local *= 1.0 + root_flare * (0.5 + 0.5 * math.cos(ang * 5.0))
            offset = (side_a * math.cos(ang) + side_b * math.sin(ang)) * r_local
            ring.append(bm.verts.new(p + offset))
        rings.append(ring)

    for i in range(n_pts - 1):
        r0 = rings[i]
        r1 = rings[i + 1]
        for s in range(sides):
            sn = (s + 1) % sides
            try:
                bm.faces.new((r0[s], r0[sn], r1[sn], r1[s]))
            except ValueError:
                pass

    if cap_ends and len(rings) >= 2:
        try:
            bm.faces.new(list(reversed(rings[0])))
        except ValueError:
            pass
        try:
            bm.faces.new(rings[-1])
        except ValueError:
            pass


def add_organic_foliage_cluster(
    bm: bmesh.types.BMesh,
    center: Vector,
    scale_xyz: Vector,
    rot_euler: Euler,
    subdivisions: int,
    rng: random.Random,
    rough_amp: float = 0.22,
    flatten_bottom: bool = False,
) -> None:
    """Adds a ruffled organic foliage clump (spruce frond cluster or birch leaf spray) directly into a BMesh."""
    res = bmesh.ops.create_icosphere(bm, subdivisions=subdivisions, radius=1.0)
    verts = res["verts"]
    rot_mat = rot_euler.to_matrix().to_4x4()
    for v in verts:
        co = v.co.copy()
        # Deterministic organic ruffling so foliage looks leafy/needle-tufted rather than spherical
        wave = (
            math.sin(co.x * 5.3 + center.x * 3.1) * 0.45
            + math.cos(co.y * 6.1 + center.y * 2.7) * 0.35
            + math.sin(co.z * 4.7 + center.z * 3.9) * 0.20
        )
        jitter = 1.0 + rough_amp * (wave + (rng.random() - 0.5) * 0.65)
        co.x *= scale_xyz.x * jitter
        co.y *= scale_xyz.y * jitter
        co.z *= scale_xyz.z * jitter
        if flatten_bottom and co.z < 0.0:
            co.z *= 0.52
        v.co = center + (rot_mat @ co)


def export_glb(filepath: str, has_animations: bool = False) -> None:
    os.makedirs(os.path.dirname(filepath), exist_ok=True)
    bpy.ops.export_scene.gltf(
        filepath=filepath,
        export_format="GLB",
        export_yup=True,
        export_apply=not has_animations,
        export_animations=has_animations,
        export_animation_mode="NLA_TRACKS" if has_animations else "ACTIONS",
        export_optimize_animation_size=True,
        export_draco_mesh_compression_enable=False,
    )
    size_kb = os.path.getsize(filepath) / 1024.0
    print(f"[Blender Export] Wrote {filepath} ({size_kb:.1f} KB)")


# =============================================================================
# 1. NORWEGIAN SPRUCE TREE (Norsk Gran — Picea abies)
# =============================================================================
def build_nordic_spruce(out_dir: str) -> None:
    reset_scene()
    rng = random.Random(1705)

    mat_bark = make_pbr_mat("SpruceBark", (0.19, 0.125, 0.085, 1.0), roughness=0.95)
    mat_deep = make_pbr_mat("SpruceNeedleDeep", (0.052, 0.145, 0.082, 1.0), roughness=0.88)
    mat_mid = make_pbr_mat("SpruceNeedleMid", (0.072, 0.205, 0.105, 1.0), roughness=0.85)
    mat_light = make_pbr_mat("SpruceNeedleLight", (0.105, 0.275, 0.132, 1.0), roughness=0.82)
    mat_tip = make_pbr_mat("SpruceNeedleTip", (0.148, 0.335, 0.155, 1.0), roughness=0.78)

    bm_bark = bmesh.new()
    # Slightly curved organic trunk with flared Nordic root buttresses
    trunk_pts = [
        (0.0, 0.0, 0.0),
        (0.02, -0.01, 0.55),
        (0.04, 0.02, 1.65),
        (0.01, 0.03, 3.10),
        (-0.02, 0.01, 4.60),
        (0.0, 0.0, 6.05),
    ]
    trunk_rads = [0.21, 0.145, 0.115, 0.082, 0.048, 0.016]
    add_tapered_tube(bm_bark, trunk_pts, trunk_rads, sides=10, cap_ends=True, root_flare=0.38)

    bm_foliage = [bmesh.new(), bmesh.new(), bmesh.new(), bmesh.new()]

    # 15 botanical whorls from Z = 1.05 m to Z = 6.10 m with graceful drooping boughs & upturned tips
    n_whorls = 15
    for wi in range(n_whorls):
        t = wi / (n_whorls - 1)  # 0 at bottom, 1 at spire
        z_base = 1.08 + t * 4.92
        # Realistic Scandinavian spruce profile (full mid-lower skirt, sharp Nordic spire top)
        whorl_radius = (1.62 * (1.0 - t) ** 0.84) + 0.14
        n_boughs = max(4, int(round(7.5 - t * 3.5)))
        yaw_offset = wi * 1.18 + rng.uniform(-0.2, 0.2)

        for bi in range(n_boughs):
            ang = yaw_offset + (2.0 * math.pi * bi) / n_boughs + rng.uniform(-0.18, 0.18)
            b_len = whorl_radius * rng.uniform(0.86, 1.14)
            droop = (0.36 * (1.0 - t * 0.72)) * b_len
            dx, dy = math.cos(ang), math.sin(ang)

            # Woody branch limb
            p0 = Vector((0.0, 0.0, z_base))
            p1 = Vector((dx * b_len * 0.55, dy * b_len * 0.55, z_base - droop * 0.72))
            p2 = Vector((dx * b_len, dy * b_len, z_base - droop * 0.48 + 0.06))
            add_tapered_tube(
                bm_bark,
                [p0, p1, p2],
                [0.036 * (1.0 - t * 0.55), 0.022 * (1.0 - t * 0.5), 0.008],
                sides=5,
                cap_ends=False,
            )

            # Layered spruce needle frond pads along outer 75% of each drooping bough
            for seg_i, frac in enumerate((0.46, 0.78, 1.02)):
                if t > 0.78 and seg_i == 0:
                    continue
                pos = p0.lerp(p1, min(1.0, frac * 1.5)) if frac < 0.6 else p1.lerp(p2, (frac - 0.55) / 0.47)
                pos.z += 0.06 + (0.04 if seg_i == 2 else 0.0)
                sx = (0.42 - t * 0.24) * (1.12 - seg_i * 0.16)
                sy = (0.34 - t * 0.18) * (1.05 - seg_i * 0.14)
                sz = (0.19 - t * 0.09) * (1.08 - seg_i * 0.15)
                pitch = 0.28 * (1.0 - t * 0.6) - (0.14 if seg_i == 2 else 0.0)
                rot = Euler((0.0, pitch, ang), "XYZ")
                # Deep shaded green inside/low, sunlit conifer tip green outside/high
                shade_idx = min(3, max(0, int((t * 1.6 + seg_i * 0.85) + rng.uniform(-0.35, 0.45))))
                add_organic_foliage_cluster(
                    bm_foliage[shade_idx],
                    pos,
                    Vector((sx, sy, sz)),
                    rot,
                    subdivisions=1,
                    rng=rng,
                    rough_amp=0.28,
                    flatten_bottom=True,
                )

    # Pointed spruce spire crown at top
    add_organic_foliage_cluster(
        bm_foliage[3],
        Vector((0.0, 0.0, 6.22)),
        Vector((0.18, 0.18, 0.44)),
        Euler((0.0, 0.0, 0.0), "XYZ"),
        subdivisions=1,
        rng=rng,
        rough_amp=0.22,
    )

    add_mesh_object("Spruce_Trunk_Branches", bm_bark, mat_bark, smooth=True)
    for idx, (bm_f, mat_f) in enumerate(zip(bm_foliage, (mat_deep, mat_mid, mat_light, mat_tip))):
        if len(bm_f.verts) > 0:
            add_mesh_object(f"Spruce_Foliage_{idx}", bm_f, mat_f, smooth=False)
        else:
            bm_f.free()

    export_glb(os.path.join(out_dir, "nordic_spruce.glb"), has_animations=False)


# =============================================================================
# 2. NORWEGIAN SILVER BIRCH TREE (Hengebjørk — Betula pendula)
# =============================================================================
def build_nordic_birch(out_dir: str) -> None:
    reset_scene()
    rng = random.Random(2026)

    mat_white_bark = make_pbr_mat("BirchBarkWhite", (0.86, 0.85, 0.82, 1.0), roughness=0.84)
    mat_dark_bark = make_pbr_mat("BirchBarkDark", (0.14, 0.13, 0.12, 1.0), roughness=0.94)
    mat_leaf_sun = make_pbr_mat("BirchLeafSun", (0.31, 0.56, 0.21, 1.0), roughness=0.72)
    mat_leaf_mid = make_pbr_mat("BirchLeafMid", (0.23, 0.46, 0.17, 1.0), roughness=0.76)
    mat_leaf_shd = make_pbr_mat("BirchLeafShadow", (0.16, 0.35, 0.14, 1.0), roughness=0.80)

    bm_white = bmesh.new()
    bm_dark = bmesh.new()
    bm_leaves = [bmesh.new(), bmesh.new(), bmesh.new()]

    # Dark rough fissured basal bark collar (authentic Norwegian birch base!)
    add_tapered_tube(
        bm_dark,
        [(0.0, 0.0, 0.0), (0.02, -0.01, 0.42), (0.04, 0.01, 0.78)],
        [0.145, 0.112, 0.095],
        sides=10,
        cap_ends=True,
        root_flare=0.28,
    )

    # Graceful slightly sinuous papery white main trunk
    main_pts = [
        (0.035, 0.008, 0.72),
        (0.075, 0.04, 1.55),
        (0.04, 0.07, 2.35),
        (-0.02, 0.05, 3.25),
        (0.01, 0.02, 4.15),
    ]
    main_rads = [0.096, 0.084, 0.070, 0.052, 0.030]
    add_tapered_tube(bm_white, main_pts, main_rads, sides=9, cap_ends=True)

    # Authentic dark horizontal birch lenticel bark patches along trunk
    for z_band, rad_b in ((1.08, 0.092), (1.42, 0.087), (1.88, 0.080), (2.25, 0.073), (2.78, 0.062)):
        t_b = (z_band - 0.72) / (4.15 - 0.72)
        bx = 0.05 * math.sin(t_b * math.pi * 1.4)
        by = 0.05 * math.sin(t_b * math.pi)
        add_tapered_tube(
            bm_dark,
            [(bx, by, z_band - 0.035), (bx, by, z_band + 0.035)],
            [rad_b + 0.004, rad_b + 0.003],
            sides=9,
            cap_ends=False,
        )

    # Graceful ascending birch boughs & twig tips hosting airy sunlit leaf clusters
    branch_specs = [
        # (start_pt, mid_pt, end_pt, base_r)
        ((0.05, 0.06, 2.15), (0.68, 0.42, 2.95), (1.28, 0.76, 3.45), 0.046),
        ((0.04, 0.06, 2.30), (-0.64, 0.48, 3.12), (-1.22, 0.85, 3.68), 0.044),
        ((0.02, 0.06, 2.55), (0.28, -0.74, 3.32), (0.58, -1.26, 3.82), 0.042),
        ((-0.01, 0.05, 2.85), (-0.58, -0.58, 3.65), (-1.08, -1.02, 4.18), 0.038),
        ((0.0, 0.04, 3.20), (0.72, -0.18, 4.05), (1.16, -0.32, 4.55), 0.034),
        ((-0.01, 0.04, 3.45), (-0.36, 0.62, 4.35), (-0.68, 0.96, 4.88), 0.032),
        ((0.01, 0.02, 3.85), (0.35, 0.42, 4.65), (0.52, 0.66, 5.20), 0.026),
        ((0.01, 0.02, 4.00), (-0.28, -0.26, 4.82), (-0.42, -0.45, 5.38), 0.024),
        ((0.01, 0.02, 4.12), (0.04, 0.05, 4.95), (0.02, 0.02, 5.55), 0.022),
    ]

    for b_idx, (p0, p1, p2, r0) in enumerate(branch_specs):
        v0, v1, v2 = Vector(p0), Vector(p1), Vector(p2)
        add_tapered_tube(bm_white, [v0, v1, v2], [r0, r0 * 0.62, 0.010], sides=6, cap_ends=False)

        # Secondary forked sub-branch off each limb
        side_ang = b_idx * 1.9 + 0.7
        sub_tip = v1 + Vector((math.cos(side_ang) * 0.68, math.sin(side_ang) * 0.68, 0.55))
        add_tapered_tube(bm_white, [v1, (v1 + sub_tip) * 0.5 + Vector((0, 0, 0.1)), sub_tip], [r0 * 0.52, r0 * 0.3, 0.008], sides=5, cap_ends=False)

        # Airy birch foliage clusters clustered right around real branch & sub-branch tips!
        for tip_pos, base_rad in ((v2, 0.58), (sub_tip, 0.50), (v1.lerp(v2, 0.55), 0.46)):
            for ci in range(2):
                jitter = Vector((rng.uniform(-0.28, 0.28), rng.uniform(-0.28, 0.28), rng.uniform(-0.18, 0.22)))
                c_pos = tip_pos + jitter
                sc = Vector((
                    base_rad * rng.uniform(0.85, 1.25),
                    base_rad * rng.uniform(0.85, 1.25),
                    base_rad * rng.uniform(0.72, 1.05),
                ))
                shade = 0 if c_pos.z > 4.45 else (1 if c_pos.z > 3.55 else 2)
                if rng.random() < 0.25:
                    shade = max(0, shade - 1)
                add_organic_foliage_cluster(
                    bm_leaves[shade],
                    c_pos,
                    sc,
                    Euler((rng.uniform(-0.3, 0.3), rng.uniform(-0.3, 0.3), rng.uniform(0, 6.28)), "XYZ"),
                    subdivisions=1,
                    rng=rng,
                    rough_amp=0.30,
                )

    add_mesh_object("Birch_Trunk_White", bm_white, mat_white_bark, smooth=True)
    add_mesh_object("Birch_Bark_Dark", bm_dark, mat_dark_bark, smooth=True)
    for idx, (bm_l, mat_l) in enumerate(zip(bm_leaves, (mat_leaf_sun, mat_leaf_mid, mat_leaf_shd))):
        add_mesh_object(f"Birch_Canopy_{idx}", bm_l, mat_l, smooth=False)

    export_glb(os.path.join(out_dir, "nordic_birch.glb"), has_animations=False)


# =============================================================================
# 3. RIGGED & ANIMATED NORWEGIAN CONSTRUCTION WORKER (Continuous Skinned Mesh + 4 NLA Clips)
# =============================================================================
def create_mesh_part(
    name: str,
    bm: bmesh.types.BMesh,
    mat: bpy.types.Material,
    subdiv_levels: int = 0,
) -> bpy.types.Object:
    mesh = bpy.data.meshes.new(name)
    bm.normal_update()
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    obj.data.materials.append(mat)
    if subdiv_levels > 0:
        mod_s = obj.modifiers.new(name="Subsurf", type="SUBSURF")
        mod_s.levels = subdiv_levels
        mod_s.render_levels = subdiv_levels
        bpy.context.view_layer.objects.active = obj
        obj.select_set(True)
        bpy.ops.object.modifier_apply(modifier=mod_s.name)
        obj.select_set(False)
    set_smooth(obj)
    return obj


def make_lofted_bm(ring_specs: list, segs: int = 16, cap_bottom: bool = True, cap_top: bool = True) -> bmesh.types.BMesh:
    """
    Lofts a smooth, watertight anatomical mesh through cross-section rings:
    each ring_spec is (cx, cy, cz, rx, ry, sq_power) where sq_power in (0.75..1.0) shapes
    a superellipse (1.0 = ellipse, 0.78 = tailored rounded-box work jacket/boot).
    """
    bm = bmesh.new()
    rings = []
    for cx, cy, cz, rx, ry, sq in ring_specs:
        ring = []
        for s in range(segs):
            ang = (2.0 * math.pi * s) / segs
            ca = math.cos(ang)
            sa = math.sin(ang)
            sx = math.copysign(abs(ca) ** sq, ca) * rx
            sy = math.copysign(abs(sa) ** sq, sa) * ry
            ring.append(bm.verts.new(Vector((cx + sx, cy + sy, cz))))
        rings.append(ring)

    for i in range(len(rings) - 1):
        r0, r1 = rings[i], rings[i + 1]
        for s in range(segs):
            sn = (s + 1) % segs
            bm.faces.new((r0[s], r0[sn], r1[sn], r1[s]))

    if cap_bottom and len(rings) >= 2:
        bm.faces.new(list(reversed(rings[0])))
    if cap_top and len(rings) >= 2:
        bm.faces.new(rings[-1])
    return bm


def make_box_bm(center, size, taper_top_x=1.0, taper_top_y=1.0, taper_bot_x=1.0, taper_bot_y=1.0) -> bmesh.types.BMesh:
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    cx, cy, cz = center
    sx, sy, sz = size
    for v in bm.verts:
        is_top = v.co.z > 0
        tx = taper_top_x if is_top else taper_bot_x
        ty = taper_top_y if is_top else taper_bot_y
        v.co.x = cx + v.co.x * sx * tx
        v.co.y = cy + v.co.y * sy * ty
        v.co.z = cz + v.co.z * sz
    return bm


def make_sphere_bm(center, radii, segs=16, rings=12) -> bmesh.types.BMesh:
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=segs, v_segments=rings, radius=1.0)
    cx, cy, cz = center
    rx, ry, rz = radii
    for v in bm.verts:
        v.co.x = cx + v.co.x * rx
        v.co.y = cy + v.co.y * ry
        v.co.z = cz + v.co.z * rz
    return bm


def make_cyl_bm(center, r_top, r_bot, depth, segs=14, rot_euler=(0, 0, 0)) -> bmesh.types.BMesh:
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=segs, radius1=r_bot, radius2=r_top, depth=depth)
    rot_m = Euler(rot_euler, "XYZ").to_matrix().to_4x4()
    c = Vector(center)
    for v in bm.verts:
        v.co = c + (rot_m @ v.co)
    return bm


def smooth_blend_z(z: float, z0: float, z1: float) -> float:
    if z <= z0:
        return 0.0
    if z >= z1:
        return 1.0
    u = (z - z0) / (z1 - z0)
    return u * u * (3.0 - 2.0 * u)


def build_rigged_worker(out_dir: str) -> None:
    """
    Builds a 1.76 m Scandinavian construction worker with CONTINUOUS lofted garments
    (zero waist gaps, zero exposed ball-joint capsules, sculpted S3 boots, smooth skeletal skinning).
    Faces -Y in Blender (= +Z forward in Three.js glTF), feet soles flush at Z = 0.00.
    """
    reset_scene()

    # Named materials — GlbWorkerModel.tsx tints JacketMat, PantsMat, HelmetMat, AccentMat per trade!
    mat_jacket = make_pbr_mat("JacketMat", (0.92, 0.70, 0.03, 1.0), roughness=0.68)
    mat_pants = make_pbr_mat("PantsMat", (0.14, 0.18, 0.25, 1.0), roughness=0.80)
    mat_helmet = make_pbr_mat("HelmetMat", (0.97, 0.98, 0.99, 1.0), roughness=0.22, metallic=0.05)
    mat_accent = make_pbr_mat("AccentMat", (0.98, 0.80, 0.08, 1.0), roughness=0.35)
    mat_skin = make_pbr_mat("SkinMat", (0.88, 0.68, 0.56, 1.0), roughness=0.58)
    mat_hair = make_pbr_mat("HairMat", (0.22, 0.16, 0.11, 1.0), roughness=0.85)
    mat_dark = make_pbr_mat("DarkTrimMat", (0.09, 0.11, 0.15, 1.0), roughness=0.72)
    mat_reflective = make_pbr_mat(
        "ReflectiveMat",
        (0.90, 0.94, 0.98, 1.0),
        roughness=0.22,
        metallic=0.62,
        emission_rgba=(0.82, 0.88, 0.96, 1.0),
        emission_strength=0.16,
    )
    mat_leather = make_pbr_mat("LeatherMat", (0.34, 0.18, 0.08, 1.0), roughness=0.70)
    mat_boot = make_pbr_mat("BootMat", (0.12, 0.10, 0.09, 1.0), roughness=0.60)
    mat_glove = make_pbr_mat("GloveMat", (0.16, 0.19, 0.24, 1.0), roughness=0.76)
    mat_metal = make_pbr_mat("MetalMat", (0.76, 0.80, 0.84, 1.0), roughness=0.26, metallic=0.88)
    mat_eye_w = make_pbr_mat("EyeWhiteMat", (0.96, 0.97, 0.98, 1.0), roughness=0.25)
    mat_glass = make_pbr_mat("SafetyGlassMat", (0.78, 0.92, 0.98, 1.0), roughness=0.08, metallic=0.1, alpha=0.38)

    # -------------------------------------------------------------------------
    # 1. ARMATURE (17-bone articulated human skeleton)
    # -------------------------------------------------------------------------
    arm_data = bpy.data.armatures.new("WorkerRig")
    arm_obj = bpy.data.objects.new("WorkerArmature", arm_data)
    bpy.context.scene.collection.objects.link(arm_obj)
    bpy.context.view_layer.objects.active = arm_obj
    bpy.ops.object.mode_set(mode="EDIT")

    eb = arm_data.edit_bones

    def add_bone(name, head, tail, parent_name=None, connected=False):
        b = eb.new(name)
        b.head = Vector(head)
        b.tail = Vector(tail)
        if parent_name:
            b.parent = eb[parent_name]
            b.use_connect = connected
        return b

    add_bone("Pelvis", (0.0, 0.0, 0.89), (0.0, 0.0, 1.04))
    add_bone("Spine", (0.0, 0.0, 1.04), (0.0, 0.0, 1.26), "Pelvis", True)
    add_bone("Chest", (0.0, 0.0, 1.26), (0.0, 0.0, 1.44), "Spine", True)
    add_bone("Neck", (0.0, 0.0, 1.44), (0.0, 0.0, 1.51), "Chest", True)
    add_bone("Head", (0.0, 0.0, 1.51), (0.0, 0.0, 1.76), "Neck", True)

    for side, sx in (("L", -1.0), ("R", 1.0)):
        add_bone(f"UpperArm_{side}", (sx * 0.228, 0.0, 1.38), (sx * 0.228, 0.0, 1.12), "Chest")
        add_bone(f"Forearm_{side}", (sx * 0.228, 0.0, 1.12), (sx * 0.228, -0.015, 0.87), f"UpperArm_{side}", True)
        add_bone(f"Hand_{side}", (sx * 0.228, -0.015, 0.87), (sx * 0.228, -0.035, 0.77), f"Forearm_{side}", True)

    for side, sx in (("L", -1.0), ("R", 1.0)):
        add_bone(f"Thigh_{side}", (sx * 0.102, 0.0, 0.87), (sx * 0.102, 0.0, 0.48), "Pelvis")
        add_bone(f"Shin_{side}", (sx * 0.102, 0.0, 0.48), (sx * 0.102, 0.0, 0.10), f"Thigh_{side}", True)
        add_bone(f"Foot_{side}", (sx * 0.102, 0.0, 0.10), (sx * 0.102, -0.13, 0.02), f"Shin_{side}", True)

    # Lock every bone's local +X axis strictly to world (+1, 0, 0) so sagittal pitch (rotation_euler.x)
    # ALWAYS swings arms & legs forward/upward (-Y/+Z) instead of twisting 90 deg sideways!
    world_x = Vector((1.0, 0.0, 0.0))
    for b in eb:
        z_target = world_x.cross(b.y_axis)
        if z_target.length > 1e-5:
            b.align_roll(z_target)

    bpy.ops.object.mode_set(mode="OBJECT")

    # Store (obj, weight_fn) where weight_fn(v_co) -> dict[bone_name, weight]
    parts_weighted = []

    def reg_rigid(obj: bpy.types.Object, bone_name: str):
        parts_weighted.append((obj, lambda _co, bn=bone_name: {bn: 1.0}))

    def reg_weighted(obj: bpy.types.Object, weight_fn):
        parts_weighted.append((obj, weight_fn))

    # -------------------------------------------------------------------------
    # 2. CONTINUOUS TAILORED TORSO & WORK JACKET (ZERO WAIST GAP!)
    # -------------------------------------------------------------------------
    # Continuous Pelvis trousers block from crotch (Z=0.80) smoothly up under jacket hem (Z=0.98)
    pelvis_rings = [
        (0.0, 0.0, 0.80, 0.155, 0.095, 0.84),
        (0.0, 0.0, 0.86, 0.172, 0.106, 0.84),
        (0.0, 0.0, 0.92, 0.170, 0.104, 0.84),
        (0.0, 0.0, 0.98, 0.164, 0.100, 0.84),
    ]
    reg_rigid(create_mesh_part("Pelvis_Pants", make_lofted_bm(pelvis_rings, 18), mat_pants), "Pelvis")

    # Continuous Sculpted Norwegian Hi-Vis Work Jacket (Z = 0.93 hem overlapping pelvis up to Z = 1.445 shoulders!)
    jacket_rings = [
        (0.0, 0.0, 0.93, 0.180, 0.114, 0.82),
        (0.0, 0.0, 0.99, 0.176, 0.112, 0.82),
        (0.0, 0.0, 1.07, 0.174, 0.110, 0.82),
        (0.0, 0.0, 1.16, 0.184, 0.115, 0.82),
        (0.0, 0.0, 1.25, 0.200, 0.122, 0.82),
        (0.0, 0.0, 1.34, 0.214, 0.122, 0.84),
        (0.0, 0.0, 1.41, 0.206, 0.110, 0.86),
        (0.0, 0.0, 1.445, 0.140, 0.088, 0.92),
    ]

    def torso_weights(co: Vector):
        z = co.z
        if z < 1.00:
            w_sp = smooth_blend_z(z, 0.93, 1.02)
            return {"Pelvis": 1.0 - w_sp, "Spine": w_sp}
        elif z < 1.22:
            w_ch = smooth_blend_z(z, 1.16, 1.28)
            return {"Spine": 1.0 - w_ch, "Chest": w_ch}
        else:
            w_ch = smooth_blend_z(z, 1.18, 1.30)
            return {"Spine": max(0.0, 1.0 - w_ch), "Chest": min(1.0, w_ch)}

    reg_weighted(create_mesh_part("Jacket_Torso", make_lofted_bm(jacket_rings, 20), mat_jacket), torso_weights)

    # Flush EN ISO 20471 Silver Reflective Bands wrapping tightly (+5 mm) around lower & upper jacket!
    hivis_low = [
        (0.0, 0.0, 1.055, 0.179, 0.115, 0.82),
        (0.0, 0.0, 1.098, 0.181, 0.116, 0.82),
    ]
    hivis_high = [
        (0.0, 0.0, 1.215, 0.201, 0.124, 0.82),
        (0.0, 0.0, 1.258, 0.206, 0.127, 0.82),
    ]
    reg_weighted(create_mesh_part("HiVis_Band_Low", make_lofted_bm(hivis_low, 20, False, False), mat_reflective), torso_weights)
    reg_weighted(create_mesh_part("HiVis_Band_High", make_lofted_bm(hivis_high, 20, False, False), mat_reflective), torso_weights)

    # Sleek Dark Cordura Collar & Front Storm-Flap Zipper (flush on front -Y chest, zero protruding back boxes!)
    collar_rings = [
        (0.0, 0.0, 1.425, 0.092, 0.084, 0.94),
        (0.0, 0.0, 1.475, 0.078, 0.074, 0.96),
    ]
    reg_rigid(create_mesh_part("JacketCollar", make_lofted_bm(collar_rings, 16), mat_dark), "Neck")
    reg_rigid(create_mesh_part("NeckSkin", make_cyl_bm((0, 0.0, 1.49), 0.056, 0.062, 0.085, 14), mat_skin), "Neck")
    reg_weighted(create_mesh_part("FrontZipper", make_box_bm((0, -0.119, 1.19), (0.024, 0.012, 0.44)), mat_dark), torso_weights)

    # Contoured Leather Carpenter Tool Belt & Compact Hip Pouches hugging waist at Z = 0.955
    belt_rings = [
        (0.0, 0.0, 0.935, 0.186, 0.120, 0.82),
        (0.0, 0.0, 0.980, 0.186, 0.120, 0.82),
    ]
    reg_rigid(create_mesh_part("ToolBelt", make_lofted_bm(belt_rings, 20, False, False), mat_leather), "Pelvis")
    reg_rigid(create_mesh_part("BeltBuckle", make_box_bm((0, -0.124, 0.958), (0.062, 0.014, 0.048)), mat_metal), "Pelvis")
    reg_rigid(create_mesh_part("Pouch_L", make_box_bm((-0.190, -0.01, 0.905), (0.044, 0.095, 0.115), 1.0, 1.0, 0.82, 0.85), mat_leather), "Pelvis")
    reg_rigid(create_mesh_part("Pouch_R", make_box_bm((0.190, -0.01, 0.905), (0.044, 0.095, 0.115), 1.0, 1.0, 0.82, 0.85), mat_leather), "Pelvis")
    reg_rigid(create_mesh_part("TapeMeasure", make_box_bm((0.135, -0.125, 0.942), (0.044, 0.028, 0.052)), mat_accent), "Pelvis")

    # -------------------------------------------------------------------------
    # 3. HEAD, FACIAL FEATURES, SAFETY GLASSES & EN 397 HARD HAT WITH EARMUFFS
    # -------------------------------------------------------------------------
    reg_rigid(create_mesh_part("HeadBase", make_sphere_bm((0, -0.008, 1.605), (0.095, 0.104, 0.116), 18, 14), mat_skin), "Head")
    reg_rigid(create_mesh_part("JawChin", make_sphere_bm((0, -0.036, 1.545), (0.062, 0.066, 0.054), 14, 10), mat_skin), "Head")
    reg_rigid(create_mesh_part("Nose", make_sphere_bm((0, -0.110, 1.595), (0.015, 0.022, 0.024), 10, 8), mat_skin), "Head")
    reg_rigid(create_mesh_part("Ear_L", make_sphere_bm((-0.095, 0.0, 1.602), (0.015, 0.022, 0.030), 10, 8), mat_skin), "Head")
    reg_rigid(create_mesh_part("Ear_R", make_sphere_bm((0.095, 0.0, 1.602), (0.015, 0.022, 0.030), 10, 8), mat_skin), "Head")
    # Clean rear hair cap covering the entire back of the skull (never looks like a backward face!)
    bm_hair = bmesh.new()
    bmesh.ops.create_uvsphere(bm_hair, u_segments=18, v_segments=12, radius=1.0)
    for v in list(bm_hair.verts):
        if v.co.y < -0.18 or v.co.z < -0.62:
            bm_hair.verts.remove(v)
    for v in bm_hair.verts:
        v.co.x *= 0.100
        v.co.y = 0.004 + v.co.y * 0.106
        v.co.z = 1.615 + v.co.z * 0.114
    reg_rigid(create_mesh_part("HairBack", bm_hair, mat_hair), "Head")
    reg_rigid(create_mesh_part("Beard", make_sphere_bm((0, -0.044, 1.540), (0.064, 0.064, 0.048), 14, 10), mat_hair), "Head")
    for sx in (-1.0, 1.0):
        reg_rigid(create_mesh_part(f"EyeW_{sx}", make_sphere_bm((sx * 0.035, -0.098, 1.622), (0.014, 0.009, 0.011), 10, 8), mat_eye_w), "Head")
        reg_rigid(create_mesh_part(f"Pupil_{sx}", make_sphere_bm((sx * 0.035, -0.105, 1.622), (0.007, 0.006, 0.007), 8, 6), mat_dark), "Head")
        reg_rigid(create_mesh_part(f"Brow_{sx}", make_box_bm((sx * 0.035, -0.104, 1.643), (0.034, 0.010, 0.009)), mat_hair), "Head")
    reg_rigid(create_mesh_part("SafetyGlasses", make_box_bm((0, -0.115, 1.622), (0.140, 0.014, 0.038)), mat_glass), "Head")
    for sx in (-1.0, 1.0):
        reg_rigid(create_mesh_part(f"GlassArm_{sx}", make_box_bm((sx * 0.084, -0.052, 1.626), (0.008, 0.110, 0.010)), mat_dark), "Head")

    # Contoured EN 397 Hard Hat Shell, Forward-Only Visor Peak (-Y), Crown Rib, Rear Ratchet Harness & Peltor Earmuffs
    bm_helm = bmesh.new()
    bmesh.ops.create_uvsphere(bm_helm, u_segments=24, v_segments=14, radius=1.0)
    for v in list(bm_helm.verts):
        if v.co.z < -0.16:
            bm_helm.verts.remove(v)
    for v in bm_helm.verts:
        v.co.x *= 0.122
        v.co.y *= 0.135
        v.co.z = 1.655 + v.co.z * 0.115
    reg_rigid(create_mesh_part("HelmetShell", bm_helm, mat_helmet), "Head")
    # Forward-only visor peak projecting cleanly at -Y (front)
    reg_rigid(create_mesh_part("HelmetBrim", make_box_bm((0, -0.138, 1.646), (0.165, 0.082, 0.012), 0.85, 1.0, 0.92, 1.0), mat_helmet), "Head")
    reg_rigid(create_mesh_part("HelmetRib", make_box_bm((0, -0.004, 1.755), (0.034, 0.195, 0.022), 0.78, 0.88, 1.0, 1.0), mat_helmet), "Head")
    # Unmistakable EN 397 dark rear suspension cradle & adjustment ratchet dial on back (+Y) of helmet!
    reg_rigid(create_mesh_part("HelmetRearCradle", make_box_bm((0, 0.112, 1.622), (0.115, 0.022, 0.036)), mat_dark), "Head")
    reg_rigid(create_mesh_part("HelmetRatchetDial", make_cyl_bm((0, 0.125, 1.622), 0.024, 0.024, 0.016, 12, (math.pi / 2, 0, 0)), mat_accent), "Head")
    for sx in (-1.0, 1.0):
        reg_rigid(create_mesh_part(f"MuffCup_{sx}", make_sphere_bm((sx * 0.118, 0.0, 1.602), (0.026, 0.042, 0.054), 12, 10), mat_accent), "Head")
        reg_rigid(create_mesh_part(f"MuffPad_{sx}", make_sphere_bm((sx * 0.103, 0.0, 1.602), (0.015, 0.044, 0.056), 12, 10), mat_dark), "Head")
        reg_rigid(create_mesh_part(f"MuffWire_{sx}", make_cyl_bm((sx * 0.126, 0.0, 1.635), 0.005, 0.005, 0.065, 8), mat_metal), "Head")

    # -------------------------------------------------------------------------
    # 4. CONTINUOUS SCULPTED SLEEVES (SHOULDER -> ELBOW -> WRIST, ZERO BALL JOINTS!)
    # -------------------------------------------------------------------------
    for side, sx in (("L", -1.0), ("R", 1.0)):
        sleeve_rings = [
            (sx * 0.185, 0.0, 1.405, 0.068, 0.072, 0.96),
            (sx * 0.218, 0.0, 1.355, 0.064, 0.066, 0.96),
            (sx * 0.230, 0.0, 1.240, 0.058, 0.060, 0.96),
            (sx * 0.235, -0.002, 1.120, 0.053, 0.055, 0.96),
            (sx * 0.235, -0.008, 1.000, 0.050, 0.052, 0.96),
            (sx * 0.235, -0.015, 0.885, 0.042, 0.044, 0.96),
        ]

        def arm_weights(co: Vector, s_tag=side):
            z = co.z
            if z > 1.34:
                w_u = smooth_blend_z(1.41 - z, 0.0, 0.08)
                return {"Chest": 1.0 - w_u, f"UpperArm_{s_tag}": w_u}
            w_f = smooth_blend_z(1.16 - z, 0.0, 0.09)
            return {f"UpperArm_{s_tag}": 1.0 - w_f, f"Forearm_{s_tag}": w_f}

        reg_weighted(create_mesh_part(f"Sleeve_{side}", make_lofted_bm(sleeve_rings, 14), mat_jacket), arm_weights)
        # Flush sleeve reflective cuff band
        reg_rigid(create_mesh_part(f"SleeveReflect_{side}", make_cyl_bm((sx * 0.231, 0.0, 1.22), 0.061, 0.059, 0.036, 14), mat_reflective), f"UpperArm_{side}")
        reg_rigid(create_mesh_part(f"WristCuff_{side}", make_cyl_bm((sx * 0.235, -0.015, 0.892), 0.046, 0.044, 0.032, 14), mat_dark), f"Forearm_{side}")
        # Sculpted work-gloved hand & thumb
        hand_rings = [
            (sx * 0.235, -0.016, 0.878, 0.036, 0.042, 0.88),
            (sx * 0.235, -0.022, 0.835, 0.034, 0.044, 0.86),
            (sx * 0.235, -0.026, 0.785, 0.026, 0.034, 0.88),
        ]
        reg_rigid(create_mesh_part(f"Glove_{side}", make_lofted_bm(hand_rings, 12), mat_glove), f"Hand_{side}")
        reg_rigid(create_mesh_part(f"Thumb_{side}", make_sphere_bm((sx * 0.208, -0.044, 0.838), (0.016, 0.022, 0.020), 10, 8), mat_glove), f"Hand_{side}")

    # -------------------------------------------------------------------------
    # 5. CONTINUOUS TAILORED WORK TROUSERS + FLUSH KNEE PADS + SCULPTED S3 BOOTS
    # -------------------------------------------------------------------------
    for side, sx in (("L", -1.0), ("R", 1.0)):
        leg_rings = [
            (sx * 0.102, 0.0, 0.880, 0.088, 0.094, 0.92),
            (sx * 0.102, 0.0, 0.720, 0.082, 0.086, 0.94),
            (sx * 0.102, 0.0, 0.560, 0.074, 0.078, 0.94),
            (sx * 0.102, 0.0, 0.480, 0.070, 0.074, 0.94),
            (sx * 0.102, 0.0, 0.340, 0.066, 0.070, 0.94),
            (sx * 0.102, 0.0, 0.180, 0.058, 0.062, 0.94),
            (sx * 0.102, 0.0, 0.095, 0.054, 0.058, 0.94),
        ]

        def leg_weights(co: Vector, s_tag=side):
            z = co.z
            if z > 0.80:
                w_t = smooth_blend_z(0.88 - z, 0.0, 0.08)
                return {"Pelvis": 1.0 - w_t, f"Thigh_{s_tag}": w_t}
            w_s = smooth_blend_z(0.52 - z, 0.0, 0.09)
            return {f"Thigh_{s_tag}": 1.0 - w_s, f"Shin_{s_tag}": w_s}

        reg_weighted(create_mesh_part(f"TrouserLeg_{side}", make_lofted_bm(leg_rings, 14), mat_pants), leg_weights)
        # Curved Cordura Knee Pad hugging front of knee cleanly (zero sticking-out box!)
        kp_rings = [
            (sx * 0.102, -0.056, 0.415, 0.052, 0.022, 0.86),
            (sx * 0.102, -0.066, 0.475, 0.056, 0.024, 0.86),
            (sx * 0.102, -0.056, 0.535, 0.052, 0.022, 0.86),
        ]
        reg_rigid(create_mesh_part(f"KneePad_{side}", make_lofted_bm(kp_rings, 12), mat_dark), f"Shin_{side}")

        # Contoured Sculpted S3 Lace-Up Work Boot (flush sole at Z = 0.000, natural tapered toe!)
        boot_sole_rings = [
            (sx * 0.102, -0.044, 0.000, 0.056, 0.120, 0.82),
            (sx * 0.102, -0.044, 0.026, 0.055, 0.118, 0.84),
        ]
        boot_upper_rings = [
            (sx * 0.102, -0.042, 0.024, 0.052, 0.112, 0.86),
            (sx * 0.102, -0.036, 0.064, 0.050, 0.098, 0.90),
            (sx * 0.102, -0.008, 0.108, 0.054, 0.062, 0.94),
            (sx * 0.102, -0.004, 0.132, 0.056, 0.060, 0.94),
        ]
        reg_rigid(create_mesh_part(f"BootSole_{side}", make_lofted_bm(boot_sole_rings, 14), mat_dark), f"Foot_{side}")
        reg_rigid(create_mesh_part(f"BootUpper_{side}", make_lofted_bm(boot_upper_rings, 14), mat_boot), f"Foot_{side}")
        reg_rigid(create_mesh_part(f"BootToeCap_{side}", make_sphere_bm((sx * 0.102, -0.122, 0.048), (0.048, 0.042, 0.032), 12, 8), mat_dark), f"Foot_{side}")

    # -------------------------------------------------------------------------
    # 6. ASSIGN SMOOTH VERTEX WEIGHTS & JOIN INTO ONE CLEAN SKINNED MESH
    # -------------------------------------------------------------------------
    all_bone_names = [b.name for b in arm_obj.data.bones]
    for obj, w_fn in parts_weighted:
        vgs = {}
        for v in obj.data.vertices:
            weights = w_fn(v.co)
            for bname, wval in weights.items():
                if wval <= 1e-4 or bname not in all_bone_names:
                    continue
                if bname not in vgs:
                    vgs[bname] = obj.vertex_groups.new(name=bname)
                vgs[bname].add([v.index], wval, "REPLACE")

    bpy.ops.object.select_all(action="DESELECT")
    for obj, _ in parts_weighted:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = parts_weighted[0][0]
    bpy.ops.object.join()
    worker_mesh_obj = bpy.context.view_layer.objects.active
    worker_mesh_obj.name = "NorwegianWorkerMesh"

    worker_mesh_obj.parent = arm_obj
    arm_mod = worker_mesh_obj.modifiers.new(name="Armature", type="ARMATURE")
    arm_mod.object = arm_obj

    # -------------------------------------------------------------------------
    # 7. BAKE 4 NATURAL LOOPING SKELETAL ANIMATIONS INTO NLA TRACKS
    #    (Walk, Work, Kneel, Carry) — auto-detected by GlbWorkerModel.tsx!
    # -------------------------------------------------------------------------
    bpy.ops.object.select_all(action="DESELECT")
    arm_obj.select_set(True)
    bpy.context.view_layer.objects.active = arm_obj
    bpy.ops.object.mode_set(mode="POSE")

    for pb in arm_obj.pose.bones:
        pb.rotation_mode = "XYZ"

    def clear_pose():
        for pb in arm_obj.pose.bones:
            pb.location = (0.0, 0.0, 0.0)
            pb.rotation_euler = (0.0, 0.0, 0.0)

    def key_all(frame: int):
        for pb in arm_obj.pose.bones:
            pb.keyframe_insert(data_path="rotation_euler", frame=frame)
            if pb.name == "Pelvis":
                pb.keyframe_insert(data_path="location", frame=frame)

    def create_nla_clip(clip_name: str, frames: int, pose_fn):
        if arm_obj.animation_data is None:
            arm_obj.animation_data_create()
        action = bpy.data.actions.new(name=clip_name)
        arm_obj.animation_data.action = action
        clear_pose()
        for f in range(1, frames + 1):
            t = (f - 1) / (frames - 1)
            clear_pose()
            pose_fn(arm_obj.pose.bones, t)
            key_all(f)
        track = arm_obj.animation_data.nla_tracks.new()
        track.name = clip_name
        strip = track.strips.new(clip_name, 1, action)
        strip.action_frame_start = 1
        strip.action_frame_end = frames
        if hasattr(strip, "action_slot") and len(action.slots) > 0:
            strip.action_slot = action.slots[0]
        arm_obj.animation_data.action = None

    # Clip 1: Walk (natural alternating stride — in Blender, -Y is FORWARD:
    #   upward bones Pelvis/Spine/Chest/Head: +X leans FORWARD (-Y), -X leans BACKWARD (+Y)
    #   downward bones Thigh/Shin/UpperArm/Forearm: -X swings FORWARD (-Y), +X bends BACKWARD (+Y)!)
    def pose_walk(pb, t):
        ph = t * 2.0 * math.pi
        s = math.sin(ph)
        c = math.cos(ph)
        pb["Pelvis"].location = (0.0, abs(s) * 0.028, 0.0)
        pb["Pelvis"].rotation_euler = (0.04, 0.0, s * 0.05)
        pb["Spine"].rotation_euler = (0.03, 0.0, -s * 0.04)
        pb["Chest"].rotation_euler = (0.02, 0.0, -s * 0.05)
        pb["Head"].rotation_euler = (-0.02, 0.0, s * 0.03)
        pb["Thigh_L"].rotation_euler = (-s * 0.48, 0.0, 0.0)
        pb["Shin_L"].rotation_euler = (max(0.0, -c) * 0.62 + 0.06, 0.0, 0.0)
        pb["Foot_L"].rotation_euler = (-max(0.0, s) * 0.16, 0.0, 0.0)
        pb["Thigh_R"].rotation_euler = (s * 0.48, 0.0, 0.0)
        pb["Shin_R"].rotation_euler = (max(0.0, c) * 0.62 + 0.06, 0.0, 0.0)
        pb["Foot_R"].rotation_euler = (-max(0.0, -s) * 0.16, 0.0, 0.0)
        pb["UpperArm_L"].rotation_euler = (s * 0.36, 0.0, 0.06)
        pb["Forearm_L"].rotation_euler = (-0.24 - max(0.0, -s) * 0.18, 0.0, 0.0)
        pb["UpperArm_R"].rotation_euler = (-s * 0.36, 0.0, -0.06)
        pb["Forearm_R"].rotation_euler = (-0.24 - max(0.0, s) * 0.18, 0.0, 0.0)

    # Clip 2: Work (natural forward-leaning bent-elbow craftsman hammering/drilling IN FRONT at -Y!)
    def pose_work(pb, t):
        ph = t * 2.0 * math.pi
        strike = math.sin(ph)
        pb["Pelvis"].location = (0.0, -0.02 + strike * 0.006, 0.0)
        pb["Spine"].rotation_euler = (0.10 + strike * 0.03, 0.0, -0.05)
        pb["Chest"].rotation_euler = (0.08, 0.0, -0.08 + strike * 0.06)
        pb["Head"].rotation_euler = (0.08 - strike * 0.02, 0.0, 0.04)
        pb["Thigh_L"].rotation_euler = (-0.10, 0.0, -0.05)
        pb["Shin_L"].rotation_euler = (0.14, 0.0, 0.0)
        pb["Thigh_R"].rotation_euler = (0.06, 0.0, 0.05)
        pb["Shin_R"].rotation_euler = (0.08, 0.0, 0.0)
        # Left hand steadies timber/frame IN FRONT (-Y) at chest level
        pb["UpperArm_L"].rotation_euler = (-0.38, 0.0, 0.14)
        pb["Forearm_L"].rotation_euler = (-0.78, 0.0, -0.22)
        # Right hand swings hammer/drill IN FRONT (-Y) with bent elbow
        pb["UpperArm_R"].rotation_euler = (-0.44 - strike * 0.24, 0.0, -0.10)
        pb["Forearm_R"].rotation_euler = (-0.84 - strike * 0.30, 0.0, 0.14)
        pb["Hand_R"].rotation_euler = (-strike * 0.18, 0.0, 0.0)

    # Clip 3: Kneel (authentic one-knee kneel leaning FORWARD (-Y) over sill bolts, right knee resting on slab!)
    def pose_kneel(pb, t):
        ph = t * 2.0 * math.pi
        work = math.sin(ph)
        pb["Pelvis"].location = (0.0, -0.40, 0.0)
        pb["Pelvis"].rotation_euler = (0.12, 0.0, 0.0)
        pb["Spine"].rotation_euler = (0.34 + work * 0.03, 0.0, 0.0)
        pb["Chest"].rotation_euler = (0.22, 0.0, -0.04 + work * 0.04)
        pb["Head"].rotation_euler = (0.22, 0.0, 0.0)
        # Left leg bent FORWARD (-Y, foot planted in front), Right knee resting cleanly on slab with boot trailing behind (+Y)
        pb["Thigh_L"].rotation_euler = (-1.22, 0.0, -0.06)
        pb["Shin_L"].rotation_euler = (1.30, 0.0, 0.0)
        pb["Thigh_R"].rotation_euler = (0.06, 0.0, 0.06)
        pb["Shin_R"].rotation_euler = (1.46, 0.0, 0.0)
        # Both arms reach FORWARD (-Y) & DOWN onto sill / M12 anchor bolts / floor!
        pb["UpperArm_L"].rotation_euler = (-0.28, 0.0, 0.10)
        pb["Forearm_L"].rotation_euler = (-0.34, 0.0, -0.10)
        pb["UpperArm_R"].rotation_euler = (-0.30 - work * 0.12, 0.0, -0.08)
        pb["Forearm_R"].rotation_euler = (-0.32 - work * 0.14, 0.0, 0.08)
        pb["Hand_R"].rotation_euler = (0.26, 0.0, 0.0)

    # Clip 4: Carry (medium balanced two-handed carry — studs, treads, cladding, rebar)
    def pose_carry(pb, t):
        ph = t * 2.0 * math.pi
        s = math.sin(ph)
        c = math.cos(ph)
        pb["Pelvis"].location = (0.0, -0.015 + abs(s) * 0.020, 0.0)
        pb["Spine"].rotation_euler = (-0.03, 0.0, s * 0.03)
        pb["Chest"].rotation_euler = (-0.02, 0.0, -s * 0.04)
        pb["Thigh_L"].rotation_euler = (-s * 0.42, 0.0, 0.0)
        pb["Shin_L"].rotation_euler = (max(0.0, -c) * 0.54 + 0.08, 0.0, 0.0)
        pb["Thigh_R"].rotation_euler = (s * 0.42, 0.0, 0.0)
        pb["Shin_R"].rotation_euler = (max(0.0, c) * 0.54 + 0.08, 0.0, 0.0)
        pb["UpperArm_L"].rotation_euler = (-0.42, 0.0, 0.10)
        pb["Forearm_L"].rotation_euler = (-0.98, 0.0, -0.14)
        pb["UpperArm_R"].rotation_euler = (-0.42, 0.0, -0.10)
        pb["Forearm_R"].rotation_euler = (-0.98, 0.0, 0.14)

    # Clip 5: CarryHeavy (22–36 kg L-elements, windows, gulvspon, gypsum, tiles:
    #   bent load-bearing knees, lowered pelvis, backward counter-lean, heavy side-to-side waddle & low scooping cradle!)
    def pose_carry_heavy(pb, t):
        ph = t * 2.0 * math.pi
        s = math.sin(ph)
        c = math.cos(ph)
        pb["Pelvis"].location = (0.0, -0.105 - abs(s) * 0.036, 0.0)
        pb["Pelvis"].rotation_euler = (-0.07, 0.0, s * 0.105)
        pb["Spine"].rotation_euler = (-0.16, 0.0, s * 0.075)
        pb["Chest"].rotation_euler = (-0.12, 0.0, s * 0.085)
        pb["Head"].rotation_euler = (0.24, 0.0, -s * 0.05)
        pb["Thigh_L"].rotation_euler = (-s * 0.33 - 0.14, 0.0, -0.07)
        pb["Shin_L"].rotation_euler = (max(0.0, -c) * 0.44 + 0.28, 0.0, 0.0)
        pb["Foot_L"].rotation_euler = (-0.10 - max(0.0, s) * 0.12, 0.0, 0.0)
        pb["Thigh_R"].rotation_euler = (s * 0.33 - 0.14, 0.0, 0.07)
        pb["Shin_R"].rotation_euler = (max(0.0, c) * 0.44 + 0.28, 0.0, 0.0)
        pb["Foot_R"].rotation_euler = (-0.10 - max(0.0, -s) * 0.12, 0.0, 0.0)
        pb["UpperArm_L"].rotation_euler = (-0.54, 0.0, 0.16)
        pb["Forearm_L"].rotation_euler = (-1.12, 0.0, -0.22)
        pb["UpperArm_R"].rotation_euler = (-0.54, 0.0, -0.16)
        pb["Forearm_R"].rotation_euler = (-1.12, 0.0, 0.22)

    # Clip 6: CarryShoulder (elongated timber, beams, studs, cladding & battens hoisted onto right (+X) shoulder,
    #   right gloved hand raised forward & upward gripping the plank on the shoulder, head tilted slightly left clear of load!)
    def pose_carry_shoulder(pb, t):
        ph = t * 2.0 * math.pi
        s = math.sin(ph)
        c = math.cos(ph)
        pb["Pelvis"].location = (0.0, -0.055 - abs(s) * 0.024, 0.0)
        pb["Pelvis"].rotation_euler = (-0.02, 0.0, 0.04 + s * 0.06)
        pb["Spine"].rotation_euler = (-0.03, 0.03, 0.04 + s * 0.04)
        pb["Chest"].rotation_euler = (-0.02, 0.03, 0.04)
        # Tilt head slightly toward -X (away from +X shoulder plank) so helmet & earmuff have wide clearance
        pb["Head"].rotation_euler = (0.05, 0.08, -0.06)
        pb["Thigh_L"].rotation_euler = (-s * 0.38 - 0.08, 0.0, -0.04)
        pb["Shin_L"].rotation_euler = (max(0.0, -c) * 0.50 + 0.16, 0.0, 0.0)
        pb["Thigh_R"].rotation_euler = (s * 0.38 - 0.08, 0.0, 0.04)
        pb["Shin_R"].rotation_euler = (max(0.0, c) * 0.50 + 0.16, 0.0, 0.0)
        # Right arm raised forward (-Y) with bent elbow so Hand_R cups & grips the shouldered plank at (+0.25, -0.35, 1.44)!
        pb["UpperArm_R"].rotation_euler = (-1.06 + s * 0.025, -0.14, -0.04)
        pb["Forearm_R"].rotation_euler = (-1.34 - s * 0.025, 0.0, 0.0)
        pb["Hand_R"].rotation_euler = (-0.22, 0.0, 0.0)
        # Left arm raised slightly across/forward for natural balance & readiness
        pb["UpperArm_L"].rotation_euler = (s * 0.24 - 0.22, 0.0, 0.14)
        pb["Forearm_L"].rotation_euler = (-0.52, 0.0, -0.08)

    # Clip 7: CarryLight (1–3 kg battens, parquet, pipes, bolt/screw boxes:
    #   tall, brisk, bouncy one-handed right-arm carry while left arm swings freely!)
    def pose_carry_light(pb, t):
        ph = t * 2.0 * math.pi
        s = math.sin(ph)
        c = math.cos(ph)
        pb["Pelvis"].location = (0.0, 0.012 + abs(s) * 0.034, 0.0)
        pb["Pelvis"].rotation_euler = (0.04, 0.0, s * 0.05)
        pb["Spine"].rotation_euler = (0.04, 0.0, -s * 0.04)
        pb["Chest"].rotation_euler = (0.03, 0.0, -s * 0.05)
        pb["Head"].rotation_euler = (-0.03, 0.0, s * 0.03)
        pb["Thigh_L"].rotation_euler = (-s * 0.50, 0.0, 0.0)
        pb["Shin_L"].rotation_euler = (max(0.0, -c) * 0.64 + 0.05, 0.0, 0.0)
        pb["Foot_L"].rotation_euler = (-max(0.0, s) * 0.17, 0.0, 0.0)
        pb["Thigh_R"].rotation_euler = (s * 0.50, 0.0, 0.0)
        pb["Shin_R"].rotation_euler = (max(0.0, c) * 0.64 + 0.05, 0.0, 0.0)
        pb["Foot_R"].rotation_euler = (-max(0.0, -s) * 0.17, 0.0, 0.0)
        # Left arm swings completely freely!
        pb["UpperArm_L"].rotation_euler = (s * 0.40, 0.0, 0.08)
        pb["Forearm_L"].rotation_euler = (-0.24 - max(0.0, -s) * 0.20, 0.0, 0.0)
        # Right hand casually holds light batten / parquet / box at right hip/side
        pb["UpperArm_R"].rotation_euler = (-0.34 + s * 0.05, 0.0, -0.14)
        pb["Forearm_R"].rotation_euler = (-0.90, 0.0, 0.06)

    # Clip 8: CarryLightBulk (2–3.5 kg feather-light white EPS boards & mineral wool batts:
    #   upright, bouncy, zero-strain high two-handed hold!)
    def pose_carry_light_bulk(pb, t):
        ph = t * 2.0 * math.pi
        s = math.sin(ph)
        c = math.cos(ph)
        pb["Pelvis"].location = (0.0, 0.010 + abs(s) * 0.032, 0.0)
        pb["Pelvis"].rotation_euler = (0.03, 0.0, s * 0.04)
        pb["Spine"].rotation_euler = (0.04, 0.0, -s * 0.03)
        pb["Chest"].rotation_euler = (0.03, 0.0, -s * 0.04)
        pb["Head"].rotation_euler = (-0.04, 0.0, 0.0)
        pb["Thigh_L"].rotation_euler = (-s * 0.49, 0.0, 0.0)
        pb["Shin_L"].rotation_euler = (max(0.0, -c) * 0.62 + 0.05, 0.0, 0.0)
        pb["Thigh_R"].rotation_euler = (s * 0.49, 0.0, 0.0)
        pb["Shin_R"].rotation_euler = (max(0.0, c) * 0.62 + 0.05, 0.0, 0.0)
        pb["UpperArm_L"].rotation_euler = (-0.60, 0.0, 0.20)
        pb["Forearm_L"].rotation_euler = (-0.74, 0.0, -0.08)
        pb["UpperArm_R"].rotation_euler = (-0.60, 0.0, -0.20)
        pb["Forearm_R"].rotation_euler = (-0.74, 0.0, 0.08)

    create_nla_clip("Walk", 25, pose_walk)
    create_nla_clip("Work", 21, pose_work)
    create_nla_clip("Kneel", 21, pose_kneel)
    create_nla_clip("Carry", 25, pose_carry)
    create_nla_clip("CarryHeavy", 25, pose_carry_heavy)
    create_nla_clip("CarryShoulder", 25, pose_carry_shoulder)
    create_nla_clip("CarryLight", 25, pose_carry_light)
    create_nla_clip("CarryLightBulk", 25, pose_carry_light_bulk)

    # Mathematical sanity check: verify Kneel, Walk & CarryShoulder world-space coordinates (-Y = FORWARD, +Z = UP)!
    clear_pose()
    pose_kneel(arm_obj.pose.bones, 0.0)
    bpy.context.view_layer.update()
    print(
        "[Kneel Pose Check (-Y=FRONT)]",
        "HeadY=", round(arm_obj.pose.bones["Head"].tail.y, 3),
        "HandRY=", round(arm_obj.pose.bones["Hand_R"].tail.y, 3),
        "FootLY=", round(arm_obj.pose.bones["Foot_L"].tail.y, 3),
        "FootRY=", round(arm_obj.pose.bones["Foot_R"].tail.y, 3),
    )

    clear_pose()
    pose_walk(arm_obj.pose.bones, 0.25)
    bpy.context.view_layer.update()
    print(
        "[Walk Pose Check (t=0.25)]",
        "HandR=", tuple(round(v, 3) for v in arm_obj.pose.bones["Hand_R"].tail),
        "HandL=", tuple(round(v, 3) for v in arm_obj.pose.bones["Hand_L"].tail),
    )

    clear_pose()
    pose_carry_shoulder(arm_obj.pose.bones, 0.0)
    bpy.context.view_layer.update()
    hr_head = arm_obj.pose.bones["Hand_R"].head
    hr_tail = arm_obj.pose.bones["Hand_R"].tail
    print(
        "[CarryShoulder Pose Check]",
        "HandR_wrist=", tuple(round(v, 3) for v in hr_head),
        "HandR_tip=", tuple(round(v, 3) for v in hr_tail),
        "Head_top=", tuple(round(v, 3) for v in arm_obj.pose.bones["Head"].tail),
    )

    clear_pose()
    bpy.ops.object.mode_set(mode="OBJECT")

    export_glb(os.path.join(out_dir, "worker_rigged.glb"), has_animations=True)


def main() -> None:
    out_dir = parse_out_dir()
    worker_only = "--worker-only" in sys.argv
    print(f"[Blender Asset Pipeline] Generating assets into: {out_dir} (worker_only={worker_only})")
    if not worker_only:
        build_nordic_spruce(out_dir)
        build_nordic_birch(out_dir)
    build_rigged_worker(out_dir)
    print("[Blender Asset Pipeline] ASSETS GENERATED SUCCESSFULLY!")


if __name__ == "__main__":
    main()
