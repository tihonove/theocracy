"""Эталонные кадры. Сами PNG — в work/0-oracle/ref/ (не в git), в git — out/refs.sha256:
«<sha256 пикселей RGB888> <имя> [x0,y0,x1,y1]». Сверка кадра по хешу не требует PNG (работает с чистого места).
  refs.py save <кадр.png> <имя> [x0,y0,x1,y1] — сделать кадр эталоном (копия в work/0-oracle/ref/, хеш в
                                  out/refs.sha256); с областью — сверяется только она (x1,y1 не включая)
  refs.py list                    — эталоны и есть ли их PNG, совпадает ли PNG с хешем"""
import hashlib, os, shutil, sys
sys.path.insert(0, os.path.dirname(os.path.realpath(__file__)))
import x11  # noqa: E402
from common import OUT, WORK  # noqa: E402
from run import crop, load_refs  # noqa: E402

REFS = os.path.join(OUT, 'refs.sha256')
a = sys.argv[1:]
if a[:1] == ['save'] and len(a) in (3, 4):
    src, name = a[1], a[2]
    reg = tuple(int(v) for v in a[3].split(',')) if len(a) == 4 else None
    w, h, rgb = x11.read_png(src)
    os.makedirs(os.path.join(WORK, 'ref'), exist_ok=True)
    shutil.copy(src, os.path.join(WORK, 'ref', name + '.png'))
    refs = load_refs()
    refs[name] = (hashlib.sha256(crop(rgb, w, reg)).hexdigest(), reg)
    with open(REFS, 'w', encoding='utf-8') as f:
        f.write('# sha256 пикселей кадра (RGB888, построчно, без заголовка PNG), имя эталона и, если есть, область\n'
                '# x0,y0,x1,y1 (хеш и сравнение — только по ней); PNG — work/0-oracle/ref/<имя>.png\n')
        for n in sorted(refs):
            hh, rg = refs[n]
            f.write(f'{hh} {n}' + (' ' + ','.join(map(str, rg)) if rg else '') + '\n')
    print(f'{name}: {refs[name][0]} ({w}x{h}, область {reg or "весь кадр"})')
elif a == ['list']:
    for n, (hh, rg) in sorted(load_refs().items()):
        p = os.path.join(WORK, 'ref', n + '.png')
        if os.path.exists(p):
            w, _, px = x11.read_png(p)
            st = 'PNG совпадает' if hashlib.sha256(crop(px, w, rg)).hexdigest() == hh else 'PNG НЕ совпадает'
        else:
            st = 'нет PNG'
        print(f'{n}\t{hh[:16]}…\t{",".join(map(str, rg)) if rg else "весь кадр"}\t{st}')
else:
    sys.exit(__doc__)
