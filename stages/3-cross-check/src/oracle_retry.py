#!/usr/bin/env python3
"""Этап 3: прогон эталона с ограниченным повтором при СБОЕ УПРАВЛЕНИЯ (не при содержательном несовпадении).

  как модуль:  R = load(...); d, res = R.run(args, rid)        — args для stages/0-oracle/out/run, rid — полный --id
  как команда: python3 src/oracle_retry.py --id ИМЯ [аргументы out/run…]   → печатает каталог итогового прогона, код 0/1

Сбой управления — прогон упал (result.json ok=false) на шаге сценария, который только ведёт игру и сам ничего не сверяет:
ожидание отклика консоли («Show console», «Hide console», эхо «Key[ENTER] str[…]»), смены экрана («Shell Changed/Restored»,
«Single Player», меню), wait_frame меню/заставки; либо прогон не оставил result.json. Тогда — новый прогон с id «<rid>-rN»,
не больше RETRIES раз. Всё прочее (ожидание игрового события: «A Lumberyard has built», таймер испанцев, ответы консоли
с числами, падение игры dspshim: CRASH …) НЕ повторяется — это FAIL проверки.
Каждый сбой печатается строкой «СБОЙ УПРАВЛЕНИЯ …» и дописывается в work/3-cross-check/control-failures.tsv
(время, id, ошибка, решение); каждый прогон — в work/3-cross-check/oracle-runs.tsv (для доли сбоев).

Последний успешный прогон (для --reuse): latest_ok(prefix) — самый новый каталог prefix-* с result.json и ok=true.
"""
import glob
import json
import os
import re
import subprocess
import sys
import time

H = os.path.dirname(os.path.realpath(__file__))
ORACLE = os.path.join(os.path.dirname(os.path.dirname(H)), '0-oracle', 'out')
MAIN = os.path.expanduser('~/workspace/theocracy')
RUNS = os.path.join(MAIN, 'work', '0-oracle', 'runs')
LOGDIR = os.path.join(MAIN, 'work', '3-cross-check')
STOP = os.path.join(MAIN, 'sprints', 'STOP')
RETRIES = 2

# шаги сценария, которые только ведут игру (их таймаут — сбой управления, а не результат сверки)
CONTROL_WAIT = [r'Show console', r'Hide console', r'Key\\\[ENTER\\\] str', r'Shell Changed', r'Shell Restored',
                r'Single Player', r'Inint menu buttons done', r'CD play tracks']
ERR = re.compile(r"^(?P<file>[^:\s]+\.txt):(?P<line>\d+): (?P<cmd>wait_log|wait_frame) '?(?P<arg>[^']*)'?")


def control_failure(res):
    """Причина, если ok=false — сбой управления; иначе None."""
    if res.get('ok'):
        return None
    e = res.get('error') or ''
    if e.startswith('нет result.json'):
        return 'нет result.json (прогон эталона не завершился)'
    m = ERR.match(e)
    if not m:
        return None
    if m.group('cmd') == 'wait_frame':
        return 'wait_frame (ожидание экрана)'
    arg = m.group('arg')
    for c in CONTROL_WAIT:
        if re.search(c, arg):
            return 'wait_log %s (отклик управления)' % arg
    return None


def _log(name, row):
    os.makedirs(LOGDIR, exist_ok=True)
    with open(os.path.join(LOGDIR, name), 'a') as f:
        f.write('\t'.join(str(x) for x in row) + '\n')


def run_once(args, rid, timeout=1800):
    if os.path.exists(STOP):
        raise SystemExit('стоп-файл: новых прогонов не запускаю')
    cmd = [os.path.join(ORACLE, 'run')] + list(args) + ['--id', rid]
    print('  $ out/run ' + ' '.join(list(args) + ['--id', rid]), flush=True)
    try:
        p = subprocess.run(cmd, cwd=os.path.dirname(ORACLE), stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True, timeout=timeout)
        tail = p.stderr[-500:]
    except subprocess.TimeoutExpired:
        tail = 'таймаут %d с' % timeout
    d = os.path.join(RUNS, rid)
    try:
        res = json.load(open(os.path.join(d, 'result.json')))
    except Exception as e:  # noqa
        res = {'ok': False, 'error': 'нет result.json: %s; %s' % (e, tail)}
    return d, res


def run(args, rid, timeout=1800, retries=RETRIES):
    """Прогон с повтором при сбое управления. Возвращает (каталог, result.json) последней попытки."""
    for k in range(retries + 1):
        cur = rid if k == 0 else '%s-r%d' % (rid, k)
        d, res = run_once(args, cur, timeout)
        why = control_failure(res)
        _log('oracle-runs.tsv', [time.strftime('%Y-%m-%d %H:%M:%S'), cur, 'ok' if res.get('ok') else 'FAIL',
                                 'сбой управления' if why else ('' if res.get('ok') else 'содержательно'), res.get('error', '')])
        if res.get('ok') or not why:
            return d, res
        act = 'повтор %d из %d' % (k + 1, retries) if k < retries else 'повторы исчерпаны — FAIL'
        print('  СБОЙ УПРАВЛЕНИЯ: %s: %s — %s (%s)' % (cur, res.get('error'), why, act), flush=True)
        _log('control-failures.tsv', [time.strftime('%Y-%m-%d %H:%M:%S'), cur, res.get('error', ''), act])
    return d, res


def latest_ok(prefix):
    """Самый новый прогон prefix-* с ok=true (упавшие пропускаются). (каталог, result.json) или (None, None)."""
    c = sorted(glob.glob(os.path.join(RUNS, prefix + '-*', 'result.json')), key=os.path.getmtime, reverse=True)
    for f in c:
        try:
            r = json.load(open(f))
        except Exception:  # noqa
            continue
        if r.get('ok'):
            return os.path.dirname(f), r
    return None, None


if __name__ == '__main__':
    a = sys.argv[1:]
    if a[:1] == ['--latest-ok']:
        d, _ = latest_ok(a[1])
        print(d or '')
        sys.exit(0 if d else 1)
    i = a.index('--id')
    rid = a[i + 1]
    args = a[:i] + a[i + 2:]
    d, res = run(args, rid)
    print(d)
    sys.exit(0 if res.get('ok') else 1)
