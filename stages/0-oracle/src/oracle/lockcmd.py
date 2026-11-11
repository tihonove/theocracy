"""out/lock и out/setup: выполнить команду под блокировкой эталона.
  lockcmd.py <что> <команда> [аргументы…]   — ждать блокировку, выполнить, отпустить
  lockcmd.py --status                        — занята ли и кем"""
import os, subprocess, sys
sys.path.insert(0, os.path.dirname(os.path.realpath(__file__)))
from common import Lock, held, owner, LOCKFILE  # noqa: E402

if sys.argv[1:] == ['--status']:
    h = held()
    print(f'{"занята" if h else "свободна"}: {LOCKFILE}' + (f' — {owner()}' if h else ''))
    sys.exit(1 if h else 0)
if len(sys.argv) < 3:
    sys.exit(__doc__)
with Lock(sys.argv[1] + ' ' + ' '.join(sys.argv[2:])):
    rc = subprocess.run(sys.argv[2:]).returncode
sys.exit(rc)
