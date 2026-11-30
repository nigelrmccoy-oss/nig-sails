"""
Headless Blender: generic warship (AIS type 35) for Nig-Sails.
150 m LOA, 18 m beam ESTIMATE. Haze grey livery, no logos.
Bow toward +X, origin at midships waterline, Z up in Blender.
Run: blender --background --python tools/blender/ship_warship.py
"""
import os
import sys

import bpy
from mathutils import Vector

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "public", "models", "warship.glb")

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
        obj.rotation_euler[0] = 1.5708  # 90 degrees
    elif along == "x":
        obj.rotation_euler[1] = 1.5708  # 90 degrees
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
    # Generic warship: 150 m LOA, 18 m beam ESTIMATE
    length, beam, depth = 150.0, 18.0, 8.0

    # Hull - simple barge shape with pointed bow
    h = mesh_obj("hull", [
        # Bottom
        (-length/2, -beam/2, -depth), (length/2, -beam/2, -depth),
        (length/2, beam/2, -depth), (-length/2, beam/2, -depth),
        # Top
        (-length/2, -beam/2, 0), (length/2, -beam/2, 0),
        (length/2, beam/2, 0), (-length/2, beam/2, 0),
    ], [
        # Bottom faces
        (0, 1, 2, 3),
        # Sides
        (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7),
        # Top faces
        (4, 5, 6, 7),
    ])
    assign(h, mat("hull", (0.5, 0.5, 0.5), 0.4))  # Haze grey

    # Superstructure - simple boxy shape forward
    superstruct = box("superstruct", length * 0.3, beam * 0.6, 12.0, loc=(-length/4, 0, 2.0))
    assign(superstruct, mat("superstruct", (0.6, 0.6, 0.6), 0.5))

    # Gun turret forward
    turret = cylinder("turret", beam * 0.15, 8.0, loc=(-length/2 + 10, 0, 4.0), verts=16, along="y")
    assign(turret, mat("turret", (0.55, 0.55, 0.55), 0.4))
    turret_base = cylinder("turret_base", beam * 0.2, 4.0, loc=(-length/2 + 10, 0, 2.0), verts=16, along="y")
    assign(turret_base, mat("turret_base", (0.5, 0.5, 0.5), 0.5))

    # Mast - lattice style
    mast = cylinder("mast", beam * 0.05, 25.0, loc=(-length/4, 0, 12.5), verts=8, along="y")
    assign(mast, mat("mast", (0.65, 0.65, 0.65), 0.3))
    mast_cross = box("mast_cross", length * 0.15, beam * 0.05, beam * 0.05, loc=(-length/4, 0, 25.0))
    assign(mast_cross, mat("mast_cross", (0.65, 0.65, 0.65), 0.3))

    # Funnel/midships exhaust
    funnel = cylinder("funnel", beam * 0.15, 10.0, loc=(0, 0, 8.0), verts=12, along="y")
    assign(funnel, mat("funnel", (0.6, 0.6, 0.6), 0.4))
    funnel_top = cylinder("funnel_top", beam * 0.18, 2.0, loc=(0, 0, 13.0), verts=12, along="y")
    assign(funnel_top, mat("funnel_top", (0.65, 0.65, 0.65), 0.5))

    # Aft flight deck
    flight_deck = box("flight_deck", length * 0.25, beam * 0.8, 2.0, loc=(length/4, 0, 2.0))
    assign(flight_deck, mat("flight_deck", (0.55, 0.55, 0.55), 0.5))

    # Optional CIWS tub aft
    ciws = box("ciws", beam * 0.1, beam * 0.1, 4.0, loc=(length/2 - 15, 0, 4.0))
    assign(ciws, mat("ciws", (0.5, 0.5, 0.5), 0.4))

    export_glb(OUT)

def main():
    build()
    # Verify output
    if not os.path.exists(OUT):
        print("ERROR: GLB not created")
        sys.exit(1)
    size = os.path.getsize(OUT)
    if size >= 8 * 1024 * 1024:
        print("ERROR: GLB too large")
        sys.exit(1)
    # Count triangles
    bpy.ops.object.select_all(action="SELECT")
    tri_count = sum(obj.data.polygons for obj in bpy.context.selected_objects if obj.type == 'MESH')
    print(f"Triangles: {tri_count}, Size: {size} bytes")
    if size == 0:
        print("ERROR: Empty GLB")
        sys.exit(1)

if __name__ == "__main__":
    main()
