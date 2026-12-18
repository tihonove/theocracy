#!/usr/bin/env python3
"""Этап 71, замечание 39 («юнитов „ювелир“ невозможно выделить»): запись эталона.

  ~/workspace/theocracy/stages/0-oracle/out/lock python3 -I stages/71-feedback-15/src/oracle39.py run [имя [разделы abc]]
  ~/workspace/theocracy/stages/0-oracle/out/lock python3 -I stages/71-feedback-15/src/oracle39.py human
  ~/workspace/theocracy/stages/0-oracle/out/lock python3 -I stages/71-feedback-15/src/oracle39.py items [save02]
    (второй заход: предметы на земле в столице 25 сохранения человека — кадры и щелчки)
    (сохранения человека save02/save01, провинция 43: щелчки по ювелирной с ювелирами внутри и по стоящим ювелирам)
    (записи: jeweler — разделы A, B; jeweler-bc — B и C после правки сценария: постройка «в руке» снимается правым щелчком)
  python3 -I stages/71-feedback-15/src/oracle39.py manifest     # → stages/71-feedback-15/out/manifest-39.sha256

Новая партия → своя 25 (ближний вид). Память игры только читается; выделение — флаг 0x80 байта +0xf8 человека
(FUN_081c03f0 SelectedMen.Add), выбранная постройка — curProvince + 0x40e74.
  A. Консолью `man <каста> 0 1` по одному человеку каждой касты рабочих и мастеров (и прочих не-бойцов) — каждый у своей
     точки. Каждому: левый щелчок по рамке касты (центр клетки − 10 по y, при промахе — соседние точки) → кто выделен;
     затем рамка 24×36 вокруг него → кто выделен.
  B. Ювелирная консолью (`building jewelry`, Shift — готовая) у свободной земли; два ювелира консолью; первый — щелчок,
     правый щелчок по ювелирной (место работы) → ждать, пока войдёт (+0xe9 = ювелирная). Кадр; щелчки по сетке точек
     ювелирной и вокруг (фигурки анимации постройки) — выделен ли ювелир внутри, какая постройка выбрана. Второй ювелир —
     снаружи (без места работы): щелчок — выделен.
  C. Escape → Realm → сохранение в слот 0 → загрузка слота 0 → вход в 25: ювелир снаружи — щелчок и рамка; ювелир
     ювелирной — где он (внутри / снаружи) и щелчок. Сохранение (save00.tsg) — в work/71-feedback-15/oracle39/ (порт
     грузит его в тесте: «ювелир из загруженного сохранения»).
"""
import json, shutil, sys, time
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
from olib39 import *  # noqa
import olib39 as L

MANIFEST = REPO / 'stages/71-feedback-15/out/manifest-39.sha256'
SEL = 0x80                          # +0xf8: бит выделения (FUN_081c03f0: |= 0x80)
JEWELER = 14
# консольные имена каст (stages/1-code-map/out/game/units.md, столбец «консоль»): рабочие и мастера (cWorker), жрецы,
# прочие не-бойцы
CASTES = [('craftsman', 14), ('farmer', 15), ('lumberjack', 19), ('miner', 20), ('builder', 8), ('slave', 25),
          ('lamadriver', 30), ('moj', 29), ('trader', 32), ('spy', 31), ('governor', 7), ('sunpriest', 0),
          ('moonpriest', 21), ('starpriest', 22), ('naturepriest', 23), ('soulpriest', 24)]
SPAWN_AT = [(170 + 44 * (k % 8), 420 + 70 * (k // 8)) for k in range(len(CASTES))]
JEWELRY_AT = (560, 500)             # ювелирная: свободная земля начального вида 25 ❓ (проверяется по памяти — поставилась ли)
JEWELERS_AT = [(430, 540), (470, 560)]
TRIES = ((0, -10), (0, -6), (0, -14), (-4, -10), (4, -10), (0, -2))


def center(m, x, y):
    """Центр клетки людей на экране (как порт: 32·x − (y нечётная ? 16 : 0) + 16, 10·y + 30 — минус камера)."""
    vx, vy = view_xy(m)
    return 32 * x - (16 if y & 1 else 0) + 16 - vx, 10 * y + 30 - vy


def selected(s, P):
    return sorted(i for i, v in L.men_of(s.mem, P).items() if v['f8'] & SEL)


def sel_bld(s, P):
    p = s.mem.u32(P + SEL_BLD)
    if not p:
        return 0
    try:
        return s.mem.u16(p + 0x17)
    except OSError:
        return -1


def clear(s):
    """Щелчок по пустой земле вверху окна — снять выделение (не по людям и постройкам) ❓ точка выбрана по кадру."""
    s.live('move 700 60', 'sleep 0.2', 'click 700 60', 'sleep 0.5')


def click_man(s, P, i, tag, meta):
    v = L.men_of(s.mem, P)[i]
    cx, cy = center(s.mem, v['x'], v['y'])
    rec = {'man': i, 'caste': v['caste'], 'cell': [v['x'], v['y']], 'building': v['building'], 'center': [cx, cy], 'tries': []}
    for dx, dy in TRIES:
        clear(s)
        s.live(f'move {cx + dx} {cy + dy}', 'sleep 0.3', f'click {cx + dx} {cy + dy}', 'sleep 0.8')
        sel = selected(s, P)
        rec['tries'].append({'at': [cx + dx, cy + dy], 'selected': sel, 'bld': sel_bld(s, P)})
        if i in sel:
            break
    rec['click'] = i in rec['tries'][-1]['selected']
    # рамка 24×36 вокруг (от верхнего левого угла, перетаскиванием)
    clear(s)
    x0, y0, x1, y1 = cx - 12, cy - 30, cx + 12, cy + 6
    s.live(f'move {x0} {y0}', 'down', 'sleep 0.2', f'move {cx} {cy - 12}', 'sleep 0.2', f'move {x1} {y1}', 'sleep 0.2', 'up',
           'sleep 0.8')
    rec['rect'] = {'box': [x0, y0, x1, y1], 'selected': selected(s, P)}
    rec['rectOk'] = i in rec['rect']['selected']
    meta['clicks'].append({'tag': tag, **rec})
    log(f'   {tag}: каста {v["caste"]} №{i} щелчок {rec["click"]} рамка {rec["rectOk"]}')
    return rec


def spawn(s, P, cmd, at, caste):
    before = set(L.men_of(s.mem, P))
    out = s.console(cmd, expect='created', at=at)
    new = [i for i, v in L.men_of(s.mem, P, (caste,)).items() if i not in before and v['tribe'] == 0]
    log(f'   console {cmd!r} @ {at} → {out} → {new}')
    return new


def place_jewelry(s, P, at):
    before = set(L.blds(s.mem, P))
    s.console('building jewelry', 'place the building')
    x, y = at
    new = {}
    for k in range(4):   # щелчок сразу после закрытия консоли иногда не ставит (прогон jeweler-bc) — повтор
        s.live(f'move {x - 2 + k} {y}', 'sleep 0.8', 'keydown Shift_L', 'keydown Shift_R', 'sleep 0.4', f'click {x - 2 + k} {y}',
               'sleep 0.4', 'keyup Shift_R', 'keyup Shift_L', 'sleep 0.8')
        new = {i: b for i, b in L.blds(s.mem, P).items() if i not in before}
        if new:
            break
    # с Shift постройка остаётся «в руке» (ставить ещё) — правый щелчок по пустой земле снимает её (иначе левый щелчок не
    # выделяет людей: так прошёл первый прогон, B-worker-before)
    s.live('move 700 60', 'sleep 0.2', 'rclick 700 60', 'sleep 0.8')
    if len(new) != 1:
        raise RuntimeError(f'ювелирная не поставилась: {new}')
    (i, b), = new.items()
    log(f'   ювелирная №{i}: {b["name"]} клетка ({b["bx"]}, {b["by"]}) {b["bw"]}×{b["bh"]} стадия {b["stage"]} стройка {b["uc"]}')
    return i, b


def section_a(s, P, meta):
    for (name, caste), at in zip(CASTES, SPAWN_AT):
        new = spawn(s, P, f'man {name} 0 1', at, caste)
        if len(new) != 1:
            meta['notes'].append({'spawn': name, 'new': new})
            continue
        meta['spawned'][name] = new[0]
    s.live('sleep 1')
    s.shot('a0-castes', park=(790, 590))
    for name, i in meta['spawned'].items():
        click_man(s, P, i, f'A-{name}', meta)
        stop_check()
    clear(s)


def section_b(s, P, meta):
    gi, g = place_jewelry(s, P, JEWELRY_AT)
    meta['jewelry'] = {'index': gi, **{k: g[k] for k in ('bx', 'by', 'bw', 'bh', 'stage', 'uc', 'room')}}
    js = []
    for at in JEWELERS_AT:
        js += spawn(s, P, 'man craftsman 0 1', at, JEWELER)
    if len(js) != 2:
        raise RuntimeError(f'ювелиры: {js}')
    meta['jewelers'] = js
    worker, idle = js
    # первый — на работу: щелчок по нему, правый щелчок по ювелирной
    r = click_man(s, P, worker, 'B-worker-before', meta)
    if not r['click']:
        raise RuntimeError('ювелир не выделился')
    at = r['tries'][-1]['at']
    s.live(f'move {at[0]} {at[1]}', 'sleep 0.3', f'click {at[0]} {at[1]}', 'sleep 0.6')
    jx, jy = JEWELRY_AT
    s.live(f'move {jx} {jy - 15}', 'sleep 0.3', f'rclick {jx} {jy - 15}', 'sleep 0.5')
    for _ in range(40):
        v = L.men_of(s.mem, P)[worker]
        if v['building'] == gi:
            break
        time.sleep(1)
    v = L.men_of(s.mem, P)[worker]
    meta['workerAfter'] = {k: v[k] for k in ('x', 'y', 'building', 'work', 'mode', 'status', 'doing', 'f8')}
    log(f'   ювелир {worker}: здание {v["building"]} работа {v["work"]}')
    clear(s)
    time.sleep(2)
    s.shot('b1-jewelry', park=(790, 590))
    # щелчки по ювелирной и вокруг (фигурки анимации постройки)
    grid = []
    for dy in range(-70, 31, 10):
        for dx in range(-60, 61, 15):
            clear(s)
            x, y = jx + dx, jy + dy
            s.live(f'move {x} {y}', 'sleep 0.2', f'click {x} {y}', 'sleep 0.5')
            grid.append({'at': [x, y], 'selected': selected(s, P), 'bld': sel_bld(s, P)})
    meta['jewelryGrid'] = grid
    meta['workerEverSelected'] = any(worker in g['selected'] for g in grid)
    log(f'   сетка {len(grid)} щелчков: ювелир внутри выделился — {meta["workerEverSelected"]}; постройки: '
        f'{sorted(set(g["bld"] for g in grid))}')
    click_man(s, P, idle, 'B-idle', meta)
    clear(s)


def section_c(s, P, meta):
    s.to_realm()
    path = s.save(0)
    meta['saved'] = str(path)
    shutil.copyfile(path, WORK / 'save00.tsg')
    s.load(0)
    s.to_province()
    P = s.mem.u32(CURPROV_ADDR)
    time.sleep(3)
    men = L.men_of(s.mem, P)
    worker, idle = meta['jewelers']
    meta['loaded'] = {str(i): {k: men[i][k] for k in ('x', 'y', 'building', 'work', 'mode', 'doing')} for i in (worker, idle) if i in men}
    s.shot('c0-loaded', park=(790, 590))
    click_man(s, P, idle, 'C-idle-loaded', meta)
    if men.get(worker, {}).get('building', 1) == 0:
        click_man(s, P, worker, 'C-worker-loaded', meta)
    for name in ('farmer', 'slave', 'builder'):
        i = meta['spawned'].get(name)
        if i is None:
            continue
        if i in men and men[i]['building'] == 0:
            click_man(s, P, i, f'C-{name}-loaded', meta)


HUMAN = MAIN / 'work/human-saves'
H_TOWN43 = (466, 438)               # город провинции 43 на карте Realm (крест town, +20 вниз — как e2e порта)
H_GOLDSMITH = {802: (5856, 1500), 1089: (6000, 1590), 1090: (5712, 1350)}  # центр рамки ювелирной (buildingRect порта), px мира
H_GRID = [(dx, dy) for dy in range(-80, 41, 10) for dx in range(-96, 97, 16)]


def h_enter(s, at):
    for _ in range(3):
        s.mark()
        s.live(f'move {at[0]} {at[1]}', 'sleep 0.3', f'rclick {at[0]} {at[1]}')
        if s.live('wait_log "Shell Changed to Province Shell" 30'):
            s.live('sleep 2')
            break
    else:
        raise RuntimeError('не вошёл в провинцию 43')
    s.mark()
    s.live('move 320 300', 'sleep 0.3', 'key F1', 'sleep 1.5')
    return s.mem.u32(CURPROV_ADDR)


def h_look(s, P, wx, wy):
    """Камера ближнего вида так, чтобы точка мира (wx, wy) была в середине окна карты 640×540 ❓ (камера записью в память)."""
    s.mem.poke_i32(P + L.PROV_VIEW[0], wx - 320)
    s.mem.poke_i32(P + L.PROV_VIEW[1], wy + 30 - 300)
    s.live('sleep 1.2')
    vx, vy = view_xy(s.mem)
    return wx - vx, wy + 30 - vy


def section_h(meta):
    """Сохранения человека: save02 — 15 ювелиров внутри трёх ювелирных провинции 43; save01 — те же 15 ювелиров стоят у
    ювелирных без работы. Щелчки по ювелирной и вокруг (фигурки) и по стоящим ювелирам."""
    tmp = WORK / '_in' / 'human' / 'save'
    shutil.rmtree(tmp.parent, ignore_errors=True)
    tmp.mkdir(parents=True)
    shutil.copyfile(HUMAN / 'save02.tsg', tmp / 'save00.tsg')
    shutil.copyfile(HUMAN / 'save01.tsg', tmp / 'save01.tsg')
    s = Session('x39-human', saves=tmp)
    try:
        s.load(0)
        P = h_enter(s, H_TOWN43)
        men = L.men_of(s.mem, P)
        inside = {i: v['building'] for i, v in men.items() if v['caste'] == JEWELER and v['building']}
        meta['h02'] = {'prov': P, 'view': list(view_xy(s.mem)), 'jewelersInside': inside}
        log(f'   save02: ювелиров внутри {len(inside)}')
        for gi, (wx, wy) in H_GOLDSMITH.items():
            cx, cy = h_look(s, P, wx, wy)
            s.shot(f'h02-gs{gi}', park=(700, 590))
            grid = []
            for dx, dy in H_GRID:
                clear(s)
                x, y = cx + dx, cy + dy
                if not (0 <= x < 640 and 30 <= y < 570):
                    continue
                s.live(f'move {x} {y}', 'sleep 0.15', f'click {x} {y}', 'sleep 0.45')
                grid.append({'at': [x, y], 'selected': selected(s, P), 'bld': sel_bld(s, P)})
            sel = sorted({i for g in grid for i in g['selected']})
            blds = sorted({g['bld'] for g in grid})
            meta.setdefault('h02grid', {})[str(gi)] = {'center': [cx, cy], 'clicks': len(grid), 'menSelected': sel, 'blds': blds,
                                                       'grid': grid}
            log(f'   save02 ювелирная {gi}: {len(grid)} щелчков, выделены люди {sel}, постройки {blds}')
            break   # одной ювелирной довольно (5 ювелиров внутри); остальные — время
        s.to_realm()
        s.load(1)
        P = h_enter(s, H_TOWN43)
        men = L.men_of(s.mem, P)
        idle = [i for i, v in men.items() if v['caste'] == JEWELER and not v['building'] and v['tribe'] == 0][:5]
        meta['h01'] = {'prov': P, 'idle': idle}
        for i in idle:
            v = men[i]
            h_look(s, P, 32 * v['x'] - (16 if v['y'] & 1 else 0) + 16, 10 * v['y'])
            click_man(s, P, i, f'H01-idle-{i}', meta)
        s.shot('h01-idle', park=(700, 590))
    finally:
        for p in s.dir.glob('*.png'):
            shutil.copyfile(p, WORK / 'human' / p.name)
        if (s.dir / 'game.log').exists():
            shutil.copyfile(s.dir / 'game.log', WORK / 'human' / 'game.log')
        s.quit()


def run_human():
    out = WORK / 'human'
    shutil.rmtree(out, ignore_errors=True)
    out.mkdir(parents=True)
    meta = {'id': 'human', 'clicks': [], 'saves': {'save00.tsg': 'human-saves/save02.tsg', 'save01.tsg': 'human-saves/save01.tsg'}}
    try:
        section_h(meta)
    except Exception as e:
        meta['error'] = repr(e)
        log(f'ОШИБКА: {e!r}')
    finally:
        (out / 'meta.json').write_text(json.dumps(meta, ensure_ascii=False, indent=1, default=str))


H_HOME = (421, 352)                 # провинция 25 (столица, Halls of Freedom) на карте Realm
H_ITEMS = (3856, 2340)              # мир ближнего вида: столбик предметов на земле в 25 (клетки 120…121, 232…250 save02)


def run_items(save='save02'):
    """Второй заход (замечание 39 — «ювелиры в главной провинции не мои»): сохранение человека → Load из меню → столица 25 →
    камера на предметы на земле (cMitemObj, каста 5, племя 9). Кадры в разные моменты (анимация предмета), щелчки по каждому
    предмету (выделен ли кто-то), память: клетки, +0x210 предметов (счётчик кадра) — до и после."""
    out = WORK / f'items-{save}'
    shutil.rmtree(out, ignore_errors=True)
    out.mkdir(parents=True)
    tmp = WORK / '_in' / 'items' / 'save'
    shutil.rmtree(tmp.parent, ignore_errors=True)
    tmp.mkdir(parents=True)
    shutil.copyfile(HUMAN / f'{save}.tsg', tmp / 'save00.tsg')
    meta = {'id': f'items-{save}', 'save': save, 'clicks': []}
    s = Session(f'x39-items-{save}', saves=tmp)
    try:
        s.load(0)
        P = h_enter(s, H_HOME)
        meta['prov'] = P
        cx, cy = h_look(s, P, *H_ITEMS)
        meta['view'] = list(view_xy(s.mem))

        def items():
            r = {}
            for i, v in L.men_of(s.mem, P).items():
                if v['caste'] == 5:
                    r[i] = {'x': v['x'], 'y': v['y'], 'tribe': v['tribe'], 'building': v['building']}
            for i in r:
                ptr = s.mem.u32(L.MANS_ADDR + 4 * i)
                r[i]['c210'] = s.mem.u32(ptr + 0x210) if ptr else None
                r[i]['frame120'] = s.mem.read(ptr + 0x120, 1)[0] if ptr else None
            return r
        meta['items0'] = items()
        meta['frame0'] = s.mem.frame()
        log(f'   предметов в 25: {len(meta["items0"])}, вид {meta["view"]}')
        for k in range(4):
            s.shot(f'items-{k}', park=(700, 590))
            meta.setdefault('shots', []).append({'name': f'items-{k}', 'frame': s.mem.frame(), 'items': items()})
            s.live('sleep 0.37')
        vx, vy = meta['view']
        for i, v in sorted(meta['items0'].items()):
            x, y = 32 * v['x'] - (16 if v['y'] & 1 else 0) + 16 - vx, 10 * v['y'] + 30 - vy
            if not (0 <= x < 640 and 30 <= y < 570):
                continue
            for dx, dy in ((0, -4), (0, -10), (0, 0)):
                clear(s)
                s.live(f'move {x + dx} {y + dy}', 'sleep 0.3', f'click {x + dx} {y + dy}', 'sleep 0.6')
                f8 = {j: w['f8'] for j, w in L.men_of(s.mem, P).items() if w['f8'] & SEL}
                meta['clicks'].append({'item': i, 'at': [x + dx, y + dy], 'selected': sorted(f8), 'bld': sel_bld(s, P)})
        log(f'   щелчков по предметам {len(meta["clicks"])}, выделено: {sorted({j for c in meta["clicks"] for j in c["selected"]})}')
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


def run(name='jeweler', sections='abc'):
    WORK.mkdir(parents=True, exist_ok=True)
    out = WORK / name
    shutil.rmtree(out, ignore_errors=True)
    out.mkdir(parents=True)
    s = Session(f'x39-{name}', scen=('menu', 'prophecy', 'province'))
    meta = {'id': name, 'clicks': [], 'spawned': {}, 'notes': []}
    try:
        s.live('sleep 1')
        P = s.mem.u32(CURPROV_ADDR)
        meta['view'] = list(view_xy(s.mem))
        if 'a' in sections:
            section_a(s, P, meta)
            stop_check()
        section_b(s, P, meta)
        stop_check()
        section_c(s, P, meta)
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


def manifest():
    import hashlib
    lines = []
    for p in sorted(WORK.rglob('*')):
        if p.is_file() and not any(x.startswith('_') for x in p.relative_to(WORK).parts):
            lines.append(f'{hashlib.sha256(p.read_bytes()).hexdigest()}  work/71-feedback-15/oracle39/{p.relative_to(WORK)}')
    for p in sorted(HUMAN.glob('save*.tsg')):   # сохранения человека — вход замечания 39 (в git нет)
        lines.append(f'{hashlib.sha256(p.read_bytes()).hexdigest()}  work/human-saves/{p.name}')
    MANIFEST.write_text('\n'.join(lines) + '\n')
    log(f'{len(lines)} файлов → {MANIFEST}')


if __name__ == '__main__':
    {'run': lambda: run(*sys.argv[2:]), 'human': run_human, 'items': lambda: run_items(*sys.argv[2:]), 'manifest': manifest}[sys.argv[1]]()
