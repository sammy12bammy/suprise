"""Rasterize Natural Earth GeoJSON (public domain) into small PNG masks.

Usage: python3 -I make_masks.py <ne_50m_land.geojson> <ne_50m_admin_0_countries.geojson> <out_dir>

Outputs:
  land-mask.png   512x256 equirectangular, grayscale = land coverage (0..255)
  italy-mask.png  regional crop lng[6,19] x lat[36,47.5], RGB: R = land, G = Italy
Pure stdlib: scanline even-odd fill with 4x4 supersampling, PNG via zlib.
"""
import json, sys, zlib, struct, os


def rings_of(geom):
    t = geom["type"]
    if t == "Polygon":
        return list(geom["coordinates"])
    if t == "MultiPolygon":
        out = []
        for poly in geom["coordinates"]:
            out.extend(poly)
        return out
    return []


def edges_of(rings):
    edges = []
    for ring in rings:
        n = len(ring)
        for i in range(n):
            x0, y0 = ring[i][0], ring[i][1]
            x1, y1 = ring[(i + 1) % n][0], ring[(i + 1) % n][1]
            if y0 == y1:
                continue
            edges.append((x0, y0, x1, y1))
    return edges


def raster(edges, w, h, lng0, lng1, lat0, lat1, ss=4):
    """Return list of floats (coverage 0..1), row 0 = north (lat1)."""
    cov = [0.0] * (w * h)
    # bucket edges by lat span for speed
    sub_h = h * ss
    dlat = (lat1 - lat0) / sub_h
    dlng = (lng1 - lng0) / (w * ss)
    for sy in range(sub_h):
        lat = lat1 - (sy + 0.5) * dlat
        xs = []
        for (x0, y0, x1, y1) in edges:
            if (y0 <= lat < y1) or (y1 <= lat < y0):
                xs.append(x0 + (lat - y0) * (x1 - x0) / (y1 - y0))
        if not xs:
            continue
        xs.sort()
        row = sy // ss
        for k in range(0, len(xs) - 1, 2):
            a, b = xs[k], xs[k + 1]
            # sub-pixel column range whose centers fall in [a, b)
            ca = int((a - lng0) / dlng - 0.5) + 1
            cb = int((b - lng0) / dlng - 0.5)
            ca = max(ca, 0)
            cb = min(cb, w * ss - 1)
            for sx in range(ca, cb + 1):
                cov[row * w + sx // ss] += 1.0
    norm = 1.0 / (ss * ss)
    return [min(1.0, c * norm) for c in cov]


def write_png(path, w, h, channels, rows_bytes):
    color_type = {1: 0, 3: 2}[channels]
    raw = b"".join(b"\x00" + r for r in rows_bytes)

    def chunk(tag, data):
        c = struct.pack(">I", len(data)) + tag + data
        return c + struct.pack(">I", zlib.crc32(tag + data) & 0xFFFFFFFF)

    png = b"\x89PNG\r\n\x1a\n"
    png += chunk(b"IHDR", struct.pack(">IIBBBBB", w, h, 8, color_type, 0, 0, 0))
    png += chunk(b"IDAT", zlib.compress(raw, 9))
    png += chunk(b"IEND", b"")
    with open(path, "wb") as f:
        f.write(png)


def main():
    land_path, countries_path, out_dir = sys.argv[1], sys.argv[2], sys.argv[3]
    with open(land_path) as f:
        land = json.load(f)
    with open(countries_path) as f:
        countries = json.load(f)

    land_rings = []
    for feat in land["features"]:
        land_rings.extend(rings_of(feat["geometry"]))
    land_edges = edges_of(land_rings)

    italy = [ft for ft in countries["features"] if ft["properties"].get("ADM0_A3") == "ITA"]
    assert len(italy) == 1, "Italy feature not found"
    italy_edges = edges_of(rings_of(italy[0]["geometry"]))

    # Global mask
    W, H = 512, 256
    g = raster(land_edges, W, H, -180.0, 180.0, -90.0, 90.0)
    rows = [bytes(int(round(v * 255)) for v in g[y * W:(y + 1) * W]) for y in range(H)]
    write_png(os.path.join(out_dir, "land-mask.png"), W, H, 1, rows)

    # Regional Italy mask: ~0.0625 deg per px
    lng0, lng1, lat0, lat1 = 6.0, 19.0, 36.0, 47.5
    IW, IH = 208, 184
    l = raster(land_edges, IW, IH, lng0, lng1, lat0, lat1)
    it = raster(italy_edges, IW, IH, lng0, lng1, lat0, lat1)
    rows = []
    for y in range(IH):
        r = bytearray()
        for x in range(IW):
            i = y * IW + x
            r += bytes((int(round(l[i] * 255)), int(round(it[i] * 255)), 0))
        rows.append(bytes(r))
    write_png(os.path.join(out_dir, "italy-mask.png"), IW, IH, 3, rows)

    land_frac = sum(1 for v in g if v > 0.5) / len(g)
    print("global land fraction (unweighted px):", round(land_frac, 3))
    print("italy px:", sum(1 for v in it if v > 0.5))


main()
