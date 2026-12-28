#!/usr/bin/env python3
"""Этап 107: одно сохранение с союзом загружается в эталоне несколько раз; пишем исходы и расход ГСЧ.

  python3 -I ally_oracle.py run <имя> [--save FILE] [--days N] [--key m] [--pre вариант]   # один сеанс (своя блокировка)
  python3 -I ally_oracle.py table [имена…]       # сводка по записям
  python3 -I ally_oracle.py records <файл>       # записи для тестов порта (port/tests/data/alliance-107.json)
  python3 -I ally_oracle.py calls <имя>          # места вызова ГСЧ после Load
  python3 -I ally_oracle.py cmp <a> <b>          # первое различие последовательностей вызовов ГСЧ

Записи — work/107-alliance-random/runs/<имя>/: days.jsonl (смена даты/владельцев/отношений: день, count и x ГСЧ), rnd.bin
(rndshim этапа 17), game.tlog, meta.json. Память игры только читается.
"""
import argparse, collections, json, os, random, shutil, signal, struct, sys, threading, time
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
from olib import *  # noqa: E402,F401
from names import name  # noqa: E402

OUT = WORK / 'runs'
RNDSHIM = MAIN / 'work/17-ai-tactics/rnd/rndshim.so'
ENV = ('LD_PRELOAD=/usr/local/lib/dspshim.so:/usr/games/theocracy_base/save/rndshim.so',)
PAUSE_BTN, DIP_OK = (277, 13), (408, 387)
HUMAN = MAIN / 'work/human-saves/save09.tsg'


class DayTracer:
    """Опрос памяти ~1 кГц: строка на каждую смену (дата, владельцы, отношения); rng — на момент первого снимка."""

    def __init__(self, mem, path):
        self.m, self.rows, self.stop_ev = mem, [], threading.Event()
        self.path = path
        R = mem.u32(REALM_PTR)
        self.R, self.provs, self.tr = R, coll(mem, R + 0x1468), tribes_ptrs(mem)[:6]
        self.th = threading.Thread(target=self._run, daemon=True)
        self.th.start()

    def snap(self):
        m = self.m
        own = [m.read(p + 0x40aae, 1)[0] for p in self.provs]
        rel = [list(struct.unpack('<8i', m.read(t + 8, 32))) for t in self.tr]
        r = rng(m)
        return realm_day(m), own, rel, [r['count'], r['x']]

    def _run(self):
        last = None
        while not self.stop_ev.is_set():
            try:
                d, own, rel, r = self.snap()
            except (OSError, struct.error):
                time.sleep(0.01)
                continue
            if (d, own, rel) != last:
                self.rows.append({'t': round(time.time(), 4), 'day': d, 'rng': r, 'own': own, 'rel': rel})
                last = (d, own, rel)
            time.sleep(0.0005)

    def stop(self):
        self.stop_ev.set()
        self.th.join(5)
        with open(self.path, 'w') as f:
            for r in self.rows:
                f.write(json.dumps(r, separators=(',', ':')) + '\n')


def play(s, until, ally, key, timeout=400):
    """Время идёт до даты until (или пока у союзника нет провинций); остановки: письмо державы — OK, прочее — Pause."""
    park = f'move {REALM_PARK[0]} {REALM_PARK[1]}'
    stops, t0 = [], time.time()
    if key != 'none':
        s.live(park, f'key {key}')  # клавиша скорости сама отпирает время (FUN_081f9390)
    last, tl = realm_day(s.mem), time.time()
    while time.time() - t0 < timeout:
        d, own, rel, _ = s.tr.snap()
        if d >= until or ally not in own or 'GAME OVER' in s.since():
            break
        if d != last:
            last, tl = d, time.time()
        elif time.time() - tl > 3:
            log(f'   стоим на {fmt_day(d)}')
            if len([x for x in stops if x == d]) > 4:
                log('   не двигается'); break
            if d not in stops:
                s.shot(f'stop-{d}')
            stops.append(d)
            if 'LINES =' in s.since():
                s.live('move 463 537', 'sleep 0.3', 'click 463 537', 'sleep 1')
                s.mark()
            s.live(f'move {DIP_OK[0]} {DIP_OK[1]}', 'sleep 0.3', f'click {DIP_OK[0]} {DIP_OK[1]}', 'sleep 0.7', park,
                   f'click {PAUSE_BTN[0]} {PAUSE_BTN[1]}')
            tl = time.time()
        time.sleep(0.02)
    return stops


class Staller:
    """Рывки машины: игру останавливаем (SIGSTOP) на 25…60 мс в случайные моменты — кадр Realm длиннее суток. Только наш
    процесс эталона; память и код не трогаем."""

    def __init__(self, pid, every, seed):
        self.pid, self.every, self.r, self.ev, self.n = pid, every, random.Random(seed), threading.Event(), 0
        self.th = threading.Thread(target=self._run, daemon=True)
        self.th.start()

    def _run(self):
        while not self.ev.wait(self.r.uniform(0.5, 1.5) * self.every):
            os.kill(self.pid, signal.SIGSTOP)
            time.sleep(self.r.uniform(0.025, 0.06))
            os.kill(self.pid, signal.SIGCONT)
            self.n += 1

    def stop(self):
        self.ev.set()
        self.th.join(5)


class Slow(Staller):
    """Медленная машина: цикл «стоп ms мс — ход 4 мс», кадр Realm ≈ ms + 4 мс."""

    def _run(self):
        while not self.ev.wait(0.004):
            os.kill(self.pid, signal.SIGSTOP)
            time.sleep(self.every / 1000)
            os.kill(self.pid, signal.SIGCONT)
            self.n += 1


def pre(s, kind):
    """Действия игрока до пуска времени (время стоит)."""
    if kind == 'none':
        return
    if kind == 'wait':
        s.live('sleep 15')
    elif kind == 'mouse':
        for i in range(12):
            s.live(f'move {200 + 35 * i} {200 + 20 * i}', 'sleep 0.2')
    elif kind == 'province':
        s.to_province()
        s.live('sleep 2')
        s.to_realm()
    else:
        sys.exit(f'нет варианта {kind}')


SHIFT_F1 = ('keydown Shift_L', 'sleep 0.1', 'key F1', 'sleep 0.1', 'keyup Shift_L')
TRACK, TRAVEL, SLIDE_Y = 298, 83, 15    # ползунок Realm: x дорожки, ход бегунка (104 − 21), середина высоты (этап 82)


def acts(s, d0, text):
    """Действия «;»: key:b | pause | day:n | sleep:с | drag:шкала:шагов (бегунок мышью, 1 шаг — рывком) | help:с (Shift+F1, Escape)."""
    ex = []
    for t in text.split(';'):
        k, *v = t.split(':')
        n0 = len(s.tr.rows)
        if k == 'key':
            s.live(f'move {REALM_PARK[0]} {REALM_PARK[1]}', f'key {v[0]}')
        elif k == 'pause':
            s.live(f'move {PAUSE_BTN[0]} {PAUSE_BTN[1]}', 'sleep 0.1', f'click {PAUSE_BTN[0]} {PAUSE_BTN[1]}')
        elif k == 'day':
            while realm_day(s.mem) < d0 + int(v[0]):
                time.sleep(0.002)
        elif k == 'sleep':
            time.sleep(float(v[0]))
        elif k == 'drag':
            at = lambda q: TRACK + (((q - 1) * 0xffff // 99) & 0xffff) * TRAVEL // 0xffff
            x0 = at(1000 // s.mem.u32(s.mem.u32(REALM_PTR) + 0x1408)) + 8
            x1, n = TRACK + -(-(int(v[0]) - 1) * TRAVEL // 99) + 8, int(v[1])
            s.live(f'move {x0} {SLIDE_Y}', 'sleep 0.06', 'down', 'sleep 0.04',
                   *[c for i in range(1, n + 1) for c in (f'move {x0 + (x1 - x0) * i // n} {SLIDE_Y}', 'sleep 0.012')], 'sleep 0.04', 'up')
        elif k == 'help':
            s.live(*SHIFT_F1, 'sleep 1')
            s.shot('help')
            time.sleep(float(v[0]))
            s.live('key Escape', 'sleep 0.3')
        else:
            sys.exit(f'нет действия {t}')
        ex.append({'act': t, 'day': realm_day(s.mem) - d0, 'msPerDay': s.mem.u32(s.mem.u32(REALM_PTR) + 0x1408), 'rows': [n0, len(s.tr.rows)]})
    return ex


def run(a):
    stop_check()
    d = OUT / a.name
    if d.exists():
        shutil.rmtree(d)
    d.mkdir(parents=True)
    sv = d / 'save'
    put(a.save, sv / 'save00.tsg')
    put(RNDSHIM, sv / 'rndshim.so')
    s = Session(f's107-{a.name}', saves=sv, env=ENV)
    ok = False
    try:
        s.load(0)
        s.tr = DayTracer(s.mem, d / 'days.jsonl')
        d0 = realm_day(s.mem)
        r0 = rng(s.mem)
        pre(s, a.pre)
        r1 = rng(s.mem)
        s.mark()
        st = Staller(s.mem.pid, a.stall, a.seed) if a.stall else Slow(s.mem.pid, a.slow, 0) if a.slow else None
        if a.switch:                    # «клавиша:сутки:секунд» — идти на этой скорости до суток, ещё столько секунд — и a.key
            k0, dd, sec = a.switch.split(':')
            s.live(f'move {REALM_PARK[0]} {REALM_PARK[1]}', f'key {k0}')
            while realm_day(s.mem) < d0 + int(dd):
                time.sleep(0.002)
            time.sleep(float(sec))
        done = acts(s, d0, a.acts) if a.acts else []
        stops = play(s, d0 + a.days, a.ally, a.key)
        if st:
            st.stop()
        s.shot('end')
        s.tr.stop()
        ok = True
        meta = {'save': str(a.save), 'day0': d0, 'rngLoad': r0, 'rngBeforeRun': r1, 'pre': a.pre, 'key': a.key, 'switch': a.switch, 'acts': done, 'slow': a.slow, 'stall': a.stall, 'stalls': st.n if st else 0, 'stops': stops,
                'msPerDay': s.mem.u32(s.mem.u32(REALM_PTR) + 0x1408), 'end': realm_day(s.mem), 'ally': a.ally}
        (d / 'meta.json').write_text(json.dumps(meta, ensure_ascii=False, indent=1) + '\n')
        put(GAME_SAVE / 'rnd.bin', d / 'rnd.bin')
    finally:
        s.quit()
    for f in ('game.tlog', *[p.name for p in s.dir.glob('*.png')]):
        if (s.dir / f).exists():
            put(s.dir / f, d / f)
    shutil.rmtree(sv)
    log('готово', a.name, ok)
    table([a.name])


def rows(n):
    return [json.loads(l) for l in open(OUT / n / 'days.jsonl')]


def table(names):
    for n in names or sorted(p.name for p in OUT.iterdir() if (p / 'days.jsonl').exists()):
        R, m = rows(n), json.loads((OUT / n / 'meta.json').read_text())
        ally, d0 = m['ally'], m['day0']
        ann, war, other = [], [], []
        for p, q in zip(R, R[1:]):
            # строка с прежней датой — снимок посреди суток (передача уже была, дата +1 ещё нет): относим к новой дате
            dd = q['day'] - d0 + (q['day'] == p['day'])
            for i, (x, y) in enumerate(zip(p['own'], q['own'])):
                if x != y:
                    (ann if x == ally and y == 0 else other).append(f"{dd}:{i}" + ('' if x == ally and y == 0 else f'({x}>{y})'))
            for i in range(6):
                for j in range(i + 1, 6):
                    if p['rel'][i][j] != q['rel'][i][j] and q['rel'][i][j] == 1:
                        war.append(f"{dd}:{i}-{j}")
        l = R[-1]
        # сутки, посчитанные в одном кадре Realm: между сменами даты меньше половины мс_на_сутки
        D = [q for p, q in zip(R[:1] + R, R) if q is R[0] or q['day'] != p['day']]
        same = [q['day'] - d0 for p, q in zip(D, D[1:]) if q['day'] == p['day'] + 1 and (q['t'] - p['t']) * 1000 < m['msPerDay'] / 2 or q['day'] > p['day'] + 1]
        print(f"## {n} (pre={m['pre']}, key={m['key']}, switch={m.get('switch', '')}, stalls={m.get('stalls', 0)}, slow={m.get('slow', 0)}) сутки 0…{l['day'] - d0}, ГСЧ в конце {l['rng'][0]}, остановки {[x - d0 for x in m['stops']]}")
        print('  передачи:', ' '.join(ann), '\n  прочие смены:', ' '.join(other), '\n  войны:', ' '.join(war), '\n  >1 суток за кадр:', same)


EDITS = {'edit-20-5.tsg': [20, 5], 'edit-20-7.tsg': [20, 7]}  # правки save09 (edit-tsg.ts): провинция → новый владелец (Teotitlan, нейтралы)


def records(dst):
    """Записи для тестов порта: порядок передач, сутки письма о войне (игра стоит на нём) и расход ГСЧ в этот миг."""
    out = {}
    for n in sorted(p.name for p in OUT.iterdir() if (p / 'meta.json').exists()):
        R, m = rows(n), json.loads((OUT / n / 'meta.json').read_text())
        sv = Path(m['save']).name
        if sv not in ('save09.tsg', *EDITS) or m['pre'].startswith('prov') or m.get('slow') or m.get('stalls'):
            continue
        a, d0, order, war = m['ally'], m['day0'], [], None
        for p, q in zip(R, R[1:]):
            order += [i for i, (x, y) in enumerate(zip(p['own'], q['own'])) if x == a and y == 0]
            if war is None and p['rel'][0][a] != 1 and q['rel'][0][a] == 1:
                # письмо — последняя остановка до смены отношений (она видна, когда письмо закрыто); раньше бывает стоянка на старте (slow12)
                war = {'day': max(x for x in m['stops'] if x <= q['day']) - d0, 'rng': q['rng'][0]}
        out[n] = {'key': m['key'], 'switch': m.get('switch', ''), 'acts': [x['act'] for x in m.get('acts', [])], 'order': order, 'war': war}
        if sv in EDITS:
            out[n]['owner'] = EDITS[sv]
    src = 'эталон, stages/107-alliance-random/src/ally_oracle.py records; сохранение человека save09.tsg (owner — его правка: [провинция, владелец])'
    Path(dst).write_text('{\n "source": ' + json.dumps(src, ensure_ascii=False) + ',\n "runs": {\n' + ',\n'.join(f'  {json.dumps(k)}: {json.dumps(v)}' for k, v in out.items()) + '\n }\n}\n')


def calls_of(n):
    b = (OUT / n / 'rnd.bin').read_bytes()
    r = [struct.unpack_from('<12I', b, i) for i in range(0, len(b) - 47, 48)]
    r = [x for x in r if x[1] == RNG_ADDR]
    st = max((i for i, x in enumerate(r) if x[2] == 1), default=0)
    return r[st:]


def calls(n):
    c = collections.Counter(' < '.join(name(a) for a in x[5:9]) for x in calls_of(n))
    for k, v in c.most_common(40):
        print(v, k)


def cmp(a, b):
    A, B = calls_of(a), calls_of(b)
    for i, (x, y) in enumerate(zip(A, B)):
        if x[2:4] + x[5:8] != y[2:4] + y[5:8]:
            break
    else:
        print('одинаковы на', min(len(A), len(B)), 'вызовах;', len(A), len(B)); return
    print('первое различие — вызов', A[i][2])
    for t, r in ((a, A), (b, B)):
        for j in range(max(0, i - 3), i + 6):
            print(t, r[j][2], ' < '.join(name(q) for q in r[j][5:9]))
    for t in (a, b):
        q = [r for r in rows(t) if r['rng'][0] <= A[i][2]]
        print(t, 'дата около:', q[-1]['day'] - rows(t)[0]['day'] if q else None)


if __name__ == '__main__':
    p = argparse.ArgumentParser()
    p.add_argument('cmd'); p.add_argument('names', nargs='*')
    p.add_argument('--save', default=str(HUMAN)); p.add_argument('--days', type=int, default=130)
    p.add_argument('--key', default='m'); p.add_argument('--pre', default='none'); p.add_argument('--ally', type=int, default=4)
    p.add_argument('--switch', default=''); p.add_argument('--acts', default=''); p.add_argument('--slow', type=float, default=0)
    p.add_argument('--stall', type=float, default=0); p.add_argument('--seed', type=int, default=1)
    a = p.parse_args()
    if a.cmd == 'run':
        a.name = a.names[0]; run(a)
    elif a.cmd == 'table':
        table(a.names)
    elif a.cmd == 'records':
        records(a.names[0])
    elif a.cmd == 'calls':
        calls(a.names[0])
    elif a.cmd == 'cmp':
        cmp(*a.names)
