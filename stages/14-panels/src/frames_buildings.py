#!/usr/bin/env python3
"""Кадры эталона для подпанелей классов постройки (этап 14, кусок А4): панель выделенной постройки каждого класса.

  python3 -I stages/14-panels/src/frames_buildings.py list
  python3 -I stages/14-panels/src/frames_buildings.py create [имя…]   # сохранения с постройками, поставленными консолью
  python3 -I stages/14-panels/src/frames_buildings.py shoot [набор…]   # кадры (эталон под блокировкой этапа 0)
  python3 -I stages/14-panels/src/frames_buildings.py manifest         # → out/manifest-frames-buildings.sha256

create: сохранение каталога этапа 5 → провинция → «ближний» по точке → консоль `allcheat` (DAT_084c9124) и
`building <имя>` (режим постановки любого типа) → щелчок с Shift (cBuilding::vslot10 0x81b5be0: при чите и
Intuition+0x74 постройка сразу готова; без Shift — стройка) → Escape → Realm → сохранение в слот 1 →
work/14-panels/a4/saves/<имя>/X.tsg. Время в провинции стоит — состояние кадра = файлу.
shoot: сохранение (каталог этапа 5 или созданное) → Load → Realm → провинция (дальний вид при входе) → по каждой постройке:
[подходы hops: «дальний» → «ближний» → щелчок] → «дальний» (если ближний) → «ближний» → щелчок zoom → щелчок по
постройке → кадр bld-<индекс>; в наборах a4 — затем снос: окно cConfirmVO (dem-<индекс>) и Escape (dem-<индекс>-no). Точки считает порт:
  cd port && THEO_WRITE_TARGETS=1 npx vitest run tests/panels-bld-targets.test.ts   → work/14-panels/targets-bld.json
Образец — frames_province.py (паузы 0.2 с, повтор при сбое управления; кадры провинции недетерминированы — сверяется
область боковой панели).
"""
import argparse, hashlib, json, shutil, subprocess, sys, time
from pathlib import Path

HERE = Path(__file__).resolve().parent
REPO = HERE.parents[2]
MAIN = Path.home() / 'workspace/theocracy'
ORACLE = REPO / 'stages/0-oracle/out'
WORK = MAIN / 'work/14-panels'
FRAMES = WORK / 'frames'
A4 = WORK / 'a4'
RUNS = MAIN / 'work/0-oracle/runs'
STOP = MAIN / 'sprints/STOP'
MANIFEST = REPO / 'stages/14-panels/out/manifest-frames-buildings.sha256'
TARGETS = WORK / 'targets-bld.json'
CONTROL = ('wait_log', 'wait_frame', 'Shell Changed', 'Shell Restored', 'Hide console', 'Show console', 'timeout')

PROV_RCLICK = (421, 352)
PARK = (700, 590)
NEAR = (160, 13)          # w1 (0x96, 3)
FAR = (183, 13)           # w2 (0xaf, 3)
SLOT_Y = lambda k: 156 + 31 * k


def log(*a):
    print(*a, flush=True)


def stop_check():
    if STOP.exists():
        txt = STOP.read_text().strip()
        if not txt or '14-panels' in txt:
            sys.exit('STOP: стоп-файл, выходим')


def load_lines():
    return ['click 43 291', 'wait_log "^Load Game" 5', 'sleep 1.5', 'click 400 156', 'wait_log "^load: save/save00.tsg" 10',
            'wait_log "^Loading OK" 20', 'wait_log "Shell Changed to Realm Shell" 10', 'sleep 2',
            f'rclick {PROV_RCLICK[0]} {PROV_RCLICK[1]}', 'wait_log "Shell Changed to Province Shell" 30', 'sleep 1.5']


def console(*cmds):
    out = ['console', 'wait_log "Show console for editing" 5', 'sleep 0.5']
    for c in cmds:
        out += [f'type "{c}"', 'sleep 0.2', 'key Return', 'sleep 0.6']
    out += ['keydown Alt_L', 'sleep 0.2', 'key c', 'sleep 0.2', 'keyup Alt_L', 'wait_log "Hide console" 10', 'sleep 0.8']
    return out


def place(name, x, y, finished=True):
    """Поставить постройку консолью в точку (x, y) ближнего вида; finished — с Shift (готовая)."""
    out = console(f'building {name}') + [f'move {x} {y}', 'sleep 0.4']
    if finished:
        out += ['keydown Shift_L', 'keydown Shift_R', 'sleep 0.3', f'click {x} {y}', 'sleep 0.3', 'keyup Shift_R', 'keyup Shift_L']
    else:
        out += [f'click {x} {y}']
    return out + ['sleep 0.8', f'move {PARK[0]} {PARK[1]}', 'sleep 0.3', f'shot placed-{name}']


def save_lines():
    return ['key Escape', 'wait_log "Shell Restored to Realm Shell" 10', 'sleep 2',
            'click 120 13', 'wait_log "^Saving Game" 5', 'sleep 1', f'click 400 {SLOT_Y(0)}', 'sleep 1', 'click 364 330',
            'wait_log "^save: save/save00.tsg" 30', 'wait_log "^Saving OK" 30', 'sleep 1']


# Созданные сохранения: база (каталог этапа 5), точка «ближний» (дальний вид), постановки (имя консоли, x, y, готовая).
# Точки подобраны в живом сеансе s14a4-explore (красная подсветка — нельзя; зелёной у оригинала нет — призрак стройки).
# Шаги: ('zoom', x, y) — «дальний» (если ближний) → «ближний» → щелчок (x, y) дальнего вида; (имя, x, y, готовая).
# a4-s6 сделан в живом сеансе s14a4-explore теми же шагами (events.log рядом с сохранением); a4-s3 — этим скриптом.
STEPS_A = [('zoom', 300, 470), ('schoola3', 330, 430, True), ('barracka3', 560, 330, True), ('jewelry', 100, 150, True),
           ('hospital1', 100, 350, True), ('zoom', 520, 470), ('weaponsmith', 220, 150, True), ('zoom', 180, 450),
           ('mhut1', 220, 150, True), ('armoury', 560, 520, True), ('lamalair', 560, 310, True)]
STEPS_B = [('zoom', 300, 470), ('schoola1', 330, 430, True), ('barracka3', 560, 330, True), ('jewelry', 100, 150, True),
           ('hospital2', 100, 350, True), ('zoom', 520, 470), ('weaponsmith', 220, 150, True), ('zoom', 180, 450),
           ('mhut2', 220, 150, True), ('armoury', 560, 520, True), ('jaguarlair', 560, 310, True)]
CREATE = {'a4-s6': dict(base='s6-year', steps=STEPS_A), 'a4-s3': dict(base='s3-built', steps=STEPS_B)}


def task_create(name, tag):
    spec = CREATE[name]
    src = MAIN / 'work/5-core/saves' / spec['base'] / 'X.tsg'
    d = A4 / 'in' / name
    d.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(src, d / 'save00.tsg')
    lines = load_lines() + console('allcheat')
    near = False
    for st in spec['steps']:
        if st[0] == 'zoom':
            lines += ([f'click {FAR[0]} {FAR[1]}', 'sleep 0.6'] if near else []) + [f'click {NEAR[0]} {NEAR[1]}', 'sleep 0.5',
                                                                                 f'move {st[1]} {st[2]}', 'sleep 0.3', f'click {st[1]} {st[2]}', 'sleep 1']
            near = True
        else:
            lines += place(*st)
    lines += save_lines()
    run = oracle_run(f's14a4-create-{name}-{tag}', lines, ('menu',), d)
    out = A4 / 'saves' / name
    out.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(run / 'save/save00.tsg', out / 'X.tsg')
    (out / 'run.json').write_text(json.dumps({'run': str(run.relative_to(MAIN)), 'base': spec['base'], 'lines': lines}, ensure_ascii=False, indent=1) + '\n')
    log(f'{name}: {out / "X.tsg"}')


SETS = {
    'bld-s1-orders': MAIN / 'work/5-core/saves/s1-orders/X.tsg',
    'bld-s2-days': MAIN / 'work/5-core/saves/s2-days/X.tsg',
    'bld-a4-s6': A4 / 'saves/a4-s6/X.tsg',
    'bld-a4-s3': A4 / 'saves/a4-s3/X.tsg',
}


DEM = (640 + 0x2f + 10, 30 + 0x1f5 + 10)   # внутри dem.raw (FUN_080e3ab0 (0x2f, 0x1f5))


def shots(t, dem=False):
    """По постройке: подходы hops (кусок А6: постройка у края окна дальнего вида) и zoom — «дальний» (если ближний) →
    «ближний» → щелчок; затем щелчок по постройке. dem — после последней: кнопка сноса → окно cConfirmVO (кадр dem-<индекс>)
    → Escape (No, кадр dem-<индекс>-no)."""
    out = []
    if not t['panelOpen']:
        out += ['key space', 'sleep 0.2']
    near = False
    for b in t['blds']:
        for z in b.get('hops', []) + [b['zoom']]:
            if near:
                out += [f'click {FAR[0]} {FAR[1]}', 'sleep 0.6']
            out += [f'click {NEAR[0]} {NEAR[1]}', 'sleep 0.5', f'move {z["x"]} {z["y"]}', 'sleep 0.3', f'click {z["x"]} {z["y"]}', 'sleep 1']
            near = True
        out += [f'move {b["x"]} {b["y"]}', 'sleep 0.3', f'click {b["x"]} {b["y"]}', 'sleep 0.3',
                f'move {PARK[0]} {PARK[1]}', 'sleep 1', f'shot bld-{b["index"]}']
    if dem and t['blds']:
        i = t['blds'][-1]['index']
        out += [f'move {DEM[0]} {DEM[1]}', 'sleep 0.3', f'click {DEM[0]} {DEM[1]}', 'sleep 0.5', f'move {PARK[0]} {PARK[1]}', 'sleep 0.8',
                f'shot dem-{i}', 'key Escape', 'sleep 0.8', f'shot dem-{i}-no']
    return out


def shoot(name, tag):
    src = SETS[name]
    if not src.exists():
        raise SystemExit(f'нет сохранения {src} (create)')
    t = json.loads(TARGETS.read_text())[name]
    d = A4 / 'in' / name
    d.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(src, d / 'save00.tsg')
    lines = load_lines() + [f'move {PARK[0]} {PARK[1]}', 'sleep 1', 'shot enter'] + shots(t, dem=name.startswith('bld-a4-'))
    run = oracle_run(f's14a4-{name}-{tag}', lines, ('menu',), d)
    dst = FRAMES / name
    if dst.exists():
        shutil.rmtree(dst)
    dst.mkdir(parents=True)
    got = []
    for png in sorted(run.glob('*.png')):
        if png.name.startswith('wait_frame-') or png.name == 'error.png':
            continue
        shutil.copyfile(png, dst / png.name)
        got.append(png.stem)
    want = [l.split()[1] for l in lines if l.startswith('shot ')]
    missing = [s for s in want if s not in got]
    if missing:
        raise SystemExit(f'набор {name}: нет кадров {missing} в {run}')
    (dst / 'run.json').write_text(json.dumps({'run': str(run.relative_to(MAIN)), 'save': str(src.relative_to(MAIN)),
                                              'lines': lines, 'frames': got}, ensure_ascii=False, indent=1) + '\n')
    log(f'{name}: {len(got)} кадров → {dst}')


def oracle_run(rid, lines, scenarios=(), saves=None, tries=3, timeout=900):
    for t in range(tries):
        stop_check()
        rid_t = rid if t == 0 else f'{rid}-r{t}'
        sc = WORK / 'scen' / f'{rid_t}.txt'
        sc.parent.mkdir(parents=True, exist_ok=True)
        sc.write_text('\n'.join(lines) + '\n')
        cmd = [str(ORACLE / 'run'), *scenarios, str(sc), '--id', rid_t, '--mute', '--timeout', str(timeout)]
        if saves:
            cmd += ['--saves', str(saves)]
        log('ПРОГОН', ' '.join(cmd))
        p = subprocess.run(cmd, capture_output=True, text=True)
        d = RUNS / rid_t
        res = json.loads((d / 'result.json').read_text()) if (d / 'result.json').exists() else {}
        if p.returncode == 0 and res.get('ok'):
            return d
        err = str(res.get('error', p.stderr[-500:]))
        log('  СБОЙ', err)
        if res and not any(c in err for c in CONTROL):
            raise SystemExit(f'прогон {rid_t}: содержательная ошибка: {err}')
    raise SystemExit(f'прогон {rid}: {tries} сбоя подряд')


def manifest():
    rows = []
    for n in SETS:
        for p in sorted((FRAMES / n).glob('*.png')):
            rows.append(f'{hashlib.sha256(p.read_bytes()).hexdigest()}  {p.relative_to(MAIN / "work")}')
    for p in sorted((A4 / 'saves').glob('*/X.tsg')):
        rows.append(f'{hashlib.sha256(p.read_bytes()).hexdigest()}  {p.relative_to(MAIN / "work")}')
    if TARGETS.exists():
        rows.append(f'{hashlib.sha256(TARGETS.read_bytes()).hexdigest()}  {TARGETS.relative_to(MAIN / "work")}')
    MANIFEST.write_text('\n'.join(rows) + '\n')
    log(f'{len(rows)} файлов → {MANIFEST}')


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('task', choices=['list', 'create', 'shoot', 'manifest'])
    ap.add_argument('names', nargs='*')
    ap.add_argument('--tag', default=time.strftime('%m%d-%H%M%S'))
    a = ap.parse_args()
    if a.task == 'list':
        for k in CREATE:
            log(f'create {k}: {CREATE[k]["base"]} + {[p[0] for p in CREATE[k]["steps"] if p[0] != "zoom"]}')
        for k, v in SETS.items():
            log(f'shoot {k}: {v}')
        return
    if a.task == 'create':
        for n in a.names or list(CREATE):
            task_create(n, a.tag)
    if a.task == 'shoot':
        for n in a.names or [k for k, v in SETS.items() if v.exists()]:
            shoot(n, a.tag)
    manifest()


if __name__ == '__main__':
    main()
