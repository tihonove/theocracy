"""Мини-чтение PNG (8 бит RGB/RGBA, без чересстрочности) — стандартной библиотекой; для кадров эталона этапа 0."""
import struct, zlib


def read_png(path):
    d = open(path, 'rb').read()
    p, idat, w = 8, b'', 0
    while p < len(d):
        n, t = struct.unpack_from('>I4s', d, p)
        if t == b'IHDR':
            w, h, bd, ct = struct.unpack_from('>IIBB', d, p + 8)
            if bd != 8 or ct not in (2, 6):
                raise ValueError(f'{path}: PNG {bd} бит, тип {ct}')
            bpp = 3 if ct == 2 else 4
        elif t == b'IDAT':
            idat += d[p + 8:p + 8 + n]
        p += 12 + n
    raw = zlib.decompress(idat)
    stride = w * bpp
    rows, prev, q = [], bytearray(stride), 0
    for _ in range(h):
        f = raw[q]; q += 1
        cur = bytearray(raw[q:q + stride]); q += stride
        for i in range(stride):
            a = cur[i - bpp] if i >= bpp else 0
            b = prev[i]
            c = prev[i - bpp] if i >= bpp else 0
            if f == 1: cur[i] = (cur[i] + a) & 255
            elif f == 2: cur[i] = (cur[i] + b) & 255
            elif f == 3: cur[i] = (cur[i] + ((a + b) >> 1)) & 255
            elif f == 4:
                pa, pb, pc = abs(b - c), abs(a - c), abs(a + b - 2 * c)
                cur[i] = (cur[i] + (a if pa <= pb and pa <= pc else b if pb <= pc else c)) & 255
        rows.append(bytes(cur) if bpp == 3 else bytes(x for k in range(w) for x in cur[k * 4:k * 4 + 3]))
        prev = cur
    return w, h, rows


def px(img, x, y):
    r = img[2][y]
    return tuple(r[x * 3:x * 3 + 3])


def diff(a, b, rect=None, thr=24):
    """Доля пикселей, отличающихся больше чем на thr по каналу (как у этапа 0), в прямоугольнике (x0, y0, x1, y1) включительно."""
    x0, y0, x1, y1 = rect or (0, 0, a[0] - 1, a[1] - 1)
    n = bad = 0
    for y in range(y0, y1 + 1):
        ra, rb = a[2][y], b[2][y]
        for x in range(x0, x1 + 1):
            n += 1
            i = x * 3
            if abs(ra[i] - rb[i]) > thr or abs(ra[i + 1] - rb[i + 1]) > thr or abs(ra[i + 2] - rb[i + 2]) > thr:
                bad += 1
    return bad / n if n else 0.0


def diff_boxes(a, b, thr=24, cell=20):
    """Клетки cell×cell с отличиями → список прямоугольников (слитые по строкам клеток), для разбора глазами."""
    w, h = a[0], a[1]
    hot = set()
    for y in range(h):
        ra, rb = a[2][y], b[2][y]
        for x in range(w):
            i = x * 3
            if abs(ra[i] - rb[i]) > thr or abs(ra[i + 1] - rb[i + 1]) > thr or abs(ra[i + 2] - rb[i + 2]) > thr:
                hot.add((x // cell, y // cell))
    # слить соседние клетки в связные области
    out, seen = [], set()
    for c in sorted(hot):
        if c in seen:
            continue
        st, comp = [c], []
        seen.add(c)
        while st:
            u = st.pop(); comp.append(u)
            for dx in (-1, 0, 1):
                for dy in (-1, 0, 1):
                    v = (u[0] + dx, u[1] + dy)
                    if v in hot and v not in seen:
                        seen.add(v); st.append(v)
        xs = [p[0] for p in comp]; ys = [p[1] for p in comp]
        out.append((min(xs) * cell, min(ys) * cell, (max(xs) + 1) * cell - 1, (max(ys) + 1) * cell - 1))
    return out
