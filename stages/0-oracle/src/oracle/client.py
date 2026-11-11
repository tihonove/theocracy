"""out/input и out/shot.
  out/input --live 'команда' […]   — команды в живой сеанс (out/run --session), ответ — по строке на команду
  out/input <сценарий> [ключи out/run] — то же, что out/run <сценарий>
  out/shot --live <имя>            — кадр из живого сеанса → путь к PNG
  out/shot [--menu] <сек> […] [ключи out/run] — новый прогон: кадры через <сек> от старта (с --menu — от меню)
Живой сеанс держит блокировку эталона сам; команды --live её не берут, а идут в его сокет."""
import os, socket, subprocess, sys
sys.path.insert(0, os.path.dirname(os.path.realpath(__file__)))
from run import SESSION_SOCK  # noqa: E402

RUN = os.path.join(os.path.dirname(os.path.realpath(__file__)), 'run.py')


def live(cmds):
    if not os.path.exists(SESSION_SOCK):
        sys.exit(f'нет живого сеанса ({SESSION_SOCK}); запустите out/run --session')
    s = socket.socket(socket.AF_UNIX, socket.SOCK_STREAM)
    s.connect(SESSION_SOCK)
    s.sendall(('\n'.join(cmds) + '\n').encode())
    s.shutdown(socket.SHUT_WR)
    data = b''
    while True:
        c = s.recv(65536)
        if not c:
            break
        data += c
    out = data.decode().splitlines()
    for line in out:
        print(line)
    return 0 if out and all(l.startswith('ok') for l in out) else 1


tool, a = sys.argv[1], sys.argv[2:]
if not a or a[0] in ('-h', '--help'):
    sys.exit(__doc__)
if a[0] == '--live':
    if tool == 'shot':
        sys.exit(live([f'shot {n}' for n in a[1:]]))
    sys.exit(live(a[1:]))
if tool == 'input':
    os.execv(sys.executable, [sys.executable, '-I', RUN] + a)
# shot: новый прогон
cmds, rest, menu = [], [], False
for x in a:
    if x == '--menu':
        menu = True
    elif x.replace('.', '', 1).isdigit():
        cmds.append(float(x))
    else:
        rest.append(x)
script, prev = [], 0.0
for i, t in enumerate(sorted(cmds)):
    script += ['-c', f'sleep {t - prev:.3f}', '-c', f'shot shot{i}-{t:g}s']
    prev = t
os.execv(sys.executable, [sys.executable, '-I', RUN] + (['menu'] if menu else []) + rest + script)
