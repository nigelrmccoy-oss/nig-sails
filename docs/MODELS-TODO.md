# Ship models to rebuild in Blender

No redistributable CC0/CC-BY GLB was downloaded for this pass. Kenney and Poly Pizza were not used: a quick look did not turn up a small, clearly licensed hull for each type below, and Blender is not installed on the build machine. `tools/make-fleet-glb.mjs` writes placeholder GLBs (a few KB each) with recognisable proportions and flat colours. No logos or wordmarks.

Rebuild each file in Blender at the real length below, bow toward +X, origin near midships on the waterline. Keep the same filename. The six scaffold models (`cargo`, `container-cosco`, `container-maersk`, `fishing`, `lpg`, `tanker`) already come from `scripts/make-ships.py` and are not in this list.

| File | Placeholder for | Real length (about) |
| --- | --- | --- |
| `harbour-tug.glb` | Harbour tug | 30 m |
| `ocean-tug.glb` | Ocean tug | 60–80 m |
| `pilot.glb` | Pilot boat | 15–20 m |
| `ferry.glb` | Ferry | 80–150 m |
| `laker.glb` | Great Lakes bulk carrier | 300 m |
| `icebreaker.glb` | Coast Guard style icebreaker | 120 m |
| `research.glb` | Research vessel | 70 m |
| `cruise.glb` | Cruise ship | 300 m |
| `sailboat.glb` | Sailboat / yacht | 12–18 m |
| `titanic.glb` | RMS Titanic (heritage) | 269 m |
| `america.glb` | SS America, 1939 (heritage) | 220 m |
| `lusitania.glb` | RMS Lusitania (heritage) | 240 m |
| `queen-mary.glb` | RMS Queen Mary (heritage) | 311 m |
| `qe2.glb` | Queen Elizabeth 2 (heritage) | 293 m |
| `qm2.glb` | Queen Mary 2 (heritage demo) | 345 m |
| `carrier.glb` | Nimitz / Ford-class carrier | 333–337 m |
| `burke.glb` | Arleigh Burke destroyer | 155 m |
| `ticonderoga.glb` | Ticonderoga cruiser | 173 m |
| `iowa.glb` | Iowa-class battleship | 270 m |
| `wasp.glb` | Wasp-class amphibious ship | 257 m |
| `warship.glb` | Generic warship for AIS type 35 | 150 m |

Heritage pins (Titanic wreck, Lusitania wreck, Queen Mary at Long Beach, SS America at Fuerteventura, QE2, QM2 at Southampton, USS Missouri at Pearl Harbor) are labelled HERITAGE and are not live AIS. Several berth pins are rounded and marked ESTIMATE on the card.
