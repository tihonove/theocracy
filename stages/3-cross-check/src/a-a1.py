#!/usr/bin/env python3
"""A1: механики из описания этапа 1 проверены в игре (эталон).

1. Перепроверка выборки уже ✅: перезапуск `stages/1-code-map/out/verify --tag a3<метка>` (15 проверок, 9 механик).
2. Рождаемость (economy.md §3, units.md): панель Province Info «Births per year» = floor((7120/2 + 365·min(N,400))/7120),
   N — люди провинции, при N > 500 — 0 (FUCK_PER_BIRTH=7120, MAX_EFFECTIVE_FUCKER=400, MAX_FUCKER=500). Точки: N≈110
   (старт), после ~года, +255, +100, +100 рабов (консоль `man slave 0 K`). Плюс реальные рождения за ~год: прирост рабов.
3. Время стройки (buildings.md §2): сутки на лесопилку = Need·BUILDINTIME_SLAVE_WOOD(270 ч)/рабов/24; Need=100 на старте.
   8 рабов: панель «Finish in» и реальная длительность (дата missionstat от 1419/07/04 до «A Lumberyard has built»,
   шкала по умолчанию); 4 раба (стрелка ▼ на панели стройки ×4) и снова 8 — на максимальной шкале, сверка разности.
4. Испанцы (flow.md §4, selap SPAIN_ENTER_YEAR=1519): `date 1519 4 6` → таймер 1519/04/08 → «Incrasing spain units on
   realm [1]», нападение. Победа (YOU WIN) не достигается — в a.md ⚠️.
Цена заклинаний — не воспроизведена (a.md, ⚠️), сюда не входит.
Числа с кадров читает src/a-lib.py read_number (глифы шрифта игры, таблица a-glyphs.json).
Запуск: src/a-a1 [--reuse] [--no-verify]; --learn ... — служебное (пополнить таблицу глифов).
"""
import importlib.util
import json
import os
import re
import subprocess
import sys

_s = importlib.util.spec_from_file_location("alib", os.path.join(os.path.dirname(os.path.realpath(__file__)), "a-lib.py"))
L = importlib.util.module_from_spec(_s); _s.loader.exec_module(L)

OTHERS = 47  # не-рабы в своей провинции на старте: 18+12+2+12+2+1 (кадр birth-*, правая таблица; не меняются в сценарии)
NUM = {"birth-110": None, "birth-1year": None, "birth-step1": None, "birth-step2": None, "birth-step3": None}


def births_formula(n):
    if n > 500:
        return 0
    return (7120 // 2 + 365 * min(n, 400)) // 7120


def verify_sampling_failure(out):
    """Причина, если verify этапа 1 упал ТОЛЬКО потому, что сценарий не снял замер (не содержательно), иначе None.
    Единственный такой случай (discrepancies.md#d-41): «бой мечников» — второй `maninfo` не напечатался (бой кончился раньше),
    а снятый замер сходится с формулами (XP кратен 28; максимумы HP/ST/ATT/DEF = новичок + (ветеран−новичок)·XP/1000).
    Любое расхождение чисел или другой упавший пункт — содержательный FAIL, без повтора."""
    fails = re.findall(r"^FAIL\s+(.+)$", out, re.M)
    if fails != ["A: бой мечников: урон и рост от опыта"]:
        return None
    m = re.search(r"бой мечников.*?\n.*?\n\s*эталон: maninfo своего мечника \(XP HP ST ATT DEF\): (.+)", out)
    if not m:
        return None
    samples = [t.strip() for t in m.group(1).split(";") if t.strip()]
    if len(samples) >= 2:
        return None  # оба замера сняты, значит расхождение содержательное
    for t in samples:
        q = re.match(r"^(\d+) \d+/(\d+) \d+/(\d+) (\d+)/(\d+) (\d+)/(\d+)$", t)
        if not q:
            return None
        xp, hp, st, att, _, dfn, _ = map(int, q.groups())
        if xp % 28 or hp != 120 + 70 * xp // 1000 or st != 12000 + 7000 * xp // 1000 or att != 40 + 30 * xp // 1000 or dfn != 30 + 20 * xp // 1000:
            return None
    return "«бой мечников»: снято замеров %d из 2 (бой кончился раньше второго maninfo), снятые сходятся с формулами" % len(samples)


def learn(args):
    """--learn <png> <box-имя> <строка>: глифы кадра → цифры (по одной на глиф; если глифов меньше — склеенные)."""
    png, boxname, text = args
    box = getattr(L, boxname)
    gl = L.glyphs_of(png, box)
    table = json.load(open(L.GLYPHS_FILE)) if os.path.exists(L.GLYPHS_FILE) else {}
    if "+" in text:  # склеенные глифы размечаются явно: 14+0
        parts = text.split("+")
        assert len(parts) == len(gl), (gl, parts)
        text = text.replace("+", "")
    elif len(gl) == len(text):
        parts = list(text)
    elif len(gl) == 1:
        parts = [text]
    else:
        raise SystemExit("глифов %d, а символов %d: %s — разметьте вручную" % (len(gl), len(text), gl))
    for g, t in zip(gl, parts):
        if table.get(g, t) != t:
            raise SystemExit("конфликт глифа: %s было %s, теперь %s" % (g, table[g], t))
        table[g] = t
    json.dump(table, open(L.GLYPHS_FILE, "w"), indent=0, sort_keys=True)
    print("глифов в таблице:", len(table))


def main():
    a = sys.argv[1:]
    if a and a[0] == "--learn":
        return learn(a[1:])
    reuse = "--reuse" in a
    ok = True

    def chk(cond, msg):
        nonlocal ok
        print(("OK  " if cond else "FAIL"), msg, flush=True)
        ok &= bool(cond)

    def run(args, rid):
        if reuse:
            try:
                return L.latest(rid)
            except SystemExit:
                pass
        return L.run_oracle(args, rid, timeout=900)

    # 1. выборка ✅ этапа 1
    if "--no-verify" not in a:
        if L.stop_requested():
            raise SystemExit("стоп-файл")
        base = "a3" + L.TAG.replace("-", "")
        for k in range(L.R.RETRIES + 1):
            tag = base if k == 0 else "%sr%d" % (base, k)
            p = subprocess.run([os.path.join(L.S1, "verify"), "--tag", tag], stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)
            lines = [x for x in p.stdout.splitlines() if x.strip()]
            n_pass = sum(1 for x in lines[:-1] if re.search(r"\bPASS\b", x))
            n_fail = sum(1 for x in lines[:-1] if re.search(r"\bFAIL\b", x))
            open(os.path.join(L.WORK, "a1-verify-%s.log" % tag), "w").write(p.stdout)
            good = bool(lines) and lines[-1].strip() == "PASS" and n_fail == 0
            why = None if good else verify_sampling_failure(p.stdout)
            if good or not why or L.stop_requested():
                break
            act = "повтор %d из %d" % (k + 1, L.R.RETRIES) if k < L.R.RETRIES else "повторы исчерпаны — FAIL"
            print("  СБОЙ УПРАВЛЕНИЯ: verify этапа 1 --tag %s: %s (%s)" % (tag, why, act), flush=True)
            L.R._log("control-failures.tsv", [__import__("time").strftime("%Y-%m-%d %H:%M:%S"), "verify " + tag, why, act])
        for x in lines[:-1]:
            if re.match(r"FAIL\b", x):
                print("     verify:", x.strip())
        chk(good, "1-code-map/out/verify --tag %s: PASS-строк %d, FAIL-строк %d (журнал work/3-cross-check/a/a1-verify-%s.log)" % (tag, n_pass, n_fail, tag))

    # 2. рождаемость
    d, res = run(["menu", "prophecy", "province", L.scen("a-birth.txt")], "a3-a1-birth")
    chk(res.get("ok"), "прогон рождаемости %s" % d)
    if res.get("ok"):
        added = {"birth-110": 0, "birth-1year": 0, "birth-step1": 255, "birth-step2": 355, "birth-step3": 455}
        s0 = None
        for fr, add in added.items():
            p = os.path.join(d, fr + ".png")
            b = L.read_number(p, L.BOX_BIRTHS); s = L.read_number(p, L.BOX_SLAVES_TOTAL)
            if fr == "birth-110":
                s0 = int(s) if s.isdigit() else None
            n = (int(s) + OTHERS) if s.isdigit() else -1
            chk(b.isdigit() and n > 0 and int(b) == births_formula(n),
                "%s: рабов %s, людей N=%d → по формуле %d, на панели %s" % (fr, s, n, births_formula(n), b))
            if fr == "birth-1year":
                s1 = int(s) if s.isdigit() else None
        cts = L.current_times(d)
        days = L.day_number(*cts[1]) - L.day_number(1419, 7, 4) if len(cts) > 1 else None
        if days and s0 is not None and s1 is not None:
            lo = (110 * days) // 7120            # накопитель с нуля, без роста N
            hi = (3560 + (110 + 10) * days) // 7120  # накопитель с половины, N растёт
            chk(lo <= s1 - s0 <= hi, "реальные рождения за %d суток (1419/07/04 → %s): рабов %d → %d, +%d; ожидание %d…%d"
                % (days, "/".join(cts[1]), s0, s1, s1 - s0, lo, hi))
        else:
            chk(False, "реальные рождения: нет даты или числа рабов")

    # 3. стройка. На максимальной шкале (≈40+ суток/с) рабы ещё идут к стройке (реальное время), а сутки уже летят —
    #    к длительности добавляется ~100 суток «дороги». Поэтому: 8 рабов на шкале по умолчанию — абсолютная сверка;
    #    8 и 4 раба на максимальной шкале — разностная (дорога одна и та же, разность = 100·270/24·(1/4−1/8) = 140.6).
    days = {}
    for rid, sc, frs in [("a3-a1-build8", "a-build8.txt", [("build8-panel", 8)]),
                         ("a3-a1-build8max", "a-build8max.txt", [("build8max-panel0", 8)]),
                         ("a3-a1-build4", "a-build4.txt", [("build4-panel8", 8), ("build4-panel4", 4)])]:
        d, res = run(["menu", "prophecy", "province", "march", "work", L.scen(sc)], rid)
        chk(res.get("ok"), "прогон стройки %s" % d)
        if not res.get("ok"):
            continue
        for fr, slaves in frs:
            v = L.read_number(os.path.join(d, fr + ".png"), L.BOX_FINISH)
            pred = 100 * 270 // slaves // 24
            chk(v == str(pred), "%s: «Finish in» на панели %s, по формуле 100·270/%d/24 = %d" % (fr, v, slaves, pred))
        cts = L.current_times(d)
        if cts:
            days[rid] = L.day_number(*cts[-1]) - L.day_number(1419, 7, 4)
            print("     %s: построено за %d суток (1419/07/04 → %s)" % (rid, days[rid], "/".join(cts[-1])))
    if "a3-a1-build8" in days:
        chk(abs(days["a3-a1-build8"] - 140.6) <= 2, "8 рабов, шкала по умолчанию: %d суток, по формуле 140.6 (±2)" % days["a3-a1-build8"])
    if "a3-a1-build8max" in days and "a3-a1-build4" in days:
        diff = days["a3-a1-build4"] - days["a3-a1-build8max"]
        chk(abs(diff - 140.6) <= 12, "максимальная шкала: 4 раба %d − 8 рабов %d = %d суток, по формуле 281.2 − 140.6 = 140.6 (±12: "
            "шаг шкалы ~40 суток/с и момент записи даты)" % (days["a3-a1-build4"], days["a3-a1-build8max"], diff))
    else:
        chk(False, "нет дат стройки на максимальной шкале")

    # 4. испанцы
    d, res = run(["menu", "prophecy", "province", "realm", L.scen("a-spain.txt")], "a3-a1-spain")
    t = open(os.path.join(d, "game.log"), errors="replace").read()
    chk(res.get("ok") and "Initializing timer to (1519/04/08)" in t and re.search(r"Incrasing spain units on realm \[1\]", t),
        "испанцы: таймер 1519/04/08 и «Incrasing spain units on realm [1]» после date 1519 4 6 (%s)" % d)
    print("     (справочно) нападение: %s; YOU WIN: %s; GAME OVER: %s" % (
        "Under attack by the Spanish tribe" in t, "YOU WIN" in t, "GAME OVER" in t))
    L.verdict(ok)


if __name__ == "__main__":
    main()
