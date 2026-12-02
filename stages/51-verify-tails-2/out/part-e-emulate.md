# Этап 51, кусок Э — автобой Emulate с флагом 1 (критерий 11)

Пометки: ✅ эталон, 📖 код, ❓ предположение. Разбор — readable `cProvince.c` (Province_TransferTribe 0x81d6340 — стр. 26748,
Province_ChangeOwner 0x81d6570 — 26850, Province_EmulatedEscape 0x81eb0f0 — 39104, Province_EmulatedBattle 0x81eb450 — 39225),
окно выхода — `stages/14-panels/src/notes/windows-exit.md` (0x7ba → 0x7bc).

## Итог

| пункт | сцена | результат |
|---|---|---|
| люди провинции после Emulate — победа игрока (выжившие не-бойцы врага) | `e-win` | **исправлено** ✅: у эталона 10 не-бойцов племени 1 → игроку: 9 рабов (3 фермера, 2 раба, 2 погонщика, торговец, наместник), лама — лама. Порт (провинция открыта — так в игре: Emulate жмут изнутри) переносил их **без понижения** (фермеры, погонщики, торговец, наместник оставались собой). Теперь люди 25 по номерам (племя, каста, жив — и призраки) = after.tsg; ходы и HP каждого в кадре «после» = эталону |
| то же — поражение игрока (ИИ побеждает провинцию игрока) | `e-lose` | **исправлено** ✅: 8 не-бойцов игрока → племени 1: 7 рабов, лама — лама; 25 — племени 1. Порт — так же без понижения; теперь = after.tsg по номерам |
| закрытая провинция (путь Realm `transferTribeChain`, правка этапа 41) | e-win, e-lose (состояние «до» без входа) | так и было ✅: касты и владелец = эталону (тест) |
| постройки 25, казна | e-win, e-lose | так и было ✅: постройки (номер, племя, стадия, стройка) и казна племён 0, 1 = after.tsg |
| ChangeOwner(…, 1) при поражении — люди третьих племён | — | 📖 (сцены нет): тест кода — погонщик племени 2 → раб нового владельца |

Пометка 📖 этапа 41 «автобой с флагом 1» → ✅. Догадка этапа 41 «открытая провинция — отдельное племя без понижения ❓» не
подтвердилась: Province_TransferTribe понижает сам (FUN_081bf000 в своём теле), открыта провинция или нет.

## Разбор по коду (звенья)

| что | у оригинала | в порте (до → после) | вывод |
|---|---|---|---|
| где жмут Emulate | cVOProvExit (Escape в провинции с чужими) → 0x7ba подтверждение → 0x7bc Yes → `Province_EmulatedBattle(province)`; провинция **открыта** (игрок внутри), выход — после | команда `provinceEmulate` (`realm/commands-battle.ts`), экран — провинция → `s.screen.kind === 'province'` | один путь |
| кто выживает | Province_BattleTurn бьёт только бойцов (vslot2 = 1); не-бойцы (рабочие, рабы, погонщики, торговец, наместник, лама) не трогаются; Emulate идёт до исчезновения бойцов одной стороны | `sides`/`strike` (`realm/autobattle.ts:42–90`) — так же | ✅ e-win: все 10 не-бойцов живы |
| победа | `TransferTribe(prov, t, игрок, 1)` для t = 0…8 ≠ игрок; `ChangeOwner(prov, игрок, 1)` | `autobattle.ts:194–195` | — |
| поражение | сильнейший враг w (StrongestEnemyTribe; нет — 7); `TransferTribe(игрок → w, 1)`; `ChangeOwner(w, 1)` | `autobattle.ts:197–200` | — |
| TransferTribe с флагом 1 | командиры (голова списка): vslot 0xbc (keep = флаг ^ 1 — отряд распадается), в постройке — vslot 0x98 (выйти), затем `while (жив ∧ vtable +0xe0 ≠ '*') FUN_081bf000` (Man_CloneAsCaste); одиночки так же; постройки `from` → `to` (FUN_081b0680). Ветвления «открыта / закрыта» **нет** | было: закрытая — `transferTribeChain` Realm (понижение), **открытая — `transferTribe` без понижения** ❓ → стало: открытая — модулем боя через шов `BattleOps.transferTribeMen` (`combat/capture.ts transferTribe(c, from, to, chain)` — vslot 0xbc, выход из постройки, `demoteAll`) — `realm/province.ts:168–175` | ✅ e-win/e-lose |
| понижение «до упора» | DEMOTE (vtable +0xe0): фермер 15, погонщик 30, торговец 32, наместник 7 → раб 25; раб, лама — '*' | `DEMOTE_CASTE` (`realm/province.ts`), `demoteOf` (`combat/capture.ts`) | ✅ 9 / 7 рабов, лама — лама |
| номера | Man_CloneAsCaste: новый человек получает номер прежнего, призрак — новый; призрак остаётся в списке (doing 10) | модуль боя `cloneAsCaste` — так же | ✅ люди по номерам (и призраки 443…476 / 348…378) = after.tsg |
| ChangeOwner(…, 1) | люди прочих племён 0…7 → новому — TransferTribe(…, 1) | `changeOwner` → `changeOwnerMen(to, chain)` (открытая) / `transferTribeChain` (закрытая) | при победе — пусто (уже перенесены); при поражении — третьи племена 📖 (тест) |
| постройки | ChangeOwner: все — новому (FUN_081b0680) | `changeOwner` | ✅ |

## Сцены эталона

Съёмщик — `stages/51-verify-tails-2/src/e_oracle.py` поверх съёмщика автобоя этапа 10 (`stages/10-realm/src/realm_oracle.py`
`battle`/`run_exit`, вызывается модулем, не правится; подменены каталог записей и таблица составов). Основа — K0 этапа 10
(провинция 25 игрока после `killtribe 0`, 19 — своя). Подмостки — консоль `man` внутри 25 (как А1–А4 этапа 10); дальше как
человек: Escape → окно выхода → Emulate → Return → окно итогов → Realm → after.tsg. Запись кадров провинции (люди, ГСЧ) — до
окна итогов включительно.

| сцена | состав | журнал эталона | после (after.tsg) ✅ |
|---|---|---|---|
| `e-win` | игрок: 15 мечников; племя 1: 4 мечника + 3 фермера, 2 раба, 2 погонщика, торговец, лама, наместник | 15:4 → 14:1, 14:1 → 14:0 | 25 — игрока; живые 0:25 ×9, 0:26 ×14, 0:28 ×1 (+2 предмета 9:5) |
| `e-lose` | игрок: 1 мечник + 3 фермера, 2 раба, погонщик, торговец, лама; племя 1: 10 мечников | 1:10 → 0:10 | 25 — племени 1; 1:25 ×7, 1:26 ×10, 1:28 ×1 |

Пробы: «10 мечников против 1» — враг сразу сдаётся («Enemy surrenders.», капитуляция — перевес R ≥ 10, этап 17); «состав А3
против 10 мечников» — игрок проиграл (ГСЧ), запись — `work/…/e/scenarios/_e-win-try1-lost/` (в манифесте, не используется).
15 на 4 (R ≈ 3,75) — враг не сдаётся, победа при любом ГСЧ.

Записи: `~/workspace/theocracy/work/51-verify-tails-2/e/scenarios/<сцена>/` (before.tsg, frames.jsonl, after.tsg, кадры окон,
meta.json, game.log; pre.tsg — состояние лаборатории), манифест `out/manifest-part-e.sha256`; срез в git —
`out/records-e/<сцена>.json` (люди кадра «до», кадр «после» [племя, каста, HP], ходы, итог по after.tsg).
Пересъёмка: `~/workspace/theocracy/stages/0-oracle/out/lock python3 -I stages/51-verify-tails-2/src/e_oracle.py run e-win,e-lose`,
затем `… e_oracle.py slice`, `(cd stages/51-verify-tails-2/src && node --import ./register.mjs e-lab.ts)`, `… e_oracle.py manifest`.

## Сверка порта (`port/tests/verify-51e-emulate.test.ts`, харнесс `port/tests/lib/e51.ts`)

Состояние «до»: before.tsg + люди кадра эталона перед Emulate (характеристики из кадра; касты-командиры — отрядом без членов,
как создаёт `man`; без места — место даёт вход). Порт: `enterProvince 25` → кадр провинции → ГСЧ := ГСЧ кадра «до» эталона
(+ k вызовов кадра кнопки) → `provinceEmulate` → `leaveProvince`. Модули — все настоящие, **кроме ИИ** (см. допущения).

- e-win: при k = 3 ходы и [племя, каста, HP] каждого из 29 людей кадра «после» = эталону; люди 25 по номерам (живые и призраки) =
  after.tsg; постройки и казна = after.tsg.
- e-lose: исход от ГСЧ не зависит (k = 0); всё то же = after.tsg.
- Факты среза (без порта): касты до/после, «каждый бывший не-боец под своим номером — раб или лама».
- Закрытая провинция (автобой без входа): касты и владелец = эталону.
- Шов: открытая + шов — перенос модулем боя с тем же флагом; открытая без шва — Realm без понижения; закрытая — шов не
  спрашивается, понижение Realm.
- Поражение с третьим племенем: ChangeOwner(…, 1) понижает и его (📖).

## Правки `port/src` (коммит `ad4fcecf`)

| модуль | правка |
|---|---|
| core (`core/seams.ts`) | шов `BattleOps.transferTribeMen?(from, to, chain)` — Province_TransferTribe открытой провинции |
| combat (`combat/tactics-ops.ts`) | реализация шва — `capture.ts transferTribe(c, from, to, chain)` |
| realm (`realm/province.ts transferTribeFlag`) | открытая провинция → шов боя (с флагом — понижение); нет шва — как было |
| realm (`realm/autobattle.ts`) | только комментарий (✅) |

## Мутации (откат → тест краснеет) — `stages/51-verify-tails-2/src/e_mutate.py`, все откатаны

| № | мутация | краснеет |
|---|---|---|
| E1 | `transferTribeFlag`: шов не зовётся (откат правки) | verify-51e: e-win, e-lose (порт = эталону), «открытая, шов есть»; e2e обе сцены |
| E2 | шов спрашивается и в закрытой | verify-51e «закрытая: шов не спрашивается» |
| E3 | в шов — всегда флаг 1 | verify-51e «открытая, шов есть … (и флаг 0)» |
| E4 | реализация шва — флаг 0 | verify-51e e-win, e-lose |
| E5 | шов не подключён (`tactics-ops`) | verify-51e e-win, e-lose |
| E6 | откат этапа 41: `CHAIN = false` | verify-51e e-win, e-lose; verify-41d-units «победа игрока…»; verify-41m-realm M88 |
| E7 | победа: TransferTribe с флагом 0 | verify-51e e-win (открытая и закрытая); verify-41d-units |
| E8 | поражение: TransferTribe с флагом 0 | verify-51e e-lose (открытая и закрытая); verify-41m-realm M88 |
| E9 | победа: ChangeOwner без флага | — **эквивалентна**: TransferTribe(…, 1) уже перенёс племена 0…8 ≠ игрок; ChangeOwner переносит 0…7 — пусто |
| E10 | поражение: ChangeOwner без флага | verify-51e «третье племя» (добавлен) |

## Состояния каталога и лаборатории
- `e51/e-win`, `e51/e-lose` (`port/states/battles/e51-*.json`; X — pre.tsg, `@after` — after.tsg эталона). Адрес (вход в 25, на
  такте 1 — Emulate):
  `/?view=play&state=e51/e-win&modules=economy=original,combat=original,magic=original,realm=original,missions=original,sound=original&cmd=enterProvince:province=25&cmd=1@provinceEmulate:tribe=0,province=25&t=2`
  (то же с `state=e51/e-lose`). Тест — `port/tests/verify-51e-lab.test.ts` (sha = манифесту, итог не-бойцов = after.tsg).

## e2e на /play.html (классический режим 800×600)
`port/tests/e2e/verify-51e-emulate-game.spec.ts` (`E2E_PORT=5188 npx playwright test tests/e2e/verify-51e-emulate-game.spec.ts
--project=dev --workers=1`): лаборатория `e51/<сцена>` → .tsg → /play.html → Load → правый щелчок по городу 25 → Escape → Emulate →
Yes → Realm; люди 25: e-win — игрока, 9 рабов + лама; e-lose — племени 1, 7 рабов + лама. Все модули настоящие. 2 из 2 зелёные;
с откатом правки (E1) — 2 из 2 красные.

### Шаги мышью для человека
1. Лаборатория `/?view=play&state=e51/e-win` → «сохранить» .tsg; `/play.html` → открыть .tsg → Load → слот 1.
2. Правый щелчок по Halls of Freedom (25) → вход: в провинции свои 15 мечников и чужие (4 мечника, фермеры, рабы, погонщики…).
3. Escape → окно выхода → Emulate → Yes. В Realm 25 — ваша; войдя снова, бывшие фермеры, погонщики, торговец и наместник
   врага — ваши рабы, лама — лама. С `e51/e-lose` — 25 уходит племени 1, ваши не-бойцы — его рабы.

## Допущения ❓ и известные расхождения
1. Сцена «вход» порта ≠ эталону в подмостках: у эталона люди созданы консолью **внутри** провинции, у порта они есть при входе.
   С настоящим ИИ тактический ИИ племени 1 при входе повышает лучшего мечника в Comm1 (cAITeam::Refresh) — у эталона мечники
   созданы после построения команд ИИ и не повышены. Поэтому сверка «по номерам» — с ИИ-заглушкой; e2e и лаборатория (все
   модули) сверяют не-бойцов и владельца, бойцы (26, 10) не сверяются. Правило игры этим не затронуто.
2. Кадр кнопки тратит ГСЧ до автобоя — смещение подбирается (0…40, как этап 10): e-win — 3 (единственное, где ходы и HP всех
   29 людей совпали), e-lose — от ГСЧ не зависит.
3. Открытая провинция без шва боя (бой — заглушка) — перенос без понижения ❓ (как раньше; в игре шов есть всегда).
4. ChangeOwner(…, 1) с людьми третьих племён при поражении — 📖, сцены нет.
5. Escape (Province_EmulatedEscape) — люди игрока уходят отрядом до TransferTribe, переносить нечего; путь тот же
   (`transferTribeFlag`), отдельной сцены нет 📖.

## Входящие чужих этапов
- 10-realm — автобой: TransferTribe(…, 1) в открытой провинции (Emulate изнутри) — модулем боя, ✅ e-win/e-lose.
- 8/17 (бой) — шов `BattleOps.transferTribeMen` (`combat/tactics-ops.ts`).
- 5-core — шов в `core/seams.ts`.
- 41-verify-tails — `tests/verify-41m-realm.test.ts` M100: описание «открытая (игрок внутри): флаг 1 — перенос без понижения»
  верно теперь только без шва боя (тест не трогал, зелёный); `part-d-wall.md` допущение 5 опровергнуто эталоном.

## Что гонял (2026-12-02)
- Эталон: e-win (1-я проба — сдача, 2-я — проигрыш, 3-я OK), e-lose OK.
- `npx tsc --noEmit -p .` — чисто.
- vitest: verify-51e-emulate (10), verify-51e-lab (2) — зелёные; соседи: realm-autobattle, realm-oracle-battles, verify-41d-units,
  verify-41m-realm, verify-41a, verify-41a-annex, combat-rng-exact, b41-missions, late-spain, late-missions, late-end,
  late-fixes (12 файлов, 150 тестов), play-chain, verify-41d-wall, verify-41m, verify-41m-gate, verify-41g-m11, verify-41g-m3,
  verify-41v-jaguar, late-lab (69 тестов), boundaries, balance-constants (15) — все зелёные.
- e2e verify-51e-emulate-game — 2 из 2.
