#!/usr/bin/env python3
"""Сохранения в эталоне с ВХОДОМ в провинцию (этап 7, критерии 10 и 11): эталон загружает .tsg P, показывает Realm,
пересохраняет его (Q), входит в провинцию 25 (правый клик по Halls of Freedom), снимает кадры провинции, выходит в Realm
и сохраняет ещё раз (R).
  new-province   — новая партия ПОРТА (port/tests/lib/port-saves.ts: Prophecy → Ok → провинция 25 → Realm → Save).
                   До старта новой партии в порте эталон на входе падал: «Fatal: cAITeam::SetupFormation … tribe : 0»;
  s6-year-enter  — сохранение порта oracle/s6-year@X → провинция → Realm → Save (люди без места уже расставлены портом);
  place-s3-built, place-s6-year — сохранения каталога этапа 5 (X.tsg) как есть: где ОРИГИНАЛ ставит людей без места
                   при входе (R — сразу после входа и выхода).

  python3 -I stages/7-economy/src/province_oracle.py shoot [имя…] [--into port-saves]   # эталон под блокировкой этапа 0 (~1 мин на имя)
  python3 -I stages/7-economy/src/province_oracle.py manifest       # → stages/7-economy/out/manifest-port-saves.sha256

Вход: work/7-economy/<into>/<имя>/P.tsg и P.json (слот) — пишет `cd port && THEO_FULL=1 npx vitest run
tests/full/oracle-newgame.test.ts` (сам зовёт этот скрипт и сверяет итог). Записи манифеста (into = port-saves) — только
с RECREATE_STAGE7=1; обычный check:full снимает в work/7-economy/full/newgame-<метка>/ (живые люди и время — R.tsg и кадры
от прогона к прогону другие, манифест не должен ломаться). Итог там же: Q.tsg (пересохранение сразу
после загрузки), R.tsg (после входа в провинцию и выхода), game.log, gamesettings, realm.png, province.png,
province-b.png (через 2 с), run.json. Сверка по записям — port/tests/newgame-oracle.test.ts, port/tests/placemen.test.ts.
Д-40 этапа 6: паузы между действиями, сбой управления (не дождались строки журнала) — повтор прогона, до 3 попыток.
Помощники прогона скопированы из stages/6-shell/src/frames.py (oracle_run), чужой src не импортируем.
"""
import argparse, hashlib, json, shutil, subprocess, sys, time
from pathlib import Path

HERE = Path(__file__).resolve().parent
REPO = HERE.parents[2]
MAIN = Path.home() / 'workspace/theocracy'
ORACLE = REPO / 'stages/0-oracle/out'
WORK = MAIN / 'work/7-economy'
PS = WORK / 'port-saves'
RUNS = MAIN / 'work/0-oracle/runs'
STOP = MAIN / 'sprints/STOP'
MANIFEST = REPO / 'stages/7-economy/out/manifest-port-saves.sha256'
CONTROL = ('wait_log', 'wait_frame', 'Shell Changed', 'Shell Restored', 'timeout')

SLOT_Y = [156 + 31 * i for i in range(10)]   # строки слотов окна Load/Save (frames.py этапа 6)
REALM_PARK = (760, 300)                      # курсор над камнем справа от карты (кадры realm-* этапа 6)
LIST_PARK = (60, 560)
PROV_RCLICK = (421, 352)                     # Halls of Freedom на карте Realm (сценарий play этапа 0)
PARK = (700, 590)                            # курсор на нижней полосе провинции
Q_SLOT, R_SLOT = 9, 8


def log(*a):
    print(*a, flush=True)


def stop_check():
    if STOP.exists():
        txt = STOP.read_text().strip()
        if not txt or '7-economy' in txt:
            sys.exit('STOP: стоп-файл, выходим')


def save_to(slot):
    return ['click 120 13', 'wait_log "^Saving Game" 5', 'sleep 1', f'click 400 {SLOT_Y[slot]}', 'sleep 1',
            'click 364 330', f'wait_log "^save: save/save{slot:02d}.tsg" 30', 'wait_log "^Saving OK" 30', 'sleep 1']


def scenario(slot):
    return [
        'click 43 291', 'wait_log "^Load Game" 5', f'move {LIST_PARK[0]} {LIST_PARK[1]}', 'sleep 1.5',
        f'click 400 {SLOT_Y[slot]}', f'wait_log "^load: save/save{slot:02d}.tsg" 10', 'wait_log "^Loading OK" 20',
        'wait_log "Shell Changed to Realm Shell" 10', 'sleep 2',
        f'move {REALM_PARK[0]} {REALM_PARK[1]}', 'sleep 1.5', 'shot realm',
        *save_to(Q_SLOT),
        f'rclick {PROV_RCLICK[0]} {PROV_RCLICK[1]}', 'wait_log "Shell Changed to Province Shell" 30',
        f'move {PARK[0]} {PARK[1]}', 'sleep 1.5', 'shot province', 'sleep 2', 'shot province-b', 'alive',
        'key Escape', 'wait_log "Shell Restored to Realm Shell" 30', 'sleep 2',
        *save_to(R_SLOT), 'alive',
    ]


def oracle_run(rid, lines, saves, D, tries=3, timeout=600):
    """out/run (меню этапа 0 + свой сценарий); сбой управления → повтор. Возвращает каталог прогона."""
    for t in range(tries):
        stop_check()
        rid_t = rid if t == 0 else f'{rid}-r{t}'
        sc = WORK / 'scen' / f'{rid_t}.txt'
        sc.parent.mkdir(parents=True, exist_ok=True)
        sc.write_text('\n'.join(lines) + '\n')
        cmd = [str(ORACLE / 'run'), 'menu', str(sc), '--id', rid_t, '--mute', '--timeout', str(timeout), '--saves', str(saves)]
        log('ПРОГОН', ' '.join(cmd))
        p = subprocess.run(cmd, capture_output=True, text=True)
        d = RUNS / rid_t
        res = json.loads((d / 'result.json').read_text()) if (d / 'result.json').exists() else {}
        if p.returncode == 0 and res.get('ok'):
            return d
        err = str(res.get('error', p.stderr[-500:]))
        log('  СБОЙ', err)
        if res and not any(c in err for c in CONTROL):
            # содержательная ошибка (например, игра упала) — журнал и кадр ошибки оставляем для разбора
            for f in ('game.log', 'error.png'):
                if (d / f).exists():
                    shutil.copyfile(d / f, D / f'failed-{f}')
            raise SystemExit(f'прогон {rid_t}: содержательная ошибка: {err}')
    raise SystemExit(f'прогон {rid}: {tries} сбоя подряд')


def shoot(name, tag, root=PS):
    D = root / name
    meta = json.loads((D / 'P.json').read_text())
    slot = int(meta['slot'])
    saves = D / 'in' / 'save'
    if saves.parent.exists():
        shutil.rmtree(saves.parent)
    saves.mkdir(parents=True)
    shutil.copyfile(D / 'P.tsg', saves / f'save{slot:02d}.tsg')
    for old in ('Q.tsg', 'R.tsg', 'gamesettings', 'game.log', 'realm.png', 'province.png', 'province-b.png',
                'failed-game.log', 'failed-error.png'):
        (D / old).unlink(missing_ok=True)
    lines = scenario(slot)
    run = oracle_run(f's7-{name}-{tag}', lines, saves, D)
    for src, dst in ((f'save/save{Q_SLOT:02d}.tsg', 'Q.tsg'), (f'save/save{R_SLOT:02d}.tsg', 'R.tsg'), ('game.log', 'game.log'),
                     ('.gamesettings', 'gamesettings'), ('realm.png', 'realm.png'), ('province.png', 'province.png'),
                     ('province-b.png', 'province-b.png')):
        if not (run / src).exists():
            raise SystemExit(f'эталон не записал {run / src}')
        shutil.copyfile(run / src, D / dst)
    (D / 'run.json').write_text(json.dumps({'run': str(run.relative_to(MAIN)), 'P': meta, 'lines': lines},
                                           ensure_ascii=False, indent=1) + '\n')
    log(f'{name}: Q.tsg, R.tsg, кадры ← {run}')


VOLATILE = ('run.json', 'game.log')   # каталог прогона/время; журнал (номер дисплея, адреса) — смысл сверяет тест
HEADER = 0x40                          # .tsg эталона: заголовок — имя позиции и мусор памяти; в манифест — тело


def manifest():
    rows = []
    for p in sorted(PS.rglob('*')):
        if not p.is_file() or p.name in VOLATILE or p.name.startswith('failed-') or '/in/' in str(p):
            continue
        rel = p.relative_to(MAIN / 'work')
        b = p.read_bytes()
        if p.suffix == '.tsg' and p.name != 'P.tsg':
            rows.append(f'{hashlib.sha256(b[HEADER:]).hexdigest()}  {rel}  # тело с 0x40')
        else:
            rows.append(f'{hashlib.sha256(b).hexdigest()}  {rel}')
    MANIFEST.write_text('# пересоздать: cd port && THEO_FULL=1 npx vitest run tests/full/oracle-newgame.test.ts\n'
                        '# (run.json, game.log — только наличие; .tsg эталона — sha256 байт с 0x40)\n' + '\n'.join(rows) + '\n')
    log(f'{len(rows)} файлов → {MANIFEST}')


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('task', choices=['shoot', 'manifest'])
    ap.add_argument('names', nargs='*')
    ap.add_argument('--tag', default=time.strftime('%m%d-%H%M%S'))
    ap.add_argument('--into', default='port-saves',
                    help='каталог под work/7-economy/ (по умолчанию port-saves — записи манифеста; check:full снимает '
                         'в full/newgame-<метка>, записи и манифест не трогает)')
    a = ap.parse_args()
    root = WORK / a.into
    if a.task == 'shoot':
        names = a.names or sorted(p.name for p in root.iterdir() if (p / 'P.tsg').exists())
        for n in names:
            stop_check()
            shoot(n, a.tag, root)
    if root == PS:
        manifest()


if __name__ == '__main__':
    main()
