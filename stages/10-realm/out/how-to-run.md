# Этап 10 — как запустить и посмотреть

- Игра: `cd port && npm run dev -- --port 5187` → `/play.html` (набор по умолчанию `economy=original,realm=original`):
  отряды ходят по дорогам, караваны возят груз, Diplomacy отвечает (мир/союз — по ценам tribe%d.dsc), Emulate/Escape окна
  выхода из провинции считают автобой.
- Лаборатория (`/lab.html?view=…&state=…&modules=realm=original`), состояния `built/realm-*`:
  - `view=realm&state=built/realm-march` — карта Realm, отряд на дороге; `&game=run` — идёт;
  - `view=realm-units&state=built/realm-caravan-cargo` — таблицы отрядов (команды, склад, пайки, сутки до цели), дорог, отношений;
  - `view=realm-trade&state=built/realm-caravan-cargo&unit=0` — окно отряда;
  - `view=realm-diplomacy&state=built/realm-dip-war&sel=1&dialog=requestPeace&jewels=840` — Diplomacy;
  - `view=realm-info&state=built/realm-battle-10x10&open=1&prov=25` — Province Info из Realm;
  - `view=win-exit-prov&state=built/realm-battle-10x10&prov=31` — окно выхода (Emulate / Escape); итог — `built/realm-after-emulate`;
  - прочие: `realm-caravan-hungry`, `realm-ai-army`, `realm-dip-neutral`, `realm-ally-10y`, `realm-battle-priests`,
    `realm-escape`, `realm-enemy-gates`. Все открываются и на заглушках (`modules=` пусто): отряды тогда стоят.
- Тесты: `npx vitest run tests/realm-*.test.ts`. Сверка с эталоном по записям (нужен общий `work/10-realm/`):
  `npx vitest run tests/realm-oracle-*.test.ts` — походы М1–М5, Е0, караван К1, дипломатия Д1–Д6, автобой А1–А4 побитово,
  Е1/Е2, время В1–В3 ([scenarios.md](scenarios.md) «Сверка порта»). Живая пересъёмка (эталон, ~5 мин):
  `THEO_FULL=1 npx vitest run tests/full/oracle-realm.test.ts`.
