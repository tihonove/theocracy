#!/usr/bin/env python3
"""П. 12: писатели трубы DAT_08645360 в readable (функция, адрес, число записей, коды сообщений). Запуск из каталога readable/theocracy.real."""
import re,glob,sys
files=glob.glob('*.c')+glob.glob('_other/*.c')
for f in sorted(files):
    t=open(f,errors='replace').read()
    for part in re.split(r'\n// =+\n',t):
        if 'DAT_08645360 + DAT_0864536c' not in part: continue
        m=re.search(r'// @ ([0-9a-f]{8})',part); first=part.strip().split('\n')[0]
        name=first[3:] if first.startswith('// ') else '?'
        codes=re.findall(r'\*\(undefined1 \*\)\((?:\(int\))?\w+ \+ (?:1|2)\) = (0x[0-9a-f]+|\d+);',part)
        codes+=re.findall(r'\*\(char \*\)\((?:\(int\))?\w+ \+ (?:1|2)\) = (0x[0-9a-f]+|\d+);',part)
        n=part.count('DAT_08645360 + DAT_0864536c')
        print(f, name, m.group(1) if m else '', 'writes',n, 'codes', sorted(set(codes)))
