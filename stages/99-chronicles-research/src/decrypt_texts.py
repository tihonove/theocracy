#!/usr/bin/env python3
"""Расшифровка текстов сценариев (RSA4096: XOR двумя ключами) в work/99-chronicles-research/texts/.
Расшифрованное в git не кладётся. Запуск: python3 -I decrypt_texts.py"""
import os, sys
SRC = os.path.expanduser('~/workspace/theocracy/raw/installed/data/scenario')
DST = os.path.expanduser('~/workspace/theocracy/work/99-chronicles-research/texts')
K1, K2 = b'theocracy sux', b'mutant technology'
def dec(b):
    if not b.startswith(b'RSA4096'): return b
    body = b[7:]
    return bytes(c ^ K1[i % 13] ^ K2[i % 17] for i, c in enumerate(body))
for root, _, files in os.walk(SRC):
    for f in files:
        if f.endswith(('.txt', '.man')) and ('english' in root or 'mancfg' in root or 'realm' in root):
            p = os.path.join(root, f); rel = os.path.relpath(p, SRC)
            out = os.path.join(DST, rel); os.makedirs(os.path.dirname(out), exist_ok=True)
            open(out, 'wb').write(dec(open(p, 'rb').read()))
            print(rel)
