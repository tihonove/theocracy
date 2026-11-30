#!/usr/bin/env python3
"""Этап 39, реализатор В: выход из провинции у эталона (cMan::ChangeToEmuMode, пункты 12 и 16) — записи с трассой людей по
кадрам (ProvTracer реализатора А, src/enter_oracle.py; его файл не меняем — только импортируем).

  ~/workspace/theocracy/stages/0-oracle/out/lock python3 -I stages/39-province-enter/src/exit_oracle.py run <имя>…
  python3 -I stages/39-province-enter/src/exit_oracle.py manifest     # → out/manifest-oracle-c.sha256

Записи — work/39-province-enter/c/<имя>/ (start.tsg, exit.tsg, after.tsg, trace*.jsonl, meta.json, game.log):
  mitem-setup  новая партия → консоль `man spearman 0 1` у SPEAR, `mitem 27` у ITEM → Realm → start.tsg
  mitem        Load mitem-setup/start.tsg → 25 → рамка вокруг копейщика → правый щелчок по предмету → 0,3 с → Escape → after.tsg
               (mode 3 «подобрать» при выходе: перенос и подбор)
  hut          новая партия → рамка march (41) → стрелкой вправо до хижины 462 → правый щелчок по ней → 0,5 с → Escape → exit.tsg
               (вход в постройку при выходе: вместимость, Hut — 8 мест)
  hut-wait     то же, но 45 с до Escape — дошли (вход в кадре: вместимость, мест нет — Man_GoToWork)
  slave        новая партия → School1, «+» ×20 (как a/school) → 12 с → Escape → exit.tsg (картинка груза рабов, img = +0xb1)
  walk         Load s3-built X.tsg → 25 → 0,3 с → Escape → exit.tsg (шедшие работники и носильщики в момент выхода)
  esc          новая партия → рамка march → правая кнопка (450, 470) вниз, Escape, вверх — одной пачкой → exit.tsg →
               вход → 2 с → Escape → after.tsg (приказ в том же кадре, что Escape; trace.jsonl — до выхода, trace2 — после входа)
"""
import argparse, hashlib, json, sys, time
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
from olib39a import *  # noqa
import enter_oracle as EO  # noqa: ProvTracer, analyse, MAN_FIELDS (+ поля cWorker/cMan_Slave)

OUT = WORK / 'c'
MAN_FIELDS.update(img=(0xb1, '<B'), pf=(0xf8, '<H'), nitems=(0xd8, '<H'))
TF = EO.TFIELDS | {'img', 'pf', 'nitems', 'userCmd', 'st'}
MARCH = ((25, 185), (310, 375))   # рамка march.txt эталона (этапы 34, 36)
FAR = (450, 470)                  # правый щелчок сценариев b34/b36
SPEAR, ITEM = (520, 470), (250, 470)
HUT = 462                         # Hut (66, 67) — init.dat
S3 = MAIN / 'work/5-core/saves/s3-built/X.tsg'
DEF_FIELDS = {'x', 'y', 'tribe', 'caste', 'prov', 'building', 'hp', 'doing', 'mode', 'status', 'nitems'}


def view(s):
    p = s.mem.prov()
    return (p['viewX'], p['viewY']) if p else None


def scr_man(m, v):
    """Клетка людей → экран ближнего вида: (32x − (y нечётн. ? 16 : 0) + 16 − vx, 10y − vy + 30) (окно карты с y = 30)."""
    return (32 * m['x'] - (16 if m['y'] & 1 else 0) + 16 - v[0], 10 * m['y'] - v[1] + 30)


def scr_bld(b, v):
    """Клетка (bx, by + 1) следа постройки (2×2: строки «влево-вниз», столбцы «вправо-вниз» — FUN_081b2c30) → экран ближнего
    вида (96 × 30). Первая съёмка брала (bx + 1, by + 1) — вне следа хижины, приказ стал «идти» (hut-miss)."""
    cx, cy = b['bx'], b['by'] + 1
    return (cx * 96 - (48 if cy & 1 else 0) + 48 - v[0], cy * 30 - v[1] + 30)


def men_here(s):
    P = s.mem.u32(CURPROV_ADDR)
    return {i: m for i, m in s.mem.men(fields=DEF_FIELDS).items() if m['prov'] == P} if P else {}


def box(s, x0, y0, x1, y1):
    s.live(f'move {x0} {y0}', 'sleep 0.2', 'down', 'sleep 0.2', f'move {(x0 + x1) // 2} {(y0 + y1) // 2}', 'sleep 0.2',
           f'move {x1} {y1}', 'sleep 0.3', 'up', 'sleep 0.5')


def begin(name, scen, start=None, idle=300):
    D = OUT / name
    shutil.rmtree(D, ignore_errors=True)
    (D / 'in').mkdir(parents=True)
    if start:
        put(start, D / 'start.tsg')
        put(start, D / 'in' / 'save00.tsg')
    s = Session(f's39c-{name}', scen=scen, saves=D / 'in', idle=idle)
    return D, s, dict(id=name)


def finish(D, s, meta):
    s.quit()
    for f in ('game.log', 'game.tlog'):
        if (s.dir / f).exists():
            put(s.dir / f, D / f)
    meta['run'] = str(s.dir.relative_to(MAIN))
    (D / 'meta.json').write_text(json.dumps(meta, indent=1, ensure_ascii=False))
    log(D.name, 'ok' if meta.get('ok') else meta.get('error'))


def escape(s, meta, tr, D, trace='trace.jsonl'):
    meta['fEsc'] = s.mem.frame()
    s.mark()
    s.live('key Escape', 'wait_log "Shell Restored to Realm Shell" 10', 'sleep 1')
    meta['frames'] = tr.stop(D / trace)


def mitem_setup():
    D, s, meta = begin('mitem-setup', ('menu', 'prophecy', 'province'))
    try:
        s.live('sleep 1')
        before = set(men_here(s))
        s.console('man spearman 0 1', 'created', at=SPEAR)
        meta['spear'] = sorted(set(men_here(s)) - before)
        before = set(men_here(s))
        s.console('mitem 27', 'added', at=ITEM)
        meta['item'] = sorted(set(men_here(s)) - before)
        meta['men'] = {i: m for i, m in men_here(s).items() if i in meta['spear'] + meta['item']}
        s.to_realm()
        put(s.save(0), D / 'start.tsg')
        meta['ok'] = True
    except Exception as e:  # noqa
        meta['ok'], meta['error'] = False, str(e)
    finally:
        finish(D, s, meta)


def mitem():
    st = json.loads((OUT / 'mitem-setup/meta.json').read_text())
    D, s, meta = begin('mitem', ('menu',), OUT / 'mitem-setup/start.tsg')
    tr = None
    try:
        s.load(0)
        s.to_province()
        tr = EO.ProvTracer(s.mem, TF)
        men, v = men_here(s), view(s)
        sp, it = men[st['spear'][0]], men[st['item'][0]]
        a, b = scr_man(sp, v), scr_man(it, v)
        meta.update(view=v, spear=st['spear'][0], item=st['item'][0], spearAt=[sp['x'], sp['y']], itemAt=[it['x'], it['y']], scrSpear=a, scrItem=b)
        box(s, a[0] - 30, a[1] - 45, a[0] + 30, a[1] + 15)
        meta['fOrder'] = s.mem.frame()
        s.live(f'move {b[0]} {b[1] - 8}', 'sleep 0.2', f'rclick {b[0]} {b[1] - 8}', 'sleep 0.3')
        escape(s, meta, tr, D)
        tr = None
        put(s.save(1), D / 'after.tsg')
        meta['ok'] = True
    except Exception as e:  # noqa
        meta['ok'], meta['error'] = False, str(e)
        if tr:
            tr.stop(D / 'trace.jsonl')
    finally:
        finish(D, s, meta)


def hut(name='hut', wait=0.5):
    D, s, meta = begin(name, ('menu', 'prophecy', 'province'), idle=600)
    tr = None
    try:
        s.live('sleep 1')
        tr = EO.ProvTracer(s.mem, TF)
        box(s, *MARCH[0], *MARCH[1])
        b = s.mem.blds()[HUT]
        s.live('keydown Right')
        t0 = time.time()
        while scr_bld(b, view(s))[0] > 470 and time.time() - t0 < 60:
            time.sleep(0.02)
        s.live('keyup Right', 'sleep 0.5')
        v = view(s)
        p = scr_bld(b, v)
        meta.update(view=v, hut=HUT, scrHut=p)
        meta['fOrder'] = s.mem.frame()
        s.live(f'move {p[0]} {p[1]}', 'sleep 0.2', f'rclick {p[0]} {p[1]}', f'sleep {wait}')
        escape(s, meta, tr, D)
        tr = None
        put(s.save(1), D / 'exit.tsg')
        meta['ok'] = True
    except Exception as e:  # noqa
        meta['ok'], meta['error'] = False, str(e)
        if tr:
            tr.stop(D / 'trace.jsonl')
    finally:
        finish(D, s, meta)


def slave():
    D, s, meta = begin('slave', ('menu', 'prophecy', 'province'), idle=600)
    tr = None
    try:
        s.live(*EO.SCHOOL_BUILD)
        tr = EO.ProvTracer(s.mem, TF)
        s.live('sleep 12')
        escape(s, meta, tr, D)
        tr = None
        put(s.save(1), D / 'exit.tsg')
        meta['ok'] = True
    except Exception as e:  # noqa
        meta['ok'], meta['error'] = False, str(e)
        if tr:
            tr.stop(D / 'trace.jsonl')
    finally:
        finish(D, s, meta)


def walk():
    D, s, meta = begin('walk', ('menu',), S3)
    tr = None
    try:
        s.load(0)
        tr = EO.ProvTracer(s.mem, TF)
        s.mark()
        s.live(f'move {PROV_RCLICK[0]} {PROV_RCLICK[1]}', 'sleep 0.3', f'rclick {PROV_RCLICK[0]} {PROV_RCLICK[1]}')
        if not s.live('wait_log "Shell Changed to Province Shell" 30'):
            raise RuntimeError('не вошёл в 25')
        meta['fEnter'] = s.mem.frame()
        s.live('sleep 0.3')
        escape(s, meta, tr, D)
        tr = None
        put(s.save(1), D / 'exit.tsg')
        meta['ok'] = True
    except Exception as e:  # noqa
        meta['ok'], meta['error'] = False, str(e)
        if tr:
            tr.stop(D / 'trace.jsonl')
    finally:
        finish(D, s, meta)


def esc():
    D, s, meta = begin('esc', ('menu', 'prophecy', 'province'))
    tr = None
    try:
        s.live('sleep 1')
        tr = EO.ProvTracer(s.mem, TF)
        box(s, *MARCH[0], *MARCH[1])
        s.live(f'move {FAR[0]} {FAR[1]}', 'sleep 0.5')
        meta['fOrder'] = s.mem.frame()
        s.mark()
        s.live('down 3', 'key Escape', 'up 3')     # одной пачкой: нажатие правой, Escape, отпускание
        s.live('wait_log "Shell Restored to Realm Shell" 10', 'sleep 1')
        meta['fEsc'] = s.mem.frame()
        meta['frames'] = tr.stop(D / 'trace.jsonl')
        tr = None
        put(s.save(1), D / 'exit.tsg')
        tr = EO.ProvTracer(s.mem, TF)
        s.to_province()
        s.live('sleep 2')
        meta['fEsc2'] = s.mem.frame()
        s.to_realm()
        meta['frames2'] = tr.stop(D / 'trace2.jsonl')
        tr = None
        put(s.save(2), D / 'after.tsg')
        meta['ok'] = True
    except Exception as e:  # noqa
        meta['ok'], meta['error'] = False, str(e)
        if tr:
            tr.stop(D / 'trace.jsonl')
    finally:
        finish(D, s, meta)


RUNS = {'mitem-setup': mitem_setup, 'mitem': mitem, 'hut': hut, 'hut-wait': lambda: hut('hut-wait', 45), 'slave': slave, 'walk': walk, 'esc': esc}


def manifest():
    lines = []
    for p in sorted(OUT.rglob('*')):
        if p.is_file() and '/in/' not in str(p):
            lines.append(f'{hashlib.sha256(p.read_bytes()).hexdigest()}  {p.relative_to(MAIN / "work")}')
    (REPO / 'stages/39-province-enter/out/manifest-oracle-c.sha256').write_text('\n'.join(lines) + '\n')
    log(len(lines), 'файлов')


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('task', choices=['run', 'manifest'])
    ap.add_argument('ids', nargs='*')
    a = ap.parse_args()
    if a.task == 'manifest':
        return manifest()
    for n in a.ids or list(RUNS):
        stop_check()
        RUNS[n]()


if __name__ == '__main__':
    main()
