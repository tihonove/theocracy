"""Распаковать ISO 9660 в папку без монтирования (pycdlib).
Использование: uv run --with pycdlib python iso_extract.py THEOCRACY_DISC2.iso disc2
"""
import os, sys
import pycdlib

iso = pycdlib.PyCdlib()
iso.open(sys.argv[1])
out = sys.argv[2]
n = 0
# Joliet — «нормальные» имена (как при монтировании); без него — ISO 9660 (заглавные, с ;1)
key = 'joliet_path' if iso.has_joliet() else 'iso_path'
for dirpath, dirs, files in iso.walk(**{key: '/'}):
    for d in dirs:
        os.makedirs(os.path.join(out, dirpath.lstrip('/'), d), exist_ok=True)
    for f in files:
        name = f.split(';')[0]
        dst = os.path.join(out, dirpath.lstrip('/'), name)
        os.makedirs(os.path.dirname(dst), exist_ok=True)
        iso.get_file_from_iso(dst, **{key: f'{dirpath.rstrip("/")}/{f}'})
        n += 1
iso.close()
print(f'{out}: {n} файлов')
