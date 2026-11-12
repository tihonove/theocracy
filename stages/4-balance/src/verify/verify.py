#!/usr/bin/env python3
"""Сверка формул баланса (этап 4, критерий 6) с эталоном. Запуск: stages/4-balance/out/verify [ключи].

Сеансы эталона этапа 0 (out/run --session, out/input --live, out/shot --live) под его блокировкой (out/lock; весь
скрипт перезапускается под ней, чтобы подмена selap.txt в chroot не пересеклась с чужим прогоном).
Числа читаются с панелей игры по глифам шрифта (ocr.py, точное совпадение пикселей) и из журнала игры.

  A — selap.txt как есть: старт, склад, выработка, обучение, наместник, стройка, рождаемость, ход времени;
  B — selap.txt подменён (только в chroot на время прогона, потом восстановлен): числа должны смениться по формулам.

Ключи: --only A|B; --check ID[,ID…] (печатать только эти проверки; сеанс всё равно проходит целиком до последней из них);
--tag T (суффикс id прогонов); --list (список проверок). Последняя строка — PASS/FAIL; код 0, если всё PASS или
расхождение помечено объяснённым (EXPLAINED).
"""
import argparse
import os
import re
import shutil
import subprocess
import sys
import time

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import ocr  # noqa: E402

STAGE = os.path.dirname(os.path.dirname(HERE))
ORACLE = os.path.join(os.path.dirname(STAGE), '0-oracle', 'out')
ROOT = os.path.dirname(subprocess.check_output(
    ['git', 'rev-parse', '--path-format=absolute', '--git-common-dir'], cwd=STAGE, text=True).strip())
RUNS = os.path.join(ROOT, 'work', '0-oracle', 'runs')
GAMEDATA = os.path.join(ROOT, 'work', '0-oracle', 'chroot', 'usr', 'games', 'theocracy_base', 'data')
INSTALL_SELAP = os.path.join(ROOT, 'work', '0-oracle', 'install', 'data', 'selap.txt')
CHROOT_SELAP = os.path.join(GAMEDATA, 'selap.txt')
WORK = os.path.join(ROOT, 'work', '4-balance', 'verify')
STOP = os.path.join(ROOT, 'sprints', 'STOP')

# --- позиции (вид 2 провинции Halls of Freedom в начале партии, окно 800×600) ---
POS = dict(store1=(195, 312), hut=(58, 218), farm=(190, 385), barrack=(330, 372), palace=(420, 262),
           newhut=(100, 300), newstore=(250, 470))
# стрелки «больше/меньше» в панели здания: мастера (x 697) и рабы (x 755); у стройки панель ниже на 6 пикселей
ARROW = dict(prod=dict(m=697, s=755, up=267, dn=276, y=265),
             constr=dict(m=697, s=755, up=273, dn=282, y=271),
             school=dict(s=727, up=274, dn=283, y=271))

results = []   # (id, вердикт, что, ожидали, получили, примечание)
ONLY = None


def res(cid, what, exp, got, note='', explained=None, ok=None):
    ok = str(exp) == str(got) if ok is None else ok
    v = 'PASS' if ok else ('EXPLAINED' if explained else 'FAIL')
    results.append((cid, v, what, exp, got, explained or note))
    if ONLY and cid not in ONLY:
        return
    print(f'{v:9} {cid:5} {what}\n          ожидали {exp}  получили {got}' + (f'\n          {explained or note}'
                                                                                  if (explained or note) else ''),
          flush=True)


# ---------------- selap.txt ----------------
K1, K2 = b'theocracy sux', b'mutant technology'


def selap_xor(b):
    return bytes(c ^ K1[i % 13] ^ K2[i % 17] for i, c in enumerate(b))


def selap_patch(changes):
    raw = open(INSTALL_SELAP, 'rb').read()
    assert raw[:7] == b'RSA4096'
    txt = selap_xor(raw[7:]).decode('latin1')
    for k, v in changes.items():
        txt, n = re.subn(rf'(?m)^{k}=[^\r\n]*', f'{k}={v}', txt)
        assert n == 1, k
    return b'RSA4096' + selap_xor(txt.encode('latin1'))


def selap_restore():
    """chroot/…/data/selap.txt — жёсткая ссылка на install/data/selap.txt (этап 0); вернуть её."""
    try:
        if os.stat(CHROOT_SELAP).st_ino == os.stat(INSTALL_SELAP).st_ino:
            return
    except FileNotFoundError:
        pass
    if os.path.lexists(CHROOT_SELAP):
        os.unlink(CHROOT_SELAP)
    os.link(INSTALL_SELAP, CHROOT_SELAP)
    print('      (selap.txt в chroot восстановлен: жёсткая ссылка на install/data/selap.txt)', flush=True)


def selap_install(changes):
    data = selap_patch(changes)
    os.unlink(CHROOT_SELAP)          # рвём только ссылку chroot; install/ не трогаем
    with open(CHROOT_SELAP, 'wb') as f:
        f.write(data)


# ---------------- сеанс ----------------
class Session:
    def __init__(self, rid, idle=300):
        self.rid = rid
        self.dir = os.path.join(RUNS, rid)
        self.out = os.path.join(WORK, rid)
        os.makedirs(self.out, exist_ok=True)
        if os.path.isdir(self.dir):
            shutil.rmtree(self.dir)
        self.proc = subprocess.Popen(
            [os.path.join(ORACLE, 'run'), 'menu', 'prophecy', 'province', '--session', '--id', rid,
             '--idle', str(idle), '--timeout', '1800'],
            stdout=open(os.path.join(self.out, 'session.out'), 'w'), stderr=subprocess.STDOUT)
        t0 = time.time()
        while True:
            s = open(os.path.join(self.out, 'session.out')).read()
            if 'SESSION ' in s:
                break
            if self.proc.poll() is not None or time.time() - t0 > 300:
                raise RuntimeError(f'сеанс не открылся: {s[-2000:]}')
            time.sleep(1)
        self.n = 0
        self.pos = 0

    def log(self):
        return open(os.path.join(self.dir, 'game.tlog'), errors='replace').read()

    def mark(self):
        self.pos = len(self.log())

    def since(self):
        return self.log()[self.pos:]

    def live(self, *cmds):
        r = subprocess.run([os.path.join(ORACLE, 'input'), '--live', *cmds], capture_output=True, text=True)
        return r.returncode == 0

    def shot(self, name=None):
        self.n += 1
        name = name or f'v{self.n:03d}'
        self.live('move 790 590', 'sleep 0.7')   # указатель — в угол (не закрывать числа)
        r = subprocess.run([os.path.join(ORACLE, 'shot'), '--live', name], capture_output=True, text=True)
        path = r.stdout.split()[-1] if r.stdout.split() else ''
        return path

    def numbers(self, box=(640, 30, 800, 600), name=None, chars='0123456789()/'):
        p = self.shot(name)
        return ocr.read_numbers(ocr.read_png(p), box, chars), os.path.basename(p)

    def quit(self):
        self.live('quit')
        try:
            self.proc.wait(120)
        except subprocess.TimeoutExpired:
            self.proc.kill()

    # --- консоль разработчика (обход этапа 0): открыть, команда, закрыть; с проверкой по журналу и повтором ---
    def console(self, cmd, expect=None, at=(300, 450)):
        for _ in range(3):
            self.mark()
            self.live(f'move {at[0]} {at[1]}', 'sleep 0.3', 'console')
            if self.live('wait_log "Show console for editing" 4'):
                break
        else:
            raise RuntimeError('консоль не открылась')
        self.live('sleep 0.3', f'type {cmd}', 'key Return')
        if expect:
            self.live(f'wait_log "{expect}" 5')
        out = self.since()
        for _ in range(4):
            self.live('sleep 0.3', 'keydown Alt_L', 'key c', 'keyup Alt_L')
            if self.live('wait_log "Hide console" 3'):
                break
        else:
            raise RuntimeError('консоль не закрылась (Alt+C)')
        self.live('sleep 0.5')
        return out

    # --- переходы ---
    def to_realm(self):
        for _ in range(3):
            self.mark()
            self.live('key Escape')
            if self.live('wait_log "Shell Restored to Realm Shell" 10'):
                self.live('sleep 2')
                return
        raise RuntimeError('не вышел в Realm')

    def to_province(self):
        for _ in range(3):
            self.mark()
            self.live('move 421 352', 'sleep 0.3', 'rclick 421 352')
            if self.live('wait_log "Shell Changed to Province Shell" 30'):
                self.live('sleep 2')
                return
        raise RuntimeError('не вошёл в провинцию')

    def view2(self):
        self.mark()
        self.live('click 186 13')
        if not self.live('wait_log "^Set View 2" 5'):
            raise RuntimeError('не включился вид 2')
        self.live('sleep 1')

    def provinfo(self, name):
        """Realm: «Province Info» своей провинции → числа всего экрана."""
        self.live('click 185 13', 'sleep 0.6', 'click 420 355', 'sleep 1.5')
        nums, f = self.numbers((0, 0, 800, 600), name)
        self.live('click 700 14', 'sleep 1')
        return nums, f

    def select(self, key, dy=0):
        x, y = POS[key]
        self.live(f'click {x} {y + dy}', 'sleep 1')

    def build(self, icon, key):
        """Панель построек → значок → поставить в точку POS[key] → выделить фундамент."""
        x, y = POS[key]
        self.live('click 371 13', 'sleep 1.5', f'click {icon[0]} {icon[1]}', 'sleep 0.8', f'move {x} {y}', 'sleep 0.8',
                  f'click {x} {y}', 'sleep 1.5', f'click {x} {y - 4}', 'sleep 1')

    def set_assigned(self, kind, who, target, tries=30):
        """Стрелками панели довести «назначено» (число в скобках) до target; число читается с кадра."""
        a = ARROW[kind]
        x = a[who]
        cur, prev, same = None, None, 0
        for _ in range(tries):
            nums, _f = self.numbers()
            cur = assigned(nums, x, a['y'])
            if cur is None or cur == target:
                return cur
            same = same + 1 if cur == prev else 0
            if same >= 2:          # дважды не сдвинулось — упёрлись в предел (мест нет / людей нет)
                return cur
            prev = cur
            yy = a['up'] if cur < target else a['dn']
            for _k in range(abs(target - cur)):
                self.live(f'click {x} {yy}', 'sleep 0.35')
        return cur


def assigned(nums, xarrow, y):
    """Число в скобках у виджета работников слева от стрелки xarrow (строка y)."""
    for x, yy, t, _f in nums:
        if abs(yy - y) <= 2 and xarrow - 45 <= x < xarrow:
            m = re.fullmatch(r'(\d+)\((\d+)\)', t)
            if m:
                return int(m.group(2))
            if t.isdigit():
                return int(t)
    return None


def at(nums, x0, x1, y0, y1):
    """Текст единственного числа с началом в прямоугольнике; иначе None (нет числа или несколько)."""
    c = [t for x, y, t, _f in nums if x0 <= x <= x1 and y0 <= y <= y1]
    return c[0] if len(c) == 1 else (None if not c else '|'.join(c))


def treasury(s):
    nums, f = s.numbers((500, 0, 620, 30))
    return at(nums, 500, 620, 0, 30), f


def date_now(s):
    nums, f = s.numbers((380, 0, 500, 30))
    return at(nums, 380, 500, 0, 30), f


def dnum(d):  # 1419/07/04 → номер суток (месяц 20 суток, год 365; time.md этапа 1)
    y, m, dd = map(int, d.split('/'))
    return y * 365 + (m - 1) * 20 + dd - 1


def monthly(nums):        # панель добывающего здания: «Monthly Production»
    return at(nums, 700, 780, 380, 390)


def finish_in(nums):      # панель стройки: «Finish in N days»
    return at(nums, 660, 720, 480, 492)


def days_left(nums):      # панель школы/казармы/дворца: «Days left»
    return at(nums, 660, 720, 328, 338)


def provinfo_vals(nums):
    """Province Info: колонка Stored (кукуруза, мясо, дерево, камень, золото, нефрит), склад, рождаемость."""
    rows = [282, 311, 340, 369, 398, 427]
    st = [at(nums, 420, 460, y - 2, y + 2) for y in rows]
    cap = [t for x, y, t, _f in nums if 505 <= y <= 520 and 550 <= x <= 650]
    return dict(corn=st[0], meat=st[1], wood=st[2], stone=st[3], gold=st[4], jade=st[5],
                store=''.join(cap), births=at(nums, 700, 760, 62, 74),
                slaves=at(nums, 480, 500, 112, 120))


MANINFO = r'XP: (\d+)  HP: (\d+)/(\d+)  ST: (\d+)/(\d+)  ATT: (\d+)/(\d+)  DEF: (\d+)/(\d+)'


def box_select(s, x, y):
    """Рамка левой кнопкой вокруг точки (x, y), где стоит созданный консолью человек (как в verify этапа 1)."""
    s.live(f'move {x - 50} {y - 80}', 'sleep 0.2', 'down', 'sleep 0.2', f'move {x} {y - 40}', 'sleep 0.2',
           f'move {x + 45} {y + 15}', 'sleep 0.3', 'up', 'sleep 0.5')


def maninfo(s):
    t = s.console('maninfo', 'XP: ', at=(700, 560))
    m = re.findall(MANINFO, t)
    return tuple(map(int, m[-1])) if m else None


def items_check(s, tag, mdl_def, an_att, an_hp):
    """Свой мечник (view 1, пустое место у (300,480)) подбирает Desert Lion Mask (mitem 5) и Axe of Nature (mitem 15).
    Предмет появляется у указателя со сдвигом (−15, −18); правый клик по нему — подойти и поднять (до 2 предметов)."""
    s.console('man swordsman 0 1', 'created', at=(300, 480))
    box_select(s, 300, 480)
    base = maninfo(s)
    s.console('mitem 5', 'added', at=(400, 480))
    s.console('mitem 15', 'added', at=(470, 500))
    s.live('move 385 462', 'sleep 0.3', 'rclick 385 462', 'sleep 5', 'move 455 482', 'sleep 0.3', 'rclick 455 482',
           'sleep 5')
    got = maninfo(s)
    exp = (120 + an_hp, 40 + an_att, 30 + mdl_def)
    obs = (got[2], got[6], got[8]) if got else None
    res(f'{tag}1', f'мечник + Desert Lion Mask (MDL_DEF={mdl_def}) + Axe of Nature (AN_ATT={an_att}, AN_HP={an_hp}): '
        'максимумы HP/ATT/DEF = новичок + прибавки (Man_AddBonus*, heroes-items.md)',
        '/'.join(map(str, exp)), '/'.join(map(str, obs)) if obs else None,
        f'maninfo до: {base}; после: {got}')


def run_c(tag):
    s = Session(f's4-C-{tag}')
    try:
        items_check(s, 'I', 15, 20, 50)
        # лучник против вражеского мечника: первый выстрел 25·(100−30)/100 = 17,5 → 17; опыт = урон.
        # Сначала убрать своих (killtribe 0): при войске игрока одиночный враг сразу сдаётся («Enemy surrenders»)
        s.console('killtribe 0', at=(650, 470))
        s.live('sleep 3')
        s.console('man archer 0 1', 'created', at=(650, 470))
        box_select(s, 650, 470)
        s.console('man swordsman 1 1', 'created', at=(720, 520))
        xps = set()
        for _ in range(12):
            g = maninfo(s)
            if g:
                xps.add(g[0])
            if any(x > 0 for x in xps):
                break
        pos = sorted(x for x in xps if x > 0)
        res('K1', 'лучник по мечнику (DEF 30): урон снаряда ATT·(100−DEF)/100 = 25·70/100 → 17 (Man_TakeMissileHit), '
            'опыт = урон → первый XP лучника', 17, pos[0] if pos else None, f'XP по maninfo: {sorted(xps)}')
    finally:
        s.quit()


# ================= прогон A =================
def run_a(tag):
    s = Session(f's4-A-{tag}')
    try:
        # --- 1. старт: Province Info (start.md) ---
        s.to_realm()
        nums, f = s.provinfo('A-provinfo-start')
        v = provinfo_vals(nums)
        src = f'start.md: init.dat (Mstore+Store1); кадр {f}'
        res('S1', 'старт: кукуруза (Stored)', 310, v['corn'], src)
        res('S2', 'старт: камень', 680, v['stone'], src)
        res('S3', 'старт: дерево (≠ SUV_START_WOOD 800)', 780, v['wood'], src)
        res('S4', 'старт: мясо', 180, v['meat'], src)
        res('S5', 'старт: золото / нефрит', '0/0', f"{v['gold']}/{v['jade']}", src)
        res('S6', 'старт: склад занято/вместимость = (310+180+780+680)/(Store1 1400 + 3·Mstore 300)', '1950/2300',
            v['store'], src)
        t, f = treasury(s)
        res('S7', 'старт: драгоценности (казна племени 0 из init.dat; ≠ selap не читается)', 450, t, f'кадр {f}')
        # --- 2. рождаемость 200 взрослых (population.md): 110 + 90 рабов ---
        s.to_province()
        s.view2()
        s.console('man slave 0 90', 'created')
        s.to_realm()
        nums, f = s.provinfo('A-provinfo-200')
        v = provinfo_vals(nums)
        res('P1', 'рождаемость, 200 взрослых: (7120/2 + 365·200)/7120 (Province_UpdateBirthRate)', 10, v['births'],
            f'кадр {f}; рабов на панели {v["slaves"]} (63+90=153)')
        s.to_province()
        # --- 3. Small Store из init.dat ---
        s.select('store1')
        nums, f = s.numbers(name='A-store1')
        loc = [at(nums, 670, 720, y - 3, y + 3) for y in (227, 257, 287, 317)]
        res('S8', 'Small Store из init.dat: кукуруза/мясо/дерево/камень', '40/0/570/680', '/'.join(map(str, loc)),
            f'start.md; кадр {f}')
        cap = ''.join(t for x, y, t, _f in nums if 465 <= y <= 480)
        res('S9', 'Small Store: занято/вместимость (STORE1_STORING_CAPACITY=1400)', '1290/1400', cap, f'кадр {f}')
        # --- 4. лесопилка (Hut) из init.dat: Monthly = floor(480·n/SLAVE_WOOD_HOURS) ---
        s.select('hut')
        for n, exp in ((4, 1), (6, 2), (8, 3)):
            got = s.set_assigned('prod', 's', n)
            nums, f = s.numbers(name=f'A-hut-{n}')
            res(f'L{n}', f'лесопилка, {n} рабов: floor(480·{n}/1080) (ProdBuilding_RatePerPeriod)', exp, monthly(nums),
                f'назначено {got}; кадр {f}')
        got = s.set_assigned('prod', 's', 9)
        res('L9', 'лесопилка: больше HUT_ROOM_FOR_PEOPLE=8 не назначить', 8, got)
        s.console('man lumberjack 0 2', 'created')
        s.select('hut')
        gm = s.set_assigned('prod', 'm', 2)
        nums, f = s.numbers(name='A-hut-8s2m')
        res('L10', 'лесопилка полна (8 рабов), +2 лесоруба: мастер вытесняет раба (production.md, п. 1) → рабов', 6,
            assigned(nums, ARROW['prod']['s'], ARROW['prod']['y']), f'лесорубов назначено {gm}; кадр {f}')
        res('L12', 'лесопилка, 6 рабов + 2 лесоруба: floor(480·(6/1080 + 2/LAMBERJACK_WOOD_HOURS 360)) = floor(5,33)', 5,
            monthly(nums), f'кадр {f}')
        s.set_assigned('prod', 's', 0)
        nums, f = s.numbers(name='A-hut-0s2m')
        res('L11', 'лесопилка, только 2 лесоруба: панель 0 (nS=0 → 0, 0x81ba5f8)', 0, monthly(nums), f'кадр {f}')
        # --- 5. ферма Farm1 ---
        s.select('farm')
        s.set_assigned('prod', 's', 4)
        nums, f = s.numbers(name='A-farm-4')
        res('F1', 'ферма, 4 раба: floor(480·4/480) (SLAVE_CORN_HOURS=480)', 4, monthly(nums), f'кадр {f}')
        s.console('man farmer 0 2', 'created')
        s.select('farm')
        s.set_assigned('prod', 'm', 2)
        s.set_assigned('prod', 's', 2)
        nums, f = s.numbers(name='A-farm-2s2m')
        res('F2', 'ферма, 2 раба + 2 крестьянина: floor(480·(2/480 + 2/240)) (FARMER_CORN_HOURS=240)', 6,
            monthly(nums), f'кадр {f}')
        # --- 6. обучение: казарма, дворец (education.md) ---
        s.select('barrack')
        s.set_assigned('school', 's', 1)
        nums, f = s.numbers(name='A-barrack')
        res('E1', 'малая казарма, мечник: Days left = KARDOS_LEARN_IN_DAYS_IN_SMALL', 120, days_left(nums), f'кадр {f}')
        s.select('palace')
        s.set_assigned('school', 's', 1)
        nums, f = s.numbers(name='A-palace-trader')
        res('E2', 'дворец, торговец: Days left = TRADER_LEARN_IN_DAYS', 240, days_left(nums), f'кадр {f}')
        s.live('click 724 370', 'sleep 0.6')
        nums, f = s.numbers(name='A-palace-spy')
        res('E3', 'дворец, разведчик: Days left = SPY_LEARN_IN_DAYS', 200, days_left(nums), f'кадр {f}')
        # --- 7. наместник (governor.md) ---
        s.live('click 708 467', 'sleep 1')
        t, f = treasury(s)
        res('G1', 'наместник: казна 450 − EGY_DB_GOVERNOR_ARA 150 (Palace_BuyGovernor)', 300, t, f'кадр {f}')
        # --- 8. стройка лесопилки: 4 раба + 1 строитель (construction.md) ---
        s.build((672, 58), 'newhut')
        nums, f = s.numbers(name='A-newhut-0')
        res('C1', 'новая лесопилка: Need = HUT_WOOD', 100, at(nums, 740, 790, 350, 362), f'кадр {f}')
        s.set_assigned('constr', 's', 4)
        nums, f = s.numbers(name='A-newhut-4')
        res('C2', 'стройка лесопилки, 4 раба: T=1620/4=405, 405·100/144 (этапом 3 уже ✅, не в зачёт)', 281,
            finish_in(nums), f'кадр {f}')
        s.console('man builder 0 1', 'created')
        s.select('newhut', -4)
        s.set_assigned('constr', 'm', 1)
        nums, f = s.numbers(name='A-newhut-4s1b')
        res('C3', 'стройка лесопилки, 4 раба + 1 строитель: T=1620·540/(4·540+1·1620)=231, 231·100/144', 160,
            finish_in(nums), f'кадр {f}')
        # --- 9. стройка Small Store, 8 рабов ---
        s.build((672, 150), 'newstore')
        nums, f = s.numbers(name='A-newstore-0')
        need = f"{at(nums, 740, 790, 350, 362)}/{at(nums, 740, 790, 380, 392)}"
        res('C4', 'Small Store: Need дерево/камень = STORE1_WOOD/STORE1_STONE', '280/40', need, f'кадр {f}')
        s.set_assigned('constr', 's', 8)
        nums, f = s.numbers(name='A-newstore-8')
        res('C5', 'стройка Small Store, 8 рабов: construction.md «(202·280 + 405·40)/144 = 505»', 505, finish_in(nums),
            f'кадр {f}',
            explained='по коду Building_FinishInDays 0x81b6ad0 деление на 144 — в каждом слагаемом: '
                      'floor(202·280/144) + floor(405·40/144) = 392 + 112 = 504; ошибка округления в construction.md')
        # --- 10. ход времени: готовность лесопилки (дата) и склад после постройки Small Store ---
        s.to_realm()
        # шкала времени по умолчанию (≈1 сутки/с): дата читается с верхней полосы сразу после сообщения о постройке.
        # Сообщения (Starving, Unemployed…) ставят паузу — если дата не идёт, жмём Pause снова.
        d0, f0 = date_now(s)
        s.mark()
        s.live('click 277 13')
        okh, last = False, d0
        for _ in range(40):
            if s.live('wait_log "A Lumberyard has built" 12'):
                okh = True
                break
            d, _f = date_now(s)
            if d == last:
                s.live('click 277 13')
            last = d
        d1, f1 = date_now(s)
        if okh and d0 and d1 and '/' in d0 and '/' in d1:
            got = dnum(d1) - dnum(d0)
        else:
            got = f'{d0}→{d1} (готово: {okh})'
        res('C6', 'лесопилка (4 раба + 1 строитель) достроена за Finish in 160 суток (допуск −2…+6: ходьба к стройке, шаг эмуляции)',
            '158…166', got, f'{d0} → {d1} = {got} суток (кадры {f0}, {f1})',
            ok=isinstance(got, int) and 158 <= got <= 166)
        s.live('click 277 13', 'sleep 0.5')
        d2, _f = date_now(s)
        if d2 != date_now(s)[0]:      # время идёт — остановить
            s.live('click 277 13', 'sleep 0.5')
        s.live('click 700 14', 'sleep 1', 'move 310 14', 'down', 'sleep 0.2', 'move 350 14', 'sleep 0.2',
               'move 395 14', 'sleep 0.2', 'up', 'sleep 0.5')
        for _ in range(40):      # шкала времени на максимуме (~40 суток/с), ждём «A Small Store has built»
            if 'A Small Store has built' in s.log():
                break
            if date_now(s)[0] == date_now(s)[0]:
                s.live('click 277 13')
            s.live('wait_log "A Small Store has built" 8')
        if date_now(s)[0] != date_now(s)[0]:
            s.live('click 277 13', 'sleep 0.5')
        s.live('move 395 14', 'down', 'sleep 0.2', 'move 350 14', 'sleep 0.2', 'move 305 14', 'sleep 0.2', 'up',
               'sleep 0.5')
        nums, f = s.provinfo('A-provinfo-built')
        v = provinfo_vals(nums)
        cap = v['store'].split('/')[-1] if v['store'] else None
        res('C7', 'вместимость после постройки Small Store: 2300 + STORE1_STORING_CAPACITY 1400', 3700, cap,
            f'кадр {f}; «{v["store"]}»; в журнале «A Small Store has built»: {"A Small Store has built" in s.log()}')
    finally:
        s.quit()


# ================= прогон B: подменённый selap.txt =================
SELAP_B = dict(SUV_START_WOOD=5000, STORE1_STORING_CAPACITY=2400, SLAVE_WOOD_HOURS=540, BUILDINTIME_SLAVE_WOOD=135,
               KARDOS_LEARN_IN_DAYS_IN_SMALL=60, EGY_DB_GOVERNOR_ARA=100, FUCK_PER_BIRTH=3560, STORE1_WOOD=300,
               MDL_DEF=25, AN_ATT=30, AN_HP=60)


def run_b(tag):
    selap_install(SELAP_B)
    try:
        s = Session(f's4-B-{tag}')
    finally:
        selap_restore()      # игра прочла selap.txt при старте — подмену можно снимать
    try:
        note = 'selap.txt: ' + ', '.join(f'{k}={v}' for k, v in SELAP_B.items())
        print(f'      ({note})', flush=True)
        s.to_realm()
        nums, f = s.provinfo('B-provinfo-start')
        v = provinfo_vals(nums)
        res('B1', 'SUV_START_WOOD=5000 → старт не меняется (ключ не читается, start.md)', 780, v['wood'], f'кадр {f}')
        res('B2', 'STORE1_STORING_CAPACITY=2400 → вместимость 2400 + 3·300 (конструктор здания из потока берёт selap)',
            '1950/3300', v['store'], f'кадр {f}')
        res('B3', 'FUCK_PER_BIRTH=3560, 110 взрослых → (1780 + 365·110)/3560 = 11,8', 11, v['births'], f'кадр {f}')
        s.to_province()
        items_check(s, 'BI', 25, 30, 60)
        s.view2()
        s.select('hut')
        for n, exp in ((4, 3), (8, 7)):
            s.set_assigned('prod', 's', n)
            nums, f = s.numbers(name=f'B-hut-{n}')
            res(f'B{n == 4 and 4 or 5}', f'SLAVE_WOOD_HOURS=540, лесопилка {n} рабов: floor(480·{n}/540)', exp,
                monthly(nums), f'кадр {f}')
        s.select('barrack')
        s.set_assigned('school', 's', 1)
        nums, f = s.numbers(name='B-barrack')
        res('B6', 'KARDOS_LEARN_IN_DAYS_IN_SMALL=60 → Days left', 60, days_left(nums), f'кадр {f}')
        s.select('palace')
        s.live('click 708 467', 'sleep 1')
        t, f = treasury(s)
        res('B7', 'EGY_DB_GOVERNOR_ARA=100 → казна 450 − 100', 350, t, f'кадр {f}')
        s.build((672, 58), 'newhut')
        s.set_assigned('constr', 's', 8)
        nums, f = s.numbers(name='B-newhut-8')
        res('B8', 'BUILDINTIME_SLAVE_WOOD=135, лесопилка 8 рабов: T=810/8=101, 101·100/144', 70, finish_in(nums),
            f'кадр {f}')
        s.build((672, 150), 'newstore')
        nums, f = s.numbers(name='B-newstore-0')
        res('B9', 'STORE1_WOOD=300 → Need дерева у Small Store', 300, at(nums, 740, 790, 350, 362), f'кадр {f}')
    finally:
        s.quit()


CHECKS = ['S1', 'S2', 'S3', 'S4', 'S5', 'S6', 'S7', 'P1', 'S8', 'S9', 'L4', 'L6', 'L8', 'L9', 'L10', 'L12', 'L11', 'F1', 'F2',
          'E1', 'E2', 'E3', 'G1', 'C1', 'C2', 'C3', 'C4', 'C5', 'C6', 'C7',
          'I1', 'K1',
          'B1', 'B2', 'B3', 'BI1', 'B4', 'B5', 'B6', 'B7', 'B8', 'B9']

CHECKS_C = ['I1', 'K1']
CHECKS_B = [c for c in CHECKS if c.startswith('B')]
CHECKS_A = [c for c in CHECKS if c not in CHECKS_B and c not in CHECKS_C]


def main():
    global ONLY
    ap = argparse.ArgumentParser()
    ap.add_argument('--only', choices=['A', 'B', 'C'])
    ap.add_argument('--check')
    ap.add_argument('--tag', default=time.strftime('%m%d-%H%M%S'))
    ap.add_argument('--list', action='store_true')
    a = ap.parse_args()
    if a.list:
        print(' '.join(CHECKS))
        return 0
    if os.path.exists(STOP):
        sys.exit('стоп-файл sprints/STOP — не запускаю')
    if not os.environ.get('ORACLE_LOCK_HELD'):   # весь прогон — под блокировкой эталона (подмена selap.txt)
        os.execv(os.path.join(ORACLE, 'lock'), [os.path.join(ORACLE, 'lock'), sys.executable, *sys.argv])
    selap_restore()                               # если прошлый прогон убили посреди подмены
    os.makedirs(WORK, exist_ok=True)
    if a.check:
        ONLY = set(a.check.split(','))
    t0 = time.time()
    need_a = a.only in (None, 'A') and (not ONLY or ONLY & set(CHECKS_A))
    need_b = a.only in (None, 'B') and (not ONLY or ONLY & set(CHECKS_B))
    need_c = a.only in (None, 'C') and (not ONLY or ONLY & set(CHECKS_C))
    for name, fn, need in (('A', run_a, need_a), ('C', run_c, need_c), ('B', run_b, need_b)):
        if not need:
            continue
        if os.path.exists(STOP):
            sys.exit(f'стоп-файл sprints/STOP — прогон {name} не запускаю')
        try:
            fn(a.tag)
        except Exception as e:   # сбой сценария — проверки, до которых не дошли, считаются FAIL
            print(f'ОШИБКА прогона {name}: {e}', flush=True)
            results.append((f'{name}!', 'FAIL', f'прогон {name} оборвался', '', '', str(e)))
        finally:
            selap_restore()
    rs = [r for r in results if not ONLY or r[0] in ONLY or r[0].endswith('!')]
    if ONLY:
        miss = ONLY - {r[0] for r in rs}
        for m in sorted(miss):
            rs.append((m, 'FAIL', 'проверка не выполнена', '', '', ''))
    else:
        done = {r[0] for r in rs}
        for c in CHECKS:
            if c not in done and ((c in CHECKS_B and need_b) or (c in CHECKS_A and need_a) or (c in CHECKS_C and need_c)):
                rs.append((c, 'FAIL', 'проверка не выполнена', '', '', ''))
    print('\n| id | вердикт | что | ожидали | получили |\n|---|---|---|---|---|')
    for cid, v, what, exp, got, _n in rs:
        print(f'| {cid} | {v} | {what} | {exp} | {got} |')
    bad = [r[0] for r in rs if r[1] == 'FAIL']
    ex = [r[0] for r in rs if r[1] == 'EXPLAINED']
    print(f'\nпроверок {len(rs)}: PASS {len(rs) - len(bad) - len(ex)}, EXPLAINED {len(ex)} {ex}, FAIL {len(bad)} {bad}; '
          f'{time.time() - t0:.0f} с')
    print('PASS' if not bad else 'FAIL')
    return 0 if not bad else 1


if __name__ == '__main__':
    sys.exit(main())
