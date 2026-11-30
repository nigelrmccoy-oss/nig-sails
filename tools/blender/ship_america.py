"""
Headless Blender: SS America (1939) heritage liner.
Published: length overall 220.4 m, beam 28.4 m.
ESTIMATE: superstructure heights, funnel heights, mast heights, deck details.
Livery: black hull, white superstructure, red funnels with white and blue bands.
No logos, wordmarks, or text. Bow toward +X, origin at midships waterline, Z up.
Run: blender -b --factory-startup -P tools/blender/ship_america.py
"""

import os
import sys

import bpy
from mathutils import Vector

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

def build_america():
    # Clear scene
    bpy.ops.wm.read_factory_settings(use_empty=True)

    # SS America dimensions
    length = 220.4  # published
    beam = 28.4     # published
    depth = 15.0    # ESTIMATE

    # Livery colors
    hull_color = (0.1, 0.1, 0.1)  # black
    super_color = (0.95, 0.95, 0.95)  # white
    funnel_color = (0.8, 0.1, 0.1)  # red
    funnel_band_color = (0.95, 0.95, 0.95)  # white band
    funnel_blue_band_color = (0.2, 0.3, 0.8)  # blue band

    # Create hull
    hull = box("hull", length, beam, depth, loc=(0, 0, depth/2))
    assign(hull, mat("hull", hull_color, 0.4))

    # Create superstructure - longer foredeck, lower profile
    # Forward superstructure
    fwd_super = box("fwd_super", length * 0.45, beam * 0.7, 12.0, loc=(-length * 0.2, 0, depth/2 + 12.0))
    assign(fwd_super, mat("super", super_color, 0.3))

    # Mid superstructure
    mid_super = box("mid_super", length * 0.3, beam * 0.6, 10.0, loc=(0, 0, depth/2 + 10.0))
    assign(mid_super, mat("super", super_color, 0.3))

    # Aft superstructure
    aft_super = box("aft_super", length * 0.35, beam * 0.65, 8.0, loc=(length * 0.2, 0, depth/2 + 8.0))
    assign(aft_super, mat("super", super_color, 0.3))

    # Create two funnels
    funnel1 = cylinder("funnel1", beam * 0.15, 18.0, loc=(-length * 0.15, 0, depth/2 + 18.0), verts=16, along="y")
    assign(funnel1, mat("funnel", funnel_color, 0.2))

    funnel2 = cylinder("funnel2", beam * 0.13, 16.0, loc=(-length * 0.3, 0, depth/2 + 16.0), verts=16, along="y")
    assign(funnel2, mat("funnel", funnel_color, 0.2))

    # Add white bands to funnels
    funnel1_band = cylinder("funnel1_band", beam * 0.15, 1.0, loc=(-length * 0.15, 0, depth/2 + 18.0 + 9.0), verts=16, along="y")
    assign(funnel1_band, mat("funnel_band", funnel_band_color, 0.1))

    funnel2_band = cylinder("funnel2_band", beam * 0.13, 1.0, loc=(-length * 0.3, 0, depth/2 + 16.0 + 8.0), verts=16, along="y")
    assign(funnel2_band, mat("funnel_band", funnel_band_color, 0.1))

    # Add blue bands to funnels (narrow)
    funnel1_blue = cylinder("funnel1_blue", beam * 0.15, 0.3, loc=(-length * 0.15, 0, depth/2 + 18.0 + 9.5), verts=16, along="y")
    assign(funnel1_blue, mat("funnel_blue", funnel_blue_band_color, 0.1))

    funnel2_blue = cylinder("funnel2_blue", beam * 0.13, 0.3, loc=(-length * 0.3, 0, depth/2 + 16.0 + 8.5), verts=16, along="y")
    assign(funnel2_blue, mat("funnel_blue", funnel_blue_band_color, 0.1))

    # Create two masts
    mast1 = cylinder("mast1", beam * 0.03, 25.0, loc=(-length * 0.35, 0, depth/2 + 25.0), verts=8, along="y")
    assign(mast1, mat("mast", (0.3, 0.3, 0.3), 0.2))

    mast2 = cylinder("mast2", beam * 0.03, 22.0, loc=(length * 0.3, 0, depth/2 + 22.0), verts=8, along="y")
    assign(mast2, mat("mast", (0.3, 0.3, 0.3), 0.2))

    # Create cruiser stern (rounded aft end)
    stern = box("stern", length * 0.15, beam * 0.9, depth * 0.8, loc=(length * 0.45, 0, depth/2))
    assign(stern, mat("stern", hull_color, 0.4))

def main():
    # Parse optional output path
    output_path = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "public", "models", "america.glb")

    # Build the ship
    build_america()

    # Export
    export_glb(output_path)

    # Check file size
    if not os.path.exists(output_path):
        print(f"ERROR: {output_path} not created")
        sys.exit(1)

    file_size = os.path.getsize(output_path)
    if file_size >= 8 * 1024 * 1024:
        print(f"ERROR: {output_path} is {file_size / (1024*1024):.2f} MB (over 8 MB limit)")
        sys.exit(1)

    # Count triangles
    tri_count = sum(obj.data.polygons.__len__() for obj in bpy.context.scene.objects if obj.type == 'MESH')
    print(f"Exported {output_path}: {tri_count} triangles, {file_size} bytes ({file_size / (1024*1024):.2f} MB)")

if __name__ == "__main__":
    main()
