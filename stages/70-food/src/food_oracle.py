#!/usr/bin/env python3
"""Съёмка сцен пищи с эталона (этап 70): «до» собирает порт (scene.ts: правка start/t01 этапа 12 — назначения командой
assignWorkers, ламы, запас еды складов) → сеанс эталона: Load before.tsg → время Realm (200 мс/сутки, сутки за кадр) до
вех → на каждой вехе пауза и сохранение t1…tN; по суткам — трасса из памяти (day.jsonl: запас построек 25, люди 25 по
кастам: число, сытость, голодные (< 100), HP; сообщения провинции из журнала игры).

  python3 -I stages/70-food/src/food_oracle.py <сцена…>   # под блокировкой этапа 0 (сеанс берёт её сам)
  python3 -I stages/70-food/src/food_oracle.py list
  python3 -I stages/70-food/src/food_oracle.py manifest    # → out/manifest-food.sha256

Записи — ~/workspace/theocracy/work/70-food/scenes/<сцена>/ (meta.json в формате сценариев этапа 7: id, saves[file, mark]).
Память игры только читается. Сеанс и чтение памяти — flib.py (копия llib.py этапа 28); LS — упрощённая копия
late_oracle.py этапа 28 (чужой src не импортируем).
"""
import hashlib, json, re, shutil, struct, subprocess, sys, time
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
from flib import *  # noqa: E402,F401

SC = WORK / 'scenes'
OUT = REPO / 'stages/70-food/out'
MANIFEST = OUT / 'manifest-food.sha256'
PAUSE_BTN = (277, 13)
DIP_OK = (408, 387)
LAMA, PROV = 28, 25


def scenes():
    r = subprocess.run(['node', '--import', './register.mjs', 'scene.ts', '--list'], cwd=HERE, capture_output=True, text=True)
    if r.returncode:
        raise RuntimeError(r.stderr[-2000:])
    return json.loads(r.stdout)


def build(sid, dst):
    Path(dst).parent.mkdir(parents=True, exist_ok=True)
    r = subprocess.run(['node', '--import', './register.mjs', 'scene.ts', sid, str(dst)], cwd=HERE, capture_output=True, text=True)
    if r.returncode:
        raise RuntimeError(r.stderr[-2000:])


def food_watch(m):
    """Сутки: запас построек 25 по 7 ресурсам; люди 25 племени игрока (живые: hp > 0, doing ∉ {2, 10}, каста ≠ 5) по
    группам «люди»/«ламы»: число, Σ сытости, голодных (< 100), с пустым желудком (0)."""
    R = m.u32(REALM_PTR)
    P = coll(m, R + 0x1468)[PROV]
    st = [0] * 7
    for b in m.blds().values():
        if b['prov'] == P:
            st = [a + x for a, x in zip(st, b['stock'])]
    lists = prov_lists(m, P).get(0, {'groups': [], 'singles': []})
    idx = [i for g in lists['groups'] for i in g] + lists['singles']
    men = m.men(set(idx), fields=('food', 'caste', 'hp', 'doing'))
    out = {}
    for i in idx:
        x = men.get(i)
        if not x or x['hp'] <= 0 or x['doing'] in (2, 10) or x['caste'] == 5:
            continue
        k = 'lamas' if x['caste'] == LAMA else 'people'
        o = out.setdefault(k, [0, 0, 0, 0])
        o[0] += 1
        o[1] += x['food']
        o[2] += x['food'] < 100
        o[3] += x['food'] == 0
    return {'stock': st, 'men': out}


class DayTracer:
    """На каждую новую дату Realm — снимок (дважды подряд равный), как DayTracer этапа 28."""

    def __init__(self, mem, path, period=0.003):
        import threading
        self.mem, self.path, self.period = mem, Path(path), period
        self.fo = open(self.path, 'w')
        self.last, self.missed = None, []
        self.stop_ev = threading.Event()
        self.th = threading.Thread(target=self._run, daemon=True)
        self.th.start()

    def _run(self):
        while not self.stop_ev.is_set():
            try:
                d1 = realm_day(self.mem)
                if d1 != self.last:
                    a = food_watch(self.mem)
                    b = food_watch(self.mem)
                    d2 = realm_day(self.mem)
                    if d1 == d2 and a == b:
                        if self.last is not None and d1 != self.last + 1:
                            self.missed.append([self.last, d1])
                        self.last = d1
                        self.fo.write(json.dumps({'day': d1, **a}, separators=(',', ':')) + '\n')
                        self.fo.flush()
            except (OSError, struct.error, TypeError, IndexError, KeyError):
                pass
            time.sleep(self.period)

    def stop(self):
        self.stop_ev.set()
        self.th.join(5)
        self.fo.close()


class LS(Session):
    def day(self):
        return realm_day(self.mem)

    def ms_per_day(self):
        return self.mem.u32(self.mem.u32(REALM_PTR) + 0x1408)

    def running(self):
        a = self.day()
        time.sleep(max(0.4, self.ms_per_day() / 1000 * 3))
        return self.day() != a

    def pause(self):
        for _ in range(6):
            if not self.running():
                return self.day()
            self.live(f'click {PAUSE_BTN[0]} {PAUSE_BTN[1]}', 'sleep 0.3')
        raise RuntimeError('время не остановилось')

    def run_until(self, day, timeout=900):
        """Пустить время до суток `day`; окна сообщений, остановившие время, — OK (как handle_stop этапа 28)."""
        self.live(f'move {REALM_PARK[0]} {REALM_PARK[1]}', f'click {PAUSE_BTN[0]} {PAUSE_BTN[1]}')
        t0, last, tl, stuck = time.time(), self.day(), time.time(), 0
        while True:
            d = self.day()
            if d >= day:
                self.live(f'click {PAUSE_BTN[0]} {PAUSE_BTN[1]}')
                break
            if d != last:
                last, tl, stuck = d, time.time(), 0
            elif time.time() - tl > max(2.5, self.ms_per_day() / 1000 * 2.5):
                stuck += 1
                if stuck > 6:
                    raise RuntimeError(f'время не идёт на {fmt_day(d)}')
                self.live('sleep 0.5')
                self.shot(f'stop-msg-{d}', park=REALM_PARK)
                self.live(f'move {DIP_OK[0]} {DIP_OK[1]}', 'sleep 0.3', f'click {DIP_OK[0]} {DIP_OK[1]}', 'sleep 1',
                          f'move {REALM_PARK[0]} {REALM_PARK[1]}', f'click {PAUSE_BTN[0]} {PAUSE_BTN[1]}')
                tl = time.time()
            if time.time() - t0 > timeout:
                raise RuntimeError('run_until: таймаут')
            time.sleep(0.01)
        return self.pause()


def put_save(s, slot, dst):
    p = s.save(slot)
    put(p, dst)


def run_scene(sid, sc):
    stop_check()
    Dd = SC / sid
    shutil.rmtree(Dd, ignore_errors=True)
    Dd.mkdir(parents=True)
    build(sid, Dd / 'before.tsg')
    tmp = SC / '_in' / sid / 'save'
    shutil.rmtree(tmp.parent, ignore_errors=True)
    tmp.mkdir(parents=True)
    shutil.copyfile(Dd / 'before.tsg', tmp / 'save00.tsg')
    rid = f's70-{sid}-{time.strftime("%m%d-%H%M%S")}'
    s = LS(rid, saves=tmp, idle=900)
    meta = dict(id=sid, desc=sc['desc'], before='before.tsg', run=str((RUNS / rid).relative_to(MAIN)), saves=[], err=None)
    tr = None
    try:
        s.load(0)
        d0 = s.day()
        meta['loaded'] = dict(day=d0, rng=rng(s.mem))
        tr = DayTracer(s.mem, Dd / 'day.jsonl')
        for k, mark in enumerate(sc['days'], 1):
            stop_check()
            s.run_until(d0 + mark)
            put_save(s, k, Dd / f't{k}.tsg')
            meta['saves'].append(dict(file=f't{k}.tsg', mark=mark, day=s.day(), rng=rng(s.mem)))
            log(f'  {sid}: t{k} {fmt_day(s.day())}')
    except Exception as e:
        meta['err'] = repr(e)
        try:
            s.shot('err', park=(400, 560))
        except Exception:
            pass
    finally:
        if tr:
            tr.stop()
            meta['missed'] = tr.missed
        try:
            s.quit()
        finally:
            put(s.dir / 'game.log', Dd / 'game.log')
            for p in s.dir.glob('*.png'):
                put(p, Dd / p.name)
            meta['log'] = [l for l in (Dd / 'game.log').read_text(errors='replace').splitlines() if l.startswith('provMESSAGE')]
            (Dd / 'meta.json').write_text(json.dumps(meta, ensure_ascii=False, indent=1) + '\n')
    log('OK' if not meta['err'] else f'FAIL {meta["err"]}', sid)
    return meta


def manifest():
    rows = []
    for p in sorted(SC.rglob('*')):
        if p.is_file() and '_in' not in p.parts:
            rows.append(f'{hashlib.sha256(p.read_bytes()).hexdigest()}  {p.relative_to(MAIN)}')
    MANIFEST.write_text('\n'.join(rows) + '\n')
    log(f'{MANIFEST}: {len(rows)} файлов')


if __name__ == '__main__':
    args = sys.argv[1:]
    if args == ['manifest']:
        manifest()
        sys.exit(0)
    all_sc = scenes()
    if args == ['list'] or not args:
        for k, v in all_sc.items():
            print(k, '—', v['desc'], v['days'])
        sys.exit(0)
    bad = 0
    for sid in (list(all_sc) if args == ['all'] else args):
        bad += bool(run_scene(sid, all_sc[sid])['err'])
    sys.exit(1 if bad else 0)
