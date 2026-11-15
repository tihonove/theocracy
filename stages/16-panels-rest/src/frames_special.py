#!/usr/bin/env python3
"""Кадры эталона для особых построек и пирамид (этап 16, кусок А): панель пирамиды (Ceremony/Sacrifice, число рабов,
подсказка Ceremony), панель людей постройки cVOBldMen (emp, «выгнать», назад), Scroll (Sanctuary), Monsta (Dragon Cave),
палатка Tent (cVOBldMen сама).

  python3 -I stages/16-panels-rest/src/frames_special.py list
  python3 -I stages/16-panels-rest/src/frames_special.py create [имя…]   # сохранения (эталон под блокировкой этапа 0)
  python3 -I stages/16-panels-rest/src/frames_special.py shoot [набор…]   # кадры
  python3 -I stages/16-panels-rest/src/frames_special.py manifest         # → out/manifest-frames-a.sha256

Входы (под манифестами чужих этапов, копируются в work/16-panels-rest/a/in/):
  - 9-magic/mana/start.tsg (этап 9): провинция 25, малая пирамида Солнца №629 и High Moon Pyramid №714, пустые;
  - 10-realm/scenarios/m4-w-22-enter/after-enter.tsg (этап 10): провинция 22, палатка Tent №629 с 5 людьми.
create a-pyr: mana/start.tsg → провинция 25 → F2, F1 у (180, 500) (вид на High Moon Pyramid) → консоль `man slave 0 6`,
  `man moonpriest 0 1` у (150, 500) → рамка → правый щелчок по пирамиде (все внутри) → дальний вид → `allcheat`,
  `building scrollhouse` (320, 440) и `building dragon` (380, 480) с Shift (готовые; точки травяной равнины найдены в живом
  сеансе s16a-explore1: без красной подсветки) → Escape → Realm → сохранение → work/16-panels-rest/a/saves/a-pyr/X.tsg.
shoot: Load → Realm → провинция → шаги набора (SETS) с кадрами; в конце Escape → Realm → сохранение (after.tsg — состояние
  после команд набора). Время в провинции стоит; люди ходят (выгнанные выходят) — панель от этого не зависит.
Образец — stages/14-panels/src/frames_buildings.py (паузы, повтор при сбое управления).
"""
import argparse, hashlib, json, shutil, subprocess, sys, time
from pathlib import Path

HERE = Path(__file__).resolve().parent
REPO = HERE.parents[2]
MAIN = Path.home() / 'workspace/theocracy'
ORACLE = REPO / 'stages/0-oracle/out'
WORK = MAIN / 'work/16-panels-rest/a'
FRAMES = WORK / 'frames'
RUNS = MAIN / 'work/0-oracle/runs'
STOP = MAIN / 'sprints/STOP'
MANIFEST = REPO / 'stages/16-panels-rest/out/manifest-frames-a.sha256'
CONTROL = ('wait_log', 'wait_frame', 'Shell Changed', 'Shell Restored', 'Hide console', 'Show console', 'timeout')

BASES = {
    'mana': MAIN / 'work/9-magic/mana/start.tsg',
    'tent': MAIN / 'work/10-realm/scenarios/m4-w-22-enter/after-enter.tsg',
}
PARK = (700, 590)
NEAR = (160, 13)
FAR = (183, 13)
SLOT_Y = lambda k: 156 + 31 * k
PYR = (400, 330)              # High Moon Pyramid №714 в ближнем виде после F2/F1
CEREMONY = (708, 473)         # кнопка Ceremony (640 + 0x12, 30 + 0x1b1) + середина
EDU_UP = (774, 431)           # kk31: (640 + 0x82, 30 + 0x18f) + 4
EDU_DOWN = (774, 440)         # kk32: (640 + 0x82, 30 + 0x198) + 4
EMP = (740, 541)              # emp / emv (640 + 0x57, 30 + 0x1f5) + 10
TKHG = (657, 541)             # tkhg (640 + 7, 30 + 0x1f5) + 10
OUT = lambda i: (640 + 0x28 + 0x2c * (i % 3) + 6, 30 + 0xf5 + 0x55 * (i // 3) + 6)   # epm места i
SCROLL = (300, 433)           # Sanctuary (дальний вид)
DRAGON = (395, 468)           # Dragon Cave (дальний вид)
SUN = (558, 455)              # малая пирамида Солнца (дальний вид)
MOON_FAR = (230, 478)         # High Moon Pyramid (дальний вид)


def log(*a):
    print(*a, flush=True)


def stop_check():
    if STOP.exists():
        txt = STOP.read_text().strip()
        if not txt or '16-panels' in txt:
            sys.exit('STOP: стоп-файл, выходим')


def load_lines(prov_click=(421, 352)):
    return ['click 43 291', 'wait_log "^Load Game" 5', 'sleep 1.5', 'click 400 156', 'wait_log "^load: save/save00.tsg" 10',
            'wait_log "^Loading OK" 20', 'wait_log "Shell Changed to Realm Shell" 10', 'sleep 2',
            f'rclick {prov_click[0]} {prov_click[1]}', 'wait_log "Shell Changed to Province Shell" 30', 'sleep 1.5']


def console(*cmds):
    out = ['console', 'wait_log "Show console for editing" 5', 'sleep 0.5']
    for c in cmds:
        out += [f'type "{c}"', 'sleep 0.2', 'key Return', 'sleep 0.6']
    out += ['keydown Alt_L', 'sleep 0.2', 'key c', 'sleep 0.2', 'keyup Alt_L', 'wait_log "Hide console" 10', 'sleep 0.8']
    return out


def place(name, x, y):
    return console(f'building {name}') + [f'move {x} {y}', 'sleep 0.4', 'keydown Shift_L', 'keydown Shift_R', 'sleep 0.3',
                                           f'click {x} {y}', 'sleep 0.3', 'keyup Shift_R', 'keyup Shift_L', 'sleep 0.8']


def save_lines():
    return ['key Escape', 'wait_log "Shell Restored to Realm Shell" 10', 'sleep 2',
            'click 120 13', 'wait_log "^Saving Game" 5', 'sleep 1', f'click 400 {SLOT_Y(0)}', 'sleep 1', 'click 364 330',
            'wait_log "^save: save/save00.tsg" 30', 'wait_log "^Saving OK" 30', 'sleep 1']


def click(x, y, wait=0.6):
    return [f'move {x} {y}', 'sleep 0.3', f'click {x} {y}', f'sleep {wait}']


def shot(name, wait=0.8):
    return [f'move {PARK[0]} {PARK[1]}', f'sleep {wait}', f'shot {name}']


def hover(x, y, name):
    return [f'move {x} {y}', 'sleep 1.5', f'shot {name}']


VIEW_PYR = ['key F2', 'sleep 1', 'move 180 500', 'sleep 0.3', 'key F1', 'sleep 1']


def create_pyr():
    lines = load_lines() + VIEW_PYR + ['move 150 500', 'sleep 0.3'] + console('man slave 0 6', 'man moonpriest 0 1')
    lines += ['move 85 445', 'sleep 0.2', 'down', 'sleep 0.2', 'move 120 470', 'sleep 0.2', 'move 160 500', 'sleep 0.2',
              'move 195 520', 'sleep 0.2', 'up', 'sleep 0.5', f'move {PYR[0]} {PYR[1]}', 'sleep 0.3', f'rclick {PYR[0]} {PYR[1]}', 'sleep 15']
    lines += [f'click {FAR[0]} {FAR[1]}', 'sleep 1'] + console('allcheat') + place('scrollhouse', 320, 440) + place('dragon', 380, 480)
    lines += shot('placed')
    return lines + save_lines()


PROV22 = (372, 348)           # провинция 22 на карте Realm (сохранение этапа 10)
TENT_AT = (182, 66)           # палатка в ближнем виде после подхода TENT_WAY


# Подход к палатке (клетка (41, 84) — «Tent-Placer: center» при входе; точки — код порта, как targets-bld этапа 14:
# дальний → ближний по (96, 180) → дальний → ближний по (286, 303)); живой сеанс s16a-explore3
TENT_WAY = [f'click {FAR[0]} {FAR[1]}', 'sleep 1', f'click {NEAR[0]} {NEAR[1]}', 'sleep 0.5', 'move 96 180', 'sleep 0.3', 'click 96 180', 'sleep 1',
            f'click {FAR[0]} {FAR[1]}', 'sleep 0.6', f'click {NEAR[0]} {NEAR[1]}', 'sleep 0.5', 'move 286 303', 'sleep 0.3', 'click 286 303', 'sleep 1']


CREATE = {'a-pyr': dict(base='mana', lines=create_pyr)}


def shoot_pyr_empty():
    """Пустые пирамиды (mana/start.tsg): High Moon — Ceremony серая, подсказка NoPriest; малая Солнца."""
    out = VIEW_PYR + ['key space', 'sleep 0.5'] + click(*PYR) + shot('pyr-empty') + hover(*CEREMONY, 'pyr-empty-hint')
    out += [f'click {FAR[0]} {FAR[1]}', 'sleep 1'] + click(*SUN) + shot('sun-empty')
    return out


def shoot_pyr():
    """a-pyr: 6 рабов и лунный жрец в High Moon Pyramid; Scroll и Monsta."""
    # сохранение a-pyr сделано в дальнем виде — после Load провинция открывается в нём (кадр enter): точки — дальнего вида
    out = ['key space', 'sleep 0.5'] + click(*SCROLL) + shot('scroll') + click(*DRAGON) + shot('monsta')
    out += click(*MOON_FAR) + shot('pyr-in') + hover(*CEREMONY, 'pyr-in-hint')
    out += click(*EDU_UP, 0.4) + click(*EDU_UP, 0.4) + shot('pyr-edu2') + click(*EDU_DOWN, 0.4) + shot('pyr-edu1')
    out += click(*EMP) + shot('men-open') + hover(*EMP, 'men-back-hint')
    out += click(*OUT(1), 1.5) + shot('men-out1') + click(*OUT(0), 1.5) + shot('men-out0')
    out += click(*EMP, 0.8) + shot('pyr-back')
    # второе состояние Scroll / Monsta: партия после команд набора (рабы выгнаны, Educate 1); людей в них эталон не пускает
    # (мечники консоли у Dragon Cave по правому щелчку подходят, но не входят — живой сеанс s16a-explore4)
    out += click(*SCROLL) + shot('scroll-after') + click(*DRAGON) + shot('monsta-after')
    return out


def shoot_tent():
    """after-enter.tsg (этап 10): провинция 22 — палатка Caravan Camp (Tent); при входе её люди выходят (палатка пустая), рамка
    вокруг них и правый щелчок по палатке — 5 мечников внутри; «выгнать» одного; tkhg — все выходят. Палатку в сохранение не
    записать (при выходе в Realm её нет) — всё в одном прогоне."""
    out = TENT_WAY + click(*TENT_AT) + shot('tent-empty')
    out += ['move 105 32', 'sleep 0.2', 'down', 'sleep 0.2', 'move 140 60', 'sleep 0.2', 'move 175 100', 'sleep 0.2', 'up', 'sleep 0.5',
            f'move {TENT_AT[0]} {TENT_AT[1]}', 'sleep 0.3', f'rclick {TENT_AT[0]} {TENT_AT[1]}', 'sleep 8'] + click(*TENT_AT) + shot('tent-in')
    out += click(*OUT(0), 1.5) + shot('tent-out1') + click(*TKHG, 1.5) + shot('tent-all-out')
    return out


SETS = {
    'a-pyr-empty': dict(save=lambda: BASES['mana'], lines=shoot_pyr_empty),
    'a-pyr': dict(save=lambda: WORK / 'saves/a-pyr/X.tsg', lines=shoot_pyr),
    'a-tent': dict(save=lambda: BASES['tent'], lines=shoot_tent, prov=PROV22),
}


def oracle_run(rid, lines, saves, tries=3, timeout=900):
    for t in range(tries):
        stop_check()
        rid_t = rid if t == 0 else f'{rid}-r{t}'
        sc = WORK / 'scen' / f'{rid_t}.txt'
        sc.parent.mkdir(parents=True, exist_ok=True)
        sc.write_text('\n'.join(lines) + '\n')
        cmd = [str(ORACLE / 'run'), 'menu', str(sc), '--id', rid_t, '--mute', '--timeout', str(timeout), '--saves', str(saves)]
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


def put_in(src, name):
    d = WORK / 'in' / name
    d.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(src, d / 'save00.tsg')
    return d


def task_create(name, tag):
    spec = CREATE[name]
    lines = spec['lines']()
    run = oracle_run(f's16a-create-{name}-{tag}', lines, put_in(BASES[spec['base']], name))
    out = WORK / 'saves' / name
    out.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(run / 'save/save00.tsg', out / 'X.tsg')
    for png in run.glob('placed.png'):
        shutil.copyfile(png, out / png.name)
    (out / 'run.json').write_text(json.dumps({'run': str(run.relative_to(MAIN)), 'base': str(BASES[spec['base']].relative_to(MAIN)),
                                              'lines': lines}, ensure_ascii=False, indent=1) + '\n')
    log(f'{name}: {out / "X.tsg"}')


def shoot(name, tag):
    spec = SETS[name]
    src = spec['save']()
    if not src.exists():
        raise SystemExit(f'нет сохранения {src} (create)')
    lines = load_lines(spec.get('prov', (421, 352))) + shot('enter') + spec['lines']() + save_lines()
    run = oracle_run(f's16a-{name}-{tag}', lines, put_in(src, name))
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
    shutil.copyfile(run / 'save/save00.tsg', dst / 'after.tsg')
    want = [l.split()[1] for l in lines if l.startswith('shot ')]
    missing = [s for s in want if s not in got]
    if missing:
        raise SystemExit(f'набор {name}: нет кадров {missing} в {run}')
    (dst / 'run.json').write_text(json.dumps({'run': str(run.relative_to(MAIN)), 'save': str(src.relative_to(MAIN)),
                                              'lines': lines, 'frames': got}, ensure_ascii=False, indent=1) + '\n')
    log(f'{name}: {len(got)} кадров → {dst}')


def manifest():
    rows = []
    for p in sorted(BASES.values()):
        if p.exists():
            rows.append(f'{hashlib.sha256(p.read_bytes()).hexdigest()}  {p.relative_to(MAIN / "work")}')
    for p in sorted(list((WORK / 'saves').glob('*/*')) + list(FRAMES.glob('*/*'))):
        if p.suffix in ('.png', '.tsg', '.json'):
            rows.append(f'{hashlib.sha256(p.read_bytes()).hexdigest()}  {p.relative_to(MAIN / "work")}')
    MANIFEST.write_text('\n'.join(rows) + '\n')
    log(f'{len(rows)} файлов → {MANIFEST}')


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('task', choices=['list', 'create', 'shoot', 'manifest'])
    ap.add_argument('names', nargs='*')
    ap.add_argument('--tag', default=time.strftime('%m%d-%H%M%S'))
    a = ap.parse_args()
    if a.task == 'list':
        for k, v in CREATE.items():
            log(f'create {k}: {BASES[v["base"]]}')
        for k, v in SETS.items():
            log(f'shoot {k}: {v["save"]()}')
        return
    if a.task == 'create':
        for n in a.names or list(CREATE):
            task_create(n, a.tag)
    if a.task == 'shoot':
        for n in a.names or list(SETS):
            shoot(n, a.tag)
    manifest()


if __name__ == '__main__':
    main()
