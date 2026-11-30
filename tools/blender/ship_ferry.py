"""
Headless Blender: low-poly Ro-Pax ferry GLB for Nig-Sails.
1:1 metre scale, bow toward +X, origin at midships on waterline.
No logos or wordmarks. Livery colours only.
Run: blender -b --factory-startup -P tools/blender/ship_ferry.py
"""

import os
import sys
import math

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
    """Create a box mesh."""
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
    """Build the ferry model."""
    reset_scene()

    # Ferry dimensions (ESTIMATE)
    length = 120.0  # ESTIMATE: mid-range of 80-150 m
    beam = 22.0     # ESTIMATE
    depth = 10.0    # ESTIMATE

    # Materials
    hull_color = (0.85, 0.85, 0.85)  # White hull
    superstructure_color = (0.95, 0.95, 0.95)  # Light gray superstructure
    belt_color = (0.2, 0.4, 0.6)  # Blue belt
    window_color = (0.15, 0.25, 0.35)  # Dark blue for windows
    funnel_color = (0.8, 0.8, 0.8)  # Light gray funnel
    mast_color = (0.7, 0.7, 0.7)  # Medium gray mast

    mat_hull = mat("hull", hull_color, 0.3)
    mat_super = mat("superstructure", superstructure_color, 0.4)
    mat_belt = mat("belt", belt_color, 0.5)
    mat_window = mat("window", window_color, 0.2)
    mat_funnel = mat("funnel", funnel_color, 0.3)
    mat_mast = mat("mast", mast_color, 0.4)

    # Hull (simplified)
    hull = box("hull", length, beam, depth * 0.4)
    assign(hull, mat_hull)

    # Vehicle deck (open area)
    deck = box("deck", length * 0.8, beam * 0.9, 0.5, loc=(0, 0, depth * 0.2))
    assign(deck, mat_super)

    # Superstructure (main body)
    super_width = beam * 0.6
    super_length = length * 0.4
    super_height = depth * 0.6
    super = box("superstructure", super_length, super_width, super_height, loc=(length * 0.2, 0, depth * 0.3))
    assign(super, mat_super)

    # Bow and stern doors (open areas)
    door_width = beam * 0.4
    door_height = depth * 0.3
    bow_door = box("bow_door", door_width, door_height, 0.5, loc=(-length * 0.4, 0, depth * 0.2))
    assign(bow_door, mat_super)
    stern_door = box("stern_door", door_width, door_height, 0.5, loc=(length * 0.4, 0, depth * 0.2))
    assign(stern_door, mat_super)

    # Passenger windows (simplified as rectangles)
    window_width = 1.5
    window_height = 1.2
    window_spacing = 2.0
    for i in range(3):  # Three rows of windows
        for j in range(8):  # Eight windows per row
            x = -length * 0.3 + j * window_spacing
            z = depth * 0.3 + i * window_spacing
            window = box(f"window_{i}_{j}", window_width, window_height, 0.1, loc=(x, beam * 0.25, z))
            assign(window, mat_window)

    # Blue belt (waterline stripe)
    belt_height = 0.5
    belt = box("belt", length * 0.9, beam * 0.95, belt_height, loc=(0, 0, depth * 0.1))
    assign(belt, mat_belt)

    # Funnel
    funnel = cylinder("funnel", beam * 0.1, depth * 0.4, loc=(length * 0.3, 0, depth * 0.5 + depth * 0.2), verts=16, along="y")
    assign(funnel, mat_funnel)

    # Mast
    mast = cylinder("mast", beam * 0.05, depth * 0.8, loc=(length * 0.1, 0, depth * 0.5 + depth * 0.4), verts=8, along="y")
    assign(mast, mat_mast)

    # Sundeck aft (open area)
    sundeck = box("sundeck", length * 0.3, beam * 0.5, 0.3, loc=(length * 0.4, 0, depth * 0.3 + depth * 0.1))
    assign(sundeck, mat_super)

def main():
    """Main entry point."""
    build()

    # Export to public/models/ferry.glb
    output_path = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "public", "models", "ferry.glb")
    export_glb(output_path)

    # Verify the output
    if not os.path.exists(output_path):
        print("ERROR: GLB file not created", file=sys.stderr)
        sys.exit(1)

    file_size = os.path.getsize(output_path)
    if file_size >= 3 * 1024 * 1024:
        print("ERROR: GLB file too large (>= 3 MB)", file=sys.stderr)
        sys.exit(1)

    # Count triangles
    triangle_count = 0
    for obj in bpy.context.scene.objects:
        if obj.type == 'MESH':
            triangle_count += len(obj.data.polygons)

    print(f"Ferry model created successfully")
    print(f"Triangle count: {triangle_count}")
    print(f"File size: {file_size} bytes ({file_size / 1024 / 1024:.2f} MB)")

if __name__ == "__main__":
    main()
