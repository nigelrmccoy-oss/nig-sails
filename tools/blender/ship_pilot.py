"""
Headless Blender: low-poly pilot boat GLB for Nig-Sails.
1:1 metre scale, bow toward +X, origin at midships waterline.
No logos, wordmarks, or text. Livery colours only.
Run: blender --background --python tools/blender/ship_pilot.py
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
    return mesh_obj(name, verts, faces, faces)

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

def build_pilot_boat():
    """Build a pilot boat model."""
    reset_scene()

    # Dimensions (ESTIMATE)
    length = 18.0  # ESTIMATE: mid value of 15-20 m range
    beam = 5.5  # ESTIMATE
    depth = 2.5  # ESTIMATE

    # Colors
    pilot_orange = (1.0, 0.25, 0.0)  # Bright pilot orange
    dark_hull = (0.1, 0.1, 0.15)  # Dark grey/black
    black = (0.05, 0.05, 0.05)  # Black for fenders

    # Hull (deep-vee planing hull)
    hull = mesh_obj("hull", [
        # Bottom
        (-length/2, -beam/2, 0), (length/2, -beam/2, 0), (length/2, beam/2, 0), (-length/2, beam/2, 0),
        # Transom
        (length/2, -beam/2, 0), (length/2, -beam/2, 1.5), (length/2, beam/2, 1.5), (length/2, beam/2, 0),
        # Bow
        (-length/2, -beam/2, 0), (-length/2, -beam/2, 1.0), (-length/2, beam/2, 1.0), (-length/2, beam/2, 0),
        # Shoulder line
        (-length/2 + 2, -beam/2 - 0.3, 0.8), (-length/2 + 2, -beam/2 - 0.3, 1.2),
        (-length/2 + 2, beam/2 + 0.3, 1.2), (-length/2 + 2, beam/2 + 0.3, 0.8),
    ], [], [
        # Bottom faces
        (0, 1, 2, 3),
        # Transom faces
        (4, 5, 6, 7),
        # Bow faces
        (8, 9, 10, 11),
        # Shoulder fender faces (port and starboard)
        (12, 13, 14, 15),
    ])
    assign(hull, mat("hull", dark_hull, 0.4))

    # Cabin (self-righting profile)
    cabin = box("cabin", beam * 0.8, beam * 0.6, 2.5, loc=(0, 0, 1.2))
    assign(cabin, mat("cabin", pilot_orange, 0.3))

    # Cockpit (aft)
    cockpit = box("cockpit", beam * 0.6, beam * 0.4, 0.8, loc=(length/2 - 1.5, 0, 1.0))
    assign(cockpit, mat("cockpit", pilot_orange, 0.3))

    # Fendering (belt fendering)
    fender_port = box("fender_port", length * 0.7, 0.3, 0.5, loc=(-length/2 + 1, -beam/2 - 0.15, 0.7))
    fender_starboard = box("fender_starboard", length * 0.7, 0.3, 0.5, loc=(-length/2 + 1, beam/2 + 0.15, 0.7))
    assign(fender_port, mat("fender", black, 0.2))
    assign(fender_starboard, mat("fender", black, 0.2))

    # Mast with radar disc
    mast = cylinder("mast", 0.1, 3.0, loc=(length/2 - 2, 0, 3.5), along="y")
    assign(mast, mat("mast", dark_hull, 0.5))

    radar = cylinder("radar", 0.3, 0.1, loc=(length/2 - 2, 0, 6.5), along="y")
    assign(radar, mat("radar", dark_hull, 0.3))

    # Export
    export_glb("public/models/pilot.glb")

    # Verify size
    file_size = os.path.getsize("public/models/pilot.glb")
    if file_size >= 300 * 1024:
        print(f"ERROR: GLB too large: {file_size} bytes (max 300 KB)")
        sys.exit(1)

    # Count triangles
    tri_count = sum(len(poly.vertices) - 2 for poly in bpy.context.scene.objects["hull"].data.polygons)
    tri_count += sum(len(poly.vertices) - 2 for poly in bpy.context.scene.objects["cabin"].data.polygons)
    tri_count += sum(len(poly.vertices) - 2 for poly in bpy.context.scene.objects["cockpit"].data.polygons)
    tri_count += sum(len(poly.vertices) - 2 for poly in bpy.context.scene.objects["fender_port"].data.polygons)
    tri_count += sum(len(poly.vertices) - 2 for poly in bpy.context.scene.objects["fender_starboard"].data.polygons)
    tri_count += sum(len(poly.vertices) - 2 for poly in bpy.context.scene.objects["mast"].data.polygons)
    tri_count += sum(len(poly.vertices) - 2 for poly in bpy.context.scene.objects["radar"].data.polygons)

    print(f"Pilot boat: {tri_count} triangles, {file_size} bytes")
    if file_size == 0:
        print("ERROR: Empty GLB file")
        sys.exit(1)

def main():
    build_pilot_boat()

if __name__ == "__main__":
    main()
