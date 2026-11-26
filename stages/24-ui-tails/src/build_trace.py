#!/usr/bin/env python3
"""Этап 24, кусок Е2: прогон эталона «build» (как запись build-1 этапа 21) с журналом звуков и трассой памяти по кадрам —
рабы (каста 25) племени 0 и строящаяся лесопилка: где люди, кто вошёл, назначенные. Нужен, чтобы понять, почему у порта
стройка (epites2) начинается на кадр-другой иначе, чем у эталона.

  build_trace.py record [--id ИМЯ]   прогон под блокировкой (out/run берёт её сам) → work/24-ui-tails/build-trace/<имя>/:
                                     sound.log, game.log, events.log, trace.jsonl; сжатая запись → build.sound.log (тот же
                                     формат, что out/records этапа 21: ввод положен на кадры — порт гонит её tests/sound/replay.ts)
  build_trace.py manifest            out/manifest-build-trace.sha256 по work/24-ui-tails/build-trace

Память только читается (/proc/<pid>/mem: игра — потомок этого процесса). Адреса и поля — stages/4-balance/out/structs.md
(как olib этапов 8/17/26: копия нужных строк, чужой src не импортируем). Сжатие журнала и раскладка ввода по кадрам — копия
stages/21-sound/src/soundlog.py (parse, ticks, inputs, compact).
"""
import hashlib, json, os, re, shlex, struct, subprocess, sys, threading, time
from pathlib import Path

HERE = Path(__file__).resolve().parent
STAGE = HERE.parent
REPO = STAGE.parents[1]


def main_root():
    g = subprocess.run(['git', '-C', str(STAGE), 'rev-parse', '--path-format=absolute', '--git-common-dir'], capture_output=True, text=True).stdout.strip()
    return Path(g).parent if g else Path.home() / 'workspace' / 'theocracy'


ROOT = main_root()
ORACLE = REPO / 'stages/0-oracle/out/run'
WORK = ROOT / 'work/24-ui-tails/build-trace'
STOP = ROOT / 'sprints/STOP'
CHROOT = ROOT / 'work/0-oracle/chroot'
MANIFEST = STAGE / 'out/manifest-build-trace.sha256'

FRAME_ADDR = 0x84ca135      # счётчик кадров провинции (cProvince::Do: incl 0x84ca135)
MANS_ADDR = 0x85c1120       # cMan* manByIndex[u16]
BLDS_ADDR = 0x864a120       # cBuilding* buildingByIndex[u16]
MAN_SIZE = 0x20c
MAN = {'tribe': (0xb2, '<B'), 'caste': (0xb3, '<B'), 'hp': (0x60, '<i'), 'building': (0xe9, '<H'), 'x': (0xeb, '<h'), 'y': (0xed, '<h'),
       'dir': (0xf7, '<B'), 'mode': (0x104, '<i'), 'status': (0x108, '<i'), 'doing': (0x11c, '<i'), 'frame': (0x120, '<B'),
       'endFrame': (0x121, '<B'), 'routePos': (0x15c, '<i'), 'routeLen': (0x160, '<i'), 'destX': (0x16c, '<i'), 'destY': (0x170, '<i'),
       'destBld': (0x174, '<H'), 'frc': (0x1a4, '<h'), 'flags': (0xf8, '<B')}
BLD = {'index': (0x17, '<H'), 'tribe': (0x3c, '<H'), 'bx': (0x98, '<i'), 'by': (0x9c, '<i'), 'nWorkers': (0x90, '<I'), 'workersPtr': (0x94, '<I'),
       'menInside': (0xac, '<H'), 'underConstruction': (0xb8, '<B'), 'assigned': (0xbe, '<42H'), 'namePtr': (0xb4, '<I')}
SLAVE = 25  # каста Slave (CASTES)

# сценарий — как SCENARIOS['build'] этапа 21 (work.txt этапа 0 с щелчком по траве — cannot, затем sleep 20)
def steps(name):
    out = []
    for ln in open(REPO / 'stages/0-oracle/out/scenarios' / f'{name}.txt', encoding='utf-8'):
        ln = ln.strip()
        if ln and not ln.startswith('#'):
            out += ['-c', ln]
    return out


BUILD_ARGS = ['menu', 'prophecy', 'province', *[a for x in steps('work') for a in (['click 300 450', '-c', 'sleep 1', '-c', x] if x == 'click 100 300' else [x])],
              '-c', 'sleep 20', '-c', 'shot b-built']


def descends(pid, root):
    """pid — потомок root (своя игра, не чужого прогона, ждущего блокировку)."""
    while pid > 1:
        if pid == root:
            return True
        try:
            pid = int(open(f'/proc/{pid}/stat').read().rsplit(')', 1)[1].split()[1])
        except (OSError, ValueError, IndexError):
            return False
    return False


def find_game_pid(root):
    for d in os.listdir('/proc'):
        if not d.isdigit():
            continue
        try:
            if open(f'/proc/{d}/comm').read().strip() == 'theocracy.real' and descends(int(d), root):
                return int(d)
        except OSError:
            pass
    return None


def unpack(b, fields, base=0):
    d = {}
    for k, (off, fmt) in fields.items():
        v = struct.unpack_from(fmt, b, base + off)
        d[k] = list(v) if len(v) > 1 else v[0]
    return d


class Tracer(threading.Thread):
    """Кадр за кадром (счётчик кадров стоит — снимок кадра): рабы племени 0 и постройка «Lumberyard» (когда появится)."""

    def __init__(self, pid, path):
        super().__init__(daemon=True)
        self.f = os.open(f'/proc/{pid}/mem', os.O_RDONLY)
        self.path, self.stop_ev, self.frames, self.bld = path, threading.Event(), {}, None

    def rd(self, a, n):
        return os.pread(self.f, n, a)

    def find_bld(self):
        raw = self.rd(BLDS_ADDR, 4 * 0x2000)
        for i, p in enumerate(struct.unpack('<8192I', raw)):
            if not p:
                continue
            try:
                b = unpack(self.rd(p, 0x120), BLD)
                if b['tribe'] == 0 and b['underConstruction'] and self.rd(b['namePtr'], 16).split(b'\0')[0] == b'Lumberyard':
                    return p
            except OSError:
                pass
        return None

    def run(self):
        last_find = 0
        while not self.stop_ev.is_set():
            try:
                f1 = struct.unpack('<i', self.rd(FRAME_ADDR, 4))[0]
                if f1 in self.frames:
                    time.sleep(0.002)
                    continue
                ptrs = struct.unpack('<2048I', self.rd(MANS_ADDR, 4 * 2048))
                men = {}
                for i, p in enumerate(ptrs):
                    if not p:
                        continue
                    b = self.rd(p, MAN_SIZE)
                    if b[0xb2] == 0 and b[0xb3] == SLAVE:
                        men[i] = unpack(b, MAN)
                if self.bld is None and time.time() - last_find > 1:
                    last_find = time.time()
                    self.bld = self.find_bld()
                bd = None
                if self.bld:
                    bd = unpack(self.rd(self.bld, 0x120), BLD)
                    n = bd['nWorkers']
                    w = struct.unpack(f'<{n}I', self.rd(bd['workersPtr'], 4 * n)) if 0 < n < 64 else ()
                    bd['workers'] = [struct.unpack('<H', self.rd(p + 0x96, 2))[0] for p in w if p]
                    bd.pop('namePtr'); bd.pop('workersPtr')
                f2 = struct.unpack('<i', self.rd(FRAME_ADDR, 4))[0]
            except OSError:
                break
            if f1 == f2 and f1 > 0:
                self.frames[f1] = {'f': f1, 'bld': bd, 'men': men}
            time.sleep(0.002)

    def finish(self):
        self.stop_ev.set()
        self.join(5)
        with open(self.path, 'w') as fo:
            for f in sorted(self.frames):
                fo.write(json.dumps(self.frames[f], separators=(',', ':')) + '\n')
        os.close(self.f)


# ---------------------------------------------------------------- журнал звуков (копия soundlog.py этапа 21)
LINE = re.compile(r'(\w+)=(\S*)')
INPUT = re.compile(r'^\[\s*([\d.]+)\] (click|rclick|move|down|up|key|keydown|keyup|type|console)\b(.*)$')


def parse(path):
    for ln in open(path, encoding='utf-8', errors='replace'):
        if ln.startswith('#') or not ln.strip():
            continue
        d = dict(LINE.findall(ln))
        d['_line'] = ln.rstrip('\n')
        yield d


def ticks(rows):
    return [(int(r['ms']), int(r['f']), int(r['pf'])) for r in rows if r.get('ev') == 'tick']


def inputs(run_dir, rows):
    ev, tl = run_dir / 'events.log', run_dir / 'game.tlog'
    off = None
    for ln in open(tl, encoding='utf-8', errors='replace'):
        m = re.match(r'^\[\s*([\d.]+)\] dspshim: sound log -> .* ms=(\d+)', ln)
        if m:
            off = float(m.group(1)) * 1000 - int(m.group(2))
            break
    if off is None:
        return []
    tk, out = ticks(rows), []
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
        for ms, what in evs:
            k = next((i for i, x in enumerate(tk) if x[0] > ms), None)
            if k is not None and k + 1 < len(tk):
                hit = tk[k + 1]
                out.append(f'# in f={hit[1]} pf={hit[2]} ms={int(ms)} {what}')
    return out


def compact(src, dst, run_dir):
    rows = list(parse(src))
    loads = sum(1 for r in rows if r.get('ev') == 'load')
    drop, probes, pending = set(), {}, {}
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
        for ln in inputs(Path(run_dir), rows):
            f.write(ln + '\n')
        tk = ticks(rows)
        if tk:
            f.write(f'# last f={tk[-1][1]} pf={tk[-1][2]}\n')
        for i, r in enumerate(rows):
            if i not in drop and r.get('ev') not in ('load', 'tick'):
                f.write(r['_line'] + '\n')


def record(rid):
    if STOP.exists():
        sys.exit('STOP: стоп-файл, выходим')
    dst = WORK / rid
    dst.mkdir(parents=True, exist_ok=True)
    proc = subprocess.Popen([str(ORACLE), *BUILD_ARGS, '--soundlog', '--id', rid], stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True)
    pid, t0 = None, time.time()
    while pid is None and proc.poll() is None and time.time() - t0 < 3600:
        pid = find_game_pid(proc.pid)
        time.sleep(0.05)
    tr = None
    if pid:
        tr = Tracer(pid, dst / 'trace.jsonl')
        tr.start()
    out, err = proc.communicate()
    if tr:
        tr.finish()
    run_dir = Path(out.strip().splitlines()[-1]) if out.strip() else None
    if proc.returncode != 0 or not run_dir or not (run_dir / 'sound.log').exists():
        print(err[-2000:])
        sys.exit(f'прогон {rid} не удался (код {proc.returncode})')
    for f in ('sound.log', 'game.log', 'game.tlog', 'events.log'):
        (dst / f).write_bytes((run_dir / f).read_bytes())
    compact(dst / 'sound.log', dst / 'build.sound.log', dst)
    print(f'{dst}: кадров трассы {len(tr.frames) if tr else 0}')
    manifest()


def manifest():
    lines = []
    for p in sorted(WORK.rglob('*')):
        if p.is_file():
            lines.append(f'{hashlib.sha256(p.read_bytes()).hexdigest()}  {p.relative_to(ROOT)}')
    MANIFEST.write_text('\n'.join(lines) + '\n')


if __name__ == '__main__':
    a = sys.argv[1:]
    if a[:1] == ['record']:
        record(a[a.index('--id') + 1] if '--id' in a else f's24-build-{time.strftime("%m%d%H%M%S")}')
    elif a[:1] == ['manifest']:
        manifest()
    else:
        sys.exit(__doc__)
