# Звук оригинала ↔ события порта: что есть, чего не хватает

Шов: `SoundModule.play(events, state)` (`port/src/core/seams.ts:368`) получает события такта из `core/runner.ts:36` и **состояние после такта**.
Значит звук бывает трёх видов:
1. **по событию такта** (симуляция что-то сделала: смерть, заклинание, приказ, сообщение);
2. **по состоянию каждый кадр** (петли: фон, постройки, ослепление; громкость по положению) — событие не нужно, нужен доступ к полям состояния;
3. **интерфейсные** — из вида/ввода (`port/src/input`, `port/src/view`, `port/src/app`), до симуляции и без событий такта.

Адреса и полный список мест — [`sound-table.json`](sound-table.json) (`eventCalls`, `groups`, `men`, `spells`, `buildings`), подписи — `src/annotations.tsv`.
Метки: 📖 по коду, ❓ предположение.

## 1. По событию такта

| звук оригинала (место вызова) | событие порта | есть? | чего не хватает / в каком модуле породить |
|---|---|---|---|
| сообщение панели k → `tamadas`/`message1`/`timestop1` (FUN_08069f40 из FUN_08069fd0/FUN_0806a170) | `realmMessage` (realm), `economyMessage` (economy) — `code` = k ✅ (совпадает: built 2, starving 3, mineExhausted 0x11; realm 0/1/0xb/0xd/0xf) | есть | Звук — при **показе** сообщения игроку: только своё племя (FUN_08069fd0 — `FUN_0812c1e0 == playerTribe`), не чаще интервала `+4` (0 или 60 с **реального** времени `cDayTime::SetBySys`) и с выбором звука по текущей скорости сообщения (`.gamesettings`, −1 → message1, иначе timestop1). Интервал и скорость — вид/панель сообщений, не симуляция ❓ как порт фильтрует показ |
| кадр анимации человека со звуком (FUN_0809fec0 ← FUN_0809bf60, `cMan::Process` ×2) | — | **нет** | **NEW `manSound`** в `combat` (там, где `frameSound` в `port/src/combat/move.ts:83`, вызовы 117/133/145): `{ province, man, caste, shape (+0xb1), doing, row (кадр), group (столбец 2 .idx), r1, r2 }` — r1/r2 = значения двух Rnd игрового ГСЧ (или сразу k1 = выбранный сэмпл, k2 = AO для приоритета). Без них вид не повторит выбор: ГСЧ симуляции ему недоступен. Положение — `x, y` клетки человека в момент вызова (до перемещения в этом же такте) |
| ослепление: `men/para.wav` петлёй по `blindTimer` (`cMan::Process` @0x80a129d) | — | нет (по состоянию) | состояние: `blindTimer` есть в `combat/fighter.ts:31` (рантайм боя); звуку нужен доступ к нему и к `index` человека (условие `(index & 0x3f)`, `(blindTimer−1) % (index & 0x3f) ≠ 0`) — либо **NEW `manBlind` {province, man, timer}** каждый такт, пока > 0 |
| подтверждение приказа: случайный `parancs1…20` / `button3` вне слышимости (FUN_081c1c30 ← FUN_081de5d0 команды 0x19, 0x1a, 0x1e своего племени) | — | **нет** | **NEW `orderAck` {province, tribe, men: number[]}** в `combat/orders.ts` (manMove / manToBuilding / manAttack игрока): по каждому выбранному человеку — громкость по его клетке; касты 2 (ягуар), 28 (лама), 41 (собака) молчат. ГСЧ — звуковой, поэтому можно и из ввода, но момент — исполнение команды в такте |
| построение `parancs3/6/7/8` по номеру 0…3 или `button2` (вожак не слышен) (FUN_081dfdb0 команда 0x2f) | — | **нет** | команда `formation` есть (`view/panels/province/man-extra.ts`); **NEW `formationSet` {province, tribe, leader, formation}** из модуля, исполняющего `formation` (combat) |
| поворот построения: +1 → `parancs1`, −1 → `parancs4` (команды 0x31/0x32) | — | **нет** | то же событие с полем `rotate: 1 \| -1` ❓ есть ли поворот в порте |
| постройка поставлена → `place.wav` (FUN_081e0510 @0x81e13c5) | — | **нет** | **NEW `buildingPlaced` {province, building, x, y}** в `economy/commands.ts` (команда `build` прошла) |
| поставить нельзя → `cannot.wav` (FUN_081e0510 @0x81e1738, вид < 2) | `buildRefused` (economy) | есть | — (в оригинале проверка на щелчке мыши; в порте — в команде: тот же момент для игрока) |
| снос подтверждён → `demolish.wav` (`cVOBldPanel::Notify` 0xc4/0x29a) | — | нет | интерфейс: окно подтверждения сноса (вид панели постройки); либо **NEW `buildingDemolished`** из `economy` (команда `demolish`) |
| церемония → `fopap.wav` (`cVOBldPyramid::Notify` 0xe8) | `highPriest` (magic) | есть | звучит на кнопке до `Pyramid_DoCeremony` — можно и по `highPriest`, но если церемония не прошла, кнопка всё равно звучит ❓ |
| наместник/улучшение дворца → `governor.wav` (`cVOBldPalace::Notify` 0xdf/0xe7) | — | нет | интерфейс: кнопки `bld-governor`, `bld-upgrade` (`view/panels/province/palace.ts:129/131`) — звук на нажатие вместе с `button1` |
| заклинание: фаза 0 (`*0conc`) FUN_08157320 | `spellStarted` (magic) | есть ❓ | проверить, что `spellStarted` = FUN_08157320 (SetPhase 0); нужны `spell` (номер класса) и положение |
| заклинание: фаза 1 Spell_Finish | `spellCast` (magic) | есть | — (звук только у Soul1) |
| заклинание: фазы 2–4 (SetPhase в `Process` класса) | — | **нет** | **NEW `spellPhase` {province, id (объект), spell, phase}** в `magic/base.ts:66` `setPhase` (сейчас «+ звук — вид»); петля/стоп по флагам — в звуке. Громкость каждый кадр — по `posX/posY` активного заклинания из состояния (нужен стабильный id объекта) |
| конец заклинания (деструктор: Stop петель) | `spellEnded` | есть | нужен тот же id, что в `spellPhase` |
| снаряд долетел → `gbullet.wav` (`cBullet::vslot2` ×2: взрыв cAnimUFO у касты-стрелка с полем 0x10, и попадание в человека) | `manHit` kind 'missile' (combat) — только попадание | частично | **NEW `missileHit` {province, x, y, caste}** в `combat/missiles.ts` (место вспышки cAnimUFO, 0x8258730 и 0x8258fe0) ❓ какие снаряды — проверить по касте +0x51 = 0x10 (16 — cMan_Agyus) |
| стена М11/М12 → `walldest.wav` (cWallDestruct: создание — полная громкость, затем по положению) | `wallDestroyed` (missions) | есть | нужно положение стены (x, y) или брать из описания миссии; громкость — каждый кадр, пока жив объект ❓ сколько живёт |
| дракон: `dragon`, `dattack`, `ddeath` (cDragon::vslot2 0x8178810) | `dragon` (combat, этап 23: action + sound + x, y) | есть (заход 4) | Play по событию (show/hide — dattack, attack — dragon, die — ddeath); громкость каждый кадр (show — dattack, hide/die — ddeath) — по месту дракона из ufoList провинции (`Province.combat.ufos`); кадр смены — по событиям |
| логово ягуаров `jaglair.wav` (очередь 20…220 кадров, `cBld_Jaguarlair::vslot1`) | — | нет (по состоянию) | по состоянию: есть ли постройка-логово в провинции и её клетка; очередь и звуковой ГСЧ — в звуке |
| вход/выход из провинции: стоп `slider3` | `enteredProvince`, `leftProvince` | есть | — |

## 2. По состоянию каждый кадр провинции (событие не нужно)

| что | что читать из состояния | замечание |
|---|---|---|
| фон по местности (FUN_081d5310) | вид (0/1/2), камера `viewX/viewY`, размер окна карты, клетки карты (тип, байт +0) | камера — вид (`port/src/view/province/camera.ts`), не симуляция: звуку нужна камера из вида (шов вида → звук) |
| постройки: стройка `epites2` и работа (`cBuilding::vslot55`) | список построек провинции: x, y, h, `underConstruction`, рабочие, снесена, тип, условия vslot40/43/44/61 | ❓ смысл vslot40/43/44/61 у построек — уточнить у этапа 7 (`economy/buildings.ts`) |
| громкость звуков людей/заклинаний/стены по положению | клетки людей (+0xeb/+0xed), `posX/posY` заклинаний | |
| ослепление `para.wav` | `blindTimer`, `index` | см. §1 |

Камера и вид — общий вопрос: громкость зависит от камеры, а камера в порте — состояние вида (`view/province/camera.ts`), не `GameState`.
Звуковому модулю нужен способ её прочесть (параметр `play`, или звук живёт в слое вида рядом с камерой) — решает реализатор кода этапа.

## 3. Интерфейс (вид/ввод, без событий такта)

| звук | где в оригинале | точка в порте |
|---|---|---|
| `events/button1.wav` — нажатие любой кнопки (182 места `SetSample`) | `cVOAButton::Press` `libmvos+0x46570` (на нажатие мыши, не на отпускание) | `port/src/input/buttons.ts` `buttonsInput`: переход «взведена и в фокусе» (`pressedOf` становится ≠ null) — сюда флаг «нажата кнопка X»; приложение (`port/src/app/shell.ts`, `province-input.ts`, `panels/input.ts`) передаёт в звук. Кнопки без сэмпла (23 вызова SetSoundSrv без интерфейсного сервера, `SetSample` у `cVOListReq`) — ❓ перечень |
| `button1.wav` — выбор людей (команды провинции 0xa, 0xb, 0xd, 0xf, 0x10 своего племени, FUN_081de5d0) | симуляция оригинала (выбор там — команда) | в порте выбор — состояние ввода/вида (`app/province-input.ts`, `view/panels/province/men.ts` `menGroup`): звук при смене выбора |
| `button3.wav` — щелчок по провинции на карте Realm (FUN_081a9500) | вид Realm | подключено: `app/sound.ts realmClickSound` (режимы 0/3 — правая, 1/2 — левая) |
| `button2.wav` — **не щелчок**: отладочная клавиша `n` (eKeyCode 0x19) в ближнем виде — FUN_081e2330 case 0x19 (обработчик клавиш cVOProvinceMap, сообщение 8) ставит человека под курсором (cProvince::vslot55, коды 0x14…0x18 по кругу) | ввод провинции | в порте клавиши нет — не подключено (заход 3А) |
| `slider3.wav` — ползунки, пока тащат: Settings (Soundfx, Ambient, Scroll; FUN_08166950) и шкала времени Realm (`cVOTime`, FUN_081ae4d0) | `cVOSlider::vslot2` 0x82ceee0 | `view/panels/realm/settings.ts` (`SLIDERS`), `app/panels/prov-settings.ts`, шкала времени — `app/shell.ts` (`sliderDrag`) |
| `slider3.wav` (100,100) — боковая панель выезжает/уезжает | `cVOSidePanel::vslot2` (+0x11d2c) | `view/panels/province/side.ts` — ❓ есть ли в порте анимация выезда |
| `governor.wav`, `fopap.wav`, `demolish.wav` | кнопки панелей построек | `view/panels/province/palace.ts`, `bld-other.ts` (Ceremony 0xe8), окно сноса |
| громкость: Soundfx → master, Ambient → фон | `cOptionsPanel::Notify` 0x816a990 | `view/panels/realm/settings.ts`, `app/panels/prov-settings.ts`; хранение — `.gamesettings` (`core/save/gamesettings.ts`: `volume` = FX, `unk2` = **Ambient** — поправить имя, запись во «Входящие» этапа 5) |

## 4. Звуки кадров анимаций (`mananim/*.idx`)

- Столбец 2 `.idx` (у этапа 2 назван «event») — номер группы звука (1, 2); у людей — только в `*_shoot/_hit/_cast` (группа 1) и в `*_die` кадр 0
  (группа 2 у воинов, 1 у мирных). Значения 4/8 («заклинание») — столбец 3, к звуку не относятся 📖. Таблица по классам — `men.classes[].anims` в json.
- В порте: `port/src/combat/anims.gen.ts` хранит **только номера кадров** со звуком (`sound: number[]`), без номера группы — для выбора сэмпла
  нужен и номер группы. Сейчас у всех кадров со звуком группа однозначна по анимации (die → 2/1, shoot/hit/cast → 1) ❓, но надёжнее — генератор
  этапа 8 должен класть значение столбца (запись во «Входящие» `stages/8-combat/STAGE.md`).
- Точка: `frameSound` (`combat/move.ts:83`) уже тратит 2 Rnd — сюда добавить событие `manSound` (§1).
- Анимации построек (`mapanim`, `builds`) и заклинаний (`spell/*.sp0`) звуковых столбцов не имеют; звуки заклинаний — по фазам (§1), построек — по состоянию (§2) 📖.
- Ролики FLC (`sFLC_FrameSound`, `cSndNot`) — не играем.

## 5. Итого: событий не хватает

| событие | модуль | поля |
|---|---|---|
| `manSound` | combat | province, man, caste, shape, doing, row, group, r1, r2 (или k1, k2), x, y |
| `orderAck` | combat (orders) | province, tribe, men[] |
| `formationSet` | combat | province, tribe, leader, formation \| rotate |
| `buildingPlaced` | economy | province, building, x, y |
| `buildingDemolished` (или интерфейсная точка) | economy | province, building |
| `spellPhase` | magic | province, id, spell, phase (+ id в `spellStarted/spellCast/spellEnded`) |
| `missileHit` | combat | province, x, y, caste |
| `manBlind` (или чтение `blindTimer`) | combat | province, man, timer |
| ~~дракон (`dragonRoar/Attack/Death`)~~ | combat, этап 23 — **есть**: событие `dragon` | province, action, x, y, sound |

Девять; плюс доступ звука к камере вида и к состоянию построек/клеток (§2) и интерфейсные точки (§3).
