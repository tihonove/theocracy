#!/usr/bin/env python3
"""Этап 69, замечание 36: клавиши g / u у оригинала (эталон под блокировкой).

  cd port && node ../stages/69-hotkeys/src/g_saves.ts        # сохранения состояний g69-* → work/69-hotkeys/oracle-g/<id>/
  python3 -I stages/69-hotkeys/src/g_oracle.py [id…]          # → work/69-hotkeys/oracle-g/<id>/result.json (+ кадры прогона)

Для каждого состояния: Load слота 1 → правой кнопкой в 25 → (1) панель как при входе: клавиша 1 (набор 0), g — кто чей
подчинённый; (2) пробел (панель показать/скрыть), снова 1 и g; (3) 2 (набор 1) и u. После каждого шага — подчинённые
командиров из памяти игры: указатель командира у подчинённого — cMan +0xc (SelectedMen_CanFormSquad 0x81c4930),
номер человека — по таблице указателей 0x85c1120 (structs.md, olib этапа 8). Только читаем память.
Помощники сеанса — по образцу stages/33-feedback-3/src/oracle_hit.py (чужой src не импортируем).
"""
import json, os, shutil, struct, subprocess, sys, time
from pathlib import Path

HERE = Path(__file__).resolve().parent
REPO = HERE.parents[2]
MAIN = Path.home() / 'workspace/theocracy'
ORACLE = MAIN / 'stages/0-oracle/out'
WORK = MAIN / 'work/69-hotkeys/oracle-g'
RUNS = MAIN / 'work/0-oracle/runs'
STOP = MAIN / 'sprints/STOP'
CHROOT = MAIN / 'work/0-oracle/chroot'
MANS_ADDR, MAN_LEADER, MAN_CASTE, MAN_TRIBE = 0x85c1120, 0xc, 0xb3, 0xb2  # 📖 structs.md / FUN_081c4930
LEADERS = {10, 13, 29, 30, 33, 34, 35, 36, 37, 39}  # число: командирские касты (DAT_084c7740, port tables.gen.ts LEADER_CASTE)
N_MEN = 2048  # число: сколько указателей таблицы людей читаем


def log(*a):
    print(*a, flush=True)


def stop_check():
    if STOP.exists():
        txt = STOP.read_text().strip()
        if not txt or '69-hotkeys' in txt:
            sys.exit('STOP: стоп-файл, выходим')


def game_pid():
    for d in os.listdir('/proc'):
        if d.isdigit():
            try:
                if open(f'/proc/{d}/comm').read().strip() == 'theocracy.real' and os.readlink(f'/proc/{d}/root') == str(CHROOT):
                    return int(d)
            except OSError:
                pass
    return None


class Mem:
    def __init__(self, pid):
        self.f = os.open(f'/proc/{pid}/mem', os.O_RDONLY)

    def rd(self, a, n):
        return os.pread(self.f, n, a)

    def u32(self, a):
        return struct.unpack('<I', self.rd(a, 4))[0]

    def squads(self, men):
        """Номер командира у каждого из men (0 — одиночка или сам командир)."""
        ptrs = struct.unpack(f'<{N_MEN}I', self.rd(MANS_ADDR, 4 * N_MEN))
        idx = {p: i for i, p in enumerate(ptrs) if p}
        out = {}
        for i in men:
            p = ptrs[i]
            if not p:
                out[i] = None
                continue
            caste = self.rd(p + MAN_CASTE, 1)[0]
            out[i] = 0 if caste in LEADERS else idx.get(self.u32(p + MAN_LEADER), 0)
        return out


class Session:
    def __init__(self, rid, saves):
        stop_check()
        self.dir = RUNS / rid
        if self.dir.is_dir():
            shutil.rmtree(self.dir)
        self.outf = WORK / f'{rid}.out'
        cmd = [str(ORACLE / 'run'), 'menu', '--session', '--id', rid, '--mute', '--idle', '300', '--timeout', '1800', '--saves', str(saves)]
        self.proc = subprocess.Popen(cmd, stdout=open(self.outf, 'w'), stderr=subprocess.STDOUT,
                                     env={**os.environ, 'ORACLE_LOCK_TIMEOUT': os.environ.get('ORACLE_LOCK_TIMEOUT', '10800')})
        t0 = time.time()
        while 'SESSION ' not in self.outf.read_text():
            if self.proc.poll() is not None or time.time() - t0 > 11000:
                raise RuntimeError(f'сеанс не открылся: {self.outf.read_text()[-2000:]}')
            time.sleep(1)
        pid = None
        for _ in range(40):
            pid = game_pid()
            if pid:
                break
            time.sleep(0.5)
        self.mem = Mem(pid)

    def live(self, *cmds):
        r = subprocess.run([str(ORACLE / 'input'), '--live', *cmds], capture_output=True, text=True)
        return r.returncode == 0

    def shot(self, name):
        subprocess.run([str(ORACLE / 'shot'), '--live', name], capture_output=True, text=True)

    def quit(self):
        self.live('quit')
        try:
            self.proc.wait(180)
        except subprocess.TimeoutExpired:
            self.proc.kill()


def run(sid):
    d = WORK / sid
    sets = json.loads((d / 'sets.json').read_text())
    men = sorted(set(sets['set1']) | set(sets['set2']) | {768, 1612, 756} | set(sets.get('archers', [])) | set(sets.get('spears', [])))
    rid = f'69g-{sid}'
    s = Session(rid, d)
    res = {'id': sid, 'steps': []}
    try:
        ok = s.live('click 43 291', 'wait_log "^Load Game" 5', 'sleep 1.5', 'click 400 156', 'wait_log "^Loading OK" 30',
                    'wait_log "Shell Changed to Realm Shell" 15', 'sleep 2', 'move 421 352', 'sleep 0.3', 'rclick 421 352',
                    'wait_log "Shell Changed to Province Shell" 30', 'sleep 3', 'move 320 330', 'sleep 0.5')
        res['entered'] = ok
        s.shot('g0-enter')

        def step(name, *keys):
            stop_check()
            for k in keys:
                s.live(f'key {k}', 'sleep 1.2')
            s.live('sleep 1')
            s.shot(name)
            q = s.mem.squads(men)
            res['steps'].append({'name': name, 'keys': list(keys), 'leader': q})
            log(name, keys, {i: v for i, v in q.items() if v})

        step('g1-hidden-1-g', '1', 'g')       # панель как при входе
        step('g2-space', 'space')             # показать / скрыть
        step('g3-1-g', '1', 'g')
        step('g4-2', '2')
        step('g5-u', 'u')
    finally:
        s.quit()
    for f in sorted(s.dir.glob('*.png')):
        shutil.copy(f, d / f.name)
    (d / 'result.json').write_text(json.dumps(res, indent=1))
    return res


if __name__ == '__main__':
    ids = sys.argv[1:] or ['g69-singles', 'g69-members', 'g69-limit']
    for i in ids:
        run(i)
