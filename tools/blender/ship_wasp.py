"""
Headless Blender: Wasp-class amphibious assault ship GLB for Nig-Sails.
Length overall 257 m, waterline beam 32.3 m. Haze grey livery, no logos.
Run: blender --background --python tools/blender/ship_wasp.py
"""
import os
import sys

import bpy
from mathutils import Vector

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "public", "models", "wasp.glb")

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
    # Wasp-class dimensions: 257 m LOA, 32.3 m beam, ESTIMATE 38 m flight deck width
    length, beam, depth = 257.0, 32.3, 12.0
    # Haze grey livery
    grey = (0.5, 0.5, 0.5)

    # Hull - simplified barge shape with pointed bow
    hull = box("hull", length, beam, depth * 0.8)
    assign(hull, mat("hull", grey, 0.4))

    # Flight deck - shorter than carrier, continuous
    deck_width = 38.0  # ESTIMATE
    deck = box("flight-deck", length * 0.85, deck_width, 0.8, loc=(0, 0, depth * 0.4 + 0.4))
    assign(deck, mat("deck", (0.6, 0.6, 0.6), 0.3))

    # Starboard island - mid-forward position, different shape from carrier
    island = box("island", 18.0, 12.0, 15.0, loc=(length * 0.3, beam * 0.35, depth * 0.4 + 7.5))
    assign(island, mat("island", (0.55, 0.55, 0.55), 0.4))

    # Stern well-deck / gate - opening at the transom
    well = box("well-deck", length * 0.25, beam * 0.7, 3.0, loc=(-length * 0.45, 0, depth * 0.4 - 1.0))
    assign(well, mat("well-deck", (0.45, 0.45, 0.45), 0.5))

    # Simplified aircraft elevators (two)
    elevator1 = box("elevator1", 20.0, 4.0, 1.0, loc=(length * 0.2, beam * 0.4, depth * 0.4 + 0.5))
    assign(elevator1, mat("elevator", (0.65, 0.65, 0.65), 0.4))
    elevator2 = box("elevator2", 20.0, 4.0, 1.0, loc=(length * 0.5, beam * 0.4, depth * 0.4 + 0.5))
    assign(elevator2, mat("elevator", (0.65, 0.65, 0.65), 0.4))

    # Funnel / stack
    funnel = box("funnel", 6.0, 6.0, 12.0, loc=(length * 0.25, beam * 0.6, depth * 0.4 + 12.0))
    assign(funnel, mat("funnel", (0.5, 0.5, 0.5), 0.3))

    export_glb(OUT)

    # Verify size
    size = os.path.getsize(OUT)
    if size == 0:
        print("ERROR: GLB is empty", file=sys.stderr)
        sys.exit(1)
    if size >= 8 * 1024 * 1024:
        print("ERROR: GLB exceeds 8 MB limit", file=sys.stderr)
        sys.exit(1)

    # Print stats
    tri_count = sum(obj.data.polygons.total for obj in bpy.context.scene.objects if obj.type == 'MESH')
    print(f"triangles: {tri_count}, bytes: {size}")

if __name__ == "__main__":
    build()
