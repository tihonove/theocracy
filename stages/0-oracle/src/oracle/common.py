"""Пути этапа 0 и блокировка эталона (один запуск за раз)."""
import fcntl, os, subprocess, sys, time

HERE = os.path.dirname(os.path.realpath(__file__))
SRC = os.path.dirname(HERE)
STAGE = os.path.dirname(SRC)
OUT = os.path.join(STAGE, 'out')


def _root():
    r = os.environ.get('THEO_ROOT')
    if not r:
        g = subprocess.run(['git', '-C', STAGE, 'rev-parse', '--path-format=absolute', '--git-common-dir'],
                           capture_output=True, text=True).stdout.strip()
        r = os.path.dirname(g) if g else os.path.expanduser('~/workspace/theocracy')
    return r


ROOT = _root()
WORK = os.path.join(ROOT, 'work', '0-oracle')
CHROOT = os.path.join(WORK, 'chroot')
RUNS = os.path.join(WORK, 'runs')
LOCKFILE = os.path.join(WORK, 'oracle.lock')
STOPFILE = os.path.join(ROOT, 'sprints', 'STOP')
GAMEDIR = 'usr/games/theocracy_base'
LOCK_ENV = 'ORACLE_LOCK_HELD'   # = путь блокировки: её уже держит предок, второй раз не берём


def log(*a):
    print(time.strftime('[%H:%M:%S]'), *a, file=sys.stderr, flush=True)


class Lock:
    """flock на work/0-oracle/oracle.lock. Вложенные вызовы (через переменную окружения) не блокируют.
    Дескриптор с O_CLOEXEC: процессы игры блокировку не наследуют."""

    def __init__(self, what, timeout=None):
        self.what, self.fd = what, None
        self.timeout = float(os.environ.get('ORACLE_LOCK_TIMEOUT', 3600) if timeout is None else timeout)

    def __enter__(self):
        if os.environ.get(LOCK_ENV) == LOCKFILE:
            return self
        os.makedirs(WORK, exist_ok=True)
        self.fd = os.open(LOCKFILE, os.O_RDWR | os.O_CREAT | os.O_CLOEXEC, 0o666)
        t0, said = time.time(), False
        while True:
            try:
                fcntl.flock(self.fd, fcntl.LOCK_EX | fcntl.LOCK_NB)
                break
            except BlockingIOError:
                if not said:
                    log(f'эталон занят ({owner() or "?"}), жду блокировку…')
                    said = True
                if time.time() - t0 > self.timeout:
                    os.close(self.fd)
                    raise SystemExit(f'не дождался блокировки эталона за {self.timeout:.0f} с')
                time.sleep(0.5)
        if said:
            log(f'блокировка получена через {time.time() - t0:.1f} с')
        os.ftruncate(self.fd, 0)
        os.write(self.fd, f'pid={os.getpid()} {time.strftime("%F %T")} {self.what}\n'.encode())
        os.environ[LOCK_ENV] = LOCKFILE
        return self

    def __exit__(self, *a):
        if self.fd is not None:
            os.environ.pop(LOCK_ENV, None)
            os.ftruncate(self.fd, 0)
            fcntl.flock(self.fd, fcntl.LOCK_UN)
            os.close(self.fd)
            self.fd = None


def owner():
    try:
        return open(LOCKFILE).read().strip()
    except OSError:
        return ''


def held():
    """держит ли кто-то блокировку сейчас"""
    if not os.path.exists(LOCKFILE):
        return False
    fd = os.open(LOCKFILE, os.O_RDONLY | os.O_CLOEXEC)
    try:
        fcntl.flock(fd, fcntl.LOCK_EX | fcntl.LOCK_NB)
        fcntl.flock(fd, fcntl.LOCK_UN)
        return False
    except BlockingIOError:
        return True
    finally:
        os.close(fd)


def chroot_procs(chroot=CHROOT):
    """pid процессов, у которых корень — этот chroot (на хосте, без sudo: процессы наши)"""
    r = []
    for p in os.listdir('/proc'):
        if p.isdigit():
            try:
                if os.readlink(f'/proc/{p}/root') == chroot:
                    r.append(int(p))
            except OSError:
                pass
    return r


def ensure_setup():
    """пересобрать chroot, если его нет или входы поменялись (под блокировкой)"""
    sh = os.path.join(SRC, 'env', 'setup.sh')
    if subprocess.run([sh, '--check']).returncode != 0:
        log('chroot нет или устарел — собираю (src/env/setup.sh)')
        subprocess.run([sh], check=True)
