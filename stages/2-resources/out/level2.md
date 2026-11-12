# Уровень 2: сверка загрузчиков TS с родным кодом оригинала

Итог: **983 сверки (+ живой прогон), все совпали побайтно**; по каждому формату — минимум 3 файла, кроме форматов,
у которых в игре меньше файлов (ini — 2, menu.cfg — 1, rd.txt — 1, списки обучения Prophecy — 2: сверены все).
Машинный итог — [`level2.json`](level2.json) (по каждому файлу: путь, родная функция, байт сверено, примечание).
Вход этапа 1 (`code-map.md`) черновой — родные функции найдены по бинарникам сами, расхождения с черновиком — ниже.

## Как получен родной результат

**Харнесс** ([`src/harness/h.c`](../src/harness/h.c)) — разделяемая библиотека, собирается gcc-2.95 внутри chroot эталона
и подгружается в сам `theocracy.real` через `LD_PRELOAD`. Она подменяет `main` (у игры это неопределённый символ из
`libmvos.so`): глобальные конструкторы игры и движка уже отработали (файловая система `cFile`, таблицы), а видео,
звук и меню не запускаются. Дальше харнесс вызывает **родные функции**: экспорт `libmvos` — по манглированным
именам, функции `theocracy.real` (символов нет) — по абсолютным адресам. Каждое задание — в своём `fork`
(падение одного не мешает другим), результат — дамп полей объекта/буферов. Так в одном процессе доступны и
`libmvos`, и код игры, без gdb и без видео — запасной путь «из памяти игры» понадобился только для двух вещей:

- **трасса** — та же библиотека оборачивает `sscanf`, `strtok`, `__strtol_internal`, `cTextFile::OpenR/ReadLine`,
  `cFile::OpenR/Read`, `Fatal` и пишет, что родной код прочитал и разобрал (путь «харнесс+трасса»: объект-заглушка
  или глобальный конструктор, результат — значения, извлечённые родным разбором);
- **живая игра** — обычный прогон эталона `stages/0-oracle/out/run menu prophecy province march work grow realm`
  с библиотекой в `LD_PRELOAD` после `dspshim.so` (`--env LD_PRELOAD=/usr/local/lib/dspshim.so:/tmp/level2/h.so`):
  своя `main` отдаёт управление настоящей, трасса пишется в файл (списки обучения, полная загрузка `init.dat`).

Мелочи, без которых не работало: `open("/dev/dsp")` в харнессе → `/dev/null` (глобальный конструктор звука ждёт на FIFO
эталона); `cData_*::Load` нельзя звать напрямую («object is not locked») — зовём, как игра, `cMemBlock_::Lock` → `_Validate` → `Load`;
вызов по константному адресу gcc `-fPIC` делает относительным — адреса берутся из переменных.

## Пересоздать

```
stages/2-resources/src/level2/make          # харнесс + живой прогон (~1 мин), под блокировкой этапа 0
stages/2-resources/src/level2/make --no-live # только харнесс (~5 с)
cd stages/2-resources/out/loaders && npm run level2 [-- --all] [-- --write]   # сверка; --write — level2.json и таблица ниже
```

Задания харнесса строит сам TS (`npm run level2 -- --jobs`): все файлы Prophecy по формату + редкие подвиды из `data/`.
Дампы — `~/workspace/theocracy/work/2-resources/level2/{dump,live}` (в git не кладём), манифест (пути + sha256) —
[`manifest-level2.sha256`](manifest-level2.sha256). Внутри chroot свои файлы — только в `/tmp/level2` на время прогона (удаляется).
Тест `tests/level2.test.ts` входит в `npm test`: нет дампов — падает с указанием, как их сделать.

## По форматам

<!-- level2:table -->
| формат | путь | родная функция | файлов | совпало побайтно | байт сверено |
|---|---|---|---|---|---|
| text | харнесс | cTextFile::Read / ReadLine (libmvos 0x54eb0 / 0x55070) | 186 | 186 | 119309 |
| dsc-forms (контейнер) | харнесс | cTextFile::Read / ReadLine (libmvos 0x54eb0 / 0x55070) | 8 | 8 | 40520 |
| numtable (контейнер) | харнесс | cTextFile::Read / ReadLine (libmvos 0x54eb0 / 0x55070) | 55 | 55 | 8178 |
| mhwanh | харнесс | cData_Bitmap::Load (libmvos 0x4d070) через Lock→_Validate | 244 | 244 | 4251774 |
| sprite | харнесс | cData_AnimBitmap::Load (libmvos 0x4e280) через Lock→_Validate | 167 | 167 | 11561103 |
| mft | харнесс | cData_Font::Load (libmvos 0x57640) через Lock→_Validate | 9 | 9 | 293261 |
| wav | харнесс | cData_Sample::Load → sWave::MakeSample (libmvos 0x506d0, 0x905a0) через Lock→_Validate | 31 | 31 | 3257614 |
| sdb | харнесс | cLocaleDataBase::Load / Read (libmvos 0x5f720 / 0x5f8b0) | 6 | 6 | 736807 |
| ini | харнесс | cEnvSystem::ProcIniFile (libmvos 0x52dd0) → дерево cEnvClass/cEnvVar | 2 | 2 | 23059 |
| idx | харнесс | theocracy.real 0x814ba70 (ReadLine + sscanf «%d», «%d %d %d») | 169 | 169 | 48552 |
| tdanim | харнесс | theocracy.real 0x80788d0 (tablejo2..5, sscanf «%d [ %d - %d ]») | 4 | 4 | 2104 |
| dsc-tribe | харнесс+трасса | theocracy.real 0x8050610 (ReadLine + sscanf «-%d»; объект — заглушка) | 7 | 7 | 756 |
| menucfg | харнесс | theocracy.real 0x812e750 (поиск кнопки: strtok + strtol) | 1 | 1 | 135 |
| rolldemo | харнесс+трасса | theocracy.real cRDFrameCounter 0x8063600 (глобальный конструктор до main, разбор у 0x80637a8; strtok + strtol) | 1 | 1 | 288 |
| mapanim | харнесс | theocracy.real 0x814e3d0 → cMapAnim 0x814d2d0 (cFile::Read) | 37 | 37 | 33698 |
| map | харнесс | theocracy.real cMap::SetupMap 0x8077ad0 (сетка клеток) | 44 | 44 | 9425610 |
| savestate | харнесс+трасса + живая игра (трасса) | theocracy.real LoadGame 0x81a07f0 (заголовок 0x48 байт, «theosg42»); theocracy.real LoadGame 0x81a07f0 → загрузка мира | 10 | 10 | 720 |
| pathlist | живая игра (трасса) | cTextFile::OpenR/ReadLine в живой игре (кто читает — ❓, вызывается из обучения Prophecy) | 2 | 2 | 1542 |
<!-- /level2:table -->

Что сверяется (родное ↔ TS), всё побайтно:

| формат | что сравнивается |
|---|---|
| text (RSA4096) | буфер `cTextFile::Read` ↔ `TextFile.data`; `CountLines` и строки `ReadLine` ↔ `gameLines()` — у всех 186 зашифрованных файлов Prophecy (`.txt .idx .dsc .cfg`) |
| numtable, dsc-forms (контейнер) | в Prophecy не открываются, родной разбор без объекта миссии/формаций не вызвать → сверен только контейнер RSA4096 (55 `.man`, 8 `.dsc` форм); `hero.cfg`/`mitem.cfg` (открытый текст) через `cTextFile` родной код не читает — `Fatal «Unknown textfile format!»` ✅ |
| mhwanh | ширина, высота, размер буфера (= w·h, т. е. строки без дополнения), пиксели, число цветов и палитра `cData_Palette` |
| sprite | eBMType, число кадров, смещения кадров (+0x3c), прямоугольники (+0x40), размер буфера (= `nativeDataSize`), заполненная часть буфера (= `data`), все палитры (SPN — массив +0x58/+0x48, SPR3 — `+0x58[0]`). Подвиды: SPN 58 (Prophecy), SPR\0 98 (все), SPR1 2, SPR2 1, SPR3 8 (все в игре) |
| mft | 256 кадров: смещения и {0,0,w,h} глифов, пиксели глифов в буфере, размер буфера, все палитры (v1 — 1, v2 — `+0x4c`) |
| wav | формат (1 — 8 бит, 4 — 16 бит), стерео, частота, число отсчётов, байты отсчётов `cSample` |
| sdb | буфер `this+0x98` («ключ\0текст\0», хвостовые пробелы → \0) ↔ `sdbNativeBuffer()`; длина — по `malloc` в `Read` |
| ini | дерево `cEnvClass`/`cEnvVar` после `ProcIniFile`: группы, переменные, значения после `strtok(",")` |
| idx | три массива `int[count+1]` объекта (+0xc/+0x10/+0x14) ↔ `idxNativeArrays()` |
| tdanim | глобальная карта id → строка (0x85a0760, 2000 байт) и строки `u16[4]` (id из tablejo2..5) |
| dsc-tribe | 27 значений `sscanf("-%d")` по порядку ↔ `values` (объект племени — заглушка: номер в `this[1]`, массив по `this+0x2c`) |
| menucfg | `x y` каждой кнопки, которые возвращает родной поиск по имени (0x812e750) ↔ `buttons` |
| rolldemo | по каждой строке: ключи `strtok` (`start,end,x,y,width,height`) и числа `strtol` ↔ `captions`; текст подписи в кавычках собирается без вызовов libc — **не сверен** |
| mapanim | список `cMapAnim` (путь, x, y, u8, режим, пауза) после родного исключения по таблице 0x84c9480 ↔ `entries` |
| map | W, H и массив клеток `cMap+0x40040` (15 байт на клетку) ↔ `mapEngineCells()` |
| savestate | первое чтение `LoadGame` (0x48 байт: title[64] + «theosg42») и прохождение проверки заголовка; дальше в харнессе загрузка мира падает (мира нет) — это ожидаемо. В живой игре: `LoadGame` читает `campaign/init.dat` **целиком** (550 831 байт, «Loading OK»). Поток состояния разбирает кусок E |
| pathlist | строки, которые игра прочитала из `tutorial1/2.txt` в живом прогоне (`OpenR` + `ReadLine`) ↔ `paths` |
| ico, green | не применимо: Linux-версия эти файлы не открывает (нет строк «.ico»/«Green» в коде, нет открытий в strace Prophecy) — проверены уровнем 1 |

## Находки (расхождения, исправлено в TS)

1. **Игра не читает последнюю строку файла без `\n`** ✅. `cTextFile::CountLines` (0x55110) читает до `IsEnd`, а тот
   становится истиной только после неудачного чтения; неудачный `ReadChar` оставляет прежний символ. Отсюда: файл
   кончается `\n` → строк на одну больше (последняя — пустая), не кончается → последняя строка не считается.
   Почти все форматы (tdanim, dsc, menu.cfg, rd.txt, списки обучения) читаются «CountLines + ReadLine».
   У `data/locale/help/english/tutorial1.txt` так теряется последняя страница `help17.txt` — подтверждено живой игрой.
   Исправлено: `gameLines()` в `rsa4096.ts`; `readPathList` отдаёт `paths` (что читает игра) и `unread`; тест обновлён (17 + 1).
   Пустой файл (`scenario/scn8/mancfg/misi000.man`) — 0 строк.
2. **Открытый текст через `cTextFile` — `Fatal`** ✅, а не «читается как есть» (так было написано в `rsa4096.ts`/`formats.md`). Исправлен комментарий.
3. Остальное совпало с первого раза: модели `idxNativeArrays`, `sdbNativeBuffer`, `mapEngineCells`, разбор ini как
   `ProcIniFile`, `nativeDataSize` спрайтов, раскладка `.anim` и `.mft` (палитра после Σw·h глифов).

## Сверка с черновиком code-map (этап 1, не принят)

| что | code-map | здесь (подтверждено харнессом) |
|---|---|---|
| `.idx`, `.anim`, `.dsc` (tribe), tdanim, selap, rd.txt, mvos.cfg | FUN_0814ba70, FUN_0814e3d0, FUN_08050610, FUN_080788d0, FUN_080b3e70, cRDFrameCounter 0x8063600, FUN_00094640 | те же функции (в `formats.md` раньше были адреса внутри них: 0x805062b, 0x8078938, 0x80b3ee4, 0x80637a8, ~0x94660) |
| `menu/menu.cfg` | FUN_0812e980 (меню) | разбор — 0x812e750 (поиск кнопки по имени, strtok/strtol), его зовёт код меню у 0x812ee44 |
| `.map` | cProvince::vslot1 0x81c81d0 (чтение) | сетка клеток — cMap::SetupMap 0x8077ad0 (в code-map нет); объекты — cProvince::LoadFull 0x81d6a90 |
| `init.dat` | cRealmShell::ProcessCommand / FUN_0817ad60 (путь) | читает LoadGame 0x81a07f0 (тот же, что `.tsg`) — живая игра читает файл целиком |
| `tutorial%d.txt` | FUN_08145710, «Prophecy: нет» | в Prophecy **читается** (живой прогон: обе части, `OpenR` + `ReadLine`); кто зовёт `ReadLine` — ❓ |
| `.man` | cMission_Scroll::vslot5, «Prophecy: да» | в сценарии Prophecy этапа 0 не открывается; сверен только контейнер |
| `hero.cfg`, `mitem.cfg` | FUN_081fb5b0 через cTextFile | через `cTextFile::OpenR` открытый текст даёт `Fatal` ✅ — значит, читаются иначе или никогда ❓ |
| `.raw` | + cData_Palette::Load 0x4d810 | палитра картинки — из `cData_Bitmap::Load` (0x4d070) в `cPalette` (+0x48); `cData_Palette::Load` харнессом не проверялся |

## Не сделано

- Текст подписей rd.txt (собирается в объект кадра 0x8064570 без вызовов libc) — сверены только ключи и числа.
- Распакованные пиксели C1 спрайтов (вывод блиттера) — сверен буфер кадров как в памяти, не результат рисования.
- `.map`: объекты и цепочки (`cProvince::LoadFull`) — сверена сетка клеток; dsc-tribe — значения, а не их места в объекте племени.
