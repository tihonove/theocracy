#!/usr/bin/env python3
"""Этап 41, кусок А (stages/41-verify-tails/out/part-a-annex.md): срезы записей эталона для тестов порта.

  python3 -I stages/41-verify-tails/src/part_a.py slice-win      # кр. 10: консольное `win` (снимки этапа 12 С12/С13) → out/records/win-<сцена>.json
  python3 -I stages/41-verify-tails/src/part_a.py slice-annex    # кр. 9: сцены annex_oracle.py → out/records/annex-<сцена>.json
  python3 -I stages/41-verify-tails/src/part_a.py manifest       # → out/manifest-part-a.sha256 (жирное в work/41-verify-tails/a/)

Снимки людей провинции (`province-*.json`: списки племён — отряды и одиночки по номерам, люди — племя, каста, здоровье) сняты
скриптами этапов 12 (`stages/12-missions/src/mission_oracle.py`) и 41 (`annex_oracle.py`) чтением памяти эталона; здесь только
переложены в маленький JSON: люди — [племя, каста, жив (hp > 0 и doing ∉ {2, 10}), постройка (если снята)].
"""
import hashlib, json, sys
from pathlib import Path

MAIN = Path.home() / 'workspace/theocracy'
REPO = Path(__file__).resolve().parents[3]
OUT = REPO / 'stages/41-verify-tails/out'
W12 = MAIN / 'work/12-missions/scenarios'
WA = MAIN / 'work/41-verify-tails/a'


def men_of(snap):
    out = {}
    for k, v in snap['men'].items():
        alive = 1 if v['hp'] > 0 and v.get('doing') not in (2, 10) else 0
        row = [v['tribe'], v['caste'], alive]
        if 'building' in v:
            row.append(v['building'])
        out[k] = row
    return out


def snap_of(p):
    d = json.loads(Path(p).read_text())
    return dict(frame=d['frame'], lists=d['lists'], men=men_of(d), by=d.get('byTribeCaste') or d.get('by'))


def slice_win():
    for sc in ('enter-19-win', 'enter-23-win'):
        d = W12 / sc
        rec = dict(id=sc, src=f'work/12-missions/scenarios/{sc}', note='консоль `win` (этап 12, кусок Б2) — люди провинции при входе (кадр 1) и в кадре исхода',
                   enter=snap_of(d / 'province-enter.json'), outcome=snap_of(d / 'province-outcome.json'))
        dst = OUT / 'records' / f'win-{sc}.json'
        dst.write_text(json.dumps(rec, ensure_ascii=False, separators=(',', ':')) + '\n')
        print(dst.relative_to(REPO), len(rec['outcome']['men']))


def sha(p):
    return hashlib.sha256(Path(p).read_bytes()).hexdigest()


def manifest():
    rows = [f'{sha(p)}  {p.relative_to(MAIN)}' for p in sorted(WA.rglob('*')) if p.is_file() and '_in' not in p.parts and '_sessions' not in p.parts]
    (OUT / 'manifest-part-a.sha256').write_text('# жирное куска А этапа 41; пути от ~/workspace/theocracy\n' + '\n'.join(rows) + '\n')
    print(len(rows), 'файлов')


if __name__ == '__main__':
    cmd = sys.argv[1] if len(sys.argv) > 1 else ''
    if cmd == 'slice-win':
        slice_win()
    elif cmd == 'slice-annex':
        sys.path.insert(0, str(Path(__file__).resolve().parent))
        from annex_oracle import slice_all  # noqa: E402
        slice_all()
    elif cmd == 'manifest':
        manifest()
    else:
        print(__doc__)
