"""Разбор gmon.out оригинала (theocracy.real) без gprof.

Что внутри gmon.out (📖 проверено разбором файла): заголовок «gmon», версия 1, и ОДНА запись — гистограмма
счётчиков PC (tag 0: low_pc, high_pc, число ячеек, prof_rate, «seconds»). Дуг вызовов (tag 1) нет: бинарник
слинкован с gcrt (monstartup/__gmon_start__ есть), но функции собраны без -pg — в коде нет ни одного вызова mcount.
Поэтому числа вызовов в профиле нет; есть только «где был PC, когда тикал ITIMER_PROF» (выборка по процессорному
времени главного процесса игры). Ячейка — 4 байта кода; prof_rate в файле 0 (gprof поэтому считает время неверно).

Имена: символы удалены. Начало функции оцениваем по прологу egcs «push %ebp; mov %esp,%ebp» (55 89 e5)
на адресе, кратном 4, — ближайший такой адрес не выше PC. Это оценка (≈), но для списка «какой код работал» хватает.

  gmon.py report <gmon.out> <theocracy.real> <выход.txt> [заголовок]  — сводка + функции с числом выборок
  gmon.py funcs  <выход.txt>                                           — только адреса функций (для сравнения)
"""
import struct, sys, hashlib


def read_gmon(path):
    d = open(path, 'rb').read()
    if d[:4] != b'gmon':
        raise SystemExit(f'{path}: не gmon.out')
    ver = struct.unpack_from('<I', d, 4)[0]
    o, hists, arcs, other = 20, [], [], []
    while o < len(d):
        t = d[o]; o += 1
        if t == 0:
            lo, hi, n, rate = struct.unpack_from('<IIII', d, o)
            dim = d[o + 16:o + 31].rstrip(b'\0').decode('latin-1')
            o += 32
            bins = struct.unpack_from(f'<{n}H', d, o); o += 2 * n
            hists.append((lo, hi, rate, dim, bins))
        elif t == 1:
            arcs.append(struct.unpack_from('<III', d, o)); o += 12
        elif t == 2:
            n = struct.unpack_from('<I', d, o)[0]; o += 4 + 8 * n
            other.append('bb')
        else:
            raise SystemExit(f'{path}: неизвестная запись {t} по смещению {o - 1}')
    return ver, hists, arcs


def elf_text(path):
    """(адрес .text, байты .text) из ELF32"""
    b = open(path, 'rb').read()
    shoff, = struct.unpack_from('<I', b, 0x20)
    shentsize, shnum, shstrndx = struct.unpack_from('<HHH', b, 0x2e)
    secs = [struct.unpack_from('<IIIIII', b, shoff + i * shentsize) for i in range(shnum)]
    stro = secs[shstrndx][4]
    for name, typ, flags, addr, off, size in secs:
        n = b[stro + name:b.index(b'\0', stro + name)].decode()
        if n == '.text':
            return addr, b[off:off + size]
    raise SystemExit('нет .text')


def func_starts(text_addr, text):
    starts, i = [], text.find(b'\x55\x89\xe5')
    while i != -1:
        if (text_addr + i) % 4 == 0:
            starts.append(text_addr + i)
        i = text.find(b'\x55\x89\xe5', i + 1)
    return starts


def report(gmon, binary, out, title=''):
    import bisect
    ver, hists, arcs = read_gmon(gmon)
    ta, text = elf_text(binary)
    starts = func_starts(ta, text)
    funcs, total, nz = {}, 0, 0
    for lo, hi, rate, dim, bins in hists:
        step = (hi - lo) / len(bins)
        for i, c in enumerate(bins):
            if c:
                pc = int(lo + i * step)
                k = bisect.bisect_right(starts, pc) - 1
                f = starts[k] if k >= 0 else pc
                funcs[f] = funcs.get(f, 0) + c
                total += c; nz += 1
    lo, hi, rate, dim, bins = hists[0]
    with open(out, 'w', encoding='utf-8') as f:
        f.write(f'# Профиль gprof (гистограмма PC) {title}\n')
        f.write('# ЭТО НИЖНЯЯ ГРАНИЦА объёма кода: только функции, где PC оказался в момент тика ITIMER_PROF\n'
                '# за время сценария; редко вызываемый и быстрый код сюда может не попасть.\n')
        f.write(f'# gmon.out: {gmon}\n#   sha256 {hashlib.sha256(open(gmon, "rb").read()).hexdigest()}\n')
        f.write(f'#   версия {ver}; гистограмм {len(hists)}; дуг вызовов (call counts) {len(arcs)} — '
                f'{"числа вызовов нет: код собран без -pg (нет вызовов mcount)" if not arcs else ""}\n')
        f.write(f'#   диапазон 0x{lo:08x}..0x{hi:08x}, ячеек {len(bins)} по {(hi - lo) / len(bins):.1f} байта, '
                f'prof_rate {rate}, единица «{dim}»\n')
        f.write(f'#   выборок {total}, ненулевых ячеек {nz}, функций (≈ по прологу 55 89 e5) {len(funcs)} '
                f'из {len(starts)} прологов в .text\n')
        f.write('# адрес_функции  выборок  доля%\n')
        for a in sorted(funcs):
            f.write(f'0x{a:08x} {funcs[a]:7d} {100 * funcs[a] / total:6.2f}\n')
    return len(funcs), total, len(arcs)


if __name__ == '__main__':
    a = sys.argv[1:]
    if a[:1] == ['report'] and len(a) in (4, 5):
        n, tot, arcs = report(a[1], a[2], a[3], a[4] if len(a) > 4 else '')
        print(f'{a[3]}: функций {n}, выборок {tot}, дуг {arcs}')
    elif a[:1] == ['funcs'] and len(a) == 2:
        for line in open(a[1], encoding='utf-8'):
            if line.startswith('0x'):
                print(line.split()[0])
    else:
        sys.exit(__doc__)
