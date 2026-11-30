#!/usr/bin/env python3
"""
Headless Blender generator for ocean tug (offshore tug).
Builds a 70 m ocean tug with realistic proportions, no logos.
Run: blender -b --factory-startup -P tools/blender/ship_ocean-tug.py
"""
import os
import sys
import math

import bpy
from mathutils import Vector

# Default output path
DEFAULT_OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "public", "models", "ocean-tug.glb")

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
    """Create a box mesh centered at loc."""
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
    """Create a cylinder centered at loc."""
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
    """Create a Principled BSDF material."""
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    bsdf = m.node_tree.nodes["Principled BSDF"]
    bsdf.inputs["Base Color"].default_value = (*color, 1.0)
    bsdf.inputs["Roughness"].default_value = roughness
    return m

def assign(obj, material):
    """Assign material to object."""
    if obj.data.materials:
        obj.data.materials[0] = material
    else:
        obj.data.materials.append(material)

def export_glb(path):
    """Export scene as GLB."""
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

def build_ocean_tug():
    """Build ocean tug model (70 m LOA ESTIMATE)."""
    reset_scene()

    # Dimensions ESTIMATE based on typical ocean tugs (60-80 m range)
    length = 70.0  # m
    beam = 16.0    # m
    depth = 6.5    # m
    draft = 5.0    # m

    # Colors
    hull_color = (0.15, 0.15, 0.15)  # Dark gray hull
    boot_top_color = (0.65, 0.15, 0.15)  # Red boot top
    house_color = (0.95, 0.95, 0.9)  # White/buff house
    deck_color = (0.5, 0.5, 0.5)  # Gray deck
    fender_color = (0.2, 0.2, 0.2)  # Dark fender

    # Hull (simplified with sheer and forecastle)
    # Main hull body
    hull_body = box("hull_body", length * 0.9, beam * 0.95, draft * 0.8, loc=(0, 0, draft * 0.4))
    assign(hull_body, mat("hull", hull_color, 0.4))

    # Forecastle (raised forward section)
    forecastle = box("forecastle", length * 0.35, beam * 0.9, draft * 0.6, loc=(length * 0.25, 0, draft * 0.3 + 1.5))
    assign(forecastle, mat("hull", hull_color, 0.4))

    # Boot top (red stripe)
    boot_top = box("boot_top", length * 0.95, beam * 0.95, 0.5, loc=(0, 0, draft * 0.4 + 0.25))
    assign(boot_top, mat("boot_top", boot_top_color, 0.5))

    # Main deck
    deck = box("deck", length * 0.95, beam * 0.95, 0.4, loc=(0, 0, draft * 0.4 + 0.2))
    assign(deck, mat("deck", deck_color, 0.5))

    # Fendering (modest, not full wrap-around)
    # Port side fenders
    fender_port = box("fender_port", length * 0.8, 0.3, draft * 0.8, loc=(-length * 0.4, -beam * 0.5 + 0.15, draft * 0.4))
    assign(fender_port, mat("fender", fender_color, 0.6))
    # Starboard side fenders
    fender_starboard = box("fender_starboard", length * 0.8, 0.3, draft * 0.8, loc=(-length * 0.4, beam * 0.5 - 0.15, draft * 0.4))
    assign(fender_starboard, mat("fender", fender_color, 0.6))

    # Wheelhouse (seagoing style)
    house = box("house", 12.0, 10.0, 8.0, loc=(length * 0.15, 0, draft * 0.4 + 6.0))
    assign(house, mat("house", house_color, 0.3))

    # Work mast (aft of wheelhouse)
    mast = cylinder("mast", 0.6, 12.0, loc=(length * 0.05, 0, draft * 0.4 + 10.0), along="y")
    assign(mast, mat("mast", (0.3, 0.3, 0.3), 0.4))

    # Funnel/exhaust stack (abaft wheelhouse)
    funnel = cylinder("funnel", 2.5, 6.0, loc=(length * -0.15, 0, draft * 0.4 + 8.0), along="y")
    assign(funnel, mat("funnel", (0.7, 0.7, 0.7), 0.3))

    # Towing arch/fairlead on afterdeck
    arch_base = box("arch_base", 8.0, 4.0, 2.0, loc=(length * -0.35, 0, draft * 0.4 + 1.0))
    assign(arch_base, mat("arch", (0.4, 0.4, 0.4), 0.5))
    arch_top = box("arch_top", 6.0, 1.5, 3.0, loc=(length * -0.35, 0, draft * 0.4 + 4.5))
    assign(arch_top, mat("arch", (0.4, 0.4, 0.4), 0.5))

    # Export
    export_glb(DEFAULT_OUT)

def main():
    """Main entry point."""
    build_ocean_tug()

    # Verify output
    if not os.path.exists(DEFAULT_OUT):
        print(f"ERROR: {DEFAULT_OUT} not created", file=sys.stderr)
        sys.exit(1)

    size = os.path.getsize(DEFAULT_OUT)
    if size >= 300 * 1024:
        print(f"ERROR: {DEFAULT_OUT} is {size} bytes (over 300 KB limit)", file=sys.stderr)
        sys.exit(1)

    # Count triangles
    bpy.ops.object.select_all(action="SELECT")
    tri_count = sum(obj.data.polygons for obj in bpy.context.selected_objects if obj.type == 'MESH')
    print(f"Exported {DEFAULT_OUT} - {tri_count} triangles, {size} bytes")

if __name__ == "__main__":
    main()
