"""Эталонные кадры. Сами PNG — в work/0-oracle/ref/ (не в git), в git — out/refs.sha256:
«<sha256 пикселей RGB888> <имя>». Сверка кадра по хешу не требует PNG (работает с чистого места).
  refs.py save <кадр.png> <имя>  — сделать кадр эталоном (копия в work/0-oracle/ref/, хеш в out/refs.sha256)
  refs.py list                    — эталоны и есть ли их PNG, совпадает ли PNG с хешем"""
import hashlib, os, shutil, sys
sys.path.insert(0, os.path.dirname(os.path.realpath(__file__)))
import x11  # noqa: E402
from common import OUT, WORK  # noqa: E402
from run import load_refs  # noqa: E402

REFS = os.path.join(OUT, 'refs.sha256')
a = sys.argv[1:]
if a[:1] == ['save'] and len(a) == 3:
    src, name = a[1], a[2]
    w, h, rgb = x11.read_png(src)
    os.makedirs(os.path.join(WORK, 'ref'), exist_ok=True)
    shutil.copy(src, os.path.join(WORK, 'ref', name + '.png'))
    refs = load_refs()
    refs[name] = hashlib.sha256(rgb).hexdigest()
    with open(REFS, 'w', encoding='utf-8') as f:
        f.write('# sha256 пикселей кадра (RGB888, построчно, без заголовка PNG) и имя эталона; PNG — work/0-oracle/ref/<имя>.png\n')
        for n in sorted(refs):
            f.write(f'{refs[n]} {n}\n')
    print(f'{name}: {refs[name]} ({w}x{h})')
elif a == ['list']:
    for n, hh in sorted(load_refs().items()):
        p = os.path.join(WORK, 'ref', n + '.png')
        st = 'нет PNG' if not os.path.exists(p) else \
            ('PNG совпадает' if hashlib.sha256(x11.read_png(p)[2]).hexdigest() == hh else 'PNG НЕ совпадает')
        print(f'{n}\t{hh[:16]}…\t{st}')
else:
    sys.exit(__doc__)
