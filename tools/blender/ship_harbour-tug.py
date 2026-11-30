"""
Headless Blender: low-poly harbour tug GLB for Nig-Sails.
Length 30 m, beam ~11.5 m ESTIMATE, low freeboard, heavy fendering, compact wheelhouse.
Colours: dark hull, safety-red house, black fenders, grey deck. No logos.
Run: blender --background --python tools/blender/ship_harbour-tug.py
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
    # Dimensions: 30 m length, ~11.5 m beam ESTIMATE
    length, beam, depth = 30.0, 11.5, 4.5
    waterline = 0.0

    # Hull - simple barge shape with low freeboard
    hull = box("hull", length, beam, depth * 0.4, loc=(0, 0, waterline + depth * 0.2))
    assign(hull, mat("hull", (0.1, 0.1, 0.1), 0.4))  # dark grey/black

    # Deck - slightly smaller than hull
    deck = box("deck", length * 0.95, beam * 0.9, 0.3, loc=(0, 0, waterline + depth * 0.2 + 0.15))
    assign(deck, mat("deck", (0.7, 0.7, 0.7), 0.5))  # grey deck

    # Wheelhouse - compact, forward of midships
    house = box("house", 6.0, 4.5, 5.0, loc=(-8, 0, waterline + depth * 0.2 + 2.5))
    assign(house, mat("house", (0.8, 0.2, 0.2), 0.3))  # safety red

    # Bridge wings (small extensions on sides)
    wing_l = box("wing_l", 2.5, 1.0, 1.5, loc=(-8 + 3, -2.5, waterline + depth * 0.2 + 3.5))
    wing_r = box("wing_r", 2.5, 1.0, 1.5, loc=(-8 + 3, 2.5, waterline + depth * 0.2 + 3.5))
    assign(wing_l, mat("wing", (0.8, 0.2, 0.2), 0.3))
    assign(wing_r, mat("wing", (0.8, 0.2, 0.2), 0.3))

    # Twin exhaust stacks (short, workboat style)
    stack1 = box("stack1", 1.2, 1.2, 3.0, loc=(-2, -1.5, waterline + depth * 0.2 + 5.0))
    stack2 = box("stack2", 1.2, 1.2, 3.0, loc=(-2, 1.5, waterline + depth * 0.2 + 5.0))
    assign(stack1, mat("stack", (0.2, 0.2, 0.2), 0.2))
    assign(stack2, mat("stack", (0.2, 0.2, 0.2), 0.2))

    # Heavy fendering all around (cylindrical fenders)
    # Bow fender (large pushing fender)
    bow_fender = cylinder("bow_fender", 1.8, 6.0, loc=(length/2 - 1.5, 0, waterline + depth * 0.2 - 0.5), along="x")
    assign(bow_fender, mat("fender", (0.05, 0.05, 0.05), 0.3))  # black

    # Side fenders (spaced along hull)
    for i, x in enumerate([-10, -5, 5, 10]):
        side_fender_l = cylinder(f"side_fender_l_{i}", 0.8, 2.0, loc=(x, -beam/2 + 0.5, waterline + depth * 0.2 - 0.5), along="y")
        side_fender_r = cylinder(f"side_fender_r_{i}", 0.8, 2.0, loc=(x, beam/2 - 0.5, waterline + depth * 0.2 - 0.5), along="y")
        assign(side_fender_l, mat("fender", (0.05, 0.05, 0.05), 0.3))
        assign(side_fender_r, mat("fender", (0.05, 0.05, 0.05), 0.3))

    # Stern fender
    stern_fender = cylinder("stern_fender", 1.8, 6.0, loc=(-length/2 + 1.5, 0, waterline + depth * 0.2 - 0.5), along="x")
    assign(stern_fender, mat("fender", (0.05, 0.05, 0.05), 0.3))

    # Towing winch/H-bitt on afterdeck
    winch = box("winch", 2.0, 1.5, 1.0, loc=(length/2 - 3, 0, waterline + depth * 0.2 + 0.5))
    assign(winch, mat("winch", (0.5, 0.5, 0.5), 0.4))

    # Low bulwarks around deck edge
    bulwark = box("bulwark", length * 0.9, beam * 0.9, 0.2, loc=(0, 0, waterline + depth * 0.2 + 0.15 + 0.3))
    assign(bulwark, mat("bulwark", (0.6, 0.6, 0.6), 0.4))

    # Export
    out_path = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "public", "models", "harbour-tug.glb")
    export_glb(out_path)

    # Verify size
    size = os.path.getsize(out_path)
    if size >= 3 * 1024 * 1024:
        print(f"ERROR: GLB size {size} bytes exceeds 3 MB limit")
        sys.exit(1)

    # Print stats
    tri_count = sum(obj.data.polygons.total for obj in bpy.context.scene.objects if obj.type == 'MESH')
    print(f"Triangles: {tri_count}, Size: {size} bytes")

def main():
    build()

if __name__ == "__main__":
    main()
