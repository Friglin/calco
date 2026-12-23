"""Genera samples/braccio.jpg: avambraccio sintetico (nessuna persona reale)."""
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
rng = np.random.default_rng(7)
W, H = 1500, 2000

def G(a, s):
    lo, hi = a.min(), a.max()
    im = Image.fromarray(((a - lo) / (hi - lo + 1e-9) * 255).astype('uint8')).filter(ImageFilter.GaussianBlur(s))
    return np.asarray(im, float) / 255 * (hi - lo) + lo

def noise(cell, seed):
    r = np.random.default_rng(seed)
    g = (r.random((int(H / cell) + 3, int(W / cell) + 3)) * 255).astype('uint8')
    a = np.asarray(Image.fromarray(g).resize((W, H), Image.BICUBIC), float) / 255
    return (a - a.mean()) / a.std()

y, x = np.mgrid[0:H, 0:W].astype(float)
t = y / H                                   # 0 gomito, 1 polso
c = 700 + 130 * t + 26 * np.sin(t * 3.1)    # asse del braccio
rl = 455 - 215 * t**1.25 + 34 * np.exp(-((t - .22) / .2)**2)
rr = 435 - 190 * t**1.5 + 26 * np.exp(-((t - .3) / .22)**2)
d = x - c; r = np.where(d < 0, rl, rr); s = d / r
inside = np.abs(s) < 1
z = np.sqrt(np.clip(1 - s**2, 0, 1)) * (rl + rr) / 2
# tendini, muscolo e vene
z += 9 * np.exp(-((s + .12) / .07)**2) * np.clip((t - .55) * 3, 0, 1) + 8 * np.exp(-((s - .16) / .07)**2) * np.clip((t - .6) * 3, 0, 1)
z -= 16 * np.exp(-((s - .12 + .3 * (t - .3)) / .16)**2) * np.exp(-((t - .2) / .28)**2)
vein = Image.new('L', (W, H), 0); dr = ImageDraw.Draw(vein)
for pts in ([(-.38, .0), (-.33, .25), (-.2, .45), (-.27, .7), (-.2, 1)], [(.42, .1), (.3, .33), (.33, .55), (.2, .8), (.24, 1)], [(-.2, .45), (.05, .62), (.12, .8), (.05, 1)]):
    q = [np.interp(np.linspace(0, 1, 60), [p[1] for p in pts], [p[0] for p in pts]), np.linspace(0, 1, 60)]
    L = [(np.interp(b, t[:, 0], c[:, 0]) + a * np.interp(b, t[:, 0], rr[:, 0]), b * H) for a, b in zip(*q) if pts[0][1] <= b <= pts[-1][1]]
    dr.line(L, fill=255, width=13, joint='curve')
v = G(np.asarray(vein, float) / 255, 9)
z += 3.4 * v
micro = .20 * noise(5, 1) + .16 * noise(9, 2) + .3 * noise(38, 3)
zz = z + micro
gy, gx = np.gradient(zz); k = 1 / np.sqrt(gx**2 + gy**2 + 1); n = np.stack([-gx * k, -gy * k, k])
def light(v): v = np.array(v, float); return v / np.linalg.norm(v)
key, fill = light([-.62, -.35, .7]), light([.8, .1, .5])
wrap = lambda l, w: np.clip((np.tensordot(l, n, 1) + w) / (1 + w), 0, 1)
key_c, fill_c = np.array([1.0, .95, .88]), np.array([.55, .66, .78])
base = np.array([.56, .315, .205]) * (1 + .05 * noise(170, 4) + .025 * noise(28, 5) + .022 * noise(7, 6))[..., None]
base = base * np.array([1, 1, 1]) * (1 - v[..., None] * np.array([.17, .07, .03]))
base[..., 1:] *= (1 - .035 * np.clip(noise(90, 8), 0, 3))[..., None]
sh = np.stack([wrap(key, .30), wrap(key, .13), wrap(key, .07)], -1)
col = base * (sh * key_c * 1.12 + wrap(fill, .3)[..., None] * fill_c * .30 + .075)
hv = light(key + np.array([0, 0, 1])); sp = np.clip(np.tensordot(hv, n, 1), 0, 1)
col += (sp**38 * .055 + sp**9 * .02)[..., None] * key_c
fres = (1 - n[2]).clip(0, 1)**3; col += (fres * .05)[..., None] * fill_c
for _ in range(26):                          # nei e lentiggini
    a, b, q = rng.uniform(-.8, .8), rng.uniform(0, 1), rng.uniform(2, 5.5)
    cx = np.interp(b, t[:, 0], c[:, 0]) + a * np.interp(b, t[:, 0], rr[:, 0])
    col *= (1 - .42 * rng.uniform(.3, 1) * np.exp(-((x - cx)**2 + (y - b * H)**2) / (2 * q * q)))[..., None] * 1.0
hair = Image.new('L', (W, H), 0); dr = ImageDraw.Draw(hair)
for _ in range(1500):
    a = rng.choice([-1, 1]) * rng.beta(4, 1.6) * .97; b = rng.uniform(0, 1)
    px = np.interp(b, t[:, 0], c[:, 0]) + a * np.interp(b, t[:, 0], rl[:, 0] if a < 0 else rr[:, 0]); py = b * H
    l = rng.uniform(16, 44); an = np.pi / 2 + a * .9 + rng.normal(0, .25); cu = rng.normal(0, .5)
    dr.line([(px + l * u * np.cos(an + cu * u), py + l * u * np.sin(an + cu * u)) for u in np.linspace(0, 1, 7)], fill=int(rng.uniform(50, 150)), width=2)
col *= (1 - G(np.asarray(hair, float) / 255, .8) * .6)[..., None]
# parete e ombra portata
wall = np.array([.105, .15, .145]) * (1.25 - .55 * x / W - .25 * y / H + .02 * noise(240, 9) + .012 * noise(4, 10))[..., None]
shadow = G((np.abs((x - c - 120) / (rr + 40)) < 1).astype(float), 70)
wall *= (1 - .55 * shadow)[..., None]
a = G(inside.astype(float), 1.3)[..., None]
col = col * a + wall * (1 - a)
col = np.clip(col * 1.28, 0, None); col = col / (1 + .18 * col)
out = np.where(col <= .0031308, col * 12.92, 1.055 * np.clip(col, 1e-6, 1)**(1 / 2.4) - .055)
out += rng.normal(0, .0085, (H, W, 1)) + rng.normal(0, .004, (H, W, 3))
Image.fromarray((np.clip(out, 0, 1) * 255).astype('uint8')).save('samples/braccio.jpg', quality=90)
