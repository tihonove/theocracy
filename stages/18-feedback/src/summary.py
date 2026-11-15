#!/usr/bin/env python3
"""Сводка записей → маленькие производные в git (stages/18-feedback/out/records/) + таблицы для original.md + манифест.

  python3 -I stages/18-feedback/src/summary.py

Берёт <rep>/located.json (locate.py) и ticks.json (rec.py), rate*/ticks.json.
Выход: out/records/<маршрут>.json — по кадру провинции: f, t (мс от первого кадра записи), клетка, dir, doing, frame,
endFrame, stepAcc, кадр спрайта, сдвиг по формуле FUN_080997e0, сдвиг замеренный (точка привязки спрайта − центр клетки),
доля совпавших пикселей; out/records/rate.json — интервалы кадров; out/manifest-records.sha256 — жирное в work/.
"""
import hashlib, json, statistics as st, sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
from olib18 import MAIN, REPO, WORK  # noqa

OUT = REPO / 'stages/18-feedback/out'
REC = OUT / 'records'
ROUTES = ['H-s0.4', 'D-s0.4', 'T-s0.4', 'V-s0.4', 'H']
COLS = ['f', 'tMs', 'x', 'y', 'dir', 'doing', 'frame', 'endFrame', 'stepAcc', 'speed', 'sprite', 'offX', 'offY',
        'measX', 'measY', 'match']


def intervals(ticks):
    return [(b[0] - a[0]) * 1000 for a, b in zip(ticks, ticks[1:]) if b[1] == a[1] + 1]


def stats(d):
    s = sorted(d)
    return dict(n=len(d), mean=round(st.mean(d), 2), sd=round(st.pstdev(d), 2), min=round(s[0], 1),
                p5=round(s[len(s) // 20], 1), median=round(st.median(d), 1), p95=round(s[len(s) * 19 // 20], 1),
                max=round(s[-1], 1))


def steps(fr):
    """Шаги: подряд идущие кадры doing 1 в одной клетке → (клетка, dir, кадров, последовательность frame/stepAcc)."""
    out, cur = [], None
    for o in fr:
        if o['doing'] != 1:
            cur = None
            continue
        k = (o['x'], o['y'])
        if cur is None or cur['cell'] != k:
            cur = dict(cell=k, dir=o['dir'], f0=o['f'], n=0, seq=[])
            out.append(cur)
        cur['n'] += 1
        cur['seq'].append([o['frame'], o['stepAcc'], o['formula'][0], o['formula'][1]])
    return out


def main():
    REC.mkdir(parents=True, exist_ok=True)
    man = []
    allrate = {}
    for r in ROUTES:
        D = WORK / 'rec' / r / 'rep1'
        L = json.loads((D / 'located.json').read_text())
        meta, fr = L['meta'], L['frames']
        t0 = fr[0]['t']
        rows = []
        for o in fr:
            m = o.get('measured') or [None, None]
            rows.append([o['f'], round(1000 * (o['t'] - t0), 1), o['x'], o['y'], o['dir'], o['doing'], o['frame'],
                         o['endFrame'], o['stepAcc'], o['speed'], o['sprite'], o['formula'][0], o['formula'][1], m[0], m[1],
                         o.get('match')])
        walk = [o for o in fr if o['doing'] == 1]
        good = [o for o in walk if o.get('match') is not None and o['match'] >= 0.6 and o['match'] - o['second'] >= 0.2]
        ticks = json.loads((D / 'ticks.json').read_text())
        iv = intervals(ticks)
        fs = [o['f'] for o in fr]
        summ = dict(walkFrames=len(walk), measuredReliable=len(good), agree=sum(o['measured'] == o['formula'] for o in good),
                    disagree=sum(o['measured'] != o['formula'] for o in good),
                    walkAllAgree=sum(o.get('measured') == o['formula'] for o in walk),
                    framesRecorded=len(fr), framesSpan=fs[-1] - fs[0] + 1, frameIntervalMs=stats(iv),
                    steps=[dict(cell=list(s['cell']), dir=s['dir'], f0=s['f0'], frames=s['n'], seq=s['seq']) for s in steps(fr)])
        allrate[r] = summ['frameIntervalMs']
        res = dict(route=r, desc=meta['desc'], speed=meta.get('speed', 1), caste=meta['man']['caste'],
                   man={k: meta['man'][k] for k in ('index', 'name', 'caste', 'speed')}, rect=meta['rect'],
                   calibOffset=meta['calib']['offset'], columns=COLS, frames=rows, summary=summ)
        (REC / f'{r}.json').write_text(json.dumps(res, ensure_ascii=False, separators=(',', ':')) + '\n')
        print(r, {k: v for k, v in summ.items() if k != 'steps'})
        for s in summ['steps']:
            print('   шаг', s['cell'], 'dir', s['dir'], 'кадров', s['frames'], s['seq'])
        for n in ('frames.bin', 'frames.jsonl', 'ticks.json', 'meta.json', 'located.json', 'game.log'):
            if (D / n).exists():
                man.append(D / n)
    for r in ('rate', 'rate-s0.4'):
        p = WORK / 'rec' / r / 'ticks.json'
        if p.exists():
            iv = intervals(json.loads(p.read_text()))
            allrate[r] = stats(iv)
            man.append(p)
    (REC / 'rate.json').write_text(json.dumps(allrate, ensure_ascii=False, indent=1) + '\n')
    print(json.dumps(allrate, ensure_ascii=False, indent=1))
    for n in ('start.tsg', 'setup.json', 'sprites/tribe0.json'):
        man.append(WORK / n if '/' in n else WORK / 'rec' / n)
    lines = [f'{hashlib.sha256(p.read_bytes()).hexdigest()}  {p.relative_to(MAIN / "work")}' for p in man if p.exists()]
    (OUT / 'manifest-records.sha256').write_text('\n'.join(lines) + '\n')


if __name__ == '__main__':
    main()
