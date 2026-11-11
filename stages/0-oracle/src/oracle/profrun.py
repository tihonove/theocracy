"""Какие файлы открывает игра в Prophecy (strace) и профиль gprof партии.

  out/profile make        — прогон партии (сценарий PLAY, --strace), запись out/prophecy-files.txt,
                           out/gmon/scenario.txt, out/gmon/manifest.sha256 (+ human.txt, если есть профиль человека)
  out/profile human       — только профиль человека: work/0-oracle/human/gmon.out → out/gmon/human.txt
  out/profile files <каталог strace/ прогона> — список файлов (stdout)

Список файлов: только процессы игры (theocracy.real и его потоки/дети без exec — см. files_from_strace),
только успешные open/openat/creat; путь нормализуется: относительный (от каталога игры) — как есть после normpath,
абсолютный внутри каталога игры — относительным, остальные — абсолютными путями chroot. Отсортирован, без повторов.
"""
import os, re, shutil, subprocess, sys, hashlib

sys.path.insert(0, os.path.dirname(os.path.realpath(__file__)))
from common import CHROOT, GAMEDIR, OUT, SRC, WORK  # noqa: E402

RUN = os.path.join(OUT, 'run')
PLAY = ['menu', 'prophecy', 'province', 'march', 'work', 'grow', 'realm', 'save', 'play']
GAME_ABS = '/' + GAMEDIR + '/'
GMON = os.path.join(SRC, 'gmon', 'gmon.py')
BINARY = os.path.join(CHROOT, GAMEDIR, 'theocracy.real')

LINE = re.compile(r'^(\w+)\((.*)\) += (-?\d+)')


def files_from_strace(path):
    """path — каталог strace/ прогона (по файлу p.<pid> на процесс, strace -ff).
    Процессы игры: те, чей последний успешный execve — theocracy.real, и те, что execve не делали вовсе
    (потоки LinuxThreads и дочерний проигрыватель CD из dspshim — fork без exec). Все прочие процессы прогона
    (sh, Xvfb, xmodmap, rm, sleep, unshare/chroot/env) делают execve своей программы и отбрасываются."""
    out = set()
    for fn in sorted(os.listdir(path)):
        last_exec, opens = None, []
        for ln in open(os.path.join(path, fn), encoding='utf-8', errors='replace'):
            m = LINE.match(ln)
            if not m:
                continue
            call, args, ret = m[1], m[2], int(m[3])
            if call == 'execve' and ret == 0:
                last_exec = args.split(',')[0]
            elif call in ('open', 'openat', 'creat') and ret >= 0:
                q = re.search(r'"((?:[^"\\]|\\.)*)"', args)
                if q:
                    opens.append(q[1])
        if last_exec is not None and 'theocracy.real' not in last_exec:
            continue
        for p in opens:
            if p.startswith(GAME_ABS):
                p = p[len(GAME_ABS):]
            out.add(os.path.normpath(p))
    return sorted(out)


def play_run(tag):
    """прогон партии со strace → (код, каталог прогона)"""
    p = subprocess.run([RUN, *PLAY, '--strace', '--id', tag], stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, text=True)
    lines = p.stdout.strip().splitlines()
    return p.returncode, (lines[-1] if lines else '')


def gmon_report(gmon, out, title):
    r = subprocess.run([sys.executable, '-I', GMON, 'report', gmon, BINARY, out, title],
                       stdout=subprocess.PIPE, text=True)
    return r.returncode == 0, r.stdout.strip()


def sha(p):
    return hashlib.sha256(open(p, 'rb').read()).hexdigest()


def human():
    os.makedirs(os.path.join(OUT, 'gmon'), exist_ok=True)
    h, out = os.path.join(WORK, 'human', 'gmon.out'), os.path.join(OUT, 'gmon', 'human.txt')
    if os.path.exists(h):
        ok, msg = gmon_report(h, out, '— длинная партия человека (work/0-oracle/human/gmon.out)')
        print(msg)
    else:
        with open(out, 'w', encoding='utf-8') as f:
            f.write('# Профиль длинной партии человека: НЕТ (work/0-oracle/human/gmon.out отсутствует).\n'
                    '# Появится файл — `out/profile human` (или `out/profile make`) построит отчёт тем же разбором,\n'
                    '# что и out/gmon/scenario.txt.\n')
        print(f'{out}: профиля человека нет')


def make():
    tag = 'profile-' + __import__('time').strftime('%Y%m%d-%H%M%S')
    rc, d = play_run(tag)
    if rc != 0:
        sys.exit(f'прогон партии не прошёл (код {rc}): {d}')
    files = files_from_strace(os.path.join(d, 'strace'))
    with open(os.path.join(OUT, 'prophecy-files.txt'), 'w', encoding='utf-8') as f:
        f.write('\n'.join(files) + '\n')
    print(f'out/prophecy-files.txt: {len(files)} путей (прогон {d})')
    gdir = os.path.join(WORK, 'gmon')
    os.makedirs(gdir, exist_ok=True)
    g = os.path.join(gdir, 'scenario.gmon.out')
    shutil.copy(os.path.join(d, 'gmon.out'), g)
    os.makedirs(os.path.join(OUT, 'gmon'), exist_ok=True)
    ok, msg = gmon_report(g, os.path.join(OUT, 'gmon', 'scenario.txt'),
                          '— сценарий партии Prophecy: out/run ' + ' '.join(PLAY))
    print(msg)
    with open(os.path.join(OUT, 'gmon', 'manifest.sha256'), 'w', encoding='utf-8') as f:
        f.write('# gmon.out не в git; лежат в work/0-oracle/gmon/. Получены: out/profile make '
                f'(out/run {" ".join(PLAY)} --strace)\n')
        f.write(f'{sha(g)}  work/0-oracle/gmon/scenario.gmon.out\n')
    human()


if __name__ == '__main__':
    a = sys.argv[1:]
    if a == ['make']:
        make()
    elif a == ['human']:
        human()
    elif a[:1] == ['files'] and len(a) == 2:  # каталог strace/ прогона
        print('\n'.join(files_from_strace(a[1])))
    else:
        sys.exit(__doc__)
