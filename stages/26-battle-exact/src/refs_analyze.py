"""Разбор прогона refs_oracle.py: для каждой точки и каждого номера со ссылками (manRefs ≠ 0) — известные держатели
(поля людей по классу, узлы боевого ИИ, объекты осмотра) и остаток (держатель не найден среди известных).
Пишет out/records/c2-manrefs.json (срез для тестов порта) и печатает сводку.

Держатели (📖 notes-manrefs.md):
  cMan +0x9c userCmdMan, +0x10d target, +0x10f attackTarget, +0x187 shooter;
  cMan +0x19c lookAround (cLookAroundInterface*) → +0x39 найденный;
  cFormationLeader (и наследники) +0x213 rangeAttacker, +0x265 найденный встроенного осмотра;
  cMan_ChPriest +0x249 найденный встроенного осмотра; cMan_Jaguar +0x20c хозяин;
  cBattleAI: узлы cAIMan (+0xc).
"""
import json, struct, sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
REPO = HERE.parents[2]
MAIN = Path.home() / 'workspace/theocracy'
OUT = MAIN / 'work/26-battle-exact/refs'
REC = REPO / 'stages/26-battle-exact/out/records'
RAW = 0x280

VT = {0x0831b040: 'cFormationLeader', 0x083d6520: 'cMan_Comm1', 0x083d76e0: 'cMan_Cortes', 0x083dea80: 'cMan_MainKnight',
      0x083e11c0: 'cMan_MainMusketeer', 0x0831af20: 'cHero', 0x083f7640: 'cMan_Archer_Hero', 0x083f6460: 'cMan_Spearman_Hero',
      0x083f4f80: 'cMan_Swordsman_Hero', 0x083d52a0: 'cMan_ChPriest', 0x083c9b20: 'cMan_Jaguar'}
LEADERS = {'cFormationLeader', 'cMan_Comm1', 'cMan_Cortes', 'cMan_MainKnight', 'cMan_MainMusketeer', 'cHero',
           'cMan_Archer_Hero', 'cMan_Spearman_Hero', 'cMan_Swordsman_Hero'}
BASE = {'userCmdMan': 0x9c, 'target': 0x10d, 'attackTarget': 0x10f, 'shooter': 0x187}
POINTS = ['realm0', 'enter', 'end', 'cont', 'won', 'won-saved', 'day1', 'day2', 'day3']


def u16(b, o):
    return struct.unpack_from('<H', b, o)[0]


def men(name):
    p = OUT / f'{name}.men.bin'
    data = p.read_bytes()
    out, k = {}, 0
    while k < len(data):
        i, ptr = struct.unpack_from('<HI', data, k)
        out[i] = (ptr, data[k + 6:k + 6 + RAW])
        k += 6 + RAW
    return out


def heap(name):
    p = OUT / f'{name}.heap.bin'
    if not p.exists():
        return None
    data, segs, k = p.read_bytes(), [], 0
    while k < len(data):
        a, n = struct.unpack_from('<II', data, k)
        segs.append((a, data[k + 8:k + 8 + n]))
        k += 8 + n
    return segs


def read_at(segs, addr, n):
    for a, b in segs or ():
        if a <= addr and addr + n <= a + len(b):
            return b[addr - a:addr - a + n]
    return None


def holders(name, d):
    M = men(name)
    segs = heap(name)
    h = {}

    def add(idx, who):
        if idx:
            h.setdefault(idx, []).append(who)
    for i, (ptr, b) in M.items():
        cls = VT.get(struct.unpack_from('<I', b, 8)[0], 'cMan')
        doing = struct.unpack_from('<i', b, 0x11c)[0]
        tag = f'{i}{"†" if doing == 10 else ""}'
        for f, o in BASE.items():
            add(u16(b, o), f'{tag}.{f}')
        look = struct.unpack_from('<I', b, 0x19c)[0]
        if look:
            lb = read_at(segs, look, 0x40)
            if lb is not None:
                add(u16(lb, 0x39), f'{tag}.lookAround.found')
            else:
                h.setdefault('_lookUnread', []).append(i)
        if cls in LEADERS:
            add(u16(b, 0x213), f'{tag}.rangeAttacker')
            add(u16(b, 0x265), f'{tag}.look.found')
        if cls == 'cMan_ChPriest':
            add(u16(b, 0x249), f'{tag}.look.found')
        if cls == 'cMan_Jaguar':
            add(u16(b, 0x20c), f'{tag}.master')
    ai = d.get('ai')
    if ai:
        for gi, g in enumerate(ai['groups']):
            for ti, t in enumerate(g):
                for x in t:
                    add(x, f'ai.group{gi}.team{ti}')
        for x in ai['collected']:
            add(x, 'ai.collected')
        for k in ('old', 'enemy'):
            for ei, e in enumerate(ai[k]):
                for x in e:
                    add(x, f'ai.{k}{ei}')
        if ai.get('init'):
            for x in ai['init']['men']:
                add(x, 'ai.init.men')
            for t in ai['init']['teams']:
                for x in t:
                    add(x, 'ai.init.team')
    return M, h


def swaps():
    """Повышения в бою по кадрам (frames-refs.jsonl): номер B появился со счётчиком k > 0, а у номера A в том же кадре
    счётчик упал на k (обмен manRefs в Man_CloneAsCaste: A — новый объект, B — призрак)."""
    p = OUT / 'frames-refs.jsonl'
    if not p.exists():
        return []
    out, prev = [], None
    for l in p.read_text().splitlines():
        r = json.loads(l)
        cur = {int(k): v for k, v in r['refs'].items()}
        if prev is not None:
            new = [i for i in cur if i not in prev and cur[i] > 0]
            for b in new:
                k = cur[b]
                cand = [a for a in prev if a != b and prev[a] - cur.get(a, 0) == k]
                if cand:  # номер без «пары» — просто первая ссылка на живого (0 → k), не обмен
                    out.append({'frame': r['f'], 'ghost': b, 'count': k, 'kept': cand})
        prev = cur
    return out


def main():
    res = {'source': 'stages/26-battle-exact/src/refs_oracle.py (c2 этапа 13 в памяти, без Load)', 'points': {}}
    for name in POINTS:
        jp = OUT / f'{name}.json'
        if not jp.exists():
            continue
        d = json.loads(jp.read_text())
        refs = {int(k): v for k, v in d['refs'].items()}
        M, h = holders(name, d)
        ghosts = sorted(i for i, (p, b) in M.items() if struct.unpack_from('<i', b, 0x11c)[0] == 10)
        rows = {}
        bad = []
        for idx in sorted(set(refs) | {k for k in h if isinstance(k, int)}):
            n = refs.get(idx, 0)
            hs = h.get(idx, [])
            rows[idx] = {'refs': n, 'holders': hs}
            if n != len(hs):
                bad.append(idx)
        res['points'][name] = {'frame': d['frame'], 'day': d['day'], 'inProvince': bool(d['curProv']),
                               'ai': bool(d['ai']), 'ghosts': ghosts, 'refs': rows, 'unexplained': bad}
        print(f'== {name}: кадр {d["frame"]}, день {d["day"]}, призраков {len(ghosts)}, номеров со ссылками {len(refs)}, '
              f'не объяснено {len(bad)}')
        for idx in ghosts:
            r = rows.get(idx, {'refs': 0, 'holders': []})
            print(f'   призрак {idx}: refs {r["refs"]} ← {r["holders"]}')
        for idx in bad:
            if idx in ghosts:
                continue
            print(f'   ? {idx}: refs {rows[idx]["refs"]} ← {rows[idx]["holders"]}')
    res['swaps'] = swaps()
    print('обмены счётчиков (повышения) по кадрам:', res['swaps'])
    if '--write' in sys.argv:
        REC.mkdir(parents=True, exist_ok=True)
        (REC / 'c2-manrefs.json').write_text(json.dumps(res, ensure_ascii=False, separators=(',', ':')) + '\n')
    return res


if __name__ == '__main__':
    main()
