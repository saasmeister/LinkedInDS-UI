"""Kapsels, baarden en halzen uit de foto's: dekking plus helderheid, zodat het spel er elke haarkleur aan kan geven."""
import numpy as np
from PIL import Image
from huid import *

def kale_huid(tex, basis, halzen):
    """voorbeeldhuid zonder haar: hoofd van basis, en een hals die ook in een diepe V-hals doorloopt"""
    B = lin(lees(f'{tex}/{basis}.head_color.webp')); w = 1 - np.clip(maximum_filter((B.max(2) < .0008).astype('f4'), 13), 0, 1); B = vul(B, w); t = ((np.arange(W) + .5) / W)[:, None]; vak = veelhoek([[(0, .44), (1, .44), (1, .57), (.82, .59), (.70, .63), (.605, .80), (.50, .86), (.395, .80), (.30, .63), (.18, .59), (0, .57)]], W, 6); F = V = laag = None
    for n in halzen:                                                                      # fijne structuur van wie daar huid heeft; het verloop komt van de eerste
        C = lin(lees(f'{tex}/{n}.head_color.webp')); v = (1 - maximum_filter((C.max(2) < .0008).astype('f4'), 41)) * (vak > .5); C = vul(C, v); L = np.stack([gaussian_filter(C[..., i], 34) for i in range(3)], -1); f = np.clip(C / np.maximum(L, 1e-4), .4, 2); v = gaussian_filter(minimum_filter(v, 25), 9)
        if F is None: F, V, laag = f, v, L
        else: F = F * V[..., None] + f * (1 - V[..., None]); V = np.maximum(V, v)
    m = (np.abs((np.arange(W) + .5) / W - .5) < .16)[None] & (t > .50) & (t < .57); K = laag * F; K = K / np.median(K[m], 0) * np.median(B[m], 0); f = stap(.47, .53, t)[..., None]; r = np.stack([gaussian_filter(K[..., i], 60) / np.maximum(gaussian_filter(B[..., i], 60), 1e-4) for i in range(3)], -1); g = stap(.50, .62, t)[..., None]; return (B * (1 - f) + K / (r * (1 - g) + g) * f).astype('f4')

def helder(C, a, H, S0=None, sig=.36):
    """helderheid van het haar los van de kleur: 1 = gemiddeld. Bij dunne plukken telt de omgeving mee"""
    k = np.array([.2126, .7152, .0722], 'f4'); l, lh = C @ k, H @ k
    if S0 is not None: l = np.clip((l - (1 - a) * (S0 @ k)) / np.maximum(a, .05), .15 * lh, 3 * lh)          # de huid die er doorheen schijnt eraf
    w = stap(.25, .65, a); l = np.maximum(l * w + lh * (1 - w), 1e-4); g = a > .9; q = np.log(l[g]) if g.sum() > 500 else np.log(l[a > .3]); mu, sd = q.mean(), q.std(); return np.exp((np.log(l) - mu) * np.clip(sig / max(sd, .05), .55, 1.25)), float(np.exp(mu)), float(sd)

def bewaar(f, L, a, n, q=80):
    """grijs met doorzichtigheid; helderheid als wortel, 1 op .5"""
    v = (np.sqrt(np.clip(L / 4, 0, 1)) * 255 + .5).astype('u1'); b = (np.clip(a, 0, 1) * 255 + .5).astype('u1'); h = round(n * v.shape[0] / v.shape[1]); kl = lambda x: x if x.shape[1] == n else np.asarray(Image.fromarray(x).resize((n, h), Image.LANCZOS)); v, b = kl(v), kl(b); im = Image.fromarray(np.dstack([v, v, v, b])); im.save(f, quality=q, method=5, exact=True, alpha_quality=88)

def rgb(f, C, n, q=84, a=None):
    x = (np.clip(srgb(C), 0, 1) * 255 + .5).astype('u1'); im = Image.fromarray(x if a is None else np.dstack([x, (np.clip(a, 0, 1) * 255 + .5).astype('u1')])); im = im if im.width == n else im.resize((n, round(n * im.height / im.width)), Image.LANCZOS); im.save(f, quality=q, method=5, **(dict(exact=True, alpha_quality=90) if a is not None else {}))
