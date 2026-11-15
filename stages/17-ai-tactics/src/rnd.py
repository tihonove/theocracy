#!/usr/bin/env python3
"""Трасса ГСЧ эталона с адресами возврата (rndshim) и покадровая трасса людей провинции (этап 17, кусок Б′).

  stages/17-ai-tactics/src/rndshim/build.sh                       # rndshim.so → work/17-ai-tactics/rnd/
  python3 -I stages/17-ai-tactics/src/rnd.py check                # шим не меняет ГСЧ: Load S10 → провинция 25 → 5 с
  python3 -I stages/17-ai-tactics/src/rnd.py e1 emulate|escape    # Е1 этапа 10: вход в 31 с армией ИИ → 3 с → выход
  python3 -I stages/17-ai-tactics/src/rnd.py battle B1|B2|B3      # вход в 31 (армия ИИ n) → бой ~40 с (~1200 кадров), игрок стоит
  python3 -I stages/17-ai-tactics/src/rnd.py analyse <каталог>    # rnd.bin → rnd.jsonl (вызовы с именами функций)
  python3 -I stages/17-ai-tactics/src/rnd.py summary              # → out/records/rnd-e1.json, rnd-battle.json
  python3 -I stages/17-ai-tactics/src/rnd.py manifest             # → out/manifest-scenarios.sha256 (все записи этапа)
Формат записей — stages/17-ai-tactics/out/notes-rnd-shim.md.
"""
import argparse, bisect, glob, json, re, struct, sys, threading, time
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
from olib import *  # noqa

RND = WORK / 'rnd'
BAT = WORK / 'battle'
REC = REPO / 'stages/17-ai-tactics/out/records'
E0 = MAIN / 'work/10-realm/scenarios/e0-attack-31/after.tsg'   # 24 воина игрока в точке входа 31, война с Axocopan
S10 = WORK / 'surrender/starts/S10/start.tsg'
TOWN = {31: (389, 379), 32: (450, 379)}                         # stages/10-realm realm_oracle.py town_xy
EXIT_ESCAPE, EXIT_EMULATE = (365, 331), (432, 331)              # cVOProvExit (этап 14)
AI_PTR = 0x84c75b4                                               # cBattleAI* (notes-battleai.md §0)
RNG_SERVER = 0x8598718
READABLE = MAIN / 'work/4-balance/readable/theocracy.real'
NAMES = REPO / 'stages/4-balance/out/names'
BATTLES = {'B1': 20, 'B2': 60, 'B3': None}                      # армия Axocopan в 31 (None — как в сохранении, 158)
TFIELDS = {'x', 'y', 'mode', 'status', 'doing', 'hp', 'mhp', 'st', 'att', 'def', 'xp', 'tribe', 'caste', 'target',
           'atkTarget', 'leader', 'building', 'dir', 'frame', 'endFrame', 'destX', 'destY', 'routeLen', 'prov', 'food'}
REC_SIZE = 48


class ProvTracer:
    """По кадрам провинции: люди с полем prov = текущая провинция, ГСЧ, счётчики, состояние cBattleAI. Снимок кадра —
    последний, снятый, пока счётчик кадров и ГСЧ стояли."""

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
            pp = struct.unpack('<I', self.mem.read(p + 0xc4, 4))[0]   # prov каждого — заново: люди точки входа
            if pp != P:                                                   # переходят в провинцию при входе
                continue
            men[i] = self.mem.man(p, self.fields)
        ai = self.mem.u32(AI_PTR)
        st = self.mem.read(ai + 0x14, 5) if ai else None
        return dict(prov=P, ai=[ai, st[0], struct.unpack('<i', st[1:5])[0]] if ai else None, men=men)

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
                fo.write(json.dumps({'f': f, 't': t, **g, 'ai': s['ai'], 'men': s['men']}, separators=(',', ':')) + '\n')
        return len(self.frames)


def shim_saves(D, save):
    put(save, D / 'in' / 'save00.tsg')
    put(RNDSHIM, D / 'in' / 'rndshim.so')
    return D / 'in'


def collect(s, D, meta):
    for f in ('game.log', 'game.tlog'):
        if (s.dir / f).exists():
            put(s.dir / f, D / f)
    for p in s.dir.glob('*.png'):
        put(p, D / p.name)
    if RND_BIN.exists():
        put(RND_BIN, D / 'rnd.bin')
    meta['run'] = str(s.dir.relative_to(MAIN))
    (D / 'meta.json').write_text(json.dumps(meta, indent=1, ensure_ascii=False))


def enter(s, prov, meta):
    x, y = TOWN[prov]
    meta['globBeforeClick'] = s.mem.glob()
    s.mark()
    s.live(f'move {x} {y}', 'sleep 0.3')
    meta['globBeforeRclick'] = s.mem.glob()
    s.live(f'rclick {x} {y}')
    if not s.live('wait_log "Shell Changed to Province Shell" 30'):
        raise RuntimeError(f'не вошли в {prov}')
    meta['enterLog'] = [l for l in s.since().splitlines() if 'dspshim' not in l][-60:]


def check():
    """Шим: тот же ГСЧ. Load S10 (этап 17, капитуляция) → провинция 25 → 5 с → выход. Проверка — в analyse."""
    D = RND / 'check'
    shutil.rmtree(D, ignore_errors=True)
    D.mkdir(parents=True)
    s = Session('s17-rnd-check', scen=('menu',), saves=shim_saves(D, S10), env=RNDSHIM_ENV)
    meta = dict(id='check', save='surrender/starts/S10/start.tsg')
    tr = None
    try:
        s.load(0)
        meta['globLoad'] = s.mem.glob()
        tr = ProvTracer(s.mem)
        s.to_province()
        s.live('sleep 5')
        meta['frames'] = tr.stop(D / 'trace.jsonl')
        tr = None
        meta['ok'] = True
    except Exception as e:  # noqa
        meta['ok'], meta['error'] = False, str(e)
        if tr:
            tr.stop(D / 'trace.jsonl')
    finally:
        s.quit()
    collect(s, D, meta)
    analyse(D)


def e1(how):
    """Е1 этапа 10 (realm_oracle.py attack_emulate) с шимом: Load e0-attack-31/after.tsg → правый клик по 31 → 3 с →
    Escape → окно выхода → Emulate/Escape → Return → [окно итогов → Ok] → Realm → 2 с → сохранение after.tsg."""
    D = RND / f'e1-{how}'
    shutil.rmtree(D, ignore_errors=True)
    D.mkdir(parents=True)
    s = Session(f's17-rnd-e1-{how}', scen=('menu',), saves=shim_saves(D, E0), env=RNDSHIM_ENV)
    meta = dict(id=f'e1-{how}', save='10-realm/scenarios/e0-attack-31/after.tsg', how=how)
    tr = None
    try:
        s.load(0)
        meta['globLoad'] = s.mem.glob()
        tr = ProvTracer(s.mem)
        enter(s, 31, meta)
        s.live('sleep 3')
        s.mark()
        btn = EXIT_EMULATE if how == 'emulate' else EXIT_ESCAPE
        meta['globBeforeEscape'] = s.mem.glob()
        s.live('key Escape', 'sleep 0.6')
        s.live(f'move {btn[0]} {btn[1]}', 'sleep 0.3', f'click {btn[0]} {btn[1]}', 'sleep 0.6')
        s.live('key Return')
        ok = s.live('wait_log "(Shell Restored to Realm Shell|Show battlestat)" 20')
        if ok and 'Show battlestat' in s.since():
            s.live('sleep 1.5')
            s.shot('battlestat', park=(400, 560))
            meta['globBattlestat'] = s.mem.glob()
            s.live('move 400 424', 'sleep 0.3', 'click 400 424', 'sleep 1')
            ok = s.live('wait_log "Shell Restored to Realm Shell" 20')
        meta['exitLog'] = [l for l in s.since().splitlines() if 'dspshim' not in l]
        s.live('sleep 2')
        meta['globRealm'] = s.mem.glob()
        meta['frames'] = tr.stop(D / 'trace.jsonl')
        tr = None
        if not ok:
            raise RuntimeError('не вышли в Realm')
        put(s.save(1), D / 'after.tsg')
        meta['ok'] = True
    except Exception as e:  # noqa
        meta['ok'], meta['error'] = False, str(e)
        log('ОШИБКА', e)
        if tr:
            tr.stop(D / 'trace.jsonl')
    finally:
        s.quit()
    collect(s, D, meta)
    analyse(D)


def battle(bid, secs=40):
    """Вход игрока в 31 (24 воина в точке входа, e0-attack-31) с армией Axocopan n → бой ~secs с, игрок стоит (приказов
    нет: ИИ «seek&destroy» приходит сам) → трасса людей по кадрам + ГСЧ с адресами."""
    n = BATTLES[bid]
    D = BAT / bid
    shutil.rmtree(D, ignore_errors=True)
    D.mkdir(parents=True)
    src = E0
    if n is not None:
        src = D / 'start.tsg'
        r = subprocess.run(['node', '--import', './register.mjs', 'army_save.ts', str(E0), str(src), '1', '31', str(n)],
                           cwd=HERE, capture_output=True, text=True, check=True)
        log(r.stdout.strip())
    else:
        put(E0, D / 'start.tsg')
    s = Session(f's17-battle-{bid}', scen=('menu',), saves=shim_saves(D, src), env=RNDSHIM_ENV)
    meta = dict(id=bid, army=n, save=f'battle/{bid}/start.tsg', base='10-realm/scenarios/e0-attack-31/after.tsg')
    tr = None
    try:
        s.load(0)
        meta['globLoad'] = s.mem.glob()
        tr = ProvTracer(s.mem)
        enter(s, 31, meta)
        s.mark()
        s.live(f'sleep {secs}')
        meta['log'] = [l for l in s.since().splitlines() if 'dspshim' not in l and re.search(r'Battle|surrend|Died|Hero|BATTLE|harmless', l)]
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
    collect(s, D, meta)
    analyse(D)


# ---------------------------------------------------------------- разбор
_FUNCS = None


def funcs():
    """Начала функций theocracy.real (псевдокод: «// @ адрес», имя — заголовок; имена этапа 4 — поверх) → (адреса, имена)."""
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
    """rnd.bin → rnd.jsonl: {seq, obj ('S' — RandomServer, 'o' — иной), count, x, pf (кадр провинции), at [имя+смещение ×6]};
    проверки: у RandomServer count подряд +1 и x — шаг LCG (шим видит каждый вызов); снимки трассы (count, x) есть среди вызовов."""
    D = Path(D)
    if not (D / 'rnd.bin').exists():
        log('нет rnd.bin', D)
        return
    recs = read_bin(D / 'rnd.bin')
    gaps, prev = [], None
    states = set()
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
        miss = 0
        n = 0
        for l in open(D / 'trace.jsonl'):
            row = json.loads(l)
            c, x = row['rng']
            if c == 0:
                continue
            n += 1
            if (c, x) not in states:
                miss += 1
        res['traceStates'], res['traceMissing'] = n, miss
    (D / 'rnd-check.json').write_text(json.dumps(res, indent=1))
    log(D.name, res)


def runs(D, lo=1, hi=None, depth=2):
    """Вызовы RandomServer после последнего сброса ГСЧ (Load) → серии [кадр провинции, count первого, число, at0, at1…]."""
    rows = [json.loads(l) for l in open(Path(D) / 'rnd.jsonl')]
    i = max(k for k, r in enumerate(rows) if r['obj'] == 'S' and r['count'] == 1)
    out = []
    for r in rows[i:]:
        if r['obj'] != 'S' or r['count'] < lo or (hi is not None and r['count'] > hi):
            continue
        key = [r['pf'], *r['at'][:depth]]
        if out and out[-1][0] == key[0] and out[-1][3:] == key[1:] and out[-1][1] + out[-1][2] == r['count']:
            out[-1][2] += 1
        else:
            out.append([key[0], r['count'], 1, *key[1:]])
    return out


def men_events(D):
    """Из трассы людей: первый кадр (номер → племя, каста, клетка, HP, лидер), затем смерти, смена касты/племени, новые."""
    first, prev, ev = None, {}, []
    for l in open(Path(D) / 'trace.jsonl'):
        r = json.loads(l)
        men = r['men']
        if first is None:
            first = dict(f=r['f'], men={i: [v['tribe'], v['caste'], v['x'], v['y'], v['hp'], v['leader'], v['mode'], v['status']]
                                       for i, v in men.items()})
        for i, v in men.items():
            p = prev.get(i)
            if p is None:
                if prev:
                    ev.append([r['f'], 'new', int(i), v['tribe'], v['caste'], v['x'], v['y'], v['hp']])
                continue
            if p['hp'] > 0 and v['hp'] <= 0:
                ev.append([r['f'], 'died', int(i), v['tribe'], v['caste']])
            if (p['caste'], p['tribe']) != (v['caste'], v['tribe']):
                ev.append([r['f'], 'caste', int(i), p['tribe'], p['caste'], v['tribe'], v['caste']])
        prev = men
    return first, ev


def summary():
    """Срезы в git: out/records/rnd-e1.json, rnd-battle.json (формат — notes-rnd-shim.md)."""
    REC.mkdir(parents=True, exist_ok=True)
    e1 = {}
    for h in ('emulate', 'escape'):
        D = RND / f'e1-{h}'
        if not (D / 'rnd.jsonl').exists():
            continue
        m = json.loads((D / 'meta.json').read_text())
        lo = m['globBeforeEscape']['rng'][0] - 40
        e1[h] = dict(meta={k: m.get(k) for k in ('globLoad', 'globBeforeClick', 'globBeforeEscape', 'globBattlestat', 'globRealm', 'exitLog')},
                     enter=[x for x in runs(D, 1, None, 2) if x[0] == 0], exit=runs(D, lo, None, 3))
    (REC / 'rnd-e1.json').write_text(json.dumps(e1, separators=(',', ':')) + '\n')
    bt = {}
    for b in BATTLES:
        D = BAT / b
        if not (D / 'rnd.jsonl').exists():
            continue
        m = json.loads((D / 'meta.json').read_text())
        first, ev = men_events(D)
        ai = []
        for l in open(D / 'trace.jsonl'):
            r = json.loads(l)
            ai.append([r['f'], r['rng'][0], r['rng'][1], r['ai'][1] if r['ai'] else None])
        bt[b] = dict(army=m['army'], log=m.get('log'), runs=runs(D, 1, None, 3), first=first, events=ev, frames=ai)
    (REC / 'rnd-battle.json').write_text(json.dumps(bt, separators=(',', ':')) + '\n')
    for p in ('rnd-e1.json', 'rnd-battle.json'):
        log(p, (REC / p).stat().st_size)


def manifest():
    import hashlib
    lines = []
    for root in (RND, BAT, WORK / 'surrender', WORK / 'patrol', WORK / 'capture'):
        for p in sorted(root.rglob('*')):
            if p.is_file() and '/in/' not in str(p) and p.suffix in ('.tsg', '.jsonl', '.json', '.png', '.log', '.tlog', '.bin', '.so'):
                lines.append(f'{hashlib.sha256(p.read_bytes()).hexdigest()}  {p.relative_to(MAIN / "work")}')
    out = REPO / 'stages/17-ai-tactics/out/manifest-scenarios.sha256'
    out.write_text('\n'.join(lines) + '\n')
    log(len(lines), 'файлов')


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('task', choices=['check', 'e1', 'battle', 'analyse', 'summary', 'manifest'])
    ap.add_argument('ids', nargs='*')
    a = ap.parse_args()
    if a.task == 'check':
        stop_check(); check()
    elif a.task == 'e1':
        for h in a.ids or ['emulate', 'escape']:
            stop_check(); e1(h)
    elif a.task == 'battle':
        for b in a.ids or list(BATTLES):
            stop_check(); battle(b)
    elif a.task == 'summary':
        summary()
    elif a.task == 'manifest':
        manifest()
    else:
        for d in a.ids:
            analyse(d)


if __name__ == '__main__':
    main()
