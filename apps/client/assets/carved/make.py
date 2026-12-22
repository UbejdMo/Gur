"""Gur's racks and the tables' emblems, carved and painted by this script (python3 make.py [name ...]).

Everything is drawn once here, with its light on it, and the app only lays the pictures down
(src/cosmetics/carved.ts says where):

  rack-<wood>.webp    a rack's body: the rim, a row's wall, the shelf it stands on, the second row's
                      wall and the front shelf. The bands are in tile heights (BANDS), the same as in
                      src/components/RackBody.tsx; the app stretches the picture to the rack.
  cut-<design>-*.webp the lines cut into a row's wall: a strip that repeats along it.
  mark-*.webp         Kosovo's map and six stars, and Albania's eagle, cut into the wood over both rows:
                      no colour of their own, only the wood's, a little darker. They are the supplied
                      flags' own paths (src/cosmetics/flagPaths.ts).
  post-<design>.webp  a rack's side, as tall as the rack (the other side is its mirror image).
  crest-<design>.webp what stands on the middle of a rack's top edge.
  emblem-*.webp       what lies in the middle of a premium table.

A cut is as deep as it is far from its own edge, as a chisel leaves it, and the light comes from
above. The horse is Architetto Francesco Rollandin's from the Open Clip Art Library, given to the
public domain (horse.svg), and the phoenix is Inferno Onyx's own, from its design board (phoenix.webp);
the rest is drawn here.

Needs numpy, scipy, opencv-python, pillow and cairosvg.
"""
import io
import math
import re
import sys
import xml.etree.ElementTree as ET
from pathlib import Path

import cairosvg
import cv2
import numpy as np
from PIL import Image
from scipy.ndimage import distance_transform_edt as edt
from scipy.ndimage import gaussian_filter as gf

HERE = Path(__file__).resolve().parent
FLAGS = (HERE / '../../src/cosmetics/flagPaths.ts').read_text()

# The rack from top to bottom, in tile heights (RackBody.tsx has the same numbers).
RIM, WALL, SHELF, FRONT = 0.12, 0.16, 0.27, 0.36
HIGH = RIM + 2 * (WALL + 1) + SHELF + FRONT


# ---------- colour ----------


def C(h):
    h = h.lstrip('#')
    return np.array([int(h[i : i + 2], 16) for i in (0, 2, 4)], np.float32)


def ramp(v, stops):
    """Colours along v (0 to 1); stops are (position, '#hex')."""
    xs = [s[0] for s in stops]
    cs = np.stack([C(s[1]) for s in stops])
    return np.stack([np.interp(v, xs, cs[:, i]) for i in range(3)], -1).astype(np.float32)


WALNUT = [(0, '#1E0F06'), (0.25, '#3A2011'), (0.5, '#5E3A20'), (0.72, '#7D5231'), (1, '#A67548')]
CHESTNUT = [(0, '#2E170A'), (0.25, '#57321A'), (0.5, '#83522D'), (0.72, '#A16D40'), (1, '#C08E5E')]
ROSEWOOD = [(0, '#1C0B07'), (0.25, '#371810'), (0.5, '#5A2C1C'), (0.72, '#7A4029'), (1, '#A5633F')]
EBONY = [(0, '#040303'), (0.25, '#100E0D'), (0.5, '#1E1B19'), (0.72, '#2E2926'), (1, '#4A423C')]
CHARRED = [(0, '#050404'), (0.25, '#15100E'), (0.5, '#2A201B'), (0.72, '#3C2C24'), (1, '#5C4032')]
GOLD = [(0, '#2A1804'), (0.22, '#6E4A14'), (0.45, '#B98A32'), (0.62, '#DDB55A'), (0.80, '#F6DD95'), (1, '#FFF6D2')]
COPPER = [(0, '#1E0A03'), (0.22, '#5E2A0E'), (0.45, '#A8551E'), (0.62, '#D07C34'), (0.80, '#F2B06A'), (1, '#FFE4BC')]


# ---------- wood ----------


def noise(rng, h, w, sy, sx):
    n = gf(rng.standard_normal((h, w)).astype(np.float32), (sy, sx), mode='wrap')
    return n / (n.std() + 1e-9)


def wood(seed, w, h, stops, rings=9.0):
    """A plank with its grain along it: the trunk's rings, fibres, and pores as short dark dashes."""
    rng = np.random.default_rng(seed)
    y = np.mgrid[0:h, 0:w][0].astype(np.float32)
    s = h / 400
    drift = noise(rng, h, w, 60 * s, 420 * s) * 26 * s + noise(rng, h, w, 18 * s, 160 * s) * 5 * s
    heart = 0.35 + 0.5 * rng.random()
    r = np.sqrt(((y + drift) / h - heart) ** 2 + (0.16 + 0.05 * noise(rng, h, w, 120 * s, 500 * s)) ** 2)
    ring = r * rings * 2.2
    f = ring - np.floor(ring)
    late = np.where(f < 0.82, (f / 0.82) ** 2.2, 1 - (f - 0.82) / 0.18)  # slowly darker, then sharply light again
    late = gf(late, (1.0 * s, 3 * s))
    fibre = (
        0.6 * noise(rng, h, w, 0.7 * s, 70 * s)
        + 0.5 * noise(rng, h, w, 1.6 * s, 150 * s)
        + 0.35 * noise(rng, h, w, 0.5, 26 * s)
    )
    pore = gf((rng.random((h, w)) < 0.0075 * (1.25 - late)).astype(np.float32), (0.55 * s, 7.5 * s))
    pore = np.clip(pore / (np.percentile(pore, 99.3) + 1e-9), 0, 1.3)
    v = 0.60 - 0.26 * late + 0.055 * fibre + 0.055 * noise(rng, h, w, 90 * s, 330 * s) - 0.20 * pore
    sheen = noise(rng, h, w, 14 * s, 60 * s) * 0.022 + 1
    return np.clip(ramp(np.clip(v, 0, 1), stops) * sheen[..., None], 0, 255)


# ---------- drawing and cutting ----------

LIGHT = np.array([-0.30, -0.78, 0.95], np.float32)
LIGHT /= np.linalg.norm(LIGHT)


def mask(svg, vw, vh, w, h, repeats=False):
    """The shapes as coverage (0 to 1), w by h; one that repeats also runs in from both sides."""
    if repeats:
        svg = ''.join(f'<g transform="translate({dx},0)">{svg}</g>' for dx in (-vw, 0, vw))
    doc = f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {vw} {vh}" width="{w}" height="{h}">{svg}</svg>'
    png = cairosvg.svg2png(bytestring=doc.encode(), output_width=w, output_height=h)
    return np.asarray(Image.open(io.BytesIO(png)).convert('RGBA'))[..., 3].astype(np.float32) / 255


def by_hand(m, seed, amount, repeats=False):
    """The line of a hand: every edge wanders a little."""
    h, w = m.shape
    rng = np.random.default_rng(seed)
    dx, dy = (noise(rng, h, w, h * 0.05, h * 0.05) * amount for _ in range(2))
    fx, fy = (noise(rng, h, w, h * 0.012, h * 0.012) * amount * 0.35 for _ in range(2))
    y, x = np.mgrid[0:h, 0:w].astype(np.float32)
    side = h // 20 if repeats else 0  # one that repeats goes on past its ends, never from its foot to its top
    if repeats:
        m = np.concatenate([m[:, -side:], m, m[:, :side]], 1)
    return cv2.remap(m, x + side + dx + fx, y + dy + fy, cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)


def depth(m, slope=0.9, repeats=False):
    """How deep a cut goes, in pixels: deepest along the middle of the line."""
    if repeats:
        w = m.shape[1]
        return (edt(np.concatenate([m, m, m], 1) > 0.5) * slope)[:, w : 2 * w].astype(np.float32)
    return (edt(m > 0.5) * slope).astype(np.float32)


def normals(H, soft, light, repeats=False):
    """The way a relief of heights H faces, how much light falls on it, and how it shines."""
    G = gf(H, soft, mode=('nearest', 'wrap' if repeats else 'nearest'))
    gx = (np.roll(G, -1, 1) - np.roll(G, 1, 1)) / 2 if repeats else np.gradient(G, axis=1)
    gy = np.gradient(G, axis=0)
    ln = np.sqrt(gx * gx + gy * gy + 1)
    n = (-gx / ln, -gy / ln, 1 / ln)
    lit = np.clip(n[0] * light[0] + n[1] * light[1] + n[2] * light[2], 0, None)
    half = light + np.array([0, 0, 1], np.float32)
    half /= np.linalg.norm(half)
    return G, lit, np.clip(n[0] * half[0] + n[1] * half[1] + n[2] * half[2], 0, 1)


def shrink(rgb, a, f):
    """A see-through picture f times smaller, without dark fringes, as RGBA."""
    p = np.concatenate([np.clip(rgb, 0, 255) * a[..., None], a[..., None]], -1).astype(np.float32)
    q = cv2.resize(p, None, fx=1 / f, fy=1 / f, interpolation=cv2.INTER_AREA)
    al = q[..., 3:]
    return np.clip(np.concatenate([q[..., :3] / np.maximum(al, 1e-4), al * 255], -1), 0, 255).astype(np.uint8)


# ---------- shapes ----------


def line(d, w):
    return f'<path d="{d}" fill="none" stroke="#000" stroke-width="{w}" stroke-linecap="round" stroke-linejoin="round"/>'


def shape(d):
    return f'<path d="{d}"/>'


def leaf(cx, cy, length, width, angle):
    """A chip shaped as a leaf: two arcs that meet in points."""
    d = f'M 0 0 Q {length / 2} {-width} {length} 0 Q {length / 2} {width} 0 0 Z'
    return f'<path transform="translate({cx},{cy}) rotate({angle})" d="{d}"/>'


HEART = 'M 0 0 C -3 -8 -13 -9 -13 -19 C -13 -27 -3 -29 0 -22 C 3 -29 13 -27 13 -19 C 13 -9 3 -8 0 0 Z'


def clover(cx, cy, s):
    """A lucky clover's four leaves, their points at (cx, cy)."""
    return ''.join(f'<path transform="translate({cx},{cy}) rotate({a}) scale({s})" d="{HEART}"/>' for a in (45, 135, 225, 315))


def rosette(cx, cy, r):
    """The six leaves of the rosette on the old carved chests."""
    return ''.join(leaf(cx, cy, r, r * 0.384, i * 60 + 90) for i in range(6))


def star(cx, cy, r):
    p = []
    for i in range(10):
        a, q = -math.pi / 2 + i * math.pi / 5, r if i % 2 == 0 else r * 0.40
        p.append(f'{cx + q * math.cos(a):.2f} {cy + q * math.sin(a):.2f}')
    return f'<path d="M {" L ".join(p)} Z"/>'


FLAME = 'M 0 30 C -15 14 -11 -2 -3 -14 C 2 -23 3 -31 -2 -42 C 11 -30 14 -14 9 -2 C 6 8 12 18 0 30 Z'
FLAME_IN = 'M 0 21 C -6 12 -2 4 2 -5'


def flame(cx, cy, k, w):
    return f'<g transform="translate({cx},{cy}) scale({k})">{line(FLAME, w / k)}{line(FLAME_IN, w * 0.9 / k)}</g>'


# ---------- a rack's body ----------


def bands():
    """The light down the rack: (from, to, stops) for each band, in tile heights."""
    y, out = 0.0, []
    for high, stops in (
        (RIM, [(0, 0.95), (0.22, 1.75), (0.60, 1.40), (0.88, 1.0), (1, 0.55)]),
        (WALL + 1, [(0, 0.34), (0.07, 0.50), (0.24, 0.66), (0.60, 0.68), (0.93, 0.60), (1, 0.46)]),
        (SHELF, [(0, 1.45), (0.10, 1.92), (0.38, 1.62), (0.58, 1.22), (0.78, 0.80), (1, 0.42)]),
        (WALL + 1, [(0, 0.20), (0.07, 0.36), (0.22, 0.60), (0.60, 0.66), (0.93, 0.60), (1, 0.46)]),
        (FRONT, [(0, 1.45), (0.08, 1.98), (0.34, 1.66), (0.55, 1.26), (0.80, 0.76), (0.94, 0.48), (1, 0.36)]),
    ):
        out.append((y, y + high, stops))
        y += high
    return out


def light_down(h, top=0.0, bottom=HIGH):
    """The bands' light for h rows of pixels between two heights of the rack."""
    at = top + (np.arange(h) + 0.5) / h * (bottom - top)
    out = np.ones(h, np.float32)
    for a, b, stops in bands():
        on = (at >= a) & (at < b + 1e-6)
        out[on] = np.interp((at[on] - a) / (b - a), [s[0] for s in stops], [s[1] for s in stops])
    return out


def lit(rgb, f):
    """A colour in more or less light: its shade is warmer than black, its highlight rolls off."""
    f = np.asarray(f, np.float32)[..., None]
    dark = np.minimum(f, 1)
    out = rgb * np.concatenate([dark, dark**1.10, dark**1.22], -1) * np.maximum(f, 1)
    return np.where(out > 200, 200 + 55 * (1 - np.exp(-(out - 200) / 55)), out)


def rack(stops, seed, w=1440, h=400, gain=1.0, polish=0.0, inlay=None):
    """A rack's body. A black wood needs less shade (`gain`) and more shine on its shelves (`polish`) for the
    two rows to stand apart, and one with marks in it a little less shade for them to show; `inlay` is a
    line of metal let into the edge of each shelf."""
    base = wood(seed, w, h, stops)
    f = np.repeat(light_down(h)[:, None], w, 1)
    f = np.where(f < 1, 1 - (1 - f) / gain, f)
    # the shelves' polish is not even, and it is darker towards the sides
    rng = np.random.default_rng(seed + 1)
    f = np.where(f > 1, 1 + (f - 1) * (1 + 0.16 * noise(rng, h, w, 6, 90)), f)
    x = np.abs(np.linspace(-1, 1, w)) ** 6
    out = lit(base, f * (1 - 0.22 * x)[None, :]) + np.clip(f - 1, 0, None)[..., None] * C('#FFE8CC') * polish
    if inlay:
        at = (np.arange(h) + 0.5) / h * HIGH
        for top, high in ((RIM + WALL + 1, SHELF), (HIGH - FRONT, FRONT)):
            line_ = np.clip(1.4 - np.abs(at - (top + high * 0.36)) / 0.017, 0, 1)[:, None] * np.ones((1, w), np.float32)
            glint = 0.60 + 0.10 * noise(rng, h, w, 3, 120) - 0.12 * (at > top + high * 0.36)[:, None]
            out = out * (1 - line_[..., None]) + ramp(np.clip(glint, 0, 1), inlay) * line_[..., None]
    return np.clip(out, 0, 255).astype(np.uint8)


# ---------- the lines cut into its walls ----------


def key(x):
    return line(f'M {x} 48 L {x} 13 L {x + 36} 13 L {x + 36} 37 L {x + 17} 37 L {x + 17} 26', 6.2) + line(
        f'M {x} 48 L {x + 46} 48', 6.2
    )


def deco(x):
    """A diamond in a diamond, joined by three long lines."""
    return (
        line(f'M {x} 50 L {x + 31} 21 L {x + 62} 50 L {x + 31} 79 Z', 5.6)
        + shape(f'M {x + 14} 50 L {x + 31} 34 L {x + 48} 50 L {x + 31} 66 Z')
        + line(f'M {x + 76} 33 L {x + 170} 33', 4.4)
        + line(f'M {x + 70} 50 L {x + 176} 50', 6.0)
        + line(f'M {x + 76} 67 L {x + 170} 67', 4.4)
    )


def arch(x):
    return (
        line(f'M {x} 47 Q {x} 13 {x + 22} 13 Q {x + 44} 13 {x + 44} 47', 5.4)
        + leaf(x + 22, 47, 24, 6.4, -90)
        + leaf(x + 22, 47, 18, 5.6, -46)
        + leaf(x + 22, 47, 18, 5.6, -134)
    )


def lattice():
    s = ''
    for i in range(-3, 8):
        s += line(f'M {i * 55 - 18} -5 L {i * 55 + 92} 105', 4.6) + line(f'M {i * 55 + 92} -5 L {i * 55 - 18} 105', 4.6)
    for i in range(-1, 6):
        for y in (22.5, 77.5):
            s += ''.join(leaf(i * 55 + 9.5, y, 9, 3.4, a) for a in (0, 90, 180, 270))
        s += ''.join(leaf(i * 55 + 37, 50, 9, 3.4, a) for a in (0, 90, 180, 270))
    return s


def vine():
    s = line('M 0 32 C 20 6 40 6 60 32 S 100 58 120 32 S 160 6 180 32 S 220 58 240 32', 5.2)
    for i in range(4):
        x, up = 60 * i + 30, i % 2 == 0
        y, k = (13, 1) if up else (51, -1)
        s += leaf(x + 1, y, 25, 9, 58 * k) + leaf(x - 5, y, 23, 8.6, 122 * k)
    return s


def clovers():
    return (
        clover(50, 48, 1.22)
        + line('M 50 50 Q 55 76 70 88', 5.4)
        + line('M 92 58 C 106 30 130 28 136 48 C 139 62 121 66 119 54', 5.2)
        + line('M 208 58 C 194 84 170 84 164 64 C 161 50 179 46 181 58', 5.2)
        + line('M 136 48 C 142 62 158 50 164 64', 5.2)
        + leaf(113, 38, 24, 8, -62)
        + leaf(187, 76, 22, 8, 118)
    )


CUTS = {
    # design: (its strips: how long each is for 100 high, the shapes), the leaf or stain in the cuts
    'obsidianElite': (
        (276, ''.join(key(46 * i + 5) for i in range(6)) + line('M -20 64 L 296 64', 3.2)),
        (184, deco(0)),
        GOLD,
    ),
    'royalGoldLuxe': (
        (264, ''.join(arch(44 * i) for i in range(6)) + line('M -20 54 L 284 54', 4.8) + line('M -20 65 L 284 65', 3.0)),
        (220, lattice()),
        GOLD,
    ),
    'emeraldRoyal': ((240, vine() + line('M -20 72 L 260 72', 3.4)), (200, clovers()), '#3C9A62'),
    'infernoOnyx': (
        (224, ''.join(flame(28 * i + 14, 32 if i % 2 == 0 else 36, 0.66 if i % 2 == 0 else 0.50, 3.8) for i in range(8)) + line('M -20 60 L 244 60', 4.4)),
        (228, ''.join(flame(38 * i + 19, 62 if i % 2 == 0 else 72, 1.22 if i % 2 == 0 else 0.86, 4.8) for i in range(6))),
        COPPER,
    ),
}


def strip(svg, long, seed, fill, h=168, ss=3):
    """Lines cut into a wall, as light and shade that can lie on any wood; leaf or stain in the cuts."""
    w = int(round(long / 100 * h))
    m = by_hand(mask(svg, long, 100, w * ss, h * ss, True), seed, h * ss * 0.0032, True)
    D = depth(m, 0.9, True)
    rng = np.random.default_rng(seed + 5)
    H = -D + (m > 0.5) * noise(rng, *m.shape, 1.2, 5) * 0.28  # the tool's marks along the cut
    _, light, shine = normals(H * 1.15, 0.8, LIGHT, True)
    s = light / LIGHT[2] * (1 - 0.40 * np.clip(D / (h * ss * 0.03), 0, 1))
    s *= 1 - 0.12 * gf(m, h * ss * 0.012, mode=('nearest', 'wrap'))
    rgb = np.where((s < 1)[..., None], C('#0A0502'), C('#FFE2B4'))
    a = np.where(s < 1, np.clip(1 - s, 0, 0.92), np.clip((s - 1) * 0.62, 0, 0.62))
    g = np.clip(gf(m, 0.8, mode=('nearest', 'wrap')) * 1.6 - 0.3, 0, 1)
    if isinstance(fill, str):  # a stain: the wood of the cut, coloured
        g = g * 0.78
        col = C(fill) * (0.46 + 0.80 * np.clip(s, 0, 1.5))[..., None]
    else:  # metal leaf
        g = g * 0.90
        col = ramp(np.clip(0.12 + 0.44 * s + 0.40 * shine**12, 0, 1), fill)
    rgb = rgb * (1 - g[..., None]) + col * g[..., None]
    return shrink(rgb, a * (1 - g) + g, ss)


# ---------- the flags' emblems, marked in the wood ----------

EAGLE = re.search(r"EAGLE_HALF =\s*'([^']+)'", FLAGS).group(1)
MAP = re.search(r"KOSOVO_MAP =\s*'([^']+)'", FLAGS).group(1)
STARS = re.findall(r"'([^']+)'", re.search(r'KOSOVO_STARS = \[(.*?)\]', FLAGS, re.S).group(1))
assert len(STARS) == 6, "Kosovo's flag has six stars"
EAGLE_SVG = f'<path d="{EAGLE}"/><path d="{EAGLE}" transform="matrix(-1,0,0,1,700,0)"/>'

# How big a mark's picture is on the rack, in tile heights (RackBody.tsx has the same height).
MARK_HIGH, MARK_WIDE = 2.32, 2.10


def mark(svg, vw, vh, fill, seed, h=430, ss=3):
    """An emblem cut into the wood over both rows by a steady hand: sloping sides, a floor with the
    gouge's strokes on it, the knife's line darkest. Light and shade only, so the wood's own colour and
    grain show through, a little darker. `fill` is how much of the picture's height the emblem takes."""
    w = int(round(h * MARK_WIDE / MARK_HIGH))
    W, Hh = w * ss, h * ss
    big = mask(svg, vw, vh, vw * 2, vh * 2) > 0.5
    ys, xs = np.nonzero(big)
    x0, x1, y0, y1 = xs.min() / 2, xs.max() / 2, ys.min() / 2, ys.max() / 2
    k = fill * h / (y1 - y0)
    at = f'translate({(w - (x1 - x0) * k) / 2},{(h - fill * h) / 2}) scale({k}) translate({-x0},{-y0})'
    m = by_hand(mask(f'<g transform="{at}">{svg}</g>', w, h, W, Hh), seed, Hh * 0.0026)
    u = h * ss / 430  # a unit: about a third of a point on a phone
    rng = np.random.default_rng(seed + 5)
    d = edt(m > 0.5) / u
    floor = np.clip((d - 5) / 3, 0, 1)
    strokes = noise(rng, Hh, W, 2.2 * u, 26 * u) * floor
    _, light, _ = normals(-np.minimum(d, 5) * u + strokes * 0.15 * u, 0.9 * u, LIGHT)
    s = light / LIGHT[2]
    cover = np.clip(gf(m, 0.6 * u) * 1.5 - 0.25, 0, 1)
    knife = np.exp(-np.maximum(d - 0.5, 0) / 3.2) * (m > 0.5)
    dark = cover * np.clip(0.54 + 0.25 * knife + 0.025 * strokes, 0, 0.95)
    dark = 1 - (1 - dark) * (1 - np.clip((1 - s) * 0.80, 0, 0.85) * cover)
    glow = np.clip((s - 1) * 1.15, 0, 0.50) * cover
    a = dark * (1 - glow) + glow
    rgb = (C('#160A03') * (dark * (1 - glow))[..., None] + C('#DDA56B') * glow[..., None]) / np.maximum(a, 1e-4)[..., None]
    # the wood's edge catches the light where it begins again under the cut
    lip = np.clip(np.roll(gf(m, 0.8 * u), int(round(2 * u)), 0) - gf(m, 0.8 * u), 0, 1) * 0.50
    rgb = np.where((lip > a)[..., None], C('#FFDDAE'), rgb)
    return shrink(rgb, np.maximum(a, lip), ss)


# ---------- the sides ----------

VW, VH, U = 40, 228, 3  # a side's drawing, and pixels to a unit


def rect(x, y, w, h, r=0.0):
    return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{r}"/>'


def panel(w=1.7):
    return f'<rect x="9.2" y="53" width="21.6" height="122" rx="5" fill="none" stroke="#000" stroke-width="{w}"/>'


def post(paint, metal, seed, leafed='', cuts='', raised='', raised_in=None, grain=WALNUT, gloss=0.35, wear=0.5):
    """A carved post: square ends, round mouldings, a round shaft. `leafed` lines are cut and filled with
    metal, `cuts` are only cut, `raised` shapes stand out, in metal or in a colour (`raised_in`)."""
    ss, K = 2, U * 2
    M = lambda svg: mask(svg, VW, VH, VW * K, VH * K)  # noqa: E731
    y, x = np.mgrid[0 : VH * K, 0 : VW * K].astype(np.float32)
    ux, uy = x / K, y / K
    ends = [M(rect(0.6, t, 38.8, 35.4, 3.2)) for t in (0.6, 192)]
    shaft = M(rect(4.6, 34, 30.8, 160))
    rings = [
        (M(rect(cx, cy - r, 40 - 2 * cx, 2 * r, r)), cy, r)
        for cx, cy, r in ((2.2, 40.2, 3.8), (2.2, 187.8, 3.8), (3.6, 46.4, 1.8), (3.6, 181.6, 1.8))
    ]
    ring = np.maximum.reduce([r[0] for r in rings])
    all_of_it = np.maximum.reduce([*ends, shaft, ring])
    H = np.where(shaft > 0.5, np.clip(1 - ((ux - 20) / 15.4) ** 2, 0, 1) ** 0.5 * 7.5 * K, 0)
    for m in ends:
        H = np.where(m > 0.5, np.minimum(edt(m > 0.5), 3.0 * K) + 6 * K, H)
    for m, cy, r in rings:
        round_ = np.clip(1 - ((uy - cy) / r) ** 2, 0, 1) ** 0.5 * r * K * 0.95
        H = np.where(m > 0.5, round_ + np.clip(1 - ((ux - 20) / 18) ** 2, 0, 1) ** 0.5 * 5 * K, H)
    rng = np.random.default_rng(seed)
    empty = np.zeros_like(x)
    cm = by_hand(M(cuts), seed, 0.10 * K) if cuts else empty
    lm = by_hand(M(leafed), seed + 1, 0.10 * K) if leafed else empty
    rm = M(raised) if raised else empty
    H = H - depth(cm) - depth(lm) + np.minimum(edt(rm > 0.5) * 1.1, 1.5 * K)
    H = H + noise(rng, VH * K, VW * K, 9 * ss, 1.6 * ss) * 0.10 * ss  # the wood under the paint
    light = np.array([0, -0.74, 0.90], np.float32)  # straight from above: a side can be mirrored
    G, d, shine = normals(H, 0.55 * ss, light / np.linalg.norm(light))
    ao = np.clip(1 - 0.10 * np.clip(gf(H, 2.2 * ss) - H, 0, 9 * ss) / ss, 0.35, 1)
    under = cv2.rotate(wood(seed + 40, VH * K, VW * K, grain, rings=5), cv2.ROTATE_90_CLOCKWISE)
    lum = under.mean(-1, keepdims=True)
    colour = C(paint) * (0.78 + 0.22 * lum / lum.mean())
    # the edges are worn down to the wood
    worn = np.clip((G - gf(G, 1.6 * ss)) / ss, 0, 1) * 1.4 * wear
    worn = np.clip(worn * (0.6 + 0.4 * noise(rng, VH * K, VW * K, 6 * ss, 6 * ss)), 0, 0.55)[..., None]
    colour = colour * (1 - worn) + under * 1.25 * worn
    out = colour * ((0.30 + 0.98 * d) * ao)[..., None] + 255 * gloss * 0.45 * (shine**26)[..., None]
    if raised_in:
        out = out * (1 - rm[..., None]) + C(raised_in) * ((0.42 + 0.72 * d) * ao)[..., None] * rm[..., None]
    metal_on = np.maximum(ring, lm) if raised_in else np.maximum.reduce([ring, lm, rm])
    out = out * (1 - metal_on[..., None])
    out += ramp(np.clip((0.12 + 0.62 * d) * ao + 0.46 * shine**14, 0, 1), metal) * metal_on[..., None]
    out *= (1 - 0.38 * np.abs((ux - 20) / 20) ** 3.2)[..., None]
    return shrink(out, gf(all_of_it, 0.5), ss)


def key_up():
    s = ''
    for i in range(6):
        y = 52 + i * 21
        s += line(f'M 11 {y} L 29 {y} L 29 {y + 15} L 17 {y + 15} L 17 {y + 7.4} L 23.5 {y + 7.4}', 2.5)
        s += line(f'M 11 {y} L 11 {min(y + 21, 176)}', 2.5)
    return s


def diamonds():
    return ''.join(
        line(f'M 20 {y - 11} L 31 {y} L 20 {y + 11} L 9 {y} Z', 2.2)
        + shape(f'M 20 {y - 5.5} L 25.5 {y} L 20 {y + 5.5} L 14.5 {y} Z')
        for y in (18, 210)
    )


def vine_up():
    s = line('M 20 54 C 34 66 34 78 20 90 S 6 114 20 126 S 34 150 20 162 L 20 174', 2.3)
    for x, y, a in ((29, 66, -160), (27, 82, 150), (11, 100, 20), (13, 118, -30), (29, 138, -160), (27, 154, 150)):
        s += leaf(x, y, 12, 4.4, a)
    return s


def crownlets():
    d = 'M -11 7 L -13 -6 L -6 0 L 0 -10 L 6 0 L 13 -6 L 11 7 Z'
    return ''.join(
        f'<g transform="translate(20,{y})"><path d="{d}"/><rect x="-11" y="8.6" width="22" height="3.6" rx="1"/></g>'
        for y in (18.5, 210)
    )


def small_eagle(cx, cy, w):
    return f'<g transform="translate({cx},{cy}) scale({w / 285.8}) translate(-350,-250)">{EAGLE_SVG}</g>'


POSTS = {
    'classic': lambda: post('#5B361E', WALNUT, 21, wear=0.2, gloss=0.25),
    'kosovoDiamond': lambda: post(
        '#1E3F94',
        GOLD,
        3,
        leafed=rosette(20, 18, 12.5) + rosette(20, 210, 12.5) + panel(),
        raised=''.join(star(20, 62 + 21.0 * i, 7.0) for i in range(6)),
        raised_in='#F7F4EA',
    ),
    'eagleDiamond': lambda: post(
        '#9E1119',
        GOLD,
        5,
        leafed=rosette(20, 18, 12.5) + rosette(20, 210, 12.5) + panel(),
        raised=small_eagle(20, 114, 21),
        raised_in='#0C0A0A',
    ),
    'obsidianElite': lambda: post('#1A1817', GOLD, 7, leafed=key_up() + diamonds(), grain=EBONY, gloss=0.6, wear=0.15),
    'royalGoldLuxe': lambda: post(
        '#EADFC6',
        GOLD,
        9,
        leafed=panel() + ''.join(line(f'M {x} 62 L {x} 166', 2.4) for x in (15, 20, 25)),
        raised=crownlets(),
    ),
    'emeraldRoyal': lambda: post('#0F5C3A', GOLD, 11, leafed=vine_up(), raised=clover(20, 18, 0.46) + clover(20, 210, 0.46)),
    'infernoOnyx': lambda: post(
        '#1D1816', COPPER, 13, leafed=flame(20, 141, 0.98, 2.3) + flame(20, 86, 0.80, 2.3) + diamonds(), grain=CHARRED, wear=0.25
    ),
}


# ---------- what stands on a rack's top edge ----------


def both(svg, w):
    """A drawing and its mirror image."""
    return svg + f'<g transform="translate({w},0) scale(-1,1)">{svg}</g>'


def crest(metal, seed, body, inlay='', inlay_colour='#0F6B40', w=168, h=42, k=2, ss=4):
    """A small ornament of metal, flat below, so it stands on the rack's edge and never reaches the tiles."""
    K = k * ss
    m, i = mask(body, w, h, w * K, h * K), mask(inlay, w, h, w * K, h * K) if inlay else None
    H = np.minimum(edt(m > 0.5) * 1.0, 2.6 * K) * 1.1
    if i is not None:
        H = H - np.minimum(edt(i > 0.5) * 0.9, 1.4 * K)
    light = np.array([0, -0.72, 0.92], np.float32)
    G, d, shine = normals(H, 0.5 * ss, light / np.linalg.norm(light))
    ao = np.clip(1 - 0.08 * np.clip(gf(H, 2 * ss) - H, 0, 9 * ss) / ss, 0.4, 1)
    out = ramp(np.clip((0.10 + 0.60 * d) * ao + 0.52 * shine**12, 0, 1), metal)
    if i is not None:
        out = out * (1 - i[..., None]) + (C(inlay_colour) * ((0.5 + 0.7 * d) * ao)[..., None] + 90 * (shine**30)[..., None]) * i[..., None]
    rim = np.clip(1 - edt(m > 0.5) / (0.55 * K), 0, 1) * 0.5  # a dark edge, so it stands off whatever is behind it
    return shrink(out * (1 - rim[..., None]), gf(m, 0.4 * ss), ss)


def scroll():
    """A branch that curls out from the middle to the left, along the rack's edge."""
    return (
        line('M 66 38 C 54 38 50 27 41 25 C 32 23 28 31 33 34 C 37 36 41 33 39 30', 3.6)
        + shape('M 60 40 C 48 41 30 41 8 40 C 22 37 34 36 46 33 C 54 33 58 36 60 40 Z')
        + leaf(47, 27, 17, 4.6, -158)
        + leaf(58, 34, 18, 4.8, -122)
        + leaf(30, 36, 17, 3.6, -176)
    )


SMALL_CROWN = (
    'M 66 33 C 64 24 61 17 57 11 C 62 15 67 18 71 19 C 72 14 73 9 74 5 C 77 11 80 14 82 16 C 83 11 84 6 84 1'
    ' C 84 6 85 11 86 16 C 88 14 91 11 94 5 C 95 9 96 14 97 19 C 101 18 106 15 111 11 C 107 17 104 24 102 33 Z'
)

CRESTS = {
    'royalGoldLuxe': lambda: crest(
        GOLD, 31, shape(SMALL_CROWN) + rect(64, 34.5, 40, 7, 1.5) + both(scroll(), 168), ''.join(rect(x, 36.6, 5, 2.8, 1.4) for x in (71, 81.5, 92)), '#9E1626'
    ),
    'emeraldRoyal': lambda: crest(
        GOLD, 32, clover(84, 20, 0.80) + shape('M 82 20 L 86 20 L 89 41 L 79 41 Z') + both(scroll(), 168), clover(84, 20, 0.58)
    ),
    'infernoOnyx': lambda: crest(
        COPPER,
        33,
        f'<path transform="translate(84,24) scale(0.56)" d="{FLAME}"/>'
        + both(
            f'<path transform="translate(71,28) rotate(-24) scale(0.42)" d="{FLAME}"/>'
            f'<path transform="translate(59,33) rotate(-46) scale(0.32)" d="{FLAME}"/>',
            168,
        )
        + both(scroll(), 168),
    ),
}


# ---------- what lies in the middle of a table ----------

HORSE = [
    (p.attrib['d'])
    for p in ET.parse(HERE / 'horse.svg').getroot().iter('{http://www.w3.org/2000/svg}path')
]
HORSE_INK, HORSE_BODY = (46, 13, 32), (2, 4, 10, 11, 14, 18, 19)
RIDER = {
    'cloak': 'M 214 58 C 198 53 180 64 160 58 C 140 52 122 38 98 45 C 82 50 70 64 52 62 C 66 73 80 78 94 77 C 84 89 72 95 58 96'
    ' C 80 106 102 102 120 95 C 114 106 104 113 92 116 C 122 122 150 113 172 103 C 178 112 182 118 184 126 L 208 122 C 216 104 224 84 226 66 Z',
    'cloth': 'M 170 130 C 186 122 212 121 231 128 C 236 146 232 163 222 174 C 203 176 181 165 171 149 Z',
    'torso': 'M 201 63 C 209 53 226 52 232 61 C 237 76 230 98 217 120 C 208 129 192 128 184 121 C 187 100 192 77 201 63 Z',
    'plume': 'M 233 15 C 226 1 205 -6 185 2 C 172 7 164 17 150 18 C 160 27 178 28 190 23 C 200 19 210 20 217 25 C 221 20 227 16 233 15 Z',
    'face': 'M 236 33 L 254 31 L 256 36 L 261 43 L 256 45 L 257 49 C 256 56 251 63 241 66 L 229 61 C 234 51 234 42 236 33 Z',
    'helm': 'M 213 61 C 204 48 205 28 217 20 C 228 12 244 14 251 24 L 255 32 L 237 35 C 235 43 234 51 231 61 Z',
    'leg': 'M 190 118 C 204 114 220 122 232 138 C 240 149 243 158 239 166 C 234 178 229 189 226 199 C 232 202 238 206 240 211'
    ' C 231 215 217 214 207 210 C 206 204 209 199 211 195 C 214 184 217 174 219 166 C 207 158 194 146 186 134 C 183 127 185 121 190 118 Z',
    'arm': 'M 210 68 C 217 61 227 63 231 72 C 234 80 239 87 245 91 C 253 92 261 90 268 90 C 273 92 273 99 268 101 C 257 104 245 104 236 101'
    ' C 225 95 213 82 210 68 Z',
}
RIDER_LINES = (
    line('M 245 38 L 251 37', 2.2)
    + line('M 240 52 C 246 53 251 51 255 48', 2.0)
    + line('M 217 31 C 228 26 241 25 252 27', 2.0)
    + line('M 171 15 C 188 10 206 11 220 19', 1.8)
    + line('M 213 71 C 214 63 228 62 232 71', 2.2)
    + line('M 187 113 C 196 119 208 120 220 114', 2.6)
    + line('M 200 64 C 176 74 150 70 126 62', 2.2)
    + line('M 190 84 C 168 92 146 92 124 90', 2.2)
    + line('M 178 146 C 190 157 206 164 218 163', 2.0)
)
REINS = line('M 285 104 C 303 116 325 116 348 101', 2.6) + line('M 338 60 L 351 101', 2.2)


def cells(layers, s, small):
    """Which layer lies on top at every pixel (0: none). Gaps and crumbs smaller than `small` join layer 3."""
    top = np.zeros(layers[0].shape, np.int16)
    for i, m in enumerate(layers, 1):
        top[m > 0.5] = i
    for i in range(len(layers) + 1):
        n, cc, st, _ = cv2.connectedComponentsWithStats((top == i).astype(np.uint8), connectivity=4)
        for c in range(1, n):
            if st[c, cv2.CC_STAT_AREA] < (small if i == 0 else 14) * s * s:
                top[cc == c] = 3
    return top


def outlines(top, extra, s, outer, inner):
    """The gold lines: a bright one round the whole figure, quieter ones between its parts."""
    figure = top > 0

    def edges(a):
        e = np.zeros(a.shape, bool)
        e[:, 1:] |= a[:, 1:] != a[:, :-1]
        e[1:] |= a[1:] != a[:-1]
        return edt(~e)

    on = lambda d, w: np.clip(w * s / 2 - d + 0.5, 0, 1)  # noqa: E731
    return np.maximum(on(edges(top), inner) * figure, extra), on(edges(figure), outer)


def gilded(top, fill, quiet, bright, ss):
    """A dark figure with its lines in gold, light from above."""
    figure = gf((top > 0).astype(np.float32), 0.6)
    g = np.maximum(quiet, bright)
    H = gf(g, 1.2 * ss)
    y = np.mgrid[0 : g.shape[0], 0 : g.shape[1]][0] / g.shape[0]
    shine = np.clip(0.80 - np.gradient(H, axis=0) * 3.2 * ss - np.gradient(H, axis=1) * 1.2 * ss, 0.35, 1.35)
    gold = C('#96743A') * (1 - bright[..., None]) + C('#E8BE68') * bright[..., None]
    gold = gold * (1.08 - 0.30 * y)[..., None] * shine[..., None]
    return shrink(fill * (1 - g[..., None]) + gold * g[..., None], np.maximum(figure, g), ss)


def horseman(px=640, ss=2):
    """Obsidian's: a black horse at a gallop and a knight on it, black, drawn in lines of gold."""
    x0, y0, vw, vh = -8, -26, 420, 372
    s = px * ss / vw
    W, Hh = int(vw * s), int(vh * s)
    M = lambda svg: mask(f'<g transform="translate({-x0},{-y0})">{svg}</g>', vw, vh, W, Hh)  # noqa: E731
    up = lambda svg: f'<g transform="translate(189,124) scale(1.2) translate(-196,-122)">{svg}</g>'  # noqa: E731
    names = ['cloak', 'body', 'ink', 'cloth', 'torso', 'plume', 'face', 'helm', 'leg', 'arm']
    horse = {'body': HORSE_BODY, 'ink': HORSE_INK}
    layers = [M(''.join(shape(HORSE[i]) for i in horse[n]) if n in horse else up(shape(RIDER[n]))) for n in names]
    top = cells(layers, s, 900)
    quiet, bright = outlines(top, M(up(RIDER_LINES) + REINS), s, 4.0, 2.3)
    y = (np.mgrid[0:Hh, 0:W][0] / Hh)[..., None]
    fill = np.zeros((Hh, W, 3), np.float32)
    for i, n in enumerate(names, 1):
        on = top == i
        inside = np.clip(edt(on) / (16 * s), 0, 1)[..., None]
        lit_ = (C('#3A322A') * (1 - y) + C('#100E0C') * y) * (0.45 + 0.75 * inside)
        fill[on] = C('#090807') if n == 'ink' else lit_[on]
    return gilded(top, fill, quiet, bright, ss)


CROWN = (
    'M 74 226 C 66 180 52 132 34 96 C 62 124 88 142 112 150 C 118 116 122 84 124 52 C 142 88 160 114 176 128 C 186 96 194 62 200 20'
    ' C 206 62 214 96 224 128 C 240 114 258 88 276 52 C 278 84 282 116 288 150 C 312 142 338 124 366 96 C 348 132 334 180 326 226'
    ' C 250 247 150 247 74 226 Z'
)
CROWN_BAND = 'M 71 233 C 150 255 250 255 329 233 L 324 270 C 250 292 150 292 76 270 Z'


def crown(px=640, ss=2):
    """Royal's: a gold crown, its band set with rubies."""
    vw, vh = 400, 306
    s = px * ss / vw
    W, Hh = int(vw * s), int(vh * s)
    M = lambda svg: mask(f'<g transform="translate(0,4)">{svg}</g>', vw, vh, W, Hh)  # noqa: E731
    dot = lambda cx, cy, rx, ry=None: f'<ellipse cx="{cx}" cy="{cy}" rx="{rx}" ry="{ry or rx}"/>'  # noqa: E731
    body, band = M(shape(CROWN)), M(shape(CROWN_BAND))
    balls = M(dot(34, 90, 11) + dot(124, 45, 12) + dot(200, 14, 14) + dot(276, 45, 12) + dot(366, 90, 11))
    gems = M(
        dot(200, 268, 17, 11) + dot(145, 264, 9, 8) + dot(255, 264, 9, 8) + dot(100, 257, 11, 9) + dot(300, 257, 11, 9)
        + dot(200, 172, 13, 19) + dot(128, 178, 8, 12) + dot(272, 178, 8, 12)
    )
    x = np.mgrid[0:Hh, 0:W][1] / s
    d_body = edt(body > 0.5) / s
    H = np.zeros((Hh, W), np.float32)
    H = np.where(body > 0.5, np.minimum(d_body, 9) * 0.9 - 2.4 * np.clip(1 - np.abs(d_body - 13) / 2.4, 0, 1), H)
    H = np.where(band > 0.5, np.minimum(edt(band > 0.5) / s, 7) * 1.1 + 3, H)
    d = edt(balls > 0.5) / s
    H = np.where(balls > 0.5, np.sqrt(np.clip(144 - (12 - np.minimum(d, 12)) ** 2, 0, None)) * 0.9 + 4, H)
    dg = edt(gems > 0.5) / s
    H = np.where(gems > 0.5, H - 3 + np.minimum(dg, 6) * 1.1, H)
    H = (H + 26 * np.sqrt(np.clip(1 - ((x - 200) / 215) ** 2, 0, 1))) * s  # round, as a crown is
    # engraved: a branch from the middle to each side, and a leaf in every point
    cuts = M(
        both(
            line('M 176 200 C 150 214 122 212 104 196 C 92 184 98 170 110 174 C 118 178 114 188 108 186', 4.2)
            + leaf(150, 208, 30, 7, -118) + leaf(128, 211, 24, 6, -72) + leaf(160, 206, 24, 6, -48)
            + leaf(131, 142, 44, 8, -94) + leaf(62, 142, 30, 7, -122),
            400,
        )
        + leaf(200, 142, 74, 10, -90)
    )
    H = H - np.minimum(edt(cuts > 0.5) / s * 0.9, 2.6) * (body > 0.5) * s
    light = np.array([-0.28, -0.70, 0.92], np.float32)
    _, d_, shine = normals(H, 1.1 * ss, light / np.linalg.norm(light))
    figure = np.maximum.reduce([body, band, balls])
    ao = np.clip(1 - 0.07 * np.clip(gf(H, 3 * ss) - H, 0, 10 * ss) / ss, 0.4, 1)
    out = ramp(np.clip((0.02 + 0.50 * d_) * ao + 0.52 * shine**14, 0, 1), GOLD)
    ruby = C('#A3152A') * (0.35 + 0.95 * d_)[..., None] + 150 * (shine**22)[..., None]
    out = out * (1 - gems[..., None]) + ruby * gems[..., None]
    setting = np.clip(1 - np.abs(edt(gems < 0.5) / s - 1.2) / 1.2, 0, 1) * figure
    edge = np.clip(1 - edt(figure > 0.5) / (2.2 * s), 0, 1)
    out = out * (1 - 0.55 * np.maximum(setting, edge))[..., None]
    return shrink(out, gf(figure, 0.6), ss)


def lucky(px=560, ss=2):
    """Emerald's: a four leaf clover in green enamel between lines of gold."""
    vw, vh = 300, 330
    s = px * ss / vw
    W, Hh = int(vw * s), int(vh * s)
    M = lambda svg: mask(svg, vw, vh, W, Hh)  # noqa: E731
    cx, cy, k = 150, 138, 4.75
    leaves = M(clover(cx, cy, k))
    stem = M(shape('M 146 146 C 148 204 160 258 194 312 C 200 320 214 314 208 304 C 178 254 164 204 158 146 Z'))
    veins = M(
        ''.join(
            f'<g transform="translate({cx},{cy}) rotate({a}) scale({k})">'
            + line('M 0 -3 L 0 -18', 0.62)
            + line('M 0 -8 C -3 -11 -6 -13 -8.5 -17', 0.42)
            + line('M 0 -8 C 3 -11 6 -13 8.5 -17', 0.42)
            + '</g>'
            for a in (45, 135, 225, 315)
        )
    )
    top = np.where(leaves > 0.5, 2, np.where(stem > 0.5, 1, 0)).astype(np.int16)
    quiet, bright = outlines(top, veins * (leaves > 0.5), s, 5.4, 3.4)
    d = edt(leaves > 0.5) / s
    H = np.sqrt(np.clip(1 - (1 - np.clip(d / 30, 0, 1)) ** 2, 0, 1)) * 7 * s
    light = np.array([-0.35, -0.70, 0.92], np.float32)
    _, d_, shine = normals(H, 2.0 * ss, light / np.linalg.norm(light))
    fill = C('#0E5B39') * (0.42 + 0.72 * d_)[..., None] + 46 * (shine**20)[..., None]
    fill = np.where((top == 1)[..., None], C('#0A3F28'), fill)
    return gilded(top, fill, quiet, bright, ss)


def phoenix(px=600):
    """Inferno's: the bird of its design board, brought to size with its edges kept clean."""
    im = Image.open(HERE / 'phoenix.webp').convert('RGBA')
    a = np.asarray(im).astype(np.float32)
    k = px / a.shape[0]
    p = np.concatenate([a[..., :3] * a[..., 3:] / 255, a[..., 3:]], -1)
    q = cv2.resize(p, None, fx=k, fy=k, interpolation=cv2.INTER_CUBIC)
    al = np.clip(q[..., 3:], 1e-3, 255)
    rgb = np.clip(q[..., :3] / al * 255, 0, 255).astype(np.uint8)
    rgb = cv2.bilateralFilter(rgb, 9, 26, 5).astype(np.float32)
    rgb = np.clip(rgb + 0.7 * (rgb - gf(rgb, (2.0, 2.0, 0))), 0, 255)
    al = np.clip((gf(q[..., 3], 1.1) / 255 - 0.42) / 0.30, 0, 1)
    return np.concatenate([rgb, al[..., None] * 255], -1).astype(np.uint8)


# ---------- everything ----------

WOODS = {
    'walnut': lambda: rack(WALNUT, 11),
    'chestnut': lambda: rack(CHESTNUT, 11, gain=1.25),
    'ebony': lambda: rack(EBONY, 25, gain=1.7, polish=0.10, inlay=GOLD),
    'rosewood': lambda: rack(ROSEWOOD, 77, inlay=GOLD),
    'charred': lambda: rack(CHARRED, 39, gain=1.7, polish=0.08, inlay=COPPER),
}
PICTURES = {
    **{f'rack-{n}': f for n, f in WOODS.items()},
    **{f'cut-{d}-{at}': (lambda c=c, i=i: strip(c[i][1], c[i][0], 50 + i, c[2])) for d, c in CUTS.items() for i, at in enumerate(('back', 'front'))},
    'mark-kosovo': lambda: mark(shape(MAP) + ''.join(shape(d) for d in STARS), 840, 600, 0.80, 3),
    'mark-eagle': lambda: mark(EAGLE_SVG, 700, 500, 0.965, 4),
    **{f'post-{d}': f for d, f in POSTS.items()},
    **{f'crest-{d}': f for d, f in CRESTS.items()},
    'emblem-horseman': horseman,
    'emblem-crown': crown,
    'emblem-clover': lucky,
    'emblem-phoenix': phoenix,
}
QUALITY = {'rack': 88, 'cut': 82, 'mark': 84, 'post': 88, 'crest': 88, 'emblem': 86}

if __name__ == '__main__':
    out = Path(sys.argv[1]) if len(sys.argv) > 1 and sys.argv[1].startswith('/') else HERE
    wanted = [a for a in sys.argv[1:] if not a.startswith('/')]
    for name, draw in PICTURES.items():
        if wanted and not any(name.startswith(w) for w in wanted):
            continue
        im = Image.fromarray(draw())
        im.save(out / f'{name}.webp', quality=QUALITY[name.split('-')[0]], method=6)
        print(f'{name}: {im.width} x {im.height}, {(out / f"{name}.webp").stat().st_size // 1024} KB')
