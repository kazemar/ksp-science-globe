#!/usr/bin/env python3
"""Génère public/data/maps/ : cartes d'altitude et cartes visuelles, comme celles de SCANsat.

Usage : python tools/build_maps.py <dossier kittopia-dumps> [dossier de sortie]
Source : https://github.com/Kopernicus/kittopia-dumps (HeightMaps/*.png + ColorMaps/*.png)
Dépendances : pip install numpy pillow

Pour chaque astre solide :
  <Astre>_height.webp   altitude en niveaux de gris, sans perte, 2048x1024
  <Astre>_visual.webp   couleurs de la surface, 2048x1024
et scales.json          { astre: { step, low, high, clipped } }, en mètres ; altitude = gris * step

Même orientation que build_biomes.py : longitude -180 à gauche, est vers la droite, nord en haut.
"""
import json
import sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np
from PIL import Image

SIZE = (2048, 1024)
# Point le plus haut de chaque astre, en mètres (wiki de KSP ; Gilly, Tylo et Pol : relevés du forum KSP).
# Le gris 0 vaut 0 m et l'échelle est linéaire : les points bas connus de Moho, Gilly et Duna tombent juste à un niveau près.
PEAKS = {
    "Moho": 6817, "Eve": 7540, "Gilly": 6400, "Kerbin": 6767, "Mun": 7061, "Duna": 8264, "Ike": 12750, "Dres": 5670,
    "Vall": 7976, "Tylo": 11300, "Bop": 21758, "Pol": 5585, "Eeloo": 3870,
}
# Cartes écrêtées à l'export : tout ce qui dépasse est au blanc. Pleine échelle estimée, faute de mesure.
CLIPPED = {"Minmus": 5000, "Laythe": 5000}
OCEAN = {"Eve", "Kerbin", "Laythe"}


def straighten(pixels):
    """Longitude inversée et décalée de 90° dans les cartes brutes de KSP."""
    w = pixels.shape[1]
    lon = (np.arange(w) + 0.5) / w * 360 - 180
    return pixels[:, np.floor(((1 - (lon - 90) / 360) % 1) * w).astype(int) % w]


def prepare(job):
    name, source, out = job
    gray = straighten(np.asarray(Image.open(source / "HeightMaps" / f"{name}_Height.png").convert("RGB"))[..., 0])
    step = PEAKS[name] / int(gray.max()) if name in PEAKS else CLIPPED[name] / 255
    opaque = source / "ColorMaps" / "Opaque" / f"{name}_Color.png"  # sans transparence, pour les astres à océan
    color = Image.open(opaque if opaque.exists() else source / "ColorMaps" / f"{name}_Color.png").convert("RGB")
    height = Image.fromarray(gray).resize(SIZE, Image.Resampling.BOX)
    height.convert("RGB").save(out / f"{name}_height.webp", lossless=True, quality=60, method=4)
    Image.fromarray(straighten(np.asarray(color))).resize(SIZE, Image.Resampling.LANCZOS).save(out / f"{name}_visual.webp", quality=80, method=4)
    low = 0 if name in OCEAN else round(float(np.percentile(gray, 0.5)) * step)
    return name, {"step": round(step, 3), "low": low, "high": round(int(gray.max()) * step), "clipped": name in CLIPPED}


def main():
    source = Path(sys.argv[1])
    out = Path(sys.argv[2]) if len(sys.argv) > 2 else Path(__file__).parent.parent / "public" / "data" / "maps"
    out.mkdir(parents=True, exist_ok=True)
    with ProcessPoolExecutor(4) as pool:
        scales = dict(pool.map(prepare, [(name, source, out) for name in [*PEAKS, *CLIPPED]]))
    for name, scale in scales.items():
        print(name, scale)
    (out / "scales.json").write_text(json.dumps(scales, indent=1) + "\n")


if __name__ == "__main__":
    main()
