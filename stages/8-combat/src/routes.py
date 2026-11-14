#!/usr/bin/env python3
"""Маршруты (критерий 7): человек идёт из A в B в провинции 25; время — в кадрах провинции, по счётчику кадров игры.

  python3 -I stages/8-combat/src/routes.py setup            # новая партия, консолью 8 человек разных каст, Realm, сохранение
  python3 -I stages/8-combat/src/routes.py run R1 [R2…] [--reps 3]   # каждый прогон: Load start.tsg → провинция → приказ → запись
  python3 -I stages/8-combat/src/routes.py summary          # → stages/8-combat/out/records/routes.json
  python3 -I stages/8-combat/src/routes.py list

Каждый прогон — отдельный сеанс эталона (блокировка этапа 0 на сеанс): Load слота 0 (start.tsg) → Realm → правый клик по
Halls of Freedom → провинция, вид 1 → калибровка (правый клик без выбранных: строка «Actual position … MM(x,y) PP(px,py)» —
смещение вида) → выбор человека рамкой (проверка: консоль maninfo, «Index : N») → [вид 2] → правый клик в цель →
запись по кадрам (olib.Tracer: счётчик кадров провинции 0x84ca135 и поля cMan из памяти игры) до остановки →
кадр → выход в Realm → сохранение after.tsg.
Записи: work/8-combat/routes/<маршрут>/rep<k>/{trace.jsonl, meta.json, *.png, after.tsg, game.log}.
"""
import argparse, json, re, sys, time
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
from olib import *  # noqa

ROOT = WORK / 'routes'
START = ROOT / 'start.tsg'
REC = REPO / 'stages/8-combat/out/records'

# setup: (метка, каста консоли, точка экрана вида 1 новой партии)
SPAWN = [('sw1', 'swordsman', (420, 400)), ('sw2', 'swordsman', (300, 400)), ('spy', 'spy', (540, 400)),
         ('slave1', 'slave', (300, 470)), ('archer', 'archer', (420, 470)), ('spear', 'spearman', (540, 470)),
         ('lama', 'lama', (660, 470)), ('slave2', 'slave', (180, 470))]

# маршрут: метка человека, вид цели, цель: ('cell', dx, dy) — клетка относительно A (вид 1) | ('scr', x, y) — точка экрана
ROUTES = {
    'R1': ('spy', 1, ('cell', -6, 0), 'прямо по ровному: 6 клеток по x влево (горизонталь экрана), разведчик (скорость 130)'),
    'R2': ('archer', 1, ('cell', -5, -5), 'по диагонали: (−5, −5), лучник'),
    'R3': ('slave1', 2, ('scr', 420, 205), 'вокруг постройки: из-под храма за храм (вид 2), раб'),
    'R4': ('spear', 2, ('scr', 385, 400), 'через лес (клетки скорости 60 %), копейщик'),
    'R5': ('sw1', 2, ('scr', 110, 240), 'длинный через карту в большой лес слева (вид 2), мечник'),
    'R6': ('spy', 2, ('scr', 330, 40), 'цель в воде (недостижима), разведчик'),
    'R7': ('sw2', 1, ('scr', 470, 535), 'цель на скалах внизу (занята/недостижима), мечник'),
    'R8': ('slave2', 2, ('scr', 195, 312), 'вход в здание: правый клик по Small Store (вид 2), раб'),
    'R9': ('sw1', 1, ('cell', 9, 0), 'цель занята (раб в колонне рабов): 9 клеток по x, мечник'),
    'R11': ('spy', 1, ('cell', -7, 0), 'цель — клетка под своим мечником sw2 (правый клик по человеку), разведчик'),
    'R10': ('spear', 1, ('cell', 7, 0), 'прямо 7 клеток по x вправо, путь закрыт (за x=132 не пройти), копейщик'),
}
FIELDS = {'x', 'y', 'mode', 'status', 'doing', 'speed', 'st', 'mst', 'hp', 'destX', 'destY', 'building', 'appeared',
          'dir', 'routePos', 'routeLen', 'caste', 'tribe'}
CAL = (400, 300)


def box_select(s, x, y):
    s.live(f'move {x - 22} {y - 48}', 'sleep 0.2', 'down', 'sleep 0.2', f'move {x} {y - 20}', 'sleep 0.2',
           f'move {x + 22} {y + 10}', 'sleep 0.3', 'up', 'sleep 0.5')


def maninfo_index(s):
    t = s.console('maninfo', 'Index', at=(700, 560))
    for l in t:
        m = re.search(r'Index : (\d+)', l)
        if m:
            return int(m.group(1))
    return None


def setup():
    ROOT.mkdir(parents=True, exist_ok=True)
    s = Session('s8-routes-setup', scen=('menu', 'prophecy', 'province'))
    try:
        m = s.mem
        men = {}
        for lab, caste, (x, y) in SPAWN:
            before = set(m.men())
            s.console(f'man {caste} 0 1', 'created', at=(x, y))
            new = sorted(set(m.men()) - before)
            v = m.men(set(new))
            men[lab] = dict(index=new[0], name=caste, screen=[x, y], **{k: v[new[0]][k] for k in ('x', 'y', 'caste', 'speed', 'hp', 'st')})
            log(lab, men[lab])
        s.shot('setup-men', park=(700, 590))
        put(s.dir / 'setup-men.png', ROOT / 'setup-men.png')
        s.to_realm()
        put(s.save(0), START)
        all_men = m.men()
        (ROOT / 'setup.json').write_text(json.dumps(dict(men=men, run=str(s.dir.relative_to(MAIN))), indent=1, ensure_ascii=False))
    finally:
        s.quit()
    put(s.dir / 'game.log', ROOT / 'setup-game.log')


def cell_to_screen(cal, cx, cy):
    """Вид 1: PP ≈ (32·x, 10·y) (разведка: MM = round(PP/32), round(PP/10)); экран = PP − смещение."""
    ox, oy = cal
    return round(32 * cx - ox), round(10 * cy - oy)


def run_route(rid, rep):
    lab, view, tgt, desc = ROUTES[rid]
    setupj = json.loads((ROOT / 'setup.json').read_text())
    man = setupj['men'][lab]
    idx = man['index']
    D = ROOT / rid / f'rep{rep}'
    D.mkdir(parents=True, exist_ok=True)
    tmp = D / 'in'
    tmp.mkdir(exist_ok=True)
    put(START, tmp / 'save00.tsg')
    s = Session(f's8-{rid}-r{rep}', scen=('menu',), saves=tmp)
    meta = dict(route=rid, rep=rep, desc=desc, man=man, start='routes/start.tsg', view=view, target=list(tgt))
    tr = None
    try:
        m = s.mem
        s.load(0)
        f_realm = m.frame()
        s.to_province()
        meta['frameEnter'] = f_realm + 1
        c = s.rclick_cell(*CAL)
        if not c:
            raise RuntimeError('нет калибровки')
        ox, oy = c[4] - CAL[0], c[5] - CAL[1]
        meta['calib'] = dict(click=list(CAL), td=list(c[:2]), mm=list(c[2:4]), pp=list(c[4:6]), offset=[ox, oy])
        cur = m.men({idx})[idx]
        sx, sy = cell_to_screen((ox, oy), cur['x'], cur['y'])
        got = None
        for dx, dy in ((0, 0), (0, -8), (8, 0), (-8, 0), (0, 8)):
            box_select(s, sx + dx, sy + dy)
            got = maninfo_index(s)
            if got == idx:
                break
        meta['selected'] = got
        if got != idx:
            raise RuntimeError(f'не выбран {idx}: maninfo {got}')
        tr = Tracer(m, D / 'trace.jsonl', idx={idx}, fields=FIELDS, period=0.001)
        time.sleep(0.3)
        if tgt[0] == 'cell':
            a = m.men({idx})[idx]
            tx, ty = cell_to_screen((ox, oy), a['x'] + tgt[1], a['y'] + tgt[2])
        else:
            tx, ty = tgt[1], tgt[2]
        if view == 2:
            s.mark()
            s.live('click 186 13', 'wait_log "Set View 2" 5', 'sleep 1.5')
            s.mark()
            s.live(f'move {tx} {ty}', 'sleep 0.3', f'rclick {tx} {ty}', 'sleep 0.3')
            meta['click'] = [tx, ty]
        else:
            cc = s.rclick_cell(tx, ty)
            meta['click'] = [tx, ty]
            meta['clickCell'] = list(cc[2:4]) if cc else None
        meta['frameClick'] = m.frame()
        # ждать остановки: режим 6 (Rest) 45 кадров подряд после приказа, или вошёл в здание, или 150 с
        t0 = time.time()
        moved, still = False, 0
        last = m.frame()
        lastpos, lastmove = None, last
        while time.time() - t0 < 150:
            v = m.men({idx}).get(idx)
            f = m.frame()
            if v is None:
                break
            if v['mode'] != 6 or v['building']:
                moved = True
            if (v['x'], v['y']) != lastpos:
                lastpos, lastmove = (v['x'], v['y']), f
            if moved and f - lastmove > 150:
                meta['stuck'] = True
                break
            if moved and (v['building'] or not v['appeared']):
                s.wait_frames(10)
                break
            if moved and v['mode'] == 6:
                if f != last:
                    still += f - last
                if still >= 45:
                    break
            else:
                still = 0
            last = f
            time.sleep(0.02)
        tr.stop()
        tr = None
        s.shot('end', park=(700, 590))
        if view == 2:
            s.shot('end-v2', park=(700, 590))
        s.to_realm()
        put(s.save(1), D / 'after.tsg')
        meta['ok'] = True
    except Exception as e:  # noqa
        meta['ok'] = False
        meta['error'] = str(e)
        log('ОШИБКА', rid, rep, e)
        if tr:
            tr.stop()
    finally:
        s.quit()
    for f in ('end.png', 'game.log'):
        if (s.dir / f).exists():
            put(s.dir / f, D / f)
    meta['run'] = str(s.dir.relative_to(MAIN))
    meta.update(analyse(D / 'trace.jsonl', idx) if (D / 'trace.jsonl').exists() else {})
    (D / 'meta.json').write_text(json.dumps(meta, indent=1, ensure_ascii=False))
    log(rid, rep, {k: meta.get(k) for k in ('ok', 'frameOrder', 'frameArrive', 'frames', 'from', 'to', 'dest', 'missing')})
    return meta


def analyse(path, idx):
    rows = [json.loads(l) for l in open(path)]
    seq = [(r['f'], r['men'].get(str(idx))) for r in rows if r['men'].get(str(idx))]
    if not seq:
        return {}
    f0 = seq[0][0]
    order = next((f for f, v in seq if v['mode'] != 6 or v['destX'] != -1), None)
    arrive = None
    if order is not None:
        for f, v in seq:
            if f > order and (v['mode'] == 6 or v['building'] or not v['appeared']):
                arrive = f
                break
    path_ = []
    for f, v in seq:
        p = (v['x'], v['y'])
        if not path_ or path_[-1][1:3] != list(p):
            path_.append([f, v['x'], v['y'], v['speed'], v['st']])
    vo = dict(seq)[order] if order else {}
    fs = [f for f, _ in seq]
    last = seq[-1][1]
    moves = [p[0] for p in path_[1:]]
    return dict(frameFirst=f0, frameOrder=order, frameArrive=arrive, frameLast=seq[-1][0],
                lastMove=moves[-1] if moves else None, final=[last['x'], last['y'], last['mode'], last['status']],
                frames=(arrive - order) if (order and arrive) else None,
                start=[seq[0][1]['x'], seq[0][1]['y']], dest=[vo.get('destX'), vo.get('destY')],
                to=[dict(seq)[arrive]['x'], dict(seq)[arrive]['y']] if arrive else None,
                building=dict(seq)[arrive]['building'] if arrive else None,
                missing=(fs[-1] - fs[0] + 1 - len(fs)), path=path_)


def summary():
    out = {}
    for rid in ROUTES:
        reps = []
        for D in sorted((ROOT / rid).glob('rep*')):
            mj = D / 'meta.json'
            if mj.exists():
                mm = json.loads(mj.read_text())
                if (D / 'trace.jsonl').exists():
                    mm.update(analyse(D / 'trace.jsonl', mm['man']['index']))
                    mj.write_text(json.dumps(mm, indent=1, ensure_ascii=False))
                reps.append({k: mm.get(k) for k in ('rep', 'ok', 'frameEnter', 'frameOrder', 'frameArrive', 'frames', 'start',
                                                     'dest', 'to', 'building', 'missing', 'click', 'clickCell', 'frameLast', 'lastMove', 'final',
                                                     'stuck', 'path', 'error')})
        lab, view, tgt, desc = ROUTES[rid]
        out[rid] = dict(desc=desc, man=json.loads((ROOT / 'setup.json').read_text())['men'][lab], view=view, reps=reps)
    REC.mkdir(parents=True, exist_ok=True)
    (REC / 'routes.json').write_text(json.dumps(out, ensure_ascii=False, separators=(',', ':')) + '\n')
    for rid, r in out.items():
        log(rid, r['desc'], [(x.get('frames'), x.get('to'), x.get('missing')) for x in r['reps']])


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('task', choices=['setup', 'run', 'summary', 'list'])
    ap.add_argument('ids', nargs='*')
    ap.add_argument('--reps', type=int, default=3)
    ap.add_argument('--from-rep', type=int, default=1)
    a = ap.parse_args()
    if a.task == 'setup':
        setup()
    elif a.task == 'run':
        for rid in a.ids or list(ROUTES):
            for k in range(a.from_rep, a.from_rep + a.reps):
                stop_check()
                run_route(rid, k)
    elif a.task == 'summary':
        summary()
    else:
        for k, v in ROUTES.items():
            print(k, v)


if __name__ == '__main__':
    main()
