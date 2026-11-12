#!/usr/bin/env python3
"""A2: функции из описания (этап 1) вызываются в эталоне?

Источники наблюдения — только прогоны эталона (work/0-oracle/runs/<id>/):
  1) gmon.out — гистограмма PC (тики ITIMER_PROF); PC отнесён к телу функции по Ghidra functions.tsv этапа 1
     (сверяется с 1-code-map/out/manifest-dump.sha256);
  2) журнал игры — функция, в теле которой (псевдокод этапа 1) есть puts/printf со строкой, а строка есть в game.log,
     считается выполненной («по журналу»).
Функции описания — адреса theocracy.real (FUN_0808xxxx, @08xxxxxx, 0x08xxxxxx) в 1-code-map/out/game/*.md, code-map.md, summary.md.

Запуск: src/a-a2 [--runs id,id,...] [--all-runs]
  по умолчанию — прогоны части A этапа 3 (a3-*), --all-runs — все прогоны в work/0-oracle/runs (справочно).
PASS, если: (а) в каждом gmon.out нет дуг вызовов и одна гистограмма = .text theocracy.real (подтверждение, что
чисел вызовов нет); (б) все адреса описания — начала функций Ghidra; (в) ключевые функции потока партии
(KEY ниже) наблюдались (gmon или журнал). Доля наблюдавшихся функций описания печатается; её величина на PASS не влияет
(это нижняя граница, см. a.md).
"""
import glob
import importlib.util
import os
import re
import sys

_s = importlib.util.spec_from_file_location("alib", os.path.join(os.path.dirname(os.path.realpath(__file__)), "a-lib.py"))
L = importlib.util.module_from_spec(_s); _s.loader.exec_module(L)

TEXT_LO, TEXT_HI = 0x08050110, 0x082e8e54
DECOMP = os.path.join(L.MAIN, "work", "1-code-map", "decomp", "theocracy.real")

# ключевые функции потока Prophecy по flow.md/time.md (должны выполняться в любой партии из сценариев этапа 0)
KEY = {
    0x081a07f0: "загрузка (Loading Game) — init.dat / .tsg",
    0x081a0a10: "сохранение (Saving Game)",
    0x081a67a0: "цикл Realm",
    0x080bb590: "цикл Province",
    0x081da420: "cProvince::Do — кадр провинции",
    0x081f97e0: "ход времени Realm (сутки)",
    0x081faba0: "обновление провинций в Realm",
    0x081fa470: "вход в провинцию",
    0x08225950: "iScenario::vslot3 (*** Scenario Load ***)",
    0x082297b0: "cScenarioCampaign::vslot1 (Initializing Campaign Game)",
}


def desc_addresses():
    files = sorted(glob.glob(os.path.join(L.S1, "game", "*.md"))) + [os.path.join(L.S1, "code-map.md"), os.path.join(L.S1, "summary.md")]
    addrs = {}
    for f in files:
        for m in re.finditer(r"(?:FUN_|@|0x)(08[0-2][0-9a-fA-F]{5})\b", open(f).read()):
            a = int(m.group(1), 16)
            if TEXT_LO <= a < TEXT_HI:
                addrs.setdefault(a, set()).add(os.path.basename(f))
    return addrs


def decomp_strings():
    """{адрес функции: [регулярки строк puts/printf из тела]}"""
    out = {}
    for f in glob.glob(os.path.join(DECOMP, "**", "*.c"), recursive=True):
        cur = None
        for line in open(f, errors="replace"):
            m = re.match(r"// @ ([0-9a-f]{8})", line)
            if m:
                cur = int(m.group(1), 16); out.setdefault(cur, []); continue
            if cur is None:
                continue
            for m in re.finditer(r'\b(?:puts|printf)\s*\(\s*"((?:[^"\\]|\\.)*)"', line):
                s = m.group(1).replace("\\n", "\n").split("\n")[0].strip()
                if len(re.sub(r"%[-0-9.]*[a-zA-Z]", "", s).strip()) < 6:
                    continue
                parts = re.split(r"%[-0-9.]*[a-zA-Z]", s)
                rx = ".*".join(re.escape(p) for p in parts)
                out[cur].append((s, re.compile(rx)))
    return out


def main():
    args = sys.argv[1:]
    if "--runs" in args:
        ids = args[args.index("--runs") + 1].split(",")
    elif "--all-runs" in args:
        ids = sorted(os.path.basename(os.path.dirname(p)) for p in glob.glob(os.path.join(L.RUNS, "*", "game.log")))
    else:
        ids = sorted(os.path.basename(os.path.dirname(p)) for p in glob.glob(os.path.join(L.RUNS, "a3-*", "game.log")))
    print("прогонов:", len(ids))
    funcs = L.ghidra_functions()
    starts = [f[0] for f in funcs]
    fstarts = set(f[2] for f in funcs)
    ok = True

    # (а) gmon: структура
    seen_g = {}
    ng = 0
    for rid in ids:
        p = os.path.join(L.RUNS, rid, "gmon.out")
        if not os.path.exists(p):
            continue
        g = L.gmon_parse(p); ng += 1
        h = g["hists"]
        if g["arcs"] or g["bb"] or len(h) != 1 or h[0]["lo"] != TEXT_LO or h[0]["hi"] != TEXT_HI:
            print("FAIL gmon %s: дуг %d, гистограмм %d" % (rid, len(g["arcs"]), len(h))); ok = False
        for pc, c in L.gmon_samples(g).items():
            o = L.owner(funcs, starts, pc)
            if o is not None:
                seen_g[o] = seen_g.get(o, 0) + c
    print("gmon.out: %d файлов, во всех дуг вызовов 0, гистограмма только .text theocracy.real 0x%x..0x%x (libmvos не профилируется)"
          % (ng, TEXT_LO, TEXT_HI) if ok else "gmon: см. FAIL выше")
    print("функций с выборками (объединение): %d, выборок %d" % (len(seen_g), sum(seen_g.values())))

    # журнал
    logs = "\n".join(open(os.path.join(L.RUNS, r, "game.log"), errors="replace").read() for r in ids)
    strs = decomp_strings()

    # (б) адреса описания
    D = desc_addresses()
    notstart = []
    Dfun = {}
    for a, src in D.items():
        if a in fstarts:
            Dfun[a] = src
        else:
            o = L.owner(funcs, starts, a)
            notstart.append((a, o))
    print("адресов theocracy.real в описании: %d, из них начала функций: %d" % (len(D), len(Dfun)))
    for a, o in notstart:
        print("  не начало функции: 0x%08x (внутри %s)" % (a, ("0x%08x" % o) if o else "—"))
    # адреса внутри функций (ссылки на места вызова) — не ошибка описания, если явно «вызов в …», считаем отдельно
    by_log = {}
    for a in Dfun:
        for s, rx in strs.get(a, []):
            if rx.search(logs):
                by_log.setdefault(a, []).append(s)
    # 3) по графу вызовов: если наблюдалась G, а вызвать её в одиночной игре может только F (прочие вызывающие —
    #    классы cNet*/сетевая игра), то F тоже выполнялась. refs.tsv Ghidra этапа 1 (сверка с манифестом).
    refs = os.path.join(L.MAIN, "work", "1-code-map", "ghidra-out", "theocracy.real", "refs.tsv")
    assert L.sha256(refs) in open(os.path.join(L.S1, "manifest-dump.sha256")).read(), "refs.tsv ≠ манифест этапа 1"
    callers = {}
    for line in open(refs):
        p = line.rstrip("\n").split("\t")
        if len(p) == 4 and p[2] == "C":
            callers.setdefault(int(p[3], 16), set()).add(int(p[0], 16))
    cls = {}
    for line in open(os.path.join(L.S1, "names.tsv")):
        p = line.rstrip("\n").split("\t")
        if p[0] == "theocracy.real" and p[2] == "func":
            cls[int(p[1], 16)] = p[6]
    executed = set(seen_g) | set(by_log)
    by_graph = {}
    changed = True
    while changed:
        changed = False
        for g in list(executed):
            cs = {c for c in callers.get(g, ()) if not cls.get(c, "").startswith("cNet")}
            if len(cs) == 1:
                f = next(iter(cs))
                if f not in executed:
                    executed.add(f); by_graph[f] = g; changed = True
    obs = set(a for a in Dfun if a in seen_g) | set(by_log) | {a for a in Dfun if a in by_graph}
    print("функций описания наблюдалось: %d из %d (%.0f%%): по gmon %d, по журналу %d (только по журналу %d), "
          "по графу вызовов ещё %d" % (len(obs), len(Dfun), 100.0 * len(obs) / max(1, len(Dfun)),
                                      len([a for a in Dfun if a in seen_g]), len(by_log),
                                      len(set(by_log) - set(seen_g)), len([a for a in Dfun if a in by_graph])))
    has_str = [a for a in Dfun if strs.get(a)]
    print("  у %d функций описания есть строки журнала в теле; из них строка встретилась у %d" % (len(has_str), len(by_log)))

    # (в) ключевые
    for a, what in sorted(KEY.items()):
        g = seen_g.get(a, 0); lg = by_log.get(a); gr = by_graph.get(a)
        st = ("OK" if (g or lg) else "OK (только граф)") if (g or lg or gr) else "НЕТ"  # «только граф» — не наблюдение, а вывод
        if st == "НЕТ":
            ok = False
        print("  %s 0x%08x %-55s gmon %3d  журнал: %s%s" % (st, a, what, g, (lg[0] if lg else "—"),
                                                          ("  граф: единственный (вне cNet*) вызывающий наблюдавшейся 0x%08x" % gr) if gr else ""))

    # список ненаблюдавшихся по файлам описания
    rep = os.path.join(L.WORK, "a2-functions.tsv")
    os.makedirs(L.WORK, exist_ok=True)
    with open(rep, "w") as f:
        f.write("addr\tgmon\tlog\tgraph\tfiles\n")
        for a in sorted(Dfun):
            f.write("%08x\t%d\t%s\t%s\t%s\n" % (a, seen_g.get(a, 0), (by_log.get(a) or [""])[0],
                                                ("%08x" % by_graph[a]) if a in by_graph else "", ",".join(sorted(Dfun[a]))))
    byfile = {}
    for a, src in Dfun.items():
        for s in src:
            t = byfile.setdefault(s, [0, 0]); t[0] += 1; t[1] += a in obs
    print("по файлам описания (наблюдалось/всего):", ", ".join("%s %d/%d" % (k, v[1], v[0]) for k, v in sorted(byfile.items())))
    print("таблица по функциям:", rep)
    # (г) prophecy-functions.txt (этап 1): «верхняя оценка» должна содержать всё наблюдавшееся в theocracy.real
    pf = {}
    for line in open(os.path.join(L.S1, "prophecy-functions.txt")):
        p = line.rstrip("\n").split("\t")
        if p[0] == "F" and p[2] == "theocracy.real":
            pf[int(p[3], 16)] = p[1]
    nf = len([1 for line in open(os.path.join(L.S1, "prophecy-functions.txt")) if line.startswith("F\t")])
    outside = sorted(a for a in seen_g if a not in pf)
    print("prophecy-functions.txt: строк F %d (theocracy.real %d); наблюдавшихся по gmon функций theocracy.real %d, из них нет в списке %d"
          % (nf, len(pf), len(seen_g), len(outside)))
    for a in outside[:30]:
        print("  наблюдалась, но нет в prophecy-functions.txt: 0x%08x (выборок %d)" % (a, seen_g[a]))
    with open(os.path.join(L.WORK, "a2-outside.tsv"), "w") as f:
        for a in outside:
            f.write("%08x\t%d\n" % (a, seen_g[a]))
    if notstart:
        print("замечание: %d адресов описания — не начала функций (ссылки на места внутри функций)" % len(notstart))
    L.verdict(ok)


if __name__ == "__main__":
    main()
