"""
Headless Blender: RMS Titanic low-poly GLB for Nig-Sails.
Published dimensions: length 269.1 m, beam 28.2 m.
Superstructure heights and funnel dimensions are ESTIMATE.
No logos, wordmarks, or hull names. Four funnels (dummy aft).
Run: blender -b -P tools/blender/ship_titanic.py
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
    faces = [(0, 1, 2, 3), (4, 5, 6, 7), (0, 1, 5, 4), (2, 3, 7, 6), (0, 3, 7, 4), (1, 2, 6, 5)]
    return mesh_obj(name, verts, [], faces)

def cylinder(name, radius, depth, loc=(0, 0, 0), verts=12, along="y"):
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

def hull(name, length, beam, depth, bow=0.18):
    """Simple pointed-bow barge hull, origin at midships waterline."""
    lo, mid, hi = -depth, 0.0, depth * 0.35
    half = beam / 2
    stern = -length / 2
    bow_start = length / 2 - length * bow
    fwd = length / 2
    verts = [
        (stern, -half, lo), (bow_start, -half * 0.95, lo), (fwd, 0, lo + 0.3),
        (bow_start, half * 0.95, lo), (stern, half, lo),
        (stern, -half, hi), (bow_start, -half, hi), (fwd, 0, hi + 0.2),
        (bow_start, half, hi), (stern, half, hi),
    ]
    faces = [
        (0, 1, 2), (0, 2, 4), (4, 2, 3),
        (5, 6, 7, 9), (9, 7, 8),
        (0, 1, 6, 5), (1, 2, 7, 6), (2, 3, 8, 7), (3, 4, 9, 8), (4, 0, 5, 9),
    ]
    obj = mesh_obj(name, verts, [], faces)
    return obj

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

def build_titanic():
    reset()
    # Published dimensions
    length = 269.1
    beam = 28.2
    depth = 15.0  # ESTIMATE

    # Materials
    hull_col = (0.1, 0.1, 0.1)  # Black hull
    super_col = (0.95, 0.95, 0.95)  # White superstructure
    funnel_col = (0.95, 0.9, 0.7)  # Buff/yellow funnels
    funnel_top_col = (0.2, 0.2, 0.2)  # Black funnel tops
    sheer_col = (0.9, 0.8, 0.6)  # Gold/white sheer line

    # Hull
    h = hull("hull", length, beam, depth)
    assign(h, mat("hull", hull_col, 0.4))

    # Main superstructure (house)
    house_length = length * 0.6
    house_width = beam * 0.7
    house_height = 25.0  # ESTIMATE
    house = box("house", house_length, house_width, house_height, loc=(0, 0, depth * 0.35 + house_height / 2))
    assign(house, mat("house", super_col, 0.6))

    # Well decks fore and aft
    well_length = length * 0.15
    well_width = beam * 0.8
    well_height = 3.0  # ESTIMATE
    fore_well = box("fore_well", well_length, well_width, well_height, loc=(-length/2 + well_length/2, 0, depth * 0.35 + well_height / 2))
    aft_well = box("aft_well", well_length, well_width, well_height, loc=(length/2 - well_length/2, 0, depth * 0.35 + well_height / 2))
    assign(fore_well, mat("well", super_col, 0.6))
    assign(aft_well, mat("well", super_col, 0.6))

    # Promenade deck (enclosed windows)
    promenade_length = house_length * 0.8
    promenade_width = house_width * 0.9
    promenade_height = 2.0  # ESTIMATE
    promenade = box("promenade", promenade_length, promenade_width, promenade_height, loc=(0, 0, depth * 0.35 + house_height/2 + promenade_height/2))
    assign(promenade, mat("promenade", super_col, 0.6))

    # Boat deck (top of superstructure)
    boat_length = house_length * 0.9
    boat_width = house_width * 0.95
    boat_height = 2.0  # ESTIMATE
    boat_deck = box("boat_deck", boat_length, boat_width, boat_height, loc=(0, 0, depth * 0.35 + house_height + boat_height/2))
    assign(boat_deck, mat("boat_deck", super_col, 0.6))

    # Four funnels (evenly spaced)
    funnel_spacing = house_length / 5
    funnel_radius = 5.5  # ESTIMATE
    funnel_height = 30.0  # ESTIMATE
    funnel_top_height = 2.0  # ESTIMATE

    for i in range(4):
        funnel_x = -house_length/2 + funnel_spacing * (i + 1)
        funnel = cylinder(f"funnel_{i}", funnel_radius, funnel_height, loc=(funnel_x, 0, depth * 0.35 + funnel_height/2))
        assign(funnel, mat(f"funnel_{i}", funnel_col, 0.3))

        # Funnel top
        funnel_top = cylinder(f"funnel_top_{i}", funnel_radius * 0.9, funnel_top_height, loc=(funnel_x, 0, depth * 0.35 + funnel_height + funnel_top_height/2))
        assign(funnel_top, mat(f"funnel_top_{i}", funnel_top_col, 0.2))

    # Two masts
    mast_radius = 0.8  # ESTIMATE
    mast_height = 40.0  # ESTIMATE

    # Foremast (ahead of first funnel)
    foremast = cylinder("foremast", mast_radius, mast_height, loc=(-house_length/2 + funnel_spacing * 0.8, 0, depth * 0.35 + mast_height/2))
    assign(foremast, mat("foremast", (0.3, 0.3, 0.3), 0.4))

    # Mainmast (aft of fourth funnel)
    mainmast = cylinder("mainmast", mast_radius, mast_height, loc=(house_length/2 - funnel_spacing * 0.8, 0, depth * 0.35 + mast_height/2))
    assign(mainmast, mat("mainmast", (0.3, 0.3, 0.3), 0.4))

    # Sheer line (thin stripe along hull)
    sheer_height = 0.2  # ESTIMATE
    sheer = box("sheer", length * 0.95, 0.1, sheer_height, loc=(0, 0, depth * 0.35 + sheer_height/2))
    assign(sheer, mat("sheer", sheer_col, 0.5))

    # Export
    export_glb(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "public", "models", "titanic.glb"))

def main():
    build_titanic()
    print("Titanic model built")

if __name__ == "__main__":
    main()
