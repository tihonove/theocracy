# Музыка оригинала: как устроена (код)

Источник — дизассемблер и псевдокод `theocracy.real` (этап 4: `work/4-balance/theocracy.real.objdump`, `work/4-balance/readable`)
и `libmvos.so.0.9` (этап 1: `work/1-code-map/decomp/libmvos.so.0.9`, `objdump -d` библиотеки). Адреса без префикса —
`theocracy.real`; `libmvos+` — смещение в библиотеке. Метки: ✅ подтверждено эталоном (журнал CD, [`oracle-cdlog.md`](oracle-cdlog.md),
записи [`records/`](records/)), 📖 только по коду, ❓ предположение. Машинная таблица — [`music-table.json`](music-table.json)
(скрипт [`../src/extract.ts`](../src/extract.ts)) → `port/src/sound/music.gen.ts` ([`../src/gen_music.ts`](../src/gen_music.ts)).
Логика в порте — `port/src/sound/music.ts`, тесты — `port/tests/sound/music*.test.ts` (ссылаются на § ниже).

## 1. Привод: `cVCD` / `cCD_Linux` (libmvos) и ioctl

Глобальный `VCD` (`0x85984ac` в игре; `VM_GetVCD`) — `cCD_Linux`, vptr по `+0xc`, имя устройства по `+0x10` (`/dev/cdrom`).
Каждый метод **открывает устройство, делает один ioctl и закрывает** 📖 (`cCD_Linux.c`):

| слот vptr | метод | ioctl | аргумент / ответ |
|---|---|---|---|
| +0x08 | `GetCDInfo` `libmvos+0x91d70` | `CDROMREADTOCHDR` 0x5305 | первая/последняя дорожка → `+6/+8` |
| +0x0c | `Play_Real(t0, t1)` `+0x91c10` | `CDROMPLAYTRKIND` 0x5304 | `cdrom_ti {trk0 = t0, ind0 = 0, trk1 = t1, ind1 = 0}` |
| +0x14 | `Pause` `+0x91c80` | `CDROMPAUSE` 0x5301 | — |
| +0x18 | `Resume` `+0x91cd0` | `CDROMRESUME` 0x5302 | — |
| +0x1c | `Stop` `+0x91d20` | `CDROMSTOP` 0x5307 | — |
| +0x20 | `GetActualTrack` `+0x91de0` | `CDROMSUBCHNL` 0x530b | формат 2 (MSF); статус 0x11 (PLAY) или 0x12 (PAUSED) → номер дорожки, иначе **0** (0x13 COMPLETED, 0x15 NO_STATUS, ошибка) |
| +0x24 | `GetVolume` `+0x91e70` | `CDROMVOLREAD` 0x5313 | `channel0 << 8` |
| +0x28 | `SetVolume(u16 v)` `+0x91ec0` | `CDROMVOLCTRL` 0x530a | все 4 канала = `(v >> 8) & 0xff` |

`cVCD::Play(t)` `libmvos+0x805b0` = `GetCDInfo` + `Play_Real(t, t)` — **одна дорожка, без повтора** 📖 ✅ (в журнале эталона
`ev=tochdr`, затем `ev=play t0=t t1=t`). Повтор/цикл привод не делает — им занимается поток §5.

## 2. `cCDPlayer` (theocracy.real, `cCDPlayer.c`) — режимы и кто их ставит

Объект — глобальный `DAT_084c9764`, создаётся при старте (`cApplication.c:4624`), наследник `cThread`. Поля 📖:
`+0x18` режим, `+0x1c + k·0x18` список дорожек режима k (узлы `cCDTrackREF`, номер дорожки `+0xc`), `+0x7c` свой `cRandom`,
`+0x84` семафор, `+0x90` флажок CD Tracks.

**Списки** — конструктор `0x81a35a0` (узлы в хвост, порядок вставки) 📖 ✅:

| режим | дорожки | экран |
|---|---|---|
| 0 | [3] | меню |
| 1 | [8] | Realm |
| 2 | [6, 7] | бой в провинции, окно брифинга (MissionInfo_Show) |
| 3 | [2, 5] | провинция без боя |
| 4 | — | стоп |

**Конструктор:** режим 4, `VCD→Stop` (CDROMSTOP — первая строка журнала эталона ✅), CD Tracks = 1, ГСЧ (§7), запуск потока §5.

**`FUN_081a3a70(this, режим)`** 📖: режим тот же — ничего; иначе (под семафором) режим := новый; если CD Tracks вкл: режим 4 →
`VCD→Stop`, иначе выбор §3. Места вызова (`push $режим` перед `call`, все — **каждый кадр** цикла экрана после `EndRefresh`) 📖:

| режим | место вызова | функция | экран порта |
|---|---|---|---|
| 0 | 0x8130524 | `FUN_0812e980` главное меню | `menu` ✅ |
| 0 | 0x80668ff | `FUN_080663e0` экран сценариев (не Prophecy) | — |
| 1 | 0x81a7031 | `FUN_081a67a0` цикл Realm | `realm` ✅ |
| 2 | 0x820edf1 | `MissionInfo_Show` 0x820e7f0 — заставка Prophecy и брифинги миссий | `intro`, окна миссий ✅ (заставка) |
| 2 / 3 | 0x80bbe79 | `FUN_080bb590` цикл провинции: `vslot43` (hostilesPresent) ∨ `FUN_081ecaa0` (battleSituation) → 2, иначе 3 | `game` ✅ |
| 2 | 0x82263a1, 0x8226280 | `FUN_08225a50` брифинг сценария/обучения (не Prophecy) | — |
| 4 | `cCDPlayer::Stop` 0x81a4400 (vslot +0x20) | ролик `FUN_0817bbe0` (только если ролик найден и экран открыт) | — (ролики не играем) |
| 4 | `~cCDPlayer` 0x81a38e0 | выход из игры `FUN_08145480`: режим 4, затем ещё `VCD→Stop` | `shutdown()` |

Обёртки `FUN_081a4380/43a0/43c0/43e0` (режимы 3/2/1/0) не вызываются нигде (ссылки только из `.eh_frame`) 📖.

Окна, у которых свой модальный цикл **без** вызова `FUN_081a3a70`, музыку не трогают (играет то, что было) 📖:
Save/Load, окна Realm и провинции, итог боя, а также окна `cVOMissionInfo` через **`FUN_0820f500`** (не `MissionInfo_Show`):
`mission03_info` (`cMissionHandler::DailyTick` 0x8216978, накладка `scb.raw`), `missionSpain_info_*` (`cMissionTimer_Spain0::Fire`
0x82139f3), конец партии `gameover_*` (`cMissionHandler::vslot4` 0x8217c4e/0x8217c7c). Остальные окна миссий — `MissionInfo_Show` → режим 2.

## 3. Выбор дорожки — `FUN_081a3b80` 📖 ✅

```
cur = VCD→GetActualTrack()                      // CDROMSUBCHNL
если cur есть в списке режима → выход            // играет «своя» — не прерывать (бой после брифинга, 6/7 остаётся)
если VM_GetCDRomName() = 0 → выход               // привода нет
n = длина списка
i = (int)(0 + Rnd()·n) & 0xff                     // x87: fimull, fldz/faddp, fistpl с RC=11 — ОТСЕЧЕНИЕ (0x81a3c0b…0x81a3c1f)
i-й узел списка (i = n — узла нет → ничего не играть; бывает только при Rnd() = 1.0, x = 0xffffffff)
VCD→Play(дорожка)                                 // CDROMREADTOCHDR + CDROMPLAYTRKIND t..t
```
Rnd берётся **только** если «своя» дорожка не играет. Режимы 0 и 1 — по одной дорожке: Rnd всё равно тратится, выбор детерминирован.

## 4. CD Tracks — `FUN_081a3ae0(this, вкл)` 📖 ✅

- тот же флажок — ничего;
- выкл: `+0x90 := 0`, режим := 4, `VCD→Stop`;
- вкл: `+0x90 := 1`; режим 4 → `VCD→Stop`; иначе — выбор §3.

Пока выкл, кадры экранов меняют режим без музыки; после «вкл» режим уже экранный (следующий кадр после «выкл» вернул его) →
выбор сразу ✅ (`records/settings`). Кто зовёт: флажок CD Tracks окна Settings (`cOptionsPanel::Notify` 0x816a990, case 6, сразу при
щелчке, отмены нет) и `FUN_0817b410` — чтение `.gamesettings` при **создании партии и загрузке** (не при старте программы):
последний байт файла (78-й; `FUN_0817b230` пишет `+0x90`), нет файла — 1 (0x817b437). В порте это поле `.gamesettings` называется
`unkLast` (`port/src/core/save/gamesettings.ts`) — запись во «Входящие» этапа 5.

## 5. Конец дорожки и «зацикливание» — поток `cCDPlayer::vslot9` 0x81a39e0 📖 ✅

```
вечно:
  50 раз: Sleep(100 000 мкс), выйти, если поток остановлен
  если CD Tracks вкл и DAT_084c9762 = 0:            // DAT_084c9762 ставит только мёртвый код (§6) — всегда 0
    под семафором: если режим ≠ 4 и GetActualTrack() = 0 → выбор §3
```
Повтора нет: когда дорожка кончилась (статус COMPLETED/NO_STATUS → 0), не позже чем через ~5 с — **новый случайный выбор** из
списка текущего режима (в меню — снова 3). Конец дорожки узнаётся **опросом CDROMSUBCHNL**, не таймером. Опрос идёт по реальному
времени от создания объекта (запуск программы): в эталоне период 5.005–5.015 с (50 × 100 мс + накладные) ✅. Порт — ровно 5 с
(`POLL`), часы — `tick(dt)`.

## 6. Пауза, возобновление, громкость — в игре недостижимы 📖

- `0x81a3cc0` (`DAT_084c9762 := 1`, мастер-громкость звука 0, запомнить `GetActualTrack` → если > 0, `VCD→Pause`) и `0x81a3c80`
  (вернуть громкость, `DAT_084c9762 := 0`, `VCD→Resume`) — **ни одного вызова** (в бинарнике их адреса только в `.eh_frame`).
  Значит, CDROMPAUSE/RESUME игра не шлёт: пауза Realm, окна, Save/Load, итоги, победа/поражение музыку **не останавливают**.
- Громкость CD: `cOptionsPanel::Notify` case 4 (ползунок CD volume, 0…255, `SetRange` 0x816820b) → `VCD→SetVolume(v)`, case 1
  (Cancel) → вернуть `+0x7e` (= `(u8)(GetVolume()) = 0`). Но ползунок и Cancel **созданы, но не добавлены** в панель (этап 14,
  `stages/14-panels/src/notes/realm-settings.md`, ✅ кадр) — CDROMVOLCTRL игра в Prophecy не шлёт ✅ (ни в одной записи).
  CDROMVOLREAD — шлёт: конструктор окна Settings (`FUN_08166950`, `GetVolume` → `+0x7e` для невидимого ползунка) ✅ (`records/settings`,
  `ev=volread` при открытии); на звук не влияет — порт его не шлёт и в сверке не учитывает.
  Будь ползунок доступен, `SetVolume(0…255)` дал бы каналы `(v >> 8) & 0xff = 0` — только тишина 📖.
- Громкость CD в `.gamesettings` не хранится (там только CD Tracks). Громкость музыки порта — своя настройка сборки ❓ (assumptions.md).

## 7. ГСЧ cCDPlayer 📖 ✅

Свой `cRandom` в `this+0x7c` (`+0` счётчик, `+4` x), не `RandomServer` и не звуковой `DAT_0864826c`: конструктор ставит
`x = 0x7b9f846`, счётчик 0 (0x81a37a1/0x81a37a8; перед этим временно 0x2a). Тот же генератор libmvos (`port/src/core/random.ts`:
`x = x·(−15) + 0x7fffffff`, Rnd = x/4294967295). **Симуляцию не сдвигает**; не сбрасывается при новой партии/загрузке — живёт
с запуска программы. Первые Rnd: 0.0473, 0.7908, 0.6377, 0.9346, 0.4810, 0.2855 → меню 3, заставка 7 (i = 1), провинция 5,
Realm 8, провинция 2 … ✅ (счётчик `rnd=` журнала эталона совпадает с портом во всех записях).

## 8. Экраны оболочки порта → режим (для сборки)

| экран порта (`view/shell` ScreenId) | `musicScreenOf` | режим |
|---|---|---|
| `menu` | `menu` | 0 |
| `intro` (заставка Prophecy, `MissionInfo_Show` из `cScenarioCampaign::vslot1` 0x82297b0) | `briefing` | 2 |
| `realm` | `realm` | 1 |
| `game` | `province` / `battle` (hostilesPresent ∨ battleSituation) | 3 / 2 |
| `load`, `save` | — | не меняется |
| окно миссии (событие `missionInfo`, ключ текста) | `briefing`, кроме `NO_MUSIC_WINDOWS` (§2) | 2 / не меняется |
| конец партии (`gameEnd`, FUN_0820f500) | — | не меняется |

Последовательности ✅ (журнал эталона): запуск → меню: STOP, (кадр) SUBCHNL, TOCHDR, PLAY 3. Меню → Prophecy: заставка — режим 2
(PLAY 6/7); Ok → провинция (режим 3), без кадра Realm между ними. Realm ↔ провинция: каждый вход — новый выбор 2/5, выход — 8.
Quit/Back → меню: снова 3.

## 9. Шов порта

```ts
interface MusicPlayer {
  play(track: number, loop: boolean): void;   // CDROMPLAYTRKIND t..t; логика оригинала — всегда loop = false
  stop(): void;                               // CDROMSTOP
  pause(): void; resume(): void;              // CDROMPAUSE/RESUME — логика не зовёт (§6); платформе (вкладка скрыта и т. п.)
  volume(v: number): void;                    // 0…1 — громкость музыки порта (§6)
  actualTrack(): number;                      // CDROMSUBCHNL/GetActualTrack: дорожка, пока играет или на паузе; иначе 0
  advance?(dtUs: number): void;               // часы для проигрывателя без своих часов (немой/записывающий)
}
```
`CdMusic`: `frame(screen)` — каждый кадр экрана; `tick(dtUs)` — каждый такт (поток опроса); `enable(on)` — CD Tracks (флажок и
`.gamesettings` при новой партии/загрузке); `shutdown()` — выход; `volume(v)` — громкость порта. Журнал `log` — строки как у эталона.
