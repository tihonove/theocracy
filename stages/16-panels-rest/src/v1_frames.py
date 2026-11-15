#!/usr/bin/env python3
"""Кадры эталона куска В1 этапа 16 (хвосты ввода провинции): замок работы окна наместника, окно «понизить» (одного и
группы), Storage Limit из Province Info провинции, «оставить только касту» и ползунок блока значков, режим patrol и его
указатель, указатели no / spellcast (второе состояние), lens, attack; панель верховного жреца, груз ламы (погонщик и одна
лама cVOLamaPanel2), строй ≠ 0; окно выхода меню с фокусом на Yes.

  python3 -I stages/16-panels-rest/src/v1_frames.py list
  python3 -I stages/16-panels-rest/src/v1_frames.py shoot [набор…]   # эталон под блокировкой этапа 0 (out/run берёт её сам)
  python3 -I stages/16-panels-rest/src/v1_frames.py manifest         # → out/manifest-frames-v1.sha256

Наборы:
  v1-new  — новая партия Prophecy, провинция 25 (ближний вид при входе, камера не трогается): консолью люди в точках a5 этапа
            14 (stages/14-panels/src/frames_province.py, A5_NEW — проверены там), затем сцены (см. lines_new); в конце Escape →
            Realm → сохранение → after.tsg.
  v1-hp   — after.tsg набора v1-new, исправленный кодом порта (верховный жрец, груз лам) — вход тестом:
            cd port && THEO_WRITE_V1=1 npx vitest run tests/panels-v1-frames.test.ts -t 'сохранение v1-hp'
            → work/16-panels-rest/v1/in/v1-hp.tsg; Load → провинция 25 (вид и камера — из сохранения) → сцены.
  v1-menu — главное меню: Exit → курсор на Yes (фокус).
Грабли (Д-39/Д-40 этапов 6, 14): паузы 0.2 с между клавишами; сбой управления — повтор прогона (до 3 раз); кадры провинции
недетерминированы — сверяются статичные области (окна, панели, спрайт указателя).
"""
import argparse, hashlib, json, shutil, subprocess, sys, time
from pathlib import Path

HERE = Path(__file__).resolve().parent
REPO = HERE.parents[2]
MAIN = Path.home() / 'workspace/theocracy'
ORACLE = REPO / 'stages/0-oracle/out'
WORK = MAIN / 'work/16-panels-rest/v1'
FRAMES = WORK / 'frames'
RUNS = MAIN / 'work/0-oracle/runs'
STOP = MAIN / 'sprints/STOP'
MANIFEST = REPO / 'stages/16-panels-rest/out/manifest-frames-v1.sha256'
CONTROL = ('wait_log', 'wait_frame', 'Shell Changed', 'Shell Restored', 'Hide console', 'Show console', 'timeout')

OK = (464, 537)                 # Ok заставки (cVOMissionInfo)
PROV_RCLICK = (421, 352)        # провинция 25 на карте Realm
PARK = (700, 590)               # курсор на нижней полосе
FAR = (183, 13)                 # кнопка w2 «дальний»
W1 = (150, 13)                  # кнопка w1 «ближний» (в дальнем виде — режим выбора точки, указатель lens)
INFO_OK = (0x2a1 + 30, 2 + 10)  # OK Province Info
GOV_BTN = (70, 262)             # кнопка наместника Province Info (как a5 этапа 14)
LIMIT = (0x1de + 41, 2 + 12)    # Limit Province Info (prizebutton.raw 83×25 в (0x1de, 2))
STO_UP0 = (245 + 0xab + 0x31 + 4, 119 + 99 + 4)   # ▲ строки 0 Storage Limit (окно в (245, 119))
STO_OK = (245 + 0x89 + 30, 119 + 0x14b + 10)      # Ok Storage Limit
GROUP_BTN = (720, 446)          # GROUP/UNGROUP (этап 14)
ICON0 = (677, 235)              # первый значок каст cVOManBar (этап 14)
DEMOTE = (640 + 0x67 + 16, 30 + 0x89 + 0x85 + 6 + 12)   # demote0.raw 32×24 (cVOMotePanel (0, 0x85) + (0x67, 6))
PATROL = (640 + 8 + 0x50 + 20, 30 + 0x89 + 0x172 + 14)  # patrol0.raw 40×29 (FUN_080c6dc0 (8, 0x172) + (0x50, 0))
FORM2 = (640 + 0x52 + 15, 30 + 0x89 + 0xff + 0x45 + 15)  # 3gombk.raw 31×30 (FUN_080de8d0 (0, 0xff) + (0x52, 0x45))
SPELL = lambda i: (640 + [0xc, 0x3b, 0x6a][i >> 1] + 22, 30 + 0x89 + 0x104 + [10, 0x34][i & 1] + 19)  # кнопки 44×39
CONFIRM_NO = (267 + 0x8b + 30, 242 + 0x4e + 10)          # No cConfirmVO (окно 266×116 по центру)
MENU_YES = (267 + 0x48 + 30, 242 + 0x4e + 10)            # Yes окна выхода меню
SLIDER = lambda k: (0x1e + 50, 0x11b + k * 0x1d + 6)     # дорожка ползунка работы k (окно работ (0x1e, 0x11b), шаг 0x1d)
ENEMY = (400, 420)

# точки людей — A5_NEW этапа 14 (кроме lama: свободная трава у (150, 440) на кадре a5-new/items)
P = dict(group=(470, 420), five=(580, 470), priest=(340, 490), driver=(560, 110), gov=(220, 470), lama=(150, 440))
RECT = dict(group=(-70, -75, 60, 30), five=(-55, -55, 45, 25), priest=(-40, -50, 50, 30), driver=(-50, -50, 50, 50),
            gov=(-40, -50, 50, 30), lama=(-40, -50, 50, 30))


def log(*a):
    print(*a, flush=True)


def stop_check():
    if STOP.exists():
        txt = STOP.read_text().strip()
        if not txt or '16-panels' in txt:
            sys.exit('STOP: стоп-файл, выходим')


def keys(*names):
    out = []
    for n in names:
        out += [f'key {n}', 'sleep 0.2']
    return out


def settle(name, sec=1.0):
    return [f'move {PARK[0]} {PARK[1]}', f'sleep {sec}', f'shot {name}']


def hover(x, y, name, sec=0.8):
    return [f'move {x} {y}', f'sleep {sec}', f'shot {name}']


def click(x, y, sec=0.5):
    return [f'move {x} {y}', 'sleep 0.3', f'click {x} {y}', f'sleep {sec}']


def rclick(x, y, sec=0.5):
    return [f'move {x} {y}', 'sleep 0.3', f'rclick {x} {y}', f'sleep {sec}']


ALTC = ['sleep 0.2', 'keydown Alt_L', 'sleep 0.2', 'key c', 'sleep 0.2', 'keyup Alt_L', 'wait_log "Hide console" 5', 'sleep 0.8']


def con(at, *cmds):
    out = [f'move {at[0]} {at[1]}', 'sleep 0.3', 'console', 'wait_log "Console: Show console for editing" 5', 'sleep 0.3']
    for c in cmds:
        out += [f'type {c}', 'sleep 0.2', 'key Return', 'wait_log "m[ae]n created|No man created|console\\|" 5', 'sleep 0.3']
    return out + ALTC


def rect(name):
    (x, y), (a, b, c, d) = P[name], RECT[name]
    x0, y0, x1, y1 = x + a, y + b, x + c, y + d
    return [f'move {x0} {y0}', 'sleep 0.3', 'down', 'sleep 0.2', f'move {(x0 + x1) // 2} {(y0 + y1) // 2}', 'sleep 0.2',
            f'move {x1} {y1}', 'sleep 0.3', 'up', 'sleep 0.4']


def save_lines():
    return ['key Escape', 'wait_log "Shell Restored to Realm Shell" 10', 'sleep 2',
            'click 120 13', 'wait_log "^Saving Game" 5', 'sleep 1', 'click 400 156', 'sleep 1', 'click 364 330',
            'wait_log "^save: save/save00.tsg" 30', 'wait_log "^Saving OK" 30', 'sleep 1']


def lines_new():
    """Новая партия: люди консолью (все консоли — до сцен: консоль модальна и снимает помеченный ползунок блока значков),
    затем сцены по порядку; сохранение в конце."""
    L = [f'click {OK[0]} {OK[1]}', 'wait_log "Shell Changed to Province Shell" 30', 'sleep 1.5', *keys('space'), *settle('enter')]
    L += con(P['group'], 'man commander 0 1', 'man archer 0 2', 'man swordsman 0 2')
    L += con(P['five'], *(f'man {m} 0 1' for m in ('archer', 'spearman', 'farmer', 'slave', 'builder')))
    L += con(P['priest'], 'man moonpriest 0 1')
    L += con(P['driver'], 'man lamadriver 0 1', 'man lama 0 2')
    L += con(P['lama'], 'man lama 0 1')
    L += con(P['gov'], 'man governor 0 1')
    # пять каст (ползунок подключён) → правый щелчок по портрету первой касты (копейщик): «оставить только касту» — один
    L += rect('five') + settle('grp5') + rclick(*ICON0, 0.6) + settle('only-caste')
    # понизить одного: окно BLDTEXT_DemoteConfirm → No
    L += click(*DEMOTE, 0.8) + settle('demote-win') + click(*CONFIRM_NO, 0.8) + settle('demote-no')
    # группа Comm1 + лучники + мечники (3 касты): ползунок после одиночки; понизить группы: BLDTEXT_DemoteConfirm2 → No
    L += rect('group') + settle('ms-a') + click(*DEMOTE, 0.8) + settle('demote2-win') + click(*CONFIRM_NO, 0.8) + settle('demote2-no')
    # GROUP → один ведущий: строй 2 (переключатель 3gombk)
    L += click(*GROUP_BTN, 1.0) + settle('lead-sq') + click(*FORM2, 1.0) + settle('form-2')
    # погонщик + 2 ламы (2 касты) после одиночки → GROUP (погонщик один, груз 0)
    L += rect('driver') + settle('ms-b') + click(*GROUP_BTN, 1.0) + settle('driver')
    # одна лама (cVOLamaPanel2, груз 0)
    L += rect('lama') + settle('lama1')
    # Province Info: наместник → замки ползунков → Limit → Storage Limit → ▲ ×2 → Ok → OK
    L += rect('gov') + keys('i') + settle('info', 1.5) + click(*GOV_BTN, 1.0) + settle('gov-on')
    L += rclick(*SLIDER(0), 0.6) + settle('lock-0') + rclick(*SLIDER(1), 0.6) + settle('lock-1')
    L += rclick(*SLIDER(2), 0.6) + settle('lock-2') + rclick(*SLIDER(3), 0.6) + settle('lock-auto')
    L += rclick(*SLIDER(3), 0.6) + settle('lock-undo')
    # взятый левой бегунок запертого ползунка 0 — не тянется (cVOLittleDragBox::Process: +0x9c)
    L += [f'move {0x1e + 6} {SLIDER(0)[1]}', 'sleep 0.3', 'down', 'sleep 0.2', f'move {0x1e + 40} {SLIDER(0)[1]}', 'sleep 0.3', 'up', 'sleep 0.5']
    L += settle('lock-drag')
    L += click(*LIMIT, 1.0) + settle('limit') + click(*STO_UP0, 0.4) + click(*STO_UP0, 0.4) + settle('limit-up')
    L += click(*STO_OK, 1.0) + settle('limit-ok') + click(*INFO_OK, 1.5) + settle('info-closed')
    # после модального Province Info: группа погонщика (2 касты) и пять каст (> 3 — ползунок снова)
    L += rect('driver') + settle('ms-c') + rect('five') + settle('ms-d')
    # жрец: кнопка 2 (Moon3 White Wind — тип цели 4: spellcast над землёй)
    L += rect('priest') + settle('priest') + click(*SPELL(2), 0.6) + settle('priest-spell2')
    L += hover(400, 360, 'cur-spell') + hover(200, 300, 'cur-spell2')
    # patrol: копейщик (пять каст → только копейщик) → кнопка patrol → указатель patrol; правая — приказ; указатель тот же
    L += rect('five') + rclick(*ICON0, 0.6) + click(*PATROL, 0.6) + settle('patrol-btn')
    L += hover(400, 360, 'cur-patrol') + hover(250, 300, 'cur-patrol2') + rclick(250, 300, 0.6) + hover(300, 350, 'cur-patrol3')
    L += click(300, 350, 0.6) + hover(320, 360, 'cur-after-patrol')   # левая — режим снят (mouseState 0)
    # no — выбран лучник (пять каст → только лучник), непроходимая клетка (60, 50) (этап 14)
    L += rect('five') + rclick(*ICON0, 0.6) + hover(60, 50, 'cur-no2')
    return L + save_lines()


def lines_hp():
    """after.tsg набора v1-new с правкой порта: жрец 311 — верховный (isHighPriest), груз у трёх лам. Точки щелчков людей —
    in/v1-hp-targets.json (считает порт тем же тестом, попадание проверено: щелчок выделяет ровно этого человека)."""
    t = json.loads((WORK / 'in/v1-hp-targets.json').read_text())
    sel = lambda k: click(t[k]['x'], t[k]['y'], 0.6)
    L = ['click 43 291', 'wait_log "^Load Game" 5', 'sleep 1.5', 'click 400 156', 'wait_log "^load: save/save00.tsg" 10',
         'wait_log "^Loading OK" 20', 'wait_log "Shell Changed to Realm Shell" 10', 'sleep 2',
         f'rclick {PROV_RCLICK[0]} {PROV_RCLICK[1]}', 'wait_log "Shell Changed to Province Shell" 30', *settle('enter', 1.5)]
    L += sel('priest') + settle('hp') + click(*SPELL(5), 0.6) + settle('hp-spell5') + hover(400, 360, 'cur-hp-spell')
    L += click(*SPELL(2), 0.6) + hover(250, 300, 'cur-hp-spell2')
    L += sel('driver') + settle('drv-cargo') + sel('lama') + settle('lama-cargo') + sel('comm') + settle('form-saved')
    # attack: выбран ведущий Comm1, чужие — консолью у ENEMY
    L += con(ENEMY, 'man spearman 1 3') + sel('comm') + hover(ENEMY[0], ENEMY[1], 'cur-attack2', 0.6)
    # lens: дальний вид → w1 (выбор точки)
    L += click(*FAR, 1.0) + click(*W1, 0.5) + hover(250, 350, 'cur-lens2') + hover(500, 250, 'cur-lens3')
    return L


def lines_cur():
    """Досъёмка указателей с входа v1-hp: attack — выбран ведущий Comm1, 20 чужих копейщиков консолью у ENEMY (на кадре
    v1-hp/cur-attack2 трёх под курсором не оказалось); затем lens (дальний вид → w1, выбор точки)."""
    t = json.loads((WORK / 'in/v1-hp-targets.json').read_text())
    L = ['click 43 291', 'wait_log "^Load Game" 5', 'sleep 1.5', 'click 400 156', 'wait_log "^load: save/save00.tsg" 10',
         'wait_log "^Loading OK" 20', 'wait_log "Shell Changed to Realm Shell" 10', 'sleep 2',
         f'rclick {PROV_RCLICK[0]} {PROV_RCLICK[1]}', 'wait_log "Shell Changed to Province Shell" 30', *settle('enter', 1.5)]
    # attack — до смены вида: ведущий Comm1 (точка порта), 20 чужих копейщиков у ENEMY
    L += con(ENEMY, 'man spearman 1 20') + click(t['comm']['x'], t['comm']['y'], 0.3) + hover(ENEMY[0], ENEMY[1], 'cur-attack2', 0.4)
    L += hover(ENEMY[0] - 30, ENEMY[1] + 10, 'cur-attack3', 0.4)
    # lens: дальний вид → w1 (выбор точки)
    L += [f'click {FAR[0]} {FAR[1]}', 'sleep 1.0', *settle('far', 0.5), 'click 150 13', 'sleep 0.5', 'move 250 350', 'sleep 0.8', 'shot cur-lens2',
          'move 500 250', 'sleep 0.8', 'shot cur-lens3']
    return L


def lines_menu():
    return ['move 40 560', 'sleep 0.3', 'click 40 560', 'sleep 0.8', *hover(*MENU_YES, 'menu-exit-yes', 1.0), 'move 760 560', 'sleep 0.8', 'shot menu-exit-2']


SETS = {
    'v1-new': dict(scen=['menu', 'prophecy'], save=None, lines=lines_new, after=True),
    'v1-hp': dict(scen=['menu'], save=lambda: WORK / 'in/v1-hp.tsg', lines=lines_hp, after=False),
    'v1-cur': dict(scen=['menu'], save=lambda: WORK / 'in/v1-hp.tsg', lines=lines_cur, after=False),
    'v1-menu': dict(scen=['menu'], save=None, lines=lines_menu, after=False),
}


def oracle_run(rid, scen, lines, saves, tries=3, timeout=1500):
    for t in range(tries):
        stop_check()
        rid_t = rid if t == 0 else f'{rid}-r{t}'
        sc = WORK / 'scen' / f'{rid_t}.txt'
        sc.parent.mkdir(parents=True, exist_ok=True)
        sc.write_text('\n'.join(lines) + '\n')
        cmd = [str(ORACLE / 'run'), *scen, str(sc), '--id', rid_t, '--mute', '--timeout', str(timeout)]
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
    spec = SETS[name]
    saves = None
    if spec['save']:
        src = spec['save']()
        if not src.exists():
            raise SystemExit(f'нет входа {src}')
        saves = WORK / 'in' / name
        saves.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(src, saves / 'save00.tsg')
    lines = spec['lines']()
    run = oracle_run(f's16v1-{name}-{tag}', spec['scen'], lines, saves)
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
    if spec['after']:
        shutil.copyfile(run / 'save/save00.tsg', dst / 'after.tsg')
    want = [l.split()[1] for l in lines if l.startswith('shot ')]
    missing = [s for s in want if s not in got]
    if missing:
        raise SystemExit(f'набор {name}: нет кадров {missing} в {run}')
    for f in ('game.log',):
        if (run / f).exists():
            shutil.copyfile(run / f, dst / f)
    (dst / 'run.json').write_text(json.dumps({'run': str(run.relative_to(MAIN)), 'scen': spec['scen'], 'lines': lines,
                                              'frames': got}, ensure_ascii=False, indent=1) + '\n')
    log(f'{name}: {len(got)} кадров → {dst}')


def manifest():
    rows = []
    for p in sorted(list(FRAMES.glob('*/*')) + list((WORK / 'in').glob('*.tsg'))):
        if p.suffix in ('.png', '.tsg', '.json', '.log'):
            rows.append(f'{hashlib.sha256(p.read_bytes()).hexdigest()}  {p.relative_to(MAIN / "work")}')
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
            log(f'{k}: {v["scen"]} {v["save"]() if v["save"] else ""}')
        return
    if a.task == 'shoot':
        for n in a.names or ['v1-new', 'v1-menu']:
            shoot(n, a.tag)
    manifest()


if __name__ == '__main__':
    main()
