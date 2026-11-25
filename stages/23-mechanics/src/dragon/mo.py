#!/usr/bin/env python3
"""Копия stages/12-missions/src/mission_oracle.py (этап 23, дракон: сеанс, вход в провинцию, консоль, правка .tsg; задачи этапа 12
здесь не запускаются — свои в dragon_oracle.py). Съёмка миссий Prophecy, испанцев, победы и поражения с эталона (этап 12, кусок Б).

  python3 -I stages/12-missions/src/mission_oracle.py <задача…>   # каждая задача — свой живой сеанс эталона (под блокировкой этапа 0)
  python3 -I stages/12-missions/src/mission_oracle.py list
  python3 -I stages/12-missions/src/mission_oracle.py manifest     # → out/manifest-scenarios.sha256

Записи — ~/workspace/theocracy/work/12-missions/scenarios/<id>/: before.tsg, вехи *.tsg, mh.jsonl (обработчик миссий из памяти
на каждую дату Realm: mlib.MissionTracer), missionstat-*.txt (ответ консоли как есть), game.log, кадры *.png, meta.json.
Подмостки — консоль Realm (`owner 0`, `date`), консоль провинции (`man`, `killtribe`) и правка .tsg кодеком порта (edit-tsg.ts);
всё записано в meta.json. Память игры только читается.
"""
import hashlib, json, re, shutil, struct, subprocess, sys, time
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
from mlib import *  # noqa: E402,F401

SC = WORK / 'scenarios'
MANIFEST = REPO / 'stages/23-mechanics/out/manifest-dragon.sha256'
B0 = MAIN / 'work/7-economy/scenarios/_setup/chain/0.tsg'      # новая партия → провинция → Realm, 1419/07/04 (518058), до 1-го тика
T01 = MAIN / 'work/12-missions/scenarios/start/t01.tsg'                                  # после первого суточного шага (миссия 1, Spain0/1 назначены)

PAUSE_BTN = (277, 13)
DIP_OK = (408, 387)
BRIEF_OK = (463, 537)
EXIT_ESCAPE, EXIT_EMULATE = (365, 331), (432, 331)
NOISE = re.compile(r'^(dspshim|MLBPhase|Setup VOConsole|Console: ExtiKey|SinglePalette|MultiPalette|Make MultiPalette|Font Palette|'
                   r'Radar|Constructing radar|Destructing radar|Set View|Tent-Placer|Coord1|no movie found)')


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
    """Город провинции i → точка экрана (x, y + 23) (этап 10: карта Realm с (0, 23))."""
    global _towns
    if _towns is None:
        c = node_json('peek-tsg.ts', B0, 'r.crosses.items.map(c=>[c.province, c.fields[0], c.fields[1]])')
        _towns = {p: (x, y + 23) for p, x, y in c}
    return _towns


class GameEnd(Exception):
    pass


def clean(text):
    return [l for l in text.splitlines() if l.strip() and not NOISE.match(l)]


def parse_missionstat(lines):
    """Строки ответа missionstat → {cur, timers: [{time, missionId, activated, initialized}], missions: [{name, …}]}."""
    out = {'cur': None, 'timers': [], 'missions': []}
    cur = None
    for l in lines:
        l = l.replace('console| ', '')
        m = re.match(r'#--- Mission Timer (\d+)', l)
        if m:
            cur = {}
            out['timers'].append(cur)
            continue
        m = re.match(r'#--- Mission \[(.*)\] status', l)
        if m:
            cur = {'name': m.group(1)}
            out['missions'].append(cur)
            continue
        m = re.match(r'\|\s*(\w+)\s*:\s*(.*?)\s*$', l)
        if m:
            k, v = m.group(1), m.group(2)
            if k == 'CurrentTime':
                out['cur'] = v
            elif cur is not None:
                cur[k] = v
    return out


def ymd(n):
    return fmt_day(n)


TS = re.compile(r'^\[\s*[\d.]+\] ', re.M)


class MS(Session):
    events = None
    on_enter = None
    outcomes = None
    outcome_frame0 = None
    exit_how = None
    lines_seen = 0

    def log(self):
        """game.tlog без меток времени (позиции since() — в этом же тексте)."""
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

    def handle_stop(self, last, D):
        """Время встало само: брифинг (свиток) → кадр, Ok; конец игры → кадр, GameEnd; иначе окно сообщения → OK."""
        time.sleep(0.7)
        txt = self.since()
        cl = clean(txt)
        nl = self.log().count('LINES =')
        if 'YOU WIN' in txt or 'GAME OVER' in txt:
            self.live('sleep 2')
            self.shot(f'end-{last}')
            self.live('sleep 3')
            self.shot(f'end2-{last}')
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
                # Ok брифинга сам переводит в провинцию миссии (FUN_081fa470 в Initialize миссии)
                snap = prov_snapshot(self)
                self.shot(f'brief-prov-{last}', park=(400, 560))
                self.ev('autoEnter', log=clean(self.since())[-40:], byTribeCaste=snap['byTribeCaste'], rngInside=snap['rng'])
                (D / f'province-auto-{last}.json').write_text(json.dumps(snap, separators=(',', ':')))
                if self.on_enter:
                    self.on_enter(self, last)
                else:
                    self.ev('autoExit', log=clean(exit_province(self, 'escape'))[-30:], mh=self.mh())
            self.mark()
            return
        self.shot(f'stop-msg-{last}', park=REALM_PARK)
        self.ev('message', log=cl[-15:])
        self.live(f'move {DIP_OK[0]} {DIP_OK[1]}', 'sleep 0.3', f'click {DIP_OK[0]} {DIP_OK[1]}', 'sleep 1')
        self.mark()

    def run_until(self, pred, timeout=1500, label='', D=None):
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
                if self.log().count('LINES =') > self.lines_seen:          # окно брифинга открылось в тот же день — снять и закрыть (Ok пускает время)
                    self.handle_stop(s['day'], D)
                break
            if 'YOU WIN' in self.since() or 'GAME OVER' in self.since():
                self.handle_stop(s['day'], D)
            if s['day'] != last:
                last, tl = s['day'], time.time()
            elif time.time() - tl > max(2.5, self.ms_per_day() / 1000 * 2.5):
                log(f'   время стоит на {fmt_day(last)}')
                stuck = stuck + 1 if stuck_day == last else 1
                stuck_day = last
                if stuck > 6:
                    self.shot(f'stuck-{last}')
                    raise RuntimeError(f'время не идёт на {fmt_day(last)}')
                self.handle_stop(last, D)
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
        return self.run_until(lambda s: s['day'] >= d0 + n, **kw)

    def wait_re(self, rx, p0, timeout=10):
        """Ждать строку журнала по регулярке после позиции p0 (своё чтение журнала, без позиции wait_log сеанса)."""
        t0 = time.time()
        while time.time() - t0 < timeout:
            if re.search(rx, self.log()[p0:]):
                return True
            time.sleep(0.1)
        return False

    def con_raw(self, cmd, at=(760, 560), wait=1.0):
        """Консоль: команда → строки журнала между вводом и закрытием (многострочный ответ — строки без префикса)."""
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
        return [l.replace('console| ', '') for l in lines[k + 1:]]

    def missionstat(self, D, tag):
        lines = self.con_raw('missionstat', wait=1.5)
        (D / f'missionstat-{tag}.txt').write_text('\n'.join(lines) + '\n')
        p = parse_missionstat(lines)
        mem = self.mh()
        self.ev('missionstat', tag=tag, cur=p['cur'], memCur=fmt_day(mem['cur']))
        return p, mem

    def owner(self, prov, tribe=0):
        x, y = towns()[prov]
        for dx, dy in ((0, 0), (0, 10), (-10, 5), (10, 5)):
            out = self.con_raw(f'owner {tribe}', at=(x + dx, y + dy))
            if any('Owner now' in l or 'set owner' in l for l in out):
                break
        self.ev('owner', prov=prov, tribe=tribe, out=out[:3], owner=owners(self.mem)[prov])
        return out

    def date(self, y, mo, d):
        out = self.con_raw(f'date {y} {mo} {d}')
        self.ev('date', to=f'{y:04d}/{mo:02d}/{d:02d}', out=out[:3], realmDay=fmt_day(self.day()))
        return out

    def save_to(self, slot, dst):
        try:
            p = self.save(slot)
        except RuntimeError:
            self.shot(f'savefail-{self.day()}')
            for k in range(8):          # окна «Diplomatic Message» (несколько подряд) — OK по одному
                self.live(f'move {DIP_OK[0]} {DIP_OK[1]}', 'sleep 0.3', f'click {DIP_OK[0]} {DIP_OK[1]}', 'sleep 1')
                self.ev('dismiss', k=k)
                try:
                    p = self.save(slot)
                    break
                except RuntimeError:
                    self.shot(f'savefail{k}-{self.day()}')
            else:
                raise RuntimeError('не сохранилось и после OK')
        put(p, dst)
        return dst


def load_session(rid, src, scen=('menu',)):
    tmp = SC / '_in' / rid / 'save'
    shutil.rmtree(tmp.parent, ignore_errors=True)
    tmp.mkdir(parents=True)
    shutil.copyfile(src, tmp / 'save00.tsg')
    s = MS(rid, saves=tmp, idle=900)
    s.events = []
    s.outcomes = []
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
        meta['outcomes'] = s.outcomes
        meta['outcomeFrame0'] = s.outcome_frame0
        meta['exitHow'] = s.exit_how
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
    h = s.mh()
    row = dict(file=f'{name}.tsg', day=s.day(), date=fmt_day(s.day()), rng=rng(s.mem), spainEntered=h['spainEntered'])
    meta.setdefault('saves', []).append(row)
    log(f'  {D.name}: {name} {row["date"]}')
    return row


# ---------------------------------------------------------------- провинция
FIELDS_PROV = {'hp', 'tribe', 'caste', 'prov', 'x', 'y', 'mode', 'index', 'xp', 'leader'}


def prov_snapshot(s):
    P = s.mem.prov()
    f1 = s.mem.frame(); r = rng(s.mem)
    men = {i: v for i, v in s.mem.men(fields=FIELDS_PROV).items() if v['prov'] == P['ptr']}
    for v in men.values():
        v.pop('prov')
    lists = prov_lists(s.mem, P['ptr'])
    f2 = s.mem.frame()
    by = {}
    for v in men.values():
        k = f'{v["tribe"]}:{v["caste"]}'
        by[k] = by.get(k, 0) + 1
    return dict(frame=[f1, f2], rng=r, flags={k: P[k] for k in P if k != 'ptr'}, byTribeCaste=by, lists=lists, men=men)


def enter_province(s, i):
    x, y = towns()[i]
    s.mark()
    p0 = len(s.log())
    s.live(f'move {x} {y}', 'sleep 0.3', f'rclick {x} {y}')
    s.wait_re('(Shell Changed to Province Shell|LINES =)', p0, 30)
    if re.search('LINES =', s.log()[p0:]) and 'Shell Changed to Province Shell' not in s.log()[p0:]:
        # провинция миссии: сначала окно миссии (свиток, Ok) — снять и Ok (Ok ведёт в провинцию)
        s.live('sleep 1.5')
        s.shot(f'enter-info-{i}')
        s.ev('enterInfo', prov=i, log=clean(s.log()[p0:])[-10:])
        s.live(f'move {BRIEF_OK[0]} {BRIEF_OK[1]}', 'sleep 0.3', f'click {BRIEF_OK[0]} {BRIEF_OK[1]}')
        s.lines_seen = s.log().count('LINES =')
    if not s.wait_re('Shell Changed to Province Shell', p0, 30):
        raise RuntimeError(f'не вошли в {i}')
    return s.since()


def exit_province(s, how='escape', D=None, watch=0):
    """Escape → (окно выхода при чужих: Escape/Emulate) → [итог боя] → [окно итога миссии (свиток, Ok)] → Realm.
    watch — секунд кадров после выхода. Окна итога снимаются (outcome-N.png), кадр провинции в момент — в s.outcomes."""
    s.mark()
    p0 = len(s.log())
    s.live('key Escape', 'sleep 0.8')
    if not s.wait_re(r'(Shell Restored to Realm Shell|LINES =)', p0, 2):
        s.shot('exit-window', park=(400, 560))
        btn = EXIT_EMULATE if how == 'emulate' else EXIT_ESCAPE
        s.outcome_frame0 = s.mem.frame()
        p0 = len(s.log())
        for attempt in ('click', 'click', 'Return'):
            if attempt == 'click':
                s.live(f'move {btn[0]} {btn[1]}', 'sleep 0.5', 'down', 'sleep 0.3', 'up')
            else:
                s.live('key Return')
            if s.wait_re(r'(Shell Restored to Realm Shell|Show battlestat|LINES =|Battle)', p0, 3):
                s.exit_how = attempt
                break
    for k in range(6):
        ok = s.wait_re(r'(Shell Restored to Realm Shell|Show battlestat|LINES =)', p0, 20)
        s.live('sleep 0.5')
        tail = s.log()[p0:]
        p0 = len(s.log())
        if not ok:
            s.shot('stuck', park=(400, 560))
            raise RuntimeError('не вышли в Realm')
        if 'GAME OVER' in tail or 'YOU WIN' in tail:
            s.live('sleep 2')
            s.shot(f'end-exit-{k}')
            s.ev('gameEnd', log=clean(tail)[-30:])
            raise GameEnd(s.day())
        if 'Show battlestat' in tail:
            s.live('sleep 1.5')
            s.shot(f'battlestat-{k}', park=(400, 560))
            s.live('move 400 424', 'sleep 0.3', 'click 400 424', 'sleep 1')
            continue
        if 'LINES =' in tail:
            s.live('sleep 1.5')
            s.shot(f'outcome-{k}')
            s.outcomes.append(dict(frame=s.mem.frame(), log=clean(tail)[-20:], day=s.day()))
            s.lines_seen = s.log().count('LINES =')
            s.live(f'move {BRIEF_OK[0]} {BRIEF_OK[1]}', 'sleep 0.3', f'click {BRIEF_OK[0]} {BRIEF_OK[1]}', 'sleep 1')
        if 'Shell Restored to Realm Shell' in tail:
            s.live('sleep 1')
            if 'LINES =' in s.log()[p0:]:
                continue
            break
    for k in range(int(watch * 2)):
        s.live('sleep 0.5')
        s.shot(f'after-exit-{k:02d}')
    s.live('sleep 1.5', f'move {REALM_PARK[0]} {REALM_PARK[1]}', 'sleep 0.5')
    return s.since()


def killtribe(s, t, tag):
    """Консоль провинции `killtribe t`: все люди племени t гибнут; если это были все враги — «Battle situation end» и через
    ~40 кадров окно итога боя (battlestat; Continue выводит в Realm). Консоль закрываем (Alt+C) сразу после ввода, до окна
    итога: открытая консоль при уходе из провинции роняет игру при следующем открытии (SIGSEGV в cVObject::ProcessTree)."""
    p0 = len(s.log())
    for _ in range(3):
        s.live('move 400 560', 'sleep 0.3', 'console')
        if s.wait_re('Show console for editing', p0, 4):
            break
    s.live('sleep 0.3', f'type killtribe {t}', 'sleep 0.2', 'key Return')
    for _ in range(8):
        s.live('sleep 0.2', 'keydown Alt_L', 'sleep 0.3', 'key c', 'sleep 0.3', 'keyup Alt_L')
        if s.wait_re('Hide console', p0, 1.5):
            break
    if s.wait_re('Battle situation end', p0, 8):
        s.live('sleep 2.5')
        s.shot(f'{tag}-battlestat', park=(400, 560))
        s.live('move 400 424', 'sleep 0.3', 'click 400 424', 'sleep 1.5')
    s.shot(f'{tag}-afterkill', park=(400, 560))
    return clean(s.log()[p0:])[-15:]


def give(s, prov, men=None):
    """owner 0 над городом prov; men — войти и создать людей игрока консолью провинции (`man <каста> 0 <n>`), выйти."""
    s.owner(prov, 0)
    if men:
        enter_province(s, prov)
        s.live('sleep 1.5')
        out = s.con_raw(f'man {men[0]} 0 {men[1]}', at=(400, 300))
        s.ev('man', prov=prov, cmd=men, out=out[:2])
        exit_province(s, 'escape')


def mission_flags(h, i):
    """Миссия i (1..12) из mh_state: словарь полей."""
    d, c, a, ini, ta, ed, fin, ft = h['missions'][i - 1]
    return dict(date=fmt_day(d) if d else None, complete=c, active=a, initialized=ini, timeIsActive=ta, endDelay=ed,
                finished=fin, firstTime=ft)


# ---------------------------------------------------------------- задачи
def start():
    """1. Новая партия (menu → prophecy → province → realm): missionstat до первого тика, трасса 20 суток по одной, вехи."""
    D = fresh('start')
    s = MS(f's12-start-{tag()}', scen=('menu', 'prophecy', 'province', 'realm'), idle=900)
    s.events = []
    s.outcomes = []
    s.lines_seen = s.log().count('LINES =')
    meta = dict(id='start', src='новая партия (сценарии этапа 0 menu prophecy province realm)', err=None)
    tr = None
    try:
        s.live(f'move {REALM_PARK[0]} {REALM_PARK[1]}', 'sleep 1')
        meta['introLog'] = clean(s.log())[-60:]
        p, mem = s.missionstat(D, 't00')
        meta['ms_t00'] = p
        meta['mem_t00'] = mem
        milestone(s, D, meta, 't00')
        put(D / 't00.tsg', D / 'before.tsg')
        tr = MissionTracer(s.mem, D / 'mh.jsonl')
        for k in range(1, 21):
            s.run_days(1, D=D)
            if k in (1, 2, 20):
                p, mem = s.missionstat(D, f't{k:02d}')
                meta[f'ms_t{k:02d}'] = p
                meta[f'mem_t{k:02d}'] = mem
                milestone(s, D, meta, f't{k:02d}')
        meta['log'] = clean(s.log())
    except Exception as e:
        meta['err'] = repr(e)
    finally:
        finish(s, D, meta, tr)


def m3_scroll():
    """2+10. Миссия 3: игроку 28 (owner 0 + 10 мечников консолью) → дата = сегодня + 40 → брифинг → вход в 28 (расстановка,
    ГСЧ) → выход Escape (провал выходом) → итог, дата миссии 4."""
    D = fresh('m3-scroll')
    put(T01, D / 'before.tsg')
    s = load_session(f's12-m3-{tag()}', T01)
    meta = dict(id='m3-scroll', src='start/t01.tsg', err=None)
    tr = MissionTracer(s.mem, D / 'mh.jsonl')
    try:
        give(s, 28, ('swordsman', 10))
        milestone(s, D, meta, 'own')
        s.run_days(1, D=D)
        meta['ms_trig'] = s.missionstat(D, 'trig')
        milestone(s, D, meta, 'trig')
        def inside(s, last):
            meta['mhInside'] = s.mh()
            s.live('sleep 3')
            snaps = [prov_snapshot(s)]
            s.shot('inside-28', park=(400, 560))
            (D / 'province.json').write_text(json.dumps(snaps, separators=(',', ':')))
            meta['logInside'] = clean(s.since())[-60:]
            meta['frameBeforeExit'] = s.mem.frame()
            meta['exitLog'] = clean(exit_province(s, 'escape', D, watch=4))
            meta['frameAfterExit'] = s.mem.frame()
            meta['mhAfterExit'] = s.mh()
        s.on_enter = inside
        s.run_until(lambda x: s.mh()['missions'][2][5] != 26 or s.mh()['missions'][2][0] < 0 or 'mhAfterExit' in meta,
                    label='brief', D=D)
        meta['ms_after'] = s.missionstat(D, 'after')
        milestone(s, D, meta, 'after')
    except GameEnd as e:
        meta['gameEnd'] = e.args[0]
    except Exception as e:
        meta['err'] = repr(e)
    finally:
        finish(s, D, meta, tr)


def m11_m9():
    """3. Миссии 11 и 9: игроку 4 провинции (→ 5: миссия 11), затем 5-я (→ 6: миссия 9), без людей; даты, брифинги,
    дата миссии 10 после брифинга 9."""
    D = fresh('m11-m9')
    put(T01, D / 'before.tsg')
    s = load_session(f's12-m11-{tag()}', T01)
    meta = dict(id='m11-m9', src='start/t01.tsg', err=None)
    tr = MissionTracer(s.mem, D / 'mh.jsonl')
    try:
        for p in (24, 30, 41, 9):
            give(s, p)
        milestone(s, D, meta, 'own5')
        s.run_days(1, D=D)
        meta['ms_5'] = s.missionstat(D, 'own5')
        give(s, 12)
        milestone(s, D, meta, 'own6')
        s.run_days(1, D=D)
        meta['ms_6'] = s.missionstat(D, 'own6')
        milestone(s, D, meta, 'trig')
        s.run_until(lambda x: s.mh()['missions'][10][3] == 1 and s.mh()['missions'][8][3] == 1, label='briefs', D=D)
        meta['ms_brief'] = s.missionstat(D, 'brief')
        milestone(s, D, meta, 'brief')
        s.run_days(2, D=D)
        meta['ms_brief2'] = s.missionstat(D, 'brief2')
        milestone(s, D, meta, 'after')
    except GameEnd as e:
        meta['gameEnd'] = e.args[0]
    except Exception as e:
        meta['err'] = repr(e)
    finally:
        finish(s, D, meta, tr)


def conds():
    """4. Условия владения: 32 (миссия 2), 15 (миссия 7), 42 (Dragon0), 43 (миссия 6, Dragon1) — по одной в сутки, missionstat."""
    D = fresh('conds')
    put(T01, D / 'before.tsg')
    s = load_session(f's12-conds-{tag()}', T01)
    meta = dict(id='conds', src='start/t01.tsg', err=None)
    tr = MissionTracer(s.mem, D / 'mh.jsonl')
    try:
        for p in (32, 15, 42, 43):
            give(s, p)
            s.run_days(1, D=D)
            meta[f'ms_{p}'] = s.missionstat(D, f'own{p}')
            milestone(s, D, meta, f'own{p}')
    except GameEnd as e:
        meta['gameEnd'] = e.args[0]
    except Exception as e:
        meta['err'] = repr(e)
    finally:
        finish(s, D, meta, tr)


def m1(sid, to):
    """5. Миссия 1 (срок 1424/07/04 от первого тика): `date` к to, затем по суткам до 1424/07/08."""
    D = fresh(sid)
    put(T01, D / 'before.tsg')
    s = load_session(f's12-{sid}-{tag()}', T01)
    meta = dict(id=sid, src='start/t01.tsg', dateTo=to, err=None)
    tr = MissionTracer(s.mem, D / 'mh.jsonl')
    try:
        s.date(*to)
        meta['ms_date'] = s.missionstat(D, 'date')
        milestone(s, D, meta, 'date')
        end = 1424 * 365 + 6 * 20 + 9
        while s.day() < end:
            s.run_days(1, D=D)
        meta['ms_after'] = s.missionstat(D, 'after')
        milestone(s, D, meta, 'after')
    except GameEnd as e:
        meta['gameEnd'] = e.args[0]
    except Exception as e:
        meta['err'] = repr(e)
    finally:
        finish(s, D, meta, tr)


def spain_units(st):
    return [u for u in st['units'] if u['tribe'] == 6]


def spain_run(sid, kill=False, landings=8, ms_per_day=200):
    """6/8/9. Испанцы: t01 (msPerDay → ms_per_day, только темп) → `date 1519 4 5` → через каждую высадку: веха накануне
    (Lk-pre), быстрая трасса Realm (отряд испанцев, realm.jsonl) до высадки, веха после (Lk-post), missionstat; затем вход в 25
    (испанцы у входа → люди в провинции: состав), kill — `killtribe 6` и выход (испанцы без провинций → победа после 6-й);
    иначе выход Emulate (автобой; поражение SPAIN, если 25 потеряна)."""
    D = fresh(sid)
    edit_tsg(T01, D / 'before.tsg', f'r.msPerDay = {ms_per_day}')
    s = load_session(f's12-{sid}-{tag()}', D / 'before.tsg')
    meta = dict(id=sid, src='start/t01.tsg', edited=f'msPerDay 1000 → {ms_per_day} (только темп)', kill=kill, err=None,
                landings=[])
    tr = MissionTracer(s.mem, D / 'mh.jsonl')
    rt = None
    try:
        s.date(1519, 4, 5)
        meta['ms_date'] = s.missionstat(D, 'date')
        k = 0
        while k < landings:
            h = s.mh()
            live = [t[0] for t in h['timers'][2:] if t[3] and not (t[2] and t[4] == 0) and t[0] >= s.day() - 1]
            if not live:
                break
            nxt = min(live)
            cnt0 = s.mh()['spainEntered']
            if s.day() < nxt - 2:
                s.run_until(lambda x: x['day'] >= nxt - 2 or s.mh()['spainEntered'] != cnt0, label='pre', D=D)
            pre = milestone(s, D, meta, f'L{k + 1}-pre')
            hpre = s.mh()
            pre['landedBefore'] = hpre['spainEntered'] != cnt0
            rt = RealmTracer(s.mem, D / f'realm-L{k + 1}.jsonl', period=0.004,
                             extra=lambda m: {'rng': rng(m), 'spainEntered': mh_state(m)['spainEntered']})
            if not pre['landedBefore']:
                s.run_until(lambda x: s.mh()['spainEntered'] != hpre['spainEntered'] or x['day'] >= nxt + 2, label='land', D=D)
            s.live('sleep 1')
            rows = rt.stop()
            rt = None
            sp = [dict(t=r['t'], day=r['day'], rng=r['rng'], units=spain_units(r)) for r in rows if spain_units(r)]
            st = s.state()
            row = dict(k=k + 1, timerDay=fmt_day(nxt), day=fmt_day(st['day']), pre=pre, mhPost=s.mh(),
                       spainSeen=sp[:3], spainLast=sp[-1:] if sp else [], rngPost=rng(s.mem), owners=owners(s.mem))
            row['post'] = milestone(s, D, meta, f'L{k + 1}-post')
            if not kill:                 # в прогоне с killtribe консоль Realm не трогаем (см. killtribe); обработчик — из памяти
                row['ms'] = s.missionstat(D, f'L{k + 1}')[0]['timers']
            s.shot(f'L{k + 1}-realm', park=REALM_PARK)
            meta['landings'].append(row)
            log(f'  высадка {k + 1}: {[(u["armies"], u["prov"], u["dst"]) for x in sp[:1] for u in x["units"]]} '
                f'счётчик {row["mhPost"]["spainEntered"]}')
            k += 1
            # испанцы у входа в провинцию высадки — время Realm стоит, пока игрок не войдёт
            own = owners(s.mem)
            target = 25 if own[25] == 0 else next((p for p in (15, 25, 32, 5) if own[p] == 0), None)
            if target is None:
                continue
            row['enterRng'] = rng(s.mem)
            row['enterLog'] = clean(enter_province(s, target))[-30:]
            s.live('sleep 3')
            snap = prov_snapshot(s)
            row['inside'] = {'prov': target, 'byTribeCaste': snap['byTribeCaste'], 'rng': snap['rng'], 'frame': snap['frame']}
            (D / f'province-L{k}.json').write_text(json.dumps(snap, separators=(',', ':')))
            s.shot(f'L{k}-in{target}', park=(400, 560))
            if kill:
                p0 = len(s.log())
                row['killtribe'] = killtribe(s, 6, f'L{k}')
                if 'Shell Restored to Realm Shell' not in s.log()[p0:]:   # окно итога боя само выводит в Realm
                    row['exitLog'] = clean(exit_province(s, 'escape'))[-20:]
                s.live('sleep 1.5', f'move {REALM_PARK[0]} {REALM_PARK[1]}', 'sleep 0.5')
            else:
                row['exitLog'] = clean(exit_province(s, 'emulate'))[-20:]
            row['ownersAfter'] = owners(s.mem)
            row['mhAfter'] = s.mh()
            milestone(s, D, meta, f'L{k}-after')
        s.run_days(5, D=D)
        milestone(s, D, meta, 'end')
    except GameEnd as e:
        meta['gameEnd'] = e.args[0]       # экран конца игры: сохранение недоступно (вехи нет)
        meta['mhEnd'] = s.mh()
        meta['ownersEnd'] = owners(s.mem)
    except Exception as e:
        meta['err'] = repr(e)
    finally:
        if rt:
            rt.stop()
        meta['log'] = [l for l in clean(s.log()) if re.search(r'(?i)spain|win|game over|mission|Initializ|Activat|LINES|'
                                                            r'Prov |Units|Entered|#####|lost|attack|captur|Battle|Before|After', l)][-400:]
        finish(s, D, meta, tr)


def spain_early():
    """7. Ранний приход: правка t01 — все провинции, кроме 6, игроку (owner в .tsg); сутки → «Spanish date is reset»."""
    D = fresh('spain-early')
    keep = [22, 31, 27, 29, 34, 36]
    js = f'const keep = {keep}; r.provinces.items.forEach((p, i) => {{ if (!keep.includes(i)) p.owner = 0; }});'
    edit_tsg(T01, D / 'before.tsg', js)
    s = load_session(f's12-spain-early-{tag()}', D / 'before.tsg')
    meta = dict(id='spain-early', src='start/t01.tsg', edited=js, err=None)
    tr = MissionTracer(s.mem, D / 'mh.jsonl')
    try:
        meta['rng0'] = rng(s.mem)
        meta['mh0'] = s.mh()
        s.run_days(1, D=D)
        meta['ms_1'] = s.missionstat(D, 'd1')
        milestone(s, D, meta, 'd1')
        s.run_days(2, D=D)
        meta['ms_3'] = s.missionstat(D, 'd3')
        milestone(s, D, meta, 'd3')
    except GameEnd as e:
        meta['gameEnd'] = e.args[0]
    except Exception as e:
        meta['err'] = repr(e)
    finally:
        meta['log'] = [l for l in clean(s.log()) if re.search(r'(?i)spain|reset|#####|Prov |Units|Entered|game over|win', l)][-100:]
        finish(s, D, meta, tr)


def enter_mission(sid, prov, men=('swordsman', 20), how='escape'):
    """10. Вход в провинцию активной миссии (owner 0 → вход: расстановка misiNNN.man, ГСЧ) → люди игрока консолью → выход."""
    D = fresh(sid)
    put(T01, D / 'before.tsg')
    s = load_session(f's12-{sid}-{tag()}', T01)
    meta = dict(id=sid, src='start/t01.tsg', prov=prov, err=None)
    try:
        s.owner(prov, 0)
        meta['mhBefore'] = s.mh()
        milestone(s, D, meta, 'own')
        meta['rngBeforeEnter'] = rng(s.mem)
        meta['frameBeforeEnter'] = s.mem.frame()
        meta['enterLog'] = clean(enter_province(s, prov))[-60:]
        snaps = [prov_snapshot(s)]
        meta['mhInside'] = s.mh()
        s.live('sleep 1')
        s.shot(f'inside-{prov}', park=(400, 560))
        if men:
            meta['man'] = s.con_raw(f'man {men[0]} 0 {men[1]}', at=(400, 300))
        s.live('sleep 2')
        snaps.append(prov_snapshot(s))
        s.shot(f'inside2-{prov}', park=(400, 560))
        (D / 'province.json').write_text(json.dumps(snaps, separators=(',', ':')))
        meta['logInside'] = clean(s.since())[-40:]
        meta['frameBeforeExit'] = s.mem.frame()
        meta['exitLog'] = clean(exit_province(s, how, D, watch=5))
        meta['frameAfterExit'] = s.mem.frame()
        meta['mhAfterExit'] = s.mh()
        meta['ms_after'] = s.missionstat(D, 'after')
        milestone(s, D, meta, 'after')
        s.run_days(2, D=D)
        meta['mhAfter2'] = s.mh()
        milestone(s, D, meta, 'after2')
    except GameEnd as e:
        meta['gameEnd'] = e.args[0]
    except Exception as e:
        meta['err'] = repr(e)
    finally:
        finish(s, D, meta)


def defeat_aztec():
    """9. Поражение AZTEC: в 25 `killtribe 0` → время до перехода 25 нейтралам → GAME OVER (кадр, журнал)."""
    D = fresh('defeat-aztec')
    put(T01, D / 'before.tsg')
    s = load_session(f's12-defeat-{tag()}', T01)
    meta = dict(id='defeat-aztec', src='start/t01.tsg', err=None)
    tr = MissionTracer(s.mem, D / 'mh.jsonl')
    try:
        enter_province(s, 25)
        s.live('sleep 1.5')
        meta['killtribe'] = s.con_raw('killtribe 0', at=(400, 560))
        exit_province(s, 'escape')
        milestone(s, D, meta, 'killed')
        s.run_days(30, D=D)
    except GameEnd as e:
        meta['gameEnd'] = e.args[0]
    except Exception as e:
        meta['err'] = repr(e)
    finally:
        meta['log'] = [l for l in clean(s.log()) if re.search(r'(?i)game over|win|#####|Prov |Units|Entered|lost', l)][-60:]
        finish(s, D, meta, tr)


# ---------------------------------------------------------------- кусок Б2: чистый вход отрядом, исход миссии
ARMY = MAIN / 'work/10-realm/scenarios/e0-attack-31/army.tsg'   # этап 10: B0 + отряд 24 воинов игрока у города 25 (до 1-го тика)
ATTACK_BTN = (393, 165)                                          # окно команды отряду: 4-я кнопка — Attack (этап 10, кадр cmd-25-31)
MISSION_OF = {19: 1, 26: 2, 28: 3, 23: 5, 43: 6, 5: 7, 11: 8, 38: 10, 2: 11}


def teleport_js(town):
    """Правка .tsg (подмостки): отряд игрока из города 25 — в город `town`, провинция `town` — игроку (иначе отряд не стоит).
    Поля отряда — port/src/realm/model.ts (F.province = +0x24 + 1, id = индекс города + 1, x/y — точка города)."""
    return (f'const u = r.realmUnits.items[0], c = r.crosses.items[{town}]; u.province = {town + 1}; u.id = {town + 1}; '
            f'u.fields[0] = {town + 1}; u.fields[10] = c.fields[0]; u.fields[11] = c.fields[1]; '
            f'r.crosses.items[25].units.ids = []; c.units.ids = [0]; r.provinces.items[{town}].owner = 0;')


class FrameTracer:
    """По кадрам провинции: поля миссии mi (mh_state: [день, complete, active, initialized, timeIsActive, endDelay, finished,
    firstTime]), число окон-свитков (LINES =) в журнале и флаги боя провинции — строка при любом изменении."""

    def __init__(self, s, mi, path, period=0.003):
        import threading
        self.s, self.mi, self.path, self.period = s, mi, Path(path), period
        self.rows, self.stop_ev = [], threading.Event()
        self.th = threading.Thread(target=self._run, daemon=True)
        self.th.start()

    def _run(self):
        last = None
        while not self.stop_ev.is_set():
            try:
                f = self.s.mem.frame()
                m = mh_state(self.s.mem)['missions'][self.mi - 1]
                P = self.s.mem.prov()
                L = self.s.log().count('LINES =')
            except OSError:
                break
            pf = [P[k] for k in ('owner', 'battleSituation', 'battleEnding', 'battleStatFrames', 'hostilesPresent')] if P else None
            key = (f, tuple(m), L, tuple(pf or ()))
            if key != last:
                self.rows.append(dict(t=round(time.time(), 3), f=f, m=list(m), L=L, prov=pf))
                last = key
            time.sleep(self.period)

    def stop(self):
        self.stop_ev.set()
        self.th.join(5)
        with open(self.path, 'w') as fo:
            for r in self.rows:
                fo.write(json.dumps(r, separators=(',', ':')) + '\n')
        return self.rows


def con_fast(s, cmds):
    """Консоль провинции: несколько команд подряд и сразу Alt+C (до окна итога миссии/боя — открытая консоль под модальным
    окном не закрывается и роняет игру позже)."""
    p0 = len(s.log())
    for _ in range(3):
        s.live('move 400 560', 'sleep 0.3', 'console')
        if s.wait_re('Show console for editing', p0, 4):
            break
    for c in cmds:
        s.live('sleep 0.2', f'type {c}', 'sleep 0.2', 'key Return')
    for _ in range(8):
        s.live('sleep 0.2', 'keydown Alt_L', 'sleep 0.3', 'key c', 'sleep 0.3', 'keyup Alt_L')
        if s.wait_re('Hide console', p0, 1.5):
            break
    return p0


def objectives(s, tag):
    """Окно целей миссии (кнопка «mo» верхней полосы, клавиша m) → кадр → Return (закрывает)."""
    p0 = len(s.log())
    s.live('move 400 560', 'sleep 0.3', 'key m', 'sleep 1.5')
    s.shot(f'objectives-{tag}', park=(400, 560))
    s.live('key Return', 'sleep 0.8')
    return clean(s.log()[p0:])[-5:]


def outcome(s, D, meta, mi, cmds, wait=25):
    """Команды консоли → исход миссии mi: покадровая трасса (frames.jsonl), окно итога (кадр, снимок провинции в момент окна),
    Ok, снимок после, итог боя (кадр, Ok) → Realm."""
    meta['rngBeforeCmd'] = rng(s.mem)
    meta['mhBeforeCmd'] = s.mh()
    s.shot('before-cmd', park=(400, 560))
    ft = FrameTracer(s, mi, D / 'frames.jsonl')
    L0 = s.log().count('LINES =')
    p0 = con_fast(s, cmds)
    t0 = time.time()
    while time.time() - t0 < wait and s.log().count('LINES =') == L0:
        time.sleep(0.02)
    meta['cmdLog'] = clean(s.log()[p0:])[-40:]
    if s.log().count('LINES =') > L0:
        meta['outcomeFrame'] = s.mem.frame()
        meta['mhAtOutcome'] = s.mh()
        snap = prov_snapshot(s)
        (D / 'province-outcome.json').write_text(json.dumps(snap, separators=(',', ':')))
        s.live('sleep 1.5')
        s.shot('outcome')
        s.live(f'move {BRIEF_OK[0]} {BRIEF_OK[1]}', 'sleep 0.3', f'click {BRIEF_OK[0]} {BRIEF_OK[1]}', 'sleep 0.3')
        if s.mem.prov():
            (D / 'province-after-ok.json').write_text(json.dumps(prov_snapshot(s), separators=(',', ':')))
            s.shot('after-ok', park=(400, 560))
    else:
        meta['noOutcome'] = True
        s.shot('no-outcome', park=(400, 560))
    p1 = len(s.log())
    s.wait_re(r'(Show battlestat|Shell Restored to Realm Shell)', p1, 8)
    s.live('sleep 0.5')
    rows = ft.stop()
    meta['frames'] = len(rows)
    meta['outcomeLog'] = clean(s.log()[p0:])[-60:]
    if 'Show battlestat' in s.log()[p1:]:
        s.live('sleep 1.5')
        s.shot('battlestat', park=(400, 560))
        s.live('move 400 424', 'sleep 0.3', 'click 400 424', 'sleep 1.5')
    if not s.wait_re('Shell Restored to Realm Shell', p1, 4):
        meta['exitLog'] = clean(exit_province(s, 'escape', D))[-30:]
    s.live('sleep 1', f'move {REALM_PARK[0]} {REALM_PARK[1]}', 'sleep 0.5')
    meta['mhAfterExit'] = s.mh()
    meta['ownersAfter'] = owners(s.mem)
    s.lines_seen = s.log().count('LINES =')      # окна итога уже сняты — не принимать их за брифинг в run_until


def march(s, D, meta, town, target):
    """Отряд игрока в городе town → Attack на target → время до «Unit arrived to enter-position» (дальше время стоит само)."""
    x, y = towns()[town]
    tx, ty = towns()[target]
    s.live(f'move {x} {y - 3}', 'sleep 0.3', f'click {x} {y - 3}', 'sleep 0.5', f'move {tx} {ty}', 'sleep 0.3', f'rclick {tx} {ty}',
           'sleep 1')
    s.shot(f'cmd-{town}-{target}')
    s.live(f'move {ATTACK_BTN[0]} {ATTACK_BTN[1]}', 'sleep 0.3', f'click {ATTACK_BTN[0]} {ATTACK_BTN[1]}', 'sleep 0.5')
    s.ev('attack', town=town, target=target)
    p0 = len(s.log())
    chk = {'t': 0, 'v': False}

    def arrived(_):
        if time.time() - chk['t'] > 0.2:
            chk['t'], chk['v'] = time.time(), 'Unit arrived to enter-position' in s.log()[p0:]
        return chk['v']
    s.run_until(arrived, label='march', D=D)
    s.ev('arrived', log=clean(s.log()[p0:])[-8:])


def mission_enter(sid, target, town=25, cmds=None, days_after=2):
    """Б2: чистый вход в провинцию миссии отрядом Realm (Attack, без смены владельца целевой провинции) → расстановка (снимок
    провинции, ГСЧ до/после входа), окно миссии, окно целей → cmds консоли (исход) → итог → Realm → вехи."""
    D = fresh(sid)
    js = 'r.msPerDay = 100;' + ('' if town == 25 else teleport_js(town))
    edit_tsg(ARMY, D / 'before.tsg', js)
    s = load_session(f's12-{sid}-{tag()}', D / 'before.tsg')
    meta = dict(id=sid, src='work/10-realm/scenarios/e0-attack-31/army.tsg', edited=js, target=target, town=town, cmds=cmds,
                err=None)
    tr = MissionTracer(s.mem, D / 'mh.jsonl')
    mi = MISSION_OF[target]
    try:
        march(s, D, meta, town, target)
        milestone(s, D, meta, 'arrived')
        meta['mhBefore'] = s.mh()
        meta['rngBeforeEnter'] = rng(s.mem)
        meta['frameBeforeEnter'] = s.mem.frame()
        meta['enterLog'] = clean(enter_province(s, target))[-60:]
        s.lines_seen = s.log().count('LINES =')
        meta['rngInside'] = rng(s.mem)
        snap = prov_snapshot(s)
        (D / 'province-enter.json').write_text(json.dumps(snap, separators=(',', ':')))
        meta['mhInside'] = s.mh()
        s.live('sleep 1')
        s.shot(f'inside-{target}', park=(400, 560))
        meta['objectivesLog'] = objectives(s, 'enter')
        if cmds:
            outcome(s, D, meta, mi, cmds)
        else:
            meta['exitLog'] = clean(exit_province(s, 'escape', D))
            meta['mhAfterExit'] = s.mh()
        meta['ms_after'] = s.missionstat(D, 'after')
        milestone(s, D, meta, 'after')
        if days_after:
            s.run_days(days_after, D=D)
            meta['mhAfter2'] = s.mh()
            meta['ms_after2'] = s.missionstat(D, 'after2')
            milestone(s, D, meta, 'after2')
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


def m3_win():
    """Б2: миссия 3 — как m3-scroll (игроку 28 + 10 мечников → брифинг → автовход), в провинции `killtribe 5` (вор и 38 воинов
    Teotitlan) → успех, задержка, окно итога → Realm → сутки: таймер Dragon0 (+10 лет)."""
    D = fresh('m3-win')
    put(T01, D / 'before.tsg')
    s = load_session(f's12-m3w-{tag()}', T01)
    meta = dict(id='m3-win', src='start/t01.tsg', cmds=['killtribe 5'], err=None)
    tr = MissionTracer(s.mem, D / 'mh.jsonl')
    try:
        give(s, 28, ('swordsman', 10))
        milestone(s, D, meta, 'own')
        s.run_days(1, D=D)

        def inside(s, last):
            meta['mhInside'] = s.mh()
            s.live('sleep 2')
            (D / 'province-enter.json').write_text(json.dumps(prov_snapshot(s), separators=(',', ':')))
            s.shot('inside-28', park=(400, 560))
            meta['objectivesLog'] = objectives(s, 'enter')
            outcome(s, D, meta, 3, ['killtribe 5'])
        s.on_enter = inside
        s.run_until(lambda x: 'mhAfterExit' in meta, label='brief', D=D)
        meta['ms_after'] = s.missionstat(D, 'after')
        milestone(s, D, meta, 'after')
        s.run_days(2, D=D)
        meta['mhAfter2'] = s.mh()
        meta['ms_after2'] = s.missionstat(D, 'after2')
        milestone(s, D, meta, 'after2')
    except GameEnd as e:
        meta['gameEnd'] = e.args[0]
    except Exception as e:
        meta['err'] = repr(e)
    finally:
        finish(s, D, meta, tr)


def defeat_spain():
    """Б2: поражение SPAIN правкой: t01, провинция 25 — испанцам (6); у игрока 0 провинций и 0 отрядов → Load → кадр Realm."""
    D = fresh('defeat-spain')
    js = 'r.provinces.items[25].owner = 6;'
    edit_tsg(T01, D / 'before.tsg', js)
    s = load_session(f's12-defsp-{tag()}', D / 'before.tsg')
    meta = dict(id='defeat-spain', src='start/t01.tsg', edited=js, err=None)
    tr = MissionTracer(s.mem, D / 'mh.jsonl')
    try:
        s.live('sleep 3')
        if 'GAME OVER' in s.log() or 'YOU WIN' in s.log():
            s.handle_stop(s.day(), D)
        s.run_days(2, D=D)
    except GameEnd as e:
        meta['gameEnd'] = e.args[0]
        meta['ownersEnd'] = owners(s.mem)
        meta['mhEnd'] = s.mh()
        try:                                     # что после окна поражения: Ok → куда попадаем, идёт ли дата Realm
            p0 = len(s.log())
            s.live(f'move {BRIEF_OK[0]} {BRIEF_OK[1]}', 'sleep 0.3', f'click {BRIEF_OK[0]} {BRIEF_OK[1]}', 'sleep 3')
            s.shot('after-ok')
            d0 = s.day()
            s.live(f'move {REALM_PARK[0]} {REALM_PARK[1]}', f'click {PAUSE_BTN[0]} {PAUSE_BTN[1]}', 'sleep 6')
            s.shot('after-pause')
            meta['afterOk'] = dict(dayBefore=fmt_day(d0), dayAfter=fmt_day(s.day()), log=clean(s.log()[p0:])[-20:])
        except Exception as e2:
            meta['afterOk'] = repr(e2)
    except Exception as e:
        meta['err'] = repr(e)
    finally:
        meta['log'] = [l for l in clean(s.log()) if re.search(r'(?i)game over|win|#####|lost|Loading|LINES|Most ki|menu', l)][-40:]
        finish(s, D, meta, tr)


def after_win():
    """Б2: что после «YOU WIN»: Load spain-win/L6-pre.tsg (накануне 6-й высадки) → время → YOU WIN → кадр → Ok окна → кадры
    (титры: Space/Esc) → идёт ли дата Realm (Pause), сохраняется ли партия."""
    D = fresh('after-win')
    src = SC / 'spain-win' / 'L6-pre.tsg'
    put(src, D / 'before.tsg')
    s = load_session(f's12-afterwin-{tag()}', src)
    meta = dict(id='after-win', src='spain-win/L6-pre.tsg', err=None, steps=[])
    tr = MissionTracer(s.mem, D / 'mh.jsonl')

    def step(name, *cmds, wait=2.0):
        q0 = len(s.log())
        if cmds:
            s.live(*cmds)
        time.sleep(wait)
        s.shot(name)
        row = dict(name=name, log=clean(s.log()[q0:])[-15:])
        try:
            row.update(day=s.day(), date=fmt_day(s.day()), frame=s.mem.frame(), mh=s.mh())
        except (OSError, struct.error):          # Realm уже освобождён (главное меню)
            row.update(day=None, date=None)
        meta['steps'].append(row)
        log(f'   {name}: {row.get("date")} {row["log"][-3:]}')
        return row
    try:
        p0 = len(s.log())
        s.live(f'move {REALM_PARK[0]} {REALM_PARK[1]}', f'click {PAUSE_BTN[0]} {PAUSE_BTN[1]}')
        if not s.wait_re('YOU WIN', p0, 120):
            raise RuntimeError('YOU WIN не пришло')
        meta['winDay'] = fmt_day(s.day())
        meta['winLog'] = clean(s.log()[p0:])[-40:]
        step('win', 'sleep 1', wait=3)
        step('win-ok', f'move {BRIEF_OK[0]} {BRIEF_OK[1]}', 'sleep 0.3', f'click {BRIEF_OK[0]} {BRIEF_OK[1]}', wait=4)
        for k in range(10):                     # титры (9 картинок) — Space; ролик end.mpg спрятан
            r = step(f'credits-{k}', 'key space', wait=1.5)
            if 'Inint menu buttons' in s.log()[p0:]:     # после титров — главное меню, партия закрыта
                meta['menuAfterCredits'] = k
                break
        if 'menuAfterCredits' in meta:
            return
        step('esc', 'key Escape', wait=2)
        d0 = s.day()
        step('pause1', f'move {REALM_PARK[0]} {REALM_PARK[1]}', f'click {PAUSE_BTN[0]} {PAUSE_BTN[1]}', wait=6)
        step('pause2', f'click {PAUSE_BTN[0]} {PAUSE_BTN[1]}', wait=6)
        meta['dayAdvanced'] = s.day() - d0
        try:
            s.save_to(1, D / 'saved.tsg')
            meta['saved'] = True
        except Exception as e:
            meta['saved'] = repr(e)
    except Exception as e:
        meta['err'] = repr(e)
    finally:
        meta['log'] = [l for l in clean(s.log()) if re.search(r'(?i)win|game over|Most ki|LINES|credit|movie|Saving|Realm Shell', l)][-60:]
        finish(s, D, meta, tr)


def manifest():
    rows = []
    for p in sorted(SC.rglob('*')):
        if p.is_file() and '_in' not in p.parts:
            rows.append(f'{sha(p)}  {p.relative_to(MAIN)}')
    MANIFEST.write_text('\n'.join(rows) + '\n')
    print(len(rows), 'файлов →', MANIFEST)


TASKS = {
    'start': start, 'm3-scroll': m3_scroll, 'm11-m9': m11_m9, 'conds': conds,
    'm1-walk': lambda: m1('m1-walk', (1424, 7, 1)), 'm1-skip': lambda: m1('m1-skip', (1424, 7, 6)),
    'spain': lambda: spain_run('spain', kill=False), 'spain-win': lambda: spain_run('spain-win', kill=True),
    'spain-early': spain_early, 'enter-23': lambda: enter_mission('enter-23', 23),
    'enter-11': lambda: enter_mission('enter-11', 11), 'defeat-aztec': defeat_aztec, 'manifest': manifest,
    # кусок Б2
    'enter-19-win': lambda: mission_enter('enter-19-win', 19, 25, ['win']),
    'enter-23-win': lambda: mission_enter('enter-23-win', 23, 21, ['killtribe all', 'win']),
    'enter-11-fail': lambda: mission_enter('enter-11-fail', 11, 21, ['killtribe 0']),
    'm3-win': m3_win, 'defeat-spain': defeat_spain, 'after-win': after_win,
}

if __name__ == '__main__':
    a = sys.argv[1:]
    if not a or a[0] == 'list':
        print('\n'.join(TASKS))
        sys.exit(0)
    for t in a:
        stop_check()
        TASKS[t]()
