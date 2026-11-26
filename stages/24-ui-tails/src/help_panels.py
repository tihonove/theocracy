#!/usr/bin/env python3
"""Строки подсказок под курсором на панелях провинции в эталоне — по памяти игры (этап 24, кусок В2).

  python3 -I stages/24-ui-tails/src/help_panels.py scan [сцена…]   # эталон (блокировку out/run берёт сам)
  python3 -I stages/24-ui-tails/src/help_panels.py frames [сцена…] # кадры полосы в точках src/help_panels_frames.json
  python3 -I stages/24-ui-tails/src/help_panels.py manifest         # work/24-ui-tails/help-panels → out/manifest-help-panels.sha256

Сцены повторяют наборы кадров этапа 14 (stages/14-panels/src/frames_buildings.py, frames_province.py — сохранения и точки
оттуда, под их манифестами): bld-a4-s6 / bld-a4-s3 — щелчок по каждой постройке (подходы hops, zoom), затем сетка построек
(b) и её вторая страница; a5-new — люди из консоли (группа, ведущий со строем, жрец, погонщик, Comm1 с предметами).
В каждой сцене курсор обходит сетку точек боковой панели (640…799 × 30…575, шаг 12) и для каждой читается строка полосы
DAT_084c9134 +0x78 (GetHelpText фокуса, цикл FUN_080bb590) — кадров не снимается. Итог — work/24-ui-tails/help-panels/<сцена>.json:
{scene, set, building | selection, points: [[x, y, строка | null], …]}.
"""
import json, hashlib, shutil, subprocess, sys, time
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import help_frames as hf  # noqa: E402  (помощники памяти и ввода — тот же этап)

REPO = HERE.parents[2]
MAIN = Path.home() / 'workspace/theocracy'
W14 = MAIN / 'work/14-panels'
OUT = MAIN / 'work/24-ui-tails/help-panels'
MANIFEST = REPO / 'stages/24-ui-tails/out/manifest-help-panels.sha256'
GRID_X = range(646, 800, 12)
GRID_Y = range(36, 576, 12)
PROV_RCLICK = (421, 352)
PARK = (700, 590)
NEAR = (160, 13)
FAR = (183, 13)
PYRAMIDS = (646 + 60, 36 + 0x17c + 10)   # переключатель страниц сетки (frames_province.py)
OK = (464, 537)
SAVES = {'bld-a4-s6': W14 / 'a4/saves/a4-s6/X.tsg', 'bld-a4-s3': W14 / 'a4/saves/a4-s3/X.tsg'}
S3_ONLY = {714, 889, 920, 922}
FRAMES_ONLY = False
FRAMES_INDEX = []
# кадры (режим frames): сцена → точки курсора (элемент с подсказкой; выбраны по записям scan)
FRAME_AT = {}          # в a4-s3 — постройки других типов, чем в a4-s6


def log(*a):
    print(*a, flush=True)


def load_lines():
    return ['click 43 291', 'wait_log "^Load Game" 5', 'sleep 1.5', 'click 400 156', 'wait_log "^load: save/save00.tsg" 10',
            'wait_log "^Loading OK" 20', 'wait_log "Shell Changed to Realm Shell" 10', 'sleep 2',
            f'rclick {PROV_RCLICK[0]} {PROV_RCLICK[1]}', 'wait_log "Shell Changed to Province Shell" 30', 'sleep 1.5']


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

    def scan(self, name, meta, gx=GRID_X, gy=GRID_Y):
        hf.stop_check()
        if FRAMES_ONLY:
            for (x, y) in FRAME_AT.get(name, []):
                self.frame(name, x, y)
            return
        pts = []
        for y in gy:
            for x in gx:
                self.do(f'move {x} {y}', 'sleep 0.12')
                pts.append([x, y, self.mem.state().get('help')])
        self.do(f'move {PARK[0]} {PARK[1]}', 'sleep 0.2')
        (OUT / f'{name}.json').write_text(json.dumps({'scene': name, **meta, 'points': pts}, ensure_ascii=False))
        log(' ', name, len(pts), 'точек,', len({p[2] for p in pts}), 'строк')

    def frame(self, name, x, y):
        """Кадр полосы с подсказкой под курсором (x, y): метки памяти до и после снимка (как help_frames.py)."""
        # подсказка поверх сообщения видна 10 кадров после сдвига курсора (FUN_080bb590) — снимок сразу (a5: подсказки обучения)
        self.do(f'move {x - 2} {y}', 'sleep 0.3', f'move {x} {y}', 'sleep 0.12')
        a = self.mem.state()
        p = hf.shot(f'hp-{name}-{x}-{y}')
        b = self.mem.state()
        d = OUT / 'frames'
        d.mkdir(parents=True, exist_ok=True)
        if p:
            png = f'{name}-{x}-{y}.png'
            shutil.copyfile(p, d / png)
            FRAMES_INDEX.append({'png': png, 'scene': name, 'at': [x, y], 'before': a, 'after': b})
            log('   кадр', png, repr(a.get('help')), 'same', a.get('same'), '→', b.get('same'))

    def close(self):
        hf.live('quit')
        try:
            self.proc.wait(180)
        except subprocess.TimeoutExpired:
            self.proc.kill()


def bld_set(name, only=None):
    t = json.loads((W14 / 'targets-bld.json').read_text())[name]
    d = OUT / 'in' / name
    d.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(SAVES[name], d / 'save00.tsg')
    s = Session(f'24-hp-{name}', ['menu'], d)
    try:
        s.do(*load_lines())
        if not t['panelOpen']:
            s.do('key space', 'sleep 0.3')
        near = False
        for b in t['blds']:
            for z in b.get('hops', []) + [b['zoom']]:
                if near:
                    s.do(f'click {FAR[0]} {FAR[1]}', 'sleep 0.6')
                s.do(f'click {NEAR[0]} {NEAR[1]}', 'sleep 0.5', f'move {z["x"]} {z["y"]}', 'sleep 0.3', f'click {z["x"]} {z["y"]}', 'sleep 1')
                near = True
            s.do(f'move {b["x"]} {b["y"]}', 'sleep 0.3', f'click {b["x"]} {b["y"]}', 'sleep 0.5')
            if not only or b['index'] in only:   # остальные — только подход: камера дальнего вида зависит от прошлой постройки
                s.scan(f'{name}-bld-{b["index"]}', {'set': name, 'building': b['index'], 'type': b['type']})
        if not only:
            s.do('key b', 'sleep 0.6')
            s.scan(f'{name}-build', {'set': name, 'build': 0})
            s.do(f'move {PYRAMIDS[0]} {PYRAMIDS[1]}', 'sleep 0.3', f'click {PYRAMIDS[0]} {PYRAMIDS[1]}', 'sleep 0.6')
            s.scan(f'{name}-build2', {'set': name, 'build': 1})
    finally:
        s.close()


def a5_new():
    sys.path.insert(0, str(REPO / 'stages/14-panels/src'))
    import frames_province as fp  # точки и команды набора a5-new этапа 14
    s = Session('24-hp-a5-new', ['menu', 'prophecy'])
    scenes = {'grp3', 'lead-sq', 'grp5', 'priest', 'driver', 'items'}
    try:
        s.do(f'click {OK[0]} {OK[1]}', 'wait_log "Shell Changed to Province Shell" 30', 'sleep 1.5', 'key space', 'sleep 0.3')
        lines = fp.a5_lines(fp.A5_NEW, 'moonpriest') + fp.a5_items(fp.A5_NEW['comm'])
        chunk = []
        for l in lines:
            if l.startswith('shot '):
                s.do(*chunk)
                chunk = []
                nm = l.split()[1]
                if nm in scenes:
                    s.scan(f'a5-new-{nm}', {'set': 'a5-new', 'selection': nm})
            else:
                chunk.append(l)
        if chunk:
            s.do(*chunk)
    finally:
        s.close()


def provexit():
    """Окно выхода из провинции с выключенной Emulate (люди племени 6 в провинции — консоль `man cortes 6 3`, рецепт этапа 14):
    новая партия → консоль → Escape → обход окна cVOProvExit (0x10b, 0xf2, 0x14d×0x74) с шагом 8."""
    sys.path.insert(0, str(REPO / 'stages/14-panels/src'))
    import frames_province as fp
    s = Session('24-hp-provexit', ['menu', 'prophecy'])
    try:
        s.do(f'click {OK[0]} {OK[1]}', 'wait_log "Shell Changed to Province Shell" 30', 'sleep 1.5', 'move 320 300', 'sleep 0.3', *fp.con('man cortes 6 3'))
        s.do('key Escape', 'sleep 1')
        s.scan('provexit-cortes', {'set': 'provexit', 'emulateOff': True}, range(0x10b + 4, 0x10b + 0x14d, 8), range(0xf2 + 4, 0xf2 + 0x74, 8))
        s.do('key Escape', 'sleep 0.5')
    finally:
        s.close()


def manifest():
    files = sorted(OUT.glob('*.json')) + sorted((OUT / 'frames').glob('*')) if (OUT / 'frames').is_dir() else sorted(OUT.glob('*.json'))
    lines = [f'{hashlib.sha256(p.read_bytes()).hexdigest()}  {p.relative_to(MAIN / "work")}' for p in files]
    MANIFEST.write_text('# строки подсказок панелей в эталоне (этап 24, кусок В2): src/help_panels.py scan; пути от work/\n' + '\n'.join(lines) + '\n')
    log(MANIFEST, len(lines))


if __name__ == '__main__':
    cmd, args = (sys.argv[1] if len(sys.argv) > 1 else ''), sys.argv[2:]
    if cmd == 'scan':
        todo = args or ['bld-a4-s6', 'bld-a4-s3', 'a5-new']
        for sc in todo:
            if sc == 'bld-a4-s6':
                bld_set('bld-a4-s6')
            elif sc == 'bld-a4-s3':
                bld_set('bld-a4-s3', S3_ONLY)
            elif sc == 'a5-new':
                a5_new()
            elif sc == 'provexit':
                provexit()
    elif cmd == 'frames':
        FRAMES_ONLY = True
        FRAME_AT.update(json.loads((HERE / 'help_panels_frames.json').read_text()))
        todo = args or ['bld-a4-s6', 'a5-new']
        for sc in todo:
            if sc == 'bld-a4-s6':
                bld_set('bld-a4-s6')
            elif sc == 'a5-new':
                a5_new()
            elif sc == 'provexit':
                provexit()
        (OUT / 'frames' / 'index.json').write_text(json.dumps(FRAMES_INDEX, ensure_ascii=False, indent=1))
    elif cmd == 'manifest':
        manifest()
    else:
        sys.exit(__doc__)
