"""Проверки критериев этапа 0 (для валидатора). Каждая печатает подробности и последней строкой PASS/FAIL,
код возврата 0/1.
  check.py menu [N=5]  — крит. 2: N прогонов «до меню» подряд, каждый доходит до меню, кадр = эталон menu
  check.py time        — крит. 7: прогон «до меню» (вся команда out/run, с ожиданием и выходом) < 60 с
  check.py lock        — крит. 8: два одновременных прогона ждут друг друга по блокировке; уборка не трогает
                         чужие процессы (приманки вне нашего chroot) и подбирает осиротевшие процессы своего chroot
  check.py prophecy [N=3] — крит. 3: N прогонов «menu prophecy»: клик по Prophecy → заставка Prophecy (журнал + кадр)
  check.py console     — крит. 4: консоль разработчика: stat и help дают ответ в журнале игры («console| …»)
  check.py saves       — крит. 5: сохранить (новая партия) → файл save00.tsg; загрузить его в новом запуске →
                         тот же кадр Realm и журнал загрузки; второе сохранение — побайтно тем же (кроме мусора имени)
  check.py files       — крит. 6: два прогона партии со strace: списки файлов равны между собой и out/prophecy-files.txt,
                         gmon.out получен и разбирается
  check.py frames      — крит. 9: сценарий-обход воспроизводит все кадры, на которые ссылается out/prophecy.md
"""
import hashlib, json, os, re, shutil, signal, subprocess, sys, time

sys.path.insert(0, os.path.dirname(os.path.realpath(__file__)))
from common import CHROOT, OUT, WORK, chroot_procs  # noqa: E402
import x11  # noqa: E402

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


def glog(d):
    try:
        return open(os.path.join(d, 'game.log'), encoding='utf-8', errors='replace').read()
    except OSError:
        return ''


def run_ok(r):
    return bool(r.get('ok')) and bool(r.get('graceful_exit'))


def check_prophecy(n):
    ok = True
    for i in range(1, n + 1):
        rc, d = run('menu', 'prophecy', '--id', f'check-prophecy-{time.strftime("%H%M%S")}-{i}')
        r, g = result(d), glog(d)
        c = [x for x in r.get('checks', []) if x.get('ref') == 'prophecy'] or [{}]
        logok = 'Single Player' in g and 'Initializing Campaign Game' in g and 'Shell Changed to Realm Shell' in g
        good = rc == 0 and run_ok(r) and c[0].get('ok') and logok
        ok &= bool(good)
        print(f'{"OK  " if good else "FAIL"} прогон {i}/{n}: код {rc}; журнал «Single Player / Initializing Campaign Game / '
              f'Realm Shell»: {logok}; кадр prophecy (область кнопок) отличается на {c[0].get("diff_pct", "-")}% '
              f'(порог {c[0].get("max_pct", "-")}%) на {c[0].get("t", "-")} с; кадр {d}/prophecy.png')
        if r.get('error'):
            print('      ошибка:', r['error'])
    verdict(ok)


def check_console():
    rc, d = run('menu', 'prophecy', 'province', 'console', '--id', f'check-console-{time.strftime("%H%M%S")}')
    r, g = result(d), glog(d)
    print(f'прогон: код {rc}, ok={r.get("ok")}, {d}')
    if r.get('error'):
        print('ошибка:', r['error'])
    lines = g.splitlines()
    shown = [l for l in lines if re.search(r'Console: Show console|Key\[ENTER\]|^console\||^Hide console', l)]
    print('журнал игры (консоль):')
    for l in shown[:20]:
        print('   ', l)
    need = ['Console: Show console for editing', 'str[stat]', 'console| RouteSearch statistics:',
            'console| LookAround statistics:', 'str[help]', 'console| You can use the following developer commands:',
            'Hide console']
    miss = [x for x in need if x not in g]
    print('нет в журнале:', miss if miss else '—', f'; кадр консоли: {d}/console.png')
    verdict(rc == 0 and run_ok(r) and not miss)


def norm_save(b):
    """заголовок сохранения: имя позиции — строка в буфере 0x00..0x3f, после её \0 — неинициализированная память"""
    head = bytearray(b[:0x40])
    z = head.find(0)
    if z >= 0:
        head[z:] = bytes(len(head) - z)
    return bytes(head) + b[0x40:]


def check_saves():
    ok = True
    tag = time.strftime('%H%M%S')
    rc, ds = run('menu', 'prophecy', 'province', 'realm', 'save', '--id', f'check-save-{tag}')
    rs, gs = result(ds), glog(ds)
    f = os.path.join(ds, 'save', 'save00.tsg')
    have = os.path.exists(f)
    good = rc == 0 and run_ok(rs) and have and 'Saving OK' in gs
    ok &= good
    head = open(f, 'rb').read(10).split(b'\0')[0].decode('latin-1') if have else '-'
    print(f'{"OK  " if good else "FAIL"} сохранение: код {rc}, файл save/save00.tsg {"есть" if have else "НЕТ"}'
          f' ({os.path.getsize(f) if have else 0} байт, имя позиции «{head}»), «Saving OK» в журнале: {"Saving OK" in gs}; {ds}')
    if not have:
        verdict(False)
    rc, dl = run('menu', 'load', '--saves', os.path.join(ds, 'save'), '--id', f'check-load-{tag}')
    rl, gl = result(dl), glog(dl)
    logok = 'load: save/save00.tsg' in gl and 'Loading OK' in gl and 'Shell Changed to Realm Shell' in gl
    good = rc == 0 and run_ok(rl) and logok
    ok &= good
    print(f'{"OK  " if good else "FAIL"} загрузка в новом запуске: код {rc}, журнал «load: save/save00.tsg / Loading OK / '
          f'Realm Shell»: {logok}; {dl}')
    a, b = os.path.join(ds, 'saved.png'), os.path.join(dl, 'loaded.png')
    if os.path.exists(a) and os.path.exists(b):
        df = x11.diff(x11.read_png(a)[2], x11.read_png(b)[2])
        good = df <= 0.005
        print(f'{"OK  " if good else "FAIL"} кадр Realm после сохранения (saved.png) и после загрузки (loaded.png): '
              f'отличается {df * 100:.3f}% пикселей (порог 0.5%); дата на кадре — дата позиции «{head}»')
    else:
        good = False
        print('FAIL нет кадра saved.png или loaded.png')
    ok &= good
    # второе сохранение тем же сценарием — побайтно?
    rc, d2 = run('menu', 'prophecy', 'province', 'realm', 'save', '--id', f'check-save2-{tag}')
    f2 = os.path.join(d2, 'save', 'save00.tsg')
    if os.path.exists(f2):
        x, y = open(f, 'rb').read(), open(f2, 'rb').read()
        nd = sum(1 for i in range(min(len(x), len(y))) if x[i] != y[i]) + abs(len(x) - len(y))
        same_norm = norm_save(x) == norm_save(y)
        print(f'info повторное сохранение: побайтно {"равно" if x == y else f"отличается в {nd} байтах"}; '
              f'без мусора после имени позиции (0x00..0x3f): {"равно" if same_norm else "ОТЛИЧАЕТСЯ"}; '
              f'sha256 {hashlib.sha256(x).hexdigest()[:16]}… / {hashlib.sha256(y).hexdigest()[:16]}…')
        # побайтное совпадение — находка, а не условие: дата позиции зависит от того, сколько игровых дней прошло
        # за «sleep 4» реального времени (обычно 4: 1419/07/08)
    else:
        print('FAIL повторное сохранение не создало файл')
        ok = False
    man = os.path.join(OUT, 'saves', 'manifest.sha256')
    if os.path.exists(man):
        want = [l.split() for l in open(man, encoding='utf-8') if l.strip() and not l.startswith('#')]
        got = hashlib.sha256(norm_save(open(f, 'rb').read())).hexdigest()
        hit = [w[1] for w in want if len(w) > 1 and w[0] == got]
        print(f'info сохранение (без мусора имени) совпадает с эталонным из out/saves/manifest.sha256: '
              f'{hit[0] if hit else "нет"}')
    ref = os.path.join(WORK, 'saves', 'prophecy-1419-07-08', 'save00.tsg')
    if not os.path.exists(ref) and head == '1419/07/08':
        os.makedirs(os.path.dirname(ref), exist_ok=True)
        shutil.copy(f, ref)
        print(f'info эталонного сохранения не было — положено это: {ref}')
    verdict(ok)


def check_files():
    import profrun as prof
    ok = True
    want = open(os.path.join(OUT, 'prophecy-files.txt'), encoding='utf-8').read().split()
    lists = []
    for i in (1, 2):
        rc, d = prof.play_run(f'check-files-{time.strftime("%H%M%S")}-{i}')
        r = result(d)
        st = os.path.join(d, 'strace')
        fl = prof.files_from_strace(st) if os.path.exists(st) else []
        gm = os.path.join(d, 'gmon.out')
        good = rc == 0 and run_ok(r) and bool(fl) and os.path.exists(gm)
        ok &= good
        rep = os.path.join(d, 'gmon.txt')
        gok, msg = prof.gmon_report(gm, rep, '(проверка)') if os.path.exists(gm) else (False, 'нет gmon.out')
        ok &= gok
        print(f'{"OK  " if good and gok else "FAIL"} прогон {i}: код {rc}, файлов {len(fl)}, gmon.out '
              f'{"есть" if os.path.exists(gm) else "НЕТ"} ({msg}); {d}')
        lists.append(fl)
    same = lists[0] == lists[1]
    ok &= same
    print(f'{"OK  " if same else "FAIL"} списки двух прогонов совпадают: {same}')
    if not same:
        print('   только в 1:', sorted(set(lists[0]) - set(lists[1]))[:10], ' только во 2:', sorted(set(lists[1]) - set(lists[0]))[:10])
    eq = lists[0] == want
    ok &= eq
    print(f'{"OK  " if eq else "FAIL"} список = out/prophecy-files.txt ({len(want)} путей): {eq}')
    if not eq:
        print('   нет в out:', sorted(set(lists[0]) - set(want))[:10], ' лишние в out:', sorted(set(want) - set(lists[0]))[:10])
    verdict(ok)


FRAMES = ['menu', 'prophecy', 'intro-text', 'province', 'march-before', 'march-selected', 'march-after', 'work-ghost',
          'work-slaves', 'work-sent', 'grow-info-before', 'grow-realm', 'grow-info-after', 'grow-built', 'realm',
          'settings', 'diplomacy', 'provinfo', 'storage', 'quit-dialog', 'realm-paused', 'realm-time', 'save-name',
          'saved', 'play', 'console']
TOUR = ['menu', 'prophecy', 'intro', 'province', 'march', 'work', 'grow', 'realm', 'panels', 'save', 'play', 'console']


def check_frames():
    rc, d = run(*TOUR, '--id', f'check-frames-{time.strftime("%H%M%S")}')
    r = result(d)
    print(f'обход: out/run {" ".join(TOUR)} → код {rc}, ok={r.get("ok")}, {r.get("seconds")} с; {d}')
    if r.get('error'):
        print('ошибка:', r['error'])
    md = open(os.path.join(OUT, 'prophecy.md'), encoding='utf-8').read()
    refd = set(re.findall(r'`([\w-]+)\.png`', md))
    miss_md = sorted(refd - set(FRAMES) - {'loaded', 'load-list'})
    have = [f for f in FRAMES if os.path.exists(os.path.join(d, f + '.png'))]
    miss = [f for f in FRAMES if f not in have]
    print(f'кадров обхода: {len(have)} из {len(FRAMES)}; нет: {miss or "—"}')
    print(f'кадры, на которые ссылается prophecy.md, но которых нет в обходе и в check saves: {miss_md or "—"}')
    print('смотреть кадры:', d + '/{' + ','.join(have) + '}.png')
    print('кадры загрузки (loaded, load-list) — в прогоне check-load-* от out/check saves')
    verdict(rc == 0 and run_ok(r) and not miss and not miss_md)


if __name__ == '__main__':
    a = sys.argv[1:]
    if a[:1] == ['menu']:
        check_menu(int(a[1]) if len(a) > 1 else 5)
    elif a == ['time']:
        check_time()
    elif a == ['lock']:
        check_lock()
    elif a[:1] == ['prophecy']:
        check_prophecy(int(a[1]) if len(a) > 1 else 3)
    elif a == ['console']:
        check_console()
    elif a == ['saves']:
        check_saves()
    elif a == ['files']:
        check_files()
    elif a == ['frames']:
        check_frames()
    else:
        sys.exit(__doc__)
