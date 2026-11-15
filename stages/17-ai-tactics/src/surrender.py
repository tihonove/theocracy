#!/usr/bin/env python3
"""Капитуляция против эталона (этап 17, критерий 3): своё войско против врага в провинции 25, покадровая запись людей,
счётчика капитуляции DAT_084ca13d, ГСЧ RandomServer и флагов боя из памяти игры (только чтение).

  python3 -I stages/17-ai-tactics/src/surrender.py probe                 # разведка: кто создаётся консолью (герой, испанцы)
  python3 -I stages/17-ai-tactics/src/surrender.py setup S10 [S1 S9 S19]  # старты: новая партия, killtribe 0, свои, Realm, start.tsg
  python3 -I stages/17-ai-tactics/src/surrender.py run C1 [C2 …] [--reps 1]
  python3 -I stages/17-ai-tactics/src/surrender.py summary               # → stages/17-ai-tactics/out/records/surrender.json
  python3 -I stages/17-ai-tactics/src/surrender.py manifest              # → stages/17-ai-tactics/out/manifest-scenarios.sha256

Старт (как stages/8-combat battles.py): Prophecy → провинция 25 → `killtribe 0` → свои `man <каста> 0 <n>` у точки L →
Realm → сохранение → work/17-ai-tactics/surrender/starts/<S>/start.tsg. Прогон: новый процесс игры (счётчик капитуляции
= 1 из .data, ГСЧ — зерно при Load Game) → Load → провинция 25 → враги консолью у точки R → запись по кадрам до конца боя
(«Battle situation end») или 90 с. Приказов нет.
"""
import argparse, hashlib, json, re, sys, time
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
from olib import *  # noqa

ROOT = WORK / 'surrender'
REC = REPO / 'stages/17-ai-tactics/out/records'
OUT = REPO / 'stages/17-ai-tactics/out'
L, R = (250, 470), (500, 470)

# старт: консольные команды своей стороны (каждая — у своей точки рядом с L)
STARTS = {
    'S1': ['man swordsman 0 1'],
    'S9': ['man swordsman 0 9'],
    'S10': ['man swordsman 0 10'],
    'SH11': ['hero 11 0'] * 11,
    'SH22': ['hero 11 0'] * 22,
}
# сценарий: (старт, команды врагов, описание). Мечник: HP 120, ATT 40, DEF 30; герой №11 (`hero 11 <племя>`, Spearman_Hero):
# у врага HP 230, ATT 76, DEF 59 (✅ разведка probe), у игрока — ATT 70 (✅ setup.json). R — ai.md §9, порог 10 (20 при
# герое у врага): мечники dP = dE = ⌊40·70/100⌋ = 28, ⌊120/28⌋ = 4; герои dP = ⌊70·41/100⌋ = 28, dE = ⌊76·41/100⌋ = 31,
# ⌊230/28⌋ = 8 → 11 героев: ⌊⌊2530/31⌋/8⌋ = 10; 22 героя: ⌊⌊5060/31⌋/8⌋ = 20.
CASES = {
    'C1': ('S10', ['man swordsman 1 1'], '10 мечников игрока против 1 мечника племени 1: R = 10 → «Enemy surrenders.» (ai.md «Что проверить» п. 6)'),
    'C2': ('S1', ['man swordsman 1 10'], '1 мечник игрока против 10 мечников племени 1: R = 0 → сдачи нет (п. 6)'),
    'C3': ('S9', ['man swordsman 1 1'], '9 мечников против 1: R = 9 — на единицу ниже порога 10'),
    'C4': ('SH11', ['hero 11 1'], '11 героев №11 игрока против героя №11 племени 1: R = 10, но у врага «особый» (герой) → порог 20, сдачи нет'),
    'C5': ('S10', ['man swordsman 6 1'], '10 мечников против 1 мечника испанцев (племя 6): R = 10, испанцы не сдаются'),
    'C6': ('SH22', ['hero 11 1'], '22 героя №11 против героя №11: R = 20 → порог «особого» достигнут, сдача'),
}
FIELDS = {'x', 'y', 'mode', 'status', 'doing', 'speed', 'st', 'mst', 'hp', 'mhp', 'att', 'matt', 'def', 'mdef', 'xp',
          'target', 'atkTarget', 'cooldown', 'tribe', 'caste', 'appeared', 'building', 'dir', 'poisoned', 'bonus', 'lead',
          'nitems', 'stun', 'frame', 'endFrame', 'leader'}


def probe(cmds):
    """Разведка: герой и испанцы консолью — каста, племя, характеристики (память)."""
    D = ROOT / 'probe'
    D.mkdir(parents=True, exist_ok=True)
    s = Session('s17-surr-probe', scen=('menu', 'prophecy', 'province'))
    out = {}
    try:
        m = s.mem
        s.console('killtribe 0', at=(400, 300))
        s.live('sleep 2')
        for k, cmd in enumerate(cmds):
            before = set(m.men())
            txt = s.console(cmd, None, at=(L[0] + 60 * k, L[1]))
            new = sorted(set(m.men()) - before)
            out[cmd] = dict(console=txt, men=m.men(set(new)))
            log(cmd, txt, out[cmd]['men'])
        out['glob'] = m.glob()
        txt = s.since()
        out['log'] = [l for l in s.log().splitlines() if re.search(r'surrender|Battle|created', l)]
    finally:
        s.quit()
    (D / f'probe-{int(time.time())}.json').write_text(json.dumps(out, indent=1, ensure_ascii=False))


def setup(sid):
    own = STARTS[sid]
    D = ROOT / 'starts' / sid
    D.mkdir(parents=True, exist_ok=True)
    s = Session(f's17-{sid}-setup', scen=('menu', 'prophecy', 'province'))
    try:
        m = s.mem
        s.console('killtribe 0', at=(400, 300))
        s.live('sleep 3')
        idx = []
        for k, cmd in enumerate(own):
            before = set(m.men())
            s.console(cmd, 'created' if cmd.startswith('man ') else None, at=(L[0] - 30 * (k % 5), L[1] - 20 * (k // 5)))
            new = sorted(set(m.men()) - before)
            if not new:
                raise RuntimeError(f'никто не создан: {cmd}')
            idx += new
        men = m.men(set(idx))
        s.shot('setup', park=(700, 590))
        put(s.dir / 'setup.png', D / 'setup.png')
        s.to_realm()
        put(s.save(0), D / 'start.tsg')
        (D / 'setup.json').write_text(json.dumps(dict(id=sid, own=idx, men=men, run=str(s.dir.relative_to(MAIN))),
                                                  indent=1, ensure_ascii=False))
        log(sid, 'свои', idx)
    finally:
        s.quit()


def run(cid, rep):
    sid, foe, desc = CASES[cid]
    sj = json.loads((ROOT / 'starts' / sid / 'setup.json').read_text())
    own = sj['own']
    D = ROOT / cid / f'rep{rep}'
    if D.exists():
        shutil.rmtree(D)
    D.mkdir(parents=True)
    put(ROOT / 'starts' / sid / 'start.tsg', D / 'in' / 'save00.tsg')
    s = Session(f's17-{cid}-r{rep}', scen=('menu',), saves=D / 'in')
    meta = dict(case=cid, battle=cid, rep=rep, desc=desc, start=f'surrender/starts/{sid}/start.tsg', startId=sid, own=own)
    tr = None
    try:
        m = s.mem
        s.load(0)
        meta['globLoad'] = m.glob()
        s.to_province()
        meta['globEnter'] = m.glob()
        known = set(m.men())
        tr = Tracer(m, D / 'trace.jsonl', idx=set(own), fields=FIELDS, period=0.001, known=known)
        meta['spawn'] = []
        s.mark()
        for k, cmd in enumerate(foe):
            at = (R[0] - 40 * k, R[1] - 25 * k)
            f0 = m.frame()
            try:
                txt = s.console(cmd, 'created' if cmd.startswith('man ') else None, at=at)
            except RuntimeError:
                # сдача в первый же кадр: «Hide console.» печатается в одной строке с «Frame Left To View Battlestat»,
                # wait_log её не видит — консоль на деле закрыта
                # (С6: консоль после сдачи не закрылась вовсе — запись людей от этого не зависит)
                if 'Hide console' not in s.since() and 'surrenders.' not in s.since():
                    raise
                txt = [l.split('console| ', 1)[1] for l in s.since().splitlines() if 'console| ' in l]
            meta['spawn'].append(dict(cmd=cmd, screen=list(at), frameBefore=f0, frameAfter=m.frame(), console=txt))
        meta['foe'] = sorted(set(m.men()) - known)
        ok = s.live('wait_log "Battle situation end" 90')
        meta['battleEndLog'] = ok
        meta['frameBattleEndSeen'] = m.frame()
        s.live('sleep 1')
        tr.stop()
        tr = None
        s.shot('end')
        txt = s.since()
        meta['log'] = [l for l in txt.splitlines() if re.search(r'Battle|GAME OVER|surrender|created|Died', l)]
        meta['ok'] = True
    except Exception as e:  # noqa
        meta['ok'] = False
        meta['error'] = str(e)
        log('ОШИБКА', cid, rep, e)
        if tr:
            tr.stop()
    finally:
        s.quit()
    for f in ('end.png', 'game.log', 'game.tlog'):
        if (s.dir / f).exists():
            put(s.dir / f, D / f)
    meta['run'] = str(s.dir.relative_to(MAIN))
    if (D / 'trace.jsonl').exists() and meta.get('foe'):
        meta.update(analyse(D / 'trace.jsonl', own, meta['foe']))
    (D / 'meta.json').write_text(json.dumps(meta, indent=1, ensure_ascii=False))
    log(cid, rep, {k: meta.get(k) for k in ('ok', 'frameOrder', 'checks', 'surrenderFrame', 'missing', 'error')})
    return meta


def dead(v):
    return v['hp'] <= 0 or v['doing'] in (2, 10)


FIGHTER = {0, 1, 2, 3, 4, 6, 10, 13, 16, 17, 18, 26, 27, 33, 34, 35, 36, 37, 38, 39, 40}  # vslot2 касты (castes.gen.ts) — для отчёта


def ratio(men, player=0):
    """R по ai.md §9 (cProvince::Do 0x81da420) — для отчёта; проверяет порт (battle.ts surrenderFrame)."""
    S = {True: [0, 0, 0, 0], False: [0, 0, 0, 0]}
    alive, strong = {}, False
    for v in men.values():
        if v['tribe'] >= 8 or v['hp'] <= 0 or v['doing'] in (2, 10):  # +0x11c (piVar[0x47])
            continue
        alive[v['tribe']] = alive.get(v['tribe'], 0) + 1
        if v['tribe'] != player and v['caste'] in (33, 34, 35):
            strong = True
        if v['caste'] in FIGHTER:
            s = S[v['tribe'] == player]
            s[0] += v['hp']; s[1] += v['att']; s[2] += v['def']; s[3] += 1
    p, e = S[True], S[False]
    main = max((t for t in alive if t != player), key=lambda t: alive[t], default=None)
    out = dict(sumP=p, sumE=e, main=main, strong=strong, R=None)
    if p[3] and e[3]:
        dP = (p[1] // p[3]) * (100 - e[2] // e[3]) // 100
        dE = (e[1] // e[3]) * (100 - p[2] // p[3]) // 100
        if dP and dE and e[0] // dP:
            out['R'] = (p[0] // dE) // (e[0] // dP)
    return out


def analyse(path, own, foe):
    """Кадр появления врагов, кадры проверок (счётчик вырос: новый trunc(20 + 31·Rnd)), кадр смены племени (сдача)."""
    rows = [json.loads(l) for l in open(path)]
    fs = [r['f'] for r in rows]
    order = next((r['f'] for r in rows if any(str(i) in r['men'] and not dead(r['men'][str(i)]) for i in foe)), None)
    checks, prev = [], None
    for r in rows:
        if prev is not None and r['surr'] > prev['surr']:
            checks.append(dict(f=r['f'], gap=r['f'] - prev['f'], before=prev['surr'], after=r['surr'], rng=r['rng'], rngPrev=prev['rng']))
        prev = r
    for c in checks:  # люди — кадр перед проверкой (в кадре проверки сдавшийся уже переведён: племя, каста, HP)
        c.update(ratio(next(r for r in rows if r['f'] == c['f'] - 1)['men']))
    # сдача — смена племени живого человека (после выхода в Realm номера переиспользуются — только пока бой идёт)
    tribe0, surr, prevm = {}, None, {}
    for r in rows:
        if r.get('prov') and not r['prov']['battleSituation'] and r['f'] > (order or 0) + 1:
            break
        for i, v in r['men'].items():
            if i not in tribe0:
                tribe0[i] = v['tribe']
            elif surr is None and v['tribe'] != tribe0[i] and i in prevm and not dead(prevm[i]):
                surr = dict(f=r['f'], man=int(i), was=tribe0[i], now=v['tribe'], caste=v['caste'])
        prevm = r['men']
    return dict(frameFirst=fs[0], frameLast=fs[-1], frameOrder=order, checks=checks, surrenderFrame=surr['f'] if surr else None,
                surrender=surr, missing=fs[-1] - fs[0] + 1 - len(fs))


def summary():
    """Сжатые срезы для тестов без эталона: по сценарию — старт, враги, кадры с проверками (люди: племя, каста, HP, ATT, DEF
    и максимумы, живость), счётчик и ГСЧ по кадрам."""
    out = {}
    for cid in CASES:
        for D in sorted((ROOT / cid).glob('rep*')) if (ROOT / cid).exists() else []:
            if not (D / 'meta.json').exists():
                continue
            mm = json.loads((D / 'meta.json').read_text())
            if not mm.get('ok') or not (D / 'trace.jsonl').exists():
                continue
            rows = [json.loads(l) for l in open(D / 'trace.jsonl')]
            mm.update(analyse(D / 'trace.jsonl', mm['own'], mm['foe']))
            (D / 'meta.json').write_text(json.dumps(mm, indent=1, ensure_ascii=False))
            keep = {c['f'] for c in mm['checks']} | {c['f'] - 1 for c in mm['checks']}
            if mm['surrenderFrame']:
                keep |= {mm['surrenderFrame'] - 1, mm['surrenderFrame']}
            keep.add(mm['frameOrder'])
            slim = []
            for r in rows:
                row = dict(f=r['f'], surr=r['surr'], rng=r['rng'], prov=r.get('prov'))
                if r['f'] in keep:
                    row['men'] = {i: {k: v[k] for k in ('tribe', 'caste', 'hp', 'mhp', 'att', 'matt', 'def', 'mdef', 'doing', 'status', 'mode')}
                                  for i, v in r['men'].items()}
                slim.append(row)
            out[f'{cid}/rep{mm["rep"]}'] = dict(case=cid, rep=mm['rep'], desc=mm['desc'], start=mm['startId'], own=mm['own'], foe=mm['foe'],
                                                spawn=mm['spawn'], frameOrder=mm['frameOrder'], checks=mm['checks'],
                                                surrender=mm['surrender'], log=mm.get('log'), battleEndLog=mm.get('battleEndLog'),
                                                missing=mm['missing'], rows=slim)
    REC.mkdir(parents=True, exist_ok=True)
    (REC / 'surrender.json').write_text(json.dumps(out, ensure_ascii=False, separators=(',', ':')) + '\n')
    for k, v in out.items():
        log(k, v['frameOrder'], [(c['f'], c['after']) for c in v['checks']], v['surrender'], v['missing'])


def manifest():
    lines = []
    for p in sorted(ROOT.rglob('*')):
        if p.is_file() and p.suffix in ('.tsg', '.jsonl', '.json', '.png', '.log', '.tlog') and '/in/' not in str(p):
            lines.append(f'{hashlib.sha256(p.read_bytes()).hexdigest()}  {p.relative_to(MAIN / "work")}')
    (OUT / 'manifest-scenarios.sha256').write_text('\n'.join(lines) + '\n')
    log(len(lines), 'файлов')


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('task', choices=['probe', 'setup', 'run', 'summary', 'manifest'])
    ap.add_argument('ids', nargs='*')
    ap.add_argument('--reps', type=int, default=1)
    ap.add_argument('--from-rep', type=int, default=1)
    a = ap.parse_args()
    if a.task == 'probe':
        stop_check(); probe(a.ids)
    elif a.task == 'setup':
        for sid in a.ids or list(STARTS):
            stop_check(); setup(sid)
    elif a.task == 'run':
        for cid in a.ids or list(CASES):
            for k in range(a.from_rep, a.from_rep + a.reps):
                stop_check(); run(cid, k)
    elif a.task == 'summary':
        summary()
    else:
        manifest()


if __name__ == '__main__':
    main()
