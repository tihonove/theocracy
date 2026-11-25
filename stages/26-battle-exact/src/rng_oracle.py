#!/usr/bin/env python3
"""Этап 26: бои эталона с трассой ГСЧ (rndshim этапа 17) и людьми по кадрам — для сверки боя порта кадр в кадр.

  python3 -I stages/26-battle-exact/src/rng_oracle.py run <имя> [<имя>…]   # съёмка (под блокировкой эталона), имена — BATTLES
  python3 -I stages/26-battle-exact/src/rng_oracle.py analyse <каталог>     # rnd.bin → rnd.jsonl (вызовы с именами функций)
  python3 -I stages/26-battle-exact/src/rng_oracle.py slice                 # → out/records/rng-battles.json (срез в git)
  python3 -I stages/26-battle-exact/src/rng_oracle.py manifest              # → out/manifest-rng.sha256

Бой: Load <старт> → правый клик по провинции на карте Realm → вход (ИИ ставит армию людьми, боевой ИИ) → игрок без
приказов → до «Battle situation end» (или предел секунд) → выход из игры. Записи — work/26-battle-exact/rng/<имя>/:
start.tsg, rnd.bin, rnd.jsonl, rnd-check.json, trace.jsonl (снимок кадра — последний, пока счётчик кадров и ГСЧ стояли:
состояние после кадра f, ГСЧ уже с контрольной суммой кадра f+1), meta.json, game.log.
Происхождение: ProvTracer, analyse, funcs/fname, read_bin — копия stages/17-ai-tactics/src/rnd.py; olib17.py — копия
stages/17-ai-tactics/src/olib.py (чужой src не импортируем); rndshim.so — бинарник этапа 17
(work/17-ai-tactics/rnd/rndshim.so, sha256 — stages/17-ai-tactics/out/manifest-scenarios.sha256).
"""
import argparse, bisect, glob, hashlib, json, re, struct, subprocess, sys, threading, time
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
from olib17 import *  # noqa

OUT = WORK / 'rng'
REC = REPO / 'stages/26-battle-exact/out/records'
TOWN = {31: (389, 379), 32: (450, 379)}                          # stages/10-realm realm_oracle.py town_xy (как этап 17)
AI_PTR = 0x84c75b4
RNG_SERVER = 0x8598718
READABLE = MAIN / 'work/4-balance/readable/theocracy.real'
NAMES = REPO / 'stages/4-balance/out/names'
TFIELDS = {'x', 'y', 'mode', 'status', 'doing', 'hp', 'mhp', 'st', 'att', 'def', 'xp', 'tribe', 'caste', 'target',
           'atkTarget', 'leader', 'building', 'dir', 'frame', 'endFrame', 'destX', 'destY', 'routeLen', 'prov', 'food'}
REC_SIZE = 48
# запрос осмотра (+0x19c → cLookAroundInterface, 0x44 байта), сервер осмотра, tribeMask, цель погони — копия
# stages/8-combat/src/battles_x.py (look_fields, LOOK_SERVER)
LOOK_OFF, LOOK_SIZE = 0x19c, 0x44
LOOK_SERVER = 0x859ae40
MAN_FIELDS.update(tgtX=(0x111, '<i'), tgtY=(0x115, '<i'), tmask=(0x1a0, '<I'), speed=(0x166, '<H'), stepAcc=(0x168, '<h'),
                  shooter=(0x187, '<H'), fgrid=(0x1bc, '<B'), forient=(0x1bd, '<B'), places=(0x1be, '<8i'))
TFIELDS |= {'tgtX', 'tgtY', 'tmask', 'speed', 'stepAcc', 'routePos', 'shooter', 'fgrid', 'forient', 'places'}
LEADER_CASTES = {10, 13, 29, 30, 33, 34, 35, 36, 37, 39}               # IS_LEADER_CASTE (port/src/core/castes.gen.ts)
MANREFS = 0x8601108                                               # int manRefs[] (notes-manrefs.md)
SQUAD = MAIN / 'work/8-combat/squad'                              # бой отряда этапа 8 (squad.py: start.tsg, setup.json)
FOE_AT = (560, 500)                                               # squad.py: точка появления врагов консолью


def look_fields(b):
    nxt, prv = struct.unpack_from('<II', b, 0)
    cx, cy = struct.unpack_from('<ii', b, 0xc)
    return dict(q=int(bool(nxt and prv)), cx=cx, cy=cy, rad=b[0x14], type=struct.unpack_from('<i', b, 0x18)[0],
                ready=b[0x38], found=struct.unpack_from('<H', b, 0x39)[0], delay=struct.unpack_from('<h', b, 0x40)[0])
# имя → (старт, провинция, предел секунд). c2 — кусок c2 этапа 13 (before.tsg: армия Axocopan в 32 = 6);
# B1–B3 — старты этапа 17 (вход в 31, 24 воина игрока, армия Axocopan 20 / 60 / 158).
BATTLES = {
    'c2': (MAIN / 'work/13-playthrough/play/c2/before.tsg', 32, 150),
    'B1': (MAIN / 'work/17-ai-tactics/battle/B1/start.tsg', 31, 150),
    'B2': (MAIN / 'work/17-ai-tactics/battle/B2/start.tsg', 31, 150),
    'B3': (MAIN / 'work/17-ai-tactics/battle/B3/start.tsg', 31, 150),
    # этап 26, заход 2: B4 — старт B1 с армией Axocopan 40; C5 — c1/arr этапа 13 с армией в 32 = 10;
    # SQ — бой отряда этапа 8 (своя 25, командир + 5 мечников; 5 врагов консолью `man swordsman 1 5`)
    'B4': (MAIN / 'work/17-ai-tactics/battle/B1/start.tsg', 31, 150, 'g.empireAI[1].provinces[31].army = 40;'),
    'C5': (MAIN / 'work/13-playthrough/play/c1/arr.tsg', 32, 150, 'g.empireAI[1].provinces[32].army = 10;'),
    'SQ': (SQUAD / 'start.tsg', 25, 150),
}


def edit_tsg(src, dst, js):
    r = subprocess.run(['node', '--import', './register.mjs', 'edit-tsg.ts', str(src), str(dst), js], cwd=HERE,
                       capture_output=True, text=True)
    if r.returncode:
        raise RuntimeError(r.stderr[-2000:])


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


def battle(name):
    src, prov, secs, *js = BATTLES[name]
    D = OUT / name
    shutil.rmtree(D, ignore_errors=True)
    D.mkdir(parents=True)
    if js:
        edit_tsg(src, D / 'start.tsg', js[0])
    else:
        put(src, D / 'start.tsg')
    put(D / 'start.tsg', D / 'in' / 'save00.tsg')
    put(RNDSHIM, D / 'in' / 'rndshim.so')
    s = Session(f's26-rng-{name}', scen=('menu',), saves=D / 'in', env=RNDSHIM_ENV)
    meta = dict(id=name, start=str(src.relative_to(MAIN)), prov=prov, edited=js[0] if js else None)
    tr = None
    try:
        s.load(0)
        meta['globLoad'] = s.mem.glob()
        tr = ProvTracer(s.mem)
        if prov == 25:
            s.to_province()
            known = set(s.mem.men())
            meta['spawnFrame'] = [s.mem.frame()]
            s.console('man swordsman 1 5', 'created', at=FOE_AT)
            meta['spawnFrame'].append(s.mem.frame())
            meta['foe'] = sorted(set(s.mem.men()) - known)
        else:
            x, y = TOWN[prov]
            s.mark()
            s.live(f'move {x} {y}', 'sleep 0.3', f'rclick {x} {y}')
            if not s.live('wait_log "Shell Changed to Province Shell" 30'):
                raise RuntimeError(f'не вошли в {prov}')
        s.mark()
        t0 = time.time()
        ended = s.live(f'wait_log "Battle situation end" {secs}')
        meta['battleEnded'] = ended
        meta['secs'] = round(time.time() - t0, 1)
        s.live('sleep 1')
        meta['log'] = [l for l in s.since().splitlines() if 'dspshim' not in l][-80:]
        meta['frames'] = tr.stop(D / 'trace.jsonl')
        tr = None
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


def slice_():
    """Срез в git: по бою — счёт ГСЧ эталона по кадрам провинции после Load ([кадр, count последнего вызова кадра]) и
    вызовы входа (кадр 0) сериями [count первого, число, место, вызывающий]; люди — в trace.jsonl (манифест)."""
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
        meta = json.loads((D / 'meta.json').read_text())
        out[D.name] = dict(prov=meta['prov'], ended=meta.get('battleEnded'), frames=sorted([f, c] for f, c in last.items()), enter=enter)
    (REC / 'rng-battles.json').write_text(json.dumps(out, separators=(',', ':')) + '\n')
    log('rng-battles.json', (REC / 'rng-battles.json').stat().st_size)


def manifest():
    lines = []
    for p in sorted(OUT.rglob('*')):
        if p.is_file() and '/in/' not in str(p):
            lines.append(f'{hashlib.sha256(p.read_bytes()).hexdigest()}  {p.relative_to(MAIN / "work")}')
    (REPO / 'stages/26-battle-exact/out/manifest-rng.sha256').write_text('\n'.join(lines) + '\n')
    log(len(lines), 'файлов')


# заход 3: W0 — поход войска в лагерь куска c0 этапа 13 (новая партия → 25 → L-лагерь → рамка → правый клик по лагерю), с
# трассой ГСЧ и людьми по кадрам; после похода — Realm и сохранение (порядок людей отряда = порядок входа в лагерь).
# Точки экрана — копия stages/13-playthrough/src/play_oracle.py (CAMP_AT, CAMP_CLICK, WARRIORS_RECT, rect)
CAMP_AT, CAMP_CLICK, WARRIORS_RECT = (250, 450), (240, 440), (160, 180, 300, 365)


def walk(name='W0'):
    D = OUT / name
    shutil.rmtree(D, ignore_errors=True)
    (D / 'in').mkdir(parents=True)
    put(RNDSHIM, D / 'in' / 'rndshim.so')
    s = Session(f's26-rng-{name}', scen=('menu', 'prophecy', 'province'), saves=D / 'in', env=RNDSHIM_ENV, idle=900)
    meta = dict(id=name, start='новая партия (menu prophecy province)', prov=25)
    tr = ProvTracer(s.mem)
    try:
        s.live('sleep 1')
        meta['f0'] = s.mem.frame()
        s.live('key l', 'sleep 1', f'move {CAMP_AT[0]} {CAMP_AT[1]}', 'sleep 0.8', f'click {CAMP_AT[0]} {CAMP_AT[1]}', 'sleep 1.5')
        meta['fCamp'] = s.mem.frame()
        x0, y0, x1, y1 = WARRIORS_RECT
        s.live(f'move {x0} {y0}', 'down', 'sleep 0.2', f'move {(x0 + x1) // 2} {(y0 + y1) // 2}', 'sleep 0.2',
               f'move {x1} {y1}', 'sleep 0.2', 'up', 'sleep 0.8')
        meta['fRect'] = s.mem.frame()
        s.live('move 760 590', 'sleep 0.5', f'move {CAMP_CLICK[0]} {CAMP_CLICK[1]}', 'sleep 0.3')
        meta['fClickBefore'] = s.mem.frame()
        s.live(f'rclick {CAMP_CLICK[0]} {CAMP_CLICK[1]}')
        meta['fClickAfter'] = s.mem.frame()
        s.live('sleep 14')
        meta['frames'] = tr.stop(D / 'trace.jsonl')
        tr = None
        s.to_realm()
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


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('task', choices=['run', 'analyse', 'slice', 'manifest'])
    ap.add_argument('ids', nargs='*')
    a = ap.parse_args()
    if a.task == 'run':
        for b in a.ids or list(BATTLES):
            stop_check()
            walk(b) if b.startswith('W') else battle(b)
    elif a.task == 'slice':
        slice_()
    elif a.task == 'manifest':
        manifest()
    else:
        for d in a.ids:
            analyse(d)


if __name__ == '__main__':
    main()
