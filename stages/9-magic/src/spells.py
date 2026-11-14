#!/usr/bin/env python3
"""Съёмка заклинаний с эталона (кусок В этапа 9): цена, опыт, концентрация, эффект — покадровая трасса из памяти игры.

  python3 -I stages/9-magic/src/spells.py setup moon [sun …]     # новая партия → killtribe 0 → жрец → mannaking → Realm → start.tsg
  python3 -I stages/9-magic/src/spells.py run c-moon1 [… ] [--reps 1]
  python3 -I stages/9-magic/src/spells.py list

setup <сфера>: Prophecy → провинция 25 → консоль `killtribe 0` (110 своих гибнут; иначе одиночный враг сдаётся) →
`man <жрец> 0 1` у точки PRIEST → Realm → сохранение → work/9-magic/spells/setup/<сфера>/start.tsg. Варианты `h<сфера>` —
тот же старт, затем tsgedit.ts: isHighPriest = 1 и tribe.hasHighPriest[сфера] = 1 (верховный жрец — подмостки, церемония
снимается отдельно).
run <id>: Load start.tsg → провинция → трасса MTracer (жрец + все новые люди; мана племён 0 и 1; объекты cSpell из
списка ufo провинции) → шаги сценария (консоль — подмостки: мана, люди; приказ — как человек: выделить жреца щелчком,
горячая клавиша заклинания Insert/Delete/Home/End/PgUp/PgDn = индекс 0…5 (этап 3, часть D), правый щелчок по цели
или точке) → запись до конца (нет заклинаний N кадров / окно итогов боя) → work/9-magic/spells/<id>/rep<k>/.
"""
import argparse, json, re, subprocess, sys, time
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
from mlib import *  # noqa

ROOT = WORK / 'spells'
HERE_SRC = Path(__file__).resolve().parent
PRIEST = (250, 470)          # точка консоли для жреца (≈ клетка 118, 240)
KEYS = ['0xff63', '0xffff', '0xff50', '0xff57', '0xff55', '0xff56']   # Insert, Delete, Home, End, PgUp, PgDn → индекс 0…5
CASTES = {'sun': 'sunpriest', 'moon': 'moonpriest', 'stars': 'starpriest', 'nature': 'naturepriest', 'soul': 'soulpriest'}
FIELDS = {'x', 'y', 'hp', 'mhp', 'st', 'xp', 'att', 'matt', 'def', 'mdef', 'bonus', 'magicRes', 'meleeRes', 'missileRes',
          'stun', 'blind', 'hide', 'spellNo', 'curSpell', 'effSpell', 'mode', 'status', 'doing', 'tribe', 'caste', 'leader',
          'sphere', 'speed', 'target', 'atkTarget'}


# ---------------------------------------------------------------- помощники провинции
def scr(m, x, y):
    """Клетка → точка экрана вида 1 (ступни человека): 32·x − viewX (+16 в нечётном ряду) + 16, 10·y − viewY + 10 ✅ (разведка)."""
    P = m.prov()
    return 32 * x - P['viewX'] + (16 if y % 2 else 0) + 16, 10 * y - P['viewY'] + 10


def scr_cell(m, x, y):
    """Клетка → точка экрана, которую обработчик мыши провинции переводит именно в эту клетку (строка журнала
    «Actual position … MM(x,y) PP(px,py)»: PP = экран + (viewX, viewY − 30), клетка = (⌊PPx/32⌋, ⌊PPy/10⌋) ✅ разведка e-stars4)."""
    P = m.prov()
    # клетка = (⌊(PPx + 16)/32⌋, ⌊PPy/10⌋) в обоих рядах ✅ (e-stars4: PP(4184,2413) → MM(131,241); PP(4136,2403) → (129,240))
    return 32 * x + 8 - P['viewX'], 10 * y + 3 - P['viewY'] + 30


def man_xy(m, i):
    v = m.men({i}, fields={'x', 'y'})[i]
    return v['x'], v['y']


def select(s, i):
    x, y = scr(s.mem, *man_xy(s.mem, i))
    s.live(f'move {x} {y}', 'sleep 0.3', f'click {x} {y}', 'sleep 0.5')


def maninfo(s):
    t = s.console('maninfo', 'Index', at=(780, 580))
    d = {}
    for l in t:
        for k, v in re.findall(r'(\w+) : (-?\d+)', l):
            d[k] = int(v)
    return d


def tsgedit(src, dst, ed):
    r = subprocess.run(['node', '--import', './register.mjs', 'tsgedit.ts', str(src), str(dst), json.dumps(ed)],
                       cwd=HERE_SRC, capture_output=True, text=True)
    if r.returncode:
        raise RuntimeError(r.stderr[-2000:])
    return json.loads(r.stdout.strip().splitlines()[-1])


# ---------------------------------------------------------------- старт
def setup(name):
    high = name.startswith('h')
    sph = name[1:] if high else name
    D = ROOT / 'setup' / name
    D.mkdir(parents=True, exist_ok=True)
    if high:
        base = ROOT / 'setup' / sph
        if not (base / 'start.tsg').exists():
            setup(sph)
        sj = json.loads((base / 'setup.json').read_text())
        ed = tsgedit(base / 'start.tsg', D / 'start.tsg', {'high': [sj['priest']]})
        sj.update(id=name, high=True, edit=ed, base=f'spells/setup/{sph}/start.tsg')
        (D / 'setup.json').write_text(json.dumps(sj, indent=1, ensure_ascii=False))
        log(name, ed)
        return
    s = Session(f's9-setup-{name}', scen=('menu', 'prophecy', 'province'))
    try:
        m = s.mem
        s.console('killtribe 0', at=(400, 300))
        s.live('sleep 3')
        before = set(m.men())
        s.console(f'man {CASTES[sph]} 0 1', 'created', at=PRIEST)
        idx = sorted(set(m.men()) - before)
        assert len(idx) == 1, idx
        pr = idx[0]
        select(s, pr)
        mi = maninfo(s)
        assert mi.get('Index') == pr, mi
        man = m.men({pr})[pr]
        s.to_realm()
        put(s.save(0), D / 'start.tsg')
        (D / 'setup.json').write_text(json.dumps(dict(id=name, sphere=sph, priest=pr, man=man, maninfo=mi, high=False,
                                                      cmds=['killtribe 0', f'man {CASTES[sph]} 0 1 @ {PRIEST}'],
                                                      run=str(s.dir.relative_to(MAIN))), indent=1, ensure_ascii=False))
        log(name, 'жрец', pr, man['x'], man['y'])
    finally:
        s.quit()


# ---------------------------------------------------------------- прогон
class Ctx:
    def __init__(self, s, meta, D):
        self.s, self.m, self.meta, self.D = s, s.mem, meta, D
        self.foe, self.own = [], []

    def ev(self, kind, **kw):
        e = dict(f=self.m.frame(), kind=kind, **kw)
        self.meta['steps'].append(e)
        return e

    def console(self, cmd, at=(400, 300), expect=None):
        f0 = self.m.frame()
        out = self.s.console(cmd, expect, at=at)
        self.ev('console', cmd=cmd, at=list(at), frameBefore=f0, out=out)
        return out

    def spawn(self, caste, tribe, n, at):
        before = set(self.m.men())
        f0 = self.m.frame()
        self.s.console(f'man {caste} {tribe} {n}', 'created', at=at)
        new = sorted(set(self.m.men()) - before)
        (self.foe if tribe != 0 else self.own).extend(new)
        self.ev('spawn', cmd=f'man {caste} {tribe} {n}', at=list(at), frameBefore=f0, men=new,
                cells={i: man_xy(self.m, i) for i in new})
        return new

    def cast(self, idx, target=None, sel=True):
        """Выделить жреца, клавиша заклинания idx; target: None (сразу), ('man', i) или ('cell', x, y) — правый щелчок.
        Цель-человек: щелчок по фигуре (не по клетке): пробуем точки вокруг фигуры, пока у жреца не появится
        currentSpell / mode 11 (приказ принят) — промах по фигуре игра молча пропускает (разведка e-stars4, e-nature5-heal)."""
        pr = self.meta['priest']
        if sel:
            select(self.s, pr)
        tgt = None
        tries = []
        if target is None:
            pts = [None]
        elif target[0] == 'man':
            cx, cy = man_xy(self.m, target[1])
            x0, y0 = scr(self.m, cx, cy)
            pts = [(x0, y0), (x0, y0 - 12), (x0 - 8, y0 - 22), (x0 + 8, y0 - 6), scr_cell(self.m, cx, cy), (x0, y0 + 6)]
            tgt = dict(kind='man', ref=target[1], cell=[cx, cy])
        else:
            cx, cy = target[1], target[2]
            pts = [scr_cell(self.m, cx, cy)]
            tgt = dict(kind='cell', ref=None, cell=[cx, cy])
        f0 = self.m.frame()
        for k, pt in enumerate(pts):
            self.s.mark()
            cmds = [f'key {KEYS[idx]}']
            if pt:
                cmds += ['sleep 0.3', f'move {pt[0]} {pt[1]}', 'sleep 0.3', f'rclick {pt[0]} {pt[1]}']
            fk = self.m.frame()
            before = self.m.men({pr}, fields={'curSpell'})[pr]['curSpell']
            self.s.live(*cmds)
            act = re.findall(r'Actual position: TD\((-?\d+),(-?\d+)\) MM\((-?\d+),(-?\d+)\) PP\((-?\d+),(-?\d+)\)', self.s.since())
            time.sleep(0.4)
            v = self.m.men({pr}, fields={'curSpell', 'mode'})[pr]
            ok = v['mode'] == 11 or (bool(v['curSpell']) and v['curSpell'] != before)
            tries.append(dict(screen=list(pt) if pt else None, frameKey=fk, frameDone=self.m.frame(), accepted=ok,
                              actual=[list(map(int, a)) for a in act]))
            if ok or target is None or target[0] != 'man':
                break
        return self.ev('cast', spellIndex=idx, key=KEYS[idx], target=tgt, frameKey=f0, tries=tries,
                       accepted=tries[-1]['accepted'])

    def wait(self, sec):
        self.s.live(f'sleep {sec}')

    def wait_quiet(self, idle=60, timeout=60, need_spell=True):
        """Ждать, пока заклинаний нет `idle` кадров подряд (и хоть одно было, если need_spell), или окна итогов боя."""
        t0 = time.time()
        seen = False
        last = self.m.frame()
        while time.time() - t0 < timeout:
            sp = [x for x in self.m.spells() if 1 <= x['no'] <= 33]
            f = self.m.frame()
            if sp:
                seen = True
                last = f
            elif (seen or not need_spell) and f - last >= idle:
                return True
            if 'Battle situation end' in self.s.since():
                self.s.live('sleep 1')
                return True
            time.sleep(0.05)
        return False


def run(rid, rep):
    spec = RUNS[rid]
    sj = json.loads((ROOT / 'setup' / spec['setup'] / 'setup.json').read_text())
    D = ROOT / rid / f'rep{rep}'
    if D.exists():
        shutil.rmtree(D)
    D.mkdir(parents=True)
    put(ROOT / 'setup' / spec['setup'] / 'start.tsg', D / 'in' / 'save00.tsg')
    s = Session(f's9-{rid}-r{rep}', scen=('menu',), saves=D / 'in')
    meta = dict(id=rid, rep=rep, desc=spec['desc'], setup=spec['setup'], start=f"spells/setup/{spec['setup']}/start.tsg",
                priest=sj['priest'], sphere=sj['sphere'], high=sj.get('high', False), steps=[])
    tr = None
    try:
        m = s.mem
        s.load(0)
        s.to_province()
        meta['frameEnter'] = m.frame()
        meta['manaEnter'] = m.mana()
        known = set(m.men())
        tr = MTracer(m, D / 'trace.jsonl', tribes=(0, 1), idx={sj['priest']}, fields=FIELDS, period=0.001, known=known)
        c = Ctx(s, meta, D)
        spec['fn'](c)
        meta['frameEnd'] = m.frame()
        tr.stop()
        tr = None
        meta['manaEnd'] = m.mana()
        meta['foe'], meta['own'] = c.foe, c.own
        s.shot('end')
        meta['ok'] = True
    except Exception as e:  # noqa
        import traceback
        meta['ok'] = False
        meta['error'] = traceback.format_exc()
        log('ОШИБКА', rid, rep, e)
        if tr:
            tr.stop()
    finally:
        txt = s.log()
        meta['log'] = [l for l in txt.splitlines()
                       if re.search(r'Battle|GAME OVER|surrender|Cancel|mana|Mana|spell|Spell|warning', l)][-60:]
        s.quit()
    for f in ('end.png', 'game.log'):
        if (s.dir / f).exists():
            put(s.dir / f, D / f)
    meta['run'] = str(s.dir.relative_to(MAIN))
    (D / 'meta.json').write_text(json.dumps(meta, indent=1, ensure_ascii=False))
    log(rid, rep, 'ok' if meta['ok'] else 'FAIL', meta.get('manaEnter'), '→', meta.get('manaEnd'))
    return meta


# ---------------------------------------------------------------- сценарии
FOE_FAR = (600, 470)        # ≈ 11 клеток вправо от жреца (в дальности охраны 16)
PIN_DX = 25                 # враги — на клетку правее своих «держателей»


def pin(c, n, at=FOE_FAR, holder='stone', foe='knight'):
    """Цели стоят на месте: свои каменные воины (HP 300, DEF 80, сопр. магии 100 — заклинания их не берут) у точки at,
    враги-всадники (knight, каста 17: HP 250, DEF 50, сопр. 33; племя 1) — вплотную справа: сразу рубятся и с клетки не
    уходят (разведка: бегущий враг уходит из клетки цели — Moon1 бьёт клетку приказа; мечника каменный воин убивает раньше,
    чем долетит Moon1; всадник и каменный воин бьют друг друга по 12–14 — живут ≥ 200 кадров). Возвращает номера врагов."""
    c.spawn(holder, 0, n, at)
    return c.spawn(foe, 1, n, (at[0] + PIN_DX, at[1]))


def center(c, men):
    cells = [man_xy(c.m, i) for i in men]
    return round(sum(x for x, _ in cells) / len(cells)), round(sum(y for _, y in cells) / len(cells))


def r_auto(c):
    """Охрана: враг, прижатый каменным воином, в ≈11 клетках; жрец (мана 1000) сам бьёт заклинанием 0 своей сферы."""
    c.console('mannaking 1000')
    pin(c, 1)
    c.wait_quiet(idle=120, timeout=60)


def r_walker(c):
    """Охрана по бегущему врагу (без держателя): заклинание 0 по клетке, где враг был при автоцели."""
    c.console('mannaking 1000')
    c.spawn('swordsman', 1, 1, FOE_FAR)
    c.wait_quiet(idle=90, timeout=60)


def r_self(idx, wait=12, mana='mannaking 1000'):
    def fn(c):
        c.console(mana)
        c.cast(idx)
        c.wait(wait)
    return fn


def r_moon2_melee(c):
    """Moon2 при мане ровно 25 (на автоцель Moon1 не хватит), затем враг-мечник вплотную бьёт жреца под щитом."""
    c.console('mannaking 25 moon')
    c.cast(1)
    c.wait(3.5)
    x, y = scr(c.m, *man_xy(c.m, c.meta['priest']))
    c.spawn('swordsman', 1, 1, (x + 30, y + 30))
    c.wait_quiet(idle=60, timeout=25, need_spell=False)


def r_res_after(idx, wait):
    """Самозаклинание idx (Ring of Love / Protecting Veil), дождаться конца, затем враг — жрец Луны племени 1 (мана ИИ 70000)
    бьёт нашего жреца Anger of the Moon: урон показывает сопротивление после окончания."""
    def fn(c):
        c.console('mannaking 1000')
        if idx is not None:
            c.cast(idx)
            c.wait(wait)
        c.spawn('moonpriest', 1, 1, FOE_FAR)
        c.wait_quiet(idle=90, timeout=40)
    return fn


def r_buff(idx, wait=22):
    """Свой мечник рядом (консоль), заклинание idx — правый щелчок по нему; ждать конца."""
    def fn(c):
        c.console('mannaking 1000')
        x, y = scr(c.m, *man_xy(c.m, c.meta['priest']))
        o = c.spawn('swordsman', 0, 1, (x + 80, y + 40))
        c.wait(1)
        c.cast(idx, ('man', o[0]))
        c.wait(wait)
    return fn


def r_area(idx, n=9, wait=14):
    """n врагов прижаты каменными воинами; заклинание idx в клетку их центра; ждать конца."""
    def fn(c):
        c.console('mannaking 1000')
        f = pin(c, n)
        c.wait(1)
        c.cast(idx, ('cell',) + center(c, f))
        c.wait_quiet(idle=60, timeout=wait + 30)
    return fn


def r_on_foe(idx, n=1, wait=22):
    """Враг(и), прижатые каменными воинами; заклинание idx — правый щелчок по первому врагу."""
    def fn(c):
        c.console('mannaking 1000')
        f = pin(c, n)
        c.wait(1)
        c.cast(idx, ('man', f[0]))
        c.wait_quiet(idle=60, timeout=wait + 30)
    return fn


def r_heal(idx, wait=12):
    """Свой мечник рубится с вражеским всадником (прижат каменным воином нет — свой мечник и есть держатель); через 3 с
    заклинание idx (лечение) по своему мечнику."""
    def fn(c):
        c.console('mannaking 1000')
        o = c.spawn('swordsman', 0, 1, FOE_FAR)
        c.spawn('knight', 1, 1, (FOE_FAR[0] + PIN_DX, FOE_FAR[1]))
        c.wait(3)
        c.cast(idx, ('man', o[0]))
        c.wait(wait)
    return fn


FOE_15 = (740, 470)         # ≈ 15–16 клеток: дальше охраны Soul1 (14), ближе Soul6/Nature4 (18)


def r_heal_after(idx, wait=12):
    """Бой вне магии: 2 своих мечника против 1 вражеского (вплотную); конец боя → окно итогов → Ok → Realm → снова в
    провинцию; заклинание idx (лечение) по самому раненому своему мечнику (в бою щелчок по фигуре цели не принимался —
    e-stars4, e-nature5-heal)."""
    def fn(c):
        c.console('mannaking 0')
        o = c.spawn('swordsman', 0, 2, FOE_FAR)
        c.spawn('swordsman', 1, 1, (FOE_FAR[0] + PIN_DX, FOE_FAR[1]))
        c.s.mark()
        c.s.live('wait_log "Battle situation end" 60', 'sleep 1.5', 'click 400 423', 'sleep 2.5')
        c.ev('battleEnd')
        c.s.to_province()
        c.ev('province')
        c.console('mannaking 1000')
        v = c.m.men(set(o), fields={'hp', 'mhp', 'doing', 'tribe'})
        alive = [i for i in o if v[i]['hp'] > 0 and v[i]['doing'] not in (2, 10) and v[i]['tribe'] == 0]
        t = min(alive, key=lambda i: v[i]['hp'] - v[i]['mhp'])
        c.cast(idx, ('man', t))
        c.wait(wait)
    return fn


def r_icon(idx, n=10, wait=30, at=FOE_FAR):
    """«Нажать иконку» idx (без цели); n врагов (прижатых) в поле."""
    def fn(c):
        c.console('mannaking 1000')
        if n:
            pin(c, n, at)
            c.wait(1)
        c.cast(idx)
        c.wait_quiet(idle=60, timeout=wait)
    return fn


def r_point(idx, dx=8, dy=-10, wait=5):
    def fn(c):
        c.console('mannaking 1000')
        x, y = man_xy(c.m, c.meta['priest'])
        c.cast(idx, ('cell', x + dx, y + dy))
        c.wait(wait)
    return fn


RUNS = {
    # охрана (кнопка 0 сама): цена, опыт, концентрация, урон
    'c-moon1': dict(setup='moon', fn=r_auto, desc='Moon1 Anger of the Moon — охрана, враг прижат'),
    'c-sun1': dict(setup='sun', fn=r_auto, desc='Sun1 Sacred Fire — охрана, враг прижат'),
    'c-soul1': dict(setup='soul', fn=r_auto, desc='Soul1 Daemon of Blood — охрана, враг прижат'),
    'c-stars1': dict(setup='stars', fn=r_auto, desc='Stars1 Charge of the Stars — охрана, враг прижат'),
    'c-moon1-walker': dict(setup='moon', fn=r_walker, desc='Moon1 — охрана по бегущему врагу (клетка приказа)'),
    # на себя (кнопка 1)
    'c-moon2': dict(setup='moon', fn=r_self(1), desc='Moon2 Shield of the Sky — на себя'),
    'e-moon2-melee': dict(setup='moon', fn=r_moon2_melee, desc='Moon2 — мечник бьёт жреца под щитом'),
    'c-nature2': dict(setup='nature', fn=r_self(1), desc='Nature2 Ring of Love — на себя (сопротивление до/во время/после)'),
    'c-soul2': dict(setup='soul', fn=r_self(1, 20), desc='Soul2 Protecting Veil — на себя'),
    'c-stars2': dict(setup='stars', fn=r_self(1, 28), desc='Stars2 Cloud of Sparks — на себя'),
    'c-sun2': dict(setup='sun', fn=r_self(1), desc='Sun2 Arms of the Father — на себя'),
    'c-nature1': dict(setup='nature', fn=r_point(0), desc='Nature1 Winged Eye — в точку (+8, −10 клеток)'),
    # отказ: маны меньше цены
    'c-nomana-moon2': dict(setup='moon', fn=r_self(1, 6, 'mannaking 24 moon'), desc='Moon2 (25) при мане Луны 24 — отказ'),
    # сопротивление после Ring of Love / Veil (враг — жрец Луны ИИ)
    'e-res-control': dict(setup='nature', fn=r_res_after(None, 0), desc='контроль: Moon1 врага по жрецу Природы без Ring of Love'),
    'e-res-nature2': dict(setup='nature', fn=r_res_after(1, 12), desc='Moon1 врага по жрецу Природы после конца Ring of Love'),
    'e-res-soul2': dict(setup='soul', fn=r_res_after(1, 20), desc='Moon1 врага по жрецу Души после конца Protecting Veil'),
    # на своего / врага (кнопка 3)
    'e-sun4': dict(setup='sun', fn=r_buff(3), desc='Sun4 Cloud of the Dragon — свой мечник'),
    'e-moon4': dict(setup='moon', fn=r_buff(3, 25), desc='Moon4 Skin of Stone — свой мечник'),
    'e-soul4': dict(setup='soul', fn=r_buff(3, 22), desc='Soul4 Spirit of Braveness — свой мечник'),
    'e-nature5': dict(setup='nature', fn=r_buff(3, 12), desc='Nature5 Help from Nature (кнопка 3) — свой мечник'),
    'e-nature5-heal2': dict(setup='nature', fn=r_heal_after(3, 12), desc='Nature5 — свой мечник, раненый в бою (после боя)'),
    'e-nature5-heal': dict(setup='nature', fn=r_heal(3, 12), desc='Nature5 — свой мечник, раненый всадником'),
    'e-stars4': dict(setup='stars', fn=r_on_foe(3), desc='Stars4 Dark Flower — враг-мечник (прижат)'),
    # площадные (кнопка 2)
    'e-stars3': dict(setup='stars', fn=r_area(2), desc='Stars3 Night Vortex — 9 мечников'),
    'e-moon3': dict(setup='moon', fn=r_area(2), desc='Moon3 White Wind — 9 мечников'),
    'e-sun3': dict(setup='sun', fn=r_area(2), desc='Sun3 Daemon Ball — 9 мечников'),
    'e-nature3': dict(setup='nature', fn=r_area(2, wait=20), desc='Nature3 Sprouting of Roots — 9 мечников'),
    'e-soul3': dict(setup='soul', fn=r_area(2), desc='Soul3 Charge of Souls — 9 мечников'),
    # верховные (кнопки 4, 5)
    'e-moon6': dict(setup='hmoon', fn=r_icon(5, 0, 110), desc='Moon6 Grey Death — каменные воины'),
    'e-moon5': dict(setup='hmoon', fn=r_buff(4, 12), desc='Moon5 Shroud of the Moon — свой мечник'),
    'e-sun6': dict(setup='hsun', fn=r_area(5), desc='Sun6 Ring of Flame — 9 мечников'),
    'e-sun5': dict(setup='hsun', fn=r_area(4), desc='Sun5 Flash of Sun — 9 мечников'),
    'e-soul5': dict(setup='hsoul', fn=r_point(4), desc='Soul5 Mouth of the Void — телепорт в (+8, −10)'),
    'e-soul6': dict(setup='hsoul', fn=r_icon(5, 10), desc='Soul6 Souls of Betrayal — 10 мечников'),
    'e-soul6-far': dict(setup='hsoul', fn=r_icon(5, 10, 30, FOE_15), desc='Soul6 — 10 всадников в ≈15 клетках (вне охраны Soul1)'),
    'e-nature4-far': dict(setup='hnature', fn=r_icon(4, 10, 40, FOE_15), desc='Nature4 — 10 всадников в ≈15 клетках'),
    'e-nature4': dict(setup='hnature', fn=r_icon(4, 10), desc='Nature4 White Collar (кнопка 4, верховный) — 10 мечников'),
    'e-nature6': dict(setup='hnature', fn=r_icon(5, 0, 30), desc='Nature6 Yellow Death — ягуары'),
    'e-stars5': dict(setup='hstars', fn=r_area(4), desc='Stars5 Eyes of the Snake — 9 мечников'),
    'e-stars6': dict(setup='hstars', fn=r_icon(5, 3, 30), desc='Stars6 Black Death — тени против 3 мечников'),
}


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('task', choices=['setup', 'run', 'list'])
    ap.add_argument('ids', nargs='*')
    ap.add_argument('--reps', type=int, default=1)
    ap.add_argument('--from-rep', type=int, default=1)
    a = ap.parse_args()
    if a.task == 'setup':
        for x in a.ids or list(CASTES):
            stop_check()
            setup(x)
    elif a.task == 'run':
        for rid in a.ids or list(RUNS):
            for k in range(a.from_rep, a.from_rep + a.reps):
                stop_check()
                run(rid, k)
    else:
        for k, v in RUNS.items():
            print(k, v['setup'], v['desc'])


if __name__ == '__main__':
    main()
