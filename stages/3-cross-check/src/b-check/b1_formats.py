#!/usr/bin/env python3
"""B1: каждый формат читается загрузчиком этапа 2 так же, как родной функцией игры.

Три независимые проверки по каждому формату:
  1) родная функция: что назвал этап 1 (`1-code-map/out/formats.tsv`) и что этап 2 сверял (`2-resources/out/level2.json`);
  2) факты раскладки (статика): у каждого факта — шаблоны в ДЕКОМПИЛЯТЕ родной функции (выгрузка этапа 1, сверяется с её
     манифестом) и шаблоны в ИСХОДНИКЕ загрузчика TS (`2-resources/out/loaders/src/formats/…`); плюс сигнатуры, взятые
     байтами прямо из бинарника (ELF) и сравнённые с константами TS;
  3) динамика этапа 2: в `level2.json` по формату «совпало» = «файлов»; с `--rerun` — повторный прогон `npm run level2`
     (копия загрузчиков в work/3-cross-check/b, дампы харнесса этапа 2).
Выход: out/parts/b1-formats.tsv (факты), b1-functions.tsv (функции); итог PASS/FAIL. Известные и объяснённые расхождения
(KNOWN) — ⚠️, на PASS не влияют; любое новое — FAIL.

    python3 stages/3-cross-check/src/b-check/b1_formats.py [--rerun]
"""
import csv, json, re, subprocess, sys
import declib as D

LIB, THEO = 'libmvos.so.0.9', 'theocracy.real'
TS = D.S2 / 'loaders/src/formats'

# --- 2) факты раскладки: (формат, что, бинарник, адрес, [шаблоны в декомпиляте], файл TS, [шаблоны в TS]) -------------
F = []
def fact(fmt, what, b, a, dec, ts, tsp): F.append(dict(fmt=fmt, what=what, bin=b, addr=a, dec=dec, ts=ts, tsp=tsp))

# mhwanh: cData_Bitmap::Load 0x4d070, cData_Palette::Load 0x4d810
for a, nm in ((0x4d070, 'cData_Bitmap::Load'), (0x4d810, 'cData_Palette::Load')):
    fact('mhwanh', f'{nm}: сигнатура 8 байт (DAT_000abe81)', LIB, a, [r'DAT_000abe81\)\[iVar\d+\]', r'< 8\)'], 'mhwanh.ts', [r"MHWANH_MAGIC = 'mhwanh'", r'version !== 4'])
    fact('mhwanh', f'{nm}: N цветов = u16 BE @0x0C, палитра N×3 @0x20', LIB, a, [r'\+ 0xc\) << 8 \|', r'\* 3 \+ 0x20'], 'mhwanh.ts', [r'colors = r\.u16be\(\)', r'r\.take\(colors \* 3\)'])
fact('mhwanh', 'cData_Bitmap::Load: ширина u16 BE @8, высота u16 BE @10', LIB, 0x4d070, [r'local_24 \+ 8\) << 8', r'local_24 \+ 10\) << 8'], 'mhwanh.ts', [r'width = r\.u16be\(\), height = r\.u16be\(\)'])
fact('mhwanh', 'cData_Bitmap::Load: пиксели сразу после палитры, w·h байт по строкам', LIB, 0x4d070, [r'local_48 = local_24 \+\s+\(uint\)\(ushort\)\(\*\(ushort \*\)\(local_24 \+ 0xc\) << 8 \| \*\(ushort \*\)\(local_24 \+ 0xc\) >> 8\) \*\s+3 \+ 0x20'], 'mhwanh.ts', [r'pixels = r\.take\(pix\)', r'width \* height \* \(colors \? 1 : 3\)'])
# спрайты
fact('sprite', 'Load: порядок сигнатур MVOSANIM→mhwanh→SPR\\0→SPR1→SPR2→TER1→SPR3→SPN', LIB, 0x4e280, [r'"SPN"', r'Unable to Indetify Anim Data'], 'sprite.ts', [r"s === 'SPR\\0'", r"'SPR1' \|\| s === 'SPR2' \|\| s === 'SPR3' \|\| s === 'TER1'", r"startsWith\('SPN'\)"])
fact('sprite', 'SPN: 0xC1B0, u32 длина файла, u8 сжатие → тип 8/2, 0xC2B0', LIB, 0x4eac0, [r'!= -0x3e50', r'Bad file length', r'!= -0x3d50', r'uVar18 = 8;'], 'sprite.ts', [r'!== 0xc1b0', r'spnSize !== r\.length', r'spnCompressed \? 8 : 2', r'!== 0xc2b0'])
fact('sprite', 'SPN: буфер = длина_блока − 10 − 9n', LIB, 0x4eac0, [r'\+ -10 \+ uVar6 \* -9'], 'sprite.ts', [r'spnFramesBlock - 10 - 9 \* n'])
fact('sprite', 'SPN: кадр 13 байт {0xFF, u16 w, u16 h, i16 hx, i16 hy, u32 len}, прямоугольник {−hx,−hy,w,h}', LIB, 0x4eac0, [r'Bad Frame ID', r'psVar16 \+ 0xd\)', r'= -\(int\)sVar9;', r'= -\(int\)sVar5;'], 'sprite.ts', [r'r\.u8\(\) !== 0xff', r'w = r\.u16\(\), h = r\.u16\(\), hx = r\.i16\(\), hy = r\.i16\(\), len = r\.u32\(\)', r'x: 0 - f\.hx, y: 0 - f\.hy'])
fact('sprite', 'SPN: палитры 0xC2B2, u32 длина (пропуск), u32 P, P×{0xFF, u16 C, C×RGB}', LIB, 0x4eac0, [r'!= -0x3d4e', r'\*\(uint \*\)\(psVar16 \+ 3\)', r'psVar16 = psVar16 \+ 5;', r'Bad Palette ID'], 'sprite.ts', [r'!== 0xc2b2', r'np = r\.u32\(\)', r'c = r\.u16\(\);\s*palettes\.push\(r\.take\(c \* 3\)\)'])
fact('sprite', 'SPR\\0: n = a·b (u16 @4, @6), запись 14 байт с @8, флаги кадра 0: бит0 — тип 8, бит1 — rect {0,0,w,h}', LIB, 0x4d9d0, [r'param_1\[3\] \* \(uint\)param_1\[2\]', r'uVar6 \* 0xe \+ 8', r'\(param_1\[10\] & 1\) != 0', r'\(param_1\[10\] & 2\) == 0'], 'sprite.ts', [r'n = a \* b', r'dataStart = 8 \+ 14 \* n', r'flags0 & 1 \? 8 : 2', r'flags0 & 2 \? \{ x: 0, y: 0 \}'])
fact('sprite', 'SPR1: u32 n @4, записи 20 байт с @8, тип 8', LIB, 0x4dc90, [r'param_1 \+ iVar1 \* 5 \+ 2', r'Construct\(param_2,iVar1,param_3,8\)'], 'sprite.ts', [r'dataStart = 8 \+ 20 \* n'])
fact('sprite', 'SPR2: то же, тип 2', LIB, 0x4dd90, [r'param_1 \+ iVar1 \* 5 \+ 2', r'Construct\(param_2,iVar1,param_3,2\)'], 'sprite.ts', [r"kind === 'SPR2' \? 2 : 8"])
fact('sprite', 'SPR3: данные до конца минус 0x300 (палитра 256×RGB)', LIB, 0x4de90, [r'\+ -0x300'], 'sprite.ts', [r"kind === 'SPR3' \? 768 : 0"])
# шрифт
fact('mft', 'cData_Font::Load: «MVOSFONT», версия @8 (<3), 256 записей с @0xC, пиксели с @0x80C, палитра 0x300', LIB, 0x57640, [r'"MVOSFONT"', r'\+ 8\) < 3', r'0x100', r'0x80c', r'0x300'], 'mft.ts', [r'TABLE = 0x0c', r'PIXELS = 0x80c', r'PAL = 768', r'c < 256', r'version !== 1 && version !== 2'])
fact('mft', 'v1 — одна палитра, v2 — u32 N и N палитр', LIB, 0x57640, [r'\+ 8\) == 1\)', r'\+ 8\) == 2\)'], 'mft.ts', [r'if \(version === 2\) count = r\.u32\(\)'])
# wav
fact('wav', 'cData_Sample::Load: sRiff::Filter, затем sWave::Filter(файл+8) и MakeSample', LIB, 0x506d0, [r'sRiff::Filter\(local_20\[0\]\)', r'sWave::Filter\(local_20\[0\] \+ 8\)', r'sWave::MakeSample'], 'wav.ts', [r"expectMagic\('RIFF'\)", r"expectMagic\('WAVE'\)", r"id === 'fmt '", r"id === 'data'"])
# RSA4096
fact('text', 'cTextFile::OpenR: 7 байт сигнатуры (cTextFile::ID), иначе Fatal «Unknown textfile format!»', LIB, 0x54f70, [r'cFile::Read\(param_1,local_c,7\)', r'Unknown textfile format!'], 'rsa4096.ts', [r"RSA_MAGIC = 'RSA4096'", r'i < 7'])
fact('text', 'cTextFile::Read: XOR "theocracy sux"[i%13] ^ "mutant technology"[i%17]', LIB, 0x54eb0, [r'"theocracy sux"\[', r'"mutant technology"\[', r'% 0xd', r'% 0x11'], 'rsa4096.ts', [r"RSA_KEY1 = 'theocracy sux'", r"RSA_KEY2 = 'mutant technology'", r'% 13\] \^ K2\[\(pos \+ i\) % 17\]'])
fact('text', 'cTextFile::SeekB: позиция тела = позиция файла − 7, индексы ключей = pos%13, pos%17', LIB, 0x54e40, [r'param_2 \+ 7', r'param_2 % 0xd', r'param_2 % 0x11'], 'rsa4096.ts', [r'rsaXor\(r\.take\(r\.remaining\)\)'])
# sdb
fact('sdb', 'cLocaleDataBase::Read: u32 count; u8 keyLen, key^0x2A, u8 flags, u32 textLen, text^0x2A', LIB, 0x5f8b0, [r'uVar2 = \*param_2;', r'\^ 0x2a', r'bVar1 = \*pbVar15;', r'uVar10 = \*\(uint \*\)\(pbVar15 \+ 1\);'], 'sdb.ts', [r'SDB_XOR = 0x2a', r'count = r\.u32\(\)', r'key = xorStr\(r\.take\(r\.u8\(\)\)\)', r'flags = r\.u8\(\)', r'len = r\.u32\(\)'])
fact('sdb', 'хвостовые пробелы/табы текста → \\0', LIB, 0x5f8b0, [r"!= ' '\) && \(\(char\)\*local_20 != '\\t'\)"], 'sdb.ts', [r'out\[q\] === 0x20 \|\| out\[q\] === 0x09'])
# ini
fact('ini', 'cEnvSystem::ProcIniFile: строка без «=» → «ProcIniFile: Broken line»', LIB, 0x52dd0, [r'ProcIniFile: Broken line'], 'ini.ts', [r'Broken line'])
# theocracy.real
fact('idx', '0x814ba70: ReadLine(100) + sscanf "%d" до −1, иначе Fatal «Nincs -1»; затем "%d %d %d" → три int[count+1], [0]=count', THEO, 0x814ba70, [r'ReadLine\(&local_28,local_8c,100\)', r'sscanf\(local_8c,"%d",', r'local_90 == -1', r'Nincs -1', r'"%d %d %d"', r'uVar5 \* 4 \+ 4', r'local_94 = 0;'], 'idx.ts', [r'Nincs -1', r'Number\(m\[1\]\) === -1', r"m\[3\] === undefined \? 0", r'Int32Array\.from\(\[x\.frames\.length'])
fact('tdanim', '0x80788d0: tablejo2..5, sscanf "%d [ %d - %d ]"', THEO, 0x80788d0, [r'"data/tdanim/tablejo2\.txt"', r'"data/tdanim/tablejo5\.txt"', r'"%d \[ %d - %d \]"'], 'tdanim.ts', [r'\\\[', r'-'])
fact('dsc-tribe', '0x8050610: "data/descr/tribe/tribe%d.dsc", 27 × sscanf "-%d"', THEO, 0x8050610, [r'"data/descr/tribe/tribe%d\.dsc"', r'Not enough data in tribe describe file', r'Too many data in tribe describe file'], 'dsc.ts', [r'TRIBE_FIELDS\.length', r'\^-\('])
fact('dsc-forms', '0x8054bb0: «>%d» (≤12), 11 строк × 11 символов, «<»; символ k строки r → this[id·121 + k·11 + r]', THEO, 0x8054bb0, [r'">%d"', r'0xc < local_12c', r'uVar4 \* 0xb \+ \(uint\)local_13d \+ param_1 \+ local_12c \* 0x79', r"local_128\[0\] != '<'"], 'dsc.ts', [r'\^>\(', r'grid\.length < 11', r"!== '<'", r'\{11\}'])
fact('menucfg', '0x812e750: пропуск строк с \\0/« »/#/таб, strtok " ": имя, x, y (strtol 10)', THEO, 0x812e750, [r"local_404\[0\] != '#'", r'strtok\(local_404," "\)', r'__strtol_internal\(pcVar3,0,10,0\)'], 'menucfg.ts', [r'\(\\\\S\+\) \+\('])
fact('numtable', '0x8214ac0: CountLines+1 строк, пропуск \\0/« »/#/таб, strtok " " ×5 → запись 14 байт (+8 u8=1-е, +0xd u8=2-е, +0=3-е, +4=4-е, +9=5-е)', THEO, 0x8214ac0, [r'iVar5 \+ 1;', r'iVar2 \* 0xe', r'\+ 8 \+ \*\(int \*\)\(param_1 \+ 0x28\) \* 0xe\) = uVar4', r'\+ 0xd \+ \*\(int \*\)\(param_1 \+ 0x28\) \* 0xe\) = uVar4', r'\+ 9 \+ \*\(int \*\)\(param_1 \+ 0x28\) \* 0xe\) = uVar9'], 'numtable.ts', [r'INT'])
fact('map', 'cMap::SetupMap 0x8077ad0: «MP<цифра>\\0», версии 3–4, сетка по u32 @4: u16 ширина, u16 высота', THEO, 0x8077ad0, [r"\*local_20 == 'M'", r"local_20\[1\] == 'P'", r"local_20\[3\] == '\\0'", r'\(byte\)\(bVar1 - 0x33\) < 2', r'local_20 \+ \*\(int \*\)\(local_20 \+ 4\)', r'local_24 = \(uint\)local_3c\[1\]'], 'map.ts', [r"expectMagic\('MP'\)", r'v !== 0x34', r'width = r\.u16\(\), height = r\.u16\(\)'])
fact('map', 'cMap::SetupMap: «Map too small» при ширине<4 или высоте<2', THEO, 0x8077ad0, [r'Map too small'], 'map.ts', [r'offGrid !== 0x14'])
fact('mapanim', '0x814e3d0: u32 (выброс), u32 n, n × cMapAnim', THEO, 0x814e3d0, [r'cFile::Read\(&local_1c,local_20,4\)', r'cFile::Read\(&local_1c,&local_24,4\)', r'local_2c < local_24', r'cMapAnim::cMapAnim'], 'mapanim.ts', [r'unknown0 = r\.u32\(\)', r'n = r\.u32\(\)'])
fact('mapanim', 'cMapAnim 0x814d2d0: u32 (выброс), u32 len, путь len байт, 8 байт x/y, u8, u8, u32 пауза (+0x29)', THEO, 0x814d2d0, [r'\(param_2,local_8,4\)', r'\(param_2,&local_c,4\)', r'\(param_2,uVar1,local_c\)', r'\(param_2,param_1 \+ 5,8\)', r'\(param_2,&local_d,1\)', r'\(param_2,\(int\)param_1 \+ 0x29,4\)'], 'mapanim.ts', [r'u = r\.u32\(\)', r'len = r\.u32\(\)'])
fact('savestate', 'LoadGame 0x81a07f0: Read 0x48 байт, байты 0x40..0x47 = DAT_08377968, иначе Fatal', THEO, 0x81a07f0, [r'cFile::Read\(&local_84,local_6c,0x48\)', r'local_6c \[64\]', r'header check failed', r'FUN_0817b610'], 'initdat.ts', [r"SAVE_MAGIC = 'theosg42'", r'r\.take\(64\)', r"length: 0x48"])

# --- сигнатуры прямо из бинарника (ELF) против констант TS ------------------------------------------------------------
BYTES = [  # (формат, бинарник, вирт. адрес, длина, ожидаемые байты, файл TS, шаблон в TS)
    ('mhwanh', LIB, 0xabe81 - 0x10000, 8, b'mhwanh\0\4', 'mhwanh.ts', r"MHWANH_MAGIC = 'mhwanh'"),
    ('savestate', THEO, 0x8377968, 8, b'theosg42', 'initdat.ts', r"SAVE_MAGIC = 'theosg42'"),
    ('wav', LIB, 0xbb118 - 0x10000, 4, b'WAVE', 'wav.ts', r"expectMagic\('WAVE'\)"),
]

# --- 1) родные функции: этап 1 (formats.tsv) ↔ этап 2 (level2.json) ------------------------------------------------
# формат этапа 2 → (расширение в formats.tsv, шаблон колонки role/note для отбора строк)
S1MAP = {
    'mhwanh': [('.raw', r'')], 'sprite': [('.spn', r''), ('.sp0', r''), ('.sp1', r'')], 'mft': [('.mft', r'')],
    'wav': [('.wav', r'')], 'text': [('.txt', r'общий')], 'idx': [('.idx', r'')], 'tdanim': [('.txt', r'tdanim')],
    'ini': [('.cfg', r'mvos'), ('.txt', r'selap')], 'menucfg': [('.cfg', r'menu\.cfg')], 'rolldemo': [('.txt', r'rd\.txt')],
    'pathlist': [('.txt', r'tutorial')], 'dsc-tribe': [('.dsc', r'tribe/')], 'dsc-forms': [('.dsc', r'forms/')],
    'numtable': [('.man', r'')], 'sdb': [('.sdb', r'')], 'map': [('.map', r'')], 'mapanim': [('.anim', r'')],
    'savestate': [('.dat', r''), ('.tsg', r'')],
}
# известные расхождения функций: формат → (вердикт, объяснение). Проверяются здесь же: если расхождения больше нет — FAIL (устарело).
KNOWN = {
    'menucfg': ('⚠️', 'этап 1 назвал только вызов FUN_0812e980; разбор — 0x812e750 (этап 2 нашёл, во «Входящих» этапа 1 записано). '
                     'Статически: 0x812e980 вызывает FUN_0812e750 (проверено ниже, CALLS)'),
    'pathlist': ('⚠️', 'этап 1: FUN_08145710 (только sprintf пути, «Prophecy: нет»); этап 2: читает cTextFile в живой игре, функция ❓. '
                       'Путь «%s/tutorial%d.txt» строят и FUN_08145710, и FUN_08225a50 (iScenario, «Prophecy: частично») — '
                       'второе объясняет чтение в Prophecy'),
    'text': ('✅', 'cTextFile::ReadLine 0x55070 у обоих; этап 2 ещё cTextFile::Read 0x54eb0 (XOR) — уточнение, не расхождение'),
    'savestate': ('✅', 'LoadGame 0x81a07f0 у обоих; cGameInfo 0x817b610 этап 1 не выделял в formats.tsv (вызывается из LoadGame — CALLS)'),
    'wav': ('✅', 'cData_Sample::Load 0x506d0 у обоих; sWave::MakeSample 0x905a0 — вызывается из Load (CALLS)'),
    'numtable': ('✅', '0x8214ac0 у обоих; 0x82143f0 (открытие cTextFile) — уточнение этапа 2'),
    'map': ('✅', '0x8077ad0 и 0x81d6a90 у обоих'),
    'mapanim': ('✅', '0x814e3d0 у обоих; 0x814d2d0 (cMapAnim, чтение записи) вызывается из 0x814e3d0 (CALLS)'),
    'sdb': ('✅', 'cLocaleDataBase::Load 0x5f720 у обоих; Read 0x5f8b0 упомянут этапом 1 в note'),
    'rolldemo': ('✅', 'cRDFrameCounter 0x8063600 у обоих; «Prophecy: нет» у этапа 1 — неверно (см. B2), на раскладку не влияет'),
}
CALLS = [  # (бинарник, кто, кого) — статическое подтверждение связей для KNOWN
    (THEO, 0x812e980, 'FUN_0812e750'), (THEO, 0x81a07f0, 'FUN_0817b610'), (LIB, 0x506d0, 'sWave::MakeSample'),
    (THEO, 0x814e3d0, 'cMapAnim::cMapAnim'), (THEO, 0x8225a50, 'tutorial%d.txt'), (THEO, 0x8145710, 'tutorial%d.txt'),
]
# форматы этапа 1 без загрузчика этапа 2 — объяснение (ячейка B1 их не может сверить)
NO_LOADER = {
    '.gamesettings': '⚠️ создаётся игрой (FUN_0817b230 пишет, FUN_0817b410 читает «.gamesettings» в текущем каталоге): u8 мышь, u32 → cGameInfo+0x51, '
                     'u16 громкость, u16, 17×u32 (DAT_0859b984 шаг 0x44 по DAT_0859bdc4 включительно), u8 — 78 байт (= файл игры в c-full). В данных игры файла нет; загрузчика у этапа 2 нет. '
                     'Для порта — свой формат настроек; разобрано здесь 📖 (FACT_GS ниже)',
    '.fli': '— файлов нет на диске (intro.fli, epitesz.fli), Prophecy: нет',
    '.pal': '— этап 1: в коде не упоминается; этап 2 читает его mhwanh (1 файл) — для полноты',
    '.ico': '— Linux-код не читает (родного загрузчика нет)', '(без расширения)': '— Green: не читается',
    '.drn': '— сетевая игра (мультиплеер), читается как текст', '.pic': '— сетевая игра (превью карт), mhwanh',
}
FACT_GS = [(THEO, 0x817b410, [r'local_8 = "\.gamesettings"', r'cFile::Read\(&local_1c,&local_1d,1\)', r'cFile::Read\(&local_1c,&local_24,4\)',
            r'cFile::Read\(&local_1c,\(int\)&local_28 \+ 2,2\)', r'cFile::Read\(&local_1c,&local_28,2\)', r'puVar2 = puVar2 \+ 0x11',
            r'cFile::Read\(&local_1c,&local_29,1\)']),
           (THEO, 0x817b230, [r'cFile::Write\(&local_1c,&local_1d,1\)', r'cFile::Write\(&local_1c,&local_24,4\)', r'puVar5 = puVar5 \+ 0x11'])]


def addrs(text):
    out = set()
    for m in re.finditer(r'0x([0-9a-f]{5,8})\b', text): out.add(int(m.group(1), 16))
    return out


def main():
    rerun = '--rerun' in sys.argv
    fails, warns = [], []
    n, bad = D.verify_dump_manifest()
    print(f'декомпилят этапа 1: {n} файлов, не совпало с manifest-dump.sha256: {bad}')
    if bad: fails.append('декомпилят не совпал с манифестом этапа 1')

    # 2) факты
    rows = []
    for f in F:
        body = D.body(f['bin'], f['addr'])
        src = (TS / f['ts']).read_text()
        dmiss = [p for p in f['dec'] if body is None or not re.search(p, body)]
        tmiss = [p for p in f['tsp'] if not re.search(p, src)]
        ok = not dmiss and not tmiss
        rows.append([f['fmt'], f['what'], f'{f["bin"]} 0x{f["addr"]:x}', f['ts'], 'совпало' if ok else 'НЕТ',
                     '; '.join(['нет в декомпиляте: ' + p for p in dmiss] + ['нет в TS: ' + p for p in tmiss])])
        if not ok: fails.append(f'факт {f["fmt"]}: {f["what"]}')
    for fmt, b, va, ln, exp, ts, pat in BYTES:
        got = D.elf(b).read(va, ln)
        src = (TS / ts).read_text()
        ok = got == exp and re.search(pat, src)
        rows.append([fmt, f'сигнатура в бинарнике = {exp!r}', f'{b} va 0x{va:x}', ts, 'совпало' if ok else 'НЕТ', f'в бинарнике {got!r}'])
        if not ok: fails.append(f'сигнатура {fmt}')
    for b, a, pats in FACT_GS:
        body = D.body(b, a) or ''
        miss = [p for p in pats if not re.search(p, body)]
        rows.append(['gamesettings', 'раскладка .gamesettings (загрузчика TS нет — только код)', f'{b} 0x{a:x}', '—',
                     'по коду' if not miss else 'НЕТ', '; '.join(miss)])
        if miss: fails.append('.gamesettings: раскладка по коду не подтвердилась')

    # 1) функции
    s1 = list(csv.DictReader(open(D.S1 / 'formats.tsv'), delimiter='\t'))
    l2 = json.load(open(D.S2 / 'level2.json'))
    summ = {}
    for s in l2['summary']: summ.setdefault(s['format'].split(' ')[0], []).append(s)
    frows = []
    for fmt, sel in S1MAP.items():
        a1 = set()
        for ext, pat in sel:
            for r in s1:
                if r['ext'] == ext and re.search(pat, r['role'] + ' ' + r['note']) and r['addr'] not in ('', '—'):
                    v = int(r['addr'], 16); a1.add(v)
        a2 = set()
        for s in summ.get(fmt, []): a2 |= addrs(s['fn'])
        files = sum(s['files'] for s in summ.get(fmt, [])); matched = sum(s['matched'] for s in summ.get(fmt, []))
        common = a1 & a2
        if fmt in KNOWN: verdict, why = KNOWN[fmt]
        elif common: verdict, why = '✅', 'общие функции'
        else: verdict, why = '❌', 'нет общей родной функции — НОВОЕ расхождение'
        if not common and verdict == '✅': verdict, why = '❌', 'KNOWN говорит ✅, но общих функций нет'
        if verdict == '❌': fails.append(f'функции {fmt}')
        if verdict == '⚠️': warns.append(f'функции {fmt}: {why}')
        l2ok = files > 0 and files == matched
        if not l2ok: fails.append(f'level2 {fmt}: {matched}/{files}')
        frows.append([fmt, ' '.join(f'0x{x:x}' for x in sorted(a1)), ' '.join(f'0x{x:x}' for x in sorted(a2)),
                      ' '.join(f'0x{x:x}' for x in sorted(common)), f'{matched}/{files}', verdict, why])
    for b, a, callee in CALLS:
        body = D.body(b, a) or ''
        ok = callee in body
        frows.append([f'CALLS {b} 0x{a:x}', '', '', '', '', '✅' if ok else '❌', f'в теле есть «{callee}»' if ok else f'НЕТ «{callee}»'])
        if not ok: fails.append(f'CALLS 0x{a:x} → {callee}')
    exts1 = sorted({r['ext'] for r in s1})
    covered = {e for sel in S1MAP.values() for e, _ in sel}
    for e in exts1:
        if e in covered: continue
        why = NO_LOADER.get(e)
        frows.append([f'ext {e}', '', '', '', '', '⚠️' if why and why.startswith('⚠️') else ('—' if why else '❌'), why or 'формат этапа 1 без загрузчика и без объяснения'])
        if not why: fails.append(f'формат {e} без объяснения')
        elif why.startswith('⚠️'): warns.append(f'{e}: нет загрузчика (создаётся игрой)')

    # 3) повторный прогон уровня 2 этапа 2
    if rerun:
        ld = D.WB / 'stages/2-resources/out/loaders'
        p = subprocess.run(['npm', 'run', 'level2'], cwd=ld, capture_output=True, text=True)
        m = re.search(r'Итого: (\d+) сверок, совпало (\d+), не совпало (\d+)', p.stdout)
        print('повтор level2:', m.group(0) if m else p.stdout[-500:])
        if not m or m.group(3) != '0': fails.append('повтор level2 не прошёл')

    D.OUT.mkdir(parents=True, exist_ok=True)
    with open(D.OUT / 'b1-formats.tsv', 'w') as f:
        f.write('формат\tфакт\tродная функция\tзагрузчик TS\tитог\tчего нет\n')
        for r in rows: f.write('\t'.join(r) + '\n')
    with open(D.OUT / 'b1-functions.tsv', 'w') as f:
        f.write('формат\tэтап 1 (formats.tsv)\tэтап 2 (level2.json)\tобщие\tlevel2 совпало/файлов\tвердикт\tпояснение\n')
        for r in frows: f.write('\t'.join(r) + '\n')
    # честный счёт: «совпало» — код ↔ TS; «по коду» — загрузчика TS нет (.gamesettings), сверять не с чем — отдельно
    n_ts = sum(1 for r in rows if r[4] != 'по коду'); ok = sum(1 for r in rows if r[4] == 'совпало')
    n_code = sum(1 for r in rows if r[4] == 'по коду')
    print(f'факты раскладки: код ↔ TS {ok}/{n_ts} совпало; только по коду (загрузчика нет) {n_code}; форматов с функциями: {len(S1MAP)}; level2 по форматам: '
          f'{sum(1 for r in frows if "/" in r[4] and r[4].split("/")[0] == r[4].split("/")[1])}/{len(S1MAP)}')
    for w in warns: print('⚠️', w)
    for x in fails: print('FAIL:', x)
    print('PASS' if not fails else 'FAIL')
    sys.exit(1 if fails else 0)


if __name__ == '__main__':
    main()
