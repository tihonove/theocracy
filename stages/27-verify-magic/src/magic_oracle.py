#!/usr/bin/env python3
"""Этап 27: заклинания эталона с трассой ГСЧ (rndshim этапа 17) и людьми/заклинаниями/маной по кадрам — для сверки магии
порта кадр в кадр (как бои этапа 26, stages/26-battle-exact/src/rng_oracle.py).

  python3 -I stages/27-verify-magic/src/magic_oracle.py run <сцена> [<сцена>…]   # съёмка (блокировку эталона берёт out/run)
  python3 -I stages/27-verify-magic/src/magic_oracle.py analyse <каталог>        # rnd.bin → rnd.jsonl
  python3 -I stages/27-verify-magic/src/magic_oracle.py slice                    # → out/records/magic-exact.json (в git)
  python3 -I stages/27-verify-magic/src/magic_oracle.py manifest                 # → out/manifest-magic.sha256
  python3 -I stages/27-verify-magic/src/magic_oracle.py list

Сцена (SCENES): один сеанс эталона с rndshim.
  1. Подготовка: Load старт этапа 9 (work/9-magic/spells/setup/<base>/start.tsg: новая партия, `killtribe 0`, жрец №280
     в клетке (118,240); h<сфера> — верховный) → провинция 25 → консоль (`mannaking`, люди `man <каста> <племя> <n>`) →
     Escape → Realm → сохранение в слот 1 = **start.tsg сцены** (всё нужное уже в сохранении: годится для каталога и
     лаборатории, порту не нужны подмостки консоли).
  2. Съёмка: Load слота 1 (ГСЧ сбрасывается: count 1) → правый клик по провинции 25 → кадры провинции; приказы каста — как
     человек (щелчок по жрецу, горячая клавиша кнопки Insert/Delete/Home/End/PgUp/PgDn = 0…5, правый щелчок по цели/клетке,
     как spells.py этапа 9) → до тишины (нет заклинаний `idle` кадров) → выход.
Записи — work/27-verify-magic/spells/<сцена>/: start.tsg, rnd.bin, rnd.jsonl, rnd-check.json, trace.jsonl (по кадру:
ГСЧ, люди провинции с полями магии и userCmd, объекты ufoList, мана племён 0 и 1), meta.json (шаги с кадрами), game.log.
Снимок кадра f — последний, пока счётчик кадров и ГСЧ стояли (после тела кадра f; ГСЧ — с контрольной суммой f + 1).
Происхождение: MagicTracer — ProvTracer stages/26-battle-exact/src/rng_oracle.py + spells()/mana() stages/9-magic/src/mlib.py;
analyse/funcs/fname/read_bin — копия rng_oracle.py этапа 26 (та — rnd.py этапа 17); cast/scr/scr_cell/select — копия
stages/9-magic/src/spells.py.
"""
import argparse, bisect, glob, hashlib, json, re, struct, subprocess, sys, threading, time
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
from olib27 import *  # noqa

OUT = WORK / 'spells'
REC = REPO / 'stages/27-verify-magic/out/records'
SETUP9 = MAIN / 'work/9-magic/spells/setup'
RNG_SERVER = 0x8598718
READABLE = MAIN / 'work/4-balance/readable/theocracy.real'
NAMES = REPO / 'stages/4-balance/out/names'
REC_SIZE = 48
TFIELDS = {'x', 'y', 'mode', 'status', 'doing', 'hp', 'mhp', 'st', 'mst', 'att', 'matt', 'def', 'mdef', 'xp', 'tribe', 'caste',
           'target', 'atkTarget', 'leader', 'dir', 'frame', 'endFrame', 'destX', 'destY', 'food', 'bonus', 'magicRes',
           'meleeRes', 'missileRes', 'stun', 'blind', 'hide', 'curSpell', 'effSpell', 'spellNo', 'sphere', 'userCmd',
           'speed', 'cooldown', 'tgtX', 'tgtY', 'tmask', 'shooter', 'posFlags'}
# осмотр (копия stages/26-battle-exact/src/rng_oracle.py: запрос +0x19c → cLookAroundInterface, 0x44 байта; сервер осмотра;
# цены шага 18 DAT_0865aa84/88; осмотр строя командира +0x22c)
LOOK_OFF, LOOK_SIZE = 0x19c, 0x44
LOOK_SERVER = 0x859ae40
MANREFS = 0x8601108
LEADER_CASTES = {10, 13, 29, 30, 33, 34, 35, 36, 37, 39}
MAN_FIELDS.update(tgtX=(0x111, '<i'), tgtY=(0x115, '<i'), tmask=(0x1a0, '<I'), shooter=(0x187, '<H'),
                  posFlags=(0xf8, '<H'))   # +0xf8 posFlags: бит 0x80 — выделен (SelectedMen.Add 0x81c053b, FUN_080ac9d0)


def look_fields(b):
    nxt, prv = struct.unpack_from('<II', b, 0)
    cx, cy = struct.unpack_from('<ii', b, 0xc)
    return dict(q=int(bool(nxt and prv)), cx=cx, cy=cy, rad=b[0x14], type=struct.unpack_from('<i', b, 0x18)[0],
                ready=b[0x38], found=struct.unpack_from('<H', b, 0x39)[0], delay=struct.unpack_from('<h', b, 0x40)[0])
KEYS = ['0xff63', '0xffff', '0xff50', '0xff57', '0xff55', '0xff56']   # Insert, Delete, Home, End, PgUp, PgDn → кнопка 0…5
PRIEST = 280                 # жрец стартов этапа 9 (setup.json)
FOE_FAR = (600, 470)         # spells.py этапа 9: ≈ 11 клеток вправо от жреца (в дальности охраны 16)
PIN_DX = 25


# ---------------------------------------------------------------- помощники провинции (копия spells.py этапа 9)
def scr(m, x, y):
    P = m.prov()
    return 32 * x - P['viewX'] + (16 if y % 2 else 0) + 16, 10 * y - P['viewY'] + 10


def scr_cell(m, x, y):
    P = m.prov()
    return 32 * x + 8 - P['viewX'], 10 * y + 3 - P['viewY'] + 30


def man_xy(m, i):
    v = m.men({i}, fields={'x', 'y'})[i]
    return v['x'], v['y']


class MagicTracer:
    """По кадрам провинции: люди с prov = текущая провинция (поля TFIELDS), ГСЧ, объекты ufoList, мана племён 0 и 1."""

    def __init__(self, mem):
        self.mem = mem
        self.frames = {}
        self.stop_ev = threading.Event()
        self.th = threading.Thread(target=self._run, daemon=True)
        self.th.start()

    def _snap(self):
        P = self.mem.u32(CURPROV_ADDR)
        if not P:
            return None
        men = {}
        for i, p in enumerate(self.mem.man_ptrs()):
            if not p:
                continue
            if struct.unpack('<I', self.mem.read(p + 0xc4, 4))[0] != P:
                continue
            v = men[i] = self.mem.man(p, TFIELDS)
            if v['hp'] <= 0:
                continue
            v['refs'] = struct.unpack('<i', self.mem.read(MANREFS + 4 * i, 4))[0]
            if v.get('caste') in LEADER_CASTES:
                v['lookF'] = look_fields(self.mem.read(p + 0x22c, LOOK_SIZE))
            lp = struct.unpack('<I', self.mem.read(p + LOOK_OFF, 4))[0]
            if lp:
                v['look'] = look_fields(self.mem.read(lp, LOOK_SIZE))
                v['lookPtr'] = lp
        rs, la = struct.unpack('<ii', self.mem.read(0x865aa84, 8))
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
        ufo = [{k: v for k, v in d.items() if k not in ('ptr', 'vtbl', 'anim')} if 1 <= d['no'] <= 33 else {'no': 0}
               for d in self.mem.spells()]
        return dict(men=men, ufo=ufo, mana=[self.mem.mana(0), self.mem.mana(1)], rs=rs, la=la, queue=queue)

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

    def last_spells(self):
        if not self.frames:
            return []
        return [u for u in self.frames[max(self.frames)][2]['ufo'] if u['no']]

    def stop(self, path):
        self.stop_ev.set()
        self.th.join(5)
        with open(path, 'w') as fo:
            for f in sorted(self.frames):
                t, g, s = self.frames[f]
                fo.write(json.dumps({'f': f, 't': t, **g, **s}, separators=(',', ':')) + '\n')
        return len(self.frames)


class Ctx:
    """Шаги сцены (копия Ctx spells.py этапа 9, кадры каждого шага — в meta['steps'])."""

    def __init__(self, s, meta):
        self.s, self.m, self.meta = s, s.mem, meta
        self.men = {}          # имя группы → номера (подготовка)

    def ev(self, kind, **kw):
        e = dict(f=self.m.frame(), kind=kind, **kw)
        self.meta['steps'].append(e)
        return e

    def console(self, cmd, at=(400, 300), expect=None):
        out = self.s.console(cmd, expect, at=at)
        self.ev('console', cmd=cmd, out=out)
        return out

    def spawn(self, name, caste, tribe, n, at):
        before = set(self.m.men())
        self.s.console(f'man {caste} {tribe} {n}', 'created', at=at)
        new = sorted(set(self.m.men()) - before)
        self.men[name] = new
        self.ev('spawn', name=name, cmd=f'man {caste} {tribe} {n}', at=list(at), men=new,
                cells={i: man_xy(self.m, i) for i in new})
        return new

    def select(self, i):
        x, y = scr(self.m, *man_xy(self.m, i))
        self.s.live(f'move {x} {y}', 'sleep 0.3', f'click {x} {y}', 'sleep 0.5')
        self.ev('select', man=i, screen=[x, y])

    def cast(self, idx, target=None, sel=True):
        """Выделить жреца, клавиша кнопки idx; target: None (сразу), ('man', i) или ('cell', x, y) — правый щелчок.
        По фигуре — пробуем точки вокруг, пока у жреца не сменится userCmd/currentSpell (промах игра молча пропускает)."""
        pr = PRIEST
        if sel:
            self.select(pr)
        if target is None:
            pts, tgt = [None], None
        elif target[0] == 'man':
            cx, cy = man_xy(self.m, target[1])
            x0, y0 = scr(self.m, cx, cy)
            pts = [(x0, y0), (x0, y0 - 12), (x0 - 8, y0 - 22), (x0 + 8, y0 - 6), scr_cell(self.m, cx, cy), (x0, y0 + 6)]
            tgt = dict(kind='man', ref=target[1], cell=[cx, cy])
        else:
            cx, cy = target[1], target[2]
            pts = [scr_cell(self.m, cx, cy)]
            tgt = dict(kind='cell', ref=None, cell=[cx, cy])
        tries = []
        for pt in pts:
            self.s.mark()
            before = self.m.men({pr}, fields={'curSpell', 'userCmd'})[pr]
            fk = self.m.frame()
            self.s.live(f'key {KEYS[idx]}')
            fk2 = self.m.frame()
            if pt:
                self.s.live('sleep 0.3', f'move {pt[0]} {pt[1]}', 'sleep 0.3', f'rclick {pt[0]} {pt[1]}')
            fc = self.m.frame()
            act = re.findall(r'Actual position: TD\((-?\d+),(-?\d+)\) MM\((-?\d+),(-?\d+)\) PP\((-?\d+),(-?\d+)\)', self.s.since())
            time.sleep(0.4)
            v = self.m.men({pr}, fields={'curSpell', 'mode', 'userCmd'})[pr]
            ok = v['mode'] == 11 or v['curSpell'] != before['curSpell'] or v['userCmd'] != before['userCmd']
            tries.append(dict(screen=list(pt) if pt else None, frameKey=[fk, fk2], frameClick=fc, accepted=ok,
                              actual=[list(map(int, a)) for a in act]))
            if ok or target is None or target[0] != 'man':
                break
        return self.ev('cast', button=idx, key=KEYS[idx], target=tgt, tries=tries, accepted=tries[-1]['accepted'])

    def wait(self, sec):
        self.s.live(f'sleep {sec}')

    def wait_quiet(self, tr, idle=60, timeout=60, after_end=10):
        """Ждать: заклинаний (1…33 в ufoList) нет `idle` кадров подряд после хоть одного. «Battle situation end» — ещё не
        больше `after_end` с (заклинание доживает; окно итогов боя может остановить кадры)."""
        t0, seen, last, end = time.time(), False, self.m.frame(), None
        while time.time() - t0 < timeout:
            f = self.m.frame()
            if tr.last_spells():
                seen, last = True, f
            elif seen and f - last >= idle:
                return True
            if end is None and 'Battle situation end' in self.s.since():
                end = time.time()
                self.ev('battleEnd')
            if end is not None and time.time() - end > after_end:
                return True
            time.sleep(0.05)
        return False

    def near_priest(self, dx, dy):
        """Точка экрана рядом с жрецом (dx, dy пикселей от его ступней)."""
        x, y = scr(self.m, *man_xy(self.m, PRIEST))
        return x + dx, y + dy


# ---------------------------------------------------------------- сцены
def pin(c, n, at=FOE_FAR, holder='stone', foe='knight'):
    """Как spells.py этапа 9: свои каменные воины (сопр. магии 100) у at, враги-всадники вплотную справа — стоят и рубятся."""
    c.spawn('holder', holder, 0, n, at)
    return c.spawn('foe', foe, 1, n, (at[0] + PIN_DX, at[1]))


def mana_js(v=1000, tribe=0):
    """Мана племени во всех сферах — правкой сохранения кодеком порта (вместо консоли `mannaking` до сохранения)."""
    return f'g.tribes[{tribe}].mana = [{v}, {v}, {v}, {v}, {v}];'


def edit_tsg(src, dst, js):
    """Правка .tsg кодеком порта (edit-tsg.ts — копия этапа 26, тождественный readSave/writeSave)."""
    r = subprocess.run(['node', '--import', './register.mjs', 'edit-tsg.ts', str(src), str(dst), js], cwd=HERE,
                       capture_output=True, text=True)
    if r.returncode:
        raise RuntimeError(r.stderr[-2000:])


def center(c, men):
    cells = [man_xy(c.m, i) for i in men]
    return round(sum(x for x, _ in cells) / len(cells)), round(sum(y for _, y in cells) / len(cells))


def act_guard(c, tr):
    """Охрана: всадник прижат каменным воином в ≈11 клетках; жрец сам (кнопка 0) бьёт его заклинанием 0 сферы."""
    pin(c, 1)
    c.wait_quiet(tr, idle=90, timeout=60)


def act_self_melee(button, foe='swordsman', n=2, delay=1.5):
    """Заклинание на себя (кнопка), затем n врагов вплотную к жрецу (рубят его; огни/эффект бьют их)."""
    def fn(c, tr):
        c.cast(button)
        c.wait(delay)
        c.spawn('foe', foe, 1, n, c.near_priest(40, 20))
        c.wait_quiet(tr, idle=60, timeout=50)
    return fn


def act_area(button, n=3, delay=1):
    """n врагов прижаты каменными воинами; заклинание кнопки в клетку их центра (охрана кнопкой 0 тоже стреляет)."""
    def fn(c, tr):
        f = pin(c, n)
        c.wait(delay)
        c.cast(button, ('cell',) + center(c, f))
        c.wait_quiet(tr, idle=60, timeout=50)
    return fn


def act_friend(button, delay=1):
    """Свой мечник рядом (консоль), заклинание кнопки — правый щелчок по нему; врагов нет."""
    def fn(c, tr):
        o = c.spawn('own', 'swordsman', 0, 1, c.near_priest(80, 40))
        c.wait(delay)
        c.cast(button, ('man', o[0]))
        c.wait_quiet(tr, idle=60, timeout=40)
    return fn


# имя → base (старт этапа 9: sun … / hsun … — верховный), mana (племени 0 во всех сферах, по умолчанию 1000), act (шаги после
# входа: люди консолью, приказы), desc
SCENES = {
    'sun1': dict(base='sun', act=act_guard,
                 desc='Sun1 Sacred Fire — охрана: всадник (племя 1) прижат каменным воином в ≈11 клетках, жрец сам'),
    'sun2': dict(base='sun', act=act_self_melee(1), desc='Sun2 Arms of the Father — на себя, затем 2 мечника врага вплотную'),
    'sun3': dict(base='sun', act=act_area(2), desc='Sun3 Daemon Ball — в центр 3 всадников, прижатых каменными воинами'),
    'sun4': dict(base='sun', act=act_friend(3), desc='Sun4 Cloud of the Dragon — свой мечник (врагов нет)'),
    'sun5': dict(base='hsun', act=act_area(4, 5), desc='Sun5 Flash of Sun (верховный) — в центр 5 всадников (ослепление, ГСЧ)'),
    'sun6': dict(base='hsun', act=act_area(5, 5), desc='Sun6 Ring of Flame (верховный) — в центр 5 всадников'),
}


def prepare(name):
    """Старт сцены: старт этапа 9 + правка кодеком порта (мана племени 0 во всех сферах) → spells/<сцена>/start.tsg.
    Врагов в сохранении держать нельзя (разведка 2026-11-25): Escape при врагах в провинции — окно «Gods do not favour you.
    Do you surrender? Escape / Emulate / Cancel», а до сохранения враги и жрец успевают убить друг друга. Поэтому люди
    сцены ставятся консолью уже в провинции (как бой SQ этапа 26), порт повторяет их по записи (tests/lib/magic-exact.ts)."""
    sc = SCENES[name]
    D = OUT / name
    D.mkdir(parents=True, exist_ok=True)
    edit_tsg(SETUP9 / sc['base'] / 'start.tsg', D / 'start.tsg', mana_js(sc.get('mana', 1000)))


def scene(name, reprep=False):
    """Съёмка: Load start.tsg (rndshim) → провинция 25 → шаги act → тишина → выход. start.tsg готовится один раз."""
    sc = SCENES[name]
    D = OUT / name
    if reprep or not (D / 'start.tsg').exists():
        prepare(name)
    for f in ('trace.jsonl', 'rnd.bin', 'rnd.jsonl', 'rnd-check.json', 'meta.json', 'game.log', 'game.tlog'):
        (D / f).unlink(missing_ok=True)
    shutil.rmtree(D / 'in', ignore_errors=True)
    put(D / 'start.tsg', D / 'in' / 'save00.tsg')
    put(RNDSHIM, D / 'in' / 'rndshim.so')
    s = Session(f's27-{name}', scen=('menu',), saves=D / 'in', env=RNDSHIM_ENV, idle=900)
    meta = dict(id=name, desc=sc['desc'], base=sc['base'], prov=25, priest=PRIEST, steps=[])
    tr = None
    try:
        c = Ctx(s, meta)
        s.load(0)
        meta['globLoad'] = s.mem.glob()
        tr = MagicTracer(s.mem)
        s.to_province()
        c.ev('province')
        sc['act'](c, tr)
        s.live('sleep 0.5')
        meta['frames'] = tr.stop(D / 'trace.jsonl')
        tr = None
        meta['ok'] = True
    except Exception as e:  # noqa
        import traceback
        meta['ok'], meta['error'] = False, traceback.format_exc()
        log('ОШИБКА', e)
        if tr:
            tr.stop(D / 'trace.jsonl')
    finally:
        meta['log'] = [l for l in s.log().splitlines() if re.search(r'Battle|surrender|Cancel|mana|Mana|spell|Spell|warning|Actual', l)][-80:]
        s.quit()
    for f in ('game.log', 'game.tlog'):
        if (s.dir / f).exists():
            put(s.dir / f, D / f)
    if RND_BIN.exists():
        put(RND_BIN, D / 'rnd.bin')
    shutil.rmtree(D / 'in', ignore_errors=True)
    meta['run'] = str(s.dir.relative_to(MAIN))
    (D / 'meta.json').write_text(json.dumps(meta, indent=1, ensure_ascii=False))
    analyse(D)
    log(name, 'ok' if meta['ok'] else 'FAIL', meta.get('frames'))


# ---------------------------------------------------------------- разбор (копия rng_oracle.py этапа 26)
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


# ---------------------------------------------------------------- срез и манифест
def slice_():
    """Срез в git (без файлов игры): по сцене — шаги с кадрами, ГСЧ по кадрам [кадр, count последнего вызова], объекты
    заклинаний по кадрам (только смены), мана племени 0 по кадрам (только смены). Люди — в trace.jsonl (манифест)."""
    REC.mkdir(parents=True, exist_ok=True)
    out = {}
    for D in sorted(OUT.iterdir()):
        if not (D / 'rnd.jsonl').exists() or not (D / 'trace.jsonl').exists():
            continue
        rows = [json.loads(l) for l in open(D / 'rnd.jsonl')]
        i = max(k for k, r in enumerate(rows) if r['obj'] == 'S' and r['count'] == 1)
        last = {}
        for r in rows[i:]:
            if r['obj'] == 'S':
                last[r['pf']] = r['count']
        meta = json.loads((D / 'meta.json').read_text())
        spells, mana, pu, pm = [], [], None, None
        for l in open(D / 'trace.jsonl'):
            t = json.loads(l)
            u = [[x['no'], x['phase'], x['pf'], x['total'], x['cancelled']] for x in t['ufo'] if x['no']]
            if u != pu:
                spells.append([t['f'], u])
                pu = u
            if t['mana'][0] != pm:
                mana.append([t['f'], t['mana'][0]])
                pm = t['mana'][0]
        steps = [s for s in meta['steps'] if s['kind'] in ('province', 'select', 'cast')]
        out[D.name] = dict(desc=meta['desc'], ok=meta.get('ok'), steps=steps, frames=sorted([f, c] for f, c in last.items()),
                           spells=spells, mana=mana)
    (REC / 'magic-exact.json').write_text(json.dumps(out, separators=(',', ':'), ensure_ascii=False) + '\n')
    log('magic-exact.json', (REC / 'magic-exact.json').stat().st_size)


def manifest():
    lines = []
    for p in sorted(OUT.rglob('*')):
        if p.is_file() and '/in/' not in str(p):
            lines.append(f'{hashlib.sha256(p.read_bytes()).hexdigest()}  {p.relative_to(MAIN / "work")}')
    (REPO / 'stages/27-verify-magic/out/manifest-magic.sha256').write_text('\n'.join(lines) + '\n')
    log(len(lines), 'файлов')


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('task', choices=['run', 'analyse', 'slice', 'manifest', 'list'])
    ap.add_argument('ids', nargs='*')
    ap.add_argument('--reprep', action='store_true', help='заново подготовить start.tsg')
    a = ap.parse_args()
    if a.task == 'run':
        for b in a.ids or list(SCENES):
            stop_check()
            scene(b, a.reprep)
    elif a.task == 'slice':
        slice_()
    elif a.task == 'manifest':
        manifest()
    elif a.task == 'list':
        for k, v in SCENES.items():
            print(k, v['base'], v['desc'])
    else:
        for d in a.ids:
            analyse(d)


if __name__ == '__main__':
    main()
