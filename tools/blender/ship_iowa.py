"""
Headless Blender: Iowa-class battleship GLB for Nig-Sails.
Published dimensions: length overall 270.4 m, beam 33.0 m.
Distinctive features: three triple main-battery turrets (A/B forward, C aft),
two funnels, masts/directors, secondary gun tubs, forecastle, Atlantic bow,
transom stern. Haze-grey hull/superstructure, teak-grey weather deck.
No logos, names, or flags. ESTIMATE for unsourced dimensions.
Run: blender --background --python tools/blender/ship_iowa.py
"""

import math
import os
import sys

import bpy
from mathutils import Vector

def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    return scene

def mesh_obj(name, verts, faces):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(verts, [], faces)
    mesh.update()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    return obj

def box(name, sx, sy, sz, loc=(0, 0, 0)):
    hx, hy, hz = sx / 2, sy / 2, sz / 2
    x, y, z = loc
    verts = [
        (x - hx, y - hy, z - hz), (x + hx, y - hy, z - hz),
        (x + hx, y + hy, z - hz), (x - hx, y + hy, z - hz),
        (x - hx, y - hy, z + hz), (x + hx, y - hy, z + hz),
        (x + hx, y + hy, z + hz), (x - hx, y + hy, z + hz),
    ]
    faces = [(0, 1, 2, 3), (4, 5, 6, 7), (0, 1, 5, 4), (2, 3, 7, 6), (0, 3, 7, 4), (1, 2, 6, 5)]
    return mesh_obj(name, verts, faces)

def cylinder(name, radius, depth, loc=(0, 0, 0), verts=12, along="y"):
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=radius, depth=depth, location=loc)
    obj = bpy.context.active_object
    obj.name = name
    if along == "y":
        obj.rotation_euler[0] = math.pi / 2
    elif along == "x":
        obj.rotation_euler[1] = math.pi / 2
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    return obj

def mat(name, color, roughness=0.55):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    bsdf = m.node_tree.nodes["Principled BSDF"]
    bsdf.inputs["Base Color"].default_value = (*color, 1.0)
    bsdf.inputs["Roughness"].default_value = roughness
    return m

def assign(obj, material):
    if obj.data.materials:
        obj.data.materials[0] = material
    else:
        obj.data.materials.append(material)

def hull(name, length, beam, depth, bow=0.18):
    """Simple pointed-bow hull, origin at midships waterline."""
    lo, mid, hi = -depth, 0.0, depth * 0.35
    half = beam / 2
    stern = -length / 2
    bow_start = length / 2 - length * bow
    fwd = length / 2
    verts = [
        (stern, -half, lo), (bow_start, -half * 0.95, lo), (fwd, 0, lo + 0.3),
        (bow_start, half * 0.95, lo), (stern, half, lo),
        (stern, -half, hi), (bow_start, -half, hi), (fwd, 0, hi + 0.2),
        (bow_start, half, hi), (stern, half, hi),
    ]
    faces = [
        (0, 1, 2), (0, 2, 4), (4, 2, 3),
        (5, 6, 7, 9), (9, 7, 8),
        (0, 1, 6, 5), (1, 2, 7, 6), (2, 3, 8, 7), (3, 4, 9, 8), (4, 0, 5, 9),
    ]
    obj = mesh_obj(name, verts, faces)
    return obj

def export_glb(path):
    # Select all mesh objects
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.export_scene.gltf(
        filepath=path,
        export_format="GLB",
        export_apply=True,
        export_texcoords=False,
        export_normals=True,
        export_materials="EXPORT",
        export_cameras=False,
        export_lights=False,
        export_animations=False,
    )
    print("wrote", path, "bytes", os.path.getsize(path))

def build():
    reset()
    # Iowa-class battleship - published dimensions
    length = 270.4  # m
    beam = 33.0     # m
    depth = 15.0    # ESTIMATE - hull depth

    # Materials
    haze_grey = (0.4, 0.45, 0.5)  # Haze grey
    teak_grey = (0.55, 0.5, 0.45)  # Weather deck grey
    mat_hull = mat("hull", haze_grey, 0.4)
    mat_deck = mat("deck", teak_grey, 0.5)
    mat_super = mat("super", haze_grey, 0.45)
    mat_turret = mat("turret", haze_grey, 0.35)

    # Hull
    h = hull("hull", length, beam, depth, bow=0.2)
    assign(h, mat_hull)

    # Forecastle (raised forward deck)
    forecastle = box("forecastle", length * 0.45, beam * 0.9, 0.8, loc=(length * 0.15, 0, depth * 0.35 + 0.4))
    assign(forecastle, mat_deck)

    # Main deck
    deck = box("deck", length * 0.95, beam * 0.95, 0.6, loc=(0, 0, depth * 0.35 + 0.3))
    assign(deck, mat_deck)

    # Superstructure base
    super_base = box("super_base", length * 0.3, beam * 0.4, 12.0, loc=(length * 0.1, 0, depth * 0.35 + 6.0))
    assign(super_base, mat_super)

    # Superstructure tower (aft)
    super_tower = box("super_tower", length * 0.15, beam * 0.3, 18.0, loc=(length * 0.05, 0, depth * 0.35 + 12.0))
    assign(super_tower, mat_super)

    # Funnels (two)
    funnel1 = cylinder("funnel1", 6.0, 12.0, loc=(length * 0.15, beam * 0.25, depth * 0.35 + 10.0), verts=16, along="y")
    assign(funnel1, mat_super)
    funnel2 = cylinder("funnel2", 6.0, 12.0, loc=(length * 0.15, -beam * 0.25, depth * 0.35 + 10.0), verts=16, along="y")
    assign(funnel2, mat_super)

    # Masts / fire-control directors
    mast1 = cylinder("mast1", 1.5, 20.0, loc=(length * 0.25, beam * 0.35, depth * 0.35 + 15.0), verts=12, along="y")
    assign(mast1, mat_super)
    mast2 = cylinder("mast2", 1.5, 20.0, loc=(length * 0.25, -beam * 0.35, depth * 0.35 + 15.0), verts=12, along="y")
    assign(mast2, mat_super)

    # Main battery turrets (three triple turrets)
    # Turret A (forward)
    turret_a = cylinder("turret_a", 10.0, 10.0, loc=(length * 0.35, 0, depth * 0.35 + 2.0), verts=16, along="y")
    assign(turret_a, mat_turret)
    # Turret B (forward, superfiring over A)
    turret_b = cylinder("turret_b", 10.0, 10.0, loc=(length * 0.35, 0, depth * 0.35 + 8.0), verts=16, along="y")
    assign(turret_b, mat_turret)
    # Turret C (aft)
    turret_c = cylinder("turret_c", 10.0, 10.0, loc=(-length * 0.35, 0, depth * 0.35 + 2.0), verts=16, along="y")
    assign(turret_c, mat_turret)

    # Secondary gun tubs (simplified)
    for i, x in enumerate([length * 0.2, length * 0.1, -length * 0.1, -length * 0.2]):
        gun_tub = cylinder(f"gun_tub_{i}", 2.0, 3.0, loc=(x, beam * 0.4, depth * 0.35 + 3.0), verts=8, along="y")
        assign(gun_tub, mat_super)
        gun_tub = cylinder(f"gun_tub_{i}_mirror", 2.0, 3.0, loc=(x, -beam * 0.4, depth * 0.35 + 3.0), verts=8, along="y")
        assign(gun_tub, mat_super)

    # Export
    out_path = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "public", "models", "iowa.glb")
    export_glb(out_path)

    # Verify size
    file_size = os.path.getsize(out_path)
    if file_size >= 8 * 1024 * 1024:
        print(f"ERROR: File too large ({file_size} bytes)", file=sys.stderr)
        sys.exit(1)

    # Count triangles
    tri_count = sum(len(o.data.polygons) for o in bpy.context.scene.objects if o.type == 'MESH')
    print(f"Triangles: {tri_count}, Size: {file_size} bytes")

if __name__ == "__main__":
    build()
