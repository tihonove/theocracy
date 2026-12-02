#!/usr/bin/env python3
"""Этап 41, кусок Г (критерии 14, 15): туман в памяти эталона (счётчики клеток, засветка построек, люди по племенам в клетке),
М3 «Scroll: N people are dead» и правая кнопка по стройке (посылка 0x1a / 0x12).

  python3 -I stages/41-verify-tails/src/g_oracle.py start     # новая партия → 25: туман, лесопилка, сетки правых щелчков, поход
  python3 -I stages/41-verify-tails/src/g_oracle.py m3        # М3 (before.tsg сцены m3 этапа 28) → автовход → вор hp 0 → исход
  python3 -I stages/41-verify-tails/src/g_oracle.py slice     # → stages/41-verify-tails/out/records-g/*.json
  python3 -I stages/41-verify-tails/src/g_oracle.py manifest  # → stages/41-verify-tails/out/manifest-part-g.sha256

Эталон — под блокировкой этапа 0 (сеанс `out/run … --session` берёт её сам). Жирное — ~/workspace/theocracy/work/41-verify-tails/g/.
Помощники сеанса и памяти — llib.py / late_oracle.py этапа 28 (вызываются как модуль, не правятся).

Что читается из памяти (structs.md этапа 4; cProvince — curProvince 0x865aa80):
  клетки карты prov+0x40044 (15 байт, индекс w·y + x + y/2; ширина +0x40048, высота +0x4004c): байт [0] — тип и флаги,
  u16 [4] & 0x1fff — сколько «глаз» видят клетку (FUN_08074e40; vslot46 0x81d3f20 — «клетка видна»), байт [0xe] — стороны
  тьмы, u32 [6] — по 4 бита на племя 0…7: сколько людей племени в клетке (cProvince::Appear 0x81d1a80: += 1 << 4·племя);
  постройка: +0x11 int — сколько видимых клеток следа (FUN_081b6540), +0x15 — засвечена (FUN_081b6310), +0x16 — поставлена;
  человек: +0x86 visionBase, +0xb0 vision (радиус тумана), +0xe0 hideTime, +0xe4 revealTime, +0xe8 «в лесу».
Правая кнопка (FUN_081e0510, событие 2, mouseState 0): человека под курсором нет — постройка в клетке (FUN_0813bde0) →
печать «NAME:(%p)[%s]» и посылка 0x1a, иначе «Press forced : %d» и 0x12 — так их и различаем в журнале игры.
Подмостки М3: hp вора (каста 31 племени 5) := 0 записью в память (единственная запись; Check 0x8219320 видит «вор не жив» →
complete 1 → Finish 0x82195c0 убивает невидимых и печатает «Scroll: N people are dead / live in visibility»).
"""
import base64, hashlib, json, os, re, shutil, struct, sys, time
from pathlib import Path

HERE = Path(__file__).resolve().parent
REPO = HERE.parents[2]
S28 = REPO / 'stages/28-verify-late/src'
sys.path.insert(0, str(S28))
import llib  # noqa: E402
llib.WORK = llib.MAIN / 'work/41-verify-tails/g'
import late_oracle as L  # noqa: E402

MAIN = llib.MAIN
WG = llib.WORK
L.SC = WG / 'scenes'
OUT = REPO / 'stages/41-verify-tails/out'
RECS = OUT / 'records-g'
MANIFEST = OUT / 'manifest-part-g.sha256'
W28 = MAIN / 'work/28-verify-late/scenes'
log = llib.log

CELLS, MAP_W, MAP_H = 0x40044, 0x40048, 0x4004c        # cProvince: клетки карты, ширина, высота (structs.md)
SEL_MAN, VIEW_X, VIEW_Y, SEL_BLD = 0x40e44, 0x40dc0, 0x40dc4, 0x40e74
CELL = 15
WIN_Y = 30
MANF = {'index': (0x96, '<H'), 'tribe': (0xb2, '<B'), 'caste': (0xb3, '<B'), 'hp': (0x60, '<i'), 'prov': (0xc4, '<I'),
        'building': (0xe9, '<H'), 'x': (0xeb, '<h'), 'y': (0xed, '<h'), 'doing': (0x11c, '<i'), 'visionBase': (0x86, '<b'),
        'vision': (0xb0, '<B'), 'hideTime': (0xe0, '<i'), 'revealTime': (0xe4, '<i'), 'inForest': (0xe8, '<B'),
        'mode': (0x104, '<i')}
BLDF = {'index': (0x17, '<H'), 'tribe': (0x3c, '<H'), 'x': (0x98, '<i'), 'y': (0x9c, '<i'), 'w': (0xa0, '<i'), 'h': (0xa4, '<i'),
        'stage': (0xa8, '<H'), 'uc': (0xb8, '<B'), 'seen': (0x11, '<i'), 'lit': (0x15, '<B'), 'placed': (0x16, '<B'),
        'prov': (0x38, '<I'), 'namePtr': (0xb4, '<I')}


def rle(vals):
    """[v, v, v, w] → 'v*3,w' (короткая запись массива клеток)."""
    out, i = [], 0
    while i < len(vals):
        j = i
        while j < len(vals) and vals[j] == vals[i]:
            j += 1
        out.append(f'{vals[i]}*{j - i}' if j - i > 1 else str(vals[i]))
        i = j
    return ','.join(out)


class G:
    """Чтение тумана и людей текущей провинции (память только читается; write — подмостки М3)."""

    def __init__(self, s):
        self.s, self.m = s, s.mem

    def P(self):
        return self.m.u32(llib.CURPROV_ADDR)

    def i32(self, a):
        return struct.unpack('<i', self.m.read(a, 4))[0]

    def prov(self):
        P = self.P()
        return dict(viewX=self.i32(P + VIEW_X), viewY=self.i32(P + VIEW_Y),
                    selMan=struct.unpack('<H', self.m.read(P + SEL_MAN, 2))[0],
                    selBld=struct.unpack('<H', self.m.read(P + SEL_BLD, 2))[0])

    def cells(self):
        P = self.P()
        W, H, base = self.i32(P + MAP_W), self.i32(P + MAP_H), self.m.u32(P + CELLS)
        n = W * H + H // 2
        raw = self.m.read(base, n * CELL)
        cnt, sides, kind, men = [], [], [], {}
        for i in range(n):
            o = i * CELL
            cnt.append(struct.unpack_from('<H', raw, o + 4)[0] & 0x1fff)
            sides.append(raw[o + 0xe])
            kind.append(raw[o])
            v = struct.unpack_from('<I', raw, o + 6)[0]
            if v:
                men[i] = v
        return dict(W=W, H=H, count=cnt, sides=sides, kind=kind, tribeMen=men)

    def men(self):
        P = self.P()
        out = {}
        for i, p in enumerate(self.m.man_ptrs()):
            if not p:
                continue
            try:
                b = self.m.read(p, 0x20c)
            except OSError:
                continue
            d = {k: struct.unpack_from(f, b, o)[0] for k, (o, f) in MANF.items()}
            if d.pop('prov') != P:
                continue
            out[i] = d
        return out

    def blds(self):
        P = self.P()
        raw = self.m.read(llib.BLDS_ADDR, 4 * 0x2000)
        out = {}
        for i, p in enumerate(struct.unpack('<8192I', raw)):
            if not p:
                continue
            try:
                b = self.m.read(p, 0xc0)
            except OSError:
                continue
            d = {k: struct.unpack_from(f, b, o)[0] for k, (o, f) in BLDF.items()}
            if d.pop('prov') != P:
                continue
            try:
                d['name'] = self.m.read(d.pop('namePtr'), 40).split(b'\0')[0].decode('latin1')
            except OSError:
                d['name'] = None
            out[i] = d
        return out

    def dump(self, tag):
        """Снимок в одном кадре (кадр до и после чтения совпали; иначе повтор)."""
        for _ in range(8):
            f0 = self.m.frame()
            c, mm, bb = self.cells(), self.men(), self.blds()
            f1 = self.m.frame()
            if f0 == f1:
                break
        d = dict(tag=tag, frame=[f0, f1], rng=llib.rng(self.m), prov=self.prov(), cells=c, men=mm, blds=bb)
        (WG / 'dumps').mkdir(parents=True, exist_ok=True)
        (WG / 'dumps' / f'{tag}.json').write_text(json.dumps(d, separators=(',', ':')))
        vis = sum(1 for v in c['count'] if v)
        lit = sum(1 for b in bb.values() if b['lit'])
        log(f'  снимок {tag}: кадр {f0}/{f1}, клеток видно {vis} из {len(c["count"])}, построек {len(bb)} (засвечено {lit}), людей {len(mm)}')
        return d

    def poke_i32(self, addr, v):
        fd = os.open(f'/proc/{self.m.pid}/mem', os.O_RDWR)
        try:
            os.pwrite(fd, struct.pack('<i', v), addr)
        finally:
            os.close(fd)


# ---------------------------------------------------------------- правая кнопка (кр. 15)
NAME = re.compile(r'NAME:\((0x[0-9a-f]+|\(nil\))\)\[([^\]]*)\]')


def bld_ptrs(m):
    raw = m.read(llib.BLDS_ADDR, 4 * 0x2000)
    return {p: i for i, p in enumerate(struct.unpack('<8192I', raw)) if p}


def rclick(s, g, x, y, ptrs):
    """Правый щелчок в точку экрана: человек под курсором (+0x40e44) до щелчка; что напечатал обработчик — 'B<номер>' (0x1a),
    'G' (0x12, «Press forced»), '@<человек>' (под курсором человек — ветка людей, не сверяем), '?' — нет строки."""
    s.live(f'move {x} {y}', 'sleep 0.12')
    s.wait_frames(2, timeout=3)
    sel = g.prov()['selMan']
    p0 = len(s.log())
    s.live(f'rclick {x} {y}', 'sleep 0.12')
    t0 = time.time()
    txt = ''
    while time.time() - t0 < 1.5:
        txt = s.log()[p0:]
        if 'NAME:' in txt or 'Press forced' in txt:
            break
        time.sleep(0.03)
    m = NAME.search(txt)
    if sel:
        r = f'@{sel}'
    elif m:
        p = int(m.group(1), 16) if m.group(1).startswith('0x') else 0
        r = f'B{ptrs.get(p, "?")}'
    elif 'Press forced' in txt:
        r = 'G'
    else:
        r = '?'
    return r


def rgrid(s, g, xs, ys):
    """Сетка правых щелчков по точкам мира вида (экран = мир − камера + (0, 30))."""
    ptrs = bld_ptrs(s.mem)
    rows = []
    for wy in ys:
        row = []
        for wx in xs:
            llib.stop_check()
            p = g.prov()
            sx, sy = wx - p['viewX'], wy - p['viewY'] + WIN_Y
            if not (2 <= sx < 630 and WIN_Y + 4 <= sy < 566):
                row.append('x')
                continue
            row.append(rclick(s, g, sx, sy, ptrs))
        rows.append({'wy': wy, 'row': row})
        log(f'{wy:6}', ' '.join(f'{c:>5}' for c in row))
    return {'xs': list(xs), 'rows': rows}


def start():
    """Новая партия → 25 (ближний вид). Снимки тумана: старт; после постановки лесопилки (как этап 36: Building Panel →
    Lumberyard → (320, 500)); сетки правых щелчков (никто не выделен — люди не идут): по стройке (шаг 12 × 10), по готовой
    постройке рядом (16 × 12), F2 — по стройке (3 × 2); F2 обратно (F1); затем поход: рамка воинов, правый щелчок (450, 470) —
    снимки тумана по ходу (каждые ~1 с) и после."""
    out = WG / 'start'
    shutil.rmtree(out, ignore_errors=True)
    out.mkdir(parents=True)
    s = llib.Session(f'g41-start-{int(time.time())}', scen=('menu', 'prophecy', 'province'), idle=600)
    g = G(s)
    res = {}
    try:
        s.live('sleep 1')
        g.dump('start-0')
        before = set(g.blds())
        s.live('click 371 13', 'sleep 1.2', 'click 672 58', 'sleep 0.8', 'move 320 500', 'sleep 0.8', 'click 320 500',
               'sleep 1.5', 'move 330 560', 'sleep 0.5')
        d = g.dump('placed')
        new = [int(i) for i in d['blds'] if int(i) not in before]
        if not new:
            raise RuntimeError('постройка не поставлена')
        b = new[0]
        bb = d['blds'][b]
        res['site'] = dict(building=b, **{k: bb[k] for k in ('x', 'y', 'w', 'h', 'stage', 'uc', 'tribe')})
        res['afterPlace'] = g.prov()
        # (1) сетка по стройке, ближний вид — те же точки, что сетка левой кнопки этапа 36 (oracle_bld.py)
        bx0 = bb['x'] * 96 - (48 if bb['y'] & 1 else 0) + 48 - bb['h'] * 48
        by0 = bb['y'] * 30 - 30
        W, H = 48 * (bb['w'] + bb['h']), 30 * (bb['w'] + bb['h'])
        res['nearGrid'] = rgrid(s, g, range(bx0 - 16, bx0 + W + 16, 12), range(by0 - 90, by0 + H + 12, 10))
        s.shot('near-after')
        # (2) готовая своя постройка рядом (видна целиком)
        p = g.prov()
        done = [(i, x) for i, x in g.blds().items() if x['tribe'] == 0 and x['uc'] == 0 and i != b]
        for i, x in done:
            rx = x['x'] * 96 - (48 if x['y'] & 1 else 0) + 48 - x['h'] * 48 - p['viewX']
            ry = x['y'] * 30 - 30 - p['viewY'] + WIN_Y
            if rx > 10 and ry > 120 and rx + 48 * (x['w'] + x['h']) < 620 and ry + 30 * (x['w'] + x['h']) < 560:
                fx0 = x['x'] * 96 - (48 if x['y'] & 1 else 0) + 48 - x['h'] * 48
                fy0 = x['y'] * 30 - 30
                FW, FH = 48 * (x['w'] + x['h']), 30 * (x['w'] + x['h'])
                res['done'] = dict(building=i, **{k: x[k] for k in ('x', 'y', 'w', 'h', 'stage', 'uc', 'tribe', 'name')})
                res['doneGrid'] = rgrid(s, g, range(fx0 - 16, fx0 + FW + 16, 16), range(fy0 - 90, fy0 + FH + 12, 12))
                break
        # (3) дальний вид
        s.live('move 300 300', 'sleep 0.2', 'key F2', 'sleep 1.2')
        s.shot('far')
        res['farView'] = g.prov()
        fx = bb['x'] * 18 - (9 if bb['y'] & 1 else 0) + 9 - bb['h'] * 9
        fy = bb['y'] * 6 - 6
        res['farGrid'] = rgrid(s, g, range(fx - 6, fx + 9 * (bb['w'] + bb['h']) + 6, 3), range(fy - 10, fy + 6 * (bb['w'] + bb['h']) + 4, 2))
        s.live('move 300 300', 'sleep 0.2', 'key F1', 'sleep 1.2')
        res['nearView'] = g.prov()
        g.dump('grids')
        # (4) поход: рамка воинов (сценарий march этапа 0), правый щелчок (450, 470); снимки тумана по ходу
        s.live('move 400 560', 'sleep 0.5', 'move 25 185', 'sleep 0.3', 'down', 'sleep 0.2', 'move 100 250', 'sleep 0.2',
               'move 200 320', 'sleep 0.2', 'move 310 375', 'sleep 0.5', 'up', 'sleep 1', 'move 400 560', 'sleep 0.5')
        s.shot('march-selected')
        s.live('rclick 450 470')
        for k in range(8):
            s.live('sleep 1')
            g.dump(f'walk-{k}')
        s.live('move 400 560', 'sleep 0.5')
        s.shot('walk-after')
    except Exception as e:
        res['err'] = repr(e)
        log('ОШИБКА', repr(e))
    finally:
        (out / 'result.json').write_text(json.dumps(res, indent=1, ensure_ascii=False))
        try:
            s.quit()
        finally:
            for f in ('game.log', 'game.tlog'):
                if (s.dir / f).exists():
                    shutil.copy(s.dir / f, out / f)
            for p in s.dir.glob('*.png'):
                shutil.copy(p, out / p.name)
    log('итог:', out / 'result.json')


# ---------------------------------------------------------------- М3 (кр. 14)
SCROLL = re.compile(r'Scroll: (\d+) people are dead\.\s*\n.*?Scroll: (\d+) people are live in visibility', re.S)


def m3_inside(s, where, wait=3.0):
    """Автовход М3 в 28: окна, 2 с; снимок A; hp вора := 0; ждать «Scroll: …» (кадр); снимок B; выход."""
    Dd = s.dir_scene
    g = G(s)
    L.dismiss_scrolls(s, where)
    s.live('sleep 2')
    L.dismiss_scrolls(s, where)
    a = g.dump('m3-A')
    thief = [i for i, v in a['men'].items() if v['tribe'] == 5 and v['caste'] == 31 and v['hp'] > 0]
    s.ev('m3pre', thief=thief, aframe=a['frame'])
    if not thief:
        raise RuntimeError('вора нет')
    ptr = s.mem.man_ptrs()[thief[0]]
    p0 = len(s.log())
    fpoke = s.mem.frame()
    g.poke_i32(ptr + 0x60, 0)
    seen = []
    t0, fdone = time.time(), None
    while time.time() - t0 < 10:      # снимки людей по кадрам до исхода (видно, когда Finish убрал невидимых)
        f = s.mem.frame()
        if not seen or seen[-1][0] != f:
            alive5 = sorted(i for i, v in g.men().items() if v['tribe'] == 5 and v['hp'] > 0 and v['doing'] not in (2, 10))
            seen.append((f, alive5))
        if SCROLL.search(s.log()[p0:]):
            fdone = s.mem.frame()
            break
        time.sleep(0.003)
    m = SCROLL.search(s.log()[p0:])
    b = g.dump('m3-B')
    s.ev('m3post', poke=fpoke, done=fdone, dead=int(m.group(1)) if m else None, live=int(m.group(2)) if m else None,
         alive5=[[f, n] for f, n in seen[:: max(1, len(seen) // 40)]] + [list(seen[-1])] if seen else [])
    (Dd / 'm3-alive5.json').write_text(json.dumps(seen, separators=(',', ':')))
    L.dismiss_scrolls(s, where)
    s.live(f'sleep {wait}')
    s.shot(f'inside-{where}', park=(400, 560))
    out = L.exit_province(s)
    s.ev('exited', where=where, log=out[-40:], mh=s.mh(), owners=llib.owners(s.mem))


L.inside = m3_inside
SCENES = {
    'g-m3': dict(desc='М3 успех с туманом: before.tsg сцены m3 этапа 28 (28 игроку + 10 мечников) → сутки → `date` → брифинг → '
                      'автовход в 28 → hp вора 0 (подмостки) → Finish: невидимые Teotitlan умирают («Scroll: N people are dead») → выход',
                 base=W28 / 'm3' / 'before.tsg', prep=None,
                 run=[('days', 1), ('date_rel', 3, -2), ('until_mission', 3, 'complete', 1), ('days', 1)]),
}
L.SCENES.update(SCENES)


def run_scene(sid):
    sc = SCENES[sid]
    Dd = L.fresh(sid)
    js = f'r.msPerDay = {L.MS_PER_DAY};'
    L.edit_tsg(sc['base'], Dd / 'base.tsg', js)
    (Dd / 'scene.json').write_text(json.dumps(dict(id=sid, desc=sc['desc'], base=str(Path(sc['base']).relative_to(MAIN)),
                                                   edited=js, prep=sc['prep'], run=sc['run']), ensure_ascii=False, indent=1) + '\n')
    orig = L.load_session

    def ls(rid, src, idle=900):
        s = orig(rid.replace('s28-', 's41g-'), src, idle)
        s.sid = sid
        return s
    L.load_session = ls
    try:
        L.put(Dd / 'base.tsg', Dd / 'before.tsg')
        L.session(sid, Dd, 'run', Dd / 'before.tsg', sc['run'], True)
        for p in (WG / 'dumps').glob('m3-*.json'):
            shutil.copy(p, Dd / p.name)
    finally:
        L.load_session = orig


# ---------------------------------------------------------------- срезы для тестов порта
MANF_OUT = ('index', 'tribe', 'caste', 'hp', 'building', 'x', 'y', 'doing', 'visionBase', 'vision', 'hideTime', 'revealTime',
            'inForest', 'mode')


def fog_rec(d):
    c = d['cells']
    return dict(tag=d['tag'], frame=d['frame'], prov=d['prov'], W=c['W'], H=c['H'], count=rle(c['count']), sides=rle(c['sides']),
                tribeMen={str(k): v for k, v in c['tribeMen'].items()},
                menKeys=list(MANF_OUT), men=[[v[k] for k in MANF_OUT] for v in d['men'].values()],
                blds={str(i): {k: v for k, v in b.items()} for i, b in d['blds'].items()})


def slice_all():
    RECS.mkdir(parents=True, exist_ok=True)
    st = WG / 'start'
    if (st / 'result.json').exists():
        r = json.loads((st / 'result.json').read_text())
        (RECS / 'rclick.json').write_text(json.dumps(r, separators=(',', ':')) + '\n')
        dumps = {}
        for tag in ('start-0', 'placed', 'grids', *[f'walk-{k}' for k in range(0, 8, 2)]):
            p = WG / 'dumps' / f'{tag}.json'
            if p.exists():
                dumps[tag] = fog_rec(json.loads(p.read_text()))
        (RECS / 'fog-25.json').write_text(json.dumps(dumps, separators=(',', ':')) + '\n')
        log('rclick.json, fog-25.json:', list(dumps))
    sc = L.SC / 'g-m3'
    if (sc / 'run.json').exists():
        run = json.loads((sc / 'run.json').read_text())
        ev = {e['kind']: e for e in run['events'] if e['kind'] in ('m3pre', 'm3post')}
        rec = dict(events=ev, steps=run['steps'], log=[l for l in (sc / 'run-game.log').read_text(errors='replace').splitlines()
                                                         if 'Scroll' in l or 'Nincs' in l][:10])
        for tag in ('m3-A', 'm3-B'):
            p = sc / f'{tag}.json'
            if p.exists():
                rec[tag] = fog_rec(json.loads(p.read_text()))
        (RECS / 'm3.json').write_text(json.dumps(rec, separators=(',', ':')) + '\n')
        log('m3.json')


def lab_desc(sid='g-m3'):
    Dd = L.SC / sid
    sc = json.loads((Dd / 'scene.json').read_text())
    files = {'X': Dd / 'before.tsg', 'after': Dd / 'after.tsg'}
    d = dict(name=f'g41/{sid}', description=f'Этап 41 (кусок Г): {sc["desc"]}. X — сохранение эталона перед сценой (before.tsg), '
                                             f'after — после прогона эталона (М3 выполнена: 4 видимых Teotitlan живы).',
             origin='oracle', recreate=f'python3 -I stages/41-verify-tails/src/g_oracle.py m3 && python3 -I stages/41-verify-tails/src/g_oracle.py lab',
             files={k: dict(file=str(p.relative_to(MAIN / 'work')), sha256=L.sha(p)) for k, p in files.items() if p.exists()})
    (REPO / 'port/states/battles' / f'g41-{sid}.json').write_text(json.dumps(d, ensure_ascii=False, indent=1) + '\n')
    log(f'g41/{sid}: {list(d["files"])}')


def manifest():
    rows = [f'{L.sha(p)}  {p.relative_to(MAIN)}' for p in sorted(WG.rglob('*')) if p.is_file() and '_in' not in p.parts
            and '_sessions' not in p.parts]
    MANIFEST.write_text('\n'.join(rows) + '\n')
    log(f'{len(rows)} файлов → {MANIFEST}')


if __name__ == '__main__':
    cmd = sys.argv[1] if len(sys.argv) > 1 else 'list'
    if cmd == 'start':
        start()
    elif cmd == 'm3':
        run_scene('g-m3')
    elif cmd == 'slice':
        slice_all()
    elif cmd == 'lab':
        lab_desc()
    elif cmd == 'manifest':
        manifest()
    else:
        print(__doc__)
