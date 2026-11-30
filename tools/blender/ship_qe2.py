"""
Headless Blender: Queen Elizabeth 2 (QE2) low-poly GLB for Nig-Sails.
1:1 metre scale, bow toward +X, origin at midships waterline.
No logos, wordmarks, or trademarks. Livery: black hull, white superstructure,
Cunard orange-red funnel with black top.
Published: length 293.5 m, beam 32.0 m. Superstructure/funnel heights ESTIMATE.
Run: blender -b --factory-startup -P tools/blender/ship_qe2.py
"""

import os
import sys
import math

import bpy
from mathutils import Vector

# Default output path
DEFAULT_OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "public", "models", "qe2.glb")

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
        (5, 6, 7), (5, 7, 9), (9, 7, 8),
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

def build_qe2():
    reset()

    # Published dimensions
    length = 293.5  # m
    beam = 32.0     # m
    depth = 15.0    # ESTIMATE

    # Livery colours
    hull_col = (0.1, 0.1, 0.1)  # black
    super_col = (0.95, 0.95, 0.95)  # white
    funnel_col = (0.85, 0.25, 0.15)  # Cunard orange-red
    funnel_top_col = (0.1, 0.1, 0.1)  # black top

    # Create hull
    h = hull("hull", length, beam, depth)
    assign(h, mat("hull", hull_col, 0.4))

    # Create superstructure (stepped white profile)
    # Main superstructure aft
    super_aft = box("super_aft", length * 0.4, beam * 0.7, 12.0, loc=(-length * 0.2, 0, depth * 0.35 + 8.0))
    assign(super_aft, mat("super_aft", super_col, 0.3))

    # Forward superstructure
    super_fwd = box("super_fwd", length * 0.25, beam * 0.6, 8.0, loc=(-length * 0.45, 0, depth * 0.35 + 6.0))
    assign(super_fwd, mat("super_fwd", super_col, 0.3))

    # Bridge section
    bridge = box("bridge", length * 0.15, beam * 0.3, 10.0, loc=(-length * 0.35, 0, depth * 0.35 + 8.0))
    assign(bridge, mat("bridge", super_col, 0.3))

    # Funnel (QE2's distinctive wide, slightly flared funnel)
    funnel_base = cylinder("funnel_base", beam * 0.3, 18.0, loc=(-length * 0.25, 0, depth * 0.35 + 12.0), verts=16, along="y")
    assign(funnel_base, mat("funnel_base", funnel_col, 0.2))

    # Funnel flare (wider at top)
    funnel_top = cylinder("funnel_top", beam * 0.35, 2.0, loc=(-length * 0.25, 0, depth * 0.35 + 21.0), verts=16, along="y")
    assign(funnel_top, mat("funnel_top", funnel_col, 0.2))

    # Funnel black top
    funnel_black_top = cylinder("funnel_black_top", beam * 0.32, 1.0, loc=(-length * 0.25, 0, depth * 0.35 + 23.0), verts=16, along="y")
    assign(funnel_black_top, mat("funnel_black_top", funnel_top_col, 0.2))

    # Mast ahead of funnel
    mast = cylinder("mast", 1.5, 25.0, loc=(-length * 0.15, 0, depth * 0.35 + 15.0), verts=8, along="y")
    assign(mast, mat("mast", super_col, 0.3))

    # Raked bow (additional geometry for the distinctive QE2 bow)
    bow_rake = box("bow_rake", length * 0.1, beam * 0.8, 3.0, loc=(length * 0.45, 0, depth * 0.35 + 1.0))
    assign(bow_rake, mat("bow_rake", hull_col, 0.4))

    # Breakwaters on foredeck
    breakwater_l = box("breakwater_l", 8.0, 2.0, 3.0, loc=(length * 0.35, -beam * 0.35, depth * 0.35 + 2.0))
    breakwater_r = box("breakwater_r", 8.0, 2.0, 3.0, loc=(length * 0.35, beam * 0.35, depth * 0.35 + 2.0))
    assign(breakwater_l, mat("breakwater_l", super_col, 0.3))
    assign(breakwater_r, mat("breakwater_r", super_col, 0.3))

def main():
    build_qe2()

    # Determine output path
    out_path = DEFAULT_OUT
    if "--" in sys.argv:
        idx = sys.argv.index("--")
        if idx + 1 < len(sys.argv) and sys.argv[idx + 1] == "--out" and idx + 2 < len(sys.argv):
            out_path = sys.argv[idx + 2]

    # Ensure output directory exists
    os.makedirs(os.path.dirname(out_path), exist_ok=True)

    # Export
    export_glb(out_path)

    # Verify output
    if not os.path.exists(out_path):
        print(f"ERROR: {out_path} was not created", file=sys.stderr)
        sys.exit(1)

    size = os.path.getsize(out_path)
    if size >= 8 * 1024 * 1024:
        print(f"ERROR: {out_path} is {size} bytes (>= 8 MB)", file=sys.stderr)
        sys.exit(1)

    # Count triangles
    tri_count = 0
    for obj in bpy.context.scene.objects:
        if obj.type == 'MESH':
            tri_count += len(obj.data.polygons)

    print(f"Exported {out_path} ({size} bytes, {tri_count} triangles)")

if __name__ == "__main__":
    main()
