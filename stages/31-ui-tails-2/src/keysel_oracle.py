#!/usr/bin/env python3
"""Выбор людей по касте клавишами в эталоне (этап 31, кусок Г1): Alt + клавиша (FUN_081e1aa0 → «труба» 0xe).

  ORACLE_LOCK_TIMEOUT=10800 stages/0-oracle/out/lock python3 -I stages/31-ui-tails-2/src/keysel_oracle.py shoot
  python3 -I stages/31-ui-tails-2/src/keysel_oracle.py manifest   # work/31-ui-tails-2/keysel → out/manifest-keysel.sha256

Новая партия Prophecy (menu prophecy province: провинция 25, init.dat) — до первой подсказки обучения (кадр провинции 300)
полоса пуста. Пробел — боковая панель (в новой партии скрыта). Шаги (STEPS): Alt / Shift+Alt + буква; после каждого — память: набор SelectedMen племени 0 (tPtrSet
cProvince +0x40de4: [+4 + 4·племя] → {ёмкость, данные, число}; ячейки — указатели cMan, номер +0x96; дыры — 0), флаг 0x80
(+0xf8) у людей (manByIndex DAT_085c1120), сообщения полосы DAT_084c9134; кадр (курсор на карте). Итог —
work/31-ui-tails-2/keysel/: steps.json [{tag, keys, before, after, slots, flagged, png}], *.png.
"""
import hashlib, json, shutil, struct, sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import oracle_session as osn  # noqa: E402  (общий модуль сеанса этапа 31)

MAIN, REPO = osn.MAIN, osn.REPO
OUT = MAIN / 'work/31-ui-tails-2/keysel'
MANIFEST = REPO / 'stages/31-ui-tails-2/out/manifest-keysel.sha256'
log = osn.log

MAN_BY_INDEX = 0x85c1120     # DAT_085c1120: cMan* по номеру (+0x96)
MEN = 0x800                  # просматриваемых номеров (в init.dat — до 1639)
SEL = 0x40de4                # cProvince +0x40de4 — SelectedMen (FUN_081c03f0: param_1[племя + 1] → tPtrSet)
PARK = (320, 330)            # курсор на карте (как кадры полосы куска В)


def alt(ch, shift=False):
    k = ['keydown Shift_L'] if shift else []
    return k + ['keydown Alt_L', 'sleep 0.15', f'key {ch}', 'sleep 0.15', 'keyup Alt_L'] + (['keyup Shift_L'] if shift else []) + ['sleep 0.6']


# (метка, строки ввода, снимать ли кадр)
STEPS = [
    ('spy', alt('y'), True),               # 2 шпиона — панель людей
    ('spy+hero', alt('h', True), True),    # Shift: добавить героя
    ('hero', alt('y', True), False),       # Shift: снять шпионов (дыры)
    ('priest-none', alt('p'), True),       # жрецов нет — warning_nomantype, выделение снято
    ('slaves', alt('s'), True),            # рабы
    ('idle-slaves', alt('u'), False),      # рабы без места работы
    ('soldiers', alt('f'), True),          # мечники, копейщики, лучники-одиночки
    ('leaders', alt('l'), False),          # командиры
    ('fighters', alt('m'), False),         # бойцы
    ('all', alt('a'), False),              # все
    ('workers-none', alt('w'), True),      # работников нет — второе предупреждение
]


def selection(mem):
    p = mem.u32(osn.PROV_PTR)
    ps = mem.u32(p + SEL + 4)          # племя 0
    cap, data, n = mem.u32(ps), mem.u32(ps + 4), mem.u32(ps + 8)
    raw = struct.unpack(f'<{cap}I', mem.read(data, 4 * cap)) if cap and data else ()
    slots = [struct.unpack('<H', mem.read(a + 0x96, 2))[0] if a else None for a in raw]
    while slots and slots[-1] is None:
        slots.pop()
    ptrs = struct.unpack(f'<{MEN}I', mem.read(MAN_BY_INDEX, 4 * MEN))
    flagged = []
    for i, a in enumerate(ptrs):
        if a and mem.read(a + 0xf8, 1)[0] & 0x80 and mem.read(a + 0xb2, 1)[0] == 0:
            flagged.append(i)
    return {'count': n, 'slots': slots, 'flagged': flagged}


def shoot():
    if OUT.is_dir():
        shutil.rmtree(OUT)
    OUT.mkdir(parents=True)
    s = osn.LiveSession('31-keysel', ['menu', 'prophecy', 'province'], mem=True, outdir=OUT)
    steps = []
    try:
        s.do(f'move {PARK[0]} {PARK[1]}', 'sleep 0.3', 'key space', 'sleep 1.5')   # боковая панель (в новой партии скрыта)
        log('кадр', s.mem.state()['pf'], 'выделено', selection(s.mem)['count'])
        for tag, keys, take in STEPS:
            osn.stop_check()
            before = s.mem.state()
            s.do(*keys)
            sel = selection(s.mem)
            a = s.mem.state()
            png = None
            if take:
                p = s.shot(f'ks-{tag}')
                if p:
                    png = f'{tag}.png'
                    shutil.copyfile(p, OUT / png)
            b = s.mem.state()
            steps.append({'tag': tag, 'keys': keys, 'before': before, 'after': a, 'afterShot': b, **sel, 'png': png})
            log(' ', tag, 'pf', a['pf'], 'n', sel['count'], 'slots', sel['slots'][:12], 'msgs', [m['text'] for m in a.get('msgs') or []], 'same', a.get('same'), '→', b.get('same'))
    finally:
        s.quit()
    (OUT / 'steps.json').write_text(json.dumps(steps, ensure_ascii=False, indent=1))


def manifest():
    files = sorted(p for p in OUT.glob('*') if p.suffix in ('.json', '.png'))
    lines = [f'{hashlib.sha256(p.read_bytes()).hexdigest()}  {p.relative_to(MAIN / "work")}' for p in files]
    MANIFEST.write_text('# выбор по касте клавишами в эталоне (этап 31, кусок Г1): src/keysel_oracle.py shoot; пути от work/\n'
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
