# Theocracy: исследование и порт

Цель: порт RTS **Theocracy** (Philos Laboratories / UBI Soft, 2000) в веб на TypeScript.
Декомпилят Linux-версии служит спецификацией, а оригинал, запущенный в контейнере, — эталоном для сверки.
Файлы игры коммерческие: в репозиторий порта не кладутся, порт будет грузить их снаружи.

Состояние на 11.11.2026: оригинал запускается и играется на этом ноутбуке (X13s, arm64) со звуком и музыкой с CD,
данные распакованы, бинарники изучены поверхностно. Декомпиляция ещё не начиналась.

## Что где лежит

| Путь | Что это |
|---|---|
| `~/Downloads/Теократия/` | исходный торрент: `THEOCRACY_DISC2.mdf/.mds` (только **CD2**), и вырезанный из него `THEOCRACY_DISC2.iso` |
| `disc2/` | содержимое CD2 (дорожка данных ISO 9660), 873 файла |
| `install/` | **данные игры**, распакованные из `disc2/setup.EXE`: 7204 файла, 192 МБ (`data/`, `mvos.cfg`, Windows-exe) |
| `wise_raw/` | промежуточные потоки инсталлятора (можно удалить, всё нужное — в `install/`) |
| `re/` | `ghidra/` (вход этапа 1); скрипты распаковки переехали в `stages/0-oracle/src/` |
| `oracle/` | `rootfs/` (не в git) — окружение эталона; скрипты и описание переехали в `stages/0-oracle/` (`out/README.md`, `src/env/README-podman.md`) |
| `oracle/saves/` | **ваши сохранения** (`save%02d.tsg`, `as_save.tsg`) — заодно готовые тестовые сценарии для порта |
| `raw/` | сырые данные с диска для переноса (не в git): `images/` (.mdf/.mds/.iso), `installers/`, `installed/`, `audio/` (CD-дорожки 2–8 в WAV), `video/` (29 роликов). Описание — `raw/README.md` |

Вся рабочая папка (кроме прогонов и `wise_raw/`) лежит архивом на машине `dev`: `~/theocracy-binaries.tar.zst` (1.9 ГБ, проверен).
Распаковка там: `zstd -dc … | tar -xf -` или встроенным Python 3.14 (`compression.zstd` + `tarfile`).
На другой машине `run.sh`/`play.sh` надо запускать с `THEO_IMAGES=<папка с .mdf/.iso>` (по умолчанию `~/Downloads/Теократия`).

### Что в git, а что переносится руками
В git (`github.com/tihonove/theocracy`, публичный) — только наше: документация, скрипты, подменная библиотека
(`oracle/shim/`) и наши файлы окружения (`oracle/overlay/` — копия того, что мы добавили в `oracle/rootfs`).
**Не в git** (см. `.gitignore`) и переносятся отдельно: образы из `~/Downloads/Теократия/`, `disc2/`, `install/`,
`oracle/rootfs/`, `oracle/debs/`, `oracle/saves/`, прогоны `oracle/runs/`. Всё это пересоздаётся:
- `re/mdf2iso.py` — `.mdf` → ISO; `re/iso_extract.py` — ISO → `disc2/` (pycdlib, без монтирования);
- `re/unwise_named.py disc2/setup.EXE install` — данные игры;
- `oracle/mds2tracks.py` — таблица CD-дорожек для `oracle/overlay/etc/cdtracks.txt`;
- `oracle/rootfs` — по описанию в `oracle/README.md` (woody + пакеты из archive.debian.org + `/lib` из etch + `overlay/` + бинарники из `disc2/linux`).

## Как поиграть в браузере

**https://theocracy.tihonove.dev/** — порт в вебе, режим Prophecy (неофициальный; сайт обновляется сам по push в `main`).
Файлов игры на сайте нет: нужна своя копия — **папка установленной игры** (та, где лежит `data/`) или **zip-архив** с ней.
Страница сверяет файлы с манифестом (sha256) и хранит их только в браузере (IndexedDB) — на сервер они не уходят; при
следующем заходе играть можно сразу. Музыка (дорожки CD 2–8) — по желанию, блоком «Музыка» под игрой.
Как это выкладывается, как проверить и откатить — `stages/106-release-prep/out/cloudflare.md` (прежний адрес на GitHub Pages —
`stages/58-pages/out/how-to-run.md`).

## Как поиграть (оригинал, под эмуляцией)

```bash
~/workspace/theocracy/oracle/play.sh            # на весь экран, 800x600 по центру, со звуком
WINDOW=1 ~/workspace/theocracy/oracle/play.sh   # в окне
SPEED=1 …/play.sh                               # «родной» такт 30 Гц (по умолчанию 0.4, см. ниже)
MOVIES=1 …/play.sh                              # с роликами (под эмуляцией очень медленно)
```
Меню появляется примерно через 40 секунд. Мышь сама запирается в окне игры, иначе она уезжает в чёрные поля и прокрутка карты краем экрана не работает. Ctrl+Shift отпускает её и запирает снова.
Выход — Exit в меню, всё остальное гасится само.

Без экрана, для эталона: `oracle/run.sh /usr/local/bin/oracle-shot <ждать> <N> <интервал>` → `xwd` → `oracle/xwd2png.py` (рецепт в `oracle/README.md`).

## Что мы знаем об игре

### Диск
- В раздаче только CD2: на нём установщики, Linux-порт, ролики `movie/*.mpg`, `Addon/data`.
- Образ `.mdf` «сырой» (сектора по 2352 байта): дорожка 1 — данные Mode 1 (226 817 секторов), дорожки **2–8 — музыка игры** (CD-DA, около 22 минут, 44100 Гц, стерео, s16le little-endian). Таблица дорожек из `.mds`: `oracle/mds2tracks.py` → `oracle/rootfs/etc/cdtracks.txt`.
- Игра управляет музыкой через ioctl привода: `CDROMREADTOCHDR`, `CDROMPLAYTRKIND`, `CDROMSUBCHNL` (опрашивает постоянно, чтобы зациклить или переключить дорожку), `CDROMSTOP`. В главном меню играет дорожка 3.
- `setup.EXE` и `setur.EXE` одинаковые, отличаются только русской строкой в свойствах файла. **Русской локализации на диске нет**: есть english, french, german, italian, spanish и magyar (`data/locale/*.sdb`).

### Инсталлятор
- `setup.EXE` — **Wise Installation System**: заглушка на 14 КБ и архив на 85 МБ с 0x3a00.
- Файлы лежат потоками raw deflate с CRC32. Сценарий установки — второй поток. Перед каждым путём `%MAINDIR%\…` стоит запись: `00 | flags u16 | start u32 | end u32 | dostime u32 | size u32 | 20 байт | crc32 u32 | путь\0`. Смещения отсчитываются от базы 229192 в архиве.
- Распаковщик: `re/unwise_named.py`. Около 100 строк, просится в порт: распаковка `setup.EXE` прямо в браузере.
- Linux-установщик `linux/inst.linux` берёт данные из `tdat.pck` с **CD1**: gzip-поток с сигнатурой `PHLS`. Нам он не нужен.

### Бинарники Linux-порта (главный источник кода)
- `linux/theocracy.real`: i386, egcs-2.91.60 (egcs 1.1.1, 1999). Символы удалены, но **RTTI на месте: 889 классов** (`cMan_Swordsman`, `cBld_Farm2`, `cSpell_Moon1`, `cMissionHandler`…). Собран **с профилированием gprof**: таймер `ITIMER_PROF` 1 мкс и файл `gmon.out` при выходе.
- `linux/libmvos.so.0.9`: движок **MVOS**, **2400 экспортов с полными сигнатурами** (кодирование имён gcc 2.x, 674 класса): графика, звук, ввод, файлы, сеть, FLC-анимация, `cTimerSystem_Linux`.
- Видео и ввод — **подключаемые драйверы**, движок грузит их через `dlopen`: `libmvos_vvc_x.so` (X11 и XShm, 16 бит), `libmvos_{keyboard,mouse,pointer}_x.so`. В строках упомянут и `libmvos_vvc_glide.so` (3dfx). Точки входа: `CreateVideoDevice`, `CreateMouseDevice` и т. п.
- Звук — OSS `/dev/dsp`, 22050 Гц, стерео, s16le. Смешивается в отдельном потоке и пишется кусками по 8820 байт (0.1 с).
- Ролики — `libsmpeg`. Компакт-диск: `/mnt/cdrom/cd.key` (текст `Theocracy`), `/dev/cdrom` (CDROMSTOP/PLAY для музыки).
- Игра пишет в stdout подробный журнал: смена экранов (`Shell Changed to Province Shell`), загрузка сценариев, координаты кликов. Готовый источник событий для сверки.
- Строки на венгерском: студия Philos из Будапешта.

### Время
- Игровой такт — `ITIMER_REAL` 33 мс (30 Гц), и сигналы приходят честно.
- Но на глаз игра шла в 2–2.5 раза быстрее Windows-версии. С `SPEED=0.4` (такт 82 мс, около 12 Гц) скорость совпала. **Почему, пока неясно.** Это вопрос к декомпиляции: как `cTimerSystem_Linux` и главный цикл переводят тики в игровое время.

## Как запускали оригинал (что пришлось победить)

1. **x86 на arm64**: `qemu-user` и `qemu-user-binfmt`, контейнер podman с `--rootfs` (папка с Debian 3.0 woody i386, glibc 2.2.5). Через overlay-хранилище podman старые 32-битные `dpkg`/`stat` падают с «Value too large».
2. **Данные**: свой распаковщик Wise (см. выше). CD2 монтируется в `/mnt/cdrom`, ISO подставлен как `/dev/cdrom`.
3. **Иксы**: внутри контейнера — Xvfb из woody (шрифтам нужен `fonts.dir`, сгенерированный на хосте). Чтобы смотреть на экране — Xwayland rootful на весь экран в пропорциях монитора, внутри Xephyr 16 бит, игра 800×600 по центру (`center_window.py`).
4. **Цвета**: игра пишет RGB565, не глядя на маски визуала, а у woody-Xvfb они другие. `xwd2png.py` это учитывает.
5. **Потоки**: под qemu-user `clone()` из LinuxThreads (glibc 2.2) падает с EINVAL. Из-за этого не работал звуковой поток. Решение — запускать игру загрузчиком **glibc 2.3.6 из Debian etch с NPTL** (`/usr/local/bin/theocracy-nptl`), остальное окружение остаётся woody.
6. **Звук**: `/dev/dsp` в контейнере — FIFO, снаружи его читает `pacat`. Подменная библиотека `oracle/shim/dspshim.c` (`LD_PRELOAD`, собрана gcc 2.95 из woody внутри окружения) отвечает «да» на ioctl звуковой карты, уменьшает буфер FIFO до 8 КБ (около 90 мс задержки) и регулирует такт (`THEO_SPEED`).
7. **Музыка (CD-audio)**: та же библиотека эмулирует привод. На «играй дорожку» дочерний процесс читает кусок `.mdf` и пишет во второй FIFO `/dev/cdaudio`, снаружи его играет второй `pacat` (44100 Гц). Статус и позицию для `CDROMSUBCHNL` библиотека считает по процессу-проигрывателю и прошедшему времени.
8. **Сохранения**: игра пишет в `save/` рядом с собой. Это `oracle/saves/`, подключён на запись.
9. **Мышь**: на весь экран она заперта в окне игры встроенным захватом Xephyr (Ctrl+Shift, включается сам), иначе прокрутка карты краем экрана не работает.
10. **Ролики**: под эмуляцией MPEG почти не идёт, поэтому по умолчанию они спрятаны (`NO_MOVIES`).

## Что нужно в системе

На X13s ради игры ставились, а **11.11.2026 вечером вычищены**:
- через apt — `qemu-user`, `qemu-user-binfmt` (и подтянутые ими `ubuntu-virt`, `ubuntu-helper-virt-hwe`), `binutils-x86-64-linux-gnu`, `xwayland`, `xserver-xephyr` и 9 зависимостей;
- образы podman `debian/eol:woody` и `debian/eol:etch`.

Файлы (`oracle/rootfs` и остальное) остались. Чтобы снова запустить `play.sh` на этом ноутбуке, нужны:
- `qemu-user-binfmt` — исполнять x86 на arm64; на x86-машине не нужен;
- `xwayland` и `xserver-xephyr` — экран 16 бит; без экрана, для `oracle-shot`, не нужны;
- `podman`.

`binutils-x86-64-linux-gnu` нужен только для дизассемблирования. Образы podman нужны лишь для пересборки `rootfs`.

### Устройство игры (что видно снаружи)
- Главное меню: Tutorials, Chronicles (кампания), Prophecy, Load, Multiplay.
- Два основных экрана («shell»): **Realm** — стратегическая карта провинций с датами (в сейве `1419/07/04`) и **Province** — провинция в реальном времени. В журнале: `Shell Changed to Province Shell`, `Shell Restored to Realm Shell`.
- Миссии кампании — отдельные классы `cMission_S<сценарий>_<n>` (например `cMission_S4_0`, `cMission_S5_0`) плюс скрипты в `data/mission/`, `data/scenario/*/scripting/`, `data/tutorial/scripting/`.

### Консоль разработчика
В игре есть встроенная консоль (`cVOConsole`, `cConsole`). В журнале при входе на экран: `Console: ExtiKey set as (14:0x02)` (клавиша открытия пока не выяснена). Справка из бинарника:
> You can use the following developer commands: mitem, allspell, myspell, mannaking, getdump, setdump, clrdump, allcheat, onlycheat, printid, language, teleport, dragon, allbuilding, punt, guard, prof, stat, maninfo, mapbitmap, mapfill, killtribe, win, mapanim, mem.
> You can use the following editor commands: edit, man, building, missionflag, values, move, destroy, delbld, resource, hero, anim, clearanim, saveanim, pos, canbuild, buildpercent, clear.
> On realm screen you have different commands!

Из строк рядом:
- `man <type> <tribe(0-7)> <amount(1-255)>` ставит юнитов в точку указателя;
- `mannaking <mana>[ <sphere>]` даёт ману, сферы: sun, moon, stars, nature, soul;
- `teleport` переносит одного выделенного юнита;
- `allcheat` / `onlycheat` включают RealmCheat и ProvCheat;
- `language` переключает `data/locale/%s.sdb` на лету;
- `prof` и `stat` — профилировщик и статистика;
- `allspell` и `myspell` выводят заклинания по племенам.

Ответы консоль печатает в журнал (stdout) игры.

### Сохранения
- `save/save%02d.tsg` — ручные, `save/as_save.tsg` — автосохранение (путь относительно рабочей папки игры).
- В начале файла — строка даты (`1419/07/04`) и маркер `theosg42`. Дальше объекты, записанные **с именами классов**: в тестовом сейве 44 `cProvince`, 44 `cTown`, 67 `cRoad`, ссылки на `data/campaign/map/realm/mapNN.map`. По виду это собственная сериализация движка.

### Профилирование оригинала
`theocracy.real` собран с gprof: при выходе пишет `gmon.out` в рабочую папку, там число вызовов каждой функции. То есть у оригинала есть покрытие по функциям.

### Шрифты
- Свои растровые шрифты движка: `data/fonts/*.mft` (8 штук), системные не используются.
- Формат: `MVOSFONT` + версия u32 (1 — одна палитра, 2 — `MultiPalette`). С 0x10 таблица 256 × 8 байт: ширина u16, высота u16, смещение u32.
- Кодировка однобайтовая; заполнены коды 33–255, при этом 0xC0–0xFF — латиница с диакритикой (европейские языки).
- Пиксели упакованы: наивная раскладка «байт на пиксель» с 0x810 даёт кашу. Формат брать из загрузчика шрифтов в `libmvos`.
- Русская версия, скорее всего, рисует кириллицу в тех же 0xC0–0xFF (cp1251) своими `.mft`. Значит, с русской установки нужны `data/fonts/` целиком плюс файл локализации.

## Открытые вопросы
- Почему скорость верна при такте 12 Гц (см. «Время»).
- Русская версия: на этом диске её нет; на Windows-ПК был установлен русский вариант. Нужен файл локализации (вероятно, `data/locale/russian.sdb`) и шрифты с кириллицей.
- Версия игры: Linux-порт 1.0; совпадает ли с ней Windows-установка на ПК, не проверено.

## План
1. **Здесь, на ноутбуке**: дальше исследовать бинарники и сделать первый заход на декомпиляцию.
   - Ghidra (или аналог): `theocracy.real` и `libmvos.so`, восстановить имена методов по RTTI и экспортам.
   - Выгрузить псевдокод по классам.
   - Разобрать форматы данных по функциям загрузки движка (`cData_Bitmap`, `cTextFile`, `cFLCAnimPlayer`, `.idx/.spn`, `.raw`, `.mft`, `.sdb`).
2. **Потом — отдельная x86-64 машина под Linux**, которая крутится сама и работает с субагентами.
   - Там эталон идёт нативно, без qemu: быстро и с роликами.
   - Переносится `~/workspace/theocracy` (`rsync`) и образ из `~/Downloads/Теократия/`.
   - Там же — TS-порт, тесты против эталона и нарезка задач для агентов.
