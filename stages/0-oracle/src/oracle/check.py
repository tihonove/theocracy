"""Проверки критериев этапа 0 (для валидатора). Каждая печатает подробности и последней строкой PASS/FAIL,
код возврата 0/1.
  check.py menu [N=5]  — крит. 2: N прогонов «до меню» подряд, каждый доходит до меню, кадр = эталон menu
  check.py time        — крит. 7: прогон «до меню» (вся команда out/run, с ожиданием и выходом) < 60 с
  check.py lock        — крит. 8: два одновременных прогона ждут друг друга по блокировке; уборка не трогает
                         чужие процессы (приманки вне нашего chroot) и подбирает осиротевшие процессы своего chroot
"""
import json, os, shutil, signal, subprocess, sys, time

sys.path.insert(0, os.path.dirname(os.path.realpath(__file__)))
from common import CHROOT, OUT, WORK, chroot_procs  # noqa: E402

RUN = os.path.join(OUT, 'run')


def run(*args, bg=False):
    cmd = [RUN, *args]
    if bg:
        return subprocess.Popen(cmd, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, text=True)
    p = subprocess.run(cmd, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, text=True)
    return p.returncode, p.stdout.strip().splitlines()[-1] if p.stdout.strip() else ''


def result(d):
    try:
        return json.load(open(os.path.join(d, 'result.json')))
    except (OSError, ValueError):
        return {}


def verdict(ok):
    print('PASS' if ok else 'FAIL')
    sys.exit(0 if ok else 1)


def check_menu(n):
    ok = True
    for i in range(1, n + 1):
        t = time.time()
        rc, d = run('menu', '--id', f'check-menu-{time.strftime("%H%M%S")}-{i}')
        r = result(d)
        c = (r.get('checks') or [{}])[0]
        good = rc == 0 and r.get('ok') and c.get('ok') and r.get('graceful_exit')
        ok &= bool(good)
        print(f'{"OK  " if good else "FAIL"} прогон {i}/{n}: код {rc}, меню на {c.get("t", "-")} с, '
              f'кадр отличается от эталона на {c.get("diff_pct", "-")}% (порог {c.get("max_pct", "-")}%), '
              f'выход {"корректный" if r.get("graceful_exit") else "НЕ корректный"}, всего {time.time() - t:.1f} с; {d}')
        if not good and r.get('error'):
            print('      ошибка:', r['error'])
    verdict(ok)


def check_time():
    t = time.time()
    rc, d = run('menu', '--id', f'check-time-{time.strftime("%H%M%S")}')
    dt = time.time() - t
    r = result(d)
    c = (r.get('checks') or [{}])[0]
    print(f'out/run menu: код {rc}, команда целиком {dt:.1f} с, от старта игры до кадра меню {c.get("t", "-")} с; {d}')
    verdict(rc == 0 and r.get('ok') and dt < 60)


def decoys():
    """приманки: (1) процесс с именем theocracy.real на хосте, (2) процесс в другом chroot (своё пространство pid)"""
    base = os.path.join(WORK, 'decoy')
    shutil.rmtree(base, ignore_errors=True)
    os.makedirs(base)
    # имя процесса (comm) — theocracy.real, как у игры
    p1 = subprocess.Popen([sys.executable, '-c', 'import ctypes, time; '
                           'ctypes.CDLL(None).prctl(15, b"theocracy.real", 0, 0, 0); time.sleep(300)'],
                          start_new_session=True)
    root = os.path.join(base, 'root')
    for d in ('bin', 'lib'):
        shutil.copytree(os.path.join(CHROOT, d), os.path.join(root, d), symlinks=True)
    p2 = subprocess.Popen(['unshare', '-rpf', 'chroot', root, '/bin/sleep', '300'], start_new_session=True)
    time.sleep(0.5)
    return [p1, p2], base


def alive(p):
    return p.poll() is None


def check_lock():
    ok = True
    ps, base = decoys()
    print(f'приманки: pid {ps[0].pid} (theocracy.real на хосте), pid {ps[1].pid} (другой chroot)')
    # A держит эталон ~8 с; B стартует одновременно и должен ждать
    tag = time.strftime('%H%M%S')
    a = run('menu', '-c', 'sleep 8', '-c', 'alive', '-c', 'shot a-end', '--id', f'check-lock-{tag}-A', bg=True)
    time.sleep(1.0)
    b = run('menu', '--id', f'check-lock-{tag}-B', bg=True)
    oa, ob = a.communicate(120)[0].strip().splitlines(), b.communicate(120)[0].strip().splitlines()
    ra, rb = result(oa[-1] if oa else ''), result(ob[-1] if ob else '')
    good = a.returncode == 0 and ra.get('ok') and ra.get('graceful_exit')
    ok &= bool(good)
    print(f'{"OK  " if good else "FAIL"} A: код {a.returncode}, ok={ra.get("ok")}, игра A дожила до своего выхода '
          f'(alive + кадр в конце + корректный выход: {ra.get("graceful_exit")})')
    good = b.returncode == 0 and rb.get('ok')
    ok &= bool(good)
    print(f'{"OK  " if good else "FAIL"} B: код {b.returncode}, ok={rb.get("ok")}, ждал блокировку {rb.get("lock_wait")} с')
    if ra and rb:
        overlap = ra['wall_start'] < rb['wall_end'] and rb['wall_start'] < ra['wall_end']
        good = not overlap and rb.get('lock_wait', 0) > 1
        ok &= good
        print(f'{"OK  " if good else "FAIL"} прогоны не пересекаются: A {ra["wall_start"] % 1000:.1f}–{ra["wall_end"] % 1000:.1f}, '
              f'B {rb["wall_start"] % 1000:.1f}–{rb["wall_end"] % 1000:.1f}')
    else:
        ok = False
    # осиротевший прогон: убиваем run.py по SIGKILL посреди сценария — игра остаётся; следующий прогон её подбирает
    c = run('menu', '-c', 'sleep 60', '--id', f'check-lock-{tag}-C', bg=True)
    t = time.time()
    while time.time() - t < 30 and not any(open(f'/proc/{p}/comm').read().startswith('theocracy') for p in chroot_procs()
                                           if os.path.exists(f'/proc/{p}/comm')):
        time.sleep(0.2)
    time.sleep(1)
    # run.py — python; его дети (unshare и игра) в своей сессии и переживут его
    os.kill(c.pid, signal.SIGKILL); c.wait()
    orphans = chroot_procs()
    print(f'     C убит по SIGKILL, в chroot остались его процессы: {orphans}')
    rc, d = run('menu', '--id', f'check-lock-{tag}-D')
    rd = result(d)
    still = [p for p in orphans if os.path.exists(f'/proc/{p}')]
    good = rc == 0 and rd.get('ok') and bool(orphans) and not still
    ok &= good
    print(f'{"OK  " if good else "FAIL"} D: код {rc}, ok={rd.get("ok")}, осиротевшие процессы C убраны: {not still}')
    good = all(alive(p) for p in ps)
    ok &= good
    print(f'{"OK  " if good else "FAIL"} приманки живы после всех прогонов: {[alive(p) for p in ps]}')
    for p in ps:
        p.kill(); p.wait()
    shutil.rmtree(base, ignore_errors=True)
    left = chroot_procs()
    good = not left
    ok &= good
    print(f'{"OK  " if good else "FAIL"} после проверки в chroot эталона нет процессов: {left}')
    verdict(ok)


if __name__ == '__main__':
    a = sys.argv[1:]
    if a[:1] == ['menu']:
        check_menu(int(a[1]) if len(a) > 1 else 5)
    elif a == ['time']:
        check_time()
    elif a == ['lock']:
        check_lock()
    else:
        sys.exit(__doc__)
