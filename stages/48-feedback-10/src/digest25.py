#!/usr/bin/env python3
"""Этап 48: выжимки записей эталона (oracle25.py) для теста порта port/tests/feedback-48-oracle.test.ts.

  python3 -I stages/48-feedback-10/src/digest25.py store nostore   # → port/tests/data/feedback-48-<id>.json

Realm (00-realm.jsonl): по суткам — ГСЧ, склад отрядов игрока, ламы и погонщик (груз, картинка, здание, командир), стройки и
склады (stock, need, ticks, cres, uc, dem), resTotal провинции.
Провинция (01-prov.jsonl; кадры, пропущенные записью, — missing, тест их не смотрит): кадры, где менялось что-то из (здание, груз, картинка) лам и погонщика или запас склада 468, —
от кадра 1 (первый кадр провинции) до lastFrame. Кадр приказа «в склад» у эталона снят после щелчка (+ sleep 0.3 и задержка
ввода) — порт отдаёт приказ на ORDER_LAG кадров раньше (подобрано по первой вошедшей ламе; дальше совпадение покадровое).
Лагерь (звено «г»): склад нового отряда после выхода (meta: unitsAfter) и груз лам в последнем кадре записи.
"""
import hashlib, json, sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
REPO = HERE.parents[2]
WORK = Path.home() / 'workspace/theocracy/work/48-feedback-10'
OUT = REPO / 'port/tests/data'
ORDER_LAG = 10   # кадров: щелчок эталона раньше записанного кадра приказа (подбор по первой вошедшей ламе, ✅ 1160 кадров)


def sha(p):
    return hashlib.sha256(p.read_bytes()).hexdigest()


def men_view(men):
    return {i: [*m['cargo'], m['shape'], m['building'], m['leader']] for i, m in sorted(men.items(), key=lambda x: int(x[0]))}


def digest(name):
    d = WORK / name
    meta = json.loads((d / 'meta.json').read_text())
    rp = next(p for p in meta['phases'] if p['kind'] == 'realm')
    pp = next(p for p in meta['phases'] if p['kind'] == 'prov')
    days = []
    for l in open(d / '00-realm.jsonl'):
        r = json.loads(l)
        days.append({'d': r['d'], 'rng': r['rng'], 'res': r['res'], 'men': men_view(r['men']),
                     'blds': {i: {k: b[k] for k in ('stock', 'need', 'ticks', 'cres', 'uc', 'dem')} for i, b in r['blds'].items()},
                     'units': [u['store'] for u in r['units'] if u['tribe'] == 0]})
    frames, prev = [], None
    rows = [json.loads(l) for l in open(d / '01-prov.jsonl')]
    seen = {r['f'] for r in rows}
    missing = [f for f in range(1, pp['lastFrame'] + 1) if f not in seen]   # кадры, которые запись пропустила (опрос не успел)
    for r in rows:
        if r['f'] < 1 or r['f'] > pp['lastFrame']:
            continue
        v = [{i: [m['building'], *m['cargo'], m['shape']] for i, m in r['men'].items()}, r['blds']['468']['stock']]
        if v != prev:
            frames.append([r['f'], *v])
        prev = v
    order = next((n['storeOrder'] for n in meta['notes'] if isinstance(n, dict) and 'storeOrder' in n), None)
    after = [u for u in pp.get('unitsAfter', []) if u['tribe'] == 0 and u['cap']]
    out = {
        'id': name, 'home': meta['home'],
        'realm': {'save': {'file': f'48-feedback-10/{name}/{rp["save"]}', 'sha256': sha(d / rp['save'])}, 'cmds': rp['cmds'],
                  'from': rp['from'], 'to': rp['to'], 'days': days},
        'prov': {'day': pp['day'], 'lastFrame': pp['lastFrame'], 'order': order and order['frame'] - ORDER_LAG, 'frames': frames, 'missing': missing,
                 'campStore': after[0]['store'] if after else None, 'campCap': after[0]['cap'] if after else None,
                 'lastMen': men_view(rows[-1]['men'])},
    }
    p = OUT / f'feedback-48-{name}.json'
    p.write_text(json.dumps(out, ensure_ascii=False, separators=(',', ':')) + '\n')
    print(p, p.stat().st_size, 'суток', len(days), 'кадров-изменений', len(frames))


SAMPLE = 50   # idle: место рабов — каждый SAMPLE-й записанный кадр и последний (ресурсы, ламы — все изменения)


def digest_idle(name='idle'):
    """4.0: вид провинции без складов, стройка 629 с рабами, гружёные ламы, без приказов — что меняется по кадрам."""
    d = WORK / name
    meta = json.loads((d / 'meta.json').read_text())
    ph = meta['phases'][0]
    rows = [json.loads(l) for l in open(d / '01-prov.jsonl')]
    rows = [r for r in rows if 1 <= r['f'] <= ph['lastFrame']]
    seen = {r['f'] for r in rows}
    changes, prev, slaves = [], None, []
    for k, r in enumerate(rows):
        h = r['blds'][str(HUT)]
        lam = {i: [m['building'], m['x'], m['y'], *m['cargo']] for i, m in r['men'].items() if m['caste'] in (28, 30)}
        v = [lam, h['stock'], h['need'], h['ticks'], r['res']]
        if v != prev:
            changes.append([r['f'], *v])
        prev = v
        if k % SAMPLE == 0 or k == len(rows) - 1:
            slaves.append([r['f'], {i: [m['building'], m['x'], m['y'], *m['cargo']] for i, m in r['men'].items()
                                    if m['caste'] == 25 and m['work'] == HUT}])
    out = {'id': name, 'home': meta['home'], 'hut': HUT, 'save': {'file': f'48-feedback-10/{name}/{ph["save"]}', 'sha256': sha(d / ph['save'])},
           'lastFrame': ph['lastFrame'], 'missing': [f for f in range(1, ph['lastFrame'] + 1) if f not in seen],
           'changes': changes, 'slaves': slaves}
    p = OUT / f'feedback-48-{name}.json'
    p.write_text(json.dumps(out, ensure_ascii=False, separators=(',', ':')) + '\n')
    print(p, p.stat().st_size, 'изменений', len(changes), 'проб рабов', len(slaves))


HUT = 629
ORDERS_LAG = 9        # orders: задержка ввода эталона, кадров (подбор по первой вошедшей ламе; store — 10: дрожит на кадр)
PRODUCER_HIT = 464    # orders: щелчок по POS hut попал в соседнюю Hut 464 (журнал: Actual position TD(22,63)), не в 462


def digest_orders(name='orders'):
    """4.0, вторая запись: отряд правым щелчком в стройку 629, затем в Hut 464 — кадры изменений (лама: здание, груз, картинка;
    стройка 629: stock, need)."""
    d = WORK / name
    meta = json.loads((d / 'meta.json').read_text())
    ph = meta['phases'][0]
    rows = [json.loads(l) for l in open(d / '01-prov.jsonl')]
    rows = [r for r in rows if 1 <= r['f'] <= ph['lastFrame']]
    seen = {r['f'] for r in rows}
    frames, prev = [], None
    for r in rows:
        h = r['blds'][str(HUT)]
        v = [{i: [m['building'], *m['cargo'], m['shape']] for i, m in r['men'].items() if m['caste'] in (28, 30)}, h['stock'], h['need']]
        if v != prev:
            frames.append([r['f'], *v])
        prev = v
    orders = []
    for n in meta['notes']:
        for k, v in n.items():
            if isinstance(v, dict) and 'frame' in v:
                orders.append({'frame': v['frame'] - ORDERS_LAG, 'target': PRODUCER_HIT if k == 'producerOrder' else v['target']})
    out = {'id': name, 'home': meta['home'], 'hut': HUT, 'save': {'file': f'48-feedback-10/{name}/{ph["save"]}', 'sha256': sha(d / ph['save'])},
           'lastFrame': ph['lastFrame'], 'missing': [f for f in range(1, ph['lastFrame'] + 1) if f not in seen], 'orders': orders, 'frames': frames}
    p = OUT / f'feedback-48-{name}.json'
    p.write_text(json.dumps(out, ensure_ascii=False, separators=(',', ':')) + '\n')
    print(p, p.stat().st_size, 'кадров-изменений', len(frames))


def digest_storecamp(name='storecamp'):
    """Звено «г» при складах: груз лам перед лагерем и склад нового отряда после выхода."""
    d = WORK / name
    meta = json.loads((d / 'meta.json').read_text())
    ph = meta['phases'][0]
    after = [u for u in ph['unitsAfter'] if u['tribe'] == 0 and u['cap']]
    out = {'id': name, 'home': meta['home'], 'save': {'file': f'48-feedback-10/{name}/{ph["save"]}', 'sha256': sha(d / ph['save'])},
           'menBefore': {i: v['cargo'] for i, v in ph['menBefore'].items()}, 'campStore': after[0]['store'], 'campCap': after[0]['cap']}
    p = OUT / f'feedback-48-{name}.json'
    p.write_text(json.dumps(out, ensure_ascii=False, separators=(',', ':')) + '\n')
    print(p, p.stat().st_size, 'склад отряда', out['campStore'])


if __name__ == '__main__':
    for n in sys.argv[1:]:
        {'idle': digest_idle, 'orders': digest_orders, 'storecamp': digest_storecamp}.get(n, digest)(n)
