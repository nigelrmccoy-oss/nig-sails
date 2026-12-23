"""Merge staged major shipping lanes into data/shipping-lanes.json."""
import json

STAGED = "/mnt/240G/ai/coder/staging/nig-sails/nig-sails-major-lanes.json"
TARGET = "data/shipping-lanes.json"

with open(TARGET, encoding="utf-8") as f:
    lanes = json.load(f)
with open(STAGED, encoding="utf-8") as f:
    staged = json.load(f)

have = {lane["id"] for lane in lanes}
added = [lane for lane in staged if lane["id"] not in have]
for lane in added:
    assert lane.get("estimate") is True
    assert "Benden" in lane.get("sourceName", "")
    assert lane.get("licence") == "CC BY 4.0"
lanes.extend(added)

with open(TARGET, "w", encoding="utf-8") as f:
    json.dump(lanes, f, ensure_ascii=False, indent=1)
    f.write("\n")
print(len(lanes))
