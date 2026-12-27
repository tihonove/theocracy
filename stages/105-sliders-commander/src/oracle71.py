#!/usr/bin/env python3
"""Этап 105, замечание 71 (командир остаётся в разметке отряда): запись эталона пути человека. Память игры только читается
(кроме камеры — подмостки, записаны в шаге: view).

  ORACLE_LOCK_TIMEOUT=10800 python3 -I stages/105-sliders-commander/src/oracle71.py run     # один сеанс, ~2 мин
  python3 -I stages/105-sliders-commander/src/oracle71.py manifest  # → out/manifest-oracle-71.sha256

Новая партия Prophecy → провинция 25 → пробел (боковая панель) → рамкой командир Comm1 и лучники рядом → g (GROUP) →
командир, t — окно строя (до) → t → щелчок по лучнику отряда → «повысить» → t — окно нового командира → ряд прежнего
командира в списке лидеров — разметка его отряда (после) → t → «понизить» прежнего командира (Return) → t без отряда → t.
После каждого шага — память (steps.json): люди племени 0 (каста, HP, doing, клетка, командир, активная сетка, места, у
командиров — 4 сетки), выделение, лидер окна DAT_0864684e; кадр экрана.
"""
import json, shutil, struct, sys, time
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
from olib71 import *  # noqa
import olib71 as L

MANIFEST = REPO / 'stages/105-sliders-commander/out/manifest-oracle-71.sha256'
ARCHER, COMM1 = 6, 10
SEL_OFF = 0x40de4                    # cSelectedMen[племя]: curProvince + 0x40de4 + 4 + 4·племя
WIN_LEADER = 0x0864684e              # u16: лидер окна строя
LEADER_CASTES = {10, 13, 29, 30, 33, 34, 35, 36, 37, 39}   # IS_LEADER_CASTE .data 0x84c7740
PROMOTE_AT = (0x280 + 0x17 + 8, 0x1e + 0x89 + 0x85 + 6 + 8)
DEMOTE_AT = (0x280 + 0x67 + 8, 0x1e + 0x89 + 0x85 + 6 + 8)
PARK = (4, 596)
leader_row = lambda i: (693, 167 + 0x2e * i + 20)          # клиент лидеров окна (671, 167), шаг 0x2e


def sel(m, P):
    s = m.u32(P + SEL_OFF + 4)
    if not s:
        return []
    arr, n = m.u32(s + 4), m.u32(s + 8)
    out, k = [], 0
    while len(out) < n and k < 4 * n + 64:
        p = m.u32(arr + 4 * k)
        k += 1
        if p:
            out.append(m.u16(p + 0x96))
    return out


def men(m, P, tribe=0):
    out = {}
    for i, a in enumerate(m.man_ptrs(8192)):
        if not a:
            continue
        b = m.read(a, 0x210)
        if b[0xb2] != tribe or struct.unpack_from('<I', b, 0xc4)[0] != P:
            continue
        caste, lead = b[0xb3], struct.unpack_from('<I', b, 0xc)[0]
        d = {'caste': caste, 'hp': struct.unpack_from('<i', b, 0x60)[0], 'doing': struct.unpack_from('<i', b, 0x11c)[0],
             'x': struct.unpack_from('<h', b, 0xeb)[0], 'y': struct.unpack_from('<h', b, 0xed)[0],
             'bld': struct.unpack_from('<H', b, 0xe9)[0], 'grid': b[0x1bc], 'places': list(struct.unpack_from('<8i', b, 0x1be)),
             'max': list(struct.unpack_from('<4i', b, 0x70))}
        if caste not in LEADER_CASTES and lead:
            d['leader'] = m.u16(lead + 0x96)
        if caste in LEADER_CASTES:
            gs = []
            for g in struct.unpack_from('<4I', b, 0x1e8):
                if not g:
                    gs.append(None)
                    continue
                w, h, data = struct.unpack('<iiI', m.read(g, 12))
                gs.append({'template': struct.unpack('<h', m.read(g + 0xc, 2))[0], 'cells': list(struct.unpack(f'<{w * h}H', m.read(data, 2 * w * h)))})
            d['grids'] = gs
        out[i] = d
    return out


class Rec:
    def __init__(self, s, P):
        self.s, self.P, self.steps = s, P, []

    def act(self, tag, keys, view=None, shot=True):
        stop_check()
        s, m = self.s, self.s.mem
        if view:
            m.poke_i32(self.P + L.PROV_VIEW[0], view[0])
            m.poke_i32(self.P + L.PROV_VIEW[1], view[1])
            s.live('sleep 0.8')
        before = m.frame()
        s.live(*keys, 'sleep 0.6')
        if shot:
            s.shot(tag)
        d = {'tag': tag, 'keys': keys, 'view': list(view_xy(m)), 'pfBefore': before, 'pf': m.frame(), 'sel': sel(m, self.P),
             'win': m.u16(WIN_LEADER), 'men': men(m, self.P)}
        self.steps.append(d)
        log(f'   {tag}: кадр {before} → {d["pf"]}, выделены {d["sel"]}, лидер окна {d["win"]}')
        return d

    def pt(self, d):
        vx, vy = view_xy(self.s.mem)
        return d['x'] * 32 - (16 if d['y'] & 1 else 0) + 16 - vx, d['y'] * 10 + 30 - vy

    def select(self, tag, i):
        """Щелчок по человеку; проверка — выделен ровно он."""
        for dy in (-10, -14, -6, -18, 0):
            d = men(self.s.mem, self.P)[i]
            view = (d['x'] * 32 - 320, d['y'] * 10 - 270)
            self.s.mem.poke_i32(self.P + L.PROV_VIEW[0], view[0])
            self.s.mem.poke_i32(self.P + L.PROV_VIEW[1], view[1])
            self.s.live('sleep 0.8')
            x, y = self.pt(men(self.s.mem, self.P)[i])
            r = self.act(tag, click((x, y + dy)), view=view)
            if r['sel'] == [i]:
                return r
        raise RuntimeError(f'{tag}: {i} не выделился: {r["sel"]}')


def click(p):
    return [f'move {p[0]} {p[1]}', 'sleep 0.3', f'click {p[0]} {p[1]}', 'sleep 0.6', f'move {PARK[0]} {PARK[1]}', 'sleep 0.3']


def run(name='p'):
    out = WORK / name
    shutil.rmtree(out, ignore_errors=True)
    out.mkdir(parents=True)
    s = Session(f'x71-{name}', scen=('menu', 'prophecy', 'province'))
    s.live('sleep 1')
    P = s.mem.u32(CURPROV_ADDR)
    r = Rec(s, P)
    err = None
    try:
        pp = r.act('panel', ['key space', 'sleep 1.2'])['men']
        free = lambda v: v['doing'] not in (2, 10) and v['hp'] > 0 and not v['bld']
        led = {v.get('leader') for v in pp.values()}
        comm = [i for i, v in pp.items() if v['caste'] == COMM1 and free(v) and i not in led]
        arch = [i for i, v in pp.items() if v['caste'] == ARCHER and free(v) and 'leader' not in v]
        dist = lambda a, b: abs(pp[a]['x'] - pp[b]['x']) + abs(pp[a]['y'] - pp[b]['y']) / 2
        c = min(comm, key=lambda c: min(dist(c, i) for i in arch))
        near = sorted(arch, key=lambda i: dist(c, i))[:3]
        a = near[0]
        ids = [c] + near
        cx, cy = sum(pp[i]['x'] for i in ids) // 4, sum(pp[i]['y'] for i in ids) // 4
        view = (cx * 32 - 320, cy * 10 - 270)
        pts = [(pp[i]['x'] * 32 - (16 if pp[i]['y'] & 1 else 0) + 16 - view[0], pp[i]['y'] * 10 + 30 - view[1]) for i in ids]
        x0, y0 = max(4, min(p[0] for p in pts) - 24), max(40, min(p[1] for p in pts) - 40)
        x1, y1 = min(630, max(p[0] for p in pts) + 24), min(560, max(p[1] for p in pts) + 12)
        r.act('box', [f'move {x0} {y0}', 'sleep 0.3', 'down', 'sleep 0.2', f'move {(x0 + x1) // 2} {(y0 + y1) // 2}', 'sleep 0.2',
                      f'move {x1} {y1}', 'sleep 0.3', 'up', 'sleep 0.6'], view=view)
        g = r.act('group', ['key g', 'sleep 1'])
        team = [i for i, v in g['men'].items() if v.get('leader') == c]
        log(f'   командир {c}, отряд {team}, повышаем {a}')
        if a not in team or len(team) < 2:
            raise RuntimeError('отряд не собран')
        if r.steps[-1]['sel'] != [c]:
            r.select('sel-comm', c)
        r.act('win-before', ['key t', 'sleep 0.8'])
        r.act('close-before', ['key t', 'sleep 0.8'])
        r.select('sel-archer', a)
        r.act('promote', click(PROMOTE_AT))
        r.act('win-new', ['key t', 'sleep 0.8'])
        for k in range(8):
            if r.act(f'win-row{k}', click(leader_row(k)))['win'] == c:
                break
        r.act('close-old', ['key t', 'sleep 0.8'])
        if r.steps[-1]['sel'] != [c]:
            r.select('sel-comm2', c)
        r.act('demote', click(DEMOTE_AT) + ['key Return', 'sleep 1'])
        r.act('win-demoted', ['key t', 'sleep 0.8'])
        r.act('close-demoted', ['key t', 'sleep 0.8'])
        meta = {'comm': c, 'archer': a, 'team': team}
    except Exception as e:  # noqa
        err = repr(e)
        meta = {'error': err}
        log(f'ОШИБКА: {e!r}')
    finally:
        for p in s.dir.glob('*.png'):
            shutil.copyfile(p, out / p.name)
        (out / 'steps.json').write_text(json.dumps({**meta, 'steps': r.steps}))
        s.quit()
    return 1 if err else 0


def manifest():
    import hashlib
    lines = [f'{hashlib.sha256(p.read_bytes()).hexdigest()}  work/105-sliders-commander/commander/{p.relative_to(WORK)}'
             for p in sorted(WORK.rglob('*')) if p.is_file() and not p.relative_to(WORK).parts[0].startswith('_')]
    MANIFEST.write_text('\n'.join(lines) + '\n')
    log(f'{len(lines)} файлов → {MANIFEST}')


if __name__ == '__main__':
    sys.exit({'run': lambda: run(*sys.argv[2:]), 'manifest': manifest}[sys.argv[1]]() or 0)
