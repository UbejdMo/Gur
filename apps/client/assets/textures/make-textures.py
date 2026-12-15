import numpy as np, cv2, sys

W = H = 640

def fbm(seed, octaves=6, base=3, persistence=0.55, w=W, h=H):
    rng = np.random.default_rng(seed)
    out = np.zeros((h, w), np.float32); amp = 1.0; tot = 0.0
    for o in range(octaves):
        n = base * 2 ** o
        g = rng.random((n + 3, n + 3)).astype(np.float32)
        big = cv2.resize(g, (w + w // n * 3, h + h // n * 3), interpolation=cv2.INTER_CUBIC)
        out += amp * big[:h, :w]; tot += amp; amp *= persistence
    out /= tot
    return (out - out.min()) / (out.max() - out.min())

def contour(f, k, sharp):
    """thin lines along the field's contours: marble veins"""
    return np.clip(1 - np.abs(np.sin(f * k * np.pi)), 0, 1) ** sharp

def lerp(a, b, t):
    t = t[..., None]
    return a * (1 - t) + b * t

def C(hexs):
    h = hexs.lstrip('#'); return np.array([int(h[i:i + 2], 16) for i in (4, 2, 0)], np.float32)  # BGR

def glow(mask, r):
    return cv2.GaussianBlur(mask, (0, 0), r)

def save(name, img):
    cv2.imwrite(f'/tmp/tex/{name}.jpg', np.clip(img, 0, 255).astype(np.uint8), [cv2.IMWRITE_JPEG_QUALITY, 84])

def flow_veins(seed, angle, freq, turb, sharp, w=W, h=H):
    """long flowing marble veins: lines of sin(direction + turbulence)"""
    y, x = np.mgrid[0:h, 0:w].astype(np.float32)
    d = (x * np.cos(angle) + y * np.sin(angle)) / w
    t = fbm(seed, octaves=4, base=2) * 0.75 + fbm(seed + 9, octaves=3, base=4) * 0.25
    v = np.abs(np.sin((d * freq + t * turb) * np.pi))
    return np.clip(1 - v, 0, 1) ** sharp

def marble(name, seed, base_dark, base_light, vein, vein2=None, glowr=0, vein_strength=0.9, vein2_strength=0.8, cloud=0.6, freq=3.2, turb=3.0, sharp=60, angle=0.7):
    f = fbm(seed, octaves=5, base=2); g = fbm(seed + 1, octaves=4, base=2)
    img = lerp(C(base_dark), C(base_light), np.clip(g * cloud + f * (1 - cloud), 0, 1) ** 1.2)
    mask = np.clip((fbm(seed + 3, octaves=3, base=2) - 0.25) * 2.2, 0, 1)
    v = flow_veins(seed + 4, angle, freq, turb, sharp) * mask
    v = cv2.GaussianBlur(v.astype(np.float32), (0, 0), 0.9)
    if glowr:
        img = lerp(img, C(vein), np.clip(glow(v, glowr) * 2.0, 0, 1) * 0.4)
    img = lerp(img, C(vein), np.clip(v * vein_strength * 1.4, 0, 1))
    if vein2:
        m2 = np.clip((fbm(seed + 6, octaves=3, base=2) - 0.3) * 3, 0, 1)
        v2 = flow_veins(seed + 7, angle + 0.5, freq * 1.7, turb * 1.4, sharp * 1.6) * m2
        v2 = cv2.GaussianBlur(v2.astype(np.float32), (0, 0), 0.7)
        img = lerp(img, C(vein2), np.clip(v2 * vein2_strength * 1.4, 0, 1))
    save(name, img)

marble('kosovo', 11, '#0A1A55', '#2156C4', '#A9C8FF', '#E2BE6A', glowr=4, vein_strength=0.5, vein2_strength=0.8)
marble('eagle', 21, '#040404', '#211B1B', '#FF2E1E', '#8A1010', glowr=6, vein_strength=0.95, vein2_strength=0.55)
marble('obsidian', 31, '#050505', '#1E1E1E', '#E2BE6A', None, glowr=3, vein_strength=0.7, sharp=110)
marble('royal', 41, '#E6D7B8', '#FFFCF4', '#C29438', '#D9B45A', glowr=3, cloud=0.8, vein_strength=0.9, vein2_strength=0.6, sharp=45)
marble('emerald', 51, '#022417', '#0F7048', '#6FE8AE', '#E2BE6A', glowr=4, vein_strength=0.45, vein2_strength=0.8)

# Inferno Onyx: black stone with a network of glowing lava cracks
f = fbm(61, base=3); r = 1 - np.abs(2 * fbm(62, base=4, octaves=5) - 1)
cracks = np.clip((r - 0.93) / 0.07, 0, 1) ** 1.2
stone = lerp(C('#070606'), C('#2C2523'), f ** 1.5)
hot = glow(cracks.astype(np.float32), 4)
img = lerp(stone, C('#9A2A08'), np.clip(hot * 2.2, 0, 1) * 0.75)
img = lerp(img, C('#FF6A12'), np.clip(cracks * 1.3, 0, 1))
img = lerp(img, C('#FFD580'), np.clip((cracks - 0.65) * 2.8, 0, 1))
save('inferno', img)
