"""Прогон эталона: игра в chroot без экрана (Xvfb), сценарий ввода, кадры, корректный выход.
Вызывается из out/run, out/shot, out/input. Описание интерфейса — out/README.md.

Устройство прогона:
- всё под блокировкой эталона (common.Lock);
- chroot work/0-oracle/chroot, процессы — в своём пространстве pid (unshare -rpf, без sudo):
  убить «весь прогон» = убить init этого пространства, чужие процессы не задеваются;
- stdout/stderr игры — через псевдотерминал (иначе stdio буферизует журнал и строки приходят с опозданием);
- /dev/dsp — FIFO; мы держим его открытым на чтение+запись и вычитываем (без читателя игра встанет);
- ввод и кадры — свой клиент X11 (x11.py) через сокет Xvfb в chroot/tmp/.X11-unix/.
"""
import argparse, hashlib, json, os, pty, re, select, shlex, shutil, signal, socket, subprocess, sys, threading, time

sys.path.insert(0, os.path.dirname(os.path.realpath(__file__)))
import x11  # noqa: E402
from common import (CHROOT, GAMEDIR, OUT, RUNS, STOPFILE, WORK, Lock, chroot_procs, ensure_setup, log)  # noqa: E402

DISPLAY = 37
SESSION_SOCK = os.path.join(WORK, 'session.sock')
# состояние игры, которое сбрасывается перед прогоном и забирается в каталог прогона после
STATE_FILES = ['.gamesettings', 'gmon.out', 'mvos.log', 'servers.txt']
# .gamesettings с громкостью эффектов и фона 0 (снято с экрана Game Settings: ползунки Soundfx и Ambient в Low).
# Раньше клалось по умолчанию против падения микшера при выходе из провинции; падение вылечено «затвором микшера»
# в dspshim (см. журнал STAGE.md), теперь только по --mute.
MUTED_SETTINGS = bytes.fromhex('005000000000000000ffffffffffffffff00000000' + 'ff' * 56 + '01')


class ScenarioError(Exception):
    pass


class GameLog:
    """журнал игры: строки с временем от старта, ожидание строки по регулярке"""

    def __init__(self, fd, path, t0):
        self.fd, self.t0 = fd, t0
        self.lines = []          # (t, строка)
        self.cv = threading.Condition()
        self.closed = False
        self.raw = open(path, 'wb')
        self.tlog = open(path.replace('.log', '.tlog'), 'w', encoding='utf-8', errors='replace')
        self.th = threading.Thread(target=self._read, daemon=True)
        self.th.start()

    def _read(self):
        buf = b''
        while True:
            try:
                b = os.read(self.fd, 65536)
            except OSError:
                b = b''
            if not b:
                break
            b = b.replace(b'\r\n', b'\n')
            self.raw.write(b); self.raw.flush()
            buf += b
            *full, buf = buf.split(b'\n')
            t = time.time() - self.t0
            with self.cv:
                for ln in full:
                    s = ln.decode('utf-8', 'replace')
                    self.lines.append((t, s))
                    self.tlog.write(f'[{t:8.3f}] {s}\n')
                self.tlog.flush()
                self.cv.notify_all()
        with self.cv:
            if buf:
                self.lines.append((time.time() - self.t0, buf.decode('utf-8', 'replace')))
            self.closed = True
            self.cv.notify_all()
        self.raw.close(); self.tlog.close()

    def wait(self, rx, timeout, start=0):
        """ждать строку, подходящую под rx, начиная с номера start. → (номер, t, строка) или None"""
        r = re.compile(rx)
        end = time.time() + timeout
        i = start
        with self.cv:
            while True:
                while i < len(self.lines):
                    if r.search(self.lines[i][1]):
                        return i, self.lines[i][0], self.lines[i][1]
                    i += 1
                left = end - time.time()
                if left <= 0 or self.closed:
                    return None
                self.cv.wait(min(left, 0.5))


class Run:
    def __init__(self, a):
        self.a = a
        self.id = a.id or time.strftime('%Y%m%d-%H%M%S-') + str(os.getpid())
        self.dir = os.path.join(RUNS, self.id)
        if os.path.exists(self.dir):
            raise SystemExit(f'каталог прогона уже есть: {self.dir}')
        os.makedirs(self.dir)
        self.gb = os.path.join(CHROOT, GAMEDIR)
        self.proc = None
        self.d = None
        self.log_mark = 0       # с какой строки журнала ищет следующий wait_log
        self.ok = True
        self.checks = []        # результаты expect/wait_frame
        self.ev = open(os.path.join(self.dir, 'events.log'), 'w', encoding='utf-8')
        self.t0 = None

    # ------------------------------------------------------------ подготовка
    def event(self, msg):
        t = time.time() - self.t0 if self.t0 else 0.0
        self.ev.write(f'[{t:8.3f}] {msg}\n'); self.ev.flush()
        if self.a.verbose:
            log(f'{t:7.2f} {msg}')

    def kill_strays(self):
        """процессы с корнем в нашем chroot. Блокировка у нас, значит любой такой — осиротевший от упавшего прогона"""
        ps = chroot_procs()
        for p in ps:
            try:
                os.kill(p, signal.SIGKILL)
            except ProcessLookupError:
                pass
        if ps:
            log(f'убиты осиротевшие процессы прошлого прогона в chroot: {ps}')
        for f in (f'tmp/.X{DISPLAY}-lock', f'tmp/.X11-unix/X{DISPLAY}'):
            try:
                os.remove(os.path.join(CHROOT, f))
            except FileNotFoundError:
                pass

    def reset_state(self):
        for f in STATE_FILES:
            try:
                os.remove(os.path.join(self.gb, f))
            except FileNotFoundError:
                pass
        shutil.copy(os.path.join(CHROOT, '.pristine', 'servers.txt'), self.gb)
        try:
            os.remove(os.path.join(CHROOT, 'tmp', 'sound.log'))
        except FileNotFoundError:
            pass
        if self.a.mute:
            with open(os.path.join(self.gb, '.gamesettings'), 'wb') as f:
                f.write(MUTED_SETTINGS)
        save = os.path.join(self.gb, 'save')
        shutil.rmtree(save, ignore_errors=True)
        if self.a.saves:
            shutil.copytree(self.a.saves, save)
        else:
            os.makedirs(save)
        # ролики: прячем каталог (по умолчанию) — заставки не нужны и только тратят время
        mv, hid = os.path.join(CHROOT, 'mnt/cdrom/movie'), os.path.join(CHROOT, 'mnt/movie.hidden')
        if self.a.movies and os.path.isdir(hid) and not os.path.exists(mv):
            os.rename(hid, mv)
        if not self.a.movies and os.path.isdir(mv):
            os.rename(mv, hid)

    def collect(self):
        for f in STATE_FILES:
            p = os.path.join(self.gb, f)
            if os.path.exists(p):
                shutil.copy(p, self.dir)
        save = os.path.join(self.gb, 'save')
        if os.path.isdir(save) and os.listdir(save):
            shutil.copytree(save, os.path.join(self.dir, 'save'))
        if self.a.soundlog and os.path.exists(os.path.join(CHROOT, 'tmp', 'sound.log')):
            shutil.copy(os.path.join(CHROOT, 'tmp', 'sound.log'), self.dir)
        if self.a.cdlog and os.path.exists(os.path.join(CHROOT, 'tmp', 'cd.log')):
            shutil.copy(os.path.join(CHROOT, 'tmp', 'cd.log'), self.dir)
        x = os.path.join(CHROOT, 'tmp', 'xvfb.log')
        if os.path.exists(x):
            shutil.copy(x, self.dir)

    def dsp_drain(self):
        """/dev/dsp: держим открытым на чтение и запись (open игры не блокируется, EOF не бывает), вычитываем"""
        fd = os.open(os.path.join(CHROOT, 'dev/dsp'), os.O_RDWR | os.O_NONBLOCK)
        out = open(os.path.join(self.dir, 'audio.raw'), 'wb') if self.a.audio else None
        self.dsp_stop = False

        def loop():
            while not self.dsp_stop:
                r, _, _ = select.select([fd], [], [], 0.2)
                if r:
                    try:
                        b = os.read(fd, 65536)
                        if out:
                            out.write(b)
                    except BlockingIOError:
                        pass
            os.close(fd)
            if out:
                out.close()
        self.dsp_th = threading.Thread(target=loop, daemon=True)
        self.dsp_th.start()

    # ------------------------------------------------------------ запуск и остановка
    def start(self):
        self.kill_strays()
        self.reset_state()
        self.dsp_drain()
        game_env = ' '.join(f'{k}={v}' for k, v in self.a.env)
        if self.a.speed:
            game_env += f' THEO_SPEED={self.a.speed}'
        if self.a.soundlog:   # журнал звуков dspshim (этап 21): /tmp/sound.log в chroot → sound.log прогона
            game_env += ' THEO_SOUNDLOG=/tmp/sound.log'
        if self.a.cdlog:      # журнал CD dspshim (этап 22): /tmp/cd.log в chroot → cd.log прогона
            game_env += ' THEO_CDLOG=/tmp/cd.log'
        env = {'PATH': '/usr/bin:/bin', 'HOME': '/root', 'ORACLE_DISPLAY': str(DISPLAY),
               'ORACLE_GAME_ENV': game_env.strip(), 'TERM': 'dumb'}
        master, slave = pty.openpty()
        # без эха и без преобразования \n → \r\n (журнал как есть)
        import termios
        at = termios.tcgetattr(slave)
        at[1] &= ~termios.OPOST
        at[3] &= ~(termios.ECHO | termios.ICANON)
        termios.tcsetattr(slave, termios.TCSANOW, at)
        self.t0 = time.time()
        pre = []
        if self.a.strace:
            # все open/openat/creat/execve всех процессов прогона (снаружи, ptrace через unshare работает);
            # пути — как их видит игра в chroot
            pre = ['strace', '-ff', '-qq', '--seccomp-bpf', '-e', 'trace=open,openat,creat,execve', '-e', 'signal=none',
                   '-o', os.path.join(self.dir, 'strace', 'p')] + pre
            os.makedirs(os.path.join(self.dir, 'strace'))
        cmd = pre + ['unshare', '-rpf', '--kill-child', 'chroot', CHROOT, '/usr/bin/env', '-i'] + \
              [f'{k}={v}' for k, v in env.items()] + ['/bin/sh', '/usr/local/bin/oracle-start']
        self.proc = subprocess.Popen(cmd, stdin=subprocess.DEVNULL, stdout=slave, stderr=slave,
                                     start_new_session=True, close_fds=True)
        os.close(slave)
        self.glog = GameLog(master, os.path.join(self.dir, 'game.log'), self.t0)
        self.event(f'start id={self.id} pid={self.proc.pid} movies={int(self.a.movies)} speed={self.a.speed or 1}')
        if not self.glog.wait(r'^oracle: X ready', 15):
            raise ScenarioError('Xvfb не поднялся за 15 с')
        sock = os.path.join(CHROOT, f'tmp/.X11-unix/X{DISPLAY}')
        self.d = x11.Display(sock)
        self.event(f'X {self.d.width}x{self.d.height}x{self.d.depth}, XTEST opcode {self.d.xtest}')

    def ns_procs(self):
        """процессы нашего прогона: потомки unshare (pid на хосте)"""
        if not self.proc:
            return []
        kids = {}
        for p in os.listdir('/proc'):
            if p.isdigit():
                try:
                    st = open(f'/proc/{p}/stat').read()
                    ppid = int(st[st.rindex(')') + 2:].split()[1])
                    kids.setdefault(ppid, []).append(int(p))
                except (OSError, ValueError):
                    pass
        out, todo = [], [self.proc.pid]
        while todo:
            p = todo.pop()
            for c in kids.get(p, []):
                out.append(c); todo.append(c)
        return out

    def game_pid(self):
        """главный процесс игры (у LinuxThreads потоки — тоже процессы theocracy.real; главный — чей родитель не игра)"""
        ps = self.ns_procs()
        comm = {}
        for p in ps:
            try:
                comm[p] = open(f'/proc/{p}/comm').read().strip()
                st = open(f'/proc/{p}/stat').read()
                comm[p] = (comm[p], int(st[st.rindex(')') + 2:].split()[1]))
            except OSError:
                pass
        for p, (c, pp) in comm.items():
            if c.startswith('theocracy') and not (pp in comm and comm[pp][0].startswith('theocracy')):
                return p
        return None

    def game_alive(self):
        return self.game_pid() is not None

    def quit(self, timeout=15):
        """корректный выход: SIGTERM игре → (dspshim) exit(0) в начале следующего кадра → gmon.out.
        Нет выхода за 5 с (кадры не идут) — второй SIGTERM: exit(0) сразу. Потом гасим всё пространство"""
        g = self.game_pid()
        if g:
            r = None
            for n, to in ((1, 5), (2, max(timeout - 5, 1))):
                self.event(f'quit: SIGTERM #{n} {g}')
                try:
                    os.kill(g, signal.SIGTERM)
                except ProcessLookupError:
                    pass
                r = self.glog.wait(r'^oracle: game exit', to, self.log_mark)
                if r:
                    break
            self.event('quit: ' + (r[2] if r else f'игра не вышла за {timeout} с — убиваю'))
            self.graceful = bool(r) and r[2].strip() == 'oracle: game exit 0'
        else:
            self.graceful = False
            self.event('quit: игры уже нет')

    def stop(self):
        if self.proc and self.proc.poll() is None:
            # init пространства pid — ребёнок unshare; его SIGKILL убивает всё пространство
            for p in self.ns_procs():
                try:
                    os.kill(p, signal.SIGKILL)
                except ProcessLookupError:
                    pass
            try:
                self.proc.wait(10)
            except subprocess.TimeoutExpired:
                self.proc.kill(); self.proc.wait()
        if hasattr(self, 'glog'):
            self.glog.th.join(5)
        if hasattr(self, 'dsp_th'):
            self.dsp_stop = True
            self.dsp_th.join(5)
        left = chroot_procs()
        if left:
            log(f'после прогона остались процессы в chroot: {left} — убиваю')
            for p in left:
                try:
                    os.kill(p, signal.SIGKILL)
                except ProcessLookupError:
                    pass

    # ------------------------------------------------------------ сценарий
    def shot(self, name):
        path = os.path.join(self.dir, name if name.endswith('.png') else name + '.png')
        self.d.png(path)
        self.event(f'shot {os.path.basename(path)}')
        return path

    def compare(self, ref, maxdiff, tol=24):
        """→ (доля отличающихся пикселей, кадр RGB). Эталон: PNG (допуск tol по каналу) или,
        если PNG нет, хеш пикселей из out/refs.sha256 (только точное совпадение).
        У эталона может быть область (x0,y0,x1,y1 в out/refs.sha256): тогда и хеш, и сравнение — только по ней."""
        _, _, cur = self.d.image565()
        b = x11.rgb565_to_rgb(cur)
        png, h, reg = resolve_ref(ref)
        cb = crop(b, self.d.width, reg)
        if h and hashlib.sha256(cb).hexdigest() == h:
            return 0.0, b
        if png:
            w, _, pb = x11.read_png(png)
            return x11.diff(crop(pb, w, reg), cb, tol), b
        return 1.0, b

    def exec_line(self, line):
        """одна команда сценария; → текст ответа"""
        args = shlex.split(line, comments=True)
        if not args:
            return ''
        c, a = args[0], args[1:]
        if os.path.exists(STOPFILE) and c != 'quit':
            raise ScenarioError('стоп-файл sprints/STOP — прерываю сценарий')
        self.event(line.strip())
        if c in ('sleep', 'wait'):
            time.sleep(float(a[0]))
        elif c == 'wait_log':
            to = float(a[1]) if len(a) > 1 else 60
            r = self.glog.wait(a[0], to, self.log_mark)
            if not r:
                raise ScenarioError(f'wait_log {a[0]!r}: нет строки за {to} с')
            self.log_mark = r[0] + 1
            self.event(f'  → [{r[1]:.3f}] {r[2]}')
            return f'{r[1]:.3f} {r[2]}'
        elif c == 'shot':
            return self.shot(a[0])
        elif c == 'move':
            self.d.move(int(a[0]), int(a[1]))
        elif c == 'click':
            self.d.click(int(a[0]), int(a[1]), int(a[2]) if len(a) > 2 else 1)
        elif c == 'rclick':
            self.d.click(int(a[0]), int(a[1]), 3)
        elif c in ('down', 'up'):
            self.d.button(int(a[0]) if a else 1, c == 'down')
        elif c == 'key':
            for k in a:
                self.d.key(k)
        elif c in ('keydown', 'keyup'):
            self.d.key_event(a[0], c == 'keydown')
        elif c == 'type':
            self.d.type(' '.join(a))
        elif c in ('expect_frame', 'wait_frame'):
            # expect_frame <эталон> [доля%=1] ; wait_frame <эталон> [таймаут=30] [доля%=1]
            ref = a[0]
            if c == 'expect_frame':
                to, md = 0, float(a[1]) if len(a) > 1 else 1.0
            else:
                to, md = float(a[1]) if len(a) > 1 else 30, float(a[2]) if len(a) > 2 else 1.0
            end = time.time() + to
            while True:
                d, rgb = self.compare(ref, md)
                if d * 100 <= md or time.time() >= end:
                    break
                time.sleep(0.5)
            good = d * 100 <= md
            name = f'{c}-{len(self.checks)}-{os.path.splitext(os.path.basename(ref))[0]}.png'
            x11.write_png(os.path.join(self.dir, name), self.d.width, self.d.height, rgb)
            self.checks.append({'cmd': line.strip(), 'ref': ref, 'diff_pct': round(d * 100, 3),
                                'max_pct': md, 'ok': good, 'frame': name,
                                't': round(time.time() - self.t0, 3)})
            self.event(f'  → отличается {d * 100:.3f}% пикселей (порог {md}%): {"OK" if good else "FAIL"}')
            if not good:
                raise ScenarioError(f'{c} {ref}: отличается {d * 100:.2f}% > {md}%')
            return f'{d * 100:.3f}%'
        elif c == 'mark':
            return ' '.join(a)
        elif c == 'alive':
            if not self.game_alive():
                raise ScenarioError('игра не запущена')
        elif c == 'console':
            # открыть консоль разработчика: SIGURG игре → dspshim в начале кадра зовёт cVOConsole::Edit (out/console.md)
            g = self.game_pid()
            if not g:
                raise ScenarioError('игра не запущена')
            os.kill(g, signal.SIGURG)
        elif c == 'quit':
            self.quit()
        else:
            raise ScenarioError(f'неизвестная команда: {c}')
        return ''

    def scenario(self, path):
        for n, line in enumerate(open(path, encoding='utf-8'), 1):
            if line.strip() == 'quit':
                break    # выход делает main всегда
            try:
                self.exec_line(line)
            except ScenarioError as e:
                raise ScenarioError(f'{os.path.basename(path)}:{n}: {e}')

    def session(self, idle):
        """живой сеанс: команды по сокету work/0-oracle/session.sock (клиенты — out/input --live, out/shot --live)"""
        try:
            os.remove(SESSION_SOCK)
        except FileNotFoundError:
            pass
        srv = socket.socket(socket.AF_UNIX, socket.SOCK_STREAM)
        srv.bind(SESSION_SOCK); srv.listen(4); srv.settimeout(1)
        with open(os.path.join(WORK, 'session.info'), 'w') as f:
            f.write(f'{self.id} {self.dir}\n')
        log(f'сеанс открыт: {SESSION_SOCK} (простой до выхода {idle:.0f} с)')
        print(f'SESSION {self.dir}', flush=True)
        last = time.time()
        try:
            while True:
                if time.time() - last > idle:
                    self.event('session: простой — выхожу'); break
                if not self.game_alive():
                    self.event('session: игра завершилась'); break
                if os.path.exists(STOPFILE):
                    self.event('session: стоп-файл'); break
                try:
                    conn, _ = srv.accept()
                except socket.timeout:
                    continue
                last = time.time()
                with conn:
                    conn.settimeout(600)
                    data = b''
                    while not data.endswith(b'\n'):
                        c = conn.recv(65536)
                        if not c:
                            break
                        data += c
                    stop = False
                    for line in data.decode('utf-8').splitlines():
                        if line.strip() == 'quit':
                            stop = True; conn.sendall(b'ok quit\n'); break
                        try:
                            r = self.exec_line(line)
                            conn.sendall(f'ok {r}\n'.encode())
                        except (ScenarioError, ValueError, x11.XError, OSError, IndexError) as e:
                            conn.sendall(f'err {e}\n'.encode())
                    if stop:
                        break
        finally:
            srv.close()
            for f in (SESSION_SOCK, os.path.join(WORK, 'session.info')):
                try:
                    os.remove(f)
                except FileNotFoundError:
                    pass


def crop(rgb, w, reg):
    """пиксели RGB888 области reg=(x0,y0,x1,y1) (x1,y1 не включая); reg=None — весь кадр"""
    if not reg:
        return bytes(rgb)
    x0, y0, x1, y1 = reg
    return b''.join(bytes(rgb[(y * w + x0) * 3:(y * w + x1) * 3]) for y in range(y0, y1))


def resolve_ref(ref):
    """эталонный кадр → (путь к PNG или None, sha256 пикселей или None, область или None).
    Путь к PNG как есть; иначе имя из out/refs.sha256 (+ PNG в work/0-oracle/ref/<имя>.png, если есть)."""
    if os.path.exists(ref) and ref.endswith('.png'):
        return os.path.realpath(ref), None, None
    name = os.path.basename(ref)[:-4] if ref.endswith('.png') else ref
    refs = load_refs()
    p = os.path.join(WORK, 'ref', name + '.png')
    png = p if os.path.exists(p) else None
    if name not in refs and not png:
        raise ScenarioError(f'нет эталонного кадра {ref}: ни файла, ни имени в out/refs.sha256')
    h, reg = refs.get(name, (None, None))
    return png, h, reg


def load_refs():
    """out/refs.sha256: «<sha256 пикселей RGB888> <имя> [x0,y0,x1,y1]» — кадры в git не кладём, только хеши.
    С областью хеш считается только по пикселям области (остальной кадр анимирован/не важен)."""
    r = {}
    p = os.path.join(OUT, 'refs.sha256')
    if os.path.exists(p):
        for line in open(p, encoding='utf-8'):
            if line.strip() and not line.startswith('#'):
                f = line.split()
                r[f[1]] = (f[0], tuple(int(v) for v in f[2].split(',')) if len(f) > 2 else None)
    return r


def scenario_path(s):
    if os.path.exists(s):
        return s
    p = os.path.join(OUT, 'scenarios', s if s.endswith('.txt') else s + '.txt')
    if os.path.exists(p):
        return p
    raise SystemExit(f'нет сценария {s}')


def main():
    ap = argparse.ArgumentParser(description='прогон эталона (см. out/README.md)')
    ap.add_argument('scenario', nargs='*', help='файлы сценариев (или имена из out/scenarios/), по порядку')
    ap.add_argument('-c', '--cmd', action='append', default=[], help='строка сценария (можно несколько, после файлов)')
    ap.add_argument('--id', help='имя каталога прогона в work/0-oracle/runs/')
    ap.add_argument('--movies', action='store_true', help='с роликами (по умолчанию спрятаны)')
    ap.add_argument('--saves', help='каталог с сохранениями: копируется в save/ игры перед стартом')
    ap.add_argument('--speed', help='THEO_SPEED: делитель такта игры (1 — родной)')
    ap.add_argument('--env', action='append', default=[], type=lambda s: s.split('=', 1),
                    help='доп. переменная для игры K=V')
    ap.add_argument('--audio', action='store_true', help='писать звук /dev/dsp в audio.raw (22050/стерео/s16le)')
    ap.add_argument('--strace', action='store_true', help='strace open/openat/creat/execve: по файлу на процесс strace/p.<pid> в каталоге прогона')
    ap.add_argument('--soundlog', action='store_true',
                    help='журнал звуков dspshim (запуск/остановка сэмплов) в sound.log прогона, см. out/README.md')
    ap.add_argument('--cdlog', action='store_true',
                    help='журнал CD dspshim (ioctl привода, режим cCDPlayer) в cd.log прогона, см. stages/22-music/out/oracle-cdlog.md')
    ap.add_argument('--mute', action='store_true', help='громкость эффектов и фона 0 (.gamesettings перед стартом)')
    ap.add_argument('--session', action='store_true', help='после сценария не выходить: ждать команды по сокету')
    ap.add_argument('--idle', type=float, default=600, help='сеанс: выйти после стольких секунд без команд')
    ap.add_argument('--timeout', type=float, default=600, help='предел на весь прогон, с')
    ap.add_argument('-v', '--verbose', action='store_true')
    a = ap.parse_args()
    scen = [scenario_path(s) for s in a.scenario]
    if os.path.exists(STOPFILE):
        raise SystemExit('стоп-файл sprints/STOP: новые прогоны не запускаю')

    t_call = time.time()
    with Lock('run ' + ' '.join(sys.argv[1:])):
        t_lock = time.time()
        ensure_setup()
        r = Run(a)
        r.t_lock = t_lock
        err = None

        def on_alarm(*_):
            raise ScenarioError(f'прогон не уложился в --timeout {a.timeout:.0f} с')
        signal.signal(signal.SIGALRM, on_alarm)
        signal.alarm(int(a.timeout))
        try:
            r.start()
            for s in scen:
                r.scenario(s)
            for c in a.cmd:
                if c.strip() != 'quit':
                    r.exec_line(c)
            if a.session:
                signal.alarm(0)
                r.session(a.idle)
            signal.alarm(0)
            r.quit()
        except (ScenarioError, x11.XError, OSError, ValueError) as e:
            err = str(e)
            signal.alarm(0)
            r.event(f'ОШИБКА: {e}')
            try:
                if r.d:
                    r.shot('error')
            except Exception:
                pass
            try:
                r.quit(5)
            except Exception:
                pass
        except KeyboardInterrupt:
            err = 'прервано'
        finally:
            signal.alarm(0)
            r.stop()
            r.collect()
        res = {'id': r.id, 'dir': r.dir, 'wall_start': r.t0, 'wall_end': time.time(),
               'lock_wait': round(r.t_lock - t_call, 2), 'ok': err is None and all(c['ok'] for c in r.checks), 'error': err,
               'graceful_exit': getattr(r, 'graceful', False), 'seconds': round(time.time() - r.t0, 2) if r.t0 else 0,
               'checks': r.checks, 'scenarios': scen, 'cmds': a.cmd}
        json.dump(res, open(os.path.join(r.dir, 'result.json'), 'w'), ensure_ascii=False, indent=1)
        r.event(f'конец: {"OK" if res["ok"] else "FAIL"} за {res["seconds"]} с')
    if err:
        log('ОШИБКА: ' + err)
    print(r.dir)
    sys.exit(0 if res['ok'] else 1)


if __name__ == '__main__':
    main()
