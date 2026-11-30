"""
Headless Blender: RMS Lusitania (Cunard liner, heritage).
Published: length 239.9 m, beam 26.7 m. Four funnels (all working), black hull,
white superstructure, Cunard orange-red funnels with black tops. No logos.
Bow toward +X, origin at midships waterline, Z up. Export glTF binary (Y-up).
Run: blender -b --factory-startup -P tools/blender/ship_lusitania.py
"""

import os
import sys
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

def build():
    reset()
    # RMS Lusitania: length 239.9 m, beam 26.7 m
    length = 239.9
    beam = 26.7
    depth = 12.0  # ESTIMATE

    # Hull - black
    hull = box("hull", length, beam, depth)
    assign(hull, mat("hull", (0.1, 0.1, 0.1), 0.4))

    # Superstructure - white
    superstruct_m = mat("superstruct", (0.95, 0.95, 0.95), 0.3)
    # Main superstructure (ESTIMATE dimensions)
    superstruct = box("superstruct", length * 0.6, beam * 0.7, 15, loc=(0, 0, depth * 0.35 + 10))
    assign(superstruct, superstruct_m)

    # Four funnels - Cunard orange-red with black tops
    funnel_m = mat("funnel", (0.85, 0.25, 0.15), 0.3)  # Orange-red
    funnel_top_m = mat("funnel_top", (0.1, 0.1, 0.1), 0.3)  # Black
    funnel_positions = [-60, -20, 20, 60]  # ESTIMATE spacing
    for i, x in enumerate(funnel_positions):
        funnel = cylinder(f"funnel{i}", 8.5, 25, loc=(x, 0, depth * 0.35 + 15), verts=16, along="y")
        assign(funnel, funnel_m)
        funnel_top = cylinder(f"funnel_top{i}", 8.5, 2, loc=(x, 0, depth * 0.35 + 15 + 25), verts=16, along="y")
        assign(funnel_top, funnel_top_m)

    # Two masts
    mast_m = mat("mast", (0.3, 0.3, 0.3), 0.2)
    mast1 = cylinder("mast1", 1.5, 30, loc=(-80, 0, depth * 0.35 + 20), verts=8, along="y")
    assign(mast1, mast_m)
    mast2 = cylinder("mast2", 1.5, 35, loc=(80, 0, depth * 0.35 + 22), verts=8, along="y")
    assign(mast2, mast_m)

    # Simplified lifeboat davits (ESTIMATE)
    davit_m = mat("davit", (0.5, 0.5, 0.5), 0.4)
    for side in [-1, 1]:
        for i in range(4):
            davit = box(f"davit_{side}_{i}", 2, 0.5, 3, loc=((-100 + i * 25) * side, beam * 0.4 * side, depth * 0.35 + 5))
            assign(davit, davit_m)

    # Cruiser stern detail
    stern = box("stern", 15, beam * 0.8, 8, loc=(-length/2 + 5, 0, depth * 0.35 + 2))
    assign(stern, superstruct_m)

    # Export
    out_path = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "public", "models", "lusitania.glb")
    export_glb(out_path)

    # Verify size
    size = os.path.getsize(out_path)
    print(f"Exported {out_path}")
    print(f"File size: {size} bytes ({size / (1024 * 1024):.2f} MB)")

    # Count triangles
    tri_count = 0
    for obj in bpy.context.scene.objects:
        if obj.type == 'MESH':
            tri_count += len(obj.data.polygons)
    print(f"Triangle count: {tri_count}")

    if size >= 8 * 1024 * 1024:
        print("ERROR: File exceeds 8 MB limit")
        sys.exit(1)
    if size == 0:
        print("ERROR: File is empty")
        sys.exit(1)

if __name__ == "__main__":
    build()
