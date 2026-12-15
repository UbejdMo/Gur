"""Surfaces after the boards: Kosovo's navy with blue lightning, Albania's red lava, Obsidian's black
marble with gold veins, Royal's ivory marble with gold veins, Emerald's green marble, Inferno's
black stone with glowing lava cracks. Cracks are the edges of warped Voronoi cells."""
import numpy as np, cv2
from scipy.spatial import cKDTree
W = H = 640

def fbm(seed, octaves=5, base=3, persistence=0.55):
    rng = np.random.default_rng(seed)
    out = np.zeros((H, W), np.float32); amp = 1.0; tot = 0.0
    for o in range(octaves):
        n = base * 2 ** o
        g = rng.random((n + 3, n + 3)).astype(np.float32)
        big = cv2.resize(g, (W + W // n * 3, H + H // n * 3), interpolation=cv2.INTER_CUBIC)
        out += amp * big[:H, :W]; tot += amp; amp *= persistence
    out /= tot
    return (out - out.min()) / (out.max() - out.min())

def cracks(seed, cells, warp, width, jag=0.0):
    """Distance-to-edge of a warped Voronoi diagram (0 on a crack), and a per-cell random value."""
    rng = np.random.default_rng(seed)
    pts = rng.random((cells, 2)) * [W, H]
    # wrap the points around so the edges carry on at the borders
    tiles = np.concatenate([pts + [dx, dy] for dx in (-W, 0, W) for dy in (-H, 0, H)])
    y, x = np.mgrid[0:H, 0:W].astype(np.float32)
    wx = (fbm(seed + 1, 4, 2) - 0.5) * warp + (fbm(seed + 3, 3, 8) - 0.5) * warp * jag
    wy = (fbm(seed + 2, 4, 2) - 0.5) * warp + (fbm(seed + 4, 3, 8) - 0.5) * warp * jag
    q = np.stack([(x + wx).ravel(), (y + wy).ravel()], 1)
    d, i = cKDTree(tiles).query(q, k=2)
    e = (d[:, 1] - d[:, 0]).reshape(H, W) / 2
    cell = (i[:, 0] % cells).reshape(H, W)
    vals = rng.random(cells)[cell]
    return e, vals

def line(e, width):
    return np.exp(-(e / width) ** 2)

def C(hexs):
    h = hexs.lstrip('#'); return np.array([int(h[i:i + 2], 16) for i in (4, 2, 0)], np.float32)

def mix(a, b, t):
    return a * (1 - t[..., None]) + b * t[..., None]

def glow(m, r):
    return cv2.GaussianBlur(m, (0, 0), r)

def gappy(m, seed, keep=0.6):
    """Veins that fade in and out along their length."""
    f = fbm(seed, 3, 3)
    return m * np.clip((f - (1 - keep)) / 0.25, 0, 1)

def save(name, img):
    cv2.imwrite(f'/tmp/tex/{name}.jpg', np.clip(img, 0, 255).astype(np.uint8), [cv2.IMWRITE_JPEG_QUALITY, 86])

def royal():
    base = fbm(11, 5, 2)
    col = mix(C('#EFE3CF'), C('#FBF6EC'), base)
    clouds = fbm(12, 4, 3)
    col = mix(col, C('#D9CBB4'), np.clip((clouds - 0.6) * 1.6, 0, 0.45))
    e, _ = cracks(13, 18, 140, 0, jag=0.35)
    v = gappy(line(e, 1.6), 14, 0.75)
    e2, _ = cracks(15, 60, 90, 0, jag=0.5)
    v2 = gappy(line(e2, 0.9), 16, 0.45) * 0.7
    vv = np.clip(v + v2, 0, 1)
    col = mix(col, C('#E3C88E'), np.clip(glow(vv, 2.5) * 0.5, 0, 0.3))
    col = mix(col, C('#C08A2E'), vv)
    save('royal', col)

def emerald():
    base = fbm(21, 5, 2)
    col = mix(C('#04291A'), C('#0C5434'), base)
    clouds = fbm(22, 4, 3)
    col = mix(col, C('#13704A'), np.clip((clouds - 0.55) * 1.4, 0, 0.5))
    e, _ = cracks(23, 14, 170, 0, jag=0.4)
    v = gappy(line(e, 1.8), 24, 0.7)
    e2, _ = cracks(25, 40, 120, 0, jag=0.5)
    v2 = gappy(line(e2, 1.0), 26, 0.45) * 0.6
    vv = np.clip(v + v2, 0, 1)
    col = mix(col, C('#2FBF7A'), np.clip(glow(vv, 5) * 0.8, 0, 0.5))
    col = mix(col, C('#9CF2C4'), vv * 0.85)
    save('emerald', col)

def obsidian():
    base = fbm(31, 5, 2)
    col = mix(C('#07070A'), C('#1E1E22'), base)
    e, cell = cracks(33, 16, 130, 0, jag=0.35)
    col = col * (0.85 + 0.3 * cell[..., None])
    v = gappy(line(e, 1.5), 34, 0.7)
    e2, _ = cracks(35, 50, 90, 0, jag=0.5)
    v2 = gappy(line(e2, 0.9), 36, 0.4) * 0.7
    vv = np.clip(v + v2, 0, 1)
    col = mix(col, C('#8A6524'), np.clip(glow(vv, 3) * 0.7, 0, 0.4))
    col = mix(col, C('#E2B95A'), vv)
    save('obsidian', col)

def inferno():
    e, cell = cracks(41, 22, 60, 0, jag=0.8)
    base = fbm(42, 5, 3)
    stone = mix(C('#100E0D'), C('#2A2522'), base) * (0.7 + 0.5 * cell[..., None])
    # each stone a little lighter towards its middle
    shade = np.clip(e / 30, 0, 1)
    stone = stone * (0.75 + 0.35 * shade[..., None])
    core = line(e, 1.8)
    hot = gappy(core, 43, 0.8)
    col = stone
    col = col + C('#B83A06') * np.clip(glow(hot, 9) * 1.1, 0, 1)[..., None] * 0.55
    col = col + C('#FF7A1A') * np.clip(glow(hot, 3) * 1.4, 0, 1)[..., None] * 0.6
    col = mix(col, C('#FFD27A'), hot * 0.9)
    save('inferno', col)

def eagle():
    e, cell = cracks(51, 20, 70, 0, jag=0.8)
    base = fbm(52, 5, 3)
    col = mix(C('#150203'), C('#3C0607'), base) * (0.75 + 0.4 * cell[..., None])
    hot = gappy(line(e, 1.6), 53, 0.75)
    col = col + C('#B00008') * np.clip(glow(hot, 8) * 1.2, 0, 1)[..., None] * 0.6
    col = col + C('#FF2A1A') * np.clip(glow(hot, 2.5) * 1.3, 0, 1)[..., None] * 0.6
    col = mix(col, C('#FF8A6A'), hot * 0.6)
    save('eagle', col)

def kosovo():
    base = fbm(61, 5, 2)
    col = mix(C('#06123A'), C('#13307E'), base)
    clouds = fbm(62, 4, 3)
    col = mix(col, C('#1D46A8'), np.clip((clouds - 0.6) * 1.5, 0, 0.45))
    e, _ = cracks(63, 12, 200, 0, jag=1.0)
    bolt = gappy(line(e, 1.3), 64, 0.55)
    e2, _ = cracks(65, 30, 150, 0, jag=1.2)
    bolt2 = gappy(line(e2, 0.8), 66, 0.35) * 0.7
    b = np.clip(bolt + bolt2, 0, 1)
    col = col + C('#2F7BFF') * np.clip(glow(b, 6) * 1.3, 0, 1)[..., None] * 0.5
    col = mix(col, C('#BFE3FF'), b * 0.9)
    save('kosovo', col)

if __name__ == '__main__':
    for f in (royal, emerald, obsidian, inferno, eagle, kosovo):
        f()
