#!/usr/bin/env python3
"""Этап 3: структура выходов. Вызывается из src/check; последняя строка — PASS/FAIL.
1) out/report.md: у каждой из 10 ячеек (A1 A2 A3 B1 B2 C1 C2 D1 E1 E2) ровно одна строка матрицы с вердиктом ✅/⚠️/❌.
2) out/discrepancies.md: записи <a id="d-N"></a> подряд с 1; у каждой — Виновник (этап 0|1|2|3 / корень), Статус
   (исправлено — только у этапа 3; объяснено; «не объяснено» — FAIL), Последствие, Доказательство, Входящие:
   «не нужна» — только у этапа 3; иначе для каждого `stages/<этап>/STAGE.md` все ⟨маркеры⟩ есть в этом файле,
   маркер вида discrepancies.md#d-N — с номером этой записи и в разделе «Входящие».
"""
import re
import sys
from pathlib import Path

S = Path(__file__).resolve().parent.parent          # stages/3-cross-check
ROOT = S.parent.parent
CELLS = ["A1", "A2", "A3", "B1", "B2", "C1", "C2", "D1", "E1", "E2"]
VERD = ["✅", "⚠️", "❌"]
bad = []

# 1. report.md
rep = (S / "out/report.md").read_text()
count = {v: 0 for v in VERD}
for c in CELLS:
    rows = [l for l in rep.splitlines() if l.startswith("| **%s**" % c)]
    if len(rows) != 1:
        bad.append("report.md: ячейка %s — строк матрицы %d (нужна 1)" % (c, len(rows))); continue
    col = rows[0].split("|")[2].strip()
    vs = [v for v in VERD if v in col]
    if len(vs) != 1:
        bad.append("report.md: ячейка %s — вердикт не распознан: %r" % (c, col)); continue
    count[vs[0]] += 1
    print("ячейка %s: %s" % (c, vs[0]))
print("вердиктов: ✅ %d, ⚠️ %d, ❌ %d" % (count["✅"], count["⚠️"], count["❌"]))

# 2. discrepancies.md
dis = (S / "out/discrepancies.md").read_text()
chunks = re.split(r'<a id="d-(\d+)"></a>', dis)
nums = [int(n) for n in chunks[1::2]]
bodies = chunks[2::2]
if nums != list(range(1, len(nums) + 1)):
    bad.append("discrepancies.md: номера не подряд: %s" % nums)
inbox_cache = {}


def inbox(path):
    if path not in inbox_cache:
        t = (ROOT / path).read_text()
        i = t.find("\n## Входящие")
        inbox_cache[path] = (t, t[i:] if i >= 0 else "")
    return inbox_cache[path]


by = {}
st = {"исправлено": 0, "объяснено": 0}
for n, b in zip(nums, bodies):
    b = b.split("\n---")[0].split("\n## ")[0]
    f = {}
    for k in ("Виновник", "Статус", "Последствие для порта", "Доказательство", "Входящие"):
        m = re.search(r"^- \*\*%s:\*\*(.*)$" % re.escape(k), b, re.M)
        f[k] = m.group(1).strip() if m else None
        if not f[k]:
            bad.append("Д-%d: нет поля «%s»" % (n, k))
    if not f["Виновник"] or not f["Статус"] or not f["Входящие"]:
        continue
    m = re.match(r"(этап [0-3]|корень)", f["Виновник"])
    if not m:
        bad.append("Д-%d: виновник не распознан: %r" % (n, f["Виновник"])); continue
    who = m.group(1)
    by[who] = by.get(who, 0) + 1
    s = f["Статус"]
    if s.startswith("не объяснено") or not re.match(r"(исправлено|объяснено)", s):
        bad.append("Д-%d: статус %r — не объяснено" % (n, s)); continue
    kind = "исправлено" if s.startswith("исправлено") else "объяснено"
    st[kind] += 1
    if kind == "исправлено" and who != "этап 3":
        bad.append("Д-%d: «исправлено» у чужого этапа (%s)" % (n, who))
    ib = f["Входящие"]
    if ib.startswith("не нужна"):
        if who != "этап 3":
            bad.append("Д-%d: «Входящие: не нужна» допустимо только для этапа 3" % n)
        continue
    segs = re.split(r"`(stages/[^`]+/STAGE\.md)`", ib)
    if len(segs) < 3:
        bad.append("Д-%d: во «Входящих» нет пути stages/…/STAGE.md" % n); continue
    for path, tail in zip(segs[1::2], segs[2::2]):
        marks = re.findall(r"⟨(.+?)⟩", tail)
        if not marks:
            bad.append("Д-%d: %s — нет ⟨маркера⟩" % (n, path)); continue
        full, sect = inbox(path)
        for mk in marks:
            if mk.startswith("discrepancies.md#d-"):
                if mk != "discrepancies.md#d-%d" % n:
                    bad.append("Д-%d: маркер %s не той записи" % (n, mk))
                if not re.search(re.escape(mk) + r"(?!\d)", sect):
                    bad.append("Д-%d: в разделе «Входящие» %s нет ссылки %s" % (n, path, mk))
            elif mk not in full:
                bad.append("Д-%d: в %s нет записи «%s»" % (n, path, mk))
print("расхождений: %d; по виновникам: %s; исправлено %d, объяснено %d, не объяснено 0 (иначе FAIL выше)"
      % (len(nums), ", ".join("%s — %d" % kv for kv in sorted(by.items())), st["исправлено"], st["объяснено"]))
for x in bad:
    print("FAIL", x)
print("PASS" if not bad else "FAIL")
sys.exit(1 if bad else 0)
