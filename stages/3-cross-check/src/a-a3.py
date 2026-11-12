#!/usr/bin/env python3
"""A3: смена экранов в журнале эталона ↔ код (псевдокод этапа 1) ↔ порядок в 1-code-map/out/game/flow.md.

Код (статически, псевдокод work/1-code-map/decomp по манифесту этапа 1):
  - строки «Shell Changed to %s» / «Shell Restored to %s» печатают cConsole::ChangeShell / RestoreShell (libmvos);
  - имена «Realm Shell» / «Province Shell» задают конструкторы cRealmShell / cProvinceShell;
  - ChangeShell+RestoreShell зовут ровно две функции theocracy.real: FUN_081a67a0 и FUN_080bb590 — по flow.md это
    циклы Realm и Province.
Журнал (прогоны a3-* части A; --runs для других): каждая партия проверяется автоматом переходов по flow.md:
  новая партия: Single Player → Loading Game → *** Scenario Load *** → Loading OK → Shell Changed to Realm Shell →
                *** Initializing Campaign Game *** → (Ok) Shell Changed to Province Shell — без Realm-кадра между ними;
  загрузка:     Loading Game → load: save/… → *** Scenario Load *** → Loading OK → Shell Changed to Realm Shell, БЕЗ Initializing Campaign Game
                (flow.md п. 5: флаг +0xc сбрасывается при сохранении);
  дальше:       Province → (Escape) Shell Restored to Realm Shell; Realm → (правый клик) Shell Changed to Province Shell;
                Saving Game — только когда текущий экран Realm (flow.md п. 5); Back на заставке → Inint menu buttons.
Запуск: src/a-a3 [--runs id,...]. PASS — код и все переходы всех прогонов сходятся с flow.md.
"""
import glob
import importlib.util
import os
import re
import sys

_s = importlib.util.spec_from_file_location("alib", os.path.join(os.path.dirname(os.path.realpath(__file__)), "a-lib.py"))
L = importlib.util.module_from_spec(_s); _s.loader.exec_module(L)
DEC = os.path.join(L.MAIN, "work", "1-code-map", "decomp")


def func_blocks(path):
    cur, out = None, {}
    for line in open(path, errors="replace"):
        m = re.match(r"// @ ([0-9a-f]{8})", line)
        if m:
            cur = m.group(1); out[cur] = []
        elif cur:
            out[cur].append(line)
    return {k: "".join(v) for k, v in out.items()}


def check_code():
    ok = True
    man = open(os.path.join(L.S1, "manifest-dump.sha256")).read()
    files = {}
    for rel in ["libmvos.so.0.9/cConsole.c", "theocracy.real/cRealmShell.c", "theocracy.real/cProvinceShell.c",
                "theocracy.real/cApplication.c", "theocracy.real/_other/080b0000-080bffff.c"]:
        p = os.path.join(DEC, rel)
        sha = L.sha256(p)
        if ("%s  decomp/%s" % (sha, rel)) not in man:
            print("FAIL код: %s не совпадает с manifest-dump.sha256 этапа 1" % rel); ok = False
        files[rel] = open(p, errors="replace").read()
    c = files["libmvos.so.0.9/cConsole.c"]
    r1 = 'printf("Shell Changed to %s\\n"' in c and 'printf("Shell Restored to %s\\n"' in c
    r2 = 'cShell::cShell(param_1,"Realm Shell")' in files["theocracy.real/cRealmShell.c"]
    r3 = 'cShell::cShell(param_1,"Province Shell")' in files["theocracy.real/cProvinceShell.c"]
    print(("OK" if r1 else "FAIL"), "код: «Shell Changed/Restored to %s» печатает cConsole (libmvos)")
    print(("OK" if r2 and r3 else "FAIL"), "код: имена экранов — конструкторы cRealmShell / cProvinceShell")
    ok &= r1 and r2 and r3
    callers = {}
    for rel in ["theocracy.real/cApplication.c", "theocracy.real/_other/080b0000-080bffff.c"]:
        for a, body in func_blocks(os.path.join(DEC, rel)).items():
            if "ChangeShell" in body or "RestoreShell" in body:
                callers[a] = ("ChangeShell" in body, "RestoreShell" in body)
    # во всех остальных файлах theocracy.real вызовов нет
    others = [p for p in glob.glob(os.path.join(DEC, "theocracy.real", "**", "*.c"), recursive=True)
              if ("ChangeShell" in open(p, errors="replace").read() or "RestoreShell" in open(p, errors="replace").read())
              and not p.endswith(("cApplication.c", "080b0000-080bffff.c"))]
    r4 = callers == {"081a67a0": (True, True), "080bb590": (True, True)} and not others
    print(("OK" if r4 else "FAIL"), "код: ChangeShell+RestoreShell зовут только FUN_081a67a0 (flow.md: цикл Realm) и "
          "FUN_080bb590 (цикл Province): %s%s" % (sorted(callers), (" и ещё " + str(others)) if others else ""))
    flow = open(os.path.join(L.S1, "game", "flow.md")).read()
    r5 = "**Realm** (`FUN_081a67a0`" in flow and "**Province** (`FUN_080bb590`" in flow
    print(("OK" if r5 else "FAIL"), "flow.md называет FUN_081a67a0 циклом Realm и FUN_080bb590 циклом Province")
    return ok and r4 and r5


EV = [
    ("single", r"^Single Player"), ("loadreq", r"^load: save/"), ("loading", r"^Loading Game"),
    ("scnload", r"\*\*\* Scenario Load \*\*\*"), ("loadok", r"^Loading OK"),
    ("to_realm", r"Shell Changed to Realm Shell"), ("init", r"Initializing Campaign Game"),
    ("to_prov", r"Shell Changed to Province Shell"), ("back_realm", r"Shell Restored to Realm Shell"),
    ("saving", r"^Saving Game"), ("saveok", r"^Saving OK"), ("menu", r"^Inint menu buttons done"),
    ("gameover", r"GAME OVER"),
]


def check_run(d):
    evs = []
    for line in L.log_lines(d):
        for k, rx in EV:
            if re.search(rx, line):
                evs.append(k)
    state, errs, n = "menu", [], 0
    seen_menu = False
    i = 0
    while i < len(evs):
        e = evs[i]
        n += 1
        if e == "menu":
            if state not in ("menu", "intro"):
                errs.append("меню из состояния %s" % state)
            seen_menu = True
            state = "menu"
        elif e == "loading" and i + 1 < len(evs) and evs[i + 1] == "loadreq" and state == "menu":
            # загрузка из меню: FUN_081a07f0 печатает «Loading Game», затем выбор слота «load: …»
            i += 1; n += 1
            continue
        elif e in ("single", "loadreq"):
            kind = "new" if e == "single" else "load"
            want = (["loading", "scnload", "loadok", "to_realm", "init", "to_prov"] if kind == "new"
                    else ["scnload", "loadok", "to_realm"])
            got = evs[i + 1:i + 1 + len(want)]
            # Back на заставке: новая партия заканчивается меню вместо входа в провинцию
            if kind == "new" and got[:5] == want[:5] and len(got) >= 6 and got[5] == "menu":
                n += 5; i += 6; state = "intro"; continue
            if got != want:
                errs.append("%s: ожидалось %s, в журнале %s" % (kind, want, got))
                break
            if kind == "load" and "init" in evs[i + 1:i + 1 + len(want) + 1]:
                errs.append("после загрузки снова Initializing Campaign Game")
            n += len(want); i += 1 + len(want)
            state = "prov" if kind == "new" else "realm"
            continue
        elif e == "to_prov":
            if state != "realm":
                errs.append("вход в провинцию не из Realm (%s)" % state)
            state = "prov"
        elif e == "back_realm":
            if state != "prov":
                errs.append("возврат в Realm не из провинции (%s)" % state)
            state = "realm"
        elif e == "saving":
            if state != "realm":
                errs.append("сохранение не в Realm (%s)" % state)
        elif e == "saveok":
            pass
        elif e in ("init",):
            errs.append("Initializing Campaign Game вне новой партии")
        elif e == "gameover":
            pass
        else:
            errs.append("неожиданное событие %s в состоянии %s" % (e, state))
        i += 1
    return n, errs, evs


SELFTEST = {  # отрицательные контроли автомата: (журнал, должен ли пройти)
    "нормальная партия": ("Inint menu buttons done.\nSingle Player\nLoading Game\n*** Scenario Load ***\nLoading OK\n"
                          "Shell Changed to Realm Shell\n*** Initializing Campaign Game  ***\nShell Changed to Province Shell\n"
                          "Shell Restored to Realm Shell\nSaving Game\nSaving OK\n", True),
    "сохранение в провинции": ("Inint menu buttons done.\nSingle Player\nLoading Game\n*** Scenario Load ***\nLoading OK\n"
                               "Shell Changed to Realm Shell\n*** Initializing Campaign Game  ***\nShell Changed to Province Shell\n"
                               "Saving Game\n", False),
    "заставка после загрузки": ("Inint menu buttons done.\nLoading Game\nload: save/save00.tsg\n*** Scenario Load ***\n"
                                "Loading OK\nShell Changed to Realm Shell\n*** Initializing Campaign Game  ***\n", False),
    "Realm до загрузки": ("Inint menu buttons done.\nSingle Player\nShell Changed to Realm Shell\nLoading Game\n"
                          "*** Scenario Load ***\nLoading OK\n", False),
}


def selftest():
    import tempfile
    d = tempfile.mkdtemp()
    good = True
    for k, (t, want) in SELFTEST.items():
        open(os.path.join(d, "game.log"), "w").write(t)
        errs = check_run(d)[1]
        res = not errs
        print(("OK  " if res == want else "FAIL"), "самопроверка «%s»: %s" % (k, errs or "проходит"))
        good &= res == want
    return good


def main():
    args = sys.argv[1:]
    if "--runs" in args:
        ids = args[args.index("--runs") + 1].split(",")
    else:
        ids = sorted(os.path.basename(os.path.dirname(p)) for p in glob.glob(os.path.join(L.RUNS, "a3-*", "game.log")))
    ok = selftest()
    ok &= check_code()
    total = bad = 0
    kinds = {"new": 0, "load": 0, "back": 0, "prov": 0, "realm": 0, "save": 0}
    for rid in ids:
        d = os.path.join(L.RUNS, rid)
        n, errs, evs = check_run(d)
        total += n
        kinds["new"] += evs.count("single"); kinds["load"] += evs.count("loadreq")
        kinds["prov"] += evs.count("to_prov"); kinds["realm"] += evs.count("back_realm"); kinds["save"] += evs.count("saving")
        if errs:
            bad += 1; ok = False
            print("FAIL %s: %s" % (rid, "; ".join(errs)))
        else:
            print("OK   %s: событий %d: %s" % (rid, n, " ".join(evs)))
    print("прогонов %d, событий проверено %d; новых партий %d, загрузок %d, входов в провинцию %d, выходов в Realm %d, сохранений %d"
          % (len(ids), total, kinds["new"], kinds["load"], kinds["prov"], kinds["realm"], kinds["save"]))
    L.verdict(ok and bad == 0 and len(ids) > 0)


if __name__ == "__main__":
    main()
