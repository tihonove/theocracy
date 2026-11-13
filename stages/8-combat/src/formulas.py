#!/usr/bin/env python3
"""Числа формул по записям эталона (без эталона: читает trace.jsonl маршрутов и боёв, work/8-combat/).

  python3 -I stages/8-combat/src/formulas.py      # → stages/8-combat/out/records/formulas.json + таблица в stdout

Проверки (combat.md §4, §5, «Что проверить в эталоне»; параметры selap — stages/4-balance/out/balance/params.tsv):
  ST-walk  ходьба (mode 0, status 0): раз в 2 кадра ST −= ⌊13·(ST−T)/(STmax−T)⌋, T = STmax·80/100; ниже T не опускается
  ST-rest  покой (mode 6, status 13): раз в 2 кадра ST += 47 (до максимума)
  ST-hit   удар: ST −= 33, пока ST > 50 % (по боям)
  HIT      удар мечника: урон = ATT·(100−DEF)/100, опыт атакующего += урон (+100 за убийство)
Каждое изменение поля в записи сравнивается с формулой; результат — счётчики «сошлось / нет» и примеры расхождений.
"""
import json
from pathlib import Path

HERE = Path(__file__).resolve().parent
REPO = HERE.parents[2]
WORK = Path.home() / 'workspace/theocracy/work/8-combat'
REC = REPO / 'stages/8-combat/out/records'
WALK, MINWALK, REST, HIT, MINHIT = 13, 80, 47, 33, 50
SHOOT = {6: 8, 1: 12}   # лучник — стрела ARROW 8, копейщик — копьё SPEAR 12 (combat.md §4)


def traces():
    for p in sorted(WORK.glob('routes/*/rep*/trace.jsonl')) + sorted(WORK.glob('battles/*/rep*/trace.jsonl')):
        yield p, [json.loads(l) for l in open(p)]


def check():
    res = {k: dict(ok=0, bad=0, examples=[]) for k in ('ST-walk', 'ST-rest', 'ST-floor80', 'ST-hit', 'ST-floor50', 'interval2',
                                                         'HIT-dmg', 'XP-hit', 'XP-kill')}

    def mark(k, good, ex):
        r = res[k]
        r['ok' if good else 'bad'] += 1
        if not good and len(r['examples']) < 8:
            r['examples'].append(ex)

    for p, rows in traces():
        rel = str(p.relative_to(WORK))
        lastchange = {}
        prev = {}
        pf = None
        for r in rows:
            f = r['f']
            men = r['men']
            contiguous = pf is not None and f == pf + 1
            for i, v in men.items():
                q = prev.get(i)
                if q is None or not contiguous or 'mst' not in v:
                    continue
                st, st0, mx = v['st'], q['st'], v['mst']
                T = mx * MINWALK // 100
                if st != st0:
                    if i in lastchange and lastchange[i][0] == f - 2:
                        mark('interval2', True, None)
                    elif i in lastchange and f - lastchange[i][0] == 1:
                        mark('interval2', False, [rel, i, f, lastchange[i][0]])
                    lastchange[i] = (f, st)
                    if q['mode'] == 0 and q['status'] == 0 and v['mode'] == 0 and st < st0 and v['hp'] == q['hp']:
                        exp = st0 - WALK * (st0 - T) // (mx - T) if st0 > T else st0
                        mark('ST-walk', st == exp, [rel, i, f, st0, st, exp])
                    if q['mode'] == 6 and q['status'] == 13 and v['mode'] == 6 and st > st0:
                        mark('ST-rest', st == min(st0 + REST, mx), [rel, i, f, st0, st])
                    if st < st0 and st0 - st == HIT:
                        mark('ST-hit', True, None)
                if q['mode'] == 0 and q['status'] == 0:
                    mark('ST-floor80', st >= T, [rel, i, f, st, T])
                if 'xp' in v and 'xp' in q and v['xp'] > q['xp']:
                    pass
            # удары: у жертвы упал HP, у атакующего (target жертвы) вырос опыт
            if contiguous:
                for i, v in men.items():
                    q = prev.get(i)
                    if not q or 'xp' not in v:
                        continue
                    if v['xp'] > q['xp']:
                        gain = v['xp'] - q['xp']
                        # жертвы в этом кадре (HP упал), кто-то из врагов
                        vict = [(j, prev[j]['hp'] - w['hp'], w) for j, w in men.items()
                                if j in prev and w['tribe'] != v['tribe'] and w['hp'] < prev[j]['hp']]
                        if len(vict) == 1:
                            j, d, w = vict[0]
                            killed = w['hp'] <= 0
                            exp = d + (100 if killed else 0) if not killed else None
                            if killed:
                                # урон последнего удара = min(расчётный, остаток HP)? опыт = урон (расчётный) + 100
                                calc = q['att'] * (100 - prev[j]['def']) // 100
                                mark('XP-kill', gain in (calc + 100, d + 100), [rel, i, f, gain, d, calc])
                            else:
                                mark('XP-hit', gain == d, [rel, i, f, gain, d])
                                if v['caste'] in (26,):
                                    calc = q['att'] * (100 - prev[j]['def']) // 100
                                    mark('HIT-dmg', d == calc, [rel, i, f, d, calc, q['att'], prev[j]['def']])
            prev = men
            pf = f
    REC.mkdir(parents=True, exist_ok=True)
    (REC / 'formulas.json').write_text(json.dumps(res, ensure_ascii=False, indent=1) + '\n')
    for k, r in res.items():
        print(f'{k:12} сошлось {r["ok"]:6}  нет {r["bad"]:4}  {r["examples"][:3]}')


if __name__ == '__main__':
    check()
