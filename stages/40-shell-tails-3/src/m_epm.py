"""Замер эталона: «выгнать» epm cVOBldMen (пирамида a-pyr, 6 рабов внутри) — удержание N мс → F кадров, сообщений.
Сеанс: out/run menu load --saves <a-pyr> --session; в провинции 25 щелчок по пирамиде, emp (749, 545). Записи — JSON в stdout."""
import json, sys, time
import omem

EPM = (687, 282)  # кнопка epm места 0 (abs 680, 275; epm.raw)


def main(holds):
    m = omem.Mem()
    btn = [o for o in m.objects(m.base('libmvos.so.0.9') + 0x9a140)
           if m.u32(o + 0x38) & 0xffff == 0xc6 and m.i32(o + 0x56) == 680 and m.i32(o + 0x5a) == 275][0]
    bm = m.objects(0x0832c040)[0]
    out = []
    for ms in holds:
        inside = m.i32(bm + 0x3bc)
        probe = lambda: (m.i32(omem.PROV_FRAME), m.u8(btn + 0xb8), m.u32(btn + 0xe5), m.u32(btn + 0xe9), m.i32(bm + 0x3bc))
        before, rec, after = omem.hold(m, *EPM, ms, probe)
        armed = [r for r in rec if r[1][1]]
        F = max(r[1][2] for r in rec)
        frames = len({r[1][0] for r in armed})
        dur = (armed[-1][0] - armed[0][0]) * 1000 if armed else 0
        row = dict(hold_ms=ms, armed_ms=round(dur), k_max=F, pf_armed=frames, inside_before=inside, inside_after=after[4],
                   left=inside - after[4], acc_after=after[3])
        print(json.dumps(row), flush=True)
        out.append(row)
        time.sleep(1.0)
    return out


if __name__ == '__main__':
    main([int(x) for x in sys.argv[1:]])


def refill(wait=40):
    """emv → «+» раба зажат 2,5 с (назначить свободных) → ждать, пока войдут → emp."""
    omem.live('click 749 545', 'sleep 1.5', 'move 756 273', 'sleep 0.4', 'down', 'sleep 2.5', 'up', f'sleep {wait}',
              'click 749 545', 'sleep 1.5')


def series(holds):
    rows = []
    for ms in holds:
        refill()
        rows += main([ms])
    return rows
