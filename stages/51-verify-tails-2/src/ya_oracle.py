#!/usr/bin/env python3
"""Этап 51, кусок Я (критерий 15): FollowMaster «в отряде» — ягуары логова у хозяина ягуаров. Сцена эталона в формате
этапа 27 (trace.jsonl, rnd.jsonl, meta.json, start.tsg); порт сверяет её стендом port/tests/lib/magic-exact.ts.

  python3 -I stages/51-verify-tails-2/src/ya_oracle.py run [<сцена>…]   # съёмка (блокировка эталона — на сцену)
  python3 -I stages/51-verify-tails-2/src/ya_oracle.py list
  python3 -I stages/51-verify-tails-2/src/ya_oracle.py slice      # → stages/51-verify-tails-2/out/records-ya/ya51.json (в git)
  python3 -I stages/51-verify-tails-2/src/ya_oracle.py states     # → port/states/battles/ya51-*.json
  python3 -I stages/51-verify-tails-2/src/ya_oracle.py manifest   # → stages/51-verify-tails-2/out/manifest-part-ya.sha256
  python3 -I stages/51-verify-tails-2/src/ya_oracle.py check      # work/ против манифеста

Сцена: after.tsg сцены b-m2 этапа 41 (М2 выполнена, деревня 26 у игрока: 30 хозяев ягуаров, 114 ягуаров в их отрядах,
у части ягуары дальше JAGUARMAXDISTANCE от хозяина) → Load → правый щелчок по городу 26 на карте Realm → вход (своя
провинция, врагов нет: боевой ИИ не заводится, Comm1 не выбирается) → ждём (ветка отряда cMan_Jaguar::vslot52 ведёт
отставших к хозяину) → щелчок по хозяину и правый щелчок далеко (хозяин уходит; ягуары — следом) → ждём → выход.
Стенд — съёмщик этапа 27 (stages/27-verify-magic/src/magic_oracle.py: MagicTracer, Ctx, analyse) — модулем, не правится.
Память игры только читается.
"""
import hashlib, json, re, shutil, sys, time
from pathlib import Path

HERE = Path(__file__).resolve().parent
REPO = HERE.parents[2]
sys.path.insert(0, str(REPO / 'stages/27-verify-magic/src'))
import olib27  # noqa: E402
import magic_oracle as M  # noqa: E402

MAIN = olib27.MAIN
WY = MAIN / 'work/51-verify-tails-2/ya'
olib27.WORK = WY
M.OUT = WY / 'spells'
OUTD = REPO / 'stages/51-verify-tails-2/out'
RECS = OUTD / 'records-ya'
MANIFEST = OUTD / 'manifest-part-ya.sha256'
BM2 = MAIN / 'work/41-verify-tails/b/scenes/b-m2/after.tsg'
TOWN26 = (499, 357)     # город 26 на карте Realm (late_oracle.py towns(): крест провинции, y + 23)
BRIEF_OK = (463, 537)   # Ok окна миссии (late_oracle.py)
PROV = 26
JAGUAR, MOJ = 2, 29
log = olib27.log


def cdist(a, b):
    """FUN_080add00: dy = |Δy|/2, |dx − dy| + min(dx, dy)."""
    dx, dy = abs(a[0] - b[0]), abs(a[1] - b[1]) // 2
    return abs(dx - dy) + min(dx, dy)


def enter26(s):
    """Правый щелчок по городу 26; окно перед входом (если есть) — Ok."""
    s.mark()
    s.live(f'move {TOWN26[0]} {TOWN26[1]}', 'sleep 0.3', f'rclick {TOWN26[0]} {TOWN26[1]}')
    t0 = time.time()
    while time.time() - t0 < 30:
        out = s.since()
        if 'Shell Changed to Province Shell' in out:
            s.live('sleep 1')
            return out
        if 'LINES =' in out:
            s.live('sleep 1.5', f'move {BRIEF_OK[0]} {BRIEF_OK[1]}', 'sleep 0.3', f'click {BRIEF_OK[0]} {BRIEF_OK[1]}')
            s.live('wait_log "Shell Changed to Province Shell" 30', 'sleep 1')
            return s.since()
        time.sleep(0.2)
    raise RuntimeError('не вошёл в 26')


def squads(c):
    """Отряды хозяев ягуаров: хозяин → ягуары (leader — указатель на хозяина)."""
    ptrs = c.m.man_ptrs()
    rev = {p: i for i, p in enumerate(ptrs) if p}
    men = c.m.men(fields={'caste', 'tribe', 'hp', 'x', 'y', 'leader', 'prov'})
    out = {}
    for i, v in men.items():
        if v['caste'] == JAGUAR and v['hp'] > 0 and v['leader']:
            out.setdefault(rev.get(v['leader'], v['leader']), []).append(i)
    return out, men


def far_xy(c, x, y):
    """Точка экрана клетки людей в дальнем виде (середина рамки FUN_080992d0; t_oracle.py far_xy)."""
    pv = c.m.prov()
    return 6 * x - (3 if y % 2 else 0) + 3 - pv['viewX'], 2 * y - 1 - pv['viewY'] + 30


def move_master(c, master, cells, need=20, select=True):
    """Щелчок по хозяину (ближний вид), F2, правый щелчок в дальнем виде по клетке (первая из cells в окне и дальше need
    клеток), пока у хозяина не появится приказ «идти» (userCmd 1) или не сменится цель-точка (t_oracle.py move_man_far)."""
    c.s.live('move 320 300', 'sleep 0.2', 'key F2', 'sleep 1.2')
    c.ev('key', key='F2')
    if select:   # выделить в дальнем виде (щелчок по рамке FUN_080992d0); не выделился — приказа нет
        for k in range(4):
            x, y = far_xy(c, *M.man_xy(c.m, master))
            c.s.live(f'move {x} {y}', 'sleep 0.3', f'click {x} {y}', 'sleep 0.5')
            sel = selected(c)
            c.ev('select', man=master, screen=[x, y], selected=sel, far=True)
            if master in sel:
                break
        else:
            return c.ev('move', man=master, tries=[], accepted=False, why='не выделился')
    px, py = M.man_xy(c.m, master)
    tries = []
    for dx, dy in cells:
        tx, ty = px + dx, py + dy
        if cdist((px, py), (tx, ty)) < need:
            continue
        sx, sy = far_xy(c, tx, ty)
        if not (4 <= sx <= 630 and 36 <= sy <= 560):
            tries.append(dict(cell=[tx, ty], screen=[sx, sy], skip='вне экрана'))
            continue
        before = c.m.men({master}, fields={'userCmd', 'destX', 'destY', 'mode'})[master]
        c.s.mark()
        f0 = c.m.frame()
        c.s.live(f'move {sx} {sy}', 'sleep 0.3', f'rclick {sx} {sy}')
        fc = c.m.frame()
        time.sleep(0.6)
        v = c.m.men({master}, fields={'userCmd', 'destX', 'destY', 'mode', 'x', 'y'})[master]
        ok = (v['userCmd'] != before['userCmd'] and v['userCmd'][:2] == '01') or (v['destX'], v['destY']) != (before['destX'], before['destY'])
        tries.append(dict(cell=[tx, ty], screen=[sx, sy], frameKey=[f0, f0], frameClick=fc, accepted=ok, now=v))
        if ok:
            break
    return c.ev('move', man=master, tries=tries, accepted=bool(tries and tries[-1].get('accepted')))


FAR = [(0, 48), (0, -48), (-30, 0), (30, 0), (-24, 40), (24, 40), (-24, -40), (24, -40)]


def pick_master(c):
    """Хозяин с ягуарами, стоящий на экране ближе всего к середине."""
    sq, men = squads(c)
    best = None
    for k, js in sq.items():
        v = men.get(k)
        if not v or v['caste'] != MOJ or v['hp'] <= 0:
            continue
        sx, sy = M.scr(c.m, v['x'], v['y'])
        if not (100 <= sx <= 540 and 120 <= sy <= 480):
            continue
        d = abs(sx - 320) + abs(sy - 300)
        if best is None or d < best[0]:
            best = (d, k, js)
    return best


def selected(c):
    return sorted(i for i, v in c.m.men(fields={'tribe', 'hp', 'posFlags'}).items() if v['tribe'] == 0 and v['hp'] > 0 and v['posFlags'] & 0x80)


def select_alone(c, js):
    """Щелчок по ягуару отряда (подчинённый без выделенного командира добавляется в набор один, FUN_081c03f0): пробуем ягуаров
    и точки фигуры, пока выделен ровно он."""
    for j in js:
        x0, y0 = M.scr(c.m, *M.man_xy(c.m, j))
        for dx, dy in ((0, 0), (0, -12), (-6, -20), (6, -6), (0, 6)):
            x, y = x0 + dx, y0 + dy
            c.s.live(f'move {x} {y}', 'sleep 0.3', f'click {x} {y}', 'sleep 0.5')
            sel = selected(c)
            c.ev('select', man=j, screen=[x, y], selected=sel)
            if sel == [j]:
                return j
    return None


def act_m2(c, tr):
    """Вход в 26 (при входе подчинённые поставлены у хозяев). Ягуар отряда один (без хозяина) — правый щелчок далеко: идёт, пока
    не дальше JAGUARMAXDISTANCE от хозяина, — FollowMaster (ветка отряда) отзывает его к хозяину. Затем хозяин уходит (приказ
    отряду) — ягуары следом."""
    sq, men = squads(c)
    c.ev('squads', squads={k: [[j, men[j]['x'], men[j]['y']] for j in js] for k, js in sq.items()},
         masters={k: [men[k]['x'], men[k]['y']] for k in sq if k in men})
    c.wait(3)
    b = pick_master(c)
    if not b:
        raise RuntimeError('хозяина на экране нет')
    _, master, js = b
    M.PRIEST = master
    c.meta['priest'] = master
    c.ev('master', man=master, jaguars=js)
    j = select_alone(c, js)
    if j is None:
        raise RuntimeError('ягуар один не выделяется')
    c.meta['jaguar'] = j
    move_master(c, j, FAR, need=24, select=False)
    c.s.live('key F1', 'sleep 0.5')
    c.wait(15)
    c.ev('jaguarBack', cell=M.man_xy(c.m, j), master=M.man_xy(c.m, master))
    move_master(c, master, FAR)
    c.s.live('key F1', 'sleep 0.5')
    c.wait(20)
    c.ev('jaguarsLater', cells={k: M.man_xy(c.m, k) for k in js})


SCENES = {
    'ya-m2': dict(base=str(BM2), act=act_m2,
                  desc='М2 выполнена: вход в 26 — ягуар отряда хозяина ягуаров послан один далеко: дальше 15 клеток FollowMaster (ветка отряда) отзывает его к хозяину; хозяин уходит — ягуары следом'),
}


def scene(name):
    """Съёмка (как magic_oracle.scene, провинция 26 и вход по городу 26)."""
    sc = SCENES[name]
    D = M.OUT / name
    D.mkdir(parents=True, exist_ok=True)
    olib27.put(Path(sc['base']), D / 'start.tsg')
    for f in ('trace.jsonl', 'rnd.bin', 'rnd.jsonl', 'rnd-check.json', 'meta.json', 'game.log', 'game.tlog'):
        (D / f).unlink(missing_ok=True)
    shutil.rmtree(D / 'in', ignore_errors=True)
    olib27.put(D / 'start.tsg', D / 'in' / 'save00.tsg')
    olib27.put(olib27.RNDSHIM, D / 'in' / 'rndshim.so')
    s = olib27.Session(f's51-{name}', scen=('menu',), saves=D / 'in', env=olib27.RNDSHIM_ENV, idle=900)
    meta = dict(id=name, desc=sc['desc'], base=str(Path(sc['base']).relative_to(MAIN)), prov=PROV, priest=0, steps=[])
    tr = None
    try:
        c = M.Ctx(s, meta)
        s.load(0)
        meta['globLoad'] = s.mem.glob()
        tr = M.MagicTracer(s.mem)
        out = enter26(s)
        c.ev('province', log=[l for l in out.splitlines() if 'Shell' in l or 'LINES' in l][-10:])
        sc['act'](c, tr)
        s.live('sleep 0.5')
        meta['frames'] = tr.stop(D / 'trace.jsonl')
        tr = None
        meta['ok'] = True
    except Exception as e:  # noqa
        import traceback
        meta['ok'], meta['error'] = False, traceback.format_exc()
        log('ОШИБКА', e)
        if tr:
            tr.stop(D / 'trace.jsonl')
    finally:
        meta['log'] = [l for l in s.log().splitlines() if re.search(r'Battle|surrender|Cancel|warning|Actual|Shell', l)][-80:]
        s.quit()
    for f in ('game.log', 'game.tlog'):
        if (s.dir / f).exists():
            olib27.put(s.dir / f, D / f)
    if olib27.RND_BIN.exists():
        olib27.put(olib27.RND_BIN, D / 'rnd.bin')
    shutil.rmtree(D / 'in', ignore_errors=True)
    meta['run'] = str(s.dir.relative_to(MAIN))
    (D / 'meta.json').write_text(json.dumps(meta, indent=1, ensure_ascii=False))
    M.analyse(D)
    log(name, 'ok' if meta['ok'] else 'FAIL', meta.get('frames'))


def run(names):
    sys.path.insert(0, str(M.ORACLE.parent / 'src/oracle'))
    from common import Lock  # noqa: E402
    for b in names:
        olib27.stop_check()
        if (MAIN / 'sprints/STOP').exists():
            sys.exit('STOP')
        with Lock(f'ya_oracle {b}'):
            scene(b)


# ---------------------------------------------------------------- срез, состояния, манифест
def slice_():
    """Срез в git: по сцене — шаги, ГСЧ по кадрам [кадр, count], ягуары и хозяева по кадрам (смены: [кадр, номер, x, y, mode,
    status, doing, destX, destY, leader≠0, hideTime])."""
    RECS.mkdir(parents=True, exist_ok=True)
    out = {}
    for name in SCENES:
        D = M.OUT / name
        if not (D / 'rnd.jsonl').exists() or not (D / 'trace.jsonl').exists():
            continue
        rows = [json.loads(l) for l in open(D / 'rnd.jsonl')]
        i0 = max((k for k, r in enumerate(rows) if r['obj'] == 'S' and r['count'] == 1), default=0)
        last = {}
        for r in rows[i0:]:
            if r['obj'] == 'S':
                last[r['pf']] = r['count']
        meta = json.loads((D / 'meta.json').read_text())
        people, pp = [], {}
        for l in open(D / 'trace.jsonl'):
            t = json.loads(l)
            for k, v in t['men'].items():
                if v['caste'] not in (JAGUAR, MOJ) or v['hp'] <= 0:
                    continue
                cur = [v['x'], v['y'], v['mode'], v['status'], v['doing'], v.get('destX'), v.get('destY'), int(bool(v.get('leader'))), v['hide']]
                if pp.get(k) != cur:
                    people.append([t['f'], int(k)] + cur)
                    pp[k] = cur
        steps = [{k: v for k, v in s.items() if k not in ('out',)} for s in meta['steps']]
        out[name] = dict(desc=meta['desc'], ok=meta.get('ok'), master=meta['priest'], steps=steps,
                         frames=sorted([f, c] for f, c in last.items()), people=people)
    (RECS / 'ya51.json').write_text(json.dumps(out, separators=(',', ':'), ensure_ascii=False) + '\n')
    log('ya51.json', (RECS / 'ya51.json').stat().st_size)


STATES = REPO / 'port/states/battles'
HOW = {'ya-m2': 'щелчок по хозяину ягуаров, правый щелчок далеко — хозяин уходит, его ягуары идут следом (держатся в 15 клетках)'}


def states():
    for name in SCENES:
        f = M.OUT / name / 'start.tsg'
        if not (M.OUT / name / 'trace.jsonl').exists():
            continue
        d = {'name': f'ya51/{name[3:]}', 'description': f'Этап 51 (кусок Я): {SCENES[name]["desc"]}. Смотреть: Load → 26 → {HOW.get(name, "")}.',
             'origin': 'oracle', 'recreate': f'python3 -I stages/51-verify-tails-2/src/ya_oracle.py run {name} && python3 -I stages/51-verify-tails-2/src/ya_oracle.py states',
             'files': {'X': {'file': str(f.relative_to(MAIN / 'work')), 'sha256': hashlib.sha256(f.read_bytes()).hexdigest()}}, 'prov': PROV}
        (STATES / f'ya51-{name[3:]}.json').write_text(json.dumps(d, ensure_ascii=False, indent=1) + '\n')
        log('состояние', d['name'])


def manifest():
    lines = []
    for p in sorted(WY.rglob('*')):
        if p.is_file() and '/in/' not in str(p) and '/_sessions/' not in str(p):
            lines.append(f'{hashlib.sha256(p.read_bytes()).hexdigest()}  {p.relative_to(MAIN / "work")}')
    MANIFEST.write_text('\n'.join(lines) + '\n')
    log(len(lines), 'файлов')


def check():
    want = dict(reversed(l.split('  ', 1)) for l in MANIFEST.read_text().splitlines() if l)
    bad = []
    for path, h in want.items():
        p = MAIN / 'work' / path
        if not p.is_file():
            bad.append(f'нет: {path}')
        elif hashlib.sha256(p.read_bytes()).hexdigest() != h:
            bad.append(f'sha256: {path}')
    log(f'{len(want)} файлов в манифесте, расхождений {len(bad)}', *bad[:20])
    return not bad


def main():
    a = sys.argv[1:]
    if not a:
        sys.exit(__doc__)
    if a[0] == 'run':
        run(a[1:] or list(SCENES))
    elif a[0] == 'list':
        for k, v in SCENES.items():
            print(k, v['base'], v['desc'])
    elif a[0] == 'slice':
        slice_()
    elif a[0] == 'states':
        states()
    elif a[0] == 'manifest':
        manifest()
    elif a[0] == 'check':
        sys.exit(0 if check() else 1)
    elif a[0] == 'analyse':
        for d in a[1:]:
            M.analyse(d)
    else:
        sys.exit(__doc__)


if __name__ == '__main__':
    main()
