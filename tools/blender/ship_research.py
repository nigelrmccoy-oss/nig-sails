"""
Headless Blender: low-poly research vessel GLB for Nig-Sails.
Length 70 m, beam ~14 m ESTIMATE. White hull with science-blue waist stripe.
No logos or wordmarks. Bow toward +X, origin at midships waterline, Z up.
Run: blender --background --python tools/blender/ship_research.py
"""
import os
import sys

import bpy
from mathutils import Vector

def reset_scene():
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
        obj.rotation_euler[0] = 1.5708  # 90 deg around X
    elif along == "x":
        obj.rotation_euler[1] = 1.5708  # 90 deg around Y
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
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

def build():
    reset_scene()

    # Research vessel dimensions
    length = 70.0  # from docs/MODELS-TODO.md
    beam = 14.0    # ESTIMATE
    depth = 6.0    # ESTIMATE

    # Materials
    white = mat("white", (0.95, 0.95, 0.95), 0.4)
    science_blue = mat("science_blue", (0.2, 0.4, 0.7), 0.3)
    dark_blue = mat("dark_blue", (0.1, 0.2, 0.4), 0.5)

    # Hull (white)
    hull = box("hull", length, beam, depth)
    assign(hull, white)

    # Waist stripe (science blue)
    stripe = box("stripe", length * 0.9, beam * 0.15, depth * 0.1, loc=(0, 0, depth * 0.3))
    assign(stripe, science_blue)

    # Fore superstructure
    fore_house = box("fore_house", 12, beam * 0.6, 8, loc=(-25, 0, depth * 0.3 + 5))
    assign(fore_house, white)

    # Mid superstructure
    mid_house = box("mid_house", 18, beam * 0.7, 10, loc=(-5, 0, depth * 0.3 + 6))
    assign(mid_house, white)

    # Aft working deck (open area)
    aft_deck = box("aft_deck", length * 0.4, beam * 0.8, 0.5, loc=(15, 0, depth * 0.3 + 0.3))
    assign(aft_deck, white)

    # Stern A-frame (gantry)
    a_frame = box("a_frame", 2, beam * 0.8, 12, loc=(28, 0, depth * 0.3 + 7))
    assign(a_frame, dark_blue)

    # Instrument mast
    mast_base = cylinder("mast_base", 0.8, 2, loc=(-10, 0, depth * 0.3 + 8), verts=8, along="y")
    assign(mast_base, dark_blue)
    mast_top = cylinder("mast_top", 0.4, 15, loc=(-10, 0, depth * 0.3 + 10), verts=8, along="y")
    assign(mast_top, dark_blue)

    # Knuckle crane
    crane_base = box("crane_base", 3, 3, 2, loc=(5, beam * 0.35, depth * 0.3 + 3))
    assign(crane_base, dark_blue)
    crane_arm = box("crane_arm", 12, 1.5, 1.5, loc=(11, beam * 0.35, depth * 0.3 + 8))
    assign(crane_arm, dark_blue)

    # Optional moon-pool trunk
    moon_pool = cylinder("moon_pool", 3, 2, loc=(0, 0, depth * 0.3 + 0.5), verts=8, along="y")
    assign(moon_pool, dark_blue)

def main():
    build()
    out_path = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "public", "models", "research.glb")
    export_glb(out_path)

    # Verify output
    if not os.path.exists(out_path):
        print("ERROR: GLB file not created")
        sys.exit(1)

    size = os.path.getsize(out_path)
    if size >= 3 * 1024 * 1024:
        print(f"ERROR: GLB file too large: {size} bytes (max 3 MB)")
        sys.exit(1)

    # Count triangles
    tri_count = 0
    for obj in bpy.context.scene.objects:
        if obj.type == 'MESH':
            tri_count += len(obj.data.polygons)

    print(f"Research vessel: {tri_count} triangles, {size} bytes")
    if size < 3 * 1024 * 1024:
        sys.exit(0)
    else:
        sys.exit(1)

if __name__ == "__main__":
    main()
