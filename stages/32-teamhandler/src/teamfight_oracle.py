#!/usr/bin/env python3
"""Построение, выбранное в окне TeamHandler, в деле — люди по кадрам (этап 32, кусок В, критерий 9).

  ORACLE_LOCK_TIMEOUT=10800 stages/0-oracle/out/lock python3 -I stages/32-teamhandler/src/teamfight_oracle.py shoot
  python3 -I stages/32-teamhandler/src/teamfight_oracle.py manifest   # work/32-teamhandler/teamfight → out/manifest-teamfight.sha256

Новая партия Prophecy (провинция 25), пробел — боковая панель. Шаги (STEPS):
  Alt + h, Shift + Alt + f — герой №768 и все бойцы; GROUP (0x29) — 42 бойца в отряд героя; пауза (собрались);
  t — окно построений героя; щелчок по радио строя 3 (+0x1bc := 2), по кнопке шаблона 2 (0x2e(2, 2) — раскладка сетки 2);
  Exit (0x33 — сбор строя); пауза (встали в новый строй); j на панели строя (0x31 — поворот); пауза; правый щелчок по карте
  (приказ идти выделенному герою — отряд идёт строем); пауза; Escape → Realm → сохранение в слот 0 (teamfight.tsg —
  сетки, шаблоны, места и поворот после действий окна).
Пока идут шаги, поток-трассировщик читает память каждые ~1 мс и на каждый кадр провинции (счётчик 0x84ca135) оставляет
последний снимок, снятый, пока счётчик и ГСЧ стояли: ГСЧ RandomServer 0x8598718 {count, x}; у людей племени 0 (manByIndex
DAT_085c1120) — клетка +0xeb/+0xed, doing +0x11c, mode +0x104, status +0x108, командир +0xc (номер), +0x1bc/+0x1bd, цель
+0x16c/+0x170; у героя — шаблоны 4 сеток (+0x1e8[k] +0xc, s16). Итог — work/32-teamhandler/teamfight/trace.jsonl (строка на
кадр: {f, rng: [count, x], men: {номер: [x, y, doing, mode, status, командир, сетка, поворот, destX, destY, ST +0x64,
скорость +0x166, кадр +0x120, endFrame +0x121, накопитель шага +0x168 (u16), направление +0xf7, упёрся +0x164, rsDir/повторов/
грубый/в очереди +0x150…+0x153, позиция и длина пути +0x15c/+0x160, rsState +0x14c, перезапрос +0x1a4, застрял +0x17f, userCmd +0x98]},
tpl: [4]}) и
steps.json (после каждого шага — память как team_oracle.dump и кадры до/после ввода).
"""
import hashlib, json, os, shutil, struct, sys, threading, time
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import oracle_session as osn  # noqa: E402
import team_oracle as tor  # noqa: E402
import teamhelp_oracle as thh  # noqa: E402  (точки окна построений)

MAIN, REPO = osn.MAIN, osn.REPO
OUT = MAIN / 'work/32-teamhandler/teamfight'
MANIFEST = REPO / 'stages/32-teamhandler/out/manifest-teamfight.sha256'
log = osn.log
RNG = 0x8598718              # RandomServer {u32 count, u32 x}
HERO = 768
PARK = (4, 596)              # курсор — угол нижней полосы (не над картой и не над окном)
ORDER_AT = (300, 120)        # правый щелчок по карте — приказ идти (клетка выбрана по порту: открытая земля севернее отряда)
SETTLE = 15
ALT = lambda ch, shift=False: tor.alt(ch, shift)  # noqa: E731


def click(p, sec=0.8):
    return [f'move {p[0]} {p[1]}', 'sleep 0.3', f'click {p[0]} {p[1]}', f'sleep {sec}', f'move {PARK[0]} {PARK[1]}', 'sleep 0.3']


def rclick(p, sec=0.8):
    return [f'move {p[0]} {p[1]}', 'sleep 0.3', f'rclick {p[0]} {p[1]}', f'sleep {sec}', f'move {PARK[0]} {PARK[1]}', 'sleep 0.3']


STEPS = [
    ('sel-squad', ALT('h') + ALT('f', True)),
    ('group', click(tor.GROUP_BTN, 1.5)),
    ('gathered', ['settle']),
    ('open', ['key t', 'sleep 1.5']),
    ('form-3', click(thh.FORM[2])),
    ('tpl-2', click(thh.TPL[2])),
    ('exit', click(thh.EXIT, 1.5)),
    ('formed', ['settle']),
    ('turn-j', click(tor.TURN['j'])),
    ('turned', ['settle']),
    ('order', rclick(ORDER_AT)),
    ('marched', ['settle', 'settle']),
]


class Tracer(threading.Thread):
    """Снимок на кадр провинции: последний, снятый при неподвижных счётчике кадров и ГСЧ."""

    def __init__(self, pid):
        super().__init__(daemon=True)
        self.mem = osn.Mem(pid)
        self.rows = {}
        self.stop = threading.Event()
        self.men = []

    def refresh(self):
        ptrs = struct.unpack(f'<{tor.MEN}I', self.mem.read(tor.MAN_BY_INDEX, 4 * tor.MEN))
        self.men = [(i, a) for i, a in enumerate(ptrs) if a and self.mem.read(a + 0xb2, 1)[0] == 0]

    def snap(self):
        m = self.mem
        out, tpl = {}, None
        for i, a in self.men:
            b = m.read(a, 0x210)
            lead = struct.unpack_from('<I', b, 0xc)[0]
            li = struct.unpack('<H', m.read(lead + 0x96, 2))[0] if lead else 0
            out[i] = [struct.unpack_from('<h', b, 0xeb)[0], struct.unpack_from('<h', b, 0xed)[0], struct.unpack_from('<i', b, 0x11c)[0],
                      struct.unpack_from('<i', b, 0x104)[0], struct.unpack_from('<i', b, 0x108)[0], li, b[0x1bc], b[0x1bd],
                      struct.unpack_from('<i', b, 0x16c)[0], struct.unpack_from('<i', b, 0x170)[0],
                      struct.unpack_from('<i', b, 0x64)[0], struct.unpack_from('<H', b, 0x166)[0], b[0x120], b[0x121],
                      struct.unpack_from('<H', b, 0x168)[0], b[0xf7],
                      struct.unpack_from('<i', b, 0x164)[0], b[0x150], b[0x151], b[0x152], b[0x153],
                      struct.unpack_from('<i', b, 0x15c)[0], struct.unpack_from('<i', b, 0x160)[0], struct.unpack_from('<i', b, 0x14c)[0],
                      struct.unpack_from('<i', b, 0x1a4)[0], b[0x17f], b[0x98]]
            if i == HERO:
                tpl = [struct.unpack('<h', m.read(g + 0xc, 2))[0] if g else None for g in struct.unpack_from('<4I', b, 0x1e8)]
        return out, tpl

    def run(self):
        n = 0
        while not self.stop.is_set():
            try:
                if n % 500 == 0:
                    self.refresh()
                n += 1
                f0 = self.mem.i32(osn.FRAME_ADDR)
                r0 = self.mem.read(RNG, 8)
                men, tpl = self.snap()
                f1 = self.mem.i32(osn.FRAME_ADDR)
                r1 = self.mem.read(RNG, 8)
                if f0 == f1 and r0 == r1 and f0 > 0:
                    self.rows[f0] = {'f': f0, 'rng': list(struct.unpack('<II', r0)), 'men': men, 'tpl': tpl}
            except OSError:
                time.sleep(0.01)
            time.sleep(0.0005)


def shoot():
    if OUT.is_dir():
        shutil.rmtree(OUT)
    OUT.mkdir(parents=True)
    s = osn.LiveSession('32-teamfight', ['menu', 'prophecy', 'province'], mem=True, outdir=OUT, idle=900, timeout=5400)
    tr = Tracer(osn.find_game_pid())
    steps = []
    try:
        tr.start()
        s.do(f'move {PARK[0]} {PARK[1]}', 'sleep 0.3', 'key space', 'sleep 1.5')
        steps.append(tor.dump(s, 'start', []))
        for tag, keys in STEPS:
            osn.stop_check()
            a = s.mem.i32(osn.FRAME_ADDR)
            for k in keys:
                if k == 'settle':
                    s.do(f'sleep {SETTLE}')
            if keys and keys[0] != 'settle':
                s.do(*keys)
            d = tor.dump(s, tag, keys)
            d['pfBefore'] = a
            steps.append(d)
        tr.stop.set()
        tr.join(5)
        s.to_realm()                      # сохранение после действий окна (критерий 11: сетки, шаблоны, места, поворот)
        f = s.save(0)
        shutil.copyfile(f, OUT / 'teamfight.tsg')
    finally:
        tr.stop.set()
        tr.join(5)
        s.quit()
        (OUT / 'steps.json').write_text(json.dumps(steps, ensure_ascii=False))
        with open(OUT / 'trace.jsonl', 'w') as f:
            for k in sorted(tr.rows):
                f.write(json.dumps(tr.rows[k], separators=(',', ':')) + '\n')
        log('кадров в трассе', len(tr.rows), min(tr.rows or [0]), max(tr.rows or [0]))


def manifest():
    files = sorted(p for p in OUT.glob('*') if p.suffix in ('.json', '.jsonl', '.tsg'))
    lines = [f'{hashlib.sha256(p.read_bytes()).hexdigest()}  {p.relative_to(MAIN / "work")}' for p in files]
    MANIFEST.write_text('# построение из окна в деле — люди по кадрам (этап 32, кусок В): src/teamfight_oracle.py shoot; пути от work/\n'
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
