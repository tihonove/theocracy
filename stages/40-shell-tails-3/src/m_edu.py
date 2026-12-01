"""Замер эталона: ящик обучения Province Info (cVOEducationBox → cVOValueBox, vtable 0x08314660, пределы 0…999999) —
удержание ▲ так же, как Trash (m_box.py). Сохранение: состояние порта built/t40-edu-governor (mk-saves.test.ts → saves/t40-edu-governor).
Ящик — строка касты 0xf (строка 0, FUN_080812b0): cVOValueBox с max (+0x2cc) 999999 и кнопками (у недоступного ящика кнопок нет),
верхний по экрану. Перед замером: 25 → i (Province Info). Подкоманды: list — ящики и кнопки; hold <s…> — замер. Записи — JSON."""
import json, sys, threading, time
import omem
from m_box import VT, m2_steps

EDU_MAX = 999999


def boxes(m):
    out = []
    for o in m.objects(VT):
        if m.i32(o + 0x2cc) != EDU_MAX:
            continue
        up, dn = o + 0x70, o + 0x160
        out.append(dict(box=o, x=m.i32(o + 0x56), y=m.i32(o + 0x5a), value=m.i32(o + 0x2c0), min=m.i32(o + 0x2c8),
                        up=(m.i32(up + 0x56), m.i32(up + 0x5a)), dn=(m.i32(dn + 0x56), m.i32(dn + 0x5a)),
                        up_vt=hex(m.u32(up + 8)), up_parent=hex(m.u32(up + 0xc))))
    return sorted(out, key=lambda b: b['y'])


def main(sleeps, box_index=0):
    m = omem.Mem()
    bs = [b for b in boxes(m) if b['up_parent'] != '0x0']  # кнопки подключены — ящик доступен
    b = bs[box_index]
    box = b['box']
    ux, uy = b['up'][0] + 5, b['up'][1] + 4
    dx, dy = b['dn'][0] + 5, b['dn'][1] + 4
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
                   expected=min(steps + 1, EDU_MAX - v0), last_dw=last[1:3] if last else None)
        print(json.dumps(row), flush=True)
        out.append(row)
    return out


if __name__ == '__main__':
    if sys.argv[1] == 'list':
        print(json.dumps(boxes(omem.Mem()), indent=1))
    else:
        main([float(a) for a in sys.argv[2:]])
