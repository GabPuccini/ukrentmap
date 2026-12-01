#!/usr/bin/env python3
"""Extract county boundaries from OS Boundary-Line into scripts/data/counties.geojson.

    python3 scripts/build_counties.py      (or: npm run data:counties)

County boundaries almost never change, so this is a one-off. It downloads OS
Boundary-Line (GeoPackage, about 800 MB) into data-raw/boundaryline/, takes
the `boundary_line_ceremonial_counties` layer, and writes the 91 areas,
simplified together so shared borders stay shared, in British National Grid
metres. build_data.py reads that
file every time it runs, to give each postcode district its county and to
draw county borders on the map.

The layer is the official ceremonial county set for Great Britain: England's
48 ceremonial counties (including Greater London and the City of London),
the 8 preserved counties of Wales, and Scotland's lieutenancy areas.

Needs pyogrio (pip install pyogrio). Licence: Open Government Licence v3.0,
"Contains OS data (c) Crown copyright and database right".
"""

from __future__ import annotations

import json
import sys
import urllib.request
import zipfile
from pathlib import Path

import shapely
from pyogrio.raw import read

ROOT = Path(__file__).resolve().parent.parent
RAW = ROOT / "data-raw" / "boundaryline"
OUT = ROOT / "scripts" / "data" / "counties.geojson"
URL = "https://api.os.uk/downloads/v1/products/BoundaryLine/downloads?area=GB&format=GeoPackage&redirect"
LAYER = "boundary_line_ceremonial_counties"
SIMPLIFY_M = 60  # coverage_simplify tolerance; borders stay within a few tens of metres


def gpkg() -> Path:
    found = list(RAW.glob("**/*.gpkg"))
    if found:
        return found[0]
    RAW.mkdir(parents=True, exist_ok=True)
    zpath = RAW / "bdline_gpkg_gb.zip"
    print(f"downloading {URL}")
    req = urllib.request.Request(URL, headers={"User-Agent": "ukrentmap-data-fetch/1.0"})
    with urllib.request.urlopen(req, timeout=900) as r, open(zpath, "wb") as f:
        while chunk := r.read(1 << 22):
            f.write(chunk)
    zipfile.ZipFile(zpath).extractall(RAW)
    return next(RAW.glob("**/*.gpkg"))


def _ints(obj):
    """Whole-metre coordinates written as integers, to keep the file small."""
    if isinstance(obj, dict):
        return {k: _ints(v) for k, v in obj.items()}
    if isinstance(obj, list):
        return [_ints(v) for v in obj]
    if isinstance(obj, float):
        return int(round(obj))
    return obj


def main() -> int:
    meta, _, wkb, fields = read(str(gpkg()), layer=LAYER)
    if "27700" not in str(meta["crs"]):
        raise RuntimeError(f"unexpected CRS {meta['crs']}")
    names = list(fields[list(meta["fields"]).index("Name")])
    geoms = shapely.from_wkb(wkb)
    by_name: dict[str, list] = {}
    for n, g in zip(names, geoms):
        by_name.setdefault(str(n), []).append(g)
    order = sorted(by_name)
    merged = [shapely.make_valid(shapely.union_all(by_name[n])) for n in order]
    # Simplify all counties together so a border shared by two neighbours
    # stays exactly shared (simplifying each on its own makes them drift apart).
    simple = shapely.coverage_simplify(shapely.set_precision(merged, 1), SIMPLIFY_M)
    feats = []
    for name, g in zip(order, simple):
        g = shapely.make_valid(g)
        geom = json.loads(shapely.to_geojson(g))
        feats.append({"type": "Feature", "properties": {"name": name}, "geometry": _ints(geom)})
    if len(feats) < 85:
        raise RuntimeError(f"only {len(feats)} counties found")
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps({
        "type": "FeatureCollection",
        "crs": "EPSG:27700",
        "source": "OS Boundary-Line, ceremonial counties. Contains OS data (c) Crown copyright and database right. OGL v3.0",
        "features": feats,
    }, separators=(",", ":")))
    print(f"wrote {OUT.relative_to(ROOT)}: {len(feats)} counties, {OUT.stat().st_size / 1e6:.1f} MB")
    return 0


if __name__ == "__main__":
    sys.exit(main())
