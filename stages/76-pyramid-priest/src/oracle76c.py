#!/usr/bin/env python3
"""Этап 76, замечание 46 (кнопка «повысить» в командиры): запись эталона. Память игры только читается (кроме камеры —
подмостки, пишутся в meta.json).

  ORACLE_LOCK_TIMEOUT=10800 python3 -I stages/76-pyramid-priest/src/oracle76c.py run       # все сцены одним сеансом
  python3 -I stages/76-pyramid-priest/src/oracle76c.py serve                                # разведка (fifo)
  python3 -I stages/76-pyramid-priest/src/oracle76c.py manifest  # → stages/76-pyramid-priest/out/manifest-oracle-commander.sha256

Сеанс (out/run --session) берёт блокировку эталона сам и держит её до выхода. Новая партия Prophecy → провинция 25 →
пробел (боковая панель) → по сценам: щелчок по человеку (проверка — набор выделения cSelectedMen, curProvince + 0x40de4),
кадр панели, щелчок «повысить» (cVOMotePanel (0x17, 6) панели одного: экран ≈ 663, 306) / «понизить» (743, 306) + Return,
снимок людей провинции до и после (каста, номер, troopCaste +0x27c, HP/ST/ATT/DEF текущие и максимум, опыт, отряд, doing),
набор выделения и кадр после.
  P1 лучник → «повысить»; P2 мечник; P3 копейщик; P4 раб и разведчик — «повысить» (серая); P5 командир из P1 → «понизить»
  (окно — Return); P6 подчинённый отряда: командир + лучник рамкой → g (GROUP) → щелчок по лучнику → «повысить».
"""
import json, shutil, struct, sys, time
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
from olib76c import *  # noqa
import olib76c as L

MANIFEST = REPO / 'stages/76-pyramid-priest/out/manifest-oracle-commander.sha256'
PLAYER = 0
SLAVE, ARCHER, SPEARMAN, SWORDSMAN, COMM1, SCOUT, HERO_SP = 25, 6, 1, 26, 10, 31, 34
SEL_OFF = 0x40de4                    # cSelectedMen[племя]: curProvince + 0x40de4 + 4 + 4·племя → tPtrSet (+4 данные, +8 число)
PROMOTE_AT = (0x280 + 0x17 + 8, 0x1e + 0x89 + 0x85 + 6 + 8)   # «повысить»: боковая панель + панель людей + mote + кнопка
DEMOTE_AT = (0x280 + 0x67 + 8, 0x1e + 0x89 + 0x85 + 6 + 8)
PARK = (790, 590)


def sel(m, P, tribe=PLAYER):
    """Номера выделенных (набор cSelectedMen племени; пустые ячейки — 0)."""
    s = m.u32(P + SEL_OFF + 4 + 4 * tribe)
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


def man_full(m, i):
    """Человек по номеру: поля olib + cur/max (+0x60/+0x70, 4 × i32), опыт +0x80, troopCaste +0x27c (у Comm1)."""
    p = m.u32(MANS_ADDR + 4 * i)
    if not p:
        return None
    d = m.man(p)
    b = m.read(p, 0x280)
    d['cur'] = list(struct.unpack_from('<4i', b, 0x60))
    d['max'] = list(struct.unpack_from('<4i', b, 0x70))
    d['xp'] = struct.unpack_from('<I', b, 0x80)[0]
    d['troop'] = b[0x27c] if d['caste'] == COMM1 else None
    d['ptr'] = p
    return d


def people(m, P):
    """Свои люди провинции: {номер: [каста, doing, hp, лидер-номер, x, y, здание]} (все, и призраки)."""
    out = {}
    ptrs = m.man_ptrs(8192)
    p2i = {}
    for i, p in enumerate(ptrs):
        if not p:
            continue
        try:
            b = m.read(p, 0x120)
        except OSError:
            continue
        if struct.unpack_from('<I', b, 0xc4)[0] != P or b[0xb2] != PLAYER:
            continue
        p2i[p] = i
        out[i] = [b[0xb3], struct.unpack_from('<i', b, 0x11c)[0], struct.unpack_from('<i', b, 0x60)[0],
                  struct.unpack_from('<I', b, 0xc)[0], struct.unpack_from('<h', b, 0xeb)[0], struct.unpack_from('<h', b, 0xed)[0],
                  struct.unpack_from('<H', b, 0xe9)[0]]
    for v in out.values():
        v[3] = p2i.get(v[3], -1 if v[3] else 0)
    return out


def screen_of(m, x, y):
    """Клетка людей → точка экрана: центр клетки 32×20 (нечётная строка — на 16 левее), окно карты с y = 30 (как порт)."""
    vx, vy = view_xy(m)
    return x * 32 - (16 if y & 1 else 0) + 16 - vx, y * 10 + 30 - vy


def center_on(s, P, x, y, meta):
    """Подмостки: камера так, чтобы клетка была в середине окна карты (640 × 540)."""
    vx, vy = x * 32 - 320, y * 10 - 270
    s.mem.poke_i32(P + L.PROV_VIEW[0], vx)
    s.mem.poke_i32(P + L.PROV_VIEW[1], vy)
    s.live('sleep 1')
    meta['pokes'].append({'view': [vx, vy]})


def click_man(s, P, i, meta, tag):
    """Щелчок по человеку i: середина рамки над центром клетки; проверка — набор выделения = [i]."""
    d = man_full(s.mem, i)
    center_on(s, P, d['x'], d['y'], meta)
    for dy in (-10, -14, -6, -18, 0):
        x, y = screen_of(s.mem, d['x'], d['y'])
        s.live(f'move {x} {y + dy}', 'sleep 0.3', f'click {x} {y + dy}', 'sleep 0.8')
        if sel(s.mem, P) == [i]:
            ev(meta, s, f'{tag}-select', man=i, at=[x, y + dy])
            return True
    ev(meta, s, f'{tag}-select-miss', man=i, sel=sel(s.mem, P))
    return False


def ev(meta, s, tag, **kw):
    meta['events'].append({'tag': tag, 'frame': s.mem.frame(), 't': round(time.time() - meta['_t0'], 2), **kw})
    log(f'   {tag} @ {meta["events"][-1]["frame"]} {kw if kw else ""}')


def snapshot(s, P, ids):
    return {'frame': s.mem.frame(), 'sel': sel(s.mem, P), 'men': {i: man_full(s.mem, i) for i in ids if man_full(s.mem, i)},
            'people': people(s.mem, P), 'rng': L.rng(s.mem)}


def press(s, xy, tag, meta):
    s.live(f'move {xy[0]} {xy[1]}', 'sleep 0.4')
    s.shot(f'{tag}-hover')
    s.live(f'click {xy[0]} {xy[1]}', 'sleep 1')
    ev(meta, s, f'{tag}-click', at=list(xy))


def scene(s, P, meta, out, tag, i, button, confirm=False):
    """Выделить i → кадр → кнопка → кадр, снимки до/после."""
    stop_check()
    rec = {'man': i}
    if not click_man(s, P, i, meta, tag):
        rec['error'] = 'не выделился'
        return rec
    s.live(f'move {PARK[0]} {PARK[1]}', 'sleep 0.6')
    s.shot(f'{tag}-before')
    rec['before'] = snapshot(s, P, [i])
    press(s, PROMOTE_AT if button == 'promote' else DEMOTE_AT, tag, meta)
    if confirm:
        s.shot(f'{tag}-confirm')
        s.live('key Return', 'sleep 1')
        ev(meta, s, f'{tag}-return')
    s.live(f'move {PARK[0]} {PARK[1]}', 'sleep 1')
    after_ids = [i] + [k for k in rec['before']['sel'] if k != i]
    rec['after'] = snapshot(s, P, after_ids)
    s.shot(f'{tag}-after')
    (out / f'{tag}.json').write_text(json.dumps(rec, default=str))
    a = rec['after']['men'].get(i)
    log(f'   {tag}: каста {rec["before"]["men"][i]["caste"]} → {a and a["caste"]}, troop {a and a["troop"]}, sel {rec["after"]["sel"]}')
    return rec


def first(m, P, caste, exclude=()):
    """Одиночка касты (не в отряде, не в постройке, жив), ближе к середине вида."""
    pp = people(m, P)
    led = {v[3] for v in pp.values() if v[3] > 0}
    c = [i for i, v in pp.items() if v[0] == caste and v[1] not in (2, 10) and v[2] > 0 and v[3] == 0 and not v[6]
         and i not in led and i not in exclude]
    return sorted(c)[0] if c else None


def open_session(name):
    out = WORK / name
    shutil.rmtree(out, ignore_errors=True)
    out.mkdir(parents=True)
    s = Session(f'x76c-{name}', scen=('menu', 'prophecy', 'province'))
    meta = {'id': name, 'events': [], 'pokes': [], '_t0': time.time()}
    s.live('sleep 1')
    P = s.mem.u32(CURPROV_ADDR)
    meta['prov'] = P
    meta['view0'] = list(view_xy(s.mem))
    s.live(f'move {PARK[0]} {PARK[1]}', 'sleep 0.3')
    s.shot('start')
    s.mark()
    s.live('key space', 'sleep 1.5')        # боковая панель (кнопка sp, FUN_080bf160)
    s.shot('panel')
    return s, out, meta, P


def finish(s, out, meta):
    for p in s.dir.glob('*.png'):
        shutil.copyfile(p, out / p.name)
    if (s.dir / 'game.log').exists():
        shutil.copyfile(s.dir / 'game.log', out / 'game.log')
    meta.pop('_t0', None)
    (out / 'meta.json').write_text(json.dumps(meta, ensure_ascii=False, indent=1, default=str))
    s.quit()


def run(name='p'):
    s, out, meta, P = open_session(name)
    try:
        m = s.mem
        meta['start'] = people(m, P)
        a = first(m, P, ARCHER)
        scene(s, P, meta, out, 'p1-archer', a, 'promote')
        scene(s, P, meta, out, 'p2-swordsman', first(m, P, SWORDSMAN), 'promote')
        scene(s, P, meta, out, 'p3-spearman', first(m, P, SPEARMAN), 'promote')
        scene(s, P, meta, out, 'p4-slave', first(m, P, SLAVE), 'promote')
        scene(s, P, meta, out, 'p4-scout', first(m, P, SCOUT), 'promote')
        scene(s, P, meta, out, 'p5-demote', a, 'demote', confirm=True)
        p6(s, P, meta, out)
        ev(meta, s, 'end')
    except Exception as e:  # noqa
        meta['error'] = repr(e)
        log(f'ОШИБКА: {e!r}')
    finally:
        finish(s, out, meta)


def p6(s, P, meta, out):
    """Подчинённый отряда: командир (Comm1 без отряда) и лучник рядом → рамкой выделить обоих → клавиша g (GROUP, ровно один
    лидер) → щелчок по лучнику → «повысить»."""
    m = s.mem
    pp = people(m, P)
    led = {v[3] for v in pp.values() if v[3] > 0}
    comm = sorted(i for i, v in pp.items() if v[0] == COMM1 and v[1] not in (2, 10) and v[2] > 0 and not v[6])
    rec = {'comm': comm}
    if not comm:
        rec['error'] = 'нет командира'
        (out / 'p6-squad.json').write_text(json.dumps(rec))
        return
    arch = [i for i, v in pp.items() if v[0] == ARCHER and v[1] not in (2, 10) and v[2] > 0 and v[3] == 0 and not v[6] and i not in led]
    dist = lambda c, i: abs(pp[i][4] - pp[c][4]) + abs(pp[i][5] - pp[c][5]) / 2
    c = min(comm, key=lambda c: min(dist(c, i) for i in arch))       # командир, у которого лучник ближе всех
    cd = man_full(m, c)
    arch.sort(key=lambda i: dist(c, i))
    rec['c'] = c
    rec['archers'] = arch[:3]
    a = arch[0]
    ad = man_full(m, a)
    center_on(s, P, (cd['x'] + ad['x']) // 2, (cd['y'] + ad['y']) // 2, meta)
    cx, cy = screen_of(m, cd['x'], cd['y'])
    ax, ay = screen_of(m, ad['x'], ad['y'])
    # выделить обоих: щелчок по командиру, затем Shift + щелчок по лучнику ❓ (добавление к выделению); проверка — набор
    click_man(s, P, c, meta, 'p6-comm')
    s.live('keydown Shift_L', 'sleep 0.2', f'move {ax} {ay - 10}', 'sleep 0.3', f'click {ax} {ay - 10}', 'sleep 0.3', 'keyup Shift_L', 'sleep 0.8')
    rec['selBoth'] = sel(m, P)
    if sorted(rec['selBoth']) != sorted([c, a]):
        x0, y0, x1, y1 = min(cx, ax) - 20, min(cy, ay) - 35, max(cx, ax) + 20, max(cy, ay) + 8
        s.live(f'move {x0} {y0}', 'down', f'move {x1} {y1}', 'sleep 0.3', 'up', 'sleep 0.8')
        rec['selBox'] = sel(m, P)
    s.live('key g', 'sleep 1.5')
    ev(meta, s, 'p6-group', sel=sel(m, P))
    rec['grouped'] = {a: man_full(m, a)['leader'] == cd['ptr']}
    s.shot('p6-grouped', park=PARK)
    rec['scene'] = scene(s, P, meta, out, 'p6-member', a, 'promote')
    (out / 'p6-squad.json').write_text(json.dumps(rec, default=str))


def run6(name='p6'):
    """Только P6 (отряд) — отдельным сеансом с новой партии."""
    s, out, meta, P = open_session(name)
    try:
        meta['start'] = people(s.mem, P)
        p6(s, P, meta, out)
        ev(meta, s, 'end')
    except Exception as e:  # noqa
        meta['error'] = repr(e)
        log(f'ОШИБКА: {e!r}')
    finally:
        finish(s, out, meta)


def serve_main():
    s, out, meta, P = open_session('serve')
    try:
        L.serve(s, str(WORK / '_serve.fifo'), str(WORK / '_serve.out'), dict(globals(), P=P, meta=meta, out=out))
    finally:
        finish(s, out, meta)


def manifest():
    import hashlib
    lines = []
    for p in sorted(WORK.rglob('*')):
        if p.is_file() and not any(x.startswith('_') or x == 'serve' for x in p.relative_to(WORK).parts):
            lines.append(f'{hashlib.sha256(p.read_bytes()).hexdigest()}  work/76-pyramid-priest/commander/{p.relative_to(WORK)}')
    MANIFEST.write_text('\n'.join(lines) + '\n')
    log(f'{len(lines)} файлов → {MANIFEST}')


if __name__ == '__main__':
    {'run': lambda: run(*sys.argv[2:]), 'run6': lambda: run6(*sys.argv[2:]), 'serve': serve_main, 'manifest': manifest}[sys.argv[1]]()
