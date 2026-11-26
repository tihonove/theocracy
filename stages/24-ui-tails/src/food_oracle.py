#!/usr/bin/env python3
"""Окно еды Province Info против эталона — этап 24, кусок А: кадры Info с ягуарами, ламами и зелёной полосой.

  python3 -I stages/24-ui-tails/src/food_oracle.py <сценарий…|all>   # эталон под блокировкой этапа 0 (задача на блокировку)
  python3 -I stages/24-ui-tails/src/food_oracle.py manifest          # → out/manifest-food.sha256
  python3 -I stages/24-ui-tails/src/food_oracle.py list

Вход — сохранения эталона этапа 7 (work/7-economy/scenarios/e7-lama: before.tsg — цепочка chain/1 без лам, ферма даёт
кукурузу; t1.tsg — та же с ламой). Задача: живой сеанс эталона (`out/run --session`, selap.txt сценария подменяется на время
старта — способом этапа 7), Load (слот 0), если есть команды консоли — провинция Halls of Freedom, вид 2, ближний вид, консоль
`man jaguar 0 N` (люди у курсора (300, 450)), Escape в Realm, пауза, Province Info (кадр info.png, курсор в (20, 300)),
закрыть, сохранение t1.tsg. Порт грузит t1.tsg и рисует Info (tests/food-window-frames.test.ts).
Мяса в этих сохранениях не добывают (Monthly meat 0) — ветви с мясом сверены только по коду (out/assumptions.md).
→ work/24-ui-tails/food/<id>/{before.tsg, t1.tsg, info.png, game.log, meta.json}.
Помощники сеанса — по образцу stages/7-economy/src/economy_oracle.py и stages/23-mechanics/src/wonderbow/oracle.py
(чужой src не импортируем; ocr.py скопирован).
"""
import argparse, hashlib, json, os, re, shutil, subprocess, sys, time
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import ocr  # noqa: E402

REPO = HERE.parents[2]
MAIN = Path.home() / 'workspace/theocracy'
ORACLE = REPO / 'stages/0-oracle/out'
WORK = MAIN / 'work/24-ui-tails/food'
SRC7 = MAIN / 'work/7-economy/scenarios'
RUNS = MAIN / 'work/0-oracle/runs'
STOP = MAIN / 'sprints/STOP'
MANIFEST = REPO / 'stages/24-ui-tails/out/manifest-food.sha256'
INSTALL_SELAP = MAIN / 'work/0-oracle/install/data/selap.txt'
CHROOT_SELAP = MAIN / 'work/0-oracle/chroot/usr/games/theocracy_base/data/selap.txt'
GAME_SAVE = MAIN / 'work/0-oracle/chroot/usr/games/theocracy_base/save'

SLOT_Y = [156 + 31 * i for i in range(10)]
REALM_PARK = (760, 300)
INFO_PARK = (20, 300)   # курсор при кадре Info — как у этапа 7 (маска CURSOR7 теста)

# id → (сохранение «до» (от work/7-economy/scenarios), команды консоли в провинции, selap)
# Ягуаров консолью не снять: `man jaguar 0 3` создаёт их, но в провинции начинается «Battle situation begin» — выйти в Realm
# нельзя (прогон 1126-043417, work/24-ui-tails/food/f24-jag/game.log); строка ягуаров сверена только по коду (assumptions.md).
SCEN = {
    'f24-green': ('e7-lama/t1.tsg', [], {'CORNSTRENGTH': 600}),                        # люди + ламы, зелёная полоса
    'f24-cap': ('e7-lama/t1.tsg', [], {'CORNSTRENGTH': 6000}),                         # люди + ламы, потолок 0x5c
}


def log(*a):
    print(*a, flush=True)


def stop_check():
    if STOP.exists():
        txt = STOP.read_text().strip()
        if not txt or '24-ui-tails' in txt:
            sys.exit('STOP: стоп-файл, выходим')


def dnum(d):
    y, m, dd = map(int, d.split('/'))
    return y * 365 + (m - 1) * 20 + dd - 1


# ---------------- selap.txt (как этап 7) ----------------
K1, K2 = b'theocracy sux', b'mutant technology'


def selap_xor(b):
    return bytes(c ^ K1[i % 13] ^ K2[i % 17] for i, c in enumerate(b))


def selap_patch(changes):
    raw = INSTALL_SELAP.read_bytes()
    assert raw[:7] == b'RSA4096'
    txt = selap_xor(raw[7:]).decode('latin1')
    for k, v in changes.items():
        txt, n = re.subn(rf'(?m)^{k}=[^\r\n]*', f'{k}={v}', txt)
        assert n == 1, k
    return b'RSA4096' + selap_xor(txt.encode('latin1'))


def selap_restore():
    try:
        if os.stat(CHROOT_SELAP).st_ino == os.stat(INSTALL_SELAP).st_ino:
            return
    except FileNotFoundError:
        pass
    if os.path.lexists(CHROOT_SELAP):
        os.unlink(CHROOT_SELAP)
    os.link(INSTALL_SELAP, CHROOT_SELAP)
    log('      (selap.txt в chroot восстановлен: жёсткая ссылка на install/data/selap.txt)')


def selap_install(changes):
    data = selap_patch(changes)
    os.unlink(CHROOT_SELAP)
    CHROOT_SELAP.write_bytes(data)


class Session:
    def __init__(self, rid, saves, selap=None, idle=300):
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
        if selap:
            selap_install(selap)
        try:
            self.proc = subprocess.Popen(cmd, stdout=open(self.outf, 'w'), stderr=subprocess.STDOUT)
            t0 = time.time()
            while True:
                s = self.outf.read_text()
                if 'SESSION ' in s:
                    break
                if self.proc.poll() is not None or time.time() - t0 > 300:
                    raise RuntimeError(f'сеанс не открылся: {s[-2000:]}')
                time.sleep(1)
        finally:
            if selap:
                selap_restore()   # игра прочла selap.txt при старте
        self.pos = 0
        self.n = 0

    def log(self):
        p = self.dir / 'game.tlog'
        return p.read_text(errors='replace') if p.exists() else ''

    def mark(self):
        self.pos = len(self.log())

    def since(self):
        return self.log()[self.pos:]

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

    def console(self, cmd, expect=None, at=(300, 450)):
        for _ in range(3):
            self.mark()
            self.live(f'move {at[0]} {at[1]}', 'sleep 0.3', 'console')
            if self.live('wait_log "Show console for editing" 4'):
                break
        else:
            raise RuntimeError('консоль не открылась')
        self.live('sleep 0.3', f'type {cmd}', 'sleep 0.2', 'key Return')
        if expect:
            self.live(f'wait_log "{expect}" 5')
        else:
            self.live('sleep 1')
        out = self.since()
        for _ in range(4):
            self.live('sleep 0.3', 'keydown Alt_L', 'sleep 0.2', 'key c', 'sleep 0.2', 'keyup Alt_L')
            if self.live('wait_log "Hide console" 3'):
                break
        else:
            raise RuntimeError('консоль не закрылась (Alt+C)')
        self.live('sleep 0.5')
        return [l.split('console| ', 1)[1] for l in out.splitlines() if 'console| ' in l]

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
            self.live('move 421 352', 'sleep 0.3', 'rclick 421 352')
            if self.live('wait_log "Shell Changed to Province Shell" 30'):
                self.live('sleep 2')
                return
        raise RuntimeError('не вошёл в провинцию')

    def to_realm(self):
        for _ in range(3):
            self.mark()
            self.live('key Escape')
            if self.live('wait_log "Shell Restored to Realm Shell" 10'):
                self.live('sleep 2', f'move {REALM_PARK[0]} {REALM_PARK[1]}', 'sleep 0.5')
                return
        raise RuntimeError('не вышел в Realm')

    def view2(self):
        self.mark()
        self.live('click 186 13')
        if not self.live('wait_log "^Set View 2" 5'):
            raise RuntimeError('не включился вид 2')
        self.live('sleep 1')

    def provinfo(self, name):
        """Province Info из Realm (кнопка 185,13 → провинция 420,355), кадр, закрыть (700,14) — как этап 7."""
        self.live('click 185 13', 'sleep 0.6', 'click 420 355', 'sleep 1.5')
        p = self.shot(name, park=INFO_PARK)
        self.live('click 700 14', 'sleep 1', f'move {REALM_PARK[0]} {REALM_PARK[1]}', 'sleep 0.5')
        return p


def put(src, dst):
    dst.parent.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(src, dst)


def messages(text):
    keep = re.compile(r'(Starv|born|died|created|Province|Warning|Fatal)', re.I)
    return [l for l in text.splitlines() if keep.search(l) and 'dspshim' not in l][:300]


def task(sid, tag):
    src, cmds, selap = SCEN[sid]
    D = WORK / sid
    shutil.rmtree(D, ignore_errors=True)
    D.mkdir(parents=True)
    tmp = WORK / '_in' / sid / 'save'
    shutil.rmtree(tmp.parent, ignore_errors=True)
    tmp.mkdir(parents=True)
    shutil.copyfile(SRC7 / src, tmp / 'save00.tsg')
    put(SRC7 / src, D / 'before.tsg')
    s = Session(f's24-{sid}-{tag}', saves=tmp, selap=selap)
    notes, err = {}, None
    try:
        s.load(0)
        if cmds:
            s.to_province()
            s.view2()
            s.live('click 160 13', 'sleep 1.5', 'click 300 450', 'sleep 1.5')   # ближний вид (как near_view этапа 7)
            for c in cmds:
                notes[c] = s.console(c, 'created')
            s.shot('prov', park=(630, 590))
            s.to_realm()
        notes['day'] = s.pause()
        put(Path(s.provinfo('info')), D / 'info.png')
        put(s.save(1), D / 't1.tsg')
    except Exception as e:
        err = str(e)
        log('  ОШИБКА', err)
    finally:
        s.quit()
    put(s.dir / 'game.log', D / 'game.log')
    for p in s.dir.glob('prov*.png'):
        put(p, D / p.name)
    (D / 'meta.json').write_text(json.dumps(dict(id=sid, before=src, console=cmds, selap=selap, run=str(s.dir.relative_to(MAIN)),
                                                 notes=notes, error=err,
                                                 log=messages((s.dir / 'game.tlog').read_text(errors='replace'))),
                                            ensure_ascii=False, indent=1) + '\n')
    log(f'OK {sid}', '' if not err else f'(ошибка: {err})', notes)


def manifest():
    rows = []
    for p in sorted(WORK.rglob('*')):
        rel = p.relative_to(WORK)
        if not p.is_file() or rel.parts[0] in ('_in', '_sessions') or p.name == 'game.log':
            continue
        rows.append(f'{hashlib.sha256(p.read_bytes()).hexdigest()}  {p.relative_to(MAIN / "work")}')
    MANIFEST.write_text('# пересоздать: python3 -I stages/24-ui-tails/src/food_oracle.py all  (живой эталон, ~6 мин)\n'
                        '# game.log — не в манифесте (номер дисплея, адреса); вход — e7-lama этапа 7\n' + '\n'.join(rows) + '\n')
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
    tasks = list(SCEN) if a.tasks == ['all'] else a.tasks
    if a.inner:
        for t in tasks:
            task(t, a.tag)
        return
    for t in tasks:   # каждая задача — под блокировкой эталона отдельно
        stop_check()
        r = subprocess.run([str(ORACLE / 'lock'), sys.executable, '-I', __file__, t, '--tag', a.tag, '--inner'])
        if r.returncode:
            log(f'задача {t}: код {r.returncode}')
    manifest()


if __name__ == '__main__':
    main()
