# Копия игры из Steam: подходит

Проверено 2026-12-27 на архиве `Theocracy.zip` (615 МБ) и на той же копии, распакованной в папку.

- **Порт её принимает** и zip-файлом, и папкой. В браузере прошли: импорт, главный экран, Prophecy, первые сутки, сохранение,
  перезагрузка страницы, загрузка. Дальше первых суток на этой копии не играли.
- **Игра та же.** Из 7204 файлов CD-версии совпали 7183. Числа баланса, карты и английские тексты не тронуты.
- **Шрифты** изменены: добавлены польские буквы. На экране разница одна: в главном меню буква «s» сдвинута на пиксель. Заставка, провинция
  и карта Realm совпали с CD-версией точка в точку.
- **Музыка** лежит файлами, `music/Track02…08.flac`. Это те же семь дорожек в том же порядке; третья длиннее (6:14 вместо 2:07).
  Порт их берёт и играет.
- **Ролики** те же, но сжаты лучше, а ролики уроков крупнее (480×360 вместо 352×240). Проверены заставки `logo` и `intro` и урок 1 с субтитрами.
  Нет только заставки Ubisoft: порт её пропускает.
- **Лишнее не мешает:** польский язык, лаунчер, библиотеки Steam. Порт показывает английский.
- **Исправлено в порте:** музыка файлами теперь берётся и из zip (раньше только из папки); звуки игры больше не принимаются за
  музыку; список обязательных файлов стал полным.
- **Осталось:** послушать музыку и посмотреть остальные ролики. Это лучше сделать вам.

**Как играть с этой копией:** на странице игры указать папку установки Steam или её zip.

## Подробности

**Шрифты.** Все 9 изменённых `.mft` порт разбирает без ошибок. Латиница, цифры и знаки (коды до 0x80) совпали попиксельно, кроме «s» в
`menu.mft`. Другие коды от 0x8C: там польские буквы вместо прежних, английскому они не нужны. Единственное место в английской справке —
один символ в `provincen2.txt`. В `small_1pix.mft` и `big_1pix.mft` чуть другие три цвета палитр (одни и те же в обоих); `big_1pix.mft` порт не
использует. Кадровые тесты порта против оригинала (меню, панели, окна
миссий, справка), запущенные на файлах Steam: 211 из 218 прошли, 7 не прошли — все на главном меню, из-за той же «s». Обычные тесты
порта идут на CD-версии, их это не касается.

**Музыка.** Сверено по огибающей громкости: каждая дорожка Steam похожа на нашу с тем же номером (0,90–0,99), на остальные — нет (до 0,31).
Записи не побитно те же, поэтому порт пишет «не совпала (играет)». Дорожки 2 и 4–7 короче на 2 с, восьмая на 2 с длиннее. Хранятся
как есть, 124 МБ.

**Ролики.** MPEG-1, 24 кадра/с, как на CD; длительность отличается не больше чем на 0,2 с. `movie/start.mpg` и `movie/scenario/briefing*.mpg`
порт не берёт; они есть и на CD, briefing — ролики сценариев кампании, назначение `start` не проверялось ❓.

**Только обязательные файлы** (1970 из этой копии): партия в браузере прошла.

**Партия папкой:** те же шаги, что ниже для zip; импорт 14 с против 40 с.

<!-- ниже — вывод check-steam.ts, перезаписывается -->

# Проверка копии игры: Steam, zip

2026-12-27, файл «Theocracy.zip». Скрипт — `stages/106-release-prep/src/check-steam.ts`.

## Итог: годится для порта

- Все обязательные файлы на месте, но 6 из 1970 — другой версии: порт их примет, поведение может отличаться.
- Браузер: импорт, главный экран, Prophecy, первые сутки, сохранение, загрузка, музыка и ролики (если есть) — прошли.

## Сверка с CD-версией (манифест этапа 0)

- Корень игры: папка «Theocracy»; раскрытие: zip (Theocracy.zip).
- Совпало файлов: 7183 из 7204; обязательных для Prophecy: 1964 из 1970.
- Другой регистр имён: 0 (порту не мешает). Файлов вне корня игры: 0.

**Не хватает: 10**

- данные, которых порт не требует (сценарии, мультиплеер, другие языки и прочее) — 2
  - `data/8/anim/Green`
  - `data/anim/Green`
- программа, лаунчер, библиотеки, защита — 6
  - `Setup.exe`
  - `_TEMP/%W32INST_PATH_%`
  - `splsh16.bmp`
  - `splsh256.bmp`
  - `theocracy.exe`
  - `theocracy.icd`
- сохранения и настройки — 1
  - `save/Green`
- прочее — 1
  - `ReadME.txt`

**Изменены: 11**

- обязательный для Prophecy — 6 **(важно)**
  - `data/fonts/big_black.mft`
  - `data/fonts/menu.mft`
  - `data/fonts/play.mft`
  - `data/fonts/small_1pix.mft`
  - `data/fonts/small_black.mft`
  - `data/fonts/small_red.mft`
- данные, которых порт не требует (сценарии, мультиплеер, другие языки и прочее) — 3
  - `data/fonts/big_1pix.mft`
  - `data/fonts/big_white.mft`
  - `data/teamh/thfont.mft`
- программа, лаунчер, библиотеки, защита — 1
  - `server.exe`
- сохранения и настройки — 1
  - `servers.txt`

**Лишние: 709**

- нужен порту, но не обязателен (звуки, справка, титры, туториал, анимации карт) — 542
  - `data/credits/deark.exe`
  - `data/credits/polish.raw`
  - `data/help/texts/polish/buildings/buildings/barracks.txt`
  - `data/help/texts/polish/buildings/buildings/barracksn.txt`
  - `data/help/texts/polish/buildings/buildings/education.txt`
  - `data/help/texts/polish/buildings/buildings/educationn.txt` — содержимое как у data/scenario/scn8/mancfg/misi000.man
  - `data/help/texts/polish/buildings/buildings/farms.txt`
  - `data/help/texts/polish/buildings/buildings/farmsn.txt`
  - `data/help/texts/polish/buildings/buildings/fhut.txt`
  - `data/help/texts/polish/buildings/buildings/fhutn.txt`
  - `data/help/texts/polish/buildings/buildings/hall.txt`
  - `data/help/texts/polish/buildings/buildings/halln.txt`
  - `data/help/texts/polish/buildings/buildings/hospitals.txt`
  - `data/help/texts/polish/buildings/buildings/hospitalsn.txt`
  - `data/help/texts/polish/buildings/buildings/jaglair.txt`
  - `data/help/texts/polish/buildings/buildings/jaglairn.txt`
  - `data/help/texts/polish/buildings/buildings/jewelry.txt`
  - `data/help/texts/polish/buildings/buildings/jewelryn.txt`
  - `data/help/texts/polish/buildings/buildings/lamalair.txt`
  - `data/help/texts/polish/buildings/buildings/lamalairn.txt`
  - `data/help/texts/polish/buildings/buildings/lbarracks.txt`
  - `data/help/texts/polish/buildings/buildings/lbarracksn.txt`
  - `data/help/texts/polish/buildings/buildings/lhospital.txt`
  - `data/help/texts/polish/buildings/buildings/lhospitaln.txt`
  - `data/help/texts/polish/buildings/buildings/lscools.txt`
  - `data/help/texts/polish/buildings/buildings/lscoolsn.txt`
  - `data/help/texts/polish/buildings/buildings/lstore.txt`
  - `data/help/texts/polish/buildings/buildings/lumber.txt`
  - `data/help/texts/polish/buildings/buildings/lumbern.txt`
  - `data/help/texts/polish/buildings/buildings/mbarracks.txt`
  - `data/help/texts/polish/buildings/buildings/mbarracksn.txt`
  - `data/help/texts/polish/buildings/buildings/mhospital.txt`
  - `data/help/texts/polish/buildings/buildings/mhospitaln.txt`
  - `data/help/texts/polish/buildings/buildings/mscools.txt`
  - `data/help/texts/polish/buildings/buildings/mscoolsn.txt`
  - `data/help/texts/polish/buildings/buildings/mstore.txt`
  - `data/help/texts/polish/buildings/buildings/palace.txt`
  - `data/help/texts/polish/buildings/buildings/palacen.txt`
  - `data/help/texts/polish/buildings/buildings/prod.txt`
  - `data/help/texts/polish/buildings/buildings/provstore.txt`
  - … и ещё 502 (в JSON)
- данные, которых порт не требует (сценарии, мультиплеер, другие языки и прочее) — 111
  - `data/locale/polish.sdb`
  - `data/map/netgame/polish/1.drn`
  - `data/map/netgame/polish/10.drn`
  - `data/map/netgame/polish/2.drn`
  - `data/map/netgame/polish/3.drn`
  - `data/map/netgame/polish/4.drn`
  - `data/map/netgame/polish/5.drn`
  - `data/map/netgame/polish/6.drn`
  - `data/map/netgame/polish/7.drn`
  - `data/map/netgame/polish/8.drn`
  - `data/map/netgame/polish/9.drn`
  - `data/mission/text/polish/go_aztec.txt`
  - `data/mission/text/polish/go_spain.txt`
  - `data/mission/text/polish/go_win.txt`
  - `data/mission/text/polish/info001_0.txt`
  - `data/mission/text/polish/info002_0.txt`
  - `data/mission/text/polish/info003_0.txt`
  - `data/mission/text/polish/info006_0.txt`
  - `data/mission/text/polish/info007_0.txt`
  - `data/mission/text/polish/info011_0.txt`
  - `data/mission/text/polish/info_spain_1.txt`
  - `data/mission/text/polish/misi000f.txt`
  - `data/mission/text/polish/misi000s.txt`
  - `data/mission/text/polish/misi001e.txt`
  - `data/mission/text/polish/misi001e_.txt`
  - `data/mission/text/polish/misi001f.txt`
  - `data/mission/text/polish/misi001f_.txt`
  - `data/mission/text/polish/misi001s.txt`
  - `data/mission/text/polish/misi001s_.txt`
  - `data/mission/text/polish/misi002e.txt`
  - `data/mission/text/polish/misi002e_.txt`
  - `data/mission/text/polish/misi002f.txt`
  - `data/mission/text/polish/misi002f_.txt`
  - `data/mission/text/polish/misi002s.txt`
  - `data/mission/text/polish/misi002s_.txt`
  - `data/mission/text/polish/misi003e.txt`
  - `data/mission/text/polish/misi003f.txt`
  - `data/mission/text/polish/misi003s.txt`
  - `data/mission/text/polish/misi004e.txt`
  - `data/mission/text/polish/misi004f.txt`
  - … и ещё 71 (в JSON)
- программа, лаунчер, библиотеки, защита — 8
  - `config.exe`
  - `ddraw.dll`
  - `dinput.dll`
  - `steam_api.dll`
  - `theocracy-0.6.85.exe`
  - `theocracy-0.6.85.exe.manifest`
  - `theocracyfix.dll`
  - `winmm.dll`
- сохранения и настройки — 1
  - `mvosf.log`
- музыка, ролики, образы — 33
  - `movie/armory.mpg`
  - `movie/dragon.mpg`
  - `movie/end.mpg`
  - `movie/intro.mpg`
  - `movie/josda.mpg`
  - `movie/logo.mpg`
  - `movie/scenario/briefing1.mpg`
  - `movie/scenario/briefing2.mpg`
  - `movie/scenario/briefing3.mpg`
  - `movie/scenario/briefing4.mpg`
  - `movie/scenario/briefing5.mpg`
  - `movie/scenario/briefing6.mpg`
  - `movie/scenario/briefing61.mpg`
  - `movie/scenario/briefing7.mpg`
  - `movie/scenario/briefing8.mpg`
  - `movie/scroll.mpg`
  - `movie/spain.mpg`
  - `movie/start.mpg`
  - `movie/tutorial/tutorial1.mpg`
  - `movie/tutorial/tutorial2.mpg`
  - `movie/tutorial/tutorial3.mpg`
  - `movie/tutorial/tutorial4.mpg`
  - `movie/tutorial/tutorial5.mpg`
  - `movie/tutorial/tutorial6.mpg`
  - `movie/tutorial/tutorial7.mpg`
  - `movie/tworings.mpg`
  - `music/Track02.flac`
  - `music/Track03.flac`
  - `music/Track04.flac`
  - `music/Track05.flac`
  - `music/Track06.flac`
  - `music/Track07.flac`
  - `music/Track08.flac`
- прочее — 14
  - `border.png`
  - `Licenses/cnc-ddraw.txt`
  - `Licenses/dinputto8.txt`
  - `Licenses/Direct-WinMM.txt`
  - `Licenses/dxwrapper.txt`
  - `Licenses/ModUtils.txt`
  - `Licenses/SafetyHook.txt`
  - `movie/scenario/readme.txt` — содержимое как у CD2: movie/scenario/readme.txt
  - `movie/tutorial/readme.txt` — содержимое как у CD2: movie/tutorial/readme.txt
  - `Shaders/bilinear.glsl`
  - `Shaders/fsr.glsl`
  - `Shaders/fsr.glsl.pass1`
  - `Shaders/pixellate.glsl`
  - `Theocracy Manual.pdf`

## Версия и язык

- Язык в `mvos.cfg`: english; строки: english, french, german, italian, magyar, polish, spanish; тексты миссий: english, french, german, italian, magyar, polish, spanish. Порт показывает английский.
- ReadMe: версии не видно.
- `config.exe`: собран 2026-11-20, версия файла не указана.
- `data/credits/deark.exe`: собран 2026-06-10, версия файла 1.7.3.0.
- `server.exe`: собран 2000-02-23, версия файла не указана.
- `theocracy-0.6.85.exe`: собран 2000-04-10, версия файла не указана.
- Следы магазина: `steam_api.dll`.

## Музыка

Порт возьмёт дорожки: 2 (другая), 3 (другая), 4 (другая), 5 (другая), 6 (другая), 7 (другая), 8 (другая) из 2–8.
Строка порта: «музыка: принято дорожек 7 (2, 3, 4, 5, 6, 7, 8), совпали побитно 0».
Звуков игры (`data/sounds`): 140.

| Файл | Что это | Размер | Порт |
|---|---|---|---|
| `music/Track02.flac` | звук FLAC | 22.9 МБ | возьмёт как дорожку 2 (другая запись: длина 10843308 отсчётов, ждали 10930332) |
| `music/Track03.flac` | звук FLAC | 31.3 МБ | возьмёт как дорожку 3 (другая запись: длина 16487520 отсчётов, ждали 5620104) |
| `music/Track04.flac` | звук FLAC | 13.0 МБ | возьмёт как дорожку 4 (другая запись: длина 7334124 отсчётов, ждали 7422324) |
| `music/Track05.flac` | звук FLAC | 20.3 МБ | возьмёт как дорожку 5 (другая запись: длина 12603192 отсчётов, ждали 12691392) |
| `music/Track06.flac` | звук FLAC | 8.2 МБ | возьмёт как дорожку 6 (другая запись: длина 5473692 отсчётов, ждали 5561304) |
| `music/Track07.flac` | звук FLAC | 9.7 МБ | возьмёт как дорожку 7 (другая запись: длина 4686360 отсчётов, ждали 4774560) |
| `music/Track08.flac` | звук FLAC | 18.7 МБ | возьмёт как дорожку 8 (другая запись: длина 10982664 отсчётов, ждали 10895052) |

## Ролики

Порт возьмёт: 16 из 17, другой версии: logo, intro, josda, scroll, dragon, armory, tworings, spain, end, tutorial1, tutorial2, tutorial3, tutorial4, tutorial5, tutorial6, tutorial7. Нет: ubi_logo.

| Файл | Что это | Размер | Порт |
|---|---|---|---|
| `movie/armory.mpg` | видео MPEG | 11.1 МБ | возьмёт как ролик «armory» |
| `movie/dragon.mpg` | видео MPEG | 12.6 МБ | возьмёт как ролик «dragon» |
| `movie/end.mpg` | видео MPEG | 24.0 МБ | возьмёт как ролик «end» |
| `movie/intro.mpg` | видео MPEG | 14.2 МБ | возьмёт как ролик «intro» |
| `movie/josda.mpg` | видео MPEG | 11.7 МБ | возьмёт как ролик «josda» |
| `movie/logo.mpg` | видео MPEG | 4.4 МБ | возьмёт как ролик «logo» |
| `movie/scenario/briefing1.mpg` | видео MPEG | 12.2 МБ | не возьмёт: порт берёт только movie/<имя>.mpg с именами роликов оригинала |
| `movie/scenario/briefing2.mpg` | видео MPEG | 7.5 МБ | не возьмёт: порт берёт только movie/<имя>.mpg с именами роликов оригинала |
| `movie/scenario/briefing3.mpg` | видео MPEG | 9.0 МБ | не возьмёт: порт берёт только movie/<имя>.mpg с именами роликов оригинала |
| `movie/scenario/briefing4.mpg` | видео MPEG | 12.8 МБ | не возьмёт: порт берёт только movie/<имя>.mpg с именами роликов оригинала |
| `movie/scenario/briefing5.mpg` | видео MPEG | 19.9 МБ | не возьмёт: порт берёт только movie/<имя>.mpg с именами роликов оригинала |
| `movie/scenario/briefing6.mpg` | видео MPEG | 5.4 МБ | не возьмёт: порт берёт только movie/<имя>.mpg с именами роликов оригинала |
| `movie/scenario/briefing61.mpg` | видео MPEG | 9.2 МБ | не возьмёт: порт берёт только movie/<имя>.mpg с именами роликов оригинала |
| `movie/scenario/briefing7.mpg` | видео MPEG | 10.5 МБ | не возьмёт: порт берёт только movie/<имя>.mpg с именами роликов оригинала |
| `movie/scenario/briefing8.mpg` | видео MPEG | 13.2 МБ | не возьмёт: порт берёт только movie/<имя>.mpg с именами роликов оригинала |
| `movie/scroll.mpg` | видео MPEG | 8.4 МБ | возьмёт как ролик «scroll» |
| `movie/spain.mpg` | видео MPEG | 11.6 МБ | возьмёт как ролик «spain» |
| `movie/start.mpg` | видео MPEG | 8.8 МБ | не возьмёт: порт берёт только movie/<имя>.mpg с именами роликов оригинала |
| `movie/tutorial/tutorial1.mpg` | видео MPEG | 9.2 МБ | возьмёт как ролик «tutorial1» |
| `movie/tutorial/tutorial2.mpg` | видео MPEG | 18.6 МБ | возьмёт как ролик «tutorial2» |
| `movie/tutorial/tutorial3.mpg` | видео MPEG | 50.0 МБ | возьмёт как ролик «tutorial3» |
| `movie/tutorial/tutorial4.mpg` | видео MPEG | 26.6 МБ | возьмёт как ролик «tutorial4» |
| `movie/tutorial/tutorial5.mpg` | видео MPEG | 36.2 МБ | возьмёт как ролик «tutorial5» |
| `movie/tutorial/tutorial6.mpg` | видео MPEG | 9.0 МБ | возьмёт как ролик «tutorial6» |
| `movie/tutorial/tutorial7.mpg` | видео MPEG | 31.4 МБ | возьмёт как ролик «tutorial7» |
| `movie/tworings.mpg` | видео MPEG | 8.7 МБ | возьмёт как ролик «tworings» |

## Образы и архивы внутри

| Файл | Что это | Размер | Порт |
|---|---|---|---|
| `Theocracy.zip` | архив zip | 586.6 МБ | порт раскрывает его сам |

## Проверка в браузере

- импорт (файл): обязательных 1964 из 1970 совпали, 40 с
- главный экран открылся
- Prophecy: провинция и карта Realm открылись
- музыка: дорожки 2, 3, 4, 5, 6, 7, 8; на карте Realm играет 8
- время идёт: прошло суток 1
- сохранение записано: «1419/07/05»
- загрузка после перезагрузки страницы: та же дата
- ролики: в копии 16; при старте показаны logo, intro (ubi_logo нет — пропущен)
- урок 1: ролик 480×360 играет, субтитры идут
- готово: ошибок страницы нет
