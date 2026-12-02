#!/usr/bin/env python3
"""Этап 50, реализатор Р: записи эталона к пунктам 16, 11, 15 — живой сеанс с трассой людей по кадрам (ProvTracer этапа 39,
src/enter_oracle.py, и сеанс olib39a.py — только импортируются, файлы этапа 39 не меняются) + списки мест постройки (+0x90/+0x94).

  ~/workspace/theocracy/stages/0-oracle/out/lock python3 -I stages/50-province-enter-2/src/oracle50.py run <имя>…
  python3 -I stages/50-province-enter-2/src/oracle50.py manifest      # → out/manifest-oracle.sha256

Записи — ~/workspace/theocracy/work/50-province-enter-2/<имя>/ (trace*.jsonl, *.tsg, meta.json, game.log):
  plus3t   (п. 16) Load save00 e37-school (work/37-feedback-7/e37-plus1) → вход в 25 → школа 629 → «+» раба ×3 по 0,3 с → 15 с →
           «−» → 3 с → Escape. В трассе — места школы по порядку (bslots: номер человека в слоте или 0), menInside.
  hutfull  (п. 11) Load s3-built X → вход → лесопилка 629 (Hut, 8 мест; внутри 4) → «+» раба ×10 по 0,3 с → 25 с → Escape →
           exit.tsg. Что делает назначенный, когда постройка полна (вход TryStep → prov.vslot35 → vslot7 AddMan).
  selesc   (п. 12) Load save00 e37-school → вход → рамка и Escape одной пачкой → вход (выделение памяти по кадрам); та же рамка без
           Escape — контроль.
  sqenter  (п. 15) Load work/8-combat/squad/start.tsg (командир 280 + 5 мечников, этап 8) → вход (trace.jsonl, кадр 0 —
           FUN_081ca040) → рамка вокруг отряда → правый щелчок (560, 400) → 0,5 с → Escape → exit.tsg → вход (trace2.jsonl:
           PlaceInferior от новой клетки командира) → 1,5 с → Escape → after.tsg.
"""
import json, struct, sys, time, hashlib
from pathlib import Path
HERE = Path(__file__).resolve().parent
S39 = HERE.parents[1] / '39-province-enter/src'
sys.path.insert(0, str(S39))
from olib39a import *  # noqa
import olib39a
import enter_oracle as EO  # noqa: ProvTracer, MAN_FIELDS (+ поля cWorker/cMan_Slave)

olib39a.WORK = MAIN / 'work/50-province-enter-2'   # _sessions — у себя

OUT = MAIN / 'work/50-province-enter-2'
STOP50 = MAIN / 'sprints/STOP'
MAN_FIELDS.update(img=(0xb1, '<B'), pf=(0xf8, '<H'), leader=(0xc, '<I'), frame=(0x120, '<B'), endFrame=(0x121, '<B'))
TF = EO.TFIELDS | {'img', 'pf', 'frame', 'endFrame', 'index'}
PLUS, MINUS = (726, 273), (726, 283)          # «+» / «−» первой строки каст cVOBldMIB (plus3.py этапа 39)
E37 = MAIN / 'work/37-feedback-7/e37-plus1'
S3 = MAIN / 'work/5-core/saves/s3-built/X.tsg'
SQ = MAIN / 'work/8-combat/squad/start.tsg'
MARCH_TO = (560, 400)


def stop50():
    if STOP50.exists():
        t = STOP50.read_text().strip()
        if not t or '50-province-enter-2' in t:
            sys.exit('STOP: стоп-файл')


def bld_ptr(mem, i):
    return mem.u32(olib39a.BLDS_ADDR + 4 * i)


def bld_slots(mem, i):
    """Места постройки по порядку (cBuilding +0x90 число, +0x94 cMan**): номер человека или 0; и menInside (+0xac)."""
    p = bld_ptr(mem, i)
    if not p:
        return None
    n, arr = struct.unpack('<II', mem.read(p + 0x90, 8))
    inside = struct.unpack('<H', mem.read(p + 0xac, 2))[0]
    ptrs = struct.unpack(f'<{n}I', mem.read(arr, 4 * n)) if n and arr else ()
    return {'inside': inside, 'slots': [struct.unpack('<H', mem.read(q + 0x96, 2))[0] if q else 0 for q in ptrs]}


class Tracer(EO.ProvTracer):
    """ProvTracer этапа 39 + места построек `blds` в каждом кадре."""

    def __init__(self, mem, fields, blds=()):
        self.blds = list(blds)
        super().__init__(mem, fields)

    def _snap(self):
        s = super()._snap()
        if s is not None:
            s['bslots'] = {i: bld_slots(self.mem, i) for i in self.blds}
        return s

    def stop(self, path):
        self.stop_ev.set()
        self.th.join(5)
        with open(path, 'w') as fo:
            for f in sorted(self.frames):
                t, g, s = self.frames[f]
                fo.write(json.dumps({'f': f, 't': t, **g, 'rs': s['rs'], 'la': s['la'], 'queue': s['queue'],
                                     'bslots': s.get('bslots'), 'men': s['men']}, separators=(',', ':')) + '\n')
        return len(self.frames)


def view(s):
    p = s.mem.prov()
    return (p['viewX'], p['viewY'])


def scr_man(m, v):
    return (32 * m['x'] - (16 if m['y'] & 1 else 0) + 16 - v[0], 10 * m['y'] - v[1] + 30)


def scr_bld(b, v):
    cx, cy = b['bx'], b['by'] + 1          # клетка следа (как exit_oracle.py этапа 39, хижина 2×2)
    return (cx * 96 - (48 if cy & 1 else 0) + 48 - v[0], cy * 30 - v[1] + 30)


EDGE = {'Right': (799, 300), 'Left': (0, 300), 'Down': (320, 599), 'Up': (320, 0)}
BRING_LOG = []


def _scroll(s, b, key, ok):
    """Держать клавишу (или, если вид не сдвинулся за 2 с, мышь у края экрана), пока ok(клетка на экране)."""
    v0 = view(s)
    s.live('move 320 300', 'sleep 0.2', f'keydown {key}')
    t0, moved, edge = time.time(), False, False
    while time.time() - t0 < 40:
        p = scr_bld(b, view(s))
        if ok(p):
            break
        if not moved and view(s) != v0:
            moved = True
        if not moved and not edge and time.time() - t0 > 2:
            s.live(f'keyup {key}', f'move {EDGE[key][0]} {EDGE[key][1]}')
            edge = True
        time.sleep(0.02)
    s.live('move 320 300' if edge else f'keyup {key}', 'sleep 0.3')
    BRING_LOG.append([key, list(v0), list(view(s)), 'edge' if edge else 'key'])


def bring(s, b, box=(120, 100, 520, 430)):
    """Прокрутить вид, пока клетка постройки не в рамке экрана (клавиши; не двигают — край экрана мышью)."""
    for _ in range(3):
        p = scr_bld(b, view(s))
        if p[0] > box[2] or p[0] < box[0]:
            _scroll(s, b, 'Right' if p[0] > box[2] else 'Left', lambda q: box[0] <= q[0] <= box[2])
        p = scr_bld(b, view(s))
        if p[1] > box[3] or p[1] < box[1]:
            _scroll(s, b, 'Down' if p[1] > box[3] else 'Up', lambda q: box[1] <= q[1] <= box[3])
        p = scr_bld(b, view(s))
        if box[0] <= p[0] <= box[2] and box[1] <= p[1] <= box[3]:
            break
    return scr_bld(b, view(s))


def prov_blds(s):
    P = s.mem.u32(CURPROV_ADDR)
    return {i: b for i, b in s.mem.blds().items() if b['prov'] == P}


def begin(name, start=None, scen=('menu',), idle=600):
    stop50()
    D = OUT / name
    shutil.rmtree(D, ignore_errors=True)
    (D / 'in').mkdir(parents=True)
    if start:
        put(start, D / 'start.tsg')
        put(start, D / 'in' / 'save00.tsg')
    s = Session(f's50-{name}', scen=scen, saves=D / 'in', idle=idle)
    return D, s, dict(id=name)


def finish(D, s, meta):
    s.quit()
    for f in ('game.log', 'game.tlog'):
        if (s.dir / f).exists():
            put(s.dir / f, D / f)
    meta['run'] = str(s.dir.relative_to(MAIN))
    (D / 'meta.json').write_text(json.dumps(meta, indent=1, ensure_ascii=False))
    log(D.name, 'ok' if meta.get('ok') else meta.get('error'))


def enter(s):
    s.mark()
    s.live(f'move {PROV_RCLICK[0]} {PROV_RCLICK[1]}', 'sleep 0.3', f'rclick {PROV_RCLICK[0]} {PROV_RCLICK[1]}')
    if not s.live('wait_log "Shell Changed to Province Shell" 30'):
        raise RuntimeError('не вошёл в 25')


def escape(s, meta, tr, D, trace='trace.jsonl', key='fEsc'):
    meta[key] = s.mem.frame()
    s.mark()
    s.live('key Escape', 'wait_log "Shell Restored to Realm Shell" 10', 'sleep 1')
    meta['frames' + trace] = tr.stop(D / trace)


def workers_of(s, bi):
    return sorted(i for i, m in s.mem.men(fields={'work', 'caste', 'hp'}).items() if m.get('work') == bi)


def assign_run(name, start, bi, n_plus, wait, minus=False):
    D, s, meta = begin(name, start)
    tr = None
    try:
        s.load(0)
        tr = Tracer(s.mem, TF, blds=[bi])
        enter(s)
        meta['fEnter'] = s.mem.frame()
        s.live('sleep 1.5')
        b = s.mem.blds()[bi]
        meta['bld'] = {k: b[k] for k in ('bx', 'by', 'bw', 'bh', 'name', 'menInside')}
        p = bring(s, b)
        meta['scrBld'] = p
        s.live(f'move {p[0]} {p[1]}', 'sleep 0.2', f'click {p[0]} {p[1]}', 'sleep 1.5')
        meta['work0'] = workers_of(s, bi)
        picks, fr = [], []
        for _ in range(n_plus):
            s.live(f'click {PLUS[0]} {PLUS[1]}', 'sleep 0.3')
            fr.append(s.mem.frame())
            picks.append(workers_of(s, bi))
        meta.update(picks=picks, fPlus=fr)
        s.live('move 400 560', f'sleep {wait}')
        meta['slotsBefore'] = bld_slots(s.mem, bi)
        if minus:
            meta['fMinus'] = s.mem.frame()
            s.live(f'click {MINUS[0]} {MINUS[1]}', 'sleep 0.5', 'move 400 560', 'sleep 3')
            meta['slotsAfter'] = bld_slots(s.mem, bi)
            meta['workAfter'] = workers_of(s, bi)
        escape(s, meta, tr, D)
        tr = None
        put(s.save(1), D / 'exit.tsg')
        meta['ok'] = True
    except Exception as e:  # noqa
        meta['ok'], meta['error'] = False, repr(e)
        if tr:
            tr.stop(D / 'trace.jsonl')
    finally:
        finish(D, s, meta)


def plus3t():
    assign_run('plus3t', E37 / 'save00.tsg', 629, 3, 15, minus=True)


def hutfull():
    assign_run('hutfull', S3, 629, 10, 25)


def sqenter():
    D, s, meta = begin('sqenter', SQ)
    tr = None
    try:
        s.load(0)
        tr = Tracer(s.mem, TF)
        enter(s)
        meta['fEnter'] = s.mem.frame()
        s.live('sleep 1.5')
        men = {i: m for i, m in s.mem.men(idx={280, 281, 284, 285, 286, 287}, fields={'x', 'y', 'leader', 'hp'}).items()}
        v = view(s)
        pts = [scr_man(m, v) for m in men.values()]
        meta.update(view=v, squad={i: [m['x'], m['y'], m['leader']] for i, m in men.items()}, scr=pts)
        x0, y0 = min(p[0] for p in pts) - 30, min(p[1] for p in pts) - 50
        x1, y1 = max(p[0] for p in pts) + 30, max(p[1] for p in pts) + 15
        s.live(f'move {x0} {y0}', 'sleep 0.2', 'down', 'sleep 0.2', f'move {(x0 + x1) // 2} {(y0 + y1) // 2}', 'sleep 0.2',
               f'move {x1} {y1}', 'sleep 0.3', 'up', 'sleep 0.8')
        meta['fOrder'] = s.mem.frame()
        s.live(f'move {MARCH_TO[0]} {MARCH_TO[1]}', 'sleep 0.2', f'rclick {MARCH_TO[0]} {MARCH_TO[1]}', 'sleep 0.5')
        escape(s, meta, tr, D)
        tr = None
        put(s.save(1), D / 'exit.tsg')
        tr = Tracer(s.mem, TF)
        enter(s)
        s.live('sleep 1.5')
        escape(s, meta, tr, D, 'trace2.jsonl', 'fEsc2')
        tr = None
        put(s.save(2), D / 'after.tsg')
        meta['ok'] = True
    except Exception as e:  # noqa
        meta['ok'], meta['error'] = False, repr(e)
        if tr:
            tr.stop(D / 'trace.jsonl')
    finally:
        finish(D, s, meta)


def boxsel(s, pts):
    x0, y0 = min(p[0] for p in pts) - 30, min(p[1] for p in pts) - 50
    x1, y1 = max(p[0] for p in pts) + 30, max(p[1] for p in pts) + 15
    s.live(f'move {x0} {y0}', 'sleep 0.2', 'down', 'sleep 0.2', f'move {(x0 + x1) // 2} {(y0 + y1) // 2}', 'sleep 0.2',
           f'move {x1} {y1}', 'sleep 0.3', 'up', 'sleep 0.8')


def storefull():
    """п. 11: склад заполнить ламами (cBld_Store*::vslot11 пускает ламу — остаются), затем «+» раба — назначенный идёт в полный склад."""
    D, s, meta = begin('storefull', scen=('menu', 'prophecy', 'province'))
    tr = None
    try:
        s.live('sleep 1')
        bl = prov_blds(s)
        meta['blds'] = {i: [b['name'], b['bx'], b['by'], b['bw'], b['bh'], b['menInside']] for i, b in bl.items()}
        stores = [i for i, b in bl.items() if b['name'] and 'stor' in b['name'].lower()]
        if not stores:
            raise RuntimeError('склада нет')
        bi = min(stores, key=lambda i: len(bld_slots(s.mem, i)['slots']))
        b = bl[bi]
        meta['store'] = bi
        tr = Tracer(s.mem, TF, blds=[bi])
        p = bring(s, b)
        meta['scrStore'] = p
        meta['bring'] = list(BRING_LOG)
        s.shot('store', park=(600, 590))
        sl = bld_slots(s.mem, bi)
        room = len(sl['slots']) - 1
        meta.update(room=room, inside0=sl['inside'])
        need = room - sl['inside']
        at = (p[0], min(p[1] + 80, 500))
        before = set(s.mem.men())
        s.console(f'man lama 0 {need + 3}', 'created', at=at)
        lamas = sorted(set(s.mem.men()) - before)
        meta['lamas'] = lamas
        v = view(s)
        pts = [scr_man(m, v) for m in s.mem.men(idx=set(lamas), fields={'x', 'y'}).values()]
        boxsel(s, pts)
        meta['fLamaOrder'] = s.mem.frame()
        s.live(f'move {p[0]} {p[1]}', 'sleep 0.2', f'rclick {p[0]} {p[1]}', 'sleep 0.5', 'move 600 590')
        t0 = time.time()
        while time.time() - t0 < 60 and bld_slots(s.mem, bi)['inside'] < room:
            time.sleep(0.5)
        meta['fFull'] = s.mem.frame()
        meta['slotsFull'] = bld_slots(s.mem, bi)
        s.shot('full', park=(600, 590))
        s.live(f'move {p[0]} {p[1]}', 'sleep 0.2', f'click {p[0]} {p[1]}', 'sleep 1.5')
        s.shot('panel')
        meta['work0'] = workers_of(s, bi)
        picks, fr = [], []
        for _ in range(3):
            s.live(f'click {PLUS[0]} {PLUS[1]}', 'sleep 0.3')
            fr.append(s.mem.frame())
            picks.append(workers_of(s, bi))
        meta.update(picks=picks, fPlus=fr)
        s.live('move 400 560', 'sleep 40')
        meta['slotsEnd'] = bld_slots(s.mem, bi)
        escape(s, meta, tr, D)
        tr = None
        put(s.save(1), D / 'exit.tsg')
        meta['ok'] = True
    except Exception as e:  # noqa
        meta['ok'], meta['error'] = False, repr(e)
        if tr:
            tr.stop(D / 'trace.jsonl')
    finally:
        for f in ('store.png', 'full.png', 'panel.png'):
            if (s.dir / f).exists():
                put(s.dir / f, D / f)
        finish(D, s, meta)


def sqblock():
    """п. 15, ветка «клетка строя занята»: как sqenter, но перед Escape консолью 6 мечников у цели — при входе они стоят
    (одиночки ставятся до PlaceInferior) в клетках строя у новой клетки командира."""
    D, s, meta = begin('sqblock', SQ)
    tr = None
    try:
        s.load(0)
        tr = Tracer(s.mem, TF)
        enter(s)
        s.live('sleep 1.5')
        men = s.mem.men(idx={280, 281, 284, 285, 286, 287}, fields={'x', 'y'})
        v = view(s)
        boxsel(s, [scr_man(m, v) for m in men.values()])
        meta['fOrder'] = s.mem.frame()
        meta['target'] = s.rclick_cell(*MARCH_TO)
        s.live('move 600 590', 'sleep 0.3')
        before = set(s.mem.men())
        s.console('man swordsman 0 6', 'created', at=(MARCH_TO[0], MARCH_TO[1] + 10))
        bl = sorted(set(s.mem.men()) - before)
        meta['blockers'] = {i: [m['x'], m['y']] for i, m in s.mem.men(idx=set(bl), fields={'x', 'y'}).items()}
        escape(s, meta, tr, D)
        tr = None
        put(s.save(1), D / 'exit.tsg')
        tr = Tracer(s.mem, TF)
        enter(s)
        s.live('sleep 1.5')
        escape(s, meta, tr, D, 'trace2.jsonl', 'fEsc2')
        tr = None
        put(s.save(2), D / 'after.tsg')
        meta['ok'] = True
    except Exception as e:  # noqa
        meta['ok'], meta['error'] = False, repr(e)
        if tr:
            tr.stop(D / 'trace.jsonl')
    finally:
        finish(D, s, meta)


MARCH = ((25, 185), (310, 375))   # рамка march (этапы 34, 36, 39): 41 воин у начального вида новой партии


def ranchfull():
    """п. 11: ранчо (Ranch, 4 места): рамка march (41 воин) → правый щелчок по ранчо — воины входят и через 5…21 кадр выходят
    (FUN_081b4140, п. 10), места то и дело заняты; затем «+» раба ×4 — назначенные идут в (часто полную) постройку."""
    D, s, meta = begin('ranchfull', scen=('menu', 'prophecy', 'province'))
    tr = None
    try:
        s.live('sleep 1')
        bl = prov_blds(s)
        ri = [i for i, b in bl.items() if b['name'] == 'Ranch'][0]
        b = bl[ri]
        meta['ranch'] = ri
        sl = bld_slots(s.mem, ri)
        meta.update(room=len(sl['slots']) - 1, slots0=sl, work0=workers_of(s, ri))
        tr = Tracer(s.mem, TF, blds=[ri])
        s.live(f'move {MARCH[0][0]} {MARCH[0][1]}', 'sleep 0.2', 'down', 'sleep 0.2', 'move 160 280', 'sleep 0.2',
               f'move {MARCH[1][0]} {MARCH[1][1]}', 'sleep 0.3', 'up', 'sleep 0.5')
        p = bring(s, b)
        meta.update(scrRanch=p, bring=list(BRING_LOG))
        meta['fOrder'] = s.mem.frame()
        s.live(f'move {p[0]} {p[1]}', 'sleep 0.2', f'rclick {p[0]} {p[1]}', 'sleep 0.5', 'move 600 590')
        s.live(f'move {p[0]} {p[1]}', 'sleep 0.2', f'click {p[0]} {p[1]}', 'sleep 1.5')
        s.shot('panel')
        picks, fr = [], []
        for _ in range(4):
            s.live(f'click {PLUS[0]} {PLUS[1]}', 'sleep 0.3')
            fr.append(s.mem.frame())
            picks.append(workers_of(s, ri))
        meta.update(picks=picks, fPlus=fr)
        s.live('move 400 560', 'sleep 75')
        meta['slotsEnd'] = bld_slots(s.mem, ri)
        escape(s, meta, tr, D)
        tr = None
        put(s.save(1), D / 'exit.tsg')
        meta['ok'] = True
    except Exception as e:  # noqa
        meta['ok'], meta['error'] = False, repr(e)
        if tr:
            tr.stop(D / 'trace.jsonl')
    finally:
        if (s.dir / 'panel.png').exists():
            put(s.dir / 'panel.png', D / 'panel.png')
        finish(D, s, meta)


def sqblock2():
    """п. 15, «клетка строя занята»: 12 мечников консолью у точки S, затем отряд — правый щелчок в S и сразу Escape: командир
    перенесён в S, при входе одиночки стоят на клетках строя вокруг S → PlaceInferior ищет свободную (FUN_08151160)."""
    D, s, meta = begin('sqblock2', SQ)
    tr = None
    try:
        s.load(0)
        tr = Tracer(s.mem, TF)
        enter(s)
        s.live('sleep 1.5')
        before = set(s.mem.men())
        s.console('man swordsman 0 12', 'created', at=MARCH_TO)
        bl = sorted(set(s.mem.men()) - before)
        meta['blockers'] = {i: [m['x'], m['y']] for i, m in s.mem.men(idx=set(bl), fields={'x', 'y'}).items()}
        men = s.mem.men(idx={280, 281, 284, 285, 286, 287}, fields={'x', 'y'})
        v = view(s)
        boxsel(s, [scr_man(m, v) for m in men.values()])
        meta['fOrder'] = s.mem.frame()
        s.mark()
        s.live(f'move {MARCH_TO[0]} {MARCH_TO[1]}', 'sleep 0.2', f'rclick {MARCH_TO[0]} {MARCH_TO[1]}', 'key Escape')
        s.live('wait_log "Shell Restored to Realm Shell" 10', 'sleep 1')
        meta['fEsc'] = s.mem.frame()
        meta['framestrace.jsonl'] = tr.stop(D / 'trace.jsonl')
        tr = None
        put(s.save(1), D / 'exit.tsg')
        tr = Tracer(s.mem, TF)
        enter(s)
        s.live('sleep 1.5')
        escape(s, meta, tr, D, 'trace2.jsonl', 'fEsc2')
        tr = None
        put(s.save(2), D / 'after.tsg')
        meta['ok'] = True
    except Exception as e:  # noqa
        meta['ok'], meta['error'] = False, repr(e)
        if tr:
            tr.stop(D / 'trace.jsonl')
    finally:
        finish(D, s, meta)


PLUS_CAND = [(698, 267), (699, 270), (697, 264), (700, 273), (726, 273)]   # «+» первой касты МIB ранчо (по panel.png ranchfull)


def ranchfull2():
    """п. 11, попытка 2: как ranchfull (приказ воинам доходит — 41 вход за запись, но внутри не больше 3 из 4), плюс рабы
    назначены на ранчо (остаются внутри) — свободное место одно, воины его занимают на 5…21 кадр, следующий упирается."""
    D, s, meta = begin('ranchfull2', scen=('menu', 'prophecy', 'province'))
    tr = None
    try:
        s.live('sleep 1')
        bl = prov_blds(s)
        ri = [i for i, b in bl.items() if b['name'] == 'Ranch'][0]
        b = bl[ri]
        meta['ranch'] = ri
        tr = Tracer(s.mem, TF, blds=[ri])
        p = bring(s, b)
        meta.update(scrRanch=p, bring=list(BRING_LOG))
        s.live(f'move {p[0]} {p[1]}', 'sleep 0.2', f'click {p[0]} {p[1]}', 'sleep 1.5')
        picks, fr, used = [], [], []
        for _ in range(4):
            n0 = len(workers_of(s, ri))
            for c in PLUS_CAND:
                s.live(f'click {c[0]} {c[1]}', 'sleep 0.4')
                if len(workers_of(s, ri)) > n0:
                    used.append(list(c))
                    break
            fr.append(s.mem.frame())
            picks.append(workers_of(s, ri))
        meta.update(picks=picks, fPlus=fr, plusAt=used)
        s.shot('panel')
        s.live('move 400 560', 'sleep 20')
        meta['slotsSlaves'] = bld_slots(s.mem, ri)
        BRING_LOG.clear()
        s.live('move 320 300')
        # воины: рамка march — у начального вида; вернуть вид как было (клавишами до 3549, 1978)
        t0 = time.time()
        while time.time() - t0 < 20:
            v = view(s)
            if v[0] <= 3549 and v[1] >= 1978:
                break
            s.live('keydown Left' if v[0] > 3549 else 'keydown Down', 'sleep 0.3', 'keyup Left', 'keyup Down')
        meta['viewMarch'] = list(view(s))
        v = view(s)
        fighters = s.mem.men(fields={'x', 'y', 'tribe', 'caste', 'hp', 'building'})
        pts = [scr_man(m, v) for m in fighters.values() if m['tribe'] == 0 and m['caste'] in (1, 6, 26, 10, 31, 34)
               and m['hp'] > 0 and not m['building']]
        pts = [q for q in pts if 20 < q[0] < 620 and 60 < q[1] < 540]
        meta['nBox'] = len(pts)
        boxsel(s, pts)
        p = bring(s, b)
        meta['fOrder'] = s.mem.frame()
        s.live(f'move {p[0]} {p[1]}', 'sleep 0.2', f'rclick {p[0]} {p[1]}', 'sleep 0.5', 'move 600 590', 'sleep 75')
        meta['slotsEnd'] = bld_slots(s.mem, ri)
        escape(s, meta, tr, D)
        tr = None
        put(s.save(1), D / 'exit.tsg')
        meta['ok'] = True
    except Exception as e:  # noqa
        meta['ok'], meta['error'] = False, repr(e)
        if tr:
            tr.stop(D / 'trace.jsonl')
    finally:
        if (s.dir / 'panel.png').exists():
            put(s.dir / 'panel.png', D / 'panel.png')
        finish(D, s, meta)

# «+» (pg1) раба у двухкастовой панели ранчо (castes [15, 42, 25]: фермер — слот 0 (sx 15), раб — слот 1 (sx 73), MIB_SLOTS):
# x = 645 + sx + 0x25, y = 34 + 0x95 + 0x54 (вид порта palace.ts mibElements, bld-work.ts mib(0x95); начало боковой панели
# (645, 34) — по школе plus3.py: (726, 273) = 645 + 44 + 0x25, 34 + 0x9b + 0x54). ranchfull2 жал (698, 267) — «+» фермера.
PLUS_SLAVE = [(759, 271), (757, 269)]


def ranchfull3():
    """п. 11, попытка 3 (точные кнопки «+» раба — PLUS_SLAVE): как ranchfull (приказ воинам доходит — 41 вход за запись, но внутри не больше 3 из 4), плюс рабы
    назначены на ранчо (остаются внутри) — свободное место одно, воины его занимают на 5…21 кадр, следующий упирается."""
    D, s, meta = begin('ranchfull3', scen=('menu', 'prophecy', 'province'))
    tr = None
    try:
        s.live('sleep 1')
        bl = prov_blds(s)
        ri = [i for i, b in bl.items() if b['name'] == 'Ranch'][0]
        b = bl[ri]
        meta['ranch'] = ri
        tr = Tracer(s.mem, TF, blds=[ri])
        p = bring(s, b)
        meta.update(scrRanch=p, bring=list(BRING_LOG))
        s.live(f'move {p[0]} {p[1]}', 'sleep 0.2', f'click {p[0]} {p[1]}', 'sleep 1.5')
        picks, fr, used = [], [], []
        for _ in range(4):
            n0 = len(workers_of(s, ri))
            for c in PLUS_SLAVE:
                s.live(f'click {c[0]} {c[1]}', 'sleep 0.4')
                if len(workers_of(s, ri)) > n0:
                    used.append(list(c))
                    break
            fr.append(s.mem.frame())
            picks.append(workers_of(s, ri))
        meta.update(picks=picks, fPlus=fr, plusAt=used)
        s.shot('panel')
        s.live('move 400 560', 'sleep 30')
        meta['slotsSlaves'] = bld_slots(s.mem, ri)
        BRING_LOG.clear()
        s.live('move 320 300')
        # воины: рамка march — у начального вида; вернуть вид как было (клавишами до 3549, 1978)
        t0 = time.time()
        while time.time() - t0 < 20:
            v = view(s)
            if v[0] <= 3549 and v[1] >= 1978:
                break
            s.live('keydown Left' if v[0] > 3549 else 'keydown Down', 'sleep 0.3', 'keyup Left', 'keyup Down')
        meta['viewMarch'] = list(view(s))
        v = view(s)
        fighters = s.mem.men(fields={'x', 'y', 'tribe', 'caste', 'hp', 'building'})
        pts = [scr_man(m, v) for m in fighters.values() if m['tribe'] == 0 and m['caste'] in (1, 6, 26, 10, 31, 34)
               and m['hp'] > 0 and not m['building']]
        pts = [q for q in pts if 20 < q[0] < 620 and 60 < q[1] < 540]
        meta['nBox'] = len(pts)
        boxsel(s, pts)
        p = bring(s, b)
        meta['fOrder'] = s.mem.frame()
        s.live(f'move {p[0]} {p[1]}', 'sleep 0.2', f'rclick {p[0]} {p[1]}', 'sleep 0.5', 'move 600 590', 'sleep 75')
        meta['slotsEnd'] = bld_slots(s.mem, ri)
        escape(s, meta, tr, D)
        tr = None
        put(s.save(1), D / 'exit.tsg')
        meta['ok'] = True
    except Exception as e:  # noqa
        meta['ok'], meta['error'] = False, repr(e)
        if tr:
            tr.stop(D / 'trace.jsonl')
    finally:
        if (s.dir / 'panel.png').exists():
            put(s.dir / 'panel.png', D / 'panel.png')
        finish(D, s, meta)


def pipe12():
    """п. 12 («труба»): Load save00 e37-school → вход → школа 629 →
    A) «+» раба дважды без кадра между (down, up, down, up одной пачкой) → 1 с → кто назначен;
    B) «+» и Escape одной пачкой → кто назначен в Realm (exit.tsg) → повторный вход (trace2: первые кадры) → 1,5 с → кто
       назначен → Escape (after.tsg)."""
    D, s, meta = begin('pipe12', E37 / 'save00.tsg')
    tr = None
    try:
        s.load(0)
        tr = Tracer(s.mem, TF, blds=[629])
        enter(s)
        s.live('sleep 1.5')
        b = s.mem.blds()[629]
        p = bring(s, b)
        s.live(f'move {p[0]} {p[1]}', 'sleep 0.2', f'click {p[0]} {p[1]}', 'sleep 1.5', f'move {PLUS[0]} {PLUS[1]}', 'sleep 0.5')
        meta['work0'] = workers_of(s, 629)
        f0 = s.mem.frame()
        s.live('down', 'up', 'down', 'up')
        f1 = s.mem.frame()
        s.live('sleep 1')
        meta['A'] = {'f0': f0, 'f1': f1, 'work': workers_of(s, 629)}
        s.live('sleep 0.5')
        f0 = s.mem.frame()
        s.mark()
        s.live('down', 'up', 'key Escape')
        f1 = s.mem.frame()
        s.live('wait_log "Shell Restored to Realm Shell" 10', 'sleep 1')
        meta['B'] = {'f0': f0, 'f1': f1, 'fEsc': s.mem.frame(), 'workRealm': workers_of(s, 629)}
        meta['framestrace.jsonl'] = tr.stop(D / 'trace.jsonl')
        tr = None
        put(s.save(1), D / 'exit.tsg')
        tr = Tracer(s.mem, TF, blds=[629])
        enter(s)
        meta['B']['workEnter'] = workers_of(s, 629)
        s.live('sleep 1.5')
        meta['B']['workAfter'] = workers_of(s, 629)
        escape(s, meta, tr, D, 'trace2.jsonl', 'fEsc2')
        tr = None
        put(s.save(2), D / 'after.tsg')
        meta['ok'] = True
    except Exception as e:  # noqa
        meta['ok'], meta['error'] = False, repr(e)
        if tr:
            tr.stop(D / 'trace.jsonl')
    finally:
        finish(D, s, meta)


def selected(mem, tribe=0):
    """SelectedMen племени (cProvince+0x40de4: [+4 + 4·племя] → tPtrSet {ёмкость, данные}; номер человека +0x96) — как
    blib.py этапа 39 (oracle-b). Нет провинции — None."""
    p = mem.u32(CURPROV_ADDR)
    if not p:
        return None
    st = mem.u32(p + 0x40de4 + 4 + 4 * tribe)
    if not st:
        return []
    cap, data = mem.u32(st), mem.u32(st + 4)
    ptrs = struct.unpack(f'<{cap}I', mem.read(data, 4 * cap)) if cap and cap < 4096 else ()
    return [struct.unpack('<H', mem.read(x + 0x96, 2))[0] for x in ptrs if x]


def sel_poll(s, sec):
    """Выделение по кадрам провинции (опрос ~2 мс) в течение sec: [[кадр, [номера]]] — только смены."""
    out, t0 = [], time.time()
    while time.time() - t0 < sec:
        try:
            f, sel = s.mem.frame(), selected(s.mem)
        except OSError:
            sel, f = None, -1
        if not out or out[-1][1] != sel:
            out.append([f, sel])
        time.sleep(0.002)
    return out


def selesc():
    """п. 12 (выделение трубой): Load save00 e37-school → вход → школа 629 в окне →
    B) рамка вокруг школы (move, down, move, up) и Escape одной пачкой → выделение в Realm → повторный вход: выделение по
       кадрам (опрос памяти) — появится ли рамка в первом кадре входа (сообщение 0xb из остатка трубы);
    A) контроль: та же рамка одной пачкой без Escape → выделение через 0,5 с (рамка за один кадр работает)."""
    D, s, meta = begin('selesc', E37 / 'save00.tsg')
    try:
        s.load(0)
        enter(s)
        s.live('sleep 1.5')
        b = s.mem.blds()[629]
        p = bring(s, b)
        box = (p[0] - 150, p[1] - 90, p[0] + 150, p[1] + 70)
        meta['box'], meta['view'] = list(box), list(view(s))
        meta['sel0'] = selected(s.mem)
        s.live(f'move {box[0]} {box[1]}', 'sleep 0.3')
        meta['fB'] = s.mem.frame()
        s.mark()
        s.live('down', f'move {(box[0] + box[2]) // 2} {(box[1] + box[3]) // 2}', f'move {box[2]} {box[3]}', 'up', 'key Escape')
        s.live('wait_log "Shell Restored to Realm Shell" 10', 'sleep 1')
        meta['selRealm'] = selected(s.mem)
        put(s.save(1), D / 'exit.tsg')
        s.mark()
        s.live(f'move {PROV_RCLICK[0]} {PROV_RCLICK[1]}', 'sleep 0.3', f'rclick {PROV_RCLICK[0]} {PROV_RCLICK[1]}')
        meta['selEnter'] = sel_poll(s, 4)
        s.live('sleep 0.5', 'key Escape', 'wait_log "Shell Restored to Realm Shell" 10', 'sleep 1')
        enter(s)
        s.live('sleep 1.5')
        meta['viewA'] = list(view(s))
        meta['selA0'] = selected(s.mem)
        s.live(f'move {box[0]} {box[1]}', 'sleep 0.3', 'down', f'move {(box[0] + box[2]) // 2} {(box[1] + box[3]) // 2}', f'move {box[2]} {box[3]}', 'up', 'sleep 0.5')
        meta['selA'] = selected(s.mem)
        meta['ok'] = True
    except Exception as e:  # noqa
        meta['ok'], meta['error'] = False, repr(e)
    finally:
        finish(D, s, meta)


RUNS = {'selesc': selesc, 'pipe12': pipe12, 'ranchfull3': ranchfull3, 'ranchfull2': ranchfull2, 'ranchfull': ranchfull, 'sqblock2': sqblock2, 'plus3t': plus3t, 'hutfull': hutfull, 'sqenter': sqenter, 'storefull': storefull, 'sqblock': sqblock}


def manifest():
    lines = []
    for f in sorted(OUT.rglob('*')):
        if f.is_file() and f.relative_to(OUT).parts[0] in RUNS:
            lines.append(f'{hashlib.sha256(f.read_bytes()).hexdigest()}  {f.relative_to(MAIN)}')
    (Path(__file__).resolve().parents[1] / 'out/manifest-oracle.sha256').write_text('\n'.join(lines) + '\n')
    print(len(lines), 'файлов')


if __name__ == '__main__':
    a = sys.argv[1:]
    if a[:1] == ['run']:
        for n in a[1:]:
            stop50()
            RUNS[n]()
    elif a[:1] == ['manifest']:
        manifest()
    else:
        print(__doc__)
