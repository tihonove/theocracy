#!/usr/bin/env python3
"""Полоса подсказок экрана Province Info в эталоне (этап 31, кусок Б): строка +0x78 по сетке точек и кадры полосы.

  ORACLE_LOCK_TIMEOUT=10800 stages/0-oracle/out/lock python3 -I stages/31-ui-tails-2/src/provinfo_help.py shoot [сцена…]
  python3 -I stages/31-ui-tails-2/src/provinfo_help.py manifest   # work/31-ui-tails-2/provinfo-help → out/manifest-provinfo-help.sha256

Province Info (FUN_0807b7e0) на время экрана ставит свою полосу в DAT_084c9134 (FUN_0818c8f0) и в своём цикле каждый кадр
кладёт в неё +0x78 = GetHelpText объекта под курсором (курсор сдвинулся или сообщений нет), +0x7c = 10. Сцены (состояния):
  new     — новая партия Prophecy, провинция 25, клавиша i (наместника нет);
  a5-on   — сохранение набора a5-new этапа 14 (work/14-panels/frames/a5-new/save.tsg: люди из консоли, наместник включён),
            Load → Realm → провинция 25 → i;
  a5-off  — там же кнопка наместника (0x2d, 0xf7) — выключен (окна работ нет);
  realm   — там же: OK → Realm (кнопка exit) → кнопка Info Realm → щелчок по провинции 25 (Info из Realm; наместник выключен).
В сценах new / a5-on / a5-off курсор обходит сетку экрана (шаг 16) — строка +0x78 в каждой точке (scan); затем кадры в точках
FRAMES (метки памяти до и после снимка: +0x78, +0x7c, +0x84 — «маятник», сообщения). Итог — work/31-ui-tails-2/provinfo-help/:
<сцена>.json {scene, points: [[x, y, строка | null], …]}, frames/*.png и frames/index.json.
"""
import json, hashlib, shutil, subprocess, sys, time
from pathlib import Path

HERE = Path(__file__).resolve().parent
REPO = HERE.parents[2]
MAIN = Path.home() / 'workspace/theocracy'
sys.path.insert(0, str(REPO / 'stages/24-ui-tails/src'))
import help_frames as hf  # noqa: E402  (помощники памяти и ввода этапа 24: Mem, live, shot, find_game_pid)

OUT = MAIN / 'work/31-ui-tails-2/provinfo-help'
FRAMES = OUT / 'frames'
MANIFEST = REPO / 'stages/31-ui-tails-2/out/manifest-provinfo-help.sha256'
STOP = MAIN / 'sprints/STOP'
A5_SAVE = MAIN / 'work/14-panels/frames/a5-new/save.tsg'
PROV_RCLICK = (421, 352)        # провинция 25 на карте Realm (этапы 6, 14)
REALM_INFO = (0xaf + 10, 13)    # кнопка Info Realm (5.raw в (0xaf, 3))
EXIT = (95, 13)                 # кнопка «в Realm» верхней полосы провинции (рецепт a5_gov этапа 14)
INFO_OK = (0x2a1 + 30, 12)      # OK Province Info (g1.raw в (0x2a1, 2))
GOV_BTN = (70, 262)             # кнопка наместника (govern0.raw в (0x2d, 0xf7))
GRID_X = range(8, 800, 16)
GRID_Y = range(8, 600, 16)
# кадры: сцена → [(метка, x, y)]; long — длинная строка: два кадра с паузой («маятник» +0x84)
FRAMES_AT = {
    'new': [('health', 100, 70), ('edu0', 720, 290), ('corn-slave', 172, 290), ('food-men', 600, 320), ('store', 600, 520),
            ('birth', 705, 72), ('limit', 498, 10), ('bld0', 80, 123), ('men0', 456, 123), ('bar', 400, 590), ('ok', 703, 12)],
    'a5-on': [('governor', 55, 257), ('jobs', 60, 330), ('edu0', 720, 290), ('jade-trash', 127 + 0x158 + 10, 260 + 0x13 + 5 * 0x1d + 8),
              ('food-men', 600, 320), ('men0', 456, 123)],
    'a5-off': [('governor', 55, 257), ('edu0', 720, 290), ('rest-slave', 127 + 0x23 + 10, 260 + 0x13 + 8 * 0x1d + 8), ('header', 150, 20)],
    'realm': [('edu0', 760, 300), ('health', 100, 70), ('store', 600, 520)],
}
LONG = {'new': ('food-men-long', 600, 320)}
INDEX = []


def log(*a):
    print(*a, flush=True)


def stop_check():
    if STOP.exists():
        txt = STOP.read_text().strip()
        if not txt or '31-ui-tails-2' in txt:
            sys.exit('STOP: стоп-файл, выходим')


class Session:
    def __init__(self, rid, scenarios, saves=None):
        if (hf.RUNS / rid).is_dir():
            shutil.rmtree(hf.RUNS / rid)
        OUT.mkdir(parents=True, exist_ok=True)
        outf = OUT / f'{rid}.session.out'
        cmd = [str(hf.ORACLE / 'run'), *scenarios, '--session', '--id', rid, '--mute', '--idle', '900', '--timeout', '7200']
        if saves:
            cmd += ['--saves', str(saves)]
        self.proc = subprocess.Popen(cmd, stdout=open(outf, 'w'), stderr=subprocess.STDOUT)
        t0 = time.time()
        while 'SESSION ' not in outf.read_text():
            if self.proc.poll() is not None or time.time() - t0 > 3600:
                raise RuntimeError(f'сеанс не открылся: {outf.read_text()[-2000:]}')
            time.sleep(1)
        pid = None
        for _ in range(40):
            pid = hf.find_game_pid()
            if pid:
                break
            time.sleep(0.5)
        self.mem = hf.Mem(pid)

    def do(self, *lines):
        if not hf.live(*lines):
            log('  сбой ввода:', lines[:3])

    def scan(self, scene):
        stop_check()
        pts = []
        for y in GRID_Y:
            for x in GRID_X:
                self.do(f'move {x} {y}', 'sleep 0.1')
                pts.append([x, y, self.mem.state().get('help')])
        (OUT / f'{scene}.json').write_text(json.dumps({'scene': scene, 'points': pts}, ensure_ascii=False))
        log(' ', scene, len(pts), 'точек,', len({p[2] for p in pts}), 'строк')

    def frame(self, scene, tag, x, y, settle=0.12):
        self.do(f'move {x - 2} {y}', 'sleep 0.3', f'move {x} {y}', f'sleep {settle}')
        a = self.mem.state()
        p = hf.shot(f'pi-{scene}-{tag}')
        b = self.mem.state()
        FRAMES.mkdir(parents=True, exist_ok=True)
        if p:
            png = f'{scene}-{tag}.png'
            shutil.copyfile(p, FRAMES / png)
            INDEX.append({'png': png, 'scene': scene, 'tag': tag, 'at': [x, y], 'before': a, 'after': b})
            log('   кадр', png, repr(a.get('help')), 'T', a.get('helpT'), 'same', a.get('same'), '→', b.get('same'), 'msgs', len(a.get('msgs') or []))

    def frames(self, scene):
        stop_check()
        for (tag, x, y) in FRAMES_AT.get(scene, []):
            self.frame(scene, tag, x, y)
        if scene in LONG:
            tag, x, y = LONG[scene]
            self.frame(scene, tag, x, y, settle=2.5)

    def close(self):
        hf.live('quit')
        try:
            self.proc.wait(180)
        except subprocess.TimeoutExpired:
            self.proc.kill()


def load_lines():
    return ['click 43 291', 'wait_log "^Load Game" 5', 'sleep 1.5', 'click 400 156', 'wait_log "^load: save/save00.tsg" 10',
            'wait_log "^Loading OK" 20', 'wait_log "Shell Changed to Realm Shell" 10', 'sleep 2',
            f'rclick {PROV_RCLICK[0]} {PROV_RCLICK[1]}', 'wait_log "Shell Changed to Province Shell" 30', 'sleep 1.5']


def scene_new(todo):
    s = Session('31-pi-new', ['menu', 'prophecy', 'province'])
    try:
        s.do('move 400 300', 'sleep 0.3', 'key i', 'sleep 1.5')
        if 'scan' in todo:
            s.scan('new')
        s.frames('new')
    finally:
        s.close()


def scene_a5(todo):
    d = OUT / 'in' / 'a5'
    d.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(A5_SAVE, d / 'save00.tsg')
    s = Session('31-pi-a5', ['menu'], d)
    try:
        s.do(*load_lines())
        s.do('move 400 300', 'sleep 0.3', 'key i', 'sleep 1.5')
        if 'scan' in todo:
            s.scan('a5-on')
        s.frames('a5-on')
        s.do(f'move {GOV_BTN[0]} {GOV_BTN[1]}', 'sleep 0.3', f'click {GOV_BTN[0]} {GOV_BTN[1]}', 'sleep 1')
        if 'scan' in todo:
            s.scan('a5-off')
        s.frames('a5-off')
        # Info из Realm: OK → Realm → Info → провинция 25
        s.do(f'move {INFO_OK[0]} {INFO_OK[1]}', 'sleep 0.3', f'click {INFO_OK[0]} {INFO_OK[1]}', 'sleep 1.5',
             f'move {EXIT[0]} {EXIT[1]}', 'sleep 0.3', f'click {EXIT[0]} {EXIT[1]}', 'wait_log "Shell (Changed|Restored) to Realm Shell" 30', 'sleep 2',
             f'move {REALM_INFO[0]} {REALM_INFO[1]}', 'sleep 0.3', f'click {REALM_INFO[0]} {REALM_INFO[1]}', 'sleep 0.8',
             f'move {PROV_RCLICK[0]} {PROV_RCLICK[1]}', 'sleep 0.3', f'click {PROV_RCLICK[0]} {PROV_RCLICK[1]}', 'sleep 1.5')
        s.frames('realm')
    finally:
        s.close()


def shoot(args):
    todo = set(args) or {'new', 'a5', 'scan'}
    if 'frames-only' in todo:
        todo.discard('scan')
    if FRAMES.is_dir() and 'scan' in todo:
        shutil.rmtree(FRAMES)
    if 'new' in todo:
        scene_new(todo)
    if 'a5' in todo:
        scene_a5(todo)
    old = json.loads((FRAMES / 'index.json').read_text()) if (FRAMES / 'index.json').exists() and 'scan' not in todo else []
    keep = [x for x in old if x['png'] not in {i['png'] for i in INDEX}]
    FRAMES.mkdir(parents=True, exist_ok=True)
    (FRAMES / 'index.json').write_text(json.dumps(keep + INDEX, ensure_ascii=False, indent=1))


def manifest():
    files = sorted(OUT.glob('*.json')) + (sorted(FRAMES.glob('*')) if FRAMES.is_dir() else [])
    lines = [f'{hashlib.sha256(p.read_bytes()).hexdigest()}  {p.relative_to(MAIN / "work")}' for p in files]
    MANIFEST.write_text('# полоса подсказок Province Info в эталоне (этап 31, кусок Б): src/provinfo_help.py shoot; пути от work/\n'
                        + '\n'.join(lines) + '\n')
    log(MANIFEST, len(lines))


if __name__ == '__main__':
    cmd, args = (sys.argv[1] if len(sys.argv) > 1 else ''), sys.argv[2:]
    if cmd == 'shoot':
        shoot(args)
    elif cmd == 'manifest':
        manifest()
    else:
        sys.exit(__doc__)
