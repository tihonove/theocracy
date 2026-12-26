#!/usr/bin/env python3
"""Этап 103 (замечание 63): стоп-кадры эталона с драконом М6 — дракон, шар, взрыв (out/research-63.md).

  python3 -I stages/103-dragon/src/oracle103.py all        # съёмка m6 (эталон под блокировкой этапа 0, ~3 мин) + манифест
  python3 -I stages/103-dragon/src/oracle103.py m6 | manifest

Способ — копия нужной части stages/25-animations/src/anim_oracle.py (чужой src не импортируем): сохранение «до» → Load →
вход в 43 → на заданных кадрах провинции игра останавливается SIGSTOP во сне между кадрами, читаются память (кадр
провинции, ГСЧ, камера, семья дракона ufoList +0x40b80 — поля как в этапе 23) и кадр экрана, память ещё раз, SIGCONT.
«До» — m6-enter этапа 23 (М6 идёт, 43 — игроку, 10 мечников) + камера у цели первой атаки (3024, 1910), ближний вид.
→ ~/workspace/theocracy/work/103-dragon/oracle/<сцена>/{before.tsg, fNNN.png, snaps.jsonl, meta.json, game.log}.
"""
import hashlib, json, os, re, shutil, signal, struct, subprocess, sys, time
from pathlib import Path

HERE = Path(__file__).resolve().parent
REPO = HERE.parents[2]
MAIN = Path.home() / 'workspace/theocracy'
ORACLE = REPO / 'stages/0-oracle/out'
WORK = MAIN / 'work/103-dragon/oracle'
RUNS = MAIN / 'work/0-oracle/runs'
STOP = MAIN / 'sprints/STOP'
CHROOT = MAIN / 'work/0-oracle/chroot'
MANIFEST = REPO / 'stages/103-dragon/out/manifest-oracle-63.sha256'

FRAME_ADDR = 0x84ca135
CURPROV_ADDR = 0x865aa80
RNG_ADDR = 0x8598718
SLOT_Y = [156 + 31 * i for i in range(10)]
REALM_PARK = (760, 300)
PARK = (700, 590)              # нижняя полоса: камера не едет
SLEEP_SYSCALLS = {162, 142, 82, 168, 7}   # i386: nanosleep, _newselect, select, poll, waitpid

UFO_LIST = 0x40b80
VT = {0x08360080: 'dragon', 0x08360040: 'ball', 0x08360060: 'splash'}
FIELDS = {'dragon': {'state': 0x10, 'dir': 0x18, 'x': 0x24, 'y': 0x28, 'frame': 0x7c}, 'ball': {'frame': 0x10, 'x': 0x24, 'y': 0x28},
          'splash': {'frame': 0x10, 'x': 0x14, 'y': 0x18}}

# Сцены: «до» — правка .tsg; at — кадры провинции (показ на ходу: снимается первый кадр ≥ заданного).
SCENES = {
    'm6': dict(before=WORK / '_before/m6.tsg', src=MAIN / 'work/23-mechanics/dragon/scenarios/m6-enter/before.tsg', prov=43, town=(466, 441),
               edit='const p = r.provinces.items[43]; p.viewX = 2624; p.viewY = 1610; p.enterView = 0',
               at=[30, 45, 60, 75, 90, 105, 118, 126, 133, 140, 146, 149, 152, 155, 158, 161, 164]),
}


def log(*a):
    print(*a, file=sys.stderr, flush=True)


def stop_check():
    if STOP.exists():
        txt = STOP.read_text().strip()
        if not txt or '103-dragon' in txt:
            sys.exit('STOP: стоп-файл, выходим')


def sha(p):
    return hashlib.sha256(Path(p).read_bytes()).hexdigest()


def find_game_pid():
    for d in os.listdir('/proc'):
        if not d.isdigit():
            continue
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

    def read(self, a, n):
        return os.pread(self.f, n, a)

    def u32(self, a):
        return struct.unpack('<I', self.read(a, 4))[0]

    def i32(self, a):
        return struct.unpack('<i', self.read(a, 4))[0]

    def u8(self, a):
        return self.read(a, 1)[0]

    def cstr(self, a, n=64):
        return self.read(a, n).split(b'\0')[0].decode('latin1')

    def nodes(self, head):
        out, node = [], self.u32(head)
        for _ in range(4096):
            if not node or self.u32(node) == 0:
                break
            out.append(node)
            node = self.u32(node)
        return out

    def state(self):
        P = self.u32(CURPROV_ADDR)
        c, x = struct.unpack('<II', self.read(RNG_ADDR, 8))
        st = dict(pf=self.i32(FRAME_ADDR), rng=[c, x])
        if not P:
            return st
        st.update(prov=P, view=[self.i32(P + 0x40dc0), self.i32(P + 0x40dc4)],
                  viewKind=self.i32(P + 0x40b30))
        ufos = []
        for nd in self.nodes(P + UFO_LIST):
            vt = self.u32(nd + 8)
            k = VT.get(vt)
            ufos.append(dict(kind=k, **{f: self.i32(nd + o) for f, o in FIELDS[k].items()}) if k else dict(kind='other', vt=vt))
        st['ufos'] = ufos
        return st

    def close(self):
        os.close(self.f)


class Session:
    def __init__(self, rid, saves):
        stop_check()
        self.rid, self.dir = rid, RUNS / rid
        shutil.rmtree(self.dir, ignore_errors=True)
        (WORK / '_sessions').mkdir(parents=True, exist_ok=True)
        self.outf = WORK / '_sessions' / f'{rid}.out'
        cmd = [str(ORACLE / 'run'), 'menu', '--session', '--id', rid, '--mute', '--idle', '300', '--timeout', '1800',
               '--saves', str(saves)]
        self.proc = subprocess.Popen(cmd, stdout=open(self.outf, 'w'), stderr=subprocess.STDOUT)
        t0 = time.time()
        while 'SESSION ' not in self.outf.read_text():
            if self.proc.poll() is not None or time.time() - t0 > 10800:
                raise RuntimeError(f'сеанс не открылся: {self.outf.read_text()[-2000:]}')
            time.sleep(1)
        for _ in range(20):
            self.pid = find_game_pid()
            if self.pid:
                break
            time.sleep(0.5)
        self.mem = Mem(self.pid)
        self.pos = 0
        log(f'сеанс {rid}: pid {self.pid}')

    def log(self):
        p = self.dir / 'game.tlog'
        return p.read_text(errors='replace') if p.exists() else ''

    def live(self, *cmds):
        return subprocess.run([str(ORACLE / 'input'), '--live', *cmds], capture_output=True, text=True).returncode == 0

    def shot(self, name):
        r = subprocess.run([str(ORACLE / 'shot'), '--live', name], capture_output=True, text=True)
        return r.stdout.split()[-1] if r.stdout.split() else ''

    def load(self, slot=0):
        ok = self.live('click 43 291', 'wait_log "^Load Game" 5', 'move 60 560', 'sleep 1.5', f'click 400 {SLOT_Y[slot]}',
                       f'wait_log "^load: save/save{slot:02d}.tsg" 10', 'wait_log "^Loading OK" 20',
                       'wait_log "Shell Changed to Realm Shell" 10', 'sleep 2', f'move {REALM_PARK[0]} {REALM_PARK[1]}', 'sleep 1')
        if not ok:
            raise RuntimeError('загрузка не прошла')

    def enter(self, town):
        x, y = town
        for _ in range(3):
            n = len(self.log())
            self.live(f'move {x} {y}', 'sleep 0.3', f'rclick {x} {y}')
            t0 = time.time()
            while time.time() - t0 < 30:
                new = self.log()[n:]
                if 'Shell Changed to Province Shell' in new:
                    self.live(f'move {PARK[0]} {PARK[1]}')
                    return
                if 'LINES =' in new:                 # окно миссии — Ok ведёт в провинцию
                    n = len(self.log())
                    self.live('sleep 1.5', 'move 463 537', 'sleep 0.3', 'click 463 537', f'move {PARK[0]} {PARK[1]}')
                time.sleep(0.1)
        raise RuntimeError('не вошли в провинцию')

    def syscall(self):
        try:
            return int(open(f'/proc/{self.pid}/syscall').read().split()[0])
        except (OSError, ValueError):
            return None

    def freeze(self, tries=50):
        """Остановить игру между кадрами (спит в системном вызове). → номер вызова."""
        for _ in range(tries):
            os.kill(self.pid, signal.SIGSTOP)
            for _ in range(100):
                if open(f'/proc/{self.pid}/stat').read().split(') ', 1)[1][0] in 'tT':
                    break
                time.sleep(0.001)
            sc = self.syscall()
            if sc in SLEEP_SYSCALLS:
                return sc
            os.kill(self.pid, signal.SIGCONT)
            time.sleep(0.003)
        raise RuntimeError('не удалось остановить игру во сне')

    def thaw(self):
        os.kill(self.pid, signal.SIGCONT)

    def quit(self):
        self.mem.close()
        self.live('quit')
        try:
            self.proc.wait(180)
        except subprocess.TimeoutExpired:
            self.proc.kill()


def make_before(cfg):
    """«До» правкой сохранения кодеком порта (src/edit-tsg.ts)."""
    if 'edit' not in cfg:
        return
    Path(cfg['before']).parent.mkdir(parents=True, exist_ok=True)
    subprocess.run(['node', '--import', str(HERE / 'register.mjs'), str(HERE / 'edit-tsg.ts'), str(cfg['src']), str(cfg['before']),
                    cfg['edit']], check=True, cwd=REPO)


def scene(name):
    cfg = SCENES[name]
    make_before(cfg)
    D = WORK / name
    shutil.rmtree(D, ignore_errors=True)
    D.mkdir(parents=True)
    shutil.copyfile(cfg['before'], D / 'before.tsg')
    tmp = WORK / '_in' / name / 'save'
    shutil.rmtree(tmp.parent, ignore_errors=True)
    tmp.mkdir(parents=True)
    shutil.copyfile(cfg['before'], tmp / 'save00.tsg')
    meta = dict(id=name, before=str(Path(cfg['before']).relative_to(MAIN)), prov=cfg['prov'], err=None, snaps=0)
    s = Session(f's103-{name}-{time.strftime("%m%d-%H%M%S")}', tmp)
    rows = []
    try:
        s.load(0)
        s.enter(cfg['town'])
        for at in cfg['at']:
            t0 = time.time()
            while s.mem.i32(FRAME_ADDR) < at and time.time() - t0 < 60:
                time.sleep(0.004)
            sc = s.freeze()
            time.sleep(0.15)                  # Xvfb дорисовал последний показ
            a = s.mem.state()
            png = s.shot(f'f{a["pf"]:03d}')
            b = s.mem.state()
            s.thaw()
            rows.append(dict(at=at, syscall=sc, same=a == b, png=Path(png).name if png else None, **a))
            log(f'  pf {a["pf"]} rng {a["rng"][0]} same {a == b} {a.get("ufos")}')
        meta['snaps'] = len(rows)
    except Exception as e:
        meta['err'] = repr(e)
        log('ОШИБКА', repr(e))
    finally:
        try:
            s.thaw()
        except OSError:
            pass
        s.quit()
        with open(D / 'snaps.jsonl', 'w') as fo:
            for r in rows:
                fo.write(json.dumps(r, separators=(',', ':')) + '\n')
        shutil.copyfile(s.dir / 'game.log', D / 'game.log')
        for p in s.dir.glob('f[0-9]*.png'):
            shutil.copyfile(p, D / p.name)
        meta['run'] = str(s.dir.relative_to(MAIN))
        (D / 'meta.json').write_text(json.dumps(meta, ensure_ascii=False, indent=1) + '\n')
    log('OK' if not meta['err'] else f'FAIL {meta["err"]}', name)


def manifest():
    rows = [f'{sha(p)}  {p.relative_to(MAIN / "work")}' for p in sorted(WORK.rglob('*'))
            if p.is_file() and not {'_in', '_sessions', '_before'} & set(p.parts)]
    MANIFEST.write_text('# этап 103: стоп-кадры дракона М6 (путь от ~/workspace/theocracy/work), '
                        'src/oracle103.py\n' + '\n'.join(rows) + '\n')
    print(len(rows), 'файлов →', MANIFEST)


if __name__ == '__main__':
    a = sys.argv[1:]
    if not a:
        sys.exit(__doc__)
    if a == ['all']:
        a = [*SCENES, 'manifest']
    for t in a:
        stop_check()
        manifest() if t == 'manifest' else scene(t)
