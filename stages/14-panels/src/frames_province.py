#!/usr/bin/env python3
"""Кадры эталона для панелей провинции (этап 14, кусок А): боковая панель (пустая, постройка, группа, одиночка),
сетка построек (обе страницы), Province Info (клавиша i и кнопка 5.raw) — для трёх состояний.

  python3 -I stages/14-panels/src/frames_province.py list
  python3 -I stages/14-panels/src/frames_province.py shoot [набор…]   # эталон под блокировкой этапа 0 (берёт out/run)
  python3 -I stages/14-panels/src/frames_province.py manifest         # work/14-panels/frames → out/manifest-frames-province.sha256

Точки щелчков (своя постройка, одиночка, рамка группы, точка «ближнего» вида) считает порт:
  cd port && THEO_WRITE_TARGETS=1 npx vitest run tests/panels-targets.test.ts   → work/14-panels/targets.json
Образец — stages/6-shell/src/frames.py (идея, не код): Д-40 — паузы 0.2 с между клавишами, сбой управления — повтор
прогона (до 3 раз); Д-39 — кадры провинции недетерминированы (анимации), сверяются статичные области панели.
"""
import argparse, hashlib, json, shutil, subprocess, sys, time
from pathlib import Path

HERE = Path(__file__).resolve().parent
REPO = HERE.parents[2]
MAIN = Path.home() / 'workspace/theocracy'
ORACLE = REPO / 'stages/0-oracle/out'
WORK = MAIN / 'work/14-panels'
FRAMES = WORK / 'frames'
RUNS = MAIN / 'work/0-oracle/runs'
STOP = MAIN / 'sprints/STOP'
SAVES = MAIN / 'work/5-core/saves'
MANIFEST = REPO / 'stages/14-panels/out/manifest-frames-province.sha256'
TARGETS = WORK / 'targets.json'
CONTROL = ('wait_log', 'wait_frame', 'Shell Changed', 'Shell Restored', 'timeout')

OK = (464, 537)                 # Ok заставки (cVOMissionInfo)
PROV_RCLICK = (421, 352)        # своя провинция на карте Realm (сценарий play этапа 0)
PARK = (700, 590)               # курсор на нижней полосе
NEAR = (160, 13)                # кнопка w1 «ближний» (0x96, 3)
INFO_BTN = (253, 14)            # кнопка 5.raw (0xf2, 3) — Province Info (сообщение 0xb9)
INFO_OK = (0x2a1 + 30, 2 + 10)  # кнопка OK Province Info (g1.raw в (0x2a1, 2))
PYRAMIDS = (646 + 60, 36 + 0x17c + 10)  # переключатель страниц сетки (gug.raw в (6, 6) + (0, 0x17c))


def log(*a):
    print(*a, flush=True)


def stop_check():
    if STOP.exists():
        txt = STOP.read_text().strip()
        if not txt or '14-panels' in txt:
            sys.exit('STOP: стоп-файл, выходим')


def keys(*names):
    out = []
    for n in names:
        out += [f'key {n}', 'sleep 0.2']
    return out


def settle(name, sec=1.0):
    return [f'move {PARK[0]} {PARK[1]}', f'sleep {sec}', f'shot {name}']


def panel_shots(t):
    """После входа (ближний вид): боковая панель пустая → постройка → группа → одиночка → сетка → пирамиды →
    Province Info (клавиша i, затем OK) → Province Info кнопкой 5.raw."""
    b, m, g = t['bld'], t['man'], t['group']
    out = []
    if not t.get('panelOpen'):
        out += keys('space')
    out += settle('side')
    out += [f'move {b["x"]} {b["y"]}', 'sleep 0.3', f'click {b["x"]} {b["y"]}', 'sleep 0.3', *settle('bld')]
    gx0, gy0, gx1, gy1 = g['x0'], g['y0'], g['x1'], g['y1']
    out += [f'move {gx0} {gy0}', 'sleep 0.3', 'down', 'sleep 0.2', f'move {(gx0 + gx1) // 2} {(gy0 + gy1) // 2}', 'sleep 0.2',
            f'move {gx1} {gy1}', 'sleep 0.3', 'up', 'sleep 0.3', *settle('men')]
    if m:
        out += [f'move {m["x"]} {m["y"]}', 'sleep 0.3', f'click {m["x"]} {m["y"]}', 'sleep 0.3', *settle('man')]
    out += keys('b') + settle('build')
    out += [f'move {PYRAMIDS[0]} {PYRAMIDS[1]}', 'sleep 0.3', f'click {PYRAMIDS[0]} {PYRAMIDS[1]}', *settle('build-pyr')]
    out += keys('b') + settle('side-after')
    out += keys('i') + settle('info', 1.5)
    out += [f'move {INFO_OK[0]} {INFO_OK[1]}', 'sleep 0.3', f'click {INFO_OK[0]} {INFO_OK[1]}', *settle('info-closed', 1.5)]
    out += [f'move {INFO_BTN[0]} {INFO_BTN[1]}', 'sleep 0.3', f'click {INFO_BTN[0]} {INFO_BTN[1]}', *settle('info-button', 1.5)]
    return out


def targets():
    if not TARGETS.exists():
        raise SystemExit(f'нет {TARGETS}: cd port && THEO_WRITE_TARGETS=1 npx vitest run tests/panels-targets.test.ts')
    return json.loads(TARGETS.read_text())


def set_new():
    """Новая партия: Ok заставки → провинция 25 (ближний вид), панели."""
    t = targets()['panels-new']
    return dict(scenarios=['menu', 'prophecy'], lines=[
        f'click {OK[0]} {OK[1]}', 'wait_log "Shell Changed to Province Shell" 30', *settle('enter', 1.5), *panel_shots(t)])


def from_save(state):
    def f():
        t = targets()[f'panels-{state}']
        src = SAVES / state / 'X.tsg'
        if not src.exists():
            raise SystemExit(f'нет сохранения {src} (каталог состояний этапа 5)')
        d = WORK / 'saves' / state / 'save'
        d.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(src, d / 'save00.tsg')
        z = t['zoom']
        return dict(scenarios=['menu'], saves=d, lines=[
            'click 43 291', 'wait_log "^Load Game" 5', 'sleep 1.5',
            'click 400 156', 'wait_log "^load: save/save00.tsg" 10', 'wait_log "^Loading OK" 20',
            'wait_log "Shell Changed to Realm Shell" 10', 'sleep 2',
            f'rclick {PROV_RCLICK[0]} {PROV_RCLICK[1]}', 'wait_log "Shell Changed to Province Shell" 30', *settle('enter', 1.5),
            f'click {NEAR[0]} {NEAR[1]}', 'sleep 0.5', f'move {z["x"]} {z["y"]}', 'sleep 0.5', f'click {z["x"]} {z["y"]}',
            *settle('near', 1.5), *panel_shots(t)])
    f.__doc__ = f'Сохранение oracle/{state}@X: Load → Realm → провинция → «ближний» по храму → панели.'
    return f


SETS = {'panels-new': set_new, 'panels-s3-built': from_save('s3-built'), 'panels-s6-year': from_save('s6-year')}


def oracle_run(rid, lines, scenarios=(), saves=None, tries=3, timeout=600):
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
    spec = SETS[name]()
    d = oracle_run(f's14-{name}-{tag}', spec['lines'], spec.get('scenarios', ()), spec.get('saves'))
    dst = FRAMES / name
    if dst.exists():
        shutil.rmtree(dst)
    dst.mkdir(parents=True)
    got = []
    for png in sorted(d.glob('*.png')):
        if png.name.startswith('wait_frame-') or png.name == 'error.png':
            continue
        shutil.copyfile(png, dst / png.name)
        got.append(png.stem)
    want = [l.split()[1] for l in spec['lines'] if l.startswith('shot ')]
    missing = [s for s in want if s not in got]
    if missing:
        raise SystemExit(f'набор {name}: нет кадров {missing} в {d}')
    for f in ('game.log',):
        if (d / f).exists():  # журнал: что открыл оригинал (Shell Changed, сообщения)
            shutil.copyfile(d / f, dst / f)
    (dst / 'run.json').write_text(json.dumps({'run': str(d.relative_to(MAIN)), 'scenarios': spec.get('scenarios', []),
                                              'lines': spec['lines'], 'frames': got}, ensure_ascii=False, indent=1) + '\n')
    log(f'{name}: {len(got)} кадров → {dst}')


def manifest():
    rows = []
    for p in sorted(q for n in SETS for q in (FRAMES / n).glob('*.png')):
        rows.append(f'{hashlib.sha256(p.read_bytes()).hexdigest()}  {p.relative_to(MAIN / "work")}')
    if TARGETS.exists():
        rows.append(f'{hashlib.sha256(TARGETS.read_bytes()).hexdigest()}  {TARGETS.relative_to(MAIN / "work")}')
    MANIFEST.write_text('\n'.join(rows) + '\n')
    log(f'{len(rows)} файлов → {MANIFEST}')


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('task', choices=['list', 'shoot', 'manifest'])
    ap.add_argument('sets', nargs='*')
    ap.add_argument('--tag', default=time.strftime('%m%d-%H%M%S'))
    a = ap.parse_args()
    if a.task == 'list':
        for k, f in SETS.items():
            log(f'{k}: {(f.__doc__ or "").strip()}')
        return
    if a.task == 'shoot':
        for s in a.sets or list(SETS):
            if s not in SETS:
                raise SystemExit(f'нет набора {s} (есть: {", ".join(SETS)})')
            shoot(s, a.tag)
    manifest()


if __name__ == '__main__':
    main()
