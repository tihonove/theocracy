#!/usr/bin/env python3
"""Этап 74, п. 4 и 5: запись эталона на сохранении человека save02 (Load из меню).

  ORACLE_LOCK_TIMEOUT=10800 ~/workspace/theocracy/stages/0-oracle/out/lock python3 -I stages/74-tails/src/oracle74.py run
  ORACLE_LOCK_TIMEOUT=10800 ~/workspace/theocracy/stages/0-oracle/out/lock python3 -I stages/74-tails/src/oracle74.py priest
    (только п. 4: Load → сразу 32; выход — work/74-tails/oracle/save02-priest/)
  python3 -I stages/74-tails/src/oracle74.py manifest      # → stages/74-tails/out/manifest.sha256

Выход — ~/workspace/theocracy/work/74-tails/oracle/save02/ (meta.json, кадры, save-realm.tsg, game.log).
  5. Счётчик кадра предметов на земле (cMitemObj, +0x210) в столице 25: в 25 — дважды (идёт ли), затем Escape → Realm,
     время пущено, ждать ≈ 12 с — до и после (и дата Realm, счётчик кадров провинции 0x84ca135); сохранение в слот 1
     (save-realm.tsg — тот же счётчик в файле); вход в 32 — счётчики предметов 25 до и после ≈ 6 с (25 закрыта, открыта
     другая провинция).
  4. В 32 — верховный жрец звёзд №1200 (109, 298): кадр вне леса (знак виден); выделить его щелчком, правый щелчок по
     клетке леса (115, 348) — идёт в лес; ждать, пока +0xe8 ≠ 0 и он стоит; снять выделение; кадры в лесу. Если не дошёл —
     запасной путь: запись +0xe8 = 1 в память (подмостки, пишется в meta.json).
Камера — запись viewX/viewY в память (как oracle39.py h_look этапа 71) ❓.
"""
import hashlib, json, shutil, sys, time
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
from olib74 import *  # noqa
import olib74 as L

HUMAN = MAIN / 'work/human-saves'
OUT = WORK / 'save02'
MANIFEST = REPO / 'stages/74-tails/out/manifest.sha256'
SEL = 0x80
H_25 = (421, 352)                  # провинция 25 на карте Realm (oracle39.py этапа 71, H_HOME ✅ вход прошёл)
H_32 = (450, 376)                  # провинция 32: город (450, 356) этапа 48 + 20 вниз ❓ (вход проверяется по curProvince)
H_ITEMS = (3856, 2340)             # мир ближнего вида: предметы в 25 (oracle39.py H_ITEMS)
PRIEST = 1200                      # верховный жрец звёзд игрока в 32 (save02, клетка (109, 298))
FOREST = (137, 300)                # клетка леса в 32 (порт: forest-cells.ts — соседи по x ±1 и y ±1, ±2 тоже лес; y < 320 — в окне)
# (заход 1: (115, 348) — за нижним краем видимой карты, правый щелчок ушёл в панель — жрец не пошёл; запись +0xe8 = 1 в память
#  не держится — cMan::Process пересчитывает её по клетке каждый кадр)


def world(x, y):
    """Точка мира центра клетки людей (как center() oracle39: 32·x − (y нечётная ? 16 : 0) + 16, 10·y + 30)."""
    return 32 * x - (16 if y & 1 else 0) + 16, 10 * y + 30


def center(m, x, y):
    vx, vy = view_xy(m)
    wx, wy = world(x, y)
    return wx - vx, wy - vy


def look(s, P, wx, wy):
    """Камера: точка мира (wx, wy) — в середине окна карты 640×540 ❓ (запись viewX/viewY, как h_look этапа 71)."""
    s.mem.poke_i32(P + L.PROV_VIEW[0], wx - 320)
    s.mem.poke_i32(P + L.PROV_VIEW[1], wy - 300)
    s.live('sleep 1.2')
    return list(view_xy(s.mem))


def enter(s, at):
    for _ in range(3):
        s.mark()
        s.live(f'move {at[0]} {at[1]}', 'sleep 0.3', f'rclick {at[0]} {at[1]}')
        if s.live('wait_log "Shell Changed to Province Shell" 30'):
            s.live('sleep 2')
            break
    else:
        raise RuntimeError(f'не вошёл в провинцию по {at}')
    s.live('move 320 300', 'sleep 0.3', 'key F1', 'sleep 1.5')
    P = s.mem.u32(CURPROV_ADDR)
    return P, provs(s.mem).index(P)


def clear(s):
    s.live('move 700 60', 'sleep 0.2', 'click 700 60', 'sleep 0.5')


def items(m, P):
    r = {}
    for i, v in L.men_of(m, P, (5,)).items():
        r[i] = {'x': v['x'], 'y': v['y'], 'c210': v['u210']}
    return r


def snap_items(s, P, tag, meta):
    d = {'tag': tag, 't': round(time.time(), 2), 'frame': s.mem.frame(), 'day': s.mem.day(), 'items': items(s.mem, P)}
    meta.setdefault('items', []).append(d)
    log(f'   {tag}: кадр {d["frame"]} день {d["day"]} c210 {[v["c210"] for v in d["items"].values()]}')
    return d


def man(s, i):
    p = s.mem.u32(L.MANS_ADDR + 4 * i)
    return s.mem.man(p)


def run(only_priest=False):
    out = OUT.parent / 'save02-priest' if only_priest else OUT
    out.mkdir(parents=True, exist_ok=True)
    for p in out.iterdir():
        p.unlink()
    tmp = WORK / '_in' / 'save'
    shutil.rmtree(tmp.parent, ignore_errors=True)
    tmp.mkdir(parents=True)
    shutil.copyfile(HUMAN / 'save02.tsg', tmp / 'save00.tsg')
    meta = {'save': 'human-saves/save02.tsg', 'pokes': []}
    s = Session('x74-save02', saves=tmp)
    try:
        s.load(0)
        # ---- 5: счётчик предметов
        if only_priest:
            raise SkipItems
        P25, k = enter(s, H_25)
        meta['p25'] = {'ptr': P25, 'index': k}
        log(f'   вошёл: провинция {k}')
        meta['view25'] = look(s, P25, *H_ITEMS)
        snap_items(s, P25, 'in25-a', meta)
        s.live('sleep 2')
        snap_items(s, P25, 'in25-b', meta)
        s.shot('in25', park=(700, 590))
        s.to_realm()
        snap_items(s, P25, 'realm-a', meta)
        meta['runningAtRealm'] = s.running()
        if not meta['runningAtRealm']:
            s.unpause()
        snap_items(s, P25, 'realm-b', meta)
        s.live('sleep 12')
        snap_items(s, P25, 'realm-c', meta)
        s.pause()
        snap_items(s, P25, 'realm-paused', meta)
        sv = s.save(1)
        shutil.copyfile(sv, out / 'save-realm.tsg')
        snap_items(s, P25, 'realm-saved', meta)
        s.unpause()
        P32, k = enter(s, H_32)
        meta['p32'] = {'ptr': P32, 'index': k}
        log(f'   вошёл: провинция {k}')
        snap_items(s, P25, 'in32-a', meta)
        s.live('sleep 6')
        snap_items(s, P25, 'in32-b', meta)
        priest_part(s, meta, P32, k)
    except SkipItems:
        try:
            P32, k = enter(s, H_32)
            meta['p32'] = {'ptr': P32, 'index': k}
            priest_part(s, meta, P32, k)
        except Exception as e:
            meta['error'] = repr(e)
            log(f'ОШИБКА: {e!r}')
    except Exception as e:
        meta['error'] = repr(e)
        log(f'ОШИБКА: {e!r}')
    finally:
        for p in s.dir.glob('*.png'):
            shutil.copyfile(p, out / p.name)
        if (s.dir / 'game.log').exists():
            shutil.copyfile(s.dir / 'game.log', out / 'game.log')
        (out / 'meta.json').write_text(json.dumps(meta, ensure_ascii=False, indent=1, default=str))
        s.quit()


class SkipItems(Exception):
    pass


def priest_part(s, meta, P32, k):
        if k != 32:
            raise RuntimeError(f'вошёл не в 32, а в {k}')
        # ---- 4: знак верховного жреца
        pr = man(s, PRIEST)
        meta['priest0'] = pr
        log(f'   жрец {PRIEST}: {pr["caste"]} клетка ({pr["x"]}, {pr["y"]}) e8 {pr["e8"]} hp-flag {pr["u210"]} сфера {pr["sphere"]}')
        meta['viewOut'] = look(s, P32, *world(pr['x'], pr['y']))
        s.shot('priest-out-0', park=(700, 590))
        meta['priestOutShot'] = man(s, PRIEST)
        cx, cy = center(s.mem, pr['x'], pr['y'])
        for dx, dy in ((0, -10), (0, -6), (0, -14), (-4, -10), (4, -10)):
            s.live(f'move {cx + dx} {cy + dy}', 'sleep 0.3', f'click {cx + dx} {cy + dy}', 'sleep 0.8')
            if man(s, PRIEST)['f8'] & SEL:
                break
        meta['priestSelected'] = bool(man(s, PRIEST)['f8'] & SEL)
        s.shot('priest-out-sel', park=(700, 590))
        meta['viewForest'] = look(s, P32, *world(*FOREST))
        s.shot('forest-target', park=(700, 590))
        fx, fy = center(s.mem, *FOREST)
        meta['rclick'] = [fx, fy]
        s.live(f'move {fx} {fy}', 'sleep 0.3', f'rclick {fx} {fy}', 'sleep 0.5')
        trace = []
        t0 = time.time()
        while time.time() - t0 < 240:
            v = man(s, PRIEST)
            trace.append([round(time.time() - t0, 1), v['x'], v['y'], v['e8'], v['doing']])
            if v['e8'] and v['doing'] == 0:
                time.sleep(3)
                v = man(s, PRIEST)
                if v['e8'] and v['doing'] == 0:
                    break
            time.sleep(1)
        meta['walk'] = trace
        v = man(s, PRIEST)
        log(f'   жрец: ({v["x"]}, {v["y"]}) e8 {v["e8"]} doing {v["doing"]} за {trace[-1][0]} с')
        meta['viewIn'] = look(s, P32, *world(v['x'], v['y']))
        for n in range(3):
            meta.setdefault('inShots', []).append({'name': f'priest-in-{n}', 'man': man(s, PRIEST), 'view': list(view_xy(s.mem)), 'frame': s.mem.frame()})
            s.shot(f'priest-in-{n}', park=(700, 590))
            meta['inShots'][-1]['manAfter'] = man(s, PRIEST)
            s.live('sleep 0.5')


def manifest():
    lines = []
    for p in sorted(OUT.parent.glob('save02*/*')):
        if p.is_file():
            lines.append(f'{hashlib.sha256(p.read_bytes()).hexdigest()}  work/74-tails/oracle/{p.relative_to(OUT.parent)}')
    h = HUMAN / 'save02.tsg'
    lines.append(f'{hashlib.sha256(h.read_bytes()).hexdigest()}  work/human-saves/save02.tsg')
    MANIFEST.parent.mkdir(parents=True, exist_ok=True)
    MANIFEST.write_text('\n'.join(lines) + '\n')
    log(f'{MANIFEST}: {len(lines)} файлов')


if __name__ == '__main__':
    {'run': run, 'priest': lambda: run(True), 'manifest': manifest}[sys.argv[1]]()
