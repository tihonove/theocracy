#!/usr/bin/env python3
"""Этап 91, часть А: сцена b-m4 этапа 41 заново + частый опрос памяти — что в снимке суток 523576 обновлено наполовину и
когда удаляется пустой отряд нападения М4.

  stages/0-oracle/out/lock python3 -I stages/91-tails/src/m4_probe.py        # сеанс эталона (~1,5 мин)
  python3 -I stages/91-tails/src/m4_probe.py manifest                         # → stages/91-tails/out/manifest-m4.sha256

Сцену ведёт съёмщик этапа 41 (вызывается как модуль, не правится); своё — поток Probe: опрос без пауз, строка в probe.jsonl при
каждом изменении. Поля: день Realm, ГСЧ, курсоры прохода FUN_081faba0 (realm+0x5c4 vslot57, +0x5c6 EatHealBirth, +0x5c5 третий
цикл), eat — у каждой провинции сутки последнего EatHealBirth 0x81db7e0 (prov+0x40f6c), отряды Realm (армия, племя, провинция,
город, едоки «оба» / мясо / кукуруза, люди-списки пусты?, команд). Память игры только читается.
"""
import hashlib, json, struct, sys, threading, time
from pathlib import Path

HERE = Path(__file__).resolve().parent
REPO = HERE.parents[2]
sys.path.insert(0, str(REPO / 'stages/41-verify-tails/src'))
import b_oracle as B  # noqa: E402

L, llib = B.L, B.llib
WORK = llib.MAIN / 'work/91-tails'
llib.WORK = WORK / 'm4'
L.SC = WORK / 'm4/scenes'
MANIFEST = REPO / 'stages/91-tails/out/manifest-m4.sha256'
CURSORS, LAST_EAT = 0x5c4, 0x40f6c


class Probe:
    def __init__(self, m, path):
        self.m, self.fo, self.stop_ev = m, open(path, 'w'), threading.Event()
        self.R = m.u32(llib.REALM_PTR)
        self.provs = llib.coll(m, self.R + 0x1468)
        self.pi = {p: i for i, p in enumerate(self.provs)}
        self.ti = {p: i for i, p in enumerate(llib.coll(m, self.R + 0x1490))}
        self.th = threading.Thread(target=self.run, daemon=True)
        self.th.start()

    def unit(self, u):
        b = self.m.read(u, 0xc8)
        g = lambda o, f='<i': struct.unpack_from(f, b, o)[0]
        return [g(4), g(0x20, '<B'), self.pi.get(g(0x24, '<I'), -1), self.ti.get(g(0x10, '<I'), -1), g(0x14), g(0x18), g(0x1c), g(0x94)]

    def snap(self):
        m = self.m
        r1 = llib.rng(m)
        day = llib.realm_day(m)
        cur = list(m.read(self.R + CURSORS, 3))
        eat = [struct.unpack('<i', m.read(p + LAST_EAT, 4))[0] for p in self.provs]
        units = [self.unit(u) for u in llib.coll(m, self.R + 0x1f398)]
        return dict(day=day, rng=[r1['count'], r1['x']], cur=cur, eat=eat, units=units)

    def run(self):
        last = None
        while not self.stop_ev.is_set():
            try:
                s = self.snap()
            except (OSError, struct.error, IndexError, ValueError):
                continue
            if s != last:
                last = s
                self.fo.write(json.dumps(dict(t=round(time.time(), 5), **s), separators=(',', ':')) + '\n')

    def stop(self):
        self.stop_ev.set()
        self.th.join(5)
        self.fo.close()


class Tracer(L.DayTracer):
    def __init__(self, mem, path, **kw):
        super().__init__(mem, path, **kw)
        self.probe = Probe(mem, Path(path).parent / 'probe.jsonl')

    def stop(self):
        self.probe.stop()
        return super().stop()


def manifest():
    rows = [f'{hashlib.sha256(p.read_bytes()).hexdigest()}  {p.relative_to(llib.MAIN)}'
            for p in sorted(L.SC.rglob('*')) if p.is_file() and '_in' not in p.parts]
    MANIFEST.write_text('\n'.join(rows) + '\n')
    print(len(rows), 'файлов →', MANIFEST)


if __name__ == '__main__':
    if sys.argv[1:] == ['manifest']:
        manifest()
    else:
        L.DayTracer = Tracer
        llib.stop_check()
        B.run_scene('b-m4')
