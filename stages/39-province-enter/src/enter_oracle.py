#!/usr/bin/env python3
"""Этап 39, реализатор А: вход в провинцию 25 у эталона с трассой ГСЧ (rndshim этапа 17) и людьми по кадрам — где оригинал
ставит людей при входе (FUN_081ca040: работники, носильщики FUN_081b7c40) и что делает при выходе.

  ~/workspace/theocracy/stages/0-oracle/out/lock python3 -I stages/39-province-enter/src/enter_oracle.py run <имя>…
  python3 -I stages/39-province-enter/src/enter_oracle.py analyse <каталог>
  python3 -I stages/39-province-enter/src/enter_oracle.py manifest     # → out/manifest-oracle-a.sha256

Сценарий: Load <старт> → правый клик по 25 → вход → <сек> с → Escape → Realm → сохранение в слот 1 (after.tsg) → выход.
Записи — work/39-province-enter/a/<имя>/: start.tsg, after.tsg, rnd.bin, rnd.jsonl, rnd-check.json, trace.jsonl, meta.json,
game.log. Происхождение: ProvTracer, analyse, funcs/fname, read_bin — копия stages/26-battle-exact/src/rng_oracle.py;
olib39a.py — копия stages/26-battle-exact/src/olib17.py (чужой src не импортируем); rndshim.so — бинарник этапа 17.
"""
import argparse, bisect, glob, hashlib, json, re, struct, sys, threading, time
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
from olib39a import *  # noqa

OUT = WORK / 'a'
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
           'destBld', 'routeLen', 'prov', 'work', 'sTarget', 'sRes1', 'sRes2', 'sStage', 'reason', 'u100', 'realMode'}
STARTS = {  # имя → (старт, секунд в провинции)
    's3': (MAIN / 'work/5-core/saves/s3-built/X.tsg', 4),
    's6': (MAIN / 'work/5-core/saves/s6-year/X.tsg', 4),
    's3q': (MAIN / 'work/5-core/saves/s3-built/X.tsg', 0.3),
    's6q': (MAIN / 'work/5-core/saves/s6-year/X.tsg', 0.3),
}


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




def enter(name):
    src, secs = STARTS[name]
    D = OUT / name
    shutil.rmtree(D, ignore_errors=True)
    D.mkdir(parents=True)
    put(src, D / 'start.tsg')
    put(D / 'start.tsg', D / 'in' / 'save00.tsg')
    put(RNDSHIM, D / 'in' / 'rndshim.so')
    s = Session(f's39a-{name}', scen=('menu',), saves=D / 'in', env=RNDSHIM_ENV)
    meta = dict(id=name, start=str(src.relative_to(MAIN)), secs=secs)
    tr = None
    try:
        s.load(0)
        meta['globLoad'] = s.mem.glob()
        tr = ProvTracer(s.mem)
        s.mark()
        s.live(f'move {PROV_RCLICK[0]} {PROV_RCLICK[1]}', 'sleep 0.3', f'rclick {PROV_RCLICK[0]} {PROV_RCLICK[1]}')
        if not s.live('wait_log "Shell Changed to Province Shell" 30'):
            raise RuntimeError('не вошёл в 25')
        meta['fEnter'] = s.mem.frame()
        s.live(f'sleep {secs}')
        meta['fEsc'] = s.mem.frame()
        s.live('key Escape', 'wait_log "Shell Restored to Realm Shell" 30', 'sleep 1')
        meta['frames'] = tr.stop(D / 'trace.jsonl')
        tr = None
        meta['log'] = [l for l in s.since().splitlines() if 'dspshim' not in l][-80:]
        s.live(f'move {REALM_PARK[0]} {REALM_PARK[1]}', 'sleep 0.5')
        put(s.save(1), D / 'after.tsg')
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


# Строка 10 (e37-school): точки и паузы — копия stages/37-feedback-7/src/oracle/school.txt (шаги 1–3), дальше — свои сохранения:
# exit.tsg — сразу после выхода (где строители и носильщики), built.tsg — после «… has built» до входа, after.tsg — вход → выход.
SCHOOL_BUILD = ['click 371 13', 'sleep 1.5', 'click 672 239', 'sleep 1', 'click 673 207', 'sleep 1', 'move 240 470', 'sleep 1',
                'click 240 470', 'sleep 1.5', 'click 291 422', 'sleep 1.5', 'move 400 560', 'sleep 0.5',
                *(['click 755 273', 'sleep 0.3'] * 20), 'move 400 560', 'sleep 0.5']
SCHOOL_TIME = ['move 310 14', 'down', 'sleep 0.2', 'move 350 14', 'sleep 0.2', 'move 395 14', 'sleep 0.2', 'up', 'sleep 0.5',
               'click 277 13']


def school(name='school'):
    D = OUT / name
    shutil.rmtree(D, ignore_errors=True)
    (D / 'in').mkdir(parents=True)
    put(RNDSHIM, D / 'in' / 'rndshim.so')
    s = Session(f's39a-{name}', scen=('menu', 'prophecy', 'province'), saves=D / 'in', env=RNDSHIM_ENV, idle=900)
    meta = dict(id=name, start='новая партия (menu prophecy province)')
    tr = None
    try:
        s.live(*SCHOOL_BUILD)
        tr = ProvTracer(s.mem)
        s.live('sleep 30')
        meta['fEsc'] = s.mem.frame()
        s.mark()
        s.live('key Escape', 'wait_log "Shell Restored to Realm Shell" 10', 'sleep 2')
        meta['frames1'] = tr.stop(D / 'trace-walk.jsonl')
        tr = None
        put(s.save(1), D / 'exit.tsg')
        s.mark()
        s.live(*SCHOOL_TIME)
        if not s.live('wait_log "has built in the Halls of Freedom" 180'):
            raise RuntimeError('школа не достроилась')
        s.live('click 277 13', 'sleep 1')
        put(s.save(2), D / 'built.tsg')
        tr = ProvTracer(s.mem)
        s.to_province()
        s.live('sleep 2')
        meta['fEsc2'] = s.mem.frame()
        s.to_realm()
        meta['frames2'] = tr.stop(D / 'trace.jsonl')
        tr = None
        put(s.save(3), D / 'after.tsg')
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


def manifest():
    lines = []
    for p in sorted(OUT.rglob('*')):
        if p.is_file() and '/in/' not in str(p):
            lines.append(f'{hashlib.sha256(p.read_bytes()).hexdigest()}  {p.relative_to(MAIN / "work")}')
    (REPO / 'stages/39-province-enter/out/manifest-oracle-a.sha256').write_text('\n'.join(lines) + '\n')
    log(len(lines), 'файлов')


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('task', choices=['run', 'analyse', 'manifest'])
    ap.add_argument('ids', nargs='*')
    a = ap.parse_args()
    if a.task == 'run':
        for b in a.ids or list(STARTS):
            stop_check()
            school(b) if b.startswith('school') else enter(b)
    elif a.task == 'manifest':
        manifest()
    else:
        for d in a.ids:
            analyse(d)


if __name__ == '__main__':
    main()
