#!/usr/bin/env python3
"""D1: числа в описании игры (этап 1: out/game/*.md, out/summary.md) совпадают с файлами данных игры.

Данные читаются ЗАГРУЗЧИКАМИ ЭТАПА 2 (d1_data.ts → JSON: selap.txt через ini.ts, descr/tribe через dsc.ts).
Числа, которых в файлах нет (параметры каст вшиты в .data бинарника), сверяются с самим бинарником (ELF) — пометка 📖.
Извлечение (каждое — своё правило, чтобы не было «подгонки» по совпадению числа где угодно):
  E1  `КЛЮЧ=число` (и `A/B_X=a/b`, `*_X=…`, `…X=…`, диапазон `a–b`) → ключ selap.txt / mvos.cfg;
  E2  таблица зданий buildings.md: стоимость Д/К/Др, мест, склад → <ПРЕФИКС>_WOOD/STONE/JEWEL/ROOM_FOR_PEOPLE/STORING_CAPACITY;
  E3  таблица заклинаний magic.md: мана → <Сфера><n>_MannaCost, числа «что делает» → значения ключей <Сфера><n>_*;
  E4  таблицы каст units.md и combat.md → запись касты в .data theocracy.real (14×u32), 📖;
  E5  сроки обучения units.md «`X_*` a/b/c» → X_LEARN_IN_DAYS_IN_SMALL/MIDDLE/BIG;
  E6  числа tribeN.dsc в ai.md/units.md → поля TRIBE_FIELDS загрузчика.
Выход: out/parts/d1-numbers.tsv; итог — сколько сверено/сошлось. FAIL — если есть несовпадение, не внесённое в KNOWN
(известные — с объяснением, ⚠️), или число E1 без источника нигде.

    python3 stages/3-cross-check/src/b-check/d1_numbers.py      (сам зовёт node d1_data.ts)
"""
import json, re, subprocess, sys
from pathlib import Path
import declib as D

GAME_MD = sorted((D.S1 / 'game').glob('*.md')) + [D.S1 / 'summary.md']
# известные несовпадения: (правило, ключ/что) → объяснение. Если несовпадение исчезло — FAIL «устарело».
KNOWN = {
    ('E3', 'Vampire1_MannaCost'): 'в selap 10, в описании «0»: описание утверждает «сфера 5 — маны не тратят» (magic.md) 📖 — '
                                  'но ключ читается в таблицу цен (cApplication.c:2750); тратится ли цена у сферы 5 — ❓; в описании указать оба числа (discrepancies.md#d-7)',
    ('E3', 'Vampire2_MannaCost'): 'то же, что Vampire1',
}

rows = []
def add(rule, file, what, desc, data, src, ok, note=''):
    rows.append(dict(rule=rule, file=file, what=what, desc=str(desc), data=str(data), src=src, ok=ok, note=note))


def num(s):
    s = s.strip().replace('−', '-')
    try: return float(s) if '.' in s else int(s)
    except ValueError: return None


def main():
    out = D.WB / 'd1-data.json'
    p = subprocess.run(['node', str(D.HERE / 'd1_data.ts'), str(out)], capture_output=True, text=True)
    if p.returncode: print(p.stdout, p.stderr); print('FAIL'); sys.exit(1)
    data = json.load(open(out))
    selap = data['selap']; tribes = data['tribes']
    flat = {}
    for g, kv in selap.items():
        for k, v in kv.items(): flat[k] = (g, v.strip())
    mvos = {}
    for line in open(D.GAME / 'mvos.cfg'):
        if '=' in line: k, v = line.strip().split('=', 1); mvos[k] = v
    lits = set()
    for b in ('theocracy.real', 'libmvos.so.0.9'):
        for f in (D.W1 / 'decomp' / b).rglob('*.c'):
            lits.update(re.findall(r'"([A-Za-z0-9_]+)"', f.read_text(errors='replace')))

    texts = {f.name: f.read_text() for f in GAME_MD}

    # ---------- E1: КЛЮЧ=число
    seen = set()
    SLASH = {  # явное раскрытие «/»-форм (их немного; общий разбор неоднозначен)
        'HOSPITAL1/2/3_Heals': ['HOSPITAL1_Heals', 'HOSPITAL2_Heals', 'HOSPITAL3_Heals'],
        'HOSPITAL2/3_Heals': ['HOSPITAL2_Heals', 'HOSPITAL3_Heals'],
        'GOLDMINE_/JADEMINE_STARTRESOURCE': ['GOLDMINE_STARTRESOURCE', 'JADEMINE_STARTRESOURCE'],
        'SLAVE_GOLD/JADE_HOURS': ['SLAVE_GOLD_HOURS', 'SLAVE_JADE_HOURS'],
        'MINER_GOLD/JADE_HOURS': ['MINER_GOLD_HOURS', 'MINER_JADE_HOURS'],
        'PYRAMIDA1_WOOD/STONE/JEWEL': ['PYRAMIDA1_WOOD', 'PYRAMIDA1_STONE', 'PYRAMIDA1_JEWEL'],
        'PAP1…5_LEARN_IN_DAYS_IN_SMALL/BIG': [],   # раскрывается правилом E5
    }
    rx = re.compile(r'`?((?:[A-Za-z0-9_*…<>]|/(?=[A-Za-z0-9_]))+)`?\s?=\s?`?(-?[0-9][0-9.]*(?:/-?[0-9]+)*(?:–[0-9]+)?)')
    for fn, t in texts.items():
        for m in rx.finditer(t):
            key, val = m.group(1), m.group(2).rstrip('.')
            if not re.search(r'[A-Z]{2}', key) and not re.match(r'(Sun|Moon|Star|Nature|Soul|Vampire)\d', key): continue
            if key.startswith(('0x', 'FUN_', 'DAT_')) or re.fullmatch(r'[A-Z]', key): continue
            if (key, val) in seen: continue
            seen.add((key, val))
            if key in SLASH and not SLASH[key]: continue
            if key in SLASH: keys = SLASH[key]
            elif any(c in key for c in '*…<'):
                pat = re.sub(r'<[a-z]+>', r'\\d+', re.escape(key).replace(r'\*', '.*').replace('…', '.*').replace(r'\<', '<').replace(r'\>', '>'))
                pat = pat if not key.startswith(('…', '*')) else pat
                keys = [k for k in flat if re.fullmatch(pat if not key.startswith('…') else '.*' + pat.lstrip('.*'), k)]
            else: keys = [key]
            vals = val.split('/')
            if '–' in val:
                lo, hi = (num(x) for x in val.split('–'))
                got = [num(flat[k][1]) for k in keys if k in flat]
                ok = bool(got) and min(got) == lo and max(got) == hi
                add('E1', fn, key, val, ', '.join(f'{k}={flat[k][1]}' for k in keys if k in flat) or '—', 'selap.txt (ini.ts)', ok, 'диапазон')
                continue
            if len(vals) == 1: vals = vals * max(1, len(keys))
            for k, v in zip(keys, vals):
                if k in flat:
                    ok = num(flat[k][1]) == num(v)
                    add('E1', fn, k, v, flat[k][1], f'selap.txt [{flat[k][0]}] (ini.ts)', ok)
                elif k.lower() in {x.lower() for x in mvos}:
                    mv = {x.lower(): y for x, y in mvos.items()}[k.lower()]
                    add('E1', fn, k, v, mv, 'mvos.cfg', num(mv) == num(v))
                elif k in lits:
                    add('E1', fn, k, v, '—', 'нет в данных; строка-ключ есть в коде', None, '📖 только в коде (ключ ищется, в selap.txt отсутствует → значение по умолчанию из .data)')
                elif k == 'SPEED':
                    add('E1', fn, k, v, '—', 'не данные игры', None, 'параметр запуска эталона (`0-oracle/out/README.md`: `--speed K`, такт ×K), а не ключ файла данных')
                else:
                    add('E1', fn, k, v, '—', 'нет ни в данных, ни в строках кода', False, 'источник не найден')
            if not keys:
                add('E1', fn, key, val, '—', 'шаблон не нашёл ключей', False)

    # ---------- E2: таблица зданий
    BLD = {
        'cBld_Farm1': [['FARM1', 'FARM2', 'FARM3']], 'cBld_Ranch': [['RANCH', 'BOATHOUSE']], 'cBld_Hut': [['HUT']],
        'cBld_Quarry': [['QUARRY', 'GOLDMINE', 'JADEMINE']], 'cBld_Goldsmith1': [['GOLDSMITH']], 'cBld_Blacksmith': [['BLACKSMITH']],
        'cBld_Armourer': [['H_ARMOURER']], 'cBld_Store1': [['STORE1', 'STORE2', 'STORE3']], 'cBld_Mstore': [['MSTORE']],
        'cBld_Hosp1': [['HOSPITAL1', 'HOSPITAL2', 'HOSPITAL3']],
        'cBld_School1/2/3': [['SCHOOLA1', 'SCHOOLA2', 'SCHOOLA3'], ['SCHOOLB1', 'SCHOOLB2', 'SCHOOLB3']],
        'cBld_Barrack1': [['BARRACKA1', 'BARRACKA2', 'BARRACKA3'], ['BARRACKB1', 'BARRACKB2', 'BARRACKB3']],
        'cBld_PyramidA1': [['PYRAMID%s1' % s, 'PYRAMID%s2' % s] for s in 'ABCDE'],
        'cBld_Jaguarlair': [['JLAIR', 'LLAIR']], 'cBld_Bossbld': [['PALACE']], 'cBld_Mhut1…4': [['MHUT1', 'MHUT2', 'MHUT3', 'MHUT4']],
        'cBld_Scroll': [['SCROLLHOUSE', 'ORACLE', 'RINGBLD', 'VAMPIREHOUSE', 'MONSTA']],
    }
    for line in texts['buildings.md'].splitlines():
        if not line.startswith('| ') or line.count('|') < 8: continue
        cells = [c.strip() for c in line.strip('|').split('|')]
        first = re.search(r'`(cBld_[^`]+)`', cells[1])
        if not first or first.group(1) not in BLD: continue
        series = BLD[first.group(1)]
        for col, kinds in ((3, ('WOOD', 'STONE', 'JEWEL')), (4, ('ROOM_FOR_PEOPLE',)), (5, ('STORING_CAPACITY',))):
            cell = cells[col]
            parts = [re.sub(r'^[AB]:\s*', '', x.strip()) for x in cell.split('·')]
            ser = series if len(parts) == len(series) else [sum(series, [])] if len(parts) == 1 else series
            if len(parts) == 1 and len(series) > 1 and col == 3: ser = series; parts = parts * len(series)   # пирамиды: одна строка цен на все сферы
            if len(parts) == 1 and len(series) > 1 and col == 4: ser = series; parts = parts * len(series)
            for prefs, part in zip(ser, parts):
                items = [x.strip() for x in re.split(r';' if col == 3 else r'[;/]', part)]
                if len(items) == 1 and len(prefs) > 1: items = items * len(prefs)
                if len(items) != len(prefs):
                    add('E2', 'buildings.md', f'{first.group(1)} кол.{col}', part, '—', 'разбор таблицы', False, f'{len(items)} значений на {len(prefs)} зданий'); continue
                for pref, it in zip(prefs, items):
                    vals = it.split('/') if col == 3 else [it]
                    if it in ('—', '–', ''): vals = ['–'] * len(kinds)
                    for kind, v in zip(kinds, vals):
                        k = f'{pref}_{kind}'
                        if v in ('–', '—'):
                            # прочерк — не число: «ключа нет (или 0)» считаем отдельной категорией, не «совпало»
                            ok = 'dash' if (k not in flat or num(flat[k][1]) == 0) else False
                            add('E2', 'buildings.md', k, '–', flat.get(k, ('', 'нет ключа'))[1], 'selap.txt [Buildings] (ini.ts)', ok, 'прочерк = ключа нет')
                        else:
                            add('E2', 'buildings.md', k, v, flat.get(k, ('', 'нет ключа'))[1], 'selap.txt [Buildings] (ini.ts)', k in flat and num(flat[k][1]) == num(v))

    # ---------- E3: заклинания
    SPH = {'Sun': 'Sun', 'Moon': 'Moon', 'Stars': 'Star', 'Nature': 'Nature', 'Soul': 'Soul', 'Vampire': 'Vampire'}
    for line in texts['magic.md'].splitlines():
        m = re.match(r'\| `cSpell_(Sun|Moon|Stars|Nature|Soul|Vampire)(\d)` \|[^|]*\|[^|]*\| (\d+) \| (.*) \|$', line)
        if not m: continue
        s = SPH[m.group(1)] + m.group(2)
        k = s + '_MannaCost'
        ok = k in flat and num(flat[k][1]) == int(m.group(3))
        kn = KNOWN.get(('E3', k))
        add('E3', 'magic.md', k, m.group(3), flat.get(k, ('', 'нет ключа'))[1], 'selap.txt [Spell_Cost_And_ConcTime]', ok if not kn else ('known' if not ok else 'устарело'), kn or '')
        vals = {num(v): kk for kk, (g, v) in flat.items() if kk.startswith(s + '_')}
        eff = re.sub(r'`[^`]*`|\(FUN_[^)]*\)|\+0x[0-9a-f]+|«[^»]*»', ' ', m.group(4))
        for n in re.findall(r'(?<![\w.])[+−-]?\d+(?![\w.])', eff):
            v = num(n.replace('+', ''))
            hit = vals.get(v) or vals.get(abs(v) if isinstance(v, int) else v) or vals.get(-v if isinstance(v, int) else v)
            add('E3', 'magic.md', f'{s}: «{n}» в «{m.group(4)[:40]}»', n, hit and f'{hit}={flat[hit][1]}' or '—', 'selap.txt [Spell_*] (ini.ts)', bool(hit),
                '' if hit else 'числа нет среди значений ключей этого заклинания')

    # ---------- E4: касты (.data)
    e = D.elf('theocracy.real')
    def rec(base): return [e.i32(base + 4 * i) for i in range(14)]
    def pair(c):
        c = c.replace('—', '').strip()
        if not c: return None
        a = [num(x) for x in c.split('→')]
        return a if len(a) == 2 else a * 2
    for line in texts['units.md'].splitlines():
        m = re.match(r'\| (\d+) \| `(cMan_\w+)` \|' + r'([^|]*)\|' * 3 + r' (\d+) \| ([\d→]+) \| ([\d→]+) \| ([\d→]+) \| ([\d→]+) \| (\d+) \| (\d+) \| ([0-9a-f]{8}) \|', line)
        if not m: continue
        body = D.body('theocracy.real', int(m.group(13), 16)) or ''
        sp = re.search(r'if \(0xfa < (\w+)\)', body)
        base = None
        if sp:
            a = re.search(re.escape(sp.group(1)) + r' = DAT_([0-9a-f]{8});', body)
            base = int(a.group(1), 16) if a else None
        if base is None:
            add('E4', 'units.md', m.group(2), 'запись', '—', f'инициализатор {m.group(13)}', False, 'не найдена скорость (0xfa < …)'); continue
        r = rec(base)
        want = [int(m.group(6)), *pair(m.group(7)), *pair(m.group(8)), *pair(m.group(9)), *pair(m.group(10)), int(m.group(11)), int(m.group(12))]
        got = [r[0], r[2], r[6], r[1], r[5], r[3], r[7], r[4], r[8], r[9], r[10]]
        names = ['скор', 'HP0', 'HP1', 'ST0', 'ST1', 'ATT0', 'ATT1', 'DEF0', 'DEF1', 'обзор', 'сопр']
        for nm, w, g in zip(names, want, got):
            add('E4', 'units.md', f'{m.group(2)} {nm}', w, g, f'.data 0x{base:x} (theocracy.real, 📖)', w == g)
    for line in texts['combat.md'].splitlines():
        m = re.match(r'\| [^|`]*`(cMan_\w+)` \| (\d+) \| ([\d→]+) \| ([\d→]+) \| ([\d→]+) \| ([\d→]+) \| ([—\d]+) \|[^|]*\| `([0-9a-f]{8})` 📖 \|', line)
        if not m: continue
        base = int(m.group(8), 16); r = rec(base)
        want = [int(m.group(2)), *pair(m.group(3)), *pair(m.group(4)), *pair(m.group(5)), *pair(m.group(6))]
        got = [r[0], r[2], r[6], r[1], r[5], r[3], r[7], r[4], r[8]]
        for nm, w, g in zip(['скор', 'HP0', 'HP1', 'ST0', 'ST1', 'ATT0', 'ATT1', 'DEF0', 'DEF1'], want, got):
            add('E4', 'combat.md', f'{m.group(1)} {nm}', w, g, f'.data 0x{base:x} (theocracy.real, 📖)', w == g)
        if m.group(7) != '—':
            add('E4', 'combat.md', f'{m.group(1)} дальность', m.group(7), r[11], f'.data 0x{base + 0x2c:x} (запись+0x2c, 📖)', int(m.group(7)) == r[11])

    # ---------- E5: обучение «`X_*` a/b/c»
    for m in re.finditer(r'`([A-Z]+)_\*` (\d+)/(\d+)/(\d+)', texts['units.md']):
        for size, v in zip(('SMALL', 'MIDDLE', 'BIG'), m.group(2, 3, 4)):
            k = f'{m.group(1)}_LEARN_IN_DAYS_IN_{size}'
            add('E5', 'units.md', k, v, flat.get(k, ('', 'нет ключа'))[1], 'selap.txt [Education] (ini.ts)', k in flat and num(flat[k][1]) == int(v))
    m = re.search(r'`PAP1…5_LEARN_IN_DAYS_IN_SMALL/BIG` = (\d+)/(\d+)', texts['units.md'])
    if m:
        for i in range(1, 6):
            for size, v in (('SMALL', m.group(1)), ('BIG', m.group(2))):
                k = f'PAP{i}_LEARN_IN_DAYS_IN_{size}'
                add('E5', 'units.md', k, v, flat.get(k, ('', 'нет ключа'))[1], 'selap.txt [Education] (ini.ts)', k in flat and num(flat[k][1]) == int(v))

    # ---------- E6: tribe*.dsc
    T1 = {'армия': 'capitalDefenders', 'затухание': 'defenceFalloffDays', 'рост': 'armyGrowth', 'дипломатия': 'diplomacyTactic', 'мир': 'peacePricePerProvince', 'союз': 'alliancePricePerProvince'}
    m = re.search(r'`tribe1\.dsc` \(Axocopan\): (.*)\.', texts['ai.md'])
    if m:
        for w, v in re.findall(r'(\w+) (\d+)', m.group(1)):
            f = T1.get(w); g = tribes['tribe1.dsc'].get(f)
            add('E6', 'ai.md', f'tribe1.dsc {f}', v, g, 'descr/tribe/tribe1.dsc (dsc.ts)', g == int(v))
    T6 = {'кавалерия': 'armyHorseman', 'мушкетёры': 'armyMusketeer', 'Кортес': 'armyCortes', 'пушки': 'armyCannon', 'иезуиты': 'armyCatholicPriest'}
    m = re.search(r'tribe6\.dsc` армия = (.*?) \(веса\)', texts['units.md'])
    if m:
        for w, v in re.findall(r'(\w+) (\d+)', m.group(1)):
            f = T6.get(w); g = tribes['tribe6.dsc'].get(f)
            add('E6', 'units.md', f'tribe6.dsc {f}', v, g, 'descr/tribe/tribe6.dsc (dsc.ts)', g == int(v))

    # ---------- итог
    fails = [r for r in rows if r['ok'] is False]
    stale = [r for r in rows if r['ok'] == 'устарело']
    D.OUT.mkdir(parents=True, exist_ok=True)
    with open(D.OUT / 'd1-numbers.tsv', 'w') as f:
        f.write('правило\tфайл описания\tчто\tв описании\tв данных\tисточник\tитог\tпримечание\n')
        for r in rows:
            st = {True: 'совпало', False: 'НЕТ', None: 'без источника в данных', 'known': '⚠️ известно', 'устарело': 'УСТАРЕЛО',
                  'dash': 'прочерк ↔ ключа нет'}[r['ok']]
            f.write('\t'.join([r['rule'], r['file'], r['what'], r['desc'], r['data'], r['src'], st, r['note']]) + '\n')
    from collections import Counter
    c = Counter((r['rule'], {True: 'совпало', False: 'НЕТ', None: 'без источника', 'known': 'известно', 'устарело': 'устарело',
                             'dash': 'прочерк ↔ ключа нет'}[r['ok']]) for r in rows)
    for k in sorted(c): print(k[0], k[1], c[k])
    nd = sum(1 for r in rows if r['ok'] == 'dash')
    print(f'всего строк: {len(rows)}, из них прочерков «ключа нет» (не числа): {nd}; чисел: {len(rows) - nd}; '
          f'сошлось: {sum(1 for r in rows if r["ok"] is True)}; известных расхождений: '
          f'{sum(1 for r in rows if r["ok"] == "known")}; без источника в данных: {sum(1 for r in rows if r["ok"] is None)}; НЕ сошлось: {len(fails)}')
    for r in fails + stale: print('FAIL:', r['rule'], r['file'], r['what'], 'описание', r['desc'], 'данные', r['data'], r['note'])
    print('PASS' if not fails and not stale else 'FAIL')
    sys.exit(1 if fails or stale else 0)


if __name__ == '__main__':
    main()
