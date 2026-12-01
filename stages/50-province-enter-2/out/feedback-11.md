# П. 11 — вход в постройку в кадре: вместимость у экономики и ИИ (разбор, реализатор Р)

Метки: ✅ эталон, 📖 только код, ❓ предположение. Псевдокод — `~/workspace/theocracy/work/4-balance/readable/theocracy.real/`.
Код порта — по `git show HEAD:`.

## Итог
**Баг порта (📖).** У оригинала вход в постройку в кадре один для всех — шаг TryStep FUN_0809c890 в след целевой постройки →
`cProvince::vslot35` EnterBuilding 0x81d2b70 → `cBuilding::vslot7` AddMan 0x81b40d0 (у всех 55 типов базовый: `menInside < room`
— в **первый пустой слот** массива +0x94, иначе 0). Отказ → Man_GoToWork (mode 6 status 0xd), человек стоит у следа и через
ворота cMan::Process (п. 13) снова идёт. Порт: бой — так же (`combat/move.ts enterBuilding` через шов `addMan`, этап 39);
**экономика** (`economy/work.ts enterBuilding`) и **ИИ** (`combat/tactics-ops.ts BattleOps.enterBuilding`) входят без мест.

## Звенья

| Звено | У оригинала | В порте (HEAD) | Вывод |
|---|---|---|---|
| EnterBuilding | 📖 prov.vslot35 0x81d2b70: человек уже в постройке / призрак — Fatal; отказ, если (провинция открыта (vslot +0xe0) ∧ hostilesPresent ∧ bld.vslot34 (+0x90)) или **bld.vslot7(man) = 0**; в реальном режиме — снять с матрицы людей (+0xc4), +0x8c; +0xef/+0xf3 := x, y (вне — −1); +0xe9 := постройка; 1 | бой: `move.ts enterBuilding` — `c.addMan` (шов `EconomyModule.addMan` = `economy/work.ts addMan`), иначе без мест; vslot34 при врагах — нет ❓ | бой — так |
| AddMan | 📖 cBuilding::vslot7 0x81b40d0 (не переопределён ни у одного `cBld_*` — 55 из 55 в таблицах): `menInside < room` → первый слот = 0 в `workers[0..workerSlots)` (+0x90/+0x94, ёмкость room + 1), menInside + 1 | `economy/work.ts addMan`: `menInside < room`, `workers.push` (в конец, без «дыр») | места — так; порядок слотов — нет (см. `feedback-16.md`) |
| отказ в кадре | 📖 TryStep (`cMan.c` ≈ 5577): vslot35 вернул 0 → Man_GoToWork(0) | бой: `goToWork` | бой — так |
| экономика: дошёл | 📖 тот же TryStep (один cMan::Process у всех) | `economy/work.ts arrive` → `enterBuilding(b, m)`: **без мест** (`workers.push`, `menInside++`) | баг |
| ИИ: Asylums 0x80618b0 | 📖 prov.vslot35 — с местами; «в первое убежище, которое пускает, иначе в первое, куда войдёт» — «войдёт» = vslot35 ≠ 0 | `tactics-ops.ts enterBuilding`: `return true; // проверка вместимости prov.vslot35 не сделана ❓` — все в первую | баг |
| ИИ: leaveBuilding | 📖 prov.vslot36 (места выхода типа) | `m.building = 0`, места нет ❓ | вне пункта (см. п. 10, пункт 3 предложения) |

Попутно: «976 не вошёл в 629 — лесопилка полна ❓» (этап 39, `feedback-c.md` 12г) — **не так**: в `c/walk` внутри 629 четверо
при 8 местах; на кадре 17 у 976 стадия 0 и цель 468 — его, как у порта, перенаправил Building_DispatchCarriersFor, только на
5 кадров позже (п. 13). Отказа по местам в записях этапа 39 нет.

## Предложение правки
1. `economy/work.ts enterBuilding` → через `addMan(b, m, ctx)`; `false` → «Man_GoToWork»: `goal = null`, `doing = 0`, человек
   стоит в клетке перед следом (x, y не меняются); дальше — простой и снова к постройке (с воротами п. 13).
2. `combat/tactics-ops.ts enterBuilding` → `c.addMan ? c.addMan(b, m) : …` (как `move.ts enterBuilding`), `false` — вернуть
   `false` (Asylums пойдёт к следующей постройке).
3. vslot34 при врагах (постройка-выход не пускает) — проверить по коду `cBld_*::vslot34` ❓ (не разобрано).

## Запись эталона
Сценарий `hutfull` (`src/oracle50.py`): Load s3-built X → вход → лесопилка 629 (Hut, 8 мест, внутри 4) → «+» раба ×10 по 0,3 с →
25 с → Escape → exit.tsg; трасса людей по кадрам + места 629 (`bslots`: слоты и menInside) в каждом кадре. Что смотреть: кадр, когда
menInside = 8, и назначенный, дошедший до следа после: у эталона — mode 6 status 13 у следа, не внутри (у порта сейчас — внутри,
menInside 9+). Результат — ниже (раздел заполняется после съёмки).

## Чем сверять
- Тест «hutfull по кадрам»: ввод как в записи (кадры щелчков `fPlus` из meta.json), по кадрам — menInside 629 ≤ 8 и состав
  слотов = `bslots` эталона; не вошедшие — mode 6 у следа.
- Unit: Asylums с полной первой постройкой — второй человек идёт во вторую.
- Мутации: убрать проверку мест в экономике / ИИ — тест красный.
