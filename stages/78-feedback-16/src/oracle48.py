#!/usr/bin/env python3
"""Этап 78, замечание 48: кадры эталона — Province Info при наместнике сразу после постановки стройки.

  ORACLE_LOCK_TIMEOUT=10800 python3 -I stages/78-feedback-16/src/oracle48.py [--tag T]

Путь (новая партия Prophecy): Ok заставки → провинция 25; консоль `man governor 0 1` (наместник, дворец уже есть) →
клавиша i (gov-info) → кнопка наместника (70, 262) (gov-on) → OK; вид 2, Building Panel → Lumberyard → место у леса
(как сценарий work этапа 0) — стройка (built) → клавиша i (info-after-build: есть ли ползунок работы 7) → OK →
снова i (info-reopen) → OK. Затем порядок наоборот не снимается (Enable сам зовёт Governor_Run — по коду 📖).
Кадры — work/78-feedback-16/oracle48/<tag>/ (в git не кладём; манифест — out/manifest-oracle48.sha256).
"""
import argparse, hashlib, json, shutil, subprocess, sys, time
from pathlib import Path

HERE = Path(__file__).resolve().parent
REPO = HERE.parents[2]
MAIN = Path.home() / 'workspace/theocracy'
ORACLE = MAIN / 'stages/0-oracle/out'
WORK = MAIN / 'work/78-feedback-16'
RUNS = MAIN / 'work/0-oracle/runs'
STOP = MAIN / 'sprints/STOP'
MANIFEST = REPO / 'stages/78-feedback-16/out/manifest-oracle48.sha256'
CONTROL = ('wait_log', 'wait_frame', 'Shell Changed', 'Shell Restored', 'timeout')

OK = (464, 537)                 # Ok заставки
PARK = (700, 590)               # курсор на нижней полосе
INFO_OK = (0x2a1 + 30, 2 + 10)  # OK Province Info (g1.raw в (0x2a1, 2))
GOV_BTN = (70, 262)             # кнопка наместника Province Info (кадр gov-on этапа 14)
GOV_AT = (220, 470)             # место наместника (A5_NEW этапа 14)
ALTC = ['sleep 0.2', 'keydown Alt_L', 'sleep 0.2', 'key c', 'sleep 0.2', 'keyup Alt_L', 'wait_log "Hide console" 5', 'sleep 0.8']


def settle(name, sec=1.0):
    return [f'move {PARK[0]} {PARK[1]}', f'sleep {sec}', f'shot {name}']


def click(x, y, sec=0.5):
    return [f'move {x} {y}', 'sleep 0.3', f'click {x} {y}', f'sleep {sec}']


def con(*cmds):
    out = ['console', 'wait_log "Console: Show console for editing" 5', 'sleep 0.3']
    for c in cmds:
        out += [f'type {c}', 'sleep 0.2', 'key Return', 'wait_log "m[ae]n created|No man created|console\\|" 5', 'sleep 0.3']
    return out + ALTC


def lines():
    return [f'click {OK[0]} {OK[1]}', 'wait_log "Shell Changed to Province Shell" 30', *settle('enter', 1.5),
            f'move {GOV_AT[0]} {GOV_AT[1]}', 'sleep 0.3', *con('man governor 0 1'),
            'key i', 'sleep 0.2', *settle('gov-info', 1.5),
            *click(*GOV_BTN, 1.0), *settle('gov-on', 1.0), *click(*INFO_OK, 1.5),
            # стройка — как сценарий work этапа 0: вид 2, Building Panel, Lumberyard, место у леса
            'click 186 13', 'wait_log "^Set View 2" 5', 'sleep 1', 'click 371 13', 'sleep 1.5', 'click 672 58', 'sleep 0.8',
            'move 100 300', 'sleep 1', 'click 100 300', 'sleep 1.5', *settle('built', 1.0),
            'key i', 'sleep 0.2', *settle('info-after-build', 1.5), *click(*INFO_OK, 1.5),
            'key i', 'sleep 0.2', *settle('info-reopen', 1.5), *click(*INFO_OK, 1.5)]


def oracle_run(rid, ls, tries=3, timeout=900):
    for t in range(tries):
        if STOP.exists():
            sys.exit('STOP: стоп-файл')
        rid_t = rid if t == 0 else f'{rid}-r{t}'
        sc = WORK / 'scen' / f'{rid_t}.txt'
        sc.parent.mkdir(parents=True, exist_ok=True)
        sc.write_text('\n'.join(ls) + '\n')
        cmd = [str(ORACLE / 'run'), 'menu', 'prophecy', str(sc), '--id', rid_t, '--mute', '--timeout', str(timeout)]
        print('ПРОГОН', ' '.join(cmd), flush=True)
        p = subprocess.run(cmd, capture_output=True, text=True)
        d = RUNS / rid_t
        res = json.loads((d / 'result.json').read_text()) if (d / 'result.json').exists() else {}
        if p.returncode == 0 and res.get('ok'):
            return d
        err = str(res.get('error', p.stderr[-500:]))
        print('  СБОЙ', err, flush=True)
        if res and not any(c in err for c in CONTROL):
            sys.exit(f'прогон {rid_t}: {err}')
    sys.exit(f'прогон {rid}: {tries} сбоя подряд')


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--tag', default=time.strftime('%m%d-%H%M%S'))
    a = ap.parse_args()
    ls = lines()
    d = oracle_run(f's78-48-{a.tag}', ls)
    dst = WORK / 'oracle48' / a.tag
    dst.mkdir(parents=True, exist_ok=True)
    got = []
    for png in sorted(d.glob('*.png')):
        if not png.name.startswith('wait_frame-') and png.name != 'error.png':
            shutil.copyfile(png, dst / png.name); got.append(png.stem)
    for f in ('game.log', 'events.log', 'result.json'):
        if (d / f).exists():
            shutil.copyfile(d / f, dst / f)
    (dst / 'run.json').write_text(json.dumps({'run': str(d), 'lines': ls, 'frames': got}, ensure_ascii=False, indent=1) + '\n')
    rows = [f'{hashlib.sha256(p.read_bytes()).hexdigest()}  {p.relative_to(MAIN / "work")}' for p in sorted(dst.glob('*.png'))]
    MANIFEST.parent.mkdir(parents=True, exist_ok=True)
    MANIFEST.write_text('\n'.join(rows) + '\n')
    print(f'{len(got)} кадров → {dst}', flush=True)


if __name__ == '__main__':
    main()
