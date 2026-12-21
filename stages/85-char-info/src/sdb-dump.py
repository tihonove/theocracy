#!/usr/bin/env python3
"""Строки english.sdb по ключам/регулярке (формат — stages/2-resources/out/loaders/src/formats/sdb.ts: XOR 0x2A).

    python3 -I sdb-dump.py 'регулярка ключа' [...]
Печатает «ключ<TAB>флаги<TAB>текст (repr)». Текст не кладём в git — печать в консоль для разбора.
"""
import re, struct, sys
from pathlib import Path

SDB = Path.home() / 'workspace/theocracy/work/0-oracle/install/data/locale/english.sdb'


def entries():
    d = SDB.read_bytes()
    n, = struct.unpack_from('<I', d, 0)
    p = 4
    for _ in range(n):
        kl = d[p]; p += 1
        key = bytes(b ^ 0x2A for b in d[p:p + kl]).decode('latin1'); p += kl
        fl = d[p]; p += 1
        tl, = struct.unpack_from('<I', d, p); p += 4
        txt = bytes(b ^ 0x2A for b in d[p:p + tl]).decode('latin1'); p += tl
        yield key, fl, txt


if __name__ == '__main__':
    pats = [re.compile(a) for a in sys.argv[1:]]
    for k, f, t in entries():
        if any(p.search(k) for p in pats):
            print(f'{k}\t{f}\t{t!r}')
