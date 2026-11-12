# Форматы ресурсов

По каждому формату: раскладка байтов, загрузчик на TS (`loaders/src/formats/…`), родная функция-загрузчик оригинала,
какие уровни проверки пройдены. Пометки: ✅ подтверждено в эталоне / 📖 только по коду / ❓ предположение.
Родные функции найдены самостоятельно по бинарникам и сверено с принятой `code-map.md` (тег s1-1-code-map); расхождения — [level2.md](level2.md), «Сверка с code-map».

Сводка по файлам — `resources-report.md`; опись типов — `inventory.md`.

<!-- ГРАФИКА: разделы реализатора A1 ниже этой строки -->

## Графика: общее

- Уровень 1 по всем файлам графических форматов в `data/` — `npm run level1:gfx` (2473 файла, все ok);
  по файлам Prophecy — `npm run level1` (311 файлов: `.raw` 244, `.spn` 58, `.sp0` 6, `.sp1` 2, `.anim` 1 — все ok).
- Для глаз: `loaders/src/render.ts` — `indexedToRgba`, `mhwanhToRgba`, `frameToRgba`, `spriteSheet` (чистые функции, RGBA);
  `npm run dump-png -- <пути> [--pal data/…raw] [--scale N]` пишет PNG в `work/2-resources/tmp/png`.
- Все родные функции — `libmvos.so.0.9` (i386, gcc 2.95), найдены по экспортам `nm -D` и дизассемблированы `objdump`;
  `.anim` — `theocracy.real` (без символов). Черновой вход: сверить с `code-map.md` этапа 1.

## `.mft` — шрифт MVOS

Загрузчик [`loaders/src/formats/mft.ts`](loaders/src/formats/mft.ts) — `parseMft` (раскладка — в файле). Родной: `cData_Font::Load()`
`Load__10cData_Font` libmvos 0x57640 (+ `MakeMultiPal__10cData_FontPv` 0x57b40 для v2): cAnimBitmap из 256 кадров, тип 2, буфер Σw·h,
кадр i — смещение из таблицы и {0,0,w,h}; палитра — сразу после Σw·h байт пикселей (v1 — одна, v2 — u32 N и N палитр, N в +0x4c).
**Уровень 2 ✅** (харнесс, `Lock` → `cData_Font::Load`, [level2.md](level2.md)): 9 из 9 `.mft` — смещения и размеры глифов, пиксели, размер буфера, все палитры.

## mhwanh — картинки `.raw`, `.pic`, `.pal`

Загрузчик: [`loaders/src/formats/mhwanh.ts`](loaders/src/formats/mhwanh.ts) — `parseMhwanh`. Файлов: 1465 в `data/` (Prophecy: 244 `.raw`).

| смещение | поле | что |
|---|---|---|
| 0x00 | 6 байт | `"mhwanh"` 📖 |
| 0x06 | u16 BE | версия = 4 📖 (часть 8-байтовой сигнатуры) |
| 0x08 / 0x0A | u16 BE | ширина / высота 📖 |
| 0x0C | u16 BE | цветов палитры N; 0 — RGB 24 бит (в данных нет) 📖 |
| 0x0E / 0x10 | u16 BE | hdpi / vdpi ❓ (Alchemy; игрой не читаются; 0/72/96/200/300/…) |
| 0x12 | u16 BE | гамма ❓ (0; 2568 у 31 файла) |
| 0x14 | 12 байт | резерв ❓ — нули; у 31 файла (`8/mitem.raw`, `spell/*.raw`) мусор памяти конвертера |
| 0x20 | N×3 | палитра RGB 0..255 📖 |
| … | w·h | пиксели — индексы, строки сверху вниз 📖 |

Проверки: сигнатура и версия, размер файла = 32 + 3N + w·h (ровно).
Родные функции 📖: `cData_Bitmap::Load()` = `Load__12cData_Bitmap` 0x4d070 (картинка → cBitmap, строки дополняются нулями
до шага битмапа; палитра → `cData_Palette`), а также `cData_AnimBitmap::Load()` 0x4e280 (картинка как cAnimBitmap из одного
кадра, тип 2). Обе знают ещё `"MVOSPIC\0"` — в данных нет.
**Уровень 2 ✅** (харнесс, `cMemBlock_::Lock` → `cData_Bitmap::Load`, [level2.md](level2.md)): 244 из 244 `.raw` Prophecy совпали побайтно — w, h,
буфер = w·h (строки без дополнения), пиксели = `pixels`, число цветов и палитра `cPalette` (+0x48) = `colors`/`palette`.
Неизвестно: смысл hdpi/vdpi/гаммы/резерва (игре не нужны). Прозрачность у картинок не задана форматом — решает код, который рисует.

## Спрайты — `.spn`, `.sp0`, `.sp1` (cAnimBitmap)

Загрузчик: [`loaders/src/formats/sprite.ts`](loaders/src/formats/sprite.ts) — `parseSprite`, подвид по **сигнатуре** (`spriteKind`).
Файлов в `data/`: SPN 859 (854 `.spn` + 5 `.sp1`), `SPR\0` 98, SPR3 8, SPR1 2, SPR2 1; всего кадров 48 761. Prophecy: 66.

Родная функция 📖: `cData_AnimBitmap::Load()` = `Load__16cData_AnimBitmap` (libmvos 0x4e280), конструктор
`__16cData_AnimBitmapPCcb` 0x4e240 (имя файла, bool). Ветки: `"MVOSANIM"` (нет в данных) → mhwanh → `SPR\0`
(`MakeAnimBitmap__15LastChance_SPR0R11cAnimBitmapUl` 0x4d9d0) → `SPR1` (`MakeAnimBitmap__5sSPR1R11cAnimBitmapUl` 0x4dc90)
→ `SPR2` (`MakeAnimBitmap2__5sSPR1…` 0x4dd90) → `TER1` (`MakeAnimBitmap__5sTER1…` 0x4e140, нет в данных) →
`SPR3` (`MakeAnimBitmap3__5sSPR1…` 0x4de90 + `MakePalette__5sSPR1R8cPaletteUl` 0x4df90) → `SPN` (`LoadMP__16cData_AnimBitmapPUcUl` 0x4eac0).
Результат — поля объекта (он же cAnimBitmap, `Construct__11cAnimBitmapUlUl7eBMType` 0x4b280):
`+0x34` eBMType (2 — 8 бит, 8 — 8 бит со сжатием C1; 1 байт/пиксель по таблице `GetPixelSize` 0x9b431),
`+0x38` число кадров, `+0x3c` u32[n] смещения кадров в буфере, `+0x40` {x, y, w, h}[n] (i32),
`+0x0c` cMemBlock буфера данных (байты кадров как в файле), `+0x48`/`+0x4c`/`+0x58` палитры (SPN, SPR3).

**SPN** 📖 (LoadMP): `"SPN"`, u16 0xC1B0, u32 размер файла (сверяется), u8 сжатие (≠0 → тип 8), u16 0xC2B0,
u32 длина блока кадров (от 0xC2B0 до конца кадров — сверяется ❓ по данным), u32 n;
n × {u8 0xFF, u16 w, u16 h, i16 hx, i16 hy, u32 len, len байт}; прямоугольник {−hx, −hy, w, h}, смещения — Σlen.
Игра выделяет буфер `длина_блока − 10 − 9n` = Σlen + 4n (4n байт запаса не заполняются).
Затем палитры: u16 0xC2B2, u32 длина блока палитр ❓ (сверяется; игра пропускает), u32 P, P × {u8 0xFF, u16 C, C×RGB}
(у юнитов 8 палитр, у построек 17 — цвета игроков ❓).

**`SPR\0`** 📖: u16 a, u16 b (n = a·b; у юнитов a = 8 — направления ❓), n × {u32 смещение, u16 w, u16 h, i16 hx, i16 hy,
u16 флаги}; данные — до конца файла. Флаги игра берёт только у кадра 0: бит 0 — C1 (тип 8), бит 1 — прямоугольник
{0,0,w,h} вместо {−hx,−hy,w,h}. Своей палитры нет — откуда игра её берёт, см. «Экран: палитры, RGB565, текст» ниже (✅ кадр эталона).

**SPR1/SPR2/SPR3/TER1** 📖: u32 n, n × {u32 смещение, i32 x, i32 y, i32 w, i32 h}, данные; у SPR3 в конце палитра 256×RGB.
SPR1/SPR3/TER1 — тип 8, SPR2 — тип 2.

**Сжатие C1** 📖 (блиттер `LFB16_PutBitmap8C1_AMask` 0x5cbb0): байт k, следующий байт 0 → пропуск k прозрачных;
иначе k байт пикселей (0 внутри — прозрачный). Серии идут по строкам и переходят со строки на строку; последняя
серия обрезается по w·h; длины кадра блиттер не знает — читает буфер дальше. Индекс 0 — прозрачный.

Как сходятся длины (по данным, проверено на всех 48 761 кадрах; иначе FormatError):
- `exact` — поток кончается ровно на конце кадра (почти все);
- `padded` — длина кадра = w·h, а поток короче: хвост игрой не читается ❓ (остатки буфера кодировщика) — 47 SPN (15 в Prophecy: `mapanim/*`, `teamh/people.spn`);
- `truncated` — длина кадра = w·h, а поток длиннее и обрезан: игра дочитывает следующий кадр (мусор внизу кадра);
  мы делаем так же (`borrowed`) ❓ — 8 SPN (в Prophecy — `teamh/people.spn`); у 2 файлов поток упирается в конец буфера (`exhausted`, остаток прозрачный; в игре там 4n незаполненных байт).
- `8/musi.sp0` (не в Prophecy): кадр 82 без бита сжатия и хранится несжатым; игра рисовала бы его как C1. Распаковываем по флагу кадра (`ownFlagsDiffer`).

**Уровень 2 ✅** (харнесс, `Lock` → `cData_AnimBitmap::Load`, [level2.md](level2.md)): 167 из 167 совпали — SPN 58 (Prophecy), SPR\0 98, SPR1 2, SPR2 1, SPR3 8
(все в игре); палитры SPN — `+0x58[i]` (их число — длина массива `+0x48`), SPR3 — `+0x58[0]`.
Распакованные пиксели C1 = вывод родного блиттера `LFB16_PutBitmap8C1_AMask` 0x5cbb0 (вызов в буфер памяти) у всех сжатых спрайтов,
кроме 3 кадров: 2 `exhausted` (блиттер читает неинициализированный запас буфера) и `8/musi.sp0` №82 (игра рисует его как C1). Сравнивается: `bmType` ↔ +0x34; `frames.length` ↔ +0x38; `frames[i].offset` ↔ +0x3c[i];
`{x, y, width, height}` ↔ +0x40[i]; `data` ↔ первые `data.length` байт буфера (+0x0c), размер буфера ↔ `nativeDataSize`;
`palettes[i]` ↔ палитры (+0x58[i] → cPalette, 256×3). Распакованные `pixels` сравнивать с выводом блиттера
(например, `PutAnimBitmap` в 8-битный буфер) — отдельная проверка; формула C1 — по коду блиттера.
Неизвестно ❓: смысл a/b у `SPR\0`, зачем 8/17 палитр, флаги `SPR\0` кроме битов 0/1, мусор в хвостах `padded`.

## `.anim` — анимации на карте Realm

Загрузчик: [`loaders/src/formats/mapanim.ts`](loaders/src/formats/mapanim.ts) — `parseMapAnim`. Файлов: 37 (Prophecy: `campaign/map/realm/map25.anim`).
Родная функция 📖 — в `theocracy.real` (без символов): загрузка списка 0x814e3d0 (cFile::OpenR/Read; ошибка «Couldn't open
map-anim file…»), чтение записи — конструктор объекта класса `cMapAnim` 0x814d2d0, после чтения 0x814d600 (стартовый кадр).

| поле | что |
|---|---|
| u32 | ❓ читается и выбрасывается (всегда 0) |
| u32 n | записей |
| n × запись: u32 | ❓ выбрасывается (всегда 0) |
| u32 len, char[len] | путь спрайта с `\0` (`data/mapanim/chick2.spn`) → `cData_AnimBitmap` |
| u32 x, u32 y | место на карте (→ +0x14/+0x18) |
| u8 | ❓ (→ +0x1c; 0 или 3) |
| u8 | старт: 0 — кадр 0, 1 — случайный кадр 📖 (→ +0x20) |
| u32 | пауза ❓ (→ +0x29, переносится в счётчик +0x2d; 0..123) |

**Уровень 2 ✅** (харнесс: 0x814e3d0 на объекте с пустым списком, [level2.md](level2.md)): 37 из 37 `.anim` — список `cMapAnim` (путь +0x10, x/y +0x14/+0x18,
u8 +0x1c, режим +0x20, пауза +0x29) = `entries` за вычетом исключённых. Пути из списка исключений игры (0x84c9480: `mos1`, `mos2`, …) после чтения удаляются — это поведение, не формат.

## `.ico` и `Green` (не нужны Prophecy)

- `theocracy.ico` — значок окна Windows (ICONDIR + BMP 32×32, 24 бит, маска AND). Загрузчик [`ico.ts`](loaders/src/formats/ico.ts)
  для полноты; Linux-версия файл не открывает ❓ (строки «.ico» в бинарниках нет). Родной функции нет.
- `anim/Green`, `8/anim/Green` — 5 байт ASCII «Green»; игра не открывает ❓. Загрузчик [`green.ts`](loaders/src/formats/green.ts) — текст.
- **Уровень 2:** не применимо — родного загрузчика нет (Linux-версия эти файлы не открывает); проверены уровнем 1.

<!-- ОСТАЛЬНОЕ: разделы реализатора A2 ниже этой строки -->

## Тексты MVOS: контейнер RSA4096 (`.txt` `.idx` `.dsc` `.man` `.drn`, часть `.cfg`)

Загрузчик: [`rsa4096.ts`](loaders/src/formats/rsa4096.ts) (`readTextFile` / `readRsa4096`), уровень 1: все 4 400+ файлов `data/` ✅ (`npm run level1:other`).
Это не RSA, а XOR двумя ключами по позиции (📖 по коду libmvos, проверено расшифровкой всех файлов):

```
0x00  "RSA4096"   7 байт
0x07  тело        plain[i] = cipher[i] ^ "theocracy sux"[i % 13] ^ "mutant technology"[i % 17]   (i — от начала тела)
```
Без сигнатуры `cTextFile::OpenR` даёт `Fatal «Unknown textfile format!»` (✅ харнесс на `hero.cfg`, `mitem.cfg`); открытый `mvos.cfg` движок читает `cFile`.
Строки — как `cTextFile::ReadLine`: до `\n`, все `\r` выбрасываются. Игра читает «n = CountLines; n раз ReadLine» — это `gameLines()`:
файл кончается `\n` → лишняя пустая строка, не кончается → **последняя строка не читается** (✅ уровень 2).

Родной код (`libmvos.so.0.9`): `cTextFile::OpenR(bool)` `OpenR__9cTextFileb` 0x54f70 (сигнатура `cTextFile::ID` 0x9e274, ключи
`Encode1` 0x9e27c, `Encode2` 0x9e28a); `cTextFile::Read(void*, ulong)` `Read__9cTextFilePvUl` 0x54eb0 (весь файл, XOR);
`ReadChar__9cTextFileRc` 0x54d90; `ReadLine__9cTextFilePci` 0x55070; `SeekB__9cTextFilel` 0x54e40.
**Уровень 2 ✅** (харнесс, [level2.md](level2.md)): `TextFile.data` == буфер `cTextFile::Read`, строки `CountLines`+`ReadLine` == `gameLines()` — 186 из 186
зашифрованных файлов Prophecy; контейнер `.man` (55) и `descr/forms` (8) — тоже.
❓ У части файлов `help/texts/french`, `mission/text/{french,magyar}` тело после расшифровки снова начинается с «RSA4096»
(двойное шифрование, флаг `nested`) — игра расшифровывает один раз; в Prophecy такие файлы не открываются.

Разбор содержимого (каждая строка должна подойти под грамматику, иначе `FormatError`):

| файлы | формат реестра | загрузчик | структура | родной код (theocracy.real, 📖) |
|---|---|---|---|---|
| `mananim/*.idx` (Prophecy 169) | `idx` | [`idx.ts`](loaders/src/formats/idx.ts) | строки «кадр событие [звук]» до строки «-1 …»; хвост — пустые строки | 0x814ba70: ReadLine(100)+sscanf `%d` до −1, затем `%d %d %d` → три `int[count+1]` (объект +0xc/+0x10/+0x14, `[0]=count`); нет −1 → Fatal «Nincs -1». **Ур. 2 ✅** 169/169: три массива == `idxNativeArrays()` |
| `tdanim/tablejoN.txt` (4) | `tdanim` | [`tdanim.ts`](loaders/src/formats/tdanim.ts) | «id [ from - to ]» | 0x80788d0 (глобальные 0x85a0760 — id → строка, 0x85a06e0 — строки `u16[4]`): CountLines, ReadLine(250), sscanf `%d [ %d - %d ]`; диапазоны берутся только из tablejo2. **Ур. 2 ✅** 4/4 |
| `descr/tribe/tribeN.dsc` (7) | `dsc-tribe` | [`dsc.ts`](loaders/src/formats/dsc.ts) | `#` — комментарии, 27 значений «-N» по порядку (`TRIBE_FIELDS`, имена по венгерским комментариям ❓) | 0x8050610: sprintf `data/descr/tribe/tribe%d.dsc` (номер — `this[1]`), sscanf `-%d`. **Ур. 2 ✅** 7/7 (харнесс+трасса sscanf) |
| `descr/forms/tribeN.dsc` | `dsc-forms` | `dsc.ts` | «>N», 11 строк × 11 символов (O/0–9), «<» | `cBattleFormations` 0x8054bb0 (путь — 0x80610e0): CountLines, ReadLine, sscanf `>%d` (id ≤ 12, иначе Fatal), 11 строк, «<» (иначе Fatal); в объекте — по столбцам: символ k строки r → `this[id·121 + k·11 + r]`. **Ур. 2 ✅** 8/8 (харнесс) |
| `selap.txt`, `mvos.cfg` | `ini` | [`ini.ts`](loaders/src/formats/ini.ts) | `[группа]`, `имя=значение` (значение как есть, с хвостовыми пробелами) | `cEnvSystem::ProcIniFile` `ProcIniFile__10cEnvSystemPCcUl` libmvos 0x52dd0 (+ `cProcIniFile::ReadGroupName` 0x96c10, `AddVariable` 0x96af0); selap — theocracy.real 0x80b3e70 (`cTextFile::Read(100000)` → ProcIniFile); mvos.cfg — libmvos 0x94640 (`cFile`, затем `/etc/mvos.cfg`). **Ур. 2 ✅** 2/2 (всего файлов 2): дерево `cEnvClass`/`cEnvVar`, значения режутся `strtok(",")` |
| `menu/menu.cfg` | `menucfg` | [`menucfg.ts`](loaders/src/formats/menucfg.ts) | «имя x y» | 0x812e750 (из 0x812ee44): поиск кнопки по имени, strtok `" "`, strtol. **Ур. 2 ✅** 1/1 (файл один): x y всех кнопок |
| `rd/rd.txt` | `rolldemo` | [`rolldemo.ts`](loaders/src/formats/rolldemo.ts) | `start= end= x= y= width= height= "текст"` (`\n` — перевод строки) | cRDFrameCounter 0x8063600 (глобальный конструктор, разбор у 0x80637a8): strtok `"="`, ключи также r/g/b; текст: с символа после кавычки до закрывающей, `\\n` → перевод строки, `\\x` → x, первый символ — до проверки на кавычку (`""` → `"`), затем strcpy. **Ур. 2 ✅** 1/1: ключи, числа и тексты (трасса до main) |
| `locale/help/<яз>/tutorialN.txt` (2) | `pathlist` | [`textdoc.ts`](loaders/src/formats/textdoc.ts) | пути `data/…` по строке | формат `%s/tutorial%d.txt` (0x8340878); читает «CountLines+ReadLine» (кто — ❓). **Ур. 2 ✅** 2/2 (живая игра): `paths` = что прочла игра; у tutorial1 последняя строка без `\n` (help17) не читается → `unread` |
| остальные `.txt`, `.drn`, `help/config/*.cfg` (в Prophecy — `mission/text/english/misi000s.txt`) | `text` | `textdoc.ts` | строки | путь к тексту миссии — из `.sdb` (флаг «имя файла»); функция ❓. Ур. 2 ✅ — контейнер (в 186 выше) |
| `.man`, `hero.cfg`, `mitem.cfg` | `numtable` | [`numtable.ts`](loaders/src/formats/numtable.ts) | строки целых чисел; смысл столбцов ❓ | `.man`: 0x82143f0 (cTextFile на путь) + 0x8214ac0 — CountLines+1 раз ReadLine, строки с `\0`/« »/«#»/таб пропускаются, `strtok(" ")`+`strtol` ×5 → записи по 14 байт (+0 = 3-е, +4 = 4-е, +8 u8 = 1-е, +9 = 5-е, +0xd u8 = 2-е число), меньше 5 чисел — конец разбора; зовут миссии/сценарии (напр. 0x821913f). `hero.cfg`/`mitem.cfg`: 0x81fb5b0 → 0x8215130+0x8215300 / 0x8214d60+0x8214ef0 через cTextFile — на открытом тексте `Fatal`. **Ур. 2 ✅** `.man` 55/55 (харнесс); `hero/mitem.cfg` — родной разбор кончается `Fatal` ✅ (игра их прочесть не может) |

## `.sdb` — база строк локализации

Загрузчик [`sdb.ts`](loaders/src/formats/sdb.ts); уровень 1: 6 из 6 (`data/locale`), в Prophecy — `english.sdb` ✅.

```
0x00 u32 count
×count: u8 keyLen, key[keyLen] ^ 0x2A, u8 flags (бит 0 — «значение — имя файла»), u32 textLen, text[textLen] ^ 0x2A
конец файла ровно после последней записи
```
Родной: `cLocaleDataBase::Load(const char*, bool)` `Load__15cLocaleDataBasePCcb` libmvos 0x5f720 → `cLocaleDataBase::Read(PTR)`
`Read__15cLocaleDataBaseG3PTR` 0x5f8b0; `cLocaleEntry::IsFileName` = `flags & 1` (0x5fb20). Путь — theocracy.real `data/locale/%s.sdb`.
**Уровень 2 ✅** (харнесс, [level2.md](level2.md)): 6 из 6 `.sdb` — буфер `this+0x98` («ключ\0текст\0»…, хвостовые пробелы/табы текста → \0) == `sdbNativeBuffer()`;
у `cLocaleEntry` с тем же ключом — указатель на текст (+0x10) и flags (+0x14) ✅ — у всех 1755 ключей, которые регистрирует код
(глобальная база `VM_GetLocaleDataBase` после `Load`; флаги ключей, которых нет в коде, игра не запрашивает). ❓ кодовая страница; запись `law_id` похожа на серийный ключ.

## `.wav` — RIFF WAVE PCM

Загрузчик [`wav.ts`](loaders/src/formats/wav.ts); уровень 1: 140 из 140, Prophecy 31 ✅. Чанки `fmt ` (16 байт, PCM 8/16 бит, 1–2 канала,
8000–44100 Гц), `data`, `LIST` (`INFO`: ICRD/IENG/ISFT; `adtl`: labl/ltxt), `cue `; байт выравнивания нечётного чанка — 0. Размер RIFF сходится с длиной.
Родной: `cData_Sample::Load()` `Load__12cData_Sample` libmvos 0x506d0 → `sWave::Filter()` `Filter__5sWave` 0x90540
(жёстко: «WAVE» @8, «fmt » @12, «data» @36 — флаг `engineLayout`, у всех файлов игры выполнен) → `sWave::MakeSample(cSample&)` 0x905a0.
LIST/cue движок не читает. **Уровень 2 ✅** (харнесс, `Lock` → `cData_Sample::Load`, [level2.md](level2.md)): 31 из 31 — формат (+0x20: 1 — 8 бит, 4 — 16 бит),
стерео (+0x21), частота (+0x22), отсчётов (+0x26) и байты `cSample` == `fmt` / `frames` / `samples`.

## `.map` — карта провинции «MP4»

Загрузчик [`map.ts`](loaders/src/formats/map.ts); уровень 1: 81 из 81, Prophecy 44 ✅. Все смещения/счётчики проверяются на сходимость.

```
0x00 "MP4\0"  0x04 u32 offGrid(=0x14)  0x08 u32 offExtra  0x0C u32 offChains  0x10 u32 offObjects
offGrid:    u16 width, u16 height; (width+12)·(height+12) клеток × 10 байт (рамка 6):
            u16 tile, u8 terrain (2..11), u8 unknown3 ❓, u32 occupancy (везде 0), u8 unknown8 ❓ (0..4), u8 unknown9 ❓ (0..4)
offExtra:   12 байт ❓ (нули; байты 4 и 6 иногда 1; движок не читает)
offObjects: u32 count; count × 17: u16 type, u8 unknown2 ❓(=5), i32 x, i32 y, u8 flagB, u8 ❓0, u8 flagD, u8 ❓0, u16 param
offChains:  байт 4 — пусто; иначе группы по 10 байт: голова (u8 flags: бит0 — ещё группа, бит1 — есть звенья; u8 type; u8 ❓5;
            i16 x; i16 y; u8 f7,f8,f9) и звенья (u8 flags: бит0 — ещё звено; …) — стены/частоколы ❓
хвост:      u32 = 0 ❓
```
Родной (theocracy.real): `cMap::SetupMap` 0x8077ad0 (сетка → массив клеток по 15 байт `+0x40040`; движок берёт H строк по W=width−1
(чётные) / W+1 (нечётные) клеток с колонки 6 — шахматная сетка ❓); `cProvince::LoadFull` 0x81d6a90 (объекты и цепочки; ветка «MP3» —
0x81d7090, в данных нет). Путь: 0x81f5f89 sprintf `%s%s` (каталог + таблица 0x84ca380 `/map/realm/mapNN.map`).
**Уровень 2 ✅** (харнесс: SetupMap на пустом объекте, [level2.md](level2.md)): 44 из 44 — W/H (+0x40044/+0x40048) и массив `cMap+0x40040` == `mapEngineCells()`;
объекты/цепочки — по живой игре (обращения `cProvince::LoadFull` 0x81d6a90 к буферу, защита страниц): в Prophecy игра читает
только count, тип у всех 940 объектов и x/y у 177 объектов-ворот (типы 2/0x35/0x36/0x37) — каждое обращение на начале поля TS;
extra, остальные поля объектов, цепочки и хвост в Prophecy не читаются (LoadFull с флагом 0; цепочки — только при создании мира
0x81fb038 и в сетевой игре 0x829c7c5) — **сверено частично**, см. level2.md.
❓ Смысл `unknown3/8/9` клетки, блока extra, `param` объекта, типов объектов.

## `init.dat` — начальное состояние кампании (формат сохранения)

Загрузчик [`initdat.ts`](loaders/src/formats/initdat.ts) (`savestate`); уровень 1: 9 из 9, Prophecy — `campaign/init.dat`.
Это сохранение того же формата, что `save/saveNN.tsg` (✅ сравнение с сохранением эталона): `title[64]` (у init.dat — мусор
памяти), «theosg42», далее поток состояния мира. Родной: загрузка 0x81a07f0 («LoadGame(): header check failed»), запись 0x81a0a10,
команда консоли `save` в режиме редактора пишет `%s/init.dat` (0x81f3886).
**Уровень 2 ✅** ([level2.md](level2.md)): харнесс — `LoadGame` читает 0x48 байт (title + «theosg42») и проходит проверку заголовка
у 9 из 9 `init.dat`; **весь поток** — по живой загрузке (запасной путь: двоичная трасса каждого `cFile::Read`) у `campaign/init.dat`
и 3 разных сохранений `.tsg`: каждая граница родного чтения — граница поля TS (≈194 300 чтений против ≈202 700 полей на файл),
байты совпали, все 195 секций со счётчиком записей — на границах родных чтений, «Loading OK». Найдено и исправлено: `cMan`
+0x18b игра читает 2×8 байт, `cProvince` 0x3a байт глобального массива — по байту. Память после загрузки: по адресам родных
чтений 95,2–95,8 % байт = полям TS (остальное — временные переменные на стеке, буфер точек дорог, `gameInfo.settings`);
число провинций/отрядов/дорог/перекрёстков в коллекциях `Realm` = count TS. Смысл 87 % полей неизвестен — **частично**.

**Поток состояния разобран структурно** — [`savestate/`](loaders/src/formats/savestate/) (`game.ts` верхний уровень, `objects.ts`
зарегистрированные объекты, `man.ts` люди, `building.ts` постройки). 📖 порядок и размеры — по декомпиляту theocracy.real
(загрузка; сверено с принятой `code-map.md` (тег s1-1-code-map)); ✅ разбор без остатка на 9 `init.dat` и 9 сохранениях эталона `.tsg`
(`work/0-oracle/runs/*/save`, `work/0-oracle/saves`). Поток — подряд идущие Read() без длин секций и выравнивания: каждая граница
выводится из счётчиков в данных; секции верхнего уровня идут встык, их сумма = длина файла, иначе FormatError.

Секции верхнего уровня (размеры — `campaign/init.dat`, 550 831 байт):

| Секция | Байт | Читатель | Содержимое |
|---|---|---|---|
| header | 72 | 0x81a07f0 | title[64], «theosg42» |
| gameInfo | 5 | cGameInfo 0x817b610 | u32 scenarioId (0 кампания, 1..8 сценарии → класс сценария 0x817ad90), u8 |
| players | 1122 | 0x8159b20 | 11 × 102: u8, u32, 11×(u8,u32) ❓отношения, 5×(u32,u8), 4×u32 ❓rect, u8 |
| gameInfo.settings | 4 | 0x817b610 | u32 +0x51 |
| scenario.flag | 1 | iScenario::Load 0x8225950 | u8 |
| scenario.missionHandler | 149 | iMissionHandler::Load 0x820fcd0 (S4 0x822ed30, S6 0x8233210) | u32 время; таймеры (u32 + 3×u8, Spain 0x8213770 +u32, S5_0 +u8, S7_0 +2×u8); миссии cMission 0x820e570 (u32 + 5×u8, WallChecker +u8); S4/S6 +u16. **Число и типы таймеров/миссий в потоке не хранятся** — их задаёт конструктор обработчика по scenarioId (таблица `MISSION_HANDLERS`) |
| realm.msgBar | 14 | 0x818cd00 | u8, u32, u8, 2 списка: u32 n × (u8 тип 0..5 + cMsg 0x818bc50 / cProvMsg / cUnitMsg / cLetterMsg / cWarningMsg / cNewLetterMsg) |
| realm.spellStat | 2992 | cSpellStat 0x8159070 | **непрозрачно**: один Read 0xbb0 |
| realm.globals | 33 | Realm 0x81fba80 | cMsgString (u32 len + len+1), u32, 3×u8, u32 время, u32 |
| realm.provinces | 500 720 | cCollection 0x82db440 | u32 count (44), u32, count × зарег. объект «cProvince» |
| realm.realmUnits | 8 | 0x82cc160 | u32 count, u32, count × «cRealmUnit» |
| realm.roads | 36 458 | 0x82db500 | то же, «cRoad» (67) |
| realm.crosses | 2208 | 0x82db5b0 | то же, «cCross» или «cTown» (44 cTown) |
| realm.missionHandler | 149 | 0x820fcd0 | **повтор** того же обработчика миссий (Realm::Load грузит его второй раз) |
| realm.tail | 4 | 0x81fba80 | u32 +0x838 |
| playerTails | 6892 | 0x8159de0 | 11 × (u8 есть? + cPlayerAI ❓ 0x8050350: u8, cAIProvince 0x80537b0 22 байта × **число провинций** (в потоке не хранится), cManList, u8, u8 племя ❓, u32) |

Записи внутри:
- **Зарегистрированный объект** FUN_08073f50: u32 len (<100), метка-имя класса (len байт с \0), объект. Классы: cProvince, cRoad,
  cRoadUnitItem, cCross, cTown, cRealmUnit, cUnitCMDLast/cUCMD* (9 байт, база 0x8129fe0), cMsg/cLetterMsg/cNewLetterMsg.
- **cProvince** 0x81ebaa0: путь .map (u8 len + строка), работы (u8 n × cJob 0x80b86c0, 15 байт), u8, 42×u32, 0x3a байт в глобальный
  массив, 11 × cManList (люди игроков), постройки (u8 n × постройка), 7×u32, u8 n × cEnterPosition 0x81c6230 (u32 x, u32 y, u8, cManList), 14 полей.
- **cManList** 0x8147540: u32 n × (человек + u32 m × человек) — отряды с лидером; u32 k × человек — одиночки.
- **Человек** 0x81bece0: u8 каста (0..41, таблица фабрик 0x84c9ee0; 9, 11, 12 нет), база cMan 0x8094730 — 196 байт + u16 n (≤2) ×
  магический предмет (0x820dbb0, 4 байта) + по флагу 4 сетки W×H×u16 (0x81903c0) ❓локальная карта; добавка подкласса: cWorker +u16,
  жрецы +u8, cFormationLeader +u8, герои/Comm1 +2×u8, cMitemObj u32 + u8 [+ предмет].
- **Постройка** 0x81afef0: u8 тип (0..57, прототипы cBldReg_* по таблице 0x84c9de0), база cBuilding 0x81b5110 — 184 байта + u32 N × u16
  (люди внутри ❓); добавка: cProdBuilding +4, шахты +8, Armourer +16, школы/казармы +12, Bossbld +13, Jaguarlair/Lamal +16, пирамиды +361.
- **cRoad** 0x8129240: cCollection<cRoadUnitItem> (12 байт), cAsRay<tPoint> (u32 n, u32, n×8), 5×u32.
  **cCross/cTown** 0x8128590: id отрядов (u32 n, u32, n×u32), cAsRay<long>, u32 провинция ❓, 2×u32.
  **cRealmUnit** 0x812ac60: команды (cCollection<cUnitCMD> + u32), 28 байт, u32, u32 провинция+1, cManList, 75 байт полей.

**Учёт байтов** (тест `tests/initdat.test.ts` печатает по каждому файлу): по 9 `init.dat` вместе — известный смысл 9,9 %,
структурно разобрано без смысла (unknownN) 88,0 %, непрозрачно 2,1 % (только cSpellStat 0xbb0 — по 2992 байта в каждом файле;
у `campaign/init.dat` 12,5 / 86,9 / 0,5 %). То есть структурно разобрано 97,9 % байт.

**Не проверено на данных** (в образцах не встречается, разобрано только 📖 по коду): сообщения панели (списки пусты везде),
cCross без cTown, cRealmUnit/cUnitCMD (по 1 шт. только в части `.tsg`; в init.dat отрядов нет), касты Stonewarrior, Agyus, Lovas, Musketas, Cortes,
MainKnight, MainMusketeer, ChPriest, Dog, Governor (1), постройки RoadStone_*, Tent, Armourer мало (6). Хвосты игроков (cPlayerAI) есть в `campaign/init.dat` (7 из 11) и в `.tsg`, в сценариях — нет.
❓ Смысл большинства полей (unknownN); внутренняя раскладка cSpellStat.

<!-- ЭКРАН: раздел куска D (уровень 4) -->

## Экран: палитры, RGB565, текст (уровень 4, опорные картинки)

Как ресурс попадает на экран — проверено сверкой с кадрами эталона пиксель в пиксель ([`refs.md`](refs.md), `tests/refs.test.ts`).

- **16 бит RGB565** 📖✅: блиттеры `LFB16` и `cVVC::SetPalette` (libmvos 0x877c0) переводят палитру отбрасыванием младших бит:
  `r>>3 <<11 | g>>2 <<5 | b>>3` (без округления). Кадры эталона (PNG RGB888) расширяют обратно как `⌊v·255/31⌋` / `⌊v·255/63⌋`
  (не `(v<<3)|(v>>2)`). Код — [`loaders/src/screen.ts`](loaders/src/screen.ts) (`toScreen565`).
- **Палитра спрайта при рисовании** 📖 (`PutAnimBitmap_I__9cGD_LFB16…` libmvos 0x68820): берётся палитра из аргумента
  (`cPaletteFull*`); если 0 — палитра самого cAnimBitmap (+0x20: SPN/SPR3 — своя); если и её нет — глобальная таблица
  `Palette16`. `Palette16` при старте — серая шкала (статический конструктор 0x7ec20: индекс i → RGB(i,i,i)), а
  `cScreen::SetPalette` → `cVVC::SetPalette` переписывает её палитрой экрана.
- **Палитра экрана** 📖: theocracy.real везде ставит одну и ту же — `cScreen::SetPalette(0x85c0c80)`, а 0x85c0c80 —
  `cData_Palette("data/8/pointer.raw")` (0x81462b2). То есть `8/pointer.raw` — по сути файл палитры (сама картинка 18×18 белая).
- **Откуда палитра у `SPR\0`/`SPR1`/`SPR2`** (своей нет):
  - если вызывающий код не передаёт палитру — **палитра экрана `8/pointer.raw`** ✅: птицы `data/8/bird1.sp1`, `bird2.sp1` (SPR1;
    грузятся в 0x81768f0, рисуются с палитрой 0 в 0x8175010) на кадре провинции совпали 76 из 76 пикселей именно с ней
    (с палитрой `menu/menubg.raw` — 0 из 76);
  - заклинания — **одноимённый `.raw` как палитра** 📖: `spell/nature1.sp0` грузится вместе с `cData_Palette("data/spell/nature1.raw")`
    (0x81597a9, так же `lans`, `sun5`, `nature2…6`); кадра с заклинанием в эталоне нет.
  - Просмотрщик по умолчанию показывает беспалитровые спрайты с палитрой экрана; можно выбрать любую.
- **Цветовой ключ картинок mhwanh** ✅: у части картинок (`panel/f1.raw`, `d1.raw`, `d2.raw`, `dd2.raw`) индекс 0 прозрачный
  (в палитре там ярко-зелёный или пурпурный); у фонов (`menubg.raw`, `fopanel3.raw`, кнопок) прозрачных нет. Формат этого
  не хранит — решает код, который рисует ❓ (какой вызов — с маской, не разбиралось).
- **Текст шрифтом `.mft`** ✅: глифы ставятся вплотную, шаг = ширина глифа (пустой левый столбец — часть глифа), индекс 0 —
  прозрачный, цвета — палитра шрифта; [`loaders/src/text.ts`](loaders/src/text.ts). Пункты меню: `menu.cfg` «имя x y» →
  строка `menu_text_<имя>` из `english.sdb` шрифтом `menu.mft` в (x+4, y−1); нижняя строка глифов (22-я) обрезана рамкой кнопки.
  Ширина пробела ❓ (глифа 32 нет; просмотрщик ставит 6).
- **Чего нет в ресурсе** ✅ (видно на кадрах): люди и их тени закрывают край построек (тени у людей — тёмные пиксели самого спрайта ✅ `slave_stand.spn`); суша карты Realm
  (`campaign/realm/terkep.raw`) перекрашивается цветом владельца по маске провинций `campaign/realm/realm.raw` (индекс 209 — не суша).

