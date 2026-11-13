#!/usr/bin/env python3
"""Чтение чисел с кадров эталона по глифам шрифтов игры (.mft), только стандартная библиотека.

Шрифт MVOS (.mft, формат — 2-resources/out/formats.md): "MVOSFONT", u32 версия, 256 × (u32 смещение, u16 ширина,
u16 высота) с 0x0C, пиксели с 0x80C (байт — индекс палитры, 0 прозрачный), затем палитры (v2: u32 N + N×768).
Игра рисует в RGB565 (отбрасывая младшие биты), кадр эталона — RGB888 с расширением ⌊v·255/31⌋ / ⌊v·255/63⌋.
Поэтому глиф ищется ТОЧНО: каждый непрозрачный пиксель глифа = цвет палитры, приведённый к 565 и обратно.
Распознанное число = цепочка цифр одного шрифта и палитры вплотную (шаг = ширина глифа), на одной строке.
Неизвестный глиф не угадывается: числа просто не будет (проверка тогда FAIL).
"""
import os
import struct
import sys
import zlib

ROOT = '/home/vscode/workspace/theocracy'
FONTS = os.path.join(ROOT, 'work', '0-oracle', 'chroot', 'usr', 'games', 'theocracy_base', 'data', 'fonts')


def read_png(path):
    d = open(path, 'rb').read()
    p, idat, w = 8, b'', None
    while p < len(d):
        n, t = struct.unpack('>I4s', d[p:p + 8])
        if t == b'IHDR':
            w, h, bd, ct = struct.unpack('>IIBB', d[p + 8:p + 18])
            assert bd == 8 and ct in (2, 6), (bd, ct)
            bpp = 3 if ct == 2 else 4
        elif t == b'IDAT':
            idat += d[p + 8:p + 8 + n]
        p += 12 + n
    raw = zlib.decompress(idat)
    stride = w * bpp
    out = bytearray(h * stride)
    prev = bytearray(stride)
    for y in range(h):
        f = raw[y * (stride + 1)]
        line = bytearray(raw[y * (stride + 1) + 1:(y + 1) * (stride + 1)])
        if f == 1:
            for i in range(bpp, stride):
                line[i] = (line[i] + line[i - bpp]) & 255
        elif f == 2:
            for i in range(stride):
                line[i] = (line[i] + prev[i]) & 255
        elif f == 3:
            for i in range(stride):
                a = line[i - bpp] if i >= bpp else 0
                line[i] = (line[i] + ((a + prev[i]) >> 1)) & 255
        elif f == 4:
            for i in range(stride):
                a = line[i - bpp] if i >= bpp else 0
                b = prev[i]
                c = prev[i - bpp] if i >= bpp else 0
                pa, pb, pc = abs(b - c), abs(a - c), abs(a + b - 2 * c)
                pr = a if pa <= pb and pa <= pc else (b if pb <= pc else c)
                line[i] = (line[i] + pr) & 255
        out[y * stride:(y + 1) * stride] = line
        prev = line
    # кадр как список строк кортежей RGB
    img = [[tuple(out[y * stride + x * bpp:y * stride + x * bpp + 3]) for x in range(w)] for y in range(h)]
    return img


def c565(r, g, b):
    r5, g6, b5 = r >> 3, g >> 2, b >> 3
    return (r5 * 255 // 31, g6 * 255 // 63, b5 * 255 // 31)


def load_font(name):
    d = open(os.path.join(FONTS, name), 'rb').read()
    assert d[:8] == b'MVOSFONT'
    ver = struct.unpack('<I', d[8:12])[0]
    ent = [struct.unpack('<IHH', d[0x0c + 8 * c:0x14 + 8 * c]) for c in range(256)]
    end = max((o + w * h for o, w, h in ent if w and h), default=0)
    p = 0x80c + end
    n = 1
    if ver == 2:
        n = struct.unpack('<I', d[p:p + 4])[0]
        p += 4
    pals = [d[p + 768 * i:p + 768 * (i + 1)] for i in range(n)]
    glyphs = {}
    for c in range(256):
        o, w, h = ent[c]
        if w and h:
            glyphs[chr(c)] = (w, h, d[0x80c + o:0x80c + o + w * h])
    return glyphs, pals


_cache = {}
GAP = 2
# все числа панелей Prophecy, что мы читаем, — шрифт small_black.mft (проверено перебором всех 9 шрифтов на кадрах);
# USE_FONTS = None — искать всеми шрифтами (медленнее)
USE_FONTS = {'small_black.mft'}
PITCH = 7   # цифры панелей стоят с шагом 7 (моноширинно), узкие («1») — с пустым местом


def templates(chars='0123456789/()-'):
    """[(шрифт, палитра, символ, ширина, высота, [(dx,dy,rgb)…])] — только глифы с непрозрачными пикселями."""
    if chars in _cache:
        return _cache[chars]
    out = []
    for fn in sorted(os.listdir(FONTS)):
        if not fn.endswith('.mft') or (USE_FONTS and fn not in USE_FONTS):
            continue
        glyphs, pals = load_font(fn)
        for pi, pal in enumerate(pals):
            for ch in chars:
                if ch not in glyphs:
                    continue
                w, h, px = glyphs[ch]
                pts = [(i % w, i // w, c565(pal[3 * c], pal[3 * c + 1], pal[3 * c + 2]))
                       for i, c in enumerate(px) if c]
                if pts:
                    out.append((fn, pi, ch, w, h, pts))
    _cache[chars] = out
    return out


def find_glyphs(img, box, chars='0123456789'):
    """Все точные попадания глифов в прямоугольнике box=(x0,y0,x1,y1): [(x,y,шрифт,палитра,символ,ширина)]."""
    x0, y0, x1, y1 = box
    H, W = len(img), len(img[0])
    hits = []
    for fn, pi, ch, w, h, pts in templates(chars):
        ax, ay, ac = pts[0]
        for y in range(max(0, y0 - ay), min(H - h, y1)):
            row = img[y + ay]
            for x in range(max(0, x0 - ax), min(W - w, x1)):
                if row[x + ax] != ac:
                    continue
                if all(img[y + dy][x + dx] == c for dx, dy, c in pts):
                    hits.append((x, y, fn, pi, ch, w))
    return hits


def read_numbers(img, box, chars='0123456789'):
    """Числа в прямоугольнике: [(x, y, текст, шрифт)] — цепочки глифов одного шрифта/палитры вплотную на одной строке.
    Из попаданий с одинаковым (x,y) берётся глиф с большим числом пикселей (у «8» внутри есть «3» и т. п.)."""
    hits = find_glyphs(img, box, chars)
    sizes = {(fn, pi, ch): len(pts) for fn, pi, ch, w, h, pts in templates(chars)}
    best = {}
    for x, y, fn, pi, ch, w in hits:
        k = (x, y, fn, pi)
        if k not in best or sizes[(fn, pi, ch)] > sizes[(fn, pi, best[k][0])]:
            best[k] = (ch, w)
    # глиф, целиком накрытый большим глифом того же шрифта, — выбросить
    items = sorted(best.items(), key=lambda kv: (kv[0][2], kv[0][3], kv[0][1], kv[0][0]))
    used, nums = set(), []
    for (x, y, fn, pi), (ch, w) in items:
        if (x, y, fn, pi) in used:
            continue
        s, px, cx = ch, x, x + w
        used.add((x, y, fn, pi))
        while True:   # следующий глиф: не раньше конца текущего и не дальше шага PITCH (+GAP)
            nx = next((x2 for x2 in range(cx, px + PITCH + GAP + 1) if (x2, y, fn, pi) in best), None)
            if nx is None:
                break
            c2, w2 = best[(nx, y, fn, pi)]
            used.add((nx, y, fn, pi))
            s += c2
            px, cx = nx, nx + w2
        nums.append((x, y, s, f'{fn}:{pi}'))
    # убрать цепочки, начинающиеся внутри другой цепочки того же шрифта
    nums.sort()
    return nums


if __name__ == '__main__':
    img = read_png(sys.argv[1])
    box = tuple(map(int, sys.argv[2].split(','))) if len(sys.argv) > 2 else (0, 0, len(img[0]), len(img))
    for n in read_numbers(img, box):
        print(*n)
