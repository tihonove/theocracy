#!/usr/bin/env python3
"""Этап 47, замечание 21: выжимка записи эталона (work/47-feedback-9/<id>) в небольшой JSON для сценарного теста порта
(port/tests/data/feedback-47-<id>.json; тест — port/tests/feedback-47-oracle.test.ts).

  python3 -I stages/47-feedback-9/src/digest21.py <id>…

Фаза Realm: сохранение начала (путь от work/ + sha256), сутки from/to и «события» — сутки, где менялось логово или его люди
(внутри, места, назначенные, люди: номер, каста, здание, командир, место работы у cWorker, +0xfc) или где таймер обучения /
рождения шёл не на −1 сутки (сброс, остановка), плюс последние сутки. Фаза провинции: сохранение начала, действие, число
кадров, первый кадр «внутри» и состояние в первом и последнем кадре.
"""
import hashlib, json, sys
from pathlib import Path

MAIN = Path.home() / 'workspace/theocracy'
WORK = MAIN / 'work/47-feedback-9'
REPO = Path(__file__).resolve().parents[3]
OUT = REPO / 'port/tests/data'
WORKERS = (25, 29, 30)  # касты cWorker с полем +0x20c
DAY = 86400
TRACE_FRAMES = 12  # кадров с кадра входа в выжимке записи «с кадра 0»


def rec(r):
    L = r['lair']
    men = sorted([int(i), v['caste'], v['building'], v['leader'], v['work'] if v['caste'] in WORKERS else 0, v['reason']]
                 for i, v in r['men'].items() if v.get('hp', 1) > 0 and v.get('tribe', 0) == 0
                 and (v['caste'] in (28, 30) or v['building'] == L['index'] or v.get('work') == L['index']))  # как olib21.snap
    return {'inside': L['inside'], 'slots': [x for x in L['slots'] if x], 'as': {str(k): v for k, v in sorted(L['as'].items(), key=lambda kv: int(kv[0]))},
            'men': men, 'learnTimer': L['learnTimer'], 'birthTimer': L['birthTimer']}


def body(x):
    return {k: v for k, v in x.items() if k not in ('learnTimer', 'birthTimer')}


def realm_events(rows, d0):
    """События: изменилось логово/люди, или ход таймера (разность за сутки) стал другим, плюс первые и последние сутки."""
    out, prev, pdelta = [], None, None
    days = sorted(rows)
    for d in days:
        x = rec(rows[d])
        delta = None if prev is None else tuple((x[t] or 0) - (prev[t] or 0) for t in ('learnTimer', 'birthTimer'))
        if prev is None or body(x) != body(prev) or delta != pdelta or d == days[-1]:
            out.append({'d': d - d0, **x})
        prev, pdelta = x, delta
    return out


def sha(p):
    return hashlib.sha256(p.read_bytes()).hexdigest()


def digest(sid):
    D = WORK / sid
    meta = json.loads((D / 'meta.json').read_text())
    phases = []
    for k, ph in enumerate(meta['phases']):
        save = D / ph['save']
        base = {'kind': ph['kind'], 'save': {'file': f'47-feedback-9/{sid}/{ph["save"]}', 'sha256': sha(save)}}
        if ph['kind'] == 'realm':
            rows = {r['d']: r for r in map(json.loads, open(D / f'{k:02d}-realm.jsonl'))}
            phases.append({**base, 'from': ph['from'], 'to': ph['to'], 'events': realm_events(rows, ph['from'])})
        else:
            rows = [json.loads(l) for l in open(D / f'{k:02d}-prov.jsonl')]
            inside = next((r['f'] - ph['enterFrame'] for r in rows if r['lair']['inside']), None)
            asg = next((r['f'] - ph['enterFrame'] for r in rows if r['lair']['as']), None)
            # кадры «+» мышью: где выросло число назначенных (сумма по кастам) — по одному «+» на прирост
            plus, prev_n = [], sum(rows[0]['lair']['as'].values())
            for r in rows[1:]:
                n = sum(r['lair']['as'].values())
                plus += [r['f'] - ph['enterFrame']] * max(0, n - prev_n)
                prev_n = n
            # сутки входа: записаны (enterDay) или — у ранних записей — начало следующей фазы Realm / end.tsg (в провинции время
            # Realm стоит; после сохранения начала фазы оно шло до входа: окно Save снимает паузу)
            nxt = meta['phases'][k + 1]['from'] if k + 1 < len(meta['phases']) else ph['day']  # последняя: сутки после сохранения
            # act_driver: эталон создал погонщика консолью (`man lamadriver 0 1`) — номер и клетка из записи (подмостки теста)
            spawn = None
            if ph.get('act') == 'act_driver':
                i, v = next((i, v) for i, v in rows[-1]['men'].items() if v['caste'] == 30)
                first = next(r['men'][i] for r in rows if i in r['men'])
                spawn = [int(i), first['x'], first['y']]
            # запись с кадра входа (EARLY в oracle21.py): первые кадры — клетки, режим/состояние касты 28/30 (расстановка входа и
            # кто первым идёт в логово, Р9)
            trace = None
            if ph.get('early'):
                trace = [[r['f'] - ph['enterFrame'], sorted([int(i), v['caste'], v['building'], v['x'], v['y'], v['mode'], v['status']]
                          for i, v in r['men'].items() if v['caste'] in (28, 30) and v.get('tribe', 0) == 0 and v.get('hp', 1) > 0)]
                         for r in rows if r['f'] - ph['enterFrame'] <= TRACE_FRAMES]
            phases.append({**base, 'early': bool(ph.get('early')), 'trace': trace, 'spawn': spawn, 'enterDay': ph.get('enterDay', nxt), 'act': ph.get('act'), 'frames': ph['lastFrame'] - ph['enterFrame'], 'firstAssigned': asg, 'plusFrames': plus if ph.get('act') else [],
                           'firstInside': inside, # early: кадр 0 эталона — люди расставлены, первый cProvince::Do ещё не прошёл; у порта вход и первый кадр — один шаг
                           # (AppSession: stepBy(0) после enterProvince, frames = 1) → «первый» снимок — кадр 1
                           'first': rec(next(r for r in rows if r['f'] > ph['enterFrame']) if ph.get('early') else rows[0]), 'last': rec(rows[-1])})
    out = {'id': sid, 'recreate': f'lock python3 -I stages/47-feedback-9/src/oracle21.py run {sid}', 'province': meta['province'],
           'lair': meta['lair'], 'selap': meta.get('selap', {}), 'notes': meta.get('notes', []), 'phases': phases}
    OUT.mkdir(parents=True, exist_ok=True)
    p = OUT / f'feedback-47-{sid}.json'
    p.write_text(json.dumps(out, ensure_ascii=False, separators=(',', ':')) + '\n')
    print(p, p.stat().st_size, 'байт')


if __name__ == '__main__':
    for sid in sys.argv[1:]:
        digest(sid)
