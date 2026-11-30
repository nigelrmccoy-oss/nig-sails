"""
Headless Blender: Queen Mary 2 (QM2) low-poly GLB for Nig-Sails.
Published figures: length 345.03 m, beam 41.13 m. Superstructure heights ESTIMATE.
Livery colours only; no logos, wordmarks, or names. Bow toward +X, origin at midships waterline.
Run: blender --background --python tools/blender/ship_qm2.py
"""
import math
import os
import sys

import bpy
from mathutils import Vector

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "public", "models", "qm2.glb")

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
    """Simple pointed-bow barge hull, origin at midships waterline."""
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
    # Published figures
    length = 345.03  # m
    beam = 41.13     # m
    depth = 32.0     # ESTIMATE

    # Materials
    hull_col = (0.1, 0.1, 0.1)  # dark grey/black hull
    deck_col = (0.9, 0.9, 0.9)  # white decks
    funnel_col = (0.85, 0.25, 0.15)  # Cunard orange-red
    funnel_top_col = (0.1, 0.1, 0.1)  # black top
    super_col = (0.85, 0.85, 0.85)  # light grey superstructure

    # Hull
    h = hull("hull", length, beam, depth)
    assign(h, mat("hull", hull_col, 0.4))

    # Main deck (long, stepped)
    deck = box("deck", length * 0.95, beam * 0.9, 0.8, loc=(0, 0, depth * 0.35 + 0.4))
    assign(deck, mat("deck", deck_col, 0.3))

    # Upper deck (shorter, aft)
    upper_deck = box("upper_deck", length * 0.7, beam * 0.8, 0.6, loc=(10, 0, depth * 0.35 + 4.0))
    assign(upper_deck, mat("upper_deck", deck_col, 0.3))

    # Promenade deck (enclosed, midships)
    promenade = box("promenade", length * 0.5, beam * 0.7, 1.0, loc=(0, 0, depth * 0.35 + 8.0))
    assign(promenade, mat("promenade", deck_col, 0.3))

    # Bridge wings (projecting from sides)
    bridge_wing_l = box("bridge_wing_l", 12, 8, 6, loc=(-80, -beam * 0.4, depth * 0.35 + 15))
    bridge_wing_r = box("bridge_wing_r", 12, 8, 6, loc=(-80, beam * 0.4, depth * 0.35 + 15))
    assign(bridge_wing_l, mat("bridge_wing", super_col, 0.4))
    assign(bridge_wing_r, mat("bridge_wing", super_col, 0.4))

    # Funnel (large, aft)
    funnel = cylinder("funnel", 12.0, 20.0, loc=(-120, 0, depth * 0.35 + 15), verts=16, along="y")
    assign(funnel, mat("funnel", funnel_col, 0.3))

    # Funnel top (black)
    funnel_top = cylinder("funnel_top", 11.5, 2.0, loc=(-120, 0, depth * 0.35 + 25), verts=16, along="y")
    assign(funnel_top, mat("funnel_top", funnel_top_col, 0.2))

    # Wind scoop/spoiler on funnel top
    spoiler = box("spoiler", 18, 1.5, 3, loc=(-120, 0, depth * 0.35 + 27))
    assign(spoiler, mat("spoiler", funnel_top_col, 0.2))

    # Superstructure (aft)
    super_aft = box("super_aft", length * 0.4, beam * 0.7, 18, loc=(-50, 0, depth * 0.35 + 5))
    assign(super_aft, mat("super_aft", super_col, 0.4))

    # Forward superstructure
    super_fwd = box("super_fwd", length * 0.25, beam * 0.6, 12, loc=(50, 0, depth * 0.35 + 5))
    assign(super_fwd, mat("super_fwd", super_col, 0.4))

    # Two breakwaters on bow
    breakwater_l = box("breakwater_l", 8, 3, 4, loc=(160, -beam * 0.35, depth * 0.35 + 2))
    breakwater_r = box("breakwater_r", 8, 3, 4, loc=(160, beam * 0.35, depth * 0.35 + 2))
    assign(breakwater_l, mat("breakwater", super_col, 0.4))
    assign(breakwater_r, mat("breakwater", super_col, 0.4))

    export_glb(OUT)

    # Verify size
    size = os.path.getsize(OUT)
    if size >= 8 * 1024 * 1024:
        print(f"ERROR: GLB too large ({size} bytes)", file=sys.stderr)
        sys.exit(1)

    # Count triangles
    tri_count = 0
    for obj in bpy.data.objects:
        if obj.type == 'MESH':
            tri_count += len(obj.data.polygons)
    print(f"Triangles: {tri_count}, Size: {size} bytes")

if __name__ == "__main__":
    build()
