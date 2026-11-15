# Правки реализатора Б (критерии 2, 3)

Пометки: ✅ подтверждено в эталоне / записях, 📖 по коду оригинала, ❓ предположение.
Код оригинала: `work/4-balance/readable/theocracy.real/` (`cBld_Tent.c`, `cBldReg_Tent.c`), выгрузка
`work/1-code-map/decomp/theocracy.real/` (`cVOProvince.c`, `cProvince.c`, `_other/080b0000-080bffff.c`, `_other/08110000-0811ffff.c`).

## Кр. 2. Р-1 — лагерь Caravan Camp (модули `economy` — этап 7, ввод `app/` и `view/` — этапы 14/6, выход — `realm`, этап 10)

**Что у оригинала** 📖:
- Кнопка верхней полосы провинции `DAT_085a7640` (0x14f, 3; картинки `sator.raw`/`satorb.raw`; сообщение **0xc5**;
  конструктор `_other/08110000…`), горячая клавиша **l**: `_DAT_085a76fc = 0x17` (+0xbc кнопки, `_other/080b0000…`).
- `cVOProvince::Notify` case 0xc5 (`cVOProvince.c` ~618): параметр 0 — убрать палатку из руки; иначе — кнопка нажата,
  `FUN_081afeb0(провинция, 0x34, клетка под курсором, племя игрока)` — палатка «в руке» (`cProvince +0x10266`), mouseState 5.
- Щелчок левой (`cProvince` 0x81e1290, case 5) — **тот же путь, что у стройки из панели**: проверка места
  `cBuilding::vslot5` (у `cBld_Tent` своей нет — базовая 0x81b3900); можно — `FUN_0813bbf0` (в конец списка построек) и
  `vslot10` = `cBld_Tent::vslot10` 0x827b6d0: стадия 0, «не строится», Place `FUN_081b3850` (места выхода — RandomServer);
  кнопка отпущена (`cVOAButton::Release(&DAT_085a7640)`), mouseState 0. Нельзя — `cWarningMsg` warning_bldplace_*, палатка
  остаётся в руке.
- Цены нет: `cBldReg_Tent::vslot1` 0x827b6f0 → `cBld_Tent::cBld_Tent` 0x827af40 (x, y, 2×2, мест 500). Ни числа лагерей,
  ни «есть ли люди» этот путь не проверяет.
- Люди входят обычным приказом «в здание» (правый клик, `Man_CmdToBuilding`, userCmd 2); выход из провинции —
  `FUN_081fa220` → `cBld_Tent::vslot57` (люди палатки → отряд, cUCMDWait), палатка убирается — в порте уже было
  (`realm/leave.ts`).

**Что было в порте.** `build` с Tent отвергался («тип не строится» — у Tent нет цены → `sizeOf` = null); кнопка sator
считалась «местом рождения» и ничего не делала, клавиши L не было. Вывести войско из провинции лагерем было нельзя.

**Что стало** (коммит 3615e05):
- `port/src/economy/camp.ts` (новый) — `TENT`, `isCamp`, `newCamp` (поля — как у палатки входа отряда `realm/enter.ts`,
  ✅ М4 этапа 10); `economy/commands.ts` — `build` пускает Tent мимо `sizeOf` и создаёт его `newCamp` (проверка места,
  `mixLeaveOrder` — общие со стройкой).
- `port/src/view/province/panel.ts` — sator: `hotkey: 0x17`.
- `port/src/app/panels/input.ts` — `topBarFired('prov-sator')`: переключатель `placing = TENT`; `placingCamp`.
  `app/shell.ts` — после щелчка с палаткой рука пуста; `app/session.ts` — кнопка sator нажата, пока палатка в руке.

**Тесты.**
- `port/tests/playthrough/c0-start.test.ts` — **без фильтра отряда**: новая партия → 25 → `build` Tent в клетке под точкой
  эталона (250, 450) → рамка эталона (160, 180)–(300, 365) выделением порта = те же 24 воина отряда эталона →
  `manToBuilding` (24 внутри, `inCamp` meta.json) → Hut + рабы → `leaveProvince`: `control()` = c0.tsg целиком (отряд
  [0, 0, 24, 25] и его люди поимённо), палатка №629 (meta.json), лесопилка №714 (= c0.tsg), клетки правого клика
  TD(39,80)/MM(118,238) = журнал эталона ✅.
- `port/tests/camp.test.ts` — `newCamp`; `build` Tent: отказ на постройке, ресурсы не списываются; ввод целиком через
  `AppSession` (PLAY_MODULES): l (вкл/выкл), кнопка sator, щелчок, рамка, правый клик, Escape → отряд 24, палатки нет.
- `port/tests/e2e/camp-game.spec.ts` — то же в браузере на `/play.html`.

## Кр. 3. Р-2 — мана пирамиды (модуль `magic`, владелец — этап 9)

**Что у оригинала** 📖 ✅: приток пирамиды — `cPyramidBuilding::Tick` (vslot14) из `Building_Emulate` 0x81b6590 внутри
`Province_Emulate` 0x81db390 с тем же Δt, что у выработки: `(сегодня − lastEmulateDay)·86400` (`mana.md` §2). Ограничения
сутками кадра нет: после консольного `date` (прыжок 361 сутки) первый проход даёт пирамиде 32 приток за весь прыжок —
✅ c6 этапа 13 (+180 маны Звёзд, малая пирамида 1 за 2 суток).

**Что было в порте.** `magic/pyramid.ts` `pyramidsPass`: `sec = min(сегодня − lastEmulateDay, суток кадра)·86400` (❓ этапа 9
«у оригинала они совпадают») — после `date` +1 вместо +180; c6-years и play-chain маскировали мана Звёзд.

**Что стало** (коммит 1e2ac9a): `sec = (сегодня − lastEmulateDay)·86400`, как у экономики (`economy/pass.ts`).
**Тесты:** `c6-years` — 4 вехи после прыжков побитово (маска маны снята), мана Звёзд эталона 448/631/813/989, в трассе
каждые сутки расхождений маны нет; `play-chain` — маска `tribes.0.mana.2` снята; `magic-pyramid` «pyramidsPass…» — Δt без
ограничения (заглушка экономики: Δt снова 3 суток), прыжок 361 сутки одним проходом.
