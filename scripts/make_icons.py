"""Tạo icon ứng dụng + ảnh chia sẻ (Zalo/Messenger/Facebook): python3 scripts/make_icons.py"""
import os
from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'public', 'icons')
G1, G2 = (5, 150, 105), (11, 61, 46)


def bez(p0, p1, p2, p3, n=40):
    return [tuple(((1 - t) ** 3) * a + 3 * ((1 - t) ** 2) * t * b + 3 * (1 - t) * t * t * c + t ** 3 * d
                  for a, b, c, d in zip(p0, p1, p2, p3)) for t in [k / n for k in range(n + 1)]]


def gradient(w, h):
    im = Image.new('RGB', (w, h))
    px = im.load()
    for y in range(h):
        for x in range(w):
            t = (x / w + y / h) / 2
            px[x, y] = tuple(int(G1[i] + (G2[i] - G1[i]) * t) for i in range(3))
    return im


def leaf(d, ox, oy, s, width):
    # icon "leaf" của giao diện (hệ toạ độ 24×24): M5 19C5 10 11 5 20 4c-1 9-6 15-15 15z ; M5 19l8-8
    P = lambda x, y: (ox + x * s, oy + y * s)
    pts = bez(P(5, 19), P(5, 10), P(11, 5), P(20, 4)) + bez(P(20, 4), P(19, 13), P(14, 19), P(5, 19))
    d.line(pts, fill='white', width=width, joint='curve')
    d.line([P(5, 19), P(13, 11)], fill='white', width=width)
    for c in (P(5, 19), P(13, 11), P(20, 4)):
        d.ellipse([c[0] - width / 2, c[1] - width / 2, c[0] + width / 2, c[1] + width / 2], fill='white')


def icon(size, maskable=False):
    big = size * 4
    im = gradient(big, big)
    mask = Image.new('L', (big, big), 0)
    ImageDraw.Draw(mask).rounded_rectangle([0, 0, big - 1, big - 1], radius=0 if maskable else big * 0.22, fill=255)
    d = ImageDraw.Draw(im)
    pad = big * (0.26 if maskable else 0.2)
    s = (big - 2 * pad) / 24
    leaf(d, pad, pad - s * 0.5, s, int(big * 0.06))
    out = Image.new('RGBA', (big, big), (0, 0, 0, 0))
    out.paste(im, (0, 0), mask)
    return out.resize((size, size), Image.LANCZOS)


def og():
    W, H = 1200, 630
    im = gradient(W, H)
    d = ImageDraw.Draw(im)
    ic = icon(220)
    im.paste(ic, (90, (H - 220) // 2), ic)
    fb = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', 84)
    fr = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', 42)
    d.text((360, 205), 'Trợ lý giáo viên', font=fb, fill='white')
    d.text((364, 320), 'THPT Số 1 Tư Nghĩa', font=fr, fill=(209, 250, 229))
    d.text((364, 380), 'Soạn KHBD · Thi thử · Chấm phiếu · Bảng giảng', font=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', 30), fill=(167, 243, 208))
    im.save(os.path.join(OUT, 'og-image.png'), optimize=True)


os.makedirs(OUT, exist_ok=True)
icon(192).save(os.path.join(OUT, 'icon-192.png'))
icon(512).save(os.path.join(OUT, 'icon-512.png'))
icon(512, maskable=True).save(os.path.join(OUT, 'icon-maskable-512.png'))
icon(180, maskable=True).convert('RGB').save(os.path.join(OUT, 'apple-touch-icon.png'))
og()
print('ok')
