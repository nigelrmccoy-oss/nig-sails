# Blender Kit for Nig-Sails

This directory contains Blender scripts for generating 3D models used in the Nig-Sails nautical globe application.

## Setup

Before using the kit in your generator scripts, you must:

```python
import bpy
import sys
import os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import kit as L
```

## Available Functions

The kit provides these helper functions:

- `box(name, sx, sy, sz, loc=(0, 0, 0))` - Create a box mesh
- `cylinder(name, radius, depth, loc=(0, 0, 0), verts=12, along="y")` - Create a cylinder mesh
- `cyl(name, radius, depth, loc=(0, 0, 0), verts=12, along="y")` - Alias for cylinder
- `move_to_collection(obj, collection_name)` - Move object to a named collection
- `export_glb(path)` - Export current scene to glTF binary format
- `render_preview(path, width=1024, height=1024)` - Render a preview image
- `parse_args()` - Parse command-line arguments for output paths

## Command Pattern

Run generators with this pattern:

```bash
blender --python-exit-code 1 -b -P tools/blender/build_<name>.py -- --out public/models/<name>.glb --preview public/models/previews/<name>.png
```

## Generators

Later steps will add generator scripts to this list.

## Model Guidelines

All models must be:
- Generic and unbranded (no logos, company names, or trademarks)
- Realistic proportions from public sources
- ESTIMATE dimensions clearly marked in comments
- Under the stated triangle budget
- Origin at ground level in the center of the site
- 1 Blender unit = 1 meter, Z-up in Blender, export glTF binary Y-up
