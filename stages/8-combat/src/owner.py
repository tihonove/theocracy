#!/usr/bin/env python3
"""Досъёмка (кусок З2): смена владельца провинции — Province_ChangeOwner 0x81d6570 в конце боя (FUN_081d7e40: «свои
есть, провинция чужая» → Province_ChangeOwner(this, игрок, 1)).

  node --import ./register.mjs owner_save.ts ~/workspace/theocracy/work/8-combat/battles/B1/start.tsg \\
       ~/workspace/theocracy/work/8-combat/owner/start.tsg          # старт (кодек порта)
  python3 -I stages/8-combat/src/owner.py run [--rep 1]

Старт — battles/B1/start.tsg (свой мечник №280 в провинции 25) + игроку отдана провинция 32 (owner_save.ts: иначе после
потери 25 — сразу GAME OVER и сохранить нельзя). Поход через Realm у эталона не снимается (кнопки панели каравана не
нажимаются — scenarios.md), в чужую провинцию с Realm не войти (первая попытка), поэтому снимается обратное направление —
провинция игрока уходит врагу: Load → провинция 25 → консолью враг-мечник (племя 1) вдали от своего → `killtribe 0`
(подмостки: свои погибли) → 50 кадров без людей игрока → конец боя → FUN_081c94c0: бойцы только у племени 1 →
Province_ChangeOwner(this, 1, 1) → окно итогов → Ok → Realm → сохранить в слот 1 → after.tsg (владелец, здания,
драгоценности, люди). Запись: trace.jsonl (люди по кадрам), blds.jsonl (племя зданий и флаги провинции по кадрам).
"""
import argparse, json, re, sys, time
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
from olib import *  # noqa
from capture2 import BldTracer  # noqa

ROOT = WORK / 'owner'
START = ROOT / 'start.tsg'
OWN = 280
FIELDS = {'x', 'y', 'mode', 'status', 'doing', 'hp', 'st', 'tribe', 'caste', 'building', 'xp'}
FOE_AT = (720, 520)       # правый нижний угол экрана, вдали от своего (как capture2.py)


def run(rep):
    D = ROOT / f'rep{rep}'
    if D.exists():
        shutil.rmtree(D)
    D.mkdir(parents=True)
    put(START, D / 'in' / 'save00.tsg')
    s = Session(f's8-owner-r{rep}', scen=('menu',), saves=D / 'in')
    meta = dict(scenario='owner', rep=rep, start='owner/start.tsg', own=OWN)
    tr = bt = None
    try:
        m = s.mem
        s.load(0)
        s.shot('realm', park=REALM_PARK)
        s.mark()
        meta['frameBefore'] = m.frame()
        s.to_province()
        meta['frameEnterSeen'] = m.frame()
        bt = BldTracer(m, D / 'blds.jsonl', period=0.001)
        known = set(m.men())
        tr = Tracer(m, D / 'trace.jsonl', idx={OWN}, fields=FIELDS, period=0.001, known=known)
        meta['prov0'] = m.prov()
        meta['buildings'] = {i: dict(name=b['name'], tribe=b['tribe']) for i, b in m.blds().items() if b['prov'] == bt.pptr}
        s.shot('province', park=(700, 590))
        meta['console'] = []
        s.console('man swordsman 1 1', 'created', at=FOE_AT)
        meta['console'].append(f'man swordsman 1 1 @ {FOE_AT}')
        meta['foe'] = sorted(set(m.men()) - known)
        tr.idx = set(tr.idx) | set(meta['foe'])
        meta['frameFoe'] = m.frame()
        s.live('sleep 1')
        # как capture2.py (killtribe 1): консоль закрывает сама игра при выходе в Realm — закрытие не проверяется
        s.mark()
        s.live('move 400 300', 'sleep 0.3', 'console', 'wait_log "Show console for editing" 4', 'sleep 0.3',
               'type killtribe 0', 'key Return', 'sleep 0.5', 'keydown Alt_L', 'key c', 'keyup Alt_L')
        meta['console'].append('killtribe 0 (консоль закрывает сама игра при выходе в Realm)')
        meta['frameKill'] = m.frame()
        meta['battleEnd'] = s.live('wait_log "Battle situation end" 60')  # журнал — с mark() перед killtribe
        meta['frameBattleEndSeen'] = m.frame()
        meta['provEnd'] = m.prov()
        s.live('wait_log "Shell Restored to Realm Shell" 20', 'sleep 1.5')
        tr.stop(); tr = None
        bt.stop(); bt = None
        s.shot('summary')
        meta['log'] = [l for l in s.since().splitlines() if re.search(r'Battle|GAME OVER|MESSAGE|Shell|surrender|WARNING|Died', l)]
        s.mark()
        s.live('click 400 423', 'sleep 2')
        s.shot('after-ok', park=REALM_PARK)
        txt = s.since()
        meta['logAfter'] = [l for l in txt.splitlines() if re.search(r'Battle|GAME OVER|MESSAGE|Shell|surrender|WARNING', l)]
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
    log({k: meta.get(k) for k in ('ok', 'error', 'battleEnd', 'log', 'logAfter', 'gameOver')})


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('task', choices=['run'])
    ap.add_argument('--rep', type=int, default=1)
    a = ap.parse_args()
    stop_check()
    run(a.rep)


if __name__ == '__main__':
    main()
