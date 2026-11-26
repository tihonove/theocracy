#!/usr/bin/env python3
"""Съёмка поздней игры с эталона (этап 28, кусок К1): по сцене на миссию 2–12 Prophecy — «до» и прогон до события миссии.

  python3 -I stages/28-verify-late/src/late_oracle.py <сцена…>   # каждая сцена — два сеанса эталона (под блокировкой этапа 0)
  python3 -I stages/28-verify-late/src/late_oracle.py list
  python3 -I stages/28-verify-late/src/late_oracle.py slice [сцена…] # срезы → out/records/<сцена>.json
  python3 -I stages/28-verify-late/src/late_oracle.py manifest      # → out/manifest-late.sha256

Сцена = база (сохранение эталона этапов 12/13 или своей сцены) + правка .tsg кодеком порта (только темп и явные подмостки) →
сеанс «prep»: Load → консоль (`owner`, `man`, `date`) → сохранение `before.tsg` → сеанс «run»: Load before.tsg (ГСЧ (0, 42))
→ шаги (сутки до условия, `date`, вход в провинцию и выход) с трассой по суткам из памяти (`day.jsonl`: ГСЧ, обработчик миссий,
владельцы, казна/отношения/ИИ/мана племён, отряды Realm) и событиями (окна-свитки с обработчиком в момент, автовход по
брифингу и вход по щелчку — снимок людей провинции, выход — окна итога) → `after.tsg`.
Записи — ~/workspace/theocracy/work/28-verify-late/scenes/<сцена>/. Память игры только читается.

Помощники сеанса и чтения памяти — llib.py (копия plib.py этапа 13 = mlib.py этапа 12); куски ниже скопированы из
stages/12-missions/src/mission_oracle.py и stages/13-playthrough/src/play_oracle.py (чужой src не импортируем).
"""
import hashlib, json, os, re, shutil, struct, subprocess, sys, time
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
from llib import *  # noqa: E402,F401

SC = WORK / 'scenes'
OUT = REPO / 'stages/28-verify-late/out'
MANIFEST = OUT / 'manifest-late.sha256'
W12 = MAIN / 'work/12-missions/scenarios'
W13 = MAIN / 'work/13-playthrough/play'

PAUSE_BTN = (277, 13)
DIP_OK = (408, 387)
BRIEF_OK = (463, 537)
NOISE = re.compile(r'^(dspshim|MLBPhase|Setup VOConsole|Console: ExtiKey|SinglePalette|MultiPalette|Make MultiPalette|Font Palette|'
                   r'Radar|Constructing radar|Destructing radar|Set View|Tent-Placer|Coord1|no movie found)')
TS = re.compile(r'^\[\s*[\d.]+\] ', re.M)
MS_PER_DAY = 200        # подмостки: темп (только скорость показа)


def D(y, m, d):
    """Номер суток: год·365 + (месяц−1)·20 + (день−1)."""
    return y * 365 + (m - 1) * 20 + (d - 1)


def ymd(n):
    y, r = divmod(n, 365)
    return y, r // 20 + 1, r % 20 + 1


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


def towns():
    """Город провинции i → точка экрана (x, y + 23) (этап 10: карта Realm с (0, 23)); города одинаковы во всех партиях."""
    global _towns
    if _towns is None:
        c = node_json('peek-tsg.ts', W12 / 'start' / 't01.tsg', 'r.crosses.items.map(c=>[c.province, c.fields[0], c.fields[1]])')
        _towns = {p: (x, y + 23) for p, x, y in c}
    return _towns


class GameEnd(Exception):
    pass


def clean(text):
    return [l for l in text.splitlines() if l.strip() and not NOISE.match(l)]


# ---------------------------------------------------------------- трасса по суткам (копия play_oracle.py этапа 13)
def day_snap(m):
    a = ai_state(m)
    mana = [list(struct.unpack('<5i', m.read(tp + 0x34, 20))) for tp in tribes_ptrs(m)[:8]]
    return dict(**a, mana=mana, units=realm_state(m)['units'], mh=mh_state(m))


class DayTracer:
    """На каждую новую дату Realm — первый устойчивый снимок (два чтения подряд равны): ГСЧ + day_snap. Снимок с датой D —
    после суточного шага дня D−1 (этап 11)."""

    def __init__(self, mem, path, period=0.003, extra=None):
        import threading
        self.mem, self.path, self.period, self.extra = mem, Path(path), period, extra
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
                        if self.extra:
                            a['extra'] = self.extra(self.mem)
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


def prov_watch(provs):
    """Трасса суток (К2): по провинции — число людей в списках по племенам (prov_lists: отряды с членами + одиночки, живые и
    мёртвые) и запас построек провинции (Σ stock по 7 ресурсам). → fn(mem) для DayTracer(extra=…)."""
    def f(m):
        R = m.u32(REALM_PTR)
        pp = coll(m, R + 0x1468)
        bl = m.blds()
        out = {}
        for i in provs:
            P = pp[i]
            men = {str(t): sum(len(g) for g in v['groups']) + len(v['singles']) for t, v in prov_lists(m, P).items()}
            st = [0] * 7
            for b in bl.values():
                if b['prov'] == P:
                    st = [a + x for a, x in zip(st, b['stock'])]
            out[str(i)] = dict(men=men, stock=st)
        return out
    return f


# ---------------------------------------------------------------- сеанс
class LS(Session):
    events = None
    lines_seen = 0
    on_enter = None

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
        row = dict(kind=kind, day=self.day(), date=fmt_day(self.day()), rng=rng(self.mem), frame=self.mem.frame(), **kw)
        self.events.append(row)
        log(f'   [{row["date"]}] {kind} {json.dumps(kw, ensure_ascii=False)[:160]}')
        return row

    def handle_stop(self, last):
        """Время встало: конец игры → GameEnd; окно-свиток (брифинг/окно миссии) → кадр, Ok (может перевести в провинцию —
        on_enter); иначе окно сообщения → OK."""
        time.sleep(0.7)
        txt = self.since()
        cl = clean(txt)
        nl = self.log().count('LINES =')
        if 'YOU WIN' in txt or 'GAME OVER' in txt:
            after_end(self, last, cl)
            raise GameEnd(last)
        if nl > self.lines_seen:
            self.lines_seen = nl
            self.live('sleep 1.5')
            self.shot(f'brief-{last}')
            lines = re.findall(r'LINES = (\d+)', txt)
            self.ev('briefing', log=cl[-25:], lines=int(lines[-1]) if lines else None, mh=self.mh())
            self.mark()
            self.live(f'move {BRIEF_OK[0]} {BRIEF_OK[1]}', 'sleep 0.3', f'click {BRIEF_OK[0]} {BRIEF_OK[1]}', 'sleep 2.5')
            if 'Shell Changed to Province Shell' in self.since():
                self.ev('autoEnter', log=clean(self.since())[-40:], mh=self.mh())
                inside(self, 'auto')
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

    def wait_re(self, rx, p0, timeout=10):
        t0 = time.time()
        while time.time() - t0 < timeout:
            if re.search(rx, self.log()[p0:]):
                return True
            time.sleep(0.1)
        return False

    def con_raw(self, cmd, at=(760, 560), wait=1.0):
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


def load_session(rid, src, idle=900):
    tmp = SC / '_in' / rid / 'save'
    shutil.rmtree(tmp.parent, ignore_errors=True)
    tmp.mkdir(parents=True)
    shutil.copyfile(src, tmp / 'save00.tsg')
    s = LS(rid, saves=tmp, idle=idle)
    s.events = []
    s.load(0)
    s.lines_seen = s.log().count('LINES =')
    return s


def tag():
    return time.strftime('%m%d-%H%M%S')


_slot = {'k': 0}


def milestone(s, Dd, meta, name):
    _slot['k'] = _slot['k'] % 9 + 1
    s.save_to(_slot['k'], Dd / f'{name}.tsg')
    row = dict(file=f'{name}.tsg', day=s.day(), date=fmt_day(s.day()), rng=rng(s.mem))
    meta.setdefault('saves', []).append(row)
    log(f'  {Dd.name}: {name} {row["date"]} rng {row["rng"]}')
    return row


# ---------------------------------------------------------------- провинция
def prov_snapshot(s):
    P = s.mem.prov()
    f1 = s.mem.frame(); r = rng(s.mem)
    men = {i: v for i, v in s.mem.men(fields={'hp', 'tribe', 'caste', 'prov', 'x', 'y', 'index', 'doing', 'nitems'}).items()
           if v['prov'] == P['ptr']}
    for v in men.values():
        v.pop('prov')
    f2 = s.mem.frame()
    by = {}
    for v in men.values():
        k = f'{v["tribe"]}:{v["caste"]}:{"alive" if v["hp"] > 0 and v["doing"] not in (2, 10) else "dead"}'
        by[k] = by.get(k, 0) + 1
    return dict(frame=[f1, f2], rng=r, flags={k: P[k] for k in P if k != 'ptr'}, by=by, men=men)


def dismiss_scrolls(s, tag):
    """Окна-свитки внутри провинции (текст старта миссии) — кадр и Ok."""
    k = 0
    while s.log().count('LINES =') > s.lines_seen and k < 4:
        s.lines_seen = s.log().count('LINES =')
        s.live('sleep 1.2')
        s.shot(f'{tag}-scroll{k}')
        s.ev('scroll', where=tag, log=clean(s.since())[-12:], mh=s.mh())
        s.live(f'move {BRIEF_OK[0]} {BRIEF_OK[1]}', 'sleep 0.3', f'click {BRIEF_OK[0]} {BRIEF_OK[1]}', 'sleep 1')
        k += 1


def inside(s, where, wait=3.0):
    """В провинции (вход щелчком или автовход): снимок сразу, окна-свитки, снимок через wait с, затем выход (Escape; окно
    выхода при чужих — Return = Escape) с окнами итога, обработчик после."""
    Dd = s.dir_scene
    snap0 = prov_snapshot(s)
    (Dd / f'province-{where}-0.json').write_text(json.dumps(snap0, separators=(',', ':')))
    s.ev('inside0', where=where, by=snap0['by'], pframe=snap0['frame'], mh=s.mh())
    dismiss_scrolls(s, where)
    s.live(f'sleep {wait}')
    dismiss_scrolls(s, where)
    snap1 = prov_snapshot(s)
    (Dd / f'province-{where}-1.json').write_text(json.dumps(snap1, separators=(',', ':')))
    s.shot(f'inside-{where}', park=(400, 560))
    s.ev('inside1', where=where, by=snap1['by'], mh=s.mh())
    out = exit_province(s)
    s.ev('exited', where=where, log=out[-40:], mh=s.mh(), owners=owners(s.mem))


def exit_province(s):
    """Escape → (окно выхода при чужих: Return = кнопка по умолчанию Escape) → [итог боя] → [окно итога миссии] → Realm."""
    s.mark()
    p0 = len(s.log())
    s.ev('exitStart')
    s.live('key Escape', 'sleep 0.8')
    if not s.wait_re(r'(Shell Restored to Realm Shell|LINES =)', p0, 2):
        s.shot('exit-window', park=(400, 560))
        s.ev('exitWindow')
        s.live('key Return')
        # в своей провинции поверх — «Do you really want to escape from this province?» (Yes / No): Return = Yes
        for k in range(3):
            if s.wait_re(r'(Shell Restored to Realm Shell|Show battlestat|LINES =|Emulated)', p0, 3):
                break
            s.shot(f'exit-confirm-{k}', park=(400, 560))
            s.ev('exitConfirm', k=k)
            if k < 2:
                s.live('key Return')
            else:
                s.live('move 398 405', 'sleep 0.5', 'down', 'sleep 0.3', 'up')
    for k in range(8):
        ok = s.wait_re(r'(Shell Restored to Realm Shell|Show battlestat|LINES =)', p0, 25)
        s.live('sleep 0.5')
        tail = s.log()[p0:]
        p0 = len(s.log())
        if not ok:
            s.shot('stuck', park=(400, 560))
            raise RuntimeError('не вышли в Realm')
        if 'GAME OVER' in tail or 'YOU WIN' in tail:
            after_end(s, s.day(), clean(tail))
            raise GameEnd(s.day())
        if 'LINES =' in tail and s.log().count('LINES =') > s.lines_seen:
            s.live('sleep 1.5')
            s.shot(f'outcome-{k}')
            s.lines_seen = s.log().count('LINES =')
            lines = re.findall(r'LINES = (\d+)', tail)
            s.ev('outcome', log=clean(tail)[-20:], lines=int(lines[-1]) if lines else None, mh=s.mh())
            s.live(f'move {BRIEF_OK[0]} {BRIEF_OK[1]}', 'sleep 0.3', f'click {BRIEF_OK[0]} {BRIEF_OK[1]}', 'sleep 1')
            continue
        if 'Show battlestat' in tail:
            s.live('sleep 1.5')
            s.shot(f'battlestat-{k}', park=(400, 560))
            s.ev('battlestat', log=clean(tail)[-20:])
            s.live('move 400 424', 'sleep 0.3', 'click 400 424', 'sleep 1')
            continue
        if 'Shell Restored to Realm Shell' in tail:
            s.live('sleep 1')
            if s.log().count('LINES =') > s.lines_seen:
                continue
            break
    s.live('sleep 1.5', f'move {REALM_PARK[0]} {REALM_PARK[1]}', 'sleep 0.5')
    return clean(s.since())


def enter_province(s, i):
    """Правый клик по городу i; окно миссии перед входом (свиток) — кадр, Ok."""
    x, y = towns()[i]
    s.mark()
    p0 = len(s.log())
    s.ev('enterClick', prov=i, mh=s.mh(), owners=owners(s.mem))
    s.live(f'move {x} {y}', 'sleep 0.3', f'rclick {x} {y}')
    s.wait_re('(Shell Changed to Province Shell|LINES =)', p0, 30)
    if re.search('LINES =', s.log()[p0:]) and 'Shell Changed to Province Shell' not in s.log()[p0:]:
        s.live('sleep 1.5')
        s.shot(f'enter-info-{i}')
        lines = re.findall(r'LINES = (\d+)', s.log()[p0:])
        s.ev('enterInfo', prov=i, log=clean(s.log()[p0:])[-10:], lines=int(lines[-1]) if lines else None)
        s.live(f'move {BRIEF_OK[0]} {BRIEF_OK[1]}', 'sleep 0.3', f'click {BRIEF_OK[0]} {BRIEF_OK[1]}')
        s.lines_seen = s.log().count('LINES =')
    if not s.wait_re('Shell Changed to Province Shell', p0, 30):
        raise RuntimeError(f'не вошли в {i}')
    s.live('sleep 0.3')
    s.ev('entered', prov=i, log=clean(s.log()[p0:])[-60:])
    return s.since()


# ---------------------------------------------------------------- конец партии (К2, критерий 7)
def after_end(s, tag, cl):
    """Окно конца партии (YOU WIN / GAME OVER): два кадра (свиток едет — порт подбирает положение), событие gameEnd
    (обработчик, владельцы), затем Ok и что дальше (ролик/титры — Space, до главного меню): кадры и журнал — событие afterEnd."""
    s.live('sleep 2')
    s.shot(f'end-{tag}', park=REALM_PARK)
    s.live('sleep 3')
    s.shot(f'end2-{tag}', park=REALM_PARK)
    s.ev('gameEnd', log=cl[-30:], mh=s.mh(), owners=owners(s.mem))
    p0 = len(s.log())
    s.live(f'move {BRIEF_OK[0]} {BRIEF_OK[1]}', 'sleep 0.3', f'click {BRIEF_OK[0]} {BRIEF_OK[1]}', 'sleep 3')
    if s.log()[p0:].count('LINES =') == 0 and not re.search('(Inint menu|credit|movie|mpg)', s.log()[p0:], re.I):
        s.live('key Return', 'sleep 3')     # щелчок мимо — Return (кнопка по умолчанию Ok)
    for k in range(14):
        if 'Inint menu buttons' in s.log()[p0:]:
            break
        s.shot(f'after-end-{k}')
        s.live('key space', 'sleep 2.5')
    s.live('sleep 1')
    s.shot('after-end-menu')
    s.ev('afterEnd', log=clean(s.log()[p0:])[-40:], menu='Inint menu buttons' in s.log()[p0:])


# ---------------------------------------------------------------- шаги
def mission(h, i):
    return h['missions'][i - 1]


def do_step(s, st, meta):
    """Шаг сцены. ('days', n) | ('until_mission', i, поле, значение) | ('until_timer', k, поле, значение) | ('date', y, m, d) |
    ('date_rel', i, Δ) — дата = срок миссии i + Δ | ('date_timer', k, Δ) | ('owner', prov) | ('give', prov, каста, n) |
    ('enter', prov) | ('until_end', с) | ('until_spain', k) | ('kill', prov, племя)."""
    kind = st[0]
    d0 = s.day()
    if kind == 'days':
        s.run_until(lambda x: x['day'] >= d0 + st[1], label='days')
    elif kind == 'until_mission':
        _, i, f, v = st
        F = dict(day=0, complete=1, active=2, initialized=3, timeIsActive=4, finished=6)[f]
        s.run_until(lambda x: mission(s.mh(), i)[F] == v, label=f'M{i}.{f}')
    elif kind == 'until_timer':
        _, k, f, v = st
        F = dict(day=0, fired=2, armed=3)[f]
        s.run_until(lambda x: s.mh()['timers'][k][F] == v, label=f'T{k}.{f}')
    elif kind in ('date', 'date_rel', 'date_timer'):
        if kind == 'date':
            y, mo, d = st[1:]
        else:
            h = s.mh()
            base = mission(h, st[1])[0] if kind == 'date_rel' else h['timers'][st[1]][0]
            y, mo, d = ymd(base + st[2])
        out = s.con_raw(f'date {y} {mo} {d}')
        if not any('Done' in l for l in out):
            raise RuntimeError(f'date: {out}')
    elif kind == 'owner':
        x, y = towns()[st[1]]
        for dx, dy in ((0, 0), (0, 10), (-10, 5), (10, 5)):
            out = s.con_raw('owner 0', at=(x + dx, y + dy))
            if owners(s.mem)[st[1]] == 0:
                break
        else:
            raise RuntimeError(f'owner {st[1]}: {out}')
    elif kind == 'give':
        _, p, caste, n = st
        do_step(s, ('owner', p), meta)
        enter_province(s, p)
        s.live('sleep 1.5')
        dismiss_scrolls(s, f'give{p}')
        s.con_raw(f'man {caste} 0 {n}', at=(400, 300))
        dismiss_scrolls(s, f'give{p}')
        exit_province(s)
    elif kind == 'enter':
        enter_province(s, st[1])
        inside(s, f'enter{st[1]}', wait=st[2] if len(st) > 2 else 3.0)
    elif kind == 'until_end':           # время идёт до конца партии (GameEnd из handle_stop)
        s.run_until(lambda x: False, timeout=st[1], label='end')
    elif kind == 'until_spain':         # до k-й высадки испанцев (realm+0x838)
        s.spain_p0 = len(s.log())
        s.run_until(lambda x: s.mh()['spainEntered'] >= st[1], label=f'spain{st[1]}')
    elif kind == 'enter_attacked':      # вход в провинцию игрока, где высадились испанцы (по сообщению журнала): 25 или другая
        _, home, other = st
        txt = s.log()[getattr(s, 'spain_p0', 0):]
        k = txt.rfind('Under attack by the Spanish')
        name = txt[txt.rfind('[', 0, k) + 1:k] if k >= 0 else ''
        p = None if k < 0 else home if 'Halls of Freedom' in name else other
        s.ev('attacked', prov=p, name=name)
        if p is not None:
            enter_province(s, p)
            inside(s, f'enter{p}')
    elif kind == 'kill':                # подмостки: вход в провинцию, `killtribe t`, выход
        _, p, tribe = st
        enter_province(s, p)
        s.live('sleep 1.5')
        dismiss_scrolls(s, f'kill{p}')
        s.con_raw(f'killtribe {tribe}', at=(400, 300), wait=2.0)
        s.live('sleep 2')
        exit_province(s)
    else:
        raise ValueError(st)
    row = dict(step=list(st), day=s.day(), date=fmt_day(s.day()), rng=rng(s.mem), frame=s.mem.frame())
    meta['steps'].append(row)
    log(f'  шаг {st} → {row["date"]}')


# ---------------------------------------------------------------- сцены
# base — сохранение эталона; js — правка .tsg (в meta.json); prep — шаги сеанса подготовки (их итог — before.tsg);
# run — шаги прогона от Load before.tsg (трасса по суткам).
M3_EDIT_28 = ('const p = r.provinces.items[28]; p.owner = 0; '
              'const t5 = p.men[5], t0 = p.men[0]; for (const g of t5.groups) { g.leader.tribe = 0; for (const m of g.members) m.tribe = 0; t0.groups.push(g); } '
              'for (const m of t5.singles) { m.tribe = 0; t0.singles.push(m); } p.men[5] = { groups: [], singles: [] }; '
              'for (const b of p.buildings) if (b.tribe === 5) b.tribe = 0;')
WALL_EDIT = ('for (const h of [g.missions, r.missions2]) { const m = h.missions[11]; m.flags[0] = 1; m.flags[1] = 0; m.extra = [1]; }')

SCENES = {
    'm2': dict(desc='М2 Gardens of Death: поздняя партия этапа 13 (32 у игрока с 1419/09/13) — брифинг на 1424/09/13',
               base=W13 / 'c6' / 'end.tsg', prep=[('date', 1424, 9, 10)],
               run=[('until_mission', 2, 'initialized', 1), ('days', 2)]),
    'm3': dict(desc='М3 Hands of the Snake в поздней партии: 28 игроку + 10 мечников → окно активации → `date` → брифинг → автовход → выход',
               base=W13 / 'c6' / 'end.tsg', prep=[('give', 28, 'swordsman', 10)],
               run=[('days', 1), ('date_rel', 3, -2), ('until_mission', 3, 'complete', 2), ('days', 2)]),
    'm4': dict(desc='М4 The Unexpected Attack: после провала М3 (сцена m3), 28 у игрока (правка) → `date` → нападение Teotitlan, автовход',
               base=SC / 'm3' / 'after.tsg', js=M3_EDIT_28, prep=[('date_rel', 4, -2)],
               run=[('until_mission', 4, 'initialized', 1), ('days', 2)]),
    'm5': dict(desc='М5 Sons of Blood: чистый вход отрядом в 23 (arrived.tsg этапа 12) → выход Escape (провал выходом)',
               base=W12 / 'enter-23-win' / 'arrived.tsg', prep=None, run=[('enter', 23), ('days', 2)]),
    'm6': dict(desc='М6 Rise of the Beast: 43 игрока (conds/own43) → `date` → таймер Dragon1 (43 разрушена) → `date` → брифинг М6',
               base=W12 / 'conds' / 'own43.tsg', prep=[('date_timer', 1, -2)],
               run=[('until_timer', 1, 'fired', 1), ('days', 2), ('date_rel', 6, -2), ('until_mission', 6, 'initialized', 1), ('days', 2)]),
    'm6d0': dict(desc='М6, таймер Dragon0: 42 игрока (conds/own42) → `date` → окно mission06_info на 1420/07/07',
                 base=W12 / 'conds' / 'own42.tsg', prep=[('date_timer', 0, -2)],
                 run=[('until_timer', 0, 'fired', 1), ('days', 2)]),
    'm7': dict(desc='М7 Arrows of Thunder: 15 игрока (conds/own15) → `date` → брифинг М7',
               base=W12 / 'conds' / 'own15.tsg', prep=[('date_rel', 7, -2)],
               run=[('until_mission', 7, 'initialized', 1), ('days', 2)]),
    'm8': dict(desc='М8 Violated Concordance: чистый вход отрядом в 11 (arrived.tsg этапа 12) → выход Escape',
               base=W12 / 'enter-11-fail' / 'arrived.tsg', prep=None, run=[('enter', 11), ('days', 2)]),
    'm9': dict(desc='М9 Defend the province: после брифинга М9 (m11-m9/after), 38 игроку консолью → вход в 38: провинция даром, успех',
               base=W12 / 'm11-m9' / 'after.tsg', prep=[('owner', 38)], run=[('enter', 38, 4.0), ('days', 2)]),
    'm10': dict(desc='М10 Guardians of Time: 38 игрока (вход — М9 успех, 10 мечников) → `date` → нападение Iztahuacan, автовход',
                base=W12 / 'm11-m9' / 'after.tsg', prep=[('give', 38, 'swordsman', 10), ('date_rel', 10, -2)],
                run=[('until_mission', 10, 'initialized', 1), ('days', 2)]),
    'm10f': dict(desc='М10, ветка «38 не у игрока»: m11-m9/after → `date` → М9 провал молча, 38 → Iztahuacan',
                 base=W12 / 'm11-m9' / 'after.tsg', prep=[('date_rel', 10, -2)],
                 run=[('until_mission', 10, 'initialized', 1), ('days', 2)]),
    'm11': dict(desc='М11 The Mountain Fortress: после брифинга М11 (m11-m9/after), 2 игроку консолью → вход: подкрепление, герой → выход',
                base=W12 / 'm11-m9' / 'after.tsg', prep=[('owner', 2)], run=[('enter', 2), ('days', 2)]),
    'm12': dict(desc='М12 WallChecker: правка «стена разрушена» (complete 1, флаг 1) → сутки: перезарядка → вход в 2: стена сразу снесена',
                base=W12 / 'm11-m9' / 'after.tsg', js=WALL_EDIT, prep=[('owner', 2)], run=[('days', 1), ('enter', 2), ('days', 2)]),
    # ---- К2: победа и поражение (критерий 7), голод (8), испанцы и захват пустой провинции (9)
    'win': dict(desc='Победа: 6-я высадка испанцев (spain-win/L6-pre этапа 12, испанцы перебиты на 1–5) → YOU WIN, Ok → титры → меню',
                base=W12 / 'spain-win' / 'L6-pre.tsg', prep=None, run=[('until_end', 900)], watch=[25]),
    'lose-aztec': dict(desc='Поражение AZTEC: в 25 все убиты (defeat-aztec/killed этапа 12) → 10 суток → 25 нейтралам → GAME OVER, Ok → меню',
                       base=W12 / 'defeat-aztec' / 'killed.tsg', prep=None, run=[('until_end', 600)], watch=[25]),
    'lose-spain-end': dict(desc='Поражение SPAIN естественным путём: после бегства из 25 (сцена lose-spain, after.tsg) у игрока только отряд Realm (114) — голод в пути до конца партии',
                           base=SC / 'lose-spain' / 'after.tsg', prep=None, run=[('until_end', 2400)], watch=[25]),
    'spain-closed': dict(desc='Высадка 1 в 25 без входа игрока (spain-win/L1-pre): время стоит (осада запирает время) — прогон обрывается «время не идёт»',
                         base=W12 / 'spain-win' / 'L1-pre.tsg', prep=None, run=[('until_spain', 1), ('days', 30)], watch=[25]),
    'lose-spain': dict(desc='Поражение SPAIN: высадка 1 (spain-win/L1-pre) → вход в 25 → бегство (окно выхода, подтверждение)',
                       base=W12 / 'spain-win' / 'L1-pre.tsg', prep=None, run=[('until_spain', 1), ('enter', 25), ('days', 5)], watch=[25]),
    'famine': dict(desc='Голод (pt-famine): новая партия (start/t01 этапа 12) без действий игрока до конца партии',
                   base=W12 / 'start' / 't01.tsg', prep=None, run=[('until_end', 3000)], watch=[25]),
    'landing2': dict(desc='Высадки испанцев при двух провинциях игрока из таблицы {15, 25, 32, 5}: spain-win/L1-pre → `owner 0` над 5 (155 человек) → высадка 1 → вход в атакованную, бегство → высадка 2',
                     base=W12 / 'spain-win' / 'L1-pre.tsg', prep=[('owner', 5)],
                     run=[('until_spain', 1), ('enter_attacked', 25, 5), ('days', 2), ('until_spain', 2), ('enter_attacked', 25, 5),
                          ('days', 2)], watch=[25, 5]),
    'capture-empty': dict(desc='Захват пустой провинции игрока ИИ: near.tsg этапа 11 (отряд Axocopan 295 в сутках от 25) → `owner 0` над 24 → в 25 `killtribe 0` → сутки',
                          base=MAIN / 'work/11-ai/scenarios/attack-player-empty2/near.tsg', prep=[('owner', 24), ('kill', 25, 0)],
                          run=[('days', 4)], watch=[25, 24]),
}


def fresh(sid):
    Dd = SC / sid
    shutil.rmtree(Dd, ignore_errors=True)
    Dd.mkdir(parents=True)
    return Dd


def finish(s, Dd, meta, name, tr=None):
    if tr:
        tr.stop()
        meta['missed'] = tr.missed
    meta['events'] = s.events
    try:
        s.quit()
    finally:
        put(s.dir / 'game.log', Dd / f'{name}-game.log')
        put(s.dir / 'game.tlog', Dd / f'{name}-game.tlog')
        for p in s.dir.glob('*.png'):
            put(p, Dd / f'{name}-{p.name}')
        meta['run'] = str(s.dir.relative_to(MAIN))
        (Dd / f'{name}.json').write_text(json.dumps(meta, ensure_ascii=False, indent=1) + '\n')
    log('OK' if not meta.get('err') else f'FAIL {meta["err"]}', Dd.name, name)


def session(sid, Dd, name, src, steps, trace):
    s = load_session(f's28-{sid}-{name}-{tag()}', src)
    s.dir_scene = Dd
    meta = dict(id=sid, phase=name, src=str(Path(src).relative_to(MAIN)), err=None, steps=[])
    meta['loaded'] = dict(day=s.day(), date=fmt_day(s.day()), rng=rng(s.mem), mh=s.mh())
    w = SCENES[sid].get('watch')
    tr = DayTracer(s.mem, Dd / 'day.jsonl', extra=prov_watch(w) if w else None) if trace else None
    try:
        for st in steps:
            stop_check()
            do_step(s, st, meta)
        milestone(s, Dd, meta, 'before' if name == 'prep' else 'after')
    except GameEnd as e:
        meta['gameEnd'] = e.args[0]
    except Exception as e:
        meta['err'] = repr(e)
        try:
            s.shot('err', park=(400, 560))
        except Exception:
            pass
    finally:
        finish(s, Dd, meta, name, tr)
    return meta


def run_scene(sid):
    sc = SCENES[sid]
    reuse = os.environ.get('REUSE_PREP') and (SC / sid / 'before.tsg').exists() and (SC / sid / 'prep.json').exists()
    if reuse:                       # REUSE_PREP=1 — только прогон от готового before.tsg (prep не трогаем)
        Dd = SC / sid
        for p in Dd.iterdir():
            if p.name.startswith('run') or p.name.startswith('province-') or p.name in ('day.jsonl', 'after.tsg'):
                p.unlink()
        session(sid, Dd, 'run', Dd / 'before.tsg', sc['run'], True)
        return
    Dd = fresh(sid)
    js = f'r.msPerDay = {MS_PER_DAY};' + (sc.get('js') or '')
    edit_tsg(sc['base'], Dd / 'base.tsg', js)
    (Dd / 'scene.json').write_text(json.dumps(dict(id=sid, desc=sc['desc'], base=str(Path(sc['base']).relative_to(MAIN)),
                                                   edited=js, prep=sc['prep'], run=sc['run']), ensure_ascii=False, indent=1) + '\n')
    if sc['prep']:
        m = session(sid, Dd, 'prep', Dd / 'base.tsg', sc['prep'], False)
        if m.get('err') or not (Dd / 'before.tsg').exists():
            log(f'FAIL prep {sid}')
            return
    else:
        put(Dd / 'base.tsg', Dd / 'before.tsg')
    session(sid, Dd, 'run', Dd / 'before.tsg', sc['run'], True)


# ---------------------------------------------------------------- срезы
def fnv(t):
    h = 0x811c9dc5
    for ch in t.encode():
        h = ((h ^ ch) * 0x01000193) & 0xffffffff
    return f'{h:08x}'


def ai_key(tribes):
    """Канон ИИ (порт считает так же — port/tests/lib/late.ts): племена 1…7 «state,lastGrowthTime;строки[0:5]» через «|»."""
    out = []
    for t in tribes[1:8]:
        a = t.get('ai')
        out.append('-' if not a else f'{a["state"]},{a["lastGrowthTime"]};' + ';'.join(','.join(str(v) for v in r[:5]) for r in a['provs']))
    return fnv('|'.join(out))


def rel_key(tribes):
    return fnv('|'.join(','.join(str(v) for v in t['relation'] + t['modification']) for t in tribes[:8]))


def unit_rows(units):
    return [[u['armies'], u['tribe'], u['prov'] if u['prov'] is not None else -1, u['town'] if u['town'] is not None else -1,
             u['men']] for u in units]


def slice_scene(sid):
    Dd = SC / sid
    sc = json.loads((Dd / 'scene.json').read_text())
    run = json.loads((Dd / 'run.json').read_text())
    prep = json.loads((Dd / 'prep.json').read_text()) if (Dd / 'prep.json').exists() else None
    daily = []
    for l in (Dd / 'day.jsonl').read_text().splitlines():
        r = json.loads(l)
        daily.append(dict(day=r['day'], rng=[r['rng']['count'], r['rng']['x']], owners=r['owners'],
                          jewel=[t['jewel'] for t in r['tribes'][:8]], mana=r['mana'], rel=rel_key(r['tribes']),
                          ai=ai_key(r['tribes']), units=unit_rows(r['units']), mh=r['mh'], **({'extra': r['extra']} if 'extra' in r else {})))
    def ev(e):
        keep = {k: e[k] for k in ('kind', 'day', 'frame', 'pframe', 'rng', 'lines', 'where', 'prov', 'by', 'mh', 'owners', 'cmd', 'menu') if k in e}
        if e['kind'] in ('inside0', 'inside1'):  # предметы на земле (cMitemObj, племя 9): клетки из снимка провинции
            pj = Dd / f"province-{e['where']}-{e['kind'][-1]}.json"
            if pj.exists():
                men = json.loads(pj.read_text())['men'].values()
                keep['items'] = sorted([m['x'], m['y']] for m in men if m['tribe'] == 9 and m['hp'] > 0)
        if 'log' in e:
            keep['log'] = [l for l in e['log'] if re.search(r'(?i)mission|initializ|activat|put |add man|dragon|destruct|'
                                                         r'captur|lines|spain|escape|battle|surrend|lost|hero|wall|owner|win|game over|menu|credit|mpg|starv|unit', l)][-25:]
        return keep
    rec = dict(id=sid, desc=sc['desc'], base=sc['base'], edited=sc['edited'], prepSteps=prep and prep['steps'],
               prepEvents=prep and [ev(e) for e in prep['events'] if e['kind'] != 'console' or 'date' in e.get('cmd', '')],
               loaded=run['loaded'], steps=run['steps'], events=[ev(e) for e in run['events']], missed=run.get('missed'),
               err=run.get('err'), gameEnd=run.get('gameEnd'), saves=run.get('saves'), daily=daily)
    OUT.joinpath('records').mkdir(parents=True, exist_ok=True)
    p = OUT / 'records' / f'{sid}.json'
    p.write_text(json.dumps(rec, ensure_ascii=False, separators=(',', ':')) + '\n')
    log(f'{p}: {len(daily)} суток, {len(rec["events"])} событий, {p.stat().st_size} байт')


LAB = REPO / 'port/states/battles'


def lab_desc(sid):
    """Описание состояния лаборатории port/states/battles/late-<сцена>.json (формат OracleDesc, как magic/* этапа 27):
    X — before.tsg («до события миссии»), after — after.tsg (после события)."""
    Dd = SC / sid
    sc = json.loads((Dd / 'scene.json').read_text())
    files = {'X': Dd / 'before.tsg', 'after': Dd / 'after.tsg'}
    d = dict(name=f'late/{sid}', description=f'Этап 28: {sc["desc"]}. X — сохранение эталона перед событием миссии '
                                             f'(before.tsg), after — после прогона эталона.',
             origin='oracle', recreate=f'python3 -I stages/28-verify-late/src/late_oracle.py {sid} && '
                                       f'python3 -I stages/28-verify-late/src/late_oracle.py lab {sid}',
             files={k: dict(file=str(p.relative_to(MAIN / 'work')), sha256=sha(p)) for k, p in files.items() if p.exists()})
    LAB.mkdir(parents=True, exist_ok=True)
    (LAB / f'late-{sid}.json').write_text(json.dumps(d, ensure_ascii=False, indent=1) + '\n')
    log(f'late/{sid}: {list(d["files"])}')


def manifest():
    rows = []
    for p in sorted(SC.rglob('*')):
        if p.is_file() and '_in' not in p.parts:
            rows.append(f'{sha(p)}  {p.relative_to(MAIN)}')
    MANIFEST.write_text('\n'.join(rows) + '\n')
    log(f'{len(rows)} файлов → {MANIFEST}')


def loot_m5():
    """М5 (предметы победы у (150,150)): снимки эталона этапа 12 С13 enter-23-win (вход отрядом, консоль `killtribe all`, `win`)
    — клетки людей игрока при входе (кадр 1, misi005 + отряд) и предметы на земле после Ok → out/records/m5-loot.json."""
    D = W12 / 'enter-23-win'
    pe = json.loads((D / 'province-enter.json').read_text())
    pa = json.loads((D / 'province-after-ok.json').read_text())
    pos = lambda d, t: sorted([m['x'], m['y'], m['caste']] for m in d['men'].values() if m['tribe'] == t and m['hp'] > 0)
    rec = dict(id='m5-loot', src={f: sha(D / f) for f in ('arrived.tsg', 'province-enter.json', 'province-after-ok.json')},
               base=str((D / 'arrived.tsg').relative_to(MAIN)), cmds=['killtribe all', 'win'],
               enterFrame=pe['frame'], menAtEnter=pos(pe, 0), afterOkFrame=pa['frame'],
               items=[[m['x'], m['y'], m['index']] for m in pa['men'].values() if m['tribe'] == 9 and m['hp'] > 0])
    p = OUT / 'records' / 'm5-loot.json'
    p.write_text(json.dumps(rec, ensure_ascii=False, separators=(',', ':')) + '\n')
    log(f'{p}: {len(rec["menAtEnter"])} людей игрока, {len(rec["items"])} предметов')


if __name__ == '__main__':
    args = sys.argv[1:]
    if not args or args == ['list']:
        print('\n'.join(f'{k}: {v["desc"]}' for k, v in SCENES.items()))
    elif args[0] == 'loot':
        loot_m5()
    elif args[0] == 'manifest':
        manifest()
    elif args[0] == 'lab':
        for a in args[1:] or [p.name for p in sorted(SC.iterdir()) if (p / 'before.tsg').exists()]:
            lab_desc(a)
    elif args[0] == 'slice':
        for a in args[1:] or [p.name for p in sorted(SC.iterdir()) if (p / 'run.json').exists()]:
            slice_scene(a)
    else:
        for a in args:
            stop_check()
            log(f'=== {a}')
            run_scene(a)
