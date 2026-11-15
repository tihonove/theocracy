#!/usr/bin/env python3
"""Сводка записей эталона (кусок В) → stages/9-magic/out/records/{spells,mana}.json (малые срезы для тестов порта).

  python3 -I stages/9-magic/src/records.py            # все записи work/9-magic/spells/*/rep*/, mana/ и ceremony/
  python3 -I stages/9-magic/src/records.py c-moon1    # одна, подробно в stdout

По trace.jsonl (MTracer) для каждого объекта заклинания: кадр вставки в ufoList (первый кадр − (frame − 1)), кадр списания
маны (выход из фазы 0 — Spell_Finish), списано (Δмана сферы в этот кадр), опыт жреца (Δxp), концентрация = списание −
вставка, смены фаз [кадр, фаза, frame], кадр исчезновения объекта. Удары: падения HP людей; «ближний бой» — если в том же
кадре у человека другого племени опыт вырос ровно на урон (или урон + 100 за убийство, combat.md §5); остальное — магия.
"""
import json, sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
from mlib import WORK, REPO

OUT = REPO / 'stages/9-magic/out/records'
SPH = ['sun', 'moon', 'stars', 'nature', 'soul']
NAMES = {1: 'Sun1', 2: 'Sun2', 3: 'Sun3', 4: 'Sun4', 5: 'Sun5', 6: 'Sun6', 7: 'Moon1', 8: 'Moon2', 9: 'Moon3', 10: 'Moon4',
         11: 'Moon5', 12: 'Moon6', 13: 'Stars1', 14: 'Stars2', 15: 'Stars3', 16: 'Stars4', 17: 'Stars5', 18: 'Stars6',
         19: 'Nature1', 20: 'Nature2', 21: 'Nature3', 22: 'Nature4', 23: 'Nature5', 24: 'Nature6', 25: 'Soul1', 26: 'Soul2',
         27: 'Soul3', 28: 'Soul4', 29: 'Soul5', 30: 'Soul6'}
WATCH = ('magicRes', 'meleeRes', 'missileRes', 'bonus', 'att', 'def', 'matt', 'mdef', 'stun', 'blind', 'hide', 'tribe', 'caste',
         'effSpell')


def load(p):
    return [json.loads(l) for l in open(p)]


def spells(rows):
    life = {}
    cur = {}
    for r in rows:
        f = r['f']
        seen = set()
        for x in r['spells']:
            k = (x['ptr'], x['no'])
            if k in cur:
                L0 = cur[k]
                lp, lf = L0['phases'][-1][1], L0['lastPf']
                if x['phase'] < lp or (x['phase'] == lp and x['pf'] < lf) or f - L0['last'] > 40:
                    del cur[k]          # тот же адрес — новый объект
            if k not in cur:
                L = dict(no=x['no'], name=NAMES.get(x['no']), caster=x['caster'], target=x['target'], cost=x['cost'],
                         anim=x['anim'], sphere=x['sphere'], firstSeen=f, firstFrame=x['pf'], firstPhase=x['phase'],
                         target_px=[x['tx'], x['ty']], phases=[], last=f)
                if x['phase'] == 0:
                    L['inserted'] = f - (x['pf'] - 1)
                cur[k] = L
                life[(k, f)] = L
            L = cur[k]
            seen.add(k)
            if not L['phases'] or L['phases'][-1][1] != x['phase']:
                L['phases'].append([f, x['phase'], x['pf']])
            L['last'] = f
            L['lastPf'] = x['pf']
            L['total'] = x['total']
            L['cancelled'] = x['cancelled']
        for k in list(cur):
            if k not in seen and f - cur[k]['last'] > 40:
                del cur[k]
    return list(life.values())


def frame_index(rows):
    return {r['f']: r for r in rows}


def analyse(rows, meta):
    pr = meta['priest']
    idx = frame_index(rows)
    fs = [r['f'] for r in rows]
    sp = spells(rows)
    for L in sp:
        fin = next((p[0] for p in L['phases'] if p[1] != 0), None)
        L['finish'] = fin
        if fin and fin in idx and fin - 1 in idx:
            a, b = idx[fin - 1], idx[fin]
            L['spent'] = a['mana']['0'][L['sphere']] - b['mana']['0'][L['sphere']] if L['sphere'] < 5 else 0
            c0, c1 = a['men'].get(str(L['caster'])), b['men'].get(str(L['caster']))
            L['casterXp'] = [c0['xp'], c1['xp']] if c0 and c1 else None
        if fin and 'inserted' in L:
            L['concentration'] = fin - L['inserted']
        L['gone'] = L['last'] + 1 if L['last'] < fs[-1] else None
    hits, changes = [], []
    prev = None
    for r in rows:
        if prev and r['f'] == prev['f'] + 1:
            drops = []
            gains = {}
            for i, v in r['men'].items():
                p = prev['men'].get(i)
                if not p:
                    continue
                if v['xp'] > p['xp']:
                    gains[i] = v['xp'] - p['xp']
                if v['hp'] < p['hp']:
                    drops.append((i, p['hp'] - v['hp']))
                for k in WATCH:
                    if v.get(k) != p.get(k):
                        changes.append([r['f'], int(i), k, p.get(k), v.get(k)])
                if v['hp'] > p['hp'] and not (v['xp'] > p['xp']):
                    hits.append(dict(f=r['f'], man=int(i), tribe=v['tribe'], hp=[p['hp'], v['hp']], d=v['hp'] - p['hp'], kind='heal'))
            for i, d in drops:
                v, p = r['men'][i], prev['men'][i]
                melee = None
                for j, g in gains.items():
                    if r['men'][j]['tribe'] != v['tribe'] and j != str(pr) and (g == d or g >= d + 100 or (p['hp'] - d <= 0 and g >= 100)):
                        melee = int(j)
                        break
                hits.append(dict(f=r['f'], man=int(i), tribe=v['tribe'], caste=v['caste'], hp=[p['hp'], v['hp']], d=-d,
                                 kind='melee' if melee is not None else 'magic', by=melee))
        prev = r
    mana = []
    prev = None
    for r in rows:
        if prev and r['mana']['0'] != prev['mana']['0']:
            mana.append([r['f'], [b - a for a, b in zip(prev['mana']['0'], r['mana']['0'])], r['mana']['0']])
        prev = r
    first = rows[0]['men']
    men0 = {i: {k: v.get(k) for k in ('caste', 'tribe', 'x', 'y', 'hp', 'mhp', 'att', 'def', 'magicRes', 'meleeRes', 'missileRes')}
            for i, v in first.items()}
    last = rows[-1]['men']
    men1 = {i: {k: v.get(k) for k in ('caste', 'tribe', 'x', 'y', 'hp', 'mhp', 'xp', 'att', 'def', 'magicRes', 'meleeRes',
                                      'missileRes', 'bonus', 'doing')} for i, v in last.items()}
    return dict(frames=[fs[0], fs[-1]], missing=fs[-1] - fs[0] + 1 - len(fs), spells=sp, mana=mana,
                hits=[h for h in hits if h['kind'] != 'melee' or h.get('tribe') != 0 or True], changes=changes,
                menFirst=men0, menLast=men1)


def summarize_spells():
    out = {}
    for D in sorted((WORK / 'spells').glob('*/rep*')):
        if D.parent.name == 'setup' or not (D / 'meta.json').exists() or not (D / 'trace.jsonl').exists():
            continue
        meta = json.loads((D / 'meta.json').read_text())
        rows = load(D / 'trace.jsonl')
        if not rows:
            continue
        a = analyse(rows, meta)
        rid = f'{D.parent.name}/{D.name}'
        out[rid] = dict(id=meta['id'], rep=meta['rep'], desc=meta['desc'], start=meta['start'], priest=meta['priest'],
                        sphere=meta['sphere'], high=meta['high'], ok=meta['ok'], error=meta.get('error'),
                        frameEnter=meta.get('frameEnter'), manaEnter=meta.get('manaEnter'), manaEnd=meta.get('manaEnd'),
                        steps=meta['steps'], foe=meta.get('foe'), own=meta.get('own'), **a)
    return out


def brief(rid, r):
    print(f"== {rid}: {r['desc']}  ok={r['ok']} кадры {r['frames']} пропусков {r['missing']}")
    for st in r['steps']:
        print('  шаг', st['f'], st['kind'], st.get('cmd') or st.get('key'), st.get('target') or st.get('men') or '')
    for L in r['spells']:
        print('  spell', L['name'], 'жрец', L['caster'], 'цель', L['target'], 'цена', L['cost'], 'вставка', L.get('inserted'),
              'списание', L.get('finish'), 'конц.', L.get('concentration'), 'списано', L.get('spent'), 'опыт', L.get('casterXp'),
              'фазы', L['phases'], 'исчез', L.get('gone'), 'total', L.get('total'), 'отмена', L.get('cancelled'))
    for m in r['mana']:
        print('  мана', *m)
    mg = [h for h in r['hits'] if h['kind'] != 'melee']
    print('  удары магии/лечение:', len(mg))
    for h in mg[:80]:
        print('   ', h['f'], h['man'], 'пл.', h['tribe'], h['hp'], h['d'], h['kind'])
    for c in r['changes'][:60]:
        print('  изм.', *c)


if __name__ == '__main__':
    allr = summarize_spells()
    if len(sys.argv) > 1:
        for rid, r in allr.items():
            if rid.split('/')[0] in sys.argv[1:]:
                brief(rid, r)
    else:
        OUT.mkdir(parents=True, exist_ok=True)
        (OUT / 'spells.json').write_text(json.dumps(allr, ensure_ascii=False, separators=(',', ':')) + '\n')
        print(len(allr), 'записей →', OUT / 'spells.json')
        mana = {}
        for part in ('inflow', 'sacrifice'):
            for D in sorted((WORK / 'mana' / part).glob('rep*')):
                m = json.loads((D / 'meta.json').read_text())
                m.pop('run', None)
                mana[f'{part}/{D.name}'] = m
        cer = WORK / 'ceremony' / 'result.json'  # src/ceremony.py: m-ceremony (до, после, через 3 с, второй щелчок)
        if cer.exists():
            mana['ceremony/rep1'] = json.loads(cer.read_text())
        (OUT / 'mana.json').write_text(json.dumps(mana, ensure_ascii=False, separators=(',', ':')) + '\n')
        print(len(mana), 'записей →', OUT / 'mana.json')


def md_table(allr):
    """Строки таблицы для scenarios.md: запись → заклинание (по объекту): цена/списано/опыт/концентрация/фазы/удары."""
    lines = []
    for rid, r in allr.items():
        for L in r['spells']:
            if L.get('finish') is None and L.get('concentration') is None:
                continue
            ph = ' → '.join(f"{p[1]}@{p[0]}" for p in L['phases'])
            mg = [h for h in r['hits'] if h['kind'] == 'magic' and L.get('finish') and h['f'] >= L['finish']
                  and (L.get('gone') is None or h['f'] <= L['gone'] + 1)]
            ds = sorted({-h['d'] for h in mg})
            lines.append(f"| {rid.split('/')[0]} | {L['name']} | {L['cost']} | {L.get('spent')} | "
                         f"{L['casterXp'][1] - L['casterXp'][0] if L.get('casterXp') else '—'} | {L.get('concentration')} | {ph}"
                         f"{' → нет@' + str(L['gone']) if L.get('gone') else ''} | {len(mg)}: {ds[:6]} |")
    return lines
