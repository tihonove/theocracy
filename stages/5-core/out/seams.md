# Швы ядра: такт, часы, команды, модули, ГСЧ

Код: `port/src/core/` — `step.ts` (такт), `seams.ts` (интерфейсы, заглушки, набор), `command.ts` (команды, события),
`clock.ts` (часы), `time.ts` (таймер Realm), `calendar.ts`, `random.ts` + `x87.ts` (ГСЧ), `runner.ts` (прогон для приложения).
Всё доступно из `port/src/core/index.ts`. Пометки: ✅ эталон, 📖 код, ❓ предположение.

## Состояние
`GameState` = `save` (модель `.tsg`) + `settings` (`.gamesettings`) + живое состояние, которого в `.tsg` нет:
`rng` (RandomServer и звуковой поток), `timer` (cGameTimer: накоплено мкс, счётчик запираний), `screen` (Realm или
провинция с накоплением к кадру), `flow` (`playing` / `won` / `lost`), `tick`. Простые данные: JSON и `structuredClone`.
`loadGame` даёт ГСЧ с зерна 0x2a и запертый таймер (после загрузки время стоит ✅). Шкала времени — поле сохранения
`save.game.realm.msPerDay` (+0x1408).

## Такт
```ts
step(state, { dtUs, commands }, modules, params) → { state, events }   // чистая: работает на копии
stepInPlace(state, { dtUs, commands }, modules, params) → events        // то же на месте (игровой цикл)
```
- Настенных часов не читает: `dtUs` — приращение от шва часов. Тот же вход → тот же результат (тест `step.test.ts`).
- Порядок — как в оригинале (`time.md` §3; `FUN_081f97e0`, `FUN_081f94a0`, `FUN_081fa470`):
  1. таймер Realm += dt (если не заперт); 2. команды по порядку; 3. кадр экрана.
  - **Realm:** `n = min(прошло_мс / мс_на_сутки, 10)`; если n: `realm.unitsAdvance(n)`; n раз
    [`missions.day` → `ai.think` за племена 0…7 ≠ игрок (их команды исполняются сразу) → `realm.day` → дата +1];
    событие `days`; сброс таймера (остаток теряется); `economy.provincesPass`; `missions.afterDays`. Каждый кадр — `missions.check`.
  - **Провинция:** не больше одного кадра за такт, раз в 83 333 мкс, отставание не догоняется:
    `combat.provinceFrame` → `magic.provinceFrame` → `ai.provinceFrame?` (порядок внутри `cProvince::Do` ❓ — уточнят 8, 9, 11).
- `step()` копирует всё состояние (`structuredClone`, на `init.dat` — десятки мс): для игрового цикла — `stepInPlace`/`runner`.

## Команды и события (`command.ts`)
Сериализуемые `{ type, ...поля }`. Расширяются модулем без правки ядра — слиянием интерфейсов
(`declare module '../core/command.ts' { interface CommandMap { … } }`, пример `tests/command-augment.test.ts`).
- Ядро: `pause`, `resume` (кнопка Pause: запереть / снять все запирания), `timeLock`/`timeUnlock` (окна),
  `timeScale {value 1…100}` (мс_на_сутки = 1000 / value), `speedKey {value}` (`FUN_081f9390`), `enterProvince {province}`,
  `leaveProvince` (после выхода Realm снова на паузе 📖 ✅).
- Действия племени (заготовки, поля уточнят этапы 7–11): `build`, `demolish`, `setJob`, `train`, `march`, `diplomacy`,
  `cast`, `trade` — у всех `tribe`. Их отдают и ввод игрока, и ИИ. Ядро их не исполняет: передаёт модулям
  `economy → combat → magic → realm → ai → missions`, первый вернувший `true` исполнил; никто — событие `unhandled`.
- События: `paused`, `resumed`, `days {count, day}`, `timeScale`, `enteredProvince`, `leftProvince`, `outcome`,
  `unhandled`, `warning` (+ свои у модулей).

## Модули (`seams.ts`)
Модуль симуляции меняет переданное состояние на месте, получает `SimContext` { `params`, `rng` (RandomServer),
`emit(событие)`, `dispatch(команда)` }; может исполнять команды (`command?`). Друг друга не знают — только типы ядра.

| Шов | Интерфейс | Когда зовётся | Заглушка | Заменяет |
|---|---|---|---|---|
| экономика | `provincesPass(s, ctx)` | после суток (`FUN_081faba0`: Emulate, EatHealBirth, 3-й проход) | ничего | 7-economy |
| бой | `provinceFrame(s, p, ctx)` | кадр провинции (`cProvince::Do`) | ничего | 8-combat |
| магия | `provinceFrame(s, p, ctx)` + команда `cast` | кадр провинции | ничего | 9-magic |
| Realm | `unitsAdvance(s, n, ctx)`, `day(s, ctx)` | до суток (`FUN_082cd2a0`); суточные дела (города, дороги, отношения) | ничего | 10-realm |
| ИИ | `think(obs, ctx) → Command[]`, `provinceFrame?` | раз в сутки за племя 0…7 ≠ игрок (`FUN_0815af50`) | без команд | 11-ai |
| миссии | `day`, `afterDays`, `check → 'won'/'lost'/null` | первым в сутках; после прохода провинций (`FUN_081fa6a0`); каждый кадр Realm и выход из провинции (`FUN_081fa4f0`) | без исхода | 12-missions |
| звук | `play(events, s)` | после такта (прогон) | немой | поздний этап |
| часы | `nowUs()` | приложение берёт dt | стоят; `manual` — по `advance()`; `real` — `src/platform/clock.ts` | 5-core |

**ИИ.** `think({ tribe, state (только чтение), memory }, ctx)` возвращает **те же команды, что игроку доступны**
(стройка, работы, обучение, походы, дипломатия, заклинания, торговля) — поэтому возможен ИИ, который сам ведёт
провинции и ресурсы. `memory` — его память в сохранении (`empireAI[tribe]`, cEmpireAI); оригинальный ИИ («армия числом»)
— одна из реализаций: свой автомат держит в `memory`, мир меняет командами (при нужде добавляет свои типы команд).
Что так можно — проверяет `port/tests/seams.test.ts`:
- «ИИ, который сам ведёт хозяйство»: ИИ отдаёт все 8 команд племени (`build`, `setJob`, `train`, `march`, `diplomacy`,
  `cast`, `trade`, `demolish`) — такт передаёт каждую модулям, `unhandled` нет;
- «игрушечный ИИ-хозяин через шов»: ИИ раз в сутки смотрит **свои провинции и их запасы** (`provinceStock`), сам выбирает
  провинцию и отдаёт `build` + `setJob`; игрушечная экономика исполняет `build` (списывает дерево) — на следующие сутки
  ИИ видит уменьшившийся запас. Замкнутый круг «наблюдение → команда → изменение мира → наблюдение» идёт только через типы
  ядра (`AiObservation`, `Command`, `GameState`), без знания модулей друг о друге.

## Набор модулей
Строка `economy=stub,ai=original,clock=manual` — часть адреса лаборатории. `parseModuleSpec`/`formatModuleSpec`;
`resolveModules(spec, registry)` — чего нет в строке, то заглушка; `registry` (из приложения) добавляет настоящие
реализации: `{ ai: { original: () => …, greedy: () => … } }`; `describeModules(set)` — обратно в описание.
Заглушки ядра: `stub` у шести аспектов, `mute`/`stub` у звука, `stopped`/`stub`/`manual` у часов.

## Прогон (`runner.ts`)
`createRunner(state, modules, params, onEvents)`: `send(команда)`, `tick()` — dt по часам × `speed`, `halted` — пауза
лаборатории (не путать с паузой игры), `stepBy(dtUs = 83 333)` — шаг. События уходят звуку и подписчику.

## ГСЧ (`random.ts`)
cRandom из `libmvos.so.0.9`, побитово по дизассемблеру 📖, сверен нативным x87 (`port/scripts/rng-x87.c` → `tests/data/rng-x87.json`):
- шаг `x = x·0xfffffff1 + 0x7fffffff (mod 2^32)`, `count+1`; зерно `0x2a` или `s·0xffff`;
- `rnd(r)` — Rnd() как точное x87 extended (`Ext`); `rndRange(r, a, b)` — Rnd(a,b)/Random(a,b) = `(int)(Rnd·(b−a+1)+a)`
  **отсечением к нулю** (fldcw RC=11, не округление), в 64-битной мантиссе; `rndScaled(r, n, k)` — шаблон игры
  `(int)(k + Rnd·n)`; `randomU16(r, n)`; `rndUnit(r)` — приближённо, только для показа;
- правила игры берут **только** `ctx.rng` (RandomServer); `state.rng.sound` — фоновые звуки.
- Для своих выражений с `Rnd()` (константы double, деления) — `x87.ts`: `extMul/extDiv/extAdd/extSub/extFromDouble/extToInt32`.

## Календарь и время
`calendar.ts`: единицы `FUN_080b7b00`, `dayToDate/dateToDay/formatDay`, `addDays`, `spanDays`, `daysBetween`,
`gameSecondsBetween` (u32), `hoursToGameSeconds`, `sameDay`, `dayAtLeast`. `time.ts`: таймер (`timerLock/Unlock/ForceUnlock/
Reset/Elapsed`), `daysForFrame`, `msPerDayForScale`, `clampTimeScale`, `PROVINCE_FRAME_US = 83333`, `MAX_DAYS_PER_FRAME = 10`.
