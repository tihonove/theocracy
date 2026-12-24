#!/usr/bin/env python3
"""Этап 95: запись эталона «кто пишет capacity постройки» — сцена load.

  cd stages/95-farm-capacity/src && node --no-deprecation --import ./register.mjs mk-start.ts
  ORACLE_LOCK_TIMEOUT=10800 ~/workspace/theocracy/stages/0-oracle/out/lock python3 -I stages/95-farm-capacity/src/oracle95.py load
  python3 -I stages/95-farm-capacity/src/oracle95.py manifest   # → out/manifest-work.sha256

Load start.tsg (у каждой постройки capacity = 7000 + тип) → память всех построек (на Realm, в провинцию ещё не входили) → Save
(loaded.tsg) → правый щелчок по городу 41 → память построек после входа → выход → память → Save (after.tsg).
caps.json: {метка: {номер постройки: capacity +0xae}}. Рядом: meta.json, game.log, кадры. Память только читается.
"""
import hashlib, json, shutil, sys, time
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
from olib95 import *  # noqa

TOWN = (292, 433)      # город провинции 41 на карте Realm (как этап 93)
FRAMES = 60            # кадров провинции до выхода
D = WORK / 'load'
MANIFEST = REPO / 'stages/95-farm-capacity/out/manifest-work.sha256'


def caps(m):
    return {i: b['capacity'] for i, b in m.blds().items()}


def leave(s):
    for k in range(12):
        s.live('key Return', 'sleep 1.5')
        if 'Shell Restored to Realm Shell' in s.since():
            break
        s.shot(f'exit{k}', park=(400, 560))
        s.live('key Escape', 'sleep 1.5')
        if 'Shell Restored to Realm Shell' in s.since():
            break
    else:
        raise RuntimeError('не вышли в Realm')
    s.live('sleep 2')


def run():
    stop_check()
    inp = D / 'in'
    shutil.rmtree(inp, ignore_errors=True)
    put(D / 'start.tsg', inp / 'save00.tsg')
    s = Session('s95-load', saves=inp, idle=900)
    meta, out = dict(scene='load', start=hashlib.sha256((D / 'start.tsg').read_bytes()).hexdigest()), {}
    try:
        s.load(0)
        meta['day'] = realm_day(s.mem)
        out['loaded'] = caps(s.mem)
        put(s.save(3), D / 'loaded.tsg')
        s.mark()
        f0 = s.mem.frame()
        s.live(f'move {TOWN[0]} {TOWN[1]}', 'sleep 0.3', f'rclick {TOWN[0]} {TOWN[1]}')
        t0 = time.time()
        while s.mem.u32(CURPROV_ADDR) == 0:
            if time.time() - t0 > 30:
                s.shot('noenter')
                raise RuntimeError('не вошли')
            time.sleep(0.01)
        s.wait_frames(FRAMES)
        out['inside'] = caps(s.mem)
        meta['frames'] = s.mem.frame() - f0
        s.shot('inside')
        leave(s)
        out['left'] = caps(s.mem)
        put(s.save(4), D / 'after.tsg')
        meta['dayAfter'] = realm_day(s.mem)
        meta['ok'] = True
    except Exception as e:  # noqa
        meta['ok'], meta['error'] = False, repr(e)
        log('ОШИБКА', repr(e))
        s.shot('error')
    finally:
        s.quit()
    (D / 'caps.json').write_text(json.dumps(out, separators=(',', ':')))
    for p in s.dir.glob('*.png'):
        if 'menu' not in p.name:
            put(p, D / p.name)
    put(s.dir / 'game.log', D / 'game.log')
    (D / 'meta.json').write_text(json.dumps(meta, indent=1, ensure_ascii=False))
    shutil.rmtree(inp, ignore_errors=True)
    log('load', 'ok' if meta['ok'] else 'НЕТ', {k: len(v) for k, v in out.items()}, meta)


def manifest():
    rows = ['# work/95-farm-capacity — запись эталона этапа 95 (не в git); пересъёмка — src/mk-start.ts, src/oracle95.py. sha256  путь']
    for f in ('start.tsg', 'loaded.tsg', 'after.tsg', 'caps.json', 'meta.json'):
        rows.append(f'{hashlib.sha256((D / f).read_bytes()).hexdigest()}  95-farm-capacity/load/{f}')
    MANIFEST.parent.mkdir(exist_ok=True)
    MANIFEST.write_text('\n'.join(rows) + '\n')
    log(MANIFEST, len(rows))


if __name__ == '__main__':
    for a in sys.argv[1:]:
        manifest() if a == 'manifest' else run()
