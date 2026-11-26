# Этап 24 — что можно запустить и посмотреть

## Кусок А — окно еды Province Info, Days left оружейной
Всё — из `port/` (`npm run dev`). Лаборатория `/`:
- `?view=food&state=built/food-animals&modules=economy=original` — окно еды отдельно (остальной Info чёрный) и таблица
  расчёта: едоки, потребность за месяц, выработка в «сытости», v, длина и цвет полосы. Три строки: люди и ламы — красные,
  ягуары — две точки (мяса нет).
- Состояния: `food-red` (красная полоса), `food-green` (зелёная, упёрлась в 92 пикс.), `food-animals` (люди, ламы, ягуары),
  `food-animals-only` (строки людей нет), `food-armoury-days` (оружейная, 5 рабов, Days left 200 — смотреть
  `?view=armoury&state=built/food-armoury-days&modules=economy=original`).
- Весь Province Info с полосами: `?view=panel-info&state=built/food-green&modules=economy=original`.
- Без `modules=economy=original` — полосы пусты (заглушка экономики), строки — по едокам.
- В игре (`/play.html`): кнопка Province Info — полосы еды под «Food» справа.
- Проверки: `npx vitest run tests/economy-food-window.test.ts tests/food-window-lab.test.ts tests/food-window-frames.test.ts tests/armoury-daysleft-frames.test.ts tests/economy-panels-frames.test.ts`.

## Кусок Д — выезд боковой панели

- Игра (`/play.html`, провинция): пробел, кнопка sp или b при скрытой панели — панель въезжает справа ~1 с (12 кадров провинции,
  по 15 пикс.), окно карты сужается 800 → 640; слышно `slider3` петлёй, пока едет. Повторное нажатие посреди выезда —
  едет назад с того же места. Смена вида (F1–F3, кнопки вида) ставит панель на место сразу.
- Лаборатория, вид `panel-slide` (строка состояния — кадр, сдвиг, окно, звук кадра):
  - `?view=panel-slide&state=built/slide-hidden&phase=5` — панель на полпути (сдвиг 85, окно 725);
  - `?view=panel-slide&state=built/slide-shown&phase=3&child=build` — сетка построек уезжает (сдвиг 45);
  - `?view=panel-slide&state=built/slide-far&phase=1` — как в записи build-1 (дальний вид, окно 785);
  - `slide=N` — сдвиг напрямую, `dir=open|close` — направление.
- Тесты: `cd port && npx vitest run tests/side-slide.test.ts tests/side-slide-lab.test.ts tests/side-slide-frames.test.ts tests/sound/scenarios.test.ts -t "build-1|выезд|panel-slide"`.
- Кадры эталона: `python3 -I stages/24-ui-tails/src/slide_frames.py shoot` (под блокировкой этапа 0), манифест — `manifest`.
