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

# ---------------------------------------------------------------- кусок А5: люди из консоли, наместник
# Консоль разработчика (обход этапа 0): man <имя касты> <племя> <число> — люди у курсора; mitem <тип> — предмет на земле.
ALTC = ['sleep 0.2', 'keydown Alt_L', 'sleep 0.2', 'key c', 'sleep 0.2', 'keyup Alt_L', 'wait_log "Hide console" 5', 'sleep 0.8']
GROUP_BTN = (720, 446)          # GROUP/UNGROUP группы: cVOTextedButton (0xd, 0x109) в (0, 0x89) панели людей (640, 30)
ICON0 = (677, 235)              # первый значок каст cVOManBar (0xf + 0x16, 2 + 0x29 + 0x18) в (0, 0x89) панели людей; шаг 0x2c


def con(*cmds):
    out = ['console', 'wait_log "Console: Show console for editing" 5', 'sleep 0.3']
    for c in cmds:
        out += [f'type {c}', 'sleep 0.2', 'key Return', 'wait_log "m[ae]n created|No man created|console\\|" 5', 'sleep 0.3']
    return out + ALTC


def rect(x0, y0, x1, y1):
    return [f'move {x0} {y0}', 'sleep 0.3', 'down', 'sleep 0.2', f'move {(x0 + x1) // 2} {(y0 + y1) // 2}', 'sleep 0.2',
            f'move {x1} {y1}', 'sleep 0.3', 'up', 'sleep 0.3']


def click(x, y, sec=0.5):
    return [f'move {x} {y}', 'sleep 0.3', f'click {x} {y}', f'sleep {sec}']


def a5_lines(sp, priest):
    """Сцены куска А5 в точках sp (пустые места ближнего вида): группа Comm1 + 2 лучника + 2 мечника (grp3) → GROUP
    (lead-sq: один ведущий — строй и UNGROUP) → член отряда (member) → рамка вокруг отряда и двух новых каст (grp-sq);
    пять каст (grp5: ползунок cVOManBar); жрец (priest); погонщик + 2 ламы (drv-grp) → GROUP (driver); одиночный Comm1
    с двумя предметами (items); наместник → Province Info (gov-info) → кнопка наместника (gov-on) → OK; сохранение."""
    g, f5, pr, dr, cm, gv = sp['group'], sp['five'], sp['priest'], sp['driver'], sp['comm'], sp['gov']
    L = [f'move {g[0]} {g[1]}', 'sleep 0.3', *con('man commander 0 1', 'man archer 0 2', 'man swordsman 0 2'),
         *rect(g[0] - 70, g[1] - 75, g[0] + 60, g[1] + 30), *settle('grp3'),
         *click(*GROUP_BTN, 1.0), *settle('lead-sq'),
         f'move {g[0]} {g[1] + 40}', 'sleep 0.3', *con('man spearman 0 1', 'man farmer 0 1'),
         *rect(g[0] - 90, g[1] - 80, g[0] + 70, g[1] + 90), *settle('grp-sq'),
         f'move {f5[0]} {f5[1]}', 'sleep 0.3', *con(*(f'man {m} 0 1' for m in ('archer', 'spearman', 'farmer', 'slave', 'builder'))),
         *rect(f5[0] - 55, f5[1] - 55, f5[0] + 45, f5[1] + 25), *settle('grp5'),
         f'move {pr[0]} {pr[1]}', 'sleep 0.3', *con(f'man {priest} 0 1'), *rect(pr[0] - 40, pr[1] - 50, pr[0] + 50, pr[1] + 30), *settle('priest'),
         f'move {dr[0]} {dr[1]}', 'sleep 0.3', *con('man lamadriver 0 1', 'man lama 0 2'), *rect(dr[0] - 50, dr[1] - 50, dr[0] + 50, dr[1] + 50),
         *settle('drv-grp'), *click(*GROUP_BTN, 1.0), *settle('driver'),
         f'move {cm[0]} {cm[1]}', 'sleep 0.3', *con('man commander 0 1'), *rect(cm[0] - 40, cm[1] - 45, cm[0] + 40, cm[1] + 35),
         f'move {cm[0] + 30} {cm[1] + 30}', 'sleep 0.3', *con('mitem 1'), f'move {cm[0] - 30} {cm[1] + 30}', 'sleep 0.3', *con('mitem 14'),
         *settle('items-ground', 0.5)]
    return L


def a5_items(cm):
    """Подобрать два предмета правым щелчком (предмет ложится со сдвигом от курсора: (−38, −39) и (−10, −19) — по кадру
    items-ground живого сеанса новой партии) и снять панель."""
    it = ((cm[0] + 30 - 38, cm[1] + 30 - 39), (cm[0] - 30 - 10, cm[1] + 30 - 19))
    return [f'move {it[0][0]} {it[0][1]}', 'sleep 0.3', f'rclick {it[0][0]} {it[0][1]}', 'sleep 4',
            f'move {it[1][0]} {it[1][1]}', 'sleep 0.3', f'rclick {it[1][0]} {it[1][1]}', 'sleep 4', *settle('items')]


def a5_gov(gv):
    return [f'move {gv[0]} {gv[1]}', 'sleep 0.3', *con('man governor 0 1'), *keys('i'), *settle('gov-info', 1.5),
            *click(70, 262, 1.0), *settle('gov-on', 1.0), *click(*INFO_OK, 1.5),
            *click(95, 13), 'wait_log "Realm" 10', 'sleep 2', *click(120, 13), 'wait_log "^Saving Game" 5', 'sleep 1',
            'click 400 156', 'sleep 1', 'click 364 330', 'wait_log "^Saving OK" 30', 'sleep 1']


A5_NEW = dict(group=(470, 420), five=(580, 470), priest=(340, 490), driver=(560, 110), comm=(330, 130), gov=(220, 470))
A5_S6 = dict(group=(100, 300), five=(585, 370), priest=(60, 400), driver=(150, 390), comm=(200, 95), gov=(60, 480))


def set_a5_new():
    """А5, новая партия: люди из консоли (группы, GROUP, ползунок, жрец, погонщик, предметы), наместник, сохранение."""
    base = set_new()
    lines = base['lines'][:4] + keys('space') + a5_lines(A5_NEW, 'moonpriest') + a5_items(A5_NEW['comm']) + a5_gov(A5_NEW['gov'])
    return dict(scenarios=base['scenarios'], lines=lines)


def set_a5_s6():
    """А5, oracle/s6-year@X: рамка men набора panels-s6-year и щелчки по значкам каст (кто выделен), затем сцены А5."""
    base = from_save('s6-year')()
    t = targets()['panels-s6-year']
    gx0, gy0, gx1, gy1 = t['group']['x0'], t['group']['y0'], t['group']['x1'], t['group']['y1']
    probe = []
    for i, name in enumerate(('only-archer', 'only-comm', 'only-sword')):
        probe += [f'move {gx0} {gy0}', 'sleep 0.3', 'down', 'sleep 0.2', f'move {(gx0 + gx1) // 2} {(gy0 + gy1) // 2}', 'sleep 0.2',
                  f'move {gx1} {gy1}', 'sleep 0.3', 'up', 'sleep 0.3', *settle(f'men-{i}'), *click(ICON0[0] + 0x2c * i, ICON0[1]), *settle(name)]
    head = base['lines'][:base['lines'].index('shot near') + 1]
    lines = head + probe + a5_lines(A5_S6, 'starpriest') + a5_items(A5_S6['comm']) + a5_gov(A5_S6['gov'])
    return dict(scenarios=base['scenarios'], saves=base['saves'], lines=lines)


SETS.update({'a5-new': set_a5_new, 'a5-s6-year': set_a5_s6})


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
    if (d / 'save' / 'save00.tsg').exists() and name.startswith('a5-'):  # сохранение в конце сцен А5 — состояние для порта
        shutil.copyfile(d / 'save' / 'save00.tsg', dst / 'save.tsg')
    for f in ('game.log',):
        if (d / f).exists():  # журнал: что открыл оригинал (Shell Changed, сообщения)
            shutil.copyfile(d / f, dst / f)
    (dst / 'run.json').write_text(json.dumps({'run': str(d.relative_to(MAIN)), 'scenarios': spec.get('scenarios', []),
                                              'lines': spec['lines'], 'frames': got}, ensure_ascii=False, indent=1) + '\n')
    log(f'{name}: {len(got)} кадров → {dst}')


def manifest():
    rows = []
    for p in sorted(q for n in SETS for pat in ('*.png', '*.tsg') for q in (FRAMES / n).glob(pat)):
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
