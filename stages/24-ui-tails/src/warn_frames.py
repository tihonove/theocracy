#!/usr/bin/env python3
"""Кадры эталона: предупреждения cWarningMsg, которые кусок Б сверил только по коду (этап 24, доработка).

  python3 -I stages/24-ui-tails/src/warn_frames.py shoot [набор…]   # эталон (out/run берёт блокировку этапа 0 сам)
  python3 -I stages/24-ui-tails/src/warn_frames.py manifest         # → out/manifest-warn-frames.sha256

Наборы (сценарии out/run, без живого сеанса; кадры — сразу после действия и через 2 с):
  noslave  — warning_noslaveedu (FUN_081b92d0 IncEducationCount): 9-magic/mana/start.tsg (этап 9; High Moon Pyramid №714
             пустая, рабов 0) → провинция 25 → вид на пирамиду и щелчок по ней (как a-pyr-empty этапа 16,
             stages/16-panels-rest/src/frames_special.py) → «▲» Educate (kk31): число 0 ≥ рабов 0 → предупреждение.
  governor — warning_governor1 (Province_GovernorWarning 0x81d86d0 из cBuilding::UnassignMan): 14-panels a4-s6 (этап 14;
             дворец №477, Lumberyard №629 (тип Hut) — 5 рабов; сохранение входит ближним видом) → провинция 25 → консоль
             `man governor 0 1` → «дальний» → подход к постройке (точки — код
             порта, как targets-bld.json этапа 14: zoom (144, 294), подход (96, 276), щелчок (316, 302)) → «−» обеих каст MIB
             (точки — подсказки «Send this type of unit out of the building» порта, y 274…280): первая каста пуста — ничего
             (кадр gov-0), вторая — UnassignMan раба 3(5) → 2(4) (gov-1, gov-2).
Итог: work/24-ui-tails/warn/<набор>/*.png, run.json; манифест — out/manifest-warn-frames.sha256.
"""
import argparse, hashlib, json, shutil, subprocess, sys, time
from pathlib import Path

HERE = Path(__file__).resolve().parent
REPO = HERE.parents[2]
MAIN = Path.home() / 'workspace/theocracy'
ORACLE = REPO / 'stages/0-oracle/out'
WORK = MAIN / 'work/24-ui-tails/warn'
RUNS = MAIN / 'work/0-oracle/runs'
STOP = MAIN / 'sprints/STOP'
MANIFEST = REPO / 'stages/24-ui-tails/out/manifest-warn-frames.sha256'
CONTROL = ('wait_log', 'wait_frame', 'Shell Changed', 'Shell Restored', 'Hide console', 'Show console', 'timeout')

PARK = (320, 330)             # курсор на карте (на полосе — своя подсказка)
NEAR, FAR = (160, 13), (183, 13)
# пирамида (frames_special.py этапа 16)
VIEW_PYR = ['key F2', 'sleep 1', 'move 180 500', 'sleep 0.3', 'key F1', 'sleep 1']
PYR = (400, 330)
EDU_UP = (774, 431)
# Hut №629 в a4-s6 (bld-sets.ts zoomTo / bldPoint порта)
HUT_HOPS = [(96, 276)]
HUT_ZOOM = (144, 294)
HUT = (316, 302)
OUT_BTNS = [(698, 277), (754, 277)]   # «−» кастовых пар MIB (подсказка HTLE_GT_Bld_SubType)
GOV_AT = [(400, 420), (250, 450)]     # точки консоли для наместника


def log(*a):
    print(*a, flush=True)


def stop_check():
    if STOP.exists():
        txt = STOP.read_text().strip()
        if not txt or '24-ui-tails' in txt:
            sys.exit('STOP: стоп-файл, выходим')


def load_lines(prov_click=(421, 352)):
    return ['click 43 291', 'wait_log "^Load Game" 5', 'sleep 1.5', 'click 400 156', 'wait_log "^load: save/save00.tsg" 10',
            'wait_log "^Loading OK" 20', 'wait_log "Shell Changed to Realm Shell" 10', 'sleep 2',
            f'rclick {prov_click[0]} {prov_click[1]}', 'wait_log "Shell Changed to Province Shell" 30', 'sleep 1.5']


def click(x, y, wait=0.6):
    return [f'move {x} {y}', 'sleep 0.3', f'click {x} {y}', f'sleep {wait}']


def shot(name, wait=0.3):
    return [f'move {PARK[0]} {PARK[1]}', f'sleep {wait}', f'shot {name}']


ALTC = ['sleep 0.2', 'keydown Alt_L', 'sleep 0.2', 'key c', 'sleep 0.2', 'keyup Alt_L', 'wait_log "Hide console" 5', 'sleep 0.8']


def con(at, *cmds):
    out = [f'move {at[0]} {at[1]}', 'sleep 0.3', 'console', 'wait_log "Console: Show console for editing" 5', 'sleep 0.3']
    for c in cmds:
        out += [f'type {c}', 'sleep 0.2', 'key Return', 'wait_log "m[ae]n created|No man created|console\\|" 5', 'sleep 0.3']
    return out + ALTC


def lines_noslave():
    out = VIEW_PYR + ['key space', 'sleep 0.5'] + click(*PYR) + shot('pyr', 0.8)
    out += click(*EDU_UP, 0.2) + shot('noslave-0') + ['sleep 2'] + shot('noslave-1')
    return out


def lines_governor():
    out = []
    for at in GOV_AT:
        out += con(at, 'man governor 0 1')
    near = True   # a4-s6 входит ближним видом (кадр enter): первый шаг — «дальний» (zoomTo порта начинает с дальнего)
    for z in HUT_HOPS + [HUT_ZOOM]:
        if near:
            out += [f'click {FAR[0]} {FAR[1]}', 'sleep 0.6']
        out += [f'click {NEAR[0]} {NEAR[1]}', 'sleep 0.5', f'move {z[0]} {z[1]}', 'sleep 0.3', f'click {z[0]} {z[1]}', 'sleep 1']
        near = True
    out += click(*HUT, 0.8) + shot('hut', 0.8)
    for k, b in enumerate(OUT_BTNS):
        out += click(*b, 0.2) + shot(f'gov-{k}')
    out += ['sleep 2'] + shot('gov-2')
    return out


SETS = {
    'noslave': dict(save=MAIN / 'work/9-magic/mana/start.tsg', lines=lines_noslave),
    'governor': dict(save=MAIN / 'work/14-panels/a4/saves/a4-s6/X.tsg', lines=lines_governor),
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


def shoot(name, tag):
    spec = SETS[name]
    src = spec['save']
    if not src.exists():
        raise SystemExit(f'нет сохранения {src}')
    saves = WORK / 'in' / name
    saves.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(src, saves / 'save00.tsg')
    lines = load_lines() + shot('enter', 1.0) + spec['lines']()
    run = oracle_run(f's24w-{name}-{tag}', lines, saves)
    dst = WORK / name
    if dst.exists():
        shutil.rmtree(dst)
    dst.mkdir(parents=True)
    got = []
    for png in sorted(run.glob('*.png')):
        if png.name.startswith('wait_frame-') or png.name == 'error.png':
            continue
        shutil.copyfile(png, dst / png.name)
        got.append(png.stem)
    for f in ('game.log',):
        if (run / f).exists():
            shutil.copyfile(run / f, dst / f)
    (dst / 'run.json').write_text(json.dumps({'run': str(run.relative_to(MAIN)), 'save': str(src.relative_to(MAIN)),
                                              'lines': lines, 'frames': got}, ensure_ascii=False, indent=1) + '\n')
    log(f'{name}: {len(got)} кадров → {dst}')


def manifest():
    rows = []
    for p in sorted(WORK.glob('*/*')):
        if p.parent.name in ('in', 'scen'):
            continue
        if p.suffix in ('.png', '.json'):
            rows.append(f'{hashlib.sha256(p.read_bytes()).hexdigest()}  {p.relative_to(MAIN / "work")}')
    MANIFEST.write_text('# кадры эталона предупреждений noslaveedu / governor1 (этап 24, доработка): src/warn_frames.py shoot; пути от work/\n'
                        + '\n'.join(rows) + '\n')
    log(f'{len(rows)} файлов → {MANIFEST}')


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('task', choices=['shoot', 'manifest'])
    ap.add_argument('names', nargs='*')
    ap.add_argument('--tag', default=time.strftime('%m%d-%H%M%S'))
    a = ap.parse_args()
    if a.task == 'shoot':
        for n in a.names or list(SETS):
            shoot(n, a.tag)
    manifest()


if __name__ == '__main__':
    main()
