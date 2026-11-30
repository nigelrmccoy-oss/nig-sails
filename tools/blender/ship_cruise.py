#!/usr/bin/env python3
"""
Headless Blender: low-poly cruise ship GLB for Nig-Sails.
Proportions follow typical modern cruise ship dimensions (300 m LOA, ~38 m beam ESTIMATE).
Livery colours only; no logos or wordmarks. Run: blender -b -P tools/blender/ship_cruise.py
"""
import os
import sys

import bpy
from mathutils import Vector

def reset_scene():
    """Clear the default scene."""
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    return scene

def mesh_obj(name, verts, edges, faces):
    """Create a mesh object from vertices, edges, and faces."""
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(verts, edges, faces)
    mesh.update()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    return obj

def box(name, sx, sy, sz, loc=(0, 0, 0)):
    """Create a box mesh centered at loc with given dimensions."""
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
    """Create a cylinder mesh."""
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=radius, depth=depth, location=loc)
    obj = bpy.context.active_object
    obj.name = name
    if along == "y":
        obj.rotation_euler[0] = 1.5708  # 90 degrees around X
    elif along == "x":
        obj.rotation_euler[1] = 1.5708  # 90 degrees around Y
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    return obj

def mat(name, color, roughness=0.55):
    """Create a Principled BSDF material with given color."""
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    bsdf = m.node_tree.nodes["Principled BSDF"]
    bsdf.inputs["Base Color"].default_value = (*color, 1.0)
    bsdf.inputs["Roughness"].default_value = roughness
    return m

def assign(obj, material):
    """Assign a material to an object."""
    if obj.data.materials:
        obj.data.materials[0] = material
    else:
        obj.data.materials.append(material)

def export_glb(path):
    """Export the scene as GLB."""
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
    """Build a modern cruise ship (300 m LOA, ~38 m beam ESTIMATE)."""
    reset_scene()

    # Dimensions
    length = 300.0  # LOA
    beam = 38.0     # ESTIMATE
    depth = 15.0    # ESTIMATE

    # Materials
    hull_color = (0.95, 0.95, 0.95)  # White hull
    superstructure_color = (0.95, 0.95, 0.95)  # White superstructure
    boot_top_color = (0.2, 0.2, 0.2)  # Dark boot-top
    funnel_color = (0.1, 0.1, 0.3)  # Dark blue funnel
    lifeboat_color = (0.8, 0.8, 0.8)  # Light grey lifeboats

    hull_mat = mat("hull", hull_color, 0.3)
    superstructure_mat = mat("superstructure", superstructure_color, 0.4)
    boot_top_mat = mat("boot_top", boot_top_color, 0.5)
    funnel_mat = mat("funnel", funnel_color, 0.2)
    lifeboat_mat = mat("lifeboat", lifeboat_color, 0.6)

    # Hull (simple barge shape with flared bow)
    hull = box("hull", length, beam, depth)
    assign(hull, hull_mat)

    # Boot-top stripe
    boot_top = box("boot_top", length * 0.95, beam * 0.95, 0.5, loc=(0, 0, depth * 0.3))
    assign(boot_top, boot_top_mat)

    # Superstructure - multiple decks
    deck_height = 4.0  # ESTIMATE deck height
    num_decks = 12     # ESTIMATE number of passenger decks
    deck_width = beam * 0.8
    deck_length = length * 0.7

    # Main superstructure (stacked decks)
    for i in range(num_decks):
        z_pos = depth * 0.3 + deck_height * i
        deck = box(f"deck_{i}", deck_length, deck_width, deck_height, loc=(0, 0, z_pos))
        assign(deck, superstructure_mat)

    # Bridge area (dark window band)
    bridge = box("bridge", deck_length * 0.3, deck_width * 0.8, deck_height * 3, loc=(-length * 0.35, 0, depth * 0.3 + deck_height * 8))
    assign(bridge, mat("bridge", (0.15, 0.15, 0.15), 0.5))

    # Sundeck/pool recess at the aft
    sundeck = box("sundeck", deck_length * 0.6, deck_width * 0.7, deck_height * 2, loc=(length * 0.25, 0, depth * 0.3 + deck_height * 10))
    assign(sundeck, superstructure_mat)

    # Pool (simple rectangle)
    pool = box("pool", deck_length * 0.3, deck_width * 0.4, 0.5, loc=(length * 0.25, 0, depth * 0.3 + deck_height * 11))
    assign(pool, mat("pool", (0.6, 0.8, 0.9), 0.1))

    # Lifeboats on boat deck
    boat_deck_z = depth * 0.3 + deck_height * 11
    lifeboat_spacing = 8.0
    for i, x in enumerate(range(-int(deck_length/2) + 4, int(deck_length/2) - 4, int(lifeboat_spacing))):
        lifeboat = box(f"lifeboat_{i}", 6, 2, 2, loc=(x, beam * 0.4, boat_deck_z + 1))
        assign(lifeboat, lifeboat_mat)

    # Funnels (two funnels, generic shape)
    funnel1 = box("funnel1", 12, 12, 20, loc=(length * 0.2, 0, depth * 0.3 + deck_height * 11))
    assign(funnel1, funnel_mat)

    funnel2 = box("funnel2", 10, 10, 18, loc=(length * 0.1, 0, depth * 0.3 + deck_height * 10))
    assign(funnel2, funnel_mat)

    # Mast (simple pole)
    mast = cylinder("mast", 1.5, 30, loc=(length * 0.3, 0, depth * 0.3 + deck_height * 11), along="y")
    assign(mast, mat("mast", (0.7, 0.7, 0.7), 0.3))

def main():
    """Main entry point."""
    build()

    # Determine output path
    out_path = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "public", "models", "cruise.glb")

    # Export
    export_glb(out_path)

    # Verify output
    if not os.path.exists(out_path):
        print(f"ERROR: {out_path} was not created", file=sys.stderr)
        sys.exit(1)

    file_size = os.path.getsize(out_path)
    if file_size >= 8 * 1024 * 1024:
        print(f"ERROR: {out_path} is {file_size / (1024 * 1024):.2f} MB (over 8 MB limit)", file=sys.stderr)
        sys.exit(1)

    # Count triangles
    triangle_count = 0
    for obj in bpy.context.scene.objects:
        if obj.type == 'MESH':
            triangle_count += len(obj.data.polygons)

    print(f"Exported {out_path} ({file_size} bytes, {triangle_count} triangles)")

if __name__ == "__main__":
    main()
