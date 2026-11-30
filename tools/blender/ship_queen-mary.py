"""
Headless Blender: RMS Queen Mary (heritage Cunard liner).
Published: length 310.7 m, beam 36.0 m. Superstructure/funnel heights ESTIMATE.
Livery: black hull, white superstructure, Cunard orange-red funnels with black tops.
No logos, wordmarks, or names. Bow toward +X, origin at midships waterline, Z up.
Run: blender --background --python tools/blender/ship_queen-mary.py
"""

import os
import sys

import bpy
from mathutils import Vector

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "public", "models", "queen-mary.glb")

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
        obj.rotation_euler[0] = 3.1415926535 / 2
    elif along == "x":
        obj.rotation_euler[1] = 3.1415926535 / 2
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

def build_queen_mary():
    reset()
    # Published dimensions
    length = 310.7
    beam = 36.0
    depth = 15.0  # ESTIMATE

    # Livery colours
    hull_col = (0.1, 0.1, 0.1)  # black
    super_col = (0.95, 0.95, 0.95)  # white
    funnel_col = (0.85, 0.3, 0.1)  # Cunard orange-red
    funnel_top_col = (0.1, 0.1, 0.1)  # black tops

    # Hull
    h = hull("hull", length, beam, depth)
    assign(h, mat("hull", hull_col, 0.4))

    # Superstructure - main body
    super_m = mat("super", super_col, 0.3)
    # Main deckhouse (long central structure)
    deckhouse = box("deckhouse", length * 0.7, beam * 0.6, 12, loc=(0, 0, depth * 0.35 + 6))
    assign(deckhouse, super_m)

    # Promenade decks (side structures)
    promenade_left = box("promenade_left", length * 0.8, beam * 0.15, 8, loc=(-10, -beam/2 + 0.1, depth * 0.35 + 4))
    promenade_right = box("promenade_right", length * 0.8, beam * 0.15, 8, loc=(-10, beam/2 - 0.1, depth * 0.35 + 4))
    assign(promenade_left, super_m)
    assign(promenade_right, super_m)

    # Bridge wings (fore)
    bridge_wing_left = box("bridge_wing_left", 20, beam * 0.2, 8, loc=(-120, -beam/2 + 0.1, depth * 0.35 + 8))
    bridge_wing_right = box("bridge_wing_right", 20, beam * 0.2, 8, loc=(-120, beam/2 - 0.1, depth * 0.35 + 8))
    assign(bridge_wing_left, super_m)
    assign(bridge_wing_right, super_m)

    # Funnels (three equally spaced)
    funnel_m = mat("funnel", funnel_col, 0.2)
    funnel_top_m = mat("funnel_top", funnel_top_col, 0.3)
    funnel_positions = [-60, 0, 60]  # ESTIMATE spacing
    for i, x in enumerate(funnel_positions):
        funnel = cylinder(f"funnel{i}", 10, 25, loc=(x, 0, depth * 0.35 + 20), verts=16, along="y")
        assign(funnel, funnel_m)
        # Funnel top
        funnel_top = cylinder(f"funnel_top{i}", 10.5, 2, loc=(x, 0, depth * 0.35 + 40), verts=16, along="y")
        assign(funnel_top, funnel_top_m)

    # Masts (fore and main)
    mast_m = mat("mast", (0.3, 0.3, 0.3), 0.4)
    fore_mast = cylinder("fore_mast", 1.5, 30, loc=(-100, 0, depth * 0.35 + 25), verts=8, along="y")
    main_mast = cylinder("main_mast", 1.5, 35, loc=(50, 0, depth * 0.35 + 28), verts=8, along="y")
    assign(fore_mast, mast_m)
    assign(main_mast, mast_m)

    # Cruiser stern (rear extension)
    stern = box("stern", length * 0.15, beam * 0.8, 8, loc=(length/2 - 10, 0, depth * 0.35 + 2))
    assign(stern, super_m)

    export_glb(OUT)
    size = os.path.getsize(OUT)
    # Count triangles
    tri_count = 0
    for obj in bpy.context.scene.objects:
        if obj.type == 'MESH':
            tri_count += len(obj.data.polygons)
    print(f"Queen Mary: {tri_count} triangles, {size} bytes")
    if size >= 8 * 1024 * 1024:
        print("ERROR: Model exceeds 8 MB limit")
        sys.exit(1)
    if size == 0:
        print("ERROR: Model file is empty")
        sys.exit(1)

if __name__ == "__main__":
    build_queen_mary()
