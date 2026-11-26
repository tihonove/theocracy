#!/usr/bin/env python3
"""Кадры эталона для сверенного этапом 24 только по коду (этап 31, кусок В, критерий 10).

  python3 -I stages/31-ui-tails-2/src/tails_frames.py shoot [набор…]   # эталон: каждый набор — под блокировкой этапа 0
  python3 -I stages/31-ui-tails-2/src/tails_frames.py manifest         # → out/manifest-tails.sha256
  python3 -I stages/31-ui-tails-2/src/tails_frames.py list

Наборы (сценарии out/run без живого сеанса; selap.txt подменяется только под блокировкой и восстанавливается):
  noxp      — подсказка Ceremony _NoXP (cVOBldPyramid::vslot6 0x80f0660): 9-magic/mana/start.tsg → провинция 25 → вид на High
              Moon Pyramid №714 (F2/F1 у (180, 500)) → консоль `man slave 0 6`, `man moonpriest 0 1` у (150, 500) → рамка →
              правый щелчок по пирамиде (все внутри; рецепт create a-pyr этапа 16) → щелчок по ней → курсор на Ceremony.
              Жрец опыта 0 < HIGHPRIEST_MINXP 1000 — кандидата нет. В том же сеансе (без перезагрузки — жрец назначен) кадры;
              затем Escape → Realm → сохранение (after.tsg — состояние кадров для порта).
  nojewel   — подсказка _NoJewel: то же с selap HIGHPRIEST_MINXP=0 (жрец опыта 0 — кандидат) и EGY_DB_FOPAP_ARA=1000
              (драгоценностей 450 < 1000; «%d» строки — цена).
  governor2 — warning_governor2 (Province_GovernorWarning 0x81d86d0, школа не звериная при Education Centre): сохранение
              14-panels a4-s6 с дворцом №477, улучшенным до Education Centre (правка сохранения портом:
              port/tests/tails-saves.test.ts, THEO_WRITE_SAVES=1 → work/31-ui-tails-2/saves/gov2.tsg) → провинция 25 → консоль
              `man governor 0 1` (как governor1 этапа 24) → подход к Barrack1 №475 (точки — код порта от входа, как Hut у governor1:
              zoom (293, 357), щелчок (322, 302)) → «+» рабов MIB (726, 273) (AssignMan) → кадры полосы.
Итог: work/31-ui-tails-2/tails/<набор>/{*.png, after.tsg, run.json, game.log}; манифест — out/manifest-tails.sha256.
"""
import argparse, hashlib, json, shutil, sys, time
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import oracle_session as osn  # noqa: E402

MAIN, REPO = osn.MAIN, osn.REPO
WORK = MAIN / 'work/31-ui-tails-2/tails'
MANIFEST = REPO / 'stages/31-ui-tails-2/out/manifest-tails.sha256'
log = osn.log

PARK = (320, 330)             # курсор на карте при кадре полосы (warn_frames.py этапа 24)
PARK_PANEL = (700, 590)       # курсор на нижней полосе (кадры панели, frames_special.py этапа 16)
NEAR, FAR = osn.NEAR, osn.FAR
VIEW_PYR = ['key F2', 'sleep 1', 'move 180 500', 'sleep 0.3', 'key F1', 'sleep 1']   # frames_special.py этапа 16
PYR = (400, 330)              # High Moon Pyramid №714 в ближнем виде после VIEW_PYR
CEREMONY = (708, 473)         # кнопка Ceremony (640 + 0x12, 30 + 0x1b1) + середина
BARRACK_ZOOM, BARRACK = (293, 357), (322, 302)   # Barrack1 №475 в a4-s6 от входа: zoomTo / bldPoint порта (tests/lib/bld-sets.ts)
MIB_PLUS_SLAVE = (726, 273)                      # «+» рабов cVOBldMIB казармы (mib-202: 0xc6 + 2·2, pg1) — регион порта
GOV_AT = [(400, 420), (250, 450)]                # точки консоли для наместника (warn_frames.py этапа 24)


def shot(name, wait=0.3, park=PARK):
    return [f'move {park[0]} {park[1]}', f'sleep {wait}', f'shot {name}']


def hover(x, y, name):
    return [f'move {x - 2} {y}', 'sleep 0.3', f'move {x} {y}', 'sleep 1.5', f'shot {name}']


def save_lines():
    return ['key Escape', 'wait_log "Shell Restored to Realm Shell" 10', 'sleep 2',
            'click 120 13', 'wait_log "^Saving Game" 5', 'sleep 1', f'click 400 {osn.SLOT_Y[1]}', 'sleep 1', 'click 364 330',
            'wait_log "^save: save/save01.tsg" 30', 'wait_log "^Saving OK" 30', 'sleep 1']


def lines_ceremony():
    out = VIEW_PYR + ['move 150 500', 'sleep 0.3'] + osn.con('man slave 0 6', 'man moonpriest 0 1')
    out += ['move 85 445', 'sleep 0.2', 'down', 'sleep 0.2', 'move 120 470', 'sleep 0.2', 'move 160 500', 'sleep 0.2',
            'move 195 520', 'sleep 0.2', 'up', 'sleep 0.5', f'move {PYR[0]} {PYR[1]}', 'sleep 0.3', f'rclick {PYR[0]} {PYR[1]}', 'sleep 15']
    out += shot('inside', 0.8, PARK_PANEL)
    out += osn.click(*PYR, 0.8) + shot('pyr', 0.8, PARK_PANEL)
    out += hover(*CEREMONY, 'hint') + ['sleep 1.5', 'shot hint2']
    return out + save_lines()


def lines_governor2(plus):
    def f():
        out = []
        for at in GOV_AT:
            out += osn.con('man governor 0 1', at=at)
        out += [f'click {FAR[0]} {FAR[1]}', 'sleep 0.6', f'click {NEAR[0]} {NEAR[1]}', 'sleep 0.5',
                f'move {BARRACK_ZOOM[0]} {BARRACK_ZOOM[1]}', 'sleep 0.3', f'click {BARRACK_ZOOM[0]} {BARRACK_ZOOM[1]}', 'sleep 1']
        out += osn.click(*BARRACK, 0.8) + shot('barrack', 0.8)
        for k, b in enumerate(plus):
            out += osn.click(*b, 0.2) + shot(f'gov2-{k}')
        out += ['sleep 2'] + shot(f'gov2-{len(plus)}')
        return out + save_lines()
    return f


SETS = {
    'noxp': dict(save=MAIN / 'work/9-magic/mana/start.tsg', lines=lines_ceremony, selap=None),
    'nojewel': dict(save=MAIN / 'work/9-magic/mana/start.tsg', lines=lines_ceremony,
                    selap={'HIGHPRIEST_MINXP': 0, 'EGY_DB_FOPAP_ARA': 1000}),
    # живой сеанс с метками памяти: кадр провинции (0x84ca135) перед каждым щелчком/клавишей/кадром и полоса до/после кадра —
    # строка governor2 длиннее окна («маятник» +0x84), сеанс порта идёт по тем же кадрам провинции (tests/warn-session.test.ts)
    'governor2': dict(save=MAIN / 'work/31-ui-tails-2/saves/gov2.tsg', lines=lines_governor2([MIB_PLUS_SLAVE]), selap=None, live=True),
}


def shoot_inner(name, tag):
    spec = SETS[name]
    src = spec['save']
    if not src.exists():
        raise SystemExit(f'нет сохранения {src}')
    saves = WORK / 'in' / name
    shutil.rmtree(saves, ignore_errors=True)
    saves.mkdir(parents=True)
    shutil.copyfile(src, saves / 'save00.tsg')
    lines = osn.load_lines() + shot('enter', 1.0) + spec['lines']()
    if spec.get('live'):
        return shoot_live(name, tag, spec, saves, lines)
    if spec['selap']:
        osn.selap_install(spec['selap'])
    try:
        run = osn.oracle_run(f's31t-{name}-{tag}', lines, saves, WORK)
    finally:
        if spec['selap']:
            osn.selap_restore()
    dst = WORK / name
    shutil.rmtree(dst, ignore_errors=True)
    dst.mkdir(parents=True)
    got = []
    for png in sorted(run.glob('*.png')):
        if png.name.startswith('wait_frame-') or png.name == 'error.png':
            continue
        shutil.copyfile(png, dst / png.name)
        got.append(png.stem)
    after = run / 'save' / 'save01.tsg'
    if after.exists():
        shutil.copyfile(after, dst / 'after.tsg')
    if (run / 'game.log').exists():
        shutil.copyfile(run / 'game.log', dst / 'game.log')
    (dst / 'run.json').write_text(json.dumps({'run': str(run.relative_to(MAIN)), 'save': str(src.relative_to(MAIN)),
                                              'selap': spec['selap'], 'lines': lines, 'frames': got},
                                             ensure_ascii=False, indent=1) + '\n')
    log(f'{name}: {len(got)} кадров → {dst}')


ACTIONS = ('move', 'click', 'rclick', 'down', 'up', 'key', 'shot')


def shoot_live(name, tag, spec, saves, lines):
    """Те же строки — живым сеансом по одной; перед действием (щелчок, клавиша, кадр) — метка памяти: кадр провинции pf (и
    полоса); у кадра — метки до и после снимка. run.json: lines, marks {номер строки: pf}, shots {кадр: {before, after}}."""
    dst = WORK / name
    shutil.rmtree(dst, ignore_errors=True)
    dst.mkdir(parents=True)
    s = osn.LiveSession(f's31t-{name}-{tag}', saves=saves, mem=True, idle=600, outdir=WORK)
    marks, states, shots, got, err = {}, {}, {}, [], None
    try:
        for i, l in enumerate(lines):
            osn.stop_check()
            op = l.split()[0]
            st = s.mem.state() if op in ACTIONS and s.mem.u32(osn.PROV_PTR) else None
            if st:
                marks[i] = st['pf']
                states[i] = st
            if op == 'shot':
                nm = l.split()[1]
                p = osn.shot(f'{name}-{nm}')
                after = s.mem.state() if s.mem.u32(osn.PROV_PTR) else None
                if p:
                    shutil.copyfile(p, dst / f'{nm}.png')
                    got.append(nm)
                shots[nm] = {'before': st, 'after': after}
                log('   кадр', nm, 'pf', st and st['pf'], 'same', st and st.get('same'), '→', after and after.get('same'))
            elif not s.live(l):
                raise RuntimeError(f'строка {i}: {l}')
        after = s.dir / 'save'
    except Exception as e:
        err = str(e)
        log('  ОШИБКА', err)
    finally:
        s.quit()
    sv = s.dir / 'save' / 'save01.tsg'
    if not sv.exists():
        sv = osn.GAME_SAVE / 'save01.tsg'
    if sv.exists() and not err:
        shutil.copyfile(sv, dst / 'after.tsg')
    if (s.dir / 'game.log').exists():
        shutil.copyfile(s.dir / 'game.log', dst / 'game.log')
    (dst / 'run.json').write_text(json.dumps({'run': str(s.dir.relative_to(MAIN)), 'save': str(spec['save'].relative_to(MAIN)),
                                              'selap': spec['selap'], 'lines': lines, 'frames': got, 'marks': marks,
                                              'shots': shots, 'states': states, 'error': err}, ensure_ascii=False, indent=1) + '\n')
    log(f'{name}: {len(got)} кадров → {dst}', '' if not err else f'(ошибка: {err})')


def manifest():
    rows = []
    # входы-сохранения (правка .tsg портом: port/tests/tails-saves.test.ts, THEO_WRITE_SAVES=1) — gov2 нужен и тесту сеанса
    for p in sorted((MAIN / 'work/31-ui-tails-2/saves').glob('*.tsg')):
        rows.append(f'{hashlib.sha256(p.read_bytes()).hexdigest()}  {p.relative_to(MAIN / "work")}')
    for p in sorted(WORK.glob('*/*')):
        if p.parent.name in ('in', 'scen', '_sessions') or p.name == 'game.log':
            continue
        rows.append(f'{hashlib.sha256(p.read_bytes()).hexdigest()}  {p.relative_to(MAIN / "work")}')
    MANIFEST.write_text('# кадры эталона куска В этапа 31 (NoXP, NoJewel, governor2): src/tails_frames.py shoot; пути от work/\n'
                        '# game.log — не в манифесте (номер дисплея, адреса)\n' + '\n'.join(rows) + '\n')
    log(f'{len(rows)} файлов → {MANIFEST}')


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('task', choices=['shoot', 'manifest', 'list'])
    ap.add_argument('names', nargs='*')
    ap.add_argument('--tag', default=time.strftime('%m%d-%H%M%S'))
    ap.add_argument('--inner', action='store_true')
    a = ap.parse_args()
    if a.task == 'list':
        print(' '.join(SETS))
        return
    if a.task == 'shoot':
        if a.inner:
            for n in a.names:
                shoot_inner(n, a.tag)
            return
        for n in a.names or list(SETS):
            code = osn.under_lock(__file__, ['shoot', n, '--tag', a.tag])
            if code:
                log(f'набор {n}: код {code}')
    manifest()


if __name__ == '__main__':
    main()
