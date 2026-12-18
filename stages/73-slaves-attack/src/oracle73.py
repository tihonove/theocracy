#!/usr/bin/env python3
"""Этап 73 (замечание 44 — рабы при нападении на провинцию): запись эталона. Память игры только читается.

  ~/workspace/theocracy/stages/0-oracle/out/lock python3 -I stages/73-slaves-attack/src/oracle73.py run a   # новая партия
  ~/workspace/theocracy/stages/0-oracle/out/lock python3 -I stages/73-slaves-attack/src/oracle73.py run c   # захват (K1)
  ~/workspace/theocracy/stages/0-oracle/out/lock python3 -I stages/73-slaves-attack/src/oracle73.py run h   # испанцы, save человека
  python3 -I stages/73-slaves-attack/src/oracle73.py manifest     # → stages/73-slaves-attack/out/manifest-oracle.sha256

По кадрам (фоновый поток): флаги провинции (hostilesPresent +0x40e7c, battleSituation +0x40a4c, владелец), у каждого раба (25)
провинции — клетка, здание, место работы, mode/status/doing/userCmd, картинка груза +0xb1, команда раба +0x210 (цель),
+0x214/+0x218 (ресурсы), +0x21c (стадия), hp, племя; у чужих (племя ≠ игрока) — племя, каста, клетка, hp, здание; у построек —
племя +0x3c и «внутри» +0xac.

  A (a). Новая партия → 25: стройка Small School (240, 470) и «+» раба ×8 (как b39-carrier этапа 39) → 25 с мира (носильщики
     ходят) → консоль `man swordsman 1 3` у края вида → WAIT_A с (бой: свои бойцы бьют чужих) → если чужие живы — `killtribe 1`
     → 30 с (флаг 0 — работа возобновляется).
  C (c). arr.tsg этапа 11 (сцена K1 этапа 17: ИИ Axocopan пришёл к 25) → вход в 25 → щелчок по Small Farm 474, «+» раба ×4;
     по Quarry 476 «+» ×4 → 130 с (ИИ захватывает постройки: у K1 474 на кадре 1006).
  H (h). Сохранение человека (HUMAN_SAVE) → вход в 25 → 15 с мира → консоль `man musketeer 6 3` и `man knight 6 2` → 40 с →
     `killtribe 6` → 30 с.
"""
import json, shutil, struct, sys, threading, time
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
from olib73 import *  # noqa
import olib73 as L

MANIFEST = REPO / 'stages/73-slaves-attack/out/manifest-oracle.sha256'
HUMAN = MAIN / 'work/human-saves'
HUMAN_SAVE = 'save01.tsg'
ARR = MAIN / 'work/11-ai/scenarios/attack-player-men/arr.tsg'
SLAVE = 25
PLAYER = 0
NMAN = 0x10000                     # manByIndex: 0x85c1120 … 0x8601108 (manRefs) — 64K номеров
SITE = (291, 422)                  # стройка School1 (как b39-carrier)
PLUS_SITE = (755, 273)             # «+» раба панели стройки
PLUS_BLD = (726, 273)              # «+» раба панели постройки (b39-plus3)
SPAWN_A = (560, 120)               # точка консоли: край начального вида 25 (подальше от рабов и стройки) ❓
WAIT_A = 40

# поля раба: смещение, формат
SF = {'x': (0xeb, '<h'), 'y': (0xed, '<h'), 'b': (0xe9, '<H'), 'w': (0x20c, '<H'), 'mode': (0x104, '<i'), 'st': (0x108, '<i'),
      'do': (0x11c, '<i'), 'uc': (0x1ac, '<i'), 'sh': (0xb1, '<B'), 'tg': (0x210, '<H'), 'r1': (0x214, '<i'), 'r2': (0x218, '<i'),
      'sg': (0x21c, '<B'), 'hp': (0x60, '<i'), 'tr': (0xb2, '<B'), 'db': (0x174, '<H')}
SKEYS = list(SF)


class Tracer:
    """Люди провинции по кадрам. Номера людей провинции — полным просмотром manByIndex раз в RESCAN снимков (и по запросу)."""
    RESCAN = 12

    def __init__(self, m, P):
        self.m, self.P, self.rows, self.n = m, P, {}, 0
        self.idx = []
        self.force = True
        self.bp = {i: v['ptr'] for i, v in L.blds(m, P).items()}
        self.tag = ''
        self.ev = threading.Event()
        self.th = threading.Thread(target=self._run, daemon=True)
        self.th.start()

    def rescan(self):
        raw = self.m.read(MANS_ADDR, 4 * NMAN)
        ptrs = struct.unpack(f'<{NMAN}I', raw)
        idx = []
        for i, p in enumerate(ptrs):
            if not p:
                continue
            try:
                if struct.unpack('<I', self.m.read(p + 0xc4, 4))[0] == self.P:
                    idx.append(i)
            except OSError:
                pass
        self.idx = idx

    def snap(self):
        m = self.m
        if self.force or self.n % self.RESCAN == 0:
            self.force = False
            self.rescan()
        self.n += 1
        pb = m.read(self.P + 0x40a00, 0x480)
        prov = {'hp': pb[0x40e7c - 0x40a00], 'bs': pb[0x40a4c - 0x40a00], 'own': pb[0x40aae - 0x40a00]}
        slaves, foes = {}, {}
        for i in self.idx:
            p = m.u32(MANS_ADDR + 4 * i)
            if not p:
                continue
            b = m.read(p, 0x220)
            if struct.unpack_from('<I', b, 0xc4)[0] != self.P:
                continue
            tribe, caste = b[0xb2], b[0xb3]
            if caste == SLAVE:
                slaves[i] = [struct.unpack_from(f, b, o)[0] for o, f in SF.values()]
            elif tribe != PLAYER:
                foes[i] = [tribe, caste, struct.unpack_from('<h', b, 0xeb)[0], struct.unpack_from('<h', b, 0xed)[0],
                           struct.unpack_from('<i', b, 0x60)[0], struct.unpack_from('<H', b, 0xe9)[0],
                           struct.unpack_from('<i', b, 0x11c)[0]]
        blds = {}
        for i, q in self.bp.items():
            bb = m.read(q + 0x3c, 0x72)
            blds[i] = [struct.unpack_from('<H', bb, 0)[0], struct.unpack_from('<H', bb, 0xac - 0x3c)[0]]
        return {'prov': prov, 'rng': L.rng(m), 'slaves': slaves, 'foes': foes, 'blds': blds}

    def _run(self):
        m = self.m
        while not self.ev.is_set():
            try:
                a = m.frame()
                v = self.snap()
                b = m.frame()
            except (OSError, struct.error):
                time.sleep(0.01)
                continue
            if a == b:
                self.rows[a] = v
            time.sleep(0.002)

    def stop(self, path):
        self.ev.set()
        self.th.join(5)
        with open(path, 'w') as fo:
            fo.write(json.dumps({'slaveKeys': SKEYS, 'foeKeys': ['tribe', 'caste', 'x', 'y', 'hp', 'b', 'do'],
                                 'bldKeys': ['tribe', 'inside']}) + '\n')
            for f in sorted(self.rows):
                fo.write(json.dumps({'f': f, **self.rows[f]}, separators=(',', ':')) + '\n')
        return len(self.rows)


def ev(meta, s, tag, **kw):
    meta['events'].append({'tag': tag, 'frame': s.mem.frame(), 't': round(time.time() - meta['_t0'], 2), **kw})
    log(f'   {tag} @ {meta["events"][-1]["frame"]} {kw if kw else ""}')


def console(s, tr, meta, cmd, at):
    f0 = s.mem.frame()
    out = s.console(cmd, at=at)
    tr.force = True
    ev(meta, s, 'console', cmd=cmd, at=list(at), out=out, frameBefore=f0)
    return out


def bld_center(m, b):
    """Экран центра следа постройки (ближний вид): клетка (x + w/2, y + h/2), мир 96×60 (geometry.ts порта), окно y + 30."""
    X, Y = b['bx'] + (b['bw'] >> 1), b['by'] + (b['bh'] >> 1)
    wx = X * 96 - (48 if Y & 1 else 0) + 48
    wy = Y * 30
    vx, vy = view_xy(m)
    return wx - vx, wy - vy + 30


def click_bld(s, P, bi, meta):
    """Щелчок по постройке bi: от центра следа — точки вокруг, пока curProvince+0x40e74 не станет ей."""
    b = L.blds(s.mem, P)[bi]
    X, Y = b['bx'] + (b['bw'] >> 1), b['by'] + (b['bh'] >> 1)
    s.mem.poke_i32(P + L.PROV_VIEW[0], X * 96 - 320)          # камера: постройка в середине окна карты (как h_look этапа 71)
    s.mem.poke_i32(P + L.PROV_VIEW[1], Y * 30 - 270)
    s.live('sleep 1.2')
    cx, cy = bld_center(s.mem, b)
    for dx, dy in ((0, 0), (0, -20), (0, -40), (-20, -20), (20, -20), (0, 15), (0, -60)):
        x, y = cx + dx, cy + dy
        if not (0 <= x < 640 and 40 <= y < 560):
            continue
        s.live(f'move {x} {y}', 'sleep 0.2', f'click {x} {y}', 'sleep 1')
        p = s.mem.u32(P + SEL_BLD)
        if p and s.mem.u16(p + 0x17) == bi:
            ev(meta, s, 'select', building=bi, at=[x, y])
            return True
    ev(meta, s, 'select-miss', building=bi, center=[cx, cy])
    return False


def plus(s, P, bi, n, xy, meta):
    picks = []
    for _ in range(n):
        s.live(f'click {xy[0]} {xy[1]}', 'sleep 0.35')
        picks.append(sorted(i for i, v in L.men_of(s.mem, P, (SLAVE,)).items() if v['work'] == bi))
    ev(meta, s, 'plus', building=bi, picks=picks)
    return picks


def finish(s, tr, out, meta):
    if tr:
        meta['rows'] = tr.stop(out / 'frames.jsonl')
    for p in s.dir.glob('*.png'):
        shutil.copyfile(p, out / p.name)
    if (s.dir / 'game.log').exists():
        shutil.copyfile(s.dir / 'game.log', out / 'game.log')
    meta.pop('_t0', None)
    (out / 'meta.json').write_text(json.dumps(meta, ensure_ascii=False, indent=1, default=str))
    s.quit()


def stat_ok(s, meta):
    """Окно итогов боя («Victory», кнопка Ok 399, 424) останавливает кадры провинции: кадры стоят — нажать Ok."""
    a = s.mem.frame()
    time.sleep(1.5)
    if s.mem.frame() != a:
        return
    s.shot('battlestat')
    s.live('move 399 424', 'sleep 0.3', 'click 399 424', 'sleep 2')
    ev(meta, s, 'battlestat-ok', stalledAt=a)


def alive_foes(s, P, tribe):
    return [i for i, v in L.men_of(s.mem, P).items() if v['tribe'] == tribe and v['hp'] > 0 and v['caste'] != 5]


def carriers(s, P, site):
    """Носильщики стройки на карте: {номер: (x, y, стадия +0x21c, цель +0x210)}."""
    out = {}
    for i in L.men_of(s.mem, P, (SLAVE,)):
        p = s.mem.u32(MANS_ADDR + 4 * i)
        b = s.mem.read(p, 0x220)
        if struct.unpack_from('<H', b, 0x20c)[0] == site and not struct.unpack_from('<H', b, 0xe9)[0]:
            out[i] = (struct.unpack_from('<h', b, 0xeb)[0], struct.unpack_from('<h', b, 0xed)[0], b[0x21c],
                      struct.unpack_from('<H', b, 0x210)[0])
    return out


def wait_for(s, P, site, pred, meta, tag, limit=120):
    t0 = time.time()
    while time.time() - t0 < limit:
        c = carriers(s, P, site)
        hit = [i for i, v in c.items() if pred(v)]
        if hit:
            ev(meta, s, tag, men=hit, carriers={i: list(v) for i, v in c.items()})
            return hit
        time.sleep(0.1)
    ev(meta, s, tag + '-timeout')
    return []


def battle(s, P, tr, meta, at, wait=WAIT_A):
    console(s, tr, meta, 'man swordsman 1 3', at)
    time.sleep(3)
    s.shot(f'{tr.tag}-enemy', park=(790, 590))
    t0 = time.time()
    while time.time() - t0 < wait:          # чужие сдались/убиты и окно итогов боя — кадры стоят
        a = s.mem.frame()
        time.sleep(1.5)
        if s.mem.frame() == a:
            break
    foes = alive_foes(s, P, 1)
    ev(meta, s, 'foes-alive', men=foes)
    if foes:
        console(s, tr, meta, 'killtribe 1', (400, 300))
        time.sleep(10)
    stat_ok(s, meta)


def run_a(name='a-newgame'):
    """Два захода в 25. 1: стройка, «+» ×8, мир; враг — когда носильщик с грузом на обратном пути близко к стройке
    (дойдёт во время тревоги); бой до конца, итоги — Ok (выход в Realm). 2: снова вход в 25 (работа с начала), 25 с мира; враг —
    когда носильщик только вышел к складу (стадия 0)."""
    out = WORK / name
    shutil.rmtree(out, ignore_errors=True)
    out.mkdir(parents=True)
    s = Session(f'x73-{name}', scen=('menu', 'prophecy', 'province'))
    meta = {'id': name, 'events': [], '_t0': time.time()}
    tr = None
    try:
        m = s.mem
        s.live('sleep 1')
        P = m.u32(CURPROV_ADDR)
        meta['prov'] = P
        meta['view'] = list(view_xy(m))
        tr = Tracer(m, P)
        tr.tag = 'v1'
        ev(meta, s, 'start')
        s.live('click 371 13', 'sleep 1.5', 'click 672 239', 'sleep 1', 'click 673 207', 'sleep 1', 'move 240 470', 'sleep 1',
               'click 240 470', 'sleep 1.5')
        tr.bp = {i: v['ptr'] for i, v in L.blds(m, P).items()}
        site = max(tr.bp)
        ev(meta, s, 'site', building=site)
        s.live(f'click {SITE[0]} {SITE[1]}', 'sleep 1.5', 'move 400 560', 'sleep 0.5')
        plus(s, P, site, 8, PLUS_SITE, meta)
        s.live('move 400 560', 'sleep 0.5')
        meta['site'] = site
        b = L.blds(m, P)[site]
        sy = 3 * (b['by'] + (b['bh'] >> 1))            # строка людей середины стройки
        meta['siteRow'] = sy
        stop_check()
        time.sleep(15)
        s.shot('a0-peace', park=(790, 590))
        wait_for(s, P, site, lambda v: v[2] == 1 and v[1] <= sy + 25, meta, 'near-home', 180)
        battle(s, P, tr, meta, SPAWN_A)
        meta['rows1'] = tr.stop(out / 'frames.jsonl')
        tr = None
        stop_check()
        # заход 2
        s.mark()
        s.live('move 421 352', 'sleep 0.3', 'rclick 421 352')
        if not s.live('wait_log "Shell Changed to Province Shell" 30'):
            raise RuntimeError('не вошли в 25 снова')
        tr = Tracer(m, P)
        tr.tag = 'v2'
        ev(meta, s, 'reenter', view=list(view_xy(m)))
        time.sleep(25)
        s.shot('a3-peace2', park=(790, 590))
        wait_for(s, P, site, lambda v: v[2] == 0 and v[3] != 0, meta, 'outbound', 120)
        battle(s, P, tr, meta, SPAWN_A)
        ev(meta, s, 'end')
    except Exception as e:  # noqa
        meta['error'] = repr(e)
        log(f'ОШИБКА: {e!r}')
    finally:
        if tr:
            meta['rows2'] = tr.stop(out / 'frames2.jsonl')
            tr = None
        finish(s, tr, out, meta)


def run_k(name='k-capture'):
    """Захват стройки с рабами внутри (равный сцене C1): новая партия, стройка School1, «+» ×8, 15 с мира; консоль
    `man swordsman 1 3`; через ~30 кадров тревоги — племя стройки := 1 (FUN_081b0680 меняет только +0x3c 📖; запись в память —
    подмостки, событие capture-poke). Дальше — как battle(): до конца боя, Ok."""
    out = WORK / name
    shutil.rmtree(out, ignore_errors=True)
    out.mkdir(parents=True)
    s = Session(f'x73-{name}', scen=('menu', 'prophecy', 'province'))
    meta = {'id': name, 'events': [], '_t0': time.time()}
    tr = None
    try:
        m = s.mem
        s.live('sleep 1')
        P = m.u32(CURPROV_ADDR)
        meta['prov'] = P
        tr = Tracer(m, P)
        tr.tag = 'k'
        ev(meta, s, 'start')
        s.live('click 371 13', 'sleep 1.5', 'click 672 239', 'sleep 1', 'click 673 207', 'sleep 1', 'move 240 470', 'sleep 1',
               'click 240 470', 'sleep 1.5')
        tr.bp = {i: v['ptr'] for i, v in L.blds(m, P).items()}
        site = max(tr.bp)
        ev(meta, s, 'site', building=site)
        s.live(f'click {SITE[0]} {SITE[1]}', 'sleep 1.5', 'move 400 560', 'sleep 0.5')
        plus(s, P, site, 8, PLUS_SITE, meta)
        s.live('move 400 560', 'sleep 0.5')
        meta['site'] = site
        stop_check()
        time.sleep(15)
        console(s, tr, meta, 'man swordsman 1 3', SPAWN_A)
        f0 = m.frame()
        while m.frame() < f0 + 30:
            time.sleep(0.2)
        L.poke(m, tr.bp[site] + 0x3c, '<H', 1)
        ev(meta, s, 'capture-poke', building=site, tribe=1)
        time.sleep(3)
        s.shot('k-captured', park=(790, 590))
        t0 = time.time()
        while time.time() - t0 < WAIT_A:
            a = m.frame()
            time.sleep(1.5)
            if m.frame() == a:
                break
        foes = alive_foes(s, P, 1)
        ev(meta, s, 'foes-alive', men=foes)
        if foes:
            console(s, tr, meta, 'killtribe 1', (400, 300))
            time.sleep(10)
        stat_ok(s, meta)
        ev(meta, s, 'end')
    except Exception as e:  # noqa
        meta['error'] = repr(e)
        log(f'ОШИБКА: {e!r}')
    finally:
        finish(s, tr, out, meta)


def run_c(name='c-capture'):
    out = WORK / name
    shutil.rmtree(out, ignore_errors=True)
    out.mkdir(parents=True)
    tmp = WORK / '_in' / name / 'save'
    shutil.rmtree(tmp.parent, ignore_errors=True)
    tmp.mkdir(parents=True)
    shutil.copyfile(ARR, tmp / 'save00.tsg')
    s = Session(f'x73-{name}', saves=tmp)
    meta = {'id': name, 'events': [], 'save': '11-ai/scenarios/attack-player-men/arr.tsg', '_t0': time.time()}
    tr = None
    try:
        m = s.mem
        s.load(0)
        s.mark()
        s.live('move 421 355', 'sleep 0.3', 'rclick 421 355')
        if not s.live('wait_log "Shell Changed to Province Shell" 30'):
            raise RuntimeError('не вошли в 25')
        P = m.u32(CURPROV_ADDR)
        meta['prov'] = P
        tr = Tracer(m, P)
        ev(meta, s, 'entered', view=list(view_xy(m)))
        for bi in (474, 476):
            if click_bld(s, P, bi, meta):
                plus(s, P, bi, 4, PLUS_BLD, meta)
            s.live('move 400 560', 'sleep 0.3')
        s.shot('c0-assigned', park=(790, 590))
        for k in range(13):
            stop_check()
            time.sleep(10)
            stat_ok(s, meta)
            ev(meta, s, 'tick', k=k)
        s.shot('c1-end', park=(790, 590))
        ev(meta, s, 'end')
    except Exception as e:  # noqa
        meta['error'] = repr(e)
        log(f'ОШИБКА: {e!r}')
    finally:
        finish(s, tr, out, meta)


def run_h(name='h-spain'):
    out = WORK / name
    shutil.rmtree(out, ignore_errors=True)
    out.mkdir(parents=True)
    tmp = WORK / '_in' / name / 'save'
    shutil.rmtree(tmp.parent, ignore_errors=True)
    tmp.mkdir(parents=True)
    shutil.copyfile(HUMAN / HUMAN_SAVE, tmp / 'save00.tsg')
    s = Session(f'x73-{name}', saves=tmp)
    meta = {'id': name, 'events': [], 'save': f'human-saves/{HUMAN_SAVE}', '_t0': time.time()}
    tr = None
    try:
        m = s.mem
        s.load(0)
        s.mark()
        s.live('move 421 352', 'sleep 0.3', 'rclick 421 352')
        if not s.live('wait_log "Shell Changed to Province Shell" 30'):
            raise RuntimeError('не вошли в 25')
        s.live('sleep 2')
        P = m.u32(CURPROV_ADDR)
        meta['prov'] = P
        tr = Tracer(m, P)
        ev(meta, s, 'entered', view=list(view_xy(m)))
        time.sleep(15)
        s.shot('h0-peace', park=(790, 590))
        console(s, tr, meta, 'man musketeer 6 3', (560, 120))
        console(s, tr, meta, 'man knight 6 2', (520, 140))
        time.sleep(40)
        s.shot('h1-spain', park=(790, 590))
        foes = alive_foes(s, P, 6)
        ev(meta, s, 'foes-alive', men=foes)
        if foes:
            console(s, tr, meta, 'killtribe 6', (400, 300))
            time.sleep(10)
        stat_ok(s, meta)
        time.sleep(40)
        s.shot('h2-after', park=(790, 590))
        ev(meta, s, 'end')
    except Exception as e:  # noqa
        meta['error'] = repr(e)
        log(f'ОШИБКА: {e!r}')
    finally:
        finish(s, tr, out, meta)


def manifest():
    import hashlib
    lines = []
    for p in sorted(WORK.rglob('*')):
        if p.is_file() and not any(x.startswith('_') for x in p.relative_to(WORK).parts):
            lines.append(f'{hashlib.sha256(p.read_bytes()).hexdigest()}  work/73-slaves-attack/oracle/{p.relative_to(WORK)}')
    MANIFEST.write_text('\n'.join(lines) + '\n')
    log(f'{len(lines)} файлов → {MANIFEST}')


if __name__ == '__main__':
    if sys.argv[1] == 'manifest':
        manifest()
    else:
        {'a': run_a, 'c': run_c, 'h': run_h, 'k': run_k}[sys.argv[2]](*sys.argv[3:])
