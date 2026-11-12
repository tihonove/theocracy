#!/usr/bin/env python3
"""Проверка механик в эталоне (этап 1, критерий 8). Запуск: stages/1-code-map/out/verify [--only A|B] [--tag T].

Два прогона эталона через команды этапа 0 (out/run --session, out/input --live, out/shot --live; блокировку берёт
out/run сам). Сценарии — src/verify/*.txt (команды живого сеанса). Между шагами скрипт читает журнал игры
(game.tlog прогона) и сравнивает с предсказанием по коду. Частота кадров провинции — по системным вызовам:
к процессу игры на 10 с подключается `strace -p` (только nanosleep и SIGALRM), считаются сны ограничителя кадра.

  A: --speed 1   (родной такт)   кадры, касты, сутки Realm, календарь, миссия по времени, aiprov, бой, поражение
  B: --speed 0.4 (такт 82 мс)    кадры, сутки Realm

Печатает по строке на проверку: PASS/FAIL, предсказание, наблюдение; итог — последняя строка PASS/FAIL.
Журналы и вывод strace — work/0-oracle/runs/s1-1-<A|B>-<tag>/ и work/1-code-map/verify/<id>/.
"""
import argparse
import os
import re
import shutil
import subprocess
import sys
import time

HERE = os.path.dirname(os.path.abspath(__file__))
STAGE = os.path.dirname(os.path.dirname(HERE))
ORACLE = os.path.join(os.path.dirname(STAGE), '0-oracle', 'out')
ROOT = os.path.dirname(subprocess.check_output(
    ['git', 'rev-parse', '--path-format=absolute', '--git-common-dir'], cwd=STAGE, text=True).strip())
RUNS = os.path.join(ROOT, 'work', '0-oracle', 'runs')
CHROOT = os.path.join(ROOT, 'work', '0-oracle', 'chroot')
WORK = os.path.join(ROOT, 'work', '1-code-map', 'verify')
STOP = os.path.join(ROOT, 'sprints', 'STOP')

# Предсказания по коду (out/game/*.md). Каста: (HP, ST, ATT, DEF) новичка — units.md, таблица каст.
CASTES = {'swordsman': (120, 12000, 40, 30), 'archer': (80, 8000, 25, 10),
          'spearman': (90, 9000, 30, 15), 'moonpriest': (90, 8000, 0, 50)}
SWORD_HIT = 40 * (100 - 30) // 100   # combat.md: ATT·(100−DEF)/100 = 28, без разброса

results = []


def res(name, ok, pred, obs):
    results.append((name, ok))
    print(f"{'PASS' if ok else 'FAIL'}  {name}\n      код:   {pred}\n      эталон: {obs}", flush=True)


class Session:
    def __init__(self, rid, speed):
        self.rid, self.speed = rid, speed
        self.dir = os.path.join(RUNS, rid)
        self.out = os.path.join(WORK, rid)
        os.makedirs(self.out, exist_ok=True)
        if os.path.isdir(self.dir):
            shutil.rmtree(self.dir)
        self.proc = subprocess.Popen(
            [os.path.join(ORACLE, 'run'), 'menu', 'prophecy', 'province', '--session', '--id', rid,
             '--speed', str(speed), '--idle', '180', '--timeout', '1200'],
            stdout=open(os.path.join(self.out, 'session.out'), 'w'), stderr=subprocess.STDOUT)
        t0 = time.time()
        while True:
            s = open(os.path.join(self.out, 'session.out')).read()
            if 'SESSION ' in s:
                break
            if self.proc.poll() is not None or time.time() - t0 > 3600:
                sys.exit(f'сеанс не открылся: {s[-2000:]}')
            time.sleep(2)
        self.pos = 0

    def log(self):
        return open(os.path.join(self.dir, 'game.tlog'), errors='replace').read()

    def mark(self):
        self.pos = len(self.log())

    def since(self):
        return self.log()[self.pos:]

    def live(self, *cmds):
        r = subprocess.run([os.path.join(ORACLE, 'input'), '--live', *cmds], capture_output=True, text=True)
        return r.returncode == 0, r.stdout

    def script(self, name):
        cmds = [ln.strip() for ln in open(os.path.join(HERE, name), encoding='utf-8')
                if ln.strip() and not ln.lstrip().startswith('#')]
        self.mark()
        ok, chunk = True, []
        for c in cmds + ['shot']:          # «shot ИМЯ» — кадр через out/shot --live (между пачками команд)
            if c.split()[0] != 'shot':
                chunk.append(c)
                continue
            if chunk:
                k, out = self.live(*chunk)
                if not k:
                    ok = False
                    print(f'      ({name}: ошибка команды сеанса: {[x for x in out.splitlines() if x.startswith("err")][:1]})')
                chunk = []
            if len(c.split()) > 1:
                self.shot(c.split()[1])
        return ok, self.since()

    def shot(self, name):
        subprocess.run([os.path.join(ORACLE, 'shot'), '--live', name], capture_output=True, text=True)

    def quit(self):
        self.live('quit')
        try:
            self.proc.wait(120)
        except subprocess.TimeoutExpired:
            self.proc.kill()


def game_pids():
    pids = []
    for p in os.listdir('/proc'):
        if p.isdigit():
            try:
                if os.path.realpath(f'/proc/{p}/root') == os.path.realpath(CHROOT) and \
                        'theocracy.real' in open(f'/proc/{p}/cmdline', 'rb').read().decode(errors='replace'):
                    pids.append(p)
            except OSError:
                pass
    return pids


def frames(s, secs=10):
    """Сны ограничителя кадра провинции (usleep > 20 мс) за secs секунд: частота, доля прерванных SIGALRM."""
    out = os.path.join(s.out, 'strace.txt')
    pids = game_pids()
    if not pids:
        return None
    cmd = ['timeout', '-s', 'INT', str(secs), 'strace', '-ttt', '-e', 'trace=nanosleep,clock_nanosleep',
           '-e', 'signal=SIGALRM', '-o', out]
    for p in pids:
        cmd += ['-p', p]
    subprocess.run(cmd, capture_output=True)
    sl, pend = [], {}
    for ln in open(out, errors='replace'):
        m = re.search(r'^(\d+) +([\d.]+) .*nanosleep\(\{tv_sec=(\d+), tv_nsec=(\d+)\}', ln)
        if m and int(m.group(3)) * 1000 + int(m.group(4)) / 1e6 > 20:
            rec = [float(m.group(2)), 'Interrupted' in ln or 'ERESTART' in ln or 'EINTR' in ln,
                   int(m.group(4)) / 1e6, m.group(1)]
            sl.append(rec)
            if 'unfinished' in ln:
                pend[m.group(1)] = rec
            continue
        r = re.search(r'^(\d+) .*nanosleep resumed', ln)
        if r and r.group(1) in pend:   # сон, прерванный строкой другого процесса
            pend.pop(r.group(1))[1] = 'Interrupted' in ln or 'ERESTART' in ln or 'EINTR' in ln
    # главный поток игры — тот, кому приходит SIGALRM (у проигрывателя CD свой процесс со снами по 100 мс)
    alr = {}
    for ln in open(out, errors='replace'):
        if 'SIGALRM' in ln:
            alr[ln.split()[0]] = alr.get(ln.split()[0], 0) + 1
    main = max(alr, key=alr.get) if alr else None
    sl = [x for x in sl if x[3] == main]
    if len(sl) < 3:
        return None
    dur = sl[-1][0] - sl[0][0]
    return dict(n=len(sl), fps=(len(sl) - 1) / dur, intr=sum(x[1] for x in sl) / len(sl),
                req=sum(x[2] for x in sl) / len(sl), alrm=alr[main] / dur, pid=main)


def tribe_dsc():
    """data/descr/tribe/tribe<N>.dsc: расшифровка cTextFile (RSA4096 + XOR двух ключей), числа — строки «-N»."""
    k1, k2, r = b'theocracy sux', b'mutant technology', {}
    base = os.path.join(ROOT, 'work', '0-oracle', 'install', 'data', 'descr', 'tribe')
    for t in range(8):
        raw = open(os.path.join(base, f'tribe{t}.dsc'), 'rb').read()[7:]
        txt = bytes(c ^ k1[i % 13] ^ k2[i % 17] for i, c in enumerate(raw)).decode('latin1')
        r[t] = [int(ln[1:]) for ln in txt.splitlines() if re.fullmatch(r'-\d+\s*', ln)]
    return r


def dates(text):
    return re.findall(r'CurrentTime  : (\d{4})/(\d\d)/(\d\d)', text)


def dnum(d):  # time.md: номер дня = год·365 + месяц·20 + день (месяц/день с нуля)
    return int(d[0]) * 365 + (int(d[1]) - 1) * 20 + int(d[2]) - 1


def check_frames(s, tag, lo, hi, pred):
    f = frames(s)
    if not f:
        res(f'{tag}: кадры провинции', False, pred, 'strace не подключился (нет процесса игры или ptrace запрещён)')
        return None
    res(f'{tag}: кадры провинции', lo <= f['fps'] <= hi, pred,
        f"{f['n']} снов ограничителя за 10 с → {f['fps']:.1f} кадр/с; прервано сигналом {f['intr']:.0%}; "
        f"запрошено в среднем {f['req']:.1f} мс; SIGALRM {f['alrm']:.1f}/с (strace.txt, pid {f['pid']})")
    return f


def realm_rate(s, tag):
    ok, t = s.script('02-realm.txt')
    d0 = dates(t)   # после 1 с хода: обработчик миссий получил дату
    ok, t = s.script('03-rate.txt')
    d1 = dates(t)
    if not (d0 and d1):
        res(f'{tag}: сутки Realm за 10 с', False, '≈10 суток', f'нет даты в журнале (ok={ok})')
        return None
    n = dnum(d1[-1]) - dnum(d0[-1])
    res(f'{tag}: сутки Realm за 10 с', 8 <= n <= 11,
        'шкала по умолчанию ≈1000 мс/сутки по gettimeofday (FUN_081f97e0), от такта не зависит → ≈10 суток',
        f"{'/'.join(d0[-1])} → {'/'.join(d1[-1])}: {n} суток")
    return n


def run_a(tag):
    s = Session(f's1-1-A-{tag}', 1)
    try:
        fa = check_frames(s, 'A --speed 1', 25, 35,
                          'кадр ≥83.3 мс (usleep в cProvince::Do), но SIGALRM каждые 33 мс обрывает сон → ≈30 кадр/с')
        ok, t = s.script('01-castes.txt')
        got = re.findall(r'XP: (\d+)  HP: (\d+)/(\d+)  ST: (\d+)/(\d+)  ATT: (\d+)/(\d+)  DEF: (\d+)/(\d+)', t)
        for i, (c, (hp, st, att, de)) in enumerate(CASTES.items()):
            if i < len(got):
                g = got[i]
                obs = f'maninfo: HP {g[1]}/{g[2]} ST {g[3]}/{g[4]} ATT {g[5]}/{g[6]} DEF {g[7]}/{g[8]}'
                okc = (int(g[2]), int(g[4]), int(g[6]), int(g[8])) == (hp, st, att, de)
            else:
                obs, okc = 'нет строки maninfo (человек не выделен?)', False
            res(f'A: каста {c} (man {c} 0 1)', okc, f'новичок HP {hp}, ST {st}, ATT {att}, DEF {de}', obs)
        rate_a = realm_rate(s, 'A')
        ok, t = s.script('04-calendar.txt')
        d = dates(t)
        if len(d) >= 2:
            a, b = d[-2], d[-1]
            res('A: календарь (19-й месяц из 5 дней)', a[0] == '1419' and a[1] == '19' and 1 <= int(a[2]) <= 5 and
                b[0] == '1420' and b[1] == '01',
                'после 1419/18/20 идёт 1419/19/01…05, после 1419/19/05 — 1420/01/01 (месяц 20 суток, год 365)',
                f"с 1419/18/20 через 3 с: {'/'.join(a)}; с 1419/19/05 через 2 с: {'/'.join(b)}")
        else:
            res('A: календарь (19-й месяц из 5 дней)', False, '1419/19/0x и 1420/01/xx', f'дат в журнале: {d}')
        ok, t = s.script('05-mission.txt')
        for _ in range(8):   # пуск времени; сообщения ставят паузу сами — жмём снова
            s.live('click 277 13')
            if s.live('wait_log "Initializing \\(Mystery of Nine Hills\\)" 4')[0]:
                break
        m = re.search(r'Initializing \(Mystery of Nine Hills\)', s.since())
        act = re.search(r'Activating time condition on mission \[Mystery of Nine Hills\] to \((\S+)\)', s.log())
        ok, t = s.script('06-aiprov.txt')
        d = dates(t)
        res('A: миссия Mystery of Nine Hills по времени', bool(m) and bool(act) and act.group(1) == '1424/07/04',
            'cMissionHandler::vslot2: срок = старт 1419/07/04 + MISSION_001_YEARLEFT (5 лет) = 1424/07/04 → «Initializing»',
            f"срок в журнале: {act.group(1) if act else 'нет'}; после date 1424/07/02 и пуска времени: "
            + (m.group(0) if m else 'строки «Initializing» нет')
            + (f"; дата обработчика после окна: {'/'.join(d[-1])}" if d else '') + ' (кадр mission.png)')
        ai = re.findall(r'console\| +(\S+) : +(-?\d+) days +(-?\d+) +(-?\d+)', t)
        dsc = tribe_dsc()
        names = ['Atlan', 'Axocopan', 'Yaxuna', 'Huatepec', 'Iztahuacan', 'Teotitlan', 'Spanish', 'Neutral']
        chk = []
        for nm, days, opt, act_ in ai:
            tr = names.index(nm) if nm in names else None
            if tr is None or tr not in dsc:
                continue
            cap, army, fade = dsc[tr][0], dsc[tr][18], dsc[tr][19]
            exp = army if cap == 255 else max(50, army * (fade - int(days)) // fade) if fade else army
            if tr == 6:
                exp = army   # испанцы: столицы и армии нет (0)
            chk.append((nm, int(days), int(opt), exp, int(act_)))
        with open(os.path.join(s.out, 'aiprov.txt'), 'w') as fo:
            fo.write('\n'.join(' '.join(map(str, x)) for x in chk) + '\n')
        okai = len(chk) >= 5 and all(o == e and a_ <= o for _, _, o, e, a_ in chk)
        res('A: aiprov — потолок армии ИИ по провинциям', okai,
            'FUN_08053d40: потолок = армия·(затухание − дни)/затухание, не меньше 50; без столицы — армия; армия и затухание — '
            'data/descr/tribe/tribe<N>.dsc (поля 19, 20); фактическая армия ≤ потолка',
            'своя провинция, «племя: дни, потолок (ожидание), армия»: ' + '; '.join(
                f'{n} {dd} д: {o} ({e}), {a_}' for n, dd, o, e, a_ in chk))
        # бой: свой мечник против вражеского, maninfo своего (выделенного) по одной команде
        ok, t = s.script('07-duel.txt')
        s.mark()
        for _ in range(20):   # исход боя → отсчёт «Frame Left To View Battlestat»: дальше не печатать
            if re.search(r'Frame Left To View|Battle situation end|Shell Restored', s.since()):
                break
            s.live('type maninfo', 'key Return')
        t = s.since()
        smp = [tuple(map(int, x)) for x in
               re.findall(r'XP: (\d+)  HP: (\d+)/(\d+)  ST: (\d+)/(\d+)  ATT: (\d+)/(\d+)  DEF: (\d+)/(\d+)', t)]
        # combat.md: макс = новичок·племя% + (ветеран−новичок)·опыт/1000 (племя 0 — 100 %); опыт += урон (XP_PER_HIT_HP=1)
        bad = [x for x in smp if (x[2], x[4], x[6], x[8]) != (120 + 70 * x[0] // 1000, 12000 + 7000 * x[0] // 1000,
                                                             40 + 30 * x[0] // 1000, 30 + 20 * x[0] // 1000)]
        xps = sorted({x[0] for x in smp})
        okd = 'Battle situation begin' in s.log() and len(xps) >= 2 and not bad and \
            min(x for x in xps if x) % SWORD_HIT == 0   # первые удары — ATT 40–41: по 28; потом ATT растёт от опыта
        res('A: бой мечников: урон и рост от опыта', okd,
            f'удар новичка по новичку = 40·(100−30)/100 = {SWORD_HIT} без разброса, опыт = нанесённый урон → первый XP кратен {SWORD_HIT}; '
            'максимумы = новичок + (ветеран−новичок)·XP/1000 (HP 120→190, ST 12000→19000, ATT 40→70, DEF 30→50)',
            'maninfo своего мечника (XP HP ST ATT DEF): ' + '; '.join(
                f'{x[0]} {x[1]}/{x[2]} {x[3]}/{x[4]} {x[5]}/{x[6]} {x[7]}/{x[8]}' for x in smp)
            + (f'; не сошлись: {bad}' if bad else ''))
        ok, t = s.script('08-defeat.txt')
        bs = 'Battle situation end' in s.log()
        go = re.search(r'--- GAME OVER \(AZTEC\)---', s.log())
        res('A: поражение', bool(go),
            'своих людей нет → провинция потеряна; при выходе из провинции FUN_081fa4f0: нет провинций и отрядов → '
            '«--- GAME OVER (AZTEC)---» и экран Defeat',
            ('окно итогов боя (battlestat.png); ' if bs else '') + (go.group(0) + ' (defeat.png)' if go else 'строки GAME OVER нет'))
        return fa, rate_a
    finally:
        s.quit()


def run_b(tag):
    s = Session(f's1-1-B-{tag}', 0.4)
    try:
        fb = check_frames(s, 'B --speed 0.4', 10.5, 13,
                          'такт 82 мс — сигнал почти не обрывает сон 83.3 мс → ≈12 кадр/с')
        rate_b = realm_rate(s, 'B')
        return fb, rate_b
    finally:
        s.quit()


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--only', choices=['A', 'B'])
    ap.add_argument('--tag', default=time.strftime('%m%d-%H%M%S'))
    a = ap.parse_args()
    if os.path.exists(STOP):
        sys.exit('стоп-файл sprints/STOP — не запускаю')
    if not shutil.which('strace'):
        print('нет strace — проверка кадров не пройдёт')
    os.makedirs(WORK, exist_ok=True)
    fa = fb = ra = rb = None
    if a.only in (None, 'A'):
        fa, ra = run_a(a.tag)
    if a.only in (None, 'B'):
        if os.path.exists(STOP):
            sys.exit('стоп-файл sprints/STOP — прогон B не запускаю')
        fb, rb = run_b(a.tag)
    if fa and fb:
        r = fa['fps'] / fb['fps']
        res('A/B: отношение частот кадров', 2.0 <= r <= 3.0, '30/12 ≈ 2.5 (README: «в 2–2.5 раза быстрее»)', f'{r:.2f}')
    if ra is not None and rb is not None:
        res('A/B: сутки Realm не зависят от --speed', abs(ra - rb) <= 2, 'одинаково (gettimeofday)',
            f'A {ra}, B {rb} суток за 10 с')
    bad = [n for n, ok in results if not ok]
    print(f'\nпроверок {len(results)}, прошло {len(results) - len(bad)}' + (f'; не прошли: {bad}' if bad else ''))
    print('PASS' if not bad else 'FAIL')
    sys.exit(0 if not bad else 1)


if __name__ == '__main__':
    main()
