"""
Headless Blender: Nimitz/Ford-class aircraft carrier GLB for Nig-Sails.
1:1 metre scale, bow toward +X, origin at midships waterline.
No logos, wordmarks, or insignia. Livery: haze grey.
Run: blender -b -P tools/blender/ship_carrier.py
"""
import os
import sys

import bpy
from mathutils import Vector

# Default output path
DEFAULT_OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "public", "models", "carrier.glb")

def reset():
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
    return path

def build():
    reset()

    # Nimitz/Ford-class carrier dimensions (ESTIMATE for some features)
    # Length overall: 333 m (generic between Nimitz 332.8 m and Ford ~337 m)
    # Waterline beam: ~41 m, Flight deck width: ~77 m
    length = 333.0
    beam = 41.0
    depth = 15.0  # ESTIMATE hull depth
    flight_deck_width = 77.0
    island_width = 18.0  # ESTIMATE
    island_depth = 30.0  # ESTIMATE
    island_height = 25.0  # ESTIMATE

    # Haze grey color
    haze_grey = (0.5, 0.5, 0.5)
    mat_hull = mat("hull", haze_grey, 0.4)
    mat_deck = mat("deck", haze_grey, 0.3)
    mat_island = mat("island", haze_grey, 0.35)

    # Main hull (simplified)
    hull = box("hull", length, beam, depth, loc=(0, 0, depth / 2))
    assign(hull, mat_hull)

    # Flight deck (long flat deck with angled landing area)
    # Main deck extends full length
    main_deck = box("main_deck", length, flight_deck_width, 2.0, loc=(0, 0, depth + 1.0))
    assign(main_deck, mat_deck)

    # Angled landing area (port side, ~10 degrees angle)
    angled_length = 60.0  # ESTIMATE
    angled_width = flight_deck_width * 0.6  # ESTIMATE
    angled_height = 10.0  # ESTIMATE
    angled_deck = box("angled_deck", angled_length, angled_width, 2.0, loc=(-length/2 + angled_length/2, -flight_deck_width/2 + angled_width/2, depth + 1.0 + angled_height))
    angled_deck.rotation_euler[2] = -0.174533  # ~10 degrees
    assign(angled_deck, mat_deck)

    # Island (starboard side)
    island_x = length / 2 - 50.0  # ESTIMATE position from bow
    island = box("island", island_depth, island_width, island_height, loc=(island_x, flight_deck_width/2 - island_width/2, depth + island_height/2))
    assign(island, mat_island)

    # Simplified jet blast deflectors (4 boxes along the deck)
    for i in range(4):
        jbd_x = -length/2 + 20.0 + i * (length - 40.0) / 3
        jbd = box(f"jbd_{i}", 12.0, 8.0, 3.0, loc=(jbd_x, 0, depth + 3.0))
        assign(jbd, mat_deck)

    # Hurricane bow (curved front)
    bow_radius = 15.0  # ESTIMATE
    bow_height = 8.0  # ESTIMATE
    bow = cylinder("bow", bow_radius, bow_height, loc=(-length/2, 0, depth + bow_height/2), verts=16, along="x")
    assign(bow, mat_hull)

    # Export
    out_path = DEFAULT_OUT
    if "--" in sys.argv:
        idx = sys.argv.index("--")
        if idx + 1 < len(sys.argv) and sys.argv[idx + 1] == "--out" and idx + 2 < len(sys.argv):
            out_path = sys.argv[idx + 2]

    export_glb(out_path)

    # Verify output
    if not os.path.exists(out_path):
        print(f"ERROR: {out_path} not created")
        sys.exit(1)

    size = os.path.getsize(out_path)
    if size >= 8 * 1024 * 1024:
        print(f"ERROR: {out_path} is {size} bytes (>= 8 MB)")
        sys.exit(1)

    # Print stats
    tri_count = sum(obj.data.polygons.total for obj in bpy.context.scene.objects if obj.type == 'MESH')
    print(f"Exported {out_path} - {size} bytes, {tri_count} triangles")

if __name__ == "__main__":
    build()
