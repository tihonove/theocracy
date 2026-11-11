# Форматы ресурсов

По каждому формату: раскладка байтов, загрузчик на TS (`loaders/src/formats/…`), родная функция-загрузчик оригинала,
какие уровни проверки пройдены. Пометки: ✅ подтверждено в эталоне / 📖 только по коду / ❓ предположение.
Вход этапа 1 (`code-map.md`) — **черновой**: родные функции найдены самостоятельно по бинарникам, сверить с code-map.

Сводка по файлам — `resources-report.md`; опись типов — `inventory.md`.

<!-- ГРАФИКА: разделы реализатора A1 ниже этой строки -->

## Графика: общее

- Уровень 1 по всем файлам графических форматов в `data/` — `npm run level1:gfx` (2473 файла, все ok);
  по файлам Prophecy — `npm run level1` (311 файлов: `.raw` 244, `.spn` 58, `.sp0` 6, `.sp1` 2, `.anim` 1 — все ok).
- Для глаз: `loaders/src/render.ts` — `indexedToRgba`, `mhwanhToRgba`, `frameToRgba`, `spriteSheet` (чистые функции, RGBA);
  `npm run dump-png -- <пути> [--pal data/…raw] [--scale N]` пишет PNG в `work/2-resources/tmp/png`.
- Все родные функции — `libmvos.so.0.9` (i386, gcc 2.95), найдены по экспортам `nm -D` и дизассемблированы `objdump`;
  `.anim` — `theocracy.real` (без символов). Черновой вход: сверить с `code-map.md` этапа 1.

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
**Уровень 2 — сравнивать:** пиксели (первые w байт каждой строки битмапа cData_Bitmap или буфер cAnimBitmap) с `pixels`;
палитру `cData_Palette` (N×3) с `palette`; w/h.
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
{0,0,w,h} вместо {−hx,−hy,w,h}. Своей палитры нет (❓ для `spell/*.sp0` рядом лежат одноимённые `.raw` — вероятно, палитры).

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

**Уровень 2 — сравнивать:** `bmType` ↔ +0x34; `frames.length` ↔ +0x38; `frames[i].offset` ↔ +0x3c[i];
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

**Уровень 2:** символов нет, вызывать неудобно → запасной путь: снять список объектов из памяти (gdb после загрузки карты)
и сравнить path/x/y/u8/режим/паузу. Пути из списка исключений игры (0x84c9480: `mos1`, `mos2`, …) после чтения удаляются — это поведение, не формат.

## `.ico` и `Green` (не нужны Prophecy)

- `theocracy.ico` — значок окна Windows (ICONDIR + BMP 32×32, 24 бит, маска AND). Загрузчик [`ico.ts`](loaders/src/formats/ico.ts)
  для полноты; Linux-версия файл не открывает ❓ (строки «.ico» в бинарниках нет). Родной функции нет.
- `anim/Green`, `8/anim/Green` — 5 байт ASCII «Green»; игра не открывает ❓. Загрузчик [`green.ts`](loaders/src/formats/green.ts) — текст.

<!-- ОСТАЛЬНОЕ: разделы реализатора A2 ниже этой строки -->

## Тексты MVOS: контейнер RSA4096 (`.txt` `.idx` `.dsc` `.man` `.drn`, часть `.cfg`)

Загрузчик: [`rsa4096.ts`](loaders/src/formats/rsa4096.ts) (`readTextFile` / `readRsa4096`), уровень 1: все 4 400+ файлов `data/` ✅ (`npm run level1:other`).
Это не RSA, а XOR двумя ключами по позиции (📖 по коду libmvos, проверено расшифровкой всех файлов):

```
0x00  "RSA4096"   7 байт
0x07  тело        plain[i] = cipher[i] ^ "theocracy sux"[i % 13] ^ "mutant technology"[i % 17]   (i — от начала тела)
```
Без сигнатуры файл читается как есть (`hero.cfg`, `mitem.cfg`, `mvos.cfg`). Строки — как `cTextFile::ReadLine`: до `\n`, все `\r` выбрасываются.

Родной код (`libmvos.so.0.9`): `cTextFile::OpenR(bool)` `OpenR__9cTextFileb` 0x54f70 (сигнатура `cTextFile::ID` 0x9e274, ключи
`Encode1` 0x9e27c, `Encode2` 0x9e28a); `cTextFile::Read(void*, ulong)` `Read__9cTextFilePvUl` 0x54eb0 (весь файл, XOR);
`ReadChar__9cTextFileRc` 0x54d90; `ReadLine__9cTextFilePci` 0x55070; `SeekB__9cTextFilel` 0x54e40.
**Уровень 2:** `TextFile.data` == буфер после `cTextFile::Read` (длина — его результат).
❓ У части файлов `help/texts/french`, `mission/text/{french,magyar}` тело после расшифровки снова начинается с «RSA4096»
(двойное шифрование, флаг `nested`) — игра расшифровывает один раз; в Prophecy такие файлы не открываются.

Разбор содержимого (каждая строка должна подойти под грамматику, иначе `FormatError`):

| файлы | формат реестра | загрузчик | структура | родной код (theocracy.real, 📖) |
|---|---|---|---|---|
| `mananim/*.idx` (Prophecy 169) | `idx` | [`idx.ts`](loaders/src/formats/idx.ts) | строки «кадр событие [звук]» до строки «-1 …»; хвост — пустые строки | 0x814ba70: ReadLine(100)+sscanf `%d` до −1, затем `%d %d %d` → три `int[count+1]` (объект +0xc/+0x10/+0x14, `[0]=count`); нет −1 → Fatal «Nincs -1». Ур. 2: `idxNativeArrays()` |
| `tdanim/tablejoN.txt` (4) | `tdanim` | [`tdanim.ts`](loaders/src/formats/tdanim.ts) | «id [ from - to ]» | у 0x8078938: CountLines, ReadLine(250), sscanf `%d [ %d - %d ]` |
| `descr/tribe/tribeN.dsc` (7) | `dsc-tribe` | [`dsc.ts`](loaders/src/formats/dsc.ts) | `#` — комментарии, 27 значений «-N» по порядку (`TRIBE_FIELDS`, имена по венгерским комментариям ❓) | у 0x805062b: sprintf `data/descr/tribe/tribe%d.dsc`, sscanf `-%d` |
| `descr/forms/tribeN.dsc` | `dsc-forms` | `dsc.ts` | «>N», 11 строк × 11 символов (O/0–9), «<» | не разбирался (не Prophecy) |
| `selap.txt`, `mvos.cfg` | `ini` | [`ini.ts`](loaders/src/formats/ini.ts) | `[группа]`, `имя=значение` (значение как есть, с хвостовыми пробелами) | `cEnvSystem::ProcIniFile` `ProcIniFile__10cEnvSystemPCcUl` libmvos 0x52dd0 (+ `cProcIniFile::ReadGroupName` 0x96c10, `AddVariable` 0x96af0); selap — theocracy.real 0x80b3ee4 (`cTextFile::Read` → ProcIniFile); mvos.cfg — libmvos ~0x94660 (`cFile`, затем `/etc/mvos.cfg`). Ур. 2: дерево `EnvSystem` |
| `menu/menu.cfg` | `menucfg` | [`menucfg.ts`](loaders/src/formats/menucfg.ts) | «имя x y» | 0x812e750 (из 0x812ee44): strtok `" "`, strtol |
| `rd/rd.txt` | `rolldemo` | [`rolldemo.ts`](loaders/src/formats/rolldemo.ts) | `start= end= x= y= width= height= "текст"` (`\n` — перевод строки) | у 0x80637a8: strtok `"="`; выделение текста в кавычках ❓ |
| `locale/help/<яз>/tutorialN.txt` (2) | `pathlist` | [`textdoc.ts`](loaders/src/formats/textdoc.ts) | пути `data/…` по строке | формат `%s/tutorial%d.txt` (0x8340878) |
| остальные `.txt`, `.drn`, `help/config/*.cfg` (в Prophecy — `mission/text/english/misi000s.txt`) | `text` | `textdoc.ts` | строки | путь к тексту миссии — из `.sdb` (флаг «имя файла»); функция ❓ |
| `.man`, `hero.cfg`, `mitem.cfg` | `numtable` | [`numtable.ts`](loaders/src/formats/numtable.ts) | строки целых чисел; смысл столбцов ❓ | не разбирался (не Prophecy; `hero.cfg`/`mitem.cfg` в коде не упоминаются ❓) |

## `.sdb` — база строк локализации

Загрузчик [`sdb.ts`](loaders/src/formats/sdb.ts); уровень 1: 6 из 6 (`data/locale`), в Prophecy — `english.sdb` ✅.

```
0x00 u32 count
×count: u8 keyLen, key[keyLen] ^ 0x2A, u8 flags (бит 0 — «значение — имя файла»), u32 textLen, text[textLen] ^ 0x2A
конец файла ровно после последней записи
```
Родной: `cLocaleDataBase::Load(const char*, bool)` `Load__15cLocaleDataBasePCcb` libmvos 0x5f720 → `cLocaleDataBase::Read(PTR)`
`Read__15cLocaleDataBaseG3PTR` 0x5f8b0; `cLocaleEntry::IsFileName` = `flags & 1` (0x5fb20). Путь — theocracy.real `data/locale/%s.sdb`.
**Уровень 2:** буфер `this+0x98` («ключ\0текст\0»…, хвостовые пробелы/табы текста → \0) == `sdbNativeBuffer()`;
у `cLocaleEntry` с тем же ключом — указатель на текст (+0x10) и flags (+0x14). ❓ кодовая страница; запись `law_id` похожа на серийный ключ.

## `.wav` — RIFF WAVE PCM

Загрузчик [`wav.ts`](loaders/src/formats/wav.ts); уровень 1: 140 из 140, Prophecy 31 ✅. Чанки `fmt ` (16 байт, PCM 8/16 бит, 1–2 канала,
8000–44100 Гц), `data`, `LIST` (`INFO`: ICRD/IENG/ISFT; `adtl`: labl/ltxt), `cue `; байт выравнивания нечётного чанка — 0. Размер RIFF сходится с длиной.
Родной: `cData_Sample::Load()` `Load__12cData_Sample` libmvos 0x506d0 → `sWave::Filter()` `Filter__5sWave` 0x90540
(жёстко: «WAVE» @8, «fmt » @12, «data» @36 — флаг `engineLayout`, у всех файлов игры выполнен) → `sWave::MakeSample(cSample&)` 0x905a0.
LIST/cue движок не читает. **Уровень 2:** данные и формат `cSample` == `samples` / `fmt`.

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
**Уровень 2:** массив `cMap+0x40040` == `mapEngineCells()`; объекты/цепочки провинции — с `objects`/`chains`.
❓ Смысл `unknown3/8/9` клетки, блока extra, `param` объекта, типов объектов.

## `init.dat` — начальное состояние кампании (формат сохранения)

Загрузчик [`initdat.ts`](loaders/src/formats/initdat.ts) (`savestate`); уровень 1: 9 из 9, Prophecy — `campaign/init.dat`.
Это сохранение того же формата, что `save/saveNN.tsg` (✅ сравнение с сохранением эталона): `title[64]` (у init.dat — мусор
памяти), «theosg42», далее поток состояния мира. Родной: загрузка 0x81a07f0 («LoadGame(): header check failed»), запись 0x81a0a10,
команда консоли `save` в режиме редактора пишет `%s/init.dat` (0x81f3886).
**Не разобрано:** поток состояния (`stateStream`, ~550 КБ) — это сериализация всех объектов мира (Realm::Load: Other Data, Provinces,
Units, Roads, Crosses, Missons, Spain Units), т. е. формат сохранений — отдельная задача. Уровень 1 здесь — только заголовок и границы.
