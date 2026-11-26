#!/usr/bin/env python3
"""Выбор касты для ставящейся постройки (cVOBuildingSelection 0x80fb1e0) в эталоне — этап 31, кусок Г2.

  ORACLE_LOCK_TIMEOUT=10800 stages/0-oracle/out/lock python3 -I stages/31-ui-tails-2/src/bldsel_oracle.py shoot
  python3 -I stages/31-ui-tails-2/src/bldsel_oracle.py manifest   # work/31-ui-tails-2/bldsel → out/manifest-bldsel.sha256

Новая партия Prophecy (провинция 25): пробел — боковая панель, b — сетка построек; щелчок по кнопке постройки типа 9 / 0x13 /
0x17 / 0x1f (Barrack1, School1, School2, Barracka2) — cVOBuildings::Notify шлёт 0xed: панель выбора касты (FUN_080fd6c0,
mouseState 0). Кадр панели; курсор на каждой кнопке и на фоне — строка полосы +0x78 из памяти; щелчок по кнопке касты —
FUN_080fc760: постройка «в руке» (cProvince +0x40998) получает касту (+0x224 educatedCaste, +0xba), сетка снова (FUN_080fd5d0,
mouseState 5) — кадр и память. b — снять (FUN_080fd4f0), b — сетка снова. Итог — work/31-ui-tails-2/bldsel/: steps.json, *.png.
"""
import hashlib, json, shutil, struct, sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import oracle_session as osn  # noqa: E402

MAIN, REPO = osn.MAIN, osn.REPO
OUT = MAIN / 'work/31-ui-tails-2/bldsel'
MANIFEST = REPO / 'stages/31-ui-tails-2/out/manifest-bldsel.sha256'
log = osn.log

PARK = (320, 330)
# кнопки сетки (BUILD_AT (0x286, 0x24) + рамка слота (0x32 × 0x2d, 3 в ряд) + 4, середина)
GRID = {'school1': (670, 240), 'school2': (720, 240), 'barrack1': (670, 195), 'barracka2': (720, 195)}
# кнопки cVOManPic панели выбора: (0xb | 0x3e | 0x6f, 0x93 | 0xd4) от (0x280, 0x1e) + середина значка
BTN = {'A': (671, 207), 'B': (722, 207), 'C': (771, 207), 'D': (671, 272), 'E': (771, 272)}
BG = [(720, 120), (720, 160), (720, 330), (660, 420)]   # фон панели, надпись, пусто ниже кнопок
STEPS = [  # (постройка, кнопки для подсказок, какую нажать)
    ('school1', 'ABC', 'B'),
    ('school2', 'ABCDE', 'E'),
    ('barrack1', 'ABC', 'C'),
    ('barracka2', 'ABC', None),
]


def ghost(mem):
    p = mem.u32(osn.PROV_PTR)
    b = mem.u32(p + 0x40998)
    d = {'mouseState': mem.i32(p + 0x40dd4), 'ghost': b}
    if b:
        d.update({'educated': mem.i32(b + 0x224), 'ba': list(mem.read(b + 0xba, 3))})
    return d


def shoot():
    if OUT.is_dir():
        shutil.rmtree(OUT)
    OUT.mkdir(parents=True)
    s = osn.LiveSession('31-bldsel', ['menu', 'prophecy', 'province'], mem=True, outdir=OUT)
    steps = []

    def shot(tag):
        s.do(f'move {PARK[0]} {PARK[1]}', 'sleep 0.6')
        a = s.mem.state()
        p = s.shot(f'bs-{tag}')
        b = s.mem.state()
        if p:
            shutil.copyfile(p, OUT / f'{tag}.png')
        return {'png': f'{tag}.png' if p else None, 'before': a, 'after': b, **ghost(s.mem)}

    def hover(x, y):
        s.do(f'move {x - 3} {y}', 'sleep 0.25', f'move {x} {y}', 'sleep 0.3')
        return s.mem.state().get('help')

    try:
        s.do(f'move {PARK[0]} {PARK[1]}', 'sleep 0.3', 'key space', 'sleep 1.5', 'key b', 'sleep 1.2')
        for name, keys, press in STEPS:
            osn.stop_check()
            gx, gy = GRID[name]
            s.do(f'move {gx} {gy}', 'sleep 0.3', f'click {gx} {gy}', 'sleep 0.8')
            st = {'name': name, 'panel': shot(name)}
            st['help'] = {k: hover(*BTN[k]) for k in keys}
            st['helpBg'] = [[x, y, hover(x, y)] for (x, y) in BG]
            if press:
                bx, by = BTN[press]
                s.do(f'move {bx} {by}', 'sleep 0.3', f'click {bx} {by}', 'sleep 0.8')
                st['pressed'] = press
                st['chosen'] = shot(f'{name}-chosen')
            if name == 'barrack1':   # лучник недоступен без кузницы: щелчок — ничего
                ax, ay = BTN['A']
                s.do('key b', 'sleep 0.8', 'key b', 'sleep 0.8', f'move {gx} {gy}', 'sleep 0.3', f'click {gx} {gy}', 'sleep 0.8',
                     f'move {ax} {ay}', 'sleep 0.3', f'click {ax} {ay}', 'sleep 0.8')
                st['archer'] = shot(f'{name}-archer')
            s.do('key b', 'sleep 0.8')
            st['closed'] = shot(f'{name}-closed')
            s.do('key b', 'sleep 1')
            steps.append(st)
            log(' ', name, 'ms', st['panel'].get('mouseState'), 'help', st['help'], 'bg', [h[2] for h in st['helpBg']],
                'chosen', st.get('chosen', {}).get('educated'), st.get('chosen', {}).get('ba'), st.get('chosen', {}).get('mouseState'),
                'closed', st['closed'].get('ghost'), st['closed'].get('mouseState'))
    finally:
        s.quit()
    (OUT / 'steps.json').write_text(json.dumps(steps, ensure_ascii=False, indent=1))


def manifest():
    files = sorted(p for p in OUT.glob('*') if p.suffix in ('.json', '.png'))
    lines = [f'{hashlib.sha256(p.read_bytes()).hexdigest()}  {p.relative_to(MAIN / "work")}' for p in files]
    MANIFEST.write_text('# выбор касты ставящейся постройки в эталоне (этап 31, кусок Г2): src/bldsel_oracle.py shoot; пути от work/\n'
                        + '\n'.join(lines) + '\n')
    log(MANIFEST, len(lines))


if __name__ == '__main__':
    cmd = sys.argv[1] if len(sys.argv) > 1 else ''
    if cmd == 'shoot':
        shoot()
    elif cmd == 'manifest':
        manifest()
    else:
        sys.exit(__doc__)
