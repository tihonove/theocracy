"""Эталон: значение ползунка блока значков каст (cVOManBar +0xf4 = cVOManPanel + 0x42d4 + 0x70 + 0xf4) и диапазон (+0xf0) —
опрос памяти во время действия (рамка, щелчок). Печатает смену значений по времени."""
import json, sys, threading, time
import omem

VT = 0x0832c580


def watch(cmds, name):
    m = omem.Mem()
    p = m.objects(VT)[0]
    bar = p + 0x42d4 + 0x70
    rec, stop = [], threading.Event()

    def run():
        last = None
        while not stop.is_set():
            s = (m.i32(bar + 0xf4), m.i32(bar + 0xf0), m.i32(omem.PROV_FRAME))
            if last is None or s[:2] != last[:2]:
                rec.append((round(time.monotonic(), 4),) + s)
                last = s
            time.sleep(0.0003)
    th = threading.Thread(target=run)
    th.start()
    time.sleep(0.1)
    omem.live(*cmds)
    time.sleep(0.5)
    stop.set()
    th.join()
    print(name, json.dumps(rec))
    return rec


if __name__ == '__main__':
    watch(sys.argv[2:], sys.argv[1])
