"""Эталон: окно TeamHandler — перетаскивание бегунка окна лидеров (cVOLdrWindow, vtable 0x0836a920; ползунок +0xe4,
бегунок +0x15c) и окна «одиноких» (cVOInfWindow; ползунок +0x150, бегунок +0x1c8). Запись: y указателя → y бегунка (+0x2c),
значение ползунка (+0x84), диапазон (+0x80), y клиента (+0x70 + 0x2c у лидеров; +0xe0 + 0x2c у «одиноких»); кадры."""
import json, os, sys
import omem


def state(m, w, kind):
    if kind == 'ldr':
        sl, db, cl = w + 0xe4, m.u32(w + 0x15c), w + 0x70
    else:
        sl, db, cl = w + 0x150, m.u32(w + 0x1c8), w + 0xe0
    return dict(thumb_y=m.i32(db + 0x2c), thumb_x=m.i32(db + 0x28), thumb_h=m.i32(db + 0x34), bound_h=m.i32(db + 0x7c),
                value=m.i32(sl + 0x84), max=m.i32(sl + 0x80), page=m.i32(sl + 0x88), client_y=m.i32(cl + 0x2c),
                slider_abs=(m.i32(sl + 0x56), m.i32(sl + 0x5a)), slider_h=m.i32(sl + 0x34))


def drag(kind, x, y0, dys, name):
    m = omem.Mem()
    vt = 0x0836a920 if kind == 'ldr' else 0x0836a8a0
    ws = [o for o in m.objects(vt)]
    if kind != 'ldr':
        ws = [o for o in ws if m.i32(o + 0x56) >= 0]
    w = ws[0]
    out = [dict(dy=None, **state(m, w, kind))]
    print(json.dumps(out[-1]), flush=True)
    omem.live(f'move {x} {y0}', 'sleep 0.4', 'down', 'sleep 0.3')
    for dy in dys:
        omem.live(f'move {x} {y0 + dy}', 'sleep 0.4')
        p = omem.shot(f'{name}-{"p" if dy >= 0 else "m"}{abs(dy):03d}')
        out.append(dict(dy=dy, y=y0 + dy, shot=os.path.basename(p), **state(m, w, kind)))
        print(json.dumps(out[-1]), flush=True)
    omem.live('up', 'sleep 0.4')
    return out


if __name__ == '__main__':
    kind = sys.argv[1]
    x, y0 = int(sys.argv[2]), int(sys.argv[3])
    dys = [int(a) for a in sys.argv[4].split(',')]
    rows = drag(kind, x, y0, dys, sys.argv[5])
    json.dump(rows, open(os.path.join(omem.ROOT, f'work/40-shell-tails-3/team-{sys.argv[5]}.json'), 'w'), indent=1)
