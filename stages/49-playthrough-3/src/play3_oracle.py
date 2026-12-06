#!/usr/bin/env python3
"""Этап 49 (критерий 3, кусок К2): копия play2_oracle.py этапа 30 (чужой src не импортируем) — та же партия заново в
work/49-playthrough-3/play/ плюс куски e1, e2, e3 (вход в 25 и выход: расстановка людей при входе и доигрывание при выходе —
этапы 39, 50; трасса всех людей 25 по кадрам). Дальше — текст этапа 30.

Сквозная партия Prophecy на эталоне СО ЗВУКОМ (этап 30, критерий 3): копия play_oracle.py этапа 13 (чужой src не
импортируем) — те же куски c0…c6, плюс c7 (сутки до брифинга миссии 2 «Gardens of Death», 1424/09/13, без `date`) и b32 (бой в
32 без подмостков: Load c1/arr как есть → вход → боевой ИИ до конца). Каждый сеанс эталона — со звуком и журналами
`--soundlog` (sound.log, этап 21) и `--cdlog --env THEO_CD_TIMEEND=1` (cd.log, этап 22) в одном сеансе (ключи независимы).

  python3 -I stages/49-playthrough-3/src/play3_oracle.py c0 c1 c2 c3 c4 c6 c7 b32   # по порядку (каждый — от вехи прошлого)
  python3 -I stages/49-playthrough-3/src/play3_oracle.py c5                         # после PLAY_WRITE=1 теста c5 порта
  python3 -I stages/49-playthrough-3/src/play3_oracle.py manifest                   # → out/manifest-play.sha256

Записи — ~/workspace/theocracy/work/49-playthrough-3/play/<кусок>/: как у этапа 13 (before.tsg, вехи, day.jsonl, frames.jsonl,
meta.json, game.log) + sound.log, cd.log, events.log сеанса. Срезы для тестов (в git) — out/records/ (src/analyze.ts).
"""
import hashlib, json, os, re, shutil, struct, subprocess, sys, time
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
from p3lib import *  # noqa: E402,F401

SC = Path(os.environ['PLAY_OUT']) if os.environ.get('PLAY_OUT') else WORK / 'play'   # PLAY_OUT — другой каталог (tests/full)
MANIFEST = REPO / 'stages/49-playthrough-3/out/manifest-play.sha256'

PAUSE_BTN = (277, 13)
DIP_OK = (408, 387)
BRIEF_OK = (463, 537)
EXIT_ESCAPE, EXIT_EMULATE = (365, 331), (432, 331)
ATTACK_BTN = (393, 165)            # окно команды отряду: Attack (этап 10, CMD_BTN)
CAMP_AT, CAMP_CLICK = (250, 450), (240, 440)   # лагерь в начальном виде 25 (этап 10)
WARRIORS_RECT = (160, 180, 300, 365)           # рамка вокруг войска 25 в начальном виде (этап 10 e0, этап 5)
# вид 2 провинции 25 в начале партии (этап 7, economy_oracle.py POS/ARROW/ICON)
NEWHUT, BARRACK = (100, 300), (330, 372)
ICON_HUT = (672, 58)
CONSTR_S_UP = (755, 273)
SCHOOL_S_UP = (727, 274)
PRIEST_AT = (250, 470)             # точка консоли `man` (этап 9)
KEYS = ['0xff63', '0xffff', '0xff50', '0xff57', '0xff55', '0xff56']   # Insert, Delete, Home, End, PgUp, PgDn → кнопка 0…5
TARGET = 32                        # провинция похода (Axocopan, сосед 25 по дороге 25–32)
TARGET_ARMY = 6                    # подмостки: армия ИИ в 32 перед входом (иначе 91 против 45 — поражение)
MS_PER_DAY = 200                   # подмостки: темп (только скорость показа; ≥ кадра — ровно сутки за кадр)
NOISE = re.compile(r'^(dspshim|MLBPhase|Setup VOConsole|Console: ExtiKey|SinglePalette|MultiPalette|Make MultiPalette|Font Palette|'
                   r'Radar|Constructing radar|Destructing radar|Set View|Tent-Placer|Coord1|no movie found)')
TS = re.compile(r'^\[\s*[\d.]+\] ', re.M)


def sha(p):
    return hashlib.sha256(Path(p).read_bytes()).hexdigest()


def node_json(script, *args):
    r = subprocess.run(['node', '--import', './register.mjs', script, *map(str, args)], cwd=HERE, capture_output=True, text=True)
    if r.returncode:
        raise RuntimeError(r.stderr[-2000:])
    return json.loads(r.stdout) if r.stdout.strip() else None


def edit_tsg(src, dst, js):
    Path(dst).parent.mkdir(parents=True, exist_ok=True)
    r = subprocess.run(['node', '--import', './register.mjs', 'edit-tsg.ts', str(src), str(dst), js], cwd=HERE,
                       capture_output=True, text=True)
    if r.returncode:
        raise RuntimeError(r.stderr[-2000:])


_towns = None


def towns(src):
    """Город провинции i → точка экрана (x, y + 23) (этап 10: карта Realm с (0, 23))."""
    global _towns
    if _towns is None:
        c = node_json('peek-tsg.ts', src, 'r.crosses.items.map(c=>[c.province, c.fields[0], c.fields[1]])')
        _towns = {p: (x, y + 23) for p, x, y in c}
    return _towns


class GameEnd(Exception):
    pass


def clean(text):
    return [l for l in text.splitlines() if l.strip() and not NOISE.match(l)]


def day_snap(m):
    """Снимок Realm из памяти: ИИ/казна/отношения всех племён, владельцы, отряды, обработчик миссий, мана племён 0…7."""
    a = ai_state(m)
    mana = []
    for tp in tribes_ptrs(m)[:8]:
        mana.append(list(struct.unpack('<5i', m.read(tp + 0x34, 20))))
    return dict(**a, mana=mana, units=realm_state(m)['units'], mh=mh_state(m))


class DayTracer:
    """На каждую новую дату Realm — первый устойчивый снимок (два чтения подряд равны): ГСЧ + day_snap. Снимок с датой D —
    после суточного шага дня D−1 (этап 11)."""

    def __init__(self, mem, path, period=0.003):
        import threading
        self.mem, self.path, self.period = mem, Path(path), period
        self.path.parent.mkdir(parents=True, exist_ok=True)
        self.fo = open(self.path, 'a')
        self.last_day, self.n, self.missed = None, 0, []
        self.stop_ev = threading.Event()
        self.th = threading.Thread(target=self._run, daemon=True)
        self.th.start()

    def snap(self):
        m = self.mem
        d1 = realm_day(m)
        r1 = rng(m)
        a = day_snap(m)
        d2 = realm_day(m)
        return d1, d2, r1, a

    def _run(self):
        while not self.stop_ev.is_set():
            try:
                d1, d2, r1, a = self.snap()
                if d1 == d2 and d1 != self.last_day:
                    e1, e2, r2, b = self.snap()
                    if e1 == e2 == d1 and a == b and r1 == r2:
                        if self.last_day is not None and d1 != self.last_day + 1:
                            self.missed.append([self.last_day, d1])
                        self.last_day = d1
                        self.fo.write(json.dumps({'day': d1, 't': round(time.time(), 3), 'rng': r1, **a},
                                                 separators=(',', ':')) + '\n')
                        self.fo.flush()
                        self.n += 1
            except (OSError, struct.error, TypeError, IndexError):
                pass
            time.sleep(self.period)

    def stop(self):
        self.stop_ev.set()
        self.th.join(5)
        self.fo.close()
        return self.n


class FrameMen:
    """По кадрам провинции: ГСЧ, флаги провинции и люди провинции (племя, каста, HP, клетка) — снимок, пока счётчик кадров стоял."""

    def __init__(self, s, path, period=0.004):
        import threading
        self.s, self.path, self.period = s, Path(path), period
        self.rows, self.stop_ev = {}, threading.Event()
        self.th = threading.Thread(target=self._run, daemon=True)
        self.th.start()

    def _run(self):
        m = self.s.mem
        while not self.stop_ev.is_set():
            try:
                f1 = m.frame()
                P = m.prov()
                r = rng(m)
                men = {i: v for i, v in m.men(fields={'hp', 'tribe', 'caste', 'prov', 'x', 'y', 'doing'}).items()
                       if P and v['prov'] == P['ptr']} if P else {}
                f2 = m.frame()
            except OSError:
                break
            if f1 == f2 and P and f1 not in self.rows:
                for v in men.values():
                    v.pop('prov', None)
                self.rows[f1] = dict(f=f1, t=round(time.time(), 3), rng=r,
                                     prov={k: P[k] for k in ('owner', 'battleSituation', 'battleEnding', 'battleStatFrames',
                                                             'hostilesPresent')},
                                     men=men)
            time.sleep(self.period)

    def stop(self):
        self.stop_ev.set()
        self.th.join(5)
        with open(self.path, 'w') as fo:
            for f in sorted(self.rows):
                fo.write(json.dumps(self.rows[f], separators=(',', ':')) + '\n')
        return len(self.rows)


class PS(Session):
    events = None
    lines_seen = 0

    def log(self):
        return TS.sub('', super().log())

    def day(self):
        return realm_day(self.mem)

    def mh(self):
        return mh_state(self.mem)

    def state(self):
        s = realm_state(self.mem)
        s['day'] = self.day()
        return s

    def ms_per_day(self):
        return self.mem.u32(self.mem.u32(REALM_PTR) + 0x1408)

    def running(self, wait=None):
        a = self.day()
        time.sleep(wait or max(0.4, self.ms_per_day() / 1000 * 3))
        return self.day() != a

    def pause(self):
        for _ in range(6):
            if not self.running():
                return self.day()
            self.live(f'click {PAUSE_BTN[0]} {PAUSE_BTN[1]}', 'sleep 0.3')
        raise RuntimeError('время не остановилось')

    def ev(self, kind, **kw):
        row = dict(kind=kind, day=self.day(), date=fmt_day(self.day()), rng=rng(self.mem), **kw)
        self.events.append(row)
        log(f'   [{row["date"]}] {kind} {json.dumps(kw, ensure_ascii=False)[:200]}')
        return row

    def handle_stop(self, last):
        """Время встало само: конец игры → GameEnd; брифинг (свиток) → кадр, Ok; иначе окно сообщения → OK."""
        time.sleep(0.7)
        txt = self.since()
        cl = clean(txt)
        nl = self.log().count('LINES =')
        if 'YOU WIN' in txt or 'GAME OVER' in txt:
            self.live('sleep 2')
            self.shot(f'end-{last}')
            self.ev('gameEnd', log=cl[-30:])
            raise GameEnd(last)
        if nl > self.lines_seen:
            self.lines_seen = nl
            self.live('sleep 1.5')
            self.shot(f'brief-{last}')
            self.ev('briefing', log=cl[-25:], mh=self.mh())
            self.mark()
            self.live(f'move {BRIEF_OK[0]} {BRIEF_OK[1]}', 'sleep 0.3', f'click {BRIEF_OK[0]} {BRIEF_OK[1]}', 'sleep 2.5')
            if 'Shell Changed to Province Shell' in self.since():
                self.ev('autoEnter', log=clean(self.since())[-20:])
                exit_province(self)
            self.mark()
            return
        self.shot(f'stop-msg-{last}', park=REALM_PARK)
        self.ev('message', log=cl[-15:])
        self.live(f'move {DIP_OK[0]} {DIP_OK[1]}', 'sleep 0.3', f'click {DIP_OK[0]} {DIP_OK[1]}', 'sleep 1')
        self.mark()

    def run_until(self, pred, timeout=1500, label=''):
        """Пустить время (Pause) и остановить, когда pred(state) истинно; окна, остановившие время, — handle_stop."""
        self.mark()
        self.live(f'move {REALM_PARK[0]} {REALM_PARK[1]}', f'click {PAUSE_BTN[0]} {PAUSE_BTN[1]}')
        t0, last, tl = time.time(), self.day(), time.time()
        stuck, stuck_day = 0, None
        while True:
            s = self.state()
            if pred(s):
                self.live(f'click {PAUSE_BTN[0]} {PAUSE_BTN[1]}')
                time.sleep(0.5)
                if self.log().count('LINES =') > self.lines_seen:
                    self.handle_stop(s['day'])
                break
            if 'YOU WIN' in self.since() or 'GAME OVER' in self.since():
                self.handle_stop(s['day'])
            if s['day'] != last:
                last, tl = s['day'], time.time()
            elif time.time() - tl > max(2.5, self.ms_per_day() / 1000 * 2.5):
                log(f'   время стоит на {fmt_day(last)}')
                stuck = stuck + 1 if stuck_day == last else 1
                stuck_day = last
                if stuck > 6:
                    self.shot(f'stuck-{last}')
                    raise RuntimeError(f'время не идёт на {fmt_day(last)}')
                self.handle_stop(last)
                if pred(self.state()):
                    return self.pause()
                self.live(f'move {REALM_PARK[0]} {REALM_PARK[1]}', f'click {PAUSE_BTN[0]} {PAUSE_BTN[1]}')
                tl = time.time()
            if time.time() - t0 > timeout:
                raise RuntimeError(f'run_until {label}: таймаут')
            time.sleep(0.01)
        return self.pause()

    def run_days(self, n, **kw):
        d0 = self.day()
        return self.run_until(lambda st: st['day'] >= d0 + n, **kw)

    def wait_re(self, rx, p0, timeout=10):
        t0 = time.time()
        while time.time() - t0 < timeout:
            if re.search(rx, self.log()[p0:]):
                return True
            time.sleep(0.1)
        return False

    def con_raw(self, cmd, at=(760, 560), wait=1.0):
        """Консоль: команда → строки журнала между вводом и закрытием."""
        for _ in range(3):
            self.mark()
            self.live(f'move {at[0]} {at[1]}', 'sleep 0.3', 'console')
            if self.live('wait_log "Show console for editing" 4'):
                break
        else:
            raise RuntimeError('консоль не открылась')
        p0 = len(self.log())
        self.live('sleep 0.3', f'type {cmd}', 'sleep 0.2', 'key Return', f'sleep {wait}')
        out = self.log()[p0:]
        for _ in range(10):
            self.live('sleep 0.5', 'keydown Alt_L', 'sleep 0.4', 'key c', 'sleep 0.4', 'keyup Alt_L')
            if self.wait_re('Hide console', p0, 3):
                break
        else:
            raise RuntimeError('консоль не закрылась (Alt+C)')
        self.live('sleep 0.5')
        lines = [l for l in out.splitlines() if not l.startswith('dspshim') and 'Hide console' not in l]
        k = next((i for i, l in enumerate(lines) if 'Key[ENTER]' in l), -1)
        res = [l.replace('console| ', '') for l in lines[k + 1:]]
        self.ev('console', cmd=cmd, at=list(at), out=res[:6])
        return res

    def date(self, y, mo, d):
        out = self.con_raw(f'date {y} {mo} {d}')
        if not any('Done' in l for l in out):
            raise RuntimeError(f'date: {out}')
        return out

    def save_to(self, slot, dst):
        try:
            p = self.save(slot)
        except RuntimeError:
            self.shot(f'savefail-{self.day()}')
            for k in range(8):
                self.live(f'move {DIP_OK[0]} {DIP_OK[1]}', 'sleep 0.3', f'click {DIP_OK[0]} {DIP_OK[1]}', 'sleep 1')
                try:
                    p = self.save(slot)
                    break
                except RuntimeError:
                    pass
            else:
                raise RuntimeError('не сохранилось и после OK')
        put(p, dst)
        return dst

    def prov_men(self, fields=None):
        P = self.mem.prov()
        f = set(fields or ()) | {'prov', 'tribe', 'caste'}
        return {i: v for i, v in self.mem.men(fields=f).items() if v['prov'] == P['ptr']}


def load_session(rid, src, idle=900):
    tmp = SC / '_in' / rid / 'save'
    shutil.rmtree(tmp.parent, ignore_errors=True)
    tmp.mkdir(parents=True)
    shutil.copyfile(src, tmp / 'save00.tsg')
    s = PS(rid, saves=tmp, idle=idle)
    s.events = []
    s.load(0)
    s.lines_seen = s.log().count('LINES =')
    return s


def fresh(sid):
    D = SC / sid
    shutil.rmtree(D, ignore_errors=True)
    D.mkdir(parents=True)
    return D


def finish(s, D, meta, tr=None):
    if tr:
        tr.stop()
        meta['missed'] = tr.missed
    meta['events'] = s.events
    try:
        s.quit()
    finally:
        put(s.dir / 'game.log', D / 'game.log')
        put(s.dir / 'game.tlog', D / 'game.tlog')
        for f in ('sound.log', 'cd.log', 'events.log'):   # этап 30: журналы звука и CD (забираются при выходе), ввод сеанса
            if (s.dir / f).exists():
                put(s.dir / f, D / f)
        for p in s.dir.glob('*.png'):
            put(p, D / p.name)
        meta['run'] = str(s.dir.relative_to(MAIN))
        (D / 'meta.json').write_text(json.dumps(meta, ensure_ascii=False, indent=1) + '\n')
    log('OK' if not meta.get('err') else f'FAIL {meta["err"]}', D.name)


def tag():
    return time.strftime('%m%d-%H%M%S')


_slot = {'k': 0}


def milestone(s, D, meta, name):
    _slot['k'] = _slot['k'] % 9 + 1
    s.save_to(_slot['k'], D / f'{name}.tsg')
    row = dict(file=f'{name}.tsg', day=s.day(), date=fmt_day(s.day()), rng=rng(s.mem))
    meta.setdefault('saves', []).append(row)
    log(f'  {D.name}: {name} {row["date"]} rng {row["rng"]}')
    return row


def prov_snapshot(s):
    P = s.mem.prov()
    f1 = s.mem.frame(); r = rng(s.mem)
    men = {i: v for i, v in s.mem.men(fields={'hp', 'tribe', 'caste', 'prov', 'x', 'y', 'index', 'xp', 'doing'}).items()
           if v['prov'] == P['ptr']}
    for v in men.values():
        v.pop('prov')
    lists = prov_lists(s.mem, P['ptr'])
    f2 = s.mem.frame()
    by = {}
    for v in men.values():
        k = f'{v["tribe"]}:{v["caste"]}:{"alive" if v["hp"] > 0 else "dead"}'
        by[k] = by.get(k, 0) + 1
    return dict(frame=[f1, f2], rng=r, flags={k: P[k] for k in P if k != 'ptr'}, by=by, lists=lists, men=men)


def to_province(s, i, src):
    x, y = towns(src)[i]
    s.mark()
    p0 = len(s.log())
    s.live(f'move {x} {y}', 'sleep 0.3', f'rclick {x} {y}')
    if not s.wait_re('Shell Changed to Province Shell', p0, 30):
        raise RuntimeError(f'не вошли в {i}')
    s.live('sleep 1')
    return clean(s.log()[p0:])


def exit_province(s, how='escape'):
    """Escape → (окно выхода при чужих: Return = Escape по умолчанию) → [итог боя] → Realm."""
    s.mark()
    p0 = len(s.log())
    s.live('key Escape', 'sleep 0.8')
    if not s.wait_re(r'(Shell Restored to Realm Shell|LINES =)', p0, 2):
        s.shot('exit-window', park=(400, 560))
        if how == 'emulate':
            s.live(f'move {EXIT_EMULATE[0]} {EXIT_EMULATE[1]}', 'sleep 0.5', 'down', 'sleep 0.3', 'up')
        if not s.wait_re(r'(Shell Restored to Realm Shell|Show battlestat|Battle)', p0, 3):
            s.live('key Return')
    for k in range(6):
        ok = s.wait_re(r'(Shell Restored to Realm Shell|Show battlestat|LINES =)', p0, 20)
        s.live('sleep 0.5')
        tail = s.log()[p0:]
        p0 = len(s.log())
        if not ok:
            s.shot('stuck', park=(400, 560))
            raise RuntimeError('не вышли в Realm')
        if 'GAME OVER' in tail or 'YOU WIN' in tail:
            s.shot(f'end-exit-{k}')
            raise GameEnd(s.day())
        if 'Show battlestat' in tail:
            s.live('sleep 1.5')
            s.shot(f'battlestat-{k}', park=(400, 560))
            s.live('move 400 424', 'sleep 0.3', 'click 400 424', 'sleep 1')
            continue
        if 'LINES =' in tail:
            s.live('sleep 1.5')
            s.shot(f'outcome-{k}')
            s.lines_seen = s.log().count('LINES =')
            s.live(f'move {BRIEF_OK[0]} {BRIEF_OK[1]}', 'sleep 0.3', f'click {BRIEF_OK[0]} {BRIEF_OK[1]}', 'sleep 1')
        if 'Shell Restored to Realm Shell' in tail:
            s.live('sleep 1')
            break
    s.live('sleep 1.5', f'move {REALM_PARK[0]} {REALM_PARK[1]}', 'sleep 0.5')
    return clean(s.since())


def to_realm(s):
    for _ in range(3):
        s.mark()
        s.live('key Escape')
        if s.live('wait_log "Shell Restored to Realm Shell" 10'):
            s.live('sleep 2', f'move {REALM_PARK[0]} {REALM_PARK[1]}', 'sleep 0.5')
            return
    raise RuntimeError('не вышел в Realm')


def rect(s, x0, y0, x1, y1):
    s.live(f'move {x0} {y0}', 'down', 'sleep 0.2', f'move {(x0 + x1) // 2} {(y0 + y1) // 2}', 'sleep 0.2',
           f'move {x1} {y1}', 'sleep 0.2', 'up', 'sleep 0.8')


def camps(s):
    P = s.mem.prov()
    return {i: b for i, b in s.mem.blds().items() if b['prov'] == P['ptr'] and b['name'] == 'Caravan Camp'}


def scr(m, x, y):
    """Клетка → точка экрана вида 1 (этап 9)."""
    P = m.prov()
    return 32 * x - P['viewX'] + (16 if y % 2 else 0) + 16, 10 * y - P['viewY'] + 10


def select_man(s, i, k=0):
    v = s.mem.men({i}, fields={'x', 'y'})[i]
    x, y = scr(s.mem, v['x'], v['y'])
    dx, dy = [(-32, -8), (-32, 0), (-24, -14)][k % 3]   # кадр sel.png: фигура на 32 точки левее scr() этапа 9
    x, y = x + dx, y + dy
    if not (0 <= x < 640 and 30 <= y < 570):
        raise RuntimeError(f'человек {i} вне экрана: {x},{y}')
    s.live(f'move {x} {y}', 'sleep 0.3', f'click {x} {y}', 'sleep 0.5')
    return [x, y]


TEMPLE_V2 = (420, 265)   # дворец 25 в виде 2 (кадр probe): F1 над ним — вид 1 с дворцом в центре


def view1(s):
    """Вид 1: в виде 2 (viewX < 1000 — малые координаты дальнего вида) — F1 с курсором над дворцом."""
    P = s.mem.prov()
    if P['viewX'] < 1000:
        p0 = len(s.log())
        s.live(f'move {TEMPLE_V2[0]} {TEMPLE_V2[1]}', 'sleep 0.3', 'key F1', 'sleep 1.5')
        if not s.wait_re('Change View to 1', p0, 3):
            raise RuntimeError('не включился вид 1')


def new_men(s, before, caste=None):
    after = s.prov_men({'x', 'y'})
    return sorted(i for i, v in after.items() if i not in before and (caste is None or v['caste'] == caste))


def ctl(path, expr=None):
    return node_json('ctl.ts', path, *([expr] if expr else []))


# ---------------------------------------------------------------- куски партии
def c0():
    """Новая партия → провинция 25 (как этап 0): лагерь, войско в лагерь (отряд Realm), вид 2: лесопилка у леса и 8 рабов
    на стройку, казарма — 2 раба учиться → Realm → c0.tsg (518058, до первого суточного шага)."""
    D = fresh('c0')
    s = PS(f's49-c0-{tag()}', scen=('menu', 'prophecy', 'province'), idle=900)
    s.events = []
    s.lines_seen = s.log().count('LINES =')
    meta = dict(id='c0', src='новая партия (сценарии этапа 0 menu prophecy province)', err=None, steps=[])
    try:
        s.live('sleep 1')
        meta['enter'] = prov_snapshot(s)['by']
        before = set(camps(s))
        s.live('key l', 'sleep 1', f'move {CAMP_AT[0]} {CAMP_AT[1]}', 'sleep 0.8', f'click {CAMP_AT[0]} {CAMP_AT[1]}', 'sleep 1.5')
        new = set(camps(s)) - before
        if not new:
            raise RuntimeError('лагерь не поставлен')
        camp = new.pop()
        rect(s, *WARRIORS_RECT)
        s.live('move 760 590', 'sleep 0.5', f'move {CAMP_CLICK[0]} {CAMP_CLICK[1]}', 'sleep 0.3',
               f'rclick {CAMP_CLICK[0]} {CAMP_CLICK[1]}', 'sleep 12')
        meta['steps'].append(dict(step='camp', camp=camp, inCamp=s.mem.blds()[camp]['menInside']))
        s.mark()
        s.live('click 186 13')
        if not s.live('wait_log "^Set View 2" 5'):
            raise RuntimeError('не включился вид 2')
        s.live('sleep 1')
        b0 = set(s.mem.blds())
        x, y = NEWHUT
        s.live('click 371 13', 'sleep 1.5', f'click {ICON_HUT[0]} {ICON_HUT[1]}', 'sleep 0.8', f'move {x} {y}', 'sleep 0.8',
               f'click {x} {y}', 'sleep 1.5', f'click {x} {y - 4}', 'sleep 1')
        nb = {i: v for i, v in s.mem.blds().items() if i not in b0}
        meta['steps'].append(dict(step='build', new={i: dict(name=v['name'], bx=v['bx'], by=v['by']) for i, v in nb.items()}))
        for _ in range(8):
            s.live(f'click {CONSTR_S_UP[0]} {CONSTR_S_UP[1]}', 'sleep 0.35')
        s.shot('build-panel', park=(400, 560))
        s.live(f'click {BARRACK[0]} {BARRACK[1]}', 'sleep 1')
        for _ in range(2):
            s.live(f'click {SCHOOL_S_UP[0]} {SCHOOL_S_UP[1]}', 'sleep 0.35')
        s.shot('barrack-panel', park=(400, 560))
        meta['beforeExit'] = prov_snapshot(s)['by']
        to_realm(s)
        meta['units'] = s.state()['units']
        milestone(s, D, meta, 'c0')
        meta['mem'] = day_snap(s.mem)
    except Exception as e:
        meta['err'] = repr(e)
        s.shot('err', park=(400, 560))
    finally:
        finish(s, D, meta)


def chunk(sid, src, js, body):
    """Кусок: «до» = src (с правкой js, если есть) → Load → трасса суток → body(s, D, meta) → finish."""
    D = fresh(sid)
    if js:
        edit_tsg(src, D / 'before.tsg', js)
    else:
        put(src, D / 'before.tsg')
    s = load_session(f's49-{sid}-{tag()}', D / 'before.tsg')
    meta = dict(id=sid, src=str(Path(src).relative_to(MAIN)), edited=js, err=None, steps=[])
    meta['loaded'] = dict(day=s.day(), rng=rng(s.mem))
    tr = DayTracer(s.mem, D / 'day.jsonl')
    try:
        body(s, D, meta)
    except GameEnd as e:
        meta['gameEnd'] = e.args[0]
    except Exception as e:
        meta['err'] = repr(e)
        try:
            s.shot('err', park=(400, 560))
        except Exception:
            pass
    finally:
        finish(s, D, meta, tr)


def c1():
    """Load c0 (темп 200 мс/сутки) → отряд 25 → Attack 32 → время до прихода к входу 32 (вехи каждые 10 суток)."""
    def body(s, D, meta):
        src = D / 'before.tsg'
        x, y = towns(src)[25]
        tx, ty = towns(src)[TARGET]
        s.mark()
        s.live(f'move {x} {y - 3}', 'sleep 0.3', f'click {x} {y - 3}', 'sleep 0.8', f'move {tx} {ty}', 'sleep 0.5',
               f'rclick {tx} {ty}', 'sleep 1.2')
        if 'Unit CMD req' not in s.since():
            raise RuntimeError('нет окна Caravan Command Panel')
        s.shot('cmd', park=ATTACK_BTN)
        s.live(f'move {ATTACK_BTN[0]} {ATTACK_BTN[1]}', 'sleep 0.4', f'click {ATTACK_BTN[0]} {ATTACK_BTN[1]}', 'sleep 1',
               f'move {REALM_PARK[0]} {REALM_PARK[1]}', 'sleep 0.5')
        s.ev('attack', town=25, target=TARGET)
        milestone(s, D, meta, 'cmd')
        p0 = len(s.log())
        chk = {'t': 0, 'v': False}

        def arrived():
            if time.time() - chk['t'] > 0.2:
                chk['t'], chk['v'] = time.time(), 'Unit arrived to enter-position' in s.log()[p0:]
            return chk['v']
        k = 0
        while not arrived():
            d0 = s.day()
            s.run_until(lambda st: arrived() or st['day'] >= d0 + 10, label='march')
            k += 1
            milestone(s, D, meta, 'arr' if arrived() else f't{k}')
            if k > 8:
                raise RuntimeError('отряд не дошёл')
        meta['arriveLog'] = clean(s.log()[p0:])[-12:]
    chunk('c1', SC / 'c0' / 'c0.tsg', f'r.msPerDay = {MS_PER_DAY};', body)


def c2():
    """Load c1/arr (подмостки: армия ИИ в 32 = TARGET_ARMY) → вход в 32: армия ИИ людьми, боевой ИИ, бой (по кадрам) до конца
    боя (или 120 с → выход Emulate) → Realm → won.tsg."""
    def body(s, D, meta):
        src = D / 'before.tsg'
        meta['enterLog'] = to_province(s, TARGET, src)[-40:]
        snap = prov_snapshot(s)
        (D / 'province-enter.json').write_text(json.dumps(snap, separators=(',', ':')))
        meta['enter'] = dict(by=snap['by'], rng=snap['rng'], frame=snap['frame'])
        fm = FrameMen(s, D / 'frames.jsonl')
        p0 = len(s.log())
        ended = s.wait_re('Battle situation end', p0, 150)
        meta['battleEnded'] = ended
        meta['battleLog'] = clean(s.log()[p0:])[-60:]
        s.live('sleep 1')
        snap = prov_snapshot(s)
        (D / 'province-end.json').write_text(json.dumps(snap, separators=(',', ':')))
        meta['end'] = dict(by=snap['by'], rng=snap['rng'], frame=snap['frame'], flags=snap['flags'])
        if ended:
            s.wait_re('Show battlestat', p0, 10)
            s.live('sleep 1.5')
            s.shot('battlestat', park=(400, 560))
            p1 = len(s.log())
            s.live('move 400 424', 'sleep 0.3', 'click 400 424', 'sleep 1.5')
            meta['afterContinue'] = clean(s.log()[p1:])[-20:]
            if s.mem.prov():
                meta['stillInProvince'] = True
                s.live('sleep 2')
                (D / 'province-after.json').write_text(json.dumps(prov_snapshot(s), separators=(',', ':')))
        n = fm.stop()
        meta['frames'] = n
        if s.mem.prov():
            meta['exitLog'] = exit_province(s, 'escape' if ended else 'emulate')[-30:]
        meta['ownersAfter'] = owners(s.mem)
        milestone(s, D, meta, 'won')
        s.run_days(2)
        milestone(s, D, meta, 'won2')
    chunk('c2', SC / 'c1' / 'arr.tsg', f'g.empireAI[1].provinces[{TARGET}].army = {TARGET_ARMY};', body)


def c3():
    """Load c2/won2 → 25: консоль `man sunpriest 0 1`, `mannaking 100` (подмостки: у игрока нет пирамиды и жрецов) → Realm →
    prespell.tsg → 25: жрец щелчком, Delete (кнопка 1 = Sun2 «Arms of the Father» на себя) → 12 с → Realm → spell.tsg."""
    def body(s, D, meta):
        src = D / 'before.tsg'
        to_province(s, 25, src)
        s.live('sleep 1')
        view1(s)
        before = set(s.prov_men())
        s.con_raw('man sunpriest 0 1', at=PRIEST_AT)
        pr = new_men(s, before)
        if len(pr) != 1:
            raise RuntimeError(f'жрец: {pr}')
        meta['priest'] = pr[0]
        s.con_raw('mannaking 100', at=(400, 560))
        to_realm(s)
        milestone(s, D, meta, 'prespell')
        to_province(s, 25, src)
        s.live('sleep 1.5')
        view1(s)
        man = s.mem.men({pr[0]}, fields={'xp', 'hp', 'x', 'y', 'bonus', 'mode'})[pr[0]]
        meta['priestBefore'] = man
        tries = []
        for k in range(3):
            f0 = s.mem.frame()
            pt = select_man(s, pr[0], k)
            s.live(f'key {KEYS[1]}', 'sleep 12')
            mana = day_snap(s.mem)['mana'][0]
            tries.append(dict(frame=f0, frameAfter=s.mem.frame(), key=KEYS[1], screen=pt, mana=mana))
            if mana[0] != 100:
                break
        meta['cast'] = tries
        meta['priestAfter'] = s.mem.men({pr[0]}, fields={'xp', 'hp', 'x', 'y', 'bonus', 'mode'})[pr[0]]
        meta['manaAfter'] = day_snap(s.mem)['mana'][0]
        s.shot('cast', park=(400, 560))
        to_realm(s)
        milestone(s, D, meta, 'spell')
    chunk('c3', SC / 'c2' / 'won2.tsg', None, body)


def c4():
    """Load c3/spell → время до 1420/07/04 (год от старта), вехи каждые 40 суток."""
    def body(s, D, meta):
        end = 518058 + 365
        k = 0
        while s.day() < end:
            d0 = s.day()
            s.run_until(lambda st: st['day'] >= min(end, d0 + 40), label='year')
            k += 1
            milestone(s, D, meta, 'y1' if s.day() >= end else f'm{k:02d}')
    chunk('c4', SC / 'c3' / 'spell.tsg', None, body)


def c5():
    """Сохранение порта → Load эталоном (сценарий «е»): Load port.tsg (порт: y1 + 30 суток, пишет tests/playthrough) → 30 суток."""
    src = SC / 'c5' / '_port.tsg'
    if not src.exists():
        raise SystemExit(f'нет {src}: сначала PLAY_WRITE=1 npx vitest run tests/playthrough/p3-c5-port-save.test.ts')
    tmp = SC / '_port-c5.tsg'
    shutil.copyfile(src, tmp)

    def body(s, D, meta):
        d0 = s.day()
        s.run_until(lambda st: st['day'] >= d0 + 30, label='port-save')
        milestone(s, D, meta, 'p30')
    chunk('c5', tmp, None, body)
    shutil.copyfile(tmp, SC / 'c5' / '_port.tsg')


def c6():
    """Load c4/y1 → годы консолью `date` (+1 год за раз) и сутки после каждого прыжка; конец — сутками через 1424/07/04
    (миссия 1 «Mystery of Nine Hills»: брифинг) → end.tsg (5 лет от старта)."""
    def body(s, D, meta):
        for y in (1421, 1422, 1423):
            s.date(y, 7, 1)
            milestone(s, D, meta, f'j{y}')
            d0 = s.day()
            s.run_until(lambda st: st['day'] >= d0 + 20, label=f'after {y}')
            milestone(s, D, meta, f'j{y}-20')
        s.date(1424, 6, 18)
        milestone(s, D, meta, 'j1424')
        end = 519883 + 3  # 1424/07/07
        s.run_until(lambda st: st['day'] >= end, label='mission 1')
        milestone(s, D, meta, 'end')
        meta['missionstat'] = s.con_raw('missionstat', wait=1.5)
    chunk('c6', SC / 'c4' / 'y1.tsg', None, body)


def c7():
    """Load c6/end (1424/07/08) → сутки до брифинга миссии 2 «Gardens of Death» (TimeCond 1424/09/13 = взятие 32 + 5 лет; этап 13
    missionstat) и ещё 3 суток → m2.tsg; `missionstat`. Без `date` — время идёт само (у этапа 28 сцена m2 — `date 1424 9 10`)."""
    def body(s, D, meta):
        end = 519932 + 3  # 1424/09/16
        k = 0
        while s.day() < end:
            d0 = s.day()
            s.run_until(lambda st: st['day'] >= min(end, d0 + 30), label='mission 2')
            k += 1
            milestone(s, D, meta, 'm2' if s.day() >= end else f'n{k}')
        meta['missionstat'] = s.con_raw('missionstat', wait=1.5)
    chunk('c7', SC / 'c6' / 'end.tsg', None, body)


def b32():
    """Бой в 32 БЕЗ подмостков (хвост критерия 7 этапа 30): Load c1/arr как есть (24 воина у входа 32, армия Axocopan своя) →
    правый клик по 32 → боевой ИИ без приказов до «Battle situation end» (кадры провинции — frames.jsonl) → итоги → Realm → b32.tsg."""
    def body(s, D, meta):
        src = D / 'before.tsg'
        meta['enterLog'] = to_province(s, TARGET, src)[-40:]
        snap = prov_snapshot(s)
        (D / 'province-enter.json').write_text(json.dumps(snap, separators=(',', ':')))
        meta['enter'] = dict(by=snap['by'], rng=snap['rng'], frame=snap['frame'])
        fm = FrameMen(s, D / 'frames.jsonl')
        p0 = len(s.log())
        ended = s.wait_re('Battle situation end', p0, 900)
        meta['battleEnded'] = ended
        meta['battleLog'] = clean(s.log()[p0:])[-60:]
        s.live('sleep 1')
        snap = prov_snapshot(s)
        (D / 'province-end.json').write_text(json.dumps(snap, separators=(',', ':')))
        meta['end'] = dict(by=snap['by'], rng=snap['rng'], frame=snap['frame'], flags=snap['flags'])
        if ended:
            s.wait_re('Show battlestat', p0, 10)
            s.live('sleep 1.5')
            s.shot('battlestat', park=(400, 560))
            p1 = len(s.log())
            s.live('move 400 424', 'sleep 0.3', 'click 400 424', 'sleep 1.5')
            meta['afterContinue'] = clean(s.log()[p1:])[-20:]
        meta['frames'] = fm.stop()
        if s.mem.prov():
            meta['exitLog'] = exit_province(s, 'escape' if ended else 'emulate')[-30:]
        meta['ownersAfter'] = owners(s.mem)
        milestone(s, D, meta, 'b32')
    chunk('b32', SC / 'c1' / 'arr.tsg', None, body)

ENTER_FIELDS = {'x', 'y', 'sub', 'building', 'dir', 'doing', 'mode', 'status', 'realMode', 'hp', 'tribe', 'caste', 'prov'}


class ProvMen:
    """Этап 49: по кадрам провинции — все люди текущей провинции (клетка, подклетка, постройка, направление, doing, mode, status,
    realMode) — снимок, пока счётчик кадров стоял (как Tracer/FrameMen)."""

    def __init__(self, s, path, period=0.002):
        import threading
        self.s, self.path, self.period = s, Path(path), period
        self.rows, self.stop_ev = {}, threading.Event()
        self.th = threading.Thread(target=self._run, daemon=True)
        self.th.start()

    def _run(self):
        m = self.s.mem
        while not self.stop_ev.is_set():
            try:
                f1 = m.frame()
                P = m.prov()
                r = rng(m)
                men = {i: v for i, v in m.men(fields=ENTER_FIELDS).items() if P and v['prov'] == P['ptr']} if P else {}
                f2 = m.frame()
            except OSError:
                break
            if f1 == f2 and P and f1 not in self.rows:
                for v in men.values():
                    v.pop('prov', None)
                self.rows[f1] = dict(f=f1, t=round(time.time(), 4), rng=r, men=men)
            time.sleep(self.period)

    def stop(self):
        self.stop_ev.set()
        self.th.join(5)
        with open(self.path, 'w') as fo:
            for f in sorted(self.rows):
                fo.write(json.dumps(self.rows[f], separators=(',', ':')) + '\n')
        return len(self.rows)


def enter_exit(sid, src, stay=6.0, prov=25):
    """Этап 49: Load src → правый клик по prov (25; e3 — 32: 25 к 1424 у племени 7) → трасса людей провинции по кадрам (trace.jsonl) → stay с → Escape → Realm → exit.tsg.
    Расстановка людей при входе и доигрывание приказов при выходе (этапы 39, 50) — против порта побитово по людям."""
    def body(s, D, meta):
        tr = ProvMen(s, D / 'trace.jsonl')
        for k in range(3):   # e3 (c6/end): первый правый клик после Load не дал входа — повтор
            try:
                meta['enterLog'] = to_province(s, prov, D / 'before.tsg')[-20:]
                break
            except RuntimeError:
                meta.setdefault('enterRetry', []).append(k)
                s.shot(f'enter-retry-{k}')
        else:
            raise RuntimeError(f'не вошли в {prov} за 3 попытки')
        time.sleep(stay)
        meta['frameAtEscape'] = s.mem.frame()
        to_realm(s)
        meta['frames'] = tr.stop()
        meta['province'] = prov
        milestone(s, D, meta, 'exit')
    chunk(sid, src, None, body)


def e1():
    """Вход в 25 и выход посреди стройки (c1/t1: лесопилка строится, рабы носят) → exit.tsg; трасса людей по кадрам."""
    enter_exit('e1', SC / 'c1' / 't1.tsg')


def e2():
    """Вход в 25 и выход через год (c4/y1: лесопилка достроена, казарма обучила) → exit.tsg; трасса людей по кадрам."""
    enter_exit('e2', SC / 'c4' / 'y1.tsg')


def e3():
    """Вход в 32 и выход через 5 лет (c6/end: 25 к 1424 отошла племени 7 после «Starving» — у игрока только 32, взятая в c2)
    → exit.tsg; трасса людей по кадрам."""
    enter_exit('e3', SC / 'c6' / 'end.tsg', prov=TARGET)


def manifest():
    rows = []
    for p in sorted(SC.rglob('*')):
        if p.is_file() and '_in' not in p.parts:
            rows.append(f'{sha(p)}  {p.relative_to(MAIN)}')
    MANIFEST.write_text('\n'.join(rows) + '\n')
    log(f'{len(rows)} файлов → {MANIFEST}')


TASKS = dict(c0=c0, c1=c1, c2=c2, c3=c3, c4=c4, c5=c5, c6=c6, c7=c7, b32=b32, e1=e1, e2=e2, e3=e3)

if __name__ == '__main__':
    args = sys.argv[1:]
    if not args or args == ['list']:
        print('\n'.join(f'{k}: {v.__doc__.splitlines()[0]}' for k, v in TASKS.items()))
    elif args == ['manifest']:
        manifest()
    else:
        for a in args:
            stop_check()
            log(f'=== {a}')
            TASKS[a]()
