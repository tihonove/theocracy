# Опись файлов игры (этап 2, кусок A0)

Сгенерировано `node stages/2-resources/src/inventory.ts` (машинная версия — `inventory.json`). Догадки о содержимом — ❓ (по сигнатурам и каталогам). «В Prophecy» — путь есть в `0-oracle/out/prophecy-files.txt`.

## Сводка

- `prophecy-files.txt`: 606 записей; ресурсов игры 580 (в `data/` — 579, вне — mvos.cfg), не ресурсов 26.
- `data`: 7193 файлов, 162.3 МБ.
- `Addon/data (CD)`: 695 файлов, 384.0 КБ.
- `Addon/data` на CD против `data/`: совпадают 4, отличаются 691, только в Addon 0. Игра в эталоне открывает только `data/…` каталога игры (в `prophecy-files.txt` нет ни одного пути `/mnt/cdrom/Addon`), значит Addon — это более старая/другая версия части файлов (шрифты, тексты), для Prophecy не нужна ❓.
- Регистр, `data`: расширения все строчные; заглавные буквы в 182 путях; в именах файлов: `8/anim/` ×1, `anim/` ×1, `scenario/text/english/` ×30, `scenario/text/french/` ×30, `scenario/text/german/` ×30, `scenario/text/italian/` ×30, `scenario/text/magyar/` ×30, `scenario/text/spanish/` ×30 (например `scenario/text/spanish/mS800_0s.txt`). Для веба: пути сравнивать как есть (Linux-версия открывает их с учётом регистра ❓).
- Регистр, `Addon/data (CD)`: расширения все строчные; заглавные буквы в 30 путях; в именах файлов: `scenario/text/english/` ×30 (например `scenario/text/english/mS800_0s.txt`). Для веба: пути сравнивать как есть (Linux-версия открывает их с учётом регистра ❓).

## Типы файлов: `data`

| расширение | файлов | в Prophecy | размер всего | размер мин–макс | сигнатура (первые байты) | загрузчик | догадка |
|---|---:|---:|---:|---|---|---|---|
| `.txt` | 4104 | 9 | 1.3 МБ | 7–21063 | `RSA4096X` ×353<br>`RSA4096J` ×345<br>`RSA4096U` ×334 | text | ❓ RSA4096-контейнер (все .txt!) — тексты справки, миссий, сценариев, скрипты; шифр/обфускация (XOR с ключом по позиции ❓) |
| `.raw` | 1454 | 244 | 62.8 МБ | 110–480800 | `mhwanh\x00\x04` | mhwanh | ❓ картинка mhwanh (формат RAW Image Alchemy: заголовок 32 байта BE, палитра RGB, пиксели 8 бит) — интерфейс, иконки, панели |
| `.spn` | 854 | 58 | 61.7 МБ | 1094–5090441 | `SPN\xb0\xc1\x835\x00` ×35<br>`SPN\xb0\xc1\xc6a\x00` ×28<br>`SPN\xb0\xc1}6\x00` ×23 | sprite | ❓ «SPN\xb0» — спрайты/анимации (постройки, юниты, карта), вероятно сжатые |
| `.idx` | 196 | 169 | 30.7 КБ | 18–523 | `RSA4096)` | idx | ❓ RSA4096-контейнер, mananim/ — индекс кадров анимаций юнитов к .spn |
| `.wav` | 140 | 31 | 16.2 МБ | 3588–557168 | `RIFFH!\x00\x00` ×2<br>`RIFFn\x00\x08\x00` ×1<br>`RIFF\xee6\x05\x00` ×1 | wav | звук RIFF WAVE (PCM) |
| `.sp0` | 105 | 6 | 4.1 МБ | 112–382077 | `SPR\x00\x01\x00\x0a\x00` ×25<br>`SPR\x00\x01\x00\x1e\x00` ×10<br>`SPR\x00\x08\x00\x10\x00` ×7 | sprite | ❓ спрайты «SPR\0» и «SPR3» — юниты, анимации построек, заклинания |
| `.map` | 81 | 44 | 13.3 МБ | 75204–279902 | `MP4\x00\x14\x00\x00\x00` | map | ❓ «MP4\0» — карта провинции (рельеф, объекты); campaign/map, scenario, map/netgame |
| `.drn` | 60 | 0 | 5.2 КБ | 53–146 | `RSA4096M` ×8<br>`RSA4096U` ×7<br>`RSA4096P` ×5 | text | ❓ RSA4096-контейнер (текст?), map/netgame — описания сетевых карт (мультиплеер) |
| `.man` | 55 | 0 | 4.7 КБ | 7–565 | `RSA4096+` ×34<br>`RSA4096(` ×9<br>`RSA4096/` ×8 | numtable | ❓ RSA4096-контейнер, mancfg/ сценариев и миссий — расстановка/конфиг людей |
| `.cfg` | 44 | 1 | 32.0 КБ | 31–6961 | `RSA4096j` ×30<br>`RSA4096t` ×9<br>`RSA4096m` ×2 | text | ❓ две разновидности: открытый текст с числами (hero.cfg, mitem.cfg) и RSA4096-контейнер (help/*, menu/*) |
| `.anim` | 37 | 1 | 43.4 КБ | 235–4316 | `\x00\x00\x00\x00\x0a\x00\x00\x00` ×5<br>`\x00\x00\x00\x00\x1c\x00\x00\x00` ×3<br>`\x00\x00\x00\x00*\x00\x00\x00` ×2 | mapanim | ❓ анимации на карте Realm (`map/realm/mapNN.anim` в кампании/сценариях); начинается с нулей, двоичный |
| `.dsc` | 16 | 7 | 32.0 КБ | 999–2767 | `RSA4096:` | dsc-forms | ❓ RSA4096-контейнер, descr/ — описания (племена, постройки…) |
| `.pic` | 10 | 0 | 181.3 КБ | 18567–18567 | `mhwanh\x00\x04` | mhwanh | ❓ mhwanh-картинка, map/netgame — превью сетевых карт |
| `.sp1` | 9 | 2 | 254.1 КБ | 550–242359 | `SPN\xb0\xc1\xb7\x0c\x00` ×4<br>`SPR1\x04\x00\x00\x00` ×2<br>`SPR2\x04\x00\x00\x00` ×1 | sprite | ❓ спрайты: «SPR1»/«SPR2»/«SPR3» или «SPN» — указатели, свечения |
| `.dat` | 9 | 1 | 1.2 МБ | 12907–550831 | `D\x1a\x89\x08D\x1a\x89\x08` ×6<br>`\x84\x1a\xa2\x08\x84\x1a\xa2\x08` ×1<br>`<\xe8\xa7\x08<\xe8\xa7\x08` ×1 | savestate | ❓ `init.dat` — начальное состояние кампании/сценария; в начале похожие на указатели 0x08xxxxxx — вероятно, дамп структур памяти |
| `.mft` | 9 | 5 | 304.5 КБ | 20123–46496 | `MVOSFONT` | mft | шрифт MVOS (разобран: `src/formats/mft.ts`) |
| `.sdb` | 6 | 1 | 759.2 КБ | 122878–135574 | `\x99\x06\x00\x00\x08d\x7cf` ×5<br>`\x9e\x06\x00\x00\x08d\x7cf` ×1 | sdb | ❓ база строк локализации (locale/<язык>.sdb), начинается с u32 (0x699/0x69e — число строк?) |
| `(нет)` | 2 | 0 | 0.0 КБ | 5–5 | `Green` | green | ❓ 5 байт «Green» (anim/Green, 8/anim/Green) — имя набора/цвета для анимаций; возможно, мусор установки |
| `.pal` | 1 | 0 | 15.3 КБ | 15680–15680 | `mhwanh\x00\x04` | mhwanh | ❓ mhwanh-картинка (teamh/thfont.pal) — палитра/картинка шрифта teamh |
| `.ico` | 1 | 0 | 3.2 КБ | 3262–3262 | `\x00\x00\x01\x00\x01\x00  ` | ico | иконка Windows (ICO) — окно игры; в Linux-версии не открывается |

## Типы файлов: `Addon/data (CD)`

| расширение | файлов | в Prophecy | размер всего | размер мин–макс | сигнатура (первые байты) | загрузчик | догадка |
|---|---:|---:|---:|---|---|---|---|
| `.txt` | 682 | 0 | 188.2 КБ | 10–2901 | `RSA4096\x14` ×79<br>`RSA4096\xc8` ×63<br>`RSA4096\xdb` ×57 | text | ❓ RSA4096-контейнер (все .txt!) — тексты справки, миссий, сценариев, скрипты; шифр/обфускация (XOR с ключом по позиции ❓) |
| `.drn` | 10 | 0 | 0.8 КБ | 50–107 | `RSA4096\xd7` ×2<br>`RSA4096\xd8` ×2<br>`RSA4096\xd5` ×1 | text | ❓ RSA4096-контейнер (текст?), map/netgame — описания сетевых карт (мультиплеер) |
| `.mft` | 2 | 0 | 80.4 КБ | 41168–41188 | `MVOSFONT` | mft | шрифт MVOS (разобран: `src/formats/mft.ts`) |
| `.sdb` | 1 | 0 | 114.6 КБ | 117373–117373 | `\x99\x06\x00\x00\x08d\x7cf` | sdb | ❓ база строк локализации (locale/<язык>.sdb), начинается с u32 (0x699/0x69e — число строк?) |

## Разные внутренние форматы под одним расширением (`data/`)

Группы по сигнатуре/подтипу (для RSA4096 — по каталогу). Одна строка — один вариант.

| расширение | вариант | файлов | в Prophecy | размер мин–макс | пример |
|---|---|---:|---:|---|---|
| `.txt` | RSA4096, help/texts | 3384 | 0 | 7–3168 | `help/texts/english/buildings/buildings/barracks.txt` |
| `.txt` | RSA4096, mission/text | 337 | 1 | 207–2704 | `mission/text/english/go_aztec.txt` |
| `.txt` | RSA4096, scenario/text | 180 | 0 | 33–2381 | `scenario/text/english/mS100_0e.txt` |
| `.txt` | RSA4096, scenario/scripting | 54 | 0 | 285–1209 | `scenario/scripting/english/briefing1.txt` |
| `.txt` | RSA4096, scenario/panel | 48 | 0 | 556–1028 | `scenario/panel/english/scn_text_1.txt` |
| `.txt` | RSA4096, tutorial/panel | 42 | 0 | 64–248 | `tutorial/panel/english/tut_text_1.txt` |
| `.txt` | RSA4096, tutorial/scripting | 42 | 0 | 402–2961 | `tutorial/scripting/english/tutorial1.txt` |
| `.txt` | RSA4096, tdanim | 4 | 4 | 245–256 | `tdanim/tablejo2.txt` |
| `.txt` | RSA4096, locale/help | 2 | 2 | 779–824 | `locale/help/english/tutorial1.txt` |
| `.txt` | RSA4096, campaign/realm | 1 | 0 | 99–99 | `campaign/realm/provtribe.txt` |
| `.txt` | RSA4096, rd | 1 | 1 | 1895–1895 | `rd/rd.txt` |
| `.txt` | RSA4096, scenario/scn1 | 1 | 0 | 12–12 | `scenario/scn1/realm/provtribe.txt` |
| `.txt` | RSA4096, scenario/scn2 | 1 | 0 | 12–12 | `scenario/scn2/realm/provtribe.txt` |
| `.txt` | RSA4096, scenario/scn3 | 1 | 0 | 20–20 | `scenario/scn3/realm/provtribe.txt` |
| `.txt` | RSA4096, scenario/scn4 | 1 | 0 | 18–18 | `scenario/scn4/realm/provtribe.txt` |
| `.txt` | RSA4096, scenario/scn5 | 1 | 0 | 18–18 | `scenario/scn5/realm/provtribe.txt` |
| `.txt` | RSA4096, scenario/scn6 | 1 | 0 | 14–14 | `scenario/scn6/realm/provtribe.txt` |
| `.txt` | RSA4096, scenario/scn7 | 1 | 0 | 28–28 | `scenario/scn7/realm/provtribe.txt` |
| `.txt` | RSA4096, scenario/scn8 | 1 | 0 | 12–12 | `scenario/scn8/realm/provtribe.txt` |
| `.txt` | RSA4096, . | 1 | 1 | 21063–21063 | `selap.txt` |
| `.raw` | mhwanh v4, палитра 256 цветов | 1443 | 244 | 801–480800 | `8/bullet/bullet.raw` |
| `.raw` | mhwanh v4, палитра 2 цветов | 8 | 0 | 110–110 | `dumpmap/desert.raw` |
| `.raw` | mhwanh v4, палитра 16 цветов | 2 | 0 | 2632–3152 | `teamh/select.raw` |
| `.raw` | mhwanh v4, палитра 3 цветов | 1 | 0 | 113–113 | `dumpmap/dmnd.raw` |
| `.spn` | SPN | 854 | 58 | 1094–5090441 | `8/dlgcloud.spn` |
| `.idx` | RSA4096, mananim | 196 | 169 | 18–523 | `mananim/archer_die.idx` |
| `.wav` | RIFF WAVE, каналов 1, 22050 Гц, 16 бит, формат 1 | 78 | 23 | 15604–524406 | `sounds/ambient/erdo.wav` |
| `.wav` | RIFF WAVE, каналов 1, 44100 Гц, 16 бит, формат 1 | 49 | 6 | 7050–557168 | `sounds/ambient/mocsar2.wav` |
| `.wav` | RIFF WAVE, каналов 1, 11025 Гц, 16 бит, формат 1 | 10 | 2 | 22780–176170 | `sounds/ambient/wind1.wav` |
| `.wav` | RIFF WAVE, каналов 1, 11025 Гц, 8 бит, формат 1 | 1 | 0 | 3588–3588 | `sounds/men/stone/stone.wav` |
| `.wav` | RIFF WAVE, каналов 2, 22050 Гц, 16 бит, формат 1 | 1 | 0 | 146550–146550 | `sounds/spells/na4/na4fly.wav` |
| `.wav` | RIFF WAVE, каналов 1, 8000 Гц, 16 бит, формат 1 | 1 | 0 | 17526–17526 | `sounds/spells/so1/so1aliv.wav` |
| `.sp0` | SPR\0 | 98 | 1 | 112–295277 | `8/agyus.sp0` |
| `.sp0` | SPR3 | 7 | 5 | 2327–382077 | `8/walldestruct.sp0` |
| `.map` | MP4, u32@4=20 | 81 | 44 | 75204–279902 | `campaign/map/realm/map00.map` |
| `.drn` | RSA4096, map/netgame | 60 | 0 | 53–146 | `map/netgame/english/1.drn` |
| `.man` | RSA4096, scenario/scn8 | 16 | 0 | 7–133 | `scenario/scn8/mancfg/fill/start00.man` |
| `.man` | RSA4096, scenario/scn7 | 14 | 0 | 23–129 | `scenario/scn7/mancfg/unit00.man` |
| `.man` | RSA4096, scenario/scn4 | 8 | 0 | 50–97 | `scenario/scn4/mancfg/support0.man` |
| `.man` | RSA4096, scenario/scn5 | 7 | 0 | 22–140 | `scenario/scn5/mancfg/success.man` |
| `.man` | RSA4096, mission/mancfg | 6 | 0 | 49–565 | `mission/mancfg/misi003.man` |
| `.man` | RSA4096, scenario/scn1 | 2 | 0 | 138–154 | `scenario/scn1/mancfg/secondstrike.man` |
| `.man` | RSA4096, scenario/scn3 | 1 | 0 | 111–111 | `scenario/scn3/mancfg/unit.man` |
| `.man` | RSA4096, scenario/scn6 | 1 | 0 | 46–46 | `scenario/scn6/mancfg/command_unit.man` |
| `.cfg` | RSA4096, help/config | 41 | 0 | 31–6961 | `help/config/buildings/buildings.cfg` |
| `.cfg` | обычный текст | 2 | 0 | 117–210 | `hero.cfg` |
| `.cfg` | RSA4096, menu | 1 | 1 | 156–156 | `menu/menu.cfg` |
| `.anim` | сигнатура \x00\x00\x00\x00 | 37 | 1 | 235–4316 | `campaign/map/realm/map01.anim` |
| `.dsc` | RSA4096, descr/forms | 8 | 0 | 999–2767 | `descr/forms/tribe0.dsc` |
| `.dsc` | RSA4096, descr/tribe | 8 | 7 | 1453–1609 | `descr/tribe/tribe0.dsc` |
| `.pic` | mhwanh v4, палитра 256 цветов | 10 | 0 | 18567–18567 | `map/netgame/1.pic` |
| `.sp1` | SPN | 5 | 0 | 2285–3255 | `8/glmoon.sp1` |
| `.sp1` | SPR1 | 2 | 2 | 550–629 | `8/bird1.sp1` |
| `.sp1` | SPR2 | 1 | 0 | 1384–1384 | `8/apointer.sp1` |
| `.sp1` | SPR3 | 1 | 0 | 242359–242359 | `bldanims/new/x.sp1` |
| `.dat` | двоичный, campaign | 1 | 1 | 550831–550831 | `campaign/init.dat` |
| `.dat` | двоичный, scenario/scn1 | 1 | 0 | 12907–12907 | `scenario/scn1/init.dat` |
| `.dat` | двоичный, scenario/scn2 | 1 | 0 | 50564–50564 | `scenario/scn2/init.dat` |
| `.dat` | двоичный, scenario/scn3 | 1 | 0 | 151018–151018 | `scenario/scn3/init.dat` |
| `.dat` | двоичный, scenario/scn4 | 1 | 0 | 68680–68680 | `scenario/scn4/init.dat` |
| `.dat` | двоичный, scenario/scn5 | 1 | 0 | 79345–79345 | `scenario/scn5/init.dat` |
| `.dat` | двоичный, scenario/scn6 | 1 | 0 | 20451–20451 | `scenario/scn6/init.dat` |
| `.dat` | двоичный, scenario/scn7 | 1 | 0 | 266658–266658 | `scenario/scn7/init.dat` |
| `.dat` | двоичный, scenario/scn8 | 1 | 0 | 65809–65809 | `scenario/scn8/init.dat` |
| `.mft` | MVOSFONT v1 | 7 | 4 | 20123–44584 | `fonts/big_black.mft` |
| `.mft` | MVOSFONT v2 | 2 | 1 | 27486–46496 | `fonts/big_1pix.mft` |
| `.sdb` | сигнатура \x99\x06\x00\x00 | 5 | 1 | 122878–135574 | `locale/english.sdb` |
| `.sdb` | сигнатура \x9e\x06\x00\x00 | 1 | 0 | 133742–133742 | `locale/french.sdb` |
| `(нет)` | обычный текст | 2 | 0 | 5–5 | `8/anim/Green` |
| `.pal` | mhwanh v4, палитра 256 цветов | 1 | 0 | 15680–15680 | `teamh/thfont.pal` |
| `.ico` | сигнатура \x00\x00\x01\x00 | 1 | 0 | 3262–3262 | `theocracy.ico` |

Наблюдения ❓:
- **RSA4096** — общий контейнер для `.txt`, `.idx`, `.man`, `.dsc`, `.drn` и части `.cfg` (help, menu): 7 байт «RSA4096», дальше непечатаемый текст. У `descr/tribe/tribe0.dsc` и `tribe4.dsc` байт 8 отличается ровно на `0x04` (= `'0'^'4'`) — похоже на XOR с ключом, зависящим от позиции. Один загрузчик (расшифровка) закроет ~4400 файлов; разбор содержимого после расшифровки — по назначению (скрипты, тексты, индексы).
- **mhwanh** — `.raw`, `.pic`, `.pal`: заголовок 32 байта (big-endian: версия 4, ширина, высота, число цветов палитры, DPI, …), палитра RGB, пиксели 8 бит; размер всех файлов сходится с `32 + 3·цветов + ширина·высота`. Хвост заголовка у части файлов — DPI (72/96/200/300…) и мусор памяти. Один загрузчик на все три расширения.
- **Спрайты**: `.sp0` (SPR\0, SPR3), `.sp1` (SPR1/SPR2/SPR3 или SPN!), `.spn` (SPN) — `.sp1` не однородно: часть файлов — SPN.
- **`.cfg`** — два формата: открытый текст (числа) и RSA4096.
- **`.dat`** — `init.dat`: в Prophecy один (`data/campaign/init.dat`); в начале значения вида 0x0889xxxx — похоже на сырые указатели.

## Записи `prophecy-files.txt`, которые не являются ресурсами игры

Правила — `out/loaders/src/registry.ts` (`nonResourceReason`).

| путь | причина |
|---|---|
| `/cdimage/disc2.mdf` | образ диска: игра проверяет наличие CD (защита/CD-audio), данных не грузит |
| `/dev/cdrom` | устройство (CD-привод, звук) — не файл |
| `/dev/dsp` | устройство (CD-привод, звук) — не файл |
| `/etc/cdtracks.txt` | таблица CD-дорожек для эмуляции CD-audio в эталоне (этап 0), не файл игры |
| `/etc/ld.so.cache` | кэш динамического компоновщика — среда эталона |
| `/lib/libc.so.6` | системная библиотека (libc, X11) — среда эталона |
| `/lib/libdl.so.2` | системная библиотека (libc, X11) — среда эталона |
| `/lib/libm.so.6` | системная библиотека (libc, X11) — среда эталона |
| `/lib/libpthread.so.0` | системная библиотека (libc, X11) — среда эталона |
| `/mnt/cdrom/cd.key` | метка/ключ диска для проверки CD (9 байт "Theocracy"), не ресурс |
| `/usr/X11R6/lib/libICE.so.6` | системная библиотека (libc, X11) — среда эталона |
| `/usr/X11R6/lib/libSM.so.6` | системная библиотека (libc, X11) — среда эталона |
| `/usr/X11R6/lib/libX11.so.6` | системная библиотека (libc, X11) — среда эталона |
| `/usr/X11R6/lib/libXext.so.6` | системная библиотека (libc, X11) — среда эталона |
| `/usr/X11R6/lib/libXmu.so.6` | системная библиотека (libc, X11) — среда эталона |
| `/usr/X11R6/lib/libXt.so.6` | системная библиотека (libc, X11) — среда эталона |
| `/usr/local/lib/dspshim.so` | наша подменная библиотека эталона (этап 0), не файл игры |
| `gmon.out` | профиль gprof, пишется при выходе — служебный файл эталона |
| `libmvos.so` | библиотека движка/игры (libmvos*, libsmpeg) — код, не данные |
| `libmvos_keyboard_x.so` | библиотека движка/игры (libmvos*, libsmpeg) — код, не данные |
| `libmvos_mouse_x.so` | библиотека движка/игры (libmvos*, libsmpeg) — код, не данные |
| `libmvos_pointer_x.so` | библиотека движка/игры (libmvos*, libsmpeg) — код, не данные |
| `libmvos_vvc_x.so` | библиотека движка/игры (libmvos*, libsmpeg) — код, не данные |
| `libsmpeg.so` | библиотека движка/игры (libmvos*, libsmpeg) — код, не данные |
| `mvos.log` | журнал движка — пишется игрой |
| `save/save00.tsg` | сохранение — создаёт сама игра; формат сохранений — отдельная задача, не ресурс данных |

Ресурсы вне `data/`: `mvos.cfg` — ini-файл движка (`[vmachine] directx=yes`, `[game] language=english`), нужен (язык → `data/locale/<язык>.sdb`).
