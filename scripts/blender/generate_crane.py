"""
Blender 5.3 Headless Pipeline — Complete Norwegian Mobile Crane & Concrete Pump Truck
=====================================================================================
Generates two complete, grounded, high-detail GLB vehicles for TEK17 Husguide 3D:
  1. public/models/mobile_crane.glb         (4-axle mobile crane w/ outriggers, cab, turret, counterweight, hydraulic cylinder, telescopic boom, hook block & lifting slings)
  2. public/models/concrete_pump_truck.glb  (4-axle concrete pump truck w/ outriggers, cab, rear hopper, turret, 3-section articulated boom, delivery pipe & flexible pouring hose)

Coordinate convention:
  Blender (+X right, +Y back, +Z up) -> glTF export_yup=True -> Three.js (+X right, +Y up, -Z back / +Z front).
  Wheels & outrigger pads sit flush at Z_blender = 0.000 (Y_threejs = 0.000).
  Boom extends toward -Y_blender (+Z_threejs = FORWARD) so rotating the root Y in Three.js aims the boom straight over the house!
"""

import math
import os
import sys
import bpy
import bmesh
from mathutils import Matrix, Vector


def parse_out_dir() -> str:
    argv = sys.argv
    if "--" in argv:
        extra = argv[argv.index("--") + 1 :]
        if "--out" in extra:
            idx = extra.index("--out")
            if idx + 1 < len(extra):
                return os.path.abspath(extra[idx + 1])
    return os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", "public", "models"))


def clear_scene() -> None:
    bpy.ops.wm.read_factory_settings(use_empty=True)


def make_mat(name: str, rgba, roughness=0.5, metallic=0.1, alpha=1.0, emission=None, emission_strength=0.0):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    if bsdf:
        bsdf.inputs["Base Color"].default_value = rgba
        bsdf.inputs["Roughness"].default_value = roughness
        bsdf.inputs["Metallic"].default_value = metallic
        if alpha < 1.0:
            bsdf.inputs["Alpha"].default_value = alpha
            mat.blend_method = "BLEND" if hasattr(mat, "blend_method") else "HASHED"
        if emission is not None and emission_strength > 0:
            bsdf.inputs["Emission Color"].default_value = emission
            bsdf.inputs["Emission Strength"].default_value = emission_strength
    return mat


def add_box(name, center, size, mat, rot=(0.0, 0.0, 0.0), parent=None):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=Vector(size), verts=bm.verts)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    obj.location = Vector(center)
    obj.rotation_euler = rot
    obj.data.materials.append(mat)
    bpy.context.scene.collection.objects.link(obj)
    if parent:
        obj.parent = parent
    return obj


def add_cyl(name, center, radius, depth, mat, segs=16, rot=(0.0, 0.0, 0.0), parent=None):
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=segs, radius1=radius, radius2=radius, depth=depth)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    obj.location = Vector(center)
    obj.rotation_euler = rot
    obj.data.materials.append(mat)
    bpy.context.scene.collection.objects.link(obj)
    if parent:
        obj.parent = parent
    return obj


def create_material_pack():
    return {
        "yellow": make_mat("CraneYellow", (0.93, 0.69, 0.04, 1.0), roughness=0.34, metallic=0.22),
        "yellowDark": make_mat("CraneYellowDark", (0.80, 0.56, 0.02, 1.0), roughness=0.40, metallic=0.25),
        "darkSteel": make_mat("DarkSteel", (0.11, 0.13, 0.17, 1.0), roughness=0.45, metallic=0.65),
        "midSteel": make_mat("MidSteel", (0.24, 0.28, 0.34, 1.0), roughness=0.38, metallic=0.72),
        "chrome": make_mat("HydraulicChrome", (0.86, 0.90, 0.94, 1.0), roughness=0.14, metallic=0.95),
        "rubber": make_mat("TireRubber", (0.06, 0.065, 0.07, 1.0), roughness=0.88, metallic=0.02),
        "rim": make_mat("WheelRim", (0.72, 0.76, 0.80, 1.0), roughness=0.28, metallic=0.82),
        "glass": make_mat("CabGlass", (0.16, 0.26, 0.36, 1.0), roughness=0.08, metallic=0.15, alpha=0.68),
        "white": make_mat("CabWhite", (0.92, 0.94, 0.96, 1.0), roughness=0.36, metallic=0.12),
        "red": make_mat("SafetyRed", (0.82, 0.12, 0.10, 1.0), roughness=0.38, metallic=0.20),
        "amber": make_mat(
            "BeaconAmber",
            (1.0, 0.58, 0.04, 1.0),
            roughness=0.22,
            metallic=0.1,
            emission=(1.0, 0.55, 0.02, 1.0),
            emission_strength=2.2,
        ),
        "headlight": make_mat(
            "Headlight",
            (0.98, 0.98, 0.90, 1.0),
            roughness=0.15,
            emission=(1.0, 0.98, 0.86, 1.0),
            emission_strength=1.4,
        ),
        "slingPurple": make_mat("SlingPurple", (0.56, 0.18, 0.88, 1.0), roughness=0.68, metallic=0.02),
    }


def build_4axle_truck_chassis(root_empty, mats, cab_mat, chassis_len=7.4):
    """
    Shared heavy-duty 4-axle Norwegian construction truck chassis with:
      - 8 off-road tires (radius 0.54 m, flush at Z=0.000) + rims + axles
      - Steel ladder frame, side toolboxes, fuel tank, mudguards
      - Detailed forward cab (facing -Y_blender = +Z_threejs) with windshield, headlights, grille & amber beacon bar
      - 4 deployed hydraulic outrigger beams, vertical jack cylinders & grounded steel stabilizer pads at Z=0.000!
    """
    chassis = bpy.data.objects.new("TruckChassis", None)
    bpy.context.scene.collection.objects.link(chassis)
    chassis.parent = root_empty

    # Main steel ladder frame rails
    for sx in (-0.52, 0.52):
        add_box(f"FrameRail_{sx}", (sx, 0.1, 0.86), (0.18, chassis_len, 0.28), mats["darkSteel"], parent=chassis)
    add_box("DeckPlate", (0.0, 0.35, 1.04), (2.36, chassis_len - 1.5, 0.12), mats["midSteel"], parent=chassis)
    add_box("RearBumper", (0.0, chassis_len / 2 + 0.08, 0.68), (2.36, 0.16, 0.22), mats["darkSteel"], parent=chassis)
    for sx in (-0.95, 0.95):
        add_box(f"TailLight_{sx}", (sx, chassis_len / 2 + 0.17, 0.68), (0.28, 0.04, 0.10), mats["red"], parent=chassis)

    # 4 Axles x 2 Heavy Tires (radius 0.54 m -> center Z = 0.540 so bottom sits flush at Z = 0.000!)
    axle_ys = [-2.55, -1.20, 1.45, 2.75]
    for ai, ay in enumerate(axle_ys):
        add_cyl(f"Axle_{ai}", (0.0, ay, 0.54), 0.11, 2.18, mats["darkSteel"], 12, (0.0, math.pi / 2, 0.0), parent=chassis)
        for sx in (-1.06, 1.06):
            add_cyl(f"Tire_{ai}_{sx}", (sx, ay, 0.54), 0.54, 0.38, mats["rubber"], 20, (0.0, math.pi / 2, 0.0), parent=chassis)
            add_cyl(f"Rim_{ai}_{sx}", (sx * 1.02, ay, 0.54), 0.30, 0.39, mats["rim"], 14, (0.0, math.pi / 2, 0.0), parent=chassis)
            add_cyl(f"Hub_{ai}_{sx}", (sx * 1.06, ay, 0.54), 0.13, 0.40, mats["darkSteel"], 10, (0.0, math.pi / 2, 0.0), parent=chassis)
            # Fender arch above tire
            add_box(f"Fender_{ai}_{sx}", (sx, ay, 1.15), (0.42, 1.18, 0.05), mats["darkSteel"], parent=chassis)

    # Side fuel tank & hydraulic oil reservoir
    add_box("FuelTank_L", (-0.98, 0.12, 0.72), (0.42, 1.35, 0.42), mats["midSteel"], parent=chassis)
    add_box("ToolBox_R", (0.98, 0.12, 0.72), (0.42, 1.35, 0.42), mats["darkSteel"], parent=chassis)

    # Forward Truck Cab (facing -Y)
    cab_y = -chassis_len / 2 + 0.75
    add_box("CabLower", (0.0, cab_y, 1.52), (2.28, 1.65, 0.88), cab_mat, parent=chassis)
    add_box("CabUpper", (0.0, cab_y + 0.12, 2.32), (2.20, 1.42, 0.76), cab_mat, parent=chassis)
    # Windshield & side windows
    add_box("Windshield", (0.0, cab_y - 0.59, 2.28), (1.98, 0.06, 0.62), mats["glass"], rot=(-0.14, 0.0, 0.0), parent=chassis)
    for sx in (-1.10, 1.10):
        add_box(f"SideWin_{sx}", (sx, cab_y + 0.08, 2.30), (0.05, 0.96, 0.56), mats["glass"], parent=chassis)
        add_box(f"Mirror_{sx}", (sx * 1.14, cab_y - 0.42, 2.25), (0.08, 0.12, 0.36), mats["darkSteel"], parent=chassis)
    # Front bumper, grille & headlights
    add_box("FrontBumper", (0.0, cab_y - 0.88, 0.78), (2.34, 0.24, 0.36), mats["darkSteel"], parent=chassis)
    add_box("FrontGrille", (0.0, cab_y - 0.84, 1.36), (1.68, 0.06, 0.52), mats["darkSteel"], parent=chassis)
    for sx in (-0.84, 0.84):
        add_box(f"Headlight_{sx}", (sx, cab_y - 0.92, 0.84), (0.28, 0.06, 0.14), mats["headlight"], parent=chassis)
    # Amber LED roof warning light bar
    add_box("BeaconBarBase", (0.0, cab_y - 0.18, 2.74), (1.28, 0.18, 0.06), mats["darkSteel"], parent=chassis)
    add_box("BeaconBarGlow", (0.0, cab_y - 0.18, 2.80), (1.22, 0.16, 0.09), mats["amber"], parent=chassis)

    # 4 Deployed Hydraulic Outriggers (Støttelabber) extending 1.65 m laterally & grounded flush at Z = 0.000!
    for oi, oy in enumerate((-1.88, 2.15)):
        # Cross housing
        add_box(f"OutriggerBox_{oi}", (0.0, oy, 0.92), (2.42, 0.34, 0.32), mats["darkSteel"], parent=chassis)
        for sx in (-1.0, 1.0):
            # Telescopic outrigger beam
            add_box(f"OutriggerBeam_{oi}_{sx}", (sx * 1.85, oy, 0.92), (1.55, 0.22, 0.22), mats["yellowDark"], parent=chassis)
            # Vertical hydraulic jack cylinder + chrome rod
            add_cyl(f"OutriggerJack_{oi}_{sx}", (sx * 2.55, oy, 0.62), 0.10, 0.72, mats["darkSteel"], 12, parent=chassis)
            add_cyl(f"OutriggerRod_{oi}_{sx}", (sx * 2.55, oy, 0.24), 0.065, 0.42, mats["chrome"], 12, parent=chassis)
            # Heavy steel & polymer ground pad flush at Z = 0.000..0.06
            add_box(f"OutriggerPad_{oi}_{sx}", (sx * 2.55, oy, 0.03), (0.64, 0.64, 0.06), mats["darkSteel"], parent=chassis)
            add_box(f"OutriggerPlate_{oi}_{sx}", (sx * 2.55, oy, 0.075), (0.48, 0.48, 0.03), mats["yellow"], parent=chassis)

    return chassis


def export_glb(filepath: str) -> None:
    os.makedirs(os.path.dirname(filepath), exist_ok=True)
    bpy.ops.export_scene.gltf(
        filepath=filepath,
        export_format="GLB",
        export_yup=True,
        export_apply=True,
        export_materials="EXPORT",
    )
    size_kb = os.path.getsize(filepath) / 1024.0
    print(f"[Blender Crane Export] Wrote {filepath} ({size_kb:.1f} KB)")


def build_mobile_crane(out_dir: str) -> None:
    """
    Complete Norwegian 4-Axle Telescopic Mobile Crane (Mobilkran) for Step 8 W-Truss hoisting!
    Boom extends forward (-Y_blender = +Z_threejs) and upward to ~11.8 m height so the hook reaches cleanly over the roof ridge!
    """
    clear_scene()
    mats = create_material_pack()

    root = bpy.data.objects.new("MobileCraneRoot", None)
    bpy.context.scene.collection.objects.link(root)

    # 1. Grounded 4-axle carrier truck + 4 deployed outriggers
    build_4axle_truck_chassis(root, mats, mats["yellow"], chassis_len=7.6)

    # 2. Slewing Ring & Turret Superstructure (centered at Y = +0.55, Z = 1.18)
    turret = bpy.data.objects.new("CraneTurret", None)
    turret.location = Vector((0.0, 0.55, 1.18))
    bpy.context.scene.collection.objects.link(turret)
    turret.parent = root

    add_cyl("SlewRing", (0.0, 0.0, 0.10), 0.88, 0.22, mats["darkSteel"], 24, parent=turret)
    add_box("TurretDeck", (0.0, 0.35, 0.36), (2.15, 2.85, 0.32), mats["yellow"], parent=turret)
    add_box("EngineHood", (0.35, 0.85, 0.88), (1.35, 1.85, 0.78), mats["yellowDark"], parent=turret)

    # Heavy Rear Counterweight Stack (Motvekt)
    add_box("CounterweightMain", (0.0, 2.15, 0.92), (2.32, 0.95, 1.18), mats["darkSteel"], parent=turret)
    add_box("CounterweightStripe", (0.0, 2.64, 0.92), (2.10, 0.04, 0.22), mats["yellow"], parent=turret)

    # Crane Operator Cab on Left Side (-X) with panoramic upward glass
    add_box("OpCabBody", (-0.88, -0.45, 1.12), (0.86, 1.65, 1.32), mats["yellow"], parent=turret)
    add_box("OpCabFrontGlass", (-0.88, -1.29, 1.24), (0.76, 0.05, 0.96), mats["glass"], rot=(-0.18, 0.0, 0.0), parent=turret)
    add_box("OpCabTopGlass", (-0.88, -0.78, 1.79), (0.74, 0.78, 0.04), mats["glass"], parent=turret)
    add_box("OpCabSideGlass", (-1.32, -0.45, 1.26), (0.04, 1.18, 0.82), mats["glass"], parent=turret)

    # Boom Pivot Pedestal & Telescopic 3-Stage Boom angled up at 48° toward -Y (FORWARD!)
    pivot = bpy.data.objects.new("CraneBoomPivot", None)
    pivot.location = Vector((0.12, 1.15, 1.35))
    bpy.context.scene.collection.objects.link(pivot)
    pivot.parent = turret

    boom_pitch = math.radians(47.0)  # tilted UP toward -Y_blender
    # Helper to place box along boom axis (axis_u points along -Y*cos + Z*sin)
    dir_y = -math.cos(boom_pitch)
    dir_z = math.sin(boom_pitch)

    def boom_pos(dist: float, perp_z: float = 0.0):
        return (
            0.0,
            dir_y * dist + dir_z * perp_z,
            dir_z * dist + (-dir_y) * perp_z,
        )

    # Stage 1 (Outer base boom box, 6.2 m)
    add_box("BoomStage1", boom_pos(3.1), (0.58, 6.2, 0.68), mats["yellow"], rot=(-boom_pitch, 0.0, 0.0), parent=pivot)
    # Stage 2 (Mid telescopic section, 5.2 m)
    add_box("BoomStage2", boom_pos(7.8), (0.46, 5.2, 0.54), mats["yellowDark"], rot=(-boom_pitch, 0.0, 0.0), parent=pivot)
    # Stage 3 (Inner telescopic jib section, 4.4 m -> reaches dist = 12.6 m -> Y_rel = -8.6 m, Z_rel = +9.2 m -> World Z = 11.7 m!)
    add_box("BoomStage3", boom_pos(11.4), (0.36, 4.4, 0.42), mats["yellow"], rot=(-boom_pitch, 0.0, 0.0), parent=pivot)
    # Boom tip head & pulley sheaves
    tip_pos = boom_pos(13.65)
    add_box("BoomTipHead", tip_pos, (0.44, 0.58, 0.56), mats["darkSteel"], rot=(-boom_pitch, 0.0, 0.0), parent=pivot)
    add_cyl("BoomSheave", tip_pos, 0.24, 0.48, mats["midSteel"], 16, (0.0, math.pi / 2, 0.0), parent=pivot)

    # Heavy Hydraulic Luffing Cylinder under Stage 1 boom
    add_cyl("LuffCylBody", (0.0, -1.55, 0.65), 0.14, 2.8, mats["darkSteel"], 14, (math.radians(40.0), 0.0, 0.0), parent=pivot)
    add_cyl("LuffCylRod", (0.0, -2.55, 1.85), 0.085, 2.4, mats["chrome"], 14, (math.radians(40.0), 0.0, 0.0), parent=pivot)

    # Wire Rope, Yellow/Black Hook Block & Purple 2T Textile Slings hanging straight down from BoomTipHead!
    wire_len = 2.6
    hook_z = tip_pos[2] - wire_len
    add_cyl("HoistWire1", (tip_pos[0] - 0.06, tip_pos[1], tip_pos[2] - wire_len / 2), 0.016, wire_len, mats["midSteel"], 8, parent=pivot)
    add_cyl("HoistWire2", (tip_pos[0] + 0.06, tip_pos[1], tip_pos[2] - wire_len / 2), 0.016, wire_len, mats["midSteel"], 8, parent=pivot)
    add_box("HookBlock", (tip_pos[0], tip_pos[1], hook_z - 0.24), (0.28, 0.20, 0.46), mats["yellow"], parent=pivot)
    add_box("HookStripe", (tip_pos[0], tip_pos[1], hook_z - 0.24), (0.30, 0.22, 0.12), mats["darkSteel"], parent=pivot)
    add_cyl("HookShank", (tip_pos[0], tip_pos[1], hook_z - 0.56), 0.04, 0.22, mats["darkSteel"], 10, parent=pivot)
    # Twin purple lifting slings
    add_cyl("Sling_A", (tip_pos[0] - 0.48, tip_pos[1], hook_z - 1.05), 0.022, 1.25, mats["slingPurple"], 8, (0.0, math.radians(-42.0), 0.0), parent=pivot)
    add_cyl("Sling_B", (tip_pos[0] + 0.48, tip_pos[1], hook_z - 1.05), 0.022, 1.25, mats["slingPurple"], 8, (0.0, math.radians(42.0), 0.0), parent=pivot)

    export_glb(os.path.join(out_dir, "mobile_crane.glb"))


def build_concrete_pump_truck(out_dir: str) -> None:
    """
    Complete Norwegian 4-Axle Concrete Pump Truck (Betongpumpebil) for Step 3 B30 Slab Pour!
    Features 4-axle chassis, 4 grounded outriggers, rear concrete hopper, slewing pedestal,
    3-section articulated yellow Z-boom with steel delivery pipeline & black flexible rubber hose!
    """
    clear_scene()
    mats = create_material_pack()

    root = bpy.data.objects.new("ConcretePumpTruckRoot", None)
    bpy.context.scene.collection.objects.link(root)

    # 1. Grounded 4-axle carrier truck + 4 deployed outriggers
    build_4axle_truck_chassis(root, mats, mats["white"], chassis_len=7.4)

    # 2. Rear Concrete Receiving Hopper & Pumping Cylinders (Mottakstrakt)
    add_box("PumpDeck", (0.0, 0.85, 1.24), (2.10, 3.6, 0.36), mats["yellowDark"], parent=root)
    add_box("ConcreteHopper", (0.0, 3.45, 1.22), (1.68, 1.15, 0.86), mats["darkSteel"], parent=root)
    add_box("HopperGrate", (0.0, 3.45, 1.66), (1.58, 1.05, 0.05), mats["yellow"], parent=root)
    for sx in (-0.36, 0.36):
        add_cyl(f"PumpCyl_{sx}", (sx, 2.2, 1.28), 0.14, 1.9, mats["midSteel"], 14, (math.pi / 2, 0.0, 0.0), parent=root)

    # 3. Slewing Pedestal & 3-Section Articulated Z-Boom reaching forward (-Y) over the concrete slab!
    pedestal = bpy.data.objects.new("PumpBoomTurret", None)
    pedestal.location = Vector((0.0, -0.85, 1.12))
    bpy.context.scene.collection.objects.link(pedestal)
    pedestal.parent = root

    add_cyl("PumpSlewRing", (0.0, 0.0, 0.25), 0.68, 0.50, mats["darkSteel"], 20, parent=pedestal)
    add_box("PumpTurretTower", (0.0, 0.0, 0.92), (0.96, 0.96, 1.10), mats["yellow"], parent=pedestal)

    # Articulated 3-segment boom chain in local (Y, Z) plane pointing forward (-Y):
    # Joint 0 (Turret top): (0, 0, 1.45)
    # Joint 1 (First elbow): (0, -2.5, 5.45)
    # Joint 2 (Second elbow): (0, -6.2, 5.25)
    # Joint 3 (Hose tip): (0, -8.4, 4.10) -> hose descends straight down to Z = 1.10 (right above slab!)
    joints = [
        Vector((0.0, 0.0, 1.45)),
        Vector((0.0, -2.5, 5.35)),
        Vector((0.0, -6.2, 5.15)),
        Vector((0.0, -8.5, 4.05)),
    ]

    for si in range(len(joints) - 1):
        p0 = joints[si]
        p1 = joints[si + 1]
        delta = p1 - p0
        length = delta.length
        mid = (p0 + p1) * 0.5
        pitch = math.atan2(delta.z, -delta.y)
        w_sec = 0.34 - si * 0.05
        h_sec = 0.40 - si * 0.06
        add_box(f"BoomArm_{si}", mid, (w_sec, length, h_sec), mats["yellow"], rot=(-pitch, 0.0, 0.0), parent=pedestal)
        # Steel concrete delivery pipeline clamped alongside boom
        pipe_mid = mid + Vector((w_sec * 0.65, 0.0, -0.04))
        add_cyl(
            f"DeliveryPipe_{si}",
            pipe_mid,
            0.065,
            length,
            mats["midSteel"],
            12,
            (math.pi / 2 - pitch, 0.0, 0.0),
            parent=pedestal,
        )
        # Hinge pin knuckle at each elbow
        add_cyl(f"BoomJoint_{si}", p1, 0.16 - si * 0.02, w_sec + 0.14, mats["darkSteel"], 14, (0.0, math.pi / 2, 0.0), parent=pedestal)

    # Hydraulic lift cylinder under Arm 0
    add_cyl("PumpLiftCyl", (0.0, -0.95, 2.55), 0.11, 2.4, mats["darkSteel"], 12, (math.radians(32.0), 0.0, 0.0), parent=pedestal)
    add_cyl("PumpLiftRod", (0.0, -1.55, 3.45), 0.068, 1.6, mats["chrome"], 12, (math.radians(32.0), 0.0, 0.0), parent=pedestal)

    # Flexible Black Rubber Concrete Pouring Hose descending from Joint 3 straight down to slab level!
    tip = joints[-1]
    hose_len = 3.10
    add_cyl("PouringHose", (tip.x, tip.y, tip.z - hose_len / 2), 0.072, hose_len, mats["rubber"], 14, parent=pedestal)
    add_cyl("HoseCoupling", (tip.x, tip.y, tip.z - 0.08), 0.098, 0.18, mats["chrome"], 12, parent=pedestal)

    export_glb(os.path.join(out_dir, "concrete_pump_truck.glb"))


def main() -> None:
    out_dir = parse_out_dir()
    print(f"[Blender Crane Pipeline] Generating complete vehicles into: {out_dir}")
    build_mobile_crane(out_dir)
    build_concrete_pump_truck(out_dir)
    print("[Blender Crane Pipeline] DONE!")


if __name__ == "__main__":
    main()
