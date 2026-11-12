#!/usr/bin/env python3
"""Сохранения ПОРТА в эталоне (критерий 12 этапа 6): эталон загружает .tsg, сделанный портом через интерфейс сохранения,
показывает Realm и сам пересохраняет партию.

  python3 -I stages/6-shell/src/port_saves.py shoot [имя…]   # эталон под блокировкой этапа 0 (~1 мин на сохранение)
  python3 -I stages/6-shell/src/port_saves.py selbit         # бит выделения cMan +0xf8 в .tsg эталона (~1 мин)
  python3 -I stages/6-shell/src/port_saves.py manifest       # → stages/6-shell/out/manifest-port-saves.sha256 (+ -body)

Входы: work/6-shell/port-saves/<имя>/P.tsg и P.json (слот, имя позиции) — их пишет порт тем же кодом, что страница игры:
`cd port && THEO_FULL=1 npx vitest run tests/full/oracle-port-saves.test.ts` (сам зовёт этот скрипт и сверяет итог).
На каждое сохранение — свой прогон out/run (--saves): P кладётся в слот, где его сохранил порт (save/saveNN.tsg),
главное меню → Load → этот слот → «Loading OK» → Realm (курсор 760,300, как кадры realm-*) → кадр realm →
Save → слот 10 → имя по умолчанию → Ok → «Saving OK» → выход. Итог:
  work/6-shell/port-saves/<имя>/Q.tsg (пересохранение эталона, save/save09.tsg прогона), game.log, gamesettings,
  work/6-shell/frames/port-save-<имя>/realm.png (+ load-list.png) — кадры для tests/port-saves.test.ts (oracleFrame).
Д-40: паузы между действиями; сбой управления — повтор (frames.py oracle_run).
"""
import argparse, hashlib, json, shutil, sys, time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import frames as F  # noqa: E402  (свой скрипт этапа: прогон эталона с повтором, Д-40)

PS = F.WORK / 'port-saves'
MANIFEST = F.REPO / 'stages/6-shell/out/manifest-port-saves.sha256'
MANIFEST_BODY = F.REPO / 'stages/6-shell/out/manifest-port-saves-body.sha256'
RESAVE_SLOT = 9


def scenario(slot, intro=False):
    """intro — у сохранения поднят флаг начала кампании (scenarioFlag, iScenario +0xc; новая партия порта): после загрузки
    оригинал показывает заставку Prophecy (cScenarioCampaign::vslot1 0x82297b0) — снимаем её и выходим (вход в провинцию
    из такой партии роняет оригинал: старт кампании С6 в порте не сделан — assumptions.md, кусок Г)."""
    y = F.SLOT_Y[slot]
    load = [
        'click 43 291', 'wait_log "^Load Game" 5', f'move {F.LIST_PARK[0]} {F.LIST_PARK[1]}', *F.settle('load-list', 1.5),
        f'click 400 {y}', f'wait_log "^load: save/save{slot:02d}.tsg" 10', 'wait_log "^Loading OK" 20',
        'wait_log "Shell Changed to Realm Shell" 10',
    ]
    if intro:
        return [*load, 'wait_log "Initializing Campaign Game" 10', 'sleep 2', 'shot intro']
    return [*load, 'sleep 2',
        f'move {F.REALM_PARK[0]} {F.REALM_PARK[1]}', *F.settle('realm', 1.5),
        'click 120 13', 'wait_log "^Saving Game" 5', 'sleep 1',
        f'click 400 {F.SLOT_Y[RESAVE_SLOT]}', 'sleep 1',
        'click 364 330', f'wait_log "^save: save/save{RESAVE_SLOT:02d}.tsg" 30', 'wait_log "^Saving OK" 30', 'sleep 1',
    ]


def shoot(name, tag):
    d = PS / name
    meta = json.loads((d / 'P.json').read_text())
    slot = int(meta['slot'])
    saves = d / 'in' / 'save'
    if saves.parent.exists():
        shutil.rmtree(saves.parent)
    saves.mkdir(parents=True)
    shutil.copyfile(d / 'P.tsg', saves / f'save{slot:02d}.tsg')
    run = F.oracle_run(f's6-portsave-{name}-{tag}', scenario(slot, bool(meta.get('intro'))), ['menu'], saves)
    q = run / 'save' / f'save{RESAVE_SLOT:02d}.tsg'
    for old in ('Q.tsg', 'gamesettings'):
        (d / old).unlink(missing_ok=True)
    if not meta.get('intro'):
        if not q.exists():
            raise SystemExit(f'{name}: эталон не записал {q}')
        shutil.copyfile(q, d / 'Q.tsg')
    shutil.copyfile(run / 'game.log', d / 'game.log')
    if (run / '.gamesettings').exists():
        shutil.copyfile(run / '.gamesettings', d / 'gamesettings')
    fr = F.FRAMES / f'port-save-{name}'
    if fr.exists():
        shutil.rmtree(fr)
    fr.mkdir(parents=True)
    for s in ('realm', 'load-list', 'intro'):
        if not (run / f'{s}.png').exists():
            continue
        shutil.copyfile(run / f'{s}.png', fr / f'{s}.png')
    (fr / 'run.json').write_text(json.dumps({'run': str(run.relative_to(F.MAIN)), 'save': name, 'slot': slot,
                                             'lines': scenario(slot, bool(meta.get('intro')))}, ensure_ascii=False, indent=1) + '\n')
    (d / 'run.json').write_text(json.dumps({'run': str(run.relative_to(F.MAIN)), 'P': meta}, ensure_ascii=False, indent=1) + '\n')
    F.log(f'{name}: Q.tsg, realm.png ← {run}')


def selbit(tag):
    """Бит выделения cMan +0xf8 (бит 7) в .tsg: oracle/s0-start@X → Load → своя провинция → рамка по всему окну карты
    (выделены люди) → кадр → Escape → Realm → Save → Q (work/6-shell/selbit/Q.tsg). Сверку бита делает
    port/tests/selbit.test.ts по записи."""
    d = F.WORK / 'selbit'
    saves = d / 'in' / 'save'
    if saves.parent.exists():
        shutil.rmtree(saves.parent)
    saves.mkdir(parents=True)
    shutil.copyfile(F.CATALOG_SAVES / 's0-start' / 'X.tsg', saves / 'save00.tsg')
    lines = [
        'click 43 291', 'wait_log "^Load Game" 5', 'sleep 1.5',
        f'click 400 {F.SLOT_Y[0]}', 'wait_log "^Loading OK" 20', 'wait_log "Shell Changed to Realm Shell" 10', 'sleep 2',
        f'rclick {F.PROV_RCLICK[0]} {F.PROV_RCLICK[1]}', 'wait_log "Shell Changed to Province Shell" 30', 'sleep 2',
        f'click {F.NEAR[0]} {F.NEAR[1]}', 'sleep 1',
        'move 5 40', 'sleep 0.3', 'down', 'sleep 0.3', 'move 300 300', 'sleep 0.3', 'move 630 560', 'sleep 0.5', 'up', 'sleep 1',
        'move 700 590', *F.settle('selected', 1.0),
        *F.keys('Escape'), 'wait_log "Shell Restored to Realm Shell" 30', 'sleep 2',
        'click 120 13', 'wait_log "^Saving Game" 5', 'sleep 1',
        f'click 400 {F.SLOT_Y[1]}', 'sleep 1',
        'click 364 330', 'wait_log "^save: save/save01.tsg" 30', 'wait_log "^Saving OK" 30', 'sleep 1',
    ]
    run = F.oracle_run(f's6-selbit-{tag}', lines, ['menu'], saves)
    shutil.copyfile(run / 'save' / 'save01.tsg', d / 'Q.tsg')
    shutil.copyfile(run / 'selected.png', d / 'selected.png')
    (d / 'run.json').write_text(json.dumps({'run': str(run.relative_to(F.MAIN)), 'lines': lines}, ensure_ascii=False, indent=1) + '\n')
    F.log(f'selbit: Q.tsg ← {run}')


# Что от пересъёмки к пересъёмке другое (проверено: check:full дважды), в sha256 целого файла не входит:
#  run.json — каталог прогона и время; game.log — журнал оригинала (номер дисплея X, адреса библиотек); его смысл
#  (Loading OK / Saving OK / заставка) сверяет tests/port-saves.test.ts; оба файла тест манифестов требует по наличию;
#  Q.tsg — пересохранение эталона: первые 0x40 байт — имя позиции и мусор памяти оригинала (этап 5, scenarios.md
#  «Заголовок»), поэтому под манифестом тела — sha256 байт с 0x40.
VOLATILE = ('run.json', 'game.log')
HEADER = 0x40


def manifest():
    rows, body = [], []
    for p in sorted([*PS.rglob('*'), *(F.WORK / 'selbit').rglob('*')]):
        if not p.is_file() or '/in/' in str(p) or p.name in VOLATILE:
            continue
        rel = p.relative_to(F.MAIN / 'work')
        if p.name == 'Q.tsg':
            body.append(f'{hashlib.sha256(p.read_bytes()[HEADER:]).hexdigest()}  {rel}')
        else:
            rows.append(f'{hashlib.sha256(p.read_bytes()).hexdigest()}  {rel}')
    MANIFEST.write_text('\n'.join(rows) + '\n')
    MANIFEST_BODY.write_text('# sha256 тела .tsg эталона: байты с 0x40 (заголовок — имя позиции и мусор памяти оригинала)\n'
                             + '\n'.join(body) + '\n')
    F.log(f'{len(rows)} файлов → {MANIFEST}; {len(body)} тел .tsg → {MANIFEST_BODY}')
    F.manifest()  # кадры port-save-* — в общем манифесте кадров этапа


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('task', choices=['shoot', 'selbit', 'manifest'])
    ap.add_argument('names', nargs='*')
    ap.add_argument('--tag', default=time.strftime('%m%d-%H%M%S'))
    a = ap.parse_args()
    if a.task == 'shoot':
        names = a.names or sorted(p.name for p in PS.iterdir() if (p / 'P.tsg').exists())
        if not names:
            raise SystemExit(f'нет сохранений порта в {PS} (их пишет tests/full/oracle-port-saves.test.ts)')
        for n in names:
            F.stop_check()
            shoot(n, a.tag)
    if a.task == 'selbit':
        selbit(a.tag)
    manifest()


if __name__ == '__main__':
    main()
