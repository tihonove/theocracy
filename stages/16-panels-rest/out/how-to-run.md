# Этап 16 — как запустить и посмотреть

Все команды — из `port/`. Разделы по кускам; раздел куска А — его исполнитель.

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
