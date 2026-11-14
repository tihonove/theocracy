#!/usr/bin/env python3
"""Сохранение в бою (кусок В2, п. 5): можно ли сохраниться, пока идёт бой → work/8-combat/inbattle/.

  python3 -I stages/8-combat/src/inbattle.py

Load battles/B2/start.tsg → провинция → консолью `man swordsman 1 5` (подмостки) → пока бой: F5, кнопка Save верхней полосы
Realm-места (120,13), Escape (окно сдачи) — кадр после каждого; журнал — есть ли «Saving Game». В Realm сохраняются только
после конца боя (after.tsg записей B1–B9) — что там про убитых, см. scenarios.md (срез tsgmen).
"""
import json, sys, time
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
from olib import *  # noqa

D = WORK / 'inbattle'


def main():
    stop_check()
    if D.exists():
        shutil.rmtree(D)
    put(WORK / 'battles/B2/start.tsg', D / 'in' / 'save00.tsg')
    s = Session('s8-inbattle', scen=('menu',), saves=D / 'in')
    meta = dict(start='battles/B2/start.tsg', console=['man swordsman 1 5 @ (500,470)'], tries=[])
    try:
        s.load(0)
        s.to_province()
        s.console('man swordsman 1 5', 'created', at=(500, 470))
        s.live('sleep 1')
        for name, acts in (('key-f5', ['key F5']), ('btn-120-13', ['move 120 13', 'sleep 0.3', 'click 120 13']),
                           ('key-escape', ['key Escape'])):
            s.mark()
            s.live(*acts, 'sleep 1.5')
            s.shot(name)
            txt = s.since()
            meta['tries'].append(dict(name=name, acts=acts, frame=s.mem.frame(),
                                      log=[l for l in txt.splitlines() if l.strip() and 'Frame Left' not in l][:8],
                                      saving='Saving Game' in txt))
            put(s.dir / f'{name}.png', D / f'{name}.png')
            if name == 'key-f5' or name == 'btn-120-13':
                s.live('key Escape', 'sleep 1')     # закрыть, если что-то открылось
        meta['ok'] = True
    except Exception as e:  # noqa
        meta['ok'] = False
        meta['error'] = repr(e)
    finally:
        s.quit()
    put(s.dir / 'game.log', D / 'game.log')
    meta['run'] = str(s.dir.relative_to(MAIN))
    (D / 'meta.json').write_text(json.dumps(meta, indent=1, ensure_ascii=False))
    print(json.dumps(meta, ensure_ascii=False)[:1500])


if __name__ == '__main__':
    main()
