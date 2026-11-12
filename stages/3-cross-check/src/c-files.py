#!/usr/bin/env python3
"""Этап 3, ячейка C1: всё, что эталон открывает в Prophecy, покрыто загрузчиками этапа 2 и читается.

  src/c-files [--fresh] [--out КАТАЛОГ] [КАТАЛОГ_ПРОГОНА …]

--fresh — сначала два свежих прогона эталона со strace (командами stages/0-oracle/out/run, под его блокировкой):
  c-full: menu prophecy intro province march work grow realm panels save play console
  c-load: menu load play (с --saves = save/ прогона c-full)
Без --fresh — каталоги прогонов из аргументов (или последние work/0-oracle/runs/c-full-*, c-load-*).

Что делает:
  1. свой разбор strace (процесс theocracy.real и его потоки): открытые успешно (чтение/запись), неудачные (ENOENT);
  2. сверка со списком `out/profile files` этапа 0 и с принятым 0-oracle/out/prophecy-files.txt;
  3. каждый открытый на чтение путь → правило реестра этапа 2 → загрузчик → measure (без ошибок, 0 неучтённых байт);
     save/*.tsg — загрузчиком savestate (тем же, что init.dat) по байтам из save/ прогона;
  4. строка отчёта этапа 2 (resources-report.tsv): статус уровня 3 и «открыт в эталоне».
Пишет stages/3-cross-check/out/parts/c-files.tsv и c-files.json (с --out — в указанный каталог: так делает c-check --fresh,
чтобы свежие прогоны не переписывали таблицы в репозитории). Последняя строка — PASS/FAIL (код 0/1).
PASS: каждый прочитанный файл игры — ресурс с загрузчиком, разобран без ошибок и остатка, либо не-ресурс с причиной
этапа 2; в отчёте этапа 2 есть строка у каждого пути data/; свой разбор strace = `out/profile files`.
"""
import json, os, re, subprocess, sys, time
from pathlib import Path

HERE = Path(__file__).resolve().parent
STAGE = HERE.parent
STAGES = STAGE.parent
ORACLE = STAGES / '0-oracle' / 'out'
RES = STAGES / '2-resources' / 'out'
MAIN = Path.home() / 'workspace/theocracy'
RUNS = MAIN / 'work/0-oracle/runs'
GAME = MAIN / 'work/0-oracle/chroot/usr/games/theocracy_base'
CHROOT = MAIN / 'work/0-oracle/chroot'
WORK = MAIN / 'work/3-cross-check/c'
OUT = STAGE / 'out/parts'

FULL = 'menu prophecy intro province march work grow realm panels save play console'.split()
LOAD = 'menu load play'.split()

LINE = re.compile(r'^(open|openat|creat)\((?:AT_FDCWD, )?"((?:[^"\\]|\\.)*)"(?:, ([A-Z_|]+))?.*\)\s+= (-?\d+)(?: (E[A-Z]+))?')


def stop():
    if (MAIN / 'sprints/STOP').exists():
        print('STOP-файл: новых прогонов не запускаю'); print('FAIL'); sys.exit(1)


import importlib.util as _iu
_rs = _iu.spec_from_file_location('oracle_retry', str(HERE / 'oracle_retry.py'))
R = _iu.module_from_spec(_rs); _rs.loader.exec_module(R)


def oracle_run(args, rid):
    """out/run с повтором при сбое управления (src/oracle_retry.py); каталог успешного прогона или None."""
    stop()
    d, res = R.run(args, rid)
    print(f'  out/run {" ".join(args)} --id {rid} → {"ok" if res.get("ok") else "FAIL: " + str(res.get("error"))}, {d}')
    return Path(d) if res.get('ok') else None


def game_traces(sdir):
    """Файлы strace процесса игры: execve theocracy.real или без execve, если не чужой (sleep, Xvfb…)."""
    res = []
    for f in sorted(sdir.iterdir()):
        t = f.read_text(errors='replace')
        ex = re.findall(r'execve\("([^"]*)"', t)
        if any('theocracy.real' in e for e in ex) or not ex:
            res.append(f)
    return res


def norm(p):
    p = p.replace('\\\\', '\\')
    if p.startswith('./'): p = p[2:]
    # абсолютный путь в каталоге игры → относительный (как в prophecy-files.txt и у out/profile files)
    if p.startswith('/usr/games/theocracy_base/'): p = p[len('/usr/games/theocracy_base/'):]
    return p


def parse(sdir):
    ok_r, ok_w, fail = {}, {}, {}
    for f in game_traces(sdir):
        for line in f.read_text(errors='replace').splitlines():
            m = LINE.match(line)
            if not m: continue
            call, path, flags, ret, err = m.groups()
            path = norm(path)
            flags = flags or ('O_CREAT' if call == 'creat' else '')
            if int(ret) < 0:
                fail.setdefault(path, set()).add(err or '?'); continue
            w = call == 'creat' or 'O_WRONLY' in flags or 'O_RDWR' in flags
            (ok_w if w else ok_r).setdefault(path, set()).add(flags)
    return ok_r, ok_w, fail


def profile_files(sdir):
    p = subprocess.run([str(ORACLE / 'profile'), 'files', str(sdir)], capture_output=True, text=True)
    lines = [l.strip() for l in p.stdout.splitlines() if l.strip()]
    # печатает список путей; служебные строки (не пути) отбросим
    return {l for l in lines if l.startswith('/') or re.match(r'^[\w.\-]+(/|$)', l)}, p


def report_rows():
    rows = {}
    with open(RES / 'resources-report.tsv', encoding='utf8') as fh:
        hdr = fh.readline().rstrip('\n').split('\t')
        for l in fh:
            v = dict(zip(hdr, l.rstrip('\n').split('\t')))
            rows[v['путь']] = v
    return rows


def main():
    global OUT
    argv = sys.argv[1:]
    if '--out' in argv:
        i = argv.index('--out'); OUT = Path(argv[i + 1]); del argv[i:i + 2]
    WORK.mkdir(parents=True, exist_ok=True)
    runs = []
    if '--fresh' in argv:
        argv.remove('--fresh')
        print('Свежие прогоны эталона (под блокировкой этапа 0):')
        # свои имена каждому свежему прогону: прогоны в манифесте (c-full, c-load) не перезаписываются (discrepancies.md#d-33)
        tag = time.strftime('%m%d%H%M%S')
        full = oracle_run([*FULL, '--strace'], 'c-full-' + tag)
        if not full: print('FAIL'); return 1
        load = oracle_run([*LOAD, '--strace', '--saves', str(full / 'save')], 'c-load-' + tag)
        if not load: print('FAIL'); return 1
        runs = [full, load]
    elif argv:
        runs = [Path(a) for a in argv]
    else:
        for pre in ('c-full', 'c-load'):   # последние УСПЕШНЫЕ прогоны (ok=true)
            d, _ = R.latest_ok(pre)
            if d: runs.append(Path(d))
    if not runs: print('нет прогонов'); print('FAIL'); return 1

    accepted = {l.strip() for l in open(ORACLE / 'prophecy-files.txt') if l.strip()}
    reads, writes, fails, prof = {}, {}, {}, set()
    by_run = {}
    problems = []
    for r in runs:
        r_, w_, f_ = parse(r / 'strace')
        pf, pp = profile_files(r / 'strace')
        by_run[r.name] = {'read': len(r_), 'write': len(w_), 'fail': len(f_), 'profile_files': len(pf)}
        mine = set(r_) | set(w_)
        if pf != mine:
            problems.append(f'{r.name}: свой разбор strace ≠ out/profile files: только у меня {sorted(mine - pf)[:10]}, '
                            f'только у profile {sorted(pf - mine)[:10]}')
        for p in r_: reads.setdefault(p, set()).add(r.name)
        for p in w_: writes.setdefault(p, set()).add(r.name)
        for p in f_: fails.setdefault(p, set()).add(r.name)
        prof |= pf
    opened = set(reads) | set(writes)
    print(f'Прогоны: {", ".join(str(r) for r in runs)}')
    for k, v in by_run.items(): print(f'  {k}: {v}')
    print(f'Открыто успешно (объединение): {len(opened)}; на чтение {len(reads)}, на запись {len(writes)}; неудачных путей {len(fails)}')
    print(f'Принятый prophecy-files.txt: {len(accepted)}; новых (нет в принятом): {len(opened - accepted)}; '
          f'в принятом, но не открыто сейчас: {len(accepted - opened)}')

    # загрузчики: файлы, прочитанные игрой
    rep = report_rows()
    lines = []
    tsg_src = {}
    for p in sorted(reads):
        if re.match(r'^save/.*\.tsg$', p):
            for rn in sorted(reads[p]):
                f = RUNS / rn / 'save' / Path(p).name
                if not f.exists():  # при загрузке сохранение подложено из --saves прогона c-full
                    f = next((RUNS / x / 'save' / Path(p).name for x in writes.get(p, []) if (RUNS / x / 'save' / Path(p).name).exists()), f)
                tsg_src[p] = f
            lines.append(f'{p}\t{tsg_src[p]}\tdata/campaign/init.dat')
        else:
            lines.append(f'{p}\t\t')
    for p in sorted(set(writes) - set(reads)):
        if re.match(r'^save/.*\.tsg$', p):
            f = next(((RUNS / x / 'save' / Path(p).name) for x in sorted(writes[p])), None)
            lines.append(f'{p}\t{f}\tdata/campaign/init.dat')
    node = subprocess.run(['node', str(HERE / 'c-load.ts')], input='\n'.join(lines) + '\n',
                          capture_output=True, text=True, cwd=str(HERE))
    if node.returncode != 0:
        print(node.stderr[-3000:]); print('FAIL'); return 1
    res = {}
    for l in node.stdout.splitlines():
        d = json.loads(l); res[d['path']] = d

    rows = []
    for p in sorted(opened | set(fails)):
        d = res.get(p, {})
        mode = '+'.join(x for x, s in (('чтение', reads), ('запись', writes)) if p in s) or 'неудачно:' + ','.join(sorted(fails[p]))
        rr = rep.get(p) or rep.get(p.lstrip('/'))
        row = {
            'путь': p, 'открыт': mode,
            'прогоны': ','.join(sorted(reads.get(p, set()) | writes.get(p, set()) | fails.get(p, set()))),
            'в_принятом_списке': 'да' if p in accepted else 'нет',
            'формат': d.get('format', '—'), 'загрузчик': d.get('status', '—'),
            'размер': d.get('size', ''), 'неучтено': d.get('uncovered', ''),
            'примечание': d.get('message', '') or (d.get('nonResource') or ''),
            'отчёт_ур3': rr['ур3_статус'] if rr else '—', 'отчёт_открыт': rr['открыт_в_эталоне'] if rr else '—',
            'отчёт_итог': rr['итог'] if rr else '—',
        }
        if p in tsg_src or (p in writes and p.startswith('save/')): row['примечание'] = f'savestate по {d.get("abs", "")}'
        rows.append(row)
        if p in reads:
            st = row['загрузчик']
            if st not in ('ok', 'non-resource'):
                problems.append(f'{p}: загрузчик {st} {row["примечание"]}')
            if p.startswith('data/') and not rr:
                problems.append(f'{p}: нет строки в resources-report.tsv')
        if p.startswith('save/') and p in writes and row['загрузчик'] != 'ok':
            problems.append(f'{p}: записанное игрой сохранение не читается savestate: {row["загрузчик"]} {row["примечание"]}')

    OUT.mkdir(parents=True, exist_ok=True)
    cols = list(rows[0].keys())
    with open(OUT / 'c-files.tsv', 'w', encoding='utf8') as fh:
        fh.write('\t'.join(cols) + '\n')
        for r in rows: fh.write('\t'.join(str(r[c]) for c in cols) + '\n')

    rd = [r for r in rows if 'чтение' in r['открыт']]
    cnt = lambda pred: sum(1 for r in rd if pred(r))
    summary = {
        'runs': {r.name: by_run[r.name] for r in runs},
        'opened_ok': len(opened), 'read': len(reads), 'written': sorted(writes), 'failed_paths': len(fails),
        'accepted': len(accepted), 'new_vs_accepted': sorted(opened - accepted), 'accepted_not_opened': sorted(accepted - opened),
        'read_loader_ok': cnt(lambda r: r['загрузчик'] == 'ok'),
        'read_non_resource': cnt(lambda r: r['загрузчик'] == 'non-resource'),
        'read_data': cnt(lambda r: r['путь'].startswith('data/')),
        'read_status_not_used': sorted(r['путь'] for r in rd if r['отчёт_ур3'] == 'не используется'),
        'read_report_not_opened': sorted(r['путь'] for r in rd if r['отчёт_открыт'] == 'нет'),
        'failed_not_movie_or_save': sorted(p for p in fails if not re.search(r'(movie/|^save/|\.so|^/lib|^/usr|^/proc|^/dev)', p)),
        'problems': problems,
    }
    (OUT / 'c-files.json').write_text(json.dumps(summary, ensure_ascii=False, indent=1) + '\n', encoding='utf8')
    print(f'Прочитано игрой: {len(rd)}, из них data/: {summary["read_data"]}; загрузчик ok: {summary["read_loader_ok"]}, '
          f'не-ресурс (причина этапа 2): {summary["read_non_resource"]}')
    print(f'Записано игрой: {sorted(writes)}')
    print(f'Прочитаны, но в отчёте этапа 2 «не используется»: {len(summary["read_status_not_used"])}: {summary["read_status_not_used"]}')
    print(f'Прочитаны, но в отчёте «открыт_в_эталоне = нет»: {summary["read_report_not_opened"]}')
    print(f'Новые относительно принятого списка: {summary["new_vs_accepted"]}')
    print(f'В принятом, но не открыты сейчас: {summary["accepted_not_opened"]}')
    print(f'Неудачные открытия (не ролики/сохранения/системные): {summary["failed_not_movie_or_save"]}')
    print(f'Таблица: {OUT / "c-files.tsv"}')
    for p in problems: print('ПРОБЛЕМА:', p)
    print('PASS' if not problems else 'FAIL')
    return 0 if not problems else 1


if __name__ == '__main__':
    sys.exit(main())
