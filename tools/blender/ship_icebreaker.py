"""
Headless Blender: Coast Guard-style icebreaker GLB for Nig-Sails.
120 m LOA, red hull, cream superstructure, dark deck, no logos.
Run: blender --background --python tools/blender/ship_icebreaker.py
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
    reset_scene()

    # Dimensions: 120 m LOA, ~24 m beam ESTIMATE
    length, beam, depth = 120.0, 24.0, 10.0

    # Materials
    hull_col = (0.6, 0.1, 0.1)  # red hull
    house_col = (0.95, 0.95, 0.9)  # cream superstructure
    deck_col = (0.2, 0.2, 0.2)  # dark deck
    stripe_col = (0.8, 0.8, 0.8)  # light stripe

    # Hull - heavy icebreaker shape with raked bow
    hull = box("hull", length, beam, depth * 0.6)
    assign(hull, mat("hull", hull_col, 0.4))

    # Deck - slightly smaller than hull
    deck = box("deck", length * 0.95, beam * 0.95, 0.5, loc=(0, 0, depth * 0.3))
    assign(deck, mat("deck", deck_col, 0.5))

    # Icebreaking bow - extended forward section
    bow_ext = box("bow_ext", length * 0.3, beam * 0.8, depth * 0.4, loc=(length * 0.25, 0, depth * 0.2))
    assign(bow_ext, mat("bow_ext", hull_col, 0.4))

    # Superstructure - tall midships
    house = box("house", length * 0.4, beam * 0.6, depth * 0.8, loc=(0, 0, depth * 0.4 + 5))
    assign(house, mat("house", house_col, 0.3))

    # Bridge - forward part of superstructure
    bridge = box("bridge", length * 0.15, beam * 0.3, depth * 0.6, loc=(length * 0.15, 0, depth * 0.4 + 8))
    assign(bridge, mat("bridge", house_col, 0.2))

    # Funnel - single stack
    funnel = cylinder("funnel", beam * 0.15, depth * 0.8, loc=(length * 0.1, 0, depth * 0.4 + 12), verts=16, along="y")
    assign(funnel, mat("funnel", house_col, 0.2))

    # Helicopter deck - aft
    helideck = box("helideck", length * 0.25, beam * 0.4, 0.5, loc=(-length * 0.3, 0, depth * 0.4 + 3))
    assign(helideck, mat("helideck", deck_col, 0.4))

    # Landing pad markings
    pad_mark = box("pad_mark", length * 0.2, beam * 0.35, 0.05, loc=(-length * 0.3, 0, depth * 0.4 + 3.1))
    assign(pad_mark, mat("pad_mark", stripe_col, 0.8))

    # Mast - work mast
    mast = cylinder("mast", beam * 0.03, depth * 1.2, loc=(length * 0.2, 0, depth * 0.4 + 15), verts=8, along="y")
    assign(mast, mat("mast", (0.3, 0.3, 0.3), 0.3))

    # Waist stripe
    stripe = box("stripe", length * 0.98, beam * 0.98, 0.2, loc=(0, 0, depth * 0.3 + 0.1))
    assign(stripe, mat("stripe", stripe_col, 0.7))

def main():
    build()

    # Export to public/models/icebreaker.glb
    out_path = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "public", "models", "icebreaker.glb")
    export_glb(out_path)

    # Print stats
    file_size = os.path.getsize(out_path)
    tri_count = sum(obj.data.polygons.total for obj in bpy.context.scene.objects if obj.type == 'MESH')
    print(f"Exported icebreaker.glb: {tri_count} triangles, {file_size} bytes")

    # Check size constraint
    if file_size >= 8 * 1024 * 1024:
        print("ERROR: Model exceeds 8 MB limit", file=sys.stderr)
        sys.exit(1)

    if file_size == 0:
        print("ERROR: Empty output file", file=sys.stderr)
        sys.exit(1)

if __name__ == "__main__":
    main()
