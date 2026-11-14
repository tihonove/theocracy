#!/usr/bin/env python3
"""Сценарии Realm против эталона (этап 10, критерии 3, 7, 8, 9): сохранения «до», вехи и «после» с оригинала.

  python3 -I stages/10-realm/src/realm_oracle.py <задача|all> [--tag T]   # эталон под блокировкой этапа 0
  python3 -I stages/10-realm/src/realm_oracle.py list
  python3 -I stages/10-realm/src/realm_oracle.py manifest                  # → out/manifest-scenarios.sha256

Каждая задача — один живой сеанс эталона (`out/run --session`, блокировка на задачу). Записи —
~/workspace/theocracy/work/10-realm/scenarios/<id>/ (before.tsg, t1.tsg…, after.tsg, trace.jsonl, game.log, кадры, meta.json).
Подмостки — консоль разработчика (обход этапа 0): `man`, `resource`, `killtribe`, `mannaking` (провинция), `owner`, `jewel`
(Realm). Всё остальное — мышью, как человек. Память игры только читается (rlib.py, приём этапа 8).
"""
import argparse, hashlib, json, re, shutil, struct, sys, time
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
from rlib import *  # noqa: E402,F401

SC = WORK / 'scenarios'
SETUP = SC / '_setup'
MANIFEST = REPO / 'stages/10-realm/out/manifest-scenarios.sha256'

PAUSE_BTN = (277, 13)
SAVE_BTN = (120, 13)
CAMP_AT = (250, 450)          # место лагеря в начальном виде провинции 25 (кадр t1 разведки: зелёная тень)
CAMP_CLICK = (240, 440)       # правый клик по лагерю — «войти в здание»
CMD_BTN = {'wait': (232, 165), 'enter': (285, 165), 'trade': (338, 165), 'attack': (393, 165)}  # Caravan Command Panel
CMD_CANCEL = (312, 216)
LIST_ROW = lambda k: (380, 243 + 27 * k)   # окно выбора отряда, если в городе их несколько
EXIT_ESCAPE, EXIT_EMULATE, EXIT_CANCEL = (365, 331), (432, 331), (499, 331)   # cVOProvExit (этап 14)
# Diplomacy (этап 14, frames_realm.py): окно (0xa4, 0x77)
DIP = (0xa4, 0x77)
DIP_ROW0 = (DIP[0] + 0x76 + 13, DIP[1] + 0x38 + 12)
DIP_BTN_Y = {0: 230, 1: 250, 2: 270, 3: 290}
DIP_CLOSE = (398, 462)
SURE_YES, SURE_NO = (DIP[0] + 105 + 72 + 27, DIP[1] + 120 + 78 + 12), (DIP[0] + 105 + 139 + 27, DIP[1] + 120 + 78 + 12)
JEWEL_OK, JEWEL_CANCEL = (DIP[0] + 32 + 122 + 27, DIP[1] + 50 + 226 + 12), (DIP[0] + 32 + 231 + 27, DIP[1] + 50 + 226 + 12)
JEWEL_UP = (DIP[0] + 32 + 165 + 0x31 + 5, DIP[1] + 50 + 125 + 4 + 4)
ANSWER_OK = (DIP[0] + 32 + 181 + 27, DIP[1] + 50 + 225 + 12)


def town_xy(t):
    """Экран ↔ карта Realm: город (x, y) из сохранения рисуется в (x, y + 23) (этап 14: поля + начало карты (0, 23))."""
    x, y = TOWNS[t]
    return x, y + 23


TOWNS = {19: (400, 304), 22: (370, 317), 25: (421, 332), 31: (389, 356), 32: (450, 356), 33: (514, 360)}


def sha(p):
    return hashlib.sha256(Path(p).read_bytes()).hexdigest()


def node_json(script, *args):
    r = subprocess.run(['node', '--import', './register.mjs', script, *map(str, args)], cwd=HERE, capture_output=True, text=True)
    if r.returncode:
        raise RuntimeError(r.stderr[-2000:])
    return json.loads(r.stdout)


def write_meta(d, meta):
    (d / 'meta.json').write_text(json.dumps(meta, ensure_ascii=False, indent=1) + '\n')


# ---------------------------------------------------------------- сеанс Realm
class RS(Session):
    def day(self):
        return realm_day(self.mem)

    def state(self):
        s = realm_state(self.mem)
        s['day'] = self.day()
        return s

    def con(self, cmd, at=(760, 560), expect=None):
        out = self.console(cmd, expect=expect, at=at)
        log(f'   console {cmd!r} → {out}')
        return out

    # --- время ---
    def running(self, wait=1.4):
        a = self.day()
        time.sleep(wait)
        return self.day() != a

    def ms_per_day(self):
        return self.mem.u32(self.mem.u32(REALM_PTR) + 0x1408)

    def pause(self):
        for _ in range(6):
            if not self.running(max(1.4, self.ms_per_day() / 1000 * 1.4)):
                return self.day()
            self.live(f'click {PAUSE_BTN[0]} {PAUSE_BTN[1]}', 'sleep 0.3')
        raise RuntimeError('время не остановилось')

    def run_until(self, pred, timeout=400, label=''):
        """Пустить время (Pause) и остановить, когда pred(state) истинно. Пауза от сообщения — пустить снова."""
        self.mark()
        self.live(f'move {REALM_PARK[0]} {REALM_PARK[1]}', f'click {PAUSE_BTN[0]} {PAUSE_BTN[1]}')
        t0, last, tl = time.time(), self.day(), time.time()
        while True:
            s = self.state()
            if pred(s):
                self.live(f'click {PAUSE_BTN[0]} {PAUSE_BTN[1]}')
                break
            if s['day'] != last:
                last, tl = s['day'], time.time()
            elif time.time() - tl > max(2.5, self.ms_per_day() / 1000 * 2.5):
                log(f'   время стоит на {fmt_day(last)} — пускаю снова')
                if 'LINES =' in self.since() or 'Shell Changed to Province Shell' in self.since():
                    self.shot(f'popup-{fmt_day(last).replace("/", "")}')
                    raise RuntimeError(f'окно миссии/провинция на {fmt_day(last)}')
                self.live(f'click {PAUSE_BTN[0]} {PAUSE_BTN[1]}')
                tl = time.time()
            if time.time() - t0 > timeout:
                raise RuntimeError(f'run_until {label}: таймаут')
            time.sleep(0.02)
        d = self.pause()
        return d

    def run_days(self, n, **kw):
        d0 = self.day()
        return self.run_until(lambda s: s['day'] >= d0 + n, **kw)

    # --- Realm: отряды ---
    def unit_cmd(self, src, row, dest, button):
        """Левый клик по городу src (выбор отряда; при нескольких — строка row окна выбора), правый по dest → Caravan
        Command Panel → кнопка. Проверка — «Unit CMD req» в журнале."""
        sx, sy = town_xy(src)
        dx, dy = town_xy(dest)
        self.mark()
        self.live(f'move {sx} {sy + 3}', 'sleep 0.3', f'click {sx} {sy + 3}', 'sleep 0.8')
        if row is not None:
            x, y = LIST_ROW(row)
            self.live(f'move {x} {y}', 'sleep 0.3', f'click {x} {y}', 'sleep 0.8')
        self.live(f'move {dx} {dy}', 'sleep 0.5', f'rclick {dx} {dy}', 'sleep 1.2')
        if 'Unit CMD req' not in self.since():
            raise RuntimeError('нет окна Caravan Command Panel')
        bx, by = CMD_BTN[button]
        self.shot(f'cmd-{src}-{dest}-{button}', park=(bx, by))
        self.live(f'move {bx} {by}', 'sleep 0.4', f'click {bx} {by}', 'sleep 1', f'move {REALM_PARK[0]} {REALM_PARK[1]}', 'sleep 0.5')

    def save_to(self, slot, dst):
        p = self.save(slot)
        put(p, dst)
        return dst

    def realm_console_at(self, cmd, xy):
        return self.con(cmd, at=xy)

    # --- провинция ---
    def cell_xy(self, x, y):
        P = self.mem.prov()
        return 32 * x - P['viewX'], 10 * y - P['viewY'] + 20

    def prov_men(self, fields=None):
        P = self.mem.prov()
        f = set(fields or MAN_FIELDS) | {'prov', 'tribe', 'caste'}
        return {i: v for i, v in self.mem.men(fields=f).items() if v['prov'] == P['ptr']}

    def camps(self):
        P = self.mem.prov()
        return {i: b for i, b in self.mem.blds().items() if b['prov'] == P['ptr'] and b['name'] == 'Caravan Camp'}

    def place_camp(self):
        before = set(self.camps())
        self.live('key l', 'sleep 1', f'move {CAMP_AT[0]} {CAMP_AT[1]}', 'sleep 0.8', f'click {CAMP_AT[0]} {CAMP_AT[1]}', 'sleep 1.5')
        new = set(self.camps()) - before
        if not new:
            raise RuntimeError('лагерь не поставлен')
        return new.pop()

    def rect(self, x0, y0, x1, y1):
        self.live(f'move {x0} {y0}', 'down', 'sleep 0.2', f'move {(x0 + x1) // 2} {(y0 + y1) // 2}', 'sleep 0.2',
                  f'move {x1} {y1}', 'sleep 0.2', 'up', 'sleep 0.8')

    def rect_men(self, idx, margin=14):
        """Рамка ровно вокруг людей idx (клетки из памяти); проверка, что других людей в рамке нет."""
        men = self.prov_men({'x', 'y'})
        pts = {i: self.cell_xy(v['x'], v['y']) for i, v in men.items()}
        xs = [pts[i][0] for i in idx]; ys = [pts[i][1] for i in idx]
        x0, y0, x1, y1 = min(xs) - margin, min(ys) - margin - 10, max(xs) + margin, max(ys) + margin
        extra = [i for i, (x, y) in pts.items() if i not in idx and x0 <= x <= x1 and y0 <= y <= y1]
        if extra:
            raise RuntimeError(f'в рамку попадают чужие {extra}')
        self.rect(x0, y0, x1, y1)

    def to_camp(self, camp, n, timeout=40):
        self.live(f'move {CAMP_CLICK[0]} {CAMP_CLICK[1]}', 'sleep 0.3', f'rclick {CAMP_CLICK[0]} {CAMP_CLICK[1]}', 'sleep 1')
        t0 = time.time()
        while time.time() - t0 < timeout:
            b = self.mem.blds().get(camp)
            if b and b['menInside'] >= n:
                return b['menInside']
            time.sleep(0.5)
        raise RuntimeError(f'в лагерь вошли {b and b["menInside"]} из {n}')

    def spawn(self, cmd, at, caste, tribe=0):
        """Консоль `man …` у точки at; вернуть номера новых людей."""
        before = {i for i, v in self.prov_men({'caste', 'tribe'}).items()}
        self.con(cmd, at=at, expect='created')
        after = self.prov_men({'caste', 'tribe', 'x', 'y'})
        return [i for i, v in after.items() if i not in before and v['caste'] == caste and v['tribe'] == tribe]

    def lama_with(self, at, res, amount):
        """Лама у точки at, выбрать её щелчком по клетке (из памяти), груз консолью `resource`."""
        new = self.spawn('man lama 0 1', at, 28)
        if len(new) != 1:
            raise RuntimeError(f'лама: {new}')
        i = new[0]
        if not res:
            return i
        m = self.prov_men({'x', 'y'})[i]
        sx, sy = self.cell_xy(m['x'], m['y'])
        for dx, dy in ((0, 0), (0, -8), (0, 6), (-6, -4), (6, -4)):
            self.live(f'move {sx + dx} {sy + dy}', 'sleep 0.3', f'click {sx + dx} {sy + dy}', 'sleep 0.8')
            if self.maninfo_index() != i:
                continue
            out = self.con(f'resource {res} +{amount}', at=(300, 560))
            if any('amount in lama' in l for l in out):
                cargo = self.prov_men({'cargo'})[i]['cargo']
                if sum(cargo) == amount:
                    return i
                raise RuntimeError(f'груз не на той ламе: {i} {cargo}')
        raise RuntimeError(f'лама {i} не выбрана')

    def maninfo_index(self):
        for l in self.con('maninfo', at=(300, 560), expect='Index'):
            m = re.search(r'Index : (\d+)', l)
            if m:
                return int(m.group(1))
        return None

    def escape_to_realm(self):
        self.to_realm()


# ---------------------------------------------------------------- подготовка: отряды для маршрутов
def setup_routes(tag):
    """Новая партия → провинция 25: три отряда через лагерь (Caravan Camp, клавиша L): L — погонщик + 10 лам с грузом
    (консоль: `man lama`, `resource`, `man lamadriver`; рамка, G — группа), S — один раб, W — 5 мечников (`man swordsman`).
    Realm: консолью `owner 0` над 19, 31, 32, 22 — свои города для маршрутов. Сохранение R0 (дата 1419/07/04)."""
    D = SETUP / 'routes'
    shutil.rmtree(D, ignore_errors=True)
    D.mkdir(parents=True)
    s = RS(f's10-setup-routes-{tag}', scen=('menu', 'prophecy', 'province'))
    notes, lamas = {}, []
    try:
        s.live('sleep 1')
        # L: ламы с грузом
        cargo = [('corn', 20)] * 4 + [('meat', 20)] * 2 + [('wood', 20)] * 2 + [(None, 0)] * 2
        for k, (res, n) in enumerate(cargo):
            lamas.append(s.lama_with((430 + 45 * (k % 5), 440 + 35 * (k // 5)), res, n))
        drv = s.spawn('man lamadriver 0 1', (520, 445), 30)
        s.rect_men(lamas + drv)
        s.live('key g', 'sleep 1')
        men = s.prov_men({'leader'})
        dptr = s.mem.man_ptrs()[drv[0]]
        grp = [i for i, v in men.items() if v['leader'] == dptr]
        notes['L'] = dict(driver=drv[0], lamas=lamas, grouped=sorted(grp), cargo=cargo)
        if sorted(grp) != sorted(lamas):
            raise RuntimeError(f'группа погонщика {grp} != ламы {lamas}')
        camp = s.place_camp()
        s.to_camp(camp, 11)
        s.shot('L-camp', park=(790, 590))
        s.to_realm()
        # S: один раб
        s.to_province()
        camp = s.place_camp()
        slave = s.spawn('man slave 0 1', (520, 470), 25)[0]
        s.rect_men([slave])
        s.to_camp(camp, 1)
        s.live('sleep 2')
        if s.mem.blds()[camp]['menInside'] != 1:
            raise RuntimeError('в лагере S не один человек')
        notes['S'] = dict(slave=slave)
        s.to_realm()
        # W: 5 мечников
        s.to_province()
        camp = s.place_camp()
        sw = s.spawn('man swordsman 0 5', (520, 470), 26)
        s.rect_men(sw)
        s.to_camp(camp, 5)
        notes['W'] = dict(swordsmen=sw)
        s.to_realm()
        # свои города
        for t in (19, 31, 22):   # 4 провинции: при ≥ 5 стартует миссия 11 (The Mountain Fortress, missions.md)
            out = s.realm_console_at('owner 0', town_xy(t))
            notes[f'owner{t}'] = out
        s.shot('R0', park=REALM_PARK)
        s.save_to(0, D / 'R0.tsg')
        notes['units'] = s.state()['units']
    finally:
        s.quit()
    put(s.dir / 'game.log', D / 'game.log')
    for p in s.dir.glob('*.png'):
        put(p, D / p.name)
    write_meta(D, dict(run=str(s.dir.relative_to(MAIN)), notes=notes))
    log('OK setup-routes', json.dumps(notes, ensure_ascii=False)[:2000])


def load_session(rid, src):
    tmp = SC / '_in' / rid / 'save'
    shutil.rmtree(tmp.parent, ignore_errors=True)
    tmp.mkdir(parents=True)
    shutil.copyfile(src, tmp / 'save00.tsg')
    s = RS(rid, saves=tmp)
    s.load(0)
    return s


# маршруты: id → (до, [(строка окна выбора, откуда, куда, кнопка)], вехи каждые N суток, условие конца)
ROUTES = {
    'm1-w-19': ('routes/R0.tsg', [(2, 25, 19, 'wait')], 10),
    'm2-sl-31': ('routes/R0.tsg', [(1, 25, 31, 'wait'), (0, 25, 31, 'wait')], 10),
    'm3-l-22': ('routes/R0.tsg', [(0, 25, 22, 'wait')], 15),
    'm4-w-22-enter': ('routes/R0.tsg', [(2, 25, 22, 'enter')], 15),
}


def route(sid, tag):
    src, cmds, every = ROUTES[sid]
    D = SC / sid
    shutil.rmtree(D, ignore_errors=True)
    D.mkdir(parents=True)
    put(SETUP / src, D / 'before.tsg')
    s = load_session(f's10-{sid}-{tag}', SETUP / src)
    meta = dict(id=sid, before=src, cmds=cmds, saves=[], err=None)
    tr = None
    try:
        st0 = s.state()
        meta['unitsBefore'] = st0['units']
        meta['day0'] = st0['day']
        tr = RealmTracer(s.mem, D / 'trace.jsonl')
        for row, a, b, btn in cmds:
            nunits = len([u for u in s.state()['units'] if u['town'] == a])
            s.unit_cmd(a, row if nunits > 1 else None, b, btn)
        moving = None
        k = 0
        # первые сутки: кто тронулся
        d0 = s.day()
        s.run_days(1)
        st = s.state()
        moving = sorted({r['unit'] for r in st['roadUnits']})
        meta['moving'] = moving
        dest = {st['units'][k]['ptr']: cmds[0][2] for k in moving}
        if len(cmds) > 1:   # несколько отрядов — у всех одна цель (m2)
            assert len({c[2] for c in cmds}) == 1
        meta['movingPtr'] = sorted(dest)
        log(f'  {sid}: в пути отряды {moving}')
        while True:
            def busy(x):
                by = {u['ptr']: u for u in x['units']}
                return any(p in by and by[p]['town'] != d for p, d in dest.items())
            target = s.day() + every
            d = s.run_until(lambda x: x['day'] >= target or not busy(x), label=sid)
            k += 1
            st = s.state()
            name = f't{k}.tsg'
            s.save_to(min(k, 9), D / name)
            meta['saves'].append(dict(file=name, day=st['day'], date=fmt_day(st['day']), roadUnits=st['roadUnits'],
                                      units=st['units']))
            log(f'  {sid}: веха {k} {fmt_day(st["day"])} {st["roadUnits"]}')
            if not busy(st):
                break
            if k > 30:
                raise RuntimeError('слишком долго')
        shutil.copyfile(D / name, D / 'after.tsg')
        s.shot('after', park=REALM_PARK)
        if any(c[3] == 'enter' for c in cmds):   # Go There And Enter: после прибытия — ещё 5 суток (cUCMDTenting)
            s.run_days(5)
            st = s.state()
            s.save_to(9, D / 'after-enter.tsg')
            meta['afterEnter'] = dict(day=st['day'], units=st['units'], log=[l for l in s.log().splitlines()
                                                                            if re.search(r'arriv|Unit|Tent|provMESSAGE', l)][-20:])
    except Exception as e:
        meta['err'] = str(e)
        log('  ОШИБКА', e)
    finally:
        if tr:
            tr.stop()
        s.quit()
    put(s.dir / 'game.log', D / 'game.log')
    for p in s.dir.glob('*.png'):
        put(p, D / p.name)
    meta['run'] = str(s.dir.relative_to(MAIN))
    write_meta(D, meta)
    log('OK' if not meta['err'] else 'FAIL', sid)


# ---------------------------------------------------------------- время (критерий 9)
B0 = MAIN / 'work/7-economy/scenarios/_setup/chain/0.tsg'   # новая партия → Realm, 1419/07/04 (этап 7, chain/0)
SLIDER_Y = 14


def time_task(tag):
    """Load B0 → (1) шкала партии (1000 мс/сутки), время 10 с; (2) ползунок Time Scale в несколько положений: мс/сутки из
    памяти (realm+0x1408), время 8 с; (3) пауза 5 с; (4) время идёт → вход в провинцию на 20 с → выход. Дата — из памяти
    (realm+0x83c), настенное время — по часам скрипта (запись trace.jsonl: каждая смена суток)."""
    sid = 't1-scale'
    D = SC / sid
    shutil.rmtree(D, ignore_errors=True)
    D.mkdir(parents=True)
    put(B0, D / 'before.tsg')
    s = load_session(f's10-{sid}-{tag}', B0)
    res, err = [], None
    msd = lambda: s.ms_per_day()
    tr = RealmTracer(s.mem, D / 'trace.jsonl', period=0.005, extra=lambda m: {'msPerDay': m.u32(m.u32(REALM_PTR) + 0x1408)})

    def run_for(label, sec):
        d0 = s.day()
        s.live(f'move {REALM_PARK[0]} {REALM_PARK[1]}', f'click {PAUSE_BTN[0]} {PAUSE_BTN[1]}')
        t0 = time.time()
        time.sleep(sec)
        s.live(f'click {PAUSE_BTN[0]} {PAUSE_BTN[1]}')
        t1 = time.time()
        time.sleep(1.0)
        d1 = s.day()
        r = dict(label=label, msPerDay=msd(), wall=round(t1 - t0, 2), day0=d0, day1=d1, days=d1 - d0)
        log('  ', r)
        res.append(r)
        return r

    try:
        res.append(dict(label='start', msPerDay=msd(), day=s.day()))
        run_for('scale-init', 10)
        # пауза: стоит ли
        d0 = s.day(); time.sleep(5); res.append(dict(label='paused-5s', days=s.day() - d0))
        # провинция: время идёт, вход, 20 с, выход (шкала партии)
        s.live(f'move {REALM_PARK[0]} {REALM_PARK[1]}', f'click {PAUSE_BTN[0]} {PAUSE_BTN[1]}', 'sleep 2.5')
        dA = s.day()
        s.to_province()
        dB = s.day(); time.sleep(20); dC = s.day()
        s.to_realm()
        dD = s.day(); time.sleep(4); dE = s.day()
        res.append(dict(label='province', beforeEnter=dA, atEnter=dB, after20s=dC, atExit=dD, exitPlus4s=dE))
        log('  ', res[-1])
        s.pause()
        s.save_to(2, D / 'after-province.tsg')
        # ползунок Time Scale: несколько положений, по 3–4 с (партия без еды долго не живёт — GAME OVER ≈ через 2,4 года)
        hx = 310
        for x, sec in ((314, 4), (315, 4), (316, 4), (345, 3), (395, 3), (310, 4)):
            s.live(f'move {hx} {SLIDER_Y}', 'sleep 0.2', 'down', 'sleep 0.2', f'move {(hx + x) // 2} {SLIDER_Y}', 'sleep 0.2',
                   f'move {x} {SLIDER_Y}', 'sleep 0.2', 'up', 'sleep 0.5')
            hx = x
            s.shot(f'slider-{x}', park=REALM_PARK)
            run_for(f'slider-x{x}', sec)
        s.pause()
        s.save_to(1, D / 'after.tsg')
    except Exception as e:
        err = str(e)
        log('  ОШИБКА', e)
    finally:
        tr.stop()
        s.quit()
    put(s.dir / 'game.log', D / 'game.log')
    for p in s.dir.glob('*.png'):
        put(p, D / p.name)
    write_meta(D, dict(id=sid, before=str(B0.relative_to(MAIN)), results=res, err=err, run=str(s.dir.relative_to(MAIN))))


# ---------------------------------------------------------------- автобой (критерий 8)
def setup_battle(tag):
    """Основа автобоя K0: Load B0 → Realm: `owner 0` над 19 (свой соседний город — для Escape) → провинция 25 →
    `killtribe 0` → Realm → сохранение."""
    D = SETUP / 'battle'
    shutil.rmtree(D, ignore_errors=True)
    D.mkdir(parents=True)
    s = load_session(f's10-setup-battle-{tag}', B0)
    notes = {}
    try:
        notes['owner19'] = s.realm_console_at('owner 0', town_xy(19))
        s.to_province()
        notes['killtribe'] = s.con('killtribe 0', at=(650, 470))
        s.live('sleep 3')
        s.to_realm()
        s.save_to(0, D / 'K0.tsg')
        notes['day'] = s.day()
    finally:
        s.quit()
    put(s.dir / 'game.log', D / 'game.log')
    write_meta(D, dict(run=str(s.dir.relative_to(MAIN)), notes=notes))


OWN_MAP, ENEMY_MAP = (330, 360), (500, 230)   # точки карты провинции (вид 3, кнопка 212,13): вид 1 туда, люди — в центр экрана
OWN_AT, ENEMY_AT = (600, 450), (600, 220)   # вне окна консоли (10,40,460,350): иначе `man` ставит людей в точку по умолчанию
BATTLES = {
    'a1-sw10': (['man swordsman 0 10'], ['man swordsman 1 10'], None, 'emulate'),
    'a2-mixed': (['man swordsman 0 5', 'man archer 0 5', 'man spearman 0 5'], ['man swordsman 1 8', 'man archer 1 4'], None, 'emulate'),
    'a3-priests': (['man swordsman 0 6', 'man sunpriest 0 2', 'man moonpriest 0 1'], ['man swordsman 1 10'], 'mannaking 100', 'emulate'),
    'a4-escape': (['man swordsman 0 8'], ['man swordsman 1 14'], None, 'escape'),
}
BATTLE_RX = re.compile(r'(Battle|Before|After|Player|Enemy|surrend|Victory|Defeat|GAME OVER|lost|captur|owner|Leave|arriv)', re.I)


FIELDS_BATTLE = {'hp', 'st', 'att', 'def', 'mhp', 'mst', 'matt', 'mdef', 'xp', 'tribe', 'caste', 'prov', 'x', 'y', 'mode',
                 'doing', 'leader', 'bonus', 'lead', 'sphere', 'food'}


def run_exit(s, D, meta, how, settle=0):
    """Выход из провинции с чужими: запись кадров (ГСЧ RandomServer + живые люди провинции), Escape → окно cVOProvExit →
    Emulate/Escape → подтверждение (Return) → Realm → сохранение after.tsg; при Escape — ещё и прибытие отряда."""
    import threading
    stop, frames = threading.Event(), {}

    P0 = s.mem.prov()['ptr']
    idx = {i for i, v in s.mem.men(fields={'prov', 'hp'}).items() if v['prov'] == P0 and v['hp'] > 0}

    def rec():
        P = P0
        while not stop.is_set():
            try:
                f1 = s.mem.frame(); r = rng(s.mem)
                men = {i: v for i, v in s.mem.men(idx, fields=FIELDS_BATTLE).items() if v['prov'] == P}
                r2 = rng(s.mem); f2 = s.mem.frame()
            except (OSError, struct.error, TypeError):
                break
            if f1 == f2 and r == r2:
                frames[f1] = (round(time.time(), 3), r, men)
            time.sleep(0.002)
    th = threading.Thread(target=rec, daemon=True)
    th.start()
    if settle:
        s.live(f'sleep {settle}')
    s.mark()
    btn = EXIT_EMULATE if how == 'emulate' else EXIT_ESCAPE
    s.live('key Escape', 'sleep 0.6')
    s.shot('exit-window', park=(400, 560))
    s.live(f'move {btn[0]} {btn[1]}', 'sleep 0.3', f'click {btn[0]} {btn[1]}', 'sleep 0.6')
    s.shot('confirm', park=(400, 560))
    s.live('key Return')
    ok = s.live('wait_log "(Shell Restored to Realm Shell|Show battlestat)" 20')
    if ok and 'Show battlestat' in s.since():
        s.live('sleep 1.5')
        s.shot('battlestat', park=(400, 560))
        s.live('move 400 424', 'sleep 0.3', 'click 400 424', 'sleep 1')
        ok = s.live('wait_log "Shell Restored to Realm Shell" 20')
    stop.set(); th.join(5)
    s.live('sleep 2')
    meta['log'] = [l for l in s.since().splitlines() if BATTLE_RX.search(l) and 'dspshim' not in l]
    with open(D / 'frames.jsonl', 'w') as fo:
        for f in sorted(frames):
            t, r, men = frames[f]
            fo.write(json.dumps({'f': f, 't': t, 'rng': r, 'men': men}, separators=(',', ':')) + '\n')
    meta['frames'] = [min(frames), max(frames)] if frames else None
    if not ok:
        s.shot('stuck', park=(400, 560))
        raise RuntimeError('не вышли в Realm')
    s.shot('realm-after', park=REALM_PARK)
    st = s.state()
    meta['realmUnits'] = st['units']
    meta['roadUnits'] = st['roadUnits']
    s.save_to(1, D / 'after.tsg')
    ptrs = [u['ptr'] for u in st['units'] if u['tribe'] == 0 and u['men']]
    meta['escapeUnits'] = ptrs
    town0 = {u['ptr']: u['town'] for u in st['units']}

    def moving(x):   # свой отряд ещё не дошёл: в пути или в исходном городе с командой
        by = {u['ptr']: u for u in x['units']}
        return any(p in by and (by[p]['town'] is None or by[p]['town'] == town0[p]) for p in ptrs)
    if how == 'escape' and ptrs:
        tr = RealmTracer(s.mem, D / 'trace.jsonl')
        try:
            s.run_until(lambda x: not moving(x), timeout=300, label='escape-arrive')
        finally:
            tr.stop()
        st = s.state()
        meta['arrived'] = dict(day=st['day'], units=st['units'])
        s.save_to(2, D / 'arrived.tsg')


def battle(sid, tag, rep=1):
    own, enemy, mana, how = BATTLES[sid]
    rid = sid if rep == 1 else f'{sid}-r{rep}'
    D = SC / rid
    shutil.rmtree(D, ignore_errors=True)
    D.mkdir(parents=True)
    K0 = SETUP / 'battle/K0.tsg'
    put(K0, D / 'before.tsg')
    s = load_session(f's10-{rid}-{tag}', K0)
    meta = dict(id=rid, before='battle/K0.tsg', own=own, enemy=enemy, mana=mana, how=how, console={}, err=None)
    tr = None
    try:
        s.to_province()
        if mana:
            meta['console'][mana] = s.con(mana, at=(400, 560))
        s.live('click 212 13', 'sleep 1.5', f'click {OWN_MAP[0]} {OWN_MAP[1]}', 'sleep 1', 'key F1', 'sleep 1.5')
        for c in own:
            meta['console'][c] = s.con(c, at=OWN_AT, expect='created')
        s.live('click 212 13', 'sleep 1.5', f'click {ENEMY_MAP[0]} {ENEMY_MAP[1]}', 'sleep 1', 'key F1', 'sleep 1.5')
        for c in enemy:
            meta['console'][c] = s.con(c, at=ENEMY_AT, expect='created')
        run_exit(s, D, meta, how)
    except Exception as e:
        meta['err'] = str(e)
        log('  ОШИБКА', e)
    finally:
        s.quit()
    put(s.dir / 'game.log', D / 'game.log')
    for p in s.dir.glob('*.png'):
        put(p, D / p.name)
    meta['run'] = str(s.dir.relative_to(MAIN))
    write_meta(D, meta)
    log('OK' if not meta['err'] else 'FAIL', rid, '\n'.join(meta.get('log', [])[:60]))


# ---------------------------------------------------------------- дипломатия
def dip_btn(k):
    return DIP[0] + 168 + 10, DIP[1] + DIP_BTN_Y[k] + 9


def tribe_view(path):
    d = node_json('tribes.ts', path)
    return d


class DS(RS):
    def dip_open(self):
        self.live('key d', 'sleep 1', f'move {DIP_ROW0[0]} {DIP_ROW0[1]}', 'sleep 0.3', f'click {DIP_ROW0[0]} {DIP_ROW0[1]}', 'sleep 0.6')

    def dip_close(self):
        self.live(f'move {DIP_CLOSE[0]} {DIP_CLOSE[1]}', 'sleep 0.3', f'click {DIP_CLOSE[0]} {DIP_CLOSE[1]}', 'sleep 1')

    def hover_help(self, name, xy):
        self.live(f'move {xy[0]} {xy[1]}', 'sleep 0.9')
        return self.shot(name)

    def set_jewels(self, j):
        """Казна игрока ровно j (Realm, консоль `jewel ±`)."""
        out = self.con('jewel +0', at=REALM_PARK)
        cur = None
        for l in out:
            m = re.search(r'is (-?\d+) now', l)
            if m:
                cur = int(m.group(1))
        if cur is None:
            raise RuntimeError(f'jewel: {out}')
        if cur != j:
            out = self.con(f'jewel {"+" if j > cur else "-"}{abs(j - cur)}', at=REALM_PARK)
        return out

    def jewel_max(self, hold=6.0):
        """JewelBox: держать ▲, пока сумма не упрётся в максимум (казна игрока, cViewedSlider::Process 0x816fda0)."""
        self.live(f'move {JEWEL_UP[0]} {JEWEL_UP[1]}', 'sleep 0.3', 'down', f'sleep {hold}', 'up', 'sleep 0.5')


def dip_probe(tag):
    """Разведка окна Diplomacy: подсказки 4 кнопок в нейтралитете и в войне, JewelBox (▲ до упора)."""
    D = SC / '_probe-dip'
    shutil.rmtree(D, ignore_errors=True)
    D.mkdir(parents=True)
    tmp = SC / '_in' / 'dip-probe' / 'save'
    shutil.rmtree(tmp.parent, ignore_errors=True); tmp.mkdir(parents=True)
    shutil.copyfile(B0, tmp / 'save00.tsg')
    s = DS(f's10-dip-probe-{tag}', saves=tmp)
    try:
        s.load(0)
        s.dip_open()
        s.shot('dip-neutral', park=(700, 560))
        for k in range(4):
            s.hover_help(f'help-neutral-{k}', dip_btn(k))
        s.live(f'click {dip_btn(3)[0]} {dip_btn(3)[1]}', 'sleep 0.8')
        s.shot('btn3', park=(700, 560))
        s.live(f'click {SURE_YES[0]} {SURE_YES[1]}', 'sleep 1')
        s.shot('btn3-yes', park=(700, 560))
        s.live(f'click {ANSWER_OK[0]} {ANSWER_OK[1]}', 'sleep 1')
        s.shot('after3', park=(700, 560))
        for k in range(4):
            s.hover_help(f'help-war-{k}', dip_btn(k))
        s.live(f'click {dip_btn(2)[0]} {dip_btn(2)[1]}', 'sleep 0.8')
        s.shot('jewelbox', park=(700, 560))
        s.jewel_max(5)
        s.shot('jewelbox-max', park=(700, 560))
        s.live(f'click {JEWEL_CANCEL[0]} {JEWEL_CANCEL[1]}', 'sleep 0.8')
        s.dip_close()
        s.set_jewels(839)
        s.shot('jewels', park=REALM_PARK)
    finally:
        s.quit()
    put(s.dir / 'game.log', D / 'game.log')
    for p in s.dir.glob('*.png'):
        put(p, D / p.name)


# ---------------------------------------------------------------- поход на Axocopan: вход отряда в чужую провинцию, война, автобой
def attack_setup(tag):
    """Load B0 → провинция 25: лагерь, рамка вокруг войска (как у этапа 5) → лагерь → Realm: отряд → Attack 31 (Axocopan)
    → время до прибытия (вехи каждые 10 суток) → after.tsg = «до» для e1 (оба войска в провинции 31)."""
    sid = 'e0-attack-31'
    D = SC / sid
    shutil.rmtree(D, ignore_errors=True)
    D.mkdir(parents=True)
    put(B0, D / 'before.tsg')
    s = load_session(f's10-{sid}-{tag}', B0)
    meta = dict(id=sid, before=str(B0.relative_to(MAIN)), saves=[], err=None)
    tr = None
    try:
        s.to_province()
        camp = s.place_camp()
        s.rect(160, 180, 300, 365)
        s.live('move 760 590', 'sleep 0.5')
        s.live(f'move {CAMP_CLICK[0]} {CAMP_CLICK[1]}', 'sleep 0.3', f'rclick {CAMP_CLICK[0]} {CAMP_CLICK[1]}', 'sleep 12')
        meta['inCamp'] = s.mem.blds()[camp]['menInside']
        s.to_realm()
        s.save_to(0, D / 'army.tsg')
        meta['army'] = s.state()['units']
        tr = RealmTracer(s.mem, D / 'trace.jsonl')
        s.unit_cmd(25, None, 31, 'attack')
        k = 0
        while True:
            busy = lambda x: bool(x['roadUnits']) and any(r['unit'] == 0 or True for r in x['roadUnits'])
            target = s.day() + 10
            mine = lambda x: [u for u in x['units'] if u['tribe'] == 0]
            s.run_until(lambda x: x['day'] >= target or not mine(x), label=sid)
            k += 1
            st = s.state()
            s.save_to(min(k, 9), D / f't{k}.tsg')
            meta['saves'].append(dict(file=f't{k}.tsg', day=st['day'], date=fmt_day(st['day']), units=mine(st),
                                      roadUnits=st['roadUnits']))
            log(f'  {sid}: веха {k} {fmt_day(st["day"])}')
            if not mine(st) or k > 8:
                break
        shutil.copyfile(D / f't{k}.tsg', D / 'after.tsg')
        s.shot('after', park=REALM_PARK)
        meta['log'] = [l for l in s.log().splitlines() if re.search(r'attack|arriv|Unit Died|war|War|provMESSAGE', l)][-40:]
    except Exception as e:
        meta['err'] = str(e)
        log('  ОШИБКА', e)
    finally:
        if tr:
            tr.stop()
        s.quit()
    put(s.dir / 'game.log', D / 'game.log')
    for p in s.dir.glob('*.png'):
        put(p, D / p.name)
    meta['run'] = str(s.dir.relative_to(MAIN))
    write_meta(D, meta)
    log('OK' if not meta['err'] else 'FAIL', sid)


def attack_emulate(tag, rep=1, how='emulate'):
    """Load e0-attack-31/after.tsg → правый клик по 31 (вход, ИИ ставит армию людьми) → 3 с → Escape → окно выхода →
    Emulate/Escape → Yes → Realm → сохранение. Запись кадров провинции (ГСЧ, люди) — как в battle()."""
    rid = f'e1-{how}' + ('' if rep == 1 else f'-r{rep}')
    D = SC / rid
    shutil.rmtree(D, ignore_errors=True)
    D.mkdir(parents=True)
    src = SC / 'e0-attack-31/after.tsg'
    put(src, D / 'before.tsg')
    s = load_session(f's10-{rid}-{tag}', src)
    meta = dict(id=rid, before='e0-attack-31/after.tsg', how=how, err=None)
    try:
        x, y = town_xy(31)
        s.mark()
        s.live(f'move {x} {y}', 'sleep 0.3', f'rclick {x} {y}')
        if not s.live('wait_log "Shell Changed to Province Shell" 30'):
            raise RuntimeError('не вошли в 31')
        meta['enterLog'] = s.since().splitlines()[-30:]
        run_exit(s, D, meta, how, settle=3)
    except Exception as e:
        meta['err'] = str(e)
        log('  ОШИБКА', e)
    finally:
        s.quit()
    put(s.dir / 'game.log', D / 'game.log')
    for p in s.dir.glob('*.png'):
        put(p, D / p.name)
    meta['run'] = str(s.dir.relative_to(MAIN))
    write_meta(D, meta)
    log('OK' if not meta['err'] else 'FAIL', rid, '\n'.join(meta.get('log', [])[:40]))


def cargo_probe(tag):
    """Разведка: куда девается груз лам на пути «ламы → группа погонщика (G) → лагерь → отряд Realm» (память по шагам)."""
    D = SC / '_probe-cargo'
    shutil.rmtree(D, ignore_errors=True)
    D.mkdir(parents=True)
    s = load_session(f's10-probe-cargo-{tag}', B0)
    steps = []
    try:
        s.to_province()
        lamas = [s.lama_with((430 + 45 * k, 440), r, 20) for k, r in enumerate(['corn', 'meat', 'wood'])]
        cg = lambda: {i: v['cargo'] for i, v in s.prov_men({'cargo'}).items() if i in lamas}
        steps.append(('loaded', cg()))
        drv = s.spawn('man lamadriver 0 1', (520, 470), 30)
        s.rect_men(lamas + drv)
        s.live('key g', 'sleep 1.5')
        steps.append(('grouped', cg()))
        s.live('sleep 5')
        steps.append(('grouped+5s', cg()))
        camp = s.place_camp()
        s.to_camp(camp, 4)
        s.live('sleep 2')
        b = s.mem.blds()[camp]
        steps.append(('in-camp', dict(cargo=cg(), campStock=b['stock'])))
        s.to_realm()
        R = s.mem.u32(REALM_PTR)
        u = coll(s.mem, R + 0x1f398)[-1]
        steps.append(('unit', dict(store=list(struct.unpack('<7I', s.mem.read(u + 0xa4, 28))), cap=s.mem.u32(u + 0xc4),
                                   cap4e=s.mem.u32(u + 0x4e))))
        s.save_to(0, D / 'unit.tsg')
    except Exception as e:
        steps.append(('err', str(e)))
    finally:
        s.quit()
    put(s.dir / 'game.log', D / 'game.log')
    write_meta(D, dict(steps=steps, run=str(s.dir.relative_to(MAIN))))
    log(json.dumps(steps))


# ---------------------------------------------------------------- караван с торговцем (Go there and exchange goods)
TRADE_PANEL = ((800 - 656) // 2, (600 - 509) // 2)   # Transportation Panel 656×509 по центру (MoveToCenter, этап 14 trade.ts)


def trade_xy(dx, dy):
    """Точка боковой части Tharm (панель + (0xf0, 0x2f), этап 14 trade.ts) со сдвигом."""
    return TRADE_PANEL[0] + 0xf0 + dx, TRADE_PANEL[1] + 0x2f + dy


def setup_trade(tag):
    """R0 → провинция 25: торговец + погонщик с 3 ламами (группа G) → лагерь → отряд T (k = 3) в городе 25 → сохранение C0.
    Разведка: выбор T, правый клик по 31 → Caravan Command Panel → «exchange goods» → кадр окна; Exit → сохранение probe."""
    D = SETUP / 'trade'
    shutil.rmtree(D, ignore_errors=True)
    D.mkdir(parents=True)
    s = load_session(f's10-setup-trade-{tag}', SETUP / 'routes/R0.tsg')
    notes = {}
    try:
        s.to_province()
        lamas = [s.spawn('man lama 0 1', (430 + 45 * k, 450), 28)[0] for k in range(3)]
        drv = s.spawn('man lamadriver 0 1', (520, 445), 30)
        s.rect_men(lamas + drv)
        s.live('key g', 'sleep 1')
        trader = s.spawn('man trader 0 1', (560, 470), 32)
        notes.update(lamas=lamas, driver=drv, trader=trader)
        camp = s.place_camp()
        s.rect_men(lamas + drv + trader)
        s.to_camp(camp, 5)
        s.to_realm()
        notes['units'] = s.state()['units']
        s.shot('C0', park=REALM_PARK)
        s.save_to(0, D / 'C0.tsg')
        s.unit_cmd(25, 3, 31, 'trade')
        s.live('sleep 1.5')
        s.shot('trade-window', park=(790, 590))
        notes['logAfterTrade'] = [l for l in s.since().splitlines() if not l.startswith('SinglePalette')][-30:]
        ex = (TRADE_PANEL[0] + 300 + 30, TRADE_PANEL[1] + 0x1dd + 8)
        s.mark()
        s.live(f'move {ex[0]} {ex[1]}', 'sleep 0.4', f'click {ex[0]} {ex[1]}', 'sleep 1.5')
        s.shot('after-exit', park=REALM_PARK)
        notes['logAfterExit'] = [l for l in s.since().splitlines() if not l.startswith('SinglePalette')][-30:]
        s.save_to(1, D / 'probe.tsg')
    except Exception as e:
        notes['err'] = str(e)
        log('  ОШИБКА', e)
    finally:
        s.quit()
    put(s.dir / 'game.log', D / 'game.log')
    for p in s.dir.glob('*.png'):
        put(p, D / p.name)
    write_meta(D, dict(run=str(s.dir.relative_to(MAIN)), notes=notes))
    log('OK setup-trade', json.dumps(notes, ensure_ascii=False)[:3000])


TRADE_HERE = lambda i: trade_xy(0x82 + 6, 0x4e + 29 * i + 7)    # «грузить здесь» ресурса i (кадр trade-window ✅)
TRADE_THERE = lambda i: trade_xy(0xb2 + 6, 0x4e + 29 * i + 7)   # «грузить там»
TRADE_EAT1 = trade_xy(0x11b + 8, 0x10d + 10)                    # кормить в A (subject)
TRADE_EAT2 = trade_xy(0x134 + 14, 0x10c + 10)                   # кормить в B (destination)
TRADE_EXIT = (TRADE_PANEL[0] + 300 + 30, TRADE_PANEL[1] + 0x1dd + 8)
# караван: id → (грузить в A, грузить в B, кормить в A, кормить в B)
CARAVANS = {'c1-trade-31': ([2], [0], True, False)}


def caravan(sid, tag):
    """C0 (отряд T: торговец + погонщик с 3 ламами в городе 25) → «exchange goods» к 31 → флаги Tharm2 → Exit → время:
    вехи — сутки после команды, прибытие в 31 и сутки после, возврат в 25 и сутки после, каждые 15 суток в пути."""
    here, there, eat1, eat2 = CARAVANS[sid]
    D = SC / sid
    shutil.rmtree(D, ignore_errors=True)
    D.mkdir(parents=True)
    put(SETUP / 'trade/C0.tsg', D / 'before.tsg')
    s = load_session(f's10-{sid}-{tag}', SETUP / 'trade/C0.tsg')
    meta = dict(id=sid, before='trade/C0.tsg', here=here, there=there, eat1=eat1, eat2=eat2, saves=[], err=None)
    tr = None
    k = 0

    def save(name):
        nonlocal k
        k += 1
        st = s.state()
        s.save_to(min(k, 9), D / name)
        meta['saves'].append(dict(file=name, day=st['day'], date=fmt_day(st['day']), units=st['units'], roadUnits=st['roadUnits']))
        log(f'  {sid}: {name} {fmt_day(st["day"])} {st["roadUnits"]}')
        return st
    try:
        meta['day0'] = s.day()
        s.unit_cmd(25, 3, 31, 'trade')
        s.live('sleep 1.5')
        for i in here:
            x, y = TRADE_HERE(i); s.live(f'move {x} {y}', 'sleep 0.3', f'click {x} {y}', 'sleep 0.6')
        for i in there:
            x, y = TRADE_THERE(i); s.live(f'move {x} {y}', 'sleep 0.3', f'click {x} {y}', 'sleep 0.6')
        for on, (x, y) in ((eat1, TRADE_EAT1), (eat2, TRADE_EAT2)):
            if on:
                s.live(f'move {x} {y}', 'sleep 0.3', f'click {x} {y}', 'sleep 0.6')
        s.shot('trade-flags', park=(790, 590))
        s.mark()
        s.live(f'move {TRADE_EXIT[0]} {TRADE_EXIT[1]}', 'sleep 0.4', f'click {TRADE_EXIT[0]} {TRADE_EXIT[1]}', 'sleep 1.5',
               f'move {REALM_PARK[0]} {REALM_PARK[1]}', 'sleep 0.5')
        meta['exitLog'] = [l for l in s.since().splitlines() if not l.startswith('SinglePalette')][-10:]
        save('cmd.tsg')
        tr = RealmTracer(s.mem, D / 'trace.jsonl')
        ptr = s.state()['units'][3]['ptr']
        unit = lambda x: next((u for u in x['units'] if u['ptr'] == ptr), None)
        s.run_days(1)
        save('t-day1.tsg')
        for goal, name in ((31, 'atB'), (25, 'backA')):
            left = False
            while True:
                target = s.day() + 15
                s.run_until(lambda x: x['day'] >= target or (unit(x) and unit(x)['town'] == goal), label=sid)
                st = s.state()
                u = unit(st)
                if u and u['town'] == goal and st['day'] > meta['day0'] + 2:
                    save(f'{name}.tsg')
                    s.run_days(1)
                    save(f'{name}+1.tsg')
                    break
                save(f't{st["day"]}.tsg')
                if st['day'] - meta['day0'] > 200:
                    raise RuntimeError('слишком долго')
    except Exception as e:
        meta['err'] = str(e)
        log('  ОШИБКА', e)
    finally:
        if tr:
            tr.stop()
        meta['log'] = [l for l in s.log().splitlines() if re.search(r'TRADE|Trade|trade|arriv|caravan|provMESSAGE|Storage', l)][-60:]
        s.quit()
    put(s.dir / 'game.log', D / 'game.log')
    for p in s.dir.glob('*.png'):
        put(p, D / p.name)
    meta['run'] = str(s.dir.relative_to(MAIN))
    write_meta(D, meta)
    log('OK' if not meta['err'] else 'FAIL', sid)


BTN1, BTN2 = (342, 398), (342, 418)   # кнопки действий окна Diplomacy: верхняя и нижняя (кадр dip-neutral разведки)
# id → (до, казна игрока перед действием или None, кнопка, вид окна: 'sure' (SureBox) / 'jewel' (JewelBox))
DIPS = {
    'd1-war': ('B0', None, BTN2, 'sure'),
    'd2-peace-839': ('d1-war', 839, BTN1, 'jewel'),
    'd3-peace-840': ('d1-war', 840, BTN1, 'jewel'),
    'd4-ally-4549': ('B0', 4549, BTN1, 'jewel'),
    'd5-ally-4550': ('B0', 4550, BTN1, 'jewel'),
    'd6-break': ('d5-ally-4550', None, BTN1, 'sure'),
}


def via_ally(tag):
    """m5-via-ally-33: R0 → консоль Realm `owner 0` над 33 (Axocopan; добраться — только через её 32 или нейтралов) и `owner 1`
    над 22 (своих остаётся 4 — без миссии 11) → W (k=2) 25 → 33: окно приказа (кадр; путь закрыт) → Cancel → союз с Axocopan
    (казна 650·P, Offer Alliance, ▲ до упора) → снова W 25 → 33 Wait → время до прибытия (через союзный 32), вехи, trace."""
    sid = 'm5-via-ally-33'
    D = SC / sid
    shutil.rmtree(D, ignore_errors=True)
    D.mkdir(parents=True)
    put(SETUP / 'routes/R0.tsg', D / 'before.tsg')
    tmp = SC / '_in' / sid / 'save'
    shutil.rmtree(tmp.parent, ignore_errors=True); tmp.mkdir(parents=True)
    shutil.copyfile(SETUP / 'routes/R0.tsg', tmp / 'save00.tsg')
    s = DS(f's10-{sid}-{tag}', saves=tmp)
    meta = dict(id=sid, before='routes/R0.tsg', saves=[], err=None)
    tr = None
    try:
        s.load(0)
        meta['day0'] = s.day()
        meta['owner33'] = s.realm_console_at('owner 0', town_xy(33))
        meta['owner22'] = s.realm_console_at('owner 1', town_xy(22))
        s.save_to(1, D / 'owners.tsg')
        P = node_json('tribes.ts', D / 'owners.tsg')['tribes'][1]['provinces']
        meta['axocopanProvinces'] = P
        # приказ без пути: окно Caravan Command Panel — какие кнопки активны
        sx, sy = town_xy(25); dx, dy = town_xy(33)
        s.mark()
        s.live(f'move {sx} {sy + 3}', 'sleep 0.3', f'click {sx} {sy + 3}', 'sleep 0.8')
        x, y = LIST_ROW(2)
        s.live(f'move {x} {y}', 'sleep 0.3', f'click {x} {y}', 'sleep 0.8', f'move {dx} {dy}', 'sleep 0.5', f'rclick {dx} {dy}', 'sleep 1.2')
        meta['noRouteReq'] = 'Unit CMD req' in s.since()
        s.shot('cmd-noroute', park=CMD_BTN['wait'])
        bx, by = CMD_BTN['wait']
        s.live(f'click {bx} {by}', 'sleep 1')
        s.shot('cmd-noroute-after-wait', park=REALM_PARK)
        s.live(f'move {CMD_CANCEL[0]} {CMD_CANCEL[1]}', 'sleep 0.3', f'click {CMD_CANCEL[0]} {CMD_CANCEL[1]}', 'sleep 1', f'move {REALM_PARK[0]} {REALM_PARK[1]}', 'sleep 0.5')
        meta['noRouteLog'] = [l for l in s.since().splitlines() if 'dspshim' not in l and 'SinglePalette' not in l][-20:]
        st = s.state()
        meta['afterNoRoute'] = dict(day=st['day'], units=st['units'], roadUnits=st['roadUnits'])
        s.save_to(2, D / 'noroute.tsg')
        # союз с Axocopan
        meta['jewels'] = 650 * P
        meta['jewelConsole'] = s.set_jewels(650 * P)
        s.dip_open()
        s.live(f'move {BTN1[0]} {BTN1[1]}', 'sleep 0.3', f'click {BTN1[0]} {BTN1[1]}', 'sleep 0.8')
        s.jewel_max()
        s.live(f'move {JEWEL_OK[0]} {JEWEL_OK[1]}', 'sleep 0.3', f'click {JEWEL_OK[0]} {JEWEL_OK[1]}', 'sleep 1')
        s.shot('answer', park=(700, 560))
        s.live(f'move {ANSWER_OK[0]} {ANSWER_OK[1]}', 'sleep 0.3', f'click {ANSWER_OK[0]} {ANSWER_OK[1]}', 'sleep 1')
        s.dip_close()
        s.save_to(3, D / 'ally.tsg')
        meta['tribesAlly'] = node_json('tribes.ts', D / 'ally.tsg')['tribes'][:2]
        tr = RealmTracer(s.mem, D / 'trace.jsonl')
        s.unit_cmd(25, 2, 33, 'wait')
        ptr = s.state()['units'][2]['ptr']
        unit = lambda x: next((u for u in x['units'] if u['ptr'] == ptr), None)
        k = 3
        while True:
            target = s.day() + 20
            s.run_until(lambda x: x['day'] >= target or (unit(x) and unit(x)['town'] == 33), label=sid)
            st = s.state()
            k += 1
            name = 'after.tsg' if unit(st) and unit(st)['town'] == 33 else f't{st["day"]}.tsg'
            s.save_to(min(k, 9), D / name)
            meta['saves'].append(dict(file=name, day=st['day'], date=fmt_day(st['day']), units=st['units'], roadUnits=st['roadUnits']))
            log(f'  {sid}: {name} {fmt_day(st["day"])} {st["roadUnits"]}')
            if name == 'after.tsg':
                break
            if st['day'] - meta['day0'] > 200:
                raise RuntimeError('слишком долго')
    except Exception as e:
        meta['err'] = str(e)
        log('  ОШИБКА', e)
    finally:
        if tr:
            tr.stop()
        s.quit()
    put(s.dir / 'game.log', D / 'game.log')
    for p in s.dir.glob('*.png'):
        put(p, D / p.name)
    meta['run'] = str(s.dir.relative_to(MAIN))
    write_meta(D, meta)
    log('OK' if not meta['err'] else 'FAIL', sid)


def dip_task(sid, tag):
    src, jewels, btn, kind = DIPS[sid]
    srcp = B0 if src == 'B0' else SC / src / 'after.tsg'
    D = SC / sid
    shutil.rmtree(D, ignore_errors=True)
    D.mkdir(parents=True)
    put(srcp, D / 'before.tsg')
    tmp = SC / '_in' / sid / 'save'
    shutil.rmtree(tmp.parent, ignore_errors=True); tmp.mkdir(parents=True)
    shutil.copyfile(srcp, tmp / 'save00.tsg')
    s = DS(f's10-{sid}-{tag}', saves=tmp)
    meta = dict(id=sid, before=src, jewels=jewels, err=None)
    try:
        s.load(0)
        if jewels is not None:
            meta['jewelConsole'] = s.set_jewels(jewels)
        s.dip_open()
        s.shot('dip', park=(700, 560))
        s.mark()
        s.live(f'move {btn[0]} {btn[1]}', 'sleep 0.3', f'click {btn[0]} {btn[1]}', 'sleep 0.8')
        s.shot('box', park=(700, 560))
        if kind == 'sure':
            s.live(f'move {SURE_YES[0]} {SURE_YES[1]}', 'sleep 0.3', f'click {SURE_YES[0]} {SURE_YES[1]}', 'sleep 1')
        else:
            s.jewel_max()
            s.shot('box-max', park=(700, 560))
            s.live(f'move {JEWEL_OK[0]} {JEWEL_OK[1]}', 'sleep 0.3', f'click {JEWEL_OK[0]} {JEWEL_OK[1]}', 'sleep 1')
        s.shot('answer', park=(700, 560))
        s.live(f'move {ANSWER_OK[0]} {ANSWER_OK[1]}', 'sleep 0.3', f'click {ANSWER_OK[0]} {ANSWER_OK[1]}', 'sleep 1')
        s.shot('dip-after', park=(700, 560))
        s.dip_close()
        meta['log'] = [l for l in s.since().splitlines() if 'dspshim' not in l and 'MLBPhase' not in l][:40]
        s.save_to(1, D / 'after.tsg')
        meta['tribesBefore'] = node_json('tribes.ts', D / 'before.tsg')['tribes'][:2]
        meta['tribesAfter'] = node_json('tribes.ts', D / 'after.tsg')['tribes'][:2]
    except Exception as e:
        meta['err'] = str(e)
        log('  ОШИБКА', e)
    finally:
        s.quit()
    put(s.dir / 'game.log', D / 'game.log')
    for p in s.dir.glob('*.png'):
        put(p, D / p.name)
    meta['run'] = str(s.dir.relative_to(MAIN))
    write_meta(D, meta)
    log('OK' if not meta['err'] else 'FAIL', sid, json.dumps(meta.get('tribesAfter'))[:600])


TASKS = {'setup-routes': setup_routes, **{k: (lambda k: lambda tag: dip_task(k, tag))(k) for k in DIPS}, 'p-cargo': cargo_probe, 'e0-attack-31': attack_setup,
         'e1-emulate': lambda tag: attack_emulate(tag), 'e1-emulate-r2': lambda tag: attack_emulate(tag, 2),
         'e1-escape': lambda tag: attack_emulate(tag, 1, 'escape'), 'dip-probe': dip_probe, 'setup-battle': setup_battle,
         **{k: (lambda k: lambda tag: battle(k, tag))(k) for k in BATTLES},
         'a1-sw10-r2': lambda tag: battle('a1-sw10', tag, 2), 'a1-sw10-r3': lambda tag: battle('a1-sw10', tag, 3),
         't1-scale': time_task, 'setup-trade': setup_trade, 'm5-via-ally-33': via_ally, **{k: (lambda k: lambda tag: caravan(k, tag))(k) for k in CARAVANS}, **{k: (lambda k: lambda tag: route(k, tag))(k) for k in ROUTES}}


def manifest():
    lines = []
    for p in sorted(SC.rglob('*')):
        if p.is_file() and '_in' not in p.parts and '_sessions' not in p.parts:
            lines.append(f'{sha(p)}  10-realm/{p.relative_to(WORK)}')
    MANIFEST.write_text('\n'.join(lines) + '\n')
    log(f'{len(lines)} файлов → {MANIFEST}')


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('task')
    ap.add_argument('--tag', default=time.strftime('%H%M%S'))
    ap.add_argument('--out', help='каталог записей вместо work/10-realm/scenarios (живая пересъёмка check:full); подмостки _setup — прежние')
    a = ap.parse_args()
    if a.out:
        global SC
        SC = Path(a.out)
        SC.mkdir(parents=True, exist_ok=True)
    if a.task == 'list':
        print('\n'.join(TASKS))
    elif a.task == 'manifest':
        manifest()
    elif a.task == 'all':
        for k, f in TASKS.items():
            stop_check()
            f(a.tag)
    else:
        for k in a.task.split(','):
            stop_check()
            TASKS[k](a.tag)


if __name__ == '__main__':
    main()
