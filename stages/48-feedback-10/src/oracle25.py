#!/usr/bin/env python3
"""Этап 48, замечание 25 (груз отряда лам при входе в провинцию): записи эталона на каждое звено цепочки.

  ~/workspace/theocracy/stages/0-oracle/out/lock python3 -I stages/48-feedback-10/src/oracle25.py setup
  ~/workspace/theocracy/stages/0-oracle/out/lock python3 -I stages/48-feedback-10/src/oracle25.py run <сценарий>…
  python3 -I stages/48-feedback-10/src/oracle25.py manifest     # → stages/48-feedback-10/out/manifest-oracle25.sha256

setup: Load work/10-realm/scenarios/_setup/routes/R0.tsg (этап 10: в городе 25 отряд 0 «L» — погонщик 311 + 10 лам,
       вместимость 200) → провинция 25 → вид 2 → стройка лесопилки (Lumberyard, меню построек этапа 7) и «+» раба ×8 →
       Realm → пауза → подмостки памятью: склад отряда 0 (+0xa4) = [40, 30, 60, 50, 0, 0, 0] (кукуруза, мясо, дерево,
       камень; в R0 там только дерево 20 — при выходе из лагеря остаётся груз одной ламы, этап 10) → сохранение
       base/e0.tsg; затем склады провинции 25 снесены (+0xb9 = 1, то же делает консоль `delbld`) → base/e0-nostore.tsg.
Сценарии (каждый — новый запуск, Load базы: ГСЧ = 0x2a, порядок членов отряда — как после загрузки у порта):
  store   — база e0: Caravan Command Panel «Go There And Enter» отряду 0 в его же город 25 → Realm DAYS суток с записью по
            суткам (склад отряда, ламы: груз, картинка, здание; лесопилка: need/stock; запасы провинции; ГСЧ) → пауза →
            сохранение → вход в провинцию (вид 2) → запись по кадрам → рамка вокруг отряда, правый щелчок по складу 468 →
            запись по кадрам (кто вошёл, груз, запас склада) → лагерь (L), рамка, правый щелчок по лагерю → Realm: склад
            нового отряда → сохранение end.tsg.
  nostore — то же с базы e0-nostore, без приказа «в склад».
Память игры читается; пишется только в setup (подмостки, перечислены в meta.json).
"""
import hashlib, json, shutil, sys, threading, time
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
from olib25 import *  # noqa
import olib25 as L

BASE = WORK / 'base'
R0 = MAIN / 'work/10-realm/scenarios/_setup/routes/R0.tsg'
MANIFEST = REPO / 'stages/48-feedback-10/out/manifest-oracle25.sha256'
HOME = 25
HUT = 629                       # новая лесопилка (первый свободный хэндл, разведка x25-explore)
STORES = (466, 467, 468, 470)   # склады провинции 25 в R0 (3 Provision Store + Small Store)
STORE = 468                     # Small Store (29, 78) — «в склад» (вид 2: щелчок (195, 312) — этап 7 POS store1)
STORE_XY = (195, 312)
CARGO = [40, 30, 60, 50, 0, 0, 0]
DAYS = 12


def sha(p):
    return hashlib.sha256(Path(p).read_bytes()).hexdigest()


def snap(m, P, watch, castes=(28, 30)):
    men = L.men_of(m, P, castes)
    keep = ('caste', 'tribe', 'cargo', 'shape', 'building', 'leader', 'reason', 'x', 'y', 'mode', 'status', 'index', 'work', 'userCmd')
    men = {i: {k: v[k] for k in keep} for i, v in men.items()}
    B = L.blds(m, P)
    blds = {i: {k: b[k] for k in ('name', 'stock', 'need', 'ticks', 'cres', 'uc', 'dem', 'inside')}
            for i, b in B.items() if i in watch or b['uc'] or b['name'] == 'Caravan Camp'}
    return {'rng': L.rng(m), 'res': list(struct.unpack('<7i', m.read(P + 0x4099c, 28))), 'men': men, 'blds': blds,
            'units': [{k: u[k] for k in ('k', 'tribe', 'town', 'men', 'cap', 'lim', 'store')} for u in L.units(m)]}


class Tracer:
    """Фоновый опрос памяти: ключ — сутки Realm ('d') или кадр провинции ('f'); последний снимок, снятый, пока ключ стоял."""

    def __init__(self, s, P, key, watch, castes=(28, 30)):
        self.s, self.P, self.key, self.watch, self.castes = s, P, key, watch, castes
        self.rows = {}
        self.ev = threading.Event()
        self.th = threading.Thread(target=self._run, daemon=True)
        self.th.start()

    def _run(self):
        m = self.s.mem
        k = m.day if self.key == 'd' else m.frame
        while not self.ev.is_set():
            try:
                a = k()
                v = snap(m, self.P, self.watch, self.castes)
                b = k()
            except (OSError, struct.error):
                time.sleep(0.01)
                continue
            if a == b and a is not None:
                self.rows[a] = v
            time.sleep(0.002)

    def stop(self, path):
        self.ev.set()
        self.th.join(5)
        with open(path, 'w') as fo:
            for d in sorted(self.rows):
                fo.write(json.dumps({self.key: d, **self.rows[d]}, separators=(',', ':')) + '\n')
        return len(self.rows)


def setup():
    tmp = WORK / '_in' / 'setup' / 'save'
    shutil.rmtree(tmp.parent, ignore_errors=True)
    tmp.mkdir(parents=True)
    shutil.copyfile(R0, tmp / 'save00.tsg')
    s = Session('x25-setup', saves=tmp)
    meta = {'from': str(R0.relative_to(MAIN)), 'pokes': []}
    try:
        s.load(0)
        s.to_province()
        s.view2()
        x, y = POS['newhut']
        ic = ICON['hut']
        s.live('click 371 13', 'sleep 1.5', f'click {ic[0]} {ic[1]}', 'sleep 0.8', f'move {x} {y}', 'sleep 0.8', f'click {x} {y}',
               'sleep 1.5', f'click {x} {y - 4}', 'sleep 1')
        P = provs(s.mem)[HOME]
        b = blds(s.mem, P).get(HUT)
        if not b or not b['uc']:
            raise RuntimeError(f'стройки {HUT} нет: {b}')
        px, py = CONSTR_PLUS_SLAVE
        for _ in range(8):
            s.live(f'move {px} {py}', 'sleep 0.3', 'down', 'sleep 0.05', 'up', 'sleep 0.5')
        b = blds(s.mem, P)[HUT]
        meta['hut'] = {k: b[k] for k in ('name', 'as', 'need', 'cost', 'bx', 'by')}
        if b['as'].get(25) != 8:
            raise RuntimeError(f'назначено {b["as"]}')
        s.shot('hut', park=(400, 560))
        s.to_realm()
        s.pause()
        u = units(s.mem)[0]
        if u['cap'] != 200:
            raise RuntimeError(f'отряд 0: {u}')
        poke(s.mem, u['ptr'] + 0xa4, '<7I', CARGO)
        meta['pokes'].append({'what': 'склад отряда 0 (+0xa4)', 'was': u['store'], 'now': units(s.mem)[0]['store']})
        BASE.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(s.save(1), BASE / 'e0.tsg')
        s.pause()
        B = blds(s.mem, P)
        for i in STORES:
            poke(s.mem, B[i]['ptr'] + 0xb9, '<B', 1)
            meta['pokes'].append({'what': f'склад {i} {B[i]["name"]}: снесён (+0xb9 = 1, как консоль delbld)', 'stock': B[i]['stock']})
        shutil.copyfile(s.save(2), BASE / 'e0-nostore.tsg')
        meta['day'] = s.mem.day()
        shutil.copyfile(s.dir / 'game.log', BASE / 'game.log')
    finally:
        (BASE / 'meta.json').write_text(json.dumps(meta, ensure_ascii=False, indent=1))
        s.quit()


def caravan_rect(s, P, men=None):
    """Рамка вокруг отряда (погонщик и ламы на карте), вид 2: экран = (6x − viewX, 2y − viewY + 30) (разведка: MM ↔ щелчок)."""
    M = men or {i: v for i, v in L.men_of(s.mem, P, (28, 30)).items() if not v['building']}
    vx, vy = view_xy(s.mem)
    pts = [(6 * v['x'] - vx, 2 * v['y'] - vy + 30) for v in M.values()]
    x0, x1 = min(p[0] for p in pts) - 8, max(p[0] for p in pts) + 8
    y0, y1 = min(p[1] for p in pts) - 12, max(p[1] for p in pts) + 6
    s.live(f'move {x0} {y0}', 'down', 'sleep 0.2', f'move {(x0 + x1) // 2} {(y0 + y1) // 2}', 'sleep 0.2', f'move {x1} {y1}',
           'sleep 0.2', 'up', 'sleep 0.8')
    return [x0, y0, x1, y1]


def act_store(s, P, meta):
    box = caravan_rect(s, P)
    s.mark()
    s.live(f'move {STORE_XY[0]} {STORE_XY[1]}', 'sleep 0.3', f'rclick {STORE_XY[0]} {STORE_XY[1]}', 'sleep 0.3')
    meta['notes'].append({'storeOrder': {'box': box, 'frame': s.mem.frame(), 'log': [l for l in s.since().splitlines()
                                                                                     if 'NAME' in l or 'Actual' in l]}})
    if 'Small Store' not in s.since():
        raise RuntimeError('правый щелчок не по складу')


def to_camp(s, P, meta):
    """Лагерь (клавиша L) рядом с отрядом, рамка, правый щелчок по лагерю; ждать, пока войдут все."""
    M = {i: v for i, v in L.men_of(s.mem, P, (28, 30)).items() if not v['building']}
    n = len(M)
    vx, vy = view_xy(s.mem)
    cx = min(6 * v['x'] - vx for v in M.values()) - 40
    cy = max(2 * v['y'] - vy + 30 for v in M.values()) + 30
    before = {i for i, b in blds(s.mem, P).items() if b['name'] == 'Caravan Camp'}
    s.live('key l', 'sleep 1', f'move {cx} {cy}', 'sleep 0.8', f'click {cx} {cy}', 'sleep 1.5')
    new = [i for i, b in blds(s.mem, P).items() if b['name'] == 'Caravan Camp' and i not in before]
    if not new:
        raise RuntimeError(f'лагерь не поставлен у ({cx}, {cy})')
    camp = new[0]
    caravan_rect(s, P, M)
    for dx, dy in ((0, 0), (-2, -4), (2, -6), (0, -10), (-4, -2)):
        s.mark()
        s.live(f'move {cx + dx} {cy + dy}', 'sleep 0.3', f'rclick {cx + dx} {cy + dy}', 'sleep 0.5')
        if 'Caravan Camp' in s.since():
            break
    t0 = time.time()
    while time.time() - t0 < 60:
        b = blds(s.mem, P).get(camp)
        if b and b['inside'] >= n:
            break
        time.sleep(0.5)
    b = blds(s.mem, P).get(camp)
    meta['notes'].append({'camp': camp, 'at': [cx, cy], 'inside': b and b['inside'], 'of': n})
    return camp


def run_realm(s, P, days, path, meta, watch, cmd=None):
    tr = Tracer(s, P, 'd', watch)
    time.sleep(0.3)
    if cmd:
        cmd()
    d0 = s.mem.day()
    s.unpause()
    last, stall = s.mem.day(), 0
    while s.mem.day() < d0 + days:
        stop_check()
        time.sleep(0.5)
        d = s.mem.day()
        if d == last:
            stall += 1
            if stall >= 3:
                s.live('click 277 13', f'move {REALM_PARK[0]} {REALM_PARK[1]}')
                meta['notes'].append(f'пауза на сутках {d} — пущено снова')
                stall = 0
        else:
            stall = 0
        last = d
    d1 = s.pause()
    time.sleep(0.5)
    n = tr.stop(path)
    return {'from': d0, 'to': d1, 'rows': n}


IDLE_FRAMES = 2600   # 4.0: кадров провинции без приказов (≈ 3,6 мин при 83 мс)


def idle(name='idle'):
    """4.0 (вопрос человека «рабы ходят к ламам»): Load nostore/01-prov.tsg (Realm, склады снесены, гружёные ламы в палатке,
    стройка лесопилки 629 с 8 рабами) → вход в провинцию 25 → вид 2 → IDLE_FRAMES кадров без единого приказа; по кадрам —
    рабы, ламы, погонщик (здание, груз, место, режим, работа), стройка 629, resTotal."""
    base = WORK / 'nostore' / '01-prov.tsg'
    out = WORK / name
    shutil.rmtree(out, ignore_errors=True)
    out.mkdir(parents=True)
    tmp = WORK / '_in' / name / 'save'
    shutil.rmtree(tmp.parent, ignore_errors=True)
    tmp.mkdir(parents=True)
    shutil.copyfile(base, tmp / 'save00.tsg')
    shutil.copyfile(base, out / '00-prov.tsg')
    s = Session(f'x25-{name}', saves=tmp)
    meta = {'id': name, 'home': HOME, 'watch': [HUT, *STORES], 'base': 'nostore/01-prov.tsg', 'phases': [], 'notes': []}
    try:
        s.load(0)
        P = provs(s.mem)[HOME]
        meta['loadRng'] = rng(s.mem)
        s.pause()
        rec = {'kind': 'prov', 'save': '00-prov.tsg', 'day': s.mem.day(), 'loadDay': None}
        tr = Tracer(s, P, 'f', meta['watch'], castes=(25, 28, 30))
        s.to_province()
        rec['day'] = s.mem.day()
        s.view2()
        rec['enterFrame'] = s.mem.frame()
        t0 = time.time()
        while s.mem.frame() < IDLE_FRAMES and time.time() - t0 < 600:
            stop_check()
            time.sleep(2)
        rec['lastFrame'] = s.mem.frame()
        s.shot('idle-end', park=(400, 560))
        rec['rows'] = tr.stop(out / '01-prov.jsonl')
        meta['phases'].append(rec)
        log(name, rec)
        shutil.copyfile(s.dir / 'game.log', out / 'game.log')
    finally:
        (out / 'meta.json').write_text(json.dumps(meta, ensure_ascii=False, indent=1, default=str))
        s.quit()


PRODUCER = 462                  # Hut провинции 25 (производит дерево) — POS['hut'] вида 2
ORDER_WAIT = 40                 # с: после приказа — ламы входят, сдают, выходят к погонщику


def order_to(s, P, meta, target, xy, tag):
    """Рамка вокруг отряда (ламы и погонщик на карте), правый щелчок по постройке target (проверка — имя в журнале)."""
    name = blds(s.mem, P)[target]['name']
    box = caravan_rect(s, P)
    for dx, dy in ((0, 0), (4, 4), (-4, 4), (0, 8), (6, -4)):
        x, y = xy[0] + dx, xy[1] + dy
        s.mark()
        s.live(f'move {x} {y}', 'sleep 0.3', f'rclick {x} {y}', 'sleep 0.3')
        if name in s.since():
            meta['notes'].append({tag: {'box': box, 'at': [x, y], 'frame': s.mem.frame(), 'target': target, 'name': name,
                                        'log': [l for l in s.since().splitlines() if 'NAME' in l or 'Actual' in l]}})
            return
    raise RuntimeError(f'правый щелчок не по {name}')


def orders(name='orders'):
    """4.0, вторая запись: Load nostore/01-prov.tsg → вход → вид 2 → отряд правым щелчком в стройку 629 (ветка «стройка»
    vslot52: дерево/камень — сколько недостаёт) → ORDER_WAIT с → отряд в Hut 462 (производит дерево — сдаёт дерево) →
    ORDER_WAIT с. По кадрам — ламы, погонщик, рабы стройки, постройки 629 и 462."""
    base = WORK / 'nostore' / '01-prov.tsg'
    out = WORK / name
    shutil.rmtree(out, ignore_errors=True)
    out.mkdir(parents=True)
    tmp = WORK / '_in' / name / 'save'
    shutil.rmtree(tmp.parent, ignore_errors=True)
    tmp.mkdir(parents=True)
    shutil.copyfile(base, tmp / 'save00.tsg')
    shutil.copyfile(base, out / '00-prov.tsg')
    s = Session(f'x25-{name}', saves=tmp)
    meta = {'id': name, 'home': HOME, 'watch': [HUT, PRODUCER, *STORES], 'base': 'nostore/01-prov.tsg', 'phases': [], 'notes': []}
    tr = None
    try:
        s.load(0)
        P = provs(s.mem)[HOME]
        s.pause()
        rec = {'kind': 'prov', 'save': '00-prov.tsg'}
        tr = Tracer(s, P, 'f', meta['watch'], castes=(25, 28, 30))
        s.to_province()
        rec['day'] = s.mem.day()
        s.view2()
        rec['enterFrame'] = s.mem.frame()
        time.sleep(4)
        order_to(s, P, meta, HUT, POS['newhut'], 'hutOrder')
        time.sleep(ORDER_WAIT)
        stop_check()
        order_to(s, P, meta, PRODUCER, POS['hut'], 'producerOrder')
        time.sleep(ORDER_WAIT)
        rec['lastFrame'] = s.mem.frame()
        s.shot('orders-end', park=(400, 560))
    finally:
        if tr:
            rec['rows'] = tr.stop(out / '01-prov.jsonl')
            meta['phases'].append(rec)
            log(name, rec)
        shutil.copyfile(s.dir / 'game.log', out / 'game.log')
        (out / 'meta.json').write_text(json.dumps(meta, ensure_ascii=False, indent=1, default=str))
        s.quit()


def storecamp(name='storecamp'):
    """Звено «г» при складах: Load store/01-prov.tsg → вход → лагерь, отряд в лагерь → Realm: склад нового отряда."""
    base = WORK / 'store' / '01-prov.tsg'
    out = WORK / name
    shutil.rmtree(out, ignore_errors=True)
    out.mkdir(parents=True)
    tmp = WORK / '_in' / name / 'save'
    shutil.rmtree(tmp.parent, ignore_errors=True)
    tmp.mkdir(parents=True)
    shutil.copyfile(base, tmp / 'save00.tsg')
    shutil.copyfile(base, out / '00-prov.tsg')
    s = Session(f'x25-{name}', saves=tmp)
    meta = {'id': name, 'home': HOME, 'base': 'store/01-prov.tsg', 'phases': [], 'notes': []}
    try:
        s.load(0)
        P = provs(s.mem)[HOME]
        s.pause()
        rec = {'kind': 'prov', 'save': '00-prov.tsg'}
        s.to_province()
        rec['day'] = s.mem.day()
        s.view2()
        time.sleep(4)
        rec['menBefore'] = {i: {k: v[k] for k in ('caste', 'cargo', 'building', 'leader')} for i, v in L.men_of(s.mem, P, (28, 30)).items()}
        rec['camp'] = to_camp(s, P, meta)
        s.to_realm()
        s.pause()
        rec['unitsAfter'] = units(s.mem)
        meta['phases'].append(rec)
        log(name, rec)
        shutil.copyfile(s.dir / 'game.log', out / 'game.log')
    finally:
        (out / 'meta.json').write_text(json.dumps(meta, ensure_ascii=False, indent=1, default=str))
        s.quit()


def scenario(name):
    base, act = {'store': (BASE / 'e0.tsg', act_store), 'nostore': (BASE / 'e0-nostore.tsg', None)}[name]
    out = WORK / name
    shutil.rmtree(out, ignore_errors=True)
    out.mkdir(parents=True)
    tmp = WORK / '_in' / name / 'save'
    shutil.rmtree(tmp.parent, ignore_errors=True)
    tmp.mkdir(parents=True)
    shutil.copyfile(base, tmp / 'save00.tsg')
    shutil.copyfile(base, out / '00-realm.tsg')
    s = Session(f'x25-{name}', saves=tmp)
    meta = {'id': name, 'home': HOME, 'watch': [HUT, *STORES], 'base': base.name, 'phases': [], 'notes': []}
    try:
        s.load(0)
        P = provs(s.mem)[HOME]
        meta['loadRng'] = rng(s.mem)
        s.pause()
        # фаза 0: приказ «войти» и сутки Realm
        rec = {'kind': 'realm', 'save': '00-realm.tsg', 'day': s.mem.day(),
               'cmds': [{'type': 'unitTent', 'tribe': 0, 'unit': 0, 'province': HOME}]}
        rec.update(run_realm(s, P, DAYS, out / '00-realm.jsonl', meta, meta['watch'],
                             cmd=lambda: realm_unit_cmd(s, HOME, 0, HOME, 'enter')))
        meta['phases'].append(rec)
        log(name, 0, rec)
        # фаза 1: провинция
        sv = s.save(1)
        shutil.copyfile(sv, out / '01-prov.tsg')
        s.pause()
        rec = {'kind': 'prov', 'save': '01-prov.tsg', 'day': s.mem.day()}
        tr = Tracer(s, P, 'f', meta['watch'])
        s.to_province()
        s.view2()
        rec['enterFrame'] = s.mem.frame()
        time.sleep(6)
        if act:
            act(s, P, meta)
            time.sleep(30)
        rec['lastFrame'] = s.mem.frame()
        s.shot('01-prov', park=(400, 560))
        rec['rows'] = tr.stop(out / '01-prov.jsonl')
        # звено (г): лагерь и выход
        try:
            camp = to_camp(s, P, meta)
            s.shot('01-camp', park=(400, 560))
            rec['camp'] = camp
        except RuntimeError as e:
            meta['notes'].append(f'лагерь: {e}')
        s.to_realm()
        s.pause()
        rec['unitsAfter'] = units(s.mem)
        meta['phases'].append(rec)
        log(name, 1, rec)
        sv = s.save(1)
        shutil.copyfile(sv, out / 'end.tsg')
        shutil.copyfile(s.dir / 'game.log', out / 'game.log')
    finally:
        (out / 'meta.json').write_text(json.dumps(meta, ensure_ascii=False, indent=1, default=str))
        s.quit()


def manifest():
    lines = []
    for p in sorted(WORK.rglob('*')):
        if p.is_file() and not any(x.startswith('_') for x in p.relative_to(WORK).parts):
            lines.append(f'{sha(p)}  work/48-feedback-10/{p.relative_to(WORK)}')
    MANIFEST.write_text('\n'.join(lines) + '\n')
    log(f'{len(lines)} файлов → {MANIFEST}')


if __name__ == '__main__':
    cmd = sys.argv[1]
    if cmd == 'setup':
        setup()
    elif cmd == 'idle':
        idle()
    elif cmd == 'orders':
        orders()
    elif cmd == 'storecamp':
        storecamp()
    elif cmd == 'run':
        for n in sys.argv[2:]:
            scenario(n)
    elif cmd == 'manifest':
        manifest()
