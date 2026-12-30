"""Export the evaluated daytime and evening light rigs for the web bake.

Run from work with
./revbl checks/v30/export/sources.py checks/v30/Windcourt-v30.blend

All positions, radii and half vectors are in web metres, all angles in
radians. The emitting normal is dir, opposite to the cross product of
the u and v axes. Rectangle samples are p + a*u + b*v, with a,b in
[-1,1]. For disk or ellipse emitters, also require a*a + b*b <= 1.
A point source is omnidirectional. Energy and linear RGB are unscaled.
"""
import json
import math
from collections import Counter
from pathlib import Path
import bpy
from mathutils import Vector

TARGET = Path(__file__).with_name("fixtures.json")


def web(v):
    return [round(c, 8) for c in (v[0], v[2], -v[1])]


def describe(obj, graph):
    evaluated = obj.evaluated_get(graph)
    data = evaluated.data
    world = evaluated.matrix_world
    axes = world.to_3x3()
    normal = (axes @ Vector((0, 0, -1))).normalized()
    u = v = Vector()
    angle = 0.
    if data.type == "AREA":
        height = data.size_y if data.shape in ("RECTANGLE", "ELLIPSE") else data.size
        u = axes @ Vector((data.size / 2, 0., 0.))
        v = axes @ Vector((0., height / 2, 0.))
        angle = data.spread
        assert u.cross(v).normalized().dot(normal) < -.99999, obj.name
    elif data.type == "SPOT":
        angle = data.spot_size
    else:
        assert data.type == "POINT", obj.name
    row = dict(name=obj.name, collection=obj.users_collection[0].name.split()[0],
               type=data.type, p=web(world.translation), dir=web(normal),
               u=web(u), v=web(v), color=[round(c * (data.temperature_color[i] if data.use_temperature else 1.), 8)
                                         for i,c in enumerate(data.color)],
               energy=round(data.energy, 8), exposure=data.exposure, angle=angle,
               blend=getattr(data, "spot_blend", 0.), shape=getattr(data, "shape", ""),
               radius=getattr(data, "shadow_soft_size", 0.),
               shadow=data.use_shadow, normalize=data.normalize,
               enabled=not obj.hide_render and not any(c.hide_render for c in obj.users_collection))
    assert abs(math.hypot(*row["dir"]) - 1.) < 1e-6
    assert row["energy"] >= 0 and math.hypot(*row["p"]) > .01
    return row


def main():
    ctx = bpy.context
    original = ctx.window.scene
    rigs = {}
    try:
        for view in ("D01", "N01"):
            scene = next(s for s in bpy.data.scenes if s.get("View") == view)
            ctx.window.scene = scene
            ctx.view_layer.update()
            graph = ctx.evaluated_depsgraph_get()
            rows = [describe(obj, graph) for obj in scene.objects if obj.type == "LIGHT"]
            assert len({row["name"] for row in rows}) == len(rows)
            # The website persists circuit numbers, including the two floor lamps.
            # Pin the marked sources to their historic slots even when renamed.
            by_name = {r["name"]: r for r in rows}
            lamps = {int(o["WC Circuit"]): by_name[o.name] for o in scene.objects
                     if o.type == "LIGHT" and "WC Circuit" in o}
            assert set(lamps) == {59, 60}
            stable = sorted((r for r in rows if r not in lamps.values()),
                            key=lambda r: (r["collection"], r["name"]))
            for channel in sorted(lamps):
                assert lamps[channel]["collection"] == "96.2"
                stable.insert(channel if view == "N01" else channel - 55, lamps[channel])
            rigs[view] = stable
            print(view, len(rows), Counter((r["collection"], r["type"]) for r in rows),
                  "enabled", sum(r["enabled"] for r in rows))
    finally:
        ctx.window.scene = original
        ctx.view_layer.update()
    assert len(rigs["D01"]) == 91 and len(rigs["N01"]) == 120
    assert sum(r["collection"] == "96.1" for r in rigs["N01"]) == 55
    assert sum(r["collection"] == "97.1" for r in rigs["D01"]) == 11
    text = json.dumps(rigs, ensure_ascii=False, allow_nan=False, indent=2) + "\n"
    TARGET.write_text(text, encoding="utf8")
    assert json.loads(TARGET.read_text(encoding="utf8")) == rigs
    print("Verified", TARGET)


if __name__ == "__main__":
    main()
