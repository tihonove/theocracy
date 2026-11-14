#!/usr/bin/env python3
"""Поражение (критерий 9б): сохранение этапа 5 s7-days (X.tsg, 1420/14/08) → Load → время Realm → Ацтеки берут
Halls of Freedom → «GAME OVER (AZTEC)». Кадры каждые 0,5 с, журнал игры, попытка сохранения после.

  python3 -I stages/8-combat/src/gameover.py run [--rep K]
Записи: work/8-combat/gameover/rep<K>/{before.tsg, g-*.png, game.log, meta.json}.
"""
import argparse, json, re, sys, time
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
from olib import *  # noqa

SRC = MAIN / 'work/5-core/saves/s7-days/X.tsg'
ROOT = WORK / 'gameover'


def run(rep):
    D = ROOT / f'rep{rep}'
    if D.exists():
        shutil.rmtree(D)
    D.mkdir(parents=True)
    put(SRC, D / 'before.tsg')
    tmp = D / 'in'
    put(SRC, tmp / 'save00.tsg')
    s = Session(f's8-gameover-r{rep}', scen=('menu',), saves=tmp)
    meta = dict(rep=rep, before='work/5-core/saves/s7-days/X.tsg')
    shots = []
    try:
        s.load(0)
        s.shot('g-000-loaded', park=REALM_PARK)
        s.mark()
        s.live('click 277 13', 'sleep 0.2', f'move {REALM_PARK[0]} {REALM_PARK[1]}')
        t0 = time.time()
        k = 0
        over = None
        seen = 0
        resumes = []
        while time.time() - t0 < 240:
            k += 1
            p = s.shot(f'g-{k:03d}')
            txt = s.since()
            ev = [l for l in txt.splitlines() if re.search(r'MESSAGE|GAME OVER|Died|Battle|battle|lost|surrender', l)]
            shots.append(dict(k=k, t=round(time.time() - t0, 2), png=Path(p).name if p else None, new=ev[seen:]))
            msgs = [l for l in ev[seen:] if 'provMESSAGE' in l]
            seen = len(ev)
            if 'GAME OVER' in txt and over is None:
                over = k
            if over and k - over >= 6:
                break
            if msgs and not over:
                # сообщение провинции ставит время на паузу (этап 7) — пустить снова
                s.live('sleep 0.3', 'click 277 13', 'sleep 0.2', f'move {REALM_PARK[0]} {REALM_PARK[1]}')
                resumes.append(k)
            time.sleep(0.6)
        meta['resumes'] = resumes
        meta['gameOverShot'] = over
        if not s.alive():
            meta['aliveAfter'] = False
        else:
            meta['aliveAfter'] = True
            # попытка сохранить после поражения
            s.mark()
            ok = s.live('click 120 13', 'wait_log "^Saving Game" 5')
            meta['saveAfter'] = ok
            s.shot('g-save-try', park=None)
            if ok:
                s.live('sleep 1', 'click 400 187', 'sleep 1', 'click 364 330', 'wait_log "^Saving OK" 30')
                if (GAME_SAVE / 'save01.tsg').exists():
                    put(GAME_SAVE / 'save01.tsg', D / 'after.tsg')
    except Exception as e:  # noqa
        meta['error'] = str(e)
        log('ОШИБКА', e)
    finally:
        s.quit()
    keep = {'g-000-loaded.png', 'g-save-try.png'}
    for sh in shots:
        if sh['new'] or (meta.get('gameOverShot') and sh['k'] >= meta['gameOverShot'] - 3) or sh['k'] % 10 == 0:
            keep.add(sh['png'])
    for p in sorted(s.dir.glob('g-*.png')):
        if p.name in keep:
            put(p, D / p.name)
    for f in ('game.log', 'game.tlog'):
        if (s.dir / f).exists():
            put(s.dir / f, D / f)
    meta['shots'] = shots
    meta['run'] = str(s.dir.relative_to(MAIN))
    (D / 'meta.json').write_text(json.dumps(meta, indent=1, ensure_ascii=False))
    log('gameover', rep, {k: meta.get(k) for k in ('gameOverShot', 'aliveAfter', 'saveAfter', 'error')})


if __name__ == '__main__':
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('task', choices=['run'])
    ap.add_argument('--rep', type=int, default=1)
    a = ap.parse_args()
    stop_check()
    run(a.rep)
