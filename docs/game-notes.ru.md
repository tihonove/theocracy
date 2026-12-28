# Theocracy: оригинал и эталон

Что известно об оригинальной игре и как запускается эталон — рабочая справка для агентов; страница проекта для посетителей — `../README.md`.

Порт RTS **Theocracy** (Philos Laboratories / UBI Soft, 2000) в веб на TypeScript сделан и открыт: <https://theocracy.tihonove.dev>.
Декомпилят Linux-версии служит спецификацией, а оригинал, запущенный без экрана в chroot, — эталоном для сверки.
Файлы игры коммерческие: в репозиторий не кладутся, игрок приносит свою копию.

Здесь — общая картина. Подробности: эталон — `stages/0-oracle/out/README.md`, код — `stages/1-code-map/out/summary.md`, форматы —
`stages/2-resources/out/formats.md`, баланс — `stages/4-balance/out/summary.md`, Prophecy — `stages/0-oracle/out/prophecy.md`.

## Что где лежит

Пути без `~` — от основного каталога `~/workspace/theocracy/`.

| Путь | Что это |
|---|---|
| `~/Downloads/Теократия/` | образ CD2 человека: `THEOCRACY_DISC2.mdf/.mds` (только **CD2**), и вырезанный из него `THEOCRACY_DISC2.iso`. Папка — на ноутбуке; на рабочей машине те же файлы в `raw/images/` |
| `disc2/` | содержимое CD2 (дорожка данных ISO 9660), 873 файла |
| `install/` | **данные игры**, распакованные из `disc2/setup.EXE`: 7204 файла, 192 МБ (`data/`, `mvos.cfg`, Windows-exe) |
| `re/` | `ghidra/` — скрипт выгрузки декомпилята (вход этапа 1); дизассемблер-выгрузки `*.asm` не в git |
| `oracle/` | не в git: `rootfs/` — i386-окружение эталона, `debs/` — пакеты, `saves/` — сохранение человека (`save00.tsg`). Скрипты и описание — `stages/0-oracle/` (`out/README.md`, `src/env/README-podman.md`) |
| `work/` | не в git: выгрузки и прогоны этапов; эталон целиком — `work/0-oracle/chroot/` |
| `raw/` | сырые данные с диска для переноса (не в git): `images/` (.mdf/.mds/.iso), `installers/`, `installed/`, `audio/` (CD-дорожки 2–8 в WAV), `video/` (29 роликов). Описание — `raw/README.md` |

Рабочая папка на 11.11.2026 лежит архивом на рабочей машине: `~/theocracy-binaries.tar.zst` (1.9 ГБ).

### Что в git, а что переносится руками
В git (`github.com/tihonove/theocracy`, публичный) — только наше: код порта и сервера, документация, скрипты, подменная библиотека
(`stages/0-oracle/src/env/shim/`) и наши файлы окружения (`stages/0-oracle/src/env/overlay/`).
**Не в git** (см. `.gitignore`): `raw/`, `disc2/`, `install/`, `work/`, `oracle/rootfs/`, `oracle/debs/`, `oracle/saves/`.
Руками переносятся `raw/images/` и `oracle/rootfs/`, остальное пересоздаётся (команды — из `stages/0-oracle/`):
- `out/extract` — `.mdf`/`.mds` → ISO → `disc2/` → `install/` и таблица CD-дорожек, всё в `work/0-oracle/`, со сверкой по манифестам
  (внутри — `src/extract/`: `mdf2iso.py`, `iso_extract.py`, `unwise_named.py`, `mds2tracks.py`);
- `out/setup` — chroot эталона из `oracle/rootfs`, бинарников и данных;
- сам `oracle/rootfs` скриптом не собирается; как его сделали (woody, пакеты из archive.debian.org, `/lib` из etch) — `src/env/README-podman.md`.

## Как запустить оригинал (эталон)

Нужен Linux x86-64; `sudo` — один раз, при сборке chroot. Без экрана, по сценарию, под общей блокировкой:
```bash
cd stages/0-oracle
out/run menu prophecy province realm save    # кадры, журнал игры и сохранение — в work/0-oracle/runs/<id>/
out/run menu --session &                     # живой сеанс: out/input --live 'click 60 261', out/shot --live имя, out/input --live quit
out/run menu prophecy province --speed 0.4   # провинция в темпе Windows-версии, см. «Время»
out/check menu 5                             # проверка: пять запусков до меню
```
Меню появляется меньше чем за секунду. Команды, сценарии и ключи — `stages/0-oracle/out/README.md`. Один прогон за раз: `out/run` ждёт блокировку сам.

**Поиграть в оригинал на экране** сейчас нечем: скрипт `play.sh` (Xwayland, Xephyr, звук) жил на ноутбуке и удалён 2026-11-11. Последняя
версия — `git show 9b395d5d^:oracle/play.sh`, описание — `stages/0-oracle/src/env/README-podman.md`.

**Порт** — на сайте или локально, команды в `../README.md`. Выкладка и откат — `stages/106-release-prep/out/cloudflare.md`.

## Что мы знаем об игре

### Диск
- В раздаче только CD2: на нём установщики, Linux-порт, ролики `movie/*.mpg`, `Addon/data`.
- Образ `.mdf` «сырой» (сектора по 2352 байта): дорожка 1 — данные Mode 1 (226 817 секторов), дорожки **2–8 — музыка игры** (CD-DA, около 22 минут, 44100 Гц, стерео, s16le little-endian). Таблица дорожек из `.mds`: `stages/0-oracle/src/extract/mds2tracks.py` → `work/0-oracle/cdtracks.txt`. Подробно — `stages/22-music/out/`.
- Игра управляет музыкой через ioctl привода: `CDROMREADTOCHDR`, `CDROMPLAYTRKIND`, `CDROMSUBCHNL` (опрашивает постоянно, чтобы зациклить или переключить дорожку), `CDROMSTOP`. В главном меню играет дорожка 3.
- `setup.EXE` и `setur.EXE` одинаковые, отличаются только русской строкой в свойствах файла. **Русской локализации на диске нет**: есть english, french, german, italian, spanish и magyar (`data/locale/*.sdb`).

### Инсталлятор
- `setup.EXE` — **Wise Installation System**: заглушка на 14 КБ и архив на 85 МБ с 0x3a00.
- Файлы лежат потоками raw deflate с CRC32. Сценарий установки — второй поток. Перед каждым путём `%MAINDIR%\…` стоит запись: `00 | flags u16 | start u32 | end u32 | dostime u32 | size u32 | 20 байт | crc32 u32 | путь\0`. Смещения отсчитываются от базы 229192 в архиве.
- Распаковщик: `stages/0-oracle/src/extract/unwise_named.py`. Порт распаковывает `setup.EXE` прямо в браузере: `port/src/platform/wise.ts`.
- Linux-установщик `linux/inst.linux` берёт данные из `tdat.pck` с **CD1**: gzip-поток с сигнатурой `PHLS`. Нам он не нужен.

### Бинарники Linux-порта (главный источник кода)
- `linux/theocracy.real`: i386, egcs-2.91.60 (egcs 1.1.1, 1999). Символы удалены, но **RTTI на месте: 889 классов** (`cMan_Swordsman`, `cBld_Farm2`, `cSpell_Moon1`, `cMissionHandler`…). При выходе пишет профиль gprof — `gmon.out` (см. «Профилирование оригинала»).
- `linux/libmvos.so.0.9`: движок **MVOS**, **2400 экспортов с полными сигнатурами** (кодирование имён gcc 2.x, 674 класса): графика, звук, ввод, файлы, сеть, FLC-анимация, `cTimerSystem_Linux`.
- Видео и ввод — **подключаемые драйверы**, движок грузит их через `dlopen`: `libmvos_vvc_x.so` (X11 и XShm, 16 бит), `libmvos_{keyboard,mouse,pointer}_x.so`. В строках упомянут и `libmvos_vvc_glide.so` (3dfx). Точки входа: `CreateVideoDevice`, `CreateMouseDevice` и т. п.
- Звук — OSS `/dev/dsp`, 22050 Гц, стерео, s16le. Смешивается в отдельном потоке и пишется кусками по 8820 байт (0.1 с).
- Ролики — `libsmpeg`. Компакт-диск: `/mnt/cdrom/cd.key` (текст `Theocracy`), `/dev/cdrom` (CDROMSTOP/PLAY для музыки).
- Игра пишет в stdout подробный журнал: смена экранов (`Shell Changed to Province Shell`), загрузка сценариев, координаты кликов. Готовый источник событий для сверки.
- Строки на венгерском: студия Philos из Будапешта.

### Время
Часов в игре трое (`stages/1-code-map/out/game/time.md`):
- сигнал `ITIMER_REAL` каждые 33 мс (30 Гц) — только курсор мыши 📖;
- **кадр провинции** — по замыслу не чаще одного на 83,3 мс (12 в секунду); ходьба, бой и анимации считаются за кадр 📖;
- **сутки Realm** — по настенным часам, `1000 / шкала` мс; от такта не зависят ✅.

Linux-версия на глаз шла в 2–2.5 раза быстрее Windows-версии. Причина найдена ✅: сигнал каждые 33 мс обрывает сон ограничителя, и кадр
провинции длится 33 мс вместо 83 (30,5 кадра/с). С `--speed 0.4` (такт 82 мс) — 12,1 кадра/с, как задумано. В порте кадр провинции — 83,3 мс.

В провинции игровое время стоит: стройка и производство идут, только пока пущено время в Realm ✅.

## Что пришлось победить, чтобы оригинал запустился

Первый запуск был на ноутбуке с arm64 (podman и qemu), сейчас эталон идёт нативно на x86-64 в chroot. Что важно и теперь:

1. **Окружение**: Debian 3.0 woody i386, glibc 2.2.5. Запуск — `unshare -rpf chroot` без root; podman в dev-контейнере не может монтировать.
2. **Экран и ввод**: Xvfb 800×600, 16 бит; ввод и кадры — свой клиент X11 (`src/oracle/x11.py`). Раскладку Xvfb дополняет `xmodmap`: в ней нет Alt и BackSpace.
3. **Цвета**: игра пишет RGB565, не глядя на маски визуала, а у woody-Xvfb они другие. Кадр читается как RGB565.
4. **Звук**: подменная библиотека `src/env/shim/dspshim.c` (`LD_PRELOAD`, собирается gcc 2.95 внутри окружения) отвечает «да» на ioctl звуковой
   карты и меняет такт (`THEO_SPEED`, ключ `--speed`). Она же смешивает звук только в начале кадра: иначе игра падала примерно при каждом
   четвёртом выходе из провинции.
5. **Музыка (CD-audio)**: та же библиотека эмулирует привод; без `/dev/cdaudio` дорожка «играется» тишиной по времени.
6. **Сохранения**: игра пишет в `save/` рядом с собой; `out/run` забирает их в каталог прогона, свои подкладывает `--saves`.
7. **Ролики** по умолчанию спрятаны: с ними `libsmpeg` падает или виснет примерно в половине запусков. Включить — `--movies`.
8. **Выход**: по SIGTERM библиотека дожидается начала кадра, пишет `gmon.out` и завершает игру; обычный `exit` падал.

Только для arm64: под qemu-user `clone()` из LinuxThreads падает с EINVAL, поэтому игру запускали загрузчиком glibc 2.3.6 из Debian etch с NPTL.
Эта и другие подробности той установки, включая откат пакетов, — `src/env/README-podman.md`. Пути `src/` здесь — от `stages/0-oracle/`.

### Устройство игры (что видно снаружи)
- Главное меню: Tutorials, Chronicles (кампания), Prophecy, Load, Multiplay, внизу Intro, Help, Credits, Exit. Prophecy — свободная партия за одну провинцию, с 12 миссиями и высадками испанцев; Tutorials — семь роликов с субтитрами.
- Два основных экрана («shell»): **Realm** — стратегическая карта провинций с датами (в сейве `1419/07/04`) и **Province** — провинция в реальном времени. В журнале: `Shell Changed to Province Shell`, `Shell Restored to Realm Shell`.
- Миссии кампании — отдельные классы `cMission_S<сценарий>_<n>` (например `cMission_S4_0`, `cMission_S5_0`) плюс скрипты в `data/mission/`, `data/scenario/*/scripting/`, `data/tutorial/scripting/`.

### Консоль разработчика
В игре есть встроенная консоль (`cVOConsole`, `cConsole`). Клавишей в одиночной игре она не открывается 📖; в эталоне — командой сценария `console`. Закрывает Alt+C ✅ (в журнале — `Console: ExtiKey set as (14:0x02)`). Подробно — `stages/0-oracle/out/console.md`. Справка из бинарника:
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

Ответы консоль пишет только в своё окно; в эталоне `dspshim` дублирует их в журнал строками `console| …`.

### Сохранения
- `save/save%02d.tsg` — ручные, `save/as_save.tsg` — автосохранение (путь относительно рабочей папки игры).
- В начале файла — имя позиции (64 байта, по умолчанию дата, например `1419/07/04`) и маркер `theosg42`. Дальше объекты, записанные **с именами классов**: в тестовом сейве 44 `cProvince`, 44 `cTown`, 67 `cRoad`, ссылки на `data/campaign/map/realm/mapNN.map`. Это собственная сериализация движка.
- Формат разобран (`stages/2-resources/out/formats.md`, «`init.dat`»), порт читает и пишет его: `port/src/core/save/`. Новая партия Prophecy — загрузка файла того же формата, `data/campaign/init.dat`.

### Профилирование оригинала
При корректном выходе `theocracy.real` пишет `gmon.out` в рабочую папку. В нём только выборки адресов по времени; **числа вызовов функций нет**: код
собран без `-pg` ✅. Поэтому список функций из профиля — нижняя граница. Разбор — `stages/0-oracle/out/profile`.

### Шрифты
- Свои растровые шрифты движка, системные не используются: `data/fonts/*.mft` (8 штук) и `data/teamh/thfont.mft`.
- Формат: `MVOSFONT` + версия u32 (1 — одна палитра, 2 — `MultiPalette`). С 0x0C таблица 256 × 8 байт: смещение u32, ширина u16, высота u16.
  С 0x80C пиксели, байт на пиксель; в конце палитры. Загрузчик — `stages/2-resources/out/loaders/src/formats/mft.ts`.
- Кодировка однобайтовая; заполнены коды 33–255, при этом 0xC0–0xFF — латиница с диакритикой (европейские языки).
- Русская версия, скорее всего, рисует кириллицу в тех же 0xC0–0xFF (cp1251) своими `.mft` ❓.

## Открытые вопросы
- Русская версия: на этом диске её нет. Русифицированную установку порт принял и играл с русскими шрифтами (со слов человека, 2026-12-12); какие
  файлы она меняет, не разбирали ❓.
- Версия игры: Linux-порт 1.0. Данные взяты из установщика Windows-версии, а её код не разбирали: совпадает ли он с Linux-портом, неизвестно ❓.
- Копия из Steam проверена: из 7204 файлов совпали 7183 ✅ (`stages/106-release-prep/out/steam-report.md`). Копии из GOG не видели ❓.
