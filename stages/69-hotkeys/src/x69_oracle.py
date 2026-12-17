#!/usr/bin/env python3
"""Этап 69, доводка: один сеанс эталона — недостающие кадры кружков (two, alone, lead-far), x (рассыпаться), Tab / Return /
f (камера), Backspace (окно паузы).

  ~/workspace/theocracy/stages/0-oracle/out/lock python3 -I stages/69-hotkeys/src/x69_oracle.py run
  → work/69-hotkeys/x69/ (кадры, снимки памяти, meta.json); кадры кружков копируются в work/69-hotkeys/circles/
    (затем circles_oracle.py digest / manifest).

Новая партия → 25; отряды A (1612) и B (756) клавишей g — как circles_oracle.py. Затем:
  two, alone, — кадры кружков (как в circles_oracle.py);
  cam-*     — рамка вокруг обоих отрядов (выделены командиры и 768), Tab, Tab, Return, f: камера (+0x40dc0) и счётчик Tab
              (cProvince +0x40e40) после каждой клавиши, когда прокрутка встала;
  pause     — Backspace: кадр окна паузы; номер кадра провинции до/после 2 с (стоит ли время); Backspace — закрыть;
  x-lead    — щелчок по командиру B (выделен он один, члены — нет), снимок людей и ГСЧ, x, через 0,3 с и через 6 с —
              снимки (userCmd +0x98…, цель +0x16c/+0x170, клетка);
  x-two     — рамка вокруг обоих отрядов, то же;
  lead-far  — щелчок по командиру A, дальний вид — кадр кружков.
Память игры только читается.
"""
import hashlib, json, shutil, struct, sys, time
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
from olib_circles import *  # noqa
import olib_circles as L
import circles_oracle as C

OUT = MAIN / 'work/69-hotkeys/x69'
TAB_CNT = 0x40e40          # cProvince +0x40e40 — счётчик Tab (FUN_081bfe80, port keygroups.ts)
DEST = (0x16c, 0x170)      # cMan destX / destY (structs.md)
UCMD = (0x98, 0x16)        # cMan +0x98…+0xad — отложенный приказ (structs.md)


def men_ext(s, P):
    """Люди провинции + цель и сырой userCmd."""
    men = L.men_of(s.mem, P)
    ptrs = s.mem.man_ptrs()
    for i, v in men.items():
        b = s.mem.read(ptrs[i], 0x180)
        v['dest'] = list(struct.unpack_from('<ii', b, DEST[0]))
        v['ucmd'] = b[UCMD[0]:UCMD[0] + UCMD[1]].hex()
    return men


def snap(s, P):
    return {'view': list(view_xy(s.mem)), 'frame': s.mem.frame(), 'rng': L.rng(s.mem),
            'tab': s.mem.i32(P + TAB_CNT), 'men': men_ext(s, P)}


def save(name, d):
    (OUT / f'{name}.json').write_text(json.dumps(d, separators=(',', ':')))


def still_view(s, limit=8):
    t0, last = time.time(), None
    while time.time() - t0 < limit:
        v = view_xy(s.mem)
        if v == last:
            return v
        last = v
        time.sleep(0.6)
    return view_xy(s.mem)


def circles_shot(s, P, name, meta):
    b = C.shot(s, P, OUT, name)
    meta.setdefault('circles', []).append(name)
    return b


def x_trial(s, P, name, meta):
    stop_check()
    a = snap(s, P)
    s.live('key x', 'sleep 0.3')
    b = snap(s, P)
    s.live('sleep 6')
    c = snap(s, P)
    save(f'{name}-0', a)
    save(f'{name}-1', b)
    save(f'{name}-2', c)
    sel = sorted(i for i, v in a['men'].items() if v['f8'] & 0x80)
    moved = sorted(i for i in a['men'] if i in b['men'] and b['men'][i]['dest'] != a['men'][i]['dest'])
    meta[name] = {'selected': sel, 'dest_changed': moved, 'frames': [a['frame'], b['frame'], c['frame']]}
    log(f'   {name}: выделены {sel}; цель сменили {moved}')


def run():
    shutil.rmtree(OUT, ignore_errors=True)
    OUT.mkdir(parents=True)
    s = Session('x69-extra', scen=('menu', 'prophecy'))
    meta = {}
    try:
        s.mark()
        s.live(f'click {C.OK[0]} {C.OK[1]}', 'wait_log "Shell Changed to Province Shell" 30', 'sleep 2')
        P = s.mem.u32(CURPROV_ADDR)
        meta['view0'] = list(view_xy(s.mem))
        stop_check()
        a = C.group(s, P, meta, 'A', C.GROUP_A)
        C.settle(s, P, [C.GROUP_A[0], *a])
        b = C.group(s, P, meta, 'B', C.GROUP_B)
        C.settle(s, P, [C.GROUP_B[0], *b])
        allm = [C.GROUP_A[0], *a, C.GROUP_B[0], *b]
        r, inside = C.rect(s, P, allm, allow_leaders=(C.GROUP_A[0], C.GROUP_B[0], C.ALONE))
        meta['two'] = {'rect': r, 'inside': sorted(inside)}
        circles_shot(s, P, 'two', meta)
        # камера: Tab, Tab, Return, f — при выделенных из рамки two
        cams = []
        save('cam-0', snap(s, P))
        for k, key in enumerate(('Tab', 'Tab', 'Return', 'f'), 1):
            s.live(f'key {key}', 'sleep 0.5')
            v = still_view(s)
            d = snap(s, P)
            save(f'cam-{k}', d)
            cams.append({'key': key, 'view': list(v), 'tab': d['tab']})
            log(f'   камера {key}: {v}, счётчик {d["tab"]}')
        meta['cam'] = cams
        stop_check()
        C.click_man(s, P, C.ALONE)
        circles_shot(s, P, 'alone', meta)
        # окно паузы
        f0 = s.mem.frame()
        s.live('key BackSpace', 'sleep 1')
        f1 = s.mem.frame()
        s.live(f'move {C.PARK[0]} {C.PARK[1]}', 'sleep 2')
        png = s.shot('pause')
        if png:
            shutil.copyfile(png, OUT / 'pause.png')
        f2 = s.mem.frame()
        s.live('key BackSpace', 'sleep 2')
        f3 = s.mem.frame()
        meta['pause'] = {'frames': [f0, f1, f2, f3]}
        log(f'   пауза: кадры {f0} → {f1} → {f2} (окно) → {f3} (закрыто)')
        # x: командир B один; затем рамка вокруг обоих отрядов
        C.click_man(s, P, C.GROUP_B[0])
        x_trial(s, P, 'x-lead', meta)
        C.settle(s, P, allm, limit=20)
        r2, inside2 = C.rect(s, P, allm, allow_leaders=(C.GROUP_A[0], C.GROUP_B[0], C.ALONE))
        meta['x-two-rect'] = {'rect': r2, 'inside': sorted(inside2)}
        x_trial(s, P, 'x-two', meta)
        C.settle(s, P, allm, limit=20)
        stop_check()
        C.click_man(s, P, C.GROUP_A[0])
        s.live(f'move {C.FAR_BTN[0]} {C.FAR_BTN[1]}', 'sleep 0.3', f'click {C.FAR_BTN[0]} {C.FAR_BTN[1]}', 'sleep 1')
        circles_shot(s, P, 'lead-far', meta)
    finally:
        (OUT / 'meta.json').write_text(json.dumps(meta, indent=1))
        s.quit()
    for n in meta.get('circles', []):
        for ext in ('png', 'json'):
            if (OUT / f'{n}.{ext}').exists():
                shutil.copyfile(OUT / f'{n}.{ext}', C.WORK / f'{n}.{ext}')
    m = json.loads((C.WORK / 'meta.json').read_text()) if (C.WORK / 'meta.json').exists() else {}
    m['x69'] = {k: meta[k] for k in ('A', 'B', 'two') if k in meta}
    (C.WORK / 'meta.json').write_text(json.dumps(m, indent=1))
    log(f'готово: {OUT}')


DIGEST = C.REPO / 'port/tests/data/oracle-69-x.json'
MANIFEST = C.REPO / 'stages/69-hotkeys/out/manifest-x69.sha256'


def digest():
    """Сжатый снимок для теста порта: на каждую пробу x — ГСЧ до/после, люди «рассыпания» (выделенные и невыделенные
    подчинённые выделенных командиров): номер, каста, клетка, командир, выделен, цель после x (+0x16c/+0x170)."""
    out = {'source': 'work/69-hotkeys/x69 (stages/69-hotkeys/src/x69_oracle.py run)',
           'columns': ['index', 'caste', 'x', 'y', 'leader', 'selected', 'destX', 'destY', 'destX0', 'destY0'], 'trials': {}}
    for name in ('x-lead', 'x-two'):
        if not (OUT / f'{name}-0.json').exists():
            continue
        a = json.loads((OUT / f'{name}-0.json').read_text())
        b = json.loads((OUT / f'{name}-1.json').read_text())
        men = a['men']
        sel = [i for i, v in men.items() if v['f8'] & 0x80]
        grp = []
        for i in sel:
            grp.append(i)
            if men[i]['caste'] in C.LEADER_CASTES:
                grp += [j for j, v in men.items() if v['leader'] == int(i) and not v['f8'] & 0x80 and j not in grp]
        rows = [[int(i), men[i]['caste'], men[i]['x'], men[i]['y'], men[i]['leader'] or 0, 1 if men[i]['f8'] & 0x80 else 0,
                 *b['men'][i]['dest'], *men[i]['dest']] for i in sorted(set(grp), key=int)]
        out['trials'][name] = {'rng0': a['rng'], 'rng1': b['rng'], 'frames': [a['frame'], b['frame']], 'men': rows}
    if (OUT / 'cam-0.json').exists():   # камера: люди племени 0 до Tab (клетка, командир, выделен), рамка two, шаги
        meta = json.loads((OUT / 'meta.json').read_text())
        c0 = json.loads((OUT / 'cam-0.json').read_text())
        out['cam'] = {'rect': meta['two']['rect'], 'view0': c0['view'], 'tab0': c0['tab'],
                      'steps': [{'key': c['key'], 'view': c['view'], 'tab': c['tab']} for c in meta['cam']],
                      'columns': ['index', 'x', 'y', 'building', 'leader', 'selected', 'doing', 'dir'],
                      'men': [[int(i), v['x'], v['y'], v['building'], v['leader'] or 0, 1 if v['f8'] & 0x80 else 0, v['doing'], v['dir']]
                              for i, v in sorted(c0['men'].items(), key=lambda kv: int(kv[0])) if v['tribe'] == 0]}
    if (OUT / 'meta.json').exists():
        out['pause'] = json.loads((OUT / 'meta.json').read_text()).get('pause')
    DIGEST.write_text(json.dumps(out, separators=(',', ':')) + '\n')
    lines = [f'{hashlib.sha256(p.read_bytes()).hexdigest()}  work/69-hotkeys/x69/{p.name}' for p in sorted(OUT.glob('*'))
             if p.is_file() and p.suffix in ('.png', '.json')]
    MANIFEST.write_text('\n'.join(lines) + '\n')
    log(f'→ {DIGEST}, {MANIFEST} ({len(lines)})')


if __name__ == '__main__':
    {'run': run, 'digest': digest}[sys.argv[1]]()
