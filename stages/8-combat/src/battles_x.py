#!/usr/bin/env python3
"""Досъёмка B4 (кусок И): тот же старт и те же команды, что `battles.py run B4`, но трасса по кадрам шире:
у каждого человека — запрос осмотра (+0x19c → cLookAroundInterface, 0x44 байта), кадр анимации (+0x120, +0x121);
в кадре — сервер осмотра (0x859ae40: очередь по порядку, накопленная цена +0x18), цены шага 18 `DAT_0865aa84` (путь) и
`DAT_0865aa88` (осмотр), статистика сервера (FUN_08065220: +0x1c наибольшее опоздание, +0x20 сумма опозданий,
+0x24 число исполненных запросов; в р1–р5 их нет), ГСЧ RandomServer 0x8598718 = {u32 count, u32 x}. Только чтение памяти.

  python3 -I stages/8-combat/src/battles_x.py run [--reps 3] [--from-rep 1] [--wait С]   # → work/8-combat/battles/B4x/rep<k>/

--wait — пауза перед первой командой консоли: кадр появления врагов сдвигается (р1–р5 — без паузы, кадры 121…124;
дальше — попытки попасть в кадр 134 старой B4 р1). Поля tgtX/tgtY/tmask/routePos/routeLen/destX/destY и статистика
сервера — с р6.

Старые записи B4 (battles/B4/rep1–3) не трогаются: новый каталог B4x, старт — копия battles/B4/start.tsg.
Запрос осмотра (mechanics.md §4.4, cLookAroundInterface.c FUN_08065bc0/08065eb0/08066090): +0/+4 — звенья очереди
(оба ≠ 0 — в очереди), +0xc/+0x10 центр, +0x14 радиус (u8), +0x18 тип, +0x24 цель (тип 6), +0x34 цена, +0x38 «готов»
(u8), +0x39 найденный (u16), +0x40 задержка (short). Каждый вызов сервера (FUN_08066090) уменьшает задержку всех
запросов очереди на 1 — по убыванию задержки между кадрами видно, сколько раз сервер вызывался в шаге 18.
"""
import argparse, json, struct, sys, time
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
from olib import *  # noqa
import battles as B

BID = 'B4x'
SRC = 'B4'
LOOK_OFF, LOOK_SIZE = 0x19c, 0x44
LOOK_SERVER = 0x859ae40
RS_SPENT, LA_SPENT = 0x865aa84, 0x865aa88
RNG = 0x8598718
CURMAP = 0x84c943c          # cFullMap* (structs.md): сетка людей curMap+0x40098 {w, h, ptr}, клетка 3 байта: тип, u16 человек
MENGRID = 0x40098
ROUTE_PTR = 0x158           # путь: +0x158 указатель на байты направлений, +0x15c routePos, +0x160 routeLen (mechanics §3)
BOX = 6                     # клеток сетки людей вокруг рамки людей трассы
# сверх olib: цель погони targetX/Y (+0x111/+0x115, mechanics §4.5), tribeMask (+0x1a0: биты 16 жив, 17 боец, 18 виден,
# 19 не отравлен — mechanics §4.4)
MAN_FIELDS.update(tgtX=(0x111, '<i'), tgtY=(0x115, '<i'), tmask=(0x1a0, '<I'))
XFIELDS = B.FIELDS | {'frame', 'endFrame', 'tgtX', 'tgtY', 'tmask', 'routePos', 'routeLen', 'destX', 'destY'}


def look_fields(b):
    nxt, prv = struct.unpack_from('<II', b, 0)
    cx, cy = struct.unpack_from('<ii', b, 0xc)
    return dict(q=int(bool(nxt and prv)), cx=cx, cy=cy, rad=b[0x14], type=struct.unpack_from('<i', b, 0x18)[0],
                tgt=struct.unpack_from('<i', b, 0x24)[0], cost=struct.unpack_from('<i', b, 0x34)[0], ready=b[0x38],
                found=struct.unpack_from('<H', b, 0x39)[0], delay=struct.unpack_from('<h', b, 0x40)[0], raw=b.hex())


class XTracer(Tracer):
    """Tracer + запросы осмотра, очередь сервера, цены шага 18, ГСЧ. Снимок кадра — последний, снятый при неизменном
    счётчике кадров (как у Tracer)."""

    def _snap(self, idx):
        m = self.mem
        ptrs = m.man_ptrs()
        men, req2man = {}, {}
        for i in idx:
            p = ptrs[i]
            if not p:
                continue
            b = m.read(p, MAN_SIZE)
            d = {}
            for k, (off, fmt) in MAN_FIELDS.items():
                if k in self.fields:
                    v = struct.unpack_from(fmt, b, off)
                    d[k] = list(v) if len(v) > 1 else v[0]
            rp, rl = struct.unpack_from('<I', b, ROUTE_PTR)[0], struct.unpack_from('<i', b, 0x160)[0]
            if rp and 0 < rl <= 1000:
                d['route'] = list(m.read(rp, rl))
            lp = struct.unpack_from('<I', b, LOOK_OFF)[0]
            if lp:
                d['look'] = look_fields(m.read(lp, LOOK_SIZE))
                req2man[lp] = i
            men[i] = d
        grid = self._grid([v for v in men.values() if 'x' in v])
        srv = m.read(LOOK_SERVER, 0x28)
        head, tail = struct.unpack_from('<II', srv, 0)
        queue, node, n = [], head, 0
        while node and n < 4096:
            nxt = struct.unpack('<I', m.read(node, 4))[0]
            if not nxt:
                break
            queue.append(req2man.get(node, f'0x{node:x}'))
            node, n = nxt, n + 1
        rs, la = struct.unpack('<ii', m.read(RS_SPENT, 8))
        cnt, x = struct.unpack('<II', m.read(RNG, 8))
        lmax, lsum, served = struct.unpack_from('<III', srv, 0x1c)
        return dict(men=men, queue=queue, srvSpent=struct.unpack_from('<i', srv, 0x18)[0], served=served, lateMax=lmax,
                    lateSum=lsum, rs=rs, la=la, rng=[cnt, x], grid=grid)

    def _grid(self, men):
        """Сетка людей в рамке людей трассы ± BOX: [[x, y, тип, человек], …] — только занятые или непроходимые
        (тип ≠ 0) клетки; рамка — [x0, y0, x1, y1]. Индекс клетки — (y·w + x + (y >> 1))·3 (mechanics §2)."""
        if not men:
            return None
        m = self.mem
        cm = m.u32(CURMAP)
        if not cm:
            return None
        w, h, ptr = struct.unpack('<iiI', m.read(cm + MENGRID, 12))
        x0, x1 = max(0, min(v['x'] for v in men) - BOX), min(w - 1, max(v['x'] for v in men) + BOX)
        y0, y1 = max(0, min(v['y'] for v in men) - BOX), min(h - 1, max(v['y'] for v in men) + BOX)
        cells = []
        for y in range(y0, y1 + 1):
            row = m.read(ptr + (y * w + x0 + (y >> 1)) * 3, (x1 - x0 + 1) * 3)
            for k in range(x1 - x0 + 1):
                t, who = row[3 * k], struct.unpack_from('<H', row, 3 * k + 1)[0]
                if t or who:
                    cells.append([x0 + k, y, t, who])
        return dict(box=[x0, y0, x1, y1], cells=cells)

    def _run(self):
        while not self.stop_ev.is_set():
            try:
                f1 = self.mem.frame()
                idx = set(self.idx or ())
                if self.known is not None:
                    idx |= {i for i, p in enumerate(self.mem.man_ptrs()) if p and i not in self.known}
                snap = self._snap(idx)
                f2 = self.mem.frame()
            except OSError:
                break
            if f1 == f2:
                self.frames[f1] = (time.time(), snap)
            time.sleep(self.period)

    def stop(self):
        self.stop_ev.set()
        self.th.join(5)
        self.path.parent.mkdir(parents=True, exist_ok=True)
        with open(self.path, 'w') as fo:
            for f in sorted(self.frames):
                t, snap = self.frames[f]
                fo.write(json.dumps({'f': f, 't': round(t, 4), **snap}, separators=(',', ':')) + '\n')
        return self.frames


def run(rep, wait=0.0):
    src = B.ROOT / SRC
    sj = json.loads((src / 'setup.json').read_text())
    own = sj['own']
    D = B.ROOT / BID / f'rep{rep}'
    if D.exists():
        shutil.rmtree(D)
    D.mkdir(parents=True)
    put(src / 'start.tsg', B.ROOT / BID / 'start.tsg')
    tmp = D / 'in'
    put(src / 'start.tsg', tmp / 'save00.tsg')
    s = Session(f's8-{BID}-r{rep}', scen=('menu',), saves=tmp)
    meta = dict(battle=BID, rep=rep, desc=sj['desc'] + ' (досъёмка: осмотр, цены шага 18, ГСЧ, кадр анимации)',
                start=f'battles/{BID}/start.tsg', own=own, wait=wait)
    tr = None
    try:
        m = s.mem
        s.load(0)
        meta['frameEnter'] = m.frame() + 1
        s.to_province()
        known = set(m.men())
        tr = XTracer(m, D / 'trace.jsonl', idx=set(own), fields=XFIELDS, period=0.001, known=known)
        meta['spawn'] = []
        if wait:
            s.live(f'sleep {wait}')  # сдвинуть кадр появления первой группы (B4 р1 — кадр 134)
        for k, (caste, n) in enumerate(sj['foe']):
            at = (B.R[0] - 40 * k, B.R[1] - 25 * k)
            f0 = m.frame()
            s.console(f'man {caste} 1 {n}', 'created', at=at)
            meta['spawn'].append(dict(cmd=f'man {caste} 1 {n}', screen=list(at), frameBefore=f0, frameAfter=m.frame()))
        meta['foe'] = sorted(set(m.men()) - known)
        s.mark()
        meta['battleEndLog'] = s.live('wait_log "Battle situation end" 150')
        meta['frameBattleEndSeen'] = m.frame()
        s.live('wait_log "Shell Restored to Realm Shell" 20', 'sleep 1.5')
        tr.stop()
        tr = None
        s.shot('summary')
        s.live('click 400 423', 'sleep 2.5')
        txt = s.since()
        meta['log'] = [l for l in txt.splitlines() if re.search(r'Battle|GAME OVER|MESSAGE|Shell|surrender|Died', l)]
        meta['gameOver'] = 'GAME OVER' in txt
        meta['ok'] = True
    except Exception as e:  # noqa
        meta['ok'] = False
        meta['error'] = str(e)
        log('ОШИБКА', BID, rep, e)
        if tr:
            tr.stop()
    finally:
        s.quit()
    for f in ('summary.png', 'game.log'):
        if (s.dir / f).exists():
            put(s.dir / f, D / f)
    meta['run'] = str(s.dir.relative_to(MAIN))
    if (D / 'trace.jsonl').exists():
        meta.update(B.analyse(D / 'trace.jsonl', own, meta.get('foe', [])))
    (D / 'meta.json').write_text(json.dumps(meta, indent=1, ensure_ascii=False))
    log(BID, rep, {k: meta.get(k) for k in ('ok', 'frameOrder', 'frameEnd', 'frames', 'survivors', 'gameOver', 'missing')})
    return meta


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('task', choices=['run'])
    ap.add_argument('--reps', type=int, default=3)
    ap.add_argument('--from-rep', type=int, default=1)
    ap.add_argument('--wait', type=float, default=0.0, help='пауза перед первой командой консоли, с')
    a = ap.parse_args()
    for k in range(a.from_rep, a.from_rep + a.reps):
        stop_check()
        run(k, a.wait)


if __name__ == '__main__':
    main()
