"""Эталон: ползунок блока значков (cVOManBar + 0x70, cVOSlider): родитель (+0xc), флаг снятия (+0x4c), значение/диапазон
бара — после действия; и кадр боковой панели."""
import json, sys
import omem


def probe(name):
    m = omem.Mem()
    p = m.objects(0x0832c580)[0]
    bar = p + 0x42d4 + 0x70
    sl = bar + 0x70
    r = dict(name=name, slider_parent=hex(m.u32(sl + 0xc)), attached=m.u32(sl + 0xc) == bar, remove_flag=m.u8(sl + 0x4c),
             value=m.i32(bar + 0xf4), range=m.i32(bar + 0xf0), group_panel_attached=m.u32(p + 0x42e0) == p,
             shot=omem.shot(name))
    print(json.dumps(r))
    return r


if __name__ == '__main__':
    if len(sys.argv) > 2:
        omem.live(*sys.argv[2:])
    probe(sys.argv[1])
