"""Общие функции проверок части A этапа 3 (только стандартная библиотека Python).

Пути: корень проекта (основной каталог, где raw/ и work/) — ~/workspace/theocracy; эталон — команды
stages/0-oracle/out/ текущего дерева (worktree). Жирное — work/3-cross-check/a/.
"""
import hashlib
import json
import os
import re
import struct
import subprocess
import sys
import zlib

HERE = os.path.dirname(os.path.realpath(__file__))
STAGE = os.path.dirname(HERE)                       # stages/3-cross-check
TREE = os.path.dirname(os.path.dirname(STAGE))     # корень worktree
ORACLE = os.path.join(TREE, "stages", "0-oracle")
S1 = os.path.join(TREE, "stages", "1-code-map", "out")
MAIN = os.path.expanduser("~/workspace/theocracy")
RUNS = os.path.join(MAIN, "work", "0-oracle", "runs")
WORK = os.path.join(MAIN, "work", "3-cross-check", "a")
SCEN = os.path.join(HERE, "a-scen")
STOP = os.path.join(MAIN, "sprints", "STOP")


def stop_requested():
    return os.path.exists(STOP)


# ---------- эталон ----------
TAG = os.environ.get("A3_TAG") or __import__("time").strftime("%m%d-%H%M%S")


def latest(rid):
    """Последний прогон с префиксом rid (rid-<метка>), для --reuse."""
    import glob
    c = sorted(glob.glob(os.path.join(RUNS, rid + "-*", "result.json")), key=os.path.getmtime)
    if not c:
        raise SystemExit("нет прогона %s-*" % rid)
    d = os.path.dirname(c[-1])
    return d, json.load(open(c[-1]))


def run_oracle(args, rid, timeout=900):
    """out/run <args> --id rid-<метка>; вернуть (каталог прогона, result.json). Блокировку берёт сам out/run."""
    rid = rid + "-" + TAG
    if stop_requested():
        raise SystemExit("стоп-файл: новых прогонов не запускаю")
    cmd = [os.path.join(ORACLE, "out", "run")] + list(args) + ["--id", rid]
    print("  $ out/run " + " ".join(list(args) + ["--id", rid]), flush=True)
    p = subprocess.run(cmd, cwd=ORACLE, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True, timeout=timeout)
    d = os.path.join(RUNS, rid)
    res = {}
    try:
        res = json.load(open(os.path.join(d, "result.json")))
    except Exception as e:  # noqa
        res = {"ok": False, "error": "нет result.json: %s; stderr: %s" % (e, p.stderr[-500:])}
    return d, res


def scen(name):
    return os.path.join(SCEN, name)


def log_lines(d):
    with open(os.path.join(d, "game.log"), errors="replace") as f:
        return f.read().splitlines()


def current_times(d):
    """Даты CurrentTime из вывода missionstat (по порядку)."""
    return re.findall(r"CurrentTime\s*:\s*(\d{4})/(\d{2})/(\d{2})", open(os.path.join(d, "game.log"), errors="replace").read())


def day_number(y, m, d):
    """Сквозной номер дня: год 365 суток = 18 месяцев по 20 + 5 (verified.md п. 4)."""
    return int(y) * 365 + (int(m) - 1) * 20 + (int(d) - 1)


# ---------- PNG ----------
def png_rgb(path):
    """PNG 8 бит RGB/RGBA без чересстрочности → (w, h, bytes RGB)."""
    data = open(path, "rb").read()
    assert data[:8] == b"\x89PNG\r\n\x1a\n", path
    pos, idat, w = 8, [], None
    while pos < len(data):
        ln, typ = struct.unpack(">I4s", data[pos:pos + 8])
        body = data[pos + 8:pos + 8 + ln]
        if typ == b"IHDR":
            w, h, bd, ct, _, _, il = struct.unpack(">IIBBBBB", body)
            assert bd == 8 and ct in (2, 6) and il == 0, (path, bd, ct, il)
            bpp = 3 if ct == 2 else 4
        elif typ == b"IDAT":
            idat.append(body)
        pos += 12 + ln
    raw = zlib.decompress(b"".join(idat))
    stride = w * bpp
    out = bytearray(h * stride)
    prev = bytearray(stride)
    i = 0
    for y in range(h):
        f = raw[i]; i += 1
        line = bytearray(raw[i:i + stride]); i += stride
        if f == 1:
            for x in range(bpp, stride):
                line[x] = (line[x] + line[x - bpp]) & 255
        elif f == 2:
            for x in range(stride):
                line[x] = (line[x] + prev[x]) & 255
        elif f == 3:
            for x in range(stride):
                a = line[x - bpp] if x >= bpp else 0
                line[x] = (line[x] + ((a + prev[x]) >> 1)) & 255
        elif f == 4:
            for x in range(stride):
                a = line[x - bpp] if x >= bpp else 0
                b = prev[x]
                c = prev[x - bpp] if x >= bpp else 0
                pa, pb, pc = abs(b - c), abs(a - c), abs(a + b - 2 * c)
                pr = a if (pa <= pb and pa <= pc) else (b if pb <= pc else c)
                line[x] = (line[x] + pr) & 255
        out[y * stride:(y + 1) * stride] = line
        prev = line
    if bpp == 4:
        out = bytes(b for k, b in enumerate(out) if k % 4 != 3)
    return w, h, bytes(out)


def frame_diff(a, b, box=None, tol=24):
    """Доля пикселей (%), у которых хоть один канал отличается больше tol (как в эталоне этапа 0). box=(x0,y0,x1,y1)."""
    wa, ha, pa = png_rgb(a)
    wb, hb, pb = png_rgb(b)
    assert (wa, ha) == (wb, hb)
    x0, y0, x1, y1 = box or (0, 0, wa, ha)
    n = bad = 0
    for y in range(y0, y1):
        o = (y * wa + x0) * 3
        ra, rb = pa[o:o + (x1 - x0) * 3], pb[o:o + (x1 - x0) * 3]
        for k in range(0, len(ra), 3):
            n += 1
            if abs(ra[k] - rb[k]) > tol or abs(ra[k + 1] - rb[k + 1]) > tol or abs(ra[k + 2] - rb[k + 2]) > tol:
                bad += 1
    return 100.0 * bad / n


def pix_sha(path, box=None):
    w, h, p = png_rgb(path)
    if box:
        x0, y0, x1, y1 = box
        p = b"".join(p[(y * w + x0) * 3:(y * w + x1) * 3] for y in range(y0, y1))
    return hashlib.sha256(p).hexdigest()


# ---------- gmon.out ----------
def gmon_parse(path):
    """gmon.out glibc (версия 1): гистограммы (тег 0), дуги (тег 1), счётчики блоков (тег 2)."""
    d = open(path, "rb").read()
    assert d[:4] == b"gmon", path
    ver = struct.unpack("<I", d[4:8])[0]
    pos = 20
    hists, arcs, bb = [], [], 0
    while pos < len(d):
        tag = d[pos]; pos += 1
        if tag == 0:
            lo, hi, n, rate = struct.unpack("<IIII", d[pos:pos + 16])
            dim = d[pos + 16:pos + 31].split(b"\0")[0].decode()
            pos += 32
            bins = struct.unpack("<%dH" % n, d[pos:pos + 2 * n]); pos += 2 * n
            hists.append({"lo": lo, "hi": hi, "n": n, "rate": rate, "dim": dim, "bins": bins})
        elif tag == 1:
            frm, slf, cnt = struct.unpack("<III", d[pos:pos + 12]); pos += 12
            arcs.append((frm, slf, cnt))
        elif tag == 2:
            n = struct.unpack("<I", d[pos:pos + 4])[0]; pos += 4 + 8 * n
            bb += n
        else:
            raise ValueError("тег %d в %s" % (tag, path))
    return {"version": ver, "hists": hists, "arcs": arcs, "bb": bb}


def gmon_samples(g):
    """{pc: выборок} по всем гистограммам (pc — начало ячейки)."""
    out = {}
    for h in g["hists"]:
        step = (h["hi"] - h["lo"]) / h["n"]
        for i, c in enumerate(h["bins"]):
            if c:
                out[int(h["lo"] + i * step)] = out.get(int(h["lo"] + i * step), 0) + c
    return out


# ---------- функции theocracy.real (Ghidra, выход этапа 1 по манифесту) ----------
GHIDRA_FUN = os.path.join(MAIN, "work", "1-code-map", "ghidra-out", "theocracy.real", "functions.tsv")
GHIDRA_FUN_SHA = "8918449b9bb9dc2ba5d5e4be58d8e5640a4ee577b2bfea4bce877410da3d683a"  # из 1-code-map/out/manifest-dump.sha256


def ghidra_functions():
    """[(start, end_exclusive, name)] тел функций theocracy.real; проверка sha256 по манифесту этапа 1."""
    sha = hashlib.sha256(open(GHIDRA_FUN, "rb").read()).hexdigest()
    man = open(os.path.join(S1, "manifest-dump.sha256")).read()
    assert sha in man, "functions.tsv не совпадает с manifest-dump.sha256 этапа 1"
    out = []
    for line in open(GHIDRA_FUN):
        p = line.rstrip("\n").split("\t")
        if len(p) < 5 or "EXTERNAL" in p[1]:
            continue
        for rng in p[4].split(","):
            a, b = rng.split("-")
            out.append((int(a, 16), int(b, 16) + 1, int(p[0], 16), p[1]))
    out.sort()
    return out


def owner(funcs, starts, pc):
    import bisect
    i = bisect.bisect_right(starts, pc) - 1
    if i >= 0 and funcs[i][0] <= pc < funcs[i][1]:
        return funcs[i][2]
    return None


def sha256(path):
    return hashlib.sha256(open(path, "rb").read()).hexdigest()


def verdict(ok):
    print("PASS" if ok else "FAIL")
    sys.exit(0 if ok else 1)


# ---------- чтение чисел с панелей (шрифт игры, без OCR-библиотек) ----------
# Цифры панелей игры — тёмные пиксели (сумма RGB < 240) на светлом камне. Глиф = кортеж битовых столбцов.
# Таблица глиф → цифра собрана командой `src/a-a1 --learn` по кадрам, где числа прочитаны глазами (см. a.md);
# сами кадры в манифесте out/parts/a-manifest.sha256, кто сомневается — смотрит их.
GLYPHS_FILE = os.path.join(HERE, "a-glyphs.json")


def glyphs_of(path, box, thr=80):
    w, h, p = png_rgb(path)
    x0, y0, x1, y1 = box
    ink = [[sum(p[(y * w + x) * 3:(y * w + x) * 3 + 3]) < thr * 3 for x in range(x0, x1)] for y in range(y0, y1)]
    rows = [any(r) for r in ink]
    # самая длинная полоса строк с чернилами — строка цифр
    best, cur, start = (0, 0), 0, 0
    for i, r in enumerate(rows + [False]):
        if r:
            if cur == 0:
                start = i
            cur += 1
        else:
            if cur > best[1] - best[0]:
                best = (start, start + cur)
            cur = 0
    band = ink[best[0]:best[1]]
    cols = ["".join("1" if band[r][c] else "0" for r in range(len(band))) for c in range(x1 - x0)]
    out, g = [], []
    for c in cols + ["0" * len(band)]:
        if "1" in c:
            g.append(c)
        elif g:
            out.append("|".join(g)); g = []
    return out


def read_number(path, box):
    table = json.load(open(GLYPHS_FILE)) if os.path.exists(GLYPHS_FILE) else {}
    return "".join(table.get(g, "?") for g in glyphs_of(path, box))


# области чисел (кадры 800x600)
BOX_BIRTHS = (697, 66, 744, 84)       # Province Info: Births per year
BOX_SLAVES_TOTAL = (480, 114, 525, 134)  # Province Info: всего рабов (первая иконка справа)
BOX_FINISH = (664, 488, 708, 498)     # панель стройки: Finish in … days
