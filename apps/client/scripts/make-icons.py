"""
Makes every icon the app needs from the Gurik logo (assets/logo-source.png, a square picture).

Run from apps/client after changing the logo:  python3 scripts/make-icons.py   (needs Pillow)

- assets/icon.png: the app icon for iOS and the stores (1024, full bleed: the phone rounds it).
- assets/android-icon-*.png: Android's adaptive icon. The logo is shrunk into the middle (Android
  crops a circle or a squircle out of it), feathered at its edge, over the logo's own red stone
  grown to fill the rest; and a one-colour shape of the cards and the G for themed icons.
- assets/splash-icon.png, assets/favicon.png and the web's public/ icons (home screen and
  browser tab; the maskable ones keep everything inside the safe circle).
- assets/logo.png: the logo with rounded corners, as the app shows it on its first page.
"""

from pathlib import Path

from PIL import Image, ImageChops, ImageDraw, ImageFilter

HERE = Path(__file__).resolve().parent.parent
SOURCE = Image.open(HERE / 'assets' / 'logo-source.png').convert('RGB')


def square(size: int) -> Image.Image:
    return SOURCE.resize((size, size), Image.LANCZOS)


def rounded(size: int, radius: float = 0.225) -> Image.Image:
    """The logo with rounded corners and transparency around them (drawn at 4x, then shrunk)."""
    big = size * 4
    mask = Image.new('L', (big, big), 0)
    ImageDraw.Draw(mask).rounded_rectangle((0, 0, big - 1, big - 1), radius=int(big * radius), fill=255)
    out = square(big).convert('RGBA')
    out.putalpha(mask)
    return out.resize((size, size), Image.LANCZOS)


def inset(size: int, scale: float) -> Image.Image:
    """The logo shrunk to `scale` in the middle, its edge feathered into the red stone around it."""
    inner = int(size * scale)
    fg = square(inner).convert('RGBA')
    mask = Image.new('L', (inner, inner), 0)
    pad = int(inner * 0.04)
    ImageDraw.Draw(mask).ellipse((pad, pad, inner - pad, inner - pad), fill=255)
    mask = mask.filter(ImageFilter.GaussianBlur(inner * 0.03))
    # keep the corners of the square too, softly, so the cards' corners are never cut
    box = Image.new('L', (inner, inner), 0)
    ImageDraw.Draw(box).rounded_rectangle((pad, pad, inner - pad, inner - pad), radius=int(inner * 0.2), fill=255)
    mask = ImageChops.lighter(mask, box.filter(ImageFilter.GaussianBlur(inner * 0.04)))
    fg.putalpha(mask)
    return fg


def background(size: int) -> Image.Image:
    """The logo's red stone, grown so its middle (the cards and the G) falls outside the picture."""
    w = SOURCE.width
    corner = SOURCE.crop((0, int(w * 0.8), int(w * 0.2), w))  # bottom-left corner: only stone
    return corner.resize((size, size), Image.LANCZOS)


def themed(size: int, scale: float) -> Image.Image:
    """White where the logo is light (cards and the stone G), transparent elsewhere."""
    rgb = square(size)
    r, g, b = rgb.split()
    light = ImageChops.darker(ImageChops.darker(r, g), b).point(lambda v: 255 if v > 110 else 0)
    # close the stone's grain and cracks into one clean shape
    light = light.filter(ImageFilter.MaxFilter(7)).filter(ImageFilter.MinFilter(7)).filter(ImageFilter.MedianFilter(9))
    inner = int(size * scale)
    shape = light.resize((inner, inner), Image.LANCZOS)
    out = Image.new('RGBA', (size, size), (0, 0, 0, 0))
    white = Image.new('RGBA', (inner, inner), (255, 255, 255, 255))
    white.putalpha(shape)
    out.paste(white, ((size - inner) // 2, (size - inner) // 2), white)
    return out


def composed(size: int, scale: float) -> Image.Image:
    out = background(size).convert('RGBA')
    fg = inset(size, scale)
    off = (size - fg.width) // 2
    out.alpha_composite(fg, (off, off))
    return out.convert('RGB')


def save(img: Image.Image, path: str) -> None:
    img.save(HERE / path, optimize=True)
    print(path, img.size)


save(square(1024), 'assets/icon.png')
save(rounded(1024), 'assets/splash-icon.png')
save(rounded(288), 'assets/logo.png')  # shown at up to 96 points, so 3x
save(rounded(48), 'assets/favicon.png')
# Android: 1024 canvas; the visible part is the middle two thirds, so the logo takes 62% of it.
fg = Image.new('RGBA', (1024, 1024), (0, 0, 0, 0))
logo = inset(1024, 0.62)
fg.alpha_composite(logo, ((1024 - logo.width) // 2, (1024 - logo.width) // 2))
save(fg, 'assets/android-icon-foreground.png')
save(background(1024), 'assets/android-icon-background.png')
save(themed(1024, 0.62), 'assets/android-icon-monochrome.png')
# Web: home-screen icons ("any" full bleed, "maskable" inside the safe circle) and Apple's.
save(square(192), 'public/icon-192.png')
save(square(512), 'public/icon-512.png')
save(composed(192, 0.78), 'public/icon-maskable-192.png')
save(composed(512, 0.78), 'public/icon-maskable-512.png')
save(square(180), 'public/apple-touch-icon.png')
