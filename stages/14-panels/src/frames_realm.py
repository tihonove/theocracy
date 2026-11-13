#!/usr/bin/env python3
"""Кадры эталона для этапа 14 (панели Realm и окна): наборы «сценарий → кадры».

  python3 -I stages/14-panels/src/frames_realm.py list                 # какие наборы есть
  python3 -I stages/14-panels/src/frames_realm.py shoot [набор…]       # снять (по умолчанию — все); эталон под блокировкой этапа 0
  python3 -I stages/14-panels/src/frames_realm.py manifest             # work/14-panels/frames → out/manifest-frames-realm.sha256

Эталон — только через stages/0-oracle/out/run (блокировку берёт сам), один прогон за раз.
Кадры — ~/workspace/theocracy/work/14-panels/frames/<набор>/<кадр>.png (в git не кладутся). Рядом:
  run.json      — каталог прогона, сценарий, состояние каталога порта (oracle/<s>@X), с которого начат прогон;
  state.txt     — какое состояние каталога порта соответствует кадрам (Realm после Load стоит на паузе: данные = X.tsg);
  save/*.tsg    — сохранения, сделанные эталоном в этом же прогоне (тот же момент, что кадры);
  gamesettings  — .gamesettings эталона после прогона (что записала панель Settings).
В git — манифест (sha256 PNG, .tsg и gamesettings) и этот скрипт. После shoot манифест пишется сам.
Образец — stages/6-shell/src/frames.py (идея, не код: свой скрипт у себя).
Д-40: между нажатиями клавиш — паузы 0.2 с; сбой управления (не дождались строки журнала/кадра) — повтор, всего ≤ 3 попыток.
"""
import argparse, hashlib, json, shutil, subprocess, sys, time
from pathlib import Path

HERE = Path(__file__).resolve().parent
REPO = HERE.parents[2]
MAIN = Path.home() / 'workspace/theocracy'          # общий каталог: work/
ORACLE = REPO / 'stages/0-oracle/out'
WORK = MAIN / 'work/14-panels'
FRAMES = WORK / 'frames'
RUNS = MAIN / 'work/0-oracle/runs'
STOP = MAIN / 'sprints/STOP'
MANIFEST = REPO / 'stages/14-panels/out/manifest-frames-realm.sha256'
CATALOG_SAVES = MAIN / 'work/5-core/saves'          # сохранения каталога этапа 5: oracle/<состояние>@X = <состояние>/X.tsg
CONTROL = ('wait_log', 'wait_frame', 'Shell Changed', 'Shell Restored', 'Hide console', 'Show console', 'timeout')
# свои наборы — только эти (frames_province.py соседа кладёт в work/14-panels/frames-province или своё)
PREFIX = 's14r'


def log(*a):
    print(*a, flush=True)


def stop_check():
    if STOP.exists():
        txt = STOP.read_text().strip()
        if not txt or '14-panels' in txt:
            sys.exit('STOP: стоп-файл, выходим')


# ---------------------------------------------------------------- помощники сценариев (Д-40)
def keys(*names):
    out = []
    for n in names:
        out += [f'key {n}', 'sleep 0.2']
    return out


def settle(name, sec=0.6):
    """Игра перерисовывает экран с задержкой (README этапа 0): после ввода — пауза, затем кадр."""
    return [f'sleep {sec}', f'shot {name}']


def park(xy):
    return f'move {xy[0]} {xy[1]}'


# ---------------------------------------------------------------- координаты
# Верхняя полоса Realm (cRealmMenu 0x8190620: cVOAButton (x, 3), 23×23): exit 0x53, save 0x6c, settings 0x85,
# info 0xaf, storage 0xc8, diplomacy 0xe1; Pause cVOTime (0x100+0xb, 3). Клик — в середину кнопки.
EXIT, SAVE, SETTINGS, INFO, STORAGE, DIPLO, PAUSE = (95, 13), (120, 13), (145, 13), (185, 13), (210, 13), (237, 13), (277, 13)
OWN = (421, 352)             # своя провинция Halls of Freedom (сценарий play этапа 0)
FOREIGN = (160, 260)         # чужая (красная) провинция слева
REALM_PARK = (760, 300)      # курсор над камнем справа от карты
LIST_PARK = (60, 560)
SLOT_Y = [156 + 31 * i for i in range(10)]
SETTINGS_OK = (395, 481)     # кадр settings этапа 0
DIPLO_CLOSE = (398, 462)
INFO_OK, INFO_LIMIT = (700, 14), (520, 14)
STORAGE_OK = (408, 462)
QUIT_NO = (432, 331)         # cVOExit (0x10b, 0xf2): No — кнопка (0x8b, 0x4e) 0x7b8; Yes (0x48, 0x4e) не жмём
NAME_OK, NAME_CANCEL = (364, 330), (430, 330)   # окно имени (save.txt этапа 0: Ok 364,330; этап 6: 430,330 — Cancel)
LIST_CANCEL = (400, 481)


def load_slot1(state):
    """Положить X.tsg состояния в слот 1 (и s1-orders в слот 5 — вторая подпись), вернуть каталог save/."""
    d = WORK / 'saves-in' / state / 'save'
    if d.exists():
        shutil.rmtree(d)
    d.mkdir(parents=True)
    src = CATALOG_SAVES / state / 'X.tsg'
    if not src.exists():
        raise SystemExit(f'нет сохранения {src} (каталог состояний этапа 5)')
    shutil.copyfile(src, d / 'save00.tsg')
    return d


LOAD = ['click 43 291', 'wait_log "^Load Game" 5', 'sleep 1.5',
        f'click 400 {SLOT_Y[0]}', 'wait_log "^load: save/save00.tsg" 10', 'wait_log "^Loading OK" 20',
        'wait_log "Shell Changed to Realm Shell" 10', 'sleep 2']


# ---------------------------------------------------------------- наборы Realm
def realm_panels(state):
    """Realm из сохранения: каждая панель кнопкой верхней полосы — кадр — закрыть. Info и Storage — режим
    (кнопка, затем клик по провинции): кадр режима (курсор), панель своей провинции, клик по чужой."""
    def f():
        d = load_slot1(state)
        P = park(REALM_PARK)
        return dict(scenarios=['menu'], saves=d, state=f'oracle/{state}@X', lines=[
            *LOAD, P, *settle('realm', 1.0),
            # Settings
            f'click {SETTINGS[0]} {SETTINGS[1]}', *settle('settings', 1.5),
            f'move {SETTINGS_OK[0]} {SETTINGS_OK[1]}', *settle('settings-hover-ok', 0.8),
            f'click {SETTINGS_OK[0]} {SETTINGS_OK[1]}', 'sleep 1', P, *settle('settings-closed', 0.8),
            # Diplomacy
            f'click {DIPLO[0]} {DIPLO[1]}', *settle('diplomacy', 1.5),
            f'click {DIPLO_CLOSE[0]} {DIPLO_CLOSE[1]}', 'sleep 1',
            # Info: режим, курсор над картой, своя провинция
            f'click {INFO[0]} {INFO[1]}', 'sleep 0.5', f'move {OWN[0]} {OWN[1]}', *settle('info-mode', 1.0),
            f'click {OWN[0]} {OWN[1]}', 'sleep 0.5', P, *settle('info', 1.5),
            f'click {INFO_LIMIT[0]} {INFO_LIMIT[1]}', 'sleep 0.5', P, *settle('info-limit', 1.5),
            f'click {STORAGE_OK[0]} {STORAGE_OK[1]}', 'sleep 0.5', P, *settle('info-after-limit', 1.5),
            f'click {INFO_OK[0]} {INFO_OK[1]}', 'sleep 1', P, *settle('info-closed', 0.8),
            # Info: чужая провинция
            f'click {INFO[0]} {INFO[1]}', 'sleep 0.5', f'move {FOREIGN[0]} {FOREIGN[1]}', 'sleep 0.5',
            f'click {FOREIGN[0]} {FOREIGN[1]}', 'sleep 0.5', P, *settle('info-foreign', 1.5),
            # чужая провинция панель не открывает (кадр = Realm) — режим ещё включён? клик по своей проверяет
            f'move {OWN[0]} {OWN[1]}', *settle('info-foreign-then-own-hover', 1.0),
            # Storage
            f'click {STORAGE[0]} {STORAGE[1]}', 'sleep 0.5', f'move {OWN[0]} {OWN[1]}', *settle('storage-mode', 1.0),
            f'click {OWN[0]} {OWN[1]}', 'sleep 0.5', P, *settle('storage', 1.5),
            f'click {STORAGE_OK[0]} {STORAGE_OK[1]}', 'sleep 1', P, *settle('storage-closed', 0.8),
            # Выход (cVOExit)
            f'click {EXIT[0]} {EXIT[1]}', 'sleep 0.5', P, *settle('quit', 1.0),
            f'click {QUIT_NO[0]} {QUIT_NO[1]}', 'sleep 1', P, *settle('quit-closed', 0.8),
        ])
    f.__doc__ = f'Realm из oracle/{state}@X: Settings, Diplomacy, Info (своя, Limit, чужая), Storage, окно выхода.'
    return f


def realm_hotkeys(state):
    """Те же панели горячими клавишами (поле +0xbc кнопок: O, D, I, P; Escape — выход; F5 — Save)."""
    def f():
        d = load_slot1(state)
        P = park(REALM_PARK)
        return dict(scenarios=['menu'], saves=d, state=f'oracle/{state}@X', lines=[
            *LOAD, P, *settle('realm', 1.0),
            'key o', 'sleep 0.5', P, *settle('key-o', 1.0), f'click {SETTINGS_OK[0]} {SETTINGS_OK[1]}', 'sleep 1',
            'key d', 'sleep 0.5', P, *settle('key-d', 1.0), f'click {DIPLO_CLOSE[0]} {DIPLO_CLOSE[1]}', 'sleep 1',
            'key i', 'sleep 0.5', f'move {OWN[0]} {OWN[1]}', *settle('key-i', 1.0),
            f'click {OWN[0]} {OWN[1]}', 'sleep 0.5', P, *settle('key-i-info', 1.5),
            f'click {INFO_OK[0]} {INFO_OK[1]}', 'sleep 1',
            'key p', 'sleep 0.5', f'move {OWN[0]} {OWN[1]}', *settle('key-p', 1.0),
            f'click {OWN[0]} {OWN[1]}', 'sleep 0.5', P, *settle('key-p-storage', 1.5),
            f'click {STORAGE_OK[0]} {STORAGE_OK[1]}', 'sleep 1',
            'key Escape', 'sleep 0.5', P, *settle('key-escape', 1.0), f'click {QUIT_NO[0]} {QUIT_NO[1]}', 'sleep 1',
            'key F5', 'sleep 0.5', f'move {LIST_PARK[0]} {LIST_PARK[1]}', *settle('key-f5', 1.0),
            f'click {LIST_CANCEL[0]} {LIST_CANCEL[1]}', 'sleep 1', P, *settle('realm-end', 1.0),
        ])
    f.__doc__ = f'Realm из oracle/{state}@X: панели горячими клавишами O, D, I, P, Escape, F5.'
    return f


def settings_change(state):
    """Settings: кадр, смена значений (ползунки, CD Tracks, Trap Mouse, переключатели сообщений), кадр, Ok, снова открыть."""
    def f():
        d = load_slot1(state)
        P = park(REALM_PARK)
        return dict(scenarios=['menu'], saves=d, state=f'oracle/{state}@X', lines=[
            *LOAD, P,
            f'click {SETTINGS[0]} {SETTINGS[1]}', *settle('settings', 1.5),
            # ползунки: Soundfx (y 189), Ambient (y 226), Scroll (y 264) — дорожка x 207…287 (кадр settings этапа 0)
            'click 280 189', 'sleep 0.4', 'click 215 226', 'sleep 0.4', 'click 280 264', 'sleep 0.4',
            'click 164 294', 'sleep 0.4',        # CD Tracks
            'click 164 400', 'sleep 0.4',        # Trap Mouse
            'click 362 174', 'sleep 0.4',        # Building completed — первый кружок
            'click 386 194', 'sleep 0.4',        # Starving — третий кружок
            'click 374 214', 'sleep 0.4',        # Stores are full — второй
            f'move {LIST_PARK[0]} {LIST_PARK[1]}', *settle('settings-changed', 1.0),
            f'click {SETTINGS_OK[0]} {SETTINGS_OK[1]}', 'sleep 1',
            f'click {SETTINGS[0]} {SETTINGS[1]}', 'sleep 0.5', f'move {LIST_PARK[0]} {LIST_PARK[1]}', *settle('settings-reopen', 1.5),
            f'click {SETTINGS_OK[0]} {SETTINGS_OK[1]}', 'sleep 1',
            # сохранить — .tsg с новыми настройками (поле settings), слот 3
            f'click {SAVE[0]} {SAVE[1]}', 'wait_log "^Saving Game" 5', 'sleep 1',
            f'click 400 {SLOT_Y[2]}', 'sleep 1', f'click {NAME_OK[0]} {NAME_OK[1]}',
            'wait_log "^save: save/save02.tsg" 30', 'wait_log "^Saving OK" 30', 'sleep 1',
        ])
    f.__doc__ = f'Settings из oracle/{state}@X: значения по умолчанию, после смены, после повторного открытия; .gamesettings и save02.tsg.'
    return f


def editrow(state):
    """Окно имени сохранения (cVOEditRow): имя по умолчанию, кадры подряд (мигание курсора), пустая строка, набранный
    текст, стрелки; Ok — сохранение save02.tsg того же момента."""
    def f():
        d = load_slot1(state)
        L = park(LIST_PARK)
        blink = []
        for i in range(8):
            blink += [f'shot {{p}}-{i}', 'sleep 0.13']
        return dict(scenarios=['menu'], saves=d, state=f'oracle/{state}@X', lines=[
            *LOAD,
            f'click {SAVE[0]} {SAVE[1]}', 'wait_log "^Saving Game" 5', L, *settle('save-list', 1.5),
            f'click 400 {SLOT_Y[2]}', L, *settle('name-default', 1.5),
            *[l.replace('{p}', 'name-default-blink') for l in blink],
            *keys('Left', 'Left', 'Left'), L, *settle('name-left3', 0.8),
            *keys('Home'), *settle('name-home', 0.8),
            *keys('End'), *settle('name-end', 0.8),
            *keys(*['BackSpace'] * 14), *settle('name-empty', 0.8),
            *[l.replace('{p}', 'name-empty-blink') for l in blink],
            'type Panels', 'sleep 0.3', 'key space', 'sleep 0.2', 'type 14', 'sleep 0.5', *settle('name-typed', 0.8),
            *keys('Left', 'Left'), *settle('name-typed-left2', 0.8),
            *keys('x'), *settle('name-typed-insert', 0.8),
            f'move {NAME_OK[0]} {NAME_OK[1]}', 'sleep 0.3', f'click {NAME_OK[0]} {NAME_OK[1]}',
            'wait_log "^save: save/save02.tsg" 30', 'wait_log "^Saving OK" 30', 'sleep 1',
            park(REALM_PARK), *settle('saved', 1.0),
            f'click {SAVE[0]} {SAVE[1]}', 'wait_log "^Saving Game" 5', L, *settle('save-list-after', 1.5),
            f'click {LIST_CANCEL[0]} {LIST_CANCEL[1]}', 'sleep 1',
        ])
    f.__doc__ = f'Окно имени (cVOEditRow) из oracle/{state}@X: по умолчанию, мигание, Home/End/стрелки, пусто, набор, Ok → save02.tsg.'
    return f


SETS = {}
REALM_STATES = ['s3-built', 's6-year']
for _s in REALM_STATES:
    SETS[f'realm-{_s}'] = realm_panels(_s)
    SETS[f'editrow-{_s}'] = editrow(_s)
SETS['hotkeys-s2-days'] = realm_hotkeys('s2-days')
SETS['settings-s3-built'] = settings_change('s3-built')


# ---------------------------------------------------------------- окна провинции, рамка, курсоры
# Вход в провинцию: новая партия — Ok заставки (464,537); из сохранения — Load → Realm → правый клик по своей (421,352).
PROV_PARK = (700, 590)
PROV_EXIT_BTN = (95, 13)      # upper/map.raw (0x53, 3), сообщение 0xbb — выход в Realm (5.raw (0xf2, 3) — это Province Info 0xb9!)
FAR = (186, 13)
SCOUT = (115, 182)           # разведчик новой партии (этап 6: SELECT_MAN)
ALTC = ['sleep 0.2', 'keydown Alt_L', 'sleep 0.2', 'key c', 'sleep 0.2', 'keyup Alt_L', 'wait_log "Hide console" 5', 'sleep 1']  # «Hide console.» бывает не с начала строки


def enter_province(state):
    if state == 'new':
        return dict(scenarios=['menu', 'prophecy'], saves=None, state='новая партия (init.dat → старт Prophecy; ≈ oracle/s0-start@X до сохранения)',
                    lines=['click 464 537', 'wait_log "Shell Changed to Province Shell" 30', 'sleep 2'])
    d = load_slot1(state)
    return dict(scenarios=['menu'], saves=d, state=f'oracle/{state}@X (вход в свою провинцию)',
                lines=[*LOAD, f'rclick {OWN[0]} {OWN[1]}', 'wait_log "Shell Changed to Province Shell" 30', 'sleep 2'])


def console_men(spec):
    """Консоль разработчика (обход этапа 0): man <каста> <племя> <число> — чужие люди в провинции (hostilesPresent)."""
    return ['console', 'wait_log "Console: Show console for editing" 5', 'sleep 0.3',
            f'type {spec}', 'sleep 0.2', 'key Return', 'wait_log "m[ae]n created|No man created" 5', *ALTC]


def provexit(state, men='man spearman 1 10'):
    def f():
        e = enter_province(state)
        P = park(PROV_PARK)
        e['lines'] = [
            *e['lines'], P, *settle('province', 1.0),
            # чужие копейщики племени 1 (рабы племени 1 сразу сдаются — «Enemy surrenders», врагов не остаётся)
            *console_men(men), P, *settle('province-hostiles', 1.0),
            'key Escape', 'sleep 0.5', P, *settle('provexit-escape', 1.0),
            f'move 400 300', *settle('provexit-hover', 0.8),
            # кнопки окна (кадр provexit-escape): Escape (365,331), Emulate (432,331), Cancel (499,331)
            'click 499 331', 'sleep 0.5', P, *settle('provexit-cancelled', 1.0),
            'key Escape', 'sleep 0.5', 'click 365 331', 'sleep 0.5', P, *settle('provexit-confirm-escape', 1.0),
        ]
        return e
    f.__doc__ = f'Провинция ({state}): консолью «{men}» — чужие люди; Escape → окно cVOProvExit.'
    return f


def provexit_btn(state, men='man spearman 1 10'):
    def f():
        e = enter_province(state)
        P = park(PROV_PARK)
        e['lines'] = [
            *e['lines'], *console_men(men), P,
            f'click {PROV_EXIT_BTN[0]} {PROV_EXIT_BTN[1]}', 'sleep 0.5', P, *settle('provexit-button', 1.0),
            'click 432 331', 'sleep 0.5', P, *settle('provexit-confirm-emulate', 1.0),
        ]
        return e
    f.__doc__ = f'Провинция ({state}): чужие люди, кнопка выхода map.raw (95,13) → окно cVOProvExit.'
    return f


def drag_cursors(state):
    """Рамка выделения во время протяжки (ближний и дальний вид) и курсоры: над своим, над постройкой, над землёй,
    с выделенными (приказ), у краёв экрана (прокрутка)."""
    def f():
        e = enter_province(state)
        P = park(PROV_PARK)
        e['lines'] = [
            *e['lines'], P, *settle('province', 1.0),
            f'move {SCOUT[0]} {SCOUT[1]}', *settle('cur-own-man', 0.8),
            'move 470 200', *settle('cur-building', 0.8),
            'move 330 470', *settle('cur-ground', 0.8),
            # рамка: нажать, тянуть с паузами (Д-40), кадры во время протяжки
            'move 300 380', 'sleep 0.3', 'down', 'sleep 0.2', 'move 330 410', 'sleep 0.2', 'move 380 450', *settle('drag-a', 0.6),
            'move 450 520', *settle('drag-b', 0.6),
            'move 310 390', *settle('drag-small', 0.6),          # меньше 10×10 — щелчок, рамки нет?
            'move 200 300', *settle('drag-back', 0.6),           # протяжка влево-вверх
            'up', 'sleep 0.5', P, *settle('drag-released', 0.8),
            # выделенный разведчик → курсор над землёй/своей постройкой
            f'click {SCOUT[0]} {SCOUT[1]}', 'sleep 0.5', 'move 330 470', *settle('cur-selected-ground', 0.8),
            'move 470 200', *settle('cur-selected-building', 0.8),
            # края экрана (прокрутка)
            'move 0 300', *settle('edge-left', 0.5), 'move 799 300', *settle('edge-right', 0.5),
            'move 400 0', *settle('edge-top', 0.5), 'move 400 599', *settle('edge-bottom', 0.5),
            'move 0 0', *settle('edge-corner', 0.5),
            P, f'click {FAR[0]} {FAR[1]}', P, *settle('far', 1.2),
            'move 200 200', 'sleep 0.3', 'down', 'sleep 0.2', 'move 240 230', 'sleep 0.2', 'move 300 280', *settle('far-drag', 0.6),
            'up', 'sleep 0.5', P, *settle('far-released', 0.8),
        ]
        return e
    f.__doc__ = f'Провинция ({state}): рамка выделения при протяжке (ближний, дальний), курсоры над своим/постройкой/землёй/краем.'
    return f


def cursors_special(state):
    """Особые курсоры провинции (кусок В, FUN_081e76e0): no (выбран свой мечник, клетка непроходима), attack (под курсором
    чужой копейщик), spellcast (выбран свой вампир — тип цели 2 — над чужим), lens (дальний вид → w1 «ближний»: выбор точки).
    Точки — по порту (новая партия, провинция 25: мечник 787 в (211, 212), непроходимая клетка у (60, 50))."""
    def f():
        e = enter_province(state)
        P = park(PROV_PARK)
        e['lines'] = [
            *e['lines'], P, *settle('province', 1.0),
            # без чужих: выбранный мечник над непроходимой клеткой — no
            'click 211 205', 'sleep 0.5', 'move 60 50', *settle('cur-no', 0.8),
            # чужие: 100 копейщиков племени 1 (5 сразу сдаются — победа, окно Victory) у (400, 420) — attack
            'move 400 420', 'sleep 0.3', *console_men('man spearman 1 100'), 'move 400 420', *settle('cur-attack', 0.8),
            # свой вампир (тип цели 2) у (600, 400): выбрать его одного, над чужими — spellcast
            'move 600 400', 'sleep 0.3', *console_men('man vampire 0 1'), 'move 600 400', 'sleep 0.3',
            'click 600 400', 'sleep 0.5', 'move 400 420', *settle('cur-spell', 0.8),
            # дальний вид → w1 «ближний»: режим выбора точки — lens
            f'click {FAR[0]} {FAR[1]}', 'sleep 1.0', 'click 150 13', 'sleep 0.5', 'move 400 300', *settle('cur-lens', 0.8),
        ]
        return e
    f.__doc__ = f'Особые курсоры провинции ({state}): no, attack, spellcast, lens.'
    return f


def menu_exit():
    return dict(scenarios=['menu'], state='главное меню', lines=[
        'move 40 560', 'sleep 0.3', 'click 40 560', 'sleep 0.5', 'move 760 560', *settle('menu-exit', 1.0)])


menu_exit.__doc__ = 'Главное меню: Exit → cConfirmVO («Are you sure you want to quit?»); не отвечаем.'

SETS['provexit-new'] = provexit('new')
SETS['provexit-s3-built'] = provexit('s3-built')
SETS['provexit-btn-new'] = provexit_btn('new')
SETS['drag-new'] = drag_cursors('new')
SETS['drag-s3-built'] = drag_cursors('s3-built')
SETS['menu-exit'] = menu_exit
SETS['cursors-new'] = cursors_special('new')

# ---------------------------------------------------------------- торговля (Transportation Panel) — проба
UNIT = (240, 112)            # отряд на карте Realm (кадры realm всех сохранений каталога: фигурка у 240,110)


def trade_probe(state):
    def f():
        d = load_slot1(state)
        P = park(REALM_PARK)
        return dict(scenarios=['menu'], saves=d, state=f'oracle/{state}@X', lines=[
            *LOAD, f'move {UNIT[0]} {UNIT[1]}', *settle('unit-hover', 1.0),
            f'click {UNIT[0]} {UNIT[1]}', 'sleep 0.5', P, *settle('unit-click1', 1.0),
            f'click {UNIT[0]} {UNIT[1]}', 'sleep 0.5', P, *settle('unit-click2', 1.5),
            'key Escape', 'sleep 0.5', P, *settle('unit-esc', 1.0),
        ])
    f.__doc__ = f'Проба торговли из oracle/{state}@X: отряд на карте Realm — наведение, клик, второй клик (Transportation Panel?).'
    return f


SETS['trade-s4-console'] = trade_probe('s4-console')

# ---------------------------------------------------------------- Diplomacy: выбор державы, кнопки действий, диалоги; время после окон
# Окно Diplomacy (0xa4, 0x77) (конструктор 0x815bf30): переключатель строки i — (0xa4+0x76+6, 0x77+0x38+40i+6) 16×14;
# кнопки действий cDButton (0xa4+0xa8, 0x77+y) 21×20; cDipSureBox (+105, +120): Yes (72,78), No (139,78) 55×25;
# cDipJewelBox (+32, +50): поле суммы (165,125) — ▲ (+0x31, +4) 11×9; OK (122,226), Cancel (231,226).
DIP = (0xa4, 0x77)
def dip_switch(row):
    return (DIP[0] + 0x76 + 6 + 7, DIP[1] + 0x38 + 40 * row + 6 + 6)
DIP_WAR = (DIP[0] + 168 + 10, DIP[1] + 290 + 9)
DIP_ALLY = (DIP[0] + 168 + 10, DIP[1] + 270 + 9)
SURE_NO = (DIP[0] + 105 + 139 + 27, DIP[1] + 120 + 78 + 12)
JEWEL_UP = (DIP[0] + 32 + 165 + 0x31 + 5, DIP[1] + 50 + 125 + 4 + 4)
JEWEL_CANCEL = (DIP[0] + 32 + 231 + 27, DIP[1] + 50 + 226 + 12)


def dip_actions(state):
    def f():
        d = load_slot1(state)
        P = park(REALM_PARK)
        sw = dip_switch(0)
        return dict(scenarios=['menu'], saves=d, state=f'oracle/{state}@X', lines=[
            *LOAD, P, *settle('realm', 1.0),
            f'click {DIPLO[0]} {DIPLO[1]}', 'sleep 1', P, *settle('dip', 1.0),
            f'click {sw[0]} {sw[1]}', 'sleep 0.5', P, *settle('dip-sel', 1.0),
            f'click {DIP_WAR[0]} {DIP_WAR[1]}', 'sleep 0.5', P, *settle('dip-sure', 1.0),
            f'click {SURE_NO[0]} {SURE_NO[1]}', 'sleep 0.5', P, *settle('dip-sure-no', 1.0),
            f'click {DIP_ALLY[0]} {DIP_ALLY[1]}', 'sleep 0.5', P, *settle('dip-jewel', 1.0),
            *[l for _ in range(3) for l in (f'click {JEWEL_UP[0]} {JEWEL_UP[1]}', 'sleep 0.3')], P, *settle('dip-jewel-3', 1.0),
            f'click {JEWEL_CANCEL[0]} {JEWEL_CANCEL[1]}', 'sleep 0.5', P, *settle('dip-jewel-cancel', 1.0),
            f'click {sw[0]} {sw[1]}', 'sleep 0.5', P, *settle('dip-unsel', 1.0),
            f'click {DIPLO_CLOSE[0]} {DIPLO_CLOSE[1]}', 'sleep 1', P, *settle('dip-closed', 0.8),
            # время: пустить (Pause), открыть и закрыть Diplomacy — идёт ли дата дальше (timeUnlock в коде нет 📖)
            f'click {PAUSE[0]} {PAUSE[1]}', 'sleep 0.5', P, *settle('run-0', 0.3), *settle('run-2', 2.0),
            'key d', 'sleep 0.5', f'click {DIPLO_CLOSE[0]} {DIPLO_CLOSE[1]}', 'sleep 0.3', P, *settle('after-dip-0', 0.3),
            *settle('after-dip-3', 3.0),
        ])
    f.__doc__ = f'Diplomacy из oracle/{state}@X: выбор Axocopan, Declare War → SureBox (No), Offer Alliance → JewelBox (▲×3, Cancel); время после Diplomacy.'
    return f


def realm_console(cmd):
    """Консоль разработчика в Realm (команды cRealmShell: tribe, owner, jewel, date…; обход этапа 0)."""
    return ['console', 'wait_log "Console: Show console for editing" 5', 'sleep 0.3', f'type {cmd}', 'sleep 0.2', 'key Return', 'sleep 0.5', *ALTC]


SURE_YES = (DIP[0] + 105 + 72 + 27, DIP[1] + 120 + 78 + 12)
ANSWER_OK = (DIP[0] + 32 + 181 + 27, DIP[1] + 50 + 225 + 12)   # cDipTextBox (32, 50): OK (181, 225)
SAVE_SLOT2 = (400, SLOT_Y[2])


def dip_war(state):
    """Отношение меняется в самой игре: Declare War → Yes (без согласия, cTribe::DeclareWar) — ответ cDipTextBox, строка
    «Wary», кнопка Request Peace → JewelBox; сохранение (save02.tsg — состояние с войной для порта). Затем время после Info и
    консолью tribe 5 (отряд на карте — его) — проба торговли (Transportation Panel)."""
    def f():
        d = load_slot1(state)
        P = park(REALM_PARK)
        sw = dip_switch(0)
        return dict(scenarios=['menu'], saves=d, state=f'oracle/{state}@X → Declare War Axocopan (save/save02.tsg)', lines=[
            *LOAD, P, *settle('realm', 1.0),
            f'click {DIPLO[0]} {DIPLO[1]}', 'sleep 1', f'click {sw[0]} {sw[1]}', 'sleep 0.5',
            f'click {DIP_WAR[0]} {DIP_WAR[1]}', 'sleep 0.5', f'click {SURE_YES[0]} {SURE_YES[1]}', 'sleep 0.5', P, *settle('dip-answer', 1.0),
            f'click {ANSWER_OK[0]} {ANSWER_OK[1]}', 'sleep 0.5', P, *settle('dip-war', 1.0),
            f'click {DIP_ALLY[0]} {DIP_ALLY[1]}', 'sleep 0.5', P, *settle('dip-peace', 1.0),
            f'click {JEWEL_CANCEL[0]} {JEWEL_CANCEL[1]}', 'sleep 0.5',
            f'click {DIPLO_CLOSE[0]} {DIPLO_CLOSE[1]}', 'sleep 1',
            f'click {DIPLO[0]} {DIPLO[1]}', 'sleep 1', P, *settle('dip-war-reopen', 1.0),
            f'click {DIPLO_CLOSE[0]} {DIPLO_CLOSE[1]}', 'sleep 1',
            # сохранить (слот 2, имя по умолчанию)
            f'click {SAVE[0]} {SAVE[1]}', 'wait_log "^Saving Game" 5', 'sleep 1', f'click {SAVE_SLOT2[0]} {SAVE_SLOT2[1]}', 'sleep 1',
            f'click {NAME_OK[0]} {NAME_OK[1]}', 'wait_log "^save: save/save02.tsg" 30', 'wait_log "^Saving OK" 30', 'sleep 1', P,
            # время после Province Info (timeUnlock в построителе нет 📖)
            f'click {PAUSE[0]} {PAUSE[1]}', 'sleep 0.5', P, *settle('run-0', 0.3), *settle('run-2', 2.0),
            f'click {INFO[0]} {INFO[1]}', 'sleep 0.5', f'click {OWN[0]} {OWN[1]}', 'sleep 1.0',
            f'click {INFO_OK[0]} {INFO_OK[1]}', 'sleep 0.3', P, *settle('after-info-0', 0.3), *settle('after-info-3', 3.0),
            # игрок — Teotitlan (5): отряд на карте — его (торговля); Diplomacy не открываем (игрок 1…5 — Fatal «It's me»)
            *realm_console('tribe 5'), P, *settle('tribe5', 1.0),
            f'move {UNIT[0]} {UNIT[1]}', *settle('unit-hover', 1.0),
            f'click {UNIT[0]} {UNIT[1]}', 'sleep 0.5', P, *settle('unit-click1', 1.0),
            f'click {UNIT[0]} {UNIT[1]}', 'sleep 0.5', P, *settle('unit-click2', 1.5),
            f'move {UNIT[0]} {UNIT[1]}', 'sleep 0.3', f'click {UNIT[0]} {UNIT[1]}', 'sleep 0.5', P, *settle('unit-click3', 1.5),
        ])
    f.__doc__ = f'Diplomacy из oracle/{state}@X: Declare War → ответ, Wary, Request Peace; сохранение; время после Info; tribe 5 — отряд (торговля?).'
    return f


def trade_tribe5(state, unit):
    """Второе состояние Transportation Panel (кусок В): сохранение каталога, консоль tribe 5 (отряд на карте — игрока),
    два клика по отряду. Realm после Load на паузе — состояние окна = X.tsg каталога."""
    def f():
        d = load_slot1(state)
        P = park(REALM_PARK)
        return dict(scenarios=['menu'], saves=d, state=f'oracle/{state}@X', lines=[
            *LOAD, P, *settle('realm', 1.0),
            *realm_console('tribe 5'), P, *settle('tribe5', 1.0),
            f'move {unit[0]} {unit[1]}', *settle('unit-hover', 1.0),
            f'click {unit[0]} {unit[1]}', 'sleep 0.5', P, *settle('unit-click1', 1.0),
            f'click {unit[0]} {unit[1]}', 'sleep 0.5', P, *settle('unit-click2', 1.5),
        ])
    f.__doc__ = f'Transportation Panel из oracle/{state}@X: tribe 5, два клика по отряду {unit}.'
    return f


SETS['trade-s5-days'] = trade_tribe5('s5-days', (243, 110))   # отряд s5-days: поля (243, 87) + начало карты (0, 23)
SETS['dip-s3-built'] = dip_actions('s3-built')
SETS['dipwar-s3-built'] = dip_war('s3-built')

# ---------------------------------------------------------------- прогон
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


def shots_of(lines):
    return [l.split()[1] for l in lines if l.startswith('shot ')]


def shoot(name, tag):
    spec = SETS[name]()
    rid = f'{PREFIX}-{name}-{tag}'
    d = oracle_run(rid, spec['lines'], spec.get('scenarios', ()), spec.get('saves'))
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
    missing = [s for s in shots_of(spec['lines']) if s not in got]
    if missing:
        raise SystemExit(f'набор {name}: нет кадров {missing} в {d}')
    # сохранения, сделанные в прогоне (не те, что положили на вход), и .gamesettings
    saves_in = {p.name for p in Path(spec['saves']).glob('*.tsg')} if spec.get('saves') else set()
    made = []
    for s in sorted((d / 'save').glob('*.tsg')) if (d / 'save').exists() else []:
        if s.name in saves_in:
            continue
        (dst / 'save').mkdir(exist_ok=True)
        shutil.copyfile(s, dst / 'save' / s.name)
        made.append(s.name)
    if (d / '.gamesettings').exists():
        shutil.copyfile(d / '.gamesettings', dst / 'gamesettings')
    (dst / 'state.txt').write_text(
        f'{spec.get("state", "")}\n'
        'Realm после Load стоит на паузе: панели показывают ровно это состояние каталога порта '
        '(work/5-core/saves/<s>/X.tsg = states/oracle/<s>). '
        + (f'Сохранения прогона (тот же момент, что последние кадры): save/{", save/".join(made)}.' if made else '') + '\n')
    (dst / 'run.json').write_text(json.dumps({'run': str(d.relative_to(MAIN)), 'scenarios': spec.get('scenarios', []),
                                              'state': spec.get('state'), 'lines': spec['lines'], 'frames': got,
                                              'saves_made': made}, ensure_ascii=False, indent=1) + '\n')
    log(f'{name}: {len(got)} кадров, сохранений {len(made)} → {dst}')


def manifest():
    rows = []
    for p in sorted(FRAMES.rglob('*')):
        if p.relative_to(FRAMES).parts[0] not in SETS:   # наборы соседа (frames_province.py) — в его манифесте
            continue
        if p.is_file() and (p.suffix in ('.png', '.tsg') or p.name == 'gamesettings'):
            rows.append(f'{hashlib.sha256(p.read_bytes()).hexdigest()}  {p.relative_to(MAIN / "work")}')
    MANIFEST.parent.mkdir(parents=True, exist_ok=True)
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
