#!/usr/bin/env python3
"""Кадры эталона для этапа 6 (оболочка): наборы «сценарий → кадры», расширяемо.

  python3 -I stages/6-shell/src/frames.py list                 # какие наборы есть
  python3 -I stages/6-shell/src/frames.py shoot [набор…]       # снять (по умолчанию — все); эталон под блокировкой этапа 0
  python3 -I stages/6-shell/src/frames.py manifest             # work/6-shell/frames → stages/6-shell/out/manifest-frames.sha256

Эталон — только через stages/0-oracle/out/run (блокировку берёт сам), один прогон за раз.
Кадры — ~/workspace/theocracy/work/6-shell/frames/<набор>/<кадр>.png (в git не кладутся), рядом run.json (каталог прогона,
сценарий). В git — манифест (sha256 каждого PNG; run.json — происхождение, меняется от прогона к прогону, в манифест
не входит, тест проверяет только его наличие) и этот скрипт. После shoot манифест пишется сам.

Набор — строка в SETS: сценарии этапа 0 (out/scenarios/*.txt) + свои строки на языке out/run (README этапа 0).
Д-40: между нажатиями клавиш — паузы 0.2 с, после закрытия консоли — не меньше 1 с; сбой управления
(не дождались строки журнала/кадра) — повтор прогона, всего не больше 3 попыток.
Новые наборы (Realm, провинция, сохранение/загрузка из сохранений каталога) — добавить функцию-набор в SETS;
положить сохранения в игру перед стартом — поле saves (каталог с save/saveNN.tsg, ключ --saves out/run).
"""
import argparse, hashlib, json, shutil, subprocess, sys, time
from pathlib import Path

HERE = Path(__file__).resolve().parent
REPO = HERE.parents[2]
MAIN = Path.home() / 'workspace/theocracy'          # общий каталог: work/
ORACLE = REPO / 'stages/0-oracle/out'
WORK = MAIN / 'work/6-shell'
FRAMES = WORK / 'frames'
RUNS = MAIN / 'work/0-oracle/runs'
STOP = MAIN / 'sprints/STOP'
MANIFEST = REPO / 'stages/6-shell/out/manifest-frames.sha256'
CONTROL = ('wait_log', 'wait_frame', 'Shell Changed', 'Shell Restored', 'Hide console', 'Show console', 'timeout')


def log(*a):
    print(*a, flush=True)


def stop_check():
    if STOP.exists():
        txt = STOP.read_text().strip()
        if not txt or '6-shell' in txt:
            sys.exit('STOP: стоп-файл, выходим')


# ---------------------------------------------------------------- помощники сценариев (Д-40)
def keys(*names):
    """Клавиши по одной, пауза 0.2 с между нажатиями (Д-40)."""
    out = []
    for n in names:
        out += [f'key {n}', 'sleep 0.2']
    return out


def settle(name, sec=0.6):
    """Игра перерисовывает экран с задержкой (README этапа 0): после ввода — пауза, затем кадр."""
    return [f'sleep {sec}', f'shot {name}']


# Кнопки заставки (cVOMissionInfo 0x082110e0: прямоугольники x, y, w, h) — центры для кликов.
BACK, OK, PAUSE, REPLAY = (388, 537), (464, 537), (538, 537), (622, 537)


# ---------------------------------------------------------------- наборы
def set_menu():
    """Главное меню: курсор в 0,0 (кадр menu), наведение, нажатие и отпускание вне кнопки (cVOAButton::Process)."""
    return dict(scenarios=['menu'], lines=[
        'shot menu0',
        'move 60 261', *settle('hover'),
        'down', *settle('pressed'),             # Prophecy нажата: текст сдвинут на 2,2
        'move 400 300', *settle('left'),        # ушли с кнопки — отпущена (фокус потерян)
        'up', *settle('up-outside'),            # отпустили вне кнопки — ничего не случилось, это меню
        'move 59 200', *settle('hover-tutorial'),
    ])


def set_intro():
    """Заставка Prophecy: сразу после клика, через 3 и 8 с, пауза (два кадра подряд — текст стоит), нажатая Ok,
    повтор (текст с начала), Back → меню."""
    return dict(scenarios=['menu', 'prophecy'], lines=[
        'shot intro-0',
        'sleep 3', 'shot intro-3s',
        'sleep 5', 'shot intro-8s',
        f'click {PAUSE[0]} {PAUSE[1]}', *settle('paused-a', 1.0),
        'sleep 2', 'shot paused-b',
        f'move {OK[0]} {OK[1]}', 'down', *settle('ok-pressed'),
        'move 760 100', *settle('ok-left'), 'up', 'sleep 0.3',
        f'click {REPLAY[0]} {REPLAY[1]}', *settle('replay', 0.5),
        f'click {BACK[0]} {BACK[1]}', 'wait_log "^Inint menu buttons done" 30', *settle('back-menu', 1.0),
    ])


SETS = {'menu': set_menu, 'intro': set_intro}


# ---------------------------------------------------------------- провинция (кусок В)
# Вход в свою провинцию из Realm — правый клик по Halls of Freedom (сценарий play этапа 0: rclick 421 352).
# Курсор после входа уводим на нижнюю полосу (PARK): там он не закрывает карту; в кадре он есть (move.spn).
# Два кадра подряд через 1 с (a, b) — что меняется между ними, то анимировано по настоящему времени (Д-39).
# Кнопки видов на верхней полосе (prophecy.md этапа 0): 160 — ближний, 186 — дальний, 212 — карта провинции; 371 — постройки.
PROV_RCLICK = (421, 352)
PARK = (700, 590)
NEAR, FAR, MAP, BUILD = (160, 13), (186, 13), (212, 13), (371, 13)
ZOOM = (320, 300)  # точка карты дальнего вида, куда приближаем (середина окна 640×546 с боковой панелью)
SAVES = MAIN / 'work/5-core/saves'
# состояния каталога (oracle/<имя>@X), чьи провинции снимаем; s7-days — провинцию берут Ацтеки (GAME OVER), не берём
PROV_STATES = ['s0-start', 's1-orders', 's2-days', 's3-built', 's4-console', 's6-year']


def province_shots(from_far=False):
    """После входа: кадр «как открыл оригинал» (enter; вид из сохранения — у партий после приказов дальний), затем
    ближний вид — два кадра через 1 с, дальний, снова ближний с панелью построек, карта провинции.
    Из дальнего вида кнопка «ближний» (0xbc, cVOProvince::Notify 0x80c0460) включает выбор точки: следующий левый клик
    по карте (ZOOM) — FUN_081d8970 «Change View to 1 from 2» с этой точкой в центре."""
    park = f'move {PARK[0]} {PARK[1]}'
    zoom = [f'click {NEAR[0]} {NEAR[1]}', 'sleep 0.5', f'move {ZOOM[0]} {ZOOM[1]}', 'sleep 0.5', f'click {ZOOM[0]} {ZOOM[1]}']
    return [
        park, *settle('enter', 1.5),
        *(zoom if from_far else [f'click {NEAR[0]} {NEAR[1]}']), park, *settle('near-a', 1.5), 'sleep 1', 'shot near-b',
        f'click {FAR[0]} {FAR[1]}', park, *settle('far', 1.5),
        *zoom, park, *settle('near-c', 1.5),
        f'click {BUILD[0]} {BUILD[1]}', park, *settle('build', 1.5),
        f'click {MAP[0]} {MAP[1]}', park, *settle('map', 1.5),
    ]


def set_province_new():
    """Новая партия: Ok заставки → провинция 25 (ближний вид, как открывает оригинал), затем дальний вид, карта,
    снова ближний, панель построек."""
    return dict(scenarios=['menu', 'prophecy'], lines=[
        f'click {OK[0]} {OK[1]}', 'wait_log "Shell Changed to Province Shell" 30', *province_shots(),
    ])


def province_from_save(state):
    def f():
        src = SAVES / state / 'X.tsg'
        if not src.exists():
            raise SystemExit(f'нет сохранения {src} (каталог состояний этапа 5)')
        d = WORK / 'saves' / state / 'save'
        d.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(src, d / 'save00.tsg')
        # load.txt этапа 0: Load → слот 1 → Realm; затем правый клик по своей провинции
        return dict(scenarios=['menu'], saves=d, lines=[
            'click 43 291', 'wait_log "^Load Game" 5', 'sleep 1.5',
            'click 400 156', 'wait_log "^load: save/save00.tsg" 10', 'wait_log "^Loading OK" 20',
            'wait_log "Shell Changed to Realm Shell" 10', 'sleep 2',
            f'rclick {PROV_RCLICK[0]} {PROV_RCLICK[1]}', 'wait_log "Shell Changed to Province Shell" 30',
            *province_shots(from_far=True),
        ])
    f.__doc__ = f'Сохранение каталога oracle/{state}@X (work/5-core/saves/{state}/X.tsg): Load → Realm → правый клик по своей провинции.'
    return f


SETS['province-new'] = set_province_new

SELECT_MAN = (115, 182)  # разведчик (Spy, Man.index 1638, одиночка) новой партии: центр клетки (115, 192) − 10 по y


def set_province_select():
    """Новая партия, ближний вид: левый клик по разведчику — выделение (cMan::Paint 0x8099c00: select.raw под ним),
    затем дальний вид — точка выделенного своего (цвета 0x85a1fc0, FUN_0809b6e0)."""
    park = f'move {PARK[0]} {PARK[1]}'
    return dict(scenarios=['menu', 'prophecy'], lines=[
        f'click {OK[0]} {OK[1]}', 'wait_log "Shell Changed to Province Shell" 30', park, *settle('near', 1.5),
        f'move {SELECT_MAN[0]} {SELECT_MAN[1]}', 'sleep 0.5', f'click {SELECT_MAN[0]} {SELECT_MAN[1]}', 'sleep 0.5', park,
        *settle('select', 1.5), f'click {FAR[0]} {FAR[1]}', park, *settle('select-far', 1.5),
    ])


SETS['province-select'] = set_province_select
for _s in PROV_STATES:
    SETS[f'province-{_s}'] = province_from_save(_s)


# ---------------------------------------------------------------- Realm, сохранение и загрузка (кусок Б)
# Слоты экрана «Load/Save Game»: строки через 31 пикс. от y=156 (кадр load-list этапа 0), Cancel — 400,481.
# Кнопки Realm (cRealmMenu 0x8190620, cVOTime 0x81ae4d0): Save — 108,3 (23×23), Pause — 277,3.
SLOT_Y = [156 + 31 * i for i in range(10)]
REALM_PARK = (760, 300)      # курсор над камнем справа от карты (как кадры realm/loaded этапа 0)
LIST_PARK = (60, 560)        # курсор на экране списка — слева внизу, вне рамки
CATALOG_SAVES = MAIN / 'work/5-core/saves'  # сохранения каталога этапа 5 (oracle/<состояние>@X)
REALM_STATES = ['s0-start', 's2-days', 's4-console', 's6-year', 's7-days']
REALM_SECOND = 's1-orders'   # второе сохранение в слоте 5 — подпись из другой даты


def realm_from_save(state):
    def f():
        d = WORK / 'saves-realm' / state / 'save'
        if d.exists():
            shutil.rmtree(d)
        d.mkdir(parents=True)
        for slot, st in ((0, state), (4, REALM_SECOND)):
            src = CATALOG_SAVES / st / 'X.tsg'
            if not src.exists():
                raise SystemExit(f'нет сохранения {src} (каталог состояний этапа 5)')
            shutil.copyfile(src, d / f'save{slot:02d}.tsg')
        return dict(scenarios=['menu'], saves=d, lines=[
            'click 43 291', 'wait_log "^Load Game" 5', f'move {LIST_PARK[0]} {LIST_PARK[1]}', *settle('load-list', 1.5),
            f'click 400 {SLOT_Y[0]}', 'wait_log "^load: save/save00.tsg" 10', 'wait_log "^Loading OK" 20',
            'wait_log "Shell Changed to Realm Shell" 10', 'sleep 2',
            f'move {REALM_PARK[0]} {REALM_PARK[1]}', *settle('realm', 1.5),
            'click 120 13', 'wait_log "^Saving Game" 5', f'move {LIST_PARK[0]} {LIST_PARK[1]}', *settle('save-list', 1.5),
            f'click 400 {SLOT_Y[1]}', f'move {LIST_PARK[0]} {LIST_PARK[1]}', *settle('save-name', 1.5),
            'click 430 330', 'sleep 1', 'click 400 481', 'sleep 1',
            f'move {REALM_PARK[0]} {REALM_PARK[1]}', *settle('realm-back', 1.5),
            'click 277 13', f'move {REALM_PARK[0]} {REALM_PARK[1]}', *settle('realm-run', 1.0),
            'click 277 13', f'move {REALM_PARK[0]} {REALM_PARK[1]}', *settle('realm-paused', 1.0),
        ])
    f.__doc__ = (f'Realm из сохранения oracle/{state}@X (слот 1; в слоте 5 — {REALM_SECOND}@X): список Load, Realm, '
                 'список Save, окно имени, снова Realm, пуск и пауза времени.')
    return f


def set_load_empty():
    """Load в главном меню без сохранений: 10 пустых слотов; Cancel — назад в меню."""
    d = WORK / 'saves-realm' / 'empty' / 'save'
    if d.exists():
        shutil.rmtree(d)
    d.mkdir(parents=True)
    return dict(scenarios=['menu'], saves=d, lines=[
        'click 43 291', 'wait_log "^Load Game" 5', f'move {LIST_PARK[0]} {LIST_PARK[1]}', *settle('load-empty', 1.5),
        'click 400 481', 'sleep 1', 'move 0 0', *settle('menu-back', 1.0),
    ])


SETS['load-empty'] = set_load_empty
for _s in REALM_STATES:
    SETS[f'realm-{_s}'] = realm_from_save(_s)


# ---------------------------------------------------------------- прогон
def oracle_run(rid, lines, scenarios=(), saves=None, tries=3, timeout=600):
    """out/run со сценариями этапа 0 и своим файлом; сбой управления → повтор. Возвращает каталог прогона."""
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


def shots_of(lines):
    return [l.split()[1] for l in lines if l.startswith('shot ')]


def shoot(name, tag):
    spec = SETS[name]()
    rid = f's6-{name}-{tag}'
    d = oracle_run(rid, spec['lines'], spec.get('scenarios', ()), spec.get('saves'))
    dst = FRAMES / name
    if dst.exists():
        shutil.rmtree(dst)
    dst.mkdir(parents=True)
    # кадры сценариев этапа 0 (menu.txt снимает menu, prophecy.txt — prophecy) — тоже берём
    got = []
    for png in sorted(d.glob('*.png')):
        if png.name.startswith('wait_frame-') or png.name == 'error.png':
            continue
        shutil.copyfile(png, dst / png.name)
        got.append(png.stem)
    missing = [s for s in shots_of(spec['lines']) if s not in got]
    if missing:
        raise SystemExit(f'набор {name}: нет кадров {missing} в {d}')
    (dst / 'run.json').write_text(json.dumps({'run': str(d.relative_to(MAIN)), 'scenarios': spec.get('scenarios', []),
                                              'lines': spec['lines'], 'frames': got}, ensure_ascii=False, indent=1) + '\n')
    log(f'{name}: {len(got)} кадров → {dst}')


def manifest():
    rows = []
    for p in sorted(FRAMES.rglob('*')):
        # только кадры: run.json (каталог прогона, время) от пересъёмки к пересъёмке другой — сверяется по наличию
        if p.is_file() and p.suffix == '.png':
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
