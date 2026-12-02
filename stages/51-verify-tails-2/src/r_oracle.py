#!/usr/bin/env python3
"""Этап 51, кусок Р (доработка): сцена эталона — вход игрока в провинцию 0x2b (43) при нерешённой М6.

Проверяет правило FUN_081d7e40 «провинция 0x2b при FUN_0820f240 == 0 — враг»: бой (battleSituation, battleStatFrames,
hostilesPresent), рамка края мира при входе (клетки людей, вставших при входе), что делают люди первые кадры.

  ORACLE_LOCK_TIMEOUT=10800 ~/workspace/theocracy/stages/0-oracle/out/lock python3 -I stages/51-verify-tails-2/src/r_oracle.py r-m6
  python3 -I stages/51-verify-tails-2/src/r_oracle.py slice     # → out/records-r/r-m6.json
  python3 -I stages/51-verify-tails-2/src/r_oracle.py manifest  # → out/manifest-part-r-m6.sha256

Механика — съёмщик этапа 41 (stages/41-verify-tails/src/b_oracle.py поверх late_oracle.py этапа 28): вызывается как модуль,
не правится; здесь — только своя сцена и свой каталог work/51-verify-tails-2/r/scenes.
"""
import hashlib, json, shutil, sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
REPO = HERE.parents[2]
sys.path.insert(0, str(REPO / 'stages/41-verify-tails/src'))
import b_oracle as B  # noqa: E402

L, llib = B.L, B.llib
MAIN = llib.MAIN
llib.WORK = MAIN / 'work/51-verify-tails-2/r'
L.SC = llib.WORK / 'scenes'
OUT = REPO / 'stages/51-verify-tails-2/out'
W28 = MAIN / 'work/28-verify-late/scenes'

# 10 мечников игрока из 25 (одиночки, вне построек) — в 43 «без места» (0xffff; так в сохранениях эталона бывают люди, напр.
# 5 в 15 и 1 в 25 у m6/after.tsg), как в состоянии built/dragon-m6 этапа 23: встанут при входе (FUN_081ca040). Консолью
# (`man swordsman 0 10` внутри 43) нельзя: вход в пустую 43 при идущей М6 — сразу «Defeat!» М6 (первая попытка, prep-give43).
MOVE_JS = ('const a = r.provinces.items[25].men[0], b = r.provinces.items[43].men[0]; '
           'const sw = a.singles.filter(m => m.caste === 26 && m.building === 0).slice(0, 10); '
           'for (const m of sw) { a.singles.splice(a.singles.indexOf(m), 1); m.x = 0xffff; m.y = 0xffff; b.singles.push(m); }')

SCENES = {
    'r-m6': dict(desc='0x2b при нерешённой М6: после брифинга М6 (сцена m6 этапа 28, after.tsg) → `owner 0` над 43, 10 мечников игрока '
                      'из 25 «без места» (правка) → вход в 43: бой / рамка / люди первые кадры → выход',
                 base=W28 / 'm6' / 'after.tsg', prep=[('owner', 43)], post_js=MOVE_JS,
                 run=[('enter', 43, 2.0)], inside={'enter43': [('sleep', 0.5)]}),
}
B.SCENES.update(SCENES)
L.SCENES.update(SCENES)


def slice_scene(sid):
    Dd = L.SC / sid
    snaps = {}
    for k in (0, 1):
        p = Dd / f'province-enter43-{k}.json'
        if p.exists():
            d = json.loads(p.read_text())
            snaps[k] = dict(frame=d['frame'], flags=d['flags'], by=d['by'],
                            men=[[m['index'], m['tribe'], m['caste'], m['x'], m['y'], m['doing'], m['hp']]
                                 for m in sorted(d['men'].values(), key=lambda m: m['index'])])
    L.OUT = OUT / '_tmp-r'                      # срез этапа 28 (формат replayScene порта) + снимки провинции целиком
    L.slice_scene(sid)
    rec = json.loads((L.OUT / 'records' / f'{sid}.json').read_text())
    shutil.rmtree(L.OUT)
    rec['scene'], rec['prov'], rec['snaps'] = sid, 43, snaps
    (OUT / 'records-r').mkdir(parents=True, exist_ok=True)
    q = OUT / 'records-r' / f'{sid}.json'
    q.write_text(json.dumps(rec, ensure_ascii=False, separators=(',', ':')) + '\n')
    print(f'{q}: {q.stat().st_size} байт')


def manifest():
    rows = [f'{hashlib.sha256(p.read_bytes()).hexdigest()}  {p.relative_to(MAIN)}' for p in sorted(L.SC.rglob('*'))
            if p.is_file() and '_in' not in p.parts]
    (OUT / 'manifest-part-r-m6.sha256').write_text('\n'.join(rows) + '\n')
    print(f'{len(rows)} файлов')


def lab_desc(sid):
    Dd = L.SC / sid
    files = {'X': Dd / 'before.tsg', 'after': Dd / 'after.tsg'}
    d = dict(name=f'r51/{sid}', description=f'Этап 51 (кусок Р): {SCENES[sid]["desc"]}. X — сохранение эталона перед входом '
                                             f'(before.tsg), after — после прогона эталона.',
             origin='oracle', recreate=f'python3 -I stages/51-verify-tails-2/src/r_oracle.py {sid} && '
                                       f'python3 -I stages/51-verify-tails-2/src/r_oracle.py lab {sid}',
             files={k: dict(file=str(p.relative_to(MAIN / 'work')), sha256=hashlib.sha256(p.read_bytes()).hexdigest())
                    for k, p in files.items() if p.exists()})
    (REPO / 'port/states/battles' / f'r51-{sid}.json').write_text(json.dumps(d, ensure_ascii=False, indent=1) + '\n')
    print(f'r51/{sid}: {list(d["files"])}')


if __name__ == '__main__':
    a = sys.argv[1:]
    if a and a[0] == 'slice':
        for x in a[1:] or list(SCENES):
            slice_scene(x)
    elif a and a[0] == 'manifest':
        manifest()
    elif a and a[0] == 'lab':
        for x in a[1:] or list(SCENES):
            lab_desc(x)
    else:
        for x in a:
            llib.stop_check()
            B.run_scene(x)
