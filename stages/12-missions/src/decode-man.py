#!/usr/bin/env python3
"""Расшифровка data/mission/mancfg/misiNNN.man (formulas.md §2.0): 7 байт «RSA4096», дальше XOR двумя ключами по позиции.

    python3 -I decode-man.py <файл.man> [...]
"""
import sys

K1 = b"theocracy sux"
K2 = b"mutant technology"

for f in sys.argv[1:]:
    d = open(f, 'rb').read()[7:]
    print("=====", f)
    sys.stdout.write(bytes(c ^ K1[i % len(K1)] ^ K2[i % len(K2)] for i, c in enumerate(d)).decode('latin1'))
    print()
