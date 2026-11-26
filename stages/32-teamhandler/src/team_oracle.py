#!/usr/bin/env python3
"""Группы клавишами и строй в эталоне (этап 32, кусок А): память после каждого шага.

  ORACLE_LOCK_TIMEOUT=10800 stages/0-oracle/out/lock python3 -I stages/32-teamhandler/src/team_oracle.py shoot
  python3 -I stages/32-teamhandler/src/team_oracle.py manifest   # work/32-teamhandler/team → out/manifest-team.sha256

Новая партия Prophecy (menu prophecy province: провинция 25), пробел — боковая панель. Шаги (STEPS):
  группы — Alt + буква (выбор по касте, этап 31) и Ctrl + цифра («труба» 6, FUN_081bf900), Alt + p (никого — выделение
  сброшено), Alt + цифра («труба» 7, FUN_081bf5d0);
  строй — Alt + h (герой Spearman_Hero №768) + Shift + Alt + f (мечники, копейщики, лучники) → GROUP (0x29); Alt + h —
  один командир, панель строя cVOFormationPanel: переключатели строя 1…4 («труба» 0x2f), j / b — поворот (0x31 / 0x32);
  после каждого — пауза и положения людей (строй в деле);
  Escape → Realm → сохранение в слот 0 (work/32-teamhandler/team/team.tsg) → снова в провинцию (наборы заново из битов
  +0xfa — Man_PlaceOnMap) → UNGROUP одного командира (0x2c каждому подчинённому).
После шага — память: SelectedMen племени 0 (ячейки), наборы cManSet (cProvince +0x400fc, 10 × 0x14: +4 число, +0x10 u16[]),
люди племени 0 (manByIndex DAT_085c1120): +0x96 номер, +0xb3 каста, +0x60 HP, +0x11c doing, +0xeb/+0xed клетка, +0xfa биты
наборов, +0xc командир (номер), +0x1bc активная сетка, +0x1bd поворот, +0x1be места 4 × (x, y), у командирских каст —
+0x20c formationLeading и сетки +0x1e8[4] (w, h, u16[w·h], шаблон s16 +0xc). Итог — work/32-teamhandler/team/steps.json
(pfBefore — кадр до ввода шага) и trace.jsonl до сохранения — снимок на каждый кадр провинции (Tracer из teamfight_oracle.py:
ГСЧ, клетки, режимы, командир, сетка, поворот людей племени 0) — по нему тест находит кадр исполнения команд строя.
"""
import hashlib, json, shutil, struct, sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import oracle_session as osn  # noqa: E402  (копия модуля сеанса этапа 31)

MAIN, REPO = osn.MAIN, osn.REPO
OUT = MAIN / 'work/32-teamhandler/team'
MANIFEST = REPO / 'stages/32-teamhandler/out/manifest-team.sha256'
log = osn.log

MAN_BY_INDEX = 0x85c1120     # DAT_085c1120: cMan* по номеру
MEN = 0x800
SEL = 0x40de4                # cProvince +0x40de4 — SelectedMen
SETS = 0x400fc               # cProvince +0x400fc + 200·племя — 10 наборов cManSet по 0x14
LEADER_CASTES = {10, 13, 29, 30, 33, 34, 35, 36, 37, 39}   # IS_LEADER_CASTE .data 0x84c7740
PARK = (320, 330)
GROUP_BTN = (720, 446)       # GROUP: cVOTextedButton (0xd, 0x109) в (0, 0x89) панели людей (640, 30), gug.raw 135×29
UNGROUP_ONE = (720, 354)     # UNGROUP одного: (0xd, 0xad) в (0, 0x89)
FORM_Y = 30 + 0x89 + 0xff + 0x45 + 15            # переключатели строя: (x, 0x45) в cVOFormationPanel (0, 0xff), 1gombk.raw 32×30
FORM = [(640 + x + 16, FORM_Y) for x in (8, 0x2d, 0x52, 0x77)]
TURN_Y = 30 + 0x89 + 0xff + 0xf + 19             # j / b: (0x53, 0xf) / (0x21, 0xf), j.raw 44×39
TURN = {'j': (640 + 0x53 + 22, TURN_Y), 'b': (640 + 0x21 + 22, TURN_Y)}
SETTLE = 15                  # с — строй встаёт на места


def alt(ch, shift=False):
    k = ['keydown Shift_L'] if shift else []
    return k + ['keydown Alt_L', 'sleep 0.15', f'key {ch}', 'sleep 0.15', 'keyup Alt_L'] + (['keyup Shift_L'] if shift else []) + ['sleep 0.6']


def ctrl(ch):
    return ['keydown Control_L', 'sleep 0.15', f'key {ch}', 'sleep 0.15', 'keyup Control_L', 'sleep 0.6']


def click(x, y, sec=1.0):
    return [f'move {x} {y}', 'sleep 0.3', f'click {x} {y}', f'sleep {sec}', f'move {PARK[0]} {PARK[1]}', 'sleep 0.3']


# (метка, строки ввода); 'settle' — пауза SETTLE с
STEPS = [
    ('store-spies', alt('y') + ctrl('1')),
    ('store-hero', alt('h') + ctrl('2')),
    ('store-leaders', alt('l') + ctrl('3')),
    ('store-soldiers', alt('f') + ctrl('0')),
    ('clear', alt('p')),
    ('recall-1', alt('1')),
    ('recall-2', alt('2')),
    ('clear2', alt('p')),
    ('recall-0', alt('0')),
    ('clear3', alt('p')),
    ('recall-3', alt('3')),
    ('sel-squad', alt('h') + alt('f', True)),
    ('group', click(*GROUP_BTN, 1.5)),
    ('sel-hero', alt('h')),
    ('store-team', ctrl('5')),
    ('form-2', click(*FORM[1])),
    ('form-2-settled', ['settle']),
    ('form-3', click(*FORM[2])),
    ('form-4', click(*FORM[3])),
    ('form-4-settled', ['settle']),
    ('turn-j', click(*TURN['j'])),
    ('turn-j-settled', ['settle']),
    ('turn-b', click(*TURN['b'])),
    ('turn-b2', click(*TURN['b'])),
    ('form-1', click(*FORM[0])),
    ('form-1-settled', ['settle']),
]
AFTER_SAVE = [
    ('reentered', []),
    ('recall-5', alt('p') + alt('5')),
    ('sel-hero2', alt('h')),
    ('ungroup', click(*UNGROUP_ONE, 1.5)),
]


def selection(mem, p):
    ps = mem.u32(p + SEL + 4)
    cap, data, n = mem.u32(ps), mem.u32(ps + 4), mem.u32(ps + 8)
    raw = struct.unpack(f'<{cap}I', mem.read(data, 4 * cap)) if cap and data else ()
    slots = [struct.unpack('<H', mem.read(a + 0x96, 2))[0] if a else None for a in raw]
    while slots and slots[-1] is None:
        slots.pop()
    return {'count': n, 'slots': slots}


def man_sets(mem, p, tribe=0):
    out = []
    for k in range(10):
        a = p + SETS + 200 * tribe + 0x14 * k
        n, data = mem.u32(a + 4), mem.u32(a + 0x10)
        out.append(list(struct.unpack(f'<{n}H', mem.read(data, 2 * n))) if n and data else [])
    return out


def men(mem, tribe=0):
    ptrs = struct.unpack(f'<{MEN}I', mem.read(MAN_BY_INDEX, 4 * MEN))
    out = {}
    for i, a in enumerate(ptrs):
        if not a or mem.read(a + 0xb2, 1)[0] != tribe:
            continue
        b = mem.read(a, 0x210)
        caste = b[0xb3]
        lead = struct.unpack_from('<I', b, 0xc)[0]
        d = {'caste': caste, 'hp': struct.unpack_from('<i', b, 0x60)[0], 'doing': struct.unpack_from('<i', b, 0x11c)[0],
             'x': struct.unpack_from('<h', b, 0xeb)[0], 'y': struct.unpack_from('<h', b, 0xed)[0],
             'fa': struct.unpack_from('<H', b, 0xfa)[0], 'f8': struct.unpack_from('<H', b, 0xf8)[0],
             'grid': b[0x1bc], 'orient': b[0x1bd], 'places': list(struct.unpack_from('<8i', b, 0x1be))}
        if caste not in LEADER_CASTES and lead:
            d['leader'] = struct.unpack('<H', mem.read(lead + 0x96, 2))[0]
        if caste in LEADER_CASTES:
            d['formationLeading'] = b[0x20c]
            gs = []
            for g in struct.unpack_from('<4I', b, 0x1e8):
                if not g:
                    gs.append(None)
                    continue
                w, h, data = struct.unpack('<iiI', mem.read(g, 12))
                t = struct.unpack('<h', mem.read(g + 0xc, 2))[0]
                cells = list(struct.unpack(f'<{w * h}H', mem.read(data, 2 * w * h))) if 0 < w * h <= 0x400 and data else []
                gs.append({'w': w, 'h': h, 'template': t, 'cells': cells})
            if any(gs):
                d['grids'] = gs
        out[i] = d
    return out


def dump(s, tag, keys):
    p = s.mem.u32(osn.PROV_PTR)
    st = s.mem.state()
    d = {'tag': tag, 'keys': keys, 'pf': st['pf'], 'msgs': [m['text'] for m in st.get('msgs') or []]}
    if p:
        d.update(selection(s.mem, p))
        d['sets'] = man_sets(s.mem, p)
        d['men'] = men(s.mem)
    log(' ', tag, 'pf', d['pf'], 'sel', (d.get('slots') or [])[:10], 'sets', [len(x) for x in d.get('sets', [])])
    return d


def run_steps(s, steps, out):
    for tag, keys in steps:
        osn.stop_check()
        before = s.mem.i32(osn.FRAME_ADDR) if s.mem.u32(osn.PROV_PTR) else None
        if keys == ['settle']:
            s.do(f'sleep {SETTLE}')
        elif keys:
            s.do(*keys)
        d = dump(s, tag, keys)
        d['pfBefore'] = before
        out.append(d)


def shoot():
    if OUT.is_dir():
        shutil.rmtree(OUT)
    OUT.mkdir(parents=True)
    s = osn.LiveSession('32-team', ['menu', 'prophecy', 'province'], mem=True, outdir=OUT, idle=900, timeout=5400)
    import teamfight_oracle as tfo  # трассировщик по кадрам (кусок В): кадр исполнения команд строя и клетки людей
    tr = tfo.Tracer(osn.find_game_pid())
    steps = []
    try:
        tr.start()
        s.do(f'move {PARK[0]} {PARK[1]}', 'sleep 0.3', 'key space', 'sleep 1.5')
        steps.append(dump(s, 'start', []))
        run_steps(s, STEPS, steps)
        tr.stop.set()
        tr.join(5)
        with open(OUT / 'trace.jsonl', 'w') as f:
            for k in sorted(tr.rows):
                f.write(json.dumps(tr.rows[k], separators=(',', ':')) + '\n')
        s.to_realm()
        f = s.save(0)
        shutil.copyfile(f, OUT / 'team.tsg')
        s.to_province()
        s.do(f'move {PARK[0]} {PARK[1]}', 'sleep 0.5')
        if not s.mem.u32(osn.PROV_PTR):
            log('  нет провинции после входа')
        run_steps(s, AFTER_SAVE, steps)
        for i in (0, 1):
            p = s.shot(f'team-end-{i}', park=PARK)
            if p:
                shutil.copyfile(p, OUT / f'end-{i}.png')
    finally:
        s.quit()
        (OUT / 'steps.json').write_text(json.dumps(steps, ensure_ascii=False))


def manifest():
    files = sorted(p for p in OUT.glob('*') if p.suffix in ('.json', '.jsonl', '.png', '.tsg'))
    lines = [f'{hashlib.sha256(p.read_bytes()).hexdigest()}  {p.relative_to(MAIN / "work")}' for p in files]
    MANIFEST.write_text('# группы клавишами и строй в эталоне (этап 32, кусок А): src/team_oracle.py shoot; пути от work/\n'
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
