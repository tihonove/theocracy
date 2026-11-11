"""Сырой образ CD (.mdf, сектора 2352 байта) -> ISO (2048) из дорожки данных Mode 1.
Использование: python3 mdf2iso.py THEOCRACY_DISC2.mdf THEOCRACY_DISC2.iso
Дорожка данных — подряд идущие сектора с синхрозаголовком; на первом секторе без него (начало аудио) — стоп.
"""
import sys

SYNC = b'\x00' + b'\xff' * 10 + b'\x00'
n = 0
with open(sys.argv[1], 'rb') as src, open(sys.argv[2], 'wb') as dst:
    while True:
        s = src.read(2352)
        if len(s) < 2352 or s[:12] != SYNC or s[15] != 1:
            break
        dst.write(s[16:16 + 2048])
        n += 1
print(f'{sys.argv[2]}: {n} секторов данных')
