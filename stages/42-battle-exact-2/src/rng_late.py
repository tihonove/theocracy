#!/usr/bin/env python3
"""Этап 42, реализатор Б (кр. 11): сцены поздней игры (m11, m12 этапа 28; сцены этапа 41) у эталона с покадровой трассой
ГСЧ (rndshim этапа 17: каждый cRandom::Rnd с кадром провинции и 6 адресами возврата) и людьми по кадрам.

  ~/workspace/theocracy/stages/0-oracle/out/lock python3 -I stages/42-battle-exact-2/src/rng_late.py run <имя>…
  python3 -I stages/42-battle-exact-2/src/rng_late.py analyse <каталог>
  python3 -I stages/42-battle-exact-2/src/rng_late.py slice        # → out/records/rng-late.json (срез в git)
  python3 -I stages/42-battle-exact-2/src/rng_late.py lab          # → port/states/battles/b42b-*.json (каталог лаборатории)
  python3 -I stages/42-battle-exact-2/src/rng_late.py manifest     # → out/manifest-oracle-b.sha256

Сценарий повторяет late_oracle.py этапа 28 (enter_province + inside): Load before.tsg сцены → правый клик по городу →
окно миссии перед входом (Ok) → вход → окна-свитки (Ok) → <сек> → Escape (окно выхода — Return) → Realm → выход.
Записи — work/42-battle-exact-2/b/<имя>/: start.tsg, rnd.bin, rnd.jsonl, rnd-check.json, trace.jsonl, meta.json, game.log.
Происхождение: ProvTracer, analyse, funcs/fname, read_bin — копия stages/39-province-enter/src/enter_oracle.py (= rng_oracle.py
этапа 26); olib42b.py — копия olib39a.py; точки и порядок кликов — копия stages/28-verify-late/src/late_oracle.py
(BRIEF_OK, enter_province, dismiss_scrolls, exit_province); города провинций — из r.crosses t01.tsg
(late_oracle.py towns(): r.crosses t01.tsg, y + 23). rndshim.so — бинарник этапа 17.
"""
import argparse, bisect, glob, hashlib, json, re, struct, sys, threading, time
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
from olib42b import *  # noqa

OUT = WORK
AI_PTR = 0x84c75b4
RNG_SERVER = 0x8598718
READABLE = MAIN / 'work/4-balance/readable/theocracy.real'
NAMES = REPO / 'stages/4-balance/out/names'
REC_SIZE = 48
LOOK_OFF, LOOK_SIZE = 0x19c, 0x44
LOOK_SERVER = 0x859ae40
MANREFS = 0x8601108
LEADER_CASTES = {10, 13, 29, 30, 33, 34, 35, 36, 37, 39}
# cWorker +0x20c постройка работы; cMan_Slave +0x210 цель, +0x214/+0x218 ресурсы, +0x21c стадия (structs.md)
MAN_FIELDS.update(work=(0x20c, '<H'), sTarget=(0x210, '<H'), sRes1=(0x214, '<i'), sRes2=(0x218, '<i'), sStage=(0x21c, '<B'),
                  ef=(0xef, '<i'), f3=(0xf3, '<i'), reason=(0xfc, '<i'), u100=(0x100, '<H'), userCmd=(0x1ac, '<i'))
TFIELDS = {'x', 'y', 'mode', 'status', 'doing', 'hp', 'tribe', 'caste', 'leader', 'building', 'dir', 'destX', 'destY',
           'destBld', 'routeLen', 'prov', 'work', 'sTarget', 'sRes1', 'sRes2', 'sStage', 'reason', 'u100', 'realMode', 'userCmd', 'speed'}


def look_fields(b):
    nxt, prv = struct.unpack_from('<II', b, 0)
    cx, cy = struct.unpack_from('<ii', b, 0xc)
    return dict(q=int(bool(nxt and prv)), cx=cx, cy=cy, rad=b[0x14], type=struct.unpack_from('<i', b, 0x18)[0],
                ready=b[0x38], found=struct.unpack_from('<H', b, 0x39)[0], delay=struct.unpack_from('<h', b, 0x40)[0])


class ProvTracer:
    """По кадрам провинции: люди с полем prov = текущая провинция, ГСЧ, счётчики, cBattleAI (копия этапа 17)."""

    def __init__(self, mem, fields=TFIELDS):
        self.mem, self.fields = mem, fields
        self.frames = {}
        self.stop_ev = threading.Event()
        self.th = threading.Thread(target=self._run, daemon=True)
        self.th.start()

    def _snap(self):
        P = self.mem.u32(CURPROV_ADDR)
        if not P:
            return None
        ptrs = self.mem.man_ptrs()
        men = {}
        for i, p in enumerate(ptrs):
            if not p:
                continue
            pp = struct.unpack('<I', self.mem.read(p + 0xc4, 4))[0]
            if pp != P:
                continue
            men[i] = self.mem.man(p, self.fields)
            men[i]['refs'] = struct.unpack('<i', self.mem.read(MANREFS + 4 * i, 4))[0]
            if men[i].get('caste') in LEADER_CASTES:                     # cFormationLeader +0x22c — осмотр строя
                men[i]['lookF'] = look_fields(self.mem.read(p + 0x22c, LOOK_SIZE))
            lp = struct.unpack('<I', self.mem.read(p + LOOK_OFF, 4))[0]
            if lp:
                men[i]['look'] = look_fields(self.mem.read(lp, LOOK_SIZE))
                men[i]['lookPtr'] = lp
        ai = self.mem.u32(AI_PTR)
        st = self.mem.read(ai + 0x14, 5) if ai else None
        rs, la = struct.unpack('<ii', self.mem.read(0x865aa84, 8))   # цены шага 18: DAT_0865aa84 (пути), DAT_0865aa88 (осмотр)
        srv = self.mem.read(LOOK_SERVER, 0x28)
        queue, node, n = [], struct.unpack_from('<I', srv, 0)[0], 0
        req2man = {v['lookPtr']: k for k, v in men.items() if v.get('lookPtr')}
        while node and n < 4096:
            nxt = struct.unpack('<I', self.mem.read(node, 4))[0]
            if not nxt:
                break
            queue.append(req2man.get(node, f'0x{node:x}'))
            node, n = nxt, n + 1
        for v in men.values():
            v.pop('lookPtr', None)
        return dict(prov=P, ai=[ai, st[0], struct.unpack('<i', st[1:5])[0]] if ai else None, men=men, rs=rs, la=la, queue=queue)

    def _run(self):
        while not self.stop_ev.is_set():
            try:
                f1, g1 = self.mem.frame(), self.mem.glob()
                s = self._snap()
                f2, g2 = self.mem.frame(), self.mem.glob()
            except (OSError, struct.error):
                time.sleep(0.01)
                continue
            if s and f1 == f2 and g1['rng'] == g2['rng']:
                self.frames[f1] = (round(time.time(), 3), g1, s)
            time.sleep(0.001)

    def stop(self, path):
        self.stop_ev.set()
        self.th.join(5)
        with open(path, 'w') as fo:
            for f in sorted(self.frames):
                t, g, s = self.frames[f]
                fo.write(json.dumps({'f': f, 't': t, **g, 'ai': s['ai'], 'rs': s['rs'], 'la': s['la'], 'queue': s['queue'], 'men': s['men']}, separators=(',', ':')) + '\n')
        return len(self.frames)


# ---------------------------------------------------------------- разбор (копия этапа 17)
_FUNCS = None


def funcs():
    global _FUNCS
    if _FUNCS:
        return _FUNCS
    d = {}
    for f in glob.glob(str(READABLE / '*.c')) + glob.glob(str(READABLE / '_other/*.c')):
        txt = open(f, errors='replace').read()
        for part in re.split(r'\n// =+\n', txt):
            m = re.search(r'// @ ([0-9a-f]{8})', part)
            if not m:
                continue
            first = part.strip().split('\n')[0]
            name = first[3:].strip() if first.startswith('// ') else 'FUN_' + m.group(1)
            d[int(m.group(1), 16)] = re.sub(r'\(.*', '', name)
    for t in glob.glob(str(NAMES / 'functions*.tsv')):
        for line in open(t):
            c = line.rstrip('\n').split('\t')
            if len(c) > 1 and re.fullmatch(r'[0-9a-f]{8}', c[0]):
                a = int(c[0], 16)
                if a in d and d[a].startswith('FUN_') and c[1].strip():
                    d[a] = c[1]
    keys = sorted(d)
    _FUNCS = (keys, [d[k] for k in keys])
    return _FUNCS


def fname(a):
    if not a:
        return None
    if not (0x8048000 <= a < 0x8400000):
        return f'lib:{a:08x}'
    keys, names = funcs()
    i = bisect.bisect_right(keys, a) - 1
    return f'{names[i]}+0x{a - keys[i]:x}' if i >= 0 else f'{a:08x}'


def read_bin(p):
    b = Path(p).read_bytes()
    out = []
    for k in range(len(b) // REC_SIZE):
        r = struct.unpack_from('<12I', b, k * REC_SIZE)
        if r[11] != 0x524e4431:
            raise ValueError(f'запись {k}: нет метки')
        out.append(r)
    return out


def lcg(x):
    return (x * 0xfffffff1 + 0x7fffffff) & 0xffffffff


def analyse(D):
    D = Path(D)
    if not (D / 'rnd.bin').exists():
        log('нет rnd.bin', D)
        return
    recs = read_bin(D / 'rnd.bin')
    gaps, prev, states = [], None, set()
    with open(D / 'rnd.jsonl', 'w') as fo:
        for r in recs:
            seq, obj, cnt, x, pf = r[:5]
            if obj == RNG_SERVER:
                if prev is not None and (cnt != prev[0] + 1 or x != lcg(prev[1])):
                    gaps.append(dict(seq=seq, prev=prev, now=[cnt, x]))
                prev = (cnt, x)
                states.add((cnt, x))
            fo.write(json.dumps(dict(seq=seq, obj='S' if obj == RNG_SERVER else f'{obj:08x}', count=cnt, x=x, pf=pf,
                                     at=[fname(a) for a in r[5:11]]), separators=(',', ':')) + '\n')
    res = dict(calls=len(recs), server=sum(1 for r in recs if r[1] == RNG_SERVER), gaps=gaps[:20], nGaps=len(gaps))
    if (D / 'trace.jsonl').exists():
        miss = n = 0
        for l in open(D / 'trace.jsonl'):
            c, x = json.loads(l)['rng']
            if c == 0:
                continue
            n += 1
            miss += (c, x) not in states
        res['traceStates'], res['traceMissing'] = n, miss
    (D / 'rnd-check.json').write_text(json.dumps(res, indent=1))
    log(D.name, res)




BRIEF_OK = (463, 537)
TOWN = {p: (x, y + 23) for p, x, y in [(2, 196, 116), (5, 318, 177), (11, 226, 230), (19, 400, 304), (23, 173, 319), (25, 421, 332),
                                         (26, 499, 334), (28, 335, 339), (32, 450, 356), (33, 514, 360), (38, 220, 382)]}  # r.crosses t01.tsg (late_oracle.py towns())
SCENES28 = MAIN / 'work/28-verify-late/scenes'
STARTS = {  # имя → (before.tsg, провинция, секунд после свитков)
    'm11': (SCENES28 / 'm11' / 'before.tsg', 2, 3.0),
    'm8': (SCENES28 / 'm8' / 'before.tsg', 11, 3.0),
    # сцены этапа 41 (остаток п. 1): вход без консоли и приказов — сверка ГСЧ по кадрам визита
    'a-annex': (MAIN / 'work/41-verify-tails/a/scenes/a-annex/annexed.tsg', 33, 3.0),
    'a-m9': (MAIN / 'work/41-verify-tails/a/scenes/a-m9/before.tsg', 38, 3.0),
    'b-m2': (MAIN / 'work/41-verify-tails/b/scenes/b-m2/before.tsg', 26, 3.0),
}


def scrolls(s, meta, tag):
    k = 0
    while s.log().count('LINES =') > s.lines_seen and k < 4:
        s.lines_seen = s.log().count('LINES =')
        s.live('sleep 1.2')
        meta.setdefault('scroll', []).append([tag, s.mem.frame()])
        s.live(f'move {BRIEF_OK[0]} {BRIEF_OK[1]}', 'sleep 0.3', f'click {BRIEF_OK[0]} {BRIEF_OK[1]}', 'sleep 1')
        k += 1


def scene(name):
    src, prov, secs = STARTS[name]
    D = OUT / name
    shutil.rmtree(D, ignore_errors=True)
    D.mkdir(parents=True)
    put(src, D / 'start.tsg')
    put(D / 'start.tsg', D / 'in' / 'save00.tsg')
    put(RNDSHIM, D / 'in' / 'rndshim.so')
    s = Session(f's42b-{name}', scen=('menu',), saves=D / 'in', env=RNDSHIM_ENV, idle=900)
    meta = dict(id=name, start=str(src.relative_to(MAIN)), prov=prov, secs=secs)
    tr = None
    try:
        s.load(0)
        meta['globLoad'] = s.mem.glob()
        s.lines_seen = s.log().count('LINES =')
        tr = ProvTracer(s.mem)
        x, y = TOWN[prov]
        s.mark()
        p0 = len(s.log())
        s.live(f'move {x} {y}', 'sleep 0.3', f'rclick {x} {y}')
        for _ in range(300):
            t = s.log()[p0:]
            if 'Shell Changed to Province Shell' in t or 'LINES =' in t:
                break
            time.sleep(0.1)
        t = s.log()[p0:]
        if 'LINES =' in t and 'Shell Changed to Province Shell' not in t:
            s.live('sleep 1.5')
            meta['enterInfo'] = s.mem.frame()
            s.live(f'move {BRIEF_OK[0]} {BRIEF_OK[1]}', 'sleep 0.3', f'click {BRIEF_OK[0]} {BRIEF_OK[1]}')
            s.lines_seen = s.log().count('LINES =')
        if not s.live('wait_log "Shell Changed to Province Shell" 30'):
            raise RuntimeError(f'не вошли в {prov}')
        s.live('sleep 0.3')
        meta['fEnter'] = s.mem.frame()
        scrolls(s, meta, 'a')
        s.live(f'sleep {secs}')
        scrolls(s, meta, 'b')
        meta['fEsc'] = s.mem.frame()
        s.mark()
        s.live('key Escape', 'sleep 0.8')
        if not s.live('wait_log "Shell Restored to Realm Shell" 3'):
            s.live('key Return', 'sleep 1')
        s.live('wait_log "Shell Restored to Realm Shell" 30', 'sleep 1')
        meta['frames'] = tr.stop(D / 'trace.jsonl')
        tr = None
        meta['log'] = [l for l in s.since().splitlines() if 'dspshim' not in l][-80:]
        meta['ok'] = True
    except Exception as e:  # noqa
        meta['ok'], meta['error'] = False, str(e)
        log('ОШИБКА', e)
        if tr:
            tr.stop(D / 'trace.jsonl')
    finally:
        s.quit()
    for f in ('game.log', 'game.tlog'):
        if (s.dir / f).exists():
            put(s.dir / f, D / f)
    if RND_BIN.exists():
        put(RND_BIN, D / 'rnd.bin')
    meta['run'] = str(s.dir.relative_to(MAIN))
    (D / 'meta.json').write_text(json.dumps(meta, indent=1, ensure_ascii=False))
    analyse(D)


REC = REPO / 'stages/42-battle-exact-2/out/records'


def fnv(s):
    h = 0x811c9dc5
    for b in s.encode():
        h = ((h ^ b) * 0x01000193) & 0xffffffff
    return f'{h:08x}'


def men_key(men):
    """Канон людей кадра (тот же — port/tests/b42-late-rng.test.ts menKey): живые по номеру, клетка, mode, status, doing."""
    rows = sorted((int(i), v) for i, v in men.items() if v['hp'] > 0)
    return fnv('|'.join(f"{i}:{v['x']},{v['y']},{v['mode']},{v['status']},{v['doing']}" for i, v in rows))


def slice_():
    """Срез в git: по сцене — count последнего вызова ГСЧ каждого кадра провинции после Load ([кадр, count]; кадр k — тело
    кадра k и контрольная сумма кадра k + 1), вызовы кадра 0 сериями [count первого, число, место, вызывающий] и канон людей
    по кадрам трассы ([кадр, fnv]; снимок — после тела кадра)."""
    REC.mkdir(parents=True, exist_ok=True)
    out = {}
    for D in sorted(OUT.iterdir()):
        if not (D / 'rnd.jsonl').exists():
            continue
        rows = [json.loads(l) for l in open(D / 'rnd.jsonl')]
        i = max(k for k, r in enumerate(rows) if r['obj'] == 'S' and r['count'] == 1)
        last, enter = {}, []
        for r in rows[i:]:
            if r['obj'] != 'S':
                continue
            last[r['pf']] = r['count']
            if r['pf'] == 0:
                key = [(r['at'][0] or '').split('+')[0], (r['at'][1] or '').split('+')[0]]
                if enter and enter[-1][2:] == key and enter[-1][0] + enter[-1][1] == r['count']:
                    enter[-1][1] += 1
                else:
                    enter.append([r['count'], 1, *key])
        men = []
        for l in open(D / 'trace.jsonl'):
            d = json.loads(l)
            if d['f'] > 0:      # f = 0 — снимок на Realm (окно миссии перед входом), до cProvince::vslot1
                men.append([d['f'], men_key(d['men'])])
        meta = json.loads((D / 'meta.json').read_text())
        out[D.name] = dict(prov=meta['prov'], fEsc=meta.get('fEsc'), modal=[f for _, f in meta.get('scroll', [])], frames=sorted([f, c] for f, c in last.items()), enter=enter, men=men)
    (REC / 'rng-late.json').write_text(json.dumps(out, separators=(',', ':')) + '\n')
    log('rng-late.json', (REC / 'rng-late.json').stat().st_size)


LAB = REPO / 'port/states/battles'
LAB_DESC = {
    'm11': 'сцена m11 этапа 28 (Finish М11 при входе в 2: бой держат миссии — охрана, капитуляция; патруль при входе)',
    'm8': 'сцена m8 этапа 28 (вход отрядом в 11, М8: испанцы, охрана, патруль при входе)',
    'a-annex': 'сцена a-annex этапа 41 после Province_Annex (вход в присоединённую 33)',
    'a-m9': 'сцена a-m9 этапа 41 (вход в открытую 38 с нейтралами: Start М9, развязка)',
    'b-m2': 'сцена b-m2 этапа 41 (вход в 26: М2 успех, ягуары деревни)',
}


def lab():
    """Состояния каталога лаборатории b42b/<сцена>: X — сохранение, с которого снята покадровая запись ГСЧ (start.tsg)."""
    for name in STARTS:
        p = OUT / name / 'start.tsg'
        if not p.exists():
            continue
        d = dict(name=f'b42b/{name}', description=f'Этап 42 (Б): {LAB_DESC[name]}. X — сохранение на Realm перед входом; '
                                                     f'покадровая запись ГСЧ эталона — stages/42-battle-exact-2/out/records/rng-late.json.',
                 origin='oracle', recreate=f'python3 -I stages/42-battle-exact-2/src/rng_late.py run {name} && '
                                           f'python3 -I stages/42-battle-exact-2/src/rng_late.py lab',
                 files={'X': dict(file=str(p.relative_to(MAIN / 'work')), sha256=hashlib.sha256(p.read_bytes()).hexdigest())})
        if not (OUT / name / 'before.tsg').exists():  # харнесс порта (tests/lib/late.ts replayScene) читает before.tsg каталога
            (OUT / name / 'before.tsg').symlink_to('start.tsg')
        (LAB / f'b42b-{name}.json').write_text(json.dumps(d, ensure_ascii=False, indent=1) + '\n')
        log(f'b42b/{name}')


def manifest():
    lines = []
    for p in sorted(OUT.rglob('*')):
        if p.is_file() and '/in/' not in str(p) and '_sessions' not in str(p):
            lines.append(f'{hashlib.sha256(p.read_bytes()).hexdigest()}  {p.relative_to(MAIN / "work")}')
    (REPO / 'stages/42-battle-exact-2/out/manifest-oracle-b.sha256').write_text('\n'.join(lines) + '\n')
    log(len(lines), 'файлов')


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('task', choices=['run', 'analyse', 'slice', 'lab', 'manifest'])
    ap.add_argument('ids', nargs='*')
    a = ap.parse_args()
    if a.task == 'run':
        for b in a.ids or list(STARTS):
            stop_check()
            scene(b)
    elif a.task == 'slice':
        slice_()
    elif a.task == 'lab':
        lab()
    elif a.task == 'manifest':
        manifest()
    else:
        for d in a.ids:
            analyse(d)


if __name__ == '__main__':
    main()
