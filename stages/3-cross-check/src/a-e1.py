#!/usr/bin/env python3
"""E1: партия Prophecy играется в эталоне (сценарии этапа 0 + Back на заставке).

Прогоны (id a3-e1-*): полная цепочка `menu prophecy province march work grow realm panels save play` ×2,
`menu prophecy province buildings`, `menu prophecy province console`, `menu prophecy a-back` (Back на заставке).
Каждый прогон: result.json ok, корректный выход (код 0, gmon.out), нужные строки журнала, кадры на месте.
Запуск: src/a-e1 [--reuse]  (--reuse — не гонять эталон, проверить прошлые прогоны a3-e1-*).
"""
import importlib.util
import os
import re
import sys

_s = importlib.util.spec_from_file_location("alib", os.path.join(os.path.dirname(os.path.realpath(__file__)), "a-lib.py"))
L = importlib.util.module_from_spec(_s); _s.loader.exec_module(L)

FULL = ["menu", "prophecy", "province", "march", "work", "grow", "realm", "panels", "save", "play"]
RUNS = [
    ("a3-e1-full-1", FULL, [r"Initializing Campaign Game", r"Shell Changed to Province Shell", r"^Press forced",
                            r"NAME:.*\[Lumberyard\]", r"A Lumberyard has built in the Halls of Freedom",
                            r"Shell Restored to Realm Shell", r"Activating time condition on mission \[Mystery of Nine Hills\]",
                            r"^Saving OK"],
     ["province", "march-after", "work-sent", "grow-built", "realm", "settings", "diplomacy", "provinfo", "storage",
      "realm-time", "saved", "play"]),
    ("a3-e1-full-2", FULL, None, None),
    ("a3-e1-buildings", ["menu", "prophecy", "province", "buildings"], [r"Shell Changed to Province Shell"], ["buildings", "place-red"]),
    ("a3-e1-console", ["menu", "prophecy", "province", "console"], [r"^console\| RouteSearch statistics:",
                                                                     r"^console\| You can use the following developer commands:"], ["console"]),
    ("a3-e1-back", ["menu", "prophecy", L.scen("a-back.txt")], [r"Initializing Campaign Game", r"^Inint menu buttons done"], ["back-menu"]),
]


def main():
    reuse = "--reuse" in sys.argv
    ok = True
    for rid, sc, logs, shots in RUNS:
        if rid == "a3-e1-full-2":
            logs, shots = RUNS[0][2], RUNS[0][3]
        if reuse:
            d, res = L.latest(rid)
        else:
            d, res = L.run_oracle(sc, rid, timeout=900)
        errs = []
        if not res.get("ok"):
            errs.append("прогон не ok: %s" % res.get("error"))
        if not res.get("graceful_exit"):
            errs.append("выход не корректный")
        if not os.path.exists(os.path.join(d, "gmon.out")):
            errs.append("нет gmon.out")
        text = "\n".join(L.log_lines(d))
        for rx in logs:
            if not re.search(rx, text, re.M):
                errs.append("нет в журнале: %s" % rx)
        if rid == "a3-e1-back" and len(re.findall(r"^Inint menu buttons done", text, re.M)) < 2:
            errs.append("Back не вернул в меню (строка меню одна)")
        crash = re.findall(r"dspshim: CRASH.*", text)
        if crash:
            errs.append("падение: %s" % crash[0])
        for s in shots:
            if not os.path.exists(os.path.join(d, s + ".png")):
                errs.append("нет кадра %s.png" % s)
        print(("OK  " if not errs else "FAIL"), rid, "%.0f с" % (res.get("seconds") or 0), d, "; ".join(errs))
        ok &= not errs
    L.verdict(ok)


if __name__ == "__main__":
    main()
