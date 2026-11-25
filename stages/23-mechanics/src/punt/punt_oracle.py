#!/usr/bin/env python3
"""Лодка испанцев cPunt против эталона — этап 23 (stages/23-mechanics/out/punt.md, scenarios.md раздел «Лодка»).

  python3 -I stages/23-mechanics/src/punt/punt_oracle.py <задача…|all>   # эталон под блокировкой этапа 0 (сеанс на задачу)
  python3 -I stages/23-mechanics/src/punt/punt_oracle.py manifest       # → out/manifest-punt.sha256
  python3 -I stages/23-mechanics/src/punt/punt_oracle.py list

Задачи (все «до» — сохранения эталона этапа 12 с правкой кодеком порта, edit-tsg.ts; правка — в meta.json):
  p25      start/t01.tsg + провинции 25 puntChecked := 1 и камера ближнего вида на точке лодки → Load → вход в 25 (кадры a, b
           через 3 с), ufoList из памяти → Escape → сохранение (puntChecked на месте?) → вход снова (кадр c, ufoList: одна лодка?)
  p15-32-5 start/t01.tsg + провинции 15, 32, 5 игроку (owner 0), puntChecked := 1, камеры 15 и 32 на лодке → вход в 15, 32, 5
           по очереди (кадр и ufoList в каждой; в 5 лодки быть не должно)
  landing  spain/L1-pre.tsg (накануне первой высадки, этап 12) + камера 25 на точке лодки → время до высадки (брифинг — Ok) →
           сохранение post.tsg (puntChecked) → вход в 25 → кадр и ufoList
Память игры только читается (mlib.Mem): текущая провинция 0x865aa80 → realMode +0x400fb, puntChecked +0x40a51, ufoList
(*(prov+0x40b80): узлы cNode {next, prev, vptr}; конец — узел с next = 0), поля cPunt +0xc кадр, +0x10/+0x14 точка, +0x1c жива;
число кадров анимации DAT_08645098.
→ ~/workspace/theocracy/work/23-mechanics/punt/<задача>/{before.tsg, *.tsg, *.png, game.log, meta.json}.
"""
import hashlib, json, re, shutil, struct, subprocess, sys, time
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
from mlib import *  # noqa: E402,F401

SC = WORK                                                  # work/23-mechanics/punt
MANIFEST = REPO / 'stages/23-mechanics/out/manifest-punt.sha256'
S12 = MAIN / 'work/12-missions/scenarios'
T01 = S12 / 'start/t01.tsg'                                # новая партия после первых суток (этап 12, С1)
L1PRE = S12 / 'spain/L1-pre.tsg'                           # накануне первой высадки испанцев (этап 12, С11)
B0 = MAIN / 'work/7-economy/scenarios/_setup/chain/0.tsg'  # для таблицы городов Realm

POINT = {15: (5719, 1486), 25: (3556, 712), 32: (2432, 913)}   # DAT_0865a1e0 + 8·p (punt.md §1)
# камера ближнего вида: лодка 428×373 по центру окна 800×546, затем границы BoundCoord1 (FUN_081d90a0: y ≥ 16·60 = 960) —
# такие значения эталон ставит сам при входе (первый прогон: 25 → (3370, 960), 32 → (2246, 960), 15 — без сдвига); в «до»
# пишем уже ограниченные, чтобы порт (вход — камера из сохранения как есть) рисовал то же. Как CAMERA в states/built/punt.ts.
CAMERA = {15: (5533, 1400), 25: (3370, 960), 32: (2246, 960)}
PUNT_VTABLE = 0x08361fe0
ANIM_FRAMES = 0x08645098
UFO_LIST = 0x40b80
PARK = (700, 590)
PAUSE_BTN = (277, 13)
BRIEF_OK = (463, 537)
DIP_OK = (408, 387)
EXIT_ESCAPE = (365, 331)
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


def cam_js(p):
    x, y = CAMERA[p]
    return f'{{ const p = r.provinces.items[{p}]; p.viewX = {x}; p.viewY = {y}; p.enterView = 0; }}'


_towns = None


def towns():
    """Город провинции i → точка экрана (x, y + 23) (этап 10: карта Realm с (0, 23))."""
    global _towns
    if _towns is None:
        c = node_json('peek-tsg.ts', B0, 'r.crosses.items.map(c=>[c.province, c.fields[0], c.fields[1]])')
        _towns = {p: (x, y + 23) for p, x, y in c}
    return _towns


def ufo_list(m):
    """ufoList открытой провинции: [{vptr, punt?: {frame, x, y, p3, alive}}]; провинции нет — None."""
    P = m.u32(CURPROV_ADDR)
    if not P:
        return None
    out = []
    node = m.u32(P + UFO_LIST)
    for _ in range(256):
        if not node or m.u32(node) == 0:
            break
        vptr = m.u32(node + 8)
        row = {'vptr': hex(vptr)}
        if vptr == PUNT_VTABLE:
            b = m.read(node, 0x20)
            fr, x, y, p3 = struct.unpack_from('<Iiii', b, 0xc)
            row['punt'] = {'frame': fr, 'x': x, 'y': y, 'p3': p3, 'alive': b[0x1c]}
        out.append(row)
        node = m.u32(node)
    return out


class PS(Session):
    events = None
    lines_seen = 0

    def log(self):
        return TS.sub('', super().log())

    def day(self):
        return realm_day(self.mem)

    def ms_per_day(self):
        return self.mem.u32(self.mem.u32(REALM_PTR) + 0x1408)

    def ev(self, kind, **kw):
        row = dict(kind=kind, day=self.day(), date=fmt_day(self.day()), rng=rng(self.mem), **kw)
        self.events.append(row)
        log(f'   [{row["date"]}] {kind} {json.dumps(kw, ensure_ascii=False)[:300]}')
        return row

    def wait_re(self, rx, p0, timeout=10):
        t0 = time.time()
        while time.time() - t0 < timeout:
            if re.search(rx, self.log()[p0:]):
                return True
            time.sleep(0.1)
        return False

    def snap(self, tag):
        P = self.mem.prov()
        u = ufo_list(self.mem)
        return self.ev('snap', tag=tag, prov={k: P[k] for k in P if k != 'ptr'} if P else None, ufo=u,
                       animFrames=self.mem.u32(ANIM_FRAMES), frame=self.mem.frame())

    def enter(self, i):
        x, y = (421, 352) if i == 25 else towns()[i]
        p0 = len(self.log())
        self.live(f'move {x} {y}', 'sleep 0.3', f'rclick {x} {y}')
        self.wait_re('(Shell Changed to Province Shell|LINES =)', p0, 30)
        if 'Shell Changed to Province Shell' not in self.log()[p0:] and re.search('LINES =', self.log()[p0:]):
            # провинция миссии: окно миссии (свиток) — кадр и Ok (Ok ведёт в провинцию)
            self.live('sleep 1.5')
            self.shot(f'enter-info-{i}')
            self.live(f'move {BRIEF_OK[0]} {BRIEF_OK[1]}', 'sleep 0.3', f'click {BRIEF_OK[0]} {BRIEF_OK[1]}')
            self.lines_seen = self.log().count('LINES =')
        if not self.wait_re('Shell Changed to Province Shell', p0, 30):
            self.shot(f'enter-fail-{i}')
            raise RuntimeError(f'не вошли в {i}')
        self.live('sleep 2', f'move {PARK[0]} {PARK[1]}', 'sleep 1')
        return [l for l in self.log()[p0:].splitlines() if re.search(r'Punt|Shell|Province', l)][:20]

    def leave(self):
        p0 = len(self.log())
        self.live('key Escape', 'sleep 0.8')
        if not self.wait_re('Shell Restored to Realm Shell', p0, 2):
            self.shot('exit-window', park=(400, 560))
            self.live(f'move {EXIT_ESCAPE[0]} {EXIT_ESCAPE[1]}', 'sleep 0.5', 'down', 'sleep 0.3', 'up')
        if not self.wait_re('Shell Restored to Realm Shell', p0, 20):
            self.shot('stuck', park=(400, 560))
            raise RuntimeError('не вышли в Realm')
        self.live('sleep 1.5', f'move {REALM_PARK[0]} {REALM_PARK[1]}', 'sleep 0.5')

    def save_to(self, slot, dst):
        p = self.save(slot)
        put(p, dst)
        return dst

    def run_until(self, pred, timeout=600):
        """Пустить время; окно брифинга испанцев (LINES =) — кадр и Ok; pred(day) — остановить."""
        self.mark()
        self.live(f'move {REALM_PARK[0]} {REALM_PARK[1]}', f'click {PAUSE_BTN[0]} {PAUSE_BTN[1]}')
        t0, last, tl = time.time(), self.day(), time.time()
        while True:
            d = self.day()
            nl = self.log().count('LINES =')
            if nl > self.lines_seen:
                self.lines_seen = nl
                self.live('sleep 1.5')
                self.shot(f'brief-{d}')
                self.ev('briefing')
                self.live(f'move {BRIEF_OK[0]} {BRIEF_OK[1]}', 'sleep 0.3', f'click {BRIEF_OK[0]} {BRIEF_OK[1]}', 'sleep 2')
                tl = time.time()
                continue
            if pred(d):
                self.live(f'click {PAUSE_BTN[0]} {PAUSE_BTN[1]}', 'sleep 0.5')
                break
            if d != last:
                last, tl = d, time.time()
            elif time.time() - tl > 4:
                self.shot(f'stop-{d}', park=REALM_PARK)
                self.live(f'move {DIP_OK[0]} {DIP_OK[1]}', 'sleep 0.3', f'click {DIP_OK[0]} {DIP_OK[1]}', 'sleep 1',
                          f'move {REALM_PARK[0]} {REALM_PARK[1]}', f'click {PAUSE_BTN[0]} {PAUSE_BTN[1]}')
                tl = time.time()
            if time.time() - t0 > timeout:
                raise RuntimeError('run_until: таймаут')
            time.sleep(0.02)
        # время стоит?
        for _ in range(6):
            a = self.day()
            time.sleep(max(0.5, self.ms_per_day() / 1000 * 3))
            if self.day() == a:
                return a
            self.live(f'click {PAUSE_BTN[0]} {PAUSE_BTN[1]}', 'sleep 0.3')
        raise RuntimeError('время не остановилось')


def fresh(tid):
    D = SC / tid
    shutil.rmtree(D, ignore_errors=True)
    D.mkdir(parents=True)
    return D


def open_session(tid, before):
    tmp = SC / '_in' / tid / 'save'
    shutil.rmtree(tmp.parent, ignore_errors=True)
    tmp.mkdir(parents=True)
    shutil.copyfile(before, tmp / 'save00.tsg')
    s = PS(f's23-punt-{tid}-{time.strftime("%m%d-%H%M%S")}', saves=tmp, idle=600)
    s.events = []
    s.load(0)
    s.lines_seen = s.log().count('LINES =')
    return s


def finish(s, D, meta):
    meta['events'] = s.events
    meta['puntLog'] = [l for l in s.log().splitlines() if 'Punt' in l]
    try:
        s.quit()
    finally:
        put(s.dir / 'game.log', D / 'game.log')
        for p in s.dir.glob('*.png'):
            put(p, D / p.name)
        meta['run'] = str(s.dir.relative_to(MAIN))
        (D / 'meta.json').write_text(json.dumps(meta, ensure_ascii=False, indent=1) + '\n')
    log('OK' if not meta.get('err') else f'FAIL {meta["err"]}', D.name)


def p25():
    D = fresh('p25')
    js = f'r.provinces.items[25].puntChecked = 1; {cam_js(25)}'
    edit_tsg(T01, D / 'before.tsg', js)
    meta = dict(id='p25', src='12-missions/scenarios/start/t01.tsg', edited=js, err=None)
    s = open_session('p25', D / 'before.tsg')
    try:
        s.snap('realm')
        meta['enterLog1'] = s.enter(25)
        s.snap('in25-a')
        s.shot('in25-a')
        s.live('sleep 3')
        s.snap('in25-b')
        s.shot('in25-b')
        s.leave()
        s.snap('realm-after')
        s.save_to(1, D / 'after-exit.tsg')
        meta['enterLog2'] = s.enter(25)
        s.snap('in25-c')
        s.shot('in25-c')
    except Exception as e:
        meta['err'] = repr(e)
    finally:
        finish(s, D, meta)


def p15_32_5():
    D = fresh('p15-32-5')
    js = ('for (const i of [15, 32, 5]) { r.provinces.items[i].owner = 0; r.provinces.items[i].puntChecked = 1; } '
          + cam_js(15) + ' ' + cam_js(32))
    edit_tsg(T01, D / 'before.tsg', js)
    meta = dict(id='p15-32-5', src='12-missions/scenarios/start/t01.tsg', edited=js, err=None, enter={})
    s = open_session('p15-32-5', D / 'before.tsg')
    try:
        for i in (15, 32, 5):
            meta['enter'][i] = s.enter(i)
            s.snap(f'in{i}')
            s.shot(f'in{i}')
            if i != 5:                       # 5 — последней; провинция миссии: выход не нужен (окна итога не снимаем)
                s.leave()
    except Exception as e:
        meta['err'] = repr(e)
    finally:
        finish(s, D, meta)


def landing():
    D = fresh('landing')
    js = cam_js(25)
    edit_tsg(L1PRE, D / 'before.tsg', js)
    meta = dict(id='landing', src='12-missions/scenarios/spain/L1-pre.tsg', edited=js, err=None)
    s = open_session('landing', D / 'before.tsg')
    try:
        h0 = mh_state(s.mem)
        s.ev('mh0', spainEntered=h0['spainEntered'], timers=h0['timers'])
        target = h0['timers'][2][0] + 1
        s.run_until(lambda d: d >= target or mh_state(s.mem)['spainEntered'] != h0['spainEntered'])
        s.live('sleep 1')
        h1 = mh_state(s.mem)
        s.ev('mh1', spainEntered=h1['spainEntered'], timers=h1['timers'])
        s.save_to(1, D / 'post.tsg')
        meta['enterLog'] = s.enter(25)
        s.snap('in25')
        s.shot('in25')
    except Exception as e:
        meta['err'] = repr(e)
    finally:
        finish(s, D, meta)


def manifest():
    rows = []
    for p in sorted(SC.rglob('*')):
        if p.is_file() and '_in' not in p.parts and '_sessions' not in p.parts and '_look' not in p.parts:
            rows.append(f'{sha(p)}  {p.relative_to(MAIN / "work")}')
    MANIFEST.write_text('# лодка cPunt: записи эталона (путь от ~/workspace/theocracy/work), src/punt/punt_oracle.py\n'
                        + '\n'.join(rows) + '\n')
    print(len(rows), 'файлов →', MANIFEST)


TASKS = {'p25': p25, 'p15-32-5': p15_32_5, 'landing': landing, 'manifest': manifest}

if __name__ == '__main__':
    a = sys.argv[1:]
    if not a or a[0] == 'list':
        print('\n'.join(TASKS))
        sys.exit(0)
    if a == ['all']:
        a = ['p25', 'p15-32-5', 'landing', 'manifest']
    for t in a:
        stop_check()
        TASKS[t]()
