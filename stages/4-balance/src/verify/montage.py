#!/usr/bin/env python3
"""Отладка: склейка вырезок кадров в один PNG. montage.py out.png x0,y0,x1,y1 a.png b.png …"""
import struct, sys, zlib
sys.path.insert(0, __import__('os').path.dirname(__file__))
from ocr import read_png

def write_png(path, rows):
    h, w = len(rows), len(rows[0])
    raw = b''.join(b'\0' + bytes(c for px in r for c in px) for r in rows)
    def ch(t, d): return struct.pack('>I', len(d)) + t + d + struct.pack('>I', zlib.crc32(t + d) & 0xffffffff)
    open(path, 'wb').write(b'\x89PNG\r\n\x1a\n' + ch(b'IHDR', struct.pack('>IIBBBBB', w, h, 8, 2, 0, 0, 0))
                           + ch(b'IDAT', zlib.compress(raw)) + ch(b'IEND', b''))

if __name__ == '__main__':
    x0, y0, x1, y1 = map(int, sys.argv[2].split(','))
    imgs = [read_png(p) for p in sys.argv[3:]]
    rows = [sum(([(255, 0, 0)] * 2 + im[y][x0:x1] for im in imgs), []) for y in range(y0, y1)]
    write_png(sys.argv[1], rows)
