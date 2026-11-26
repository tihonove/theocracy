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
