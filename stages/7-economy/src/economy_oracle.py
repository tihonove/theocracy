#!/usr/bin/env python3
"""Сценарии экономики против эталона (этап 7, критерий 3): сохранения «до» и «после» с оригинала.

  python3 -I stages/7-economy/src/economy_oracle.py <задача|all> [--tag T]   # эталон под блокировкой этапа 0
  python3 -I stages/7-economy/src/economy_oracle.py manifest                  # → out/manifest-scenarios.sha256
  python3 -I stages/7-economy/src/economy_oracle.py list

Два вида задач (каждая — один живой сеанс эталона `out/run --session`, блокировка на задачу):
  setup-*  — новая партия Prophecy, действия в провинции (вид 2, мышью как этап 4; консоль — обходом этапа 0), выход
             в Realm, Province Info (кадр), сохранение в слот. Цепочка: следующее «до» строится на предыдущем.
             → work/7-economy/scenarios/_setup/<имя>/<слот>.tsg (+ кадры, game.log).
  e7-*     — новый запуск, Load сохранения «до» (ГСЧ RandomServer сбрасывается в 0x2a при Load Game — как в порте),
             время Realm на шкале по умолчанию (6: 166 мс/сутки — кадр короче суток, ровно сутки за кадр), вехи:
             пауза, Province Info, сохранение. Сообщения (Starving, Unemployed…) ставят паузу — время пускается снова.
             → work/7-economy/scenarios/<id>/before.tsg, t1.tsg … (+ info-*.png, game.log, meta.json).
  open-*   — открытая провинция (впрок, «ожидает кадра экономики»): Load «до» → провинция N секунд → Realm → сохранение.

Число суток берётся из даты сохранения «после» (за кадр оригинал берёт не больше 10 суток, остаток теряется).
Подмена selap.txt — способом этапа 4 (жёсткая ссылка в chroot рвётся только на время старта игры).
Помощники сеанса — по образцу stages/4-balance/src/verify/verify.py (чужой src не импортируем; ocr.py скопирован).
"""
import argparse, hashlib, json, os, re, shutil, subprocess, sys, time
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import ocr  # noqa: E402

REPO = HERE.parents[2]
MAIN = Path.home() / 'workspace/theocracy'
ORACLE = REPO / 'stages/0-oracle/out'
WORK = MAIN / 'work/7-economy/scenarios'
SETUP = WORK / '_setup'
RUNS = MAIN / 'work/0-oracle/runs'
STOP = MAIN / 'sprints/STOP'
MANIFEST = REPO / 'stages/7-economy/out/manifest-scenarios.sha256'
INSTALL_SELAP = MAIN / 'work/0-oracle/install/data/selap.txt'
CHROOT_SELAP = MAIN / 'work/0-oracle/chroot/usr/games/theocracy_base/data/selap.txt'
GAME_SAVE = MAIN / 'work/0-oracle/chroot/usr/games/theocracy_base/save'   # сохранения игры, пока сеанс идёт

SLOT_Y = [156 + 31 * i for i in range(10)]
REALM_PARK = (760, 300)
# вид 2 провинции Halls of Freedom в начале партии (этап 4, verify.py)
POS = dict(store1=(195, 312), hut=(58, 218), farm=(190, 385), barrack=(330, 372), palace=(420, 262),
           newhut=(100, 300), newstore=(250, 470))
ARROW = dict(prod=dict(m=697, s=755, up=267, dn=276, y=265),
             constr=dict(m=697, s=755, up=273, dn=282, y=271),
             school=dict(s=727, up=274, dn=283, y=271))
ICON = dict(hut=(672, 58), store=(672, 150))
DEM, YES = (706, 545), (366, 332)   # кнопка сноса на панели постройки; «Yes» окна подтверждения (кадры разведки В3)


def log(*a):
    print(*a, flush=True)


def stop_check():
    if STOP.exists():
        txt = STOP.read_text().strip()
        if not txt or '7-economy' in txt:
            sys.exit('STOP: стоп-файл, выходим')


# ---------------- selap.txt (как этап 4) ----------------
K1, K2 = b'theocracy sux', b'mutant technology'


def selap_xor(b):
    return bytes(c ^ K1[i % 13] ^ K2[i % 17] for i, c in enumerate(b))


def selap_patch(changes):
    raw = INSTALL_SELAP.read_bytes()
    assert raw[:7] == b'RSA4096'
    txt = selap_xor(raw[7:]).decode('latin1')
    for k, v in changes.items():
        txt, n = re.subn(rf'(?m)^{k}=[^\r\n]*', f'{k}={v}', txt)
        assert n == 1, k
    return b'RSA4096' + selap_xor(txt.encode('latin1'))


def selap_restore():
    try:
        if os.stat(CHROOT_SELAP).st_ino == os.stat(INSTALL_SELAP).st_ino:
            return
    except FileNotFoundError:
        pass
    if os.path.lexists(CHROOT_SELAP):
        os.unlink(CHROOT_SELAP)
    os.link(INSTALL_SELAP, CHROOT_SELAP)
    log('      (selap.txt в chroot восстановлен: жёсткая ссылка на install/data/selap.txt)')


def selap_install(changes):
    data = selap_patch(changes)
    os.unlink(CHROOT_SELAP)
    CHROOT_SELAP.write_bytes(data)


# ---------------- даты (календарь: месяц 20 суток, год 365) ----------------
def dnum(d):
    y, m, dd = map(int, d.split('/'))
    return y * 365 + (m - 1) * 20 + dd - 1


def tsg_day(path):
    """Дата из имени позиции в заголовке .tsg (по умолчанию — дата `formatDay`)."""
    t = Path(path).read_bytes()[:64].split(b'\0')[0].decode('latin1')
    m = re.search(r'(\d{4})/(\d\d)/(\d\d)', t)
    return dnum(m.group(0)) if m else None


# ---------------- сеанс ----------------
class Session:
    def __init__(self, rid, scen=('menu',), saves=None, selap=None, idle=300):
        stop_check()
        self.rid = rid
        self.dir = RUNS / rid
        if self.dir.is_dir():
            shutil.rmtree(self.dir)
        out = WORK / '_sessions'
        out.mkdir(parents=True, exist_ok=True)
        self.outf = out / f'{rid}.out'
        cmd = [str(ORACLE / 'run'), *scen, '--session', '--id', rid, '--mute', '--idle', str(idle), '--timeout', '3000']
        if saves:
            cmd += ['--saves', str(saves)]
        if selap:
            selap_install(selap)
        try:
            self.proc = subprocess.Popen(cmd, stdout=open(self.outf, 'w'), stderr=subprocess.STDOUT)
            t0 = time.time()
            while True:
                s = self.outf.read_text()
                if 'SESSION ' in s:
                    break
                if self.proc.poll() is not None or time.time() - t0 > 300:
                    raise RuntimeError(f'сеанс не открылся: {s[-2000:]}')
                time.sleep(1)
        finally:
            if selap:
                selap_restore()   # игра прочла selap.txt при старте
        self.pos = 0
        self.n = 0

    def log(self):
        p = self.dir / 'game.tlog'
        return p.read_text(errors='replace') if p.exists() else ''

    def mark(self):
        self.pos = len(self.log())

    def since(self):
        return self.log()[self.pos:]

    def live(self, *cmds):
        r = subprocess.run([str(ORACLE / 'input'), '--live', *cmds], capture_output=True, text=True)
        return r.returncode == 0

    def alive(self):
        return self.live('alive')

    def shot(self, name=None, park=None):
        self.n += 1
        name = name or f'v{self.n:03d}'
        if park:
            self.live(f'move {park[0]} {park[1]}', 'sleep 0.7')
        r = subprocess.run([str(ORACLE / 'shot'), '--live', name], capture_output=True, text=True)
        return r.stdout.split()[-1] if r.stdout.split() else ''

    def numbers(self, box=(640, 30, 800, 600), name=None, chars='0123456789()/', park=(790, 590)):
        p = self.shot(name, park)
        return ocr.read_numbers(ocr.read_png(p), box, chars), p

    def quit(self):
        self.live('quit')
        try:
            self.proc.wait(180)
        except subprocess.TimeoutExpired:
            self.proc.kill()

    def console(self, cmd, expect=None, at=(300, 450)):
        for _ in range(3):
            self.mark()
            self.live(f'move {at[0]} {at[1]}', 'sleep 0.3', 'console')
            if self.live('wait_log "Show console for editing" 4'):
                break
        else:
            raise RuntimeError('консоль не открылась')
        self.live('sleep 0.3', f'type {cmd}', 'sleep 0.2', 'key Return')
        if expect:
            self.live(f'wait_log "{expect}" 5')
        else:
            self.live('sleep 1')
        out = self.since()
        for _ in range(4):
            self.live('sleep 0.3', 'keydown Alt_L', 'sleep 0.2', 'key c', 'sleep 0.2', 'keyup Alt_L')
            if self.live('wait_log "Hide console" 3'):
                break
        else:
            raise RuntimeError('консоль не закрылась (Alt+C)')
        self.live('sleep 0.5')
        return [l.split('console| ', 1)[1] for l in out.splitlines() if 'console| ' in l]

    def to_realm(self):
        for _ in range(3):
            self.mark()
            self.live('key Escape')
            if self.live('wait_log "Shell Restored to Realm Shell" 10'):
                self.live('sleep 2', f'move {REALM_PARK[0]} {REALM_PARK[1]}', 'sleep 0.5')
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

    def select(self, key, dy=0):
        x, y = POS[key]
        self.live(f'click {x} {y + dy}', 'sleep 1')

    def build(self, icon, key):
        x, y = POS[key]
        self.live('click 371 13', 'sleep 1.5', f'click {icon[0]} {icon[1]}', 'sleep 0.8', f'move {x} {y}', 'sleep 0.8',
                  f'click {x} {y}', 'sleep 1.5', f'click {x} {y - 4}', 'sleep 1')

    def set_assigned(self, kind, who, target, tries=30):
        a = ARROW[kind]
        x = a[who]
        cur, prev, same = None, None, 0
        for _ in range(tries):
            nums, _p = self.numbers()
            cur = assigned(nums, x, a['y'])
            if cur is None or cur == target:
                return cur
            same = same + 1 if cur == prev else 0
            if same >= 2:
                return cur
            prev = cur
            yy = a['up'] if cur < target else a['dn']
            for _k in range(abs(target - cur)):
                self.live(f'click {x} {yy}', 'sleep 0.35')
        return cur

    # --- провинция: прокрутка, выбор с проверкой по панели, снос ---
    def scroll(self, key, n):
        """Прокрутка вида провинции клавишей-стрелкой: n нажатий отдельными вызовами (как при разведке кадрами)."""
        for _ in range(n):
            self.live(f'key {key}', 'sleep 0.3')
        self.live('sleep 1')

    def pick(self, cands, check, name):
        """Щелчок по точкам-кандидатам, пока числа панели (OCR) не пройдут check(nums) — постройка выбрана верно."""
        for x, y in cands:
            self.live(f'click {x} {y}', 'sleep 1.2')
            nums, _p = self.numbers(name=f'{name}-{x}-{y}', park=(400, 560))
            if check(nums):
                return (x, y), nums
        raise RuntimeError(f'не выбрана постройка {name}')

    def demolish(self, name):
        """Кнопка сноса dem.raw панели постройки (0x2f, 0x1f5 от панели 0x280, 0x1e) → окно «Are you sure…» → Yes."""
        self.live(f'click {DEM[0]} {DEM[1]}', 'sleep 1.2')
        self.shot(f'{name}-confirm', park=(400, 560))
        self.live(f'click {YES[0]} {YES[1]}', 'sleep 1.5')
        self.shot(f'{name}-after', park=(400, 560))

    def max_scale(self):
        """Шкала времени Realm до упора вправо (как сценарий grow этапа 0)."""
        self.live('move 310 14', 'down', 'sleep 0.2', 'move 350 14', 'sleep 0.2', 'move 395 14', 'sleep 0.2', 'up',
                  'sleep 0.5', f'move {REALM_PARK[0]} {REALM_PARK[1]}', 'sleep 0.5')

    # --- Realm ---
    def date(self):
        nums, _p = self.numbers((380, 0, 500, 30), park=None)
        t = at(nums, 380, 500, 0, 30)
        return dnum(t) if t and re.fullmatch(r'\d{4}/\d\d/\d\d', t) else None

    def provinfo(self, name):
        self.live('click 185 13', 'sleep 0.6', 'click 420 355', 'sleep 1.5')
        nums, p = self.numbers((0, 0, 800, 600), name, park=(20, 300))
        self.live('click 700 14', 'sleep 1', f'move {REALM_PARK[0]} {REALM_PARK[1]}', 'sleep 0.5')
        return provinfo_vals(nums), p

    def save(self, slot):
        for _ in range(2):
            self.mark()
            self.live('click 120 13', 'wait_log "^Saving Game" 5', 'sleep 1', f'click 400 {SLOT_Y[slot]}', 'sleep 1',
                      'click 364 330')
            if self.live(f'wait_log "^save: save/save{slot:02d}.tsg" 30', 'wait_log "^Saving OK" 30'):
                self.live('sleep 1', f'move {REALM_PARK[0]} {REALM_PARK[1]}', 'sleep 0.5')
                return GAME_SAVE / f'save{slot:02d}.tsg'
        raise RuntimeError(f'не сохранилось в слот {slot}')

    def load(self, slot=0):
        self.mark()
        ok = self.live('click 43 291', 'wait_log "^Load Game" 5', 'move 60 560', 'sleep 1.5', f'click 400 {SLOT_Y[slot]}',
                       f'wait_log "^load: save/save{slot:02d}.tsg" 10', 'wait_log "^Loading OK" 20',
                       'wait_log "Shell Changed to Realm Shell" 10', 'sleep 2',
                       f'move {REALM_PARK[0]} {REALM_PARK[1]}', 'sleep 1')
        if not ok:
            raise RuntimeError('загрузка не прошла')

    def running(self, wait=0.7):
        a = self.date()
        self.live(f'sleep {wait}')
        b = self.date()
        return a is not None and b is not None and b != a, b

    def pause(self):
        for _ in range(6):
            r, d = self.running()
            if not r:
                return d
            self.live('click 277 13', 'sleep 0.4')
        raise RuntimeError('время не остановилось')

    def run_until(self, target, sec_per_day=1.0):
        """Пустить время Realm и остановить на дате ≥ target (номер суток). Пауза от сообщения — пустить снова."""
        last = self.date()
        if last is None:
            raise RuntimeError('дата не читается')
        if last >= target:
            return self.pause()
        self.live('click 277 13')
        stall = 0
        while True:
            left = target - last
            self.live(f'sleep {max(0.3, min(4.0, left * sec_per_day * 0.7)):.2f}')
            d = self.date()
            if d is None:   # не Realm (конец партии — экран поражения): не ждать вечно
                stall += 1
                if stall > 20:
                    raise RuntimeError('дата не читается (конец партии?)')
                continue
            if d >= target:
                self.live('click 277 13', 'sleep 0.3')
                return self.pause()
            if d == last:
                stall += 1
                if stall > 40:
                    raise RuntimeError('время не идёт')
                self.live('click 277 13')   # сообщение поставило паузу — пустить снова
            else:
                stall = 0
            last = d


def assigned(nums, xarrow, y):
    for x, yy, t, _f in nums:
        if abs(yy - y) <= 2 and xarrow - 45 <= x < xarrow:
            m = re.fullmatch(r'(\d+)\((\d+)\)', t)
            if m:
                return int(m.group(2))
            if t.isdigit():
                return int(t)
    return None


def at(nums, x0, x1, y0, y1):
    c = [t for x, y, t, _f in nums if x0 <= x <= x1 and y0 <= y <= y1]
    return c[0] if len(c) == 1 else (None if not c else '|'.join(c))


def provinfo_vals(nums):
    rows = [282, 311, 340, 369, 398, 427]
    st = [at(nums, 420, 460, y - 2, y + 2) for y in rows]
    cap = [t for x, y, t, _f in nums if 505 <= y <= 520 and 550 <= x <= 650]
    toint = lambda v: int(v) if v and v.isdigit() else None
    return dict(stored=[toint(v) for v in st], store=''.join(cap) or None, births=toint(at(nums, 700, 760, 62, 74)))


# ---------------- задачи ----------------
def put(src, dst):
    dst.parent.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(src, dst)


def write_meta(d, meta):
    (d / 'meta.json').write_text(json.dumps(meta, ensure_ascii=False, indent=1) + '\n')


def messages(text):
    """Строки журнала игры, относящиеся к экономике (сообщения провинции, рождение/смерть, предупреждения)."""
    keep = re.compile(r'(Starv|Unemploy|born|died|has built|Negative|Province|Warning|Governor|Not enough|men created)', re.I)
    return [l for l in text.splitlines() if keep.search(l) and 'dspshim' not in l][:400]


def setup_chain(tag):
    """Новая партия → base (0) → work (1: лесопилка 8 рабов, ферма 4 раба) → build (2: +2 крестьянина на ферму, казарма
    1 раб, новая лесопилка 8 рабов, новый Small Store 8 рабов, 25 с в провинции — носят) → gov (3: наместник)."""
    D = SETUP / 'chain'
    D.mkdir(parents=True, exist_ok=True)
    s = Session(f's7-setup-chain-{tag}', scen=('menu', 'prophecy', 'province'))
    info, notes, cons = {}, {}, {}
    try:
        s.to_realm()
        info['0'], _ = s.provinfo('info-0'); put(s.save(0), D / '0.tsg')
        notes['0'] = 'новая партия: провинция → Realm'
        # work
        s.to_province(); s.view2()
        s.select('hut'); a = s.set_assigned('prod', 's', 8)
        s.select('farm'); b = s.set_assigned('prod', 's', 4)
        s.live('sleep 1')
        s.to_realm()
        info['1'], _ = s.provinfo('info-1'); put(s.save(1), D / '1.tsg')
        notes['1'] = f'лесопилка (58,218) рабов назначено {a}; ферма (190,385) рабов {b}'
        # build
        s.to_province()
        cons['farmer'] = s.console('man farmer 0 2', 'created')
        s.select('farm'); f = s.set_assigned('prod', 'm', 2)
        s.select('barrack'); k = s.set_assigned('school', 's', 1)
        s.build(ICON['hut'], 'newhut'); h = s.set_assigned('constr', 's', 8)
        s.build(ICON['store'], 'newstore'); st = s.set_assigned('constr', 's', 8)
        s.live('move 400 560', 'sleep 25')
        s.to_realm()
        info['2'], _ = s.provinfo('info-2'); put(s.save(2), D / '2.tsg')
        notes['2'] = (f'+2 крестьянина (консоль) на ферму: {f}; казарма 1 раб: {k}; новая лесопилка (100,300) рабов {h}; '
                      f'новый Small Store (250,470) рабов {st}; 25 с в провинции')
        # gov
        s.to_province()
        s.select('palace'); s.live('click 708 467', 'sleep 1.5')
        s.to_realm()
        info['3'], _ = s.provinfo('info-3'); put(s.save(3), D / '3.tsg')
        notes['3'] = 'дворец (420,262) → Governor (708,467)'
    finally:
        s.quit()
    for f in ('game.log',):
        put(s.dir / f, D / f)
    for p in s.dir.glob('info-*.png'):
        put(p, D / p.name)
    write_meta(D, dict(run=str(s.dir.relative_to(MAIN)), notes=notes, info=info, console=cons))
    log('OK chain', notes)


def setup_crowd(tag):
    """Новая партия → p200 (0: man slave 0 90 → 200 взрослых) → crowd (1: + man slave 0 300, ферма 4 раба)."""
    D = SETUP / 'crowd'
    D.mkdir(parents=True, exist_ok=True)
    s = Session(f's7-setup-crowd-{tag}', scen=('menu', 'prophecy', 'province'))
    info, cons = {}, {}
    try:
        s.view2()
        cons['90'] = s.console('man slave 0 90', 'created')
        s.to_realm()
        info['0'], _ = s.provinfo('info-0'); put(s.save(0), D / '0.tsg')
        s.to_province()
        cons['300'] = s.console('man slave 0 300', 'created')
        cons['resource'] = s.console('resource')
        s.select('farm'); b = s.set_assigned('prod', 's', 4)
        s.to_realm()
        info['1'], _ = s.provinfo('info-1'); put(s.save(1), D / '1.tsg')
    finally:
        s.quit()
    put(s.dir / 'game.log', D / 'game.log')
    for p in s.dir.glob('info-*.png'):
        put(p, D / p.name)
    write_meta(D, dict(run=str(s.dir.relative_to(MAIN)), info=info, console=cons,
                       notes={'0': 'man slave 0 90', '1': f'+ man slave 0 300; ферма рабов {b}'}))
    log('OK crowd')


SELAP_E = dict(SLAVE_WOOD_HOURS=540, SLAVE_CORN_HOURS=240, FUCK_PER_BIRTH=3560, CORNSTRENGTH=90, MEATSTRENGTH=150,
               STARVINGHPPERDAY=12)


def setup_selap(tag):
    """selap.txt подменён (SELAP_E): новая партия → лесопилка 8 рабов, ферма 4 раба → Realm → сохранение."""
    D = SETUP / 'selap'
    D.mkdir(parents=True, exist_ok=True)
    s = Session(f's7-setup-selap-{tag}', scen=('menu', 'prophecy', 'province'), selap=SELAP_E)
    try:
        s.view2()
        s.select('hut'); a = s.set_assigned('prod', 's', 8)
        s.select('farm'); b = s.set_assigned('prod', 's', 4)
        s.to_realm()
        info, _ = s.provinfo('info-0'); put(s.save(0), D / '0.tsg')
    finally:
        s.quit()
    put(s.dir / 'game.log', D / 'game.log')
    write_meta(D, dict(run=str(s.dir.relative_to(MAIN)), info={'0': info}, selap=SELAP_E,
                       notes={'0': f'selap {SELAP_E}; лесопилка рабов {a}; ферма рабов {b}'}))


def setup_empty(tag):
    """killtribe 0 в провинции → Realm → сохранение (пустая провинция)."""
    D = SETUP / 'empty'
    D.mkdir(parents=True, exist_ok=True)
    s = Session(f's7-setup-empty-{tag}', scen=('menu', 'prophecy', 'province'))
    try:
        cons = s.console('killtribe 0', at=(650, 470))
        s.live('sleep 3')
        s.to_realm()
        put(s.save(0), D / '0.tsg')
    finally:
        s.quit()
    put(s.dir / 'game.log', D / 'game.log')
    write_meta(D, dict(run=str(s.dir.relative_to(MAIN)), console=cons, notes={'0': 'killtribe 0'}))


# сценарии времени: id → (сохранение «до», вехи — сутки от даты «до», selap)
TIMED = {
    'e7-food':    ('chain/0.tsg', [30, 60, 90, 150], None),
    'e7-work':    ('chain/1.tsg', [20, 40, 60], None),
    'e7-build':   ('chain/2.tsg', [40, 100, 160, 250], None),
    'e7-gov':     ('chain/3.tsg', [10, 30, 90], None),
    'e7-births':  ('crowd/0.tsg', [60, 120, 180, 240, 300], None),
    'e7-famine':  ('crowd/1.tsg', [100, 200, 300, 360, 400, 440, 480], None),
    'e7-selap':   ('selap/0.tsg', [30, 60, 120], SELAP_E),
    'e7-empty':   ('empty/0.tsg', [5, 9, 12], None),   # > 9 суток пустоты — нейтралам; провинций нет — поражение
    'e7-fast':    ('chain/2.tsg', [60, 150, 250], None),   # то же, что e7-build, но шкала времени до упора
}
OPEN = {
    'open-work':  ('chain/1.tsg', 90),
    'open-build': ('chain/2.tsg', 90),
}


OUT = None   # --out: куда класть записи сценариев времени (живая сверка check:full), по умолчанию WORK


FAST = {'e7-fast'}   # шкала времени до упора (≈40 суток/с, до 10 суток за кадр)


def timed(sid, tag):
    src, marks, selap = TIMED[sid]
    D = (OUT or WORK) / sid
    shutil.rmtree(D, ignore_errors=True)
    tmp = WORK / '_in' / sid / 'save'
    shutil.rmtree(tmp.parent, ignore_errors=True)
    tmp.mkdir(parents=True)
    shutil.copyfile(SETUP / src, tmp / 'save00.tsg')
    put(SETUP / src, D / 'before.tsg')
    s = Session(f's7-{sid}-{tag}', saves=tmp, selap=selap)
    saves, info, err = [], {}, None
    fast = sid in FAST
    try:
        s.load(0)
        d0 = s.date()
        info['before'], _ = s.provinfo('info-before')
        if fast:
            s.max_scale()
        for k, m in enumerate(marks, 1):
            if not s.alive():
                err = 'игра не жива'; break
            d = s.run_until(d0 + m, sec_per_day=0.025 if fast else 1.0)
            info[f't{k}'], _ = s.provinfo(f'info-t{k}')
            p = s.save(k)
            put(p, D / f't{k}.tsg')
            saves.append(dict(file=f't{k}.tsg', mark=m, ocrDay=d))
            log(f'  {sid}: веха {k} (+{m}) дата {d}')
    except Exception as e:  # партия кончилась (GAME OVER) или сбой — что снято, то снято
        err = str(e)
        log('  ОШИБКА', err)
    finally:
        s.quit()
    put(s.dir / 'game.log', D / 'game.log')
    for p in s.dir.glob('info-*.png'):
        put(p, D / p.name)
    write_meta(D, dict(id=sid, before=src, run=str(s.dir.relative_to(MAIN)), saves=saves, info=info, selap=selap,
                       error=err, log=messages((s.dir / 'game.tlog').read_text(errors='replace'))))
    log(f'OK {sid}: {len(saves)} вех', '' if not err else f'(ошибка: {err})')


def open_province(sid, tag):
    src, sec = OPEN[sid]
    D = WORK / sid
    shutil.rmtree(D, ignore_errors=True)
    tmp = WORK / '_in' / sid / 'save'
    shutil.rmtree(tmp.parent, ignore_errors=True)
    tmp.mkdir(parents=True)
    shutil.copyfile(SETUP / src, tmp / 'save00.tsg')
    put(SETUP / src, D / 'before.tsg')
    s = Session(f's7-{sid}-{tag}', saves=tmp)
    try:
        s.load(0)
        s.to_province()
        s.view2()
        s.shot('prov-0', park=(400, 560))
        for k in range(1, 4):
            s.live(f'sleep {sec / 3:.0f}')
            s.shot(f'prov-{k}', park=(400, 560))
        s.to_realm()
        info, _ = s.provinfo('info-after')
        put(s.save(1), D / 't1.tsg')
    finally:
        s.quit()
    put(s.dir / 'game.log', D / 'game.log')
    for p in list(s.dir.glob('prov-*.png')) + list(s.dir.glob('info-*.png')):
        put(p, D / p.name)
    write_meta(D, dict(id=sid, before=src, run=str(s.dir.relative_to(MAIN)), seconds=sec, info={'t1': info},
                       saves=[dict(file='t1.tsg')], log=messages((s.dir / 'game.tlog').read_text(errors='replace'))))
    log(f'OK {sid}')


GOV_SLIDER_ROWS = (290, 315, 348, 375, 492, 520)   # ползунки работ Province Info при включённом наместнике (кадр govon-1)


def govon(tag, sliders=False):
    """Наместник включён: Load chain/3 (наместник куплен, выключен) → Province Info → значок наместника (71,262) →
    кадр → закрыть → сохранение t1 (0 суток) → 1 сутки → t2 → +10 суток → t3."""
    sid = 'e7-govjobs' if sliders else 'e7-govon'
    D = (OUT or WORK) / sid
    shutil.rmtree(D, ignore_errors=True)
    tmp = WORK / '_in' / sid / 'save'
    shutil.rmtree(tmp.parent, ignore_errors=True)
    tmp.mkdir(parents=True)
    shutil.copyfile(SETUP / 'chain/3.tsg', tmp / 'save00.tsg')
    put(SETUP / 'chain/3.tsg', D / 'before.tsg')
    s = Session(f's7-{sid}-{tag}', saves=tmp)
    saves, err = [], None
    try:
        s.load(0)
        d0 = s.date()
        s.live('click 185 13', 'sleep 0.6', 'click 420 355', 'sleep 1.5')
        s.shot('govon-0', park=(20, 300))
        s.live('click 71 262', 'sleep 1.5')
        s.shot('govon-1', park=(20, 300))
        if sliders:   # ползунки — щелчок по середине дорожки (веса потом берутся из сохранения)
            for y in GOV_SLIDER_ROWS:
                s.live(f'move 70 {y}', 'sleep 0.3', 'down', 'sleep 0.2', 'up', 'sleep 0.6')
            s.shot('govon-sliders', park=(20, 300))
        s.live('click 700 14', 'sleep 1', f'move {REALM_PARK[0]} {REALM_PARK[1]}', 'sleep 0.5')
        put(s.save(1), D / 't1.tsg'); saves.append(dict(file='t1.tsg', mark=0))
        for k, m in ((2, 1), (3, 10)):
            s.run_until(d0 + m)
            put(s.save(k), D / f't{k}.tsg'); saves.append(dict(file=f't{k}.tsg', mark=m))
        s.live('click 185 13', 'sleep 0.6', 'click 420 355', 'sleep 1.5')
        s.shot('govon-2', park=(20, 300))
        s.live('click 700 14', 'sleep 1')
    except Exception as e:
        err = str(e); log('  ОШИБКА', err)
    finally:
        s.quit()
    put(s.dir / 'game.log', D / 'game.log')
    for p in s.dir.glob('govon-*.png'):
        put(p, D / p.name)
    write_meta(D, dict(id=sid, before='chain/3.tsg', run=str(s.dir.relative_to(MAIN)), saves=saves, error=err,
                       log=messages((s.dir / 'game.tlog').read_text(errors='replace'))))
    log(f'OK {sid}: {len(saves)}')


# ---------------- кусок В3: действия в провинции/Province Info, затем вехи времени ----------------
def store_text(nums):
    """«Storage space a/b» панели склада (OCR) → (a, b) или None."""
    t = at(nums, 690, 760, 460, 475)
    m = re.fullmatch(r'(\d+)/(\d+)', t or '')
    return (int(m.group(1)), int(m.group(2))) if m else None


def cap_is(n):
    """Счётчик мест постройки (maxkapacitas, шапка панели) = n."""
    return lambda nums: at(nums, 765, 795, 135, 145) == str(n)


def store_is(total):
    return lambda nums: (store_text(nums) or (0, 0))[1] == total


def fill(s, what, name):
    """Довести склад выбранной постройки до полного ресурсом `what` (консоль resource) — по числам панели."""
    nums, _p = s.numbers(name=f'{name}-before', park=(400, 560))
    a, b = store_text(nums)
    if b > a:
        return s.console(f'resource {what} +{b - a}', 'amount in')
    return [f'уже полон {a}/{b}']


def near_view(s, x=300, y=450):
    """Ближний вид (кнопка 160,13 — рамка; щелчок по месту дальнего вида)."""
    s.live('click 160 13', 'sleep 1.5', f'click {x} {y}', 'sleep 1.5')


# вид 2 после Load: склады, лесопилка, каменоломня (Left ×3), кладовые 466/467 (Left ×3, Right ×12) — кадры разведки В3
G470 = [(580, 505), (577, 500), (584, 510), (575, 495)]
QUARRY = [(64, 372), (60, 368), (68, 376), (56, 364)]
G466 = [(476, 228), (473, 235), (480, 222), (470, 240)]
G467 = [(440, 370), (437, 377), (444, 365), (434, 382)]
NEWB = (250, 470)        # место новой постройки консолью (как новый Small Store цепочки)
NEWB_SEL = (252, 458)


def act_demolish(s, notes):
    s.to_province(); s.view2()
    s.select('store1')
    nums, _p = s.numbers(name='store1-panel', park=(400, 560))
    notes['store1'] = store_text(nums)
    s.demolish('dem-store1')
    s.select('newhut')
    s.shot('constr-panel', park=(400, 560))
    s.demolish('dem-constr')
    s.live('sleep 1')
    s.to_realm()


def act_full(s, notes):
    s.to_province(); s.view2()
    s.select('store1'); notes['store1'] = fill(s, 'wood', 'store1')
    s.select('hut'); notes['hut'] = s.console('resource wood +100', 'amount in')
    p, _n = s.pick(G470, store_is(300), 'g470'); notes['g470'] = fill(s, 'wood', 'g470')
    s.scroll('Left', 3)
    p, _n = s.pick(QUARRY, cap_is(20), 'quarry'); notes['quarry'] = s.set_assigned('prod', 's', 8)
    s.scroll('Right', 12)
    p, _n = s.pick(G466, store_is(300), 'g466'); notes['g466'] = fill(s, 'wood', 'g466')
    p, _n = s.pick(G467, store_is(300), 'g467'); notes['g467'] = fill(s, 'wood', 'g467')
    s.to_realm()


def act_quarry(s, notes):
    s.to_province(); s.view2()
    s.scroll('Left', 3)
    p, _n = s.pick(QUARRY, cap_is(20), 'quarry'); notes['quarry'] = s.set_assigned('prod', 's', 8)
    s.to_realm()


def act_heal(s, notes):
    s.to_province(); s.view2()
    s.select('store1'); notes['store1'] = fill(s, 'corn', 'store1')
    p, _n = s.pick(G470, store_is(300), 'g470'); notes['g470'] = fill(s, 'meat', 'g470')
    s.to_realm()


def act_hosp(s, notes):
    """Как act_heal, но сперва больница (консоль building hospital2 — готовая) на месте новой постройки."""
    s.to_province(); s.view2()
    notes['building'] = s.console('building hospital2', 'place the building')
    s.live(f'click {NEWB[0]} {NEWB[1]}', 'sleep 1.5')
    s.shot('hosp', park=(400, 560))
    s.select('store1'); notes['store1'] = fill(s, 'corn', 'store1')
    p, _n = s.pick(G470, store_is(300), 'g470'); notes['g470'] = fill(s, 'meat', 'g470')
    s.to_realm()


def act_jewel(s, notes):
    s.to_province(); s.view2()
    notes['building'] = s.console('building jewelry', 'place the building')
    s.live(f'click {NEWB[0]} {NEWB[1]}', 'sleep 1.5')
    notes['craftsman'] = s.console('man craftsman 0 1', 'created')
    p, _n = s.pick([NEWB_SEL, (NEWB_SEL[0], NEWB_SEL[1] - 6), (NEWB_SEL[0] - 4, NEWB_SEL[1] + 6)], cap_is(6), 'jewelry')
    notes['master'] = s.set_assigned('constr', 'm', 1)
    notes['slaves'] = s.set_assigned('constr', 's', 6)
    s.select('store1')
    notes['gold'] = s.console('resource gold +50', 'amount in')
    notes['jade'] = s.console('resource jade +50', 'amount in')
    s.to_realm()


def act_lama(s, notes):
    s.to_province(); s.view2()
    near_view(s)
    notes['lama'] = s.console('man lama 0 1', 'created')
    for x, y in ((278, 432), (280, 438), (275, 428), (284, 434)):
        s.live(f'click {x} {y}', 'sleep 1.2')
        info = s.console('maninfo')
        if info and not any('Prints informations' in l for l in info):
            notes['maninfo'] = info
            notes['corn'] = s.console('resource corn +20', 'amount')
            break
    else:
        notes['maninfo'] = 'лама не выбрана'
    s.shot('lama', park=(630, 590))
    s.to_realm()


ACTS = {   # id → (сохранение «до» (от SETUP или от WORK), сутки до действий, действия, вехи после действий)
    'e7-demolish': ('_setup/chain/2.tsg', 40, act_demolish, [1, 10, 40]),
    'e7-full':     ('_setup/chain/1.tsg', 0, act_full, [10, 30, 60]),
    'e7-quarry':   ('_setup/chain/1.tsg', 0, act_quarry, [20, 60, 120]),
    'e7-heal':     ('e7-famine/t4.tsg', 0, act_heal, [1, 3, 10, 30]),
    'e7-hosp':     ('e7-famine/t4.tsg', 0, act_hosp, [1, 3, 10, 30]),
    'e7-jewel':    ('_setup/chain/1.tsg', 0, act_jewel, [10, 30, 60]),
    'e7-lama':     ('_setup/chain/1.tsg', 0, act_lama, [10, 60]),
}


def act_task(sid, tag):
    src, pre, act, marks = ACTS[sid]
    D = (OUT or WORK) / sid
    shutil.rmtree(D, ignore_errors=True)
    tmp = WORK / '_in' / sid / 'save'
    shutil.rmtree(tmp.parent, ignore_errors=True)
    tmp.mkdir(parents=True)
    shutil.copyfile(WORK / src, tmp / 'save00.tsg')
    s = Session(f's7-{sid}-{tag}', saves=tmp)
    saves, info, notes, err = [], {}, {}, None
    try:
        s.load(0)
        d0 = s.date()
        if pre:
            s.run_until(d0 + pre)
            put(s.save(9), D / 'before.tsg')
        else:
            put(WORK / src, D / 'before.tsg')
        info['before'], _ = s.provinfo('info-before')
        act(s, notes)
        info['t1'], _ = s.provinfo('info-t1')
        put(s.save(1), D / 't1.tsg'); saves.append(dict(file='t1.tsg', mark=0))
        dA = s.date()
        for k, m in enumerate(marks, 2):
            if not s.alive():
                err = 'игра не жива'; break
            s.run_until(dA + m)
            info[f't{k}'], _ = s.provinfo(f'info-t{k}')
            put(s.save(k), D / f't{k}.tsg'); saves.append(dict(file=f't{k}.tsg', mark=m))
            log(f'  {sid}: веха {k} (+{m})')
    except Exception as e:
        err = str(e); log('  ОШИБКА', err)
    finally:
        s.quit()
    put(s.dir / 'game.log', D / 'game.log')
    for p in s.dir.glob('*.png'):
        if p.name.startswith(('info-', 'dem-', 'constr-', 'store1-', 'g4', 'quarry', 'jewelry', 'lama', 'hut', 'gov', 'hosp')):
            put(p, D / p.name)
    write_meta(D, dict(id=sid, before=src, pre=pre, run=str(s.dir.relative_to(MAIN)), saves=saves, info=info, notes=notes,
                       error=err, log=messages((s.dir / 'game.tlog').read_text(errors='replace'))))
    log(f'OK {sid}: {len(saves)} вех', '' if not err else f'(ошибка: {err})', notes)


def slider_handle(png, y):
    """x середины ручки ползунка работы в строке y (Province Info): у ручки (13 px) светлая верхняя кромка (яркость ≥ 200,
    4+ px подряд) на 5–9 px выше строки; середина — начало кромки + 6 (кадр разведки x-gov4)."""
    img = ocr.read_png(png)
    for yy in range(y - 9, y - 4):
        row, run = img[yy], 0
        for x in range(26, 114):
            r, g, b = row[x][:3]
            run = run + 1 if (r + g + b) // 3 >= 200 else 0
            if run >= 4:
                return x - 3 + 6
    return None


SLIDES = [(348, 70), (375, 75)]   # строка ползунка (дерево, камень — кадр govon-1) → куда тащить ручку


def govslide(tag):
    """Наместник с ползунками: Load chain/3 → Province Info → наместник включён → ползунок дерева тащим (нажать-вести-
    отпустить) → закрыть → сохранение t1 → ползунок камня → t2 → +1 сутки t3 → +10 суток t4."""
    sid = 'e7-govslide'
    D = (OUT or WORK) / sid
    shutil.rmtree(D, ignore_errors=True)
    tmp = WORK / '_in' / sid / 'save'
    shutil.rmtree(tmp.parent, ignore_errors=True)
    tmp.mkdir(parents=True)
    shutil.copyfile(SETUP / 'chain/3.tsg', tmp / 'save00.tsg')
    put(SETUP / 'chain/3.tsg', D / 'before.tsg')
    s = Session(f's7-{sid}-{tag}', saves=tmp)
    saves, notes, err = [], {}, None
    open_info = lambda: s.live('click 185 13', 'sleep 0.6', 'click 420 355', 'sleep 1.5')
    try:
        s.load(0)
        d0 = s.date()
        open_info()
        s.live('click 71 262', 'sleep 1.5')
        for k, (y, tx) in enumerate(SLIDES, 1):
            p = s.shot(f'gov-{k}a', park=(20, 420))
            hx = slider_handle(p, y)
            notes[f'slide{k}'] = dict(row=y, handle=hx, to=tx)
            if hx is None:
                raise RuntimeError(f'ручка ползунка {y} не найдена')
            s.live(f'move {hx} {y}', 'sleep 0.3', 'down', 'sleep 0.3', f'move {tx} {y}', 'sleep 0.4', 'up', 'sleep 0.6')
            s.shot(f'gov-{k}b', park=(20, 420))
            s.live('click 700 14', 'sleep 1', f'move {REALM_PARK[0]} {REALM_PARK[1]}', 'sleep 0.5')
            put(s.save(k), D / f't{k}.tsg'); saves.append(dict(file=f't{k}.tsg', mark=0))
            if k < len(SLIDES):
                open_info()
        for k, m in ((3, 1), (4, 10)):
            s.run_until(d0 + m)
            put(s.save(k), D / f't{k}.tsg'); saves.append(dict(file=f't{k}.tsg', mark=m))
        open_info(); s.shot('gov-end', park=(20, 420)); s.live('click 700 14', 'sleep 1')
    except Exception as e:
        err = str(e); log('  ОШИБКА', err)
    finally:
        s.quit()
    put(s.dir / 'game.log', D / 'game.log')
    for p in s.dir.glob('gov-*.png'):
        put(p, D / p.name)
    write_meta(D, dict(id=sid, before='chain/3.tsg', run=str(s.dir.relative_to(MAIN)), saves=saves, notes=notes, error=err,
                       log=messages((s.dir / 'game.tlog').read_text(errors='replace'))))
    log(f'OK {sid}: {len(saves)}', notes)


SETUPS = {'setup-chain': setup_chain, 'setup-crowd': setup_crowd, 'setup-selap': setup_selap, 'setup-empty': setup_empty}
ALL = [*SETUPS, *TIMED, 'e7-govon', 'e7-govjobs', *OPEN, *ACTS, 'e7-govslide']


def run_task(name, tag):
    stop_check()
    if name in SETUPS:
        SETUPS[name](tag)
    elif name in TIMED:
        timed(name, tag)
    elif name == 'e7-govon':
        govon(tag)
    elif name == 'e7-govjobs':
        govon(tag, sliders=True)
    elif name in OPEN:
        open_province(name, tag)
    elif name in ACTS:
        act_task(name, tag)
    elif name == 'e7-govslide':
        govslide(tag)
    else:
        sys.exit(f'нет задачи {name}')


VOLATILE = ('game.log',)
HEADER = 0x40


def manifest():
    rows = []
    for p in sorted(WORK.rglob('*')):
        rel = p.relative_to(WORK)
        if not p.is_file() or rel.parts[0] in ('_in', '_sessions') or p.name in VOLATILE:
            continue
        b = p.read_bytes()
        rows.append(f'{hashlib.sha256(b).hexdigest()}  {p.relative_to(MAIN / "work")}')
    MANIFEST.write_text('# пересоздать: python3 -I stages/7-economy/src/economy_oracle.py all  (живой эталон, ~40 мин)\n'
                        '# game.log — только наличие (номер дисплея, адреса)\n' + '\n'.join(rows) + '\n')
    log(f'{len(rows)} файлов → {MANIFEST}')


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('tasks', nargs='+')
    ap.add_argument('--tag', default=time.strftime('%m%d-%H%M%S'))
    ap.add_argument('--inner', action='store_true')
    ap.add_argument('--out', help='каталог записей сценариев e7-* (по умолчанию work/7-economy/scenarios)')
    a = ap.parse_args()
    global OUT
    OUT = Path(a.out).resolve() if a.out else None
    if a.tasks == ['list']:
        print(' '.join(ALL)); return
    if a.tasks == ['manifest']:
        manifest(); return
    tasks = ALL if a.tasks == ['all'] else a.tasks
    if a.inner:
        selap_restore()
        for t in tasks:
            run_task(t, a.tag)
        return
    for t in tasks:   # каждая задача — под блокировкой эталона отдельно (сосед ждёт меньше)
        stop_check()
        r = subprocess.run([str(ORACLE / 'lock'), sys.executable, '-I', __file__, t, '--tag', a.tag, '--inner',
                            *(['--out', str(OUT)] if OUT else [])])
        if r.returncode:
            log(f'задача {t}: код {r.returncode}')
    if not OUT:
        manifest()


if __name__ == '__main__':
    main()
