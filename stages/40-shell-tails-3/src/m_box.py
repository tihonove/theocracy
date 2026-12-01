"""Замер эталона: ящик значения cVOValueBox (vtable 0x08314660) — Trash в Province Info. Удержание ▲: down, sleep S, up
одной пачкой живого сеанса; опрос памяти: значение +0x2c0, d +0x2d0, w +0x2d4, кадры — Frame_Counter libmvos. F — число
кадров с нажатой ▲ по последней паре (d, w) до сброса (однозначна при F < 40), иначе по счётчику кадров.
Записи — JSON в stdout."""
import json, sys, threading, time
import omem

VT = 0x08314660


def m2_steps(F):
    """Сумма шагов vslot2 0x8080740 за F кадров (кадр нажатия — первый), без +1 отпускания; и (d, w) после каждого кадра."""
    d, w, v, seq = 40, 4, 0, []
    for _ in range(F):
        old = w
        w -= 1
        if old == 0:
            d = max(1, 9 * d // 10)
            w = d // 10
            v += 20 // (d + 1) + 1
        seq.append((d, w))
    return v, seq


def main(stored_max, sleeps):
    m = omem.Mem()
    box = [o for o in m.objects(VT) if m.i32(o + 0x2cc) == stored_max and m.i32(o + 0x56) > 0][0]
    up, dn = box + 0x70, box + 0x160
    ux, uy = m.i32(up + 0x56) + 5, m.i32(up + 0x5a) + 4
    dx, dy = m.i32(dn + 0x56) + 5, m.i32(dn + 0x5a) + 4
    fc = m.base('libmvos.so.0.9') + omem.FRAME_COUNTER
    _, seq = m2_steps(400)
    out = []
    for s in sleeps:
        omem.live(f'move {dx} {dy}', 'sleep 0.3', 'down', 'sleep 1.5', 'up', 'sleep 0.3', f'move {ux} {uy}', 'sleep 0.3')  # к 0
        v0 = m.i32(box + 0x2c0)
        rec, stop = [], threading.Event()

        def run():
            while not stop.is_set():
                rec.append((m.u32(fc), m.i32(box + 0x2d0), m.i32(box + 0x2d4), m.i32(box + 0x2c0)))
        th = threading.Thread(target=run)
        th.start()
        omem.live('down', f'sleep {s}', 'up')
        time.sleep(0.3)
        stop.set()
        th.join()
        v1 = m.i32(box + 0x2c0)
        held = [r for r in rec if not (r[1] == 40 and r[2] == 4)]
        last = held[-1] if held else None
        F_dw = [i + 1 for i, x in enumerate(seq) if last and x == (last[1], last[2])]
        F_fc = (held[-1][0] - held[0][0] + 1) if held else 0
        F = F_dw[0] if len(F_dw) == 1 else F_fc
        steps, _ = m2_steps(F)
        row = dict(sleep_s=s, v_before=v0, v_after=v1, delta=v1 - v0, F_by_dw=F_dw[:1], F_by_counter=F_fc,
                   expected=min(steps + 1, stored_max - v0), last_dw=last[1:3] if last else None)
        print(json.dumps(row), flush=True)
        out.append(row)
    return out


if __name__ == '__main__':
    main(int(sys.argv[1]), [float(a) for a in sys.argv[2:]])
