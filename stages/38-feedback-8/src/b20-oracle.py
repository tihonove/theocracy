#!/usr/bin/env python3
"""Строка 20 (этап 38, исследование Б): автоповтор зажатой кнопки мыши в оригинале — замеры на эталоне.

  python3 -I stages/38-feedback-8/src/b20-oracle.py [--speed K] [--env K=V] [--tag ИМЯ] [--skip-prov] [--skip-realm]
  → ~/workspace/theocracy/work/38-feedback-8/b20/<tag>/{result.json, samples-*.json, *.png}

Два места (всё мышью, как человек; только ЧИТАЕМ память игры через /proc/<pid>/mem):
 (а) провинция: «+»/«−» рабов в панели стройки школы (cVOBldMIB, кнопки cVOAButton с SetRepeatValues(5, 750, 40, 3000)).
     Ставим школу как этап 37 (src/oracle/school.txt): Building Panel → School1 → каста → (240, 470); щелчок по стройке
     (291, 422) → панель; «+» раба (755, 273), «−» (755, 283). Зажимаем на N мс. Читаем у кнопки: +0xb6 нажата, +0xb7 фокус,
     +0xb8 взведена, +0xe5 счётчик кадров удержания, +0xe9 накопитель; трубу команд DAT_0864536c (индекс записи) — каждое
     сообщение кнопки (cVOBldMIB::Notify 0x80e1f70) кладёт в неё команду 0x1d/0x1c, если нашёлся человек.
 (б) Realm: окно Storage Limit (cPricesPanel, клавиша p → щелчок по своей провинции (421, 352)), ящик строки 0
     (cVOValueBox, vtable 0x08314660): ▲ (470, 222). Зажимаем на N мс. Читаем +0x2c0 значение, +0x2d0 d, +0x2d4 счётчик,
     +0x126 ▲ нажата (кнопка +0x70, её +0xb6).
Часы: счётчик кадров провинции 0x84ca135 (cProvince::Do), Frame_Counter libmvos (SwapBuffers — каждый кадр экрана),
shim_frame dspshim (вызовы cScreen::BeginRefresh). Опрос памяти ~1 мс в отдельном потоке, время — time.monotonic().
Помощники сеанса — по образцу stages/36-feedback-6/src/oracle_bld.py (чужой src не импортируем).
"""
import argparse, json, os, shutil, struct, subprocess, sys, threading, time
from pathlib import Path

HERE = Path(__file__).resolve().parent
REPO = HERE.parents[2]
MAIN = Path.home() / 'workspace/theocracy'
ORACLE = REPO / 'stages/0-oracle/out'
RUNS = MAIN / 'work/0-oracle/runs'
STOP = MAIN / 'sprints/STOP'
CHROOT = MAIN / 'work/0-oracle/chroot'
PF_ADDR = 0x84ca135                      # счётчик кадров провинции (cProvince::Do ++), README этапа 0
PIPE_W, PIPE_N = 0x0864536c, 0x08645364  # труба команд: индекс записи, размер (cVOBldMIB::Notify)
VT_VALUEBOX = 0x08314660                 # vtable cVOValueBox (readable cVOValueBox.c)
LIB_FRAME_COUNTER = 0xaefd0              # libmvos: D Frame_Counter (nm -D)
LIB_VT_AB, LIB_VT_B = 0x9a140, 0xaf0e0   # libmvos: __vt_10cVOAButton, __vt_9cVOButton
SHIM_FRAME = 0x6b84                      # dspshim.so: b shim_frame (nm)
OWN = (421, 352)


def log(*a):
    print(*a, flush=True)


def stop_check():
    if STOP.exists():
        txt = STOP.read_text().strip()
        if not txt or '38-feedback-8' in txt:
            sys.exit('STOP: стоп-файл, выходим')


def game_pid():
    for d in os.listdir('/proc'):
        if d.isdigit():
            try:
                if open(f'/proc/{d}/comm').read().strip() == 'theocracy.real' and os.readlink(f'/proc/{d}/root') == str(CHROOT):
                    return int(d)
            except OSError:
                pass
    return None


class Mem:
    def __init__(self, pid):
        self.pid = pid
        self.f = os.open(f'/proc/{pid}/mem', os.O_RDONLY)
        self.maps = []
        for ln in open(f'/proc/{pid}/maps'):
            p = ln.split()
            a, b = (int(x, 16) for x in p[0].split('-'))
            self.maps.append((a, b, p[1], int(p[2], 16), p[5] if len(p) > 5 else ''))
        self.lib = self.base('libmvos.so.0.9')
        self.shim = self.base('dspshim.so')

    def base(self, name):
        for a, b, perm, off, path in self.maps:
            if path.endswith(name) and off == 0:
                return a
        return None

    def rd(self, a, n):
        return os.pread(self.f, n, a)

    def i32(self, a):
        return struct.unpack('<i', self.rd(a, 4))[0]

    def u32(self, a):
        return struct.unpack('<I', self.rd(a, 4))[0]

    def clocks(self):
        return {'pf': self.i32(PF_ADDR), 'fc': self.u32(self.lib + LIB_FRAME_COUNTER),
                'sf': self.u32(self.shim + SHIM_FRAME) if self.shim else -1, 'pw': self.i32(PIPE_W)}

    def scan(self, value):
        """Адреса объектов o, у которых *(o + 8) == value (vptr), во всех rw-областях без файла и [heap]."""
        pat, out = struct.pack('<I', value), []
        for a, b, perm, off, path in self.maps:
            if not perm.startswith('rw') or (path and path != '[heap]'):
                continue
            if a >= 0xc0000000:
                continue
            try:
                buf = self.rd(a, b - a)
            except OSError:
                continue
            i = buf.find(pat)
            while i >= 0:
                if (a + i) % 4 == 0:
                    out.append(a + i - 8)
                i = buf.find(pat, i + 1)
        return out


def btn(mem, o):
    b = mem.rd(o, 0xf0)
    u = lambda k: struct.unpack_from('<I', b, k)[0]
    return {'b6': b[0xb6], 'b7': b[0xb7], 'b8': b[0xb8], 'b3': b[0xb3], 'b2': b[0xb2], 'd4': b[0xd4],
            'rv': [u(0xd5), u(0xd9), u(0xdd), u(0xe1)], 'e5': u(0xe5), 'e9': u(0xe9), 'id': struct.unpack_from('<H', b, 0x38)[0],
            'abs': [struct.unpack_from('<i', b, 0x56)[0], struct.unpack_from('<i', b, 0x5a)[0]]}


def vbox(mem, o):
    b = mem.rd(o, 0x2e0)
    i = lambda k: struct.unpack_from('<i', b, k)[0]
    return {'v': i(0x2c0), 'min': i(0x2c8), 'max': i(0x2cc), 'd': i(0x2d0), 'w': i(0x2d4), 'up': b[0x126], 'dn': b[0x216],
            'upFocus': b[0x127], 'dnFocus': b[0x217]}


class Poller(threading.Thread):
    """Опрос раз в ~1 мс: часы + поля объекта (fn). Пишет только изменения (и первую строку)."""

    def __init__(self, mem, fn):
        super().__init__(daemon=True)
        self.mem, self.fn, self.rows, self.go = mem, fn, [], True

    def run(self):
        last = None
        t0 = time.monotonic()
        while self.go:
            try:
                c = self.mem.clocks()
                c.update(self.fn())
            except OSError:
                break
            key = json.dumps(c, sort_keys=True)
            if key != last:
                self.rows.append({'t': round((time.monotonic() - t0) * 1000, 2), **c})
                last = key
            time.sleep(0.0007)

    def stop(self):
        self.go = False
        self.join(2)
        return self.rows


class Session:
    def __init__(self, rid, out, extra):
        stop_check()
        self.dir = RUNS / rid
        if self.dir.is_dir():
            shutil.rmtree(self.dir)
        self.out = out
        self.outf = out / 'session.out'
        cmd = [str(ORACLE / 'run'), 'menu', 'prophecy', 'province', '--session', '--id', rid, '--mute', '--idle', '600',
               '--timeout', '3600', *extra]
        log('сеанс:', ' '.join(cmd))
        self.proc = subprocess.Popen(cmd, stdout=open(self.outf, 'w'), stderr=subprocess.STDOUT)
        t0 = time.time()
        while 'SESSION ' not in self.outf.read_text():
            if self.proc.poll() is not None or time.time() - t0 > 3600:
                raise RuntimeError(f'сеанс не открылся: {self.outf.read_text()[-2000:]}')
            time.sleep(1)
        pid = None
        for _ in range(40):
            pid = game_pid()
            if pid:
                break
            time.sleep(0.5)
        self.mem = Mem(pid)
        log('pid', pid, 'libmvos', hex(self.mem.lib), 'dspshim', hex(self.mem.shim or 0))

    def live(self, *cmds):
        r = subprocess.run([str(ORACLE / 'input'), '--live', *cmds], capture_output=True, text=True)
        if r.returncode != 0:
            log('live err:', cmds, r.stdout[-500:], r.stderr[-500:])
        return r.returncode == 0

    def shot(self, name):
        r = subprocess.run([str(ORACLE / 'shot'), '--live', name], capture_output=True, text=True)
        p = r.stdout.strip().split()[-1] if r.stdout.strip() else ''
        if p and Path(p).exists():
            shutil.copy(p, self.out / f'{name}.png')
        else:
            log('shot:', name, r.returncode, r.stdout[-300:], r.stderr[-300:])

    def quit(self):
        self.live('quit')
        try:
            self.proc.wait(180)
        except subprocess.TimeoutExpired:
            self.proc.kill()


def hold(s, xy, ms, fn, settle=0.6):
    """Указатель на xy, пауза, зажать на ms мс, отпустить; опрос всё это время и settle с после."""
    stop_check()
    s.live(f'move {xy[0]} {xy[1]}', 'sleep 0.4')
    p = Poller(s.mem, fn)
    p.start()
    time.sleep(0.15)
    t0 = time.monotonic()
    s.live('down', f'sleep {ms / 1000:.3f}', 'up')
    t1 = time.monotonic()
    time.sleep(settle)
    rows = p.stop()
    return rows, round((t1 - t0) * 1000, 1)


def frame_periods(rows, key):
    ts, prev = [], None
    for r in rows:
        if prev is not None and r[key] != prev:
            ts.append(r['t'])
        prev = r[key]
    d = [b - a for a, b in zip(ts, ts[1:])]
    d.sort()
    return {'n': len(d), 'median': d[len(d) // 2] if d else None, 'mean': round(sum(d) / len(d), 2) if d else None}


def pipe_writes(rows, size):
    n, prev = 0, None
    for r in rows:
        w = r['pw']
        if prev is not None and w != prev and w >= 0 and prev >= 0:
            n += (w - prev) % size
        prev = w if w >= 0 else prev
    return n


def summarize_btn(rows, size):
    pressed = [r for r in rows if r['b8']]
    F = max((r['e5'] for r in rows if r['b8'] or r['e5']), default=0)
    pf0 = pressed[0]['pf'] if pressed else None
    pf1 = pressed[-1]['pf'] if pressed else None
    fc0 = pressed[0]['fc'] if pressed else None
    fc1 = pressed[-1]['fc'] if pressed else None
    tp = (pressed[-1]['t'] - pressed[0]['t']) if pressed else 0
    return {'F_e5max': F, 'armed_ms': round(tp, 1), 'pf_span': (pf1 - pf0 + 1) if pressed else 0,
            'fc_span': (fc1 - fc0 + 1) if pressed else 0, 'pipe': pipe_writes(rows, size),
            'expected_msgs': 1 + max(0, F - 5) if F or pressed else 0,
            'e9_end': rows[-1]['e9'] if rows else None, 'prov_frame': frame_periods(rows, 'pf'), 'screen_frame': frame_periods(rows, 'fc')}


def predict_vbox(frames_pressed, v0, vmax):
    """cVOValueBox vslot2 0x8080740 при зажатой ▲: d=40, w=4 → каждый кадр: старое w == 0 → d=max(1, 9d/10), w=d/10,
    v = min(max, v + 20/(d+1) + 1); иначе w−1. + Notify при отпускании (кнопка b3 = 0): v+1 (если < max)."""
    d, w, v = 40, 4, v0
    for _ in range(frames_pressed):
        old = w
        w -= 1
        if old == 0:
            d = max(1, d * 9 // 10)
            w = d // 10
            v = min(vmax, v + 20 // (d + 1) + 1)
    return v


def summarize_vbox(rows):
    pressed = [r for r in rows if r['up']]
    fp = (pressed[-1]['fc'] - pressed[0]['fc'] + 1) if pressed else 0
    tp = (pressed[-1]['t'] - pressed[0]['t']) if pressed else 0
    v0, v1 = rows[0]['v'], rows[-1]['v']
    # шаги по кадрам: изменения v между соседними строками с разным fc
    steps = []
    prev = rows[0]
    for r in rows[1:]:
        if r['v'] != prev['v']:
            steps.append({'fc': r['fc'], 'dv': r['v'] - prev['v'], 'd': r['d'], 'w': r['w'], 'up': r['up'], 't': r['t']})
        prev = r
    return {'v0': v0, 'v1': v1, 'dv': v1 - v0, 'fc_pressed_span': fp, 'pressed_ms': round(tp, 1),
            'screen_frame': frame_periods(rows, 'fc'), 'steps': steps}


def prov_part(s, out, res, durations, size):
    m = s.mem
    s.live('sleep 1')
    c0 = m.clocks()
    time.sleep(3)
    c1 = m.clocks()
    res['idle3s'] = {'pf': c1['pf'] - c0['pf'], 'fc': c1['fc'] - c0['fc'], 'sf': c1['sf'] - c0['sf'], 'pipe': (c1['pw'] - c0['pw']) % size}
    log('3 с покоя:', res['idle3s'])
    # школа (как этап 37, school.txt)
    s.shot('prov-start')
    # фокус кнопки пересчитывается раз в кадр (0x40): при 12 кадрах/с (--speed 0.4) указатель должен постоять до нажатия
    clk = lambda x, y: (f'move {x} {y}', 'sleep 0.3', f'click {x} {y}')
    s.live(*clk(371, 13), 'sleep 2')
    s.shot('prov-grid')
    s.live(*clk(672, 239), 'sleep 1.5')
    s.shot('prov-caste')
    s.live(*clk(673, 207), 'sleep 1.5', 'move 240 470', 'sleep 1.5')
    s.shot('prov-ghost')
    s.live(*clk(240, 470), 'sleep 2', *clk(291, 422), 'sleep 4', 'move 400 560', 'sleep 1')
    s.shot('prov-site')
    vt = m.lib + LIB_VT_AB
    cands = [o for o in m.scan(vt)]
    rep = []
    for o in cands:
        try:
            b = btn(m, o)
        except OSError:
            continue
        if b['d4']:
            rep.append((o, b))
    log('кнопок cVOAButton:', len(cands), 'с повтором:', [(hex(o), b['id'], b['rv'], b['abs']) for o, b in rep])
    res['repeatButtons'] = [{'addr': hex(o), **b} for o, b in rep]

    def find(msg):
        """Кнопка касты «раб» (третья колонка cVOBldMIB: 0xc6 + 4 — «+», 0xc7 + 4 — «−»), видимая (abs ≠ 0); точка — её
        угол + (5, 4). Колонка у стройки школы в разных прогонах на разном x (692 / 721 / 750) — берём по памяти."""
        for o, b in rep:
            if b['id'] == msg and b['abs'] != [0, 0]:
                xy = (b['abs'][0] + 5, b['abs'][1] + 4)
                s.live(f'move {xy[0]} {xy[1]}', 'sleep 0.6')
                if btn(m, o)['b7']:
                    return o, xy
        return None, None

    (plus, pxy), (minus, mxy) = find(0xca), find(0xcb)
    res['plusBtn'], res['minusBtn'] = [hex(plus or 0), pxy], [hex(minus or 0), mxy]
    log('«+» раба', hex(plus or 0), pxy, btn(m, plus) if plus else None, '«−»', hex(minus or 0), mxy)
    if not plus or not minus:
        s.shot('prov-nobtn')
        raise RuntimeError('кнопки «+»/«−» не найдены')
    res['prov'] = []
    for ms in durations:
        for which, xy, o in (('plus', pxy, plus), ('minus', mxy, minus)):
            rows, wall = hold(s, xy, ms, lambda o=o: btn(m, o))
            sm = summarize_btn(rows, size)
            sm.update({'which': which, 'hold_ms': ms, 'wall_ms': wall})
            res['prov'].append(sm)
            (out / f'samples-prov-{which}-{ms}.json').write_text(json.dumps(rows))
            log(f'{which} {ms} мс: F={sm["F_e5max"]} труба={sm["pipe"]} ожид.={sm["expected_msgs"]} кадр пров. {sm["prov_frame"]}')
            s.live('move 400 560', 'sleep 0.8')
    s.shot('prov-after')


def realm_part(s, out, res, durations):
    m = s.mem
    s.live('key Escape', 'wait_log "Shell Restored to Realm Shell" 20', 'sleep 2', 'key p', 'sleep 0.5',
           f'move {OWN[0]} {OWN[1]}', 'sleep 0.8', f'click {OWN[0]} {OWN[1]}', 'sleep 1.5', 'move 700 560', 'sleep 0.5')
    s.shot('realm-storage')
    boxes = m.scan(VT_VALUEBOX)
    log('ящиков cVOValueBox:', [(hex(o), vbox(m, o)) for o in boxes])
    s.live('move 470 222', 'sleep 0.6')
    row0 = [o for o in boxes if vbox(m, o)['upFocus']]
    res['boxes'] = [hex(o) for o in boxes]
    if not row0:
        raise RuntimeError('▲ строки 0 не найдена (фокус)')
    o = row0[0]
    res['box0'] = hex(o)
    res['realm'] = []
    for ms in durations:
        rows, wall = hold(s, (470, 222), ms, lambda: vbox(m, o))
        sm = summarize_vbox(rows)
        vmax = rows[0]['max']
        sm['predicted_pressed_only'] = predict_vbox(sm['fc_pressed_span'], sm['v0'], vmax) - sm['v0']
        sm.update({'hold_ms': ms, 'wall_ms': wall})
        res['realm'].append(sm)
        (out / f'samples-realm-up-{ms}.json').write_text(json.dumps(rows))
        log(f'▲ {ms} мс: Δv={sm["dv"]} кадров нажатой={sm["fc_pressed_span"]} предсказ.(без отпускания)={sm["predicted_pressed_only"]} кадр {sm["screen_frame"]}')
    s.shot('realm-after')


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--speed')
    ap.add_argument('--env', action='append', default=[])
    ap.add_argument('--tag', default='s1')
    ap.add_argument('--skip-prov', action='store_true')
    ap.add_argument('--skip-realm', action='store_true')
    ap.add_argument('--prov-ms', default='60,100,150,200,300,500,800')
    ap.add_argument('--realm-ms', default='100,200,300,500,800,1200,2000')
    a = ap.parse_args()
    out = MAIN / 'work/38-feedback-8/b20' / a.tag
    if out.exists():
        shutil.rmtree(out)
    out.mkdir(parents=True)
    extra = (['--speed', a.speed] if a.speed else []) + sum((['--env', e] for e in a.env), [])
    s = Session(f'e38-b20-{a.tag}', out, extra)
    res = {'tag': a.tag, 'speed': a.speed or '1', 'env': a.env}
    try:
        size = s.mem.i32(PIPE_N)
        res['pipeSize'] = size
        if not a.skip_prov:
            prov_part(s, out, res, [int(x) for x in a.prov_ms.split(',')], size)
        if not a.skip_realm:
            realm_part(s, out, res, [int(x) for x in a.realm_ms.split(',')])
    except Exception as e:  # noqa: BLE001 — записать, что успели
        res['error'] = repr(e)
        log('ОШИБКА:', e)
        s.shot('error')
    finally:
        (out / 'result.json').write_text(json.dumps(res, indent=1, ensure_ascii=False))
        s.quit()
    log('итог:', out / 'result.json')


if __name__ == '__main__':
    main()
