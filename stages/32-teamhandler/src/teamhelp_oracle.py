#!/usr/bin/env python3
"""Окно построений TeamHandler (FUN_08180230): строка полосы cVOTHHelpBar из памяти эталона по сетке точек (этап 32, кусок Б, критерий 8).

  ORACLE_LOCK_TIMEOUT=10800 stages/0-oracle/out/lock python3 -I stages/32-teamhandler/src/teamhelp_oracle.py shoot
  python3 -I stages/32-teamhandler/src/teamhelp_oracle.py manifest   # work/32-teamhandler/teamhelp → out/manifest-teamhelp.sha256

Полоса — объект cVOTHHelpBar на стеке FUN_08180230 (local_340): vptr (+8) = vtable 0x836a880; текст — указатель +0x78
(FUN_0818abe0: цикл окна каждый кадр кладёт туда GetHelpText объекта под курсором, «NULL» — 0). Адрес ищется в стеке
процесса ([stack] из /proc/<pid>/maps) по значению vptr. Сцены (новая партия Prophecy, провинция 25):
  none — клавиша t без выделения (окно «одиноких»);
  hero — Escape, Alt+h (герой №768), t (сетка строя героя, радио строев и шаблонов).
Курсор обходит сетку экрана (шаг 16: 50 × 37 точек), в каждой — строка +0x78 (null — указатель 0). Итог —
work/32-teamhandler/teamhelp/<сцена>.json {scene, bar, points: [[x, y, строка | null], …]}.
"""
import hashlib, json, shutil, struct, sys, time
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import oracle_session as osn  # noqa: E402

MAIN, REPO = osn.MAIN, osn.REPO
OUT = MAIN / 'work/32-teamhandler/teamhelp'
MANIFEST = REPO / 'stages/32-teamhandler/out/manifest-teamhelp.sha256'
log = osn.log
VTABLE = 0x0836a880                 # vtable cVOTHHelpBar (vptr объекта, поле +8)
TEXT = 0x78                         # +0x78 — строка полосы
GRID_X = range(8, 800, 16)
GRID_Y = range(8, 600, 16)


def alt(ch):
    return ['keydown Alt_L', 'sleep 0.15', f'key {ch}', 'sleep 0.15', 'keyup Alt_L', 'sleep 0.6']


def stack_range(pid):
    for line in open(f'/proc/{pid}/maps'):
        if line.rstrip().endswith('[stack]'):
            a, b = line.split()[0].split('-')
            return int(a, 16), int(b, 16)
    raise RuntimeError('нет [stack]')


def find_bar(mem, pid):
    a, b = stack_range(pid)
    data = mem.read(a, b - a)
    hits = [a + i - 8 for i in range(0, len(data) - 3, 4) if struct.unpack_from('<I', data, i)[0] == VTABLE]
    return hits


def shoot():
    if OUT.is_dir():
        shutil.rmtree(OUT)
    OUT.mkdir(parents=True)
    s = osn.LiveSession('32-teamhelp', ['menu', 'prophecy', 'province'], mem=True, outdir=OUT)
    pid = osn.find_game_pid()
    try:
        def scan(scene, pre):
            osn.stop_check()
            s.do('move 400 300', 'sleep 0.3', *pre, 'key t', 'sleep 1.5')
            bars = find_bar(s.mem, pid)
            log(scene, 'полоса:', [hex(x) for x in bars])
            if len(bars) != 1:
                raise RuntimeError(f'{scene}: объектов cVOTHHelpBar в стеке {len(bars)}')
            bar = bars[0]
            pts = []
            for y in GRID_Y:
                for x in GRID_X:
                    s.do(f'move {x} {y}', 'sleep 0.08')
                    pts.append([x, y, s.mem.cstr(s.mem.u32(bar + TEXT))])
            (OUT / f'{scene}.json').write_text(json.dumps({'scene': scene, 'bar': hex(bar), 'points': pts}, ensure_ascii=False))
            log(' ', scene, len(pts), 'точек,', sorted({p[2] or '' for p in pts}))
            s.do('key Escape', 'sleep 1.5')

        scan('none', [])
        scan('hero', alt('h'))
    finally:
        s.quit()


def manifest():
    files = sorted(p for p in OUT.glob('*.json'))
    lines = [f'{hashlib.sha256(p.read_bytes()).hexdigest()}  {p.relative_to(MAIN / "work")}' for p in files]
    MANIFEST.write_text('# строка полосы окна построений из памяти эталона (этап 32, кусок Б): src/teamhelp_oracle.py shoot; пути от work/\n'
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
