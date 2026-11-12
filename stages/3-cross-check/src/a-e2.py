#!/usr/bin/env python3
"""E2: сохранение и загрузка работают — сильная проверка (различающая).

Три состояния мира: F — свежая партия без сохранения/загрузки (`menu prophecy province realm`, время не пускали);
A — `menu prophecy province realm save` (≈4 игровых дня); B — `menu prophecy province march work grow realm save`
(отряд, лесопилка достроена, ≈100+ дней). В конце каждого — зонд `a-probe.txt` (время стоит): missionstat (дата
обработчика миссий), aiprov (силы ИИ у своей провинции), кадр Realm, повторное сохранение в слот 1, вход в провинцию, кадр.
Затем LA, LB — новые запуски игры `menu load --saves <save A|B>` и тот же зонд.
Проверки:
  1. журнал загрузки: load:/Loading OK/Realm, без «Initializing Campaign Game» (заставка не повторяется);
  2. дата и aiprov после загрузки = как у сохранявшего прогона; у A, B, F даты попарно разные;
  3. кадр Realm зонда: LA = A, LB = B (≤0.05%); LA ≠ LB и LA ≠ F по области даты (верхняя полоса 380..520 × 0..28) — не 0;
     кадр провинции: LB ≈ B (≤1%, анимация), LB ≠ LA заметно (>2%);
  4. файл (без заголовка 0x00–0x3f — буфер имени с мусором, см. 0-oracle STAGE.md): S0 — сохранение, S1 — загрузка S0 и
     сохранение, S2 — загрузка S1 и сохранение (прогон a3-e2-LLA). S1 ≠ S0 в одинаковом числе байт у A и B (<2%),
     S2 = S0 побайтно (смена значений с периодом 2, см. a.md); A ≠ B ≠ F.
Запуск: src/a-e2 [--reuse]. PASS/FAIL последней строкой. Копии сохранений — work/3-cross-check/a/e2/.
"""
import importlib.util
import json
import os
import re
import shutil
import sys

_s = importlib.util.spec_from_file_location("alib", os.path.join(os.path.dirname(os.path.realpath(__file__)), "a-lib.py"))
L = importlib.util.module_from_spec(_s); _s.loader.exec_module(L)

PROBE = L.scen("a-probe.txt")
E2 = os.path.join(L.WORK, "e2")
DATEBOX = (380, 0, 520, 28)


def run(args, rid, reuse):
    if reuse:
        try:
            return L.latest(rid)
        except SystemExit:
            pass
    return L.run_oracle(args, rid, timeout=900)


def probe_state(d):
    t = open(os.path.join(d, "game.log"), errors="replace").read()
    dates = re.findall(r"CurrentTime\s*:\s*(\S+)", t)
    ai = re.findall(r"^console\|\s+\S+ :\s+\d+ days.*$", t, re.M)
    return (dates[-1] if dates else None), ai


def body(path):
    return open(path, "rb").read()[0x40:]


def main():
    reuse = "--reuse" in sys.argv
    ok = True
    os.makedirs(E2, exist_ok=True)
    plan = {
        "F": (["menu", "prophecy", "province", "realm", PROBE], "a3-e2-F"),
        "A": (["menu", "prophecy", "province", "realm", "save", PROBE], "a3-e2-A"),
        "B": (["menu", "prophecy", "province", "march", "work", "grow", "realm", "save", PROBE], "a3-e2-B"),
    }
    D, S = {}, {}
    for k, (args, rid) in plan.items():
        d, res = run(args, rid, reuse)
        D[k] = d
        if not res.get("ok"):
            print("FAIL прогон %s: %s" % (rid, res.get("error"))); ok = False; continue
        # исходное сохранение = save00 после зонда (зонд пересохраняет то же состояние: время стоит)
        dst = os.path.join(E2, k); os.makedirs(dst, exist_ok=True)
        if not reuse:
            shutil.copy(os.path.join(d, "save", "save00.tsg"), os.path.join(dst, "save00.tsg"))
        S[k] = os.path.join(dst, "save00.tsg")
    for k in ("A", "B"):
        rid = "a3-e2-L" + k
        d, res = run(["menu", "load", PROBE, "--saves", os.path.join(E2, k)], rid, reuse)
        D["L" + k] = d
        if not res.get("ok"):
            print("FAIL прогон %s: %s" % (rid, res.get("error"))); ok = False
    if not ok:
        L.verdict(False)

    def chk(cond, msg):
        nonlocal ok
        print(("OK  " if cond else "FAIL"), msg)
        ok &= bool(cond)

    # 1. журнал загрузки
    for k in ("LA", "LB"):
        t = open(os.path.join(D[k], "game.log"), errors="replace").read()
        chk(re.search(r"^load: save/save00\.tsg", t, re.M) and re.search(r"^Loading OK", t, re.M)
            and "Shell Changed to Realm Shell" in t and "Initializing Campaign Game" not in t,
            "%s: load:/Loading OK/Realm, заставки (Initializing Campaign Game) нет" % k)
    # 2. дата и aiprov
    st = {k: probe_state(D[k]) for k in D}
    for k in st:
        print("     %s: дата %s, aiprov %d строк: %s" % (k, st[k][0], len(st[k][1]), " | ".join(s.split("|", 1)[1].strip() for s in st[k][1][:3])))
    chk(st["LA"][0] == st["A"][0] and st["LB"][0] == st["B"][0], "дата после загрузки = дата сохранения (A %s, B %s)" % (st["A"][0], st["B"][0]))
    chk(len({st["A"][0], st["B"][0], st["F"][0]}) == 3, "даты A, B, F попарно разные")
    chk(st["LA"][1] == st["A"][1] and st["LB"][1] == st["B"][1] and st["A"][1], "aiprov после загрузки = как при сохранении")
    chk(st["F"][1] != st["A"][1], "aiprov свежей партии (до первого хода времени) ≠ A — справочно: у F таблица ИИ ещё не заполнена "
        "(43690 days / -1431655766 = 0xAAAAAAAA), после загрузки — заполнена")
    # 3. кадры
    fr = lambda k, n: os.path.join(D[k], n + ".png")
    dA = L.frame_diff(fr("LA", "probe-realm"), fr("A", "probe-realm"))
    dB = L.frame_diff(fr("LB", "probe-realm"), fr("B", "probe-realm"))
    dAB = L.frame_diff(fr("LA", "probe-realm"), fr("LB", "probe-realm"), DATEBOX)
    dAF = L.frame_diff(fr("LA", "probe-realm"), fr("F", "probe-realm"), DATEBOX)
    dAFfull = L.frame_diff(fr("LA", "probe-realm"), fr("F", "probe-realm"))
    chk(dA <= 0.05 and dB <= 0.05, "Realm: LA vs A %.3f%%, LB vs B %.3f%% (≤0.05%%)" % (dA, dB))
    chk(dAB > 0 and dAF > 0, "Realm, область даты: LA vs LB %.2f%%, LA vs F %.2f%% (>0; весь кадр LA vs F %.3f%% — "
        "вот почему сверка всего кадра с порогом 0.5%% не различает)" % (dAB, dAF, dAFfull))
    pB = L.frame_diff(fr("LB", "probe-prov"), fr("B", "probe-prov"))
    pAB = L.frame_diff(fr("LB", "probe-prov"), fr("LA", "probe-prov"))
    pA = L.frame_diff(fr("LA", "probe-prov"), fr("A", "probe-prov"))
    chk(pB <= 3 and pA <= 3 and pAB > 20, "провинция: LA vs A %.3f%%, LB vs B %.3f%% (≤3%%: анимация и сдвиг строя воинов, "
        "см. a.md), LB vs LA %.2f%% (>20%%)" % (pA, pB, pAB))
    # 4. файлы: S0 — сохранение новой партии, S1 — загрузка S0 → сохранение, S2 — загрузка S1 → сохранение.
    #    Наблюдение (a.md): S1 ≠ S0 в ~4.3 КБ (поля людей, период 2), а S2 = S0 побайтно.
    d1 = {}
    for k in ("A", "B"):
        s1 = os.path.join(D["L" + k], "save", "save00.tsg")
        a, b = body(S[k]), body(s1)
        d1[k] = [i for i, (x, y) in enumerate(zip(a, b)) if x != y] + ([-1] if len(a) != len(b) else [])
        print("     %s: S0 vs S1 (загрузка → сохранение): отличий %d байт из %d" % (k, len(d1[k]), len(a)))
    chk(len(d1["A"]) == len(d1["B"]) and d1["A"][:200] == d1["B"][:200] and 0 < len(d1["A"]) < 0.02 * len(body(S["A"])),
        "S1 ≠ S0: у A и B одинаково %d байт (<2%%), начало списка смещений совпадает (дальше записи сдвинуты: B длиннее)"
        % len(d1["A"]))
    s1dir = os.path.join(E2, "A1"); os.makedirs(s1dir, exist_ok=True)
    if not reuse or not os.path.exists(os.path.join(s1dir, "save00.tsg")):
        shutil.copy(os.path.join(D["LA"], "save", "save00.tsg"), os.path.join(s1dir, "save00.tsg"))
    d2, res = run(["menu", "load", PROBE, "--saves", s1dir], "a3-e2-LLA", reuse)
    if res.get("ok"):
        s2 = body(os.path.join(d2, "save", "save00.tsg")); a = body(S["A"])
        n2 = sum(1 for x, y in zip(a, s2) if x != y) + abs(len(a) - len(s2))
        chk(n2 == 0, "A: S2 (загрузка S1 → сохранение) = S0 побайтно с 0x40 (отличий %d) — два цикла возвращают исходное" % n2)
        chk(probe_state(d2)[0] == st["A"][0], "A: дата после второй загрузки = %s" % st["A"][0])
    else:
        chk(False, "прогон a3-e2-LLA: %s" % res.get("error"))
    a, b, f = body(S["A"]), body(S["B"]), body(S["F"])
    dab = sum(1 for x, y in zip(a, b) if x != y) + abs(len(a) - len(b))
    daf = sum(1 for x, y in zip(a, f) if x != y) + abs(len(a) - len(f))
    chk(dab > 0 and daf > 0, "файлы различаются: A vs B %d байт, A vs F %d байт" % (dab, daf))
    with open(os.path.join(E2, "manifest.sha256"), "w") as m:
        for k in sorted(S):
            m.write("%s  %s\n" % (L.sha256(S[k]), S[k]))
    L.verdict(ok)


if __name__ == "__main__":
    main()
