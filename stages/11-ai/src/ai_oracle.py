#!/usr/bin/env python3
"""Съёмка ИИ державы с эталона (этап 11, критерии 3 и 7): память ИИ по суткам, вехи .tsg, aiprov, вход/выход игрока.

  python3 -I stages/11-ai/src/ai_oracle.py <задача…>     # эталон под блокировкой этапа 0 (сеанс на задачу)
  python3 -I stages/11-ai/src/ai_oracle.py list
  python3 -I stages/11-ai/src/ai_oracle.py manifest       # → out/manifest-scenarios.sha256

Записи — ~/workspace/theocracy/work/11-ai/scenarios/<id>/: before.tsg, вехи tNN.tsg, ai.jsonl (ИИ из памяти на каждую
дату Realm, см. alib.AITracer), aiprov.json (ответы консоли), game.log, meta.json. Подмостки — правка .tsg кодеком порта
(edit-tsg.ts; помечено в meta.json «edited»). Память игры только читается.
"""
import hashlib, json, re, shutil, struct, subprocess, sys, time
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
from alib import *  # noqa: E402,F401

SC = WORK / 'scenarios'
SETUP = SC / '_setup'
MANIFEST = REPO / 'stages/11-ai/out/manifest-scenarios.sha256'
B0 = MAIN / 'work/7-economy/scenarios/_setup/chain/0.tsg'      # новая партия → провинция → Realm, 1419/07/04 (518058)
E0 = MAIN / 'work/10-realm/scenarios/e0-attack-31'            # этап 10: 24 воина игрока у провинции 31 (война)

PAUSE_BTN = (277, 13)
DIP_OK = (408, 387)            # OK окна «Diplomatic Message» (кадр declare-war stop-518061.png)
EXIT_ESCAPE, EXIT_EMULATE = (365, 331), (432, 331)
CMD_BTN = {'wait': (232, 165), 'enter': (285, 165), 'attack': (393, 165)}
CAMP_AT = (250, 450)
CAMP_CLICK = (240, 440)
AIPROV_RX = re.compile(r'^\s*(\w+) :\s+(-?\d+) days\s+(-?\d+)\s+(-?\d+)')
TRIBE_NAMES = ['Atlan', 'Axocopan', 'Yaxuna', 'Huatepec', 'Iztahuacan', 'Teotitlan', 'Spanish', 'Neutral']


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


def write_meta(d, meta):
    (d / 'meta.json').write_text(json.dumps(meta, ensure_ascii=False, indent=1) + '\n')


_towns = None


def towns():
    """Город провинции i → точка экрана (x, y + 23) (этап 10: карта Realm с (0, 23))."""
    global _towns
    if _towns is None:
        c = node_json('peek-tsg.ts', B0, 'r.crosses.items.map(c=>[c.province, c.fields[0], c.fields[1]])')
        _towns = {p: (x, y + 23) for p, x, y in c}
    return _towns


class GameOver(Exception):
    pass


class AS(Session):
    briefings = []
    letters = []

    def day(self):
        return realm_day(self.mem)

    def ai(self):
        return ai_state(self.mem)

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

    def run_until(self, pred, timeout=900, label=''):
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
                if 'GAME OVER' in self.since():
                    self.shot(f'gameover-{last}')
                    raise GameOver(last)
                if 'LINES =' in self.since():      # брифинг миссии (свиток, Ok внизу) — закрыть
                    self.shot(f'briefing-{last}')
                    log(f'   брифинг миссии на {fmt_day(last)} — Ok')
                    self.briefings.append(last)
                    self.live('move 463 537', 'sleep 0.3', 'click 463 537', 'sleep 2')
                    self.mark()
                else:                                # окно «Diplomatic Message» (объявление войны ИИ) — OK
                    self.shot(f'stop-msg-{last}', park=REALM_PARK)
                    self.letters.append(last)
                    self.live(f'move {DIP_OK[0]} {DIP_OK[1]}', 'sleep 0.3', f'click {DIP_OK[0]} {DIP_OK[1]}', 'sleep 1')
                if 'Shell Changed to Province Shell' in self.since():
                    self.shot(f'popup-{last}')
                    raise RuntimeError(f'провинция/конец игры на {fmt_day(last)}')
                self.shot(f'stop-{last}', park=REALM_PARK)
                self.live(f'move {REALM_PARK[0]} {REALM_PARK[1]}', f'click {PAUSE_BTN[0]} {PAUSE_BTN[1]}')
                tl = time.time()
            if time.time() - t0 > timeout:
                raise RuntimeError(f'run_until {label}: таймаут')
            time.sleep(0.01)
        return self.pause()

    def run_days(self, n, **kw):
        d0 = self.day()
        return self.run_until(lambda s: s['day'] >= d0 + n, **kw)

    def save_to(self, slot, dst):
        p = self.save(slot)
        put(p, dst)
        return dst

    def con(self, cmd, at=(760, 560), expect=None):
        out = self.console(cmd, expect=expect, at=at)
        log(f'   console {cmd!r} → {out[:3]}{"…" if len(out) > 3 else ""}')
        return out

    def aiprov(self, provs):
        """aiprov с курсором над городом каждой провинции → {i: {племя: [дни, потолок, армия]}}."""
        res = {}
        for i in provs:
            x, y = towns()[i]
            for dx, dy in ((0, 0), (0, 12), (-12, 6), (12, 6)):   # город у края провинции — сдвиг курсора
                out = self.con('aiprov', at=(x + dx, y + dy), expect=r'(Neutral :|move the pointer)')
                rows = {}
                for l in out:
                    mm = AIPROV_RX.match(l)
                    if mm:
                        rows[mm.group(1)] = [int(mm.group(2)), int(mm.group(3)), int(mm.group(4))]
                if rows:
                    break
            res[i] = rows
        return res

    def unit_cmd(self, src, dest, button, row=None):
        sx, sy = towns()[src]
        dx, dy = towns()[dest]
        self.mark()
        self.live(f'move {sx} {sy + 3}', 'sleep 0.3', f'click {sx} {sy + 3}', 'sleep 0.8')
        if row is not None:
            self.live(f'move 380 {243 + 27 * row}', 'sleep 0.3', f'click 380 {243 + 27 * row}', 'sleep 0.8')
        self.live(f'move {dx} {dy}', 'sleep 0.5', f'rclick {dx} {dy}', 'sleep 1.2')
        if 'Unit CMD req' not in self.since():
            raise RuntimeError('нет окна Caravan Command Panel')
        bx, by = CMD_BTN[button]
        self.shot(f'cmd-{src}-{dest}-{button}', park=(bx, by))
        self.live(f'move {bx} {by}', 'sleep 0.4', f'click {bx} {by}', 'sleep 1', f'move {REALM_PARK[0]} {REALM_PARK[1]}',
                  'sleep 0.5')


def load_session(rid, src):
    tmp = SC / '_in' / rid / 'save'
    shutil.rmtree(tmp.parent, ignore_errors=True)
    tmp.mkdir(parents=True)
    shutil.copyfile(src, tmp / 'save00.tsg')
    s = AS(rid, saves=tmp, idle=600)
    s.load(0)
    return s


def fresh(sid):
    D = SC / sid
    shutil.rmtree(D, ignore_errors=True)
    D.mkdir(parents=True)
    return D


def finish(s, D, meta):
    try:
        s.quit()
    finally:
        put(s.dir / 'game.log', D / 'game.log')
        for p in s.dir.glob('*.png'):
            put(p, D / p.name)
        meta['run'] = str(s.dir.relative_to(MAIN))
        write_meta(D, meta)
    log('OK' if not meta.get('err') else f'FAIL {meta["err"]}', D.name)


def ai_provs(st, tribes=range(1, 8)):
    """Провинции, которыми владеют ИИ-племена (по памяти)."""
    return [i for i, o in enumerate(st['owners']) if o in tribes]


def tag():
    return time.strftime('%m%d-%H%M%S')


# ---------------------------------------------------------------- задачи
def probe():
    """Проверка смещений памяти: Load B0 → 3 суток с AITracer → память против after.tsg; aiprov над 22, 31; `date`."""
    D = fresh('_probe')
    put(B0, D / 'before.tsg')
    s = load_session(f's11-probe-{tag()}', B0)
    meta = dict(id='_probe', err=None)
    try:
        tr = AITracer(s.mem, D / 'ai.jsonl')
        s.run_days(3)
        tr.stop()
        meta['missed'] = tr.missed
        s.save_to(1, D / 'after.tsg')
        (D / 'mem1.json').write_text(json.dumps(s.ai()))
        meta['aiprov'] = s.aiprov([22, 31])
        meta['date'] = s.con('date', expect='.')
        s.run_days(2)
        meta['day2'] = s.day()
    except Exception as e:
        meta['err'] = repr(e)
    finally:
        finish(s, D, meta)


# ---------------------------------------------------------------- общие шаги
def next_slot(state={'k': 0}):
    state['k'] = (state['k'] + 1) % 10
    return state['k']


def milestone(s, D, meta, name, extra=None):
    st = s.state()
    s.save_to(next_slot(), D / f'{name}.tsg')
    row = dict(file=f'{name}.tsg', day=st['day'], date=fmt_day(st['day']), brief=ai_brief(s.ai()),
               units=[u for u in st['units'] if u['tribe'] != 0])
    if extra:
        row.update(extra)
    meta.setdefault('saves', []).append(row)
    log(f'  {D.name}: {name} {fmt_day(st["day"])} {row["brief"]}')
    return st


def prov_index(s, P):
    R = s.mem.u32(REALM_PTR)
    return coll(s.mem, R + 0x1468).index(P)


FIELDS_PROV = {'leader', 'hp', 'st', 'att', 'def', 'mhp', 'mst', 'matt', 'mdef', 'xp', 'food', 'tribe', 'caste', 'prov', 'x',
               'y', 'mode', 'building', 'sphere', 'bonus', 'lead', 'index'}


def prov_snapshot(s):
    """Провинция на экране: списки людей по племенам (порядок списков), люди (поля), постройки, ГСЧ, кадр."""
    P = s.mem.prov()
    f1 = s.mem.frame(); r = rng(s.mem)
    lists = prov_lists(s.mem, P['ptr'])
    men = {i: v for i, v in s.mem.men(fields=FIELDS_PROV).items() if v['prov'] == P['ptr']}
    for v in men.values():
        v.pop('prov')
    blds = {i: {k: b[k] for k in ('name', 'tribe', 'menInside', 'underConstruction', 'stage')}
            for i, b in s.mem.blds().items() if b['prov'] == P['ptr']}
    f2 = s.mem.frame()
    return dict(frame=[f1, f2], rng=r, prov=prov_index(s, P['ptr']), flags={k: P[k] for k in P if k != 'ptr'},
                lists=lists, men=men, buildings=blds)


def enter_province(s, i):
    x, y = towns()[i]
    s.mark()
    s.live(f'move {x} {y}', 'sleep 0.3', f'rclick {x} {y}')
    if not s.live('wait_log "Shell Changed to Province Shell" 30'):
        raise RuntimeError(f'не вошли в {i}')
    return s.since()


BATTLE_RX = re.compile(r'(Battle|Before|After|Player :|surrend|Victory|Defeat|GAME OVER|lost|captur|Hero|arriv|declare|war)', re.I)


def exit_province(s, how):
    """Escape → окно cVOProvExit (если есть чужие) → Escape/Emulate → Return → Realm (через итоги боя, если были)."""
    s.mark()
    s.live('key Escape', 'sleep 0.8')
    if s.live('wait_log "Shell Restored to Realm Shell" 2'):
        return s.since()
    s.shot('exit-window', park=(400, 560))
    btn = EXIT_EMULATE if how == 'emulate' else EXIT_ESCAPE
    s.live(f'move {btn[0]} {btn[1]}', 'sleep 0.3', f'click {btn[0]} {btn[1]}', 'sleep 0.6', 'key Return')
    ok = s.live('wait_log "(Shell Restored to Realm Shell|Show battlestat)" 20')
    if ok and 'Show battlestat' in s.since():
        s.live('sleep 1.5')
        s.shot('battlestat', park=(400, 560))
        s.live('move 400 424', 'sleep 0.3', 'click 400 424', 'sleep 1')
        ok = s.live('wait_log "Shell Restored to Realm Shell" 20')
    if not ok:
        s.shot('stuck', park=(400, 560))
        raise RuntimeError('не вышли в Realm')
    s.live('sleep 2', f'move {REALM_PARK[0]} {REALM_PARK[1]}', 'sleep 0.5')
    return s.since()


def tribe_army(st, t, i=None):
    a = st['tribes'][t]['ai']['provs']
    return a[i][0] if i is not None else {p[7]: p[0] for p in a if p[0]}


def enter_and_exit(s, D, meta, prov, how='escape', settle=3):
    """Вход игрока в провинцию prov (ИИ ставит армию людьми), снимки памяти, выход how → армия ИИ до/после."""
    st0 = s.ai()
    owner = st0['owners'][prov]
    meta['owner'] = owner
    meta['armyBefore'] = tribe_army(st0, owner, prov)
    meta['heroesBefore'] = None
    meta['rngBefore'] = rng(s.mem)
    meta['enterLog'] = [l for l in enter_province(s, prov).splitlines() if 'dspshim' not in l][-40:]
    snaps = [prov_snapshot(s)]
    meta['armyInside'] = tribe_army(s.ai(), owner, prov)
    s.live(f'sleep {settle}')
    snaps.append(prov_snapshot(s))
    (D / 'province.json').write_text(json.dumps(snaps, separators=(',', ':')))
    s.shot('inside', park=(400, 560))
    meta['exitLog'] = [l for l in exit_province(s, how).splitlines() if BATTLE_RX.search(l) and 'dspshim' not in l]
    st1 = s.ai()
    meta['ownerAfter'] = st1['owners'][prov]
    meta['armyAfter'] = tribe_army(st1, meta['ownerAfter'], prov) if meta['ownerAfter'] else None
    meta['armyAfterOldOwner'] = tribe_army(st1, owner, prov)
    meta['realmUnits'] = s.state()['units']
    s.save_to(next_slot(), D / 'after.tsg')
    alive = {}
    for i, v in snaps[-1]['men'].items():
        if v['hp'] > 0:
            alive[v['tribe']] = alive.get(v['tribe'], 0) + 1
    meta['aliveLastSnap'] = alive
    log(f'  {D.name}: армия {owner} в {prov}: до {meta["armyBefore"]} → внутри {meta["armyInside"]} → после {meta["armyAfterOldOwner"]}'
        f' (владелец {meta["ownerAfter"]}, живых в последнем снимке {alive})')


# ---------------------------------------------------------------- задачи съёмки
L0 = SETUP / 'L0.tsg'


def daily():
    """S2: Load B0 (1000 мс/сутки) → 16 раз по суткам, после каждых — сохранение tNN.tsg; ИИ по датам — ai.jsonl."""
    D = fresh('daily')
    put(B0, D / 'before.tsg')
    s = load_session(f's11-daily-{tag()}', B0)
    meta = dict(id='daily', before=str(B0.relative_to(MAIN)), err=None)
    tr = AITracer(s.mem, D / 'ai.jsonl')
    try:
        for k in range(1, 17):
            s.run_days(1)
            milestone(s, D, meta, f't{k:02d}')
    except Exception as e:
        meta['err'] = repr(e)
    finally:
        tr.stop()
        meta['missed'] = tr.missed
        finish(s, D, meta)


def make_l0():
    edit_tsg(B0, L0, 'r.msPerDay = 50')


LONG_MARKS = [1, 365, 730, 860]


def long_run():
    """S1: Load L0 (= B0, мс/сутки 50 — правка .tsg) → время до +860 суток; вехи каждые 50 суток; на отметках +1, +365,
    +730, +860 — aiprov над городом каждой провинции ИИ (критерий 7) и веха aNNN.tsg."""
    make_l0()
    D = fresh('long')
    put(L0, D / 'before.tsg')
    s = load_session(f's11-long-{tag()}', L0)
    meta = dict(id='long', before='_setup/L0.tsg', edited='msPerDay 1000 → 50 (только темп)', err=None, aiprov={})
    tr = AITracer(s.mem, D / 'ai.jsonl')
    d0 = s.day()
    try:
        stops = sorted(set(LONG_MARKS) | set(range(50, 861, 50)))
        for k in stops:
            s.run_until(lambda x: x['day'] >= d0 + k, label=f'+{k}')
            if k in LONG_MARKS:
                st = s.ai()
                ap = s.aiprov(ai_provs(st))
                meta['aiprov'][s.day()] = ap
                (D / 'aiprov.json').write_text(json.dumps(meta['aiprov'], indent=0))
                milestone(s, D, meta, f'a{k:03d}')
            else:
                milestone(s, D, meta, f't{k:03d}')
    except Exception as e:
        meta['err'] = repr(e)
    finally:
        tr.stop()
        meta['missed'] = tr.missed
        finish(s, D, meta)


def attack_run(sid, src, js, setup=None, tribe=1, max_days=900, every=25, after_days=6, label='', post=None, pre_arrive=None):
    """Поход ИИ: «до» = src с правкой js (подмостки); [setup(s, meta) в сеансе]; время, пока у племени tribe не появится отряд
    с числом > 1 и не исчезнет (вход в цель), ещё after_days суток. Вехи: каждые every суток, в момент выхода отряда, после."""
    D = fresh(sid)
    edit_tsg(src, D / 'before.tsg', js)
    s = load_session(f's11-{sid}-{tag()}', D / 'before.tsg')
    meta = dict(id=sid, src=str(Path(src).relative_to(MAIN)), edited=js, label=label, err=None)
    tr = AITracer(s.mem, D / 'ai.jsonl')
    try:
        if setup:
            setup(s, D, meta)
        milestone(s, D, meta, 't00')
        d0 = s.day()
        army = lambda x: [u for u in x['units'] if u['tribe'] == tribe and u['armies'] > 1]
        k = 0
        while s.day() < d0 + max_days:
            nxt = s.day() + every
            st = s.state()
            s.run_until(lambda x: x['day'] >= nxt or bool(army(x)), label=sid)
            k += 1
            st = s.state()
            if army(st):
                meta['departed'] = dict(day=st['day'], units=army(st))
                milestone(s, D, meta, 'dep')
                ptr = army(st)[0]['ptr']
                if pre_arrive:
                    near = lambda x: [u for u in x['units'] if u['ptr'] == ptr and u['town'] is None and u['f49'] <= 3]
                    s.run_until(lambda x: not any(u['ptr'] == ptr for u in x['units']) or bool(near(x)), label='near')
                    if any(u['ptr'] == ptr for u in s.state()['units']):
                        meta['preArrive'] = s.day()
                        milestone(s, D, meta, 'near')
                        pre_arrive(s, D, meta)
                s.run_until(lambda x: not any(u['ptr'] == ptr for u in x['units']), label='arrive')
                meta['arrived'] = s.day()
                milestone(s, D, meta, 'arr')
                if post:
                    post(s, D, meta)
                elif after_days:
                    s.run_days(after_days)
                    milestone(s, D, meta, 'after')
                break
            milestone(s, D, meta, f't{k:02d}')
        meta['log'] = [l for l in s.log().splitlines() if BATTLE_RX.search(l) and 'dspshim' not in l
                       and 'console' not in l][-60:]
    except GameOver as e:
        meta['gameOver'] = e.args[0]
        meta['log'] = [l for l in s.log().splitlines() if BATTLE_RX.search(l) and 'dspshim' not in l
                       and 'console' not in l][-60:]
    except Exception as e:
        meta['err'] = repr(e)
    finally:
        tr.stop()
        meta['missed'] = tr.missed
        meta['briefings'] = s.briefings
        meta['letters'] = s.letters
        finish(s, D, meta)
    return D


def cap_js(tribe):
    """Армии всех своих провинций племени = потолку (cap по ai.md §4, поля .tsg), остаток роста 0."""
    return (f"const own = r.provinces.items.map(p => p.owner); const e = g.empireAI[{tribe}];"
            f"e.provinces.forEach((p, i) => {{ if (own[i] === {tribe}) {{ const c = p.days === 0 ? p.capitalArmy : "
            f"Math.max(50, Math.trunc(p.capitalArmy * (p.fadeDays - p.days) / p.fadeDays)); p.army = c; p.armyRemainder = 0; }} }});"
            f"r.msPerDay = 100;")


DAILY = lambda k: SC / 'daily' / f't{k:02d}.tsg'


def attack_neutral():
    """S3: Axocopan на потолке (правка) → поход на нейтральную провинцию (без условий войны)."""
    attack_run('attack-neutral', DAILY(3), cap_js(1), label='Axocopan на потолке → нейтралы')


def owner0(provs, men=None):
    """В сеансе: консоль Realm `owner 0` над городами provs (Province_ChangeOwner — путь самой игры); men — в эти
    провинции войти и создать людей игрока консолью `man`."""
    def f(s, D, meta):
        meta['owner0'] = {}
        for i in provs:
            meta['owner0'][i] = s.con('owner 0', at=towns()[i])
        for i in (men or []):
            enter_province(s, i)
            s.live('sleep 1.5')
            meta.setdefault('men', {})[i] = s.con('man swordsman 0 6', at=(400, 300), expect='created')
            s.con('man spearman 0 4', at=(430, 320), expect='created')
            s.live('key Escape')
            s.live('wait_log "Shell Restored to Realm Shell" 10', 'sleep 2')
    return f


WAR_JS = 'g.tribes[0].relation[1] = 1; g.tribes[1].relation[0] = 1; g.tribes[0].modification[1] = r.day; g.tribes[1].modification[0] = r.day;'


def killtribe0(s, D, meta):
    """В сеансе: провинция 25 — консоль `killtribe 0` (все люди игрока умирают, как K0 этапа 10) → Realm."""
    enter_province(s, 25)
    s.live('sleep 1.5')
    meta['killtribe'] = s.con('killtribe 0', at=(400, 560))
    s.mark()
    s.live('key Escape')
    s.live('wait_log "Shell Restored to Realm Shell" 10', 'sleep 2', f'move {REALM_PARK[0]} {REALM_PARK[1]}')


def attack_player_empty():
    """S5а: война Axocopan–игрок (правка .tsg: relation 1/1, как Declare War Д1), Axocopan на потолке; в 25 люди игрока убиты
    консолью (killtribe 0). Цель с наименьшим баллом — 25 (ближайшая к столице 22 не миссионная чужая) → провинция сразу к ИИ."""
    attack_run('attack-player-empty', DAILY(3), cap_js(1) + WAR_JS, setup=killtribe0, label='ИИ → провинция игрока без людей')


def attack_player_empty2():
    """S5в: как S5б (тот же поход 31 → 25), но за ≤ 3 суток до прибытия люди игрока в 25 убиты (killtribe 0): провинция без
    людей не успевает стать нейтральной (в S5а она ушла нейтралам через 10 суток) → вход отряда ИИ в пустую провинцию игрока."""
    attack_run('attack-player-empty2', DAILY(3), cap_js(1) + WAR_JS, label='ИИ → провинция игрока без людей (убиты перед приходом)',
               pre_arrive=killtribe0)


def fight_in_25(s, D, meta):
    """После прибытия отряда ИИ в 25 (люди игрока есть): сохранение, вход игрока в 25 — снимки (люди ИИ из отряда), выход Emulate."""
    st = s.ai()
    meta['owner25'] = st['owners'][25]
    meta['enterLog'] = [l for l in enter_province(s, 25).splitlines() if 'dspshim' not in l][-40:]
    snaps = [prov_snapshot(s)]
    s.live('sleep 2')
    snaps.append(prov_snapshot(s))
    (D / 'province.json').write_text(json.dumps(snaps, separators=(',', ':')))
    s.shot('inside', park=(400, 560))
    meta['exitLog'] = [l for l in exit_province(s, 'emulate').splitlines() if BATTLE_RX.search(l) and 'dspshim' not in l]
    st1 = s.ai()
    meta['owner25After'] = st1['owners'][25]
    meta['army25After'] = st1['tribes'][1]['ai']['provs'][25][0]
    milestone(s, D, meta, 'after')


def attack_player_men():
    """S5б: то же без killtribe — в 25 люди игрока: отряд ИИ становится людьми (ArmyToUnit) и входит; затем вход игрока в 25,
    снимки людей ИИ, автобой Emulate."""
    attack_run('attack-player-men', DAILY(3), cap_js(1) + WAR_JS, label='ИИ → провинция игрока с людьми', post=fight_in_25)


def camps(s):
    P = s.mem.prov()
    return {i: b for i, b in s.mem.blds().items() if b['prov'] == P['ptr'] and b['name'] == 'Caravan Camp'}


def army_unit_to(s, D, meta, target):
    """Как e0 этапа 10: провинция 25 → лагерь (L) → рамка вокруг войска → в лагерь → Realm: отряд → Attack target →
    время до прибытия (отряд исчезает: стоит у входа в чужую провинцию)."""
    s.to_province()
    before = set(camps(s))
    s.live('key l', 'sleep 1', f'move {CAMP_AT[0]} {CAMP_AT[1]}', 'sleep 0.8', f'click {CAMP_AT[0]} {CAMP_AT[1]}', 'sleep 1.5')
    new = set(camps(s)) - before
    if not new:
        raise RuntimeError('лагерь не поставлен')
    camp = new.pop()
    s.live('move 160 180', 'down', 'sleep 0.2', 'move 230 270', 'sleep 0.2', 'move 300 365', 'sleep 0.2', 'up', 'sleep 0.8')
    s.live('move 760 590', 'sleep 0.5')
    s.live(f'move {CAMP_CLICK[0]} {CAMP_CLICK[1]}', 'sleep 0.3', f'rclick {CAMP_CLICK[0]} {CAMP_CLICK[1]}', 'sleep 12')
    meta['inCamp'] = s.mem.blds()[camp]['menInside']
    s.to_realm()
    milestone(s, D, meta, 'army')
    s.unit_cmd(25, target, 'attack')
    mine = lambda x: [u for u in x['units'] if u['tribe'] == 0]
    k = 0
    while mine(s.state()) and k < 8:
        nxt = s.day() + 15
        s.run_until(lambda x: x['day'] >= nxt or not mine(x), label='march')
        k += 1
        milestone(s, D, meta, f't{k:02d}')


def enter_32():
    """S4в: вторая провинция Axocopan — 32: Load B0 → отряд из 25 (лагерь) → Attack 32 → вход → армия людьми → Escape."""
    sid = 'enter-32-escape'
    D = fresh(sid)
    put(B0, D / 'before.tsg')
    s = load_session(f's11-{sid}-{tag()}', B0)
    meta = dict(id=sid, src=str(B0.relative_to(MAIN)), prov=32, how='escape', err=None)
    tr = AITracer(s.mem, D / 'ai.jsonl')
    try:
        army_unit_to(s, D, meta, 32)
        tr.stop()
        tr = None
        put(D / f't{len(meta["saves"]) - 1:02d}.tsg', D / 'arrived.tsg')
        enter_and_exit(s, D, meta, 32, 'escape')
    except Exception as e:
        meta['err'] = repr(e)
    finally:
        if tr:
            tr.stop()
        finish(s, D, meta)


def enter_ai(sid, src, prov, how='escape'):
    D = fresh(sid)
    put(src, D / 'before.tsg')
    s = load_session(f's11-{sid}-{tag()}', src)
    meta = dict(id=sid, src=str(Path(src).relative_to(MAIN)), prov=prov, how=how, err=None)
    try:
        enter_and_exit(s, D, meta, prov, how)
    except Exception as e:
        meta['err'] = repr(e)
    finally:
        finish(s, D, meta)


def enter_31():
    """S4а: этап 10 e0 (24 воина игрока у 31, война с Axocopan) → вход в 31 → ИИ ставит армию людьми → Escape."""
    enter_ai('enter-31-escape', E0 / 'after.tsg', 31, 'escape')


def enter_31_emulate():
    """S4б: то же, выход Emulate (как Е1 этапа 10) — порядок людей в списках перед автобоем."""
    enter_ai('enter-31-emulate', E0 / 'after.tsg', 31, 'emulate')


def declare_war():
    """S6: Yaxuna знакома с игроком (правка relation 3/3, modification 0), игроку — 24 (сосед Yaxuna 29) консолью →
    ждать шаг дипломатии Yaxuna («война всем»)."""
    D = fresh('declare-war')
    js = 'g.tribes[0].relation[2] = 3; g.tribes[2].relation[0] = 3; r.msPerDay = 1000;'
    edit_tsg(DAILY(3), D / 'before.tsg', js)
    s = load_session(f's11-declare-war-{tag()}', D / 'before.tsg')
    meta = dict(id='declare-war', src=str(DAILY(3).relative_to(MAIN)), edited=js, err=None)
    tr = AITracer(s.mem, D / 'ai.jsonl')
    try:
        owner0([24])(s, D, meta)
        milestone(s, D, meta, 't00')
        d0 = s.day()
        for k in range(1, 4):
            s.run_until(lambda x: x['day'] >= d0 + 4 * k, label='dw')
            milestone(s, D, meta, f't{k:02d}', extra=dict(rel=[s.ai()['tribes'][0]['relation'][2], s.ai()['tribes'][2]['relation'][0]]))
        meta['log'] = [l for l in s.log().splitlines() if re.search(r'(?i)war|letter|diplom', l) and 'dspshim' not in l][-40:]
    except Exception as e:
        meta['err'] = repr(e)
    finally:
        tr.stop()
        finish(s, D, meta)


def date_jump():
    """S7: консоль Realm `date` (+1 год от t03) → 6 суток → рост за большой Δt (ai.md «Что проверить» п. 2); aiprov 22, 31."""
    D = fresh('date-jump')
    put(DAILY(3), D / 'before.tsg')
    s = load_session(f's11-date-jump-{tag()}', DAILY(3))
    meta = dict(id='date-jump', src=str(DAILY(3).relative_to(MAIN)), err=None)
    tr = AITracer(s.mem, D / 'ai.jsonl')
    try:
        d = s.day() + 365
        y, r_ = divmod(d, 365)
        meta['date'] = s.con(f'date {y} {r_ // 20 + 1} {r_ % 20 + 1}', expect='.')
        meta['dayAfterDate'] = s.day()
        milestone(s, D, meta, 't00')
        for k in range(1, 7):
            s.run_days(1)
            milestone(s, D, meta, f't{k:02d}')
        meta['aiprov'] = s.aiprov([22, 31, 6, 34, 0, 36, 5])
    except Exception as e:
        meta['err'] = repr(e)
    finally:
        tr.stop()
        finish(s, D, meta)


def manifest():
    rows = []
    for p in sorted(SC.rglob('*')):
        if p.is_file() and '_in' not in p.parts and '_probe' not in p.parts:
            rows.append(f'{sha(p)}  {p.relative_to(MAIN)}')
    MANIFEST.write_text('\n'.join(rows) + '\n')
    print(len(rows), 'файлов →', MANIFEST)


TASKS = {'probe': probe, 'daily': daily, 'long': long_run, 'attack-neutral': attack_neutral,
         'attack-player-empty': attack_player_empty, 'attack-player-men': attack_player_men, 'attack-player-empty2': attack_player_empty2, 'enter-31': enter_31, 'enter-32': enter_32,
         'enter-31-emulate': enter_31_emulate, 'declare-war': declare_war, 'date-jump': date_jump, 'manifest': manifest}

if __name__ == '__main__':
    a = sys.argv[1:]
    if not a or a[0] == 'list':
        print('\n'.join(TASKS))
        sys.exit(0)
    for t in a:
        stop_check()
        TASKS[t]()
