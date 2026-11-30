"""
Headless Blender: low-poly sailboat/yacht (sloop) for Nig-Sails.
1:1 metre scale, bow toward +X, origin at midships waterline.
No logos, wordmarks, or sail numbers. White sails, cream hull, grey deck.
Run: blender -b --factory-startup -P tools/blender/ship_sailboat.py
"""
import math
import os
import sys

import bpy
from mathutils import Vector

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
    faces = [
        (0, 1, 2, 3), (4, 5, 6, 7), (0, 1, 5, 4),
        (2, 3, 7, 6), (0, 3, 7, 4), (1, 2, 6, 5),
    ]
    return mesh_obj(name, verts, [], faces)

def cylinder(name, radius, depth, loc=(0, 0, 0), verts=12, along="y"):
    bpy.ops.mesh.primitive_cylinder_add(
        vertices=verts, radius=radius, depth=depth, location=loc
    )
    obj = bpy.context.active_object
    obj.name = name
    if along == "y":
        obj.rotation_euler[0] = math.pi / 2
    elif along == "x":
        obj.rotation_euler[1] = math.pi / 2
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
    reset()

    # Sailboat dimensions (ESTIMATE)
    length = 15.0  # Length overall, ESTIMATE (mid of 12-18 m range)
    beam = 4.5     # Beam, ESTIMATE
    draft = 1.5    # Draft, ESTIMATE
    cabin_length = 6.0  # ESTIMATE
    cabin_width = 3.0   # ESTIMATE
    cabin_height = 3.5  # ESTIMATE
    cockpit_length = 3.0  # ESTIMATE
    cockpit_width = 2.5   # ESTIMATE
    cockpit_depth = 0.3  # ESTIMATE

    # Hull (simple rounded shape)
    hull = box("hull", length, beam, draft * 0.8, loc=(0, 0, draft * 0.4))
    assign(hull, mat("hull", (0.98, 0.96, 0.90), 0.3))  # Cream/white hull

    # Deck (flat surface)
    deck = box("deck", length * 0.95, beam * 0.95, 0.1, loc=(0, 0, draft * 0.4 + 0.05))
    assign(deck, mat("deck", (0.6, 0.55, 0.45), 0.4))  # Teak/grey deck

    # Cabin trunk
    cabin = box("cabin", cabin_length, cabin_width, cabin_height, loc=(-length * 0.25, 0, draft * 0.4 + cabin_height * 0.5))
    assign(cabin, mat("cabin", (0.95, 0.95, 0.95), 0.2))  # White cabin

    # Cockpit (sunken area at stern)
    cockpit = box("cockpit", cockpit_length, cockpit_width, cockpit_depth, loc=(length * 0.35, 0, draft * 0.4 + cockpit_depth * 0.5))
    assign(cockpit, mat("cockpit", (0.6, 0.55, 0.45), 0.4))  # Teak/grey cockpit

    # Mast (tall and thin)
    mast_height = 18.0  # ESTIMATE
    mast_radius = 0.15  # ESTIMATE
    mast = cylinder("mast", mast_radius, mast_height, loc=(length * 0.3, 0, draft * 0.4 + mast_height * 0.5), along="z")
    assign(mast, mat("mast", (0.3, 0.25, 0.2), 0.3))  # Dark wood mast

    # Boom (horizontal spar at base of mast)
    boom_length = 8.0  # ESTIMATE
    boom_radius = 0.1  # ESTIMATE
    boom = cylinder("boom", boom_radius, boom_length, loc=(length * 0.3, 0, draft * 0.4 + mast_height * 0.5), along="x")
    assign(boom, mat("boom", (0.3, 0.25, 0.2), 0.3))  # Dark wood boom

    # Forestay (wire from mast top to bow)
    forestay_radius = 0.01  # ESTIMATE
    forestay = cylinder("forestay", forestay_radius, length * 0.4, loc=(length * 0.3, 0, draft * 0.4 + mast_height * 0.5), along="x")
    forestay.rotation_euler[1] = math.radians(15)  # Angle slightly forward
    assign(forestay, mat("forestay", (0.8, 0.8, 0.8), 0.1))  # Light grey wire

    # Backstay (wire from mast top to stern)
    backstay_radius = 0.01  # ESTIMATE
    backstay = cylinder("backstay", backstay_radius, length * 0.4, loc=(length * 0.3, 0, draft * 0.4 + mast_height * 0.5), along="x")
    backstay.rotation_euler[1] = math.radians(-15)  # Angle slightly backward
    assign(backstay, mat("backstay", (0.8, 0.8, 0.8), 0.1))  # Light grey wire

    # Rudder (vertical at stern)
    rudder_height = 2.0  # ESTIMATE
    rudder_width = 0.3  # ESTIMATE
    rudder = box("rudder", rudder_width, rudder_width, rudder_height, loc=(length * 0.45, 0, draft * 0.4 + rudder_height * 0.5))
    assign(rudder, mat("rudder", (0.3, 0.2, 0.15), 0.3))  # Dark wood rudder

    # Keel (fin below waterline)
    keel_length = 4.0  # ESTIMATE
    keel_height = 1.0  # ESTIMATE
    keel_width = 0.5  # ESTIMATE
    keel = box("keel", keel_width, keel_width, keel_height, loc=(0, 0, -keel_height * 0.5))
    assign(keel, mat("keel", (0.2, 0.15, 0.1), 0.5))  # Dark keel

    # Mainsail (triangular, white)
    mainsail = box("mainsail", boom_length * 0.8, mast_height * 0.6, 0.05,
                   loc=(length * 0.3 + boom_length * 0.4, 0, draft * 0.4 + mast_height * 0.3))
    mainsail.rotation_euler[1] = math.radians(30)  # Angle for sail shape
    assign(mainsail, mat("mainsail", (1.0, 1.0, 1.0), 0.0))  # Pure white sail

    # Jib (triangular, white)
    jib = box("jib", length * 0.2, mast_height * 0.4, 0.05,
              loc=(length * 0.1, 0, draft * 0.4 + mast_height * 0.2))
    jib.rotation_euler[1] = math.radians(45)  # Angle for sail shape
    assign(jib, mat("jib", (1.0, 1.0, 1.0), 0.0))  # Pure white sail

def main():
    build()

    # Export to public/models/sailboat.glb
    out_path = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "public", "models", "sailboat.glb")
    export_glb(out_path)

    # Verify output
    if not os.path.exists(out_path):
        print("ERROR: GLB file not created")
        sys.exit(1)

    size = os.path.getsize(out_path)
    if size >= 3 * 1024 * 1024:
        print(f"ERROR: GLB file too large ({size} bytes)")
        sys.exit(1)

    # Count triangles
    tri_count = 0
    for obj in bpy.context.scene.objects:
        if obj.type == 'MESH':
            tri_count += len(obj.data.polygons)

    print(f"Exported sailboat.glb: {tri_count} triangles, {size} bytes")
    sys.exit(0)

if __name__ == "__main__":
    main()
