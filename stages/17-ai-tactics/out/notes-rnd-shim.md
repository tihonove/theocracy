# rndshim: трасса ГСЧ эталона с адресами возврата (кусок Б′)

## Как устроен
- `src/rndshim/rndshim.c` — `LD_PRELOAD`-подмена `Rnd__7cRandom` (`cRandom::Rnd()`, экспорт `libmvos.so.0.9`; игра зовёт его
  только через PLT — 147 мест, других функций ГСЧ `theocracy.real` не импортирует). Обёртка зовёт настоящий `Rnd`
  (`dlsym(RTLD_NEXT)`), значение не трогает и пишет запись 48 байт `write(2)` на каждый вызов (без буфера).
- Сборка `src/rndshim/build.sh`: `gcc-2.95` из chroot эталона (`unshare -r chroot`, под `stages/0-oracle/out/lock`) →
  `~/workspace/theocracy/work/17-ai-tactics/rnd/rndshim.so` (sha256 — в `manifest-scenarios.sha256`).
- Запуск **без правок этапа 0**: `rndshim.so` кладётся в каталог сохранений прогона (`--saves` копирует его в `save/` игры),
  и `out/run --env LD_PRELOAD=/usr/local/lib/dspshim.so:/usr/games/theocracy_base/save/rndshim.so` (переменная из
  `--env` в `oracle-start` стоит после штатной и её заменяет — `dspshim` оставлен первым). Файл трассы —
  `save/rnd.bin` игры; скрипт копирует его после выхода (`src/olib.py` `Session(env=RNDSHIM_ENV)`, `RND_BIN`).
- Проверка, что шим не меняет поведение (`rnd.py check` и каждый прогон, `rnd-check.json`): у `RandomServer` каждый вызов
  — `count + 1` и `x` — ровно шаг LCG от предыдущего (шим видит **каждый** вызов; единственный разрыв — сброс ГСЧ при
  Load Game: `count` → 1); каждый покадровый снимок `{count, x}` из памяти (ProvTracer) есть среди записей шима —
  0 пропусков в 6 прогонах (188, 159, 152, 1059, 1067, 629 снимков). Значения не меняются по построению (шим возвращает
  настоящее значение); замедление — один `write` на вызов (за вход в провинцию ~105 тыс. вызовов, незаметно).

## Формат `rnd.bin` (little-endian, 12 × u32 на вызов)
| № | поле | что |
|---|---|---|
| 0 | `seq` | номер вызова с запуска игры (все объекты `cRandom`) |
| 1 | `self` | объект: `0x8598718` — `RandomServer` (правила игры); иное — звуковой `DAT_0864826c` и пр. |
| 2, 3 | `count`, `x` | состояние объекта **после** вызова (значение `Rnd` = `x / 4294967295`) |
| 4 | `pframe` | счётчик кадров провинции `*(int*)0x84ca135` (0 — до первого кадра: Realm, вход, Init) |
| 5 | `ret0` | адрес возврата из `Rnd` — место вызова |
| 6…10 | `ret1…ret5` | адреса возврата выше по цепочке `ebp` (0 — цепочка кончилась) |
| 11 | метка | `0x524e4431` |

`rnd.py analyse <каталог>` → `rnd.jsonl`: строка на вызов `{seq, obj: 'S'|адрес, count, x, pf, at: [имя+смещение × 6]}`;
имя — функция, в которую попадает адрес (начала функций — псевдокод `work/4-balance/readable`, имена — `stages/4-balance/
out/names/functions*.tsv` поверх `FUN_…`). Пример серии: `FUN_0805d8d0+0x14f < FUN_08060190+… < cBattleAI::…`.

## Записи (`~/workspace/theocracy/work/17-ai-tactics/`, не в git; манифест — `out/manifest-scenarios.sha256`)
| каталог | что | файлы |
|---|---|---|
| `rnd/check` | Load S10 (капитуляция) → провинция 25 → 5 с | `rnd.bin`, `rnd.jsonl`, `rnd-check.json`, `trace.jsonl`, `meta.json`, `game.log` |
| `rnd/e1-emulate`, `rnd/e1-escape` | Е1 этапа 10: Load `e0-attack-31/after.tsg` → правый клик по 31 → 3 с → Escape → Emulate/Escape → Yes → [итоги → Ok] → Realm → `after.tsg` | то же + `after.tsg` |
| `battle/B1`, `B2`, `B3` | вход в 31 (24 воина игрока в точке входа) с армией Axocopan 20 / 60 / 158 (`start.tsg` — `army_save.ts`), 40 с, игрок без приказов | то же + `start.tsg` |

`trace.jsonl` (ProvTracer, `src/rnd.py`): строка на кадр провинции `{f, t, surr, surrOn, rng: [count, x], prov: {owner,
battleSituation, hostilesPresent, battleStatFrames}, ai: [cBattleAI*, state, nextGroupId] | null, men: {номер: поля}}`;
люди — все с `+0xc4 prov` = текущей провинции (в том числе игрока, вошедшие из точки входа — с кадра 1–2), поля
`src/olib.py MAN_FIELDS`: `x, y, mode, status, doing, hp, mhp, st, att, def, xp, tribe, caste, target, atkTarget, leader,
building, dir, frame, endFrame, destX, destY, routeLen, prov, food`. Снимок кадра — последний, снятый, пока счётчик кадров и
ГСЧ стояли (как этап 8): это состояние **после** кадра f и до кадра f+1 (контрольная сумма кадра f+1 — `FUN_081d7770` —
идёт до `Sleep`/`incl` счётчика, поэтому `rng` снимка уже включает её — см. «Кадр провинции» ниже).

Срезы в git (`rnd.py summary`): `out/records/rnd-e1.json` — по Е1: глобальные снимки (`globLoad`, `globBeforeEscape`,
`globRealm`…), серии входа (кадр 0) и выхода; `out/records/rnd-battle.json` — по B1–B3: `runs` (все вызовы
`RandomServer` после Load сериями `[кадр, count первого, число, at0, at1, at2]`), `first` (люди кадра 0: номер →
`[племя, каста, x, y, hp, лидер, mode, status]`), `events` (`[кадр, 'died'|'new'|'caste', номер, …]`), `frames`
(`[кадр, count, x, состояние cBattleAI]`). Тест — `port/tests/ai-tactics-rnd.test.ts`.

## Находка 1: «+4 при выходе» (Е1, критерий 5) ✅
В обоих Е1 (Emulate и Escape) внутри `Province_BattleTurn` (автобой хода, из `cVOProvExit::Notify` →
`Province_EmulatedBattle`) — **4 вызова `cMan::ctorNew` ← `cMitemObj::cMitemObj` ← `FUN_08241fe0` ← `FUN_081beb80` ←
`cProvince::vslot55` ← `cProvince::vslot52`**: гибнет герой игрока №768 (Spearman_Hero, командир отряда в точке входа 31,
`e0-attack-31/after.tsg`), у него 2 предмета (типы 9 и 32) — `vslot52` (провинция ещё в реальном режиме) кладёт каждый на
карту новым `cMitemObj`, конструктор человека — 2 Rnd (направление `⌊8·Rnd⌋`, сытость). **4 = 2 предмета × 2.** Вызовы идут
посреди хода (между тройками `Province_BattleTurn` +0xa0a/+0xadb/+0xb1a), при гибели носителя; порт
(`realm/autobattle.ts`) предметы при гибели в автобое не роняет — поэтому у него на 4 вызова меньше, а ход (P:E) совпадал,
потому что после выпадения оставалось 3 тройки и исход от сдвига не изменился. Число в общем случае: `2 × (число
предметов у людей, погибших в ходе автобоя в реальном режиме)`. Вероятно, та же причина у «+4 на 518662» этапа 11 (смерть
героя игрока от голода — герой с двумя стартовыми предметами) ❓ (не снято шимом).

## Находка 2: «2 вызова до SpawnArmy» (Б2) ✅
Первые два вызова после Load — `cVOManInfo::cVOManInfo+0x492` (`⌊3·Rnd⌋` — вариант картинки `cVOManPicOb`): один из
`cVOManPanel::cVOManPanel`, второй через `FUN_080c7f40`. Это **боковая панель провинции** (`cVOSidePanel`), которую строит
оболочка провинции при входе до `cProvince::vslot1`, — **вид**, не ИИ и не ядро. Во всех 5 входах — ровно 2.

## Находка 3: вход в провинцию ИИ по вызывающим (кадр 0) ✅ — сверка notes-battleai.md §3, §10 и notes-enter-rng.md
| шаг | функция (место вызова) | 31, армия 158 (B3) | 20 (B1) | 60 (B2) |
|---|---|---|---|---|
| панель провинции | `cVOManInfo::cVOManInfo` | 2 | 2 | 2 |
| SpawnArmy: выбор касты | `cEmpireAI::ArmyToMen` | 165 | 27 | 67 |
| SpawnArmy: конструкторы | `cMan::ctorNew` ← `cMan_<класс>` (2 на человека; жрецы — в строке cWorker) | 312 (156) | 40 (20) | 120 (60) |
| анимации карты | `FUN_0814d600` | 19 | 19 | 19 |
| птицы: вид / фаза / место | `cProvince::vslot1` / `cBird::cBird` / `FUN_081762e0` | 159 / 216 / 318 | 159 / 204 / 318 | 159 / 205 / 318 |
| места выхода построек | `FUN_081b0410` | 970 | 970 | 970 |
| класс cWorker (2 на человека): рабочие и рабы PlaceWorkers + жрецы армии | `cMan::ctorNew` ← `cWorker` | 44 (20 + 2 жреца) | 0 | 8 (4) |
| **Init**: вставка (1 на человека ИИ) | `FUN_08054840` (InsertRandom) | 178 | 20 | 64 |
| Init: «прочие» (жрецы, шпион) | `FUN_08062ae0` (SortPriests) | 3 | 0 | 0 |
| Init: место + таймер команды | `FUN_0805a9e0` (Place) | 6 (3 команды) | 4 (2) | 4 (2) |
| Init: повышение в Comm1 | `cMan::ctorNew` ← `cFormationLeader` (2) | 6 (3) | 4 (2) | 4 (2) |
| **радар** | `FUN_08124330` (`cRealRadarVO`) | 102704 | 102704 | 102704 |
**Счёт Init из notes-battleai.md** (1 на человека ИИ, 1 на «прочего», 2 на команду, 2 на повышение; `Asylums` — 0) **сошёлся во
всех трёх**: 193 / 28 / 72. Подготовка карты 31 = 19 + птицы + 970 (птицы: 159 видов + 159 фаз + 318 мест + по 1 у видов 2 и
5 — зависит от значений ГСЧ; в B3 = 1682, как этап 11). `NewClusters` при входе — 0 (люди игрока ещё в точке входа).
**Новое ❗ для порта:** после Init `vslot1` строит радар (`FUN_08124a80` → `FUN_08125e80` → `FUN_08124330`): по каждой
клетке карты (строки `H`, в строке `W + (y & 1)`, `W` = ширина `.map` − 1) с типом `байт & 0x3f ∈ {2, 3, 6}` (11 → 5) —
**8 Rnd** (`⌊2·Rnd⌋` × 8 — крапинки). 31: 102704 = 8 × 12838 (по байтам файла `.map` — 12845, разница 7 клеток —
вероятно, клетки под анимациями карты, которые `vslot1` перед этим метит 0xb ❓); 25 (`check`): 75328. Это **вид**, но тратит
`RandomServer` — без него ГСЧ порта после входа отстаёт на ~10⁵.

## Кадр провинции (B1–B3, первые ~1070 кадров) 📖+✅
| вызов (место ← вызывающий) | когда | B1 / B2 / B3 |
|---|---|---|
| `FUN_081d7770` ← `cProvince::Do` | контрольная сумма — 1 в каждом кадре (до `Sleep`/`incl` счётчика) | 1066 / 1071 / 630 |
| `FUN_0805d8d0` (`cEnemyGroup::Add`) ← `FUN_08060190` / `FUN_0805fe20` / `FUN_080607c0` | состояния 2–6 cBattleAI (кластеры) | 1680 / 1615 / 793 |
| `FUN_08057ce0` ← `FUN_0805c270` ← `FUN_0805c330` | состояние 9: движение команд | 9 / 5 / 11 |
| `FUN_0805c270` ← `FUN_0805c330` | `moveTimer := 5 + ⌊11·Rnd⌋` | 7 / 6 / 5 |
| `AI_PriestCastSpells` ← `FUN_08058380` | жрец ИИ (состояние 11) | 0 / 0 / 4 |
| `FUN_080a0150`, `FUN_0809fec0` ← `cMan::Process` / `FUN_0809bf60` | люди: стояние/поиск (бой, этап 8) | 670 / 564 / 616 |
| `FUN_0809c340` ← `cMan::Process` | люди (этап 8) | 267 / 415 / 0 |
| `Man_TakeMeleeHit` ← `Man_AttackStep` | удар (этап 8) | 0 / 14 / 0 |
| `cMan::ctorNew` ← `cFormationLeader` | повышение в Comm1 в бою (2) | 18 / 0 / 0 |
| `cMan::ctorNew` ← `cMitemObj` | предмет с убитого (2) | 0 / 4 / 4 |
| `FUN_081da420` (капитуляция) | `trunc(20 + 31·Rnd)` | 29 / 32 / 16 |
| `cSpell_Stars3::Process` | заклинание жреца в полёте | 0 / 0 / 14 |
Цепочка до 6 уровней в `rnd.jsonl` отличает состояния автомата (`cBattleAI::Process` 0x8060960 → …) — по ней второй
реализатор сверяет `Process` вызов в вызов.

## Как пересоздать
```sh
stages/17-ai-tactics/src/rndshim/build.sh                          # rndshim.so (под блокировкой эталона)
python3 -I stages/17-ai-tactics/src/rnd.py check                   # ~1 мин
python3 -I stages/17-ai-tactics/src/rnd.py e1 emulate escape       # ~2 мин
python3 -I stages/17-ai-tactics/src/rnd.py battle B1 B2 B3         # ~4 мин
python3 -I stages/17-ai-tactics/src/rnd.py summary                 # → out/records/rnd-e1.json, rnd-battle.json
python3 -I stages/17-ai-tactics/src/rnd.py manifest                # → out/manifest-scenarios.sha256 (все записи этапа)
cd port && npx vitest run tests/ai-tactics-rnd.test.ts
```
