#!/usr/bin/env python3
"""Манифест жирного части A (не в git): кадры, журналы, gmon.out, сохранения последних прогонов a3-* и файлы
work/3-cross-check/a/ → stages/3-cross-check/out/parts/a-manifest.sha256 (пути от ~/workspace/theocracy).
Запуск: src/a-manifest [--check]."""
import glob
import hashlib
import os
import sys

MAIN = os.path.expanduser("~/workspace/theocracy")
OUT = os.path.join(os.path.dirname(os.path.dirname(os.path.realpath(__file__))), "out", "parts", "a-manifest.sha256")
PREFIXES = ["a3-a1-birth", "a3-a1-build8", "a3-a1-build4", "a3-a1-build8max", "a3-a1-spain", "a3-e1-full-1", "a3-e1-full-2",
            "a3-e1-buildings", "a3-e1-console", "a3-e1-back", "a3-e2-F", "a3-e2-A", "a3-e2-B", "a3-e2-LA", "a3-e2-LB", "a3-e2-LLA"]
EXTRA_RUNS = ["a3-spell1", "a3-spell2", "a3-x-spell", "a3-saveA", "a3-test-probe", "a3-x-reload2", "a3-spain2"]  # разведка и попытки (для a.md)


def files():
    out = []
    runs = os.path.join(MAIN, "work", "0-oracle", "runs")
    for p in PREFIXES:
        c = sorted(glob.glob(os.path.join(runs, p + "-*", "result.json")), key=os.path.getmtime)
        c = [f for f in c if __import__("json").load(open(f)).get("ok")]  # только успешные прогоны
        if c:
            d = os.path.dirname(c[-1])
            out += [f for f in glob.glob(os.path.join(d, "*")) if f.endswith((".png", ".log", ".json", "gmon.out"))]
            out += glob.glob(os.path.join(d, "save", "*"))
    for r in EXTRA_RUNS:
        d = os.path.join(runs, r)
        out += [f for f in glob.glob(os.path.join(d, "*")) if f.endswith((".png", ".log", ".json"))]
    out += [f for f in glob.glob(os.path.join(MAIN, "work", "3-cross-check", "a", "**", "*"), recursive=True)
            if os.path.isfile(f) and not f.endswith(".png")]
    return sorted(set(out))


def main():
    lines = ["%s  %s" % (hashlib.sha256(open(f, "rb").read()).hexdigest(), os.path.relpath(f, MAIN)) for f in files()]
    if "--check" in sys.argv:
        bad = 0
        for line in open(OUT):
            if line.startswith("#"):
                continue
            h, p = line.rstrip("\n").split("  ", 1)
            f = os.path.join(MAIN, p)
            if not os.path.exists(f) or hashlib.sha256(open(f, "rb").read()).hexdigest() != h:
                print("не совпало:", p); bad += 1
        print("PASS" if not bad else "FAIL")
        sys.exit(1 if bad else 0)
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    open(OUT, "w").write("# sha256  путь от ~/workspace/theocracy — жирное части A этапа 3 (src/a-manifest)\n" + "\n".join(lines) + "\n")
    print(len(lines), "файлов →", OUT)


if __name__ == "__main__":
    main()
