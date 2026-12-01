"""Эталон: кто выделен — manByIndex (0x085c1120, cMan*[]), бит 7 cMan +0xf8 (selbit), номер +0x96, каста +0xb3."""
import json, struct, sys
import omem

MAN_BY_INDEX = 0x085c1120


def selected(m, n=4000):
    arr = struct.unpack(f'<{n}I', m.read(MAN_BY_INDEX, 4 * n))
    out = []
    for i, p in enumerate(arr):
        if p and m.u8(p + 0xf8) & 0x80:
            out.append(dict(index=struct.unpack('<H', m.read(p + 0x96, 2))[0], caste=m.u8(p + 0xb3)))
    return out


if __name__ == '__main__':
    s = selected(omem.Mem())
    print(json.dumps(s))
