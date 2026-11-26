#!/usr/bin/env python3
"""Окно еды Province Info против эталона — ягуары и мясо (этап 31, кусок В, критерий 10; продолжение food_oracle.py этапа 24).

  python3 -I stages/31-ui-tails-2/src/food_frames.py <сценарий…|all>   # эталон: каждый — под блокировкой этапа 0
  python3 -I stages/31-ui-tails-2/src/food_frames.py manifest          # → out/manifest-food.sha256
  python3 -I stages/31-ui-tails-2/src/food_frames.py list

Живой сеанс (oracle_session.LiveSession): Load (слот 0) → [провинция Halls of Freedom: подход к ранчо №480 и «+» рабов MIB] →
Realm → пауза → Province Info (кадр info.png, курсор (20, 300)) → закрыть → сохранение t1.tsg. Порт грузит t1.tsg и рисует
Info (port/tests/food-window-frames.test.ts).
  f31-meat    — 14-panels a4-s6 (этап 14): ранчо №480 пустое; точки — код порта от входа (zoomTo / bldPoint, tests/lib/bld-sets.ts):
                «дальний» → «ближний» по подходу (544, 162) → «дальний» → «ближний» по (398, 180) → щелчок (319, 302) →
                «+» рабов (mib-202, (755, 267)) ×5 → мясо > 0: ветвь «только люди» с мясом.
  f31-jag     — work/31-ui-tails-2/saves/jag.tsg (e7-lama/t1 этапа 7, 3 свободных раба → ягуары правкой .tsg портом:
                port/tests/tails-saves.test.ts): «все трое» без мяса. В провинцию не входим (консоль `man jaguar` и вход с
                ягуарами — бой, этап 24 f24-jag).
  f31-jagmeat — saves/jagmeat.tsg (t1 f31-meat + 3 ягуара): «люди + ягуары» с мясом.
  f31-all     — saves/all.tsg (t1 f31-meat + 3 ягуара + 2 ламы): «все трое» с мясом.
→ work/31-ui-tails-2/food/<id>/{before.tsg, t1.tsg, info.png, game.log, meta.json}.
"""
import argparse, hashlib, json, re, shutil, sys, time
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import oracle_session as osn  # noqa: E402

MAIN, REPO = osn.MAIN, osn.REPO
WORK = MAIN / 'work/31-ui-tails-2/food'
SAVES = MAIN / 'work/31-ui-tails-2/saves'
MANIFEST = REPO / 'stages/31-ui-tails-2/out/manifest-food.sha256'
log = osn.log

RANCH_WAY = [(544, 162), (398, 180)]   # подход и «ближний» (точки дальнего вида)
RANCH = (319, 302)
PLUS_SLAVE = (755, 267)                # mib-202 ранчо
PLUS_N = 5

# id → (сохранение «до», в провинции — назначить рабов на ранчо?)
SCEN = {
    'f31-meat': (MAIN / 'work/14-panels/a4/saves/a4-s6/X.tsg', True),
    'f31-jag': (SAVES / 'jag.tsg', False),
    'f31-jagmeat': (SAVES / 'jagmeat.tsg', False),
    'f31-all': (SAVES / 'all.tsg', False),
}


def put(src, dst):
    dst.parent.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(src, dst)


def messages(text):
    keep = re.compile(r'(Starv|born|died|created|Province|Warning|Fatal|Battle)', re.I)
    return [l for l in text.splitlines() if keep.search(l) and 'dspshim' not in l][:300]


def task(sid, tag):
    src, ranch = SCEN[sid]
    if not src.exists():
        raise SystemExit(f'нет сохранения {src}')
    D = WORK / sid
    shutil.rmtree(D, ignore_errors=True)
    D.mkdir(parents=True)
    tmp = WORK / '_in' / sid / 'save'
    shutil.rmtree(tmp.parent, ignore_errors=True)
    tmp.mkdir(parents=True)
    shutil.copyfile(src, tmp / 'save00.tsg')
    put(src, D / 'before.tsg')
    s = osn.LiveSession(f's31-{sid}-{tag}', saves=tmp, idle=300, outdir=WORK)
    notes, err = {}, None
    try:
        s.load(0)
        if ranch:
            s.to_province()
            for z in RANCH_WAY:
                s.do(f'click {osn.FAR[0]} {osn.FAR[1]}', 'sleep 0.6', f'click {osn.NEAR[0]} {osn.NEAR[1]}', 'sleep 0.5',
                     f'move {z[0]} {z[1]}', 'sleep 0.3', f'click {z[0]} {z[1]}', 'sleep 1')
            s.do(*osn.click(*RANCH, 0.8))
            s.shot('ranch', park=(630, 590))
            for _ in range(PLUS_N):
                s.do(*osn.click(*PLUS_SLAVE, 0.5))
            s.shot('ranch-plus', park=(630, 590))
            s.to_realm()
        s.pause()
        put(Path(s.provinfo('info')), D / 'info.png')
        put(s.save(1), D / 't1.tsg')
    except Exception as e:
        err = str(e)
        log('  ОШИБКА', err)
    finally:
        s.quit()
    if (s.dir / 'game.log').exists():
        put(s.dir / 'game.log', D / 'game.log')
    for p in s.dir.glob('ranch*.png'):
        put(p, D / p.name)
    tl = s.dir / 'game.tlog'
    (D / 'meta.json').write_text(json.dumps(dict(id=sid, before=str(src.relative_to(MAIN)), ranch=ranch, selap=None,
                                                 run=str(s.dir.relative_to(MAIN)), notes=notes, error=err,
                                                 log=messages(tl.read_text(errors='replace')) if tl.exists() else []),
                                            ensure_ascii=False, indent=1) + '\n')
    log(f'OK {sid}', '' if not err else f'(ошибка: {err})')


def manifest():
    rows = []
    for p in sorted(WORK.rglob('*')):
        rel = p.relative_to(WORK)
        if not p.is_file() or rel.parts[0] in ('_in', '_sessions') or p.name == 'game.log' or p.suffix == '.log':
            continue
        rows.append(f'{hashlib.sha256(p.read_bytes()).hexdigest()}  {p.relative_to(MAIN / "work")}')
    MANIFEST.write_text('# пересоздать: python3 -I stages/31-ui-tails-2/src/food_frames.py all  (живой эталон; входы jag/jagmeat/all —\n'
                        '# port/tests/tails-saves.test.ts c THEO_WRITE_SAVES=1, jagmeat/all — после f31-meat)\n'
                        '# game.log — не в манифесте (номер дисплея, адреса)\n' + '\n'.join(rows) + '\n')
    log(f'{len(rows)} файлов → {MANIFEST}')


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('tasks', nargs='+')
    ap.add_argument('--tag', default=time.strftime('%m%d-%H%M%S'))
    ap.add_argument('--inner', action='store_true')
    a = ap.parse_args()
    if a.tasks == ['list']:
        print(' '.join(SCEN))
        return
    if a.tasks == ['manifest']:
        manifest()
        return
    tasks = list(SCEN) if a.tasks == ['all'] else a.tasks
    if a.inner:
        for t in tasks:
            task(t, a.tag)
        return
    for t in tasks:
        code = osn.under_lock(__file__, [t, '--tag', a.tag])
        if code:
            log(f'задача {t}: код {code}')
    manifest()


if __name__ == '__main__':
    main()
