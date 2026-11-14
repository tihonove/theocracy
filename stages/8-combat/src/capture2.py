#!/usr/bin/env python3
"""Досъёмка критерия 9 (кусок В2): сдача игрока → здания врагу → захват здания своим бойцом (FUN_0809c890).

  python3 -I stages/8-combat/src/capture2.py surrender [--rep 1]

Сценарий (новая партия Prophecy, провинция 25; консоль — подмостки, всё записано в meta.json):
 1. `killtribe 0` — свои все погибли; `man slave 0 1` у (80,520) — у игрока один человек, бойцов нет.
 2. В одной консоли подряд: `man swordsman 1 1` у точки E (враг) → бой начинается, в тот же кадр «Player surrenders.»
    (бойцов у игрока нет, ai.md §капитуляция) → Province_TransferTribe(0 → 1): раб и здания — племени 1;
    сразу `man swordsman 0 1` у точки O (≈10 кадров спустя) — у игрока снова боец, бой не кончается.
 3. `killtribe 1` — враг и сдавшийся раб погибли; через 50 кадров «Battle situation end», владелец провинции прежний.
 4. Рамка вокруг своего мечника → правый клик по зданию племени 1 → боец доходит до здания → здание его (+0x3c = 0).
 5. Запись: люди (новые) по кадрам (`trace.jsonl`), племя всех зданий провинции и флаги провинции по кадрам
    (`blds.jsonl`); кадры экрана; Realm → `after.tsg`.
Записи: work/8-combat/capture/<сценарий>/rep<k>/.
"""
import argparse, json, re, sys, threading, time
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
from olib import *  # noqa

ROOT = WORK / 'capture'
REC = REPO / 'stages/8-combat/out/records'
FIELDS = {'x', 'y', 'mode', 'status', 'doing', 'hp', 'mhp', 'st', 'tribe', 'caste', 'building', 'target', 'atkTarget',
          'destX', 'destY', 'xp'}
SLAVE_AT = (80, 520)
FOE_AT = (720, 520)       # правый нижний угол экрана, вдали от пути к дворцу
TARGET = (440, 230)       # дворец (Palace, buildingByIndex 477), левый фасад
OWN_AT = (150, 470)
CAL = (400, 300)


class BldTracer:
    """По кадрам: племя (+0x3c) зданий провинции и флаги cProvince (owner, battleSituation, …). Только чтение."""

    def __init__(self, mem, path, period=0.003):
        self.mem, self.path, self.period = mem, Path(path), period
        p = mem.prov()
        self.pptr = p['ptr']
        self.ptrs = {}
        raw = mem.read(BLDS_ADDR, 4 * 0x2000)
        for i, b in enumerate(struct.unpack('<8192I', raw)):
            if b and mem.u32(b + 0x38) == self.pptr:
                self.ptrs[i] = b
        self.frames = {}
        self.ev = threading.Event()
        self.th = threading.Thread(target=self._run, daemon=True)
        self.th.start()

    def snap(self):
        t = {i: struct.unpack('<H', self.mem.read(b + 0x3c, 2))[0] for i, b in self.ptrs.items()}
        pr = {k: struct.unpack(fmt, self.mem.read(self.pptr + off, struct.calcsize(fmt)))[0]
              for k, (off, fmt) in PROV_FIELDS.items() if k not in ('viewX', 'viewY')}
        return t, pr

    def _run(self):
        while not self.ev.is_set():
            try:
                f1 = self.mem.frame()
                s = self.snap()
                f2 = self.mem.frame()
            except OSError:
                break
            if f1 == f2:
                self.frames[f1] = s
            time.sleep(self.period)

    def stop(self):
        self.ev.set()
        self.th.join(5)
        with open(self.path, 'w') as fo:
            for f in sorted(self.frames):
                t, pr = self.frames[f]
                fo.write(json.dumps({'f': f, 'tribe': t, 'prov': pr}, separators=(',', ':')) + '\n')
        return self.frames


def console_seq(s, steps):
    """Одна консоль, несколько команд подряд: steps = [(команда, (x, y))] — указатель переводится в точку перед Return."""
    s.mark()
    s.live(f'move {steps[0][1][0]} {steps[0][1][1]}', 'sleep 0.3', 'console', 'wait_log "Show console for editing" 4',
           'sleep 0.3')
    # все команды — одним вызовом (каждый вызов --live ≈ 0,3 с; второй человек должен появиться < 50 кадров после первого)
    f0 = s.mem.frame()
    acts = []
    for cmd, (x, y) in steps:
        acts += [f'move {x} {y}', f'type {cmd}', 'key Return']
    s.live(*acts)
    frames = [dict(cmd=cmd, screen=[x, y]) for cmd, (x, y) in steps]
    frames[0]['frameBeforeFirst'] = f0
    frames[-1]['frameAfterLast'] = s.mem.frame()
    s.live('sleep 0.5')
    for _ in range(4):
        s.live('keydown Alt_L', 'sleep 0.2', 'key c', 'sleep 0.2', 'keyup Alt_L')
        if s.live('wait_log "Hide console" 3'):
            break
    s.live('sleep 0.5')
    return frames


def box(s, x0, y0, x1, y1):
    s.live(f'move {x0} {y0}', 'sleep 0.2', 'down', 'sleep 0.2', f'move {(x0 + x1) // 2} {(y0 + y1) // 2}', 'sleep 0.2',
           f'move {x1} {y1}', 'sleep 0.3', 'up', 'sleep 0.5')


def surrender(rep):
    D = ROOT / 'surrender' / f'rep{rep}'
    if D.exists():
        shutil.rmtree(D)
    D.mkdir(parents=True)
    s = Session(f's8-cap-surr-r{rep}', scen=('menu', 'prophecy', 'province'))
    meta = dict(scenario='surrender', rep=rep, console=[])
    tr = bt = None
    try:
        m = s.mem
        c = s.rclick_cell(*CAL)
        meta['calib'] = dict(click=list(CAL), mm=list(c[2:4]), pp=list(c[4:6]), offset=[c[4] - CAL[0], c[5] - CAL[1]])
        known0 = set(m.men())
        s.console('killtribe 0', at=(400, 300))
        meta['console'].append('killtribe 0')
        s.live('sleep 1')
        s.console('man slave 0 1', 'created', at=SLAVE_AT)
        meta['console'].append(f'man slave 0 1 @ {SLAVE_AT}')
        slave = sorted(set(m.men()) - known0)
        meta['slave'] = slave
        s.shot('before', park=(700, 590))
        bt = BldTracer(m, D / 'blds.jsonl')
        meta['buildings'] = {i: dict(name=b['name'], at=[b['bx'], b['by']], wh=[b['bw'], b['bh']], tribe=b['tribe'])
                             for i, b in m.blds().items() if b['prov'] == bt.pptr}
        known = set(m.men())
        tr = Tracer(m, D / 'trace.jsonl', idx=set(slave), fields=FIELDS, period=0.001, known=known)
        s.mark()
        seq = console_seq(s, [('man swordsman 1 1', FOE_AT), ('man spy 0 1', OWN_AT)])
        meta['console'] += [f"{x['cmd']} @ {tuple(x['screen'])}" for x in seq]
        meta['spawn'] = seq
        new = m.men(set(m.men()) - known, fields={'tribe', 'caste', 'x', 'y'})
        meta['foe'] = [i for i, v in new.items() if v['tribe'] == 1 and v['caste'] == 26]
        meta['spy'] = [i for i, v in new.items() if v['tribe'] == 0 and v['caste'] == 31]
        s.live('sleep 1')
        meta['logSurrender'] = [l for l in s.since().splitlines() if re.search(r'surrender|Battle situation', l)]
        s.shot('after-surrender', park=(700, 590))
        meta['tribesAfterSurrender'] = {i: b['tribe'] for i, b in m.blds().items() if b['prov'] == bt.pptr}
        before = set(m.men())
        s.console('man swordsman 0 1', 'created', at=OWN_AT)
        meta['console'].append(f'man swordsman 0 1 @ {OWN_AT}')
        meta['own'] = sorted(set(m.men()) - before)
        tr.idx = set(tr.idx) | set(meta['own'])
        meta['prov'] = m.prov()
        # 4. свой мечник → правый клик по дворцу (племя 1); враг ещё жив (бой идёт), стоит в Guard у FOE_AT
        own = meta['own'][0]
        v = m.men({own})[own]
        ox, oy = meta['calib']['offset']
        sx, sy = 32 * v['x'] - ox, 10 * v['y'] - oy
        box(s, sx - 22, sy - 48, sx + 22, sy + 10)
        meta['ownAt'] = [v['x'], v['y'], sx, sy]
        s.shot('selected')
        tgt = TARGET
        s.mark()
        meta['frameOrderClick'] = m.frame()
        s.live(f'move {tgt[0]} {tgt[1]}', 'sleep 0.2', f'rclick {tgt[0]} {tgt[1]}', 'sleep 0.5')
        meta['frameOrderClickAfter'] = m.frame()
        meta['rclick'] = list(tgt)
        meta['rclickLog'] = [l for l in s.since().splitlines() if 'NAME' in l or 'Actual position' in l]
        t0 = time.time()
        pal = [i for i, b in meta['buildings'].items() if b['name'] == 'Palace'][0]
        while time.time() - t0 < 90:
            if m.blds()[pal]['tribe'] == 0:
                break
            time.sleep(0.2)
        meta['palaceTribe'] = m.blds()[pal]['tribe']
        meta['frameCaptureSeen'] = m.frame()
        s.live('sleep 2')
        s.shot('captured', park=(700, 590))
        meta['tribesAfterCapture'] = {i: b['tribe'] for i, b in m.blds().items() if b['prov'] == bt.pptr}
        # 5. враг погибает (подмостки) → конец боя → окно итогов → игра сама выходит в Realm
        s.mark()
        s.live('move 400 300', 'sleep 0.3', 'console', 'wait_log "Show console for editing" 4', 'sleep 0.3',
               'type killtribe 1', 'key Return', 'sleep 0.5', 'keydown Alt_L', 'key c', 'keyup Alt_L')
        meta['console'].append('killtribe 1 (консоль закрывает сама игра при выходе в Realm)')
        meta['battleEnd'] = s.live('wait_log "Battle situation end" 30')
        meta['frameBattleEndSeen'] = m.frame()
        s.live('wait_log "Shell Restored to Realm Shell" 20', 'sleep 1.5')
        tr.stop(); tr = None
        bt.stop(); bt = None
        s.shot('summary')
        s.live('click 400 423', 'sleep 2')
        s.shot('after-ok', park=REALM_PARK)
        txt = s.since()
        meta['logEnd'] = [l for l in txt.splitlines() if re.search(r'Battle|GAME OVER|MESSAGE|Shell|surrender|Died', l)]
        meta['gameOver'] = 'GAME OVER' in txt
        if not meta['gameOver']:
            put(s.save(1), D / 'after.tsg')
        meta['ok'] = True
    except Exception as e:  # noqa
        meta['ok'] = False
        meta['error'] = repr(e)
        log('ОШИБКА', e)
    finally:
        for t in (tr, bt):
            if t:
                t.stop()
        s.quit()
    for f in list(s.dir.glob('*.png')) + [s.dir / 'game.log']:
        if f.exists():
            put(f, D / f.name)
    meta['run'] = str(s.dir.relative_to(MAIN))
    (D / 'meta.json').write_text(json.dumps(meta, indent=1, ensure_ascii=False, default=str))
    log({k: meta.get(k) for k in ('ok', 'error', 'logSurrender', 'tribesAfterSurrender', 'palaceTribe', 'gameOver')})


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('task', choices=['surrender'])
    ap.add_argument('--rep', type=int, default=1)
    a = ap.parse_args()
    stop_check()
    if a.task == 'surrender':
        surrender(a.rep)


if __name__ == '__main__':
    main()
