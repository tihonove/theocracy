"""Замер эталона: «−» касты в панели выделенных (cVOManIcon, кнопка cVOAButton с сообщением 0x45 + каста) — удержание N мс →
k (+0xe5) к отпусканию, накопитель acc (+0xe9) до/после, на сколько уменьшилось число в значке (+0x2dc).
Перед замером: Alt+s (все рабы, панель группы). Записи — JSON в stdout."""
import json, sys, time
import omem

SLAVE = 0x19
ICON_VT = 0x0832c680  # vtable cVOManIcon


def find(m):
    btn = [o for o in m.objects(m.base('libmvos.so.0.9') + 0x9a140)
           if m.u32(o + 0x38) & 0xffff == 0x45 + SLAVE and m.i32(o + 0x56) > 600]
    icon = [o for o in m.objects(ICON_VT) if m.i32(o + 0x56) > 600 and m.i16(o + 0x2dc) > 1]
    return btn[0], icon[0]


def main(holds):
    m = omem.Mem()
    btn, icon = find(m)
    x, y = m.i32(btn + 0x56) + 7, m.i32(btn + 0x5a) + 7
    out = []
    for ms in holds:
        probe = lambda: (m.i32(omem.PROV_FRAME), m.u8(btn + 0xb8), m.u32(btn + 0xe5), m.u32(btn + 0xe9), m.i16(icon + 0x2dc))
        before, rec, after = omem.hold(m, x, y, ms, probe)
        armed = [r for r in rec if r[1][1]]
        row = dict(hold_ms=ms, armed_ms=round((armed[-1][0] - armed[0][0]) * 1000) if armed else 0, k_max=max(r[1][2] for r in rec),
                   acc_before=before[3], acc_after=after[3], count_before=before[4], count_after=after[4], dropped=before[4] - after[4])
        print(json.dumps(row), flush=True)
        out.append(row)
        time.sleep(1.0)
    return out


if __name__ == '__main__':
    main([int(a) for a in sys.argv[1:]])
