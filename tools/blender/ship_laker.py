"""
Headless Blender: Great Lakes bulk carrier (laker) for Nig-Sails.
1:1 metre scale, bow toward +X, origin at midships waterline.
No logos, wordmarks, or hull names. Rust-red hull, white houses, dark stack.
Run: blender -b --factory-startup -P tools/blender/ship_laker.py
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

    # Great Lakes bulk carrier (laker)
    # Length overall: 300 m (thousand-foot class)
    # Beam: 32 m (Great Lakes maximum)
    # Depth and air draft: ESTIMATE
    length = 300.0
    beam = 32.0
    depth = 15.0  # ESTIMATE
    air_draft = 10.0  # ESTIMATE

    # Materials
    hull_m = mat("hull", (0.5, 0.1, 0.1), 0.4)  # Rust-red / ore-carrier hull
    house_m = mat("house", (0.9, 0.9, 0.9), 0.3)  # White houses
    stack_m = mat("stack", (0.1, 0.1, 0.1), 0.2)  # Dark stack
    boom_m = mat("boom", (0.3, 0.3, 0.3), 0.5)  # Self-unloading boom
    hatch_m = mat("hatch", (0.6, 0.6, 0.6), 0.6)  # Hatch covers

    # Hull (simple barge shape with pointed bow)
    # Origin at midships waterline
    stern = -length / 2
    bow = length / 2
    half_beam = beam / 2
    waterline = 0.0
    deck_height = depth * 0.35 + 2.0  # ESTIMATE deck height above waterline

    # Hull vertices (simplified)
    verts = [
        # Bottom hull
        (stern, -half_beam, -depth), (bow, -half_beam * 0.8, -depth),
        (bow, 0, -depth * 0.6), (bow, half_beam * 0.8, -depth),
        (stern, half_beam, -depth),
        # Upper hull
        (stern, -half_beam, waterline), (bow, -half_beam * 0.8, waterline),
        (bow, 0, waterline + 0.5), (bow, half_beam * 0.8, waterline),
        (stern, half_beam, waterline),
    ]
    faces = [
        # Bottom
        (0, 1, 2), (0, 2, 4), (4, 2, 3),
        # Sides
        (0, 1, 6, 5), (1, 2, 7, 6), (2, 3, 8, 7), (3, 4, 9, 8), (4, 0, 5, 9),
        # Deck
        (5, 6, 7, 9),
    ]
    hull = mesh_obj("hull", verts, [], faces)
    assign(hull, hull_m)

    # Forecastle (raised forward section)
    forecastle = box("forecastle", length * 0.25, beam * 0.9, 4.0, loc=(length * 0.3, 0, deck_height))
    assign(forecastle, house_m)

    # Pilothouse (forward on forecastle)
    pilothouse = box("pilothouse", 12.0, 8.0, 8.0, loc=(length * 0.35, 0, deck_height + 6.0))
    assign(pilothouse, house_m)

    # Engine casing (aft)
    engine_casing = box("engine_casing", length * 0.2, beam * 0.8, 6.0, loc=(-length * 0.35, 0, deck_height))
    assign(engine_casing, house_m)

    # Stack (single stack aft)
    stack = cylinder("stack", 6.0, 12.0, loc=(-length * 0.3, 0, deck_height + 14.0), along="y")
    assign(stack, stack_m)

    # Self-unloading boom (along the deck)
    boom = box("boom", length * 0.8, 1.5, 1.5, loc=(0, 0, deck_height + 2.0))
    assign(boom, boom_m)

    # Hatch covers (many along the weather deck)
    hatch_spacing = 15.0
    for i in range(-10, 11, 2):  # ESTIMATE hatch spacing
        hatch = box(f"hatch_{i}", 12.0, beam * 0.85, 1.0, loc=(i * hatch_spacing, 0, deck_height + 0.5))
        assign(hatch, hatch_m)

def main():
    build()

    # Export to public/models/laker.glb
    out_path = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "public", "models", "laker.glb")
    export_glb(out_path)

    # Print stats
    file_size = os.path.getsize(out_path)
    print(f"Exported laker.glb: {file_size} bytes")

    # Check size constraint
    if file_size >= 8 * 1024 * 1024:
        print("ERROR: GLB file exceeds 8 MB limit")
        sys.exit(1)

    if file_size == 0:
        print("ERROR: GLB file is empty")
        sys.exit(1)

    # Count triangles
    bpy.ops.object.select_all(action="SELECT")
    tri_count = sum(obj.data.polygons for obj in bpy.context.selected_objects if obj.type == "MESH")
    print(f"Triangle count: {tri_count}")

if __name__ == "__main__":
    main()
