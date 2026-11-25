#!/usr/bin/env python3
"""Цикл оружейной Wonderbow (Hall of Wonders) против эталона — этап 23: сохранения «после» с оригинала.

  cd port && WB_RECREATE=1 npx vitest run tests/wonderbow-oracle.test.ts   # «до» собирает порт (tests/lib/wonderbow-oracle.ts)
  python3 -I stages/23-mechanics/src/wonderbow/oracle.py <сценарий…|all>    # эталон под блокировкой этапа 0, задача на блокировку
  python3 -I stages/23-mechanics/src/wonderbow/oracle.py panel <сценарий…|all>  # только кадр панели по последней вехе
  python3 -I stages/23-mechanics/src/wonderbow/oracle.py manifest           # → out/manifest-wonderbow.sha256
  python3 -I stages/23-mechanics/src/wonderbow/oracle.py list

Задача: живой сеанс эталона (`out/run --session`), Load «до» (слот 0; ГСЧ RandomServer при Load Game = 0x2a, как в порте),
время Realm на шкале сохранения (1000 мс/сутки — сутки за кадр), вехи (сутки от загрузки): пауза, сохранение t1…tN.
После последней вехи — вход в провинцию 25, оружейная 921 (подходы и точка — targets-bld.json этапа 14, набор bld-a4-s3:
«ближний» через (378, 480), затем (321, 489), щелчок (334, 303)), кадр панели и числа на ней (OCR шрифтами игры).
Время в провинции заперто — сохранённые вехи этим не меняются. Журнал игры: printf «Slave died...%ld left, %ld needed»
(cBld_Armourer::vslot12 0x827ec70) — в meta.json (log).
→ work/23-mechanics/wonderbow/<id>/{before.tsg, t1.tsg…, panel.png, game.log, meta.json}.
Помощники сеанса — по образцу stages/7-economy/src/economy_oracle.py (чужой src не импортируем; ocr.py скопирован оттуда).
"""
import argparse, hashlib, json, re, shutil, subprocess, sys, time
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import ocr  # noqa: E402

REPO = HERE.parents[3]
MAIN = Path.home() / 'workspace/theocracy'
ORACLE = REPO / 'stages/0-oracle/out'
WORK = MAIN / 'work/23-mechanics/wonderbow'
RUNS = MAIN / 'work/0-oracle/runs'
STOP = MAIN / 'sprints/STOP'
MANIFEST = REPO / 'stages/23-mechanics/out/manifest-wonderbow.sha256'
GAME_SAVE = MAIN / 'work/0-oracle/chroot/usr/games/theocracy_base/save'

SLOT_Y = [156 + 31 * i for i in range(10)]
REALM_PARK = (760, 300)
PROV_RCLICK = (421, 352)
NEAR, FAR = (160, 13), (183, 13)
PANEL_PARK = (700, 590)
# оружейная 921 в a4-s3 (targets-bld.json этапа 14): подходы «ближнего» вида и точка постройки
ARM_HOPS = [(378, 480), (321, 489)]
# точка постройки: у этапа 14 — (334, 303), но камера «дальнего» вида там осталась от предыдущих построек набора; после
# входа из этого сохранения оружейная видна правее (кадр разведки wb-short/panel.png) — перебор, пока панель не покажет числа
ARM_AT = [(334, 303), (560, 300), (545, 320), (575, 280), (530, 330)]
# вехи — сутки от загрузки (как WB_SCENARIOS в port/tests/lib/wonderbow-oracle.ts)
SCEN = {
    'wb-cycle': [2, 50, 100, 104, 120],
    'wb-nowood': [2, 10, 30],
    'wb-short': [7, 14, 30],
}


def log(*a):
    print(*a, flush=True)


def stop_check():
    if STOP.exists():
        txt = STOP.read_text().strip()
        if not txt or '23-mechanics' in txt:
            sys.exit('STOP: стоп-файл, выходим')


def dnum(d):
    y, m, dd = map(int, d.split('/'))
    return y * 365 + (m - 1) * 20 + dd - 1


class Session:
    def __init__(self, rid, saves, idle=300):
        stop_check()
        self.rid = rid
        self.dir = RUNS / rid
        if self.dir.is_dir():
            shutil.rmtree(self.dir)
        out = WORK / '_sessions'
        out.mkdir(parents=True, exist_ok=True)
        self.outf = out / f'{rid}.out'
        cmd = [str(ORACLE / 'run'), 'menu', '--session', '--id', rid, '--mute', '--idle', str(idle), '--timeout', '3000',
               '--saves', str(saves)]
        self.proc = subprocess.Popen(cmd, stdout=open(self.outf, 'w'), stderr=subprocess.STDOUT)
        t0 = time.time()
        while True:
            s = self.outf.read_text()
            if 'SESSION ' in s:
                break
            if self.proc.poll() is not None or time.time() - t0 > 300:
                raise RuntimeError(f'сеанс не открылся: {s[-2000:]}')
            time.sleep(1)
        self.pos = 0
        self.n = 0

    def log(self):
        p = self.dir / 'game.tlog'
        return p.read_text(errors='replace') if p.exists() else ''

    def mark(self):
        self.pos = len(self.log())

    def live(self, *cmds):
        return subprocess.run([str(ORACLE / 'input'), '--live', *cmds], capture_output=True, text=True).returncode == 0

    def alive(self):
        return self.live('alive')

    def shot(self, name=None, park=None):
        self.n += 1
        name = name or f'v{self.n:03d}'
        if park:
            self.live(f'move {park[0]} {park[1]}', 'sleep 0.7')
        r = subprocess.run([str(ORACLE / 'shot'), '--live', name], capture_output=True, text=True)
        return r.stdout.split()[-1] if r.stdout.split() else ''

    def numbers(self, box, name=None, chars='0123456789()/-', park=(790, 590)):
        p = self.shot(name, park)
        return ocr.read_numbers(ocr.read_png(p), box, chars), p

    def quit(self):
        self.live('quit')
        try:
            self.proc.wait(180)
        except subprocess.TimeoutExpired:
            self.proc.kill()

    def load(self, slot=0):
        self.mark()
        ok = self.live('click 43 291', 'wait_log "^Load Game" 5', 'move 60 560', 'sleep 1.5', f'click 400 {SLOT_Y[slot]}',
                       f'wait_log "^load: save/save{slot:02d}.tsg" 10', 'wait_log "^Loading OK" 20',
                       'wait_log "Shell Changed to Realm Shell" 10', 'sleep 2',
                       f'move {REALM_PARK[0]} {REALM_PARK[1]}', 'sleep 1')
        if not ok:
            raise RuntimeError('загрузка не прошла')

    def date(self):
        nums, _p = self.numbers((380, 0, 500, 30), park=None)
        c = [t for x, y, t, _f in nums if 380 <= x <= 500 and 0 <= y <= 30]
        t = c[0] if len(c) == 1 else None
        return dnum(t) if t and re.fullmatch(r'\d{4}/\d\d/\d\d', t) else None

    def running(self, wait=0.7):
        a = self.date()
        self.live(f'sleep {wait}')
        b = self.date()
        return a is not None and b is not None and b != a, b

    def pause(self):
        for _ in range(6):
            r, d = self.running()
            if not r:
                return d
            self.live('click 277 13', 'sleep 0.4')
        raise RuntimeError('время не остановилось')

    def run_until(self, target, sec_per_day=1.0):
        """Пустить время Realm и остановить на дате ≥ target. Пауза от сообщения (Starving…) — пустить снова."""
        last = self.date()
        if last is None:
            raise RuntimeError('дата не читается')
        if last >= target:
            return self.pause()
        self.live('click 277 13')
        stall = 0
        while True:
            left = target - last
            self.live(f'sleep {max(0.3, min(4.0, left * sec_per_day * 0.7)):.2f}')
            d = self.date()
            if d is None:
                stall += 1
                if stall > 20:
                    raise RuntimeError('дата не читается (конец партии?)')
                continue
            if d >= target:
                self.live('click 277 13', 'sleep 0.3')
                return self.pause()
            if d == last:
                stall += 1
                if stall > 40:
                    raise RuntimeError('время не идёт')
                self.live('click 277 13')
            else:
                stall = 0
            last = d

    def save(self, slot):
        for _ in range(2):
            self.mark()
            self.live('click 120 13', 'wait_log "^Saving Game" 5', 'sleep 1', f'click 400 {SLOT_Y[slot]}', 'sleep 1',
                      'click 364 330')
            if self.live(f'wait_log "^save: save/save{slot:02d}.tsg" 30', 'wait_log "^Saving OK" 30'):
                self.live('sleep 1', f'move {REALM_PARK[0]} {REALM_PARK[1]}', 'sleep 0.5')
                return GAME_SAVE / f'save{slot:02d}.tsg'
        raise RuntimeError(f'не сохранилось в слот {slot}')

    def to_province(self):
        for _ in range(3):
            self.mark()
            self.live(f'move {PROV_RCLICK[0]} {PROV_RCLICK[1]}', 'sleep 0.3', f'rclick {PROV_RCLICK[0]} {PROV_RCLICK[1]}')
            if self.live('wait_log "Shell Changed to Province Shell" 30'):
                self.live('sleep 2')
                return
        raise RuntimeError('не вошёл в провинцию')

    def armoury_panel(self):
        """Оружейная 921: «ближний» вид по подходам (как shots() этапа 14), щелчок по постройке, кадр панели и числа."""
        near = False
        for x, y in ARM_HOPS:
            if near:
                self.live(f'click {FAR[0]} {FAR[1]}', 'sleep 0.6')
            self.live(f'click {NEAR[0]} {NEAR[1]}', 'sleep 0.5', f'move {x} {y}', 'sleep 0.3', f'click {x} {y}', 'sleep 1')
            near = True
        nums, p, at = [], '', None
        for k, (x, y) in enumerate(ARM_AT):
            self.live(f'move {x} {y}', 'sleep 0.3', f'click {x} {y}', 'sleep 0.5')
            nums, p = self.numbers((640, 30, 800, 600), name=f'panel-{k}', park=PANEL_PARK)
            # панель оружейной: «Next Wonderbow … Days left» и числа рецепта — внизу панели (y > 250); пустая панель — без чисел
            if any(yy > 250 for _x, yy, _t, _f in nums):
                at = (x, y)
                break
        return [[x, y, t, f] for x, y, t, f in nums], p, at


def put(src, dst):
    dst.parent.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(src, dst)


def messages(text):
    keep = re.compile(r'(Slave died|Starv|Unemploy|born|died|Negative|catapult|Fatal|Warning|Not enough)', re.I)
    return [l for l in text.splitlines() if keep.search(l) and 'dspshim' not in l][:600]


def task(sid, tag):
    marks = SCEN[sid]
    D = WORK / sid
    before = D / 'before.tsg'
    if not before.exists():
        sys.exit(f'нет {before} — сначала: cd port && WB_RECREATE=1 npx vitest run tests/wonderbow-oracle.test.ts')
    for old in list(D.glob('t*.tsg')) + [D / 'meta.json', D / 'panel.png', D / 'game.log']:
        old.unlink(missing_ok=True)
    tmp = WORK / '_in' / sid / 'save'
    shutil.rmtree(tmp.parent, ignore_errors=True)
    tmp.mkdir(parents=True)
    shutil.copyfile(before, tmp / 'save00.tsg')
    s = Session(f's23-{sid}-{tag}', saves=tmp)
    saves, panel, err = [], None, None
    try:
        s.load(0)
        d0 = s.date()
        for k, m in enumerate(marks, 1):
            if not s.alive():
                err = 'игра не жива'; break
            d = s.run_until(d0 + m)
            put(s.save(k), D / f't{k}.tsg')
            saves.append(dict(file=f't{k}.tsg', mark=m, ocrDay=d))
            log(f'  {sid}: веха {k} (+{m}) дата {d}')
        panel = shoot_panel(s, D)
    except Exception as e:
        err = str(e)
        log('  ОШИБКА', err)
    finally:
        s.quit()
    put(s.dir / 'game.log', D / 'game.log')
    (D / 'meta.json').write_text(json.dumps(dict(id=sid, run=str(s.dir.relative_to(MAIN)), saves=saves, panel=panel, error=err,
                                                 log=messages((s.dir / 'game.tlog').read_text(errors='replace'))),
                                            ensure_ascii=False, indent=1) + '\n')
    log(f'OK {sid}: {len(saves)} вех', '' if not err else f'(ошибка: {err})')


def shoot_panel(s, D):
    s.to_province()
    nums, p, at = s.armoury_panel()
    put(Path(p), D / 'panel.png')
    return dict(nums=nums, png='panel.png', at=at)


def panel_task(sid, tag):
    """Только панель: Load последней вехи tN → провинция → оружейная (время не идёт — вехи не меняются)."""
    D = WORK / sid
    meta = json.loads((D / 'meta.json').read_text())
    last = meta['saves'][-1]['file']
    tmp = WORK / '_in' / f'{sid}-panel' / 'save'
    shutil.rmtree(tmp.parent, ignore_errors=True)
    tmp.mkdir(parents=True)
    shutil.copyfile(D / last, tmp / 'save00.tsg')
    s = Session(f's23-{sid}-panel-{tag}', saves=tmp)
    try:
        s.load(0)
        meta['panel'] = dict(shoot_panel(s, D), save=last)
    except Exception as e:
        meta['panelError'] = str(e)
        log('  ОШИБКА', e)
    finally:
        s.quit()
    (D / 'meta.json').write_text(json.dumps(meta, ensure_ascii=False, indent=1) + '\n')
    log(f'OK {sid}: панель {meta.get("panel", {}).get("at") if meta.get("panel") else None}')


def manifest():
    rows = []
    for p in sorted(WORK.rglob('*')):
        rel = p.relative_to(WORK)
        if not p.is_file() or rel.parts[0] in ('_in', '_sessions') or p.name == 'game.log':
            continue
        rows.append(f'{hashlib.sha256(p.read_bytes()).hexdigest()}  {p.relative_to(MAIN / "work")}')
    src = MAIN / 'work/14-panels/a4/saves/a4-s3/X.tsg'
    rows.append(f'{hashlib.sha256(src.read_bytes()).hexdigest()}  {src.relative_to(MAIN / "work")}')
    MANIFEST.write_text('# пересоздать: cd port && WB_RECREATE=1 npx vitest run tests/wonderbow-oracle.test.ts; '
                        'python3 -I stages/23-mechanics/src/wonderbow/oracle.py all  (живой эталон, ~10 мин)\n'
                        '# game.log — не в манифесте (номер дисплея, адреса); вход — a4-s3 этапа 14\n' + '\n'.join(rows) + '\n')
    log(f'{len(rows)} файлов → {MANIFEST}')


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('tasks', nargs='+')
    ap.add_argument('--tag', default=time.strftime('%m%d-%H%M%S'))
    ap.add_argument('--inner', action='store_true')
    a = ap.parse_args()
    if a.tasks == ['list']:
        print(' '.join(SCEN)); return
    if a.tasks == ['manifest']:
        manifest(); return
    panel = a.tasks[0] == 'panel'
    tasks = a.tasks[1:] if panel else a.tasks
    tasks = list(SCEN) if tasks in (['all'], []) else tasks
    if a.inner:
        for t in tasks:
            (panel_task if panel else task)(t, a.tag)
        return
    for t in tasks:   # каждая задача — под блокировкой эталона отдельно
        stop_check()
        r = subprocess.run([str(ORACLE / 'lock'), sys.executable, '-I', __file__, *(['panel'] if panel else []), t, '--tag', a.tag, '--inner'])
        if r.returncode:
            log(f'задача {t}: код {r.returncode}')
    manifest()


if __name__ == '__main__':
    main()
