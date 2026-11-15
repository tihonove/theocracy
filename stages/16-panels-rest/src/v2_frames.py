#!/usr/bin/env python3
"""Кадры эталона этапа 16, кусок В2: модальность Settings и Storage Limit (критерий 8) и Settings из провинции (критерий 7).

  python3 -I stages/16-panels-rest/src/v2_frames.py list
  python3 -I stages/16-panels-rest/src/v2_frames.py shoot [набор…]    # живой эталон; блокировку держит сеанс (этап 0)
  python3 -I stages/16-panels-rest/src/v2_frames.py manifest          # → out/manifest-frames-v2.sha256

Набор v2-modal (старт — C0 этапа 10, как trade-c0): в Realm открыть Settings (кнопка 3.raw) и под ним: кнопка Info верхней
полосы, правый клик по провинции вне окна и под окном, клавиша p — кадр после каждого; закрыть (o). Storage Limit (p → клик
по 25): клавиша o, кнопка Info, правый клик вне окна и по городу 25 — кадры; Return. Провинция 25: контроль прокрутки у
края без окна (курсор в (799, 300) — столбец 799, FUN_081e76e0); Settings кнопкой sound (0x6c, 3): курсор у края, правый клик по карте вне окна,
клавиша i, флажок CD Tracks — кадры; o — закрыть; o — открыть снова; Escape — закрыть.
Каждая команда пишется в run.json (формат out/run этапа 0) — порт прогоняет её на AppSession (tests/lib/trade-replay.ts).
"""
import argparse, hashlib, json, shutil, sys, time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from tlib import MAIN, Session, log, stop_check  # noqa: E402

REPO = Path(__file__).resolve().parents[3]
WORK = MAIN / 'work/16-panels-rest'
FRAMES = WORK / 'frames'
SRC10 = MAIN / 'work/10-realm/scenarios/_setup'
MANIFEST = REPO / 'stages/16-panels-rest/out/manifest-frames-v2.sha256'

P = (760, 300)                  # курсор вне окон (камень справа от карты Realm; боковая панель провинции)
SETTINGS_BTN = (144, 14)        # Realm 3.raw (0x85, 3) 23×23 — середина
INFO_BTN = (186, 14)            # Realm 5.raw (0xaf, 3)
OUT = (700, 420)                # провинция Realm вне окон (жёлтая, чужая)
IN = (330, 395)                 # своя провинция под окнами (не кнопка окна)
TOWN25 = (421, 352)
SOUND = (118, 13)               # провинция: sound.raw (0x6c, 3) — середина
EDGE = (799, 300)               # правый край экрана — прокрутка провинции (у левого вид уже упёрт в границу)
CD = (163, 293)                 # флажок CD Tracks (119 + 0x26 + 6, 102 + 0xb9 + 6)


class Rec(Session):
    def __init__(self, *a, **k):
        self.lines = []
        super().__init__(*a, **k)

    def live(self, *cmds):
        self.lines.extend(cmds)
        return super().live(*cmds)

    def shot(self, name=None, park=P):
        if park:
            self.live(f'move {park[0]} {park[1]}', 'sleep 0.7')
        self.lines.append(f'shot {name}')
        return super().shot(name, park=None)


def step(s, name, *cmds, park=P):
    s.live(*cmds, 'sleep 0.5')
    s.shot(name, park=park)


def set_modal(s, D):
    s.shot('realm')
    step(s, 'r-set', f'move {SETTINGS_BTN[0]} {SETTINGS_BTN[1]}', 'sleep 0.3', f'click {SETTINGS_BTN[0]} {SETTINGS_BTN[1]}')
    step(s, 'r-set-info', f'move {INFO_BTN[0]} {INFO_BTN[1]}', 'sleep 0.3', f'click {INFO_BTN[0]} {INFO_BTN[1]}')
    step(s, 'r-set-rclick-out', f'move {OUT[0]} {OUT[1]}', 'sleep 0.3', f'rclick {OUT[0]} {OUT[1]}')
    step(s, 'r-set-rclick-in', f'move {IN[0]} {IN[1]}', 'sleep 0.3', f'rclick {IN[0]} {IN[1]}')
    step(s, 'r-set-p', 'key p')
    step(s, 'r-set-closed', 'key o')
    step(s, 'r-sto', 'key p', f'move {TOWN25[0]} {TOWN25[1]}', 'sleep 0.3', f'click {TOWN25[0]} {TOWN25[1]}')
    step(s, 'r-sto-o', 'key o')
    step(s, 'r-sto-info', f'move {INFO_BTN[0]} {INFO_BTN[1]}', 'sleep 0.3', f'click {INFO_BTN[0]} {INFO_BTN[1]}')
    step(s, 'r-sto-rclick-out', f'move {OUT[0]} {OUT[1]}', 'sleep 0.3', f'rclick {OUT[0]} {OUT[1]}')
    step(s, 'r-sto-rclick-town', f'move {TOWN25[0]} {TOWN25[1]}', 'sleep 0.3', f'rclick {TOWN25[0]} {TOWN25[1]}')
    step(s, 'r-sto-closed', 'key Return')
    s.live(f'move {TOWN25[0]} {TOWN25[1]}', 'sleep 0.3', f'rclick {TOWN25[0]} {TOWN25[1]}',
           'wait_log "Shell Changed to Province Shell" 30', 'sleep 1.5')
    s.shot('p-base')
    # контроль: без окна курсор у края прокручивает карту провинции
    s.live(f'move {EDGE[0]} {EDGE[1]}', 'sleep 1.5')
    s.shot('p-edge-free', park=None)
    s.live(f'move {P[0]} {P[1]}', 'sleep 0.5')
    s.shot('p-edge-free-back')
    step(s, 'p-set', f'move {SOUND[0]} {SOUND[1]}', 'sleep 0.3', f'click {SOUND[0]} {SOUND[1]}')
    s.live(f'move {EDGE[0]} {EDGE[1]}', 'sleep 1.5')
    s.shot('p-set-edge', park=None)
    step(s, 'p-set-edge-back')
    step(s, 'p-set-rclick', 'move 60 400', 'sleep 0.3', 'rclick 60 400')
    step(s, 'p-set-key-i', 'key i')
    step(s, 'p-set-cd', f'move {CD[0]} {CD[1]}', 'sleep 0.3', f'click {CD[0]} {CD[1]}')
    step(s, 'p-set-closed', 'key o')
    step(s, 'p-set-key-o', 'key o')
    step(s, 'p-set-esc', 'key Escape')


SETS = {'v2-modal': ('trade/C0.tsg', set_modal)}


def shoot(name, tag):
    stop_check()
    src, fn = SETS[name]
    D = FRAMES / name
    shutil.rmtree(D, ignore_errors=True)
    D.mkdir(parents=True)
    shutil.copyfile(SRC10 / src, D / 'in.tsg')
    tmp = WORK / '_in' / name / 'save'
    shutil.rmtree(tmp.parent, ignore_errors=True)
    tmp.mkdir(parents=True)
    shutil.copyfile(SRC10 / src, tmp / 'save00.tsg')
    s = Rec(f's16v2-{name}-{tag}', saves=tmp)
    err = None
    try:
        s.load(0)
        fn(s, D)
    except Exception as e:  # noqa: BLE001
        err = str(e)
        log('  ОШИБКА', e)
    finally:
        s.quit()
    got = []
    for p in sorted(s.dir.glob('*.png')):
        if p.name.startswith('wait_frame-') or p.name == 'error.png':
            continue
        shutil.copyfile(p, D / p.name)
        got.append(p.stem)
    shutil.copyfile(s.dir / 'game.log', D / 'game.log')
    (D / 'run.json').write_text(json.dumps({'run': str(s.dir.relative_to(MAIN)), 'start': f'work/10-realm/scenarios/_setup/{src}',
                                            'lines': s.lines, 'frames': got, 'err': err, 'saves': []},
                                           ensure_ascii=False, indent=1) + '\n')
    log(f'{name}: {len(got)} кадров, ошибка: {err}')
    if err:
        raise SystemExit(1)


def manifest():
    rows = []
    for p in sorted(FRAMES.rglob('*')):
        if p.relative_to(FRAMES).parts[0] not in SETS:
            continue
        if p.is_file() and p.suffix in ('.png', '.tsg', '.json', '.log'):
            rows.append(f'{hashlib.sha256(p.read_bytes()).hexdigest()}  {p.relative_to(MAIN / "work")}')
    MANIFEST.write_text('\n'.join(rows) + '\n')
    log(f'{len(rows)} файлов → {MANIFEST}')


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('task', choices=['list', 'shoot', 'manifest'])
    ap.add_argument('sets', nargs='*')
    ap.add_argument('--tag', default=time.strftime('%m%d-%H%M%S'))
    a = ap.parse_args()
    if a.task == 'list':
        for k, (src, f) in SETS.items():
            log(f'{k} ({src}): {(f.__doc__ or "").strip()}')
        return
    if a.task == 'shoot':
        for n in a.sets or list(SETS):
            shoot(n, a.tag)
    manifest()


if __name__ == '__main__':
    main()
