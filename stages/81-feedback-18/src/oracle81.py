#!/usr/bin/env python3
"""Этап 81 (замечание 52): запись эталона — кнопка боя cVOBattleButton. Память игры только читается.

  ORACLE_LOCK_TIMEOUT=10800 ~/workspace/theocracy/stages/0-oracle/out/lock python3 -I stages/81-feedback-18/src/oracle81.py run battle
  … run blink;  … run keys;  … run freeze
  python3 -I stages/81-feedback-18/src/oracle81.py digest     # → port/tests/data/oracle-81-battle.json, out/manifest-oracle.sha256

Новая партия → 25 (сценарии menu prophecy province) → консоль `man swordsman 1 3` у края вида (как этап 73: чужие бьют своих).
Фоновый поток на каждое изменение общего счётчика кадров libmvos `Frame_Counter` (VM_GetFrameCounter, мигание
`% 5 < 3` — FUN_080c17e0) пишет: счётчик кадров провинции (0x84ca135), счётчик кнопки +0x100 (FUN_080c1860 := 100, Process
0x40 −1 — FUN_080c1820), в дереве ли кнопка (+0x12e44 ≠ 0 — cVOProvince::vslot2), место +0xf8/+0xfc, камера.
cVOProvince — поиском кнопки в памяти игры (чтение): объект с vtable 0x0832c940 в +8 и 0x0832c920 в +0xf4; cVOProvince = он − 0x12e40.
Кадры (out/shot --live): серия b00… после первого удара (до и после — Frame_Counter), затем w (камера до/после),
стрелка влево, щелчок по кнопке (камера до/после), `killtribe 1` и хвост до исчезновения кнопки (кадры g…).
→ work/81-feedback-18/oracle/battle/ (кадры, frames.jsonl, meta.json).
"""
import hashlib, json, os, random, shutil, signal, struct, sys, threading, time, zlib
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
from olib81 import *  # noqa
import olib81 as L

OUT = WORK / 'battle'            # каталог текущего захода (run)
DIGEST = REPO / 'port/tests/data/oracle-81-battle.json'
MANIFEST = REPO / 'stages/81-feedback-18/out/manifest-oracle.sha256'

BTN = 0x12e40                   # cVOBattleButton в cVOProvince
BTN_VT = 0x0832c940             # vtable cVOBattleButton (FUN_080c1690: +8)
RCV_VT = 0x0832c920             # vtable приёмника «battleonposition» (FUN_080c1690: +0xf4)
IN_TREE = 0x12e44               # ссылка списка — ≠ 0, пока кнопка в дереве (cVOProvince::vslot2)
FC_OFF = 0xaefd0                # Frame_Counter в libmvos.so.0.9 (readelf -Ws)
SPAWN = (560, 120)              # точка консоли: край начального вида 25 (как SPAWN_A этапа 73) ❓
PARK = (320, 300)               # курсор посреди карты — не над полосами
BTN_AT = (610, 578)             # ожидаемое место (этап 81) — для щелчка: середина картинки
SHOTS = 30
FAR_AT = (100, 450)            # vanish: точка консоли для дальнего чужого — после прокрутки влево ❓


def find_button(m):
    """Адрес cVOBattleButton: перебор записываемых областей памяти игры (только чтение)."""
    pat = struct.pack('<I', BTN_VT)
    hits = []
    for line in open(f'/proc/{m.pid}/maps'):
        parts = line.split()
        a, b = (int(x, 16) for x in parts[0].split('-'))
        if 'rw' not in parts[1] or b - a > 1 << 30:
            continue
        for off in range(a, b, 1 << 22):
            try:
                buf = m.read(off, min(1 << 22, b - off))
            except OSError:
                break
            i = buf.find(pat)
            while i >= 0:
                obj = off + i - 8
                try:
                    if i % 4 == 0 and m.u32(obj + 0xf4) == RCV_VT:
                        hits.append(obj)
                except OSError:
                    pass
                i = buf.find(pat, i + 1)
    return hits


def libmvos_base(pid):
    for line in open(f'/proc/{pid}/maps'):
        parts = line.split()
        if len(parts) >= 6 and parts[5].endswith('libmvos.so.0.9') and int(parts[2], 16) == 0:
            return int(parts[0].split('-')[0], 16)
    raise RuntimeError('libmvos не найден в maps')


class Tracer:
    def __init__(self, m, vop, fc_addr):
        self.m, self.vop, self.fca = m, vop, fc_addr
        self.rows, self.last = [], None
        self.ev = threading.Event()
        self.th = threading.Thread(target=self._run, daemon=True)
        self.th.start()

    def snap(self):
        m, b = self.m, self.vop + BTN
        fc = m.u32(self.fca)
        pf = m.frame()
        cnt = m.i32(b + 0x100)
        tree = 1 if m.u32(b) and m.u32(self.vop + IN_TREE) else 0   # как проверка cVOProvince::vslot2
        px, py = struct.unpack('<ii', m.read(b + 0xf8, 8))
        return [fc, pf, cnt, tree, px, py, *view_xy(m)]

    def _run(self):
        while not self.ev.is_set():
            try:
                r = self.snap()
            except (OSError, struct.error):
                time.sleep(0.005)
                continue
            if r != self.last:
                self.rows.append([round(time.time(), 3), *r])
                self.last = r
            time.sleep(0.001)

    def stop(self, path):
        self.ev.set()
        self.th.join(5)
        with open(path, 'w') as fo:
            fo.write(json.dumps({'keys': ['t', 'fc', 'pf', 'cnt', 'tree', 'px', 'py', 'vx', 'vy']}) + '\n')
            for r in self.rows:
                fo.write(json.dumps(r) + '\n')
        return len(self.rows)


def ev(meta, tr, tag, **kw):
    s = tr.snap()
    meta['events'].append({'tag': tag, 'snap': s, 't': round(time.time() - meta['_t0'], 2), **kw})
    log(f'   {tag} fc={s[0]} pf={s[1]} cnt={s[2]} tree={s[3]} place={s[4:6]} view={s[6:8]} {kw if kw else ""}')


def shot(s, tr, meta, name):
    a = tr.snap()
    png = s.shot(name)
    b = tr.snap()
    meta['shots'].append({'name': name, 'before': a, 'after': b})
    if png and Path(png).exists():
        shutil.copyfile(png, OUT / f'{name}.png')
    return png


def frozen_shot(s, tr, meta, name):
    """Кадр при остановленной игре (SIGSTOP процессу игры — потомку сеанса): Frame_Counter не меняется за снимок, кадр на
    экране X — последний нарисованный (мигание — по одному значению fc). Потом SIGCONT."""
    pid = s.mem.pid
    os.kill(pid, signal.SIGSTOP)
    try:
        time.sleep(0.05)
        shot(s, tr, meta, name)
    finally:
        os.kill(pid, signal.SIGCONT)


def wait_cnt(tr, pred, limit):
    t0 = time.time()
    while time.time() - t0 < limit:
        if pred(tr.snap()):
            return True
        time.sleep(0.05)
    return False


def run(mode='battle'):
    """mode: battle — обычная скорость, серия кадров, w, щелчок, хвост; blink — такт ×0,1 (THEO_SPEED), серия кадров (кадр
    снимается за 2–3 Frame_Counter — мигание не по одному значению); keys — обычная скорость, 9 чужих (бой дольше), сразу w и
    щелчок; freeze — обычная скорость, 9 чужих, серия кадров при остановленной игре (SIGSTOP): мигание по одному fc."""
    out_dir = WORK / mode
    shutil.rmtree(out_dir, ignore_errors=True)
    out_dir.mkdir(parents=True)
    global OUT
    OUT = out_dir
    s = Session(f'x81-{mode}', scen=('menu', 'prophecy', 'province'), speed=0.1 if mode == 'blink' else None)
    meta = {'mode': mode, 'events': [], 'shots': [], '_t0': time.time()}
    tr = None
    slow = 10 if mode == 'blink' else 1
    try:
        m = s.mem
        s.live('sleep 1', f'move {PARK[0]} {PARK[1]}', 'sleep 0.5')
        hits = find_button(m)
        meta['buttons'] = hits
        if len(hits) != 1:
            raise RuntimeError(f'кнопка боя: найдено {len(hits)} ({[hex(h) for h in hits]})')
        vop = hits[0] - BTN
        base = libmvos_base(m.pid)
        meta.update(vop=vop, libmvos=base, prov=m.u32(CURPROV_ADDR))
        tr = Tracer(m, vop, base + FC_OFF)
        ev(meta, tr, 'start')
        shot(s, tr, meta, 'peace')
        stop_check()
        if mode == 'vanish':
            # чужой вдали: бой с ближним не кончается окном «Victory» — счётчик кнопки должен дойти до 0
            s.live('keydown Left', 'sleep 2.5', 'keyup Left', 'sleep 0.5')
            ev(meta, tr, 'far-view')
            meta['far'] = s.console('man swordsman 1 5', at=FAR_AT)   # один чужой сразу сдаётся (попытка 1: «Enemy surrenders» → окно итогов)
            s.live('keydown Right', 'sleep 2.5', 'keyup Right', 'sleep 0.5', f'move {PARK[0]} {PARK[1]}')
            ev(meta, tr, 'back-view')
        out = s.console({'keys': 'man swordsman 1 9', 'freeze': 'man swordsman 1 9', 'vanish': 'man swordsman 1 3'}.get(mode, 'man swordsman 1 3'), at=SPAWN)
        s.live(f'move {PARK[0]} {PARK[1]}')
        ev(meta, tr, 'console', out=out)
        if not wait_cnt(tr, lambda r: r[2] > 0 and r[3], 120 * slow):
            raise RuntimeError('кнопка не появилась')
        ev(meta, tr, 'appeared')
        if mode in ('battle', 'blink'):
            for k in range(SHOTS if mode == 'battle' else 60):
                shot(s, tr, meta, f'b{k:02d}')
        if mode == 'freeze':
            for k in range(60):
                frozen_shot(s, tr, meta, f'f{k:02d}')
                time.sleep(random.uniform(0.02, 0.2))   # разные фазы мигания
        if mode == 'vanish':
            if not wait_cnt(tr, lambda r: r[2] == 0 and not r[3], 180):
                raise RuntimeError('счётчик не дошёл до 0 (окно «Victory» или новые удары)')
            ev(meta, tr, 'gone')
            for k in range(10):
                frozen_shot(s, tr, meta, f'g{k:02d}')
                time.sleep(random.uniform(0.02, 0.2))   # разные фазы мигания
        if mode in ('battle', 'keys', 'vanish'):
            stop_check()
            # w — камера к месту боя (FUN_081e74d0): сначала камеру стрелкой влево
            s.live('keydown Left', 'sleep 1', 'keyup Left', 'sleep 0.3')
            ev(meta, tr, 'w-before')
            s.live('key w', 'sleep 1.2')
            ev(meta, tr, 'w-after')
            shot(s, tr, meta, 'w')
            # щелчок по кнопке
            s.live('keydown Left', 'sleep 1', 'keyup Left', 'sleep 0.3')
            ev(meta, tr, 'click-before')
            cx, cy = BTN_AT[0] + 12, BTN_AT[1] + 8
            s.live(f'move {cx} {cy}', 'sleep 0.2', f'click {cx} {cy}', 'sleep 0.2', f'move {PARK[0]} {PARK[1]}', 'sleep 1')
            ev(meta, tr, 'click-after', at=[cx, cy])
            shot(s, tr, meta, 'click')
        stop_check()
        out = s.console('killtribe 1', at=(400, 300))
        ev(meta, tr, 'killtribe', out=out)
        s.live('sleep 3')
        ev(meta, tr, 'end')
        shot(s, tr, meta, 'after')
    except Exception as e:  # noqa
        meta['error'] = repr(e)
        log(f'ОШИБКА: {e!r}')
    finally:
        if tr:
            meta['rows'] = tr.stop(OUT / 'frames.jsonl')
        if (s.dir / 'game.log').exists():
            shutil.copyfile(s.dir / 'game.log', OUT / 'game.log')
        meta.pop('_t0', None)
        (OUT / 'meta.json').write_text(json.dumps(meta, ensure_ascii=False, indent=1))
        s.quit()
    log(f'готово: {OUT}')


def png_rgb(path):
    """PNG эталона (8 бит, RGB, без чересстрочности) → (ширина, строки байтов RGB)."""
    b = Path(path).read_bytes()
    w, h, depth, ctype, _, _, inter = struct.unpack('>IIBBBBB', b[16:29])
    assert (depth, ctype, inter) == (8, 2, 0), (depth, ctype, inter)
    pos, idat = 8, b''
    while pos < len(b):
        n, t = struct.unpack('>I4s', b[pos:pos + 8])
        if t == b'IDAT':
            idat += b[pos + 8:pos + 8 + n]
        pos += 12 + n
    raw, bpp, stride = zlib.decompress(idat), 3, w * 3
    rows, prev = [], bytearray(stride)
    for y in range(h):
        f, line = raw[y * (stride + 1)], bytearray(raw[y * (stride + 1) + 1:(y + 1) * (stride + 1)])
        for i in range(stride):
            a = line[i - bpp] if i >= bpp else 0
            c = prev[i - bpp] if i >= bpp else 0
            up = prev[i]
            if f == 1: line[i] = (line[i] + a) & 255
            elif f == 2: line[i] = (line[i] + up) & 255
            elif f == 3: line[i] = (line[i] + ((a + up) >> 1)) & 255
            elif f == 4:
                pa, pb, pc = abs(up - c), abs(a - c), abs(a + up - 2 * c)
                line[i] = (line[i] + (a if pa <= pb and pa <= pc else up if pb <= pc else c)) & 255
        rows.append(bytes(line))
        prev = line
    return w, rows


BTN_W, BTN_H = 25, 17               # battle0.raw (порт: res.image) — область сравнения


def crop(path, x, y):
    w, rows = png_rgb(path)
    return b''.join(rows[y + k][3 * x:3 * (x + BTN_W)] for k in range(BTN_H))


MODES = ('battle', 'keys', 'freeze')   # vanish — две попытки без результата (research.md, записи vanish-try1/2 не в манифесте); blink (THEO_SPEED=0,1) — тупик: снимок всё равно за 2–3 fc, отсчёт кнопки не по кадрам (research.md)


def manifest():
    lines = [f'{hashlib.sha256(p.read_bytes()).hexdigest()}  work/81-feedback-18/oracle/{d}/{p.name}'
             for d in MODES for p in sorted((WORK / d).glob('*')) if p.is_file()]
    MANIFEST.write_text('\n'.join(lines) + '\n')
    log(f'→ {MANIFEST} ({len(lines)})')


def digest():
    """Сжатая запись для теста порта (без картинок): по каждому заходу — события, кадры (Frame_Counter до/после) и строки
    трассы, где сменилось не только fc (счётчик кнопки, в дереве, место, камера, кадр провинции)."""
    d = {'source': 'work/81-feedback-18/oracle/<заход> (stages/81-feedback-18/src/oracle81.py run <заход>)',
         'keys': ['fc', 'pf', 'cnt', 'tree', 'px', 'py', 'vx', 'vy'], 'runs': {}}
    for mode in MODES:
        o = WORK / mode
        if not (o / 'meta.json').exists():
            continue
        meta = json.loads((o / 'meta.json').read_text())
        rows = [json.loads(l)[1:] for l in (o / 'frames.jsonl').read_text().splitlines()[1:]]
        bare = crop(o / 'peace.png', *BTN_AT)          # полоса без кнопки (до боя)
        for sh in meta['shots']:                         # видна ли кнопка: область ≠ полосе без кнопки
            f = o / f"{sh['name']}.png"
            sh['visible'] = (crop(f, *BTN_AT) != bare) if f.exists() else None
            sh['top'] = (crop(f, BTN_AT[0], 2) != crop(o / 'peace.png', BTN_AT[0], 2)) if f.exists() else None
        d['runs'][mode] = {
            'events': [{'tag': e['tag'], 'snap': e['snap'], **({'at': e['at']} if 'at' in e else {})} for e in meta['events']],
            'shots': meta['shots'], 'error': meta.get('error'),
            'rows': [r for k, r in enumerate(rows) if k == 0 or r[2:] != rows[k - 1][2:]]}
    DIGEST.write_text(json.dumps(d, separators=(',', ':')) + '\n')
    manifest()
    log(f'→ {DIGEST}')


if __name__ == '__main__':
    {'run': lambda: run(sys.argv[2] if len(sys.argv) > 2 else 'battle'), 'digest': digest, 'manifest': manifest}[sys.argv[1]]()
