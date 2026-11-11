"""Распаковать ISO 9660 в папку без монтирования и без сторонних библиотек.
Использование: python3 iso_extract.py THEOCRACY_DISC2.iso disc2

Берёт имена из Joliet (как при монтировании), если он есть, иначе ISO 9660 (без ';1').
Каталоги читаются по записям: длина записи (1 байт), LBA экстента @2, размер @10, флаги @25,
длина имени @32, имя @33. Записи не пересекают границу сектора (0 = добивка до конца сектора).
"""
import os, struct, sys

SEC = 2048
src, out = sys.argv[1], sys.argv[2]
f = open(src, 'rb')


def read(lba, n):
    f.seek(lba * SEC)
    return f.read(n)


pvd = svd = None
for i in range(16, 64):
    d = read(i, SEC)
    if d[1:6] != b'CD001':
        break
    if d[0] == 1 and pvd is None:
        pvd = d
    elif d[0] == 2 and d[88:91] in (b'%/@', b'%/C', b'%/E'):
        svd = d
    elif d[0] == 255:
        break
vd, joliet = (svd, True) if svd else (pvd, False)
if vd is None:
    sys.exit('нет дескриптора тома ISO 9660')


def records(lba, size):
    data = read(lba, size)
    pos = 0
    while pos < size:
        n = data[pos]
        if n == 0:
            pos = (pos // SEC + 1) * SEC
            continue
        r = data[pos:pos + n]
        ext, ln, flags, nl = struct.unpack_from('<I', r, 2)[0], struct.unpack_from('<I', r, 10)[0], r[25], r[32]
        raw = r[33:33 + nl]
        pos += n
        if raw in (b'\0', b'\1'):
            continue
        if flags & 0x80:
            sys.exit('многоэкстентные файлы не поддержаны')
        name = raw.decode('utf-16-be') if joliet else raw.decode('latin-1')
        yield name.split(';')[0].rstrip('.') if not flags & 2 else name, ext, ln, bool(flags & 2)


n = 0


def walk(lba, size, rel):
    global n
    for name, ext, ln, isdir in records(lba, size):
        dst = os.path.join(out, rel, name)
        if isdir:
            os.makedirs(dst, exist_ok=True)
            walk(ext, ln, os.path.join(rel, name))
        else:
            os.makedirs(os.path.dirname(dst), exist_ok=True)
            f.seek(ext * SEC)
            left = ln
            with open(dst, 'wb') as w:
                while left:
                    b = f.read(min(left, 1 << 20))
                    w.write(b)
                    left -= len(b)
            n += 1


root = vd[156:156 + 34]
os.makedirs(out, exist_ok=True)
walk(struct.unpack_from('<I', root, 2)[0], struct.unpack_from('<I', root, 10)[0], '')
print(f'{out}: {n} файлов ({"Joliet" if joliet else "ISO 9660"})')
