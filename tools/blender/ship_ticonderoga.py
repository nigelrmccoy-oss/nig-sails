"""
Headless Blender: Ticonderoga-class cruiser GLB for Nig-Sails.
1:1 metre scale, bow toward +X, origin at midships waterline.
No logos, wordmarks, or hull numbers. Livery: haze grey.
Run: blender -b --factory-startup -P tools/blender/ship_ticonderoga.py
"""

import os
import sys
import math

import bpy
from mathutils import Vector

def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    return scene

def mesh_obj(name, verts, edges, faces):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(verts, edges, faces)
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
    return mesh_obj(name, verts, [], faces)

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
    obj = mesh_obj(name, verts, [], faces)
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

    # Ticonderoga-class cruiser dimensions
    # Length overall: 173 m (567 ft = 172.8 m)
    # Beam: 16.8 m (55 ft)
    length = 173.0
    beam = 16.8
    depth = 10.0  # ESTIMATE

    # Haze grey color
    haze_grey = (0.5, 0.5, 0.5)
    mat_hull = mat("hull", haze_grey, 0.4)
    mat_superstructure = mat("superstructure", haze_grey, 0.5)
    mat_deck = mat("deck", (0.6, 0.6, 0.6), 0.5)
    mat_funnel = mat("funnel", (0.7, 0.7, 0.7), 0.3)

    # Hull
    h = hull("hull", length, beam, depth)
    assign(h, mat_hull)

    # Main deck
    deck = box("deck", length * 0.95, beam * 0.98, 0.5, loc=(0, 0, depth * 0.35 + 0.25))
    assign(deck, mat_deck)

    # Forward Aegis deckhouse (boxy with flat radar face)
    fwd_deckhouse = box("fwd_deckhouse", 25, 14, 12, loc=(-45, 0, depth * 0.35 + 8))
    assign(fwd_deckhouse, mat_superstructure)

    # Aft Aegis deckhouse (boxy with flat radar face)
    aft_deckhouse = box("aft_deckhouse", 20, 12, 10, loc=(15, 0, depth * 0.35 + 7))
    assign(aft_deckhouse, mat_superstructure)

    # 5-inch guns fore and aft
    gun_fore = cylinder("gun_fore", 1.5, 8, loc=(-60, 0, depth * 0.35 + 2), verts=8, along="x")
    assign(gun_fore, mat_superstructure)
    gun_aft = cylinder("gun_aft", 1.5, 8, loc=(55, 0, depth * 0.35 + 2), verts=8, along="x")
    assign(gun_aft, mat_superstructure)

    # VLS boxes (vertical launch system)
    for i, x in enumerate((-35, -25, -15, 10, 20)):
        vls = box(f"vls_{i}", 8, 6, 4, loc=(x, 0, depth * 0.35 + 4))
        assign(vls, mat_superstructure)

    # Twin exhaust stacks
    stack1 = cylinder("stack1", 3, 8, loc=(-10, 5, depth * 0.35 + 6), verts=12, along="y")
    assign(stack1, mat_funnel)
    stack2 = cylinder("stack2", 3, 8, loc=(-10, -5, depth * 0.35 + 6), verts=12, along="y")
    assign(stack2, mat_funnel)

    # Hangars and flight deck at stern
    hangar = box("hangar", 20, 12, 6, loc=(50, 0, depth * 0.35 + 4))
    assign(hangar, mat_superstructure)
    flight_deck = box("flight_deck", 25, 14, 0.5, loc=(65, 0, depth * 0.35 + 5))
    assign(flight_deck, mat_deck)

    # Export
    out_path = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "public", "models", "ticonderoga.glb")
    export_glb(out_path)

    # Verify size
    file_size = os.path.getsize(out_path)
    if file_size >= 8 * 1024 * 1024:
        print(f"ERROR: GLB file too large: {file_size} bytes (max 8 MB)")
        sys.exit(1)

    # Print stats
    tri_count = sum(obj.data.polygons.total for obj in bpy.context.scene.objects if obj.type == 'MESH')
    print(f"Triangles: {tri_count}, Size: {file_size} bytes")

if __name__ == "__main__":
    build()
