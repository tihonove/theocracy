#!/usr/bin/env python3
"""Этап 77, бой (замечание 47, второй случай — командир завис в бою): запись эталона. Сеанс, вход и запись — как oracle77.py
(импорт), сцены свои. Память игры только читается (кроме камеры провинции — подмостки, в meta.json `pokes`).

  ORACLE_LOCK_TIMEOUT=10800 python3 -I stages/77-commanders-stuck/src/oracle77b.py run atk      # 760 — атаковать врага
  ORACLE_LOCK_TIMEOUT=10800 python3 -I stages/77-commanders-stuck/src/oracle77b.py run boxatk   # рамкой всему войску — атаковать

  atk: save07 → 35 → щелчок по 760 → к кадру ~139 камера на ближайшего к 760 врага в охране (mode 7, стоит; вне построек)
       → правый щелчок по нему (проверка: у 760 attackTarget +0x10f = он) → ≥ AFTER кадров.
  boxatk: рамка вокруг войска (как box) → тот же выбор врага → правый щелчок → ≥ AFTER кадров.
Прогоны — work/77-commanders-stuck/oracle/<сцена>/ (frames.jsonl, meta.json — `target`, `orderFrame`).
"""
import json, shutil, struct, sys, time
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
from olib77 import *  # noqa
import olib77 as L
import oracle77 as O

O.FIELDS['at'] = (0x10f, '<H')
O.FIELDS['tg'] = (0x10d, '<H')
O.KEYS = list(O.FIELDS)
AFTER = int(__import__('os').environ.get('AFTER', '1000'))
ORDER_AT = 139


def foes_of(m, P):
    out = []
    for i, p in enumerate(m.man_ptrs(0x10000)):
        if not p:
            continue
        try:
            b = m.read(p, 0x220)
        except OSError:
            continue
        if struct.unpack_from('<I', b, 0xc4)[0] != P or struct.unpack_from('<H', b, 0xe9)[0]:
            continue
        tribe, hp = b[0xb2], struct.unpack_from('<i', b, 0x60)[0]
        if tribe in (0, 9) or hp <= 0:
            continue
        out.append({'i': i, 'x': struct.unpack_from('<h', b, 0xeb)[0], 'y': struct.unpack_from('<h', b, 0xed)[0],
                    'mode': struct.unpack_from('<i', b, 0x104)[0], 'do': struct.unpack_from('<i', b, 0x11c)[0], 'caste': b[0xb3]})
    return out


def comm_of(m):
    p = m.u32(MANS_ADDR + 4 * O.COMM)
    b = m.read(p, 0x220)
    return {'x': struct.unpack_from('<h', b, 0xeb)[0], 'y': struct.unpack_from('<h', b, 0xed)[0],
            'mode': struct.unpack_from('<i', b, 0x104)[0], 'at': struct.unpack_from('<H', b, 0x10f)[0]}


def run(kind):
    out = O.WORK / kind
    shutil.rmtree(out, ignore_errors=True)
    out.mkdir(parents=True)
    tmp = O.WORK / '_in' / kind / 'save'
    shutil.rmtree(tmp.parent, ignore_errors=True)
    tmp.mkdir(parents=True)
    shutil.copyfile(O.HUMAN_SAVE, tmp / 'save00.tsg')
    s = Session(f'x77-{kind}', saves=tmp)
    meta = {'id': kind, 'events': [], 'pokes': [], 'save': 'human-saves/save07.tsg', '_t0': time.time()}
    tr = None
    try:
        m = s.mem
        s.load(0)
        s.mark()
        s.live(f'move {O.TOWN35[0]} {O.TOWN35[1]}', 'sleep 0.3', f'rclick {O.TOWN35[0]} {O.TOWN35[1]}')
        if not s.live('wait_log "Shell Changed to Province Shell" 30'):
            raise RuntimeError('не вошли в 35')
        P = m.u32(CURPROV_ADDR)
        tr = O.Tracer(m, P)
        meta['prov'] = P
        O.ev(meta, s, 'entered', view=list(view_xy(m)))
        s.live('sleep 1')
        O.cam(s, P, 15, 192, meta)
        if kind == 'atk':
            d = comm_of(m)
            ok = False
            for dy in (-10, -14, -6, -18, 0, -22):
                x, y = O.screen_of(m, d['x'], d['y'])
                s.live(f'move {x} {y + dy}', 'sleep 0.3', f'click {x} {y + dy}', 'sleep 0.6')
                cur = O.sel(m, P)
                if cur == [O.COMM]:
                    O.ev(meta, s, 'select', man=O.COMM, at=[x, y + dy])
                    ok = True
                    break
                O.ev(meta, s, 'select-try', at=[x, y + dy], sel=cur[:8])
            if not ok:
                raise RuntimeError('760 не выделился')
        else:
            x0, y0 = O.screen_of(m, 5, 175)
            x1, y1 = O.screen_of(m, 16, 197)
            x0, y0 = max(2, x0 - 10), max(32, y0 - 25)
            s.live(f'move {x0} {y0}', 'sleep 0.2', 'down', f'move {(x0 + x1) // 2} {(y0 + y1) // 2}', 'sleep 0.2',
                   f'move {x1 + 10} {y1 + 8}', 'sleep 0.3', 'up', 'sleep 0.8')
            cur = O.sel(m, P)
            O.ev(meta, s, 'select-box', n=len(cur), rect=[x0, y0, x1 + 10, y1 + 8])
            meta['selBox'] = cur
        O.wait_frames(s, ORDER_AT - 12)
        c = comm_of(m)
        cand = [f for f in foes_of(m, P) if f['mode'] == 7 and f['do'] in (0, 3)]   # стоит в охране (идущего щелчок промахивается)
        cand.sort(key=lambda f: (f['x'] - c['x']) ** 2 + ((f['y'] - c['y']) ** 2) / 4)
        if not cand:
            raise RuntimeError('нет врага')
        t = cand[0]
        meta['target'] = t
        O.ev(meta, s, 'target', **t)
        O.cam(s, P, t['x'], t['y'], meta)
        ok = False
        for dy in (-10, -14, -6, -18):
            cur = next((f for f in foes_of(m, P) if f['i'] == t['i']), None)
            if not cur:
                break
            x, y = O.screen_of(m, cur['x'], cur['y'])
            s.live(f'move {x} {y + dy}', 'sleep 0.3', f'rclick {x} {y + dy}', 'sleep 0.5')
            c = comm_of(m)
            O.ev(meta, s, 'rclick', at=[x, y + dy], cell=[cur['x'], cur['y']], commAt=c['at'], commMode=c['mode'])
            if c['at'] == t['i']:
                ok = True
                break
            if c['mode'] == 0:   # промах — ушёл «идти»: сцена испорчена
                raise RuntimeError('правый щелчок мимо врага — приказ «идти»')
        if not ok:
            raise RuntimeError('приказ «атаковать» не дошёл')
        f0 = m.frame()
        meta['orderFrame'] = f0
        O.cam(s, P, 15, 185, meta)
        for df in (100, 300, AFTER // 2, AFTER):
            O.wait_frames(s, f0 + df, limit=400)
            s.shot(f'after{df:04d}')
        O.ev(meta, s, 'end')
    except Exception as e:  # noqa
        meta['error'] = repr(e)
        log(f'ОШИБКА: {e!r}')
    finally:
        if tr:
            meta['rows'] = tr.stop(out / 'frames.jsonl')
        for p in s.dir.glob('*.png'):
            shutil.copyfile(p, out / p.name)
        if (s.dir / 'game.log').exists():
            shutil.copyfile(s.dir / 'game.log', out / 'game.log')
        meta.pop('_t0', None)
        (out / 'meta.json').write_text(json.dumps(meta, ensure_ascii=False, indent=1, default=str))
        s.quit()


if __name__ == '__main__':
    run(sys.argv[2])
