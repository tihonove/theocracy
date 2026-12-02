#!/usr/bin/env python3
"""Этап 50, М: out/mutations.md из прогонов mutate_m.py.

  python3 -I stages/50-province-enter-2/src/report_m.py > stages/50-province-enter-2/out/mutations.md

Вход: ~/workspace/theocracy/work/50-province-enter-2/m/results.jsonl (проход 1, тесты до этапа 50) и results-2.jsonl
(перепрогон выживших с тестами feedback-50-mut-*)."""
import json, sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from mutations_m import M  # noqa: E402

W = Path.home() / 'workspace/theocracy/work/50-province-enter-2/m'
r1 = {json.loads(l)['id']: json.loads(l) for l in open(W / 'results.jsonl')}
r2 = {json.loads(l)['id']: json.loads(l) for l in open(W / 'results-2.jsonl')} if (W / 'results-2.jsonl').exists() else {}
r3 = {json.loads(l)['id']: json.loads(l) for l in open(W / 'results-3.jsonl')} if (W / 'results-3.jsonl').exists() else {}

# Эквивалентные: нет наблюдаемой разницы ни в каком достижимом состоянии (почему — по коду).
EQUIV = {
    'S02': 'смалл-волна без начала возвращает `from` = клетку человека; она вне рамки (ранний выход FUN_081c98d0 ровно по той же рамке), значит и `from`, и (−1, −1) не в рамке → Man_Die в обоих случаях',
    'S08': '`w < 0` — барьер (цена −1); `nd ≥ 1 > −1`, поэтому `!(nd < w)` и без него истинно — сосед отбрасывается так же (R39 этапа 39)',
    'S11': 'после двух сдвигов уровня пусты все три списка (cur, p1, p2); третий сдвиг даёт пустой cur — волна кончается так же, итог тот же',
    'E21b': 'после `carryToDest` x, y = destX, destY — `manAt(m.x, m.y)` и `manAt(destX, destY)` смотрят одну клетку',
    'E25': 'лама (каста 28) не боец (`castes.gen.ts`: fighter false) — её отсекает `isFighter` (= X12, E25 этапа 39)',
    'E62': 'с экономикой `addMan` при успехе уже положил человека в список — `!includes` ложно, блок ничего не делает; при отказе — `return` раньше',
    'M09': 'то же в `combat/move.ts enterBuilding`: при успехе `c.addMan` уже положил, при отказе — `return false` раньше',
    'O02': '`order` пишет только `mv.userCmd`; `unassignWork` его не читает и не пишет — порядок не важен',
    'K03': 'направления пути 0…7, `(d ^ 4)` тоже 0…7 — `& 7` ничего не меняет',
    'K04': 'единственный вызывающий `bldRoute` — `carrierOnRoute` (economy/work.ts), он сам отвергает путь короче 2 (MIN_ROUTE)',
    'P01': '`placeVoidMen` зовёт только `core/step.ts`, а он даёт `hooks` только при `eco.takeWorker` — «есть hooks» ⟺ «есть takeWorker»',
    'P13': '`occupy(VOID, VOID)` — ключ 65535·(W·3+1)+65535 вне всех клеток ромба (y ≥ H·3), `free` любой клетки ромба не меняется',
    'P14': 'в `onMap` попадают только клетки ромба: `placeMan` проверяет ромб раньше, `search` и `placeFromBuilding` дают клетки ромба, `formPos` обрезан к [0, W·3−1] (`squad.ts` cl), шаг 6 — постройка (building ≠ 0 — не на карте)',
    'P22': 'в конце `placeMan` человек жив, в ромбе, с местом и вне постройки (у FULL все выселены; без экономики в постройке остаются только работники — они в `later` и в `placeMan` не попадают) — `onMap` = `occupy`',
    'P38': '`bld.get(0)` — undefined (хэндл 0 — «нет постройки»), следующая строка `if (!b) continue` пропускает так же',
    'P47': '`b = bld.get(m.workBuilding)` — `b.index === m.workBuilding`',
    'P53': '`enter` сам выходит при `m.building !== 0` (как Fatal «man is in a building» у 0x81d2b70 — не зовётся)',
    'P61': 'клетка строя — `BattleOps.formPos` (обрезана к [0, W·3−1] × [0, H·3−1], `squad.ts` cl) или клетка поставленного командира — всегда в ромбе; вне ромба `free` и так ложно',
    'P71': '`PlaceResult.placed` в коде порта никто не читает (`step.ts` итог не берёт) — счётчик для отладки',
    'P72': '`here.has(0)` ложно, `find(x => x.index === 0)` — undefined, `if (!b) continue` — пропуск так же',
    'B09': '`roomFixed` бывает только 500 и 50000 (не 0) — `??` и `||` дают одно (B09 этапа 39)',
    'X02': '`cmd := null` при уже пустой команде ничего не меняет',
    'L13': 'без RoadStone_E в наборе `leaveListKey(RoadStone_E)` = свой тип = тот же ключ RoadStone_E',
    'L15': '`initialLeaveOrders` детерминирована (зерно rngInit), `leaveOrder` копирует массив — без кэша тот же результат',
    'L21': 'мёртвая ветка: все типы с местами выхода — в LEAVE_STATIC_INIT или (RoadStone_N/S/W) сводятся к ключу RoadStone_E (проверено перебором BUILDING_TYPES)',
    'W01': 'команда носильщика (`work.cmd`) ставится только рабам (`sendCarrier`/`dispatchCarriers` — `m.caste === Slave`, `carrierOnRoute` — из ветки раба); смена касты делает новый объект человека без живого поля `work`',
    'W08': 'AddMan зовут только для человека вне постройки (vslot35 — Fatal «man is in a building»), его нет в списке людей; у оригинала (0x81b40d0) проверки повтора нет вовсе — у порта она мёртвая защита',
    'W20': '`q` входит только в `q + inside < n`; при ⌊…⌋ ≥ n и `min`, и без `min` дают «нет» (W23/S23 этапа 39)',
    'W29': 'ветка только при `menInside + 1 < room`, а AddMan отказывает только при `menInside ≥ room` — `enter()` всегда успешен',
    'W40': 'ни одна постройка не потребляет и не производит один и тот же ресурс (перебор BUILDING_TYPES × стройка) — ветки взаимоисключающие',
    'W59': 'конечная клетка — сумма первых k шагов; перенос по решётке карты коммутативен, порядок шагов клетку не меняет',
    'A21': 'в `byIndex` все люди провинции всех племён (группы и одиночки), в списке людей постройки чужих номеров не бывает',
}
EQUIV_PREV = {}  # пусто — все объяснения выше
DEAD = {'L21': 'резервная ветка `?? leavePositions(type).map(...)` в `leaveOrder` (economy/place.ts:254)',
        'W08': 'проверка `includes` в `addMan` (economy/work.ts:396) — у оригинала её нет'}
OPEN = {  # выжившие, для которых различающее состояние не найдено
    'S07': 'различающее состояние не найдено: перебор ≈ 4 тыс. полей (`src/wave-search/`: mk.py собирает мутанта enter.ts, run*.mts сравнивают ReplaceToSmallMap) без помех, со стенами, с занятой рамкой и «дырами» — итог волны тот же. Порядок чётных соседей меняет порядок клеток одного уровня в стеке; разница возможна, только если на одном уровне годятся ≥ 2 чётных соседа одной клетки, а нечётные — нет. Эквивалентность не доказана',
}
NEW = {  # мутация → файл нового теста (port/tests/)
    **{k: 'feedback-50-mut-exit' for k in ['E56', 'E57', 'E59', 'R24', 'R25', 'S12', 'S18', 'E61', 'E14']},
    **{k: 'feedback-50-mut-seams' for k in ['E01b', 'F02', 'S02c', 'M08', 'E31b', 'E31c']},
    **{k: 'feedback-50-mut-orders' for k in ['O03', 'O09', 'A22', 'A23']},
    **{k: 'feedback-50-mut-enter' for k in ['K07', 'P06', 'P27', 'P30', 'P31', 'P32', 'P34', 'P35', 'P42', 'P44', 'P58', 'P66', 'S06c']},
    **{k: 'feedback-50-mut-place' for k in ['L01', 'L03', 'L12']},
    **{k: 'feedback-50-mut-work' for k in ['W18', 'W32', 'W43', 'W49', 'W50', 'W54', 'W55', 'W64', 'W68', 'W69']},
}


def fmt(r):
    f = (r.get('fails') or [''])[0].replace('|', '/').lstrip('× ').strip()
    return f[:110] + ('…' if len(f) > 110 else '')


rows, stat = [], {'killed': 0, 'new': 0, 'equiv': 0, 'alive': 0, 'nf': 0}
for mid, f, a, b, what, q in M:
    r = r1.get(mid)
    if not r:
        continue
    loc = f"`{f.replace('src/', '')}:{r.get('line', '?')}`"
    if r['result'].startswith('НЕ НАЙДЕНО'):
        stat['nf'] += 1; rows.append(f'| {mid} | {loc} | {what} | не найдено в тексте |'); continue
    if r['result'] == 'красная':
        stat['killed'] += 1; rows.append(f"| {mid} | {loc} | {what} | убита ({r['set']}): {fmt(r)} |"); continue
    rr = r3.get(mid) or r2.get(mid)
    if rr and rr['result'] == 'красная':
        stat['new'] += 1; rows.append(f"| {mid} | {loc} | {what} | **убита новым тестом** `{NEW.get(mid, '?')}`: {fmt(rr)} |"); continue
    if mid in EQUIV:
        stat['equiv'] += 1; rows.append(f"| {mid} | {loc} | {what} | эквивалентна: {EQUIV[mid]}{' — **мёртвый код**' if mid in DEAD else ''} |"); continue
    stat['alive'] += 1; rows.append(f"| {mid} | {loc} | {what} | **ВЫЖИЛА** — {OPEN.get(mid, '')} |")

print(f"""# Этап 50 — сплошной проход мутациями по правкам этапа 39 (реализатор М)

Правки: `git diff d2f723c1 96b813f8^2 -- port/src` (20 файлов, +554/−122); `port/src` HEAD = `96b813f8^2` по этим путям.
Каждая добавленная/изменённая строка поведения — несколько видов порчи (удалить оператор/вызов, инвертировать условие,
`<`↔`<=`, `&&`↔`||`, подменить константу/индекс/аргумент, порядок, откат к виду до этапа 39).

**Итог: {len(r1)} мутаций** — убиты существующими тестами {stat['killed']}, **новыми тестами** (`port/tests/feedback-50-mut-*.test.ts`)
{stat['new']}, эквивалентны {stat['equiv']} (объяснение в строке), выжили неэквивалентные **{stat['alive']}**, не найдено {stat['nf']}.

## Воспроизведение
```
python3 -I stages/50-province-enter-2/src/mutate_m.py .                              # проход 1 → work/50-province-enter-2/m/results.jsonl
python3 -I stages/50-province-enter-2/src/mutate_m.py . --out=results-2.jsonl --first=N50 <id выживших>   # перепрогон
python3 -I stages/50-province-enter-2/src/report_m.py > stages/50-province-enter-2/out/mutations.md
```
Список мутаций — `src/mutations_m.py` (id, файл, было, стало, что, быстрый набор). Одна мутация: подмена текста (ровно одно
вхождение) → `npx vitest run <быстрый набор модуля> --maxWorkers=2 --bail=1`; зелёный — полный набор FULL (16 файлов
`feedback-39*`, `placemen`, `economy-buildings`, `feedback-37`, `feedback-36b`, `combat-lightning`, `feedback-35b-place` и
`feedback-50-mut-*`); файл возвращается в `finally`, после каждой — `git diff --quiet -- port/src` (грязно — стоп).
Порядок статической инициализации для теста — `src/static_init_order.py` (записи эталона + readable).

## X25 и E34 (критерий 9)
Обе красные на HEAD (`python3 -I stages/50-province-enter-2/src/mutate_m.py . X25 E34`):
- X25 (`economy/index.ts:25`, withPeople без takeWorker/addMan) — `feedback-39a-reach` «экономика withPeople … s3-built: вход →
  110 кадров → выход … = place-s3-built R» (тест добавлен этапом 39 после вердикта №3, коммит 38e8234f);
- E34 (`combat/enter.ts:242`, предмет не снят с матрицы) — `feedback-39c` «подобранный предмет снят с матрицы людей сразу …
  человек племени 1, обходимый позже, встаёт в его клетку» (коммит f97490a6).

## Найдено попутно (для менеджера; `port/src` не менялся)
- **Вход в постройку в кадре без проверки «враги и выход»**: у оригинала cProvince::vslot35 0x81d2b70 отказывает и в реальном
  режиме, если провинция реальная, враги есть (vtbl+0xb4) и постройка — выход (bld vslot 0x90: палатка, дорожный камень), —
  до AddMan. У порта эта проверка только в `combat/enter.ts enterEmu` (выход из провинции); `combat/move.ts enterBuilding`
  (TryStep в кадре) её не делает. Кандидат в правку (своя запись эталона: бой, человек идёт в палатку).
- **Выход по приказу (реальный режим)**: у оригинала vslot36 0x81d2ca0 место выхода — FUN_081b4360(постройка, +0xef) (список мест
  выхода постройки), не поиск от места человека; порт (`combat/orders.ts leaveBuilding`) ищет от (x, y) человека (как до этапа 39 ❓),
  этап 39 добавил только случай без места. Тест `feedback-50-mut-orders` закрепляет нынешнее поведение порта (O09) — при правке
  по оригиналу его надо менять.
- `combat/requests.ts` (снята правка этапа 37 «след цели — не преграда»): здесь — Q01 (откат: к постройке «зажат» не
  проверять) убита; подмену «клетка 0x40 без человека свободна» (N9) сюда не включал — нужен импорт в requests.ts, одной
  подменой текста не сделать; её проверили валидаторы этапа 39 (N8/N9 — красные), код с тех пор не менялся.
- S07 — см. таблицу: единственная выжившая, различающего состояния не нашёл.

## Мёртвый код (предложение удалить; `port/src` не менялся)
""" + '\n'.join(f'- {mid}: {t}.' for mid, t in DEAD.items()) + """

## Таблица
| № | файл:строка | порча | итог |
|---|---|---|---|
""" + '\n'.join(rows))
