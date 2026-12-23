#!/usr/bin/env python3
"""Этап 93: записи эталона «разрушить постройку» (cBuilding::vslot59) — вход в испанскую провинцию, захват испанцами в открытой
провинции (бой), Dragon1.

  ORACLE_LOCK_TIMEOUT=10800 ~/workspace/theocracy/stages/0-oracle/out/lock python3 -I stages/93-spain-ruins/src/oracle93.py <сцена>…
  python3 -I stages/93-spain-ruins/src/oracle93.py manifest   # → out/manifest-work.sha256

Старт — mk-start.ts (work/93-spain-ruins/<сцена>/start.tsg). Сцены enter, enter-men, capture, capture-pop: Load → правый щелчок по
городу → вход; приказов нет; каждая смена построек, владельца или людей провинции — строка blds.jsonl {f, owner, blds, men} (память,
только чтение; кадр цел: счётчик до и после равен); игра выходит сама (конец боя) или Escape → after.tsg. Сцена dragon: Load → сутки
до срабатывания таймера → after.tsg. Рядом: meta.json, game.log, кадры.
"""
import hashlib, json, shutil, struct, sys, time
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
from olib93 import *  # noqa
import olib93 as L

# town — точка города на карте Realm (клик); frames — предел кадров провинции
SCENES = {
    'enter': dict(prov=41, town=(292, 433), frames=400),
    'enter-men': dict(prov=41, town=(292, 433), frames=60),
    'capture': dict(prov=25, town=PROV_RCLICK, frames=9000),
    'capture-pop': dict(prov=25, town=PROV_RCLICK, frames=9000),
    'dragon': dict(prov=43, days=2),
}
MANIFEST = REPO / 'stages/93-spain-ruins/out/manifest-work.sha256'
BK = ['tribe', 'stage', 'underConstruction', 'demolish', 'res', 'ticks', 'menInside', 'stock', 'needLeft', 'cost', 'name', 'bx', 'by', 'flags', 'assigned']


def provs(m):
    return coll(m, m.u32(REALM_PTR) + 0x1468)


def snap(m, P):
    f1 = m.frame()
    owner = m.read(P + 0x40aae, 1)[0]
    b = {i: {k: v[k] for k in BK} for i, v in m.blds().items() if v['prov'] == P}
    for v in b.values():
        v['assigned'] = {c: n for c, n in enumerate(v['assigned']) if n}
    if m.frame() != f1:
        return None
    men = {}              # люди — следом: 14000 указателей дольше кадра (кадр конца чтения — fm)
    for i, p in enumerate(m.man_ptrs(14000)):
        if not p:
            continue
        r = m.read(p, 0x210)
        if struct.unpack_from('<I', r, 0xc4)[0] != P:
            continue
        t = r[0xb2]
        k = f'{t}:{r[0xb3]}'
        hp, doing = struct.unpack_from('<i', r, 0x60)[0], struct.unpack_from('<i', r, 0x11c)[0]
        inside = struct.unpack_from('<H', r, 0xe9)[0]
        d = men.setdefault(k, [0, 0, 0])      # живые снаружи, живые внутри, мёртвые
        d[2 if hp <= 0 or doing in (2, 10) else 1 if inside else 0] += 1
    return dict(f=f1, fm=m.frame(), owner=owner, blds=b, men=men)


def snap_ok(m, P):
    for _ in range(400):
        a = snap(m, P)
        if a:
            return a
        time.sleep(0.003)
    raise RuntimeError('снимок не застал целый кадр')


def key(s):
    # ход носильщиков (запасы, assigned) и люди — не повод для строки: только стадия, стройка, снос, needLeft, племя, владелец
    return json.dumps([s['owner'], {i: [v['tribe'], v['stage'], v['underConstruction'], v['demolish'], v['needLeft']] for i, v in s['blds'].items()}])


def enter(s, sc, meta):
    x, y = sc['town']
    s.mark()
    P = provs(s.mem)[sc['prov']]
    rows, last = [], None
    rows.append(dict(at='realm', **snap_ok(s.mem, P)))
    s.live(f'move {x} {y}', 'sleep 0.3')
    f0 = s.mem.frame()
    meta['frame0'] = f0
    s.live(f'rclick {x} {y}')
    t0 = time.time()
    while s.mem.u32(CURPROV_ADDR) == 0:
        if time.time() - t0 > 30:
            s.shot('noenter')
            raise RuntimeError('не вошли')
        time.sleep(0.002)
    seen, tl = 0, time.time()
    while s.mem.u32(CURPROV_ADDR) == P and s.mem.frame() - f0 < sc['frames']:
        a = snap(s.mem, P) if s.mem.frame() > f0 else None
        if a:
            if a['f'] != seen:
                seen, tl = a['f'], time.time()
            k = key(a)
            if k != last:
                rows.append(dict(at='prov', **a))
                last = k
                log(f"  кадр {a['f'] - f0}: владелец {a['owner']}, люди {a['men']}")
            elif a['f'] % 25 == 0:
                rows.append(dict(at='tick', f=a['f'], owner=a['owner'], men=a['men']))
        if time.time() - tl > 6:       # кадры встали — окно итогов
            break
        time.sleep(0.004)
    meta['framesSeen'] = s.mem.frame() - f0
    s.shot('last', park=(400, 560))
    rows.append(dict(at='stop', **snap_ok(s.mem, P)))
    out = leave(s)
    meta['exit'] = out[-40:]
    rows.append(dict(at='after', **snap_ok(s.mem, P)))
    return rows


def leave(s):
    p0 = len(s.log())
    done = lambda: 'Shell Restored to Realm Shell' in s.log()
    for k in range(12):
        if done():
            break
        s.live('key Return', 'sleep 1.5')
        if done():
            break
        s.shot(f'exit{k}', park=(400, 560))
        s.live('key Escape', 'sleep 1.5')
    if not done():
        raise RuntimeError('не вышли в Realm')
    s.live('sleep 2')
    return s.log()[max(0, p0 - 3000):].splitlines()


def days(s, sc, meta):
    P = provs(s.mem)[sc['prov']]
    rows = [dict(at='realm', day=realm_day(s.mem), **snap_ok(s.mem, P))]
    d0, last = realm_day(s.mem), None
    s.mark()
    for k in range(6):
        s.live(f'move {REALM_PARK[0]} {REALM_PARK[1]}', 'click 277 13')
        t0 = time.time()
        while time.time() - t0 < 15:
            a = snap(s.mem, P)
            if a and key(a) != last:
                last = key(a)
                rows.append(dict(at='day', day=realm_day(s.mem), **a))
            if realm_day(s.mem) >= d0 + sc['days'] and 'Destroying buildings' in s.log():
                break
            time.sleep(0.01)
        if realm_day(s.mem) >= d0 + sc['days'] and 'Destroying buildings' in s.log():
            break
        s.shot(f'stop{k}')
        s.live('move 408 387', 'sleep 0.3', 'click 408 387', 'sleep 0.5')
    # остановить время, если идёт
    a = realm_day(s.mem)
    time.sleep(1.5)
    if realm_day(s.mem) != a:
        s.live('click 277 13', 'sleep 0.5')
    meta['log'] = [l for l in s.log().splitlines() if 'Mission' in l or 'Destroying' in l or 'Killing' in l or 'Destructed' in l]
    rows.append(dict(at='after', day=realm_day(s.mem), **snap_ok(s.mem, P)))
    return rows


def run(name):
    sc, D = SCENES[name], WORK / name
    stop_check()
    inp = D / 'in'
    shutil.rmtree(inp, ignore_errors=True)
    inp.mkdir(parents=True)
    put(D / 'start.tsg', inp / 'save00.tsg')
    s = Session(f's93-{name}', saves=inp, idle=900)
    meta, rows = dict(scene=name, start=hashlib.sha256((D / 'start.tsg').read_bytes()).hexdigest()), []
    try:
        s.load(0)
        meta['day'] = realm_day(s.mem)
        rows = (days if 'days' in sc else enter)(s, sc, meta)
        try:
            p = s.save(3)
        except RuntimeError:       # окно сообщения поверх
            s.shot('savefail')
            s.live('move 408 387', 'sleep 0.3', 'click 408 387', 'sleep 1')
            p = s.save(3)
        put(p, D / 'after.tsg')
        meta['dayAfter'] = realm_day(s.mem)
        meta['ok'] = True
    except Exception as e:  # noqa
        meta['ok'], meta['error'] = False, repr(e)
        log('ОШИБКА', repr(e))
        s.shot('error')
    finally:
        s.quit()
    with open(D / 'blds.jsonl', 'w') as fo:
        for r in rows:
            fo.write(json.dumps(r, separators=(',', ':'), ensure_ascii=False) + '\n')
    for p in s.dir.glob('*.png'):
        if 'menu' not in p.name:
            put(p, D / p.name)
    put(s.dir / 'game.log', D / 'game.log')
    (D / 'meta.json').write_text(json.dumps(meta, indent=1, ensure_ascii=False))
    shutil.rmtree(inp, ignore_errors=True)
    log(name, 'ok' if meta['ok'] else 'НЕТ', 'строк', len(rows), {k: v for k, v in meta.items() if k in ('framesSeen', 'day', 'dayAfter', 'log')})


def manifest():
    rows = ['# work/93-spain-ruins — записи эталона этапа 93 (не в git); пересъёмка — src/mk-start.ts, src/oracle93.py. sha256  путь']
    for name in SCENES:
        for f in ('start.tsg', 'after.tsg', 'blds.jsonl', 'meta.json'):
            p = WORK / name / f
            if p.exists():
                rows.append(f'{hashlib.sha256(p.read_bytes()).hexdigest()}  93-spain-ruins/{name}/{f}')
    MANIFEST.parent.mkdir(exist_ok=True)
    MANIFEST.write_text('\n'.join(rows) + '\n')
    log(MANIFEST, len(rows))


if __name__ == '__main__':
    for a in sys.argv[1:]:
        manifest() if a == 'manifest' else run(a)
