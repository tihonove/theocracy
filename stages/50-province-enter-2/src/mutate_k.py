#!/usr/bin/env python3
"""Этап 50, реализатор К: сплошной проход мутациями по своим правкам в port/src (п. 10, 11, хвосты; список — mutations_k.py). Копия mutate_m.py.

  python3 -I stages/50-province-enter-2/src/mutate_k.py <worktree> [--wide] [--out=файл.jsonl] [--first=НАБОР] [id…|префикс*]

Каждая мутация: подмена текста (должен встречаться в файле ровно раз) → `npx vitest run <быстрый набор модуля> --bail=1`;
зелёный — полный набор (FULL); с --wide зелёный — ещё широкий (WIDE). Файл возвращается в finally и по сигналу; после
каждой мутации — `git diff --quiet -- port/src` (грязно — стоп). Итог — строки JSON в
~/workspace/theocracy/work/50-province-enter-2/k/results.jsonl (вход для out/mutations.md)."""
import json, signal, subprocess, sys, time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import importlib, os  # noqa: E402
_L = importlib.import_module(os.environ.get("MUTLIST", "mutations_k"))  # заход №2: MUTLIST=mutations_k2
M, SETS = _L.M, _L.SETS

OUT = Path.home() / 'workspace/theocracy/work/50-province-enter-2/k'
TIMEOUT = 900


def vitest(port, tests):
    try:
        r = subprocess.run(['npx', 'vitest', 'run', *tests, '--maxWorkers=2', '--bail=1'], cwd=port,
                           capture_output=True, text=True, timeout=TIMEOUT)
    except subprocess.TimeoutExpired:
        return True, ['ТАЙМАУТ (зависание)']
    out = r.stdout + r.stderr
    fails = [l.strip() for l in out.splitlines() if l.strip().startswith(('×', 'FAIL'))]
    return r.returncode != 0, fails


def main():
    args = sys.argv[1:]
    wt = Path(args.pop(0))
    wide = '--wide' in args
    out = next((a[6:] for a in args if a.startswith('--out=')), None)
    first = next((a[8:] for a in args if a.startswith('--first=')), None)  # свой быстрый набор вместо набора модуля
    only = [a for a in args if not a.startswith('--')]
    port = wt / 'port'
    if subprocess.run(['git', 'diff', '--quiet', '--', 'port/src'], cwd=wt).returncode:
        sys.exit('port/src грязный до начала — стоп')
    OUT.mkdir(parents=True, exist_ok=True)
    log = (OUT / (out or ('results-wide.jsonl' if wide else 'results.jsonl'))).open('a')
    for mid, f, a, b, what, quick in M:
        if only and not any(mid == o or (o.endswith('*') and mid.startswith(o[:-1])) for o in only):
            continue
        if (Path.home() / 'workspace/theocracy/sprints/STOP').exists():
            print('STOP-файл — выхожу', flush=True); break
        p = port / f
        s = p.read_text()
        n = s.count(a)
        if n != 1:
            rec = dict(id=mid, file=f, what=what, result=f'НЕ НАЙДЕНО ({n})')
            print(json.dumps(rec, ensure_ascii=False), flush=True); log.write(json.dumps(rec, ensure_ascii=False) + '\n'); log.flush()
            continue
        line = s[:s.index(a)].count('\n') + 1
        restore = lambda *_: (p.write_text(s), sys.exit(1))
        old = signal.signal(signal.SIGTERM, restore)
        p.write_text(s.replace(a, b))
        t0 = time.time()
        try:
            quick = first or quick
            stages = [SETS[quick], SETS['FULL']] + ([SETS['WIDE']] if wide else [])
            red, fails, used = False, [], ''
            for name, tests in zip([quick, 'FULL', 'WIDE'], stages):
                red, fails = vitest(port, tests)
                used = name
                if red:
                    break
        finally:
            p.write_text(s)
            signal.signal(signal.SIGTERM, old)
        if subprocess.run(['git', 'diff', '--quiet', '--', 'port/src'], cwd=wt).returncode:
            sys.exit(f'{mid}: port/src не вернулся — стоп')
        rec = dict(id=mid, file=f, line=line, what=what, result='красная' if red else 'ЗЕЛЁНАЯ', set=used,
                   fails=fails[:3], sec=round(time.time() - t0))
        print(json.dumps(rec, ensure_ascii=False), flush=True)
        log.write(json.dumps(rec, ensure_ascii=False) + '\n'); log.flush()


if __name__ == '__main__':
    main()
