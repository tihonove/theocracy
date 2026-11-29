#!/usr/bin/env python3
"""Строка 15 (этап 36, кусок А) на эталоне: щелчок левой кнопкой по строящейся и готовой постройке — какая постройка выбрана
(cProvince +0x40e74, хэндл u16 — FUN_080bb1c0 из FUN_081e0510, событие 1) и что показывает боковая панель.

  python3 -I stages/36-feedback-6/src/oracle_bld.py   → work/36-feedback-6/a/oracle-bld/result.json (+ снимки, game.tlog)

Ход (новая партия, всё — мышью, как человек; ближний вид):
  (1) кнопка Building Panel (371, 13) → сетка построек; значок Lumberyard (672, 58) → постройка в руке; щелчок (320, 500) —
      поставить. Снимок «placed»: что в боковой панели сразу после постановки (сетка или панель людей).
  (2) щелчок по стройке → снимок «site-1» (боковая панель); щелчок по своему рабу → «man»; снова по стройке → «site-2».
  (3) сетка щелчков по стройке и вокруг (шаг 12 × 10 пикс. мира): после каждого — хэндл выбранной постройки и человек под
      курсором (+0x40e44). Затем такая же сетка (шаг 16 × 10) по готовой лесопилке рядом, если видна.
  (4) F2 — дальний вид: сетка по стройке (шаг 3 × 2).
Только читаем память игры (структуры — stages/4-balance/out/structs.md); помощники сеанса — копия по образцу
stages/33-feedback-3/src/oracle_hit.py (чужой src не импортируем).
"""
import json, os, re, shutil, struct, subprocess, sys, time
from pathlib import Path

HERE = Path(__file__).resolve().parent
REPO = HERE.parents[2]
MAIN = Path.home() / 'workspace/theocracy'
ORACLE = REPO / 'stages/0-oracle/out'
WORK = MAIN / 'work/36-feedback-6/a'
OUT = WORK / 'oracle-bld'
RUNS = MAIN / 'work/0-oracle/runs'
STOP = MAIN / 'sprints/STOP'
CHROOT = MAIN / 'work/0-oracle/chroot'
FRAME_ADDR, MANS_ADDR, CURPROV_ADDR, MAN_SIZE = 0x84ca135, 0x85c1120, 0x865aa80, 0x20c  # 📖 olib этапа 8 / structs.md
BLDS_ADDR = 0x864a120  # buildingByIndex (structs.md «cBuilding»)
MAN_FIELDS = {'x': (0xeb, '<h'), 'y': (0xed, '<h'), 'tribe': (0xb2, '<B'), 'caste': (0xb3, '<B'), 'hp': (0x60, '<i'),
              'doing': (0x11c, '<i')}
TEMPLE, TEMPLE_CELL = 477, (43, 69)  # число: храм (Bossbld) провинции 25 init.dat и клетка внутри его следа — «опорная» постройка
SLAVE = 756  # число: свой раб, видный на старте (тот же номер у порта — repro-bld.mjs)
BLD_FIELDS = {'index': (0x17, '<H'), 'tribe': (0x3c, '<H'), 'x': (0x98, '<i'), 'y': (0x9c, '<i'), 'w': (0xa0, '<i'),
              'h': (0xa4, '<i'), 'stage': (0xa8, '<H'), 'uc': (0xb8, '<B')}
PROV = {'viewX': (0x40dc0, '<i'), 'viewY': (0x40dc4, '<i'), 'selMan': (0x40e44, '<H'), 'selBld': (0x40e74, '<H')}
WIN_Y = 30  # число: окно карты провинции — с y = 30 (под верхней полосой), x = 0


def log(*a):
    print(*a, flush=True)


def stop_check():
    if STOP.exists():
        txt = STOP.read_text().strip()
        if not txt or '36-feedback-6' in txt:
            sys.exit('STOP: стоп-файл, выходим')


def game_pid():
    for d in os.listdir('/proc'):
        if d.isdigit():
            try:
                if open(f'/proc/{d}/comm').read().strip() == 'theocracy.real' and os.readlink(f'/proc/{d}/root') == str(CHROOT):
                    return int(d)
            except OSError:
                pass
    return None


class Mem:
    def __init__(self, pid):
        self.f = os.open(f'/proc/{pid}/mem', os.O_RDONLY)

    def rd(self, a, n):
        return os.pread(self.f, n, a)

    def u32(self, a):
        return struct.unpack('<I', self.rd(a, 4))[0]

    def frame(self):
        return struct.unpack('<i', self.rd(FRAME_ADDR, 4))[0]

    def wait(self, n=2, timeout=10):
        f0, t0 = self.frame(), time.time()
        while self.frame() < f0 + n and time.time() - t0 < timeout:
            time.sleep(0.005)

    def prov(self):
        p = self.u32(CURPROV_ADDR)
        return {k: struct.unpack(f, self.rd(p + o, struct.calcsize(f)))[0] for k, (o, f) in PROV.items()} if p else None

    def blds(self, n=0x2000):
        out = {}
        for i, p in enumerate(struct.unpack(f'<{n}I', self.rd(BLDS_ADDR, 4 * n))):
            if p:
                b = self.rd(p, 0xc0)
                out[i] = {k: struct.unpack_from(f, b, o)[0] for k, (o, f) in BLD_FIELDS.items()}
        return out

    def men(self, n=2048):
        out = {}
        for i, p in enumerate(struct.unpack(f'<{n}I', self.rd(MANS_ADDR, 4 * n))):
            if p:
                b = self.rd(p, MAN_SIZE)
                out[i] = {k: struct.unpack_from(f, b, o)[0] for k, (o, f) in MAN_FIELDS.items()}
        return out


class Session:
    def __init__(self, rid):
        stop_check()
        self.dir = RUNS / rid
        if self.dir.is_dir():
            shutil.rmtree(self.dir)
        WORK.mkdir(parents=True, exist_ok=True)
        self.outf = WORK / f'{rid}.out'
        cmd = [str(ORACLE / 'run'), 'menu', 'prophecy', 'province', '--session', '--id', rid, '--mute', '--idle', '300', '--timeout', '3000']
        self.proc = subprocess.Popen(cmd, stdout=open(self.outf, 'w'), stderr=subprocess.STDOUT)
        t0 = time.time()
        while 'SESSION ' not in self.outf.read_text():
            if self.proc.poll() is not None or time.time() - t0 > 3600:
                raise RuntimeError(f'сеанс не открылся: {self.outf.read_text()[-2000:]}')
            time.sleep(1)
        pid = None
        for _ in range(20):
            pid = game_pid()
            if pid:
                break
            time.sleep(0.5)
        self.mem = Mem(pid)

    def live(self, *cmds):
        return subprocess.run([str(ORACLE / 'input'), '--live', *cmds], capture_output=True, text=True).returncode == 0

    def shot(self, name):
        r = subprocess.run([str(ORACLE / 'shot'), '--live', name], capture_output=True, text=True)
        p = r.stdout.strip().splitlines()[-1] if r.stdout.strip() else ''
        if p and Path(p).exists():
            shutil.copy(p, OUT / f'{name}.png')

    def quit(self):
        self.live('quit')
        try:
            self.proc.wait(180)
        except subprocess.TimeoutExpired:
            self.proc.kill()


def click(s, x, y):
    s.live(f'move {x} {y}', 'sleep 0.12', f'click {x} {y}', 'sleep 0.15')
    s.mem.wait(2)
    return s.mem.prov()


def cell_world(x, y, far):
    """Центр клетки карты в мире вида: ближний (x·96 − (y нечётн. ? 48 : 0) + 48, y·30); дальний — то же × 18/96, 12/60."""
    wx, wy = x * 96 - (48 if y & 1 else 0) + 48, y * 30
    return (wx * 18 // 96, wy * 12 // 60) if far else (wx, wy)


def grid(s, b, xs, ys, far):
    """Щелчки по точкам мира вида; экран = мир − камера + (0, 30). Выбор постройки щелчком мимо построек у оригинала НЕ
    снимается (FUN_081e0510: Clear — только люди), поэтому перед каждой точкой выбран храм (щелчок по его клетке):
    после щелчка B — выбрана постройка b, «-» — остался храм (мимо), #n — другая постройка."""
    rows = []
    for wy in ys:
        row = []
        for wx in xs:
            stop_check()
            p = s.mem.prov()
            sx, sy = wx - p['viewX'], wy - p['viewY'] + WIN_Y
            if not (2 <= sx < 630 and WIN_Y + 4 <= sy < 566):
                row.append('x')
                continue
            if p['selBld'] != TEMPLE:
                tx, ty = cell_world(*TEMPLE_CELL, far)
                q = click(s, tx - p['viewX'], ty - p['viewY'] + WIN_Y)
                if q['selBld'] != TEMPLE:
                    row.append('?')
                    continue
            q = click(s, sx, sy)
            row.append('B' if q['selBld'] == b else ('-' if q['selBld'] == TEMPLE else f'#{q["selBld"]}'))
            if q['selMan']:
                row[-1] += f'@{q["selMan"]}'
        rows.append({'wy': wy, 'row': row})
        log(f'{wy:6}', ' '.join(f'{c:>3}' for c in row))
    return {'xs': list(xs), 'rows': rows}


def main():
    if OUT.exists():
        shutil.rmtree(OUT)
    OUT.mkdir(parents=True)
    s = Session('e36-bld')
    m = s.mem
    res = {}
    try:
        s.live('sleep 1')
        res['start'] = m.prov()
        before = m.blds()
        # (1) постановка лесопилки мышью
        s.live('click 371 13', 'sleep 1.2')
        s.shot('grid')
        s.live('click 672 58', 'sleep 0.8', 'move 320 500', 'sleep 0.8')
        s.shot('ghost')
        s.live('click 320 500', 'sleep 1.5', 'move 330 560', 'sleep 0.5')
        s.shot('placed')
        after = m.blds()
        new = [i for i in after if i not in before]
        res['placed'] = {i: after[i] for i in new}
        res['afterPlace'] = m.prov()
        log('новые постройки:', res['placed'], 'после постановки:', res['afterPlace'])
        if not new:
            raise RuntimeError('постройка не поставлена')
        b = new[0]
        bb = after[b]
        p = m.prov()
        # центр клетки следа (строка y + 1 — внутри следа 2×2): x·96 − (y нечётн. ? 48 : 0) + 48, y·30 + 15 ❓ проверяется сеткой
        cx = bb['x'] * 96 - (48 if (bb['y'] + 1) & 1 else 0) + 48
        cy = (bb['y'] + 1) * 30
        sx, sy = cx - p['viewX'], cy - p['viewY'] + WIN_Y
        # (2) стройка → свой раб → стройка
        q = click(s, sx, sy)
        res['site1'] = {'at': [sx, sy], **q}
        s.live('move 330 560', 'sleep 0.4')
        s.shot('site-1')
        men = m.men()
        own = [(i, x) for i, x in men.items() if x['tribe'] == 0 and x['hp'] > 0]
        own.sort(key=lambda t: t[0] != SLAVE)
        pick = None
        for i, x in own:
            mx = x['x'] * 32 - (16 if x['y'] & 1 else 0) + 16 - p['viewX']
            my = x['y'] * 10 - p['viewY'] + WIN_Y - 12
            if 20 < mx < 600 and 60 < my < 540 and abs(mx - sx) > 60:
                pick = (i, mx, my)
                break
        if pick:
            q = click(s, pick[1], pick[2])
            res['man'] = {'man': pick[0], 'at': [pick[1], pick[2]], **q}
            s.live('move 330 560', 'sleep 0.4')
            s.shot('man')
            q = click(s, sx, sy)
            res['site2'] = {'at': [sx, sy], **q}
            s.live('move 330 560', 'sleep 0.4')
            s.shot('site-2')
        log('стройка / человек / стройка:', res.get('site1'), res.get('man'), res.get('site2'))
        # (2б) храм → земля (мимо построек и людей) → храм: снимается ли выбор постройки, что в панели
        tx, ty = cell_world(*TEMPLE_CELL, False)
        res['temple1'] = click(s, tx - p['viewX'], ty - p['viewY'] + WIN_Y)
        s.live('move 330 560', 'sleep 0.4')
        s.shot('temple-1')
        res['ground'] = {'at': [560, 300], **click(s, 560, 300)}
        s.live('move 330 560', 'sleep 0.4')
        s.shot('ground')
        res['temple2'] = click(s, tx - p['viewX'], ty - p['viewY'] + WIN_Y)
        s.live('move 330 560', 'sleep 0.4')
        s.shot('temple-2')
        log('храм / земля / храм:', res['temple1'], res['ground'], res['temple2'])
        # (3) сетка по стройке (ближний вид)
        bx0 = bb['x'] * 96 - (48 if bb['y'] & 1 else 0) + 48 - bb['h'] * 48
        by0 = bb['y'] * 30 - 30
        W, H = 48 * (bb['w'] + bb['h']), 30 * (bb['w'] + bb['h'])
        res['site'] = {'building': b, **bb, 'rect': [bx0, by0, W, H]}
        res['nearGrid'] = grid(s, b, range(bx0 - 16, bx0 + W + 16, 12), range(by0 - 90, by0 + H + 12, 10), False)
        s.shot('near-after')
        # готовая постройка рядом (если видна): ближайшая своя готовая к стройке
        done = [(i, x) for i, x in after.items() if x['tribe'] == 0 and x['uc'] == 0 and i != b]
        p = m.prov()
        vis = []
        for i, x in done:
            rx = x['x'] * 96 - (48 if x['y'] & 1 else 0) + 48 - x['h'] * 48 - p['viewX']
            ry = x['y'] * 30 - 30 - p['viewY'] + WIN_Y
            if rx > 10 and ry > 120 and rx + 48 * (x['w'] + x['h']) < 620 and ry + 30 * (x['w'] + x['h']) < 560:
                vis.append((i, x))
        if vis:
            i, x = vis[0]
            fx0 = x['x'] * 96 - (48 if x['y'] & 1 else 0) + 48 - x['h'] * 48
            fy0 = x['y'] * 30 - 30
            FW, FH = 48 * (x['w'] + x['h']), 30 * (x['w'] + x['h'])
            res['done'] = {'building': i, **x, 'rect': [fx0, fy0, FW, FH]}
            res['doneGrid'] = grid(s, i, range(fx0 - 16, fx0 + FW + 16, 16), range(fy0 - 90, fy0 + FH + 12, 12), False)
        # (4) дальний вид
        s.live('move 300 300', 'sleep 0.2', 'key F2', 'sleep 1.2')
        s.shot('far')
        res['farView'] = m.prov()
        # прямоугольник постройки в мире дальнего вида (FUN_081b0b00: клетка 18 × 12 ❓ — cellW2/cellH2) — сетка с запасом
        fx = bb['x'] * 18 - (9 if bb['y'] & 1 else 0) + 9 - bb['h'] * 9
        fy = bb['y'] * 6 - 6
        res['farGrid'] = grid(s, b, range(fx - 6, fx + 9 * (bb['w'] + bb['h']) + 6, 3), range(fy - 10, fy + 6 * (bb["w"] + bb["h"]) + 4, 2), True)
        s.shot('far-after')
    finally:
        (OUT / 'result.json').write_text(json.dumps(res, indent=1, ensure_ascii=False))
        s.quit()
        for f in ('game.tlog',):
            if (s.dir / f).exists():
                shutil.copy(s.dir / f, OUT / f)
        log('итог:', OUT / 'result.json')


if __name__ == '__main__':
    main()
