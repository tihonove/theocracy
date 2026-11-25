#!/usr/bin/env python3
"""Журнал звуков эталона (этап 21): снятие, сжатие, сверка повторяемости.

  soundlog.py record [ИМЯ…] [--reps N]   прогоны эталона с --soundlog (по умолчанию все сценарии ниже, N=1);
                                          сырые журналы → work/21-sound/soundlog/<имя>-<k>/{sound,game,events}.log,
                                          сжатые → out/records/<имя>-<k>.sound.log, манифест → out/records/manifest.sha256
  soundlog.py compact ВХОД [ВЫХОД]        сжать журнал (см. compact())
  soundlog.py compare A B                 сравнить два журнала: последовательность событий и такты
  soundlog.py manifest                    пересчитать out/records/manifest.sha256 по work/21-sound/soundlog

Формат строки и смысл счётчиков — stages/0-oracle/out/README.md («Журнал звуков»), подробнее — out/oracle-soundlog.md.
Эталон — только через stages/0-oracle/out/run (берёт блокировку сам); звук — без --mute (с нулём фона игра
не запускает окружение).
"""
import hashlib, os, re, shutil, subprocess, sys, time
from pathlib import Path

HERE = Path(__file__).resolve().parent
STAGE = HERE.parent
OUT = STAGE / 'out' / 'records'
ORACLE = STAGE.parent / '0-oracle' / 'out' / 'run'


def main_root():
    g = subprocess.run(['git', '-C', str(STAGE), 'rev-parse', '--path-format=absolute', '--git-common-dir'],
                       capture_output=True, text=True).stdout.strip()
    return Path(g).parent if g else Path.home() / 'workspace' / 'theocracy'


ROOT = Path(os.environ.get('THEO_ROOT') or main_root())
WORK = ROOT / 'work' / '21-sound' / 'soundlog'
STOP = ROOT / 'sprints' / 'STOP'

# имя → аргументы out/run (сценарии этапа 0 и команды)
SCENARIOS = {
    # меню: клик по Prophecy (звук кнопки), заставка Prophecy
    'menu-click': ['menu', 'prophecy', '-c', 'sleep 2'],
    # вход в провинцию Prophecy (Ok на заставке), 10 с без ввода: окружение (ambient)
    'province': ['menu', 'prophecy', 'province', '-c', 'sleep 10'],
    # провинция с действиями: отряд (рамка + приказ), вид 2, лесопилка, рабы на неё
    'march-work': ['menu', 'prophecy', 'province', 'march', 'work'],
}

LINE = re.compile(r'(\w+)=(\S*)')


def parse(path):
    for ln in open(path, encoding='utf-8', errors='replace'):
        if ln.startswith('#') or not ln.strip():
            continue
        d = dict(LINE.findall(ln))
        d['_line'] = ln.rstrip('\n')
        yield d


def compact(src, dst):
    """Сжатие: без строк ev=load (их число — в заголовке) и без пар «loop+stop того же cAO в том же кадре f»
    (здание пробует звук и тут же снимает: микшер смешивает только в начале кадра — такой звук не слышен);
    их число по файлам — в заголовке. Остальное — как есть."""
    rows = list(parse(src))
    loads = sum(1 for r in rows if r.get('ev') == 'load')
    drop, probes = set(), {}
    pending = {}   # ao → индекс строки loop в том же кадре
    for i, r in enumerate(rows):
        ev = r.get('ev')
        if ev == 'loop':
            pending[r['ao']] = i
        elif ev == 'stop' and r['ao'] in pending:
            j = pending.pop(r['ao'])
            if rows[j]['f'] == r['f']:
                drop.update((i, j))
                probes[rows[j]['file']] = probes.get(rows[j]['file'], 0) + 1
        if ev in ('play', 'stopall', 'end'):
            pending.pop(r.get('ao'), None)
    with open(dst, 'w') as f:
        f.write(f'# сжато из {Path(src).name}: ev=load {loads} строк убрано; пары loop+stop в одном кадре убраны: '
                + (', '.join(f'{k} ×{v}' for k, v in sorted(probes.items())) or 'нет') + '\n')
        for i, r in enumerate(rows):
            if i not in drop and r.get('ev') != 'load':
                f.write(r['_line'] + '\n')


def key(r):
    return (r.get('ev'), r.get('file'), r.get('L'), r.get('R'), r.get('pri'), r.get('ch'))


def compare(a, b):
    """Сверка двух журналов. ev=end не участвует в последовательности: момент «доиграл» зависит от кусков микшера
    (реальное время), а не от такта; ev=load — отдельно (список файлов). Остальное (play/loop/stop/vol/stopall)
    сравнивается по ключам; такты — по совпавшим событиям (выравнивание difflib)."""
    import difflib
    ra = [r for r in parse(a) if r.get('ev') not in ('load', 'end')]
    rb = [r for r in parse(b) if r.get('ev') not in ('load', 'end')]
    la = [r['file'] for r in parse(a) if r.get('ev') == 'load']
    lb = [r['file'] for r in parse(b) if r.get('ev') == 'load']
    ea = sum(1 for r in parse(a) if r.get('ev') == 'end')
    eb = sum(1 for r in parse(b) if r.get('ev') == 'end')
    print(f'load: {len(la)} / {len(lb)}, список файлов по порядку {"совпадает" if la == lb else "РАЗНЫЙ"}; end: {ea} / {eb}')
    for name, kf in (('ev+file', lambda r: (r.get('ev'), r.get('file'))),
                     ('ev+file+L+R+pri', lambda r: (r.get('ev'), r.get('file'), r.get('L'), r.get('R'), r.get('pri'))),
                     ('ev+file+L+R+pri+ch', key)):
        sa, sb = [kf(r) for r in ra], [kf(r) for r in rb]
        n = next((i for i, (x, y) in enumerate(zip(sa, sb)) if x != y), min(len(sa), len(sb)))
        same = sa == sb
        sm = difflib.SequenceMatcher(None, sa, sb, autojunk=False)
        m = sum(bl.size for bl in sm.get_matching_blocks())
        print(f'{name}: {len(sa)} / {len(sb)} событий, {"совпадает" if same else f"первое расхождение #{n}, совпало {m}"}')
        if not same and n < len(ra) and n < len(rb):
            print('   A:', ra[n]['_line'][:220])
            print('   B:', rb[n]['_line'][:220])
    sa = [key(r) for r in ra]
    sb = [key(r) for r in rb]
    sm = difflib.SequenceMatcher(None, sa, sb, autojunk=False)
    pairs = [(ra[bl.a + i], rb[bl.b + i]) for bl in sm.get_matching_blocks() for i in range(bl.size)]
    for cnt in ('pf', 'f', 'day', 'rnd'):
        diffs = [int(y[cnt]) - int(x[cnt]) for x, y in pairs if x.get('ev') in ('play', 'loop')]
        if diffs:
            hist = {}
            for d in diffs:
                hist[d] = hist.get(d, 0) + 1
            top = ', '.join(f'{d:+d}:{c}' for d, c in sorted(hist.items(), key=lambda t: -t[1])[:6])
            print(f'{cnt}: B−A по совпавшим play/loop ({len(diffs)}): мин {min(diffs)}, макс {max(diffs)}, '
                  f'точно {hist.get(0, 0)}; чаще всего {top}')


def sha(p):
    return hashlib.sha256(Path(p).read_bytes()).hexdigest()


def manifest():
    OUT.mkdir(parents=True, exist_ok=True)
    lines = []
    for p in sorted(WORK.glob('*/*.log')):
        lines.append(f'{sha(p)}  {p.relative_to(ROOT)}')
    (OUT / 'manifest.sha256').write_text('\n'.join(lines) + '\n')
    print(f'{OUT / "manifest.sha256"}: {len(lines)} файлов (пути от {ROOT})')


def record(names, reps):
    OUT.mkdir(parents=True, exist_ok=True)
    for name in names:
        for k in range(1, reps + 1):
            if STOP.exists():
                sys.exit('STOP: стоп-файл, выходим')
            rid = f's21-{name}-{k}-{time.strftime("%m%d%H%M%S")}'
            print(f'== {rid}: {" ".join(SCENARIOS[name])}', flush=True)
            r = subprocess.run([str(ORACLE), *SCENARIOS[name], '--soundlog', '--id', rid], capture_output=True, text=True)
            run_dir = Path(r.stdout.strip().splitlines()[-1]) if r.stdout.strip() else None
            if r.returncode != 0 or not run_dir or not (run_dir / 'sound.log').exists():
                print(r.stderr[-2000:])
                sys.exit(f'прогон {rid} не удался (код {r.returncode})')
            dst = WORK / f'{name}-{k}'
            if dst.exists():
                shutil.rmtree(dst)
            dst.mkdir(parents=True)
            for f in ('sound.log', 'game.log', 'events.log'):
                shutil.copy(run_dir / f, dst / f)
            compact(dst / 'sound.log', OUT / f'{name}-{k}.sound.log')
            print(f'   {dst}/sound.log → {OUT / f"{name}-{k}.sound.log"}')
    manifest()


def main(a):
    if not a or a[0] in ('-h', '--help'):
        print(__doc__)
        return
    cmd, rest = a[0], a[1:]
    if cmd == 'record':
        reps = 1
        if '--reps' in rest:
            i = rest.index('--reps')
            reps = int(rest[i + 1])
            rest = rest[:i] + rest[i + 2:]
        record(rest or list(SCENARIOS), reps)
    elif cmd == 'compact':
        compact(rest[0], rest[1] if len(rest) > 1 else '/dev/stdout')
    elif cmd == 'compare':
        compare(rest[0], rest[1])
    elif cmd == 'manifest':
        manifest()
    else:
        sys.exit(f'неизвестная команда {cmd}')


if __name__ == '__main__':
    main(sys.argv[1:])
