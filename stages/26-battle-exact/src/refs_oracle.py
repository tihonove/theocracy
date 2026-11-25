#!/usr/bin/env python3
"""Этап 26, реализатор Б: счётчики ссылок `manRefs` (cManREF) эталона на куске c2 этапа 13 — в памяти, без Load.

  python3 -I stages/26-battle-exact/src/refs_oracle.py          # прогон (эталон под блокировкой этапа 0)
  python3 -I stages/26-battle-exact/src/refs_oracle.py analyze  # разбор прогона → out/records/c2-manrefs.json

Кусок — тот же, что c2 этапа 13 (`play13.py` — копия `play_oracle.py`): Load c1/arr.tsg (подмостки: армия ИИ в 32 = 6)
→ вход в 32 → бой до конца → Continue → выход в Realm (won.tsg) → сутки по одной до 3 (won2 — после 2-х, как у этапа 13).
На каждой точке (вход, конец боя, после Continue, Realm, сутки 1…3) снимаются из памяти (только чтение):
  - `manRefs[0:N]` (0x8601108, int[] 📖 globals.tsv) — ненулевые;
  - все люди `manByIndex` (0x85c1120): сырые 0x280 байт (держатели ищутся разбором), `vptr` (+8) — класс;
  - боевой ИИ `DAT_084c75b4` (cBattleAI 📖 notes-battleai этапа 17): узлы cAIMan во всех его списках;
  - на точке Realm и сутках — записываемая память процесса (поиск держателей вне людей).
По кадрам боя — `manRefs` ненулевые (frames-refs.jsonl).
Жирное — work/26-battle-exact/refs/; срез в git — analyze.
"""
import json, os, struct, sys, threading, time
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import play13 as P  # noqa: E402
from plib import MAIN, REPO, log, stop_check, put, rng  # noqa: E402

OUT = MAIN / 'work/26-battle-exact/refs'
os.environ.setdefault('PLAY_OUT', str(MAIN / 'work/26-battle-exact/play'))
P.SC = Path(os.environ['PLAY_OUT'])
SRC = MAIN / 'work/13-playthrough/play/c1/arr.tsg'

MANREFS = 0x8601108
MANS = 0x85c1120
NREF = 4096
BATTLEAI = 0x84c75b4
RAW = 0x280


def refs(m):
    a = struct.unpack(f'<{NREF}i', m.read(MANREFS, 4 * NREF))
    return {i: v for i, v in enumerate(a) if v}


def walk(m, lst, lim=5000):
    """cList: первый = *(lst); узел действителен, пока *узел != 0 (список-страж) 📖 (plib.list_men)."""
    out, p = [], m.u32(lst)
    while p and m.u32(p) and len(out) < lim:
        out.append(p)
        p = m.u32(p)
    return out


def u16(m, a):
    return struct.unpack('<H', m.read(a, 2))[0]


def battle_ai(m):
    """Узлы cAIMan (+0xc cManREF) боевого ИИ: группы → команды → люди; кластеры (+0x694, +0x6ac); собранные (+0x67c);
    Init (+0 → +4 люди, +0x1c команды) 📖 notes-battleai §2."""
    ai = m.u32(BATTLEAI)
    if not ai:
        return None
    d = {'ptr': ai, 'state': m.read(ai + 0x14, 1)[0], 'groups': [], 'collected': [], 'old': [], 'enemy': [], 'init': None}
    for g in walk(m, ai + 0x648):
        d['groups'].append([[u16(m, x + 0xc) for x in walk(m, t + 0xc)] for t in walk(m, g + 0xc)])
    d['collected'] = [u16(m, x + 0xc) for x in walk(m, ai + 0x67c)]
    for k, off in (('old', 0x694), ('enemy', 0x6ac)):
        d[k] = [[u16(m, x + 0xc) for x in walk(m, e + 0xc)] for e in walk(m, ai + off)]
    ini = m.u32(ai)
    if ini:
        d['init'] = {'men': [u16(m, x + 0xc) for x in walk(m, ini + 4)],
                     'teams': [[u16(m, x + 0xc) for x in walk(m, t + 0xc)] for t in walk(m, ini + 0x1c)]}
    return d


def men_raw(m, path):
    """Все люди: запись {u16 idx, u32 ptr, RAW байт}."""
    ptrs = struct.unpack(f'<{NREF}I', m.read(MANS, 4 * NREF))
    n = 0
    with open(path, 'wb') as fo:
        for i, p in enumerate(ptrs):
            if not p:
                continue
            try:
                b = m.read(p, RAW)
            except OSError:
                continue
            fo.write(struct.pack('<HI', i, p) + b)
            n += 1
    return n


def heap_dump(m, path):
    """Записываемые частные области процесса (куча, .data/.bss, анонимные) → {start, len, bytes}…"""
    maps = open(f'/proc/{m.pid}/maps').read().splitlines()
    n = 0
    with open(path, 'wb') as fo:
        for l in maps:
            f = l.split()
            a, b = (int(x, 16) for x in f[0].split('-'))
            if 'w' not in f[1] or (len(f) > 5 and f[5].startswith('/') and 'theocracy' not in f[5]):
                continue
            if b - a > 512 << 20:
                continue
            try:
                data = m.read(a, b - a)
            except OSError:
                continue
            fo.write(struct.pack('<II', a, len(data)) + data)
            n += len(data)
    return n


def point(s, name, heap=False):
    m = s.mem
    f1 = m.frame()
    d = {'name': name, 'frame': f1, 'rng': rng(m), 'refs': refs(m), 'ai': battle_ai(m)}
    try:
        d['day'] = s.day()
    except Exception:
        d['day'] = None
    pr = m.prov()
    d['curProv'] = pr['ptr'] if pr else 0
    d['nmen'] = men_raw(m, OUT / f'{name}.men.bin')
    if heap:
        d['heap'] = heap_dump(m, OUT / f'{name}.heap.bin')
    d['refs2'] = refs(m)
    d['frame2'] = m.frame()
    (OUT / f'{name}.json').write_text(json.dumps(d, separators=(',', ':')))
    log(f'  точка {name}: кадр {f1}, ссылок {len(d["refs"])}, ИИ {"да" if d["ai"] else "нет"}')
    return d


class FrameRefs:
    """По кадрам провинции: manRefs ненулевые + узлы боевого ИИ (снимок, пока счётчик кадров стоял)."""

    def __init__(self, s, path, period=0.003):
        self.s, self.path, self.period = s, Path(path), period
        self.rows, self.stop_ev = {}, threading.Event()
        self.th = threading.Thread(target=self._run, daemon=True)
        self.th.start()

    def _run(self):
        m = self.s.mem
        while not self.stop_ev.is_set():
            try:
                f1 = m.frame()
                r = refs(m)
                ai = battle_ai(m)
                f2 = m.frame()
            except (OSError, struct.error):
                time.sleep(self.period)
                continue
            if f1 == f2 and f1 not in self.rows:
                self.rows[f1] = {'f': f1, 'refs': r, 'ai': ai}
            time.sleep(self.period)

    def stop(self):
        self.stop_ev.set()
        self.th.join(5)
        with open(self.path, 'w') as fo:
            for f in sorted(self.rows):
                fo.write(json.dumps(self.rows[f], separators=(',', ':')) + '\n')
        return len(self.rows)


def run():
    stop_check()
    OUT.mkdir(parents=True, exist_ok=True)
    for p in OUT.glob('*'):
        p.unlink()
    D = P.fresh('c2')
    P.edit_tsg(SRC, D / 'before.tsg', f'g.empireAI[1].provinces[{P.TARGET}].army = {P.TARGET_ARMY};')
    s = P.load_session(f's26-refs-{P.tag()}', D / 'before.tsg')
    meta = dict(id='c2-refs', err=None, steps=[], loaded=dict(day=s.day(), rng=rng(s.mem)))
    try:
        point(s, 'realm0')
        meta['enterLog'] = P.to_province(s, P.TARGET, D / 'before.tsg')[-40:]
        point(s, 'enter')
        fr = FrameRefs(s, OUT / 'frames-refs.jsonl')
        fm = P.FrameMen(s, OUT / 'frames-men.jsonl')
        p0 = len(s.log())
        ended = s.wait_re('Battle situation end', p0, 150)
        meta['battleEnded'] = ended
        s.live('sleep 1')
        point(s, 'end')
        if ended:
            s.wait_re('Show battlestat', p0, 10)
            s.live('sleep 1.5')
            s.live('move 400 424', 'sleep 0.3', 'click 400 424', 'sleep 1.5')
            if s.mem.prov():
                s.live('sleep 2')
                point(s, 'cont')
        meta['frames'] = [fr.stop(), fm.stop()]
        if s.mem.prov():
            meta['exitLog'] = P.exit_province(s, 'escape' if ended else 'emulate')[-30:]
        point(s, 'won', heap=True)
        P.milestone(s, D, meta, 'won')
        point(s, 'won-saved', heap=False)
        for k in (1, 2, 3):
            s.run_days(1)
            point(s, f'day{k}', heap=(k == 3))
            if k == 2:
                P.milestone(s, D, meta, 'won2')
    except Exception as e:
        meta['err'] = repr(e)
        log('ОШИБКА', repr(e))
    finally:
        meta['events'] = s.events
        try:
            s.quit()
        finally:
            put(s.dir / 'game.log', OUT / 'game.log')
            (OUT / 'meta.json').write_text(json.dumps(meta, ensure_ascii=False, indent=1) + '\n')
    log('OK' if not meta['err'] else 'FAIL', meta['err'])


if __name__ == '__main__':
    if sys.argv[1:] == ['analyze']:
        import refs_analyze
        refs_analyze.main()
    else:
        run()
