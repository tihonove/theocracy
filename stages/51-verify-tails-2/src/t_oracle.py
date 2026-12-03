#!/usr/bin/env python3
"""Этап 51, кусок Т (критерии 12, 13): туман войны по событиям и читатели Man_IsVisibleToPlayer — сцены эталона в формате
этапа 27 (trace.jsonl, rnd.jsonl, meta.json, start.tsg); порт сверяет их стендом port/tests/lib/magic-exact.ts.

  python3 -I stages/51-verify-tails-2/src/t_oracle.py run <сцена> [<сцена>…]   # съёмка (блокировка эталона — на сцену)
  python3 -I stages/51-verify-tails-2/src/t_oracle.py list
  python3 -I stages/51-verify-tails-2/src/t_oracle.py slice      # → stages/51-verify-tails-2/out/records-t/t51.json (в git)
  python3 -I stages/51-verify-tails-2/src/t_oracle.py manifest   # → stages/51-verify-tails-2/out/manifest-part-t.sha256
  python3 -I stages/51-verify-tails-2/src/t_oracle.py check      # work/ против манифеста

Стенд — съёмщик этапа 27 (stages/27-verify-magic/src/magic_oracle.py: MagicTracer, Ctx, scene, analyse) — вызывается как
модуль, не правится (как v_oracle.py этапа 41): подменяются каталог записей (work/51-verify-tails-2/t/spells), подготовка
start.tsg (правка кодеком порта: edit-tsg.ts — копия в этой папке) и трассировщик: к снимку кадра добавлены постройки
провинции (+0x11 — видимых клеток следа, FUN_081b6540; +0x15 — засвечена, FUN_081b6310; +0x16 — поставлена) и счётчики
глаз клеток карты (u16 [4] & 0x1fff) в окне сцены, у людей — радиус тумана +0xb0 и hideTime/revealTime (+0xe0/+0xe4).

Сцены:
  • t-fogwalk* (кр. 12): провинция 25 «чужая» — все постройки и люди, кроме жреца №280, — племени 3 (отношение 0: не свои,
    не война); две новые постройки Mstore (2×2) вплотную; жрец (единственный глаз игрока) идёт мимо них правым щелчком.
  • t-*  (кр. 13): цель или заклинатель в тумане — см. SCENES.
"""
import hashlib, json, os, re, struct, sys, time
from pathlib import Path

HERE = Path(__file__).resolve().parent
REPO = HERE.parents[2]
sys.path.insert(0, str(REPO / 'stages/27-verify-magic/src'))
import olib27  # noqa: E402
import magic_oracle as M  # noqa: E402

MAIN = olib27.MAIN
WT = MAIN / 'work/51-verify-tails-2/t'
olib27.WORK = WT
M.OUT = WT / 'spells'
OUTD = REPO / 'stages/51-verify-tails-2/out'
RECS = OUTD / 'records-t'
MANIFEST = OUTD / 'manifest-part-t.sha256'
SETUP9 = MAIN / 'work/9-magic/spells/setup'
log = olib27.log

CELLS, MAP_W, MAP_H, CELL = 0x40044, 0x40048, 0x4004c, 15     # cProvince: клетки карты (structs.md; g_oracle.py этапа 41)
M.MAN_FIELDS.update(vision=(0xb0, '<B'), visionBase=(0x86, '<b'), revealTime=(0xe4, '<i'), inForest=(0xe8, '<B'),
                    appeared=(0x95, '<B'))
M.TFIELDS |= {'vision', 'visionBase', 'revealTime', 'inForest', 'appeared'}


def base_tsg(sc):
    b = sc['base']
    return Path(b) if '/' in str(b) else SETUP9 / b / 'start.tsg'


def edit_tsg(src, dst, js):
    """Правка .tsg кодеком порта (edit-tsg.ts — копия этапа 41 в этой папке)."""
    import subprocess
    r = subprocess.run(['node', '--import', './register.mjs', 'edit-tsg.ts', str(src), str(dst), js], cwd=HERE,
                       capture_output=True, text=True)
    if r.returncode:
        raise RuntimeError(r.stderr[-2000:])


def prepare(name):
    sc = M.SCENES[name]
    D = M.OUT / name
    D.mkdir(parents=True, exist_ok=True)
    edit_tsg(base_tsg(sc), D / 'start.tsg', M.mana_js(sc.get('mana', 1000)) + sc.get('js', ''))


M.prepare = prepare


class FogTracer(M.MagicTracer):
    """MagicTracer этапа 27 + постройки текущей провинции (+0x11, +0x15, +0x16) и счётчики клеток окна `win`."""
    win = None

    def __init__(self, mem):
        self.bptr = None
        super().__init__(mem)

    def _blds(self, P):
        if self.bptr is None or self.bptr[0] != P:
            raw = self.mem.read(olib27.BLDS_ADDR, 4 * 0x2000)
            ptrs = {}
            for i, p in enumerate(struct.unpack('<8192I', raw)):
                if p and struct.unpack('<I', self.mem.read(p + 0x38, 4))[0] == P:
                    ptrs[i] = p
            self.bptr = (P, ptrs)
        out = {}
        for i, p in self.bptr[1].items():
            b = self.mem.read(p + 0x11, 6)
            out[i] = [struct.unpack_from('<i', b, 0)[0], b[4], b[5]]
        return out

    def _cells(self, P):
        if not FogTracer.win:
            return None
        x0, y0, x1, y1 = FogTracer.win
        W = struct.unpack('<i', self.mem.read(P + MAP_W, 4))[0]
        base = self.mem.u32(P + CELLS)
        rows = []
        for y in range(y0, y1):
            i0 = W * y + x0 + (y >> 1)
            raw = self.mem.read(base + i0 * CELL, (x1 - x0) * CELL)
            rows.append([struct.unpack_from('<H', raw, k * CELL + 4)[0] & 0x1fff for k in range(x1 - x0)])
        return rows

    NODE = {22: (9, 0xd, 0x14), 30: (8, 0xc, 0x10)}   # Nature4 / Soul6: узел — x, y, next (vslot8/9, SelectVictim)

    def _nodes(self):
        """Узлы списка жертв Nature4/Soul6 (+0x3d8 effectList, шаг +0x3e0): [номер жертвы, кадр +4, x, y] по объекту ufoList."""
        out = {}
        for k, d in enumerate(self.mem.spells()):
            if d['no'] not in self.NODE:
                continue
            ox, oy, on = self.NODE[d['no']]
            head, _, step = struct.unpack('<IIi', self.mem.read(d['ptr'] + 0x3d8, 12))
            lst, node, n = [], head, 0
            while node and n < 256:
                b = self.mem.read(node, on + 4)
                lst.append([struct.unpack_from('<H', b, 0)[0], struct.unpack_from('<i', b, 4)[0],
                            struct.unpack_from('<i', b, ox)[0], struct.unpack_from('<i', b, oy)[0]])
                node, n = struct.unpack_from('<I', b, on)[0], n + 1
            out[str(k)] = dict(step=step, nodes=lst)
        return out

    def _snap(self):
        s = super()._snap()
        if s is None:
            return None
        P = self.mem.u32(olib27.CURPROV_ADDR)
        s['blds'] = self._blds(P)
        nodes = self._nodes()
        if nodes:
            s['nodes'] = nodes
        c = self._cells(P)
        if c is not None:
            s['cells'] = c
        return s


M.MagicTracer = FogTracer


# ---------------------------------------------------------------- шаги
def cdist(a, b):
    dx, dy = abs(a[0] - b[0]), abs(a[1] - b[1]) // 2
    return abs(dx - dy) + min(dx, dy)


def move_man(c, man, cell):
    """Щелчок по человеку и правый щелчок по клетке, пока у него не появится приказ «идти» (userCmd 1) или не сменится
    цель-точка (как v_oracle.py этапа 41 move_priest)."""
    tries = []
    for k in range(4):
        sx, sy = M.scr_cell(c.m, *cell)
        c.select(man)
        before = c.m.men({man}, fields={'userCmd', 'destX', 'destY', 'mode'})[man]
        c.s.mark()
        f0 = c.m.frame()
        c.s.live(f'move {sx} {sy}', 'sleep 0.3', f'rclick {sx} {sy}')
        fc = c.m.frame()
        time.sleep(0.6)
        v = c.m.men({man}, fields={'userCmd', 'destX', 'destY', 'mode', 'x', 'y'})[man]
        ok = (v['userCmd'] != before['userCmd'] and v['userCmd'][:2] == '01') or (v['destX'], v['destY']) != (before['destX'], before['destY'])
        tries.append(dict(cell=list(cell), screen=[sx, sy], frameKey=[f0, f0], frameClick=fc, accepted=ok, now=v))
        if ok:
            break
    return c.ev('move', man=man, tries=tries, accepted=bool(tries and tries[-1].get('accepted')))


def wait_stop(c, man, timeout=60, idle=40):
    """Ждать, пока человек дойдёт (mode ≠ 0) и ещё `idle` кадров."""
    t0 = time.time()
    while time.time() - t0 < timeout:
        v = c.m.men({man}, fields={'mode'})[man]
        if v['mode'] != 0:
            break
        time.sleep(0.2)
    c.s.wait_frames(idle, timeout=30)


def far_xy(c, x, y):
    """Точка экрана клетки людей в дальнем виде (середина рамки FUN_080992d0, как far_hover)."""
    pv = c.m.prov()
    return 6 * x - (3 if y % 2 else 0) + 3 - pv['viewX'], 2 * y - 1 - pv['viewY'] + 30


def move_man_far(c, man, cell):
    """Выделить человека (ближний вид), F2, правый щелчок по клетке в дальнем виде — пока не появится приказ «идти»."""
    c.select(man)
    c.s.live('move 320 300', 'sleep 0.2', 'key F2', 'sleep 1.2')
    c.ev('key', key='F2')
    tries = []
    for k in range(4):
        sx, sy = far_xy(c, *cell)
        if not (4 <= sx <= 630 and 36 <= sy <= 560):
            raise RuntimeError(f'клетка {cell} вне окна дальнего вида: {sx},{sy}')
        before = c.m.men({man}, fields={'userCmd', 'destX', 'destY', 'mode'})[man]
        c.s.mark()
        f0 = c.m.frame()
        c.s.live(f'move {sx} {sy}', 'sleep 0.3', f'rclick {sx} {sy}')
        fc = c.m.frame()
        time.sleep(0.6)
        v = c.m.men({man}, fields={'userCmd', 'destX', 'destY', 'mode', 'x', 'y'})[man]
        ok = (v['userCmd'] != before['userCmd'] and v['userCmd'][:2] == '01') or (v['destX'], v['destY']) != (before['destX'], before['destY'])
        tries.append(dict(cell=list(cell), screen=[sx, sy], frameKey=[f0, f0], frameClick=fc, accepted=ok, now=v))
        if ok:
            break
    return c.ev('move', man=man, tries=tries, accepted=bool(tries and tries[-1].get('accepted')))


def act_walk(target, win):
    def fn(c, tr):
        FogTracer.win = win
        c.ev('win', win=list(win))
        c.wait(1)
        move_man_far(c, M.PRIEST, target)
        wait_stop(c, M.PRIEST, timeout=90)
        c.ev('end', priest=M.man_xy(c.m, M.PRIEST))
    return fn


# ---------------------------------------------------------------- сцены
MAN_TO_CELL = [(0, 0), (0, 0), (0, 0), (0, 0), (0, 1), (0, 0), (0, 0), (0, 0), (0, 1), (0, 0), (1, 1), (0, 0),
               (0, 1), (0, 1), (1, 1), (0, 0), (0, 1), (0, 2), (1, 1), (0, 0), (0, 1), (0, 2), (0, 2), (0, 0)]   # DAT_0865a420


def man_cell(x, y):
    """Клетка карты под клеткой людей (FUN_080759b0, Man_IsVisibleToPlayer: таблица DAT_0865a420)."""
    t = MAN_TO_CELL[x % 3 + (y % 6) * 4]
    return x // 3 + t[0], (y // 6) * 2 + t[1]


def map_counts(m):
    """Счётчики глаз всех клеток карты текущей провинции (u16 [4] & 0x1fff) и ширина W."""
    P = m.u32(olib27.CURPROV_ADDR)
    W, H = struct.unpack('<ii', m.read(P + MAP_W, 8))
    n = W * H + H // 2
    raw = m.read(m.u32(P + CELLS), n * CELL)
    return W, [struct.unpack_from('<H', raw, i * CELL + 4)[0] & 0x1fff for i in range(n)]


SEL_MAN = 0x40e44   # cProvince: человек под курсором (FUN_081dd510 / FUN_081dd990, 0x81dd942 / 0x81dddc2)


def hover_pick(c, n=6, only=None):
    """Чужие стоящие на карте люди на экране: по `n` в тумане (счётчик клетки 0) и видимых."""
    W, cnt = map_counts(c.m)
    fog, seen = [], []
    for i, v in c.m.men(fields={'tribe', 'x', 'y', 'doing', 'hp', 'building', 'caste'}).items():
        if (only and i not in only) or v['tribe'] == 0 or v['building'] or v['hp'] <= 0 or v['doing'] not in (0, 3) or v['x'] < 0:
            continue
        sx, sy = M.scr(c.m, v['x'], v['y'])
        if not (40 <= sx <= 600 and 90 <= sy <= 540):
            continue
        X, Y = man_cell(v['x'], v['y'])
        k = cnt[W * Y + X + (Y >> 1)]
        h = c.m.men({i}, fields={'hide', 'revealTime'})[i]
        (seen if k and not h['hide'] else fog).append((i, v, k))   # на виду: клетка видна и не в засаде (Man_IsVisibleToPlayer 0)
    return fog[:n], seen[:n]


def hover(c, i, dy=0):
    """Курсор на фигуру человека `i` (точка у ступней − dy): что игра считает человеком под курсором (+0x40e44)."""
    P = c.m.u32(olib27.CURPROV_ADDR)
    v = c.m.men({i}, fields={'x', 'y', 'doing', 'dir', 'frame', 'endFrame'})[i]
    x, y = M.scr(c.m, v['x'], v['y'])
    y += dy
    c.s.live(f'move {x} {y}', 'sleep 0.25')
    c.s.wait_frames(3, timeout=5)
    f0 = c.m.frame()
    sel = struct.unpack('<H', c.m.read(P + SEL_MAN, 2))[0]
    pv = c.m.prov()
    return c.ev('hover', man=i, dy=dy, at=v, screen=[x, y], view=[pv['viewX'], pv['viewY']], selMan=sel, frame=f0)


def act_hover(c, tr):
    """Кр. 13, cProvince 0x81dd942 / 0x81dddc2: курсор по чужим людям в тумане и на виду — ближний вид, затем F2 (дальний)."""
    c.wait(1)
    new = set()
    for k, at in enumerate(((160, 0), (-160, 0), (0, -120), (96, 70), (-96, 70), (0, 180))):   # вокруг жреца; (0, 180) — в 5 клетках
        new |= set(c.spawn(f'g{k}', 'swordsman', 3, 2, c.near_priest(*at)))
    c.wait(1)
    fog, seen = hover_pick(c, only=new)
    c.ev('pick', fog=[[i, v['x'], v['y'], k] for i, v, k in fog], seen=[[i, v['x'], v['y'], k] for i, v, k in seen])
    for i, _, _ in fog + seen:
        for dy in (12, 0, -8):   # от точки scr (центр клетки − 20): низ, середина, верх рамки FUN_080991d0
            hover(c, i, dy)
    c.s.live('move 320 300', 'sleep 0.3', 'key F2', 'sleep 1.2')
    c.ev('key', key='F2')
    for i, _, _ in fog + seen:
        far_hover(c, i)
    c.s.live('key F1', 'sleep 1')


def far_hover(c, i):
    """Дальний вид (F2): середина рамки человека FUN_080992d0 (клетка людей 6 × 4: x = 6·mx − (нечётная ? 3 : 0) + 3,
    y = 2·my − 1; port/src/view/province/hit.ts manRectFar) − камера + окно карты (0, 30)."""
    P = c.m.u32(olib27.CURPROV_ADDR)
    v = c.m.men({i}, fields={'x', 'y', 'doing'})[i]
    pv = c.m.prov()
    x = 6 * v['x'] - (3 if v['y'] % 2 else 0) + 3 - pv['viewX']
    y = 2 * v['y'] - 1 - pv['viewY'] + 30
    c.s.live(f'move {x} {y}', 'sleep 0.25')
    c.s.wait_frames(3, timeout=5)
    sel = struct.unpack('<H', c.m.read(P + SEL_MAN, 2))[0]
    return c.ev('farHover', man=i, at=v, screen=[x, y], view=[pv['viewX'], pv['viewY']], selMan=sel, frame=c.m.frame())


def act_cast_shots(button, shots=(1.0, 2.5, 4.0, 6.0), timeout=60):
    """Кр. 13 (заклинатель виден?): кадр до заклинания, заклинание кнопки на себя, кадры экрана через `shots` с — у
    cSpell_Stars2/Sun2::vslot9 рисование только при Man_IsVisibleToPlayer(жрец) == 0 и жрец не в постройке."""
    def shot(c, name):
        src = c.s.shot(f'{c.meta["id"]}-{name}')
        dst = M.OUT / c.meta['id'] / 'shots' / f'{name}.png'
        if src:
            olib27.put(Path(src), dst)
        return str(dst.relative_to(MAIN)) if src else None

    def fn(c, tr):
        c.wait(1)
        x, y = M.scr(c.m, *M.man_xy(c.m, M.PRIEST))
        park = (min(620, x + 200), min(560, y + 150))
        c.s.live(f'move {park[0]} {park[1]}', 'sleep 0.5')
        f = c.m.frame()
        c.ev('shot', name='before', path=shot(c, 'before'), frame=f, frameAfter=c.m.frame())
        c.cast(button)
        c.s.live(f'move {park[0]} {park[1]}', 'sleep 0.1')
        t0 = time.time()
        for k, t in enumerate(shots):
            dt = t - (time.time() - t0)
            if dt > 0:
                c.wait(round(dt, 2))
            f = c.m.frame()
            c.ev('shot', name=f'cast{k}', path=shot(c, f'cast{k}'), frame=f, frameAfter=c.m.frame())
        c.wait_quiet(tr, idle=60, timeout=timeout)
    return fn


def act_nodes(button):
    """Кр. 13, Nature4/Soul6: чужие (племя 3, нейтралы — жертвы SelectVictim) вокруг жреца в лесу (обзор 3): по 8 на виду
    (трава в 1–2 клетках) и по 8 в тумане (5 клеток ниже); затем заклинание кнопки и кадры экрана."""
    shots = act_cast_shots(button, shots=NODE_SHOTS)

    def fn(c, tr):
        c.wait(1)
        for k, at in enumerate(((96, 70), (-96, 70), (0, 180), (0, 150))):
            c.spawn(f'g{k}', 'swordsman', 3, 8, c.near_priest(*at))
        c.wait(1)
        shots(c, tr)
    return fn


FOREST_PRIEST = (100, 240)   # клетка людей на лесе (клетка карты (33, 80), тип 3) у старта этапа 9 — проверяется по +0xe8
NODE_SHOTS = (2.0, 3.0, 4.0, 5.0, 6.5, 8.0)


def view_js(v):
    return f'r.provinces.items[25].viewX = {v[0]}; r.provinces.items[25].viewY = {v[1]};'


def foe25_js(adds=(), priest=None, view=None):
    """Провинция 25 «чужая»: постройки и люди племени 0, кроме жреца №280, — племени 3 (отношение 0↔3 = 0); новые постройки
    `adds` (тип, x, y — копия Mstore списка, номера 1000+); жрец в клетке `priest`; камера `view`."""
    js = '''const p = r.provinces.items[25]; p.buildings.forEach(b => { b.tribe = 3; });
const a = p.men[0], f = p.men[3];
for (const gr of a.groups) { gr.leader.tribe = 3; gr.members.forEach(m => { m.tribe = 3; }); f.groups.push(gr); }
a.groups = [];
for (const m of a.singles.filter(m => m.index !== 280)) { m.tribe = 3; f.singles.push(m); }
a.singles = a.singles.filter(m => m.index === 280);
const tmpl = p.buildings.find(b => b.type === 18);
'''
    for k, (t, x, y) in enumerate(adds):
        js += f'{{ const b = structuredClone(tmpl); b.type = {t}; b.index = {1000 + k}; b.x = {x}; b.y = {y}; p.buildings.push(b); }}\n'
    if priest:
        js += f'{{ const m = a.singles[0]; m.x = {priest[0]}; m.y = {priest[1]}; }}\n'
    if view:
        js += f'p.viewX = {view[0]}; p.viewY = {view[1]};\n'
    return js


def view_for(*cells):
    """Камера ближнего вида: середина клеток людей — у центра окна карты (640 × 540)."""
    xs, ys = [32 * x for x, _ in cells], [10 * y for _, y in cells]
    return (min(xs) + max(xs)) // 2 - 320, (min(ys) + max(ys)) // 2 - 280


def fogwalk(a, b, s, t, desc):
    win = (min(a[0], b[0]) - 14, min(a[1], b[1]) - 24, max(a[0], b[0]) + 16, max(a[1], b[1]) + 26)
    return dict(base='hnature', act=act_walk(t, win), js=foe25_js(((18,) + a, (18,) + b), s, view_for(s)), desc=desc)


FOREST_JS = M.MAN_JS.format(i=280, set='m.x = %d; m.y = %d;' % FOREST_PRIEST) + '\n' + view_js(view_for(FOREST_PRIEST))

SCENES = {
    't-hover': dict(base='hnature', act=act_hover, js=foe25_js((), FOREST_PRIEST, view_for(FOREST_PRIEST)),
                    desc='Кр. 13: курсор по чужим (племя 3) людям в тумане и на виду — человек под курсором +0x40e44, ближний и дальний вид'),
    't-stars2-forest': dict(base='stars', act=act_cast_shots(1), js=FOREST_JS,
                            desc='Кр. 13: Stars2 на себя, жрец в лесу (hideTime ≠ 0 — Man_IsVisibleToPlayer 1): облако не рисуется?'),
    't-stars2-open': dict(base='stars', act=act_cast_shots(1),
                          desc='Кр. 13: Stars2 на себя, жрец на траве (виден — 0): облако рисуется (опорная)'),
    't-sun2-forest': dict(base='sun', act=act_cast_shots(1), js=FOREST_JS,
                          desc='Кр. 13: Sun2 на себя, жрец в лесу: огни не рисуются?'),
    't-sun2-open': dict(base='sun', act=act_cast_shots(1),
                        desc='Кр. 13: Sun2 на себя, жрец на траве: огни рисуются (опорная)'),
    't-nature4-fog': dict(base='hnature', act=act_nodes(4), js=foe25_js((), FOREST_PRIEST, view_for(FOREST_PRIEST)),
                          desc='Кр. 13: Nature4 — жрец в лесу (обзор 3), жертвы — чужие (племя 3) на виду и в тумане: узлы списка жертв'),
    't-soul6-fog': dict(base='hsoul', act=act_nodes(5), js=foe25_js((), FOREST_PRIEST, view_for(FOREST_PRIEST)),
                        desc='Кр. 13: Soul6 — жрец в лесу (обзор 3), жертвы — чужие (племя 3) на виду и в тумане: узлы списка жертв'),
    't-fogwalk': fogwalk((42, 86), (43, 88), (139, 234), (112, 300),
                         'Кр. 12: две чужие Mstore вплотную (42,86) и (43,88); жрец — единственный глаз — идёт мимо (139,234) → (112,300)'),
    't-fogwalk2': fogwalk((50, 96), (51, 98), (144, 273), (168, 321),
                          'Кр. 12: две чужие Mstore вплотную (50,96) и (51,98); жрец идёт (144,273) → (168,321)'),
    't-fogwalk3': fogwalk((40, 104), (41, 106), (114, 297), (138, 345),
                          'Кр. 12: две чужие Mstore вплотную (40,104) и (41,106); жрец идёт (114,297) → (138,345)'),
}
M.SCENES.update(SCENES)


def run(names):
    sys.path.insert(0, str(M.ORACLE.parent / 'src/oracle'))
    from common import Lock  # noqa: E402
    for b in names:
        olib27.stop_check()
        if (MAIN / 'sprints/STOP').exists():
            sys.exit('STOP')
        M.PRIEST = SCENES[b].get('priest', 280)
        with Lock(f't_oracle {b}'):
            M.scene(b, reprep=True)


# ---------------------------------------------------------------- срез, манифест
def slice_():
    """Срез в git: по сцене — шаги, по кадрам: клетка и радиус жреца, +0x11/+0x15 построек (смены), окно счётчиков — RLE раз в
    смену."""
    RECS.mkdir(parents=True, exist_ok=True)
    out = {}
    for name in SCENES:
        D = M.OUT / name
        if not (D / 'trace.jsonl').exists():
            continue
        meta = json.loads((D / 'meta.json').read_text())
        pr = str(meta['priest'])
        rows, prev = [], None
        for l in open(D / 'trace.jsonl'):
            t = json.loads(l)
            m = t['men'].get(pr, {})
            cur = [m.get('x'), m.get('y'), m.get('vision'), {k: v[:2] for k, v in t.get('blds', {}).items() if k.startswith('100')}]
            if cur != prev:
                rows.append([t['f']] + cur)
                prev = cur
        out[name] = dict(desc=meta['desc'], ok=meta.get('ok'), priest=meta['priest'],
                         steps=[{k: v for k, v in s.items() if k != 'out'} for s in meta['steps']], rows=rows)
    (RECS / 't51.json').write_text(json.dumps(out, separators=(',', ':'), ensure_ascii=False) + '\n')
    log('t51.json', (RECS / 't51.json').stat().st_size)


STATES = Path(__file__).resolve().parents[3] / 'port/states/battles'
HOW = {'t-fogwalk': 'выделить жреца №280, F2, правый щелчок по клетке людей (112, 300) — жрец идёт мимо двух чужих Mstore (42,86) и (43,88)',
       't-fogwalk2': 'выделить жреца №280, F2, правый щелчок по (168, 321)',
       't-fogwalk3': 'выделить жреца №280, F2, правый щелчок по (138, 345)',
       't-hover': 'водить курсором по чужим (племя 3) в тумане и на виду — у людей в тумане нет подсказки имени и выбора; F2 — то же',
       't-stars2-forest': 'выделить жреца №280 (в лесу), кнопка 1 — Stars2: облака не видно (жрец «скрыт»)',
       't-stars2-open': 'выделить жреца №280, кнопка 1 — Stars2: облако видно',
       't-sun2-forest': 'выделить жреца №280 (в лесу), кнопка 1 — Sun2: огней не видно',
       't-sun2-open': 'выделить жреца №280, кнопка 1 — Sun2: огни видны',
       't-nature4-fog': 'выделить жреца №280 (в лесу, обзор 3), PageUp/кнопка 4 — Nature4: «ошейники» летят только к видимым жертвам',
       't-soul6-fog': 'выделить жреца №280 (в лесу, обзор 3), кнопка 5 — Soul6: «души» летят только к видимым жертвам'}


def states():
    """Состояния лаборатории t51/<сцена> (port/states/battles/t51-*.json): start.tsg эталона, sha256; смотреть —
    view=play&state=t51/<сцена>&cmd=enterProvince:province=25."""
    for name in SCENES:
        f = M.OUT / name / 'start.tsg'
        if not (M.OUT / name / 'trace.jsonl').exists():
            continue
        d = {'name': f't51/{name[2:]}', 'description': f'Этап 51 (кусок Т): {SCENES[name]["desc"]}. Смотреть: Load → 25 → {HOW.get(name, "")}.',
             'origin': 'oracle', 'recreate': f'python3 -I stages/51-verify-tails-2/src/t_oracle.py run {name} && python3 -I stages/51-verify-tails-2/src/t_oracle.py states',
             'files': {'X': {'file': str(f.relative_to(MAIN / 'work')), 'sha256': hashlib.sha256(f.read_bytes()).hexdigest()}}, 'prov': 25}
        (STATES / f't51-{name[2:]}.json').write_text(json.dumps(d, ensure_ascii=False, indent=1) + '\n')
        log('состояние', d['name'])


def manifest():
    lines = []
    for p in sorted(WT.rglob('*')):
        if p.is_file() and '/in/' not in str(p) and '/_sessions/' not in str(p) and '/plan/' not in str(p):
            lines.append(f'{hashlib.sha256(p.read_bytes()).hexdigest()}  {p.relative_to(MAIN / "work")}')
    MANIFEST.write_text('\n'.join(lines) + '\n')
    log(len(lines), 'файлов')


def check():
    want = dict(reversed(l.split('  ', 1)) for l in MANIFEST.read_text().splitlines() if l)
    bad = []
    for path, h in want.items():
        p = MAIN / 'work' / path
        if not p.is_file():
            bad.append(f'нет: {path}')
        elif hashlib.sha256(p.read_bytes()).hexdigest() != h:
            bad.append(f'sha256: {path}')
    log(f'{len(want)} файлов в манифесте, расхождений {len(bad)}', *bad[:20])
    return not bad


def main():
    a = sys.argv[1:]
    if not a:
        sys.exit(__doc__)
    if a[0] == 'run':
        run(a[1:] or list(SCENES))
    elif a[0] == 'list':
        for k, v in SCENES.items():
            print(k, v['base'], v['desc'])
    elif a[0] == 'slice':
        slice_()
    elif a[0] == 'states':
        states()
    elif a[0] == 'manifest':
        manifest()
    elif a[0] == 'check':
        sys.exit(0 if check() else 1)
    elif a[0] == 'analyse':
        for d in a[1:]:
            M.analyse(d)
    else:
        sys.exit(__doc__)


if __name__ == '__main__':
    main()
