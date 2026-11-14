#!/usr/bin/env python3
"""Кадры эталона этапа 15 (критерий 3): панели построек, где идёт экономика — Monthly Production ≠ 0, рабы и мастера n(m),
обучение в казарме (Days left), стройки с рабами (Finish in), каменоломня, ювелирная, склад.

  python3 -I stages/15-economy-panels/src/frames_economy.py list
  python3 -I stages/15-economy-panels/src/frames_economy.py shoot [набор…]   # эталон под блокировкой этапа 0 (берёт сам)
  python3 -I stages/15-economy-panels/src/frames_economy.py manifest         # → out/manifest-frames.sha256

Сохранения — вехи сценариев этапа 7 (work/7-economy/scenarios/<id>/<t>.tsg; sha256 — stages/7-economy/out/
manifest-scenarios.sha256). Точки щелчков считает порт (наборы — port/tests/lib/economy-panel-sets.ts):
  cd port && THEO_WRITE_TARGETS=1 npx vitest run tests/economy-panels-targets.test.ts   → work/15-economy-panels/targets.json
Съёмка (как stages/14-panels/src/frames_buildings.py — идея, код свой): Load → Realm → правый клик по провинции 25 →
провинция (вход дальним видом) → по постройке: [подходы hops] → «дальний» (если ближний) → «ближний» → щелчок zoom → щелчок
по постройке → кадр bld-<индекс>. Время в провинции стоит — числа экономики на кадре = файлу сохранения (люди при этом
ходят: n(m) — кто внутри — может отличаться от файла). Паузы 0.2 с; сбой управления (Alt+C, консоль, wait_log) — повтор.
"""
import argparse, hashlib, json, shutil, subprocess, sys, time
from pathlib import Path

HERE = Path(__file__).resolve().parent
REPO = HERE.parents[2]
MAIN = Path.home() / 'workspace/theocracy'
ORACLE = REPO / 'stages/0-oracle/out'
WORK = MAIN / 'work/15-economy-panels'
FRAMES = WORK / 'frames'
RUNS = MAIN / 'work/0-oracle/runs'
STOP = MAIN / 'sprints/STOP'
MANIFEST = REPO / 'stages/15-economy-panels/out/manifest-frames.sha256'
TARGETS = WORK / 'targets.json'
CONTROL = ('wait_log', 'wait_frame', 'Shell Changed', 'Shell Restored', 'Hide console', 'Show console', 'timeout')

PROV_RCLICK = (421, 352)   # провинция 25 на карте Realm (как этапы 6, 14)
PARK = (700, 590)          # курсор на нижней полосе
NEAR = (160, 13)           # кнопка w1 (0x96, 3)
FAR = (183, 13)            # кнопка w2 (0xaf, 3)

# набор → веха сценария этапа 7 (то же, что ECON_SETS в port/tests/lib/economy-panel-sets.ts)
SETS = {
    'econ-build-t1': MAIN / 'work/7-economy/scenarios/e7-build/t1.tsg',
    'econ-jewel-t2': MAIN / 'work/7-economy/scenarios/e7-jewel/t2.tsg',
    'econ-quarry-t2': MAIN / 'work/7-economy/scenarios/e7-quarry/t2.tsg',
}


def log(*a):
    print(*a, flush=True)


def stop_check():
    if STOP.exists():
        txt = STOP.read_text().strip()
        if not txt or '15-economy-panels' in txt:
            sys.exit('STOP: стоп-файл, выходим')


def load_lines():
    return ['click 43 291', 'wait_log "^Load Game" 5', 'sleep 1.5', 'click 400 156', 'wait_log "^load: save/save00.tsg" 10',
            'wait_log "^Loading OK" 20', 'wait_log "Shell Changed to Realm Shell" 10', 'sleep 2',
            f'rclick {PROV_RCLICK[0]} {PROV_RCLICK[1]}', 'wait_log "Shell Changed to Province Shell" 30', 'sleep 1.5']


def shots(t):
    """По постройке: подходы hops и zoom — «дальний» (если ближний) → «ближний» → щелчок; затем щелчок по постройке."""
    out = []
    if not t['panelOpen']:
        out += ['key space', 'sleep 0.2']
    near = bool(t.get('startNear'))
    for b in t['blds']:
        for z in b.get('hops', []) + [b['zoom']]:
            if near:
                out += [f'click {FAR[0]} {FAR[1]}', 'sleep 0.6']
            out += [f'click {NEAR[0]} {NEAR[1]}', 'sleep 0.5', f'move {z["x"]} {z["y"]}', 'sleep 0.3', f'click {z["x"]} {z["y"]}', 'sleep 1']
            near = True
        out += [f'move {b["x"]} {b["y"]}', 'sleep 0.3', f'click {b["x"]} {b["y"]}', 'sleep 0.3',
                f'move {PARK[0]} {PARK[1]}', 'sleep 1', f'shot bld-{b["index"]}']
    return out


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


def shoot(name, tag):
    src = SETS[name]
    if not src.exists():
        raise SystemExit(f'нет сохранения {src}')
    t = json.loads(TARGETS.read_text())[name]
    d = WORK / 'in' / name
    d.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(src, d / 'save00.tsg')
    lines = load_lines() + [f'move {PARK[0]} {PARK[1]}', 'sleep 1', 'shot enter'] + shots(t)
    run = oracle_run(f's15-{name}-{tag}', lines, ('menu',), d)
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


def manifest():
    rows = []
    for n in SETS:
        for p in sorted((FRAMES / n).glob('*.png')):
            rows.append(f'{hashlib.sha256(p.read_bytes()).hexdigest()}  {p.relative_to(MAIN / "work")}')
    if TARGETS.exists():
        rows.append(f'{hashlib.sha256(TARGETS.read_bytes()).hexdigest()}  {TARGETS.relative_to(MAIN / "work")}')
    MANIFEST.write_text('\n'.join(rows) + '\n')
    log(f'{len(rows)} файлов → {MANIFEST}')


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('task', choices=['list', 'shoot', 'manifest'])
    ap.add_argument('names', nargs='*')
    ap.add_argument('--tag', default=time.strftime('%m%d-%H%M%S'))
    a = ap.parse_args()
    if a.task == 'list':
        for k, v in SETS.items():
            log(f'shoot {k}: {v}')
        return
    if a.task == 'shoot':
        for n in a.names or [k for k, v in SETS.items() if v.exists()]:
            shoot(n, a.tag)
    manifest()


if __name__ == '__main__':
    main()
