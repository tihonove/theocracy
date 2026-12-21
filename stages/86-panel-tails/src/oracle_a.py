#!/usr/bin/env python3
"""Этап 86, часть А: идёт ли игра под открытым Province Info у оригинала.

  ORACLE_LOCK_TIMEOUT=10800 python3 -I stages/86-panel-tails/src/oracle_a.py [--tag T] [--hold С]

Живой сеанс эталона (out/run menu prophecy --session --soundlog; блокировку берёт сам `out/run`): Ok заставки → своя
провинция (новая партия Prophecy); счётчики читаются из памяти процесса игры (/proc/<pid>/mem):
  pf  — счётчик кадров провинции *(int*)0x84ca135 (cProvince::Do делает ++ в начале кадра; этап 0, «Журнал звуков»);
  rnd — RandomServer.count *(int*)0x8598718 (сколько чисел выдал ГСЧ игры);
  day — дата Realm (realm 0x85c0b74 → +0x83c: год·365 + месяц·20 + день).
Точки: провинция идёт (t0, t0 + 3 с) → клавиша i (Province Info) → через 1 с и через --hold с под окном → OK окна →
через 1 с и 3 с после закрытия. Затем то же из Realm не снимается (✅ этап 14: окно запирает время Realm).
Итог — work/86-panel-tails/oracle-a/<tag>.json (+ кадры и sound.log прогона); манифест sha256 — out/manifest-a.sha256.
"""
import argparse, hashlib, json, os, shutil, struct, subprocess, sys, time
from pathlib import Path

HERE = Path(__file__).resolve().parent
REPO = HERE.parents[2]
MAIN = Path.home() / 'workspace/theocracy'
ORACLE = MAIN / 'stages/0-oracle/out'
CHROOT = MAIN / 'work/0-oracle/chroot'
WORK = MAIN / 'work/86-panel-tails/oracle-a'
STOP = MAIN / 'sprints/STOP'
MANIFEST = REPO / 'stages/86-panel-tails/out/manifest-a.sha256'

OK = (464, 537)                 # Ok заставки Prophecy (этап 78, oracle48)
INFO_OK = (0x2a1 + 30, 2 + 10)  # OK Province Info (g1.raw в (0x2a1, 2); этап 78)
PARK = (700, 590)               # курсор на нижней полосе
PF, RND, REALM = 0x84ca135, 0x8598718, 0x85c0b74


def find_game_pid():
    for d in os.listdir('/proc'):
        if not d.isdigit():
            continue
        try:
            if open(f'/proc/{d}/comm').read().strip() == 'theocracy.real' and os.readlink(f'/proc/{d}/root') == str(CHROOT):
                return int(d)
        except OSError:
            pass
    return None


class Mem:
    def __init__(self, pid):
        self.f = os.open(f'/proc/{pid}/mem', os.O_RDONLY)

    def i32(self, a):
        return struct.unpack('<i', os.pread(self.f, 4, a))[0]

    def u16(self, a):
        return struct.unpack('<H', os.pread(self.f, 2, a))[0]

    def snap(self, name, t0):
        realm = struct.unpack('<I', os.pread(self.f, 4, REALM))[0]
        day = -1
        if realm:
            b = os.pread(self.f, 8, realm + 0x83c)
            y, m, d = struct.unpack('<HBB', b[:4])  # cTomyTime: год (u16), месяц, день ❓ раскладка — только для сравнения до/после
            day = y * 365 + m * 20 + d
        return {'at': name, 't': round(time.monotonic() - t0, 3), 'pf': self.i32(PF), 'rnd': self.i32(RND), 'dayRaw': day}


def live(*cmds):
    r = subprocess.run([str(ORACLE / 'input'), '--live', *cmds], capture_output=True, text=True)
    if r.returncode != 0:
        raise RuntimeError(f'live {cmds}: {r.stdout} {r.stderr}')
    return r.stdout


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--tag', default=time.strftime('%Y%m%d-%H%M%S'))
    ap.add_argument('--hold', type=float, default=10.0)
    a = ap.parse_args()
    if STOP.exists():
        sys.exit('STOP')
    WORK.mkdir(parents=True, exist_ok=True)
    env = dict(os.environ, ORACLE_LOCK_TIMEOUT=os.environ.get('ORACLE_LOCK_TIMEOUT', '10800'))
    sess = subprocess.Popen([str(ORACLE / 'run'), 'menu', 'prophecy', '--session', '--soundlog', '--idle', '120',
                             '--id', f'86a-{a.tag}'], stdout=subprocess.PIPE, text=True, env=env)
    run_dir = None
    for line in sess.stdout:
        if line.startswith('SESSION '):
            run_dir = Path(line.split(' ', 1)[1].strip())
            break
    if not run_dir:
        sess.wait()
        sys.exit(f'сеанс не открылся (код {sess.returncode})')
    out = {'tag': a.tag, 'hold': a.hold, 'run': str(run_dir), 'points': []}
    try:
        live(f'click {OK[0]} {OK[1]}', 'wait_log "Shell Changed to Province Shell" 30', f'move {PARK[0]} {PARK[1]}', 'sleep 2')
        pid = find_game_pid()
        if not pid:
            raise RuntimeError('нет процесса игры')
        m = Mem(pid)
        t0 = time.monotonic()
        pts = out['points']
        pts.append(m.snap('province', t0)); time.sleep(3)
        pts.append(m.snap('province+3s', t0))
        live('key i', 'sleep 1')
        pts.append(m.snap('info+1s', t0))
        live('shot info-open')
        time.sleep(a.hold)
        pts.append(m.snap(f'info+{1 + a.hold:g}s', t0))
        live('shot info-held', f'move {INFO_OK[0]} {INFO_OK[1]}', 'sleep 0.3', f'click {INFO_OK[0]} {INFO_OK[1]}', 'sleep 1')
        pts.append(m.snap('closed+1s', t0)); time.sleep(3)
        pts.append(m.snap('closed+4s', t0))
        live('shot closed')
    finally:
        try:
            live('quit')
        except Exception as e:  # noqa: BLE001
            print('quit:', e, file=sys.stderr)
        sess.wait(timeout=120)
    dst = WORK / a.tag
    if dst.exists():
        shutil.rmtree(dst)
    shutil.copytree(run_dir, dst, ignore=shutil.ignore_patterns('gmon.out', 'strace'))
    (dst / 'points.json').write_text(json.dumps(out, ensure_ascii=False, indent=1))
    lines = []
    for f in sorted(dst.rglob('*')):
        if f.is_file():
            lines.append(f'{hashlib.sha256(f.read_bytes()).hexdigest()}  {f.relative_to(MAIN)}')
    old = MANIFEST.read_text().splitlines() if MANIFEST.exists() else []
    keep = [x for x in old if f'/oracle-a/{a.tag}/' not in x]
    MANIFEST.write_text('\n'.join(keep + lines) + '\n')
    print(json.dumps(out, ensure_ascii=False, indent=1))


if __name__ == '__main__':
    main()
