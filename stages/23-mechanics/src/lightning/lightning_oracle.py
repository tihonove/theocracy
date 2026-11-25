#!/usr/bin/env python3
"""Молния Spears of Lightning (cLightningUFO) с эталона (этап 23): бои «копейщик с Spears of Lightning против врагов»
в провинции 25, по кадрам из памяти игры — люди (поля как у боёв этапа 8) и ufoList провинции (молнии с полями, снаряды).

  python3 -I stages/23-mechanics/src/lightning/lightning_oracle.py setup L1 [L2…]   # новая партия → start.tsg
  python3 -I stages/23-mechanics/src/lightning/lightning_oracle.py run L1 [L2…] [--reps 2]
  python3 -I stages/23-mechanics/src/lightning/lightning_oracle.py shots L1                # кадры экрана с молнией (вид)
  python3 -I stages/23-mechanics/src/lightning/lightning_oracle.py records          # → out/records/lightning-<бой>-rep<k>.json
  python3 -I stages/23-mechanics/src/lightning/lightning_oracle.py manifest         # → out/manifest-lightning.sha256

setup: Prophecy → провинция 25 → консоль `killtribe 0` → свой копейщик `man spearman 0 1` у точки L → выделить рамкой →
`mitem 27` (Spears of Lightning) рядом, правый клик — подобрать (надевается) → `maninfo` → Realm → сохранение →
work/23-mechanics/lightning/<L>/start.tsg.
run: Load start.tsg → провинция → запись по кадрам → враги консолью `man <каста> 1 <n>` у точки R → до «Battle situation
end» (или 150 с) → Realm. Запись: rep<k>/trace.jsonl (на кадр: люди провинции, поля FIELDS; ufoList: молнии {frame +0xc,
x +0x10, y +0x14}, снаряды {vt, shooter +0xc, target +0xe}; ГСЧ RandomServer), meta.json (формат боёв этапа 8: own, foe,
frameOrder, deaths, …), game.log («MI_SOF:Special Hit» — печать cMI_Spears_of_Lightning::vslot4 0x81fe700 на каждую молнию).
Сеанс, чтение памяти, консоль — помощники этапа (src/dragon/mlib.py, копия помощников этапов 8–12); бокс, maninfo и разбор
боя — копия stages/8-combat/src/battles.py (чужой src не импортируем). Память игры только читается.
"""
import argparse, hashlib, json, re, shutil, struct, sys, threading, time
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent / 'dragon'))
import mlib  # noqa: E402
from mlib import CURPROV_ADDR, MAIN, REPO, Session, log, put, rng, stop_check  # noqa: E402

ROOT = MAIN / 'work/23-mechanics/lightning'
mlib.WORK = ROOT                      # сеансы — в свой каталог
REC = REPO / 'stages/23-mechanics/out/records'
MANIFEST = REPO / 'stages/23-mechanics/out/manifest-lightning.sha256'
L, R = (250, 470), (500, 470)         # как у боёв этапа 8
ITEM = 27                             # Spears of Lightning (MagicItem_Create 0x820d1f0, тип 0x1b)

# бой: (своя сторона [(каста, n)], враг [(каста, n)], описание)
BATTLES = {
    'L1': ([('spearman', 1)], [('swordsman', 1)], 'копейщик с Spears of Lightning против мечника (бросок и ближний бой)'),
    'L2': ([('spearman', 1)], [('swordsman', 3)], 'копейщик с Spears of Lightning против 3 мечников (молнии по разным целям)'),
    'L3': ([('spearman', 1)], [('archer', 1)], 'копейщик с Spears of Lightning против лучника (перестрелка: молния на каждый бросок)'),
}
FIELDS = {'x', 'y', 'mode', 'status', 'doing', 'speed', 'st', 'mst', 'hp', 'mhp', 'att', 'matt', 'def', 'mdef', 'xp',
          'target', 'atkTarget', 'cooldown', 'tribe', 'caste', 'appeared', 'building', 'dir', 'poisoned', 'bonus', 'lead',
          'nitems', 'stun', 'frame', 'endFrame', 'index', 'prov'}

UFO_LIST = 0x40b80                    # cProvince +0x40b80 ufoList (structs.md)
VT_LIGHTNING = 0x0839c680             # vtable cLightningUFO (cLightningUFO.c)
VT_MISSILE = {0x08401da0: 'spear', 0x083fde40: 'arrow'}   # cSpear, cArrow (cSpear.c, cArrow.c)


def ufos(mem):
    """ufoList открытой провинции по порядку: молния {k:'L', frame, x, y}; снаряд {k, shooter, target}; прочее {k:'other', vt}."""
    P = mem.u32(CURPROV_ADDR)
    if not P:
        return None
    n = mem.u32(P + UFO_LIST)
    out = []
    for _ in range(4000):
        if not n:
            break
        nxt = mem.u32(n)
        if nxt == 0:          # страж списка
            break
        vt = mem.u32(n + 8)
        if vt == VT_LIGHTNING:
            b = mem.read(n, 0x18)
            fr, x, y = struct.unpack_from('<Iii', b, 0xc)
            out.append({'k': 'L', 'frame': fr, 'x': x, 'y': y})
        elif vt in VT_MISSILE:
            b = mem.read(n, 0x10)
            sh, tg = struct.unpack_from('<HH', b, 0xc)
            out.append({'k': VT_MISSILE[vt], 'shooter': sh, 'target': tg})
        else:
            out.append({'k': 'other', 'vt': vt})
        n = nxt
    return out


class LTracer:
    """На каждый кадр провинции — последний снимок, снятый, пока счётчик кадров стоял: люди провинции, ufoList, ГСЧ."""

    def __init__(self, mem, path, idx, known, period=0.002):
        """idx — свои; known — номера людей до записи: читаются idx и все НОВЫЕ (враги консоли), как Tracer этапа 8 —
        чтение всех 2048 людей медленное, кадры пропускаются."""
        self.mem, self.path, self.period, self.idx, self.known = mem, Path(path), period, set(idx), set(known)
        self.rows = {}
        self.stop_ev = threading.Event()
        self.th = threading.Thread(target=self._run, daemon=True)
        self.th.start()

    def _run(self):
        m = self.mem
        while not self.stop_ev.is_set():
            try:
                f1 = m.frame()
                P = m.u32(CURPROV_ADDR)
                u = ufos(m)
                r = rng(m)
                ptrs = m.man_ptrs()
                idx = self.idx | {i for i, p in enumerate(ptrs) if p and i not in self.known}
                men = {i: v for i, v in m.men(idx, fields=FIELDS).items() if P and v['prov'] == P}
                f2 = m.frame()
            except OSError:
                break
            if f1 == f2 and P:
                for v in men.values():
                    v.pop('prov')
                    v.pop('index', None)
                self.rows[f1] = {'f': f1, 't': round(time.time(), 4), 'men': men, 'ufos': u, 'rng': [r['count'], r['x']]}
            time.sleep(self.period)

    def stop(self):
        self.stop_ev.set()
        self.th.join(5)
        self.path.parent.mkdir(parents=True, exist_ok=True)
        with open(self.path, 'w') as fo:
            for f in sorted(self.rows):
                fo.write(json.dumps(self.rows[f], separators=(',', ':')) + '\n')
        fs = sorted(self.rows)
        return {'frames': len(fs), 'missed': [f for f in range(fs[0], fs[-1]) if f not in self.rows] if fs else []}


def box(s, x0, y0, x1, y1):
    s.live(f'move {x0} {y0}', 'sleep 0.2', 'down', 'sleep 0.2', f'move {(x0 + x1) // 2} {(y0 + y1) // 2}', 'sleep 0.2',
           f'move {x1} {y1}', 'sleep 0.3', 'up', 'sleep 0.5')


def maninfo(s):
    t = s.console('maninfo', 'Index', at=(780, 580))
    d = {'raw': t}
    for l in t:
        for k, v in re.findall(r'(\w+) : (-?\d+)', l):
            d[k] = int(v)
        m = re.search(r'XP: (\d+)  HP: (\d+)/(\d+)  ST: (\d+)/(\d+)  ATT: (\d+)/(\d+)  DEF: (\d+)/(\d+)', l)
        if m:
            d['stats'] = list(map(int, m.groups()))
    return d


def setup(bid):
    """Своя сторона (после killtribe 0) и Spears of Lightning → Realm → start.tsg."""
    own, foe, desc = BATTLES[bid]
    D = ROOT / bid
    D.mkdir(parents=True, exist_ok=True)
    s = Session(f's23-{bid}-setup', scen=('menu', 'prophecy', 'province'))
    try:
        m = s.mem
        s.console('killtribe 0', at=(400, 300))
        s.live('sleep 3')
        idx = []
        for k, (caste, n) in enumerate(own):
            before = set(m.men())
            s.console(f'man {caste} 0 {n}', 'created', at=(L[0] + 40 * k, L[1] - 25 * k))
            idx += sorted(set(m.men()) - before)
        notes = {}
        box(s, L[0] - 60, L[1] - 70, L[0] + 60, L[1] + 20)
        px, py = L[0] + 60, L[1] + 30
        s.console(f'mitem {ITEM}', 'added', at=(px, py))
        s.live(f'move {px - 15} {py - 18}', 'sleep 0.3', f'rclick {px - 15} {py - 18}', 'sleep 6')
        notes['maninfo'] = maninfo(s)
        notes['men'] = m.men(set(idx))
        s.shot('setup', park=(700, 590))
        put(s.dir / 'setup.png', D / 'setup.png')
        s.to_realm()
        put(s.save(0), D / 'start.tsg')
        (D / 'setup.json').write_text(json.dumps(dict(id=bid, desc=desc, own=idx, foe=foe, notes=notes,
                                                      run=str(s.dir.relative_to(MAIN))), indent=1, ensure_ascii=False))
        log(bid, 'свои', idx, 'предметов', [v.get('nitems') for v in notes['men'].values()])
    finally:
        s.quit()


def run(bid, rep):
    sj = json.loads((ROOT / bid / 'setup.json').read_text())
    own = sj['own']
    D = ROOT / bid / f'rep{rep}'
    if D.exists():
        shutil.rmtree(D)
    D.mkdir(parents=True)
    tmp = D / 'in'
    put(ROOT / bid / 'start.tsg', tmp / 'save00.tsg')
    s = Session(f's23-{bid}-r{rep}', scen=('menu',), saves=tmp)
    meta = dict(battle=bid, rep=rep, desc=sj['desc'], start=f'{bid}/start.tsg', own=own)
    tr = None
    try:
        m = s.mem
        s.load(0)
        s.to_province()
        known = set(m.men())
        s.mark()
        tr = LTracer(m, D / 'trace.jsonl', own, known, period=0.001)
        meta['spawn'] = []
        for k, (caste, n) in enumerate(sj['foe']):
            at = (R[0] - 40 * k, R[1] - 25 * k)
            f0 = m.frame()
            s.console(f'man {caste} 1 {n}', 'created', at=at)
            meta['spawn'].append(dict(cmd=f'man {caste} 1 {n}', screen=list(at), frameBefore=f0, frameAfter=m.frame()))
        meta['foe'] = sorted(set(m.men()) - known)
        meta['battleEndLog'] = s.live('wait_log "Battle situation end" 150')
        s.live('sleep 2')
        meta['trace'] = tr.stop()
        tr = None
        txt = s.since()
        meta['specialHits'] = txt.count('MI_SOF:Special Hit')
        meta['log'] = [l for l in txt.splitlines() if re.search(r'Battle|GAME OVER|MESSAGE|Shell|surrender|Died|MI_SOF', l)]
        s.live('wait_log "Shell Restored to Realm Shell" 20', 'sleep 1.5')
        s.shot('summary')
        meta['ok'] = True
    except Exception as e:  # noqa
        meta['ok'] = False
        meta['error'] = repr(e)
        log('ОШИБКА', bid, rep, e)
        if tr:
            meta['trace'] = tr.stop()
    finally:
        s.quit()
    for f in ('summary.png', 'game.log', 'game.tlog'):
        if (s.dir / f).exists():
            put(s.dir / f, D / f)
    meta['run'] = str(s.dir.relative_to(MAIN))
    if (D / 'trace.jsonl').exists() and meta.get('foe'):
        meta.update(analyse(D / 'trace.jsonl', own, meta['foe']))
    (D / 'meta.json').write_text(json.dumps(meta, indent=1, ensure_ascii=False))
    log(bid, rep, {k: meta.get(k) for k in ('ok', 'frameOrder', 'frameEnd', 'specialHits', 'lightnings', 'survivors')})


def shots(bid):
    """Кадры экрана с молнией (сверка вида): как run, но без трассы — при каждой молнии в ufoList снимок экрана, рядом её поля
    и камера провинции (viewX/Y) → work/23-mechanics/lightning/<L>/shots/."""
    sj = json.loads((ROOT / bid / 'setup.json').read_text())
    D = ROOT / bid / 'shots'
    if D.exists():
        shutil.rmtree(D)
    D.mkdir(parents=True)
    put(ROOT / bid / 'start.tsg', D / 'in' / 'save00.tsg')
    s = Session(f's23-{bid}-shots', scen=('menu',), saves=D / 'in')
    meta = dict(battle=bid, shots=[])
    try:
        m = s.mem
        s.load(0)
        s.to_province()
        for k, (caste, n) in enumerate(sj['foe']):
            s.console(f'man {caste} 1 {n}', 'created', at=(R[0] - 40 * k, R[1] - 25 * k))
        t0 = time.time()
        seen = set()
        while time.time() - t0 < 60 and len(meta['shots']) < 6:
            u = [x for x in (ufos(m) or []) if x['k'] == 'L']
            fresh = [x for x in u if (x['x'], x['y']) not in seen and x['frame'] >= 3]
            if fresh:
                f0, u0 = m.frame(), fresh[0]
                name = f'L{len(meta["shots"])}'
                path = s.shot(name)
                P = m.prov()
                meta['shots'].append(dict(name=name, frameBefore=f0, frameAfter=m.frame(), ufo=u0, after=[x for x in (ufos(m) or []) if x['k'] == 'L'],
                                          view=[P['viewX'], P['viewY']], png=path))
                if path and Path(path).exists():
                    put(Path(path), D / f'{name}.png')
                seen.add((u0['x'], u0['y']))
            time.sleep(0.005)
        meta['ok'] = True
    except Exception as e:  # noqa
        meta['ok'] = False
        meta['error'] = repr(e)
    finally:
        s.quit()
    (D / 'meta.json').write_text(json.dumps(meta, indent=1, ensure_ascii=False))
    log(bid, 'кадров', len(meta['shots']), meta.get('error'))


def dead(v):
    return v['hp'] <= 0 or v['doing'] in (2, 10)


def analyse(path, own, foe):
    """Разбор боя (как battles.py этапа 8) + молнии: появления (кадр, место) и сколько их было."""
    rows = [json.loads(l) for l in open(path)]
    seq = [(r['f'], {int(k): v for k, v in r['men'].items()}) for r in rows]
    order = next((f for f, mm in seq if any(i in mm and not dead(mm[i]) for i in foe)), None)
    end = None
    deaths = {}
    prev = None
    for f, mm in seq:
        if prev:
            for i, v in mm.items():
                p = prev.get(i)
                if p and dead(v) and not dead(p):
                    deaths[i] = f
        so = [i for i in own if i in mm and not dead(mm[i]) and mm[i]['tribe'] == 0]
        sf = [i for i in foe if i in mm and not dead(mm[i]) and mm[i]['tribe'] == 1]
        if end is None and order and f > order and (not so or not sf):
            end = f
        prev = mm
    last = seq[-1][1]
    born = []
    pu = None
    for r in rows:
        u = [x for x in (r['ufos'] or []) if x['k'] == 'L']
        if pu is not None:
            new = len(u) - sum(1 for x in pu if x['frame'] + 1 < 18)   # число: 18 кадров light.sp0 — старые живут до кадра 17
            if new > 0:
                born.append([r['f'], [[x['x'], x['y'], x['frame']] for x in u[-new:]]])
        pu = u
    return dict(frameFirst=seq[0][0], frameLast=seq[-1][0], frameOrder=order, frameEnd=end,
                survivors=dict(own=[i for i in own if i in last and not dead(last[i])],
                               foe=[i for i in foe if i in last and not dead(last[i])]),
                deaths=deaths, lightnings=sum(len(b[1]) for b in born), born=born,
                missing=seq[-1][0] - seq[0][0] + 1 - len(seq))


def records():
    """trace.jsonl → out/records/lightning-<бой>-rep<k>.json: кадры, где в ufoList есть молния или снаряд (и соседние),
    люди боя в этих кадрах — клетка, HP, doing, цель; печать «MI_SOF:Special Hit» — число."""
    REC.mkdir(parents=True, exist_ok=True)
    for D in sorted(ROOT.glob('L*/rep*')):
        if not (D / 'trace.jsonl').exists() or not (D / 'meta.json').exists():
            continue
        meta = json.loads((D / 'meta.json').read_text())
        rows = [json.loads(l) for l in (D / 'trace.jsonl').read_text().splitlines() if l.strip()]
        keep = set()
        for r in rows:
            if any(u['k'] != 'other' for u in (r['ufos'] or [])):
                keep |= {r['f'] - 1, r['f'], r['f'] + 1}
        out = []
        for r in rows:
            if r['f'] not in keep:
                continue
            men = [[int(i), v['tribe'], v['x'], v['y'], v['hp'], v['doing'], v['atkTarget'], v['att']] for i, v in r['men'].items()]
            out.append({'f': r['f'], 'ufos': r['ufos'], 'men': men})
        rec = {'id': f"{meta['battle']}-rep{meta['rep']}", 'desc': meta['desc'], 'own': meta['own'], 'foe': meta.get('foe'),
               'specialHits': meta.get('specialHits'), 'lightnings': meta.get('lightnings'), 'missing': meta.get('missing'),
               'menFields': ['index', 'tribe', 'x', 'y', 'hp', 'doing', 'atkTarget', 'att'], 'frames': out}
        (REC / f"lightning-{rec['id']}.json").write_text(json.dumps(rec, separators=(',', ':')) + '\n')
        log(rec['id'], len(out), 'кадров;', 'молний', rec['lightnings'], 'печать', rec['specialHits'])


def manifest():
    lines = []
    for p in sorted(ROOT.rglob('*')):
        if p.is_file() and '_sessions' not in p.parts and p.parent.name != 'in':
            lines.append(f'{hashlib.sha256(p.read_bytes()).hexdigest()}  {p.relative_to(MAIN)}')
    MANIFEST.write_text('\n'.join(lines) + '\n')
    log(f'{MANIFEST}: {len(lines)} файлов')


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('task', choices=['setup', 'run', 'shots', 'records', 'manifest', 'list'])
    ap.add_argument('ids', nargs='*')
    ap.add_argument('--reps', type=int, default=2)
    ap.add_argument('--from-rep', type=int, default=1)
    a = ap.parse_args()
    ids = a.ids or list(BATTLES)
    if a.task == 'setup':
        for b in ids:
            stop_check()
            setup(b)
    elif a.task == 'run':
        for b in ids:
            for k in range(a.from_rep, a.from_rep + a.reps):
                stop_check()
                run(b, k)
    elif a.task == 'shots':
        for b in ids:
            stop_check()
            shots(b)
    elif a.task == 'records':
        records()
    elif a.task == 'manifest':
        manifest()
    else:
        for k, v in BATTLES.items():
            print(k, v)


if __name__ == '__main__':
    main()
