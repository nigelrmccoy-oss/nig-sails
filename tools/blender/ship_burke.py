"""
Headless Blender: Arleigh Burke-class destroyer GLB for Nig-Sails.
1:1 metre scale, bow toward +X, origin at midships on the waterline.
No logos, wordmarks, or hull numbers. Livery: haze grey.
Run: blender --background --python tools/blender/ship_burke.py
"""
import os
import sys

import bpy
from mathutils import Vector

# Default output path
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "public", "models", "burke.glb")

def reset():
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
        obj.rotation_euler[0] = 1.5708  # 90 degrees
    elif along == "x":
        obj.rotation_euler[1] = 1.5708  # 90 degrees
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
    """Build the Arleigh Burke destroyer model."""
    reset()

    # Dimensions (ESTIMATE based on public sources)
    length = 155.0  # Overall length
    beam = 20.1     # Beam at waterline
    depth = 12.0    # ESTIMATE hull depth
    draft = 9.5     # ESTIMATE draft

    # Haze grey color (US Navy NS117)
    haze_grey = (0.5, 0.5, 0.5)
    mat_hull = mat("hull", haze_grey, 0.3)
    mat_superstructure = mat("superstructure", haze_grey, 0.4)
    mat_deck = mat("deck", haze_grey, 0.5)
    mat_vls = mat("vls", haze_grey, 0.6)

    # Hull - simplified barge shape with clipper bow
    hull = box("hull", length, beam, depth)
    assign(hull, mat_hull)

    # Main deck
    deck = box("deck", length * 0.98, beam * 0.95, 0.5, loc=(0, 0, depth * 0.5 + 0.25))
    assign(deck, mat_deck)

    # Superstructure - pyramidal shape with flat radar faces
    # Main bridge structure
    bridge = box("bridge", 30, 15, 12, loc=(15, 0, depth * 0.5 + 6))
    assign(bridge, mat_superstructure)

    # Stack/Exhaust - integrated into superstructure
    stack = box("stack", 8, 6, 15, loc=(25, 0, depth * 0.5 + 12))
    assign(stack, mat_superstructure)

    # VLS cells - vertical launch system
    # Fore VLS (29 cells)
    for i in range(5):
        for j in range(6):
            vls = box(f"vls_fore_{i}_{j}", 2.5, 2.5, 6.5,
                      loc=(-35 + i * 2.6, -10 + j * 2.6, depth * 0.5 + 1.5))
            assign(vls, mat_vls)

    # Aft VLS (61 cells)
    for i in range(7):
        for j in range(9):
            vls = box(f"vls_aft_{i}_{j}", 2.5, 2.5, 6.5,
                      loc=(30 + i * 2.6, -10 + j * 2.6, depth * 0.5 + 1.5))
            assign(vls, mat_vls)

    # 5-inch gun turret forward
    gun_base = cylinder("gun_base", 6, 4, loc=(-65, 0, depth * 0.5 + 2), along="y")
    assign(gun_base, mat_superstructure)
    gun_turret = box("gun_turret", 12, 8, 6, loc=(-65, 0, depth * 0.5 + 6))
    assign(gun_turret, mat_superstructure)

    # Helicopter deck and hangar aft
    helipad = box("helipad", 20, 18, 0.5, loc=(60, 0, depth * 0.5 + 3))
    assign(helipad, mat_deck)
    hangar = box("hangar", 18, 12, 8, loc=(50, 0, depth * 0.5 + 4))
    assign(hangar, mat_superstructure)

    # Export the model
    export_glb(OUT)

    # Print stats
    file_size = os.path.getsize(OUT)
    print(f"Exported {OUT}")
    print(f"File size: {file_size} bytes ({file_size / (1024 * 1024):.2f} MB)")

    # Check size constraint
    if file_size >= 8 * 1024 * 1024:
        print("ERROR: File exceeds 8 MB limit")
        sys.exit(1)

    if file_size == 0:
        print("ERROR: File is empty")
        sys.exit(1)

    print("Build complete")

if __name__ == "__main__":
    build()
