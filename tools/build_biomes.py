#!/usr/bin/env python3
"""Génère public/data/ à partir des cartes de biomes de KSP.

Usage : python tools/build_biomes.py <dossier kittopia-dumps> [dossier de sortie]
Source : https://github.com/Kopernicus/kittopia-dumps (BiomeMaps/*.png + Configs/*.cfg)
Dépendances : pip install numpy pillow shapely

Pour chaque astre :
  biomes/<Astre>.png    carte d'indices 2048x1024 (gris = indice * 8 + 4)
  biomes/<Astre>.json   contours vectoriels GeoJSON (longitude / latitude en degrés)
et bodies.json          rayons, orbites, sphères d'influence, multiplicateurs de science, légendes des biomes

ATTENTION, orientation : dans les cartes brutes de KSP la longitude est inversée et
décalée de 90° (u = 1 - (lon - 90) / 360). On les redresse ici : à la sortie,
x = 0 correspond à la longitude -180, x croît vers l'est, y = 0 est le pôle nord.
"""
import json
import re
import sys
from pathlib import Path

import numpy as np
from PIL import Image
from shapely.geometry import LineString, box
from shapely.ops import polygonize, unary_union

W, H = 2048, 1024
MIN_PIXELS = 40      # îlots plus petits ignorés dans le vecteur (conservés dans la carte d'indices)
TOLERANCE = 1.0      # simplification Douglas-Peucker, en pixels

BODIES = [  # nom interne, nom affiché, parent
    ("Sun", "Kerbol", None), ("Moho", "Moho", "Sun"), ("Eve", "Eve", "Sun"), ("Gilly", "Gilly", "Eve"),
    ("Kerbin", "Kerbin", "Sun"), ("Mun", "Mun", "Kerbin"), ("Minmus", "Minmus", "Kerbin"),
    ("Duna", "Duna", "Sun"), ("Ike", "Ike", "Duna"), ("Dres", "Dres", "Sun"), ("Jool", "Jool", "Sun"),
    ("Laythe", "Laythe", "Jool"), ("Vall", "Vall", "Jool"), ("Tylo", "Tylo", "Jool"),
    ("Bop", "Bop", "Jool"), ("Pol", "Pol", "Jool"), ("Eeloo", "Eeloo", "Sun"),
]
ATMOSPHERE = {"Eve", "Kerbin", "Duna", "Jool", "Laythe"}
OCEAN = {"Eve", "Kerbin", "Laythe"}
# Déclarés par le jeu mais impossibles à atteindre (couleur en double ou absente de la carte) :
# https://bugs.kerbalspaceprogram.com/issues/27145
UNREACHABLE = {("Eve", "Craters"), ("Eve", "Akatsuki Lake")}
# Biomes où l'on peut amerrir : seuls comptés dans le total « Amerri ».
WET = {
    "Kerbin": {"Water", "Shores"},
    "Eve": {"Explodium Sea", "Crater Lake", "Western Sea", "Eastern Sea", "Shallows"},
    "Laythe": {"The Sagen Sea", "DeGrasse Sea", "Crescent Bay", "Crater Bay", "Shallows", "Shores"},
}


def block(text, name):
    m = re.search(r"\b%s\s*\{" % name, text)
    if not m:
        return ""
    depth, i = 1, m.end()
    while depth:
        depth += {"{": 1, "}": -1}.get(text[i], 0)
        i += 1
    return text[m.end():i - 1]


def field(text, key):
    return re.search(r"^\s*%s = (.*?)\s*(?://.*)?$" % key, text, re.M).group(1)


def read_config(path):
    text = path.read_text(encoding="utf-8-sig")
    values = dict(re.findall(r"(\w+) = ([\d.E+-]+)", block(text, "ScienceValues")))
    biomes = []
    for value in re.findall(r"Value\s*\{(.*?)\}", block(text, "Biomes"), re.S):
        biomes.append({
            "name": field(value, "name"),
            "display": field(value, "displayName"),
            "color": [round(float(c) * 255) for c in field(value, "color").split(",")[:3]],
        })
    number = lambda key: (m := re.search(r"\b%s = ([\d.E+-]+)" % key, text)) and float(m.group(1))
    # Sphère d'influence et orbite autour du parent, en mètres ; rien pour le Soleil.
    # `turn` : orientation (degrés) et anomalie moyenne (radians) à la date `epoch`, comme pour un véhicule.
    orbit = {"soi": round(number("sphereOfInfluence")), "orbit": {
        "sma": number("semiMajorAxis"), "ecc": round(number("eccentricity"), 6), "inc": number("inclination"),
        "turn": {"lan": number("longitudeOfAscendingNode"), "lpe": number("argumentOfPeriapsis"), "mean": round(number("meanAnomalyAtEpoch"), 6), "epoch": number("epoch")},
    }} if number("semiMajorAxis") else {}
    # Pesanteur et rotation, pour placer les véhicules en orbite au-dessus du sol (degrés et secondes).
    motion = {"gravity": number("gravParameter"), "rotation": {"period": number("rotationPeriod"), "start": number("initialRotation")}}
    return number("radius"), values, biomes, {**motion, **orbit}


def read_map(path, biomes):
    """Carte d'indices redressée, lue à la résolution d'origine."""
    rgb = np.asarray(Image.open(path).convert("RGB")).astype(np.int32)
    palette = np.array([b["color"] for b in biomes])
    index = ((rgb[:, :, None] - palette) ** 2).sum(-1).argmin(-1).astype(np.uint8)
    h, w = index.shape
    lon = (np.arange(w) + 0.5) / w * 360 - 180
    source = np.floor(((1 - (lon - 90) / 360) % 1) * w).astype(int) % w
    return index[:, source]


def despeckle(index):
    """Fusionne les îlots minuscules avec leur voisinage (étiquetage 4-connexe)."""
    out, seen = index.copy(), np.zeros(index.shape, bool)
    h, w = index.shape
    for y0 in range(h):
        for x0 in range(w):
            if seen[y0, x0]:
                continue
            value, stack, cells, around = index[y0, x0], [(y0, x0)], [], {}
            seen[y0, x0] = True
            while stack:
                y, x = stack.pop()
                cells.append((y, x))
                for ny, nx in ((y - 1, x), (y + 1, x), (y, x - 1), (y, x + 1)):
                    if 0 <= ny < h and 0 <= nx < w:
                        if index[ny, nx] == value:
                            if not seen[ny, nx]:
                                seen[ny, nx] = True
                                stack.append((ny, nx))
                        else:
                            around[index[ny, nx]] = around.get(index[ny, nx], 0) + 1
            if len(cells) < MIN_PIXELS and around:
                best = max(around, key=around.get)
                for cell in cells:
                    out[cell] = best
    return out


def arcs(index):
    """Lignes de séparation entre biomes, coupées aux jonctions pour rester jointives."""
    h, w = index.shape
    links = {}

    def link(a, b):
        links.setdefault(a, set()).add(b)
        links.setdefault(b, set()).add(a)

    for y, x in zip(*np.nonzero(index[:, 1:] != index[:, :-1])):
        link((int(x) + 1, int(y)), (int(x) + 1, int(y) + 1))
    for y, x in zip(*np.nonzero(index[1:] != index[:-1])):
        link((int(x), int(y) + 1), (int(x) + 1, int(y) + 1))

    def is_node(p):
        return len(links[p]) != 2 or p[0] in (0, w) or p[1] in (0, h)

    used, lines = set(), []

    def walk(a, b):
        line = [a, b]
        used.add(frozenset((a, b)))
        while not is_node(b) and b != line[0]:
            nxt = next((q for q in links[b] if frozenset((b, q)) not in used), None)
            if nxt is None:
                break
            used.add(frozenset((b, nxt)))
            line.append(nxt)
            b = nxt
        return line

    for start in [p for p in links if is_node(p)] + list(links):
        for q in list(links[start]):
            if frozenset((start, q)) not in used:
                lines.append(walk(start, q))
    return lines


def vectorise(index, biomes):
    clean = despeckle(index)
    h, w = clean.shape
    simplified = [LineString(a).simplify(TOLERANCE) for a in arcs(clean)]
    noded = unary_union(simplified + [box(0, 0, w, h).exterior])
    features = {}
    for polygon in polygonize(noded):
        p = polygon.representative_point()
        features.setdefault(int(clean[min(h - 1, int(p.y)), min(w - 1, int(p.x))]), []).append(polygon)
    result = []

    def ring(points):
        return [[round(x / w * 360 - 180, 2), round(90 - y / h * 180, 2)] for x, y in points]

    for i in sorted(features):
        merged = unary_union(features[i])
        polygons = merged.geoms if merged.geom_type == "MultiPolygon" else [merged]
        result.append({
            "type": "Feature",
            "properties": {"index": i, "name": biomes[i]["name"]},
            "geometry": {"type": "MultiPolygon", "coordinates": [
                [ring(p.exterior.coords)] + [ring(r.coords) for r in p.interiors] for p in polygons]},
        })
    return {"type": "FeatureCollection", "features": result}


def main():
    source = Path(sys.argv[1])
    out = Path(sys.argv[2]) if len(sys.argv) > 2 else Path(__file__).parent.parent / "public" / "data"
    (out / "biomes").mkdir(parents=True, exist_ok=True)
    bodies = []
    for name, display, parent in BODIES:
        radius, v, biomes, orbit = read_config(source / "Configs" / f"{name}.cfg")
        for biome in biomes:
            if (name, biome["name"]) in UNREACHABLE:
                biome["unreachable"] = True
            if biome["name"] in WET.get(name, ()):
                biome["wet"] = True
        body = {
            "name": name, "display": display, "parent": parent, "radius": radius, **orbit,
            "atmosphere": name in ATMOSPHERE, "ocean": name in OCEAN,
            "multipliers": {
                "SrfLanded": float(v["landedDataValue"]), "SrfSplashed": float(v["splashedDataValue"]),
                "FlyingLow": float(v["flyingLowDataValue"]), "FlyingHigh": float(v["flyingHighDataValue"]),
                "InSpaceLow": float(v["inSpaceLowDataValue"]), "InSpaceHigh": float(v["inSpaceHighDataValue"]),
                "Recovery": float(v["recoveryValue"]),
            },
            "flyingAltitude": float(v["flyingAltitudeThreshold"]), "spaceAltitude": float(v["spaceAltitudeThreshold"]),
            "biomes": biomes,
        }
        png = source / "BiomeMaps" / f"{name}_biomeMap.png"
        if biomes and png.exists():
            full = read_map(png, biomes)
            fh, fw = full.shape
            weight = np.cos((np.arange(fh) + 0.5) / fh * np.pi - np.pi / 2)
            for i, biome in enumerate(biomes):
                biome["area"] = round(float(((full == i).sum(1) * weight).sum() / (weight.sum() * fw)), 6)
            index = full[np.arange(H) * fh // H][:, np.arange(W) * fw // W]
            Image.fromarray(index * 8 + 4, "L").save(out / "biomes" / f"{name}.png", optimize=True)
            geo = vectorise(index, biomes)
            (out / "biomes" / f"{name}.json").write_text(json.dumps(geo, separators=(",", ":")))
            print(name, len(biomes), "biomes,", len(geo["features"]), "vectorisés")
        bodies.append(body)
    (out / "bodies.json").write_text(json.dumps(bodies, ensure_ascii=False, indent=1))


if __name__ == "__main__":
    main()
