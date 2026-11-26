#!/usr/bin/env python3
"""Журнал звуков эталона (этап 21): снятие, сжатие, сверка повторяемости.

  soundlog.py record [ИМЯ…] [--reps N] [--out КАТАЛОГ]   прогоны эталона с --soundlog (по умолчанию все сценарии ниже, N=1);
                                          сырые журналы → work/21-sound/soundlog/<имя>-<k>/{sound,game,events}.log,
                                          сжатые → out/records/<имя>-<k>.sound.log, манифест → out/records/manifest.sha256
  soundlog.py compact ВХОД [ВЫХОД]        сжать журнал (см. compact())
  soundlog.py compare A B                 сравнить два журнала: последовательность событий и такты
  soundlog.py manifest                    пересчитать out/records/manifest.sha256 по work/21-sound/soundlog
  soundlog.py recompact                   пересжать все записи из work/21-sound/soundlog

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

# имя → прогон: аргументы out/run; saves — исходное сохранение (путь от work/), кладётся в work/21-sound/saves/<имя>/save00.tsg
# и отдаётся игре ключом --saves (Load → слот 1). Ввод сценария (events.log) кладётся на кадры журнала (ev=tick) — см. compact.
LOAD = ['menu', 'load']
ENTER = lambda x, y: ['-c', f'rclick {x} {y}', '-c', 'wait_log "Shell Changed to Province Shell" 30']
LEAVE = ['-c', 'key Escape', '-c', 'wait_log "Shell Restored to Realm Shell" 10', '-c', 'sleep 1']
def steps(name):
    """Сценарий этапа 0 (out/scenarios/<имя>.txt) строками -c: out/run выполняет сначала все сценарии по имени, потом -c —
    чтобы вставить сценарий между своими командами, его строки подаются как -c."""
    out = []
    for ln in open(STAGE.parent / '0-oracle' / 'out' / 'scenarios' / f'{name}.txt', encoding='utf-8'):
        ln = ln.strip()
        if ln and not ln.startswith('#'):
            out += ['-c', ln]
    return out


def console(x, y, cmd, hide='^Hide console'):
    """Консоль разработчика (подмостки, как у этапов 8, 9): указатель в точку экрана, команда, Alt+C. hide — строка game.log
    после закрытия (у дракона печать «Dragon SHOW » без перевода строки — «Hide console» в той же строке)."""
    return ['-c', f'move {x} {y}', '-c', 'sleep 0.3', '-c', 'console', '-c', 'wait_log "Console: Show console for editing" 5',
            '-c', f'type {cmd}', '-c', 'key Return', '-c', 'sleep 0.5', '-c', 'keydown Alt_L', '-c', 'key c', '-c', 'keyup Alt_L',
            '-c', f'wait_log "{hide}" 5']


R4 = '10-realm/scenarios/m4-w-22-enter/before.tsg'   # у игрока 19, 22, 25, 31 (этап 10, маршрут M4: старт R0)
SCENARIOS = {
    # меню: клик по Prophecy (звук кнопки), заставка Prophecy
    'menu-click': {'args': ['menu', 'prophecy', '-c', 'sleep 2']},
    # вход в провинцию Prophecy (Ok на заставке), 10 с без ввода: окружение (ambient)
    'province': {'args': ['menu', 'prophecy', 'province', '-c', 'sleep 10']},
    # провинция с действиями: отряд (рамка + приказ), вид 2, лесопилка, рабы на неё
    'march-work': {'args': ['menu', 'prophecy', 'province', 'march', 'work']},
    # вход в другие провинции (фон по местности), выход в Realm (стоп фона)
    'enter-19': {'saves': R4, 'args': [*LOAD, *ENTER(400, 332), '-c', 'sleep 5', *LEAVE]},
    'enter-22': {'saves': R4, 'args': [*LOAD, *ENTER(375, 353), '-c', 'sleep 5', *LEAVE]},
    'enter-31': {'saves': R4, 'args': [*LOAD, *ENTER(373, 401), '-c', 'sleep 5', *LEAVE]},
    # виды: дальний (186,13), карта провинции (211,13), ближний (160,13); затем прокрутка мышью у краёв окна
    'views': {'args': ['menu', 'prophecy', 'province', '-c', 'sleep 1', '-c', 'click 186 13', '-c', 'sleep 3', '-c', 'click 211 13',
                       '-c', 'sleep 2', '-c', 'click 160 13', '-c', 'sleep 3']},
    'scroll': {'args': ['menu', 'prophecy', 'province', '-c', 'sleep 1', '-c', 'move 799 300', '-c', 'sleep 2', '-c', 'move 400 300',
                        '-c', 'sleep 1', '-c', 'move 400 0', '-c', 'sleep 2', '-c', 'move 400 300', '-c', 'sleep 1',
                        '-c', 'move 0 300', '-c', 'sleep 4', '-c', 'move 400 300', '-c', 'sleep 2']},
    # приказ отряду: рамка вокруг воинов (выбор — button1), правый клик (отклики parancs, вытеснение фона)
    'order': {'args': ['menu', 'prophecy', 'province', 'march']},
    # постройка: панель (slider3 — боковая панель едет), лесопилка на траве — нельзя (cannot), дальний вид, у леса — place,
    # рабы рамкой → правый клик по стройке; ждём, пока дойдут (стройка — epites2)
    # (work.txt этапа 0: дальний вид, панель, лесопилка; сначала щелчок по траве вдали от леса — cannot, затем у леса — place;
    # рабы рамкой → правый клик по стройке; ждём 20 с, пока дойдут)
    'build': {'args': ['menu', 'prophecy', 'province', *[a for x in steps('work') for a in (
        ['click 300 450', '-c', 'sleep 1', '-c', x] if x == 'click 100 300' else [x])], '-c', 'sleep 20', '-c', 'shot b-built']},
    # ползунок Soundfx окна Settings провинции (кнопка sound.raw 0x6c,3): тащим бегунок (179 → вправо), Return — закрыть
    'settings': {'args': ['menu', 'prophecy', 'province', '-c', 'sleep 1', '-c', 'click 118 13', '-c', 'sleep 1',
                          '-c', 'shot set-open', '-c', 'move 255 183', '-c', 'sleep 0.3', '-c', 'down', '-c', 'sleep 0.3', '-c', 'move 270 183',
                          '-c', 'sleep 0.3', '-c', 'move 290 183', '-c', 'sleep 0.5', '-c', 'up', '-c', 'shot set-drag', '-c', 'sleep 1',
                          '-c', 'key Return', '-c', 'sleep 2']},
    # работа построек: s6-year (год партии; лесопилка с рабами, склады) → провинция 25 (дальний вид из сохранения)
    'work-loops': {'saves': '5-core/saves/s6-year/X.tsg', 'args': [*LOAD, *ENTER(421, 352), '-c', 'sleep 6', *LEAVE]},
    # бой 1×1 (старт этапа 8, B1: свой мечник №280): враг-мечник консолью у (500,470) — удары и смерть (звуки людей)
    'combat': {'saves': '8-combat/battles/B1/start.tsg', 'args': [*LOAD, *ENTER(421, 352), '-c', 'sleep 1',
               *console(500, 470, 'man swordsman 1 1'), '-c', 'sleep 25']},
    # заклинания охраной (старты этапа 9, c-moon1 / c-sun1): мана консолью, свой каменный воин и враг-всадник рядом — жрец
    # сам колдует (фазы объекта заклинания)
    'spell-moon1': {'saves': '9-magic/spells/setup/moon/start.tsg', 'args': [*LOAD, *ENTER(421, 352), '-c', 'sleep 1',
                    *console(400, 300, 'mannaking 1000'), *console(600, 470, 'man stone 0 1'), *console(625, 470, 'man knight 1 1'),
                    '-c', 'sleep 15']},
    'spell-sun1': {'saves': '9-magic/spells/setup/sun/start.tsg', 'args': [*LOAD, *ENTER(421, 352), '-c', 'sleep 1',
                   *console(400, 300, 'mannaking 1000'), *console(600, 470, 'man stone 0 1'), *console(625, 470, 'man knight 1 1'),
                   '-c', 'sleep 15']},
    # дракон М6 консолью (как console-25 этапа 23: новая партия → провинция 25 → «dragon» под (250, 230)): заход, атака, уход
    # (звуки cDragon::vslot2 — dattack / dragon / ddeath, громкость по месту каждый кадр)
    'dragon': {'args': ['menu', 'prophecy', 'province', '-c', 'sleep 1', *console(250, 230, 'dragon', 'Hide console'), '-c', 'sleep 60']},
}

LINE = re.compile(r'(\w+)=(\S*)')


def parse(path):
    for ln in open(path, encoding='utf-8', errors='replace'):
        if ln.startswith('#') or not ln.strip():
            continue
        d = dict(LINE.findall(ln))
        d['_line'] = ln.rstrip('\n')
        yield d


def ticks(rows):
    """Шкала кадров: (ms, f, pf) по строкам ev=tick (начало кадра f, BeginRefresh)."""
    return [(int(r['ms']), int(r['f']), int(r['pf'])) for r in rows if r.get('ev') == 'tick']


INPUT = re.compile(r'^\[\s*([\d.]+)\] (click|rclick|move|down|up|key|keydown|keyup|type|console)\b(.*)$')


def inputs(run_dir, rows):
    """Ввод сценария (events.log) → события мыши/клавиш с моментом (как их подаёт x11.py: click — move, +50 мс down,
    +50 мс up; key — press, +50 мс release; type — по символу через 100 мс) → кадр: следующий за первым ev=tick с
    ms ≥ момента (шкала ms журнала = время events.log − сдвиг; сдвиг — строка «dspshim: sound log -> … ms=» в game.tlog):
    звук нажатия кнопки приходит в этом кадре ✅ (menu-click, views). Игра разбирает событие в кадре f до кадра провинции
    pf+1 (pf строки tick)."""
    ev, tl = run_dir / 'events.log', run_dir / 'game.tlog'
    if not ev.exists() or not tl.exists():
        return []
    off = None
    for ln in open(tl, encoding='utf-8', errors='replace'):
        m = re.match(r'^\[\s*([\d.]+)\] dspshim: sound log -> .* ms=(\d+)', ln)
        if m:
            off = float(m.group(1)) * 1000 - int(m.group(2))
            break
    if off is None:
        return []
    tk = ticks(rows)
    out = []
    import shlex
    for ln in open(ev, encoding='utf-8', errors='replace'):
        m = INPUT.match(ln.rstrip('\n'))
        if not m:
            continue
        t, c, a = float(m.group(1)) * 1000 - off, m.group(2), shlex.split(m.group(3))
        evs = []
        if c in ('click', 'rclick'):
            b = 3 if c == 'rclick' else (int(a[2]) if len(a) > 2 else 1)
            evs = [(t, f'move x={a[0]} y={a[1]}'), (t + 50, f'down b={b}'), (t + 100, f'up b={b}')]
        elif c == 'move':
            evs = [(t, f'move x={a[0]} y={a[1]}')]
        elif c in ('down', 'up'):
            evs = [(t, f'{c} b={a[0] if a else 1}')]
        elif c == 'key':
            for i, k in enumerate(a):
                evs += [(t + 100 * i, f'keydown k={k}'), (t + 100 * i + 50, f'keyup k={k}')]
        elif c in ('keydown', 'keyup'):
            evs = [(t, f'{c} k={a[0]}')]
        elif c == 'type':
            txt = ' '.join(a)
            for i, ch in enumerate(txt):
                k = {' ': 'space'}.get(ch, ch)
                evs += [(t + 100 * i, f'keydown k={k}'), (t + 100 * i + 50, f'keyup k={k}')]
        elif c == 'console':
            evs = [(t, 'console')]
        for ms, what in evs:
            k = next((i for i, x in enumerate(tk) if x[0] > ms), None)
            if k is not None and k + 1 < len(tk):
                hit = tk[k + 1]   # пришло до начала кадра tk[k] — разбирается кадром позже (✅ звук нажатия кнопки — в tk[k+1])
                out.append(f'# in f={hit[1]} pf={hit[2]} ms={int(ms)} {what}')
    return out


def compact(src, dst, run_dir=None):
    """Сжатие: без строк ev=load (их число — в заголовке), ev=tick (шкала кадров: по ней ввод сценария положен на кадры —
    строки «# in f= pf= …», см. inputs) и без пар «loop+stop того же cAO в том же кадре f» (здание пробует звук и тут же
    снимает: микшер смешивает только в начале кадра — такой звук не слышен); их число по файлам — в заголовке.
    Остальное — как есть."""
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
        for ln in inputs(Path(run_dir), rows) if run_dir else []:
            f.write(ln + '\n')
        tk = ticks(rows)
        if tk:
            f.write(f'# last f={tk[-1][1]} pf={tk[-1][2]}\n')   # последний кадр журнала: докуда гнать порт
        for i, r in enumerate(rows):
            if i not in drop and r.get('ev') not in ('load', 'tick'):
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
    for p in sorted([*WORK.glob('*/*.log'), *WORK.glob('*/*.tlog'), *(WORK.parent / 'saves').glob('*/save00.tsg')]):
        lines.append(f'{sha(p)}  {p.relative_to(ROOT)}')
    (OUT / 'manifest.sha256').write_text('\n'.join(lines) + '\n')
    print(f'{OUT / "manifest.sha256"}: {len(lines)} файлов (пути от {ROOT})')


def record(names, reps, out=None):
    """out — свой каталог (check:full): сырые журналы и сжатые записи туда, out/records и манифест не трогаются."""
    outdir, work = (Path(out), Path(out) / 'work') if out else (OUT, WORK)
    outdir.mkdir(parents=True, exist_ok=True)
    for name in names:
        sc = SCENARIOS[name]
        extra = []
        if sc.get('saves'):
            sd = ROOT / 'work' / '21-sound' / 'saves' / name
            sd.mkdir(parents=True, exist_ok=True)
            shutil.copy(ROOT / 'work' / sc['saves'], sd / 'save00.tsg')
            extra = ['--saves', str(sd)]
        for k in range(1, reps + 1):
            if STOP.exists():
                sys.exit('STOP: стоп-файл, выходим')
            rid = f's21-{name}-{k}-{time.strftime("%m%d%H%M%S")}'
            print(f'== {rid}: {" ".join(sc["args"])}', flush=True)
            r = subprocess.run([str(ORACLE), *sc['args'], *extra, '--soundlog', '--id', rid], capture_output=True, text=True)
            run_dir = Path(r.stdout.strip().splitlines()[-1]) if r.stdout.strip() else None
            if r.returncode != 0 or not run_dir or not (run_dir / 'sound.log').exists():
                print(r.stderr[-2000:])
                print(f'прогон {rid} не удался (код {r.returncode}), каталог {run_dir}')
                continue
            dst = work / f'{name}-{k}'
            if dst.exists():
                shutil.rmtree(dst)
            dst.mkdir(parents=True)
            for f in ('sound.log', 'game.log', 'game.tlog', 'events.log'):
                shutil.copy(run_dir / f, dst / f)
            for png in run_dir.glob('*.png'):
                shutil.copy(png, dst / png.name)
            compact(dst / 'sound.log', outdir / f'{name}-{k}.sound.log', dst)
            print(f'   {dst}/sound.log → {outdir / f"{name}-{k}.sound.log"}')
    if not out:
        manifest()


def recompact():
    """Пересжать все записи из work/21-sound/soundlog (после правки compact)."""
    for d in sorted(WORK.iterdir()):
        if (d / 'sound.log').exists():
            compact(d / 'sound.log', OUT / f'{d.name}.sound.log', d)
            print(d.name)


def main(a):
    if not a or a[0] in ('-h', '--help'):
        print(__doc__)
        return
    cmd, rest = a[0], a[1:]
    if cmd == 'record':
        reps, out = 1, None
        if '--out' in rest:
            i = rest.index('--out')
            out = rest[i + 1]
            rest = rest[:i] + rest[i + 2:]
        if '--reps' in rest:
            i = rest.index('--reps')
            reps = int(rest[i + 1])
            rest = rest[:i] + rest[i + 2:]
        record(rest or list(SCENARIOS), reps, out)
    elif cmd == 'compact':
        compact(rest[0], rest[1] if len(rest) > 1 else '/dev/stdout')
    elif cmd == 'compare':
        compare(rest[0], rest[1])
    elif cmd == 'manifest':
        manifest()
    elif cmd == 'recompact':
        recompact()
    else:
        sys.exit(f'неизвестная команда {cmd}')


if __name__ == '__main__':
    main(sys.argv[1:])
