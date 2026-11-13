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
(REPO / 'stages/8-combat/out/records/capture.json').write_text(json.dumps(out, ensure_ascii=False, indent=1) + '\n')
print(len(out['battles']), 'боёв;', 'gameover:', bool(out['gameover']))
