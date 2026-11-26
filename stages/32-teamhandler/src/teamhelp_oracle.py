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

Затем действия окна (критерии 3, 9; ACTIONS): щелчки и перетаскивания мышью в окне t без выделения — перенос «одиноких» к
герою (0x2b), выбор лидера, кнопки шаблонов (0x2e), строев (+0x1bc; с Shift — 0x30), перенос в сетке (0x2d), в cVOLClub
(0x2c), Exit (0x33) и пауза (строй в деле). После шага — память (team_oracle.dump: выделение, наборы, люди племени 0 с
отрядами, местами и сетками) и лидер окна / кого тащат (DAT_0864684e / DAT_0864684c). Итог — actions.json.
"""
import hashlib, json, shutil, struct, sys, time
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import oracle_session as osn  # noqa: E402
import team_oracle as tor  # noqa: E402  (память людей и сеток — кусок А)

MAIN, REPO = osn.MAIN, osn.REPO
OUT = MAIN / 'work/32-teamhandler/teamhelp'
MANIFEST = REPO / 'stages/32-teamhandler/out/manifest-teamhelp.sha256'
log = osn.log
VTABLE = 0x0836a880                 # vtable cVOTHHelpBar (vptr объекта, поле +8)
TEXT = 0x78                         # +0x78 — строка полосы
GRID_X = range(8, 800, 16)
GRID_Y = range(8, 600, 16)
WIN_LEADER, WIN_DRAG = 0x0864684e, 0x0864684c   # u16: лидер окна, кого тащат
HERO = 768
PARK = (4, 596)
SETTLE = 15


def lonely(k):                      # значок «одинокого» k первого ряда: клиент (83, 58), шаг 0x1c, (x − 3) / 0x1c
    return (83 + 3 + 0x1c * k + 10, 58 + 3 + 20)


def leader_row(i):                  # ряд командира i: клиент лидеров (671, 167), шаг 0x2e
    return (693, 167 + 0x2e * i + 20)


def cell(x, y):                     # клетка (x, y) сетки: (83, 58), 0x2c
    return (83 + 0x2c * x + 22, 58 + 0x2c * y + 22)


FORM = [(0x5b + 24 * i + 12, 14) for i in range(4)]      # радио строев (0x5b, 3), кнопки 24 × 23
TPL = [(0x19b + 24 * i + 12, 14) for i in range(6)]       # радио шаблонов (0x19b, 3)
CLUB = (0x281 + 0x18 + 25, 0x1e + 0x2b + 28)              # cVOLClub
EXIT = (0x292 + 35, 2 + 12)


def drag(a, b):
    return [f'move {a[0]} {a[1]}', 'sleep 0.3', 'down', 'sleep 0.3', f'move {(a[0] + b[0]) // 2} {(a[1] + b[1]) // 2}', 'sleep 0.2',
            f'move {b[0]} {b[1]}', 'sleep 0.3', 'up', 'sleep 0.6', f'move {PARK[0]} {PARK[1]}', 'sleep 0.3']


def click(p, shift=False):
    k = ['keydown Shift_L', 'sleep 0.15'] if shift else []
    return [f'move {p[0]} {p[1]}', 'sleep 0.3', *k, f'click {p[0]} {p[1]}', 'sleep 0.6', *(['keyup Shift_L'] if shift else []),
            f'move {PARK[0]} {PARK[1]}', 'sleep 0.3']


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
                    s.do(f'move {x} {y}', 'sleep 0.25')  # 0.08 — в 27 из 1850 точек строка прошлой точки (кадр окна не успел)
                    pts.append([x, y, s.mem.cstr(s.mem.u32(bar + TEXT))])
            (OUT / f'{scene}.json').write_text(json.dumps({'scene': scene, 'bar': hex(bar), 'points': pts}, ensure_ascii=False))
            log(' ', scene, len(pts), 'точек,', sorted({p[2] or '' for p in pts}))
            s.do('key Escape', 'sleep 1.5')

        scan('none', [])
        scan('hero', alt('h'))
        actions(s)
    finally:
        s.quit()


def place_of(d, idx):
    m = (d.get('men') or {}).get(idx)
    if not m:
        return None
    g = m['grid'] if idx == HERO else (d['men'].get(HERO) or {}).get('grid', 0)
    return m['places'][2 * g], m['places'][2 * g + 1]


def actions(s):
    out = []

    def step(tag, keys):
        osn.stop_check()
        if keys == ['settle']:
            s.do(f'sleep {SETTLE}')
        elif keys:
            s.do(*keys)
        d = tor.dump(s, tag, keys)
        d['win'] = {'leader': struct.unpack('<H', s.mem.read(WIN_LEADER, 2))[0], 'drag': struct.unpack('<H', s.mem.read(WIN_DRAG, 2))[0]}
        log('   окно', d['win'])
        out.append(d)
        return d

    try:
        step('none-open', alt('p') + [f'move {PARK[0]} {PARK[1]}', 'sleep 0.3', 'key t', 'sleep 1.5'])
        for k in range(3):
            step(f'add-{k}', drag(lonely(0), leader_row(0)))
        step('leader-hero', click(leader_row(0)))
        step('tpl-2', click(TPL[2]))
        step('form-2', click(FORM[1]))
        step('form-3-shift', click(FORM[2], shift=True))
        d = step('tpl-0', click(TPL[0]))
        h = place_of(d, HERO)
        if h and 0 <= h[0] < 11 and 0 <= h[1] < 11:
            d = step('place-hero', drag(cell(*h), cell(0, 0)))
        mem = [i for i, m in (d.get('men') or {}).items() if m.get('leader') == HERO]
        if mem:
            p = place_of(d, mem[0])
            if p and 0 <= p[0] < 11 and 0 <= p[1] < 11:
                step('place-member', drag(cell(*p), cell(10, 10)))
            if len(mem) > 1:
                p = place_of(out[-1], mem[1])
                if p and 0 <= p[0] < 11 and 0 <= p[1] < 11:
                    step('leave', drag(cell(*p), CLUB))
        step('leader-comm', click(leader_row(1)))
        step('club', click(CLUB))
        step('leader-hero2', click(leader_row(0)))
        step('exit', click(EXIT))
        step('settled', ['settle'])
    finally:
        (OUT / 'actions.json').write_text(json.dumps(out, ensure_ascii=False))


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
