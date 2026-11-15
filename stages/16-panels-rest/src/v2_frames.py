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
Набор v2-tent (досъёмка куска А: вторая страница cVOBldMen, tkhg и next при людях): after-enter.tsg этапа 10, провинция 22 —
путь к палатке Caravan Camp №629 (как a-tent куска А), консолью 11 человек разных каст (`man <тип> 0 1`), рамка, правый
щелчок по палатке — все входят; панель палатки: страница 0 (9 каст, next), next → страница 9 (2 касты), next → снова 0.
Кто внутри (номер, каста, племя — из памяти игры) — inside.json набора (порт ставит в палатку людей тех же каст).
Набор v2-trash (Trash Province Info, запись этапа 15): C0, Realm → i → Province Info провинции 25; Trash дерева (строка 2) + ×3,
− ×4 (ниже 0?), + ×3 — кадры; OK (закрытие: FUN_080853f0 → Province_SubResource) — склады из памяти; снова Info — кадр
(Stored дерева −3); сохранение trash.tsg.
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


PARK_PROV = (790, 590)          # курсор на нижней полосе провинции (вне панели и карты)
PROV22 = (372, 348)             # провинция 22 на карте Realm (сохранение этапа 10)
NEAR, FAR = (160, 13), (183, 13)
TENT_AT = (182, 66)             # палатка в ближнем виде после подхода (кусок А, frames_special.py TENT_WAY)
TENT_WAY = [f'click {FAR[0]} {FAR[1]}', 'sleep 1', f'click {NEAR[0]} {NEAR[1]}', 'sleep 0.5', 'move 96 180', 'sleep 0.3', 'click 96 180', 'sleep 1',
            f'click {FAR[0]} {FAR[1]}', 'sleep 0.6', f'click {NEAR[0]} {NEAR[1]}', 'sleep 0.5', 'move 286 303', 'sleep 0.3', 'click 286 303', 'sleep 1']
SPAWN = (330, 270)              # трава у палатки (живой сеанс s16v2-tent)
CASTES = ['slave', 'swordsman', 'archer', 'spearman', 'farmer', 'craftsman', 'builder', 'miner', 'trader', 'sunpriest', 'moonpriest']
NEXT = (707, 545)               # next (0xda) cVOBldMen: (640 + 0x57, 30 + 0x1f5) + 10
TENT = 629                      # Building.index палатки


def set_tent(s, D):
    s.live(f'move {PROV22[0]} {PROV22[1]}', 'sleep 0.3', f'rclick {PROV22[0]} {PROV22[1]}',
           'wait_log "Shell Changed to Province Shell" 30', 'sleep 1.5', *TENT_WAY)
    lines = [f'move {SPAWN[0]} {SPAWN[1]}', 'sleep 0.3', 'console', 'wait_log "Show console for editing" 5', 'sleep 0.5']
    for c in CASTES:
        lines += [f'type "man {c} 0 1"', 'sleep 0.2', 'key Return', 'sleep 0.5']
    lines += ['keydown Alt_L', 'sleep 0.2', 'key c', 'sleep 0.2', 'keyup Alt_L', 'wait_log "Hide console" 10', 'sleep 0.8']
    s.live(*lines)
    s.live('move 285 205', 'sleep 0.2', 'down', 'sleep 0.2', 'move 330 240', 'sleep 0.2', 'move 370 270', 'sleep 0.2',
           'move 400 290', 'sleep 0.2', 'up', 'sleep 0.5', f'move {TENT_AT[0]} {TENT_AT[1]}', 'sleep 0.3',
           f'rclick {TENT_AT[0]} {TENT_AT[1]}', 'sleep 12', f'move {TENT_AT[0]} {TENT_AT[1]}', 'sleep 0.3', f'click {TENT_AT[0]} {TENT_AT[1]}', 'sleep 1')
    men = s.mem.men(fields=['tribe', 'caste', 'building'])
    inside = [[k, v['caste'], v['tribe']] for k, v in sorted(men.items()) if v['building'] == TENT]
    (D / 'inside.json').write_text(json.dumps({'building': TENT, 'men': inside}) + '\n')
    log('внутри', inside)
    s.shot('tent-castes-p0', park=PARK_PROV)
    step(s, 'tent-castes-p9', f'move {NEXT[0]} {NEXT[1]}', 'sleep 0.3', f'click {NEXT[0]} {NEXT[1]}', 'sleep 0.5', park=PARK_PROV)
    step(s, 'tent-castes-wrap', f'move {NEXT[0]} {NEXT[1]}', 'sleep 0.3', f'click {NEXT[0]} {NEXT[1]}', 'sleep 0.5', park=PARK_PROV)


TRASH_PLUS = (525, 342)         # Trash строки 2 (дерево): cVOStatisticPanel (0x7f, 0x104) + строка 0x13 + 2·0x1d + 2, кнопка (0x158 + 0x31, 0)
TRASH_MINUS = (525, 351)        # то же, «−» (0x31, 9)
INFO_OK = (700, 14)


def set_trash(s, D):
    def info():
        s.live('key i', 'sleep 0.6', f'move {TOWN25[0]} {TOWN25[1]}', 'sleep 0.3', f'click {TOWN25[0]} {TOWN25[1]}', 'sleep 1.2')
    def tap(xy, n):
        for _ in range(n):
            s.live(f'move {xy[0]} {xy[1]}', 'sleep 0.3', 'down', 'up', 'sleep 0.4')
    info()
    s.shot('trash-open')
    tap(TRASH_PLUS, 3); s.shot('trash-3')
    tap(TRASH_MINUS, 4); s.shot('trash-minus4')
    tap(TRASH_PLUS, 3); s.shot('trash-3b')
    s.live(f'move {INFO_OK[0]} {INFO_OK[1]}', 'sleep 0.3', f'click {INFO_OK[0]} {INFO_OK[1]}', 'sleep 1')
    s.shot('trash-closed')
    info()
    s.shot('trash-reopen')
    s.live(f'move {INFO_OK[0]} {INFO_OK[1]}', 'sleep 0.3', f'click {INFO_OK[0]} {INFO_OK[1]}', 'sleep 1')
    p = s.save(1)
    (D / 'save').mkdir(exist_ok=True)
    shutil.copyfile(p, D / 'save' / 'trash.tsg')


SETS = {'v2-trash': ('trade/C0.tsg', set_trash), 'v2-modal': ('trade/C0.tsg', set_modal), 'v2-tent': ('../m4-w-22-enter/after-enter.tsg', set_tent)}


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
        if p.is_file() and p.suffix in ('.png', '.tsg', '.json', '.log'):  # noqa: E501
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
