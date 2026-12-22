#!/usr/bin/env python3
"""Этап 88 (Б): вторжение игрока в провинцию ИИ — запись эталона по кадрам (ГСЧ + все люди провинции).

  ORACLE_LOCK_TIMEOUT=10800 python3 -I stages/88-enemy-tactics/src/oracle88.py run <сцена> [<сцена>…]   # живой эталон, блокировка — в olib88/out/run
  python3 -I stages/88-enemy-tactics/src/oracle88.py manifest      # → stages/88-enemy-tactics/out/manifest-oracle.sha256
  python3 -I stages/88-enemy-tactics/src/oracle88.py lab           # → port/states/battles/e88-*.json (каталог состояний)
  python3 -I stages/88-enemy-tactics/src/oracle88.py start <сцена>…  # только собрать start.tsg (build.ts)

Сцена: сохранение (человека или собранное build.ts: сохранение человека + поход + сутки Realm порта) → Load → правый щелчок по
городу провинции (войско игрока уже у точки входа, «под атакой») → вход; игрок стоит, приказов нет → до `frames` кадров или пока не
кончатся живые одной из сторон. rndshim этапа 17 — каждый cRandom::Rnd с кадром провинции. Память игры только читается.
work/88-enemy-tactics/oracle/<сцена>/: start.tsg, trace.jsonl.gz (первая строка — keys, далее {f, rng, ai, rs, la, queue, men: {номер: [поля]}}),
rnd.bin.gz (записи шима), rnd.json ([[кадр, count после вызовов кадра]…]), meta.json, game.log.
"""
import gzip, hashlib, json, os, shutil, signal, struct, subprocess, sys, threading, time
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
from olib88 import *  # noqa

SAVES = MAIN / 'work/human-saves'
MANIFEST = REPO / 'stages/88-enemy-tactics/out/manifest-oracle.sha256'
RNG_SERVER, AI_PTR, LOOK_SERVER, REC = 0x8598718, 0x84c75b4, 0x859ae40, 48
KEYS = ['x', 'y', 'hp', 'tribe', 'caste', 'doing', 'dir', 'mode', 'status', 'st', 'xp', 'leader', 'building', 'target', 'atkTarget',
        'destX', 'destY', 'routeLen', 'routePos', 'rs', 'bw', 'frame', 'speed', 'userCmd', 'att', 'def']
OFF = {**MAN_FIELDS, 'rs': (0x14c, '<i'), 'bw': (0x164, '<H'), 'userCmd': (0x1ac, '<i')}

# сцена: сохранение, провинция, город на карте Realm (клетка экрана: towns.ts), наибольшее число кадров; build — (откуда, сколько) для build.ts
SCENES = {
    'h35': dict(save='save07.tsg', prov=35, town=(647, 395), frames=3700),
    'h12': dict(save='save06.tsg', prov=12, frames=3500),
    'p0': dict(save='save05.tsg', prov=0, build=(31, 170), frames=3200),
    'p30': dict(save='save05.tsg', prov=30, build=(31, 170), frames=3200),
    'p24': dict(save='save05.tsg', prov=24, build=(31, 170), frames=2400),
    'p40': dict(save='save01.tsg', prov=40, build=(33, 170), frames=2300),
    'p26': dict(save='save01.tsg', prov=26, build=(33, 170), frames=2000),
    'p5': dict(save='save01.tsg', prov=5, build=(8, 170), frames=1500),
    'p2': dict(save='save01.tsg', prov=2, build=(8, 170), frames=1500),
    'p41': dict(save='save01.tsg', prov=41, build=(33, 170), frames=1200),
    # с приказом: рамка по всему войску у входа → правый щелчок (идти) в клетку order; боевой ИИ запрещён миссией
    'p26a': dict(save='save01.tsg', prov=26, build=(33, 170), frames=1500, order=(90, 180)),
    'p5a': dict(save='save01.tsg', prov=5, build=(8, 170), frames=2600, order=(70, 215)),
    # герой-лучник 1204 (save02) во главе 4 мечников, вторжение в 40 (армия ИИ 8) — hero88.ts, Р2 (0x80b0440)
    'hero': dict(save='save02.tsg', prov=40, hero=8, frames=2200),
    # бои миссий этапа 28 (late-missions: 8, 4, 10) — по кадрам: 8 — вход щелчком от before.tsg; 4 и 10 — автовход по брифингу (late88.ts)
    'm8': dict(save='m8', prov=11, frames=600),
    'bm2': dict(save='b-m2', prov=26, frames=600),   # успех М2 (этап 41, кусок Б): владелец 26 — игрок, исход на первой проверке
    'm4': dict(save='m4', prov=28, auto=523576, frames=600),
    'm10': dict(save='m10', prov=38, auto=521724, frames=600),
    'p2a': dict(save='save01.tsg', prov=2, build=(8, 170), frames=2600, order=(140, 250)),
}


def node(script, *args):
    r = subprocess.run(['node', '--no-deprecation', '--import', './register.mjs', script, *map(str, args)], cwd=HERE, capture_output=True, text=True)
    if r.returncode:
        raise RuntimeError(r.stdout[-1000:] + r.stderr[-2000:])
    return r.stdout


def start(name):
    sc, D = SCENES[name], WORK / name
    D.mkdir(parents=True, exist_ok=True)
    late = MAIN / ('work/41-verify-tails/b/scenes' if sc['save'].startswith('b-') else 'work/28-verify-late/scenes') / sc['save'] / 'before.tsg'
    if 'auto' in sc:
        log(node('late88.ts', late, D / 'start.tsg', sc['auto']).strip().splitlines()[-1])
    elif late.exists():
        put(late, D / 'start.tsg')
    elif 'hero' in sc:
        log(node('hero88.ts', SAVES / sc['save'], D / 'start.tsg', sc['hero']).strip().splitlines()[-1])
    elif 'build' in sc:
        log(node('build.ts', SAVES / sc['save'], D / 'start.tsg', sc['build'][0], sc['prov'], sc['build'][1]).strip().splitlines()[-1])
    else:
        put(SAVES / sc['save'], D / 'start.tsg')
    return D / 'start.tsg'


class Tracer:
    """Люди текущей провинции по кадрам — сразу в gz (кадр пишется, когда счётчик ушёл дальше: последний целый снимок кадра)."""

    def __init__(self, mem, path, dense=0):
        # dense: до этого кадра снимается каждый кадр — своя игра замирает (SIGSTOP) после тела кадра на время чтения
        self.m, self.n, self.pend, self.alive, self.dense = mem, 0, None, None, dense
        self.fo = gzip.open(path, 'wt', compresslevel=3)
        self.fo.write(json.dumps({'keys': KEYS}) + '\n')
        self.stop_ev = threading.Event()
        self.th = threading.Thread(target=self._run, daemon=True)
        self.th.start()

    def asleep(self):
        with open(f'/proc/{self.m.pid}/stat') as f:
            return f.read().rsplit(')', 1)[1].split()[0] == 'S'

    def snap(self):
        P = self.m.u32(CURPROV_ADDR)
        if not P:
            return None
        men, p2i, req, live = {}, {}, {}, [0, 0]
        raw = [(i, p, self.m.read(p, 0x210)) for i, p in enumerate(self.m.man_ptrs(20000)) if p]
        raw = [(i, p, b) for i, p, b in raw if struct.unpack_from('<I', b, 0xc4)[0] == P]
        for i, p, b in raw:
            p2i[p] = i
            req[struct.unpack_from('<I', b, 0x19c)[0]] = i
        for i, p, b in raw:
            v = [struct.unpack_from(OFF[k][1], b, OFF[k][0])[0] for k in KEYS]
            ld = v[11]
            v[11] = p2i.get(ld, -1) if ld else 0
            men[i] = v
            if v[3] <= 7 and v[2] > 0 and v[5] not in (2, 10) and not v[12]:
                live[0 if v[3] == 0 else 1] += 1
        ai = self.m.u32(AI_PTR)
        st = self.m.read(ai + 0x14, 5) if ai else None
        rs, la = struct.unpack('<ii', self.m.read(0x865aa84, 8))
        q, nd, n = [], self.m.u32(LOOK_SERVER), 0
        while nd and n < 4096:
            nxt = self.m.u32(nd)
            if not nxt:
                break
            q.append(req.get(nd, f'0x{nd:x}'))
            nd, n = nxt, n + 1
        self.live = live
        return dict(ai=[st[0], struct.unpack('<i', st[1:5])[0]] if ai else None, rs=rs, la=la, queue=q, men=men)

    def flush(self):
        if self.pend:
            f, rng, s = self.pend
            self.fo.write(json.dumps({'f': f, 'rng': rng, **s}, separators=(',', ':')) + '\n')
            self.n += 1
            self.alive = self.live
            self.pend = None

    def _run(self):
        done = -1
        while not self.stop_ev.is_set():
            try:
                f1 = self.m.frame()
                if f1 == done:
                    time.sleep(0.002)
                    continue
                if 0 < f1 <= self.dense and self.m.u32(CURPROV_ADDR):
                    # только когда игра сама спит между кадрами: остановка посреди шага 18 съела бы его 30 мс (добор осмотра)
                    t1 = time.time()
                    while self.m.frame() == f1 and not self.asleep() and time.time() - t1 < 0.2:
                        time.sleep(0.001)
                    if self.m.frame() != f1:
                        continue
                    os.kill(self.m.pid, signal.SIGSTOP)
                    try:
                        self.pend = (f1, list(struct.unpack('<II', self.m.read(RNG_ADDR, 8))), self.snap())
                    finally:
                        os.kill(self.m.pid, signal.SIGCONT)
                    self.flush()
                    done = f1
                    continue
                r1 = self.m.read(RNG_ADDR, 8)
                s = self.snap()
                f2, r2 = self.m.frame(), self.m.read(RNG_ADDR, 8)
            except (OSError, struct.error):
                time.sleep(0.01)
                continue
            if s and f1 == f2 and r1 == r2:
                time.sleep(0.002)          # тело кадра кончилось? ГСЧ и счётчик всё ещё те же
                if self.m.read(RNG_ADDR, 8) != r1:
                    continue
                self.pend = (f1, list(struct.unpack('<II', r1)), s)
                self.flush()
                done = f1

    def stop(self):
        self.stop_ev.set()
        self.th.join(5)
        self.fo.close()
        return self.n


def rnd_digest(D):
    """rnd.bin → rnd.json: [[кадр, count RandomServer после вызовов кадра]…] с последнего сброса (Load)."""
    b = (D / 'rnd.bin').read_bytes()
    last, gaps, prev = {}, 0, None
    for r in struct.iter_unpack('<12I', b[:len(b) // REC * REC]):
        if r[1] != RNG_SERVER:
            continue
        if r[2] == 1:
            last, prev = {}, None
        if prev is not None and r[2] != prev + 1:
            gaps += 1
        prev = r[2]
        last[r[4]] = r[2]
    (D / 'rnd.json').write_text(json.dumps(sorted(last.items()), separators=(',', ':')))
    with open(D / 'rnd.bin', 'rb') as fi, gzip.open(D / 'rnd.bin.gz', 'wb', compresslevel=4) as fo:
        shutil.copyfileobj(fi, fo)
    (D / 'rnd.bin').unlink()
    return dict(calls=len(b) // REC, gaps=gaps)


def cam(s, cx, cy, meta):
    """Камера (подмостки, запись viewX/viewY; на симуляцию не влияет): клетка (cx, cy) — в точке (320, 300) экрана."""
    P = s.mem.u32(CURPROV_ADDR)
    v = [cx * 32 + 16 - 320, cy * 10 + 30 - 300]
    poke(s.mem, P + PROV_VIEW[0], '<i', v[0])
    poke(s.mem, P + PROV_VIEW[1], '<i', v[1])
    s.live('sleep 0.4')
    meta.setdefault('pokes', []).append({'frame': s.mem.frame(), 'view': v})


def dump_map(m, out):
    """Типы клеток карты провинции (байт [0] клетки, 15 байт на клетку) сразу после входа — для сверки «земли радара»."""
    M = m.u32(CURPROV_ADDR) + 4
    w, h = m.u32(M + 0x40044), m.u32(M + 0x40048)
    n = w * (h - 1) + (w - 1) + ((h - 1) >> 1) + 1
    out.write_text(json.dumps(dict(w=w, h=h, type=m.read(m.u32(M + 0x40040), n * 15)[::15].hex())))


def give_order(s, tr, target, meta):
    """Честный ввод: рамка вокруг своих → набор выделения → камера на цель → правый щелчок → первый кадр, где у выделенного mode 0."""
    m = s.mem
    P = m.u32(CURPROV_ADDR)
    own = [d for d in (m.man(p, {'x', 'y', 'tribe', 'hp', 'prov', 'building'}) for p in m.man_ptrs(20000) if p)
           if d['prov'] == P and d['tribe'] == 0 and d['hp'] > 0 and d['x'] >= 0 and not d['building']]
    xs, ys = sorted(d['x'] for d in own), sorted(d['y'] for d in own)
    cam(s, (xs[0] + xs[-1]) // 2, (ys[0] + ys[-1]) // 2, meta)
    x0, y0 = screen_of(m, xs[0], ys[0])
    x1, y1 = screen_of(m, xs[-1], ys[-1])
    x0, y0, x1, y1 = max(4, x0 - 30), max(34, y0 - 40), min(630, x1 + 30), min(590, y1 + 15)
    s.live(f'move {x0} {y0}', 'sleep 0.2', 'down', f'move {(x0 + x1) // 2} {(y0 + y1) // 2}', 'sleep 0.2', f'move {x1} {y1}', 'sleep 0.3', 'up', 'sleep 0.6')
    who = sel(m, P)
    if not who:
        raise RuntimeError('рамка никого не выделила')
    cam(s, *target, meta)
    x, y = screen_of(m, *target)
    s.live(f'move {x} {y}', 'sleep 0.4')
    h = hover(m, P)
    f0 = m.frame()
    s.live(f'rclick {x} {y}')
    meta['order'] = dict(sel=who, target=list(target), box=[x0, y0, x1, y1], at=[x, y], hover=h, sentAt=f0, view=list(view_xy(m)))
    log('   приказ', meta['order'])


def order_exec(D, meta):
    """Кадр исполнения и клетки назначения — по трассе."""
    o = meta['order']
    ki, best, dest = {k: i for i, k in enumerate(KEYS)}, None, {}
    with gzip.open(D / 'trace.jsonl.gz', 'rt') as fi:
        next(fi)
        for l in fi:
            r = json.loads(l)
            if r['f'] < o['sentAt']:
                continue
            for w in o['sel']:
                v = r['men'].get(str(w))
                if v and v[ki['mode']] == 0 and w not in dest:
                    best = best or r['f']
                    dest[w] = [v[ki['destX']], v[ki['destY']], r['f']]
            if best and r['f'] > best + 40:
                break
    o['exec'], o['dest'] = best, dest


def auto_enter(s, meta):
    """Realm: пустить время (Pause) и закрывать окна Ok, пока брифинг миссии не переведёт в провинцию."""
    lines = s.log().count('LINES =')
    s.live('move 760 300', 'click 277 13')
    for _ in range(8):
        if s.live('wait_log "Shell Changed to Province Shell" 6'):
            return True
        n = s.log().count('LINES =')
        x, y = (463, 537) if n > lines else (408, 387)      # окно-свиток / окно сообщения
        meta.setdefault('windows', []).append('свиток' if n > lines else 'сообщение')
        s.live(f'move {x} {y}', 'sleep 0.3', f'click {x} {y}')
        if s.live('wait_log "Shell Changed to Province Shell" 3'):
            return True
        if n == lines:
            s.live('move 760 300', 'click 277 13')
        lines = n
    return False


def run(name):
    stop_check()
    sc, D = SCENES[name], WORK / name
    if not (D / 'start.tsg').exists():
        start(name)
    town = sc.get('town') or ([0, 0] if 'auto' in sc else None) or json.loads(node('towns.ts', D / 'start.tsg', sc['prov']))[str(sc['prov'])]
    shutil.rmtree(D / 'in', ignore_errors=True)
    (D / 'in').mkdir()
    put(D / 'start.tsg', D / 'in' / 'save00.tsg')
    put(RNDSHIM, D / 'in' / 'rndshim.so')
    s = Session(f's88-{name}', scen=('menu',), saves=D / 'in', env=RNDSHIM_ENV, idle=1200)
    meta = dict(id=name, **{k: v for k, v in sc.items() if k not in ('town', 'order')}, town=list(town), startSha=hashlib.sha256((D / 'start.tsg').read_bytes()).hexdigest())
    tr = None
    try:
        s.load(0)
        meta['globLoad'] = s.mem.glob()
        tr = Tracer(s.mem, D / 'trace.jsonl.gz', 160 if 'order' in sc else 0)
        s.mark()
        if 'auto' in sc:
            ok = auto_enter(s, meta)
        else:
            s.live(f'move {town[0]} {town[1]}', 'sleep 0.3', f'rclick {town[0]} {town[1]}')
            ok = s.live('wait_log "Shell Changed to Province Shell" 25')
        if not ok:      # окно миссии перед входом (5, 26, 2): Ok
            s.live('move 464 537', 'sleep 0.3', 'click 464 537')
            meta['missionWindow'] = True
            ok = s.live('wait_log "Shell Changed to Province Shell" 25')
        if not ok:
            s.shot('noenter')
            raise RuntimeError('не вошли в провинцию')
        dump_map(s.mem, D / 'map.json')
        if 'order' in sc:
            give_order(s, tr, sc['order'], meta)
        s.live('move 700 590')
        t0, over, still = time.time(), None, (0, time.time())
        while s.mem.frame() < sc['frames'] and time.time() - t0 < 900:
            time.sleep(1)
            if s.mem.frame() != still[0]:
                still = (s.mem.frame(), time.time())
            elif time.time() - still[1] > 12:   # окно итогов: счётчик кадров стоит
                meta['frozen'] = True
                break
            if STOP.exists():
                meta['stopped'] = True
                break
            if tr.alive and s.mem.frame() > 50 and not all(tr.alive):
                over = over or s.mem.frame()
                if s.mem.frame() > over + 40:
                    break
            if int(time.time() - t0) % 60 == 0:
                log(f'   кадр {s.mem.frame()}, живых {tr.alive}, снимков {tr.n}')
                s.alive()
        meta['last'], meta['alive'], meta['secs'] = s.mem.frame(), tr.alive, round(time.time() - t0)
        meta['ok'] = True
    except Exception as e:  # noqa
        meta['ok'], meta['error'] = False, repr(e)
        log('ОШИБКА', repr(e))
    finally:
        if tr:
            meta['frames_rec'] = tr.stop()
        s.quit()
    if meta.get('order'):
        order_exec(D, meta)
    for f in ('game.log',):
        if (s.dir / f).exists():
            put(s.dir / f, D / f)
    if RND_BIN.exists():
        put(RND_BIN, D / 'rnd.bin')
        meta['rnd'] = rnd_digest(D)
    shutil.rmtree(D / 'in', ignore_errors=True)
    (D / 'meta.json').write_text(json.dumps(meta, indent=1, ensure_ascii=False, default=str))
    log(name, {k: meta.get(k) for k in ('ok', 'error', 'last', 'alive', 'secs', 'frames_rec', 'rnd')})


def manifest():
    lines = []
    for p in sorted(WORK.rglob('*')):
        rel = p.relative_to(WORK)
        if p.is_file() and not any(x.startswith('_') or x == 'in' for x in rel.parts):
            lines.append(f'{hashlib.sha256(p.read_bytes()).hexdigest()}  work/88-enemy-tactics/oracle/{rel}')
    MANIFEST.write_text('\n'.join(lines) + '\n')
    log(f'{len(lines)} файлов → {MANIFEST}')


LAB = ['h35', 'h12', 'p0', 'p30', 'p41', 'p26a', 'p5a', 'hero']


def lab():
    """Состояния каталога e88/<сцена>: port/states/battles/e88-<сцена>.json (start.tsg — вне git, раздаёт дев-сервер из work/)."""
    for n in LAB:
        sc, f = SCENES[n], WORK / n / 'start.tsg'
        how = (f"герой 1204 с 4 мечниками, поход 25 → {sc['prov']}, армия ИИ {sc['hero']}" if 'hero' in sc
               else f"поход {sc['build'][0]} → {sc['prov']}, {sc['build'][1]} человек" if 'build' in sc else 'как есть')
        d = dict(name=f'e88/{n}', description=f"Этап 88 (замечание 57): войско игрока у точки входа провинции {sc['prov']} ИИ, перед входом "
                 f"(сохранение человека {sc['save']}: {how}). Смотреть: вид combat или play, команда enterProvince:province={sc['prov']}.",
                 origin='oracle', recreate=f'python3 -I stages/88-enemy-tactics/src/oracle88.py start {n} && python3 -I stages/88-enemy-tactics/src/oracle88.py lab',
                 files={'X': dict(file=f'88-enemy-tactics/oracle/{n}/start.tsg', sha256=hashlib.sha256(f.read_bytes()).hexdigest())}, prov=sc['prov'])
        (REPO / f'port/states/battles/e88-{n}.json').write_text(json.dumps(d, ensure_ascii=False, indent=1) + '\n')
    log(len(LAB), 'описаний')


if __name__ == '__main__':
    if sys.argv[1] == 'lab':
        lab()
    elif sys.argv[1] == 'manifest':
        manifest()
    else:
        for n in sys.argv[2:]:
            (start if sys.argv[1] == 'start' else run)(n)
