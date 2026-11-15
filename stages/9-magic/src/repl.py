#!/usr/bin/env python3
"""Разведка: живой сеанс эталона + исполнитель фрагментов Python (чтение памяти игры возможно только из процесса-предка игры,
поэтому сеанс и чтение — в одном процессе).
  python3 -I stages/9-magic/src/repl.py [сценарий…] [--saves КАТ] &      # держит сеанс
  python3 -I stages/9-magic/src/repl.py --q 'print(m.mana())'             # выполнить фрагмент в нём (s — Session, m — Mem)
"""
import io, contextlib, sys, time, traceback
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
from mlib import *  # noqa

Q = WORK / '_repl'


def client(code, timeout=600):
    Q.mkdir(parents=True, exist_ok=True)
    k = f'{time.time():.6f}'
    (Q / f'{k}.tmp').write_text(code)
    (Q / f'{k}.tmp').rename(Q / f'{k}.py')
    t0 = time.time()
    while not (Q / f'{k}.out').exists():
        if time.time() - t0 > timeout:
            sys.exit('нет ответа')
        time.sleep(0.2)
    print((Q / f'{k}.out').read_text())


def server(scen, saves, rid):
    Q.mkdir(parents=True, exist_ok=True)
    for f in Q.glob('*'):
        f.unlink()
    s = Session(rid, scen=tuple(scen), saves=saves, idle=3000)
    ns = dict(s=s, m=s.mem, **globals())
    print('READY', s.dir, flush=True)
    try:
        while True:
            if s.proc.poll() is not None:
                print('сеанс закончился', flush=True)
                break
            for f in sorted(Q.glob('*.py')):
                code = f.read_text()
                buf = io.StringIO()
                with contextlib.redirect_stdout(buf):
                    try:
                        exec(code, ns)
                    except SystemExit:
                        raise
                    except Exception:
                        traceback.print_exc(file=buf)
                f.with_suffix('.out').write_text(buf.getvalue())
                f.unlink()
                if code.strip() == 'QUIT':
                    pass
            time.sleep(0.1)
    finally:
        s.quit()


if __name__ == '__main__':
    a = sys.argv[1:]
    if a and a[0] == '--q':
        client(a[1])
    else:
        saves = None
        rid = 's9-repl'
        if '--saves' in a:
            i = a.index('--saves'); saves = a[i + 1]; del a[i:i + 2]
        if '--id' in a:
            i = a.index('--id'); rid = a[i + 1]; del a[i:i + 2]
        server(a or ['menu'], saves, rid)
