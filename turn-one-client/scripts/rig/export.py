"""Export one of our Blender models as a small indexed mesh for the 3D instrument (lib/rig).

    blender --background --factory-startup --disable-autoexec MODEL.blend --python export.py -- OUT KIND DETAIL

KIND is `car` (the 2026 car), `pu` (the PU26 power unit) or `nk` (gearbox, cooling, intake and tailpipe
from the car without bodywork). DETAIL scales how many triangles are kept. The .blend file is only
read, never saved.

Writes OUT.v (int16 x, y, z and uint16 group per vertex), OUT.i (uint32 indices) and OUT.json. Then run
`node scripts/rig/pack.mjs DIR`. All coordinates end up in the car's frame: metres, +X forward, +Y left,
Z up, front axle at x = 0. See scripts/rig/README.md for the settings used.
"""
import json
import math
import re
import struct
import sys

import bpy
from mathutils import Matrix

OUT, KIND, DETAIL = sys.argv[sys.argv.index("--") + 1 :][:3]
DETAIL = float(DETAIL)

# PU26 is modelled in millimetres with +X towards the gearbox; this puts it in the car.
TO_CAR = Matrix.Identity(4)
if KIND == "pu":
    TO_CAR = Matrix.Translation((-1.972, 0, 0.100)) @ Matrix.Rotation(math.pi, 4, "Z") @ Matrix.Scale(0.001, 4)

# Fasteners and fittings that would only be noise at this size.
SKIP = {
    "car": re.compile(r"^T1CAR_POWERTRAIN_gearbox$"),  # `nk` has the detailed one
    "pu": re.compile(
        r"socket head|union|liner|ferrule|bushing|TIG|thermocouple|probe|counterbore|seal|boss|stud|gasket|bleed|insert"
        r"|tappet|band|service point|service union|fixture|lock|ear|Cyclorama|W012|lightning|Output|Damper",
        re.I,
    ),
    "nk": re.compile(r"_bolts|_bleeders|_harness|_loom|_ports|_locks|_sensors|_tie_bosses|_probes", re.I),
}[KIND]

# PU26 collection number -> assembly, direction it leaves in, and when. L/R assemblies mirror in Y.
PU_ASSEMBLIES = {
    "01": ("PU_CRANKCASE", (0, 0, 0), 0),
    "02": ("PU_BANK", (0, 0.2, 0.17), 2),
    "03": ("PU_FRAME", (-0.1, 0.78, 0.3), 3),
    "04": ("PU_PLENUM", (0, 0, 0.5), 4),
    "05": ("PU_EXHAUST", (-0.05, 0.5, -0.06), 3),
    "06": ("PU_TURBO", (-0.5, 0, 0.16), 2),
    "07": ("PU_MGUK", (0.12, 0.46, -0.03), 1),
    "08": ("PU_ES", (0.4, 0, -0.02), 1),
    "09": ("PU_PUMPS", (0, 0, -0.3), 1),
    "10": ("PU_LOWER", (0, 0, -0.2), 1),
}
PU_MIRRORED = {"02", "03", "05"}

# Group byte values with a fixed look: the lit wordmark, and the dark carbon tray behind it.
LIT, DARK = 255, 254

parts, vertices, triangles = [], [], []


def bounds(points):
    return [min(p[i] for p in points) for i in range(3)], [max(p[i] for p in points) for i in range(3)]


def reduced(points, tris, keep, scene):
    """The mesh with about `keep` triangles."""
    mesh = bpy.data.meshes.new("part")
    mesh.from_pydata([p[:] for p in points], [], tris)
    obj = bpy.data.objects.new("part", mesh)
    scene.collection.objects.link(obj)
    weld = obj.modifiers.new("weld", "WELD")
    weld.merge_threshold = 0.00002
    decimate = obj.modifiers.new("decimate", "DECIMATE")
    decimate.ratio = keep / len(tris)
    decimate.use_collapse_triangulate = True
    layer = scene.view_layers[0]
    layer.update()
    evaluated = obj.evaluated_get(layer.depsgraph)
    result = evaluated.to_mesh()
    result.calc_loop_triangles()
    out = [tuple(v.co) for v in result.vertices], [tuple(t.vertices) for t in result.loop_triangles]
    evaluated.to_mesh_clear()
    bpy.data.objects.remove(obj)
    return out


def add_part(name, assembly, explode, assembly_explode, order):
    parts.append(
        dict(
            name=name,
            assembly=assembly,
            explode=[round(x, 3) for x in explode],
            assemblyExplode=[round(x, 3) for x in assembly_explode],
            order=int(order or 0),
        )
    )
    return len(parts) - 1


def add_mesh(points, tris, group):
    base = len(vertices)
    vertices.extend((*p, group) for p in points)
    triangles.extend(tuple(i + base for i in t) for t in tris)


def export_car():
    """One part per object, each reduced on its own. Directions are stored on the library's objects."""
    scene = bpy.context.scene
    for obj in sorted((o for o in bpy.data.objects if o.type == "MESH" and not SKIP.search(o.name)), key=lambda o: o.name):
        temp = bpy.data.objects.new("part", obj.data.copy())
        scene.collection.objects.link(temp)
        count = sum(len(p.vertices) - 2 for p in temp.data.polygons)
        ratio = min(1, DETAIL * 6000 * (0.35 + 0.65 * min(1, count / 20000)) / max(1, count))
        if ratio < 0.98:
            decimate = temp.modifiers.new("decimate", "DECIMATE")
            decimate.ratio = ratio
            decimate.use_collapse_triangulate = True
        evaluated = temp.evaluated_get(bpy.context.evaluated_depsgraph_get())
        mesh = evaluated.to_mesh()
        mesh.calc_loop_triangles()
        parent = obj.parent
        part = add_part(
            obj.name.split("_", 1)[1],
            parent.name.split("_", 1)[1] if parent else "",
            obj.get("explode_dir", (0, 0, 0)),
            parent.get("explode_dir", (0, 0, 0)) if parent else (0, 0, 0),
            parent.get("explode_order", 0) if parent else 0,
        )
        add_mesh([(obj.matrix_world @ v.co)[:] for v in mesh.vertices], [tuple(t.vertices) for t in mesh.loop_triangles], part)
        evaluated.to_mesh_clear()
        bpy.data.objects.remove(temp)


def pu_assembly(obj, collection, is_logo, is_tray, low_z, high_z, centre_y):
    match = re.match(r"\s*(\d\d)", collection)
    number = "02" if is_logo or is_tray else match.group(1) if match else None
    if number not in PU_ASSEMBLIES:
        return None
    # Some objects sit in a collection by subject, not by what they are bolted to.
    if number == "10" and re.match(r"K |Cast|Plate", obj.name):
        number = "07"
    if number == "09" and obj.name.startswith("Service"):
        number = "02"
    if number == "03" and (low_z + high_z) / 2 < 0.27:
        number = "01"
    if number == "03" and re.match(r"Ignition|Valve cover|Head  /  strength", obj.name):
        number = "02"
    name, (x, y, z), order = PU_ASSEMBLIES[number]
    side = 1
    if number in PU_MIRRORED:
        side = 1 if centre_y > 0 else -1
        name += "_L" if side > 0 else "_R"
    return name, (x, y * side, z), order


def export_assemblies():
    """Objects merged by name inside their assembly, so repeated pieces are reduced together."""
    groups = {}
    depsgraph = bpy.context.evaluated_depsgraph_get()
    for obj in bpy.data.objects:
        if obj.type not in ("MESH", "CURVE", "FONT") or not obj.users_collection or (KIND == "nk" and not obj.parent):
            continue
        collection = obj.users_collection[0].name
        is_logo = KIND == "pu" and collection.startswith("T1") and re.match(r"T1|Turn One", obj.name) is not None
        if SKIP.search(obj.name) and not is_logo:
            continue
        evaluated = obj.evaluated_get(depsgraph)
        try:
            mesh = evaluated.to_mesh()
        except RuntimeError:
            continue
        if mesh is None or not mesh.vertices:
            continue
        mesh.calc_loop_triangles()
        world = TO_CAR @ obj.matrix_world
        points = [world @ v.co for v in mesh.vertices]
        tris = [tuple(t.vertices) for t in mesh.loop_triangles]
        evaluated.to_mesh_clear()

        low, high = bounds(points)
        size = math.dist(low, high)
        extents = sorted(high[i] - low[i] for i in range(3))
        too_small = size < 0.021 or (extents[1] < 0.009 and extents[2] < 0.1)
        if too_small and not is_logo:
            continue

        is_tray = KIND == "pu" and obj.name.startswith("Coil tray")
        if KIND == "pu":
            found = pu_assembly(obj, collection, is_logo, is_tray, low[2], high[2], (low[1] + high[1]) / 2)
            if not found:
                continue
            assembly, direction, order = found
            name = re.sub(r"\.\d+$", "", obj.name)
        else:
            assembly = obj.parent.name.replace("T1CAR_", "NK_")
            direction, order = tuple(obj.parent["explode_dir"]), obj.parent.get("explode_order", 0)
            name = obj.name
        look = LIT if is_logo else DARK if is_tray else 0
        group = groups.setdefault((assembly, name), dict(direction=direction, order=order, points=[], tris=[], size=0, count=0, look=look))
        base = len(group["points"])
        group["points"] += points
        group["tris"] += [tuple(i + base for i in t) for t in tris]
        group["size"] = max(group["size"], size)
        group["count"] += 1

    scene = bpy.data.scenes.new("reduce")
    index, lines = {}, {}
    for (assembly, name), group in sorted(groups.items()):
        if assembly not in index:
            index[assembly] = add_part(assembly, assembly, group["direction"], (0, 0, 0), group["order"])
            lines[assembly] = 0
        lines[assembly] = (lines[assembly] + 1) % 250
        points, tris = [tuple(p) for p in group["points"]], group["tris"]
        detail = 3.4 if "EXHAUST" in assembly else 1.5
        keep = group["count"] * min(2600, max(40, group["size"] * 1000 * detail)) * DETAIL
        if group["look"] != LIT and len(tris) > keep * 1.05:
            points, tris = reduced(group["points"], tris, keep, scene)
        add_mesh(points, tris, index[assembly] | (group["look"] or lines[assembly]) << 8)


export_car() if KIND == "car" else export_assemblies()

low, high = bounds(vertices)
scale = max(high[i] - low[i] for i in range(3)) / 2
centre = [(low[i] + high[i]) / 2 for i in range(3)]
with open(OUT + ".v", "wb") as f:
    f.write(b"".join(struct.pack("<hhhH", *(round((v[i] - centre[i]) / scale * 32000) for i in range(3)), v[3]) for v in vertices))
with open(OUT + ".i", "wb") as f:
    f.write(b"".join(struct.pack("<III", *t) for t in triangles))
with open(OUT + ".json", "w") as f:
    json.dump(dict(parts=parts, scale=scale, centre=centre), f)
print("EXPORT", KIND, len(parts), "parts", len(vertices), "vertices", len(triangles), "triangles", [round(x, 2) for x in low + high])
