#!/usr/bin/env python3
"""Срез критерия 9 из записей боёв и поражения: окно итогов боя (Victory/Defeat), GAME OVER, сдача → рабы.
  python3 -I stages/8-combat/src/capture.py   # → stages/8-combat/out/records/capture.json (без эталона)"""
import json
from pathlib import Path

HERE = Path(__file__).resolve().parent
REPO = HERE.parents[2]
WORK = Path.home() / 'workspace/theocracy/work/8-combat'
out = dict(battles=[], gameover=None)
for mj in sorted(WORK.glob('battles/*/rep*/meta.json')):
    m = json.loads(mj.read_text())
    d = mj.parent
    out['battles'].append(dict(
        battle=m['battle'], rep=m['rep'], result='Victory' if not m['survivors']['foe'] else 'Defeat',  # сверено глазами по summary.png (B1, B6: Victory при 0 своих)
        gameOver=bool(m.get('gameOver')), survivors=m['survivors'], converted=m.get('converted'),
        summaryPng=str((d / 'summary.png').relative_to(WORK.parent)) if (d / 'summary.png').exists() else None,
        afterOkPng=str((d / 'after-ok.png').relative_to(WORK.parent)) if (d / 'after-ok.png').exists() else None,
        afterTsg=str((d / 'after.tsg').relative_to(WORK.parent)) if (d / 'after.tsg').exists() else None,
        log=[l.strip() for l in m.get('log', []) if 'Frame Left' not in l]))
g = WORK / 'gameover/rep1/meta.json'
if g.exists():
    m = json.loads(g.read_text())
    out['gameover'] = dict(before=m['before'], resumes=m.get('resumes'), gameOverShot=m.get('gameOverShot'),
                           saveAfter=m.get('saveAfter'), events=[dict(k=s['k'], t=s['t'], png=s['png'], new=s['new'])
                                                                 for s in m['shots'] if s['new']])
# кусок В2: сдача игрока → здания племени 1 → захват дворца своим мечником (src/capture2.py surrender)
def surrender_rep(d):
    m = json.loads((d / 'meta.json').read_text())
    B = [json.loads(l) for l in open(d / 'blds.jsonl')]
    T = [json.loads(l) for l in open(d / 'trace.jsonl')]
    pal = next(i for i, b in m['buildings'].items() if b['name'] == 'Palace')
    fs = next(r['f'] for r in B if r['tribe'][pal] == 1)
    fc = next(r['f'] for r in B if r['f'] > fs and r['tribe'][pal] == 0)
    own = str(m['own'][0])
    path, last, fo = [], None, None
    for r in T:
        v = r['men'].get(own)
        if not v:
            continue
        if fo is None and v['mode'] == 1:
            fo = r['f']
        if fo is not None and r['f'] <= fc and (v['x'], v['y']) != last:
            path.append([r['f'], v['x'], v['y'], v['mode'], v['status']])
            last = (v['x'], v['y'])
    atc = next(r['men'][own] for r in T if r['f'] >= fc and own in r['men'])
    end = next((r['f'] for r in B if r['prov']['battleSituation'] == 0 and r['f'] > fs), None)
    return dict(rep=m['rep'], console=m['console'], slave=m['slave'], foe=m['foe'], spy=m['spy'], own=m['own'],
                palace=int(pal), buildings=m['buildings'], frameSurrender=fs,
                tribesAfterSurrender=B[[r['f'] for r in B].index(fs)]['tribe'],
                rclick=m['rclick'], rclickLog=m['rclickLog'], frameOrder=fo, frameCapture=fc,
                framesOrderToCapture=fc - fo, ownAtCapture={k: atc[k] for k in ('x', 'y', 'mode', 'status', 'building')},
                path=path, tribesAfterCapture=m['tribesAfterCapture'], frameBattleEnd=end, logEnd=m['logEnd'],
                gameOver=m['gameOver'], afterTsg=str((d / 'after.tsg').relative_to(WORK.parent)) if (d / 'after.tsg').exists() else None,
                pngs=sorted(str(p.relative_to(WORK.parent)) for p in d.glob('*.png') if p.stem in ('before', 'after-surrender', 'selected', 'captured', 'summary', 'after-ok')))


out['surrenderCapture'] = [surrender_rep(d) for d in sorted(WORK.glob('capture/surrender/rep*')) if (d / 'meta.json').exists()]
cr = WORK / 'capture/reenter-crash'
if (cr / 'game.log').exists():
    out['reenterCrash'] = dict(run='8-combat/capture/reenter-crash', note='после сдачи игрока и конца боя (здания племени 1, владелец 0) — вход в провинцию 25 из Realm: SIGSEGV',
                               crash=[l.strip() for l in (cr / 'game.log').read_text(errors='replace').splitlines() if 'CRASH' in l][:6])
(REPO / 'stages/8-combat/out/records/capture.json').write_text(json.dumps(out, ensure_ascii=False, indent=1) + '\n')
print(len(out['battles']), 'боёв;', 'gameover:', bool(out['gameover']))
