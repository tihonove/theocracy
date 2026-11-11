"""XWD (ZPixmap, 16/24/32 bpp) -> PNG. Использование: xwd2png.py in.xwd out.png"""
import sys, struct, zlib
d = open(sys.argv[1], 'rb').read()
h = struct.unpack('>25I', d[:100])
(hsize, ver, fmt, depth, w, ht, xoff, border, bunit, bitord, bpad, bpp, bpl,
 vclass, rmask, gmask, bmask, bprgb, cmapent, ncolors) = h[:20]
little = border == 0
# Игра пишет пиксели как RGB565, не глядя на маски визуала Xvfb (у woody-Xvfb они 0x3f/0x7c0/0xf800).
if depth == 16 and '--raw565' not in sys.argv: rmask, gmask, bmask = 0xf800, 0x07e0, 0x001f
pix = d[hsize + ncolors * 12:]
def sh(m): return (m & -m).bit_length() - 1
def w8(v, m): return (v & m) >> sh(m) << 8 >> bin(m).count('1') if m else 0
rows = []
for y in range(ht):
    row = bytearray(b'\0')
    line = pix[y * bpl:(y + 1) * bpl]
    for x in range(w):
        b = line[x * bpp // 8:(x + 1) * bpp // 8]
        v = int.from_bytes(b, 'little' if little else 'big')
        row += bytes((min(255, w8(v, rmask)), min(255, w8(v, gmask)), min(255, w8(v, bmask))))
    rows.append(bytes(row))
def chunk(t, c): return struct.pack('>I', len(c)) + t + c + struct.pack('>I', zlib.crc32(t + c))
open(sys.argv[2], 'wb').write(b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', w, ht, 8, 2, 0, 0, 0)) + chunk(b'IDAT', zlib.compress(b''.join(rows))) + chunk(b'IEND', b''))
print(sys.argv[2], w, ht, depth, bpp)
