#!/usr/bin/env python3
"""Этап 69, замечание 37 (тусклые кружки членов отряда при выделенном командире): кадры эталона.

  ~/workspace/theocracy/stages/0-oracle/out/lock python3 -I stages/69-hotkeys/src/circles_oracle.py run
  python3 -I stages/69-hotkeys/src/circles_oracle.py digest   # → port/tests/data/feedback-69-circles.json
  python3 -I stages/69-hotkeys/src/circles_oracle.py manifest # → stages/69-hotkeys/out/manifest-circles.sha256

Новая партия → своя 25 (ближний вид, как кадры province-new этапа 6; боковой панели нет). Два отряда клавишей G:
  A — рамка вокруг командира 1612 (Comm1) и солдат рядом, G; B — рамка вокруг командира 756 (Comm1) и солдат рядом, G.
Ждём, пока члены сойдутся к командирам и встанут. Кадры (курсор — PARK 700, 590, как frames.py этапа 6):
  none     — щелчок по пустой земле: никто не выделен;
  lead-a   — щелчок по командиру A: он выделен, у членов A — тусклые кружки (cMan::Paint 0x8099c00, ветка «командир +0xc
             выделен» — select.raw через cGD +0x20 PutBitmapAlfa_I);
  member-a — щелчок по члену A: выделен он один (свой кружок), у командира и прочих — ничего;
  two      — рамка вокруг обоих отрядов: выделены оба командира (подчинённые с выделенным командиром не добавляются,
             FUN_081c03f0) — тусклые кружки у членов обоих;
  alone    — щелчок по командиру 768 (Spearman_Hero) без отряда: только его кружок;
  lead-far — щелчок по командиру A, кнопка дальнего вида: в дальнем виде (FUN_0809b6e0) у членов — ничего.
К каждому кадру — снимок людей провинции из памяти (клетка, командир, +0xf8, действие, направление, шаг) и камера.
Память игры только читается.
"""
import hashlib, json, shutil, sys, time
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
from olib_circles import *  # noqa
import olib_circles as L

OK = (464, 537)                     # Ok заставки Prophecy (frames.py этапа 6)
PARK = (700, 590)                   # frames.py PARK
FAR_BTN = (186, 13)
GROUND = (470, 180)                 # щелчок мимо людей (попадает в Palace — выделена постройка; люди сняты, проверяется по снимку)
GROUP_A = [1612, 1621, 774, 764, 789, 788, 785]    # командир первым; рамка — по их клеткам
GROUP_B = [756, 759, 1609, 791, 790, 761]
ALONE = 768
LEADER_CASTES = {10, 13, 29, 30, 33, 34, 35, 36, 37, 39}   # IS_LEADER_CASTE (.data 0x84c7740); только для проверки рамки: чужой командир в рамке — ошибка
DIGEST = REPO / 'port/tests/data/feedback-69-circles.json'
MANIFEST = REPO / 'stages/69-hotkeys/out/manifest-circles.sha256'
SHOTS = ['g-after', 'none', 'lead-a', 'member-a', 'two', 'alone', 'lead-far']   # в digest — те, что сняты


def snap(s, P):
    men = L.men_of(s.mem, P)
    keep = ('caste', 'tribe', 'x', 'y', 'building', 'leader', 'f8', 'doing', 'dir', 'step', 'hp')
    return {'view': list(view_xy(s.mem)), 'frame': s.mem.frame(),
            'men': {i: {k: v[k] for k in keep} for i, v in men.items()}}


def shot(s, P, out, name):
    s.live(f'move {PARK[0]} {PARK[1]}', 'sleep 1.2')
    a = snap(s, P)
    png = s.shot(name)
    b = snap(s, P)
    moved = [i for i in a['men'] if i in b['men'] and (a['men'][i]['x'], a['men'][i]['y']) != (b['men'][i]['x'], b['men'][i]['y'])]
    if png:
        shutil.copyfile(png, out / f'{name}.png')
    (out / f'{name}.json').write_text(json.dumps(b, separators=(',', ':')))
    sel = sorted(i for i, v in b['men'].items() if v['f8'] & 0x80)
    log(f'   кадр {name}: выделены {sel}; двигались во время кадра {moved}')
    return b


def rect(s, P, idx, margin=14, allow_leaders=()):
    men = L.men_of(s.mem, P)
    pts = {i: cell_xy(s.mem, v['x'], v['y']) for i, v in men.items() if not v['building']}
    xs = [pts[i][0] for i in idx]
    ys = [pts[i][1] for i in idx]
    x0, y0, x1, y1 = min(xs) - margin, min(ys) - margin - 10, max(xs) + margin, max(ys) + margin
    inside = [i for i, (x, y) in pts.items() if x0 <= x <= x1 and y0 <= y <= y1]
    bad = [i for i in inside if i not in idx and men[i]['caste'] in LEADER_CASTES and i not in allow_leaders]
    if bad:
        raise RuntimeError(f'в рамку попадает чужой командир {bad}')
    s.live(f'move {x0} {y0}', 'down', 'sleep 0.2', f'move {(x0 + x1) // 2} {(y0 + y1) // 2}', 'sleep 0.2',
           f'move {x1} {y1}', 'sleep 0.2', 'up', 'sleep 0.8')
    return [x0, y0, x1, y1], inside


def settle(s, P, idx, limit=30):
    """Ждать, пока все idx стоят (doing 0) и не меняют клетку 2 с."""
    t0, last = time.time(), None
    while time.time() - t0 < limit:
        men = L.men_of(s.mem, P)
        cur = {i: (men[i]['x'], men[i]['y'], men[i]['doing']) for i in idx if i in men}
        if cur == last and all(v[2] == 0 for v in cur.values()):
            return
        last = cur
        time.sleep(2)
    log('   ! не встали за предел')


def click_man(s, P, i):
    v = L.men_of(s.mem, P)[i]
    sx, sy = cell_xy(s.mem, v['x'], v['y'])
    for dx, dy in ((0, -10), (0, -16), (0, -4), (-4, -10), (4, -10)):
        s.live(f'move {sx + dx} {sy + dy}', 'sleep 0.4', f'click {sx + dx} {sy + dy}', 'sleep 0.8')
        sel = [k for k, w in L.men_of(s.mem, P).items() if w['f8'] & 0x80]
        if sel == [i]:
            return
    raise RuntimeError(f'щелчок по {i}: выделены {sel}')


def group(s, P, meta, tag, idx):
    r, inside = rect(s, P, idx)
    s.live('sleep 0.5', 'key g', 'sleep 1')
    men = L.men_of(s.mem, P)
    mem = sorted(i for i, v in men.items() if v['leader'] == idx[0])
    meta[tag] = {'rect': r, 'inside': sorted(inside), 'members': mem}
    log(f'   отряд {tag}: рамка {r}, в рамке {sorted(inside)}, члены командира {idx[0]}: {mem}')
    if not mem:
        raise RuntimeError(f'G не собрал отряд {tag}')
    return mem


def run():
    out = WORK
    shutil.rmtree(out, ignore_errors=True)
    out.mkdir(parents=True)
    s = Session('x69-circles', scen=('menu', 'prophecy'))
    meta = {'notes': []}
    try:
        s.mark()
        s.live(f'click {OK[0]} {OK[1]}', 'wait_log "Shell Changed to Province Shell" 30', 'sleep 2')
        P = s.mem.u32(CURPROV_ADDR)
        meta['view0'] = list(view_xy(s.mem))
        log(f'провинция {P:#x}, камера {meta["view0"]}')
        stop_check()
        a = group(s, P, meta, 'A', GROUP_A)
        settle(s, P, [GROUP_A[0], *a])
        b = group(s, P, meta, 'B', GROUP_B)
        settle(s, P, [GROUP_B[0], *b])
        shot(s, P, out, 'g-after')
        s.live(f'move {GROUND[0]} {GROUND[1]}', 'sleep 0.3', f'click {GROUND[0]} {GROUND[1]}', 'sleep 0.8')
        shot(s, P, out, 'none')
        click_man(s, P, GROUP_A[0])
        shot(s, P, out, 'lead-a')
        click_man(s, P, a[len(a) // 2])
        shot(s, P, out, 'member-a')
        men = L.men_of(s.mem, P)
        allm = [GROUP_A[0], *a, GROUP_B[0], *b]
        r, inside = rect(s, P, allm, allow_leaders=(GROUP_A[0], GROUP_B[0], ALONE))   # 768 рядом с B — в рамке, без отряда
        meta['two'] = {'rect': r, 'inside': sorted(inside)}
        shot(s, P, out, 'two')
        click_man(s, P, ALONE)
        shot(s, P, out, 'alone')
        click_man(s, P, GROUP_A[0])
        s.live(f'move {FAR_BTN[0]} {FAR_BTN[1]}', 'sleep 0.3', f'click {FAR_BTN[0]} {FAR_BTN[1]}', 'sleep 1')
        shot(s, P, out, 'lead-far')
    finally:
        (out / 'meta.json').write_text(json.dumps(meta, indent=1))
        s.quit()
    log(f'готово: {out}')


def digest():
    """Сжатый снимок для теста порта: камера, люди провинции, чья клетка/командир/выделение — по кадрам."""
    out = {'source': 'work/69-hotkeys/circles (stages/69-hotkeys/src/circles_oracle.py run)', 'shots': {}}
    for n in SHOTS:
        if not (WORK / f'{n}.json').exists():
            continue
        d = json.loads((WORK / f'{n}.json').read_text())
        men = [[int(i), v['tribe'], v['x'], v['y'], v['building'], v['leader'] or 0, v['f8'] & 0x80 and 1, v['doing'], v['dir'], v['step']]
               for i, v in sorted(d['men'].items(), key=lambda kv: int(kv[0]))]
        out['shots'][n] = {'view': d['view'], 'men': men,
                           'sha256': hashlib.sha256((WORK / f'{n}.png').read_bytes()).hexdigest()}
    out['columns'] = ['index', 'tribe', 'x', 'y', 'building', 'leader', 'selected', 'doing', 'dir', 'step']
    out['meta'] = json.loads((WORK / 'meta.json').read_text())
    DIGEST.write_text(json.dumps(out, separators=(',', ':')) + '\n')
    log(f'→ {DIGEST}')


def manifest():
    lines = []
    for p in sorted(WORK.glob('*')):
        if p.is_file() and p.suffix in ('.png', '.json'):
            lines.append(f'{hashlib.sha256(p.read_bytes()).hexdigest()}  work/69-hotkeys/circles/{p.name}')
    MANIFEST.write_text('\n'.join(lines) + '\n')
    log(f'→ {MANIFEST} ({len(lines)})')


if __name__ == '__main__':
    {'run': run, 'digest': digest, 'manifest': manifest}[sys.argv[1]]()
