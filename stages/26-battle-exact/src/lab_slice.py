#!/usr/bin/env python3
"""Этап 26, критерий 4: покадровый срез боёв эталона для лаборатории (вид `battle-exact`).

  python3 -I stages/26-battle-exact/src/lab_slice.py [<бой> …]     # по умолчанию — все полные записи rng/<бой>/ (c2 B1 B2 B3 …)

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
WORK = MAIN / 'work/26-battle-exact'
RNG = WORK / 'rng'
LAB = WORK / 'lab'
BATTLES = REPO / 'port/states/battles'
MANIFEST = REPO / 'stages/26-battle-exact/out/manifest-lab.sha256'
NEED = ('start.tsg', 'rnd.jsonl', 'trace.jsonl', 'meta.json')
TITLE = {
    'c2': 'бой c2 сквозной партии (провинция 32, сдача врага)',
    'B1': 'бой B1 (провинция 31)',
    'B2': 'бой B2 (провинция 31)',
    'B3': 'бой B3 (провинция 31)',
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
            trace.append((r['f'], {k: [m['x'], m['y'], m['hp']] for k, m in r['men'].items()}))
    end = trace[-1][0] - 1
    frames = []
    for f, men in trace:
        if f < 1 or f > end or f not in last_of or last_of[f] < 1:
            continue
        c, x, _ = cs[last_of[f] - 1]
        frames.append({'f': f, 'rng': [c, x], 'men': men})
    return {'battle': b, 'prov': meta['prov'], 'start': f'26-battle-exact/rng/{b}/start.tsg', 'last': end,
            'source': 'stages/26-battle-exact/src/lab_slice.py из work/26-battle-exact/rng/' + b, 'frames': frames}


def main(names: list) -> None:
    LAB.mkdir(parents=True, exist_ok=True)
    BATTLES.mkdir(parents=True, exist_ok=True)
    done = []
    for b in names:
        d = RNG / b
        if not all((d / f).exists() for f in NEED):
            print(f'{b}: нет записи {d} — пропуск (снять: rng_oracle.py run {b})')
            continue
        if json.loads((d / 'meta.json').read_text()).get('foe'):
            print(f'{b}: враги поставлены консолью эталона (meta.foe) — в лаборатории не воспроизводится, только в '
                  f'tests/combat-rng-exact.test.ts (spawnConsole); пропуск')
            (BATTLES / f'{b}.json').unlink(missing_ok=True)
            continue
        s = slice_battle(b)
        out = LAB / f'{b}.json'
        out.write_text(json.dumps(s, separators=(',', ':')))
        desc = {
            'name': f'battle/{b}',
            'description': f'Этап 26: {TITLE.get(b, b)} — Load start.tsg эталона; вид battle-exact ведёт бой портом и сверяет '
                           f'каждый кадр с записью эталона (ГСЧ, позиции, жизни). Кадров в записи {len(s["frames"])}.',
            'origin': 'oracle',
            'recreate': f'python3 -I stages/26-battle-exact/src/rng_oracle.py run {b} && '
                        f'python3 -I stages/26-battle-exact/src/rng_oracle.py analyse work/26-battle-exact/rng/{b} && '
                        f'python3 -I stages/26-battle-exact/src/lab_slice.py {b}',
            'files': {'X': {'file': s['start'], 'sha256': sha(d / 'start.tsg')}},
            'records': {'frames': {'file': f'26-battle-exact/lab/{b}.json', 'sha256': sha(out)}},
            'prov': s['prov'],
        }
        (BATTLES / f'{b}.json').write_text(json.dumps(desc, ensure_ascii=False, indent=1) + '\n')
        done.append(b)
        print(f'{b}: провинция {s["prov"]}, кадров {len(s["frames"])} (1…{s["last"]}), {out.stat().st_size} байт')
    lines = []
    for p in sorted(BATTLES.glob('*.json')):
        desc = json.loads(p.read_text())
        for f in [*desc['files'].values(), *desc['records'].values()]:
            lines.append(f'{f["sha256"]}  {f["file"]}')
    MANIFEST.write_text('\n'.join(sorted(set(lines), key=lambda l: l.split('  ')[1])) + '\n')
    print(f'манифест: {MANIFEST} ({len(lines)} файлов); описания: {BATTLES}')


if __name__ == '__main__':
    main(sys.argv[1:] or sorted(p.name for p in RNG.iterdir() if all((p / f).exists() for f in NEED)))
