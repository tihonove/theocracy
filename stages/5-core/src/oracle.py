#!/usr/bin/env python3
"""Эталон для этапа 5: сохранения Prophecy из разных моментов партии, пары «загрузка → сохранение», кадры с числами.

  python3 -I stages/5-core/src/oracle.py play  [--tag T]   # партия: 8 сохранений s0…s7 + кадры (Realm, Province Info)
  python3 -I stages/5-core/src/oracle.py load  [--tag T] [имя…]  # для каждого X: загрузка X → сохранение Y → 3 с времени → W;
                                                                  # затем загрузка Y → сохранение Z (второй цикл)
  python3 -I stages/5-core/src/oracle.py init  [--tag T]   # init.dat: новая партия → сразу сохранение (без хода времени)
  python3 -I stages/5-core/src/oracle.py settings [--tag T] # .gamesettings: панель настроек → Ok; затем загрузка s3 → сохранение
  python3 -I stages/5-core/src/oracle.py cycle IN.tsg OUTDIR  # любой .tsg → загрузка в оригинале → сохранение (OUTDIR/Q.tsg)
  python3 -I stages/5-core/src/oracle.py manifest          # манифесты: work/5-core/saves → out/manifest-saves.sha256;
                                                           #   файлы work/ других этапов для тестов → out/manifest-inputs.sha256

Эталон — только через stages/0-oracle/out/run (блокировку берёт сам), один прогон за раз. Прогоны — work/0-oracle/runs/s5-*.
Результат — work/5-core/saves/<имя>/: X.tsg (снято в партии), Y.tsg (X загружен и сохранён), Z.tsg (Y загружен и сохранён),
W.tsg (X загружен, 3 с времени, сохранён), кадры *-realm.png / *-info.png, run.txt (каталоги прогонов).
Сбой управления (Д-40: консоль, смена экрана) — повтор прогона, не больше 2 раз.
"""
import argparse, hashlib, json, os, shutil, subprocess, sys, time
from pathlib import Path

HERE = Path(__file__).resolve().parent
REPO = HERE.parents[2]
MAIN = Path.home() / 'workspace/theocracy'          # общий каталог: work/, install
ORACLE = REPO / 'stages/0-oracle/out'
WORK = MAIN / 'work/5-core/saves'
RUNS = MAIN / 'work/0-oracle/runs'
GAME_SAVE = MAIN / 'work/0-oracle/chroot/usr/games/theocracy_base/save'
STOP = MAIN / 'sprints/STOP'

SLOT_Y = lambda k: 156 + 31 * k                      # слоты списка сохранения (кадр save-name: 156, 187, …, 435)
PLAY = ['s0-start', 's1-orders', 's2-days', 's3-built', 's4-console', 's5-days', 's6-year', 's7-days']


def stop_check():
    if STOP.exists():
        txt = STOP.read_text().strip()
        if not txt or '5-core' in txt:
            sys.exit('STOP: стоп-файл, выходим')


def log(*a):
    print(*a, flush=True)


# ---------------------------------------------------------------- куски сценариев (язык out/run)
def realm_from_province():
    return ['key Escape', 'wait_log "Shell Restored to Realm Shell" 10', 'sleep 2']


def province_from_realm():
    return ['rclick 421 352', 'wait_log "Shell Changed to Province Shell" 30', 'sleep 2']


def run_time(sec):
    return ['click 277 13', f'sleep {sec}', 'click 277 13', 'sleep 1']


def max_scale():
    return ['move 310 14', 'down', 'sleep 0.2', 'move 350 14', 'sleep 0.2', 'move 395 14', 'sleep 0.2', 'up', 'sleep 0.5']


def default_scale():
    return ['move 395 14', 'down', 'sleep 0.2', 'move 350 14', 'sleep 0.2', 'move 305 14', 'sleep 0.2', 'up', 'sleep 1']


def snap_frames(name):
    """В Realm, время стоит: кадр Realm (дата, казна) и Province Info своей провинции (запасы, люди, постройки)."""
    return ['move 760 300', 'sleep 1.5', f'shot {name}-realm',
            'click 185 13', 'sleep 0.5', 'click 420 355', 'sleep 0.5', 'move 20 300', 'sleep 1.5', f'shot {name}-info', 'click 700 14', 'sleep 1']


def save_to(slot, name):
    return ['click 120 13', 'wait_log "^Saving Game" 5', 'sleep 1', f'click 400 {SLOT_Y(slot)}', 'sleep 1',
            f'shot {name}-savename', 'click 364 330',
            f'wait_log "^save: save/save{slot:02d}.tsg" 30', 'wait_log "^Saving OK" 30', 'sleep 1',
            # дата на верхней полосе после сохранения (время стоит): кадр Realm до сохранения бывает на сутки позади —
            # на максимальной шкале день «доходит» уже после паузы (s5-play-a4: кадр 1420/14/08, сохранено 1420/14/09)
            'move 760 300', 'sleep 1.5', f'shot {name}-saved']


def console(*cmds):
    """Консоль разработчика в провинции (Д-40: паузы, проверка отклика)."""
    out = ['console', 'wait_log "Show console for editing" 5', 'sleep 0.5']
    for c in cmds:
        out += [f'type "{c}"', 'sleep 0.2', 'key Return', 'sleep 0.8']
    out += ['keydown Alt_L', 'sleep 0.2', 'key c', 'sleep 0.2', 'keyup Alt_L', 'wait_log "Hide console" 10', 'sleep 1.2']
    return out


def scen_file(lines):
    for l in lines:
        assert '\n' not in l
    return '\n'.join(lines) + '\n'


# ---------------------------------------------------------------- прогон
CONTROL = ('Hide console', 'Show console', 'Shell Changed', 'Shell Restored', 'wait_frame')


def oracle_run(rid, lines, saves=None, scenarios=(), tries=3, timeout=900):
    """Прогон out/run с файлом сценария; сбой управления → повтор. Возвращает каталог прогона."""
    for t in range(tries):
        stop_check()
        rid_t = rid if t == 0 else f'{rid}-r{t}'
        sc = WORK.parent / 'scen' / f'{rid_t}.txt'
        sc.parent.mkdir(parents=True, exist_ok=True)
        sc.write_text(scen_file(lines))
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
        if not any(c in err for c in CONTROL) and res:
            raise SystemExit(f'прогон {rid_t}: содержательная ошибка: {err}')
    raise SystemExit(f'прогон {rid}: {tries} сбоя подряд')


def put(src, dst):
    dst.parent.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(src, dst)


def note(name, **kv):
    f = WORK / name / 'run.json'
    d = json.loads(f.read_text()) if f.exists() else {}
    d.update(kv)
    f.parent.mkdir(parents=True, exist_ok=True)
    f.write_text(json.dumps(d, ensure_ascii=False, indent=1) + '\n')


# ---------------------------------------------------------------- задачи
def task_play(tag):
    """Партия: 8 сохранений из разных моментов."""
    L = []
    L += realm_from_province() + snap_frames('s0-start') + save_to(0, 's0-start')
    # приказы: отряд, лесопилка, рабы на неё (сценарии этапа 0 march, work — в провинции, вид как на старте)
    L += province_from_realm() + ['shot s1-province']
    L += (ORACLE / 'scenarios/march.txt').read_text().splitlines()
    L += (ORACLE / 'scenarios/work.txt').read_text().splitlines()
    L += realm_from_province() + snap_frames('s1-orders') + save_to(1, 's1-orders')
    L += run_time(4) + snap_frames('s2-days') + save_to(2, 's2-days')
    L += max_scale() + ['click 277 13', 'wait_log "A Lumberyard has built in the Halls of Freedom" 90', 'click 277 13', 'sleep 0.5']
    L += default_scale() + snap_frames('s3-built') + save_to(3, 's3-built')
    L += province_from_realm() + console('man slave 0 20', 'mannaking 300') + realm_from_province()
    L += snap_frames('s4-console') + save_to(4, 's4-console')
    L += run_time(3) + snap_frames('s5-days') + save_to(5, 's5-days')
    L += max_scale() + run_time(8) + default_scale() + snap_frames('s6-year') + save_to(6, 's6-year')
    L += run_time(4) + snap_frames('s7-days') + save_to(7, 's7-days')
    # дальше (≈1420/14/10+) Ацтеки берут провинцию — GAME OVER (прогоны s5-play-a1, -a3)
    L = [l for l in L if l.strip() and not l.lstrip().startswith('#')]
    d = oracle_run(f's5-play-{tag}', L, scenarios=('menu', 'prophecy', 'province'))
    for k, n in enumerate(PLAY):
        put(d / f'save/save{k:02d}.tsg', WORK / n / 'X.tsg')
        for s in ('realm', 'info', 'saved'):
            put(d / f'{n}-{s}.png', WORK / n / f'X-{s}.png')
        note(n, X=str(d), X_slot=k)
    log('OK партия', d)


def task_init(tag):
    """init.dat → новая партия → сохранение без хода времени. Пара для init.dat: (init.dat, Y)."""
    L = realm_from_province() + snap_frames('init') + save_to(0, 'init')
    d = oracle_run(f's5-init-{tag}', L, scenarios=('menu', 'prophecy', 'province'))
    put(MAIN / 'work/0-oracle/install/data/campaign/init.dat', WORK / 'init' / 'X.dat')
    put(d / 'save/save00.tsg', WORK / 'init' / 'Y.tsg')
    for s in ('realm', 'info', 'saved'):
        put(d / f'init-{s}.png', WORK / 'init' / f'Y-{s}.png')
    note('init', Y=str(d))
    log('OK init', d)


def load_lines(name):
    return [l for l in (ORACLE / 'scenarios/load.txt').read_text().splitlines() if l.strip() and not l.startswith('#')]


def task_load(tag, names):
    for n in names:
        src = WORK / n / 'X.tsg'
        if not src.exists():
            log('нет', src); continue
        tmp = WORK.parent / 'tmp' / n
        shutil.rmtree(tmp, ignore_errors=True); tmp.mkdir(parents=True)
        shutil.copyfile(src, tmp / 'save00.tsg')
        # X → Y (слот 2) → 3 с времени → W (слот 3); кадры загруженного состояния
        L = load_lines(n) + snap_frames('L') + save_to(1, 'Y') + run_time(3) + snap_frames('W') + save_to(2, 'W')
        d = oracle_run(f's5-load-{n}-{tag}', L, saves=tmp, scenarios=('menu',))
        put(d / 'save/save01.tsg', WORK / n / 'Y.tsg')
        put(d / 'save/save02.tsg', WORK / n / 'W.tsg')
        for s in ('realm', 'info'):
            put(d / f'L-{s}.png', WORK / n / f'Y-{s}.png')
        put(d / 'Y-saved.png', WORK / n / 'Y-saved.png')
        for s in ('realm', 'info', 'saved'):
            put(d / f'W-{s}.png', WORK / n / f'W-{s}.png')
        note(n, Y=str(d))
        # Y → Z
        shutil.copyfile(WORK / n / 'Y.tsg', tmp / 'save00.tsg')
        d2 = oracle_run(f's5-reload-{n}-{tag}', load_lines(n) + save_to(1, 'Z'), saves=tmp, scenarios=('menu',))
        put(d2 / 'save/save01.tsg', WORK / n / 'Z.tsg')
        note(n, Z=str(d2))
        log('OK загрузка', n, d, d2)


def task_settings(tag):
    """Д-20: игра пишет .gamesettings после панели настроек; поле +0x51 потом попадает в сохранение загруженной партии.
    Сдвигаем «Scroll Speed» до упора вправо, Ok; затем загрузка s3 → сохранение."""
    src = WORK / 's3-built' / 'X.tsg'
    tmp = WORK.parent / 'tmp' / 'settings'
    shutil.rmtree(tmp, ignore_errors=True); tmp.mkdir(parents=True)
    shutil.copyfile(src, tmp / 'save00.tsg')
    L = load_lines('s3-built') + ['click 145 13', 'sleep 1.5', 'shot settings-before',
                                  'move 226 263', 'down', 'sleep 0.2', 'move 260 263', 'sleep 0.2', 'move 290 263', 'sleep 0.2', 'up',
                                  'sleep 0.5', 'shot settings-after', 'click 395 481', 'sleep 1.5'] + save_to(1, 'Y')
    # отличить «сохранение пишет текущую настройку» от «загрузка берёт +0x51 из настроек» (Д-20): выйти в меню (Quit → Yes),
    # снова загрузить X (в X — старое значение) и сразу сохранить → Y2
    L += ['click 95 13', 'sleep 1.5', 'click 364 331', 'wait_log "^Inint menu buttons done" 30', 'sleep 2']
    L += load_lines('s3-built') + save_to(2, 'Y2')
    d = oracle_run(f's5-settings-{tag}', L, saves=tmp, scenarios=('menu',))
    out = WORK / 'settings'
    put(d / '.gamesettings', out / 'gamesettings')
    put(d / 'save/save01.tsg', out / 'Y.tsg')
    put(d / 'save/save02.tsg', out / 'Y2.tsg')
    put(src, out / 'X.tsg')
    note('settings', Y=str(d))
    log('OK настройки', d)


def task_cycle(tag, src, out):
    """Любой .tsg (например, записанный портом) → загрузка в оригинале → сохранение: out/Q.tsg, кадры загруженного
    состояния out/Q-realm.png, out/Q-info.png, после сохранения out/Q-saved.png, журнал игры out/game.log (Loading OK)."""
    src, out = Path(src).resolve(), Path(out).resolve()
    tmp = WORK.parent / 'tmp' / f'cycle-{tag}'
    shutil.rmtree(tmp, ignore_errors=True); tmp.mkdir(parents=True)
    shutil.copyfile(src, tmp / 'save00.tsg')
    d = oracle_run(f's5-cycle-{tag}', load_lines('cycle') + snap_frames('Q') + save_to(1, 'Q'), saves=tmp, scenarios=('menu',))
    put(d / 'save/save01.tsg', out / 'Q.tsg')
    for s in ('realm', 'info', 'saved'):
        put(d / f'Q-{s}.png', out / f'Q-{s}.png')
    put(d / 'game.log', out / 'game.log')
    (out / 'run.txt').write_text(str(d) + '\n')
    log('OK цикл', d)


# Файлы work/ других этапов, которые читают тесты порта (port/tests/lib/data.ts): сохранение эталона этапа 0 и сохранение
# с маной этапа 3 (Д-38). Пересоздаются своими этапами (stages/0-oracle/out/saves, stages/3-cross-check: d-check.py).
INPUTS = ['0-oracle/saves/prophecy-1419-07-08/save00.tsg', '3-cross-check/d/live1-s1.tsg']


def task_manifest():
    lines = []
    for rel in INPUTS:
        p = MAIN / 'work' / rel
        lines.append(f'{hashlib.sha256(p.read_bytes()).hexdigest()}  {rel}')
    out = REPO / 'stages/5-core/out/manifest-inputs.sha256'
    out.write_text('\n'.join(lines) + '\n')
    log(f'{len(lines)} файлов → {out}')
    lines = []
    for p in sorted(WORK.rglob('*')):
        if p.is_file() and p.suffix in ('.tsg', '.dat', '.png', '') and p.name != 'run.json':
            h = hashlib.sha256(p.read_bytes()).hexdigest()
            lines.append(f'{h}  {p.relative_to(MAIN / "work")}')
    out = REPO / 'stages/5-core/out/manifest-saves.sha256'
    out.write_text('\n'.join(lines) + '\n')
    log(f'{len(lines)} файлов → {out}')


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('task', choices=['play', 'init', 'load', 'settings', 'cycle', 'manifest', 'all'])
    ap.add_argument('names', nargs='*')
    ap.add_argument('--tag', default=time.strftime('%m%d-%H%M%S'))
    a = ap.parse_args()
    if a.task in ('play', 'all'): task_play(a.tag)
    if a.task in ('init', 'all'): task_init(a.tag)
    if a.task in ('load', 'all'): task_load(a.tag, a.names or PLAY)
    if a.task in ('settings', 'all'): task_settings(a.tag)
    if a.task == 'cycle': task_cycle(a.tag, *a.names)
    if a.task in ('manifest', 'all'): task_manifest()


if __name__ == '__main__':
    main()
