#!/usr/bin/env python3
"""Этап 42 (реализатор А, кр. 4): копия stages/26-battle-exact/src/lab_slice.py — срез боёв b32 и c2 этапа 30 и состояния
воспроизведения b42/<состояние> (бой целиком и моменты находок; вид `battle-exact`, адрес — t = кадр момента).
Этап 26, критерий 4: покадровый срез боёв эталона для лаборатории (вид `battle-exact`).

  python3 -I stages/42-battle-exact-2/src/lab_slice_a.py                 # b32, c2p из work/42-battle-exact-2/a/rng/

Вход — жирные записи work/26-battle-exact/rng/<бой>/ (rng_oracle.py run; манифест out/manifest-rng.sha256):
start.tsg, rnd.jsonl (вызовы RandomServer), trace.jsonl (люди по кадрам), meta.json (провинция).
Выход (вне git):
  work/26-battle-exact/lab/<бой>.json — по кадру f (1 … последний полный): ГСЧ {count, x} в том виде, в каком его держит
    порт после кадра f, и люди {номер: [x, y, hp]};
  out/manifest-lab.sha256 — sha256 срезов и start.tsg;
  port/states/battles/<бой>.json — описание состояния каталога лаборатории (start.tsg + срез; раздаёт дев-сервер из work/).
Выравнивание (как tests/lib/rng-battles.ts): вызовы с pf = k — тело кадра k и контрольная сумма кадра k + 1 (последний вызов
pf = k); порт после кадра k ещё не делал контрольную сумму k + 1, значит его ГСЧ = состояние эталона перед последним
вызовом pf = k. Снимок trace f — после тела кадра f; последний снимок — во время выхода, в срез не идёт.
"""
import hashlib, json, sys
from pathlib import Path

REPO = Path(__file__).resolve().parents[3]
MAIN = Path.home() / 'workspace/theocracy'
WORK = MAIN / 'work/42-battle-exact-2/a'
RNG = WORK / 'rng'
LAB = WORK / 'lab'
BATTLES = REPO / 'port/states/battles'
MANIFEST = REPO / 'stages/42-battle-exact-2/out/manifest-lab-a.sha256'
NEED = ('start.tsg', 'rnd.jsonl', 'trace.jsonl', 'meta.json')
# состояние → (бой, кадр момента, описание): находки этапа 42 (stages/42-battle-exact-2/out/part-a-battle-end.md)
STATES = {
    'b32': ('b32', 0, 'бой b32 без подмостков (24 воина игрока против армии Axocopan в 32, Load c1/arr этапа 30) — целиком: '
                      'кадр в кадр до конца (2358), поражение'),
    'b32-box': ('b32', 1799, 'b32, кадр 1799: командир строя Axocopan №462 (с подчинёнными) зажат своими — запрос пути без '
                             'проверки «зажат» (FUN_0809c660 → FUN_08153360(…, 0)): жадный путь 6 шагов, цена шага 18 = 53; '
                             'до этапа 42 порт давал отказ (4) и с этого кадра расходился'),
    'b32-own': ('b32', 2308, 'b32, кадр 2308: последний воин игрока убит (у эталона hostilesPresent 1 → 0 — в кадре 2309, '
                             'флаг считается в начале тела кадра)'),
    'b32-end': ('b32', 2357, 'b32, кадр 2357: последний кадр отсчёта окна итогов (battleStatFrames 1); следующий кадр 2358 — '
                             'конец боя, окно итогов, выход в Realm'),
    'c2p': ('c2p', 0, 'бой c2 сквозной партии этапа 30 (армия Axocopan 6 в 32, before.tsg этапа 30) — целиком, кадр в кадр до '
                      'конца (1458), победа'),
    'c2p-end': ('c2p', 1457, 'c2, кадр 1457: последний кадр отсчёта окна итогов; конец боя — кадр 1458 и у порта, и у эталона '
                             '(З-6 этапа 30 — ошибка счёта кадров в тесте, не порта)'),
}


def sha(p: Path) -> str:
    return hashlib.sha256(p.read_bytes()).hexdigest()


def calls(d: Path) -> list:
    """Вызовы RandomServer после последнего сброса (Load: count 1) — [count, x, pf]."""
    rows = []
    with open(d / 'rnd.jsonl') as f:
        for line in f:
            r = json.loads(line)
            if r['obj'] != 'S':
                continue
            if r['count'] == 1:
                rows = []
            rows.append((r['count'], r['x'] & 0xffffffff, r['pf']))
    return rows


def slice_battle(b: str) -> dict:
    d = RNG / b
    meta = json.loads((d / 'meta.json').read_text())
    cs = calls(d)
    last_of = {}
    for i, (_c, _x, pf) in enumerate(cs):
        last_of[pf] = i
    trace = []
    with open(d / 'trace.jsonl') as f:
        for line in f:
            r = json.loads(line)
            trace.append((r['f'], {k: [m['x'], m['y'], m['hp']] for k, m in r['men'].items()}, r['rng'][0]))
    end = trace[-1][0] - 1
    frames = []
    for f, men, rc in trace:
        if f < 1 or f > end or f not in last_of or last_of[f] < 1:
            continue
        if rc != cs[last_of[f]][0]:  # этап 42: неполный снимок (посреди тела кадра: ГСЧ ещё без контрольной суммы f + 1) — не в срез
            continue
        c, x, _ = cs[last_of[f] - 1]
        frames.append({'f': f, 'rng': [c, x], 'men': men})
    return {'battle': b, 'prov': meta['prov'], 'start': f'42-battle-exact-2/a/rng/{b}/start.tsg', 'last': end,
            'source': 'stages/42-battle-exact-2/src/lab_slice_a.py из work/42-battle-exact-2/a/rng/' + b, 'frames': frames}


def main() -> None:
    LAB.mkdir(parents=True, exist_ok=True)
    BATTLES.mkdir(parents=True, exist_ok=True)
    sliced = {}
    for b in sorted({v[0] for v in STATES.values()}):
        d = RNG / b
        if not all((d / f).exists() for f in NEED):
            print(f'{b}: нет записи {d} — пропуск (снять: rng_a.py run {b})')
            continue
        sl = slice_battle(b)
        out = LAB / f'{b}.json'
        out.write_text(json.dumps(sl, separators=(',', ':')))
        sliced[b] = (sl, out)
        print(f'{b}: провинция {sl["prov"]}, кадров {len(sl["frames"])} (1…{sl["last"]}), {out.stat().st_size} байт')
    lines = []
    for name, (b, t, text) in STATES.items():
        if b not in sliced:
            continue
        sl, out = sliced[b]
        desc = {
            'name': f'b42/{name}',
            'description': f'Этап 42: {text}. Вид battle-exact сверяет каждый кадр с записью эталона (ГСЧ, позиции, жизни); '
                           f'адрес: view=battle-exact&state=b42/{name}&modules=<игра>&game=pause'
                           f'&cmd=enterProvince:province={sl["prov"]}&t={t or sl["last"]}.',
            'origin': 'oracle',
            'recreate': f'python3 -I stages/42-battle-exact-2/src/rng_a.py run {b} && '
                        f'python3 -I stages/42-battle-exact-2/src/lab_slice_a.py',
            'files': {'X': {'file': f'42-battle-exact-2/a/rng/{b}/start.tsg', 'sha256': sha(RNG / b / 'start.tsg')}},
            'records': {'frames': {'file': f'42-battle-exact-2/a/lab/{b}.json', 'sha256': sha(out)}},
            'prov': sl['prov'],
            'frame': t,
        }
        (BATTLES / f'b42-{name}.json').write_text(json.dumps(desc, ensure_ascii=False, indent=1) + '\n')
        for f in [*desc['files'].values(), *desc['records'].values()]:
            lines.append(f'{f["sha256"]}  {f["file"]}')
    MANIFEST.write_text('\n'.join(sorted(set(lines), key=lambda l: l.split('  ')[1])) + '\n')
    print(f'манифест: {MANIFEST}; описания: {BATTLES}/b42-*.json')


if __name__ == '__main__':
    main()
