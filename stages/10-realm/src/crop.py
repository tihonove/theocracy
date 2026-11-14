#!/usr/bin/env python3
"""Склейка вырезок кадров: python3 -I crop.py out.png x0,y0,x1,y1 a.png b.png … (вертикально)."""
import struct, sys, zlib
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
from ocr import read_png


def write_png(path, rows):
    h, w = len(rows), len(rows[0])
    raw = b''.join(b'\0' + bytes(c for px in r for c in px) for r in rows)
    def chunk(t, d): return struct.pack('>I', len(d)) + t + d + struct.pack('>I', zlib.crc32(t + d) & 0xffffffff)
    Path(path).write_bytes(b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', w, h, 8, 2, 0, 0, 0)) +
                          chunk(b'IDAT', zlib.compress(raw)) + chunk(b'IEND', b''))


if __name__ == '__main__':
    out, box, *files = sys.argv[1:]
    x0, y0, x1, y1 = map(int, box.split(','))
    rows = []
    for f in files:
        img = read_png(f)
        rows += [r[x0:x1] for r in img[y0:y1]] + [[(255, 0, 0)] * (x1 - x0)]
    write_png(out, rows)
