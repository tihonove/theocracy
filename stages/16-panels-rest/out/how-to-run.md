# Этап 16 — как запустить и посмотреть

Все команды — из `port/`. Разделы по кускам; раздел куска А — его исполнитель.

## А. Особые постройки и пирамиды

**Лаборатория** (`npm run dev` → `http://localhost:<порт>/?view=panel-bld&state=…&bld=481`; `menpage=0` — панель людей
cVOBldMen, `menpage=9` — вторая страница; `modules=economy=original,magic=original` — число рабов, Ceremony/Sacrifice и подсказка
по правилам, без них — поля пустые). Состояния — `built/special-*` (11, `port/states/built/special.ts`), постройка — №481:

| Что | Адрес |
|---|---|
| High Moon Pyramid пустая (Ceremony серая) | `?view=panel-bld&state=built/special-pyramid-empty&bld=481&modules=economy=original,magic=original` |
| 6 рабов, Educate 2 (Sacrifice, emp) | `?view=panel-bld&state=built/special-pyramid-slaves&bld=481&modules=economy=original,magic=original` |
| жрец без опыта (подсказка NoXP) / с опытом (Ceremony доступна) | `state=built/special-pyramid-priest`, `state=built/special-pyramid-ceremony` |
| малая пирамида Солнца с рабами | `state=built/special-pyramid-small` |
| панель людей пирамиды, 12 каст: страница 0 (next) и 9 | `?view=panel-bld&state=built/special-pyramid-castes&bld=481&menpage=0`, `&menpage=9` |
| Sanctuary / Dragon Cave / Dragon Cave с людьми (tkhg) | `state=built/special-scroll`, `special-monsta`, `special-monsta-men` |
| палатка Tent (5 мечников; 12 каст) | `?view=panel-bld&state=built/special-tent&bld=481`, `state=built/special-tent-castes` |

**Игра** (`/play.html`): постройки нужных типов в новой партии нет — состояние из лаборатории или сохранение эталона
(`work/16-panels-rest/a/saves/a-pyr/X.tsg` через Load). В провинции: щелчок по пирамиде → стрелки у «Educate», кнопка emp
(справа внизу) → панель людей, «−» под значком касты — выгнать одного, кнопка со стрелкой — назад.

**Тесты:** `cd port && npx vitest run tests/panels-special.test.ts tests/panels-special-frames.test.ts`.

## Б. Торговля целиком

**Лаборатория** (`npm run dev` → `http://localhost:<порт>/?view=…&state=…`; `modules=realm=original` — кнопки окна приказа по
условиям исполнителя Realm, без него — все доступны). Состояния — `built/trade-*` (10, `port/states/built/trade.ts`):

| Что | Адрес |
|---|---|
| Список отрядов в точке (cUnitReq), 4 отряда как C0 этапа 10 | `?view=realm-unitreq&state=built/trade-four` |
| то же, 7 отрядов, прокрутка с третьей строки | `?view=realm-unitreq&state=built/trade-seven&scroll=2` |
| Caravan Command Panel: T → 31 (Wait, Enter, exchange; Attack серая) | `?view=realm-unitcmd&state=built/trade-four&unit=3&dest=31&modules=realm=original` |
| то же: W → 32 Axocopan (только Attack) / союзник | `?view=realm-unitcmd&state=built/trade-four&unit=2&dest=32&modules=realm=original`, `state=built/trade-ally&unit=0&dest=32` |
| Tharm1 (окно груза): L с грузом / склады полны / в пути | `?view=realm-trade&state=built/trade-cargo&unit=0`, `state=built/trade-stores-full`, `state=built/trade-road` |
| Tharm2: маршрут T 25 ↔ 31 (нажатые переключатели) | `?view=realm-trade&state=built/trade-route&unit=0&dest=31` |
| Province Info / Storage Limit поверх окна торговли | `…&pinfo=1` (subject) или `pinfo=2` (destination); `…&price=1` / `price=2` |
| Tharm0 (раб, без лам) | `?view=realm-trade&state=built/trade-slave&unit=0` |

**Игра** (`/play.html`). В новой партии Prophecy своих лам нет (у эталона лагерь Caravan Camp и ламы — консолью), поэтому
путь до торговли целиком виден на сохранении с караваном или в браузерном тесте:
```
E2E_PORT=5291 npx playwright test --project=dev tests/e2e/trade-realm.spec.ts      # Prophecy → Realm → отряд (кладёт тест) → …
```
Что делает игрок (и тест): в Realm **левый клик по городу**, где стоит свой отряд, — отряд выделен (если отрядов несколько —
окно-список «Caravan»: левая кнопка по строке — выделить, правая — открыть окно торговли этого отряда); **правый клик по
провинции** — Caravan Command Panel (Go There And Wait / Go There And Enter / Go there and exchange goods / Attack, Cancel);
«exchange goods» — **Transportation Panel Tharm2**: «грузить здесь / там» по ресурсам, «кормить» в A / B, кнопки Province Info
и Storage Limit провинций A и B; **Exit** — маршрут каравана записан (отряд пойдёт торговать, если время идёт). Левый клик по
уже выделенному отряду — окно без провинции: **Tharm1** — ящики груза ▲/▼ (груз ±1 из складов провинции отряда и обратно),
«выбросить» груз ресурса.

**Тесты** (по записям эталона из `~/workspace/theocracy/work/16-panels-rest/frames/` и сохранений этапа 10):
```
npx vitest run tests/realm-trade-frames.test.ts   # 27 кадров эталона (окна 100 %), склад после стрелок, состояние в 3 сохранениях
npx vitest run tests/realm-trade-flow.test.ts tests/realm-trade-lab.test.ts tests/realm-cargo.test.ts tests/realm-trade.test.ts
```
Пересъёмка кадров эталона — `stages/16-panels-rest/out/scenarios.md`, «Пересъёмка».

## В1. Хвосты ввода провинции

**Игра** (`npm run dev` → `/play.html`, новая партия Prophecy, провинция 25):
- **Замок работы**: купить наместника (дворец) → `i` → кнопка наместника → **правая кнопка** по ползунку работы — бегунок
  полупрозрачный и не тянется (Job.flag); если незапертой осталась одна работа — запирается и она; снова правая — отпереть.
- **Понизить**: выделить одного (или группу) → кнопка «понизить» (справа под портретом) → окно «Are you sure…» → Yes / No.
- **Limit**: `i` → кнопка **Limit** (вверху) → Storage Limit поверх Province Info → ▲/▼ → Ok (или p / Escape / Return).
- **patrol**: выделить бойца → кнопка patrol (командная панель внизу) → указатель patrol → правая по карте — приказ
  (исполнителя пока нет — этап 17), левая — отмена.
- **Только каста**: выделить группу нескольких каст → **правая** по портрету касты в блоке значков.
- Верховный жрец, груз лам, строй — в состояниях лаборатории `built/magic-area` (верховные) и сохранениях эталона
  `~/workspace/theocracy/work/16-panels-rest/v1/in/v1-hp.tsg` (Load).

**Тесты:** `cd port && npx vitest run tests/panels-v1.test.ts tests/panels-v1-frames.test.ts` (кадры — `work/16-panels-rest/v1/`,
пересъёмка — `scenarios.md` § В1).

## В2. Settings из провинции, модальность, Trash

**Игра** (`npm run dev` → `/play.html`):
- В провинции кнопка с динамиком в верхней полосе (вторая слева) или клавиша **o** — окно Game Settings. Пока оно открыто,
  карта, кнопки и клавиши под ним не работают (как в оригинале: окно модально), прокрутки у края нет. Закрыть — OK, o,
  Escape или Return (настройки записываются в `.gamesettings`).
- В Realm Settings (o) и Storage Limit (p → щелчок по своей провинции) тоже модальны: кнопки верхней полосы и карта молчат.
- Province Info (i): у строк работ столбец **Trash** — ▲/▼ меняют число (от 0 до Stored), при закрытии окна (OK) столько
  ресурса выбрасывается (видно при следующем открытии: Stored меньше).

**Лаборатория:** окно Settings — `?view=realm-settings&state=<состояние>` (то же окно, что в провинции).

**Тесты:**
```
cd port && npx vitest run tests/panels-v2-settings.test.ts tests/panels-v2-trash.test.ts tests/panels-v2-nm.test.ts tests/panels-v2-tent.test.ts tests/panels-v2-ceremony.test.ts
E2E_PORT=5291 npx playwright test --project=dev tests/e2e/economy-panels-game.spec.ts   # Stored — по storedInStores
```
Пересъёмка кадров эталона — `scenarios.md` § В2.

