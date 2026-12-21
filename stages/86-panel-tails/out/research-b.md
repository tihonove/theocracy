# Этап 86, часть Б — звук нажатия у кнопок, не разобранных этапом 83

Ошибка этапа 83 (замечание 54): порт давал звук нажатия (button1 на сервере интерфейса, srv 0) каждой кнопке, а у оригинала
`cVOAButton::Press` (libmvos 0x46570) звучит, только если кнопке задан сервер звука `SetSoundSrv` (+0xcc). Все пять
конструкторов cVOAButton (libmvos 0x44fb0, 0x45310, 0x45610, 0x45910, 0x45c10) ставят +0xcc = 0 📖. Сервер задают:
явный вызов `SetSoundSrv` для объекта кнопки или конструкторы-обёртки с сэмплом и сервером — `cTextButton` 0x816e3d0,
`cDButton` 0x816db60, `cVOTextedButton`, `cVOTextedButtonHelp`, `cVOExitButton`, `cVOBattleButton` (а их «короткие»
перегрузки 0x816dde0 / 0x816d9b0 — без сервера). Этап 83 разобрал панели провинции; здесь — остаток его списка
(`stages/83-feedback-20/out/research-54.md`, §3 «❓» и «Кандидаты вне таблицы»).

**Итог.** Без сервера звука, а в порте со звуком нажатия были: Governor панели дворца, Settings и Diplomacy верхней полосы
Realm, флажки и радио окна Settings, Exit и Limit окна Province Info, кнопка письма Realm, кнопки Transportation Panel
(кроме Exit и ящиков), строи и шаблоны TeamHandler. Исправлено в сторону оригинала (`port/src/app/sound.ts`,
`SILENT_BUTTONS`); звук — слой «вид», симуляция и команды не менялись; классика и веб-режим — один путь оболочки.
Ceremony и Sacrifice пирамиды сервер звука имеют (как и было в порте).

Пометки: ✅ сверено на эталоне (запись `b86-sound-1`, §2), 📖 только по коду, ❓ предположение.
Код: libmvos — `work/1-code-map/decomp/libmvos.so.0.9/cVOAButton.c`, игра — `work/4-balance/readable/theocracy.real/`.

## 1. Таблица

«Звуков на щелчок» — запусков сэмплов от одного щелчка мышью (ev=play журнала). button1 srv 0 — звук нажатия.

| Кнопка порта | Класс / функция оригинала | SetSoundSrv | Звуков на щелчок у оригинала | В порте было | Стало | Пометка |
|---|---|---|---|---|---|---|
| `bld-governor` (дворец, 0xdf) | cVOBldPalace +0x530 (ctor 0x80ecb…; vslot6 только подключает) | нет (в классе один вызов — Upgrade +0x620) | 1: governor.wav (Notify 0xdf → FUN_081a3000(…, 0x1a)) | 2: button1 srv 0 + governor.wav | 1: governor.wav | ✅ b86-sound-1 |
| `bld-upgrade` (дворец, 0xe7) | cVOBldPalace +0x620 | есть (ctor) | 2: button1 + governor.wav | 2 | 2 | 📖 (этап 83) |
| `bld-ceremony` (пирамида, 0xe8) | cVOBldPyramid +0x530 | есть: vslot6 при подключении (`SetSoundSrv`, `SetSample(button1)`) — до подключения кнопки не видно | 2: button1 + fopap.wav (Notify 0xe8, FUN_081a3000(…, 0x19)) | 2 | 2 | 📖 |
| `bld-sacrifice` (пирамида, 0xe9) | cVOBldPyramid +0x620 | есть: vslot6 при подключении | 1: button1 | 1 | 1 | 📖 |
| Realm: `exit`, `save`, `info`, `storage` | cRealmMenu 0x8190620: +0x554, +0x824, +0x734, +0x644 | есть | 1: button1 srv 0 | 1 | 1 | ✅ (info, storage — контроль b86-sound-1) |
| Realm: `settings` (x 0x85, 0xb) | cRealmMenu +0xa04 | нет | 0 | 1 | 0 | ✅ b86-sound-1 |
| Realm: `diplomacy` (x 0xe1, 10) | cRealmMenu +0x914 | нет | 0 | 1 | 0 | ✅ b86-sound-1 |
| Realm: `pause` | cVOTime FUN_081ae4d0 | есть | timeButton (этап 60) | — | не менял | 📖 |
| Realm: `letter` (кнопка письма) | cVOMsgBar::cVOLetterButton ctor 0x818ed70 (cVOMsgBar +0xb8) | нет (в cVOMsgBar ни одного вызова) | 0 | 1 | 0 | 📖 |
| Settings: `set-ok` | cOptionsPanel FUN_08166950 +0x4e0 | есть | 1 | 1 | 1 | ✅ b86-sound-1 |
| Settings: `set-trap` (msg 5), `set-cd` (msg 6) | FUN_08166950 +0x80, +0x170 | нет | 0 | 1 | 0 | ✅ b86-sound-1 |
| Settings: `set-msg-*` (радио сообщений) | cVOMessageSet: cVORadioB из трёх cVOAButton (FUN_08166950) | нет | 0 | 1 | 0 | ✅ b86-sound-1 (одна кнопка) |
| Diplomacy: `dip-act-*` | cDButton 0x816db60 (с сэмплом и сервером) | есть | 1 | 1 | 1 | 📖 |
| Diplomacy: `dip-tribe-*` | cVOTribeButton +0x78 — SetSoundSrv в ctor cVODiplomacy | есть | 1 | 1 | 1 | 📖 |
| Diplomacy: `dip-close`, `dip-ok`, `dip-cancel`, `dip-answer-ok` | cCloseButton / cOKButton / cCancelButton / cYesButton / cNoButton → cTextButton 0x816e3d0 | есть | 1 | 1 | 1 | ✅ dip-close b86-sound-1; прочие 📖 |
| Diplomacy: `dip-j-up` / `dip-j-down` | FUN_0816f7f0 | есть | 1 | 1 | 1 | 📖 |
| Province Info: `info-ok` (Exit, 0x800), `info-limit` (0x801) | FUN_0807b7e0 (кнопки — локальные объекты цикла окна) | нет (в функции ни одного вызова) | 0 | 1 | 0 | ✅ b86-sound-1 |
| Province Info: `info-governor` | FUN_0807b7e0 0x802 | нет | 0 | 0 (этап 83) | 0 | 📖 |
| Storage Limit: `sto-ok`, ящики `sto-up/down-*` | FUN_081ac4b0 +0x168 (Ok 0x2a); cVOValueBox FUN_08080160 | есть | 1 | 1 | 1 | 📖 |
| Transportation: `trade-exit` | FUN_08196c70, cVOAButton (0x12c, 0x1dd) | есть | 1 | 1 | 1 | 📖 |
| Transportation: `trade-up/down-*` | cVOValueBox FUN_08080160 | есть | 1 | 1 | 1 | 📖 |
| Transportation: `trade-pinfo`, `trade-pinfo2` | Tharm0 +0x80 (msg 0x2bcc) | нет | 0 | 1 | 0 | 📖 |
| Transportation: `trade-dump-*`, `trade-price1/2`, `trade-eat1/2`, `trade-here-*`, `trade-there-*` | FUN_08196c70: Tharm1 (0x6f + i), Tharm2 | нет (в функции один вызов — Exit; в cTradeVO* — ни одного) | 0 | 1 | 0 | 📖 |
| Caravan Command: `unitcmd-*`, `unitcmd-cancel` | FUN_081ab710 (cBigMap) | есть (все пять) | 1 | 1 | 1 | 📖 |
| TeamHandler: `th-exit` | FUN_08180230, local_1c4 | есть | 1 | 1 | 1 | 📖 |
| TeamHandler: `th-form0…3` | FUN_08180230: 4 × cVOAButton в cVORadioB | нет | 0 | 1 | 0 | 📖 |
| TeamHandler: `th-tpl0…5` | FUN_08180230: 6 × cVOADefButton | нет (в cVOADefButton / cVORadioB вызовов нет) | 0 | 1 | 0 | 📖 |
| Message History: `msghist-ok` | cVOExitButton (FUN_0818f030) | есть (ctor) | 1 | 1 | 1 | 📖 |
| Окна-сообщения: Pause `pause-resume` | cVOResumeButt (FUN_080ff010) | есть | 1 | 1 | 1 | 📖 |
| Окна-сообщения: выход `exit-*`, подтверждения `confirm-*` | cVOExit, cVOProvExit, cConfirmVO | есть (2/2, 5/5, 2/2) | 1 | 1 | 1 | 📖 |
| Окна-сообщения: итоги боя `bstat-ok` | cVOBattleStat | есть | 1 | 1 | 1 | 📖 |
| Окна миссий, Load/Save, cVOMessageBox | cVOMissionInfo 4/4, cVOMissionObjective 1/1, cVOLoadSaveReq, cVOMessageBox 4/4 | есть | 1 | 1 | 1 | 📖 |

Кандидаты валидатора этапа 83 вне таблицы:
- `cVOMsgBar` — три кнопки (FUN_0818d7b0, сообщения 1…3) окна писем cLetterReq: без сервера 📖; в порте этого окна нет
  (письма — окно Message History, этап 68).
- `cVOSidePanelSwitch` (ctor 0x80bf220, без сервера) — ссылок на конструктор в декомпиляте нет; переключатель боковой
  панели порта — `prov-sp` (FUN_080bc060, без сервера; тишина с этапа 83).
- `cVOCharPanel` (кнопка 99, без сервера) — окна Character Info в порте нет (этап 69, `hotkeys.md`). Позже (слияние `main`): окно сделал этап 85 — Close `charpanel-close` и портрет `man-charinfo` тихие ✅ (эталон этапа 85), в `SILENT_BUTTONS`.
- `cBigMap` — Caravan Command и Storage Limit (выше); кнопка Cancel 0x1092 окна Storage Limit — без сервера, в порте кнопки нет.
- `_other/08190000-0819ffff.c` — Transportation Panel FUN_08196c70 (выше).

## 2. Запись эталона

Скрипт `src/b-sound-oracle.sh`, сценарий `src/b-sound-1.txt`. Команда: `out/run menu prophecy province <сценарий> --soundlog`,
под блокировкой. Запись — `work/86-panel-tails/runs/b86-sound-1/`, манифест — `out/oracle-b.sha256`.

Прогон 2026-12-21 (`--speed 1`, 40 с). Ниже — отметки сценария (`events.log`, с запуска), нажатие кнопки мыши (`down`)
и строки `ev=play`/`loop` журнала (`sound.log`; `ms` — часы игры, отстают от `events.log` на ~0,12 с). Окна открылись —
кадры `palace-panel`, `gov-after` (наместник куплен, кнопки Governor больше нет), `settings`, `set-cd` (флажок CD снят),
`set-msg`, `diplomacy`, `provinfo`, `info-limit` (окно Storage Limit поверх Province Info), `info-closed`, `storage-mode`.

| Действие (events.log) | down, с | Строки журнала эталона | Итог |
|---|---|---|---|
| дворец (320, 282) | 4,01 | `pf=84 loop srv=1 slider3` ×2 (выезд панели), `pf=85 ms=4019 play srv=1 button1` (выбор) | — |
| **Governor** (708, 467) | 6,20 | `pf=150 ms=6171 play srv=1 governor.wav` | **один** звук, button1 srv 0 нет ✅ |
| **Settings** полосы Realm (145, 13) | 11,44 | — | без звука ✅ |
| флажок CD Tracks (163, 293) | 13,64 | — | без звука ✅ |
| флажок Trap Mouse (163, 400) | 15,86 | — | без звука ✅ |
| радио сообщения (373, 173) | 17,91 | — | без звука ✅ |
| контроль: Ok Settings (396, 481) | 20,15 | `ms=20032 play srv=0 button1` | звук нажатия ✅ |
| **Diplomacy** полосы Realm (237, 13) | 22,20 | — | без звука ✅ |
| контроль: Close дипломатии (398, 462) | 24,41 | `ms=24293 play srv=0 button1` | звук нажатия ✅ |
| контроль: Info полосы Realm (185, 13) | 26,46 | `ms=26343 play srv=0 button1` | звук нажатия ✅ |
| своя провинция на карте (420, 355) | 28,52 | `ms=28394 play srv=1 button3` | щелчок по провинции (этап 60) |
| **Limit** Province Info (519, 14) | 30,74 | — | без звука ✅ |
| Escape (закрыть Storage Limit) | — | — | — |
| **Exit** Province Info (700, 14) | 34,67 | — | без звука ✅ |
| контроль: Storage полосы Realm (210, 13) | 36,85 | `ms=36728 play srv=0 button1` | звук нажатия ✅ |

Всё совпало с разбором по коду (§1). Порт до правки давал лишний button1 srv 0 на Governor, Settings, флажках, радио,
Diplomacy, Limit и Exit.

## 3. Порт после правки

`tests/feedback-86-b.test.ts` (Node, AppSession, ввод — события мыши, классика): список `buttonSounds` (тихие и со звуком)
и путь эталона — Governor; Realm: Settings, флажки, радио, Ok, Diplomacy, Close, Info, Limit и Exit Province Info,
Storage — число button1 srv 0 совпадает с эталоном (Governor: 0 и один governor.wav). Номера кадров не сверялись
(кадр эталона 33 мс, порта 83 мс).
